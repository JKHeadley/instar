/**
 * Pre-push rule tests: the always-run list, its parser, the ranking that keeps the list honest,
 * and the wiring that makes the hook actually run it.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parseRuleTestList, pickCanonicalRemote, rankFailedTestFiles, unionRuleTestLists } from '../../scripts/lib/rule-tests.mjs';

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

describe('unionRuleTestLists', () => {
  it('runs main\'s rules even when the branch predates their enrollment', () => {
    const r = unionRuleTestLists({ baseText: list([entry('tests/unit/rule-a.test.ts'), entry('tests/unit/rule-b.test.ts')]), headText: list([entry('tests/unit/rule-a.test.ts')]) });
    expect(r).toEqual({ files: ['tests/unit/rule-a.test.ts', 'tests/unit/rule-b.test.ts'], problems: [], usable: true });
  });

  it('keeps a rule only the branch adds, and names each side\'s problems', () => {
    const r = unionRuleTestLists({ baseText: null, headText: list([entry('tests/unit/new-rule.test.ts')]) });
    expect(r.files).toEqual(['tests/unit/new-rule.test.ts']);
    expect(r.usable).toBe(true);
    expect(r.problems).toEqual(['main: no tests/rule-tests.json']);
  });

  it('is unusable only when neither side parses, and checks existence against the merged tree', () => {
    expect(unionRuleTestLists({ baseText: '{bad', headText: null }).usable).toBe(false);
    const r = unionRuleTestLists({ baseText: list([entry('tests/unit/gone.test.ts')]), headText: null, exists: () => false });
    expect(r.files).toEqual([]);
    expect(r.problems[0]).toMatch(/^main: entry 0: .*does not exist/);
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

  it('lists no test that opens the papers the throwaway checkout leaves out (it would see them missing)', () => {
    const constant = read('scripts/pre-push-rule-tests.mjs').match(/const PAPERS = \[([^\]]+)\]/);
    const papers = [...(constant?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(papers).toHaveLength(3);
    // A path is a string that STARTS with the folder, or its last segment alone (path.join). Prose that mentions it is fine.
    const opens = (text: string) => papers.filter((dir) => ["'", '"', '`'].some((q) =>
      text.includes(`${q}${dir}`) || text.includes(`${q}${path.posix.basename(dir)}${q}`)));
    expect(opens("path.join(ROOT, 'upgrades', 'side-effects')")).toEqual(['upgrades/side-effects']);
    expect(opens("read('.instar/instar-dev-traces/a.json')")).toEqual(['.instar/instar-dev-traces']);
    for (const file of parseRuleTestList(read('tests/rule-tests.json')).files) expect(opens(read(file)), file).toEqual([]);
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

  it('the runner checks the merged tree with main\'s list and refuses when it cannot reach a result (CMT-2925)', () => {
    const runner = read('scripts/pre-push-rule-tests.mjs');
    expect(runner).toContain("'--config', 'vitest.push.config.ts'");
    expect(runner).toContain('INSTAR_PRE_PUSH_RULES_SKIP');
    expect(runner).toContain("'merge-tree', '--write-tree'");
    expect(runner).toContain('unionRuleTestLists');
    // fail closed: the only passes are a passing run, all commits passing, and a deletion-only push
    expect(runner).not.toContain('PRE_PUSH_RULE_TESTS_RESULT=VERIFY');
    expect(runner.match(/return 0;/g)).toHaveLength(3);
    expect(runner).toContain('if (result.status === 0) return 0;');
    expect(runner).toContain("only deletions are being pushed");
    expect(runner).not.toMatch(/process\.exit\(1\)/);
    expect(runner).toContain('timeout: RUN_TIMEOUT_MS');
    // an exception while preparing the checkout refuses with a reason instead of a stack trace
    expect(runner).toContain('the merged checkout could not be prepared');
    // its own temp folder and only its own worktree registration are removed in a finally;
    // `git worktree prune` would touch every worktree of a shared repository
    expect(runner.indexOf('fs.rmSync(tmp')).toBeGreaterThan(runner.indexOf('} finally {'));
    expect(runner).toContain('unregister(commonDir, checkout)');
    expect(runner).not.toContain("'worktree', 'prune'");
    // the merge target is the canonical main, and the rule tests skip the dist build
    expect(runner).toContain('pickCanonicalRemote');
    expect(runner).toContain("INSTAR_RULE_TESTS_NO_BUILD: '1'");
    expect(read('tests/setup/build-dist.globalSetup.ts')).toContain("process.env.INSTAR_RULE_TESTS_NO_BUILD === '1'");
  });
});

describe('pickCanonicalRemote (CMT-2925 review: a fork main can be months old)', () => {
  const v = (rows: string[]) => rows.map((r) => `${r} (fetch)\n${r} (push)`).join('\n');
  it('picks the remote that points at JKHeadley/instar, never a fork', () => {
    expect(pickCanonicalRemote(v(['fork\thttps://github.com/EchoOfDawn/instar.git', 'JKHeadley\thttps://github.com/JKHeadley/instar.git']))).toBe('JKHeadley');
    expect(pickCanonicalRemote(v(['fork\thttps://github.com/EchoOfDawn/instar.git']))).toBeNull();
  });
  it('accepts ssh and https forms and prefers JKHeadley, then origin', () => {
    expect(pickCanonicalRemote(v(['x\tgit@github.com:JKHeadley/instar.git']))).toBe('x');
    expect(pickCanonicalRemote(v(['z\thttps://github.com/JKHeadley/instar', 'origin\thttps://github.com/JKHeadley/instar.git']))).toBe('origin');
    expect(pickCanonicalRemote(v(['origin\thttps://github.com/JKHeadley/instar.git', 'JKHeadley\tgit@github.com:JKHeadley/instar.git']))).toBe('JKHeadley');
  });
  it('does not match a look-alike repository name', () => {
    expect(pickCanonicalRemote(v(['o\thttps://github.com/JKHeadley/instar-extras.git']))).toBeNull();
  });
});
