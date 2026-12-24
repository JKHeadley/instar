/**
 * The sweep of finished attempt roots (src/localVerify/attemptRoot.ts sweepAttemptRoots) and its
 * wiring into runVerify. Real folders in a temp home; process liveness and folder use are
 * injected so each decision boundary is driven directly.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runVerify, type VerifyRunInput, type OrchestratorSeams } from '../../src/localVerify/orchestrator.js';
import { claimAttempt, processAlive, sweepAttemptRoots, ATTEMPTS_DIR, MAX_PID, USED_SUFFIX, type AttemptSweepDeps } from '../../src/localVerify/attemptRoot.js';
import { execFileSync } from 'node:child_process';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const HEAD = 'a'.repeat(40);
const BASE = 'b'.repeat(40);
const DEAD_PID = 4_000_000; // above any pid this suite's machines hand out
const ids = ['1111111111111111', '2222222222222222', '3333333333333333', '4444444444444444', '5555555555555555'];
const OWN = 'ffffffffffffffff';

let tmp: string;
let home: string;
let verifyRoot: string;
let attempts: string;

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lv-sweep-')));
  home = path.join(tmp, 'agent');
  fs.mkdirSync(home);
  verifyRoot = path.join(home, '.worktrees', '.verify');
  attempts = path.join(verifyRoot, ATTEMPTS_DIR);
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'test:lv-sweep-cleanup' });
});

/** A finished attempt: claimed, with a checkout file, its marker naming `pid`, its age set by mtime. */
function finished(id: string, ageMin: number, pid = DEAD_PID): string {
  const c = claimAttempt(verifyRoot, id);
  fs.mkdirSync(path.join(c.root, 'runs', HEAD.slice(0, 12)), { recursive: true });
  fs.writeFileSync(path.join(c.root, 'runs', HEAD.slice(0, 12), 'evidence.txt'), 'kept failure');
  fs.writeFileSync(path.join(attempts, `${id}${USED_SUFFIX}`), `${pid} 2026-12-14T00:00:00.000Z\n`);
  const t = new Date(Date.now() - ageMin * 60_000);
  fs.utimesSync(c.root, t, t);
  // Some cases delete an entry and make it again at once. Linux can give the new one the same inode
  // number, and file times there can stand still for up to 10 ms; after this pause they differ.
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  return c.root;
}

