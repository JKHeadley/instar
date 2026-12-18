/**
 * The fixed-wait counter shared by tests/unit/test-fixed-wait-ratchet.test.ts and
 * scripts/landing-preflight.mjs. One definition, so the preflight can never judge a head
 * differently from the ratchet the full run applies.
 *
 * A fixed wait is a real-time sleep of at least FIXED_WAIT_FLOOR_MS outside a polling loop.
 * Comments, lines marked `fixed-wait-ok: <reason>`, poll ticks under a loop header in the
 * previous LOOKBACK lines, and timers that do not resolve a waiting promise are not counted.
 */

export const FIXED_WAIT_FLOOR_MS = 50;
const SET_TIMEOUT = /setTimeout\(\s*([A-Za-z_$][\w$]*)\s*,\s*(\d[\d_]*)\s*\)/;
const RESOLVE_NAMES = new Set(['r', 'res', 'resolve', 'done']);
const ARROW_RESOLVE = /setTimeout\(\s*\(\)\s*=>\s*(?:r|res|resolve|done)\([^,()]*\)\s*,\s*(\d[\d_]*)\s*\)/;
const SLEEP_CALL = /(?:^|[^\w$.])(?:sleep|delay)\(\s*(\d[\d_]*)\s*\)/;
const LOOP_HEADER = /\b(?:while|for)\s*\(|\bdo\s*\{/;
const LOOKBACK = 3;

/** The ratchet's own file and its baseline, both paths from the repository root. */
export const FIXED_WAIT_RATCHET_SELF = 'tests/unit/test-fixed-wait-ratchet.test.ts';
export const FIXED_WAIT_BASELINE = 'tests/unit/test-fixed-wait-ratchet.baseline.json';

function waitMs(line) {
  const st = SET_TIMEOUT.exec(line);
  if (st && (line.includes('new Promise') || RESOLVE_NAMES.has(st[1]))) return Number(st[2].replace(/_/g, ''));
  const ar = ARROW_RESOLVE.exec(line);
  if (ar && line.includes('new Promise')) return Number(ar[1].replace(/_/g, ''));
  const sl = SLEEP_CALL.exec(line);
  if (sl) return Number(sl[1].replace(/_/g, ''));
  return null;
}

/** The number of fixed real-time waits in one test file's text. */
export function countFixedWaits(text) {
  const lines = String(text).split('\n');
  let n = 0;
  lines.forEach((line, i) => {
    const t = line.trim();
    if (t.startsWith('//') || t.startsWith('/*') || t.startsWith('*')) return;
    if (line.includes('fixed-wait-ok:')) return;
    const ms = waitMs(line);
    if (ms === null || ms < FIXED_WAIT_FLOOR_MS) return;
    if (lines.slice(Math.max(0, i - LOOKBACK), i + 1).some((l) => LOOP_HEADER.test(l))) return;
    n++;
  });
  return n;
}

/**
 * Whether a repository path is one the ratchet counts: a `.test.ts` file under tests/,
 * not inside a `fixtures` or `node_modules` directory at any depth, and not the ratchet itself.
 */
export function isRatchetedTestPath(rel) {
  if (!rel.startsWith('tests/') || !rel.endsWith('.test.ts') || rel === FIXED_WAIT_RATCHET_SELF) return false;
  const dirs = rel.split('/').slice(1, -1);
  return !dirs.includes('fixtures') && !dirs.includes('node_modules');
}

/**
 * Compare counted files with a baseline `{ total, perFile }`. A file above its baseline (a file
 * missing from the baseline counts as 0) is `over`; below it is `under`. The same rule as the ratchet.
 */
export function judgeFixedWaits(counts, baseline) {
  const over = [];
  const under = [];
  for (const [rel, count] of counts) {
    const base = baseline.perFile[rel] ?? 0;
    if (count > base) over.push(`${rel}: ${count} fixed waits, baseline ${base}`);
    else if (count < base) under.push(`${rel}: ${count} fixed waits, baseline ${base}`);
  }
  return { over, under };
}
