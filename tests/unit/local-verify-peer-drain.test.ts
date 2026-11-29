// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Local Verify peer drain (docs/specs/local-verify-peer-drain.md).
 *  - the record: parse, timed / no end / lapsed / unreadable / stale, and the route body rules;
 *  - a drained peer refuses a new run with the existing back-pressure answer, before the diagnosis
 *    preempt, and again at every re-check (a drain written while an offer awaits still wins);
 *  - the run it already holds is not disturbed (a re-send of the same attempt is still ok);
 *  - its status reports slotBusy and the drain; the episode counters are written once on lift.
 * Real fs in temp state dirs; gh, the child process and the clock are fakes.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { LocalVerifyService, type LocalVerifyServiceSeams, type PrView } from '../../src/localVerify/LocalVerifyService.js';
import { computePolicyHash } from '../../src/localVerify/policy.js';
import type { PeerRunRequest } from '../../src/localVerify/peer.js';
import {
  PEER_DRAIN_MAX_MS, isPeerDraining, liftPeerDrain, parsePeerDrainBody, peerDrainPath, readPeerDrain, setPeerDrain,
} from '../../src/localVerify/peerDrain.js';

const sha = (c: string) => c.repeat(40);
const POLICY = computePolicyHash();
const T0 = Date.parse('2026-11-29T12:00:00.000Z');
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'local-verify-peer-drain.test.ts' }); });

function tmpState(): string {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvdrain-')));
  dirs.push(d);
  fs.mkdirSync(path.join(d, 'state', 'local-verify'), { recursive: true });
  return d;
}

describe('the drain record', () => {
  it('absent means not draining', () => {
    const d = tmpState();
    expect(readPeerDrain(d, T0)).toEqual({ view: null });
    expect(isPeerDraining(d, T0)).toBe(false);
  });

  it('a timed drain holds until its end, then is ignored (not deleted) and reports the lapse', () => {
    const d = tmpState();
    setPeerDrain(d, { until: new Date(T0 + 30 * 60_000).toISOString(), reason: 'window', setBy: 'stewardship' }, T0);
    expect(readPeerDrain(d, T0 + 60_000).view).toMatchObject({ reason: 'window', setBy: 'stewardship' });
    const after = readPeerDrain(d, T0 + 31 * 60_000);
    expect(after.view).toBeNull();
    expect(after.lapsedAt).toBe(new Date(T0 + 30 * 60_000).toISOString());
    expect(fs.existsSync(peerDrainPath(d))).toBe(true); // a read never deletes
  });

  it('no end drains until lifted, and is shown stale past the 7-day bound', () => {
    const d = tmpState();
    setPeerDrain(d, { until: null, reason: 'r', setBy: 's' }, T0);
    expect(readPeerDrain(d, T0 + 60_000).view).toMatchObject({ until: null });
    expect(readPeerDrain(d, T0 + 60_000).view?.stale).toBeUndefined();
    expect(readPeerDrain(d, T0 + PEER_DRAIN_MAX_MS + 1).view?.stale).toBe(true);
    expect(liftPeerDrain(d)).toBe(true);
    expect(isPeerDraining(d, T0)).toBe(false);
    expect(liftPeerDrain(d)).toBe(false);
  });

  it('an unparseable until reads as draining (flagged) and lapses 7 days after setAt', () => {
    const d = tmpState();
    fs.writeFileSync(peerDrainPath(d), JSON.stringify({ v: 1, until: 'tomorrow-ish', reason: 'r', setAt: new Date(T0).toISOString(), setBy: 's' }));
    expect(readPeerDrain(d, T0 + 60_000).view).toMatchObject({ untilUnreadable: true });
    expect(readPeerDrain(d, T0 + PEER_DRAIN_MAX_MS + 1).view).toBeNull();
  });

  it('a non-JSON file is not a drain and is reported unreadable', () => {
    const d = tmpState();
    fs.writeFileSync(peerDrainPath(d), 'not json');
    expect(readPeerDrain(d, T0)).toEqual({ view: null, unreadable: true });
  });

  it('the route body: minutes or until or neither; lift; required reason and requestedBy; bounds', () => {
    expect(parsePeerDrainBody({ lift: true }, T0)).toEqual({ ok: true, input: { lift: true } });
    const timed = parsePeerDrainBody({ minutes: 30, reason: ' window ', requestedBy: 'stewardship' }, T0);
    expect(timed).toEqual({ ok: true, input: { until: new Date(T0 + 30 * 60_000).toISOString(), reason: 'window', setBy: 'stewardship' } });
    expect(parsePeerDrainBody({ reason: 'r', requestedBy: 's' }, T0)).toEqual({ ok: true, input: { until: null, reason: 'r', setBy: 's' } });
    expect(parsePeerDrainBody({ minutes: 10081, reason: 'r', requestedBy: 's' }, T0).ok).toBe(false);
    expect(parsePeerDrainBody({ until: new Date(T0 + PEER_DRAIN_MAX_MS + 60_000).toISOString(), reason: 'r', requestedBy: 's' }, T0).ok).toBe(false);
    expect(parsePeerDrainBody({ until: new Date(T0 - 1).toISOString(), reason: 'r', requestedBy: 's' }, T0).ok).toBe(false);
    expect(parsePeerDrainBody({ minutes: 5, until: new Date(T0 + 1e6).toISOString(), reason: 'r', requestedBy: 's' }, T0).ok).toBe(false);
    expect(parsePeerDrainBody({ minutes: 5, requestedBy: 's' }, T0).ok).toBe(false);
    expect(parsePeerDrainBody({ minutes: 5, reason: 'r' }, T0).ok).toBe(false);
    expect(parsePeerDrainBody({ minutes: 5, reason: 'x'.repeat(1001), requestedBy: 's' }, T0).ok).toBe(false);
    expect(parsePeerDrainBody({ minutes: 5, reason: 'r', requestedBy: 's', extra: 1 }, T0).ok).toBe(false);
    expect(parsePeerDrainBody({ lift: true, minutes: 5 }, T0).ok).toBe(false);
  });
});

