// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * docs/specs/local-verify-peer-works-through-restart.md: a helper machine keeps working while the
 * coordinator restarts. A (dispatch during a restart pause), B (restart episode), C (adopt a peer attempt
 * across this coordinator's own restart, on PR 3451's holding record), E (progress, not the clock alone,
 * ends a peer attempt), the setting as kill switch, and the guard on raw marker-epoch reads.
 * Real fs in temp state dirs; the child process, gh, the peer client, the lease and the clock are fakes.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { LocalVerifyService, pauseDispatchAllowed, runSlowdown, type LocalVerifyServiceSeams, type PrView } from '../../../src/localVerify/LocalVerifyService.js';
import { computePolicyHash, LOCAL_VERIFY_DEADLINES } from '../../../src/localVerify/policy.js';
import type { LocalVerifyRecord } from '../../../src/localVerify/record.js';
import { LANES } from '../../../src/localVerify/inventory.js';
import { verifyPaths } from '../../../src/localVerify/orchestrator.js';
import {
  PEER_LIMITS, cleanMarkerExtras, dispatchedAtEpoch, importRefusal, judgePeerAttempt, laneOfKey, markerCurrent, markerEpochDecision, parsePeerProgress, stallWindowMs,
  type PeerClient, type PeerProgress, type PeerResult, type PeerRunRequest, type PeerStatus, type RemoteMarker,
} from '../../../src/localVerify/peer.js';
import { emptyPeerTrust, holdingDecision, keptHolding, resetHoldingState } from '../../../src/localVerify/peerTrust.js';
import { generateSigningKeyPair, sign as edSign } from '../../../src/core/MachineIdentity.js';
import { signerKeyHashOf, type MachineKeyLookup, type MachineSigner } from '../../../src/core/AppRecordSignatures.js';
import { requestDigest, signPeerResult } from '../../../src/localVerify/peerResultSignature.js';

const REPO = 'JKHeadley/instar';
const sha = (c: string) => c.repeat(40);
const ATT = 'a'.repeat(32);
const POLICY = computePolicyHash();
const T0 = Date.parse('2026-10-21T12:00:00.000Z');
const MIN = 60_000;
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'peerWorksThroughRestart.test.ts' }); });

function view(over: Partial<PrView> = {}): PrView {
  return { author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: sha('a'), baseRefName: 'main', baseRefOid: sha('b'), ...over };
}

function record(over: Partial<LocalVerifyRecord> = {}): LocalVerifyRecord {
  return {
    repo: REPO, pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', mergeTree: sha('d'),
    lanes: [{ name: 'unit', gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 }],
    nodeVersion: 'v24', machineId: 'peer1', startedAt: new Date(T0 + 60_000).toISOString(), finishedAt: new Date(T0 + 20 * MIN).toISOString(),
    outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
    verifierVersion: '1.0.0', policyHash: POLICY, ...over,
  };
}

function marker(over: Partial<RemoteMarker> = {}): RemoteMarker {
  return {
    machineId: 'peer1', attemptId: ATT, leaseEpoch: 7, sentAt: T0, state: 'accepted',
    dispatched: { pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', verifierVersion: '1.0.0', policyHash: POLICY }, ...over,
  };
}

function runReq(over: Partial<PeerRunRequest> = {}): PeerRunRequest {
  return { attemptId: ATT, pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', verifierVersion: '1.0.0', policyHash: POLICY, coordinatorMachineId: 'coord', leaseEpoch: 7, ...over };
}

// ── harness (the same shape as peerVerifier.test.ts) ──────────────────

const PEER_KEYS = generateSigningKeyPair();
const PEER_KEY_HASH = signerKeyHashOf(PEER_KEYS.publicKey);
const peerSigner = (machineId = 'peer1'): MachineSigner => ({
  machineId: () => machineId, signerKeyHash: () => PEER_KEY_HASH,
  sign: (payload) => ({ machineId, signerKeyHash: PEER_KEY_HASH, sig: edSign(payload, PEER_KEYS.privateKey) }),
});
const pinnedPeerKeys = (): MachineKeyLookup => (_m, hash) => hash === PEER_KEY_HASH ? { status: 'ok', publicKeyPem: PEER_KEYS.publicKey } : { status: 'unknown' };

interface Clock { t: number }

function harness(opts: { peerOnly?: boolean; machineId?: string; stateDir?: string; agentHome?: string; verifierVersion?: string; clock?: Clock } = {}) {
  const fresh = !opts.stateDir;
  const stateDir = opts.stateDir ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvpwtr-')));
  if (fresh) {
    dirs.push(stateDir);
    fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({
      v: 1, machineId: opts.machineId ?? 'coord', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-10-21T00:00:00.000Z',
    }));
  }
  const agentHome = opts.agentHome ?? path.join(stateDir, 'home');
  const views: Record<number, PrView> = { 1: view(), 2: view({ headRefOid: sha('c') }), 3: view({ headRefOid: sha('e') }) };
  const spawned: Array<{ pid: number; resultPath: string; resolve: (x: { status: number | null; signal: string | null }) => void }> = [];
  const timers: Array<() => void> = [];
  const clock = opts.clock ?? { t: T0 };
  let pid = 7000;
  let foreignHolders: Array<{ pid: number }> = [];
  let installedVerifier: string | null = null;
  const seams: LocalVerifyServiceSeams = {
    prView: async (pr) => views[pr] ?? null,
    isPrOpen: async () => true,
    baseHead: async () => sha('b'),
    spawnRun: (a) => {
      const p = ++pid;
      let resolve!: (x: { status: number | null; signal: string | null }) => void;
      const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { resolve = r; });
      spawned.push({ pid: p, resultPath: a.args[a.args.indexOf('--result') + 1], resolve });
      return { pid: p, exited };
    },
    isGroupAlive: () => false,
    killGroup: () => {},
    readProcessArgs: async () => null,
    foreignSuiteHolders: () => foreignHolders,
    setSuitePriority: () => {},
    signal: () => {},
    installedVerifierVersion: () => installedVerifier,
    now: () => clock.t,
    setTimer: (fn) => { timers.push(fn); },
  };
  const svc = new LocalVerifyService({
    repo: REPO, stateDir, agentHome, expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: opts.verifierVersion ?? '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: opts.machineId ?? 'coord', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' }, ...(opts.peerOnly ? { peerOnly: true } : {}),
  }, seams);
  const flush = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };
  const runTimers = async () => { for (let k = 0; k < 5; k++) { const tt = timers.splice(0); for (const f of tt) f(); await flush(); } };
  const audits = (event?: string) => {
    const f = path.join(stateDir, 'logs', 'local-verify.jsonl');
    const rows = fs.existsSync(f) ? fs.readFileSync(f, 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>) : [];
    return event ? rows.filter((r) => r.event === event) : rows;
  };
  const queueFile = () => JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'local-verify', 'queue.json'), 'utf-8')) as { v: number; entries: Array<Record<string, unknown>> };
  return {
    svc, seams, stateDir, agentHome, views, spawned, timers, clock, flush, runTimers, audits, queueFile,
    advance: (ms: number) => { clock.t += ms; },
    setForeignHolders: (pids: number[]) => { foreignHolders = pids.map((p) => ({ pid: p })); },
    setInstalledVerifier: (v: string | null) => { installedVerifier = v; },
  };
}

function fakePeer() {
  const calls: Array<{ kind: string; arg?: unknown }> = [];
  const received = new Map<string, PeerRunRequest>();
  let status: PeerStatus | null = { inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: false, signerKeyHash: PEER_KEY_HASH };
  let resultFor: (id: string) => PeerResult | null = () => ({ state: 'running' });
  let cancelAnswer: () => Promise<boolean> = async () => true;
  const client: PeerClient = {
    status: async () => { calls.push({ kind: 'status' }); return status; },
    run: async (_p, req) => { calls.push({ kind: 'run', arg: req }); received.set(req.attemptId, JSON.parse(JSON.stringify(req))); return { ok: true, attemptId: req.attemptId }; },
    result: async (_p, id) => {
      calls.push({ kind: 'result', arg: id });
      const r = resultFor(id);
      const req = received.get(id);
      if (!r || r.state !== 'done' || !req) return r;
      const digest = requestDigest(req);
      return { ...r, requestDigest: digest, sig: signPeerResult(peerSigner(), { record: r.record, run: r.run, requestDigest: digest }) };
    },
    cancel: async (_p, id) => { calls.push({ kind: 'cancel', arg: id }); return cancelAnswer(); },
  };
  return {
    client, calls,
    setStatus: (s: PeerStatus | null) => { status = s; },
    setResult: (f: typeof resultFor) => { resultFor = f; },
    setCancel: (f: typeof cancelAnswer) => { cancelAnswer = f; },
    prime: (req: PeerRunRequest) => { received.set(req.attemptId, JSON.parse(JSON.stringify(req))); },
    runs: () => calls.filter((c) => c.kind === 'run').map((c) => c.arg as PeerRunRequest),
    cancels: () => calls.filter((c) => c.kind === 'cancel').map((c) => c.arg as string),
  };
}

/** A lease the test drives: who holds it, at which epoch, or unreadable. */
function leaseCtl(init: { epoch?: number | null; holder?: string | null } = {}) {
  const st = { epoch: init.epoch === undefined ? 7 : init.epoch, holder: init.holder === undefined ? 'coord' : init.holder, unreadable: false };
  return {
    st,
    view: {
      holdsLease: () => { if (st.unreadable) throw new Error('lease unreadable'); return st.holder === 'coord'; },
      leaseEpoch: () => { if (st.unreadable) throw new Error('lease unreadable'); return st.epoch; },
      holderMachineId: () => { if (st.unreadable) throw new Error('lease unreadable'); return st.holder; },
    },
  };
}

function seedHolding(stateDir: string, holding: Record<string, unknown> | null) {
  const file = path.join(stateDir, 'state', 'local-verify', 'peer-trust.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ ...emptyPeerTrust(), holding }));
}

const trustFile = (stateDir: string) => JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'local-verify', 'peer-trust.json'), 'utf-8')) as { holding: { holder: string; epoch: number; since?: unknown } | null };

function coordinator(o: { stateDir?: string; clock?: Clock; verifierVersion?: string; enabled?: boolean; lease?: ReturnType<typeof leaseCtl>; peer?: ReturnType<typeof fakePeer>; peerExtra?: Record<string, unknown> } = {}) {
  const h = harness({ stateDir: o.stateDir, clock: o.clock, verifierVersion: o.verifierVersion });
  const peer = o.peer ?? fakePeer();
  const lease = o.lease ?? leaseCtl();
  let enabled: unknown = o.enabled ?? true;
  h.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042', ...(o.peerExtra ?? {}) }], client: peer.client, lease: lease.view, keyLookupFactory: pinnedPeerKeys });
  h.svc.setPeerWorksThroughRestart(() => enabled);
  return { ...h, peer, lease, setEnabled: (v: unknown) => { enabled = v; } };
}

/** A coordinator that has ticked once at epoch 7 (holding since 7) and dispatched PR 2 to the peer. */
async function dispatched(o: { enabled?: boolean; peerExtra?: Record<string, unknown> } = {}) {
  const c = coordinator({ enabled: o.enabled, peerExtra: o.peerExtra });
  seedHolding(c.stateDir, { holder: 'coord', epoch: 7, since: 7 });
  await c.svc.tick();
  await c.svc.request(1); // runs here
  await c.svc.request(2); // goes to the peer
  await c.runTimers();
  const req = c.peer.runs()[0];
  expect(req).toMatchObject({ pr: 2, leaseEpoch: 7 });
  return { c, req };
}

/** The same state dir after a restart: a new service at the next epoch, booted. */
async function restarted(prev: ReturnType<typeof coordinator>, o: { epoch?: number | null; holder?: string | null; verifierVersion?: string; enabled?: boolean; peerExtra?: Record<string, unknown> } = {}) {
  prev.svc.shutdown();
  const peer = fakePeer();
  for (const r of prev.peer.runs()) peer.prime(r);
  const lease = leaseCtl({ epoch: o.epoch === undefined ? 8 : o.epoch, holder: o.holder === undefined ? 'coord' : o.holder });
  const c = coordinator({ stateDir: prev.stateDir, clock: prev.clock, verifierVersion: o.verifierVersion, enabled: o.enabled, lease, peer, peerExtra: o.peerExtra });
  await c.svc.boot();
  return c;
}

