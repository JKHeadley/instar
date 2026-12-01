/**
 * Pre-push rule tests: the always-run list, its parser, the ranking that keeps the list honest,
 * and the wiring that makes the hook actually run it.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parseRuleTestList, rankFailedTestFiles } from '../../scripts/lib/rule-tests.mjs';

const ROOT = path.resolve(__dirname, '..', '..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf-8');
const entry = (file: string, why = 'because') => ({ file, why });
const list = (tests: unknown[]) => JSON.stringify({ version: 1, tests });

describe('parseRuleTestList', () => {
  it('accepts unit and integration test files that exist and carry a reason', () => {
    const r = parseRuleTestList(list([entry('tests/unit/a.test.ts'), entry('tests/integration/b.test.ts')]));
    expect(r).toEqual({ files: ['tests/unit/a.test.ts', 'tests/integration/b.test.ts'], problems: [], usable: true });
  });

  it('reports an unparseable or misshapen list as unusable, never as an empty list', () => {
    expect(parseRuleTestList('{not json').usable).toBe(false);
    expect(parseRuleTestList('{not json').problems[0]).toMatch(/not valid JSON/);
    expect(parseRuleTestList(JSON.stringify({ tests: 'x' })).usable).toBe(false);
    expect(parseRuleTestList(JSON.stringify([])).usable).toBe(false);
  });

  it('refuses each bad entry by name and keeps the good ones', () => {
    const r = parseRuleTestList(list([
      entry('tests/unit/good.test.ts'),
      entry('tests/e2e/slow.test.ts'),
      entry('src/core/thing.ts'),
      entry('tests/unit/../../etc/passwd.test.ts'),
      entry('tests/unit/good.test.ts'),
      { file: 'tests/unit/no-reason.test.ts' },
      { why: 'no file' },
      entry('tests/unit/missing.test.ts'),
    ]), { exists: (f) => f !== 'tests/unit/missing.test.ts' });
    expect(r.files).toEqual(['tests/unit/good.test.ts']);
    expect(r.usable).toBe(true);
    expect(r.problems).toHaveLength(7);
    expect(r.problems.join('\n')).toMatch(/slow\.test\.ts" is not a test file under tests\/unit or tests\/integration/);
    expect(r.problems.join('\n')).toMatch(/listed twice/);
    expect(r.problems.join('\n')).toMatch(/has no "why"/);
    expect(r.problems.join('\n')).toMatch(/missing "file"/);
    expect(r.problems.join('\n')).toMatch(/missing\.test\.ts" does not exist/);
  });
});

describe('rankFailedTestFiles', () => {
  const at = (iso: string) => Date.parse(iso);
  const fail = (pr: number, files: string[], startedAt = '2026-11-28T10:00:00Z', extra: Record<string, unknown> = {}) =>
    ({ pr, outcome: 'failure', startedAt, failedFiles: files, ...extra });

  it('ranks by distinct pull requests, then by runs, and marks listed files', () => {
    const r = rankFailedTestFiles([
      fail(1, ['tests/unit/rule.test.ts']), fail(2, ['tests/unit/rule.test.ts']), fail(3, ['tests/unit/rule.test.ts']),
      fail(4, ['tests/unit/flaky.test.ts']), fail(4, ['tests/unit/flaky.test.ts']), fail(4, ['tests/unit/flaky.test.ts']),
      fail(5, ['tests/unit/flaky.test.ts', 'tests/unit/other.test.ts']),
    ], { sinceMs: at('2026-11-21T00:00:00Z'), listed: ['tests/unit/rule.test.ts'] });
    expect(r.failedRunsConsidered).toBe(7);
    expect(r.rows).toEqual([
      { file: 'tests/unit/rule.test.ts', runs: 3, pullRequests: 3, listed: true },
      { file: 'tests/unit/flaky.test.ts', runs: 4, pullRequests: 2, listed: false },
      { file: 'tests/unit/other.test.ts', runs: 1, pullRequests: 1, listed: false },
    ]);
  });

  it('ignores passes, main-branch runs, runs outside the window, and failures that named no file', () => {
    const r = rankFailedTestFiles([
      { pr: 1, outcome: 'success', startedAt: '2026-11-28T10:00:00Z', failedFiles: ['tests/unit/x.test.ts'] },
      fail(2, ['tests/unit/x.test.ts'], '2026-11-28T10:00:00Z', { kind: 'main' }),
      fail(3, ['tests/unit/x.test.ts'], '2026-11-01T10:00:00Z'),
      fail(4, []),
      { pr: 5, outcome: 'failure', startedAt: 'not a date', failedFiles: ['tests/unit/x.test.ts'] },
      null as unknown as Record<string, unknown>,
    ], { sinceMs: at('2026-11-21T00:00:00Z') });
    expect(r).toEqual({ rows: [], failedRunsConsidered: 0 });
  });

  it('counts a run exactly on the window boundary and drops one a millisecond before it', () => {
    const since = at('2026-11-21T00:00:00.000Z');
    const r = rankFailedTestFiles([
      fail(1, ['tests/unit/edge.test.ts'], '2026-11-21T00:00:00.000Z'),
      fail(2, ['tests/unit/edge.test.ts'], '2026-11-20T23:59:59.999Z'),
    ], { sinceMs: since });
    expect(r.rows).toEqual([{ file: 'tests/unit/edge.test.ts', runs: 1, pullRequests: 1, listed: false }]);
  });
});

describe('the shipped rule-test list and its wiring', () => {
  it('lists only real files, with no problems', () => {
    const r = parseRuleTestList(read('tests/rule-tests.json'), { exists: (f) => fs.existsSync(path.join(ROOT, f)) });
    expect(r.problems).toEqual([]);
    expect(r.usable).toBe(true);
    expect(r.files.length).toBeGreaterThan(0);
  });

  it('lists no file the push configuration excludes (an excluded file would silently not run)', () => {
    const r = parseRuleTestList(read('tests/rule-tests.json'));
    const pushConfig = read('vitest.push.config.ts');
    // FLAKY_TESTS holds exact paths and folder globs such as 'tests/unit/threadline/**'.
    const excluded = [...pushConfig.matchAll(/'(tests\/[^']+)'/g)].map((m) => m[1]);
    for (const file of r.files) {
      expect(excluded, file).not.toContain(file);
      for (const glob of excluded.filter((e) => e.endsWith('/**'))) expect(file.startsWith(glob.slice(0, -2)), `${file} under ${glob}`).toBe(false);
    }
  });

  it('the pre-push hook runs the rule tests beside the smoke tier, before the smoke tests', () => {
    const hook = read('.husky/pre-push');
    const call = hook.indexOf('node scripts/pre-push-rule-tests.mjs || exit 1');
    expect(call).toBeGreaterThan(-1);
    expect(call).toBeGreaterThan(hook.indexOf('TEST_CMD="npm run test:smoke"'));
    expect(call).toBeLessThan(hook.indexOf('for attempt in $(seq 1 "$MAX_ATTEMPTS")'));
    // after the documented global opt-out, so INSTAR_PRE_PUSH_SKIP still skips everything
    expect(call).toBeGreaterThan(hook.indexOf('INSTAR_PRE_PUSH_SKIP=1 — skipping pre-push tests'));
  });

  it('the runner blocks only on a reported failure and says so when it could not run', () => {
    const runner = read('scripts/pre-push-rule-tests.mjs');
    expect(runner).toContain("'--config', 'vitest.push.config.ts'");
    expect(runner).toContain('INSTAR_PRE_PUSH_RULES_SKIP');
    expect(runner).toContain('RULE TESTS NOT RUN');
    expect(runner).toContain('PRE_PUSH_RULE_TESTS_RESULT=VERIFY');
    // the only failing result is after a non-empty list of failed files, and the temp folder is
    // removed before the process exits (process.exit inside try would skip the finally)
    expect(runner.match(/return 1;/g)).toHaveLength(1);
    expect(runner).not.toMatch(/process\.exit\(1\)/);
    expect(runner.indexOf('fs.rmSync(reportDir')).toBeLessThan(runner.indexOf('process.exit(code)'));
    expect(runner).toContain('timeout: RUN_TIMEOUT_MS');
  });
});
