/**
 * Local-verify attempt isolation (opt-in, dormant): an attempt with an id claims a private root
 * under `<verifyRoot>/attempts/<id>/`, so two attempts on one head never remove each other's
 * files. Real folders in a throwaway temp home; the run is driven through runVerify's real set-up
 * and cleanup with seams over the real filesystem, and its git step fails at fetch (no network).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { attemptScopedSeams, runVerify, verifyPaths, type VerifyRunInput, type OrchestratorSeams } from '../../src/localVerify/orchestrator.js';
import { attemptOwns, claimAttempt, AttemptClaimRefused, ATTEMPTS_DIR, USED_SUFFIX } from '../../src/localVerify/attemptRoot.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { FAILURE_EVIDENCE_FILE } from '../../src/localVerify/failureEvidence.js';

const HEAD = 'a'.repeat(40);
const BASE = 'b'.repeat(40);
const ID_A = '0123456789abcdef';
const ID_B = 'fedcba9876543210';

let tmp: string;
let home: string;
let verifyRoot: string;

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lv-attempt-')));
  home = path.join(tmp, 'agent');
  fs.mkdirSync(home);
  verifyRoot = path.join(home, '.worktrees', '.verify');
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'test:lv-attempt-cleanup' });
});

const claimError = (fn: () => unknown): string => {
  try { fn(); } catch (e) { if (e instanceof AttemptClaimRefused) return e.reason; throw e; }
  return 'no-error';
};

function writeSentinel(dir: string, name = 'sentinel.txt'): string {
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, name);
  fs.writeFileSync(f, 'keep me');
  return f;
}

function input(over: Partial<VerifyRunInput> = {}): VerifyRunInput {
  return {
    repo: 'JKHeadley/instar', pr: 42, headSha: HEAD, baseSha: BASE, baseRefName: 'main', agentHome: home,
    remoteUrl: 'https://github.com/JKHeadley/instar.git', nodeVersion: 'v24.1.0', machineId: 'm_test',
    verifierVersion: '1.3.0', policyHash: 'f'.repeat(64), protectedList: [],
    baseEnv: { PATH: '/usr/bin:/bin', HOME: '/Users/x', CI: 'true' },
    isolation: { allowed: true, notCleanOnGreenMain: [] }, ...over,
  };
}

/**
 * Seams over the real filesystem. By default git fails at fetch (after `onFetch` runs), so cleanup
 * follows set-up. With `pastCheckout`, git succeeds, the run's checkout is made as a real folder,
 * and the run's own install fails (after `onRunInstall` runs), so the failed-run cleanup follows.
 */
