// safe-git-allow: builds a throwaway git repository under os.tmpdir() as the fixture; never touches the real checkout.
/**
 * The pre-push rule-test runner, driven for real in a throwaway git repo (CMT-2925). Only the test
 * runner is replaced: a stand-in `npx` on PATH records where and on what it was run, and answers
 * pass, fail with a named file, or fail with no result. Proves: a branch that predates a rule's
 * enrollment still runs main's rule, on the merged tree; a branch that no longer merges is refused;
 * and every way of not reaching a verdict refuses the push instead of letting it go.
 */
import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';

const RUNNER = path.resolve(__dirname, '..', '..', 'scripts', 'pre-push-rule-tests.mjs');
const dirs: string[] = [];
afterAll(() => { for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/pre-push-rule-tests-merged.test.ts' }); });

const RULE = 'tests/unit/rule.test.ts';
const PAPERS = ['upgrades/side-effects/a.md', '.instar/instar-dev-decisions/b.json', '.instar/instar-dev-traces/c.json'];
const ruleList = (files: string[]) => JSON.stringify({ version: 1, tests: files.map((file) => ({ file, why: 'test' })) });

function setup(opts: { enrollOnMain: boolean; branchEditsReadme?: string; mainEditsReadme?: string; nodeModulesInParent?: boolean }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prepush-rules-'));
  dirs.push(root);
  const repo = path.join(root, 'repo');
  fs.mkdirSync(path.join(repo, 'tests', 'unit'), { recursive: true });
  // The runner needs node_modules/.bin/vitest in the repository or a folder above it (agent worktrees
  // share the parent's), and links that folder into the merged checkout.
  const nm = path.join(opts.nodeModulesInParent ? root : repo, 'node_modules', '.bin');
  fs.mkdirSync(nm, { recursive: true });
  fs.writeFileSync(path.join(nm, 'vitest'), '');
  fs.writeFileSync(path.join(repo, '.gitignore'), 'node_modules\n');
  const g = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf-8' }).trim();
  g('init', '-q', '-b', 'main');
  g('config', 'user.email', 't@example.com'); g('config', 'user.name', 't'); g('config', 'commit.gpgsign', 'false');
  fs.writeFileSync(path.join(repo, 'README.md'), 'base\n');
  fs.writeFileSync(path.join(repo, 'vitest.push.config.ts'), 'export default {};\n');
  for (const file of PAPERS.concat('upgrades/next/note.md')) {
    fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
    fs.writeFileSync(path.join(repo, file), 'x\n');
  }
  g('add', '-A'); g('commit', '-q', '-m', 'base');
  const forkPoint = g('rev-parse', 'HEAD');
  // main moves on: the rule is enrolled after the branch was cut.
  fs.writeFileSync(path.join(repo, RULE), '// rule\n');
  if (opts.enrollOnMain) fs.writeFileSync(path.join(repo, 'tests', 'rule-tests.json'), ruleList([RULE]));
  if (opts.mainEditsReadme) fs.writeFileSync(path.join(repo, 'README.md'), opts.mainEditsReadme);
  g('add', '-A'); g('commit', '-q', '-m', 'main: enroll rule');
  g('update-ref', 'refs/remotes/origin/main', g('rev-parse', 'HEAD'));
  // the branch, cut before the enrollment
  g('checkout', '-q', '-b', 'feature', forkPoint);
  fs.writeFileSync(path.join(repo, 'feature.txt'), 'x\n');
  if (opts.branchEditsReadme) fs.writeFileSync(path.join(repo, 'README.md'), opts.branchEditsReadme);
  g('add', '-A'); g('commit', '-q', '-m', 'feature');
  // stand-in test runner
  const bin = path.join(root, 'bin');
  fs.mkdirSync(bin);
  const log = path.join(root, 'npx.log');
  writeStandInScript(path.join(bin, 'npx'), `#!/bin/sh\nexec node '${bin}/npx.cjs' "$@"\n`);
  fs.writeFileSync(path.join(bin, 'npx.cjs'), `const fs = require('node:fs'); const path = require('node:path');
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ cwd: process.cwd(), args, hasRule: fs.existsSync(${JSON.stringify(RULE)}), hasVitest: fs.existsSync('node_modules/.bin/vitest'), papers: ${JSON.stringify(PAPERS)}.filter((f) => fs.existsSync(f)), note: fs.existsSync('upgrades/next/note.md'), changed: require('node:child_process').execFileSync('git', ['status', '--porcelain'], { encoding: 'utf-8' }), noBuild: process.env.INSTAR_RULE_TESTS_NO_BUILD }) + '\\n');
const flag = args.find((a) => a.startsWith('--outputFile.json=')) || '';
const out = flag.slice(flag.indexOf('=') + 1);
const mode = process.env.FAKE_MODE;
if (mode === 'pass') process.exit(0);
if (mode === 'fail' && out) fs.writeFileSync(out, JSON.stringify({ testResults: [{ name: path.join(process.cwd(), ${JSON.stringify(RULE)}), status: 'failed', assertionResults: [{ status: 'failed' }] }] }));
process.exit(1);
`);
  const run = (mode: string, env: Record<string, string> = {}, input = '', cwd = repo) => {
    const base: NodeJS.ProcessEnv = { ...process.env };
    // An outer skip switch (e.g. a push made with it set) must not decide these tests.
    delete base.INSTAR_PRE_PUSH_RULES_SKIP;
    return spawnSync('node', [RUNNER], {
      cwd, encoding: 'utf-8', input,
      env: { ...base, PATH: `${bin}${path.delimiter}${process.env.PATH}`, FAKE_MODE: mode, ...env },
    });
  };
  const calls = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf-8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
  const worktrees = () => g('worktree', 'list', '--porcelain').split('\n').filter((l) => l.startsWith('worktree ')).length;
  return { repo, run, calls, worktrees, g };
}

// Each case makes a repository and runs real git about twenty times: give it room on a loaded machine.
describe('pre-push rule tests run main\'s list on the merged tree (CMT-2925)', { timeout: 30_000 }, () => {
  it('a branch that predates the enrollment still runs the rule, on the merged tree, and passes', () => {
    const t = setup({ enrollOnMain: true });
    const r = t.run('pass');
    expect(r.status, r.stderr).toBe(0);
    const [call] = t.calls();
    expect(call.args).toContain(RULE);
    expect(call.hasRule).toBe(true); // the rule file exists where it ran: the merged tree, not the branch
    // it ran in the throwaway checkout (already removed, so compare names, not real paths)
    expect(call.cwd).toContain('instar-pre-push-rules-');
    expect(call.cwd).not.toContain(t.repo);
    expect(r.stdout).toMatch(/merged with origin\/main/);
    expect(call.noBuild).toBe('1'); // no dist build inside the throwaway checkout
    expect(t.worktrees()).toBe(1); // the temporary checkout and its registration are gone
  });

  it('leaves the papers of old changes out of the throwaway checkout, and nothing else', () => {
    const t = setup({ enrollOnMain: true });
    const config = t.g('config', '--local', '--list');
    const r = t.run('pass');
    expect(r.status, r.stderr).toBe(0);
    const [call] = t.calls();
    expect(call.papers).toEqual([]);
    expect(call.note).toBe(true); // release notes beside them are still there
    expect(call.changed).not.toMatch(/^.?D/m); // git does not report the left-out files as deleted
    expect(PAPERS.every((f) => fs.existsSync(path.join(t.repo, f)))).toBe(true); // the author's own copy is untouched
    expect(t.g('config', '--local', '--list')).toBe(config); // and so is the shared git configuration
  });

  it('a push from a linked worktree leaves the author\'s index alone (git hands the hook GIT_DIR)', () => {
    const t = setup({ enrollOnMain: true });
    const linked = path.join(t.repo, 'linked');
    t.g('worktree', 'add', '-q', '--detach', linked, 'feature');
    const g = (...args: string[]) => execFileSync('git', args, { cwd: linked, encoding: 'utf-8' }).trim();
    fs.writeFileSync(path.join(linked, 'staged.txt'), 'not committed yet\n');
    g('add', 'staged.txt');
    const gitDir = g('rev-parse', '--absolute-git-dir');
    const before = g('ls-files', '-s', '-t');
    const r = t.run('pass', { GIT_DIR: gitDir }, '', linked);
    expect(r.status, r.stderr).toBe(0);
    expect(t.calls()[0].hasRule).toBe(true);
    expect(t.calls()[0].papers).toEqual([]);
    expect(g('ls-files', '-s', '-t')).toBe(before);
    expect(fs.existsSync(path.join(gitDir, 'info', 'sparse-checkout'))).toBe(false);
    expect(t.worktrees()).toBe(2); // the repository and the author's linked worktree, nothing of the check
  });

  it('finds the test runner in a parent folder, as agent worktrees do, and links it into the merged checkout', () => {
    const t = setup({ enrollOnMain: true, nodeModulesInParent: true });
    const r = t.run('pass');
    expect(r.status, r.stderr).toBe(0);
    expect(t.calls()[0].hasVitest).toBe(true);
  });

  it('refuses, naming why, when no node_modules with vitest exists anywhere above', () => {
    const t = setup({ enrollOnMain: true });
    SafeFsExecutor.safeRmSync(path.join(t.repo, 'node_modules'), { recursive: true, force: true, operation: 'tests/integration/pre-push-rule-tests-merged.test.ts' });
    const r = t.run('pass');
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/no node_modules with vitest/);
  });

  it('a push of only branch deletions checks nothing and passes', () => {
    const t = setup({ enrollOnMain: false });
    const zero = '0'.repeat(40);
    const r = t.run('pass', {}, `(delete) ${zero} refs/heads/old ${t.g('rev-parse', 'HEAD')}\n`);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/only deletions/);
    expect(t.calls()).toEqual([]);
  });

  it('a branch pushed with its annotated tag is one commit, checked once (round-2 review: the tag object was refused)', () => {
    const t = setup({ enrollOnMain: true });
    const head = t.g('rev-parse', 'HEAD');
    t.g('tag', '-a', 'v1', '-m', 'v1');
    const tagObject = t.g('rev-parse', 'v1');
    expect(tagObject).not.toBe(head);
    const z = '0'.repeat(40);
    const r = t.run('pass', {}, `refs/heads/feature ${head} refs/heads/feature ${z}\nrefs/tags/v1 ${tagObject} refs/tags/v1 ${z}\n`);
    expect(r.status, r.stderr).toBe(0);
    expect(t.calls()).toHaveLength(1);
  });

  it('judges the commit being pushed, not whatever is checked out', () => {
    const t = setup({ enrollOnMain: true });
    const feature = t.g('rev-parse', 'HEAD');
    t.g('checkout', '-q', 'main');
    const r = t.run('pass', {}, `refs/heads/feature ${feature} refs/heads/feature ${'0'.repeat(40)}\n`);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(new RegExp(`commit ${feature.slice(0, 12)} merged with origin/main`));
  });

  it('refuses when the rule fails on the merged tree, naming the file', () => {
    const t = setup({ enrollOnMain: true });
    const r = t.run('fail');
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/1 rule test file failed on this change merged with origin\/main/);
    expect(r.stderr).toContain(RULE);
    expect(t.worktrees()).toBe(1);
  });

  it('refuses when the runner stops without naming a failure (it used to let the push go)', () => {
    const t = setup({ enrollOnMain: true });
    const r = t.run('crash');
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/RULE TESTS DID NOT REACH A RESULT \(exit 1\)/);
  });

  it('refuses when neither main nor the branch has a usable list (it used to let the push go)', () => {
    const t = setup({ enrollOnMain: false });
    const r = t.run('pass');
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/RULE TESTS NOT RUN — neither origin\/main nor this change has a usable/);
    expect(t.calls()).toEqual([]);
  });

  it('refuses a branch that no longer merges with main, before running anything', () => {
    const t = setup({ enrollOnMain: true, mainEditsReadme: 'main side\n', branchEditsReadme: 'branch side\n' });
    const r = t.run('pass');
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/no longer merges cleanly with origin\/main/);
    expect(t.calls()).toEqual([]);
  });

  it('the logged opt-out still skips', () => {
    const t = setup({ enrollOnMain: false });
    const r = t.run('pass', { INSTAR_PRE_PUSH_RULES_SKIP: '1' });
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/INSTAR_PRE_PUSH_RULES_SKIP=1/);
  });
});
