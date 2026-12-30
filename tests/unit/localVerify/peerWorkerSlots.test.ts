// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { LocalVerifyService, type LocalVerifyServiceSeams, type PrView } from '../../../src/localVerify/LocalVerifyService.js';
import { computePolicyHash } from '../../../src/localVerify/policy.js';
import type { VerifyRunResult } from '../../../src/localVerify/orchestrator.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parsePeerSlots, parsePeerRunRequest, type PeerRunRequest } from '../../../src/localVerify/peer.js';
import { argsInExpectedGroup } from '../../../src/localVerify/serviceSeams.js';
import { LaunchdNoFallbackError } from '../../../src/localVerify/launchdSpawn.js';
import { setPeerDrain } from '../../../src/localVerify/peerDrain.js';

const REPO = 'JKHeadley/instar';
const sha = (c: string) => c.repeat(40);
const ATT = 'a'.repeat(32);
const POLICY = computePolicyHash();
const dirs: string[] = [];
// The service refuses a start whose memory sample is more than two seconds old by this clock. Left real, it let a
// case fail on a busy machine when a write between sample and start was slow. So it stands still, like now().
beforeEach(() => { vi.spyOn(performance, 'now').mockReturnValue(1_000); });
afterEach(() => { vi.restoreAllMocks(); for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'peerWorkerSlots.test.ts' }); });

function view(over: Partial<PrView> = {}): PrView {
  return { author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: sha('a'), baseRefName: 'main', baseRefOid: sha('b'), ...over };
}

function runReq(over: Partial<PeerRunRequest> = {}): PeerRunRequest {
  return {
    attemptId: ATT, pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', verifierVersion: '1.0.0', policyHash: POLICY,
    coordinatorMachineId: 'coord', leaseEpoch: 7, ...over,
  };
}
interface Spawned { pid: number; args: string[]; resultPath: string; inputPath: string; resolve: (x: { status: number | null; signal: string | null }) => void }

function harness(opts: { single?: boolean; machineId?: string; stateDir?: string; views?: Record<number, PrView>; spawnThrows?: boolean; watermark?: Record<string, unknown>; onDegradation?: LocalVerifyServiceSeams['onDegradation'] } = {}) {
  const stateDir = opts.stateDir ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvpeer-')));
  if (!opts.stateDir) {
    dirs.push(stateDir);
    fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({
      v: 1, machineId: opts.machineId ?? 'peer1', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-10-21T00:00:00.000Z', ...(opts.watermark ?? {}),
    }));
  }
  const views: Record<number, PrView> = opts.views ?? { 1: view(), 2: view({ headRefOid: sha('c') }), 3: view({ headRefOid: sha('e') }) };
  const spawned: Spawned[] = [];
  const killed: Array<{ pgid: number; signal: string }> = [];
  const timers: Array<() => void> = [];
  const signals: string[] = [];
  const priorities: boolean[] = [];
  let t = Date.parse('2026-10-21T12:00:00.000Z');
  let pid = 7000;
  let prOpen = true;
  let foreignHolders: Array<{ pid: number }> = [];
  const seams: LocalVerifyServiceSeams = {
    prView: async (pr) => views[pr] ?? null,
    isPrOpen: async () => prOpen,
    baseHead: async () => sha('b'),
    spawnRun: (a) => {
      if (opts.spawnThrows) throw new Error('spawn EAGAIN');
      const p = ++pid;
      let resolve!: Spawned['resolve'];
      const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { resolve = r; });
      spawned.push({ pid: p, args: [a.command, ...a.args], resultPath: a.args[a.args.indexOf('--result') + 1], inputPath: a.args[a.args.indexOf('--input') + 1], resolve });
      return { pid: p, exited };
    },
    isGroupAlive: () => false,
    killGroup: (pgid, signal) => { killed.push({ pgid, signal }); },
    readProcessArgs: async () => null,
    foreignSuiteHolders: () => foreignHolders, suiteCapacity: () => 2, peerSlotCapacity: () => true, peerSlotMemory: async () => 30 * 1024 ** 3,
    ...(opts.onDegradation ? { onDegradation: opts.onDegradation } : {}),
    setSuitePriority: (active) => { priorities.push(active); },
    signal: (key) => { signals.push(key); },
    now: () => t,
    setTimer: (fn) => { timers.push(fn); },
  };
  const svc = new LocalVerifyService({
    repo: REPO, stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: opts.machineId ?? 'peer1', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' }, peerOnly: true, ...(opts.single ? {} : { peerSlots: 2 as const }),
  }, seams);
  svc.setPeerWiring({ peerRoleEnabled: () => true });
  const flush = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };
  const runTimers = async () => { for (let k = 0; k < 5; k++) { const ts = timers.splice(0); for (const f of ts) f(); await flush(); } };
  const finish = async (i: number, result: VerifyRunResult | null) => {
    if (result) fs.writeFileSync(spawned[i].resultPath, JSON.stringify(result));
    spawned[i].resolve({ status: 0, signal: null });
    await flush();
  };
  const queueFile = () => JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'local-verify', 'queue.json'), 'utf-8')) as { entries: Array<Record<string, unknown>> };
  return { svc, seams, stateDir, views, spawned, killed, timers, signals, priorities, flush, runTimers, finish, queueFile, setPrOpen: (v: boolean) => { prOpen = v; }, setForeignHolders: (pids: number[]) => { foreignHolders = pids.map((pid) => ({ pid })); }, advance: (ms: number) => { t += ms; }, now: () => t };
}

