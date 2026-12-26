// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-1 tests: a local PR run whose protected-main base moved is retired only when its tested
 * base tree differs from the new main's tree, and the operator cancels one exact run
 * (src/localVerify/staleRunRetire.ts, LocalVerifyService considerStaleRetire / operatorCancelRun).
 * Real fs in a temp state dir; the child process, gh, git trees, the lease and the clock are fakes.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { LocalVerifyService, type LocalVerifyServiceSeams, type PrView, type InFlightIntent, type QueueEntry } from '../../../src/localVerify/LocalVerifyService.js';
import { computePolicyHash } from '../../../src/localVerify/policy.js';
import { attemptRef, retireExclusion, treeVerdict } from '../../../src/localVerify/staleRunRetire.js';
import type { LocalVerifyRecord } from '../../../src/localVerify/record.js';
import type { VerifyRunResult } from '../../../src/localVerify/orchestrator.js';

const REPO = 'JKHeadley/instar';
const sha = (c: string) => c.repeat(40);
const B = sha('b'); const C = sha('c'); const D = sha('d');
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'staleRunRetire.test.ts' }); });

const view = (over: Partial<PrView> = {}): PrView => ({ author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: sha('a'), baseRefName: 'main', baseRefOid: B, ...over });
const record = (over: Partial<LocalVerifyRecord> = {}): LocalVerifyRecord => ({
  repo: REPO, pr: 1, headSha: sha('a'), baseSha: B, baseRefName: 'main', mergeTree: sha('e'),
  lanes: [{ name: 'unit', gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 }],
  nodeVersion: 'v24', machineId: 'm1', startedAt: '2026-10-21T10:00:00.000Z', finishedAt: '2026-10-21T10:40:00.000Z',
  outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
  verifierVersion: '1.0.0', policyHash: computePolicyHash(), ...over,
});
const ok = (r: LocalVerifyRecord): VerifyRunResult => ({ kind: 'record', record: r, reasons: [], overlaps: [], keptWorktree: null });

interface Spawned { pid: number; token: string; resultPath: string; resolve: (x: { status: number | null; signal: string | null }) => void; intent: InFlightIntent | null }

