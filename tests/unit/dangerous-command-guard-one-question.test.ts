/**
 * The guard asks one combined grep ahead of each of its two pattern loops and skips the loop only when nothing in
 * the list can match. Before, every ordinary command started one grep per pattern. These cases hold the gain and
 * the conditions for a skip, on all three writers: the loop's second check, one shared list, and a clean "no match".
 *
 * Command text is built from parts so this file never holds a destructive command as plain text.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { createGuardFixture, HARD_RESET, RM, WRITERS, type Writer } from '../helpers/dangerousCommandGuardAnchorCases.js';

const ctx = createGuardFixture(WRITERS);
const realGrep = spawnSync('sh', ['-c', 'command -v grep'], { encoding: 'utf8' }).stdout.trim();

/** A folder ahead of PATH whose grep first runs `body`, then the real one. */
function withGrep(name: string, body: string): Record<string, string> {
  const bin = path.join(ctx.dir, name);
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, 'grep'), `#!/bin/sh\n${body}\nexec ${realGrep} "$@"\n`, { mode: 0o755 });
  return { PATH: `${bin}${path.delimiter}${process.env.PATH ?? ''}` };
}

/** Only the combined question carries more than one -e, so its fifth argument exists. */
const ONLY_COMBINED = (action: string) => `if [ "$#" -ge 5 ]; then ${action}; fi`;

/** Runs a changed copy of one writer's guard. */
function runChanged(writer: Writer, from: string, to: string, command: string) {
  const original = ctx.scripts[writer]!;
  const text = fs.readFileSync(original, 'utf8');
  expect(text.split(from)).toHaveLength(2);
  const changed = path.join(ctx.dir, `${writer}-changed.sh`);
  fs.writeFileSync(changed, text.replace(from, () => to));
  ctx.scripts[writer] = changed;
  try { return ctx.run(writer, command); } finally { ctx.scripts[writer] = original; }
}

describe.each(WRITERS)('%s guard: one question ahead of each pattern loop', (writer) => {
  it('an ordinary command asks each list once, not once per pattern', () => {
    const log = path.join(ctx.dir, `${writer}-grep.log`);
    const env = withGrep(`${writer}-count`, `{ printf '%s\\t' "$@"; echo; } >> '${log}'`);
    expect(ctx.run(writer, 'echo hello', env).status).toBe(0);
    const calls = fs.readFileSync(log, 'utf8').trim().split('\n').map((line) => line.split('\t').filter(Boolean));
    const patterns = (call: string[]) => call.filter((_, i) => call[i - 1] === '-e');
    const combined = calls.filter((call) => patterns(call).length > 1);
    expect(combined.map(([flags]) => flags)).toEqual(['-qi', '-qiE']);
    // Other checks of the guard search on their own too; none may repeat a pattern of the two lists.
    const listed = new Set(combined.flatMap(patterns));
    expect(listed.size).toBeGreaterThanOrEqual(20);
    expect(calls.filter((call) => patterns(call).length === 1 && listed.has(patterns(call)[0]!))).toEqual([]);
  });

  it.each([
    ['a quoted folder', `env X=1 ${RM} '.'`],
    ['a reset split into list items', `python3 -c 'import subprocess; subprocess.run(${JSON.stringify(HARD_RESET.split(' '))})'`],
  ])('still refuses what only the second check sees: %s', (_name, command) => {
    const result = ctx.run(writer, command);
    expect(result.status, result.stderr).toBe(2);
    expect(result.stderr).toContain('BLOCKED: Potentially destructive');
  });

  it.each([
    ['ALWAYS_BLOCK_PATTERNS', 'BLOCKED: Catastrophic'],
    ['RISKY_PATTERNS', 'BLOCKED: Potentially destructive'],
  ])('a pattern added to %s is asked too', (list, refusal) => {
    const result = runChanged(writer, `\n${list}=(`, `\n${list}=("frobnicate everything" `, 'frobnicate everything now');
    expect(result.status, result.stderr).toBe(2);
    expect(result.stderr).toContain(`${refusal} command detected: frobnicate everything`);
  });

  it('a combined question that ends in an error leaves the loop to decide', () => {
    const result = ctx.run(writer, HARD_RESET, withGrep(`${writer}-error`, ONLY_COMBINED('exit 2')));
    expect(result.status, result.stderr).toBe(2);
    expect(result.stderr).toContain('BLOCKED: Potentially destructive');
  });

  it('a "no match" from an input that could not be written leaves the loop to decide', () => {
    const setup = path.join(ctx.dir, `${writer}-echo.sh`);
    fs.writeFileSync(setup, 'echo() { builtin echo "$@"; return 1; }\n');
    const env = { ...withGrep(`${writer}-no-match`, ONLY_COMBINED('exit 1')), BASH_ENV: setup };
    const result = ctx.run(writer, HARD_RESET, env);
    expect(result.status, result.stderr).toBe(2);
    expect(result.stderr).toContain('BLOCKED: Potentially destructive');
  });
});