const peerRecord = (req: PeerRunRequest, over: Partial<LocalVerifyRecord> = {}) => record({
  pr: req.pr, headSha: req.headSha, baseSha: req.baseSha, machineId: 'peer1', verifierVersion: req.verifierVersion,
  attempt: { id: req.attemptId, coordinatorMachineId: 'coord', leaseEpoch: req.leaseEpoch }, ...over,
});

const reserved = (c: { svc: LocalVerifyService }, pr = 2) => c.svc.snapshot().queue.find((e) => e.pr === pr)?.remote;

// ── pure ───────────────────────────────────────────────────────────────

describe('A: the dispatch gate (pure truth table)', () => {
  it('outside a pause only a changed verifier stops it; during a pause only setting on + unchanged verifier + no forced restart + a PR verify passes', () => {
    for (const enabled of [false, true]) for (const paused of [false, true]) for (const verifierChanged of [false, true])
      for (const bypassHolds of [false, true]) for (const kind of [undefined, 'main' as const]) {
        const want = !verifierChanged && (!paused || (enabled && !bypassHolds && kind !== 'main'));
        expect(pauseDispatchAllowed({ enabled, paused, verifierChanged, bypassHolds, kind }), JSON.stringify({ enabled, paused, verifierChanged, bypassHolds, kind })).toBe(want);
      }
  });
});

describe('C.1: holding.since on PR 3451\'s holding record', () => {
  it('pins the merged holdingDecision contract this spec depends on', () => {
    const self = 'coord';
    const read = (epoch: number | null, holder: string | null = self, holds = holder === self) => ({ holds, epoch, holder });
    expect(holdingDecision({ holder: self, epoch: 7 }, { unreadable: true, holds: false, epoch: null, holder: null }, self)).toBe('skip');
    expect(holdingDecision({ holder: self, epoch: 7 }, read(8, null, false), self)).toBe('not-held');
    expect(holdingDecision({ holder: self, epoch: 7 }, read(8, 'other', false), self)).toBe('other-holder');
    expect(holdingDecision({ holder: self, epoch: 7 }, read(7), self)).toBe('keep');
    expect(holdingDecision({ holder: self, epoch: 7 }, read(8), self)).toBe('keep');
    expect(holdingDecision({ holder: self, epoch: 7 }, read(9), self)).toBe('reset');
    expect(holdingDecision({ holder: self, epoch: 7 }, read(6), self)).toBe('reset');
    expect(holdingDecision({ holder: 'other', epoch: 7 }, read(8), self)).toBe('reset');
  });

  it('set on first creation, on reset, and on a keep that finds it missing, null or invalid; kept on an ordinary keep', () => {
    expect(keptHolding(null, 'coord', 7)).toEqual({ holder: 'coord', epoch: 7, since: 7 });
    expect(resetHoldingState(emptyPeerTrust(), { holder: 'coord', epoch: 9 }).holding).toEqual({ holder: 'coord', epoch: 9, since: 9 });
    expect(resetHoldingState(emptyPeerTrust(), null).holding).toBeNull();
    for (const bad of [undefined, null, 'x', 1.5, Number.NaN]) {
      expect(keptHolding({ holder: 'coord', epoch: 7, since: bad as never }, 'coord', 8)).toEqual({ holder: 'coord', epoch: 8, since: 8 });
    }
    expect(keptHolding({ holder: 'coord', epoch: 7, since: 3 }, 'coord', 8)).toEqual({ holder: 'coord', epoch: 8, since: 3 });
  });

  it('the service writes since through checkTrustHolding: created, backfilled on a pre-upgrade record, kept on keep, reset on a gap', async () => {
    const c = coordinator();
    await c.svc.tick();
    expect(trustFile(c.stateDir).holding).toEqual({ holder: 'coord', epoch: 7, since: 7 });
    c.lease.st.epoch = 8;
    await c.svc.tick();
    expect(trustFile(c.stateDir).holding).toEqual({ holder: 'coord', epoch: 8, since: 7 });
    c.lease.st.epoch = 10; // a gap of 2: another machine could have held it
    await c.svc.tick();
    expect(trustFile(c.stateDir).holding).toEqual({ holder: 'coord', epoch: 10, since: 10 });

    const old = coordinator();
    seedHolding(old.stateDir, { holder: 'coord', epoch: 6 }); // written by 3451 before this field
    await old.svc.tick();
    expect(trustFile(old.stateDir).holding).toEqual({ holder: 'coord', epoch: 7, since: 7 });
  });
});