function deps(over: Partial<AttemptSweepDeps> = {}) {
  const logs: Array<Record<string, unknown>> = [];
  const removedCalls: string[] = [];
  const d: AttemptSweepDeps = {
    inUse: () => false,
    inUseNow: () => false,
    pidAlive: (pid) => pid !== DEAD_PID,
    removeTree: async (dir) => { removedCalls.push(dir); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test:lv-sweep-remove' }); },
    log: (e) => { logs.push(e); },
    ...over,
  };
  return { d, logs, removedCalls };
}

const reasonOf = (r: { kept: Array<{ dir: string; reason: string }> }, dir: string) => r.kept.find((k) => k.dir === dir)?.reason ?? null;

describe('sweepAttemptRoots', () => {
  it('removes finished roots beyond the newest kept few, oldest first; every used marker stays', async () => {
    const roots = ids.map((id, i) => finished(id, 10 * (i + 1))); // ids[0] newest, ids[4] oldest
    const { d } = deps();
    const r = await sweepAttemptRoots(verifyRoot, null, 3, d);
    expect(r.removed.sort()).toEqual([roots[3], roots[4]].sort());
    for (const k of roots.slice(0, 3)) expect(reasonOf(r, k)).toBe('newest-kept');
    for (const id of ids) expect(fs.existsSync(path.join(attempts, `${id}${USED_SUFFIX}`))).toBe(true);
    expect(() => claimAttempt(verifyRoot, ids[4])).toThrow(/attempt-id-reused/); // a removed id stays used
  });

  it('keeps a root whose owner is running, one in use, and one whose use cannot be read', async () => {
    const running = finished(ids[0], 50, process.pid);
    const inUse = finished(ids[1], 50);
    const unreadable = finished(ids[2], 50);
    const { d } = deps({ inUse: (dir) => (dir === inUse ? true : dir === unreadable ? null : false) });
    const r = await sweepAttemptRoots(verifyRoot, null, 0, d);
    expect(r.removed).toEqual([]);
    expect(reasonOf(r, running)).toBe('owner-running');
    expect(reasonOf(r, inUse)).toBe('in-use');
    expect(reasonOf(r, unreadable)).toBe('use-unreadable');
  });

  it('keeps a root with no marker or a marker it cannot read, and never touches its own attempt', async () => {
    const noMarker = finished(ids[0], 50);
    SafeFsExecutor.safeRmSync(path.join(attempts, `${ids[0]}${USED_SUFFIX}`), { force: true, operation: 'test:drop-marker' });
    const linkMarker = finished(ids[1], 50);
    const markerPath = path.join(attempts, `${ids[1]}${USED_SUFFIX}`);
    SafeFsExecutor.safeRmSync(markerPath, { force: true, operation: 'test:drop-marker' });
    fs.writeFileSync(path.join(tmp, 'elsewhere.used'), `${DEAD_PID} x\n`);
    fs.symlinkSync(path.join(tmp, 'elsewhere.used'), markerPath); // a marker that is a link is not read
    const garbled = finished(ids[2], 50);
    fs.writeFileSync(path.join(attempts, `${ids[2]}${USED_SUFFIX}`), 'not a pid\n');
    const own = finished(OWN, 50);
    const { d, removedCalls } = deps();
    const r = await sweepAttemptRoots(verifyRoot, OWN, 0, d);
    expect(removedCalls).toEqual([]);
    expect(reasonOf(r, noMarker)).toBe('owner-unknown');
    expect(reasonOf(r, linkMarker)).toBe('owner-unknown');
    expect(reasonOf(r, garbled)).toBe('owner-unknown');
    expect(fs.existsSync(own)).toBe(true);
    expect(reasonOf(r, own)).toBeNull(); // not even a candidate
  });

  it('a link named like an attempt id is kept and its target untouched', async () => {
    finished(ids[0], 50);
    const sibling = path.join(tmp, 'sibling');
    fs.mkdirSync(sibling);
    fs.writeFileSync(path.join(sibling, 'sentinel.txt'), 'keep me');
    const link = path.join(attempts, ids[1]);
    fs.symlinkSync(sibling, link);
    fs.writeFileSync(path.join(attempts, `${ids[1]}${USED_SUFFIX}`), `${DEAD_PID} x\n`);
    const { d, removedCalls } = deps();
    const r = await sweepAttemptRoots(verifyRoot, null, 0, d);
    expect(reasonOf(r, link)).toBe('not-a-real-directory');
    expect(removedCalls).not.toContain(link);
    expect(fs.readFileSync(path.join(sibling, 'sentinel.txt'), 'utf8')).toBe('keep me');
  });

  it('a root replaced between the check and its removal is kept, never removed', async () => {
    const newer = finished(ids[0], 10);
    const older = finished(ids[1], 20);
    const sibling = path.join(tmp, 'sibling');
    fs.mkdirSync(sibling);
    fs.writeFileSync(path.join(sibling, 'sentinel.txt'), 'keep me');
    const { d, removedCalls } = deps({
      removeTree: async (dir) => {
        removedCalls.push(dir);
        SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test:lv-sweep-remove' });
        if (dir === newer) { // the first removal swaps the next root for a link to a sibling
          SafeFsExecutor.safeRmSync(older, { recursive: true, force: true, operation: 'test:swap' });
          fs.symlinkSync(sibling, older);
        }
      },
    });
    const r = await sweepAttemptRoots(verifyRoot, null, 0, d);
    expect(r.removed).toEqual([newer]);
    expect(reasonOf(r, older)).toBe('changed-before-removal');
    expect(removedCalls).toEqual([newer]);
    expect(fs.readFileSync(path.join(sibling, 'sentinel.txt'), 'utf8')).toBe('keep me');
  });

  it('a root recreated in place (same name, new folder) between check and removal is kept', async () => {
    const newer = finished(ids[0], 10);
    const older = finished(ids[1], 20);
    const { d } = deps({
      removeTree: async (dir) => {
        SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test:lv-sweep-remove' });
        if (dir === newer) {
          SafeFsExecutor.safeRmSync(older, { recursive: true, force: true, operation: 'test:swap' });
          fs.mkdirSync(older);
          fs.writeFileSync(path.join(older, 'someone-elses.txt'), 'keep me');
        }
      },
    });
    const r = await sweepAttemptRoots(verifyRoot, null, 0, d);
    expect(reasonOf(r, older)).toBe('changed-before-removal');
    expect(fs.readFileSync(path.join(older, 'someone-elses.txt'), 'utf8')).toBe('keep me');
  });

  it('skips quietly when there is no attempts folder, and refuses a symlinked one', async () => {
    const { d, logs } = deps();
    expect((await sweepAttemptRoots(verifyRoot, null, 0, d)).skipped).toBe('verify-root-missing');
    fs.mkdirSync(verifyRoot, { recursive: true });
    expect((await sweepAttemptRoots(verifyRoot, null, 0, d)).skipped).toBe('attempts-dir-missing');
    const elsewhere = path.join(tmp, 'elsewhere');
    fs.mkdirSync(path.join(elsewhere, ids[0]), { recursive: true });
    fs.symlinkSync(elsewhere, attempts);
    const r = await sweepAttemptRoots(verifyRoot, null, 0, d);
    expect(r.skipped).toBe('attempts-dir-symlink');
    expect(fs.existsSync(path.join(elsewhere, ids[0]))).toBe(true);
    expect(logs.map((l) => l.reason)).toContain('attempts-dir-symlink');
  });

  it('processAlive: this process is running, an unused pid is not, and an invalid pid counts as running', () => {
    expect(processAlive(process.pid)).toBe(true);
    expect(processAlive(DEAD_PID)).toBe(false);
    for (const bad of [0, -1, MAX_PID + 1, Number.NaN, 1.5]) expect(processAlive(bad)).toBe(true);
  });

  it('a marker that is not exactly the claim line is owner-unknown: truncated, out of range, extra bytes, zero', async () => {
    const bad = ['123', '123 2026-12-14T00:00:00.000Z', `${MAX_PID + 1} 2026-12-14T00:00:00.000Z\n`, '12345678901 2026-12-14T00:00:00.000Z\n',
      '0 2026-12-14T00:00:00.000Z\n', `${DEAD_PID} 2026-12-14T00:00:00.000Z\nextra`, ` ${DEAD_PID} 2026-12-14T00:00:00.000Z\n`,
      `${DEAD_PID} 2026-13-14T00:00:00.000Z\n`, `${DEAD_PID} 2026-02-31T00:00:00.000Z\n`, `${DEAD_PID} 2026-12-14T25:00:00.000Z\n`];
    const roots = bad.map((text, i) => {
      const id = `${i + 1}`.repeat(16);
      const root = finished(id, 50);
      fs.writeFileSync(path.join(attempts, `${id}${USED_SUFFIX}`), text);
      return root;
    });
    const { d, removedCalls } = deps({ pidAlive: () => false });
    const r = await sweepAttemptRoots(verifyRoot, null, 0, d);
    expect(removedCalls).toEqual([]);
    for (const root of roots) expect(reasonOf(r, root)).toBe('owner-unknown');
  });

  it('a marker that is a FIFO or a folder is owner-unknown, and the FIFO does not stall the sweep', async () => {
    const fifoRoot = finished(ids[0], 50);
    const fifo = path.join(attempts, `${ids[0]}${USED_SUFFIX}`);
    SafeFsExecutor.safeRmSync(fifo, { force: true, operation: 'test:drop-marker' });
    execFileSync('mkfifo', [fifo]);
    const dirRoot = finished(ids[1], 50);
    const dirMarker = path.join(attempts, `${ids[1]}${USED_SUFFIX}`);
    SafeFsExecutor.safeRmSync(dirMarker, { force: true, operation: 'test:drop-marker' });
    fs.mkdirSync(dirMarker);
    const { d, removedCalls } = deps({ pidAlive: () => false });
    const r = await sweepAttemptRoots(verifyRoot, null, 0, d);
    expect(removedCalls).toEqual([]);
    expect(reasonOf(r, fifoRoot)).toBe('owner-unknown');
    expect(reasonOf(r, dirRoot)).toBe('owner-unknown');
  });

  it('a later root that becomes busy, gets a running owner, or a new marker during an earlier removal is kept', async () => {
    const first = finished(ids[0], 10);
    const busy = finished(ids[1], 20);
    const revived = finished(ids[2], 30);
    const remarked = finished(ids[3], 40);
    const busyNow = new Set<string>();
    let revivedAlive = false;
    const { d, removedCalls } = deps({
      inUseNow: (dir) => busyNow.has(dir),
      pidAlive: (pid) => (pid === 777 ? revivedAlive : pid !== DEAD_PID),
      removeTree: async (dir) => {
        removedCalls.push(dir);
        SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test:lv-sweep-remove' });
        if (dir === first) {
          busyNow.add(busy); // a reader starts in the next root
          revivedAlive = true; // the next root's owner is found running
          const m = path.join(attempts, `${ids[3]}${USED_SUFFIX}`); // the last root's marker is replaced
          SafeFsExecutor.safeRmSync(m, { force: true, operation: 'test:replace-marker' });
          fs.writeFileSync(m, `${DEAD_PID} 2026-12-14T00:00:00.000Z\n`);
        }
      },
    });
    fs.writeFileSync(path.join(attempts, `${ids[2]}${USED_SUFFIX}`), '777 2026-12-14T00:00:00.000Z\n');
    const r = await sweepAttemptRoots(verifyRoot, null, 0, d);
    expect(removedCalls).toEqual([first]);
    expect(reasonOf(r, busy)).toBe('in-use');
    expect(reasonOf(r, revived)).toBe('owner-running');
    expect(reasonOf(r, remarked)).toBe('owner-changed-before-removal');
    for (const k of [busy, revived, remarked]) expect(fs.existsSync(k)).toBe(true);
  });

  it('a root replaced while the fresh use scan runs is kept: identity is checked after the scan', async () => {
    const root = finished(ids[0], 50);
    const { d, removedCalls } = deps({
      inUseNow: (dir) => {
        // The scan is slow; meanwhile the folder is replaced by a new one under the same name.
        SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test:swap-during-scan' });
        fs.mkdirSync(dir);
        fs.writeFileSync(path.join(dir, 'someone-elses.txt'), 'keep me');
        return false;
      },
    });
    const r = await sweepAttemptRoots(verifyRoot, null, 0, d);
    expect(removedCalls).toEqual([]);
    expect(reasonOf(r, root)).toBe('changed-before-removal');
    expect(fs.readFileSync(path.join(root, 'someone-elses.txt'), 'utf8')).toBe('keep me');
  });

  it('a marker replaced while the fresh use scan runs is kept', async () => {
    const root = finished(ids[0], 50);
    const m = path.join(attempts, `${ids[0]}${USED_SUFFIX}`);
    const { d, removedCalls } = deps({
      inUseNow: () => {
        SafeFsExecutor.safeRmSync(m, { force: true, operation: 'test:replace-marker' });
        fs.writeFileSync(m, `${DEAD_PID} 2026-12-14T00:00:00.000Z\n`);
        return false;
      },
    });
    const r = await sweepAttemptRoots(verifyRoot, null, 0, d);
    expect(removedCalls).toEqual([]);
    expect(reasonOf(r, root)).toBe('owner-changed-before-removal');
  });

  it('use that cannot be read just before removal keeps the root', async () => {
    const root = finished(ids[0], 50);
    const { d, removedCalls } = deps({ inUseNow: () => null });
    const r = await sweepAttemptRoots(verifyRoot, null, 0, d);
    expect(removedCalls).toEqual([]);
    expect(reasonOf(r, root)).toBe('use-unreadable');
  });
});

function input(over: Partial<VerifyRunInput> = {}): VerifyRunInput {
  return {
    repo: 'JKHeadley/instar', pr: 42, headSha: HEAD, baseSha: BASE, baseRefName: 'main', agentHome: home,
    remoteUrl: 'https://github.com/JKHeadley/instar.git', nodeVersion: 'v24.1.0', machineId: 'm_test',
    verifierVersion: '1.3.0', policyHash: 'f'.repeat(64), protectedList: [],
    baseEnv: { PATH: '/usr/bin:/bin', HOME: '/Users/x', CI: 'true' },
    isolation: { allowed: true, notCleanOnGreenMain: [] }, ...over,
  };
}

/** Seams over the real filesystem; git fails at fetch, which comes after the set-up sweeps. */
function realFsSeams(withInUse: boolean) {
  const logs: Array<Record<string, unknown>> = [];
  let t = 1_700_000_000_000;
  const seams = {
    now: () => (t += 10),
    log: (e: Record<string, unknown>) => { logs.push(e); },
    pidAlive: (pid: number) => pid !== DEAD_PID,
    async git(args: string[]) {
      if (args[0] === 'init') {
        const bare = args[args.length - 1];
        fs.mkdirSync(path.join(bare, 'objects'), { recursive: true });
        fs.mkdirSync(path.join(bare, 'refs'), { recursive: true });
        fs.writeFileSync(path.join(bare, 'HEAD'), 'ref: refs/heads/main\n');
      }
      if (args[0] === 'fetch') return { status: 1, stdout: '', stderr: 'fatal: no network in this test', timedOut: false };
      return { status: 0, stdout: '', stderr: '', timedOut: false };
    },
    async exec() { return { status: 1, signal: null, stdout: '', stderr: '', deadlineKilled: false, pid: null }; },
    fs: {
      exists: (p: string) => fs.existsSync(p),
      mkdirp: (p: string) => { fs.mkdirSync(p, { recursive: true }); },
      writeFile: (p: string, d: string | Uint8Array, o?: { mode: number; flag: 'wx' }) => { fs.writeFileSync(p, d, o); },
      readFile: (p: string) => { try { return fs.readFileSync(p, 'utf-8'); } catch { return null; } },
      mkdtemp: (prefix: string) => fs.mkdtempSync(path.join(tmp, prefix)),
      removeTree: async (p: string) => { SafeFsExecutor.safeRmSync(p, { recursive: true, force: true, operation: 'test:lv-sweep-removeTree' }); },
      ...(withInUse ? { inUse: () => false, inUseNow: () => false, list: (p: string) => { try { return fs.readdirSync(p); } catch { return null; } } } : {}),
    },
  } as unknown as OrchestratorSeams;
  return { seams, logs };
}

describe('runVerify with an attempt id sweeps other attempts that are over', () => {
  it('removes finished roots beyond the newest three, keeps a running one, and keeps its own', async () => {
    const roots = ids.map((id, i) => finished(id, 10 * (i + 1)));
    const running = finished('6666666666666666', 90, process.pid);
    const { seams, logs } = realFsSeams(true);
    try { await runVerify(input({ attemptId: OWN }), seams); } catch { /* the fetch fails after the sweep */ }
    expect(fs.existsSync(roots[3])).toBe(false);
    expect(fs.existsSync(roots[4])).toBe(false);
    for (const k of roots.slice(0, 3)) expect(fs.existsSync(k)).toBe(true);
    expect(fs.existsSync(running)).toBe(true);
    expect(logs.some((l) => l.event === 'attempt-sweep' && l.removed === 2)).toBe(true);
  });

  it('without the folder-use seam nothing is swept', async () => {
    const roots = ids.map((id, i) => finished(id, 10 * (i + 1)));
    const { seams, logs } = realFsSeams(false);
    try { await runVerify(input({ attemptId: OWN }), seams); } catch { /* the fetch fails */ }
    for (const k of roots) expect(fs.existsSync(k)).toBe(true);
    expect(logs.some((l) => l.event === 'attempt-sweep')).toBe(false);
  });

  it('a run without an attempt id never sweeps attempts', async () => {
    const roots = ids.map((id, i) => finished(id, 10 * (i + 1)));
    const { seams, logs } = realFsSeams(true);
    try { await runVerify(input(), seams); } catch { /* the fetch fails */ }
    for (const k of roots) expect(fs.existsSync(k)).toBe(true);
    expect(logs.some((l) => l.event === 'attempt-sweep')).toBe(false);
  });
});