function realFsSeams(onFetch: () => void = () => {}, o: { pastCheckout?: boolean; onRunInstall?: () => void } = {}) {
  const logs: Array<Record<string, unknown>> = [];
  const calls: string[] = [];
  let t = 1_700_000_000_000;
  const seams = {
    now: () => (t += 10),
    log: (e: Record<string, unknown>) => { logs.push(e); },
    async git(args: string[], opts: { gitDir: string }) {
      calls.push(`git ${args[0]}`);
      if (args[0] === 'init') {
        const bare = args[args.length - 1];
        fs.mkdirSync(path.join(bare, 'objects'), { recursive: true });
        fs.mkdirSync(path.join(bare, 'refs'), { recursive: true });
        fs.writeFileSync(path.join(bare, 'HEAD'), 'ref: refs/heads/main\n');
        return { status: 0, stdout: '', stderr: '', timedOut: false };
      }
      if (args[0] === 'fetch') {
        onFetch();
        expect(opts.gitDir).toBeTruthy();
        if (!o.pastCheckout) return { status: 1, stdout: '', stderr: 'fatal: no network in this test', timedOut: false };
      }
      if (args[0] === 'merge-tree') return { status: 0, stdout: `${'c'.repeat(40)}\n`, stderr: '', timedOut: false };
      if (args[0] === 'commit-tree') return { status: 0, stdout: `${'d'.repeat(40)}\n`, stderr: '', timedOut: false };
      if (args[0] === 'worktree' && args[1] === 'add') {
        const dir = args.slice(2).find((a) => !a.startsWith('-'))!;
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, '.git'), `gitdir: ${opts.gitDir}/worktrees/${path.basename(dir)}\n`);
      }
      if (args[0] === 'worktree' && args[1] === 'remove') {
        SafeFsExecutor.safeRmSync(args[2], { recursive: true, force: true, operation: 'test:lv-worktree-remove' });
      }
      return { status: 0, stdout: '', stderr: '', timedOut: false };
    },
    async exec(command: string, _args: string[], opts: { cwd: string }) {
      calls.push('exec');
      if (command === 'npm' && path.basename(opts.cwd) === HEAD.slice(0, 12)) o.onRunInstall?.();
      return { status: 1, signal: null, stdout: '', stderr: 'install fails in this test', deadlineKilled: false, pid: null };
    },
    fs: {
      exists: (p: string) => { calls.push('fs.exists'); return fs.existsSync(p); },
      mkdirp: (p: string) => { calls.push('fs.mkdirp'); fs.mkdirSync(p, { recursive: true }); },
      writeFile: (p: string, d: string | Uint8Array, o?: { mode: number; flag: 'wx' }) => { calls.push('fs.writeFile'); fs.writeFileSync(p, d, o); },
      readFile: (p: string) => { try { return fs.readFileSync(p, 'utf-8'); } catch { return null; } },
      mkdtemp: (prefix: string) => fs.mkdtempSync(path.join(tmp, prefix)),
      removeTree: async (p: string) => {
        calls.push(`fs.removeTree ${p}`);
        SafeFsExecutor.safeRmSync(p, { recursive: true, force: true, operation: 'test:lv-attempt-removeTree' });
      },
    },
  } as unknown as OrchestratorSeams;
  return { seams, logs, calls };
}

async function runQuietly(i: VerifyRunInput, seams: OrchestratorSeams): Promise<unknown> {
  try { return await runVerify(i, seams); } catch (e) { return e; }
}

describe('verifyPaths', () => {
  it('without an attempt id the paths are exactly as before', () => {
    expect(verifyPaths('/h', HEAD)).toEqual({
      verifyRoot: '/h/.worktrees/.verify',
      bare: '/h/.worktrees/.verify/repo.git',
      runsDir: '/h/.worktrees/.verify/runs',
      runDir: `/h/.worktrees/.verify/runs/${HEAD.slice(0, 12)}`,
      reportsDir: `/h/.worktrees/.verify/reports/${HEAD.slice(0, 12)}`,
      keptListFile: '/h/.worktrees/.verify/kept-failed.json',
      durationsPath: '/h/.worktrees/.verify/file-durations.json',
    });
  });

  it('with an attempt id everything but the verify root moves under attempts/<id>', () => {
    const p = verifyPaths('/h', HEAD, { attemptId: ID_A });
    const root = `/h/.worktrees/.verify/attempts/${ID_A}`;
    expect(p).toEqual({
      verifyRoot: '/h/.worktrees/.verify',
      bare: `${root}/repo.git`,
      runsDir: `${root}/runs`,
      runDir: `${root}/runs/${HEAD.slice(0, 12)}`,
      reportsDir: `${root}/reports/${HEAD.slice(0, 12)}`,
      keptListFile: `${root}/kept-failed.json`,
      durationsPath: `${root}/file-durations.json`,
    });
    // Two attempts on the same head share no path but the verify root.
    const q = verifyPaths('/h', HEAD, { attemptId: ID_B });
    for (const k of ['bare', 'runsDir', 'runDir', 'reportsDir', 'keptListFile', 'durationsPath'] as const) expect(q[k]).not.toBe(p[k]);
  });

  it('an untrusted attempt id is refused', () => {
    for (const bad of ['../x', `${ID_A}/..`, 'ABCDEF0123456789', 'abc', '', `${ID_A}.used`, '0123456789abcdeg']) {
      expect(claimError(() => verifyPaths('/h', HEAD, { attemptId: bad }))).toBe('bad-attempt-id');
    }
  });
});

