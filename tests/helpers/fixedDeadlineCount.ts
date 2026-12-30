// safe-fs-allow: pure text counting, no file access.

/**
 * Fixed real-time DEADLINES in test files (CMT-5041). Advisory only: tests/unit/test-fixed-wait-ratchet.test.ts
 * reports files whose count rose above the baseline, and never fails on it.
 *
 * Why: a test that gives load-bound work a fixed wall-clock limit fails on a loaded machine although the work is
 * fine, and a test that spawns a process gets no one-file rerun, so each such failure costs a full rerun.
 * Examples: #4727 (15 Dec 2026), a hook run with a fixed `timeout: 3000` and an elapsed bound
 * `toBeLessThan(5000)` on a 5 s engine limit (5020 ms on a loaded Studio); #4732, a vi.waitFor using its 1 s
 * default. The fixes scale the limit with load (waitDeadlineMs) or give a named margin, which this counter does not
 * count.
 *
 * One count per LINE (comment lines and lines carrying `fixed-deadline-ok:` are skipped) that is one of:
 *   D1. `timeout: <number>` (an options key with a literal value of at least FLOOR_MS) on a line that, or one of
 *       the LOOKBACK lines before it, calls exec, execSync, execFile, execFileSync, spawn or spawnSync: a fixed
 *       limit on a child process;
 *   D2. `<...timeout...> = ... ?? <number>;` (a timeout-named value defaulting to a literal of at least FLOOR_MS,
 *       with no call between `=` and `??`), the shape of a helper's fixed default deadline. A default passed through
 *       a call, e.g. `waitDeadlineMs(opts?.timeout ?? 5000)`, is scaled and not counted;
 *   D3. `.toBeLessThan(<number>)` or `.toBeLessThanOrEqual(<number>)` with a literal of at least FLOOR_MS, where the
 *       same line, before the matcher, measures elapsed time (Date.now(), performance.now(), process.hrtime, a name
 *       containing elapsed, duration or took, or a bare `ms`): a fixed wall-clock bound. A constant such as
 *       FOO_TTL_MS checked against a number is not a measurement and is not counted;
 *   D4. `vi.waitFor(` whose call (up to its closing parenthesis) names no `timeout`: a wait that leaves its limit to
 *       tests/vitest-setup.ts (five seconds, stretched with load; vitest's own default is 1 s). This is a
 *       heuristic: the word `timeout` anywhere in the callback hides a default wait, and parentheses inside a
 *       string in the call can end or extend the call text early or late.
 * A limit given by an identifier or an expression (waitDeadlineMs(3000), LIMIT + MARGIN) is never counted.
 */

export const DEADLINE_FLOOR_MS = 50;
const LOOKBACK = 8;

const NUM = '(\\d[\\d_]*)';
const TIMEOUT_KEY = new RegExp(`\\btimeout\\s*:\\s*${NUM}\\s*[,}\\n]`);
const TIMEOUT_KEY_EOL = new RegExp(`\\btimeout\\s*:\\s*${NUM}\\s*$`);
const PROCESS_CALL = /\b(?:exec|execSync|execFile|execFileSync|spawn|spawnSync)\s*\(/;
const TIMEOUT_DEFAULT = new RegExp(`\\b\\w*[Tt]imeout\\w*\\s*=[^;(]*\\?\\?\\s*${NUM}\\s*;`);
const LESS_THAN = new RegExp(`\\.toBeLessThan(?:OrEqual)?\\(\\s*${NUM}\\s*\\)`);
// `\bms\b` with /i still skips a constant such as FOO_TTL_MS (`_` is a word character, so there is no boundary).
const MEASURES_TIME = /Date\.now\(\)|performance\.now\(\)|process\.hrtime|elapsed|duration|took|\bms\b/i;
const VI_WAIT_FOR = /\bvi\.waitFor\s*\(/g;

const num = (s: string): number => Number(s.replace(/_/g, ''));

/** The text of a call from its opening parenthesis to the matching close (or the end of the text). */
function callText(text: string, openParen: number): string {
  let depth = 0;
  for (let i = openParen; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return text.slice(openParen, i + 1);
  }
  return text.slice(openParen);
}

/** Per-line deadline kinds, for tests and reports. */
export function fixedDeadlineLines(text: string): Array<{ line: number; kind: 'D1' | 'D2' | 'D3' | 'D4' }> {
  const lines = text.split('\n');
  const skip = (i: number): boolean => {
    const t = lines[i].trim();
    return t.startsWith('//') || t.startsWith('/*') || t.startsWith('*') || lines[i].includes('fixed-deadline-ok:');
  };
  const out: Array<{ line: number; kind: 'D1' | 'D2' | 'D3' | 'D4' }> = [];
  const counted = new Set<number>();
  const add = (i: number, kind: 'D1' | 'D2' | 'D3' | 'D4'): void => {
    if (counted.has(i) || skip(i)) return;
    counted.add(i);
    out.push({ line: i + 1, kind });
  };
  lines.forEach((line, i) => {
    const key = TIMEOUT_KEY.exec(line) ?? TIMEOUT_KEY_EOL.exec(line);
    if (key && num(key[1]) >= DEADLINE_FLOOR_MS
      && lines.slice(Math.max(0, i - LOOKBACK), i + 1).some((l) => PROCESS_CALL.test(l))) add(i, 'D1');
    const def = TIMEOUT_DEFAULT.exec(line);
    if (def && num(def[1]) >= DEADLINE_FLOOR_MS) add(i, 'D2');
    const lt = LESS_THAN.exec(line);
    if (lt && num(lt[1]) >= DEADLINE_FLOOR_MS && MEASURES_TIME.test(line.slice(0, lt.index))) add(i, 'D3');
  });
  // D4 spans lines: find each vi.waitFor call, read to its close, and count it on its first line.
  const starts: number[] = [];
  let acc = 0;
  for (const l of lines) { starts.push(acc); acc += l.length + 1; }
  for (const m of text.matchAll(VI_WAIT_FOR)) {
    const open = (m.index ?? 0) + m[0].length - 1;
    if (/\btimeout\b/.test(callText(text, open))) continue;
    let li = starts.length - 1;
    while (li > 0 && starts[li] > (m.index ?? 0)) li--;
    add(li, 'D4');
  }
  return out.sort((a, b) => a.line - b.line);
}

export function countFixedDeadlines(text: string): number {
  return fixedDeadlineLines(text).length;
}
