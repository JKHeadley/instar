#!/usr/bin/env node
// safe-git-allow: pre-push rule-test runner — removes only what it made: its own mkdtemp folder under
//   os.tmpdir() (report + merged-tree checkout) and that checkout's own worktree registration.
// Pre-push rule tests: run the rule-test list before every push, against the change MERGED WITH MAIN.
//
// Why: the smoke tier picks tests by following imports from the changed files. Tests that scan the
// repository as text (baseline counts, coverage registries) import nothing a change touches, so the
// smoke tier never ran them, and they failed a full verify run 20 minutes later for a reason the
// author could have seen in a second (45 such failed runs in nine days, 21 to 29 Nov 2026).
//
// Why merged with main, with main's list (CMT-2925, 7 Dec 2026): after this check existed, 25 verify
// runs (3 to 5 Dec) still failed a listed rule. In 20 the branch predated the rule's enrollment, so it
// never ran; in 4 of the other 5 the branch was 1 to 88 commits behind main, so the rule passed on the
// branch and failed on the merge the verify actually runs. And every way of not getting a result
// (no list, no usable entry, a runner that stopped without naming a failure) let the push go.
//
// Now: the merge target is the canonical repository's main (never a fork's), freshly fetched; the list
// is main's united with the branch's; the tests run on each pushed commit merged with that main; a
// commit that no longer merges is refused; and a check that cannot reach a result refuses the push
// and says why. In place (a commit already level with main that is the checked-out HEAD) the tests see
// the working tree, uncommitted edits included, as before; a merged run sees committed content only.
// Opt out (logged): INSTAR_PRE_PUSH_RULES_SKIP=1 git push
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { pickCanonicalRemote, unionRuleTestLists } from './lib/rule-tests.mjs';
import { failedTestFilesFromVitestJson, resolvePrePushBase, withoutGitEnv } from './lib/pre-push-scope.mjs';

const LIST = 'tests/rule-tests.json';
// Ten minutes: the listed files take seconds; the bound exists so a hung runner cannot hang a push.
const RUN_TIMEOUT_MS = 10 * 60 * 1000;
const ZERO = /^0+$/;
// Papers of old changes: about half of all files in the tree. No listed rule test reads them
// (tests/unit/pre-push-rule-tests.test.ts refuses a listed test that does). Left out of the throwaway checkout.
const PAPERS = ['upgrades/side-effects', '.instar/instar-dev-decisions', '.instar/instar-dev-traces'];
const SHA = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;

if (process.env.INSTAR_PRE_PUSH_RULES_SKIP === '1') {
  console.log('⏭️  INSTAR_PRE_PUSH_RULES_SKIP=1 — skipping pre-push rule tests (the full verify run still runs them).');
  process.exit(0);
}

const git = (args, opts = {}) => execFileSync('git', args, { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();
const tryGit = (args, opts) => { try { return git(args, opts); } catch { return null; } };

/** Refuse the push with a reason. Every refusal names how to opt out. */
function refuse(lines) {
  console.error('');
  for (const line of lines) console.error(line);
  console.error('   Opt out (the full verify run still runs them): INSTAR_PRE_PUSH_RULES_SKIP=1 git push');
  return 1;
}

/** The commits being pushed, from the hook's stdin (`<local ref> <local sha> <remote ref> <remote sha>`). */
function pushedCommits(head) {
  let text = '';
  try { if (!process.stdin.isTTY) text = fs.readFileSync(0, 'utf-8'); } catch { /* no stdin: judge HEAD */ }
  const lines = text.split('\n').map((l) => l.trim().split(/\s+/)).filter((f) => f.length >= 4);
  if (lines.length === 0) {
    console.log('pre-push rule tests: no ref list on stdin; checking HEAD.');
    return [head];
  }
  // Peel each pushed object to its commit: an annotated tag's SHA is the tag object, and a branch
  // pushed with its tag is the same commit twice. Objects that are not commits (a tag of a tree) are skipped.
  const commits = lines.map((f) => f[1]).filter((sha) => SHA.test(sha) && !ZERO.test(sha))
    .map((sha) => tryGit(['rev-parse', '--verify', '--quiet', `${sha}^{commit}`])).filter(Boolean);
  return [...new Set(commits)];
}

/** The folder that holds the test runner: the repository's own node_modules or the nearest parent's. */
function findNodeModules(repo) {
  for (let dir = repo; ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'node_modules', '.bin', 'vitest'))) return path.join(dir, 'node_modules');
    if (path.dirname(dir) === dir) return null;
  }
}