const ctx = { holdsLease: false, holderMachineId: 'coord' };
const a = runReq({ slotId: 0 });
const b = runReq({ slotId: 1, attemptId: 'b'.repeat(32), pr: 2, headSha: sha('c') });
const c = runReq({ slotId: 0, attemptId: 'c'.repeat(32), pr: 3, headSha: sha('e') });
const busy = { ok: false, reason: 'peer-busy' };

describe('durable peer slots', () => {
  it('requires explicit opt-in and a complete status snapshot', async () => {
    for (const slotId of [null, '0', 2, -1, false]) expect(parsePeerRunRequest({ ...a, slotId })).toBeNull();
    const h = harness({ single: true });
    expect(h.svc.peerStatus().slots).toBeUndefined();
    expect(await h.svc.peerRun(a, ctx)).toMatchObject({ ok: false });
    expect(await h.svc.peerRun(runReq(), ctx)).toEqual({ ok: true, attemptId: ATT });
    const pair = harness();
    const slots = pair.svc.peerStatus().slots!;
    expect(parsePeerSlots(slots)).toEqual(slots);
    expect(parsePeerSlots([slots[0], slots[0]])).toBeUndefined();
    expect(parsePeerSlots([{ ...slots[0], draining: true }, slots[1]])).toBeUndefined();
    await pair.svc.peerRun(runReq(), ctx);
    expect(await pair.svc.peerRun(b, ctx)).toEqual(busy);
  });

  it('discounts observed memory use only after the same sibling holds its suite lease', async () => {
    const h = harness();
    const GiB = 1024 ** 3;
    let available: number | null = null;
    h.seams.peerSlotMemory = async () => available;
    expect(await h.svc.peerRun(a, ctx)).toEqual(busy);
    available = 28 * GiB - 1;
    expect(await h.svc.peerRun(a, ctx)).toEqual(busy);
    available++;
    expect(await h.svc.peerRun(a, ctx)).toMatchObject({ ok: true });
    available = 23 * GiB;
    expect(await h.svc.peerRun(b, ctx)).toEqual(busy);
    h.setForeignHolders([h.spawned[0].pid]);
    available = 16 * GiB - 1;
    expect(await h.svc.peerRun(b, ctx)).toEqual(busy);
    available++;
    expect(await h.svc.peerRun(b, ctx)).toMatchObject({ ok: true });
  });

  it('claims each slot once and rejects rebinding the same attempt', async () => {
    const h = harness();
    const answers = await Promise.all([a, b, c].map(r => h.svc.peerRun(r, ctx)));
    expect(answers).toEqual([{ ok: true, slotId: 0, attemptId: ATT }, { ok: true, slotId: 1, attemptId: b.attemptId }, busy]);
    expect(await h.svc.peerRun(a, ctx)).toEqual(answers[0]);
    expect(await h.svc.peerRun({ ...a, slotId: 1 }, ctx)).toMatchObject({ ok: false });
    expect(await h.svc.peerRun({ ...a, leaseEpoch: 8 }, ctx)).toMatchObject({ ok: false });
    expect(h.spawned).toHaveLength(2);
    for (const [i, req] of [a, b].entries()) {
      expect(JSON.parse(fs.readFileSync(h.spawned[i].inputPath, 'utf8'))).toMatchObject({ slotId: i, attemptId: req.attemptId });
      expect(JSON.parse(fs.readFileSync(h.svc.inFlightPath + (i ? '.slot1' : ''), 'utf8'))).toMatchObject({ slotId: i, pid: h.spawned[i].pid });
    }
  });

  it('persists early cancellation only for the addressed slot, including legacy and zero', async () => {
    for (const cancelledSlot of [undefined, 0, 1] as const) {
      for (const requestedSlot of [undefined, 0, 1] as const) {
        const h = harness();
        expect(h.svc.peerCancel(ATT, cancelledSlot)).toEqual({ cancelled: false });
        const next = harness({ stateDir: h.stateDir });
        await next.svc.boot();
        const req = requestedSlot === undefined ? runReq() : runReq({ slotId: requestedSlot });
        const answer = await next.svc.peerRun(req, ctx);
        if (requestedSlot === cancelledSlot) {
          expect(answer).toEqual({ ok: false, reason: 'attempt-cancelled' });
          expect(next.spawned).toHaveLength(0);
        } else {
          expect(answer).toMatchObject({ ok: true, attemptId: ATT });
          expect(next.spawned).toHaveLength(1);
          await next.finish(0, null);
          expect(next.svc.peerResult(ATT, requestedSlot)).toMatchObject({ state: 'done' });
        }
        next.svc.shutdown();
      }
    }
  });

  it('rechecks the exact pending cancellation after the PR read', async () => {
    for (const slotId of [undefined, 0, 1] as const) {
      const h = harness();
      let resume!: (v: PrView) => void;
      const read = new Promise<PrView>(resolve => { resume = resolve; });
      let started = false;
      h.seams.prView = async () => { started = true; return read; };
      const pending = h.svc.peerRun(a, ctx);
      expect(started).toBe(true);
      expect(h.svc.peerCancel(ATT, slotId)).toEqual({ cancelled: false });
      resume(view());
      if (slotId === 0) {
        expect(await pending).toEqual({ ok: false, reason: 'attempt-cancelled' });
        expect(h.spawned).toHaveLength(0);
      } else {
        expect(await pending).toEqual({ ok: true, attemptId: ATT, slotId: 0 });
        expect(h.spawned).toHaveLength(1);
      }
    }
  });

  it('keeps cancellation scoped until confirmed exit and retains the sibling result', async () => {
    const h = harness();
    await h.svc.peerRun(a, ctx);
    await h.svc.peerRun(b, ctx);
    expect(h.svc.peerCancel(ATT, 1)).toEqual({ cancelled: false });
    expect(h.svc.peerCancel(ATT)).toEqual({ cancelled: false });
    expect(h.svc.peerCancel(ATT, 0)).toEqual({ cancelled: true });
    expect(h.killed).toEqual([{ pgid: h.spawned[0].pid, signal: 'SIGTERM' }]);
    expect(await h.svc.peerRun(c, ctx)).toEqual(busy);
    expect(h.svc.peerResult(b.attemptId, 1)).toMatchObject({ state: 'running', slotId: 1 });
    expect(h.svc.peerResult(b.attemptId, 0)).toEqual({ state: 'unknown' });
    await h.finish(1, null);
    expect(h.svc.peerResult(b.attemptId, 1)).toMatchObject({ state: 'done', slotId: 1 });
    await h.finish(0, null);
    expect(await h.svc.peerRun(c, ctx)).toMatchObject({ ok: true });
    expect(h.svc.peerResult(ATT, 0)).toEqual({ state: 'unknown' });
  });

  it('counts preparing siblings, refuses foreign holders and honors a machine drain', async () => {
    const h = harness();
    await h.svc.peerRun(b, ctx);
    h.setForeignHolders([12345]);
    expect(await h.svc.peerRun(a, ctx)).toEqual(busy);
    h.setForeignHolders([h.spawned[0].pid]);
    h.seams.peerSlotCapacity = count => count === 0;
    expect(await h.svc.peerRun(a, ctx)).toEqual(busy);
    h.seams.peerSlotCapacity = () => true;
    expect(await h.svc.peerRun(a, ctx)).toMatchObject({ ok: true });
    setPeerDrain(h.stateDir, { reason: 'maintenance', until: null, setBy: 'owner' }, h.now());
    expect(h.svc.peerDrainStatus().slots).toMatchObject([{ draining: true, inFlight: { attemptId: ATT } },
      { draining: true, inFlight: { attemptId: b.attemptId } }]);
    await h.finish(1, null);
    expect(await h.svc.peerRun(c, ctx)).toEqual(busy);
    expect(h.killed).toEqual([]);
  });

  it('reaps both durable intents even after disabling the second slot', async () => {
    const h = harness();
    await h.svc.peerRun(a, ctx);
    await h.svc.peerRun(b, ctx);
    const next = harness({ stateDir: h.stateDir, single: true });
    const live = new Set(h.spawned.map(f => f.pid));
    next.seams.isGroupAlive = pid => live.has(pid);
    next.seams.readProcessArgs = async pid => h.spawned.find(f => f.pid === pid)?.args.join(' ') ?? null;
    next.seams.killGroup = pid => { live.delete(pid); };
    await next.svc.boot();
    expect(live.size).toBe(0);
    expect(fs.existsSync(next.svc.inFlightPath + '.slot1')).toBe(false);
    for (const req of [a, b]) {
      expect(next.svc.peerResult(req.attemptId, req.slotId)).toEqual({ state: 'unknown' });
      expect(await next.svc.peerRun(runReq({ attemptId: req.attemptId }), ctx)).toEqual({ ok: false, reason: 'attempt-cancelled' });
    }
  });
});