function setup(opts: { stateDir?: string } = {}) {
  const stateDir = opts.stateDir ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvretire-')));
  if (!opts.stateDir) {
    dirs.push(stateDir);
    fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({
      v: 1, machineId: 'm1', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-10-21T00:00:00.000Z',
    }));
  }
  const views: Record<number, PrView> = { 1: view() };
  let main = B;
  /** commit → tree; absent = unreadable. */
  const trees: Record<string, string> = { [B]: sha('1'), [C]: sha('2'), [D]: sha('3') };
  /** When set, tree reads wait for it (simultaneous events). */
  let gate: Promise<void> | null = null;
  const spawned: Spawned[] = [];
  const alive = new Set<number>();
  const kills: Array<{ pgid: number; signal: string }> = [];
  const procArgs = new Map<number, string>();
  const lease = { holds: true, epoch: 7, holder: 'm1' };
  let pid = 7000;
  const intentPath = path.join(stateDir, 'state', 'local-verify', 'inflight.json');
  const seams: LocalVerifyServiceSeams = {
    prView: async (pr) => views[pr] ?? null,
    baseHead: async () => main,
    isPrOpen: async () => true,
    commitInfo: async (c) => { if (gate) await gate; return trees[c] ? { tree: trees[c] } as never : null; },
    spawnRun: (a) => {
      const p = ++pid;
      alive.add(p);
      let intent: InFlightIntent | null = null;
      try { intent = JSON.parse(fs.readFileSync(intentPath, 'utf-8')); } catch { /* none */ }
      let resolve!: Spawned['resolve'];
      const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { resolve = r; });
      spawned.push({ pid: p, token: a.args[a.args.indexOf('--attempt-token') + 1], resultPath: a.args[a.args.indexOf('--result') + 1], resolve, intent });
      return { pid: p, exited };
    },
    isGroupAlive: (g) => alive.has(g),
    killGroup: (g, s) => { kills.push({ pgid: g, signal: s }); alive.delete(g); },
    readProcessArgs: async (p) => procArgs.get(p) ?? null,
    foreignSuiteHolders: () => [],
    suiteCapacity: () => 1,
    setSuitePriority: () => {},
    now: () => Date.parse('2026-10-21T12:00:00.000Z'),
    setTimer: () => {},
  };
  const svc = new LocalVerifyService({
    repo: REPO, stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'm1', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' },
  }, seams);
  svc.setPeerWiring({ lease: { holdsLease: () => lease.holds, leaseEpoch: () => lease.epoch, holderMachineId: () => lease.holder } });
  let controls = false;
  svc.setQueueControlsEnabled(() => controls);
  const flush = () => new Promise((r) => setImmediate(r));
  const finish = async (i: number, result: VerifyRunResult | null) => {
    const s = spawned[i];
    if (result) fs.writeFileSync(s.resultPath, JSON.stringify(result));
    alive.delete(s.pid);
    s.resolve({ status: 0, signal: null });
    await flush(); await flush();
  };
  const audits = () => {
    try { return fs.readFileSync(path.join(stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown> & { event: string }); }
    catch { return []; }
  };
  const queueFile = () => JSON.parse(fs.readFileSync(svc.queuePath, 'utf-8')) as { entries: Array<Record<string, unknown>> };
  /** Protected main moves to `to` (the reconcile loop's observation) and its checks settle. */
  const moveMain = async (to: string) => { main = to; svc.noteMainHead(to, false); await svc.settle(); await flush(); };
  const internal = svc as unknown as { inFlight: { entry: QueueEntry; token: string } | null; queue: QueueEntry[] };
  return {
    svc, seams, stateDir, views, trees, spawned, alive, kills, procArgs, lease, audits, queueFile, moveMain, finish, flush, internal, intentPath,
    setMain: (m: string) => { main = m; },
    setGate: (g: Promise<void> | null) => { gate = g; },
    setControls: (v: boolean) => { controls = v; },
  };
}

/** A running PR 1 on base B. */
async function running() {
  const s = setup();
  await s.svc.request(1);
  expect(s.spawned).toHaveLength(1);
  expect(s.spawned[0].intent?.baseSha).toBe(B);
  return s;
}

const sigterms = (s: ReturnType<typeof setup>) => s.kills.filter((k) => k.signal === 'SIGTERM');

describe('pure rules', () => {
  it('only an ordinary local PR run on protected main qualifies', () => {
    const e = { baseRefName: 'main', baseSha: B };
    expect(retireExclusion(e, { trial: false, newMain: C })).toBeNull();
    expect(retireExclusion({ ...e, kind: 'main' }, { trial: false, newMain: C })).toBe('main-check');
    expect(retireExclusion({ ...e, stack: {} }, { trial: false, newMain: C })).toBe('stacked');
    expect(retireExclusion({ ...e, peerAttempt: {} }, { trial: false, newMain: C })).toBe('peer-attempt');
    expect(retireExclusion({ ...e, preflightReplay: true }, { trial: false, newMain: C })).toBe('preflight-replay');
    expect(retireExclusion(e, { trial: true, newMain: C })).toBe('trial');
    expect(retireExclusion({ ...e, baseRefName: 'release' }, { trial: false, newMain: C })).toBe('not-main-base');
    expect(retireExclusion(e, { trial: false, newMain: B })).toBe('base-current');
  });
  it('trees: differs, equal, unreadable', () => {
    expect(treeVerdict('x', 'y')).toBe('differs');
    expect(treeVerdict('x', 'x')).toBe('equal');
    expect(treeVerdict(null, 'x')).toBe('unreadable');
    expect(treeVerdict('x', undefined)).toBe('unreadable');
  });
  it('attemptRef is a stable 16-hex name that does not contain the token', () => {
    const t = 'f'.repeat(32);
    expect(attemptRef(t)).toMatch(/^[0-9a-f]{16}$/);
    expect(attemptRef(t)).toBe(attemptRef(t));
    expect(t.includes(attemptRef(t))).toBe(false);
  });
});