/** The merge target: the canonical repository's main, freshly fetched; a fork's main only with a warning. */
function mergeTarget() {
  const canonical = pickCanonicalRemote(tryGit(['remote', '-v']) ?? '');
  const base = canonical ? { ref: `${canonical}/main`, reason: 'canonical main' } : resolvePrePushBase();
  if (!canonical) console.warn(`pre-push rule tests: no remote points at github.com/JKHeadley/instar; checking against ${base.ref} (${base.reason}).`);
  const slash = base.ref.indexOf('/');
  if (slash > 0 && !SHA.test(base.ref)) {
    const fetched = spawnSync('git', ['fetch', '--quiet', '--no-tags', base.ref.slice(0, slash), base.ref.slice(slash + 1)], { stdio: 'ignore', timeout: 30_000 });
    if (fetched.status !== 0) console.warn(`pre-push rule tests: could not refresh ${base.ref}; checking against the local copy.`);
  }
  return base;
}

/** Remove the checkout's own worktree registration (never `git worktree prune`, which touches every worktree). */
function unregister(commonDir, checkout) {
  const admin = path.join(commonDir, 'worktrees');
  const target = path.join(checkout, '.git');
  let entries = [];
  try { entries = fs.readdirSync(admin); } catch { return; }
  for (const name of entries) {
    let gitdir = '';
    try { gitdir = fs.readFileSync(path.join(admin, name, 'gitdir'), 'utf-8').trim(); } catch { continue; }
    // git writes an absolute path, or one relative to the entry's folder with worktree.useRelativePaths.
    if (path.resolve(admin, name, gitdir) === target) fs.rmSync(path.join(admin, name), { recursive: true, force: true });
  }
}