function view(over: Partial<PrView> = {}): PrView {
  return { author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: sha('a'), baseRefName: 'main', baseRefOid: sha('b'), ...over };
}

function peerHarness() {
  const stateDir = tmpState();
  fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({
    v: 1, machineId: 'peer1', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-11-29T00:00:00.000Z',
  }));
  let t = T0;
  let pid = 7000;
  const spawned: number[] = [];
  let onPrView: (() => void) | null = null;
  const seams: LocalVerifyServiceSeams = {
    prView: async () => { onPrView?.(); return view(); },
    isPrOpen: async () => true,
    baseHead: async () => sha('b'),
    spawnRun: () => { const p = ++pid; spawned.push(p); return { pid: p, exited: new Promise(() => {}) }; },
    isGroupAlive: () => false,
    killGroup: () => {},
    readProcessArgs: async () => null,
    foreignSuiteHolders: () => [],
    signal: () => {},
    clearSignal: () => {},
    selfMemoryPressure: () => null,
    reapLeftovers: async () => ({ matched: 0, killed: 0, sample: [] }),
    tempRoot: () => '/private/tmp',
    now: () => t,
    setTimer: () => {},
  };
  const svc = new LocalVerifyService({
    repo: 'JKHeadley/instar', stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'peer1', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' },
  }, seams);
  svc.setPeerWiring({ peerRoleEnabled: () => true });
  const audit = () => { try { return fs.readFileSync(path.join(stateDir, 'logs', 'local-verify.jsonl'), 'utf-8'); } catch { return ''; } };
  return {
    stateDir, svc, spawned, audit,
    drain: (minutes = 30) => setPeerDrain(stateDir, { until: new Date(t + minutes * 60_000).toISOString(), reason: 'window', setBy: 'stewardship' }, t),
    onPrView: (fn: (() => void) | null) => { onPrView = fn; },
    advance: (ms: number) => { t += ms; },
  };
}

const ctx = { holdsLease: false, holderMachineId: 'coord' };
const runReq = (id = 'a'): PeerRunRequest => ({
  attemptId: id.repeat(32), pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', verifierVersion: '1.0.0', policyHash: POLICY,
  coordinatorMachineId: 'coord', leaseEpoch: 7,
});