describe('retiring a run whose protected-main base moved', () => {
  it('differing trees: persists one replacement first, signals the exact child, and starts the replacement only after the old exit', async () => {
    const s = await running();
    const firstQueuedAt = s.internal.inFlight!.entry.firstQueuedAt;
    await s.moveMain(C);
    expect(sigterms(s)).toEqual([{ pgid: s.spawned[0].pid, signal: 'SIGTERM' }]);
    // Durable before the signal: one unmarked entry, original age, the new base, attempts given back.
    const q = s.queueFile().entries;
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ pr: 1, headSha: sha('a'), baseSha: C, firstQueuedAt, attempts: 0 });
    expect(q[0].inFlight).toBeUndefined();
    const retired = s.audits().find((a) => a.event === 'stale-base-retired')!;
    expect(retired).toMatchObject({ pr: 1, testedBaseSha: B, mainSha: C, testedBaseTree: sha('1'), mainTree: sha('2'), attemptRef: attemptRef(s.spawned[0].token) });
    expect(s.audits().findIndex((a) => a.event === 'stale-base-retired')).toBeLessThan(s.audits().findIndex((a) => a.event === 'cancel'));
    // Not dispatched while the old child is unsettled.
    expect(s.spawned).toHaveLength(1);
    expect(s.svc.snapshot().inFlight).toMatchObject({ pr: 1, cancelling: true, replacementQueued: true });
    // A late result of the old child is never indexed.
    await s.finish(0, ok(record()));
    expect(s.svc.getRecord(1, sha('a'), 'main')).toBeNull();
    expect(s.spawned).toHaveLength(2);
    expect(s.spawned[1].intent?.baseSha).toBe(C);
    expect(s.audits().filter((a) => a.event === 'started').map((a) => a.attempt)).toEqual([1, 1]); // a moved main is not a failed attempt
    expect(s.svc.snapshot().queue).toHaveLength(0);
    await s.finish(1, ok(record({ baseSha: C })));
    expect(s.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('success');
  });

  it('equal trees keep the run (the merge hand-off would accept it)', async () => {
    const s = await running();
    s.trees[C] = s.trees[B];
    await s.moveMain(C);
    expect(s.kills).toEqual([]);
    expect(s.audits().find((a) => a.event === 'stale-base-kept')).toMatchObject({ reason: 'base-tree-equal' });
  });

  it('an unreadable tree keeps the run', async () => {
    const s = await running();
    delete s.trees[C];
    await s.moveMain(C);
    expect(s.kills).toEqual([]);
    expect(s.audits().find((a) => a.event === 'stale-base-kept')).toMatchObject({ reason: 'base-tree-unreadable' });
  });

  it('a landing in other files keeps the run; one that shares a file or cannot be read stops it', async () => {
    for (const [files, kept] of [[['src/b.ts'], true], [['src/a.ts'], false], [['tests/helpers/x.ts'], false], [null, false]] as const) {
      const s = await running();
      s.seams.commitInfo = async (c) => ({ subject: 'fix: a landing (#2)', parents: [B], tree: s.trees[c], files: null });
      s.seams.changedPaths = async (_from, to) => (to === C ? files && [...files] : ['src/a.ts']);
      await s.moveMain(C);
      expect(sigterms(s)).toHaveLength(kept ? 0 : 1);
      expect(s.audits().some((a) => a.event === 'stale-base-kept' && a.reason === 'landing-apart')).toBe(kept);
    }
  });

  it('a run that completes while its trees are read is indexed, never retired', async () => {
    const s = await running();
    let open!: () => void;
    s.setGate(new Promise<void>((r) => { open = r; }));
    s.setMain(C);
    s.svc.noteMainHead(C, false);
    await s.finish(0, ok(record()));
    open();
    await s.svc.settle();
    expect(sigterms(s)).toEqual([]);
    expect(s.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('success');
    expect(s.audits().some((a) => a.event === 'stale-base-retired')).toBe(false);
  });

  it('a result already on disk (exit not yet handled) keeps the run', async () => {
    const s = await running();
    fs.writeFileSync(s.spawned[0].resultPath, JSON.stringify(ok(record())));
    await s.moveMain(C);
    expect(s.kills).toEqual([]);
    expect(s.audits().find((a) => a.event === 'stale-base-kept')).toMatchObject({ reason: 'result-on-disk' });
  });

  it('repeated advances coalesce: one check per head, a superseded check stands down, one replacement', async () => {
    const s = await running();
    let open!: () => void;
    s.setGate(new Promise<void>((r) => { open = r; }));
    s.setMain(C);
    s.svc.noteMainHead(C, false);
    s.svc.noteMainHead(C, false); // the same observation again: no second check
    s.setMain(D);
    s.svc.noteMainHead(D, false);
    open();
    await s.svc.settle();
    await s.flush();
    expect(sigterms(s)).toHaveLength(1);
    expect(s.audits().filter((a) => a.event === 'stale-base-retired').map((a) => a.mainSha)).toEqual([D]);
    expect(s.queueFile().entries).toEqual([expect.objectContaining({ pr: 1, baseSha: D })]);
    // A later advance while the old child is still exiting adds nothing.
    await s.moveMain(C);
    expect(sigterms(s)).toHaveLength(1);
    await s.finish(0, null);
    expect(s.spawned).toHaveLength(2);
  });

  it('a lease change during the read keeps the run', async () => {
    const s = await running();
    let open!: () => void;
    s.setGate(new Promise<void>((r) => { open = r; }));
    s.setMain(C);
    s.svc.noteMainHead(C, false);
    s.lease.epoch = 8;
    open();
    await s.svc.settle();
    expect(s.kills).toEqual([]);
  });

  it('an operator hold wins: a held running change is left alone, and a hold placed before the exit parks the replacement', async () => {
    const a = await running();
    a.setControls(true);
    expect((await a.svc.operatorHold({ pr: 1, by: 'test', reason: 'parked' })).ok).toBe(true);
    await a.moveMain(C);
    expect(a.kills).toEqual([]);
    expect(a.audits().find((x) => x.event === 'stale-base-kept')).toMatchObject({ reason: 'operator-held' });

    const b = await running();
    b.setControls(true);
    await b.moveMain(C);
    expect(sigterms(b)).toHaveLength(1);
    expect((await b.svc.operatorHold({ pr: 1, by: 'test', reason: 'parked' })).ok).toBe(true);
    await b.finish(0, null);
    expect(b.spawned).toHaveLength(1);
    expect(b.svc.snapshot().operator?.held).toEqual([expect.objectContaining({ pr: 1 })]);
  });

  it('a newer PR head wins over the waiting replacement and keeps its place', async () => {
    const s = await running();
    const firstQueuedAt = s.internal.inFlight!.entry.firstQueuedAt;
    await s.moveMain(C);
    s.views[1] = view({ headRefOid: sha('f'), baseRefOid: C });
    expect(await s.svc.request(1)).toMatchObject({ ok: true, status: 'queued' });
    await s.finish(0, null);
    expect(s.spawned).toHaveLength(2);
    expect(s.spawned[1].intent?.headSha).toBe(sha('f'));
    expect(s.svc.snapshot().queue).toHaveLength(0);
    expect(s.audits().find((a) => a.event === 'stale-base-replacement-superseded')).toMatchObject({ pr: 1, newHeadSha: sha('f') });
    expect(s.internal.inFlight!.entry.firstQueuedAt).toBe(firstQueuedAt);
  });

  it('a same-head request while the replacement waits answers already-queued and adds nothing', async () => {
    const s = await running();
    await s.moveMain(C);
    expect(await s.svc.request(1)).toMatchObject({ ok: true, status: 'already-queued', position: 0 });
    await s.finish(0, null);
    expect(s.spawned).toHaveLength(2);
    expect(s.svc.snapshot().queue).toHaveLength(0);
  });

  it('excluded runs are never retired: a stacked start or a preflight replay', async () => {
    const s = await running();
    s.internal.inFlight!.entry.preflightReplay = true;
    await s.moveMain(C);
    expect(s.kills).toEqual([]);
  });

  it('a crash between persistence and the exit: the boot reaper ends the old child and exactly one run follows', async () => {
    const s = await running();
    await s.moveMain(C);
    const old = s.spawned[0];
    // The server dies here: no clean shutdown, the old group is still alive and its intent is on disk.
    expect(fs.existsSync(s.intentPath)).toBe(true);
    const s2 = setup({ stateDir: s.stateDir });
    s2.setMain(C);
    s2.alive.add(old.pid);
    s2.procArgs.set(old.pid, `node runVerifyMain.js --attempt-token ${old.token}`);
    await s2.svc.boot();
    await s2.svc.tick();
    await s2.flush();
    expect(s2.kills).toEqual([{ pgid: old.pid, signal: 'SIGKILL' }]);
    expect(s2.spawned).toHaveLength(1);
    expect(s2.spawned[0].intent).toMatchObject({ pr: 1, baseSha: C });
    expect(s2.svc.getRecord(1, sha('a'), 'main')).toBeNull(); // no error record: not a failed attempt, not an interruption
    expect(s2.audits().some((a) => a.event === 'interrupted')).toBe(false);
    // The old process's late exit in the dead server changes nothing on disk.
    await s.finish(0, ok(record()));
    expect(s2.svc.getRecord(1, sha('a'), 'main')).toBeNull();
  });

  it('a clean stop while the replacement waits keeps one entry, not an interruption', async () => {
    const s = await running();
    await s.moveMain(C);
    s.svc.shutdown();
    expect(s.queueFile().entries).toEqual([expect.objectContaining({ pr: 1, baseSha: C })]);
    expect(s.queueFile().entries[0].interruptions).toBeUndefined();
  });
});