describe('claimAttempt', () => {
  it('creates the root and a used-id marker; the same id is refused, even after its root is gone', () => {
    const c = claimAttempt(verifyRoot, ID_A);
    expect(c.root).toBe(path.join(verifyRoot, ATTEMPTS_DIR, ID_A));
    expect(fs.lstatSync(c.root).isDirectory()).toBe(true);
    expect(fs.existsSync(path.join(verifyRoot, ATTEMPTS_DIR, `${ID_A}${USED_SUFFIX}`))).toBe(true);
    expect(claimError(() => claimAttempt(verifyRoot, ID_A))).toBe('attempt-id-reused');
    SafeFsExecutor.safeRmSync(c.root, { recursive: true, force: true, operation: 'test:remove-root' });
    expect(claimError(() => claimAttempt(verifyRoot, ID_A))).toBe('attempt-id-reused');
  });

  it('an existing root without a marker is refused, not adopted', () => {
    writeSentinel(path.join(verifyRoot, ATTEMPTS_DIR, ID_A));
    expect(claimError(() => claimAttempt(verifyRoot, ID_A))).toBe('attempt-root-exists');
  });

  it('a symlinked attempts folder or verify root is refused', () => {
    const elsewhere = path.join(tmp, 'elsewhere');
    fs.mkdirSync(elsewhere);
    fs.mkdirSync(verifyRoot, { recursive: true });
    fs.symlinkSync(elsewhere, path.join(verifyRoot, ATTEMPTS_DIR));
    expect(claimError(() => claimAttempt(verifyRoot, ID_A))).toBe('attempts-dir-symlink');
    expect(fs.readdirSync(elsewhere)).toEqual([]);

    const home2 = path.join(tmp, 'agent2');
    fs.mkdirSync(path.join(home2, '.worktrees'), { recursive: true });
    fs.symlinkSync(elsewhere, path.join(home2, '.worktrees', '.verify'));
    expect(claimError(() => claimAttempt(path.join(home2, '.worktrees', '.verify'), ID_A))).toBe('verify-root-symlink');
    expect(fs.readdirSync(elsewhere)).toEqual([]);
  });
});

