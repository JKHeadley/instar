/**
 * Unit tests — Pre-push gate validation.
 *
 * Ensures the fast pre-push gate correctly validates:
 * - NEXT.md existence and required sections
 * - Version increment from latest published guide
 *
 * These tests verify the gate logic WITHOUT running the actual script,
 * since the script reads from the real filesystem.
 */

import { describe, it, expect, beforeEach, afterEach, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const gatePath = path.join(ROOT, 'scripts', 'pre-push-gate.js');

describe('Pre-push gate script', () => {
  it('parses without crashing when invoked against the live repo state', () => {
    // The gate's job is to surface errors as exit code 1 with messages, not
    // to always pass against an arbitrary repo state. This test only asserts
    // the script can be invoked end-to-end without a parse/import error —
    // any exit code is acceptable. Detailed validation is covered by the
    // integration tests in the second describe block.
    const result = spawnSync('node', [gatePath], {
      cwd: ROOT,
      encoding: 'utf-8',
    });
    expect(result.status === 0 || result.status === 1).toBe(true);
    // No stack trace = no syntax error / import error
    const combined = `${result.stdout}\n${result.stderr}`;
    expect(combined).not.toMatch(/SyntaxError|Cannot find module|TypeError/);
  });

  it('delegates section + content validation to upgrade-guide-validator.mjs', () => {
    const content = fs.readFileSync(gatePath, 'utf-8');
    // The gate now imports validateGuideContent — the shared single source of
    // truth shared with check-upgrade-guide.js (publish-time gate).
    expect(content).toContain("from './upgrade-guide-validator.mjs'");
    expect(content).toContain('validateGuideContent(content)');
  });

  it('lists required sections in the "no upgrade guide found" error', () => {
    const content = fs.readFileSync(gatePath, 'utf-8');
    expect(content).toContain('## What Changed');
    expect(content).toContain('## What to Tell Your User');
    expect(content).toContain('## Summary of New Capabilities');
  });

  it('validates version is not lower than latest published', () => {
    const content = fs.readFileSync(gatePath, 'utf-8');
    expect(content).toContain('LOWER than the latest published guide');
  });

  it('warns when version matches latest published (no bump)', () => {
    const content = fs.readFileSync(gatePath, 'utf-8');
    expect(content).toContain('Did you forget to bump the version');
  });

  it('errors when src/ changed but no release-note fragment was added (#23)', () => {
    const content = fs.readFileSync(gatePath, 'utf-8');
    // The guard mirrors the src→tests check: it inspects the branch diff for a
    // src/ change with no upgrades/next/<slug>.md (or NEXT.md) fragment — which
    // would make publish.yml silently skip the release.
    expect(content).toContain('no release-note fragment was added');
    expect(content).toContain('SILENTLY SKIPS');
    expect(content).toContain("f.startsWith('upgrades/next/')");
  });

  it('diffs against the main merge-target ref, not @{u}, so merge-from-main updates are not false-flagged', () => {
    // A PR updated by MERGING main in (the no-force-push path) must NOT see all of
    // main's already-shipped files as its own changes — that produced false
    // "src changed without a fragment" errors (forcing INSTAR_PRE_PUSH_SKIP=1).
    // The gate now prefers the main merge-target ref over the branch's upstream,
    // so the three-dot diff is the PR's true diff. Source-presence:
    // the git-diff path is not executed in unit tests.
    const content = fs.readFileSync(gatePath, 'utf-8');
    expect(content).toContain('show-ref');
    expect(content).toContain("'JKHeadley'");
    expect(content).toContain("refs/remotes/");
    // still falls back to @{u} when no main ref resolves in the clone
    expect(content).toContain('@{u}');
  });
});

// ── Integration: malformed NEXT.md rejection ─────────────────────────
//
// Regression for the 2-day silent publish failure on 2026-05-13–15: the
// upgrade-guide validator runs at publish time, but the pre-push gate did
// not include the same checks. Malformed NEXT.md (inline code in WTTYU,
// camelCase config keys in WTTYU, missing Evidence when fixes are claimed)
// passed pre-push, merged on main, then silently failed the publish
// workflow — dropping multiple releases until a human noticed.
//
// These tests run the actual gate script against a malformed NEXT.md fixture
// in a tmp working directory + assert non-zero exit + the right error text.

import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { checkReleaseFragment } from '../../scripts/check-release-fragment.mjs';

describe('Pre-push gate integration — malformed NEXT.md', () => {
  let scratch: string;

  beforeEach(() => {
    scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'prepush-gate-int-'));
    // Build a minimal repo layout: package.json + scripts/ + upgrades/.
    fs.mkdirSync(path.join(scratch, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(scratch, 'upgrades'), { recursive: true });
    fs.writeFileSync(
      path.join(scratch, 'package.json'),
      JSON.stringify({ name: 'instar-test', version: '0.28.999' }),
    );
    // COPY (not symlink) the real gate + validator + lint scripts into the
    // scratch repo. Node resolves symlinks for import.meta.url, so a symlinked
    // script would still see the production __dirname and walk the production
    // tree — making the integration test sensitive to unrelated changes in
    // the rest of the repo. Copying isolates the test to its scratch dir.
    for (const file of ['pre-push-gate.js', 'upgrade-guide-validator.mjs', 'assemble-next-md.mjs', 'release-relevant-paths.mjs', 'check-release-fragment.mjs', 'release-cut-diff.mjs', 'lint-no-direct-destructive.js', 'lint-no-direct-llm-http.js']) {
      fs.copyFileSync(
        path.join(ROOT, 'scripts', file),
        path.join(scratch, 'scripts', file),
      );
    }
    // Also need a src/ dir for the URL.pathname grep step (empty is fine).
    fs.mkdirSync(path.join(scratch, 'src'), { recursive: true });
    // Side-effects artifact directory must exist with at least one recent
    // entry for the "well-formed" case, since the gate requires it whenever
    // What Changed mentions add/new/feature/fix words. Tests that want to
    // assert REJECTION on a separate failure can leave this empty.
    fs.mkdirSync(path.join(scratch, 'upgrades', 'side-effects'), { recursive: true });
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(scratch, { recursive: true, force: true, operation: 'tests/unit/pre-push-gate.test.ts:afterEach' });
  });

  // The hook passes the push's remote name and URL. These fixtures push nowhere canonical unless a test says so.
  // A canonical test serves GitHub's main from a local bare repository through a test-only git shim on PATH.
  let githubStandIn: string | null = null;
  function runGate(hookArgs: string[] = []): { status: number | null; stdout: string; stderr: string } {
    const shim = githubStandIn ? { PATH: `${scratch}-bin${path.delimiter}${process.env.PATH}`, REAL_PATH: process.env.PATH, FIXTURE_GITHUB: githubStandIn } : {};
    const result = spawnSync(process.execPath, [path.join(scratch, 'scripts', 'pre-push-gate.js'), ...hookArgs], {
      cwd: scratch,
      encoding: 'utf-8',
      env: { ...process.env, CI: '', NODE_ENV: 'test', ...shim },
    });
    return { status: result.status, stdout: result.stdout, stderr: result.stderr };
  }

  function git(...args: string[]): void {
    SafeGitExecutor.execSync(['-c', 'commit.gpgsign=false', ...args], {
      cwd: scratch,
      operation: 'pre-push-gate-test:fixture-git',
      env: { ...process.env, GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@example.test',
        GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@example.test' },
    });
  }

  function writeFragment(file: string, internal: boolean): void {
    const note = [
      '# Upgrade Guide — vNEXT', '', '<!-- bump: patch -->',
      ...(internal ? ['<!-- internal-only -->'] : []),
      '', '## What Changed', '', 'The fixture uses a private workspace.',
      ...(internal
        ? ['', '## Evidence', '', 'The fixture ran.']
        : ['', '## What to Tell Your User', '', 'The workspace is private.',
          '', '## Summary of New Capabilities', '', 'The workspace is private.']),
      '',
    ].join('\n');
    fs.writeFileSync(path.join(scratch, 'upgrades', 'next', file), note);
  }

  // Each git history is built once, in the first case that asks for it, and copied for the later ones.
  // It holds no scratch path, so a copy behaves like a fresh build.
  const histories = new Map<string, { dir: string; ids: { baseline: string; liveMain: string } }>();
  afterAll(() => {
    for (const { dir } of histories.values()) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/pre-push-gate.test.ts:afterAll-histories' });
  });
  function history(key: string, build: () => { baseline: string; liveMain: string }): { baseline: string; liveMain: string } {
    const kept = histories.get(key);
    if (kept) {
      fs.cpSync(kept.dir, scratch, { recursive: true });
      return kept.ids;
    }
    const ids = build();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prepush-gate-history-'));
    histories.set(key, { dir, ids });
    fs.cpSync(scratch, dir, { recursive: true });
    return ids;
  }

  function mergeMainWithStaleAlias(): void {
    history('one stale alias', buildMainWithStaleAlias);
  }

  function buildMainWithStaleAlias(): { baseline: string; liveMain: string } {
    git('init', '-b', 'main');
    const url = 'https://github.com/example/instar.git';
    git('remote', 'add', 'JKHeadley', url);
    git('remote', 'add', 'origin', url);
    git('add', '.');
    git('commit', '-m', 'baseline');
    const baseline = readHead(scratch);
    git('update-ref', 'refs/remotes/JKHeadley/main', 'HEAD');
    git('branch', 'work');

    fs.mkdirSync(path.join(scratch, 'upgrades', 'next'));
    writeFragment('from-main.md', true);
    git('add', 'upgrades');
    git('commit', '-m', 'main fixture');
    const liveMain = readHead(scratch);
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');

    git('checkout', 'work');
    fs.mkdirSync(path.join(scratch, 'upgrades', 'next'), { recursive: true });
    fs.writeFileSync(path.join(scratch, 'src', 'runtime.ts'), 'export const enabled = true;\n');
    writeFragment('branch-release.md', false);
    git('add', 'src', 'upgrades');
    git('commit', '-m', 'feature branch');
    git('merge', '--no-edit', 'origin/main');
    return { baseline, liveMain };
  }

  it('ignores an inherited internal fragment when a fresh alias tracks the same main', () => {
    mergeMainWithStaleAlias();
    const { status, stdout, stderr } = runGate();
    expect(stdout + stderr).not.toContain('Internal-only release fragment(s) accompany');
    expect(status).toBe(0);
  });

  it('still rejects an internal fragment authored on a runtime branch', () => {
    mergeMainWithStaleAlias();
    writeFragment('branch-internal.md', true);
    git('add', 'upgrades');
    git('commit', '-m', 'branch internal fragment');
    const { status, stdout, stderr } = runGate();
    expect(status).toBe(1);
    expect(stdout + stderr).toContain('Internal-only release fragment(s) accompany');
    expect(stdout + stderr).toContain('upgrades/next/branch-internal.md (marked');
    expect(stdout + stderr).not.toContain('upgrades/next/from-main.md (marked');
  });

  it('keeps checking a runtime branch when a local branch shadows origin/main', () => {
    mergeMainWithStaleAlias();
    writeFragment('branch-internal.md', true);
    git('add', 'upgrades');
    git('commit', '-m', 'branch internal fragment');
    git('branch', 'origin/main');
    const { status, stdout, stderr } = runGate();
    expect(status).toBe(1);
    expect(stdout + stderr).toContain('upgrades/next/branch-internal.md (marked');
  });

  it('ignores a local origin/main stand-in when no main or upstream ref exists', () => {
    git('init', '-b', 'work');
    git('add', '.');
    git('commit', '-m', 'baseline');
    fs.mkdirSync(path.join(scratch, 'upgrades', 'next'));
    fs.writeFileSync(path.join(scratch, 'src', 'runtime.ts'), 'export const enabled = true;\n');
    writeFragment('branch-internal.md', true);
    git('add', 'src', 'upgrades');
    git('commit', '-m', 'branch internal fragment');
    git('branch', 'origin/main');
    git('branch', 'refs/remotes/origin/main');
    const { status, stdout, stderr } = runGate();
    expect(status).toBe(1);
    expect(stdout + stderr).toContain('upgrades/next/branch-internal.md (marked');
  });

  // CMT-2855: every tracking ref lags GitHub's main (the pushing copy fetched main only into
  // FETCH_HEAD), and the branch was refreshed onto that newer main. The range from the stale ref
  // would charge the branch for main's own files. For a push to the canonical repository the gate
  // reads GitHub's main live. Tests point the canonical URL at a local bare repository through
  // git's own url.<base>.insteadOf, so the gate's real lookup runs with no override of any kind.
  const CANONICAL = 'https://github.com/JKHeadley/instar.git';
  const PUSH_CANONICAL = ['JKHeadley', CANONICAL];
  const readHead = (cwd: string, rev = 'HEAD'): string =>
    String(SafeGitExecutor.readSync(['rev-parse', rev], { cwd, encoding: 'utf-8', stdio: 'pipe', operation: 'pre-push-gate-test:read-rev' })).trim();

  // The shim rewrites only the gate's exact read of GitHub's main and passes every other git call through.
  function bareRemote(standIn = `${scratch}-github.git`): string {
    if (standIn.endsWith('-github.git')) {
      SafeGitExecutor.execSync(['init', '-q', '--bare', '-b', 'main', standIn], { cwd: path.dirname(scratch), operation: 'pre-push-gate-test:bare-remote' });
    }
    fs.mkdirSync(`${scratch}-bin`, { recursive: true });
    fs.writeFileSync(path.join(`${scratch}-bin`, 'git'), [
      '#!/bin/sh',
      `if [ "$1" = ls-remote ] && [ "$2" = "${CANONICAL}" ] && [ "$3" = refs/heads/main ]; then shift 2; set -- ls-remote "$FIXTURE_GITHUB" "$@"; fi`,
      'PATH="$REAL_PATH" exec git "$@"',
      '',
    ].join('\n'), { mode: 0o755 });
    githubStandIn = standIn;
    return standIn;
  }
  afterEach(() => {
    githubStandIn = null;
    for (const extra of [`${scratch}-github.git`, `${scratch}-elsewhere`, `${scratch}-bin`]) {
      SafeFsExecutor.safeRmSync(extra, { recursive: true, force: true, operation: 'tests/unit/pre-push-gate.test.ts:afterEach-extra' });
    }
  });
  function setGithubMain(sha: string, ref = 'refs/heads/main'): void {
    git('push', '-q', `${scratch}-github.git`, `${sha}:${ref}`);
  }

  function mergeNewerMainWithAllAliasesStale(url = 'https://github.com/example/instar.git'): { baseline: string; liveMain: string } {
    return history(`all aliases stale: ${url}`, () => buildNewerMainWithAllAliasesStale(url));
  }

  function buildNewerMainWithAllAliasesStale(url: string): { baseline: string; liveMain: string } {
    git('init', '-b', 'main');
    git('remote', 'add', 'JKHeadley', url);
    git('remote', 'add', 'origin', url);
    git('add', '.');
    git('commit', '-m', 'baseline');
    const baseline = readHead(scratch);
    git('update-ref', 'refs/remotes/JKHeadley/main', 'HEAD');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('branch', 'work');

    fs.mkdirSync(path.join(scratch, 'upgrades', 'next'));
    writeFragment('from-main.md', true);
    git('add', 'upgrades');
    git('commit', '-m', 'main moved on GitHub');
    const liveMain = readHead(scratch);

    git('checkout', 'work');
    fs.mkdirSync(path.join(scratch, 'upgrades', 'next'), { recursive: true });
    fs.writeFileSync(path.join(scratch, 'src', 'runtime.ts'), 'export const enabled = true;\n');
    writeFragment('branch-release.md', false);
    git('add', 'src', 'upgrades');
    git('commit', '-m', 'feature branch');
    git('merge', '--no-edit', liveMain);
    return { baseline, liveMain };
  }

  it("a push to a non-canonical target keeps the tracking ref, unverified (today's behaviour, the fault shown)", () => {
    mergeNewerMainWithAllAliasesStale();
    const { status, stdout, stderr } = runGate(['fork', 'https://github.com/someone/instar.git']);
    expect(stdout + stderr).toContain('upgrades/next/from-main.md (marked');
    expect(stdout + stderr).not.toContain("GitHub's main");
    expect(status).toBe(1);
  });

  it("uses GitHub's main for a canonical push, so main's own files are not charged to the branch", () => {
    const { liveMain } = mergeNewerMainWithAllAliasesStale(CANONICAL);
    bareRemote();
    setGithubMain(liveMain);
    const { status, stdout, stderr } = runGate(PUSH_CANONICAL);
    expect(stdout + stderr).not.toContain('Internal-only release fragment(s) accompany');
    expect(stdout + stderr).not.toContain("GitHub's main");
    expect(status).toBe(0);
  });

  it("falls back to the preferred alias URL when run without hook arguments", () => {
    const { liveMain } = mergeNewerMainWithAllAliasesStale(CANONICAL);
    bareRemote();
    setGithubMain(liveMain);
    expect(runGate().status).toBe(0);
  });

  it("still checks the branch's own files against GitHub's main", () => {
    const { liveMain } = mergeNewerMainWithAllAliasesStale(CANONICAL);
    bareRemote();
    setGithubMain(liveMain);
    writeFragment('branch-internal.md', true);
    git('add', 'upgrades');
    git('commit', '-m', 'branch internal fragment');
    const { status, stdout, stderr } = runGate(PUSH_CANONICAL);
    expect(status).toBe(1);
    expect(stdout + stderr).toContain('upgrades/next/branch-internal.md (marked');
    expect(stdout + stderr).not.toContain('upgrades/next/from-main.md (marked');
  });

  it("refuses with a fetch instruction when GitHub's main is not in this copy", () => {
    mergeNewerMainWithAllAliasesStale(CANONICAL);
    const bare = bareRemote();
    const elsewhere = `${scratch}-elsewhere`;
    SafeGitExecutor.execSync(['clone', '-q', bare, elsewhere], { cwd: path.dirname(scratch), operation: 'pre-push-gate-test:elsewhere' });
    fs.writeFileSync(path.join(elsewhere, 'only-on-github.txt'), 'x\n');
    SafeGitExecutor.execSync(['-c', 'commit.gpgsign=false', '-c', 'user.name=F', '-c', 'user.email=f@example.test', 'commit', '-q', '--allow-empty', '-m', 'elsewhere'], { cwd: elsewhere, operation: 'pre-push-gate-test:elsewhere' });
    SafeGitExecutor.execSync(['push', '-q', 'origin', 'HEAD:refs/heads/main'], { cwd: elsewhere, operation: 'pre-push-gate-test:elsewhere' });
    const { status, stdout, stderr } = runGate(PUSH_CANONICAL);
    expect(status).toBe(1);
    expect(stdout + stderr).toContain("This copy does not have GitHub's main yet");
    expect(stdout + stderr).toContain('git fetch JKHeadley main');
  });

  it('refuses when GitHub cannot be reached for a canonical push', () => {
    mergeNewerMainWithAllAliasesStale(CANONICAL);
    bareRemote(`${scratch}-missing.git`);
    const { status, stdout, stderr } = runGate(PUSH_CANONICAL);
    expect(status).toBe(1);
    expect(stdout + stderr).toContain("Could not confirm GitHub's main for this push (GitHub could not be reached)");
  });

  it('refuses when GitHub reports no main branch', () => {
    const { liveMain } = mergeNewerMainWithAllAliasesStale(CANONICAL);
    bareRemote();
    setGithubMain(liveMain, 'refs/heads/not-main');
    const { status, stdout, stderr } = runGate(PUSH_CANONICAL);
    expect(status).toBe(1);
    expect(stdout + stderr).toContain('GitHub reported no main branch');
  });

  it("refuses when GitHub's main is older than this copy's record", () => {
    const { baseline, liveMain } = mergeNewerMainWithAllAliasesStale(CANONICAL);
    git('update-ref', 'refs/remotes/JKHeadley/main', liveMain);
    git('update-ref', 'refs/remotes/origin/main', liveMain);
    bareRemote();
    setGithubMain(baseline);
    const { status, stdout, stderr } = runGate(PUSH_CANONICAL);
    expect(status).toBe(1);
    expect(stdout + stderr).toContain('is older or has diverged');
  });

  it("refuses when GitHub's main has diverged from this copy's record", () => {
    mergeNewerMainWithAllAliasesStale(CANONICAL);
    git('checkout', '-q', '--orphan', 'side');
    git('commit', '-q', '-m', 'unrelated history');
    const side = readHead(scratch);
    git('checkout', '-q', 'work');
    bareRemote();
    setGithubMain(side);
    const { status, stdout, stderr } = runGate(PUSH_CANONICAL);
    expect(status).toBe(1);
    expect(stdout + stderr).toContain('is older or has diverged');
  });

  it('classifies the URL git itself hands the hook: a pushInsteadOf redirect away from GitHub is not a canonical push', () => {
    const { liveMain } = mergeNewerMainWithAllAliasesStale(CANONICAL);
    bareRemote();
    setGithubMain(liveMain);
    // A real hook, invoked by a real `git push --dry-run`; git rewrites the push URL and passes it as $2.
    git('config', `url.file://${scratch}-github.git.pushInsteadOf`, CANONICAL);
    const hooks = path.join(scratch, '.git', 'test-hooks');
    fs.mkdirSync(hooks, { recursive: true });
    fs.writeFileSync(path.join(hooks, 'pre-push'), `#!/bin/sh\necho "hook-url-class: $(echo "$2" | sed 's#^file://.*#local-file-url#')"\nexec "${process.execPath}" scripts/pre-push-gate.js "$1" "$2"\n`, { mode: 0o755 });
    let output = '';
    let refused = false;
    try {
      output = SafeGitExecutor.execSync(['-c', `core.hooksPath=${hooks}`, 'push', '--dry-run', 'JKHeadley', 'HEAD:refs/heads/work'], {
        cwd: scratch, operation: 'pre-push-gate-test:real-hook-push', encoding: 'utf-8', stdio: 'pipe',
        env: { ...process.env, CI: '', NODE_ENV: 'test' },
      } as never);
    } catch (err) {
      refused = true;
      const e = err as { stdout?: string; stderr?: string; message?: string };
      output = `${e.stdout ?? ''}${e.stderr ?? ''}${e.message ?? ''}`;
    }
    expect(output).toContain('hook-url-class: local-file-url');
    // Not canonical, so the old tracking-ref behaviour applies (main's file is charged) and no GitHub claim is made.
    expect(output).toContain('upgrades/next/from-main.md (marked');
    expect(output).not.toContain("GitHub's main");
    expect(refused).toBe(true);
  });

  it('ignores a stale alias that does not track the instar repository and uses GitHub\'s main', () => {
    const { liveMain } = mergeNewerMainWithAllAliasesStale();
    bareRemote();
    setGithubMain(liveMain);
    const { status, stdout, stderr } = runGate(PUSH_CANONICAL);
    expect(stdout + stderr).not.toContain('upgrades/next/from-main.md (marked');
    expect(status).toBe(0);
  });

  it('names the canonical URL in the fetch instruction when no local record tracks it', () => {
    mergeNewerMainWithAllAliasesStale();
    const bare = bareRemote();
    const elsewhere = `${scratch}-elsewhere`;
    SafeGitExecutor.execSync(['clone', '-q', bare, elsewhere], { cwd: path.dirname(scratch), operation: 'pre-push-gate-test:elsewhere' });
    SafeGitExecutor.execSync(['-c', 'commit.gpgsign=false', '-c', 'user.name=F', '-c', 'user.email=f@example.test', 'commit', '-q', '--allow-empty', '-m', 'elsewhere'], { cwd: elsewhere, operation: 'pre-push-gate-test:elsewhere' });
    SafeGitExecutor.execSync(['push', '-q', 'origin', 'HEAD:refs/heads/main'], { cwd: elsewhere, operation: 'pre-push-gate-test:elsewhere' });
    const { status, stdout, stderr } = runGate(PUSH_CANONICAL);
    expect(status).toBe(1);
    expect(stdout + stderr).toContain(`git fetch ${CANONICAL} main`);
  });

  it('REJECTS malformed NEXT.md with inline code in "What to Tell Your User"', () => {
    fs.writeFileSync(
      path.join(scratch, 'upgrades', 'NEXT.md'),
      [
        '# Upgrade Guide — vNEXT',
        '',
        '<!-- bump: patch -->',
        '',
        '## What Changed',
        '',
        'A general improvement to the agent infrastructure.',
        '',
        '## What to Tell Your User',
        '',
        // VIOLATION: backtick-inline code in user-facing text
        'Your agent will now read from `~/.instar/config.json` automatically.',
        '',
        '## Summary of New Capabilities',
        '',
        '| Capability | How to Use |',
        '|-----------|-----------|',
        '| Auto-config read | automatic |',
        '',
      ].join('\n'),
    );

    const { status, stdout } = runGate();
    expect(status).not.toBe(0);
    expect(stdout).toContain('contains inline code');
  });

  it('REJECTS malformed NEXT.md with camelCase config key in "What to Tell Your User"', () => {
    fs.writeFileSync(
      path.join(scratch, 'upgrades', 'NEXT.md'),
      [
        '# Upgrade Guide — vNEXT',
        '',
        '<!-- bump: patch -->',
        '',
        '## What Changed',
        '',
        'A general improvement to the agent infrastructure.',
        '',
        '## What to Tell Your User',
        '',
        // VIOLATION: camelCase config key reference
        'To opt in, set the flag silentReject: true in your configuration.',
        '',
        '## Summary of New Capabilities',
        '',
        '| Capability | How to Use |',
        '|-----------|-----------|',
        '| Silent reject | automatic |',
        '',
      ].join('\n'),
    );

    const { status, stdout } = runGate();
    expect(status).not.toBe(0);
    expect(stdout).toContain('camelCase config key reference');
  });

  it('REJECTS NEXT.md that claims a fix but has no "## Evidence" section', () => {
    fs.writeFileSync(
      path.join(scratch, 'upgrades', 'NEXT.md'),
      [
        '# Upgrade Guide — vNEXT',
        '',
        '<!-- bump: patch -->',
        '',
        '## What Changed',
        '',
        'Fix the misbehavior in the recovery path that was producing duplicate messages.',
        '',
        '## What to Tell Your User',
        '',
        'I fixed a bug that was producing duplicate messages in recovery.',
        '',
        '## Summary of New Capabilities',
        '',
        '| Capability | How to Use |',
        '|-----------|-----------|',
        '| Recovery dedupe | automatic |',
        '',
      ].join('\n'),
    );

    const { status, stdout } = runGate();
    expect(status).not.toBe(0);
    expect(stdout).toContain('has no "## Evidence" section');
  });

  it('ACCEPTS a well-formed NEXT.md (no fix-claim, no violations)', () => {
    // Side-effects artifact for the "improvement" claim (gate detects
    // add/new/feature words and requires an artifact within the last 24h).
    fs.writeFileSync(
      path.join(scratch, 'upgrades', 'side-effects', 'test-artifact.md'),
      '# Side-Effects Review (test scratch)\n\nMinimal placeholder.\n',
    );
    fs.writeFileSync(
      path.join(scratch, 'upgrades', 'NEXT.md'),
      [
        '# Upgrade Guide — vNEXT',
        '',
        '<!-- bump: patch -->',
        '',
        '## What Changed',
        '',
        // Note: no fix-keyword, so no Evidence section required.
        'A small improvement to the agent infrastructure.',
        '',
        '## What to Tell Your User',
        '',
        'Your agent picked up a small infrastructure tune-up. Nothing changes about how it talks to you.',
        '',
        '## Summary of New Capabilities',
        '',
        '| Capability | How to Use |',
        '|-----------|-----------|',
        '| Tune-up | automatic |',
        '',
      ].join('\n'),
    );

    const { status } = runGate();
    expect(status).toBe(0);
  });
});

// ── Integration: fragment-aware validation ───────────────────────────
//
// Release notes are now authored as per-PR fragments (upgrades/next/<slug>.md)
// so concurrent PRs never collide on a shared NEXT.md. The pre-push gate must
// validate the ASSEMBLED result so a PR that ships ONLY a fragment (no NEXT.md)
// still passes the same section/content checks. It must also reject a malformed
// fragment loudly, and must NOT write a generated NEXT.md to disk.

describe('Pre-push gate integration — release-note fragments', () => {
  let scratch: string;

  beforeEach(() => {
    scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'prepush-frag-'));
    fs.mkdirSync(path.join(scratch, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(scratch, 'upgrades', 'next'), { recursive: true });
    fs.mkdirSync(path.join(scratch, 'upgrades', 'side-effects'), { recursive: true });
    fs.mkdirSync(path.join(scratch, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(scratch, 'package.json'),
      JSON.stringify({ name: 'instar-test', version: '0.28.999' }),
    );
    for (const file of ['pre-push-gate.js', 'upgrade-guide-validator.mjs', 'assemble-next-md.mjs', 'release-relevant-paths.mjs', 'check-release-fragment.mjs', 'release-cut-diff.mjs', 'lint-no-direct-destructive.js', 'lint-no-direct-llm-http.js']) {
      fs.copyFileSync(path.join(ROOT, 'scripts', file), path.join(scratch, 'scripts', file));
    }
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(scratch, { recursive: true, force: true, operation: 'tests/unit/pre-push-gate.test.ts:afterEach' });
  });

  // The hook passes the push's remote name and URL. These fixtures push nowhere canonical unless a test says so.
  function runGate(hookArgs: string[] = []): { status: number | null; stdout: string; stderr: string } {
    const result = spawnSync(process.execPath, [path.join(scratch, 'scripts', 'pre-push-gate.js'), ...hookArgs], {
      cwd: scratch,
      encoding: 'utf-8',
      env: { ...process.env, CI: '', NODE_ENV: 'test' },
    });
    return { status: result.status, stdout: result.stdout, stderr: result.stderr };
  }

  it('ACCEPTS a fragment-only push (no NEXT.md) and writes no NEXT.md', () => {
    fs.writeFileSync(
      path.join(scratch, 'upgrades', 'side-effects', 'frag-artifact.md'),
      '# Side-Effects Review (test scratch)\n\nMinimal placeholder.\n',
    );
    fs.writeFileSync(
      path.join(scratch, 'upgrades', 'next', 'my-feature.md'),
      [
        '# Upgrade Guide — vNEXT',
        '',
        '<!-- bump: minor -->',
        '',
        '## What Changed',
        '',
        'A small improvement to the agent infrastructure.',
        '',
        '## What to Tell Your User',
        '',
        'Your agent picked up a small tune-up. Nothing changes about how it talks to you.',
        '',
        '## Summary of New Capabilities',
        '',
        '| Capability | How to Use |',
        '|-----------|-----------|',
        '| Tune-up | automatic |',
        '',
      ].join('\n'),
    );

    const { status } = runGate();
    expect(status).toBe(0);
    // The gate assembles in-memory only — it must NOT leave a NEXT.md on disk.
    expect(fs.existsSync(path.join(scratch, 'upgrades', 'NEXT.md'))).toBe(false);
    // The fragment itself is untouched.
    expect(fs.existsSync(path.join(scratch, 'upgrades', 'next', 'my-feature.md'))).toBe(true);
  });

  it('REJECTS a fragment-only push when WTTYU has inline code (validates assembled result)', () => {
    fs.writeFileSync(
      path.join(scratch, 'upgrades', 'next', 'bad-wttyu.md'),
      [
        '# Upgrade Guide — vNEXT',
        '',
        '<!-- bump: patch -->',
        '',
        '## What Changed',
        '',
        'A general improvement.',
        '',
        '## What to Tell Your User',
        '',
        'Your agent now reads from `~/.instar/config.json` automatically.',
        '',
        '## Summary of New Capabilities',
        '',
        '| Capability | How to Use |',
        '|-----------|-----------|',
        '| Auto-config | automatic |',
        '',
      ].join('\n'),
    );

    const { status, stdout } = runGate();
    expect(status).not.toBe(0);
    expect(stdout).toContain('contains inline code');
  });

  it('REJECTS a malformed fragment (no "## " section) loudly', () => {
    fs.writeFileSync(
      path.join(scratch, 'upgrades', 'next', 'broken.md'),
      'just some prose with no section headings at all',
    );

    const { status, stdout } = runGate();
    expect(status).not.toBe(0);
    expect(stdout).toContain('Release-note fragments are malformed');
  });

  // ── post-release-cut state (the three-time recurrence) ────────────────────
  //
  // After a release cut the tree has: upgrades/<version>.md (the frozen guide for
  // the version that just shipped), no fragments, and NO
  // upgrades/side-effects/<version>.md — because side-effects artifacts are named
  // per change slug and the release flow never creates a version-named one.
  //
  // The gate used to fall back to that frozen guide and demand exactly that
  // impossible filename, refusing EVERY push from a clean post-release tree. The
  // recurrence is documented in the repo itself: upgrades/side-effects/1.3.492.md
  // and 1.3.802.md are hand-written placeholders whose own text says they exist
  // only to satisfy this check.

  function writeFrozenGuideClaimingAFix(version: string) {
    fs.writeFileSync(
      path.join(scratch, 'upgrades', `${version}.md`),
      [
        `# Upgrade Guide — v${version}`,
        '',
        '## What Changed',
        '',
        'Fixes a bug in the scheduler.',
        '',
        '## Evidence',
        '',
        'Reproduced first: with the old code the scheduler skipped every job whose cron',
        'expression contained a step value, so a job set to every 15 minutes never ran at',
        'all. Observed 0 runs across a 2 hour window. After the fix the same job ran 8',
        'times in the same window. Reverting the one-line change reproduced the failure',
        'again, which is how the cause was confirmed rather than assumed.',
        '',
        '## What to Tell Your User',
        '',
        'Your agent picked up a small repair. Nothing changes about how it talks to you.',
        '',
        '## Summary of New Capabilities',
        '',
        '| Capability | How to Use |',
        '|-----------|-----------|',
        '| Repair | automatic |',
        '',
      ].join('\n'),
    );
  }

  it('ACCEPTS a post-release-cut tree with no fragment and no version-named artifact', () => {
    // package.json is pinned to 0.28.999 by beforeEach; the frozen guide for THAT
    // version is what the cut leaves behind.
    writeFrozenGuideClaimingAFix('0.28.999');
    // Deliberately NO upgrades/next/*.md and NO upgrades/side-effects/0.28.999.md.
    expect(fs.existsSync(path.join(scratch, 'upgrades', 'side-effects', '0.28.999.md'))).toBe(false);

    const { status, stdout } = runGate();
    expect(status).toBe(0);
    // The old message named upgrades/side-effects/<version>.md as the remedy,
    // which is what taught three placeholder files into the repo. The gate never
    // asks for a version-named artifact again.
    expect(stdout).not.toContain('side-effects review artifact');
    expect(stdout).not.toContain('side-effects/0.28.999.md');
  });

  it('STILL refuses an in-flight fix-claiming fragment with no fresh side-effects artifact', () => {
    // The check is not removed — it is scoped to the notes this push is actually
    // shipping. With a fragment present and no artifact, it must still refuse,
    // otherwise this fix would have traded a false positive for a false negative.
    fs.writeFileSync(
      path.join(scratch, 'upgrades', 'next', 'a-real-fix.md'),
      [
        '# Upgrade Guide — vNEXT',
        '',
        '<!-- bump: patch -->',
        '',
        '## What Changed',
        '',
        'Fixes a crash in the relay.',
        '',
        '## Evidence',
        '',
        'Reproduced the crash, applied the fix, confirmed it no longer reproduces.',
        '',
        '## What to Tell Your User',
        '',
        'Your agent no longer drops messages when the relay restarts.',
        '',
        '## Summary of New Capabilities',
        '',
        '| Capability | How to Use |',
        '|-----------|-----------|',
        '| Repair | automatic |',
        '',
      ].join('\n'),
    );
    // side-effects dir exists but is empty — no fresh artifact.

    const { status, stdout } = runGate();
    expect(status).not.toBe(0);
    // The refusal now names the PAIRING failure, not a wall-clock window: this
    // change replaced "…written in the last 24h" with "…as recent as it", so a
    // reviewed backlog stops aging into a false refusal. The case still asserts
    // the same behaviour — an unreviewed in-flight fragment is refused — via the
    // wording the gate actually emits.
    expect(stdout).toContain('no side-effects review artifact is as recent as it');
    // And the remedy it names must be the slug form, never a version-named file.
    expect(stdout).toContain('upgrades/side-effects/<slug>.md');
  });
});

// ── Paperwork warn mode (scripts/lib/paperwork-mode.mjs) ─────────────
//
// One switch, OFF by default, that turns the gate's PAPERWORK refusals
// (sections 1, 2, 3c, 5) into a warning plus an owed record in
// $HOME/.instar/paperwork-owed.jsonl. Engineering refusals (lints, adapter
// contract evidence, the URL.pathname guard) keep refusing in warn mode.

describe('Pre-push gate integration — paperwork warn mode', () => {
  let scratch: string;
  let home: string;

  beforeEach(() => {
    scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'prepush-paperwork-'));
    home = path.join(scratch, '.home');
    fs.mkdirSync(home);
    fs.mkdirSync(path.join(scratch, 'scripts', 'lib'), { recursive: true });
    fs.mkdirSync(path.join(scratch, 'upgrades', 'side-effects'), { recursive: true });
    fs.mkdirSync(path.join(scratch, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(scratch, 'package.json'),
      JSON.stringify({ name: 'instar-test', version: '0.28.999' }),
    );
    for (const file of ['pre-push-gate.js', 'upgrade-guide-validator.mjs', 'assemble-next-md.mjs', 'release-relevant-paths.mjs', 'check-release-fragment.mjs', 'release-cut-diff.mjs', 'lint-no-direct-destructive.js', 'lint-no-direct-llm-http.js', 'lib/paperwork-mode.mjs']) {
      fs.copyFileSync(path.join(ROOT, 'scripts', file), path.join(scratch, 'scripts', file));
    }
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(scratch, { recursive: true, force: true, operation: 'tests/unit/pre-push-gate.test.ts:afterEach' });
  });

  function runGate(mode: 'warn' | 'off'): { status: number | null; stdout: string; stderr: string } {
    const result = spawnSync(process.execPath, [path.join(scratch, 'scripts', 'pre-push-gate.js')], {
      cwd: scratch,
      encoding: 'utf-8',
      env: { ...process.env, CI: '', NODE_ENV: 'test', HOME: home, INSTAR_PAPERWORK_MODE: mode === 'warn' ? 'warn' : '' },
    });
    return { status: result.status, stdout: result.stdout, stderr: result.stderr };
  }

  function owedLines(): Array<Record<string, unknown>> {
    const file = path.join(home, '.instar', 'paperwork-owed.jsonl');
    if (!fs.existsSync(file)) return [];
    return fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  }

  it('switch OFF: a missing release note still refuses and records nothing', () => {
    // No upgrades/next/*.md, no NEXT.md, no versioned guide.
    const { status, stdout } = runGate('off');
    expect(status).toBe(1);
    expect(stdout).toContain('No upgrade guide found');
    expect(stdout).not.toContain('paperwork mode: warn');
    expect(owedLines()).toEqual([]);
  });

  it('warn mode: the same missing release note passes with a warning and one owed record', () => {
    const { status, stdout } = runGate('warn');
    expect(status).toBe(0);
    expect(stdout).toContain('paperwork mode: warn (owed items recorded in ~/.instar/paperwork-owed.jsonl)');
    expect(stdout).toContain('⚠️ paperwork owed (warn mode): release-note-missing');
    expect(stdout).toContain('No upgrade guide found');
    const owed = owedLines();
    expect(owed).toHaveLength(1);
    expect(owed[0]).toMatchObject({ hook: 'pre-push', check: 'release-note-missing' });
    expect(String(owed[0].message).length).toBeLessThanOrEqual(300);
    expect(typeof owed[0].ts).toBe('string');
  });

  it('warn mode: a malformed release note is owed as release-note-format, not refused', () => {
    fs.mkdirSync(path.join(scratch, 'upgrades', 'next'), { recursive: true });
    fs.writeFileSync(path.join(scratch, 'upgrades', 'next', 'broken.md'), 'just some prose with no section headings at all');
    const { status } = runGate('warn');
    expect(status).toBe(0);
    expect(owedLines().map((r) => r.check)).toContain('release-note-format');
  });

  it('warn mode does NOT relax an engineering check (URL.pathname guard still refuses)', () => {
    fs.writeFileSync(
      path.join(scratch, 'src', 'bad-path.ts'),
      "export const p = new URL('./x', import.meta.url).pathname;\n",
    );
    const { status, stdout } = runGate('warn');
    expect(status).toBe(1);
    expect(stdout).toContain('URL.pathname for filesystem paths');
    // The paperwork half of the same run was still only recorded, not refused.
    expect(owedLines().map((r) => r.check)).toContain('release-note-missing');
  });

  // ── 3b is not paperwork: the release note for a release-relevant push ──
  //
  // The landing tool (scripts/safe-merge.mjs) refuses a head that changes a
  // release-relevant path without a note, with no switch, and only after the
  // full test run. So the push gate refuses the same miss in either mode, with
  // the landing tool's own reason string (#4444 and #4448, 8 Dec 2026).

  function git(...args: string[]): void {
    SafeGitExecutor.execSync(['-c', 'commit.gpgsign=false', ...args], {
      cwd: scratch,
      operation: 'pre-push-gate-test:fixture-git',
      env: { ...process.env, GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@example.test',
        GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@example.test' },
    });
  }

  function writeNote(file: string): void {
    fs.mkdirSync(path.join(scratch, 'upgrades', 'next'), { recursive: true });
    fs.writeFileSync(path.join(scratch, 'upgrades', 'next', file), [
      '# Upgrade Guide — vNEXT', '', '<!-- bump: patch -->',
      '', '## What Changed', '', 'The fixture keeps its files in a private workspace for the length of one run, and the workspace is removed when the run ends.',
      '', '## What to Tell Your User', '', 'Each run keeps its files to itself, and nothing is left behind when it ends. You do not need to do anything.',
      '', '## Summary of New Capabilities', '', 'A private workspace for every run, removed when the run ends.',
      '',
    ].join('\n'));
  }

  /** A main that already holds one well-formed note, and a work branch carrying `files`. */
  function branchWith(files: Record<string, string>, note: string | null): void {
    fs.copyFileSync(path.join(ROOT, 'scripts', 'check-release-fragment.mjs'), path.join(scratch, 'scripts', 'check-release-fragment.mjs'));
    writeNote('from-main.md');
    git('init', '-b', 'main');
    git('add', 'package.json', 'scripts', 'upgrades');
    git('commit', '-m', 'baseline');
    git('checkout', '-b', 'work');
    for (const [rel, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(scratch, rel)), { recursive: true });
      fs.writeFileSync(path.join(scratch, rel), content);
    }
    if (note) writeNote(note);
    git('add', ...Object.keys(files), 'upgrades');
    git('commit', '-m', 'branch change');
  }

  const landingReason = checkReleaseFragment({ files: ['src/runtime.ts'] }).reason as string;

  for (const mode of ['off', 'warn'] as const) {
    it(`switch ${mode}: a release-relevant change with no note is refused with the landing tool's reason`, () => {
      branchWith({ 'src/runtime.ts': 'export const enabled = true;\n' }, null);
      const { status, stdout } = runGate(mode);
      expect(landingReason).toBe('release-relevant-no-fragment');
      expect(status).toBe(1);
      expect(stdout).toContain(`❌ ${landingReason}: 1 release-relevant file(s) changed`);
      expect(stdout).toContain('src/runtime.ts');
      // Refused, not recorded as owed.
      expect(owedLines().map((r) => r.check)).not.toContain('release-note-missing');
    });

    it(`switch ${mode}: the same change with its note passes`, () => {
      branchWith({ 'src/runtime.ts': 'export const enabled = true;\n' }, 'branch-change.md');
      const { status, stdout } = runGate(mode);
      expect(stdout).not.toContain(landingReason);
      expect(status).toBe(0);
    });

    it(`switch ${mode}: a change with no release-relevant path needs no note`, () => {
      branchWith({ 'docs/notes.md': 'A page of notes.\n', 'tests/unit/thing.test.ts': 'export {};\n' }, null);
      const { status, stdout } = runGate(mode);
      expect(stdout).not.toContain(landingReason);
      expect(status).toBe(0);
    });
  }

  it('a note this push only deletes does not count', () => {
    branchWith({ 'src/runtime.ts': 'export const enabled = true;\n' }, null);
    git('rm', '-q', 'upgrades/next/from-main.md');
    git('commit', '-m', 'delete the note main already held');
    const { status, stdout } = runGate('off');
    expect(status).toBe(1);
    expect(stdout).toContain(`❌ ${landingReason}: 1 release-relevant file(s) changed`);
  });
});