describe('operator cancel of one exact run', () => {
  it('cancels the exact attempt, records the trusted actor, does not re-run, and the change can be asked for again', async () => {
    const s = await running();
    const ref = s.svc.snapshot().inFlight!.attemptRef;
    expect(ref).toBe(attemptRef(s.spawned[0].token));
    const r = s.svc.operatorCancelRun({ pr: 1, attemptRef: ref, by: 'echo-turns', reason: 'base moved under it' });
    expect(r).toEqual({ ok: true, pr: 1, headSha: sha('a'), attemptRef: ref, cancelled: true });
    expect(sigterms(s)).toEqual([{ pgid: s.spawned[0].pid, signal: 'SIGTERM' }]);
    expect(s.audits().find((a) => a.event === 'operator-cancel')).toMatchObject({ actor: 'owner', by: 'echo-turns', pr: 1, attemptRef: ref, reason: 'base moved under it' });
    expect(s.queueFile().entries).toEqual([]);
    await s.finish(0, ok(record()));
    expect(s.spawned).toHaveLength(1);
    expect(s.svc.getRecord(1, sha('a'), 'main')).toBeNull();
    expect(await s.svc.request(1, { explicit: true })).toMatchObject({ ok: true });
    expect(s.spawned).toHaveLength(2);
  });

  it('refuses a stale attempt reference, another PR, and a second cancel', async () => {
    const s = await running();
    const ref = s.svc.snapshot().inFlight!.attemptRef;
    expect(s.svc.operatorCancelRun({ pr: 1, attemptRef: '0'.repeat(16), by: 'x', reason: 'r' })).toEqual({ ok: false, code: 'stale-attempt' });
    expect(s.svc.operatorCancelRun({ pr: 2, attemptRef: ref, by: 'x', reason: 'r' })).toEqual({ ok: false, code: 'stale-attempt' });
    expect(s.svc.operatorCancelRun({ pr: 1, attemptRef: ref, by: 'x', reason: 'r' }).ok).toBe(true);
    expect(s.svc.operatorCancelRun({ pr: 1, attemptRef: ref, by: 'x', reason: 'r' })).toEqual({ ok: false, code: 'stale-attempt' });
    expect(sigterms(s)).toHaveLength(1);
  });

  it('refuses a main check, a remote run and a lost lease', async () => {
    const s = await running();
    const ref = s.svc.snapshot().inFlight!.attemptRef;
    s.lease.holds = false;
    expect(s.svc.operatorCancelRun({ pr: 1, attemptRef: ref, by: 'x', reason: 'r' })).toEqual({ ok: false, code: 'lease-lost' });
    s.lease.holds = true;
    s.internal.inFlight!.entry.kind = 'main';
    expect(s.svc.operatorCancelRun({ pr: 1, attemptRef: ref, by: 'x', reason: 'r' })).toEqual({ ok: false, code: 'main-check' });
    delete s.internal.inFlight!.entry.kind;
    s.internal.queue.push({ ...s.internal.inFlight!.entry, id: 'r1', pr: 5, remote: {} as never });
    expect(s.svc.operatorCancelRun({ pr: 5, attemptRef: '1'.repeat(16), by: 'x', reason: 'r' })).toEqual({ ok: false, code: 'remote-run' });
    s.internal.inFlight!.entry.peerAttempt = { id: 'a'.repeat(32), coordinatorMachineId: 'm2', leaseEpoch: 1 } as never;
    expect(s.svc.operatorCancelRun({ pr: 1, attemptRef: ref, by: 'x', reason: 'r' })).toEqual({ ok: false, code: 'remote-run' });
    expect(s.kills).toEqual([]);
  });
});

