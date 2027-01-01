/**
 * Tier-3 E2E — the Line Steward is ALIVE through the production wiring, two instances over real
 * HTTP (spec docs/specs/test-machine-version-self-heal.md, Maturation plan test-agent-live cases
 * 2, 3, 4 and 6 on the lead side):
 *
 *  - a LEAD and a PEER are each built with `buildLineSteward` (the function server.ts calls),
 *    each behind the real routes pipeline on its own listening server;
 *  - the lead reads the peer's extended peer-status over HTTP, classifies it in line, then out
 *    of line when a fence is recorded on the peer (peer-disabled, with the fence's label quoted),
 *    then `unknown` when the peer's config bit is flipped with no record;
 *  - a machine out for more than 30 minutes raises exactly one alarm to the configured session
 *    (a stand-in sender), with the memory wording when memory is the reason;
 *  - a `fingerprint-equals-lead` fence on the peer lifts in one call once the peer's components
 *    match the lead's, and the lead sees it back in line and closes the episode after the hysteresis;
 *  - the lead's heartbeat carries a signed `verifier` block that clamps clean; a peer without a
 *    block reads as components-unavailable, never a skew.
 */

import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { PlaywrightProfileRegistry } from '../../src/core/PlaywrightProfileRegistry.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { IdentityStore } from '../../src/core/IdentityStore.js';
import { buildLineSteward, type LineStewardRuntime } from '../../src/localVerify/lineSteward/wiring.js';
import { installedVerifierDir } from '../../src/localVerify/verifierVersion.js';
import { buildCoherenceAdvert, clampCoherenceAdvert } from '../../src/core/machineCoherenceAdvert.js';
import { verifyVerifierAdvert } from '../../src/localVerify/lineSteward/verifierAdvert.js';
import { identityKeyLookup } from '../../src/core/AppRecordSignatures.js';
import { classifyMachine, parseFetchedPeerStatus } from '../../src/localVerify/lineSteward/LineSteward.js';

const AUTH = 'ls-e2e-token';
const OP = 'op-ok';
const dirs: string[] = [];
const servers: http.Server[] = [];
const runtimes: LineStewardRuntime[] = [];
const lives: LiveConfig[] = [];

afterEach(() => {
  for (const r of runtimes.splice(0)) r.stop();
  for (const l of lives.splice(0)) l.stop();
  for (const s of servers.splice(0)) s.close();
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/line-steward-lifecycle.test.ts' });
});

interface Instance { machineId: string; stateDir: string; live: LiveConfig; runtime: LineStewardRuntime; url: string; sent: Array<{ session: string; subject: string; body: string }>; identity: import('../../src/core/types.js').MachineIdentity; setPeers: (l: Array<{ machineId: string; url: string }>) => void }