describe('attemptOwns', () => {
  it('owns its own paths and nothing of a sibling or of the default run', () => {
    const a = claimAttempt(verifyRoot, ID_A);
    const b = claimAttempt(verifyRoot, ID_B);
    const pa = verifyPaths(home, HEAD, { attemptId: ID_A });
    expect(attemptOwns(verifyRoot, a, pa.runDir)).toBeNull();
    expect(attemptOwns(verifyRoot, a, a.root)).toBeNull();
    expect(attemptOwns(verifyRoot, a, b.root)).toBe('target-outside-attempt-root');
    expect(attemptOwns(verifyRoot, a, verifyPaths(home, HEAD).runDir)).toBe('target-outside-attempt-root');
    expect(attemptOwns(verifyRoot, a, path.join(a.root, '..', ID_B, 'runs'))).toBe('target-outside-attempt-root');
  });

  it('a root replaced after the claim (another inode, or a symlink to a sibling) owns nothing', () => {
    const a = claimAttempt(verifyRoot, ID_A);
    const b = claimAttempt(verifyRoot, ID_B);
    fs.renameSync(a.root, path.join(tmp, 'moved-away'));
    fs.mkdirSync(a.root);
    expect(attemptOwns(verifyRoot, a, path.join(a.root, 'runs'))).toBe('attempt-root-identity-differs');
    SafeFsExecutor.safeRmSync(a.root, { recursive: true, force: true, operation: 'test:replace-root' });
    fs.symlinkSync(b.root, a.root);
    expect(attemptOwns(verifyRoot, a, path.join(a.root, 'runs'))).toBe('attempt-root-symlink');
  });

  it('a path that cannot be resolved for any reason but a missing tail fails closed', () => {
    const a = claimAttempt(verifyRoot, ID_A);
    const loop = path.join(a.root, 'loop');
    fs.symlinkSync(loop, loop); // resolving it fails with ELOOP, not ENOENT
    expect(attemptOwns(verifyRoot, a, path.join(loop, 'x'))).toBe('target-unresolvable');
    expect(attemptOwns(verifyRoot, a, path.join(a.root, 'not-yet', 'made'))).toBeNull(); // a missing tail is fine
  });

  it('a dangling link to an absent sibling file is refused, never treated as a missing name', () => {
    const a = claimAttempt(verifyRoot, ID_A);
    claimAttempt(verifyRoot, ID_B);
    const pa = verifyPaths(home, HEAD, { attemptId: ID_A });
    const siblingFile = verifyPaths(home, HEAD, { attemptId: ID_B }).durationsPath; // does not exist
    fs.symlinkSync(siblingFile, pa.durationsPath);
    expect(attemptOwns(verifyRoot, a, pa.durationsPath)).toBe('target-dangling-link');
    const scoped = attemptScopedSeams(realFsSeams().seams, verifyRoot, a);
    expect(() => scoped.fs.writeFile(pa.durationsPath, '{}')).toThrow(/attempt-scope-refused/);
    expect(fs.existsSync(siblingFile)).toBe(false); // the canary file was never created
  });

  it('a link inside this run\'s own temp folder that points at a sibling is not covered by the temp allowance', () => {
    const a = claimAttempt(verifyRoot, ID_A);
    const b = claimAttempt(verifyRoot, ID_B);
    const canary = writeSentinel(path.join(b.root, 'reports'));
    const scoped = attemptScopedSeams(realFsSeams().seams, verifyRoot, a);
    const t = scoped.fs.mkdtemp('lv-own-');
    fs.symlinkSync(path.dirname(canary), path.join(t, 'out'));
    expect(() => scoped.fs.writeFile(path.join(t, 'out', 'sentinel.txt'), 'overwritten')).toThrow(/attempt-scope-refused/);
    expect(fs.readFileSync(canary, 'utf8')).toBe('keep me');
    scoped.fs.writeFile(path.join(t, 'plain.txt'), 'ok'); // an ordinary file in its own temp is allowed
    expect(fs.readFileSync(path.join(t, 'plain.txt'), 'utf8')).toBe('ok');
  });

  it('a symlink inside the root that points at a sibling is outside it', () => {
    const a = claimAttempt(verifyRoot, ID_A);
    const b = claimAttempt(verifyRoot, ID_B);
    fs.mkdirSync(path.join(a.root, 'runs'));
    fs.symlinkSync(b.root, path.join(a.root, 'runs', 'link'));
    expect(attemptOwns(verifyRoot, a, path.join(a.root, 'runs', 'link'))).toBe('target-outside-attempt-root');
  });
});