describe('a release-only verdict survives a later failed read (#4751, 18 Dec)', () => {
  // The first read certifies C as a release of B; main then flaps away and back, and the second read of the
  // same pair loses the release proof (a transient object read failure) while both trees stay readable.
  const release = (s: Awaited<ReturnType<typeof running>>, proofReads: boolean[]) => {
    s.seams.commitInfo = async (c) => {
      if (c !== C) return { tree: s.trees[c], subject: 'parent', parents: [] };
      const withProof = proofReads.shift() ?? false;
      return { tree: s.trees[C], subject: 'chore: release v1.2.3 [skip ci]', parents: [B], files: [{ filename: 'package-lock.json' }],
        ...(withProof ? { releaseDelta: '4'.repeat(64) } : {}) };
    };
  };

  it('the same attempt and pair, proved release-only before, is kept when the proof read fails', async () => {
    const s = await running();
    release(s, [true, false]);
    s.trees[D] = s.trees[B]; // main flaps to an equal-tree head between the two reads of C
    await s.moveMain(C);
    await s.moveMain(D);
    await s.moveMain(C);
    expect(s.kills).toEqual([]);
    expect(s.audits().filter((a) => a.event === 'stale-base-kept').map((a) => a.reason))
      .toEqual(['release-only', 'base-tree-equal', 'release-only-proven-earlier']);
    expect(s.audits().find((a) => a.reason === 'release-only-proven-earlier'))
      .toMatchObject({ pr: 1, testedBaseSha: B, mainSha: C, releaseDelta: '4'.repeat(64), attemptRef: attemptRef(s.spawned[0].token) });
    expect(s.audits().some((a) => a.event === 'stale-base-retired')).toBe(false);
  });

  it('without an earlier proof for this pair, a release read without its proof still retires the run', async () => {
    const s = await running();
    release(s, [false]);
    await s.moveMain(C);
    expect(sigterms(s)).toEqual([{ pgid: s.spawned[0].pid, signal: 'SIGTERM' }]);
    expect(s.audits().find((a) => a.event === 'stale-base-retired')).toMatchObject({ pr: 1, testedBaseSha: B, mainSha: C });
  });
});