function checkCommit({ repo, commonDir, head, sha, base, baseCommit, nodeModules }) {
  const label = sha === head ? 'this change' : `commit ${sha.slice(0, 12)}`;
  const merge = spawnSync('git', ['merge-tree', '--write-tree', sha, baseCommit], { encoding: 'utf-8' });
  if (merge.status === 1) {
    return refuse([
      `❌ ${label} no longer merges cleanly with ${base.ref}. A full verify run would refuse it.`,
      `   Rebase or merge ${base.ref} first, then push again.`,
    ]);
  }
  const tree = merge.status === 0 ? merge.stdout.split('\n')[0].trim() : '';
  if (!SHA.test(tree)) {
    const why = (merge.stderr || '').trim().slice(0, 200);
    return refuse([
      `❌ RULE TESTS NOT RUN — git merge-tree could not build ${label} merged with ${base.ref} (exit ${merge.status ?? 'none'}): ${why}`,
      ...(/unrelated histories/.test(why) ? ['   This clone may be shallow: `git fetch --unshallow`, or rebase onto main, then push again.'] : []),
    ]);
  }

  const show = (rev) => tryGit(['show', `${rev}:${LIST}`]);
  const list = unionRuleTestLists({
    baseText: show(baseCommit),
    headText: show(sha),
    exists: (file) => tryGit(['cat-file', '-e', `${tree}:${file}`]) !== null,
  });
  for (const problem of list.problems) console.warn(`pre-push rule tests: ${problem}`);
  if (!list.usable || list.files.length === 0) {
    return refuse([`❌ RULE TESTS NOT RUN — neither ${base.ref} nor ${label} has a usable ${LIST} with a file in the merged tree.`]);
  }

  // In place only for the checked-out HEAD already level with main; otherwise a throwaway checkout.
  const inPlace = sha === head && tree === tryGit(['rev-parse', `${head}^{tree}`]);
  // realpath: macOS reaches os.tmpdir() through /var -> /private/var, and the test runner reports real paths.
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'instar-pre-push-rules-')));
  const reportFile = path.join(tmp, 'vitest-results.json');
  const checkout = path.join(tmp, 'merged');
  try {
    let cwd = repo;
    if (!inPlace) {
      const commit = git(['commit-tree', tree, '-p', sha, '-p', baseCommit, '-m', 'pre-push rule tests: merged tree (temporary)'], {
        env: { ...process.env, GIT_AUTHOR_NAME: 'pre-push', GIT_AUTHOR_EMAIL: 'pre-push@localhost', GIT_COMMITTER_NAME: 'pre-push', GIT_COMMITTER_EMAIL: 'pre-push@localhost' },
      });
      git(['worktree', 'add', '--detach', '--no-checkout', '--quiet', checkout, commit]);
      // A push from a linked worktree hands the hook GIT_DIR: with it, git would write into the author's own index.
      const here = { cwd: checkout, env: withoutGitEnv() };
      // The pattern file belongs to this worktree alone; `git sparse-checkout set` would change the shared config.
      const patterns = path.resolve(checkout, git(['rev-parse', '--git-path', 'info/sparse-checkout'], here));
      fs.mkdirSync(path.dirname(patterns), { recursive: true });
      fs.writeFileSync(patterns, ['/*', ...PAPERS.map((dir) => `!/${dir}/`), ''].join('\n'));
      git(['-c', 'core.sparseCheckout=true', '-c', 'core.sparseCheckoutCone=false', 'read-tree', '-mu', 'HEAD'], here);
      fs.symlinkSync(nodeModules, path.join(checkout, 'node_modules'), 'junction'); // junction: no privilege needed on Windows
      cwd = checkout;
    }
    console.log(`📏 Running ${list.files.length} rule test file${list.files.length === 1 ? '' : 's'} on ${label} ${inPlace ? '(already level with' : 'merged with'} ${base.ref}${inPlace ? ')' : ''}...`);
    const result = spawnSync('npx', [
      'vitest', 'run', '--config', 'vitest.push.config.ts', ...list.files,
      '--reporter=default', '--reporter=json', `--outputFile.json=${reportFile}`,
    ], {
      cwd, stdio: ['ignore', 'inherit', 'inherit'], encoding: 'utf-8', timeout: RUN_TIMEOUT_MS,
      // The rule tests import source and read files as text; they need no dist build (see the setup file).
      env: { ...process.env, INSTAR_RULE_TESTS_NO_BUILD: '1' },
    });
    if (result.status === 0) return 0;
    let failed = [];
    try {
      failed = failedTestFilesFromVitestJson(fs.readFileSync(reportFile, 'utf-8'), { cwd });
    } catch { /* no report: refused below as "no result" */ }
    if (failed.length === 0) {
      const how = result.error ? String(result.error.message ?? result.error) : result.signal ? `signal ${result.signal}` : `exit ${result.status}`;
      return refuse([`❌ RULE TESTS DID NOT REACH A RESULT (${how}). A push is not checked until they do.`]);
    }
    return refuse([
      `❌ ${failed.length} rule test file${failed.length === 1 ? '' : 's'} failed on ${label} merged with ${base.ref}. A full verify run would fail the same way, about 20 minutes in:`,
      ...failed.map((file) => `   - ${path.isAbsolute(file) ? path.relative(cwd, file) : file}`),
      `   Re-run: npx vitest run --config vitest.push.config.ts ${list.files.join(' ')}${inPlace ? '' : `  (after merging ${base.ref})`}`,
      '   If a baseline legitimately moved, update it in the same change.',
    ]);
  } catch (err) {
    return refuse([`❌ RULE TESTS NOT RUN — the merged checkout could not be prepared: ${String(err?.message ?? err).split('\n')[0].slice(0, 200)}`]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
    unregister(commonDir, checkout);
  }
}

function main() {
  const repo = tryGit(['rev-parse', '--show-toplevel']);
  const head = tryGit(['rev-parse', 'HEAD']);
  const commonDir = tryGit(['rev-parse', '--path-format=absolute', '--git-common-dir']);
  if (!repo || !head || !commonDir) return refuse(['❌ RULE TESTS NOT RUN — this is not a readable git checkout (no HEAD).']);

  const commits = pushedCommits(head);
  if (commits.length === 0) {
    console.log('pre-push rule tests: only deletions are being pushed; nothing to check.');
    return 0;
  }
  const nodeModules = findNodeModules(repo);
  if (!nodeModules) return refuse([`❌ RULE TESTS NOT RUN — no node_modules with vitest in ${repo} or any folder above it. Run npm install.`]);

  const base = mergeTarget();
  const baseCommit = tryGit(['rev-parse', '--verify', `${base.ref}^{commit}`]);
  if (!baseCommit) return refuse([`❌ RULE TESTS NOT RUN — the merge target ${base.ref} (${base.reason}) cannot be read.`]);

  for (const sha of commits) {
    const code = checkCommit({ repo, commonDir, head, sha, base, baseCommit, nodeModules });
    if (code !== 0) return code;
  }
  return 0;
}

process.exit(main());