describe('C.2/C.3: markerCurrent and the adoption decision (pure)', () => {
  const base = {
    enabled: true, self: 'coord', verifierVersion: '1.0.0', policyHash: POLICY,
    lease: { holds: true, epoch: 8 as number | null, holder: 'coord' as string | null },
    holding: { holder: 'coord', epoch: 8, since: 7 } as { holder: string | null; epoch: number | null; since?: number | null } | null,
    entry: { pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main' } as { kind?: 'main'; pr: number; headSha: string; baseSha: string; baseRefName: string } | null,
  };
  it('keeps original dispatch evidence distinct from adopted ownership', () => {
    const adopted = marker({ leaseEpoch: 7, adoptedEpoch: 8 });
    expect(dispatchedAtEpoch(adopted, 7)).toBe(true);
    expect(dispatchedAtEpoch(adopted, 8)).toBe(false);
    expect(markerCurrent(adopted, { epoch: 7 }, true)).toBe(false);
    expect(markerCurrent(adopted, { epoch: 8 }, true)).toBe(true);
    expect(markerCurrent(adopted, { epoch: 9 }, true)).toBe(false);
  });
  it('markerCurrent compares the adopted epoch only with the setting on', () => {
    expect(markerCurrent(marker(), { epoch: 7 }, true)).toBe(true);
    expect(markerCurrent(marker({ adoptedEpoch: 8 }), { epoch: 8 }, true)).toBe(true);
    expect(markerCurrent(marker({ adoptedEpoch: 8 }), { epoch: 8 }, false)).toBe(false);
    expect(markerCurrent(marker({ adoptedEpoch: 8 }), { epoch: 7 }, true)).toBe(false);
  });
  it('each case: another holder, skip, no holder, not caught up, since before/after, entry moved, verifier, main, setting off', () => {
    const d = (over: Partial<typeof base>, m: RemoteMarker = marker()) => markerEpochDecision(m, { ...base, ...over });
    expect(d({})).toEqual({ action: 'adopt', fromEpoch: 7, toEpoch: 8 });
    expect(d({ lease: { holds: false, epoch: 9, holder: 'other' } })).toEqual({ action: 'abandon', reason: 'lease-changed:holding-broken' });
    expect(d({ lease: { holds: false, epoch: null, holder: null, unreadable: true } as never })).toEqual({ action: 'wait', why: 'unreadable' });
    expect(d({ lease: { holds: false, epoch: 8, holder: null } })).toEqual({ action: 'wait', why: 'not-held' });
    expect(d({ holding: { holder: 'coord', epoch: 7, since: 7 } })).toEqual({ action: 'wait', why: 'not-caught-up' });
    expect(d({ holding: null })).toEqual({ action: 'wait', why: 'not-caught-up' });
    expect(d({ holding: { holder: 'coord', epoch: 8, since: 8 } })).toEqual({ action: 'abandon', reason: 'lease-changed:holding-broken' }); // since after the dispatch
    expect(d({ holding: { holder: 'coord', epoch: 8, since: 3 } })).toMatchObject({ action: 'adopt' }); // since before it
    expect(d({ holding: { holder: 'coord', epoch: 8, since: null } })).toEqual({ action: 'abandon', reason: 'lease-changed:holding-broken' });
    expect(d({ lease: { holds: true, epoch: 6, holder: 'coord' }, holding: { holder: 'coord', epoch: 6, since: 6 } })).toEqual({ action: 'abandon', reason: 'lease-changed:holding-broken' }); // went backwards
    expect(d({ entry: { pr: 1, headSha: sha('c'), baseSha: sha('b'), baseRefName: 'main' } })).toEqual({ action: 'abandon', reason: 'lease-changed:entry-moved' });
    expect(d({ entry: null })).toEqual({ action: 'abandon', reason: 'lease-changed:entry-moved' });
    expect(d({ verifierVersion: '2.0.0' })).toEqual({ action: 'abandon', reason: 'lease-changed:verifier' });
    expect(d({ policyHash: 'f'.repeat(64) })).toEqual({ action: 'abandon', reason: 'lease-changed:verifier' });
    // A run of main is kept by the same checks, and never mistaken for a pull request's (or the other way round).
    const main = marker({ dispatched: { ...marker().dispatched, pr: 0, headSha: sha('b'), kind: 'main' } });
    const mainEntry = { kind: 'main' as const, pr: 0, headSha: sha('b'), baseSha: sha('b'), baseRefName: 'main' };
    expect(d({ entry: mainEntry }, main)).toEqual({ action: 'adopt', fromEpoch: 7, toEpoch: 8 });
    expect(d({ entry: { ...mainEntry, headSha: sha('c') } }, main)).toEqual({ action: 'abandon', reason: 'lease-changed:entry-moved' });
    expect(d({ entry: { ...mainEntry, kind: undefined } }, main)).toEqual({ action: 'abandon', reason: 'lease-changed:entry-moved' });
    expect(d({ entry: { ...base.entry!, kind: 'main' } })).toEqual({ action: 'abandon', reason: 'lease-changed:entry-moved' });
    expect(d({ entry: mainEntry, verifierVersion: '2.0.0' }, main)).toEqual({ action: 'abandon', reason: 'lease-changed:verifier' });
    expect(d({ entry: mainEntry, holding: { holder: 'coord', epoch: 8, since: 8 } }, main)).toEqual({ action: 'abandon', reason: 'lease-changed:holding-broken' });
    expect(d({ enabled: false })).toEqual({ action: 'abandon', reason: 'lease-changed:disabled' });
    expect(d({ enabled: false }, marker({ adoptedEpoch: 8 }))).toEqual({ action: 'abandon', reason: 'lease-changed:disabled' });
    expect(d({ enabled: false, lease: { holds: true, epoch: 7, holder: 'coord' } })).toEqual({ action: 'current' });
    // Already adopted at 8: current at 8; a later restart decides again against the dispatch epoch.
    expect(d({}, marker({ adoptedEpoch: 8 }))).toEqual({ action: 'current' });
    expect(d({ lease: { holds: true, epoch: 9, holder: 'coord' }, holding: { holder: 'coord', epoch: 9, since: 7 } }, marker({ adoptedEpoch: 8 }))).toEqual({ action: 'adopt', fromEpoch: 8, toEpoch: 9 });
  });
  it('importRefusal: an adopted marker imports at its adopted epoch only while the signed record names the dispatch epoch', () => {
    const ctx = { repo: REPO, verifierVersion: '1.0.0', policyHash: POLICY, holdsLease: true, leaseEpoch: 8, coordinatorMachineId: 'coord', adoptionOn: true };
    const rec = record({ attempt: { id: ATT, coordinatorMachineId: 'coord', leaseEpoch: 7 } });
    expect(importRefusal(rec, marker({ adoptedEpoch: 8 }), ctx)).toBeNull();
    expect(importRefusal(record({ attempt: { id: ATT, coordinatorMachineId: 'coord', leaseEpoch: 8 } }), marker({ adoptedEpoch: 8 }), ctx)).toBe('lease-epoch-changed');
    expect(importRefusal(rec, marker({ adoptedEpoch: 8 }), { ...ctx, adoptionOn: false })).toBe('lease-epoch-changed');
    expect(importRefusal(rec, marker(), ctx)).toBe('lease-epoch-changed');
  });
  it('a malformed optional marker field is dropped alone', () => {
    expect(cleanMarkerExtras(marker({ sentDuringPause: 'nope', adoptedEpoch: 8 }))).toEqual(marker({ adoptedEpoch: 8 }));
    expect(cleanMarkerExtras(marker({ sentDuringPause: 'c'.repeat(32), adoptedEpoch: -1 }))).toEqual(marker({ sentDuringPause: 'c'.repeat(32) }));
    expect(cleanMarkerExtras(marker({ adoptedEpoch: '8' as never }))).toEqual(marker());
    // CMT-2085: the two D1 fields too, one at a time.
    expect(cleanMarkerExtras(marker({ deadlineScale: 2, doneObservedAt: T0 }))).toEqual(marker({ deadlineScale: 2, doneObservedAt: T0 }));
    for (const bad of [3, 0.5, Number.NaN, '2' as never]) expect(cleanMarkerExtras(marker({ deadlineScale: bad, doneObservedAt: T0 }))).toEqual(marker({ doneObservedAt: T0 }));
    for (const bad of [Number.NaN, 'x' as never]) expect(cleanMarkerExtras(marker({ deadlineScale: 2, doneObservedAt: bad }))).toEqual(marker({ deadlineScale: 2 }));
  });
});

describe('E: progress judgment (pure)', () => {
  const lanes = LOCAL_VERIFY_DEADLINES.lanes;
  it('gives the unit lane a bounded 60-minute hang limit', () => {
    expect(lanes.unit).toBe(60 * MIN);
  });
  const prog = (over: Partial<PeerProgress> = {}): PeerProgress => ({ finishedFiles: 40, lastFinishedAt: T0 + 59 * MIN, running: [{ file: 'tests/integration/a.test.ts', seconds: 30, lane: 'integration', recordedMs: 5 * MIN }], slowdown: 1, ...over });
  it('stallMs: twice the longest recorded running file, times the slowdown; a file with no history uses its lane deadline', () => {
    expect(stallWindowMs(prog(), lanes)).toBe(10 * MIN);
    expect(stallWindowMs(prog({ slowdown: 1.5 }), lanes)).toBe(15 * MIN);
    expect(stallWindowMs(prog({ running: [{ file: 'u.test.ts', seconds: 1, lane: 'unit', recordedMs: null }] }), lanes)).toBe(2 * lanes.unit);
    // A raw lane key from a peer (a first part, a shard) still finds its lane's deadline.
    expect(stallWindowMs(prog({ running: [{ file: 'e.test.ts', seconds: 1, lane: 'e2e-first', recordedMs: null }] }), lanes)).toBe(2 * lanes.e2e);
    expect(stallWindowMs(prog({ running: [{ file: 'i.test.ts', seconds: 1, lane: 'integration-2', recordedMs: null }] }), lanes)).toBe(2 * lanes.integration);
    expect(stallWindowMs(prog({ running: [{ file: 'x.test.ts', seconds: 1, lane: 'nope', recordedMs: null }] }), lanes)).toBeNull();
    expect(stallWindowMs(prog({ running: [] }), lanes)).toBeNull();
    expect(runSlowdown([])).toBe(1);
    expect(runSlowdown([0.5, 0.7])).toBe(1); // never below 1
    expect(runSlowdown([1, 2, 3])).toBe(2);
  });
  it('each verdict on both sides of its boundary', () => {
    const j = (over: Partial<Parameters<typeof judgePeerAttempt>[0]>) => judgePeerAttempt({ ageMs: 61 * MIN, progress: prog(), startedAt: T0, now: T0 + 61 * MIN, laneDeadlines: lanes, ...over }).verdict;
    expect(j({})).toBe('progressing'); // last finish 2 min ago, window 10 min
    expect(j({ now: T0 + 59 * MIN + 10 * MIN })).toBe('progressing'); // exactly at the window
    expect(j({ now: T0 + 59 * MIN + 10 * MIN + 1 })).toBe('stalled');
    expect(j({ progress: null })).toBe('unknown');
    expect(j({ childGone: true })).toBe('unknown');
    expect(j({ progress: prog({ running: [] }) })).toBe('unknown');
    expect(j({ ageMs: PEER_LIMITS.backstopMs - 1 })).toBe('progressing');
    expect(j({ ageMs: PEER_LIMITS.backstopMs })).toBe('backstop');
    expect(j({ progress: prog({ lastFinishedAt: null }), now: T0 + 61 * MIN })).toBe('stalled'); // nothing finished since the start
    expect(PEER_LIMITS.backstopMs).toBe(LOCAL_VERIFY_DEADLINES.fetchMs + LOCAL_VERIFY_DEADLINES.npmCiMs + LOCAL_VERIFY_DEADLINES.buildLintMs + LOCAL_VERIFY_DEADLINES.totalActiveMs);
  });
  it('parsePeerProgress bounds and shape-checks; anything malformed is null', () => {
    expect(parsePeerProgress(prog())).toEqual(prog());
    expect(parsePeerProgress({ ...prog(), slowdown: 0.5 })).toBeNull();
    expect(parsePeerProgress({ ...prog(), running: [{ file: '', seconds: 1, lane: 'unit', recordedMs: null }] })).toBeNull();
    expect(parsePeerProgress({ ...prog(), running: Array.from({ length: 41 }, () => prog().running[0]) })).toBeNull();
    expect(parsePeerProgress(null)).toBeNull();
    expect(laneOfKey('integration-2')).toBe('integration');
    expect(laneOfKey('unit')).toBe('unit');
    // A lane's first part (likely-failing files first) reads as its lane.
    expect(laneOfKey('e2e-first')).toBe('e2e');
    expect(laneOfKey('unit-first')).toBe('unit');
    expect(laneOfKey('first')).toBe('first');
  });
});

// ── the raw-epoch guard ───────────────────────────────────────────────

describe('C.2 guard: no raw RemoteMarker epoch read outside the allowed places', () => {
  it('reads of leaseEpoch / adoptedEpoch on a marker happen only in markerCurrent, markerEpochDecision, importRefusal, the dispatchOnce builder, marker validation and the display projection', () => {
    // Display and validation do not compare with the lease; markerEpochDecision is C.3's adoption rule itself.
    const allowed = new Set(['markerCurrent', 'markerEpochDecision', 'importRefusal', 'dispatchOnce', 'isRemoteMarker', 'cleanMarkerExtras', 'peersInfo']);
    const dir = path.join(__dirname, '..', '..', '..', 'src', 'localVerify');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.ts') && fs.readFileSync(path.join(dir, f), 'utf-8').includes('RemoteMarker'));
    // Dispatch and rolling read capacity and queue metadata. Pair credit
    // binds original evidence. None receives a raw epoch exception.
    expect(files.sort()).toEqual(['LocalVerifyService.ts', 'orderedDispatch.ts', 'orderedRolling.ts', 'pairCredit.ts', 'peer.ts', 'peerSlots.ts']);
    const offenders = files.flatMap((f) => rawMarkerEpochReads(f, fs.readFileSync(path.join(dir, f), 'utf-8'), allowed));
    expect(offenders).toEqual([]);
    expect(rawMarkerEpochReads('x.ts', 'function bad(saved: RemoteMarker) { return saved.leaseEpoch === saved.adoptedEpoch; }', allowed)).toHaveLength(2);
    // The scan itself catches a raw comparison (negative control).
    expect(rawMarkerEpochReads('x.ts', 'function bad(m: RemoteMarker, e: { remote?: RemoteMarker }) { return m.leaseEpoch === 1 || e.remote!.adoptedEpoch === 2; }', allowed)).toHaveLength(2);
    expect(rawMarkerEpochReads('x.ts', 'function markerCurrent(m: RemoteMarker) { m.adoptedEpoch = 3; return m.leaseEpoch; }', allowed)).toEqual([]);
  });
});

function rawMarkerEpochReads(f: string, text: string, allowed: Set<string>): string[] {
    const markerish = /^(m|marker|saved|out|remote|[A-Za-z_]+\.remote!?|[A-Za-z_]+\?\.remote!?)$/;
    const offenders: string[] = [];
    {
      const src = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true);
      const enclosing = (n: ts.Node): string => {
        for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
          if ((ts.isFunctionDeclaration(p) || ts.isMethodDeclaration(p)) && p.name) return p.name.getText(src);
        }
        return '<top>';
      };
      const visit = (n: ts.Node) => {
        if (ts.isPropertyAccessExpression(n) && (n.name.text === 'leaseEpoch' || n.name.text === 'adoptedEpoch')) {
          const obj = n.expression.getText(src).replace(/\s+/g, '');
          const isWrite = ts.isBinaryExpression(n.parent) && n.parent.left === n && n.parent.operatorToken.kind === ts.SyntaxKind.EqualsToken;
          if (markerish.test(obj) && !isWrite && !allowed.has(enclosing(n))) {
            offenders.push(`${f}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1} ${enclosing(n)}: ${n.getText(src)}`);
          }
        }
        ts.forEachChild(n, visit);
      };
      visit(src);
    }
    return offenders;
}

// ── A + B on the service ─────────────────────────────────────────────

describe('A: dispatch to an idle peer during a restart pause', () => {
  async function pausedCoordinator(enabled: boolean, peerExtra?: Record<string, unknown>) {
    const c = coordinator({ enabled, peerExtra });
    await c.svc.request(1); // runs here: the pause waits on it
    c.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: c.clock.t, otherBlockers: false }));
    await c.svc.tick();
    await c.svc.request(2);
    await c.runTimers();
    return c;
  }

  // CMT-2085 D1: a scaled attempt is never restart-through eligible, so a scaled peer is offered nothing while paused.
  it('setting on: a peer with deadlineScale 2 is offered nothing during the restart pause', async () => {
    const c = await pausedCoordinator(true, { deadlineScale: 2 });
    expect(c.peer.runs()).toHaveLength(0);
    expect(reserved(c)).toBeUndefined();
  });

  it('setting off: nothing is sent while paused (today)', async () => {
    const c = await pausedCoordinator(false);
    expect(c.peer.runs()).toHaveLength(0);
  });

  it('setting on: a PR goes to the idle peer, stamped with the restart episode; the local slot starts nothing', async () => {
    const c = await pausedCoordinator(true);
    expect(c.peer.runs().map((r) => r.pr)).toEqual([2]);
    const ep = c.svc.peersInfo().restartEpisode!;
    expect(ep).not.toBeNull();
    expect(reserved(c)?.sentDuringPause).toBe(ep.id);
    expect(c.svc.peersInfo().reserved[0]).toMatchObject({ sentDuringPause: ep.id, adoptedEpoch: null });
    expect(c.spawned).toHaveLength(1);
  });

  it('setting on: a forced restart (bypassHolds) or a verifier changed on disk sends nothing', async () => {
    const forced = coordinator();
    await forced.svc.request(1);
    fs.writeFileSync(path.join(forced.stateDir, 'state', 'restart-requested.json'), JSON.stringify({
      plannedRestart: true, requestedBy: 'update', bypassHolds: true, requestedAt: new Date(forced.clock.t).toISOString(), expiresAt: new Date(forced.clock.t + 3_600_000).toISOString(),
    }));
    forced.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: forced.clock.t, otherBlockers: false }));
    await forced.svc.request(2);
    await forced.runTimers();
    expect(forced.peer.runs()).toHaveLength(0);

    const changed = coordinator();
    await changed.svc.request(1);
    changed.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: changed.clock.t, otherBlockers: false }));
    changed.setInstalledVerifier('2.0.0');
    await changed.svc.request(2);
    await changed.runTimers();
    expect(changed.peer.runs()).toHaveLength(0);
  });

  it('setting on: a main verify is never sent while paused (and is sent with the same setup unpaused)', async () => {
    const run = async (paused: boolean) => {
      const c = coordinator();
      // SEC-113 D2.3: a coordinator that has run main itself (anchor + ten measured runs), so main may go to a peer.
      fs.writeFileSync(path.join(c.stateDir, 'state', 'local-verify', 'peer-trust.json'), JSON.stringify({ ...emptyPeerTrust(), holding: { holder: 'coord', epoch: 7, since: 7 },
        anchor: { head: sha('f'), finishedAt: new Date(T0 - 3_600_000).toISOString() }, locallyVerified: [sha('f')], durations: Array.from({ length: 10 }, () => 10 * MIN) }));
      (c.svc as unknown as { localMainBaselineAt: number }).localMainBaselineAt = c.clock.t;
      c.svc.setPeerWiring({ mainOnPeers: () => true });
      c.setForeignHolders([9001]); // the local slot is busy, so main waits in the queue
      if (paused) c.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: c.clock.t, otherBlockers: false }));
      c.svc.noteMainHead(sha('d'));
      await c.runTimers();
      await c.svc.tick();
      await c.runTimers();
      return c.peer.runs().filter((r) => r.kind === 'main');
    };
    expect(await run(false)).toHaveLength(1);
    expect(await run(true)).toEqual([]);
  });
});