/** main is the tested base B, then C, then D. A release here is certified unless `over` says otherwise. */
const aRelease = (over: Record<string, unknown> = {}) => ({ subject: 'chore: release v1.2.3 [skip ci]', files: [{ filename: 'package-lock.json' }], releaseDelta: '4'.repeat(64), ...over });
const aLanding = { subject: 'fix: a landing (#2)', files: null };
const TWO_COMMITS = [
  ['two certified releases', aRelease(), aRelease(), 'src/b.ts', 'release-only'],
  ['a landing in other files, then a release', aLanding, aRelease(), 'src/b.ts', 'landing-apart'],
  ['a landing that shares a file, then a release', aLanding, aRelease(), 'src/a.ts', null],
  ['a release, then one without its certificate', aRelease(), aRelease({ releaseDelta: undefined }), 'src/b.ts', null],
  ['a release without its certificate, then a certified one', aRelease({ releaseDelta: undefined }), aRelease(), 'src/b.ts', null],
  ['a release, then one that touches another path', aRelease(), aRelease({ files: [{ filename: 'package-lock.json' }, { filename: 'src/b.ts' }] }), 'src/b.ts', null],
  ['a release, then a commit that shares a file', aRelease(), aLanding, 'src/a.ts', null],
] as const;

describe('main moves by two commits during a local run', () => {
  it.each(TWO_COMMITS)('%s', async (_name, first, second, landed, kept) => {
    const s = await running();
    s.seams.commitInfo = async (c) => ({ tree: s.trees[c], ...(c === D ? { ...second, parents: [C] } : c === C ? { ...first, parents: [B] } : { subject: 'parent', parents: [] }) }) as never;
    s.seams.changedPaths = async (_from, to) => [to === sha('a') ? 'src/a.ts' : landed];
    await s.moveMain(D);
    expect(sigterms(s)).toHaveLength(kept ? 0 : 1);
    expect(s.audits().filter((a) => a.event === 'stale-base-kept').map((a) => a.reason)).toEqual(kept ? [kept] : []);
  });
});