describe('slotted process ownership after leader exit', () => {
  it('accepts only one process row from the expected group', () => {
    expect(argsInExpectedGroup('  7001   node run\n', 7001)).toBe('node run');
    expect(argsInExpectedGroup('7002 node run', 7001)).toBeNull();
    expect(argsInExpectedGroup('7001 node run\n7002 node run', 7001)).toBeNull();
  });

  it('retains a pidless slot when launchd cannot confirm that the job stopped', async () => {
    const h = harness();
    h.seams.spawnRun = () => { throw new LaunchdNoFallbackError('bootout unconfirmed'); };
    await h.svc.peerRun(b, ctx);
    expect(fs.existsSync(h.svc.inFlightPath + '.slot1')).toBe(true);
    const next = harness({ stateDir: h.stateDir });
    await next.svc.boot();
    expect(await next.svc.peerRun(a, ctx)).toEqual(busy);
    expect(next.killed).toEqual([]);
  });

  it('ignores a delayed escalation after the leader exits and observes until the group disappears', async () => {
    const h = harness();
    await h.svc.peerRun(b, ctx);
    const pgid = h.spawned[0].pid;
    const marker = h.svc.inFlightPath + '.slot1';
    h.seams.isGroupAlive = () => true;
    h.seams.readProcessArgs = async () => h.spawned[0].args.join(' ');
    expect(h.svc.peerCancel(b.attemptId, 1)).toEqual({ cancelled: true });
    const escalate = h.timers.pop()!;
    await h.finish(0, null);
    expect(JSON.parse(fs.readFileSync(marker, 'utf8'))).toMatchObject({ observationOnly: true });
    escalate();
    await h.flush();
    expect(h.killed).toEqual([{ pgid, signal: 'SIGTERM' }]);
    expect(h.svc.peerStatus().slots![1].busy).toBe(true);
    h.seams.isGroupAlive = () => false;
    await h.runTimers();
    expect(fs.existsSync(marker)).toBe(false);
    expect(h.svc.peerStatus().slots![1].busy).toBe(false);
    expect(h.svc.peerResult(b.attemptId, 1)).toEqual({ state: 'unknown' });
  });

  it('discards a process identity read that finishes after exit and never signals a reused group', async () => {
    const h = harness();
    await h.svc.peerRun(a, ctx);
    let answer!: (args: string) => void;
    h.seams.isGroupAlive = () => true;
    h.seams.readProcessArgs = () => new Promise<string>(resolve => { answer = resolve; });
    h.svc.peerCancel(ATT, 0);
    h.timers.pop()!();
    await h.finish(0, null);
    answer(h.spawned[0].args.join(' '));
    await h.flush();
    expect(h.killed.map(k => k.signal)).toEqual(['SIGTERM']);
    h.seams.isGroupAlive = () => false;
    await h.runTimers();
    expect(h.svc.peerStatus().slots![0].busy).toBe(false);
  });

  it('bounds observations with a frozen clock and preserves ownership through restart', async () => {
    const h = harness();
    await h.svc.peerRun(a, ctx);
    h.seams.isGroupAlive = () => { throw new Error('unreadable process table'); };
    await h.finish(0, null);
    for (let i = 0; i < 10; i++) h.timers.shift()!();
    expect(h.timers).toHaveLength(0);
    expect(h.killed).toEqual([]);
    expect(fs.existsSync(h.svc.inFlightPath)).toBe(true);
    expect(await h.svc.peerRun(c, ctx)).toEqual(busy);
    const next = harness({ stateDir: h.stateDir });
    next.seams.isGroupAlive = () => true;
    next.seams.readProcessArgs = async () => h.spawned[0].args.join(' ');
    await next.svc.boot();
    expect(await next.svc.reapOrphan()).toBe('incomplete');
    expect(next.killed).toEqual([]);
    expect(await next.svc.peerRun(c, ctx)).toEqual(busy);
    next.seams.isGroupAlive = () => false;
    expect(await next.svc.reapOrphan()).toBe('gone');
    expect(fs.existsSync(h.svc.inFlightPath)).toBe(false);
  });

  it.each(['exact', 'prefix', 'unknown'])('recovers once for %s process identity', async kind => {
    const h = harness();
    await h.svc.peerRun(b, ctx);
    const next = harness({ stateDir: h.stateDir });
    next.seams.isGroupAlive = () => true;
    const args = h.spawned[0].args.join(' ');
    next.seams.readProcessArgs = async (pid, pgid) => {
      expect(pgid).toBe(pid);
      return kind === 'unknown' ? null : kind === 'prefix' ? args + 'f' : args;
    };
    expect(await next.svc.reapOrphan()).toBe('incomplete');
    expect(await next.svc.reapOrphan()).toBe('incomplete');
    expect(next.killed).toEqual(kind === 'exact' ? [{ pgid: h.spawned[0].pid, signal: 'SIGKILL' }] : []);
    expect(fs.existsSync(h.svc.inFlightPath + '.slot1')).toBe(true);
  });
});