describe('B: the restart episode', () => {
  it('minted when an update is pending, kept while the pause flips off and on under it, cleared (with its row) when nothing is pending', async () => {
    const c = coordinator();
    await c.svc.tick();
    expect(c.svc.peersInfo().restartEpisode).toBeNull();
    let blockers = false;
    c.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: T0, otherBlockers: blockers }));
    await c.svc.tick();
    const id = c.svc.peersInfo().restartEpisode!.id;
    blockers = true; // the pause ends (another blocker), the restart stays pending
    await c.svc.tick();
    blockers = false;
    await c.svc.tick();
    expect(c.svc.peersInfo().restartEpisode!.id).toBe(id);
    c.svc.setUpdatePendingProvider(() => null);
    await c.svc.tick();
    expect(c.svc.peersInfo().restartEpisode).toBeNull();
    expect(c.audits('restart-episode-ended')).toEqual([expect.objectContaining({ episodeId: id, restarted: false })]);
  });

  it('a planned restart mints it too; the server stopping ends it as restarted, with the attempts in flight', async () => {
    const { c } = await dispatched();
    fs.writeFileSync(path.join(c.stateDir, 'state', 'restart-requested.json'), JSON.stringify({
      plannedRestart: true, requestedBy: 'update', requestedAt: new Date(c.clock.t).toISOString(), expiresAt: new Date(c.clock.t + 3_600_000).toISOString(),
    }));
    await c.svc.tick();
    const id = c.svc.peersInfo().restartEpisode!.id;
    c.svc.shutdown();
    expect(c.audits('restart-episode-ended')).toEqual([expect.objectContaining({ episodeId: id, restarted: true, attemptsInFlightAtRestart: 1 })]);
  });

  it('only the coordinator mints one: never a peer-only service, never without the lease', async () => {
    const p = harness({ peerOnly: true, machineId: 'peer1' });
    p.svc.setPeerWorksThroughRestart(() => true);
    p.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: T0, otherBlockers: false }));
    await p.svc.tick();
    expect(p.svc.peersInfo().restartEpisode).toBeNull();
    const c = coordinator({ lease: leaseCtl({ holder: 'peer1' }) });
    c.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: T0, otherBlockers: false }));
    await c.svc.tick();
    expect(c.svc.peersInfo().restartEpisode).toBeNull();
  });

  it('qualifying + peerIdleMs: a pause with a waiting PR and an idle healthy peer counts idle time (setting off: the peer stays idle)', async () => {
    const c = coordinator({ enabled: false });
    await c.svc.request(1);
    await c.svc.request(2);
    c.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: c.clock.t, otherBlockers: false }));
    await c.svc.tick();
    await c.runTimers();
    // The peer status is read once (the dispatch path) and found free.
    (c.svc as unknown as { peerHealth: Map<string, unknown> }).peerHealth.set('peer1', { consecutiveFailures: 0, openUntil: null, status: { inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: false }, statusAt: c.clock.t });
    c.advance(5 * MIN);
    await c.svc.tick();
    c.svc.setUpdatePendingProvider(() => null);
    c.advance(MIN);
    await c.svc.tick();
    expect(c.audits('restart-episode-ended')).toEqual([expect.objectContaining({ restarted: false, qualifying: true, peerIdleMs: 5 * MIN, pauseDispatches: 0 })]);
  });
});

describe('B: qualifyingPeerAttempts (which attempts hold a restart)', () => {
  const peerHolds = (c: { svc: LocalVerifyService }) => c.svc.restartHolds(4 * 3_600_000).filter((h) => h.name.startsWith('local-verify:peer-'));

  it('a pause-time attempt does not hold its own episode\'s restart; it holds once the episode ends, and under a later episode', async () => {
    const c = coordinator();
    await c.svc.request(1);
    let pending = true;
    c.svc.setUpdatePendingProvider(() => (pending ? { pending: true, pendingSinceMs: c.clock.t, otherBlockers: false } : null));
    await c.svc.tick();
    await c.svc.request(2);
    await c.runTimers();
    expect(reserved(c)?.sentDuringPause).toBeTruthy();
    expect(peerHolds(c)).toEqual([]);
    pending = false;
    await c.svc.tick(); // the episode ends with no restart
    expect(peerHolds(c)).toEqual([expect.objectContaining({ name: 'local-verify:peer-pr-2' })]);
    pending = true;
    await c.svc.tick(); // a later episode: a different id
    expect(peerHolds(c)).toEqual([expect.objectContaining({ name: 'local-verify:peer-pr-2' })]);
  });

  it('setting off: no exemption (the same pause-time marker holds)', async () => {
    const c = coordinator();
    await c.svc.request(1);
    c.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: c.clock.t, otherBlockers: false }));
    await c.svc.tick();
    await c.svc.request(2);
    await c.runTimers();
    expect(peerHolds(c)).toEqual([]);
    c.setEnabled(false);
    expect(peerHolds(c)).toEqual([expect.objectContaining({ name: 'local-verify:peer-pr-2' })]);
  });
});

// ── C on the service ─────────────────────────────────────────────────