/** The machine id is the real identity's (generated); `label` only names the temp dir. */
async function instance(o: { label: string; lead: () => { holder: string; epoch: number }; now: () => number; runningVersion?: string; capacityOf?: (id: string) => import('../../src/core/types.js').MachineCapacity | null; memoryOf?: (id: string) => string | null; knownPeers?: Array<import('../../src/core/types.js').MachineIdentity>;
  /** Reuse an earlier instance's home (the "same machine after a restart" shape); the identity is read back, not regenerated. */
  home?: string;
  /** The verifier files this machine runs (a modified copy makes a real fingerprint skew). */
  verifierDir?: string;
  /** Peer half: the updater seams; absent ⇒ lead half only. */
  updater?: Parameters<typeof buildLineSteward>[0]['updater'];
  applyExact?: Parameters<typeof buildLineSteward>[0]['applyExact'];
  drained?: () => boolean;
}): Promise<Instance> {
  const home = o.home ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `ls-e2e-${o.label}-`)));
  if (!o.home) dirs.push(home);
  const stateDir = path.join(home, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  // A real machine identity, so the peer's probe answers and the lead's advert block are signed with real keys,
  // and the other machine's identity registered as a paired peer so its signatures verify here.
  const ids = new MachineIdentityManager(stateDir);
  const identity = o.home ? ids.loadIdentity() : await ids.generateIdentity({ name: o.label });
  for (const known of o.knownPeers ?? []) new IdentityStore({ stateDir }).apply({ identity: known, scope: 'remote', actor: 'pairing-trust', path: 'pair' });
  const machineId = identity.machineId;
  const sent: Instance['sent'] = [];
  const peersRef: { list: Array<{ machineId: string; url: string }> } = { list: [] };
  if (!o.home) fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({
    projectName: 'echo', developmentAgent: true, authToken: AUTH,
    monitoring: { localVerify: { enabled: true, peer: { enabled: true }, operatorSession: 'echo-chief-of-staff', selfHeal: { tickMs: 60_000, closeHysteresisMs: 60_000 } } },
  }, null, 2));
  const live = new LiveConfig(stateDir, { checkIntervalMs: 60_000 });
  lives.push(live);
  const runtime = buildLineSteward({
    stateDir, machineId, config: JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf-8')), liveConfig: {
      get: <T,>(k: string, fb: T): T => (k === 'monitoring.localVerify' ? ({ ...(live.get<Record<string, unknown>>(k, {}) ?? {}), peers: peersRef.list } as unknown as T) : live.get(k, fb)),
      set: (k, v) => live.set(k, v),
    },
    authToken: AUTH, agentId: 'echo',
    lease: { holdsLease: () => o.lead().holder === machineId, holderMachineId: () => o.lead().holder, leaseEpoch: () => o.lead().epoch },
    runningVersion: () => o.runningVersion ?? '1.3.2133', installedVersion: () => o.runningVersion ?? '1.3.2133',
    capacityOf: o.capacityOf ?? (() => null),
    // A stand-in for the built Local Verify service: its `enabled` reads the live config bit exactly as
    // the real `peerStatus()` does (peerRoleOn), so a fence written through the route turns it false.
    service: () => ({
      peersInfo: () => ({ configured: [] }),
      peerStatus: () => ({ enabled: live.get<boolean>('monitoring.localVerify.peer.enabled', false) === true, inFlight: null, verifierVersion: runtime.steward.selfExtension().verifier?.verifierVersion ?? 'vh3:unknown', policyHash: runtime.steward.selfExtension().verifier?.policyHash ?? '0'.repeat(64), slotBusy: false }),
      drained: () => o.drained?.() ?? true,
      setStewardPause: () => {},
    }),
    send: async (session, subject, body) => { sent.push({ session, subject, body }); return { phase: 'delivered' }; },
    attention: () => {}, audit: () => {}, meshSignedRead: null, poolMachines: () => [machineId],
    verifierDir: o.verifierDir ?? installedVerifierDir(), now: o.now,
    ...(o.updater ? { updater: o.updater } : {}),
    ...(o.applyExact ? { applyExact: o.applyExact } : {}),
    peerUrl: (id) => peersRef.list.find((p) => p.machineId === id)?.url ?? null,
  });
  // Memory pressure comes from the pool registry in production; the test injects it through the deps the wiring built.
  if (o.memoryOf) (runtime.steward as unknown as { d: { memoryReason: (id: string) => string | null } }).d.memoryReason = o.memoryOf;
  runtimes.push(runtime);
  await runtime.componentsReady;
  const a = express();
  a.use(express.json());
  a.use(authMiddleware(AUTH));
  a.use('/', createRoutes({
    config: { projectName: 'echo', projectDir: home, stateDir, port: 0, authToken: AUTH },
    sessionManager: { listRunningSessions: () => [] }, state: { getJobState: () => null, getSession: () => null },
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null, updateChecker: null, autoUpdater: null,
    autoDispatcher: null, quotaTracker: null, publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null, triageNurse: null, topicMemory: null, startTime: new Date(),
    localVerify: null, lineSteward: runtime.routeDeps, verifyDashboardOperatorSession: (t: string | undefined) => t === OP,
  } as unknown as RouteContext));
  const s = http.createServer(a);
  servers.push(s);
  await new Promise((r) => s.listen(0, '127.0.0.1', () => r(null)));
  const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  return { machineId, stateDir, live, runtime, url, sent, identity, setPeers: (l) => { peersRef.list = l; } };
}

