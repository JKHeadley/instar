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

interface Instance { machineId: string; stateDir: string; live: LiveConfig; runtime: LineStewardRuntime; url: string; sent: Array<{ session: string; subject: string; body: string }>; identity: import('../../src/core/MachineIdentity.js').MachineIdentity; setPeers: (l: Array<{ machineId: string; url: string }>) => void }

/** The machine id is the real identity's (generated); `label` only names the temp dir. */
async function instance(o: { label: string; lead: () => { holder: string; epoch: number }; now: () => number; runningVersion?: string; capacityOf?: (id: string) => import('../../src/core/types.js').MachineCapacity | null; memoryOf?: (id: string) => string | null; knownPeers?: Array<import('../../src/core/MachineIdentity.js').MachineIdentity> }): Promise<Instance> {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `ls-e2e-${o.label}-`)));
  dirs.push(home);
  const stateDir = path.join(home, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  // A real machine identity, so the peer's probe answers and the lead's advert block are signed with real keys,
  // and the other machine's identity registered as a paired peer so its signatures verify here.
  const ids = new MachineIdentityManager(stateDir);
  const identity = await ids.generateIdentity({ name: o.label });
  for (const known of o.knownPeers ?? []) new IdentityStore({ stateDir }).apply({ identity: known, scope: 'remote', actor: 'test-pair', path: 'pair' });
  const machineId = identity.machineId;
  const sent: Instance['sent'] = [];
  const peersRef: { list: Array<{ machineId: string; url: string }> } = { list: [] };
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({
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
    }),
    send: async (session, subject, body) => { sent.push({ session, subject, body }); return { phase: 'delivered' }; },
    attention: () => {}, audit: () => {}, meshSignedRead: null, poolMachines: () => [machineId],
    verifierDir: installedVerifierDir(), now: o.now,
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
  it('lead sees the peer in line, out of line behind a fence (label quoted), unknown behind a bare config bit, alarmed once after 30 minutes, and back in line after a lift', async () => {
    let nowMs = Date.parse('2026-11-29T05:00:00Z');
    const now = () => nowMs;
    const leadRef = { holder: '', epoch: 11 };
    let leadBlockRef: () => import('../../src/localVerify/lineSteward/verifierAdvert.js').VerifierAdvertBlock | null = () => null;
    const peer = await instance({ label: 'peer', lead: () => leadRef, now, capacityOf: (id) => (id === leadRef.holder ? ({ coherenceAdvert: { verifier: leadBlockRef() ?? undefined } } as unknown as import('../../src/core/types.js').MachineCapacity) : null) });
    const lead = await instance({ label: 'lead', lead: () => leadRef, now, knownPeers: [peer.identity] });
    new IdentityStore({ stateDir: peer.stateDir }).apply({ identity: lead.identity, scope: 'remote', actor: 'test-pair', path: 'pair' });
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
    const advert = buildCoherenceAdvert(view, { instarVersion: '1.3.2133', beatSeq: 42, verifier: block });
    const clamped = clampCoherenceAdvert(JSON.parse(JSON.stringify(advert)));
    expect(clamped.ok).toBe(true);
    if (clamped.ok) {
      expect(clamped.advert.verifier).toEqual(block);
      expect(verifyVerifierAdvert(identityKeyLookup(lead.stateDir), clamped.advert.verifier!)).toBe('ok');
    }
    // A peer whose status carries no components but unequal hashes: components-unavailable, never a skew cause.
    const cls = classifyMachine({ fetched: parseFetchedPeerStatus(200, { enabled: true, serviceBuilt: true, verifierVersion: 'vh3:' + 'f'.repeat(32), policyHash: 'e'.repeat(64) }), breakerOpen: false, lead: lead.runtime.steward.selfExtension().verifier, memoryReason: null, verifierHold: false });
    expect(cls.causes).toEqual(['components-unavailable']);
    expect(cls.reasons.map((r) => r.code)).toEqual(['skew:components-unavailable']);
  });
});