describe('C: a peer attempt survives this coordinator\'s own restart', () => {
  it('epoch + 1 under the same holding: adopted once (no re-adoption), imported, the record counts', async () => {
    const { c, req } = await dispatched();
    const c2 = await restarted(c);
    c2.peer.setResult(() => ({ state: 'running' }));
    await c2.svc.tick();
    expect(c2.audits('peer-attempt-adopted')).toEqual([expect.objectContaining({ pr: 2, attemptId: req.attemptId, fromEpoch: 7, toEpoch: 8 })]);
    expect(reserved(c2)?.adoptedEpoch).toBe(8);
    expect((c2.queueFile().entries.find((e) => e.pr === 2)?.remote as { adoptedEpoch?: number }).adoptedEpoch).toBe(8);
    c2.advance(PEER_LIMITS.pollMs);
    await c2.svc.tick();
    expect(c2.audits('peer-attempt-adopted')).toHaveLength(1);
    c2.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
    c2.advance(PEER_LIMITS.pollMs);
    await c2.svc.tick();
    expect(c2.svc.getRecord(2, sha('c'), 'main')).toMatchObject({ outcome: 'success', machineId: 'peer1' });
    expect(c2.peer.cancels()).toEqual([]);
  });

  // The run that proves two landings together (main-landing-proof): lost at every restart, it left them untested.
  it.each([['stays where it was', false], ['moves on meanwhile', true]] as const)('a run of main is kept too, its result counts once and empties the saved list, and a restart after it starts no other; main %s', async (_what, moves) => {
    const mainOnPeers = () => true;
    const landing = (c: ReturnType<typeof coordinator>) => {
      c.svc.setPeerWiring({ mainOnPeers });
      c.seams.landingOf = async () => ({ state: 'merged', sha: sha('b') });
      c.seams.mergedPrOnMain = async (pr, on) => pr === 7 && on === sha('b');
      c.views[7] = view({ headRefOid: sha('7') });
    };
    const open = (dir: string) => (JSON.parse(fs.readFileSync(path.join(dir, 'state', 'local-verify', 'peer-trust.json'), 'utf-8')) as { openSurvivors?: number[] }).openSurvivors;
    const c = coordinator();
    landing(c);
    fs.writeFileSync(path.join(c.stateDir, 'state', 'local-verify', 'peer-trust.json'), JSON.stringify({
      ...emptyPeerTrust(), holding: { holder: 'coord', epoch: 7, since: 7 }, anchor: { head: sha('b'), finishedAt: new Date(T0 - 60 * MIN).toISOString() },
      locallyVerified: [sha('b')], durations: Array.from({ length: 10 }, () => 10 * MIN), openSurvivors: [7], survivorLandings: { 7: { at: T0 - 11 * MIN, mainSha: sha('b') } },
    }));
    (c.svc as unknown as { localMainBaselineAt: number }).localMainBaselineAt = T0;
    c.setForeignHolders([9001]); // this machine is busy: main goes to the other one
    c.svc.noteMainHead(sha('b'), false);
    for (let i = 0; i < 2; i++) { await c.svc.tick(); await c.runTimers(); c.advance(MIN); }
    const req = c.peer.runs()[0]!;
    expect(req).toMatchObject({ pr: 0, kind: 'main', headSha: sha('b'), leaseEpoch: 7 });

    const c2 = await restarted(c);
    landing(c2);
    c2.setForeignHolders([9001]);
    await c2.svc.tick();
    expect(c2.peer.cancels()).toEqual([]);
    expect(c2.audits('peer-attempt-adopted')).toEqual([expect.objectContaining({ pr: 0, attemptId: req.attemptId, fromEpoch: 7, toEpoch: 8 })]);
    c2.svc.noteMainHead(sha(moves ? '9' : 'b'), false);
    const lanes = LANES.filter((l) => l.gating).map((l) => ({ ...record().lanes[0]!, name: l.name }));
    c2.peer.setResult(() => ({ state: 'done', record: peerRecord(req, { kind: 'main', lanes, finishedAt: new Date(T0 + 5 * MIN).toISOString() }) }));
    c2.advance(6 * MIN);
    await c2.svc.tick();
    await c2.flush();
    expect(c2.audits('main-record')).toEqual([expect.objectContaining({ headSha: sha('b'), outcome: 'success', source: 'peer' })]);
    expect(c2.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: sha('b') });
    expect(open(c2.stateDir)).toEqual([]);

    const c3 = await restarted(c2, { epoch: 9 });
    landing(c3);
    c3.setForeignHolders([9001]);
    c3.svc.noteMainHead(sha(moves ? '9' : 'b'), false);
    c3.advance(30 * MIN);
    await c3.svc.tick();
    await c3.runTimers();
    expect(c3.peer.runs()).toEqual([]);
    expect(c3.audits('main-landing-proof')).toHaveLength(1); // one log for all three: the first run
    expect(c3.audits('main-record')).toHaveLength(1);
  });

  it('the first tick after boot with no holder yet waits (no cancel); the next tick adopts', async () => {
    const { c, req } = await dispatched();
    const c2 = await restarted(c, { holder: null });
    await c2.svc.tick();
    expect(reserved(c2)).toBeTruthy();
    expect(c2.peer.cancels()).toEqual([]);
    expect(c2.audits('peer-attempt-adoption-waiting')).toEqual([expect.objectContaining({ attemptId: req.attemptId, why: 'not-held' })]);
    c2.lease.st.holder = 'coord';
    await c2.svc.tick();
    expect(reserved(c2)?.adoptedEpoch).toBe(8);
  });

  it('an unreadable lease waits (audited once per attempt and epoch)', async () => {
    const { c } = await dispatched();
    const c2 = await restarted(c);
    c2.lease.st.unreadable = true;
    await c2.svc.tick();
    await c2.svc.tick();
    expect(reserved(c2)).toBeTruthy();
    expect(c2.peer.cancels()).toEqual([]);
    expect(c2.audits('peer-attempt-adoption-waiting')).toHaveLength(1);
  });

  it('another machine named as holder abandons at once and cancels (holding-broken)', async () => {
    const { c, req } = await dispatched();
    const c2 = await restarted(c, { holder: 'other' });
    await c2.svc.tick();
    expect(reserved(c2)).toBeUndefined();
    expect(c2.peer.cancels()).toEqual([req.attemptId]);
    expect(c2.audits('peer-attempt-abandoned')).toEqual([expect.objectContaining({ reason: 'lease-changed:holding-broken', refunded: false })]);
  });

  it('a gap of 2 epochs (another holder could have been in between) abandons: holding-broken', async () => {
    const { c } = await dispatched();
    const c2 = await restarted(c, { epoch: 9 });
    await c2.svc.tick();
    expect(reserved(c2)).toBeUndefined();
    expect(c2.audits('peer-attempt-abandoned')[0]).toMatchObject({ reason: 'lease-changed:holding-broken' });
  });

  it('a holding record from before the upgrade (no since) never vouches for the earlier dispatch', async () => {
    const c = coordinator();
    seedHolding(c.stateDir, { holder: 'coord', epoch: 7 });
    await c.svc.request(1);
    await c.svc.request(2);
    await c.runTimers(); // dispatched at 7 before any tick wrote since
    const c2 = await restarted(c);
    await c2.svc.tick();
    expect(c2.audits('peer-attempt-abandoned')[0]).toMatchObject({ reason: 'lease-changed:holding-broken' });
  });

  it('the entry moved (its saved base no longer matches the dispatch) abandons: entry-moved', async () => {
    const { c } = await dispatched();
    c.svc.shutdown();
    const q = c.queueFile();
    const e = q.entries.find((x) => x.pr === 2)!;
    e.baseSha = sha('9');
    fs.writeFileSync(path.join(c.stateDir, 'state', 'local-verify', 'queue.json'), JSON.stringify(q));
    const c2 = await restarted(c);
    await c2.svc.tick();
    expect(c2.audits('peer-attempt-abandoned')[0]).toMatchObject({ reason: 'lease-changed:entry-moved', refunded: false });
  });

  it('a verifier change abandons and refunds the attempt, once per entry; a second one spends it', async () => {
    const { c } = await dispatched();
    expect(c.svc.snapshot().queue.find((e) => e.pr === 2)?.remoteAttempts).toBe(1);
    const c2 = await restarted(c, { verifierVersion: '2.0.0' });
    await c2.svc.tick();
    expect(c2.audits('peer-attempt-abandoned')[0]).toMatchObject({ reason: 'lease-changed:verifier', refunded: true, refunds: 1 });
    expect(c2.svc.snapshot().queue.find((e) => e.pr === 2)?.remoteAttempts ?? 0).toBe(0);
    expect(c2.queueFile().entries.find((e) => e.pr === 2)?.peerRefunded).toBe(true);
    // The next dispatch (to a peer on the new verifier), then another verifier-changing restart.
    c2.peer.setStatus({ inFlight: null, verifierVersion: '2.0.0', policyHash: POLICY, slotBusy: false, signerKeyHash: PEER_KEY_HASH });
    c2.advance(PEER_LIMITS.statusMs);
    await c2.svc.tick();
    await c2.runTimers();
    expect(reserved(c2)?.dispatched.verifierVersion).toBe('2.0.0');
    const c3 = await restarted(c2, { epoch: 9, verifierVersion: '3.0.0' });
    await c3.svc.tick();
    expect(c3.audits('peer-attempt-abandoned').at(-1)).toMatchObject({ reason: 'lease-changed:verifier', refunded: false, refunds: 1 });
    expect(c3.svc.snapshot().queue.find((e) => e.pr === 2)?.remoteAttempts).toBe(1);
  });

  describe('a run sent before this server changed, with the lease kept over the restart', () => {
    /** PR 2 runs on the peer; this server comes back at the same lease epoch as `verifierVersion`. */
    async function kept(o: { verifierVersion?: string; edit?: (remote: RemoteMarker) => void } = {}) {
      const { c, req } = await dispatched();
      c.svc.shutdown();
      if (o.edit) {
        const q = c.queueFile();
        o.edit(q.entries.find((x) => x.pr === 2)!.remote as RemoteMarker);
        fs.writeFileSync(path.join(c.stateDir, 'state', 'local-verify', 'queue.json'), JSON.stringify(q));
      }
      const c2 = await restarted(c, { epoch: 7, verifierVersion: o.verifierVersion ?? '2.0.0' });
      const round = async () => { c2.advance(PEER_LIMITS.pollMs); await c2.svc.tick(); await c2.flush(); };
      return { c2, req, round, entry: () => c2.svc.snapshot().queue.find((e) => e.pr === 2) };
    }

    it.each([
      ['the version differs', { verifierVersion: '2.0.0' }, {}, 'verifier-mismatch'],
      ['the rules differ', { verifierVersion: '1.0.0', edit: (r: RemoteMarker) => { r.dispatched.policyHash = 'f'.repeat(64); } }, { policyHash: 'f'.repeat(64) }, 'policy-mismatch'],
      ['a stop was already asked for', { verifierVersion: '2.0.0', edit: (r: RemoteMarker) => { r.staleRetiring = sha('d'); } }, {}, 'verifier-mismatch'],
    ])('once finished it is given up and waits anew, without a strike, when %s', async (_name, o, over, why) => {
      const { c2, req, round, entry } = await kept(o);
      c2.peer.setResult(() => ({ state: 'done', record: peerRecord(req, { startedAt: new Date(c2.clock.t).toISOString(), ...over }) }));
      await round();
      expect(reserved(c2)).toBeUndefined();
      expect(entry()?.remoteAttempts ?? 0).toBe(0);
      expect(c2.svc.getRecord(2, req.headSha, 'main')).toBeNull();
      expect(c2.audits('peer-attempt-abandoned')).toEqual([expect.objectContaining({ reason: `rejected:${why}`, refunded: true })]);
      expect(c2.audits('peer-breaker-open')).toEqual([]);
      c2.svc.shutdown();
    });

    it('once finished it frees the machine also when its pull request is closed, and is not sent again', async () => {
      const { c2, req, round, entry } = await kept();
      c2.seams.isPrOpen = async () => false;
      c2.views[2] = view({ headRefOid: req.headSha, state: 'CLOSED' });
      c2.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
      await round();
      expect(reserved(c2)).toBeUndefined();
      c2.peer.setStatus({ inFlight: null, verifierVersion: '2.0.0', policyHash: POLICY, slotBusy: false, signerKeyHash: PEER_KEY_HASH });
      for (let i = 0; i < 3; i++) { await round(); await c2.runTimers(); }
      expect(c2.peer.runs()).toEqual([]);
      expect(entry()?.remote).toBeUndefined();
      c2.svc.shutdown();
    });

    it.each([
      ['still runs', { state: 'running' } as PeerResult],
      ['does not answer', null],
    ])('keeps its place while the peer %s', async (_name, answer) => {
      const { c2, req, round } = await kept();
      c2.peer.setResult(() => answer);
      await round(); await round();
      expect(reserved(c2)?.attemptId).toBe(req.attemptId);
      expect(c2.peer.cancels()).toEqual([]);
      expect(c2.peer.runs()).toEqual([]);
      c2.svc.shutdown();
    });

    it('is taken in as before when the version is the same', async () => {
      const { c2, req, round, entry } = await kept({ verifierVersion: '1.0.0' });
      c2.peer.setResult(() => ({ state: 'done', record: peerRecord(req, { startedAt: new Date(c2.clock.t).toISOString() }) }));
      await round();
      expect(c2.svc.getRecord(2, req.headSha, 'main')).toMatchObject({ outcome: 'success', machineId: 'peer1' });
      expect(entry()).toBeUndefined();
      c2.svc.shutdown();
    });

    describe('that its machine no longer knows', () => {
      const unknown = () => ({ state: 'unknown' }) as PeerResult;
      const strikes = (c: { svc: unknown }) => (c.svc as { peerHealth: Map<string, { consecutiveFailures: number }> }).peerHealth.get('peer1')?.consecutiveFailures ?? 0;
      const idle = { inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: false, signerKeyHash: PEER_KEY_HASH };
      async function forgotten(edit?: (remote: RemoteMarker) => void) {
        const k = await kept({ edit });
        k.c2.advance(10 * 60_000);
        k.c2.peer.setResult(unknown);
        return k;
      }

      it.each([
        ['an ordinary run', undefined],
        ['a run that was asked to stop', (r: RemoteMarker) => { r.staleRetiring = sha('d'); }],
      ])('%s waits anew once the machine said so twice, without a strike, and a late result is not taken in', async (_name, edit) => {
        const { c2, req, round, entry } = await forgotten(edit);
        await round();
        expect(reserved(c2)?.attemptId).toBe(req.attemptId);
        await round();
        expect(reserved(c2)).toBeUndefined();
        expect(entry()).toBeDefined();
        expect(c2.peer.cancels()).toEqual([req.attemptId]);
        expect(c2.audits('peer-attempt-abandoned')).toEqual([expect.objectContaining({ reason: 'unknown-attempt' })]);
        expect(strikes(c2)).toBe(0);
        c2.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
        await round();
        expect(c2.svc.getRecord(2, req.headSha, 'main')).toBeNull();
        c2.svc.shutdown();
      });

      it('counts from the start again after a round without an answer', async () => {
        const { c2, req, round } = await forgotten();
        await round();
        c2.peer.setResult(() => null);
        await round();
        c2.peer.setResult(unknown);
        await round();
        expect(reserved(c2)?.attemptId).toBe(req.attemptId);
        await round();
        expect(reserved(c2)).toBeUndefined();
        c2.svc.shutdown();
      });

      it.each([
        ['refuses the cancellation', { cancel: async () => false }],
        ['does not answer the cancellation', { cancel: async () => { throw new Error('no answer'); } }],
        ['has another run in the place', { status: { ...idle, slotBusy: true, inFlight: { attemptId: 'e'.repeat(32), pr: 9, headSha: sha('e') } } as unknown as PeerStatus }],
        ['does not say whether the place is empty', { status: null }],
      ] as Array<[string, { cancel?: () => Promise<boolean>; status?: PeerStatus | null }]>)('keeps the place while the machine %s, and frees it afterwards', async (_name, o) => {
        const { c2, req, round } = await forgotten();
        if (o.cancel) c2.peer.setCancel(o.cancel);
        if (o.status !== undefined) c2.peer.setStatus(o.status);
        for (let i = 0; i < 4; i++) await round();
        expect(reserved(c2)?.attemptId).toBe(req.attemptId);
        expect(c2.peer.runs()).toEqual([]);
        c2.peer.setCancel(async () => true);
        c2.peer.setStatus(idle);
        await round();
        expect(reserved(c2)).toBeUndefined();
        c2.svc.shutdown();
      });

      it('is still given up when this server restarts between the two answers', async () => {
        const { c2, req, round } = await forgotten();
        await round();
        expect(reserved(c2)?.attemptId).toBe(req.attemptId);
        c2.svc.shutdown();
        const c3 = await restarted(c2, { epoch: 7, verifierVersion: '2.0.0' });
        c3.peer.setResult(unknown);
        for (let i = 0; i < 2; i++) { c3.advance(PEER_LIMITS.pollMs); await c3.svc.tick(); await c3.flush(); }
        expect(reserved(c3)).toBeUndefined();
        c3.svc.shutdown();
      });
    });
  });

  it('only lease-changed:verifier refunds: holding-broken and entry-moved spend the attempt', async () => {
    const { c } = await dispatched();
    const c2 = await restarted(c, { epoch: 9 });
    await c2.svc.tick();
    expect(c2.svc.snapshot().queue.find((e) => e.pr === 2)?.remoteAttempts).toBe(1);
  });

  // CMT-2085 D1: with the switch on, a scaled attempt is not judged by progress at 60 min; its 120-minute bound is its single deadline.
  it('switch on: a scaled attempt running with no progress is kept past 60 min and ended at its 120-minute bound', async () => {
    const { c, req } = await dispatched({ peerExtra: { deadlineScale: 2 } });
    c.peer.setResult(() => ({ state: 'running' }));
    c.advance(90 * 60_000);
    await c.svc.tick();
    expect(reserved(c)?.attemptId).toBe(req.attemptId);
    expect(c.audits('peer-attempt-judged').filter((e) => (e as { side?: string }).side === 'coordinator')).toHaveLength(0);
    c.advance(31 * 60_000);
    await c.svc.tick();
    expect(reserved(c)).toBeUndefined();
    expect(c.audits('peer-attempt-abandoned').at(-1)).toMatchObject({ reason: 'run-bound' });
  });

  // CMT-2085 D1: a scaled attempt is never restart-through eligible, whatever the switch says.
  it('a scaled attempt (deadlineScale 2) abandons on a lease change even with the switch on, and is never adopted', async () => {
    const { c, req } = await dispatched({ peerExtra: { deadlineScale: 2 } });
    expect(req).toMatchObject({ deadlineScale: 2 });
    const c2 = await restarted(c, { peerExtra: { deadlineScale: 2 } });
    await c2.svc.tick();
    expect(reserved(c2)).toBeUndefined();
    expect(c2.audits('peer-attempt-adopted')).toHaveLength(0);
    expect(c2.audits('peer-attempt-abandoned').at(-1)).toMatchObject({ reason: 'lease-changed:disabled' });

    // Control: the same lease change with an unscaled peer adopts (the switch is on).
    const u = await dispatched();
    const u2 = await restarted(u.c);
    await u2.svc.tick();
    expect(reserved(u2)?.adoptedEpoch).toBe(8);
  });

  it('setting off: an adopted marker and a waiting marker both abandon with lease-changed:disabled', async () => {
    const { c } = await dispatched();
    const c2 = await restarted(c);
    await c2.svc.tick();
    expect(reserved(c2)?.adoptedEpoch).toBe(8);
    c2.setEnabled(false);
    await c2.svc.tick();
    expect(reserved(c2)).toBeUndefined();
    expect(c2.audits('peer-attempt-abandoned').at(-1)).toMatchObject({ reason: 'lease-changed:disabled' });

    const w = await dispatched();
    const w2 = await restarted(w.c, { holder: null });
    await w2.svc.tick();
    expect(reserved(w2)).toBeTruthy(); // waiting
    w2.setEnabled('true'); // anything but a real `true` is off
    await w2.svc.tick();
    expect(reserved(w2)).toBeUndefined();
    expect(w2.audits('peer-attempt-abandoned').at(-1)).toMatchObject({ reason: 'lease-changed:disabled' });
    expect(w2.peer.cancels()).toHaveLength(1);
  });

  it('a waiting attempt still blocks dispatch to its peer and does not hold restarts', async () => {
    const { c } = await dispatched();
    const c2 = await restarted(c, { holder: null });
    await c2.svc.request(3);
    await c2.svc.tick();
    await c2.runTimers();
    expect(reserved(c2)).toBeTruthy();
    expect(c2.peer.runs()).toHaveLength(0);
    expect(c2.svc.restartHolds(4 * 3_600_000).filter((h) => h.name.startsWith('local-verify:peer-'))).toEqual([]);
  });

  it('a malformed sentDuringPause on disk is dropped alone; the marker and its attempt survive', async () => {
    const { c, req } = await dispatched();
    c.svc.shutdown();
    const q = c.queueFile();
    (q.entries.find((x) => x.pr === 2)!.remote as Record<string, unknown>).sentDuringPause = 'NOT-AN-ID';
    fs.writeFileSync(path.join(c.stateDir, 'state', 'local-verify', 'queue.json'), JSON.stringify(q));
    const c2 = await restarted(c, { epoch: 7 });
    expect(reserved(c2)).toMatchObject({ attemptId: req.attemptId });
    expect(reserved(c2)?.sentDuringPause).toBeUndefined();
  });

  it('a malformed deadlineScale or doneObservedAt on disk is dropped alone; the marker and its attempt survive (CMT-2085)', async () => {
    const { c, req } = await dispatched();
    c.svc.shutdown();
    const q = c.queueFile();
    Object.assign(q.entries.find((x) => x.pr === 2)!.remote as Record<string, unknown>, { deadlineScale: 7, doneObservedAt: 'late' });
    fs.writeFileSync(path.join(c.stateDir, 'state', 'local-verify', 'queue.json'), JSON.stringify(q));
    const c2 = await restarted(c, { epoch: 7 });
    expect(reserved(c2)).toMatchObject({ attemptId: req.attemptId });
    expect(reserved(c2)?.deadlineScale).toBeUndefined();
    expect(reserved(c2)?.doneObservedAt).toBeUndefined();
  });
});