describe('Line Steward lifecycle (two instances over real HTTP)', () => {
  it('reports a live refusal and a legacy verifier mismatch in the first scheduled alarm', async () => {
    let nowMs = Date.parse('2026-11-29T05:00:00Z');
    const lease = { holder: '', epoch: 11 };
    const lead = await instance({ label: 'lead-status', lead: () => lease, now: () => nowMs });
    lease.holder = lead.machineId;
    const own = lead.runtime.steward.selfExtension().verifier!;
    const other = 'vh3:' + (own.verifierVersion.endsWith('0') ? '1' : '0').repeat(32);
    const peer = http.createServer((_req, res) => {
      res.setHeader('Connection', 'close');
      res.writeHead(401).end('private-denial');
    });
    const legacy = http.createServer((_req, res) => {
      res.setHeader('Connection', 'close');
      res.end(JSON.stringify({ enabled: true, verifierVersion: other, policyHash: own.policyHash }));
    });
    servers.push(peer, legacy);
    const listen = async (server: http.Server) => {
      await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
      return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    };
    lead.setPeers([{ machineId: 'm_denied', url: await listen(peer) }, { machineId: 'm_old', url: await listen(legacy) }]);
    await lead.runtime.steward.tick();
    expect(lead.sent).toHaveLength(0);
    nowMs += 31 * 60_000;
    await lead.runtime.steward.tick();
    expect(lead.sent).toHaveLength(1);
    const body = lead.sent[0].body;
    expect(body).toContain('HTTP 401');
    expect(body).not.toContain('private-denial');
    expect(body).not.toContain('unreachable');
    expect(body).toContain(own.verifierVersion);
    expect(body).toContain(other);
    nowMs += 60_000;
    await lead.runtime.steward.tick();
    expect(lead.sent).toHaveLength(1);
  });

  it('lead sees the peer in line, out of line behind a fence (label quoted), unknown behind a bare config bit, alarmed once after 30 minutes, and back in line after a lift', async () => {
    let nowMs = Date.parse('2026-11-29T05:00:00Z');
    const now = () => nowMs;
    const leadRef = { holder: '', epoch: 11 };
    let leadBlockRef: () => import('../../src/localVerify/lineSteward/verifierAdvert.js').VerifierAdvertBlock | null = () => null;
    const peer = await instance({ label: 'peer', lead: () => leadRef, now, capacityOf: (id) => (id === leadRef.holder ? ({ coherenceAdvert: { verifier: leadBlockRef() ?? undefined } } as unknown as import('../../src/core/types.js').MachineCapacity) : null) });
    const lead = await instance({ label: 'lead', lead: () => leadRef, now, knownPeers: [peer.identity] });
    new IdentityStore({ stateDir: peer.stateDir }).apply({ identity: lead.identity, scope: 'remote', actor: 'pairing-trust', path: 'pair' });
    leadRef.holder = lead.machineId;
    leadBlockRef = () => lead.runtime.advertBlock(1);
    lead.setPeers([{ machineId: peer.machineId, url: peer.url }]);
    const m_peer = peer.machineId;
    const auth = { Authorization: `Bearer ${AUTH}` };

    // 1. In line: both machines run the same verifier under the same Node.
    expect(await lead.runtime.steward.tick()).toEqual({ evaluated: 1 });
    expect(lead.runtime.steward.view().episodes.machines[m_peer]?.open ?? null).toBeNull();
    const peerStatus = await request(peer.url).get('/local-verify/peer-status').set(auth).expect(200);
    expect(peerStatus.body.serviceBuilt).toBe(true);
    expect(peerStatus.body.enabled).toBe(true);
    expect(peerStatus.body.verifier.verifierVersion).toBe(lead.runtime.steward.selfExtension().verifier!.verifierVersion);

    // 2. A fence on the peer (the M5 shape): out of line, peer-disabled with the label quoted.
    const fence = await request(peer.url).post('/local-verify/peer/fence').set(auth).send({ by: 'stewardship:two-window', reasonCode: 'maintenance-window', clearsWhen: 'fingerprint-equals-lead' }).expect(201);
    nowMs += 60_000; await lead.runtime.steward.tick();
    const open = lead.runtime.steward.view().episodes.machines[m_peer].open!;
    expect(open.reasons.map((r) => r.code)).toEqual(['peer-disabled']);
    expect(open.reasons[0].labels).toEqual(['stewardship:two-window']);

    // 3. 30 minutes out: exactly one alarm to the configured session, then none for the next ticks.
    for (let i = 0; i < 31; i++) { nowMs += 60_000; await lead.runtime.steward.tick(); }
    expect(lead.sent).toHaveLength(1);
    expect(lead.sent[0].session).toBe('echo-chief-of-staff');
    expect(lead.sent[0].subject).toBe(`${m_peer} has been out of the verify line for more than 30 minutes`);
    expect(lead.sent[0].body).toContain('fenced by a record on the machine (peer-reported: "stewardship:two-window")');
    expect(lead.sent[0].body).toContain('waiting for the fence to lift');
    for (let i = 0; i < 10; i++) { nowMs += 60_000; await lead.runtime.steward.tick(); }
    expect(lead.sent).toHaveLength(1);
    const pool = await request(lead.url).get('/local-verify/out-of-line').set(auth).expect(200);
    expect(pool.body.episodes.machines[m_peer].open.alarm.firstAt).not.toBeNull();

    // 4. The checkable fence lifts in one call: the peer reads the lead's SIGNED advert block from the pool
    //    registry (verified against the lead's registered key), compares components, and they match.
    await request(peer.url).post('/local-verify/peer/fence').set(auth).send({ action: 'lift', id: fence.body.record.id }).expect(200);
    const cfg = JSON.parse(fs.readFileSync(path.join(peer.stateDir, 'config.json'), 'utf-8'));
    expect(cfg.monitoring.localVerify.peer).toEqual({ enabled: true });
    nowMs += 60_000; await lead.runtime.steward.tick();
    expect(lead.runtime.steward.view().episodes.machines[m_peer].open!.inLineSince).not.toBeNull();
    nowMs += 61_000; await lead.runtime.steward.tick();
    expect(lead.runtime.steward.view().episodes.machines[m_peer].open).toBeNull();
    expect(lead.sent[lead.sent.length - 1].subject).toBe(`${m_peer} is back in the verify line`);
    // The skew row never opened (components equal throughout) but the probe path is live: a verified probe is logged on re-admission paths.

    // 5. A bare config bit with no record on the peer: `unknown`, alarm-only.
    const bare = JSON.parse(fs.readFileSync(path.join(peer.stateDir, 'config.json'), 'utf-8'));
    bare.monitoring.localVerify.peer = { enabled: false };
    fs.writeFileSync(path.join(peer.stateDir, 'config.json'), JSON.stringify(bare, null, 2));
    peer.live.forceRefresh();
    nowMs += 60_000; await lead.runtime.steward.tick();
    expect(lead.runtime.steward.view().episodes.machines[m_peer].open!.reasons.map((r) => r.code)).toEqual(['unknown']);
    // 6. The lead's own files are what the pool read serves.
    const pulled = await lead.runtime.pullHandler({ type: 'line-episodes-pull', pick: 'both' });
    expect(pulled.ok).toBe(true);
    if (pulled.ok) expect(Object.keys(pulled.episodes!.machines)).toEqual([m_peer]);
  });

  it('memory pressure is worded "out for memory" and a standby lead evaluates nothing', async () => {
    let nowMs = Date.parse('2026-11-29T06:00:00Z');
    const leadRef = { holder: '', epoch: 1 };
    const peer = await instance({ label: 'peer2', lead: () => leadRef, now: () => nowMs });
    const lead = await instance({ label: 'lead2', lead: () => leadRef, now: () => nowMs, memoryOf: (id) => (id === peer.machineId ? 'critical' : null) });
    leadRef.holder = lead.machineId;
    lead.setPeers([{ machineId: peer.machineId, url: peer.url }]);
    await lead.runtime.steward.tick();
    for (let i = 0; i < 32; i++) { nowMs += 60_000; await lead.runtime.steward.tick(); }
    expect(lead.sent).toHaveLength(1);
    expect(lead.sent[0].body).toContain('out for memory (pressure critical)');
    leadRef.holder = 'm_someone_else';
    expect(await lead.runtime.steward.tick()).toEqual({ evaluated: 0, skipped: 'standby' });
    expect(lead.runtime.advertBlock(1)).toBeNull(); // a standby advertises no verifier block
  });

  it('the lead\'s heartbeat carries a signed verifier block that clamps clean and verifies against its registered key; a peer without one is components-unavailable', async () => {
    const leadRef = { holder: '', epoch: 5 };
    const lead = await instance({ label: 'lead3', lead: () => leadRef, now: () => Date.now() });
    leadRef.holder = lead.machineId;
    const block = lead.runtime.advertBlock(42);
    expect(block).not.toBeNull();
    expect(block!.holderMachineId).toBe(lead.machineId);
    expect(block!.leaseEpoch).toBe('5');
    expect(block!.beatSeq).toBe('42');
    const view = { boot: {}, liveGet: <T,>(_p: string, f: T) => f, governorClassMode: () => 'observe' as const };
    const machines = new MachineIdentityManager(lead.stateDir);
    const profiles = new PlaywrightProfileRegistry({
      stateDir: lead.stateDir, projectDir: path.dirname(lead.stateDir), listVaultNames: () => null,
    });
    fs.writeFileSync(path.join(lead.stateDir, 'state', 'playwright-profiles.json'), JSON.stringify({
      version: 1, profiles: [{ id: 'fern', accounts: [{ service: 'orchard', identity: 'plum' }] }],
    }));
    const advert = buildCoherenceAdvert(view, {
      instarVersion: '1.3.2133', beatSeq: 42, verifier: block,
      inventory: {
        machines: () => machines.getActiveMachines().map(m => m.machineId),
        profiles: () => profiles.listAccountsLight(),
      },
    });
    const clamped = clampCoherenceAdvert(JSON.parse(JSON.stringify(advert)));
    expect(clamped.ok).toBe(true);
    if (clamped.ok) {
      expect(clamped.advert.inventory).toMatchObject({
        machines: expect.stringMatching(/^[a-f0-9]{64}$/),
        browserProfiles: expect.stringMatching(/^[a-f0-9]{64}$/),
      });
      expect(Object.values(clamped.advert.inventory?.labels ?? {})).toEqual([false]);
      expect(clamped.advert.verifier).toEqual(block);
      expect(verifyVerifierAdvert(identityKeyLookup(lead.stateDir), clamped.advert.verifier!)).toBe('ok');
    }
    // A peer whose status carries no components but unequal hashes: components-unavailable, never a skew cause.
    const cls = classifyMachine({ fetched: parseFetchedPeerStatus(200, { enabled: true, serviceBuilt: true, verifierVersion: 'vh3:' + 'f'.repeat(32), policyHash: 'e'.repeat(64) }), breakerOpen: false, lead: lead.runtime.steward.selfExtension().verifier, memoryReason: null, verifierHold: false });
    expect(cls.causes).toEqual(['components-unavailable']);
    expect(cls.reasons.map((r) => r.code)).toEqual(['skew:components-unavailable']);
  });
  it('peer half: a machine whose verifier files and version differ heals itself to the lead\'s exact version, reserving every step with the lead, and reports repaired after its restart', async () => {
    let nowMs = Date.parse('2026-11-29T06:00:00Z');
    const now = () => nowMs;
    const leadRef = { holder: '', epoch: 12 };
    let leadBlockRef: () => import('../../src/localVerify/lineSteward/verifierAdvert.js').VerifierAdvertBlock | null = () => null;
    const calls: Array<Record<string, unknown>> = [];
    let committed: ((v: string) => void) | null = null;
    let peerVersion = '1.3.2133';
    let holds: unknown[] = [];
    const updater = {
      requestStewardRestart: async (version: string, opts: { reason: string; episodeId: string }) => { calls.push({ kind: 'restart', version, ...opts }); committed?.(version); return { requested: true, deferred: false }; },
      setRestartCommittedListener: (fn: ((v: string) => void) | null) => { committed = fn; },
      rollback: async () => { calls.push({ kind: 'rollback' }); peerVersion = '1.3.2133'; return { ok: true }; },
    };
    let leadRowAtInstall: Array<[string, string, string]> | null = null;
    const applyExact = async (version: string, opts: { reason: string; episodeId?: string }) => {
      // What the lead's row holds at the moment the install starts: the reservation must already be there.
      leadRowAtInstall = (lead.runtime.steward.view().skew.open[peer.machineId]?.attempts ?? []).map((a) => [a.kind, a.outcome, a.reason] as [string, string, string]);
      calls.push({ kind: 'install', version, ...opts }); peerVersion = version; committed?.(version); return { ok: true, previousVersion: '1.3.2133', newVersion: version, restartRequested: true };
    };
    const capacityOf = (id: string) => (id === leadRef.holder ? ({ coherenceAdvert: { verifier: leadBlockRef() ?? undefined } } as unknown as import('../../src/core/types.js').MachineCapacity) : null);
    const peer = await instance({ label: 'peer2', lead: () => leadRef, now, runningVersion: peerVersion, updater, applyExact, drained: () => holds.length === 0, capacityOf });
    const lead = await instance({ label: 'lead2', lead: () => leadRef, now, runningVersion: '1.3.2140', knownPeers: [peer.identity] });
    // The peer runs an OLDER build: its live components (what its probe answers and its steward compares) carry the
    // older version and a different verifier hash, as an older install's files would. After the "restart" the same home
    // computes its components fresh from the installed files, which then equal the lead's.
    const pristine = (await peer.runtime.componentsReady)!;
    const skewed = { ...pristine, instarVersion: '1.3.2133', verifierVersion: 'vh3:' + '9'.repeat(32), verifierManifestHash: '8'.repeat(64) };
    (peer.runtime.steward as unknown as { d: { selfComponents: () => unknown } }).d.selfComponents = () => skewed;
    (peer.runtime.peer as unknown as { d: { selfComponents: () => unknown } }).d.selfComponents = () => skewed;
    new IdentityStore({ stateDir: peer.stateDir }).apply({ identity: lead.identity, scope: 'remote', actor: 'pairing-trust', path: 'pair' });
    leadRef.holder = lead.machineId;
    let beat = 0;
    leadBlockRef = () => lead.runtime.advertBlock(++beat);
    lead.setPeers([{ machineId: peer.machineId, url: peer.url }]);
    peer.setPeers([{ machineId: lead.machineId, url: lead.url }]);
    const m_peer = peer.machineId;
    const auth = { Authorization: `Bearer ${AUTH}` };

    // 1. The lead's probe sees the skew and opens a row (causes: the version; the files follow it).
    await lead.runtime.steward.tick();
    const row = lead.runtime.steward.view().skew.open[m_peer];
    expect(row).toBeDefined();
    expect(row.causes).toEqual(['instar-version']);
    // The machine is OUT of line: the verifier hash differs.
    expect(lead.runtime.steward.view().episodes.machines[m_peer].open!.reasons.map((r) => r.code)).toEqual(['skew:instar-version']);

    // 2. The peer's steward: three agreeing beats of the lead's signed block, then a run is in flight → it waits, admission closed.
    holds = [{ name: 'local-verify:pr-9' }];
    for (let i = 0; i < 3; i++) { await peer.runtime.peer!.tick(); nowMs += 60_000; }
    expect(peer.runtime.peer!.view().lastWaiting).toBe('draining');
    expect(calls).toEqual([]);

    // 3. Drained: reservation reaches the lead over HTTP (signed with the peer's real key), then the install, then the committed restart.
    holds = [];
    const r = await peer.runtime.peer!.tick();
    expect(r).toMatchObject({ acted: true, action: 'installed-restart-requested' });
    expect(calls.map((c) => c.kind)).toEqual(['install']);
    expect(calls[0]).toMatchObject({ version: '1.3.2140', reason: 'line-steward', episodeId: row.episodeId });
    // The wait was reported too (one record per change of reason), and the reservation was ON THE LEAD when the install started.
    expect(leadRowAtInstall).toEqual([['waiting', 'waiting', 'waiting:draining'], ['reservation', 'waiting', 'install-staged']]);
    const peerStatus = await request(peer.url).get('/local-verify/peer-status').set(auth).expect(200);
    expect(peerStatus.body.steward.pending).toMatchObject({ episodeId: row.episodeId, targetVersion: '1.3.2140', committed: true });

    // 4. "Restart": the same home comes back on the lead's version with the pristine verifier files.
    peer.runtime.stop();
    nowMs += 30_000;
    const peerAfter = await instance({ label: 'peer2', home: path.dirname(peer.stateDir), lead: () => leadRef, now, runningVersion: peerVersion, updater, applyExact, drained: () => holds.length === 0, capacityOf });
    peerAfter.setPeers([{ machineId: lead.machineId, url: lead.url }]);
    expect(peerAfter.machineId).toBe(m_peer);
    await peerAfter.runtime.peer!.tick(); // the post-boot re-check runs first
    expect(peerAfter.runtime.peer!.view().pending).toBeNull();
    expect(calls.map((c) => c.kind)).toEqual(['install']); // no rollback: the live components match the lead's
    const after = lead.runtime.steward.view().skew.open[m_peer];
    expect(after.attempts.filter((a) => a.kind !== 'waiting').map((a) => [a.kind, a.outcome, a.reason])).toEqual([['reservation', 'waiting', 'install-staged'], ['outcome', 'ok', 'repaired-match']]);
    // 5. The lead's next tick sees matching components and closes the row: back in line, no alarm ever sent.
    //    (A real restart keeps the machine's address; here the restarted instance listens on a new port.)
    lead.setPeers([{ machineId: m_peer, url: peerAfter.url }]);
    nowMs += 60_000; await lead.runtime.steward.tick();
    expect(lead.runtime.steward.view().skew.open[m_peer]).toBeUndefined();
    expect(lead.sent.filter((m) => m.subject.includes('out of the verify line'))).toEqual([]);
  });
});