describe('a drained peer', () => {
  it('refuses a new run with the back-pressure answer and audits why; accepts again once lifted', async () => {
    const h = peerHarness();
    h.drain();
    expect(await h.svc.peerRun(runReq(), ctx)).toEqual({ ok: false, reason: 'peer-busy' });
    expect(h.audit()).toContain('"event":"peer-drain-refused"');
    liftPeerDrain(h.stateDir);
    expect(await h.svc.peerRun(runReq(), ctx)).toEqual({ ok: true, attemptId: 'a'.repeat(32) });
  });

  it('a drain written while the offer awaits its PR read is refused at the re-check (the race)', async () => {
    const h = peerHarness();
    h.onPrView(() => { h.drain(); });
    expect(await h.svc.peerRun(runReq(), ctx)).toEqual({ ok: false, reason: 'peer-busy' });
    expect(h.svc.peerDrainStatus().holdsRun).toBeNull();
  });

  it('a refused offer never preempts a running diagnosis', async () => {
    const h = peerHarness();
    const preempt = vi.fn(async () => true);
    (h.svc as unknown as { failedFileDiagnosisPeer: unknown }).failedFileDiagnosisPeer = { busy: () => true, preempt };
    h.drain();
    expect(await h.svc.peerRun(runReq(), ctx)).toEqual({ ok: false, reason: 'peer-busy' });
    expect(preempt).not.toHaveBeenCalled();
  });

  it('leaves the run it holds alone: a re-send of that attempt is still ok, and status shows the run and the drain', async () => {
    const h = peerHarness();
    expect(await h.svc.peerRun(runReq('c'), ctx)).toEqual({ ok: true, attemptId: 'c'.repeat(32) });
    h.drain();
    expect(await h.svc.peerRun(runReq('c'), ctx)).toEqual({ ok: true, attemptId: 'c'.repeat(32) });
    expect(await h.svc.peerRun(runReq('d'), ctx)).toEqual({ ok: false, reason: 'peer-busy' });
    const st = h.svc.peerDrainStatus();
    expect(st.holdsRun).toEqual({ attemptId: 'c'.repeat(32), pr: 1 });
    expect(st.draining).toMatchObject({ reason: 'window' });
    const ps = h.svc.peerStatus();
    expect(ps.slotBusy).toBe(true);
    expect(ps.draining).toMatchObject({ setBy: 'stewardship' });
  });

  it('a drain written while the diagnosis preempt is awaiting refuses the offer at the next re-check', async () => {
    const h = peerHarness();
    let busy = true;
    const preempt = vi.fn(async () => { h.drain(); busy = false; return true; });
    (h.svc as unknown as { failedFileDiagnosisPeer: unknown }).failedFileDiagnosisPeer = { busy: () => busy, preempt };
    expect(await h.svc.peerRun(runReq(), ctx)).toEqual({ ok: false, reason: 'peer-busy' });
    expect(preempt).toHaveBeenCalledTimes(1); // decided before the drain existed: the documented residual
    expect(h.svc.peerDrainStatus().holdsRun).toBeNull();
  });

  it('counts every refusal but logs only the first of each kind per drain', async () => {
    const h = peerHarness();
    h.drain();
    for (let i = 0; i < 3; i++) expect(await h.svc.peerRun(runReq(String.fromCharCode(101 + i)), ctx)).toEqual({ ok: false, reason: 'peer-busy' });
    expect(h.audit().split('\n').filter((l) => l.includes('"event":"peer-drain-refused"'))).toHaveLength(1);
    expect(h.svc.peerDrainStatus().episode).toEqual({ refusedWhileDraining: 3 });
  });

  it('a drain set again over an existing one closes the old episode with its counters (how: replaced)', async () => {
    const h = peerHarness();
    h.drain(10);
    await h.svc.peerRun(runReq(), ctx);
    h.advance(60_000);
    h.drain(30); // extend: a new setAt
    h.svc.peerDraining();
    const ended = h.audit().split('\n').filter((l) => l.includes('"event":"peer-drain-ended"'));
    expect(ended).toHaveLength(1);
    expect(ended[0]).toContain('"how":"replaced"');
    expect(ended[0]).toContain('"refusedWhileDraining":1');
  });

  it('not drained: status has no drain field (byte-identical shape to before)', () => {
    const h = peerHarness();
    const ps = h.svc.peerStatus();
    expect('draining' in ps).toBe(false);
    expect(h.svc.peerDrainStatus().draining).toBeNull();
  });

  it('writes one peer-drain-ended line with the counters when lifted, and one peer-drain-lapsed when it runs out', async () => {
    const h = peerHarness();
    h.drain(10);
    await h.svc.peerRun(runReq(), ctx);
    liftPeerDrain(h.stateDir);
    h.svc.notePeerDrainLifted();
    const ended = h.audit().split('\n').filter((l) => l.includes('"event":"peer-drain-ended"'));
    expect(ended).toHaveLength(1);
    expect(ended[0]).toContain('"refusedWhileDraining":1');
    expect(ended[0]).toContain('"heldRunOutcome":"none"');
    h.drain(5);
    h.svc.peerDraining();
    h.advance(6 * 60_000);
    expect(h.svc.peerDraining()).toBe(false);
    expect(h.svc.peerDraining()).toBe(false);
    expect(h.audit().split('\n').filter((l) => l.includes('"event":"peer-drain-lapsed"'))).toHaveLength(1);
  });
});