// ── E on the service ─────────────────────────────────────────────────

describe('E: at the review point the coordinator judges the peer\'s progress', () => {
  const running = (c: { clock: Clock }, lastAgoMs: number, over: Partial<PeerProgress> = {}): PeerResult => ({
    state: 'running', progress: { finishedFiles: 30, lastFinishedAt: c.clock.t - lastAgoMs, running: [{ file: 'tests/integration/x.test.ts', seconds: 60, lane: 'integration', recordedMs: 5 * MIN }], slowdown: 1, ...over },
  });

  it('setting off: the run bound ends it whatever the progress (today)', async () => {
    const { c } = await dispatched({ enabled: false });
    c.advance(PEER_LIMITS.maxRunMs + 1);
    c.peer.setResult(() => running(c, MIN));
    await c.svc.tick();
    expect(reserved(c)).toBeUndefined();
    expect(c.audits('peer-attempt-judged')).toEqual([]);
  });

  it('progressing keeps it; stalled ends it; each judgment is audited', async () => {
    const { c } = await dispatched();
    c.advance(PEER_LIMITS.maxRunMs + 1);
    c.peer.setResult(() => running(c, MIN));
    await c.svc.tick();
    expect(reserved(c)).toBeTruthy();
    expect(c.audits('peer-attempt-judged').at(-1)).toMatchObject({ side: 'coordinator', verdict: 'progressing', finishedFiles: 30, lastFinishedAgoMs: MIN, stallMs: 10 * MIN });
    c.advance(PEER_LIMITS.pollMs);
    c.peer.setResult(() => running(c, 11 * MIN));
    await c.svc.tick();
    expect(reserved(c)).toBeUndefined();
    expect(c.audits('peer-attempt-judged').at(-1)).toMatchObject({ verdict: 'stalled' });
    expect(c.audits('peer-attempt-abandoned').at(-1)).toMatchObject({ reason: 'run-bound' });
  });

  it('unknown (no progress reported) ends it; the backstop ends a progressing one', async () => {
    const u = await dispatched();
    u.c.advance(PEER_LIMITS.maxRunMs + 1);
    u.c.peer.setResult(() => ({ state: 'running' }));
    await u.c.svc.tick();
    expect(reserved(u.c)).toBeUndefined();
    expect(u.c.audits('peer-attempt-judged').at(-1)).toMatchObject({ verdict: 'unknown' });

    const b = await dispatched();
    b.c.advance(PEER_LIMITS.backstopMs);
    b.c.peer.setResult(() => running(b.c, MIN));
    await b.c.svc.tick();
    expect(reserved(b.c)).toBeUndefined();
    expect(b.c.audits('peer-attempt-judged').at(-1)).toMatchObject({ verdict: 'backstop' });
  });
});

describe('E: the peer judges its own attempt on its own progress files', () => {
  async function peerRunning(o: { enabled?: boolean; start?: boolean; req?: Partial<PeerRunRequest> } = {}) {
    const agentHome = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvpwtr-home-')));
    dirs.push(agentHome);
    const h = harness({ peerOnly: true, machineId: 'peer1', agentHome });
    h.svc.setPeerWiring({ peerRoleEnabled: () => true, lease: { holdsLease: () => false, leaseEpoch: () => 7, holderMachineId: () => 'coord' } });
    h.svc.setPeerWorksThroughRestart(() => o.enabled ?? true);
    expect(await h.svc.peerRun(runReq(o.req), { holdsLease: false, holderMachineId: 'coord' })).toEqual({ ok: true, attemptId: ATT });
    // The run child is gone while the attempt still reads as running (its exit not handled yet).
    if (o.start === false) (h.svc as unknown as { inFlight: unknown }).inFlight = null;
    const p = verifyPaths(agentHome, sha('a'));
    fs.mkdirSync(p.reportsDir, { recursive: true });
    fs.writeFileSync(p.durationsPath, JSON.stringify({ 'tests/integration/x.test.ts': 5 * MIN }));
    const write = (finishedFiles: number, running: Array<{ file: string; startedAt: number }>, key = 'integration-1') => fs.writeFileSync(path.join(p.reportsDir, `${key}.progress.json`),
      JSON.stringify({ v: 1, writtenAt: h.clock.t, finishedFiles, running: running.map((r) => ({ ...r, file: path.join(p.runDir, r.file) })) }));
    return { h, write };
  }

  it('progressing past the review point keeps it, and the running answer carries the progress', async () => {
    const { h, write } = await peerRunning();
    write(0, [{ file: 'tests/integration/x.test.ts', startedAt: h.clock.t }]);
    for (let i = 1; i <= 62; i++) {
      h.advance(MIN);
      write(i, [{ file: 'tests/integration/x.test.ts', startedAt: h.clock.t - 30_000 }]);
      await h.svc.tick();
    }
    expect(h.svc.peerResult(ATT)).toMatchObject({ state: 'running', progress: { finishedFiles: 62, running: [{ file: 'tests/integration/x.test.ts', lane: 'integration', recordedMs: 5 * MIN }] } });
    expect(h.audits('peer-attempt-judged').at(-1)).toMatchObject({ side: 'peer', verdict: 'progressing' });
    expect(h.audits('peer-attempt-self-cancelled')).toEqual([]);
  });

  it('a first part with no recorded durations is judged on its lane (not unknown) past the review point', async () => {
    // docs/specs/local-verify-likely-failing-first.md: a lane's first part writes `<lane>-first.progress.json`.
    const { h, write } = await peerRunning();
    write(0, [{ file: 'tests/e2e/new.test.ts', startedAt: h.clock.t }], 'e2e-first');
    for (let i = 1; i <= 62; i++) {
      h.advance(MIN);
      write(i, [{ file: 'tests/e2e/new.test.ts', startedAt: h.clock.t - 30_000 }], 'e2e-first');
      await h.svc.tick();
    }
    expect(h.svc.peerResult(ATT)).toMatchObject({ state: 'running', progress: { finishedFiles: 62, running: [{ file: 'tests/e2e/new.test.ts', lane: 'e2e', recordedMs: null }] } });
    expect(h.audits('peer-attempt-judged').at(-1)).toMatchObject({ side: 'peer', verdict: 'progressing' });
    expect(h.audits('peer-attempt-self-cancelled')).toEqual([]);
  });

  it('a scaled run is ended by this machine at its 120-minute bound even while progressing, with no progress judgement (CMT-2085 D1)', async () => {
    const { h, write } = await peerRunning({ req: { deadlineScale: 2 } });
    write(0, [{ file: 'tests/integration/x.test.ts', startedAt: h.clock.t }]);
    for (let i = 1; i <= 121; i++) {
      h.advance(MIN);
      write(i, [{ file: 'tests/integration/x.test.ts', startedAt: h.clock.t - 30_000 }]);
      await h.svc.tick();
      if (i === 120) expect(h.svc.peerResult(ATT)).toMatchObject({ state: 'running' });
    }
    expect(h.audits('peer-attempt-self-cancelled').at(-1)).toMatchObject({ attemptId: ATT, reason: 'run-bound' });
    expect(h.audits('peer-attempt-judged')).toEqual([]);
    expect(h.svc.peerResult(ATT)).toEqual({ state: 'unknown' });
  });

  it('stalled past the review point ends it', async () => {
    const { h, write } = await peerRunning();
    write(5, [{ file: 'tests/integration/x.test.ts', startedAt: h.clock.t }]);
    await h.svc.tick();
    h.advance(PEER_LIMITS.maxRunMs + 1);
    await h.svc.tick();
    expect(h.audits('peer-attempt-judged').at(-1)).toMatchObject({ verdict: 'stalled' });
    expect(h.svc.peerResult(ATT)).toEqual({ state: 'unknown' });
  });

  it('a run child that is gone ends it (unknown); the backstop ends even a progressing one; setting off ends it at the bound', async () => {
    const gone = await peerRunning({ start: false });
    gone.h.advance(PEER_LIMITS.maxRunMs + 1);
    await gone.h.svc.tick();
    expect(gone.h.audits('peer-attempt-judged').at(-1)).toMatchObject({ verdict: 'unknown', childGone: true });
    expect(gone.h.svc.peerResult(ATT)).toEqual({ state: 'unknown' });

    const b = await peerRunning();
    b.write(0, [{ file: 'tests/integration/x.test.ts', startedAt: b.h.clock.t }]);
    await b.h.svc.tick();
    b.h.advance(PEER_LIMITS.backstopMs);
    b.write(99, [{ file: 'tests/integration/x.test.ts', startedAt: b.h.clock.t }]);
    await b.h.svc.tick();
    expect(b.h.audits('peer-attempt-judged').at(-1)).toMatchObject({ verdict: 'backstop' });
    expect(b.h.svc.peerResult(ATT)).toEqual({ state: 'unknown' });

    const off = await peerRunning({ enabled: false });
    off.h.advance(PEER_LIMITS.maxRunMs + 1);
    await off.h.svc.tick();
    expect(off.h.audits('peer-attempt-judged')).toEqual([]);
    expect(off.h.svc.peerResult(ATT)).toEqual({ state: 'unknown' });
  });
});

