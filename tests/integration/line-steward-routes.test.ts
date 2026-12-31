/**
 * Tier-2 integration — the Line Steward routes through the REAL routes pipeline (createRoutes
 * behind the real authMiddleware, supertest), with the steward built by the production wiring
 * (`buildLineSteward`) over a real config.json and LiveConfig (spec
 * docs/specs/test-machine-version-self-heal.md A2, A5, Deliverables):
 *
 *  - the extended peer-status answers on a machine whose Local Verify service was not built;
 *  - a fence is a record bound to the config (peer.enabled=false + fenceSetHash in ONE write);
 *  - the lift matrix: bearer cannot lift `manual`, the dashboard PIN session can; a checkable
 *    fence lifts for anyone once its condition holds;
 *  - PATCH /config merges monitoring.localVerify DEEPLY (laneShards never wipes peer), routes a
 *    `peer.enabled` change through the fence records, and refuses a direct fenceSetHash write;
 *  - skew / out-of-line reads, ack authorization, apply-exact's loopback and target rules.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { buildLineSteward, lineStewardApplies, type LineStewardRuntime } from '../../src/localVerify/lineSteward/wiring.js';
import { installedVerifierDir } from '../../src/localVerify/verifierVersion.js';

const AUTH = 'line-steward-test-token';
const IN_A_DAY = () => new Date(Date.now() + 24 * 3_600_000).toISOString();
const OP_SESSION = 'op-session-ok';
let tmp: string;
let stateDir: string;
let live: LiveConfig;
let runtime: LineStewardRuntime;
let applied: Array<{ version: string; reason: string }>;
let lease: { holds: boolean; holder: string | null; epoch: number };
let sent: Array<{ session: string; subject: string }>;

function writeConfig(cfg: Record<string, unknown>): void {
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify(cfg, null, 2) + '\n');
}

function readConfig(): Record<string, any> {
  return JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf-8'));
}

function build(over: Partial<Parameters<typeof buildLineSteward>[0]> = {}): LineStewardRuntime {
  const cfg = readConfig();
  return buildLineSteward({
    stateDir, machineId: 'm_self', config: cfg, liveConfig: live,
    authToken: AUTH, agentId: 'echo',
    lease: { holdsLease: () => lease.holds, holderMachineId: () => lease.holder, leaseEpoch: () => lease.epoch },
    runningVersion: () => '1.3.2133', installedVersion: () => '1.3.2133',
    capacityOf: () => null,
    service: () => null,
    send: async (session, subject) => { sent.push({ session, subject }); return { phase: 'delivered' }; },
    attention: () => {}, audit: () => {},
    meshSignedRead: null, poolMachines: () => ['m_self'],
    applyExact: async (version, opts) => { applied.push({ version, reason: opts.reason }); return { ok: true, previousVersion: '1.3.2133', newVersion: version, restartRequested: true }; },
    verifierDir: installedVerifierDir(),
    ...over,
  });
}

function app(rt: LineStewardRuntime | null): express.Express {
  const a = express();
  a.use(express.json());
  a.use(authMiddleware(AUTH));
  const ctx = {
    config: { projectName: 'echo', projectDir: tmp, stateDir, port: 0, authToken: AUTH },
    sessionManager: { listRunningSessions: () => [] }, state: { getJobState: () => null, getSession: () => null },
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null, updateChecker: null, autoUpdater: null,
    autoDispatcher: null, quotaTracker: null, publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null, triageNurse: null,
    topicMemory: null, startTime: new Date(),
    localVerify: null,
    lineSteward: rt ? rt.routeDeps : null,
    verifyDashboardOperatorSession: (token: string | undefined) => token === OP_SESSION,
  } as unknown as RouteContext;
  a.use('/', createRoutes(ctx));
  return a;
}

const auth = () => ({ Authorization: `Bearer ${AUTH}` });

beforeEach(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ls-routes-')));
  stateDir = path.join(tmp, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  writeConfig({ projectName: 'echo', developmentAgent: true, authToken: AUTH, monitoring: { localVerify: { enabled: true, peer: { enabled: true }, laneShards: { unitWorkers: 4 }, operatorSession: 'echo-chief-of-staff' } } });
  live = new LiveConfig(stateDir, { checkIntervalMs: 60_000 });
  applied = [];
  sent = [];
  lease = { holds: true, holder: 'm_self', epoch: 3 };
  runtime = build();
  await runtime.componentsReady;
});

afterEach(() => {
  runtime.stop();
  live.stop();
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/integration/line-steward-routes.test.ts' });
});

describe('peer half wiring (Part B)', () => {
  const updaterSeams = () => {
    const calls: Array<Record<string, unknown>> = [];
    let committed: ((v: string) => void) | null = null;
    return {
      calls,
      seams: {
        requestStewardRestart: async (version: string, opts: { reason: string; episodeId: string }) => { calls.push({ kind: 'restart', version, ...opts }); committed?.(version); return { requested: true, deferred: false }; },
        setRestartCommittedListener: (fn: ((v: string) => void) | null) => { committed = fn; },
        rollback: async () => { calls.push({ kind: 'rollback' }); return { ok: true }; },
      },
    };
  };

  it('without the updater seams there is no peer half; with them the lead itself stays in standby', async () => {
    expect(runtime.peer).toBeNull();
    runtime.stop();
    const u = updaterSeams();
    runtime = build({ updater: u.seams });
    await runtime.componentsReady;
    expect(runtime.peer).not.toBeNull();
    expect(await runtime.peer!.tick()).toEqual({ acted: false, waiting: 'standby' }); // m_self holds the lease
    const r = await request(app(runtime)).get('/local-verify/peer-status').set(auth()).expect(200);
    expect(r.body.steward).toMatchObject({ pending: null, lastWaiting: 'standby', paused: false });
  });

  it('a peer closes admission through the service seam, waits for the drain, installs the lead\'s exact version and lifts inside the committed restart', async () => {
    runtime.stop();
    const u = updaterSeams();
    const pauses: Array<boolean> = [];
    let holds: unknown[] = [{ name: 'local-verify:pr-1' }];
    let nowMs = Date.parse('2026-11-29T20:00:00Z');
    // The lead's block: a signed advert is what the wiring accepts; here the lead's components are this machine's
    // own with a newer version, carried through capacityOf as the pool registry does.
    const { buildVerifierAdvert } = await import('../../src/localVerify/lineSteward/verifierAdvert.js');
    const { loadMachineSigner } = await import('../../src/core/AppRecordSignatures.js');
    const { MachineIdentityManager } = await import('../../src/core/MachineIdentity.js');
    const { IdentityStore } = await import('../../src/core/IdentityStore.js');
    // The lead is a real identity on its own state dir, registered here as a paired peer; its signer is loaded
    // the way the wiring loads this machine's own.
    const leadHome = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ls-routes-lead-')));
    const leadStateDir = path.join(leadHome, '.instar');
    fs.mkdirSync(path.join(leadStateDir, 'state'), { recursive: true });
    const leadIdentity = await new MachineIdentityManager(leadStateDir).generateIdentity({ name: 'lead' });
    new IdentityStore({ stateDir }).apply({ identity: leadIdentity, scope: 'remote', actor: 'pairing-trust', path: 'pair' });
    const leadSigner = loadMachineSigner(leadStateDir)!;
    const m_lead = leadIdentity.machineId;
    lease = { holds: false, holder: m_lead, epoch: 3 };
    let beat = 0;
    let leadComponents: import('../../src/core/verifierAdvertShape.js').VerifierComponents | null = null;
    const leadBlock = () => leadComponents ? buildVerifierAdvert({ components: leadComponents, leaseEpoch: 3, bootId: 'b1', beatSeq: ++beat, issuedAt: new Date(nowMs).toISOString(), signer: leadSigner }) : null;
    let currentBlock: ReturnType<typeof leadBlock> = null;
    runtime = build({
      updater: u.seams, now: () => nowMs,
      runningVersion: () => '1.3.2133', installedVersion: () => '1.3.2133',
      capacityOf: (id) => (id === m_lead ? ({ coherenceAdvert: { verifier: currentBlock ?? undefined } } as unknown as import('../../src/core/types.js').MachineCapacity) : null),
      service: () => ({
        peersInfo: () => ({ configured: [] }),
        peerStatus: () => ({ enabled: true, inFlight: null, slotBusy: false }),
        drained: () => holds.length === 0,
        setStewardPause: (fn) => pauses.push(fn !== null),
      }),
      applyExact: async (version, opts) => { applied.push({ version, reason: opts.reason }); return { ok: true, previousVersion: '1.3.2133', newVersion: version, restartRequested: false }; },
    });
    const self = await runtime.componentsReady;
    leadComponents = { ...self!, instarVersion: '1.3.2140', verifierVersion: 'vh3:' + 'f'.repeat(32), verifierManifestHash: 'e'.repeat(64) };
    // Three agreeing beats, then the idle point: admission closed, but a run is in flight.
    for (let i = 0; i < 3; i++) { currentBlock = leadBlock(); await runtime.peer!.tick(); nowMs += 60_000; }
    expect(runtime.peer!.view().lastWaiting).toBe('draining');
    expect(pauses).toEqual([true]);
    expect(applied).toEqual([]);
    // Drained: the install runs with the steward's reason; the committed restart lifts (nothing to lift here) and the pending record is written.
    holds = [];
    currentBlock = leadBlock();
    const r = await runtime.peer!.tick();
    expect(r).toMatchObject({ acted: true, action: 'installed-restart-deferred' });
    expect(applied).toEqual([{ version: '1.3.2140', reason: 'line-steward' }]);
    const status = await request(app(runtime)).get('/local-verify/peer-status').set(auth()).expect(200);
    expect(status.body.steward.pending).toMatchObject({ targetVersion: '1.3.2140', previousVersion: '1.3.2133', committed: false, installless: false });
    expect(fs.existsSync(path.join(stateDir, 'state', 'local-verify', 'steward-pending.json'))).toBe(true);
    // The lead said 1.3.2140 a moment ago: ahead of it means above that, not only above what is installed here.
    const ahead = (version: string) => request(app(runtime)).post('/updates/apply-exact').set(auth()).send({ version, aheadOfLead: true });
    expect((await ahead('1.3.2139').expect(409)).body.leadRunningVersion).toBe('1.3.2140');
    await ahead('1.3.2141').expect(200);
    SafeFsExecutor.safeRmSync(leadHome, { recursive: true, force: true, operation: 'tests/integration/line-steward-routes.test.ts' });
  });
});

describe('gate', () => {
  it('applies on a development agent with a peer block, and not on a fleet agent without one', () => {
    expect(lineStewardApplies({ developmentAgent: true }, { peer: { enabled: true } }, false)).toBe(true);
    expect(lineStewardApplies({ developmentAgent: true }, {}, true)).toBe(true);
    expect(lineStewardApplies({ developmentAgent: true }, {}, false)).toBe(false);
    expect(lineStewardApplies({}, { peer: { enabled: true } }, true)).toBe(false);
    expect(lineStewardApplies({}, { peer: { enabled: true }, selfHeal: { enabled: true } }, true)).toBe(true);
    expect(lineStewardApplies({ developmentAgent: true }, { peer: { enabled: true }, selfHeal: { enabled: false } }, true)).toBe(false);
  });
});

describe('lead status diagnostics', () => {
  it('exposes only the refusal status when the peer body fails to stream', async () => {
    runtime.stop();
    live.set('monitoring.localVerify.peers', [{ machineId: 'm_denied', url: 'http://denied.invalid' }]);
    runtime = build({ fetchImpl: async () => new Response(new ReadableStream({
      start(controller) { controller.error(new Error('private-body')); },
    }), { status: 403 }) });
    await runtime.componentsReady;
    await runtime.steward.tick();
    const result = await request(app(runtime)).get('/local-verify/out-of-line').set(auth()).expect(200);
    expect(result.body.episodes.machines.m_denied.open.reasons).toEqual([{ code: 'auth-refused', httpStatus: 403 }]);
    expect(JSON.stringify(result.body)).not.toContain('private-body');
  });
});

describe('peer-status (extended)', () => {
  it('answers 200 with serviceBuilt:false, fences and the live components on a machine whose service was not built', async () => {
    const res = await request(app(runtime)).get('/local-verify/peer-status').set(auth()).expect(200);
    expect(res.body.serviceBuilt).toBe(false);
    expect(res.body.enabled).toBe(true);
    expect(res.body.fences).toEqual([]);
    expect(res.body.unknownFence).toBe(false);
    expect(res.body.verifier.instarVersion).toBe('1.3.2133');
    expect(res.body.verifier.verifierVersion).toMatch(/^vh3:[0-9a-f]{32}$/);
    expect(typeof res.body.bootedAt).toBe('string');
  });

  it('requires the bearer token and falls through to the service route (503 not configured) when the steward is off', async () => {
    await request(app(runtime)).get('/local-verify/peer-status').expect(401);
    const res = await request(app(null)).get('/local-verify/peer-status').set(auth()).expect(503);
    expect(res.body.error).toContain('not configured');
    await request(app(null)).post('/local-verify/peer/fence').set(auth()).send({ reasonCode: 'operator', clearsWhen: 'manual' }).expect(404);
    for (const view of ['skew', 'out-of-line']) {
      await request(app(null)).get(`/local-verify/${view}`).expect(401);
      expect((await request(app(null)).get(`/local-verify/${view}?scope=pool`).set(auth()).expect(503)).body.error).toBe('line-steward-off');
    }
  });
});

describe('fence records', () => {
  it('creating a fence writes peer.enabled=false and fenceSetHash in the config, then shows in peer-status', async () => {
    const a = app(runtime);
    const res = await request(a).post('/local-verify/peer/fence').set(auth()).send({ by: 'stewardship:two-window', reasonCode: 'maintenance-window', clearsWhen: `until:${IN_A_DAY()}`, note: 'M5 memory check' }).expect(201);
    expect(res.body.ok).toBe(true);
    const id = res.body.record.id as string;
    const cfg = readConfig();
    expect(cfg.monitoring.localVerify.peer.enabled).toBe(false);
    expect(cfg.monitoring.localVerify.peer.fenceSetHash).toMatch(/^[0-9a-f]{64}$/);
    expect(cfg.monitoring.localVerify.laneShards).toEqual({ unitWorkers: 4 }); // siblings untouched
    const st = await request(a).get('/local-verify/peer-status').set(auth()).expect(200);
    expect(st.body.enabled).toBe(false);
    expect(st.body.fences).toHaveLength(1);
    expect(st.body.fences[0]).toMatchObject({ id, by: 'stewardship:two-window', reasonCode: 'maintenance-window', note: 'M5 memory check' });
    expect(st.body.unknownFence).toBe(false);
    const again = await request(a).post('/local-verify/peer/fence').set(auth()).send({ by: 'stewardship:two-window', reasonCode: 'maintenance-window', clearsWhen: res.body.record.clearsWhen }).expect(200);
    expect(again.body.alreadyActive).toBe(true);
  });

  it('refuses a bad reason code, a past until:, and an until: beyond the horizon', async () => {
    const a = app(runtime);
    await request(a).post('/local-verify/peer/fence').set(auth()).send({ reasonCode: 'whatever', clearsWhen: 'manual' }).expect(400);
    const past = await request(a).post('/local-verify/peer/fence').set(auth()).send({ reasonCode: 'operator', clearsWhen: 'until:2020-01-01T00:00:00Z' }).expect(400);
    expect(past.body.reason).toBe('until-in-the-past');
    const far = await request(a).post('/local-verify/peer/fence').set(auth()).send({ reasonCode: 'operator', clearsWhen: 'until:2099-01-01T00:00:00Z', by: 'x' }).expect(400);
    expect(far.body.reason).toBe('until-beyond-30-days');
    const badBy = await request(a).post('/local-verify/peer/fence').set(auth()).send({ reasonCode: 'operator', clearsWhen: 'manual', by: 'has space' }).expect(400);
    expect(badBy.body.reason).toBe('bad-by');
    const defaulted = await request(a).post('/local-verify/peer/fence').set(auth()).send({ reasonCode: 'other', clearsWhen: 'manual' }).expect(201);
    expect(defaulted.body.record.by).toBe('bearer');
  });

  it('a bearer caller cannot lift a manual fence; the dashboard PIN session can, and the last lift re-enables the peer', async () => {
    const a = app(runtime);
    const made = await request(a).post('/local-verify/peer/fence').set(auth()).send({ reasonCode: 'operator', clearsWhen: 'manual', by: 'person' }).expect(201);
    const id = made.body.record.id as string;
    const denied = await request(a).post('/local-verify/peer/fence').set(auth()).send({ action: 'lift', id }).expect(403);
    expect(denied.body.reason).toBe('forbidden');
    expect(readConfig().monitoring.localVerify.peer.enabled).toBe(false);
    const ok = await request(a).post('/local-verify/peer/fence').set(auth()).set('X-Instar-Operator-Session', OP_SESSION).send({ action: 'lift', id }).expect(200);
    expect(ok.body).toMatchObject({ ok: true, lifted: id, peerEnabled: true, remainingActive: 0 });
    const cfg = readConfig();
    expect(cfg.monitoring.localVerify.peer.enabled).toBe(true);
    expect(cfg.monitoring.localVerify.peer.fenceSetHash).toBeUndefined();
    const st = await request(a).get('/local-verify/peer-status').set(auth()).expect(200);
    expect(typeof st.body.liftedAt).toBe('string');
    await request(a).post('/local-verify/peer/fence').set(auth()).send({ action: 'lift', id }).expect(404);
  });

  it('a checkable fence lifts for a bearer caller once its condition holds, and not before', async () => {
    const a = app(runtime);
    const soon = new Date(Date.now() + 1500).toISOString();
    const made = await request(a).post('/local-verify/peer/fence').set(auth()).send({ reasonCode: 'maintenance-window', clearsWhen: `until:${soon}`, by: 'stewardship' }).expect(201);
    const id = made.body.record.id as string;
    const early = await request(a).post('/local-verify/peer/fence').set(auth()).send({ action: 'lift', id }).expect(403);
    expect(early.body.reason).toBe('predicate-not-met');
    await new Promise((r) => setTimeout(r, 1600));
    await request(a).post('/local-verify/peer/fence').set(auth()).send({ action: 'lift', id }).expect(200);
    expect(readConfig().monitoring.localVerify.peer.enabled).toBe(true);
  });

  it('fingerprint-equals-lead holds on the lead itself (its own components are the lead\'s)', async () => {
    const a = app(runtime);
    const made = await request(a).post('/local-verify/peer/fence').set(auth()).send({ reasonCode: 'version-skew', clearsWhen: 'fingerprint-equals-lead', by: 'line-steward' }).expect(201);
    await request(a).post('/local-verify/peer/fence').set(auth()).send({ action: 'lift', id: made.body.record.id }).expect(200);
  });
});

describe('PATCH /config and the fence records', () => {
  it('a laneShards patch merges deeply and leaves peer.enabled and the hash intact', async () => {
    const a = app(runtime);
    await request(a).post('/local-verify/peer/fence').set(auth()).send({ reasonCode: 'operator', clearsWhen: 'manual', by: 'person' }).expect(201);
    const before = readConfig().monitoring.localVerify.peer;
    const res = await request(a).patch('/config').set(auth()).send({ monitoring: { localVerify: { laneShards: { unitWorkers: 2, integration: 1, e2e: 1 } } } }).expect(200);
    expect(res.body.patched).toEqual(['monitoring.localVerify']);
    const after = readConfig().monitoring.localVerify;
    expect(after.laneShards).toEqual({ unitWorkers: 2, integration: 1, e2e: 1 });
    expect(after.peer).toEqual(before);
    expect(after.enabled).toBe(true);
    expect(after.operatorSession).toBe('echo-chief-of-staff');
  });

  it('peer.enabled=false through PATCH mints a manual fence (by config-patch); fenceSetHash is never patchable', async () => {
    const a = app(runtime);
    await request(a).patch('/config').set(auth()).send({ monitoring: { localVerify: { peer: { fenceSetHash: 'abc' } } } }).expect(400);
    await request(a).patch('/config').set(auth()).send({ monitoring: { localVerify: { peer: { enabled: false } } } }).expect(200);
    const cfg = readConfig().monitoring.localVerify.peer;
    expect(cfg.enabled).toBe(false);
    expect(cfg.fenceSetHash).toMatch(/^[0-9a-f]{64}$/);
    const st = await request(a).get('/local-verify/peer-status').set(auth()).expect(200);
    expect(st.body.fences).toHaveLength(1);
    expect(st.body.fences[0]).toMatchObject({ by: 'config-patch', reasonCode: 'operator', clearsWhen: 'manual' });
  });

  it('peer.enabled=true from a plain bearer is refused while fences are active; the PIN session archives them', async () => {
    const a = app(runtime);
    await request(a).post('/local-verify/peer/fence').set(auth()).send({ reasonCode: 'operator', clearsWhen: 'manual', by: 'person' }).expect(201);
    const denied = await request(a).patch('/config').set(auth()).send({ monitoring: { localVerify: { peer: { enabled: true } } } }).expect(403);
    expect(denied.body.activeFences).toHaveLength(1);
    expect(readConfig().monitoring.localVerify.peer.enabled).toBe(false);
    await request(a).patch('/config').set(auth()).set('X-Instar-Operator-Session', OP_SESSION).send({ monitoring: { localVerify: { peer: { enabled: true } } } }).expect(200);
    const cfg = readConfig().monitoring.localVerify.peer;
    expect(cfg.enabled).toBe(true);
    expect(cfg.fenceSetHash).toBeUndefined();
    const st = await request(a).get('/local-verify/peer-status').set(auth()).expect(200);
    expect(st.body.fences).toEqual([]);
    expect(st.body.unknownFence).toBe(false);
  });

  it('a config bit with no record is reported unknown', async () => {
    const a = app(runtime);
    const cfg = readConfig(); cfg.monitoring.localVerify.peer = { enabled: false }; writeConfig(cfg); live.forceRefresh();
    const st = await request(a).get('/local-verify/peer-status').set(auth()).expect(200);
    expect(st.body.unknownFence).toBe(true);
    expect(st.body.enabled).toBe(false);
  });
});

describe('skew, out-of-line, ack, probe', () => {
  it('the lead\'s views answer 200 with its own files; ack needs a person or the alarm session', async () => {
    const a = app(runtime);
    const skew = await request(a).get('/local-verify/skew').set(auth()).expect(200);
    expect(skew.body.leadMachineId).toBe('m_self');
    expect(skew.body.leaseHolder).toBe('m_self'); // the dashboard picks the lead's file by this
    expect(skew.body.acks).toEqual({});
    expect(typeof skew.body.flappingWindowMs).toBe('number');
    expect(typeof skew.body.ackExpiryMs).toBe('number');
    expect(typeof skew.body.flappingEpisodes).toBe('number');
    expect(skew.body.skew.open).toEqual({});
    const ool = await request(a).get('/local-verify/out-of-line').set(auth()).expect(200);
    expect(ool.body.episodes.machines).toEqual({});
    await request(a).post('/local-verify/out-of-line/m_peer/ack').set(auth()).expect(403);
    const acked = await request(a).post('/local-verify/out-of-line/m_peer/ack').set(auth()).set('X-Instar-Operator-Session', OP_SESSION).expect(200);
    expect(acked.body).toMatchObject({ ok: true, ackedBy: 'person' });
    const after = await request(a).get('/local-verify/skew').set(auth()).expect(200);
    expect(after.body.acks.m_peer).toMatchObject({ by: 'person', expiresAt: acked.body.expiresAt }); // the card hides while the ack is in force
    await request(a).post('/local-verify/out-of-line/bad%20id/ack').set(auth()).set('X-Instar-Operator-Session', OP_SESSION).expect(400);
  });

  it('an attempt for an unknown machine is 404; a probe without a signer is 400', async () => {
    const a = app(runtime);
    await request(a).post('/local-verify/skew/m_nobody/attempt').set(auth()).send({ sig: { machineId: 'm_nobody', signerKeyHash: 'x', sig: 'y' } }).expect(404);
    const probe = await request(a).post('/local-verify/peer/probe').set(auth()).send({ nonce: '0'.repeat(32) });
    expect([200, 400]).toContain(probe.status); // a signer exists only when the state dir holds a machine identity
  });
});

describe('POST /updates/apply-exact', () => {
  it('on the lead installs any release version through the updater; refuses a bad version; refuses forwarded arrivals', async () => {
    const a = app(runtime);
    await request(a).post('/updates/apply-exact').set(auth()).send({ version: 'latest' }).expect(400);
    const ok = await request(a).post('/updates/apply-exact').set(auth()).send({ version: '1.3.2140', reason: 'job:0640' }).expect(200);
    expect(ok.body.ok).toBe(true);
    expect(applied).toEqual([{ version: '1.3.2140', reason: 'job:0640' }]);
    await request(a).post('/updates/apply-exact').set(auth()).set('X-Forwarded-For', '10.0.0.9').send({ version: '1.3.2140' }).expect(403);
  });

  it('on a peer the target must be the lead\'s advertised running version or the installed one', async () => {
    lease = { holds: false, holder: 'm_lead', epoch: 3 };
    const a = app(runtime);
    const refused = await request(a).post('/updates/apply-exact').set(auth()).send({ version: '1.3.2140' }).expect(409);
    expect(refused.body.reason).toBe('target-not-lead-version');
    await request(a).post('/updates/apply-exact').set(auth()).send({ version: '1.3.2133' }).expect(200); // the installed version
    expect(applied).toEqual([{ version: '1.3.2133', reason: 'apply-exact' }]);
  });

  it('on a peer, aheadOfLead takes a newer version while the lead is being updated, and never an older one', async () => {
    lease = { holds: false, holder: 'm_lead', epoch: 3 };
    const a = app(runtime);
    const post = (body: object) => request(a).post('/updates/apply-exact').set(auth()).send(body);
    await post({ version: '1.3.2140' }).expect(409);
    await post({ version: '1.3.2140', aheadOfLead: 'yes' }).expect(409);
    await post({ version: '1.3.999', aheadOfLead: true }).expect(409); // older than the installed 1.3.2133, though its digits sort higher
    await post({ version: '1.3.2140', aheadOfLead: true }).set('X-Forwarded-For', '10.0.0.9').expect(403);
    expect(applied).toEqual([]);
    await post({ version: '1.3.2140', reason: 'ST-1', aheadOfLead: true }).expect(200);
    expect(applied).toEqual([{ version: '1.3.2140', reason: 'ST-1' }]);
  });

  it('passes the landing on for a release that npm does not list yet, and says when its proof does not fit', async () => {
    const asked: Array<Record<string, unknown>> = [];
    const rt = build({ applyExact: async (version, opts) => { asked.push({ version, ...opts }); return asked.length === 1 ? { ok: true } : { ok: false, reason: 'released-package-invalid', detail: 'sum' }; } });
    try {
      const post = (sourceSha: unknown) => request(app(rt)).post('/updates/apply-exact').set(auth()).send({ version: '1.3.2140', sourceSha });
      await post('abc').expect(400);
      await post(42).expect(400);
      expect(asked).toEqual([]);
      await post('a'.repeat(40)).expect(200);
      expect(asked).toEqual([{ version: '1.3.2140', reason: 'apply-exact', sourceSha: 'a'.repeat(40) }]);
      expect((await post('a'.repeat(40)).expect(422)).body).toMatchObject({ ok: false, reason: 'released-package-invalid', detail: 'sum' });
    } finally { rt.stop(); }
  });

  it('answers 503 when no updater is wired', async () => {
    const rt = build({ applyExact: undefined });
    try {
      await request(app(rt)).post('/updates/apply-exact').set(auth()).send({ version: '1.3.2140' }).expect(503);
    } finally { rt.stop(); }
  });
});