describe('release during a local run', () => {
  it.each([true, false])('only an identical release on the live preview can use the result (same=%s)', async (same) => {
    const s = await running();
    const proof = '4'.repeat(64);
    s.seams.commitInfo = async (c) => c === C
      ? { tree: s.trees[C], subject: 'chore: release v1.2.3 [skip ci]', parents: [B], files: [{ filename: 'package-lock.json' }], releaseDelta: proof }
      : { tree: s.trees[B], subject: 'parent', parents: [] };
    s.seams.prospectiveMergeTree = async () => ({ state: 'OPEN', baseRefName: 'main', baseSha: C, headSha: sha('a'),
      mergeable: 'MERGEABLE', commitSha: sha('d'), parents: [C, sha('a')], tree: sha('f') });
    s.seams.releasePreviewDelta = async (before, after) => before === sha('e') && after === sha('f') && same ? proof : '0'.repeat(64);
    const offered: string[] = [];
    s.svc.setMergeHandoff(async (rec, context) => {
      offered.push(rec.baseSha + ':' + context.expectedBaseSha);
      return { acted: true, reason: 'merged' };
    });
    await s.moveMain(C);
    expect(sigterms(s)).toEqual([]);
    const lanes = (['unit', 'integration', 'e2e'] as const).map(name => ({ ...record().lanes[0], name }));
    await s.finish(0, ok(record({ lanes })));
    await s.svc.settle();
    // The detached handoff retries a differing stacked preview before it declines.
    await vi.waitFor(() => {
      expect(s.audits().some(a => a.event === (same ? 'merge-handoff-release-preview' : 'merge-handoff-stale-base'))).toBe(true);
      expect(offered).toEqual(same ? [B + ':' + C] : []);
    }, { timeout: 3000 });
  });
});