// ── with the operator's queue controls (docs/specs/local-verify-queue-controls.md) ──
describe('with queue controls: hold and front on the pause path, and a hold on an adopted attempt', () => {
  const BY = 'echo-increasing-throughput';

  /** Paused for a restart with PR 1 running here and PRs 2 and 3 queued; nothing handed to the peer yet. */
  async function pausedWithTwoQueued() {
    const c = coordinator();
    c.svc.setQueueControlsEnabled(() => true);
    await c.svc.request(1); // runs here: the pause waits on it
    c.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: c.clock.t, otherBlockers: false }));
    await c.svc.tick();
    await c.svc.request(2);
    await c.svc.request(3);
    return c;
  }

  it('without a control the older change goes to the peer during the pause (the baseline the next two differ from)', async () => {
    const c = await pausedWithTwoQueued();
    await c.runTimers();
    expect(c.peer.runs().map((r) => r.pr)).toEqual([2]);
  });

  it('a held change is not handed to the peer during the pause; the next one is, stamped', async () => {
    const c = await pausedWithTwoQueued();
    expect(await c.svc.operatorHold({ pr: 2, by: BY, reason: 'not yet' })).toMatchObject({ ok: true, held: true, running: false, removed: 'queue' });
    await c.runTimers();
    expect(c.peer.runs().map((r) => r.pr)).toEqual([3]);
    expect(reserved(c, 3)?.sentDuringPause).toBe(c.svc.peersInfo().restartEpisode!.id);
    expect(c.svc.snapshot().queue.map((e) => e.pr)).not.toContain(2);
    expect(c.spawned).toHaveLength(1); // the local slot started nothing more
  });

  it('a fronted change is the one handed to the peer during the pause', async () => {
    const c = await pausedWithTwoQueued();
    expect(await c.svc.operatorFront({ pr: 3, by: BY, reason: 'unblocks others' })).toMatchObject({ ok: true });
    await c.runTimers();
    expect(c.peer.runs().map((r) => r.pr)).toEqual([3]);
    expect(reserved(c, 3)?.sentDuringPause).toBe(c.svc.peersInfo().restartEpisode!.id);
  });

  /** PR 2 on the peer, then held (it is running: left alone), then the coordinator restarts at the next epoch. */
  async function heldThenRestarted() {
    const { c, req } = await dispatched();
    c.svc.setQueueControlsEnabled(() => true);
    expect(await c.svc.operatorHold({ pr: 2, by: BY, reason: 'not yet' })).toMatchObject({ ok: true, held: true, running: true, where: 'peer', removed: null });
    c.svc.shutdown();
    const peer = fakePeer();
    for (const r of c.peer.runs()) peer.prime(r);
    const c2 = coordinator({ stateDir: c.stateDir, clock: c.clock, lease: leaseCtl({ epoch: 8 }), peer });
    c2.svc.setQueueControlsEnabled(() => true);
    await c2.svc.boot();
    return { c2, req };
  }

  it('a hold never touches the running attempt: it is adopted after the restart, not cancelled, and its result is imported', async () => {
    const { c2, req } = await heldThenRestarted();
    await c2.svc.tick();
    expect(c2.audits('peer-attempt-adopted')).toEqual([expect.objectContaining({ pr: 2, attemptId: req.attemptId, fromEpoch: 7, toEpoch: 8 })]);
    expect(reserved(c2)?.adoptedEpoch).toBe(8);
    expect(c2.peer.cancels()).toEqual([]);
    expect(c2.audits('operator-held-out')).toEqual([]);
    c2.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
    c2.advance(PEER_LIMITS.pollMs);
    await c2.svc.tick();
    expect(c2.svc.getRecord(2, sha('c'), 'main')).toMatchObject({ outcome: 'success', machineId: 'peer1' });
    expect(c2.svc.snapshot().operator?.held.map((x) => x.pr)).toEqual([2]); // the hold stands; nothing is queued for it
    expect(c2.svc.snapshot().queue.map((e) => e.pr)).not.toContain(2);
  });

  it('an adopted attempt of a held change that comes back without a result goes to held, not back to the queue', async () => {
    const { c2 } = await heldThenRestarted();
    await c2.svc.tick();
    expect(reserved(c2)?.adoptedEpoch).toBe(8);
    c2.peer.setResult(() => ({ state: 'unknown' })); // the peer no longer knows the attempt
    c2.advance(3 * MIN);
    await c2.svc.tick();
    c2.advance(MIN);
    await c2.svc.tick();
    await c2.runTimers();
    expect(c2.audits('peer-attempt-abandoned')).toHaveLength(1);
    expect(reserved(c2)).toBeUndefined();
    expect(c2.svc.snapshot().queue.map((e) => e.pr)).not.toContain(2);
    expect(c2.audits('operator-held-out')).toEqual([expect.objectContaining({ pr: 2, from: 'queue', why: 'found-queued' })]);
    expect(c2.peer.runs()).toHaveLength(0); // not offered to the peer again
    expect(c2.audits('operator-held-started')).toEqual([]);
    expect(c2.svc.snapshot().operator?.held.map((x) => x.pr)).toEqual([2]);
  });
});

// ── an accepted ordinary PR on a peer that went away ───────────────────

describe('ordinary-peer-silent: an accepted PR on a silent peer is taken back only in confirmed travel fallback', () => {
  const FALLBACK = { enabled: true, preferredPeerMachineId: 'peer1', reserveOrdinaryForPreferredPeer: false };
  /** Poll once a minute, n times. */
  const minutes = async (c: { advance: (ms: number) => void; svc: LocalVerifyService }, n: number) => {
    for (let i = 0; i < n; i++) { c.advance(MIN); await c.svc.tick(); }
  };
  const takenBack = (c: { audits: (e?: string) => Array<Record<string, unknown>> }) =>
    c.audits('peer-attempt-abandoned').filter((r) => r.reason === 'ordinary-peer-silent');

  it('fallback confirmed: kept through 9 minutes of failed polls; taken back at 10: attempts spent and saved, not cancelled there, never re-sent while it is silent', async () => {
    const { c, req } = await dispatched();
    c.svc.setRoutineMainDispatch(() => FALLBACK);
    c.peer.setResult(() => null);
    await minutes(c, 10);
    expect(reserved(c)).toBeTruthy();
    await minutes(c, 1);
    expect(reserved(c)).toBeUndefined();
    expect(c.audits('peer-attempt-abandoned').at(-1)).toMatchObject({ pr: 2, attemptId: req.attemptId, reason: 'ordinary-peer-silent' });
    expect(c.peer.cancels()).toEqual([]); // it may only have lost its network: its run goes on
    const saved = c.queueFile().entries.find((e) => e.pr === 2)!;
    expect(saved.remote).toBeUndefined();
    expect(saved.remoteAttempts).toBe(PEER_LIMITS.maxAttemptsPerEntry);
    await minutes(c, 1);
    await c.runTimers();
    expect(c.peer.runs()).toHaveLength(1);
  });

  it('not confirmed: reservation true, the key missing, no policy, policy off, or another preferred peer never retires, breaker open or not', async () => {
    const settings: unknown[] = [
      { ...FALLBACK, reserveOrdinaryForPreferredPeer: true },
      { enabled: true, preferredPeerMachineId: 'peer1' },
      null,
      { ...FALLBACK, enabled: false },
      { ...FALLBACK, preferredPeerMachineId: 'peer9' },
      { ...FALLBACK, reserveOrdinaryForPreferredPeer: 'false' },
    ];
    for (const setting of settings) {
      const { c } = await dispatched();
      c.svc.setRoutineMainDispatch(() => setting);
      c.peer.setResult(() => null);
      await minutes(c, 20);
      expect(takenBack(c)).toEqual([]);
    }
  });

  it('a peer that keeps answering is kept (no change for a healthy peer)', async () => {
    const { c } = await dispatched();
    c.svc.setRoutineMainDispatch(() => FALLBACK);
    c.peer.setResult(() => ({ state: 'running' }));
    await minutes(c, 30);
    expect(reserved(c)).toBeTruthy();
    expect(takenBack(c)).toEqual([]);
  });

  it('one answer in the run starts the count again', async () => {
    const { c } = await dispatched();
    c.svc.setRoutineMainDispatch(() => FALLBACK);
    c.peer.setResult(() => null);
    await minutes(c, 8);
    c.peer.setResult(() => ({ state: 'running' }));
    await minutes(c, 1);
    c.peer.setResult(() => null);
    await minutes(c, 10);
    expect(takenBack(c)).toEqual([]);
    await minutes(c, 1);
    expect(takenBack(c)).toHaveLength(1);
  });

  it('two failed polls across a long poll gap are not ten continuous minutes: the gap starts the run again', async () => {
    const { c } = await dispatched();
    c.svc.setRoutineMainDispatch(() => FALLBACK);
    c.peer.setResult(() => null);
    await minutes(c, 1);
    c.advance(12 * MIN); // this machine did not poll for 12 minutes
    await c.svc.tick();
    expect(takenBack(c)).toEqual([]);
    await minutes(c, 9);
    expect(takenBack(c)).toEqual([]);
    await minutes(c, 1);
    expect(takenBack(c)).toHaveLength(1);
  });

  it('the fallback transition: silent under reservation is kept; once the reservation is turned off explicitly it is taken back', async () => {
    const { c } = await dispatched();
    let setting: unknown = { ...FALLBACK, reserveOrdinaryForPreferredPeer: true };
    c.svc.setRoutineMainDispatch(() => setting);
    c.peer.setResult(() => null);
    await minutes(c, 15);
    expect(reserved(c)).toBeTruthy();
    expect(takenBack(c)).toEqual([]);
    setting = FALLBACK;
    await minutes(c, 1);
    expect(reserved(c)).toBeUndefined();
    expect(takenBack(c)).toHaveLength(1);
  });

  it('a lease change during the poll retires nothing: another holder, or the same holder at a new epoch', async () => {
    for (const next of [{ epoch: 9, holder: 'other' }, { epoch: 8, holder: 'coord' }]) {
      const { c } = await dispatched();
      c.svc.setRoutineMainDispatch(() => FALLBACK);
      c.peer.setResult(() => null);
      await minutes(c, 10);
      c.peer.setResult(() => { c.lease.st.epoch = next.epoch; c.lease.st.holder = next.holder; return null; });
      await minutes(c, 1);
      expect(takenBack(c)).toEqual([]);
      expect(c.queueFile().entries.find((e) => e.pr === 2)!.remoteAttempts).not.toBe(PEER_LIMITS.maxAttemptsPerEntry);
    }
  });

  it('a failed save keeps the marker and attempts, sends no cancel and runs nothing here; after a restore the attempt is still the peer\'s and its late answer imports', async () => {
    const { c, req } = await dispatched();
    c.svc.setRoutineMainDispatch(() => FALLBACK);
    c.peer.setResult(() => null);
    await minutes(c, 10);
    const before = c.queueFile().entries.find((e) => e.pr === 2)!;
    const blocker = path.join(c.stateDir, 'state', 'local-verify', 'queue.json.tmp');
    fs.mkdirSync(blocker); // the next queue write fails
    const spawnedBefore = c.spawned.length;
    await minutes(c, 1);
    expect(c.audits('peer-take-back-unsaved')).toHaveLength(1);
    expect(takenBack(c)).toEqual([]);
    expect(reserved(c)).toMatchObject({ attemptId: req.attemptId, state: 'accepted' });
    expect(c.peer.cancels()).toEqual([]);
    await c.runTimers();
    expect(c.spawned.length).toBe(spawnedBefore);
    const disk = c.queueFile().entries.find((e) => e.pr === 2)!;
    expect(disk.remote).toMatchObject({ attemptId: req.attemptId });
    expect(disk.remoteAttempts).toBe(before.remoteAttempts);
    // Reboot with the write still lost: the committed queue holds the unretired attempt.
    SafeFsExecutor.safeRmSync(blocker, { recursive: true, force: true, operation: 'peerWorksThroughRestart.test.ts' });
    const r = await restarted(c, { epoch: 7 });
    r.svc.setRoutineMainDispatch(() => FALLBACK);
    expect(reserved(r)).toMatchObject({ attemptId: req.attemptId });
    r.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
    await minutes(r, 1);
    expect(r.audits('peer-imported').at(-1)).toMatchObject({ pr: 2, attemptId: req.attemptId });
    expect(takenBack(r)).toEqual([]);
  });

  it('after a saved take-back and a reboot, a late signed success is never polled or imported, and the PR is never sent to a peer again', async () => {
    const { c, req } = await dispatched();
    c.svc.setRoutineMainDispatch(() => FALLBACK);
    c.peer.setResult(() => null);
    await minutes(c, 11);
    expect(takenBack(c)).toHaveLength(1);
    expect(c.queueFile().entries.find((e) => e.pr === 2)!.remoteAttempts).toBe(PEER_LIMITS.maxAttemptsPerEntry);
    const r = await restarted(c, { epoch: 7 });
    r.svc.setRoutineMainDispatch(() => FALLBACK);
    expect(reserved(r)).toBeUndefined();
    r.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
    await minutes(r, 2);
    await r.runTimers();
    expect(r.peer.calls.filter((k) => k.kind === 'result' && k.arg === req.attemptId)).toEqual([]);
    expect(r.audits('peer-imported')).toEqual([]);
    expect(r.peer.runs()).toEqual([]);
    expect(r.queueFile().entries.find((e) => e.pr === 2)!.remoteAttempts).toBe(PEER_LIMITS.maxAttemptsPerEntry);
  });

  it('a restart starts the run again: silence before it never counts', async () => {
    const { c } = await dispatched();
    c.svc.setRoutineMainDispatch(() => FALLBACK);
    c.peer.setResult(() => null);
    await minutes(c, 9);
    const r = await restarted(c, { epoch: 7 });
    r.svc.setRoutineMainDispatch(() => FALLBACK);
    r.peer.setResult(() => null);
    await minutes(r, 10);
    expect(takenBack(r)).toEqual([]);
    await minutes(r, 1);
    expect(takenBack(r)).toHaveLength(1);
  });

  it('a finished answer whose open check cannot be read still ends the silence run, so it is never taken back as silent', async () => {
    const { c, req } = await dispatched();
    c.svc.setRoutineMainDispatch(() => FALLBACK);
    c.peer.setResult(() => null);
    await minutes(c, 9);
    c.seams.isPrOpen = async () => { throw new Error('github unreadable'); };
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
    await minutes(c, 1);
    c.peer.setResult(() => null);
    await minutes(c, 2);
    expect(takenBack(c)).toEqual([]);
    expect(reserved(c)).toMatchObject({ attemptId: req.attemptId });
  });

  it('a queue that cannot be written never holds the PR past the run bound: the existing rule still ends the attempt', async () => {
    const { c } = await dispatched();
    c.svc.setRoutineMainDispatch(() => FALLBACK);
    c.peer.setResult(() => null);
    await minutes(c, 10);
    const blocker = path.join(c.stateDir, 'state', 'local-verify', 'queue.json.tmp');
    fs.mkdirSync(blocker); // every queue write from here fails
    await minutes(c, 52); // 62 minutes after dispatch: past the 60-minute run bound (no progress reported)
    expect(takenBack(c)).toEqual([]);
    expect(c.audits('peer-take-back-unsaved')).toHaveLength(1); // once per silence run, across every failed retry
    expect(c.audits('peer-attempt-abandoned').map((r) => r.reason)).toContain('unreachable-past-run-bound');
    expect(reserved(c)).toBeUndefined();
    SafeFsExecutor.safeRmSync(blocker, { recursive: true, force: true, operation: 'peerWorksThroughRestart.test.ts' });
  });
});