describe('runVerify with an attempt id (real set-up and cleanup)', () => {
  it('a losing duplicate is refused before any set-up or cleanup, and the winner keeps its files', async () => {
    claimAttempt(verifyRoot, ID_A);
    const winnerFile = writeSentinel(path.join(verifyPaths(home, HEAD, { attemptId: ID_A }).runDir));
    const { seams, calls } = realFsSeams();
    const r = await runQuietly(input({ attemptId: ID_A }), seams);
    expect(r).toBeInstanceOf(AttemptClaimRefused);
    expect((r as AttemptClaimRefused).reason).toBe('attempt-id-reused');
    expect(calls).toEqual([]); // no seam touched: nothing created, nothing removed
    expect(fs.readFileSync(winnerFile, 'utf8')).toBe('keep me');
  });

  it('two attempts on one head: each cleans only its own root, in either order; siblings and the default run survive', async () => {
    const ordinary = writeSentinel(verifyPaths(home, HEAD).runDir);
    const ordinaryReport = writeSentinel(verifyPaths(home, HEAD).reportsDir);
    const kept = path.join(verifyRoot, 'kept-failed.json');
    fs.writeFileSync(kept, JSON.stringify([verifyPaths(home, HEAD).runDir]));
    for (const [first, second] of [[ID_A, ID_B], [ID_B, ID_A]]) {
      const home2 = path.join(tmp, `order-${first}`);
      fs.mkdirSync(home2);
      const vr2 = path.join(home2, '.worktrees', '.verify');
      // The second attempt is mid-run: its root, checkout and reports exist with a marker of its own.
      claimAttempt(vr2, second);
      const p2 = verifyPaths(home2, HEAD, { attemptId: second });
      const otherCheckout = writeSentinel(p2.runDir);
      const otherReport = writeSentinel(p2.reportsDir);
      const otherEvidence = writeSentinel(p2.runDir, FAILURE_EVIDENCE_FILE);
      const { seams } = realFsSeams();
      await runQuietly(input({ agentHome: home2, attemptId: first }), seams);
      const p1 = verifyPaths(home2, HEAD, { attemptId: first });
      expect(fs.existsSync(path.dirname(p1.bare))).toBe(false); // the finished attempt gave back its root
      expect(fs.existsSync(path.join(vr2, ATTEMPTS_DIR, `${first}${USED_SUFFIX}`))).toBe(true); // its id stays used
      for (const f of [otherCheckout, otherReport, otherEvidence]) expect(fs.readFileSync(f, 'utf8')).toBe('keep me');
    }
    // The ordinary (no attempt id) run's checkout, reports and kept list are never touched.
    for (const f of [ordinary, ordinaryReport]) expect(fs.readFileSync(f, 'utf8')).toBe('keep me');
    expect(JSON.parse(fs.readFileSync(kept, 'utf8'))).toEqual([verifyPaths(home, HEAD).runDir]);
  });

  it('a root swapped for a symlink to a sibling during the run: cleanup removes nothing of the sibling', async () => {
    const b = claimAttempt(verifyRoot, ID_B);
    const pb = verifyPaths(home, HEAD, { attemptId: ID_B });
    const sibling = [writeSentinel(pb.runDir), writeSentinel(pb.reportsDir), writeSentinel(path.join(b.root, 'repo.git'))];
    const pa = verifyPaths(home, HEAD, { attemptId: ID_A });
    const rootA = path.dirname(pa.bare);
    const { seams, logs } = realFsSeams(() => {
      // While the run is set up, its root is moved away and replaced by a link to the sibling.
      fs.renameSync(rootA, path.join(tmp, 'a-moved'));
      fs.symlinkSync(b.root, rootA);
    });
    await runQuietly(input({ attemptId: ID_A }), seams);
    for (const f of sibling) expect(fs.readFileSync(f, 'utf8')).toBe('keep me');
    expect(fs.lstatSync(rootA).isSymbolicLink()).toBe(true);
    expect(logs.some((l) => l.event === 'attempt-cleanup-refused' && l.reason === 'attempt-root-symlink')).toBe(true);
  });

  it('a failure after checkout keeps the attempt root with its checkout; a sibling is untouched', async () => {
    const b = claimAttempt(verifyRoot, ID_B);
    const pb = verifyPaths(home, HEAD, { attemptId: ID_B });
    const sibling = [writeSentinel(pb.runDir), writeSentinel(pb.runDir, FAILURE_EVIDENCE_FILE), writeSentinel(path.join(b.root, 'repo.git'))];
    let installs = 0;
    const { seams } = realFsSeams(undefined, { pastCheckout: true, onRunInstall: () => { installs++; } });
    await runQuietly(input({ attemptId: ID_A }), seams);
    expect(installs).toBe(2); // the run got past its checkout: one install with main in the folder, one with the change
    const pa = verifyPaths(home, HEAD, { attemptId: ID_A });
    expect(fs.existsSync(path.join(pa.runDir, '.git'))).toBe(true); // a failed attempt keeps its checkout
    expect(fs.existsSync(path.join(pa.runDir, FAILURE_EVIDENCE_FILE))).toBe(true);
    for (const f of sibling) expect(fs.readFileSync(f, 'utf8')).toBe('keep me');
  });

  it('a root swapped for a link to a sibling after checkout: nothing is written, kept or removed in the sibling', async () => {
    const b = claimAttempt(verifyRoot, ID_B);
    const pb = verifyPaths(home, HEAD, { attemptId: ID_B });
    const sibling = [writeSentinel(pb.runDir), writeSentinel(pb.runDir, FAILURE_EVIDENCE_FILE), writeSentinel(pb.reportsDir), writeSentinel(path.join(b.root, 'repo.git'))];
    const rootA = path.join(verifyRoot, ATTEMPTS_DIR, ID_A);
    const { seams, logs } = realFsSeams(undefined, { pastCheckout: true, onRunInstall: () => {
      fs.renameSync(rootA, path.join(tmp, 'a-moved'));
      fs.symlinkSync(b.root, rootA);
    } });
    const r = await runQuietly(input({ attemptId: ID_A }), seams) as { keptWorktree?: string | null };
    for (const f of sibling) expect(fs.readFileSync(f, 'utf8')).toBe('keep me');
    expect(fs.readdirSync(pb.runDir).sort()).toEqual([FAILURE_EVIDENCE_FILE, 'sentinel.txt'].sort());
    expect(fs.existsSync(path.join(b.root, 'kept-failed.json'))).toBe(false);
    expect(r?.keptWorktree ?? null).toBeNull(); // the sibling's path is never reported as kept
    expect(logs.some((l) => l.event === 'attempt-cleanup-refused' && l.reason === 'attempt-root-symlink')).toBe(true);
  });

  it('an intact root whose checkout was replaced by a link to a sibling: the sibling is never kept or written', async () => {
    const b = claimAttempt(verifyRoot, ID_B);
    const pb = verifyPaths(home, HEAD, { attemptId: ID_B });
    const sibling = [writeSentinel(pb.runDir), writeSentinel(path.join(b.root, 'repo.git'))];
    const pa = verifyPaths(home, HEAD, { attemptId: ID_A });
    const { seams, logs } = realFsSeams(undefined, { pastCheckout: true, onRunInstall: () => {
      SafeFsExecutor.safeRmSync(pa.runDir, { recursive: true, force: true, operation: 'test:replace-checkout' });
      fs.symlinkSync(pb.runDir, pa.runDir);
    } });
    const r = await runQuietly(input({ attemptId: ID_A }), seams) as { keptWorktree?: string | null };
    for (const f of sibling) expect(fs.readFileSync(f, 'utf8')).toBe('keep me');
    expect(fs.readdirSync(pb.runDir)).toEqual(['sentinel.txt']);
    expect(r?.keptWorktree ?? null).toBeNull();
    expect(logs.some((l) => l.event === 'attempt-cleanup-refused' && l.target === pa.runDir)).toBe(true);
  });

  it('an overfull kept list naming a sibling checkout: eviction never reaches the sibling', async () => {
    claimAttempt(verifyRoot, ID_B);
    const pb = verifyPaths(home, HEAD, { attemptId: ID_B });
    const siblingFile = writeSentinel(pb.runDir);
    const ordinaryFile = writeSentinel(verifyPaths(home, HEAD).runDir);
    const pa = verifyPaths(home, HEAD, { attemptId: ID_A });
    const { seams, logs } = realFsSeams(undefined, { pastCheckout: true, onRunInstall: () => {
      // The oldest entries point outside this attempt: a sibling's checkout and the default run's.
      fs.writeFileSync(pa.keptListFile, JSON.stringify([pb.runDir, verifyPaths(home, HEAD).runDir, path.join(pa.runsDir, 'x1'), path.join(pa.runsDir, 'x2')]));
    } });
    await runQuietly(input({ attemptId: ID_A }), seams);
    expect(fs.readFileSync(siblingFile, 'utf8')).toBe('keep me');
    expect(fs.readFileSync(ordinaryFile, 'utf8')).toBe('keep me');
    expect(logs.some((l) => l.event === 'attempt-scope-refused')).toBe(true);
  });

  it('without an attempt id nothing is claimed and no attempts folder is made', async () => {
    const { seams } = realFsSeams();
    await runQuietly(input(), seams);
    expect(fs.existsSync(path.join(verifyRoot, ATTEMPTS_DIR))).toBe(false);
  });
});