// docs/specs/local-verify-ordinary-peer-silent-takeback.md, amendment of 1 January 2027
describe('a run that was taken back from a silent peer still counts when the peer comes back with it', () => {
  const MAIN = sha('b');
  type Inner = { mainObs: { head: string | null } };
  const minutes = async (c: { advance: (ms: number) => void; svc: LocalVerifyService; flush: () => Promise<void> }, n: number) => {
    for (let i = 0; i < n; i++) { c.advance(MIN); await c.svc.tick(); await c.flush(); }
  };
  const verdicts = (c: { audits: (e?: string) => Array<Record<string, unknown>> }) =>
    c.audits('record').filter((r) => r.pr === 2).map((r) => [r.source, r.outcome]);
  const finishHere = async (c: Awaited<ReturnType<typeof dispatched>>['c'], i: number, rec: LocalVerifyRecord | null) => {
    const run = c.spawned[i];
    if (rec) { fs.mkdirSync(path.dirname(run.resultPath), { recursive: true }); fs.writeFileSync(run.resultPath, JSON.stringify({ kind: 'record', record: rec, overlaps: [] })); }
    run.resolve({ status: rec ? 0 : null, signal: rec ? null : 'SIGTERM' });
    await c.flush();
  };
  /** Change 2 was taken back from the silent peer. `repeating`: its repeat already runs on this machine. */
  async function silent(repeating: boolean) {
    const d = await dispatched();
    const { c } = d;
    (c.svc as unknown as Inner).mainObs.head = MAIN;
    c.svc.setRoutineMainDispatch(() => ({ enabled: true, preferredPeerMachineId: 'peer1', reserveOrdinaryForPreferredPeer: false }));
    c.peer.setResult(() => null);
    await minutes(c, 11);
    expect(reserved(c)).toBeUndefined();
    if (repeating) {
      await finishHere(c, 0, record({ pr: 1, machineId: 'coord', attempt: undefined }));
      await c.runTimers();
      await minutes(c, 1);
      expect(c.svc.snapshot().inFlight).toMatchObject({ pr: 2 });
    }
    return d;
  }

  it.each(['success', 'failure'] as const)('back with a finished %s while the change waits: that verdict counts and nothing is repeated here', async (outcome) => {
    const { c, req } = await silent(false);
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req, { outcome }) }));
    await minutes(c, 2);
    expect(c.audits('peer-attempt-resumed')).toEqual([expect.objectContaining({ pr: 2, attemptId: req.attemptId, state: 'done', repeatStopped: false })]);
    expect(verdicts(c)).toEqual([['peer', outcome]]);
    expect(c.spawned).toHaveLength(1);
    expect(c.peer.runs()).toHaveLength(1);
  });

  it('back and still testing while the change waits: it keeps the change until its result', async () => {
    const { c, req } = await silent(false);
    c.peer.setResult(() => ({ state: 'running' }));
    await minutes(c, 1);
    expect(reserved(c)).toMatchObject({ attemptId: req.attemptId });
    expect(verdicts(c)).toEqual([]);
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
    await minutes(c, 1);
    expect(verdicts(c)).toEqual([['peer', 'success']]);
  });

  it.each(['success', 'failure'] as const)('back with a finished %s while the repeat runs: the repeat stops and only the peer verdict is recorded', async (outcome) => {
    const { c, req } = await silent(true);
    c.peer.setResult(() => ({ state: 'running' }));
    await minutes(c, 1);
    expect(c.audits('cancel')).toEqual([]); // still testing there: both go on
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req, { outcome }) }));
    await minutes(c, 1);
    expect(c.audits('cancel')).toEqual([expect.objectContaining({ pr: 2, reason: 'late-peer-result' })]);
    expect(c.queueFile().entries.filter((e) => e.pr === 2)).toEqual([expect.objectContaining({ remote: expect.objectContaining({ attemptId: req.attemptId }) })]);
    await finishHere(c, 1, null);
    await minutes(c, 2);
    expect(verdicts(c)).toEqual([['peer', outcome]]);
    expect(c.spawned).toHaveLength(2);
  });

  it('both end in the same moment: the result already on this machine counts, the other is not recorded', async () => {
    const { c, req } = await silent(true);
    const own = record({ pr: 2, headSha: sha('c'), machineId: 'coord', attempt: undefined });
    fs.mkdirSync(path.dirname(c.spawned[1].resultPath), { recursive: true });
    fs.writeFileSync(c.spawned[1].resultPath, JSON.stringify({ kind: 'record', record: own, overlaps: [] }));
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req, { outcome: 'failure' }) }));
    await minutes(c, 1);
    expect(c.audits('cancel')).toEqual([]);
    await finishHere(c, 1, own);
    await minutes(c, 2);
    expect(verdicts(c)).toEqual([['run', 'success']]);
  });

  it.each([['a release alone', true], ['another change', false]])('main moved by %s meanwhile: the late result counts = %s', async (_name, counts) => {
    const { c, req } = await silent(true);
    const next = sha('7');
    c.seams.changedPaths = async () => ['src/own.ts'];
    c.seams.commitInfo = async (head) => (head === next
      ? { tree: head, parents: [MAIN], ...(counts ? { subject: 'chore: release v1.2.3 [skip ci]', files: [{ filename: 'package-lock.json' }], releaseDelta: '4'.repeat(64) } : { subject: 'fix: a landing (#2)', files: [] }) }
      : { tree: head, parents: [], subject: 'parent', files: [] }) as never;
    (c.svc as unknown as Inner).mainObs.head = next;
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
    await minutes(c, 1);
    expect(c.audits('cancel')).toHaveLength(counts ? 1 : 0);
    expect(c.audits('peer-late-result-dropped').map((r) => r.reason)).toEqual(counts ? [] : ['main-moved']);
  });

  it('a late result that fails a check of an ordinary one is not used and the repeat goes on', async () => {
    const { c, req } = await silent(true);
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req, { headSha: sha('e') }) }));
    await minutes(c, 2);
    expect(c.audits('peer-late-result-dropped')).toEqual([expect.objectContaining({ pr: 2, reason: 'refused' })]);
    expect(c.audits('cancel')).toEqual([]);
    expect(verdicts(c)).toEqual([]);
  });

  it('back with nothing: the change may go to that peer again instead of only running here', async () => {
    const { c } = await silent(false);
    c.peer.setResult(() => ({ state: 'unknown' }));
    await minutes(c, 1);
    expect(c.audits('peer-late-result-dropped')).toEqual([expect.objectContaining({ pr: 2, reason: 'unknown-there' })]);
    // The preferred machine is back in service, and the other change here ends: this one is its again, not a run here.
    c.svc.setRoutineMainDispatch(() => ({ enabled: true, preferredPeerMachineId: 'peer1', reserveOrdinaryForPreferredPeer: true }));
    c.peer.setResult(() => ({ state: 'running' }));
    await finishHere(c, 0, record({ pr: 1, machineId: 'coord', attempt: undefined }));
    for (let i = 0; i < 2; i++) { await c.runTimers(); await minutes(c, 1); }
    expect(c.peer.runs().map((r) => r.pr), JSON.stringify(c.audits().slice(-12))).toEqual([2, 2]);
    expect(c.spawned).toHaveLength(1);
  });

  it('a pair that forms while the last silent poll is out keeps its reservation: never asked for as taken back, never cancelled', async () => {
    const { c, req } = await dispatched();
    (c.svc as unknown as Inner).mainObs.head = MAIN;
    const inner = c.svc as unknown as { pairs: Record<'forAttempt' | 'uncertain' | 'event', (...a: never[]) => unknown>; trainLeaseMatches: () => boolean };
    const row = { plan: {}, parent: { attemptId: req.attemptId, dispatched: { pr: 2 } }, child: { attemptId: 'the-child', dispatched: { pr: 9 } } };
    let paired = false;
    vi.spyOn(inner.pairs, 'forAttempt').mockImplementation(((id: string) => (paired && id === req.attemptId ? row : undefined)) as never);
    vi.spyOn(inner.pairs, 'uncertain').mockImplementation(((pr: number) => pr === 2) as never);
    vi.spyOn(inner.pairs, 'event').mockImplementation((() => undefined) as never);
    vi.spyOn(inner, 'trainLeaseMatches').mockReturnValue(true);
    c.svc.setRoutineMainDispatch(() => ({ enabled: true, preferredPeerMachineId: 'peer1', reserveOrdinaryForPreferredPeer: false }));
    let silentSince = 0;
    c.peer.setResult(() => {
      silentSince ||= c.clock.t;
      paired = c.clock.t - silentSince >= 10 * MIN; // this poll completes the ten minutes, and the pair forms before its answer
      return null;
    });
    await minutes(c, 12);
    expect(c.audits('pair-credit-unresolved'), JSON.stringify(c.audits().slice(-8))).toEqual([expect.objectContaining({ reason: 'ordinary-peer-silent' })]);
    c.peer.setResult(() => ({ state: 'running' }));
    await minutes(c, 3);
    expect(c.peer.cancels()).toEqual([]);
    expect(reserved(c)).toMatchObject({ attemptId: req.attemptId });
    expect(c.audits('peer-late-result-dropped')).toEqual([]);
  });
});
