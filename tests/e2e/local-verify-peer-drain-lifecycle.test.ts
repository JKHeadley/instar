// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-3 lifecycle test for docs/specs/local-verify-peer-drain.md. Two services built through
 * buildLocalVerifyService (the function server.ts calls): a coordinator wired with
 * wireLocalVerifySwitches / wireLocalVerifyPeers, and a peer whose REAL routes (createRoutes) are
 * mounted on an express app. The coordinator's peer client calls those routes, so a drain set
 * through POST /local-verify/peer-drain reaches the coordinator only the way production does:
 * through the peer's status and its acceptance.
 *  (a) a coordinator holding a stale "not busy" status sends an offer, and the drained peer refuses it
 *      peer-busy: no reservation is left behind;
 *  (b) once the status is fresh, the coordinator sends nothing to the drained peer;
 *  (c) after the lift, the next offer is accepted.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { generateSigningKeyPair } from '../../src/core/MachineIdentity.js';
import { signerKeyHashOf, type MachineKeyLookup } from '../../src/core/AppRecordSignatures.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { buildLocalVerifyService, wireLocalVerifyPeers, wireLocalVerifySwitches } from '../../src/localVerify/localVerifyWiring.js';
import type { LocalVerifyService, LocalVerifyServiceSeams } from '../../src/localVerify/LocalVerifyService.js';
import type { PeerClient, PeerRunAnswer, PeerStatus } from '../../src/localVerify/peer.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

const ROOT = path.resolve(__dirname, '..', '..');
const DIST_ENTRY = path.join(ROOT, 'dist', 'localVerify', 'runVerifyMain.js');
const HEAD = 'a'.repeat(40);
const BASE = 'b'.repeat(40);
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'local-verify-peer-drain-lifecycle.test.ts' }); });

function checkout(machineId: string): { home: string; stateDir: string } {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvdrain-e2e-')));
  dirs.push(home);
  fs.mkdirSync(path.join(home, '.git'));
  fs.mkdirSync(path.join(home, 'scripts'));
  fs.writeFileSync(path.join(home, 'scripts', 'safe-merge.mjs'), '// stand-in\n');
  const stateDir = path.join(home, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({
    v: 1, machineId, state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: new Date().toISOString(),
  }));
  return { home, stateDir };
}

function routeCtx(stateDir: string, localVerify: LocalVerifyService, lease: { holds: boolean; holder: string; epoch: number }): RouteContext {
  return {
    config: { projectName: 'echo', projectDir: path.dirname(stateDir), stateDir, port: 0 } as never,
    sessionManager: { listRunningSessions: () => [] } as never,
    state: { getJobState: () => null, getSession: () => null } as never,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null, discoveryEvaluator: null,
    greenPrAutoMerger: null, guardLatchStore: null, localVerify, localVerifyStatus: null,
    coordinator: { holdsLease: () => lease.holds, getSyncStatus: () => ({ leaseHolder: lease.holder, leaseEpoch: lease.epoch }) } as never,
    startTime: new Date(),
  } as never;
}

function fakeSeams(svc: LocalVerifyService, opts: { localSlotTaken: boolean }) {
  const seams = (svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
  seams.prView = async () => ({ author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: HEAD, baseRefName: 'main', baseRefOid: BASE });
  seams.baseHead = async () => BASE;
  seams.isPrOpen = async () => true;
  seams.foreignSuiteHolders = () => (opts.localSlotTaken ? [{ pid: 9001 }] : []);
  seams.spawnRun = () => ({ pid: 92_001, exited: new Promise(() => {}) });
}

const KEYS = generateSigningKeyPair();
const HASH = signerKeyHashOf(KEYS.publicKey);
const PINS: MachineKeyLookup = (_m, hash) => (hash === HASH ? { status: 'ok', publicKeyPem: KEYS.publicKey } : { status: 'unknown' });
const waitFor = async (until: () => boolean) => { for (let i = 0; i < 300 && !until(); i++) await new Promise((r) => setTimeout(r, 10)); };
const auditOf = (stateDir: string, event: string) => {
  const f = path.join(stateDir, 'logs', 'local-verify.jsonl');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>).filter((r) => r.event === event) : [];
};

describe('local-verify peer drain (production wiring, two services over the real peer routes)', () => {
  it('a drained peer turns a stale offer away, gets no offer once its status is fresh, and is offered work again after the lift', async () => {
    const lease = { holds: true, holder: 'm_coord', epoch: 7 };
    // ── The peer: built and routed as production builds it ──
    const p = checkout('m_peer');
    const builtPeer = buildLocalVerifyService({ config: { enabled: true }, expectedGhLogin: 'EchoOfDawn', repo: 'JKHeadley/instar',
      repoPath: p.home, stateDir: p.stateDir, agentHome: p.home, machineId: 'm_peer', mainEntry: DIST_ENTRY });
    expect(builtPeer.reason).toBeNull();
    const peer = builtPeer.service!;
    fakeSeams(peer, { localSlotTaken: false });
    peer.setPeerWiring({ peerRoleEnabled: () => true });
    const peerApp = express();
    peerApp.use(express.json());
    peerApp.use(createRoutes(routeCtx(p.stateDir, peer, { holds: false, holder: 'm_coord', epoch: 7 })));

    // ── The coordinator: production build + wiring; its client calls the peer's real routes ──
    const c = checkout('m_coord');
    const built = buildLocalVerifyService({ config: { enabled: true }, expectedGhLogin: 'EchoOfDawn', repo: 'JKHeadley/instar',
      repoPath: c.home, stateDir: c.stateDir, agentHome: c.home, machineId: 'm_coord', mainEntry: DIST_ENTRY });
    expect(built.reason).toBeNull();
    const coord = built.service!;
    const values: Record<string, unknown> = { 'monitoring.localVerify.peers': [{ machineId: 'm_peer', url: 'http://127.0.0.1:1' }] };
    const get = <T,>(k: string, fb: T): T => (k in values ? values[k] as T : fb);
    wireLocalVerifySwitches(coord, { get });
    wireLocalVerifyPeers(coord, { liveConfig: { get }, authToken: 'test-token', agentId: 'echo', stateDir: c.stateDir,
      lease: { holdsLease: () => lease.holds, leaseEpoch: () => lease.epoch, holderMachineId: () => lease.holder } });
    fakeSeams(coord, { localSlotTaken: true }); // the coordinator's own slot is taken: work goes to the peer

    let staleNotBusy = false;
    const offers: string[] = [];
    const client: PeerClient = {
      status: async () => {
        const r = await request(peerApp).get('/local-verify/peer-status');
        const b = r.body as PeerStatus;
        // The pins stand in for the peer's signing key; staleNotBusy stands in for a status read taken before the drain.
        return { inFlight: b.inFlight ?? null, verifierVersion: b.verifierVersion, policyHash: b.policyHash, slotBusy: staleNotBusy ? false : b.slotBusy, signerKeyHash: HASH };
      },
      run: async (_p, req) => { offers.push(req.attemptId); const r = await request(peerApp).post('/local-verify/peer-run').send(req); return r.body as PeerRunAnswer; },
      result: async () => ({ state: 'running' }),
      cancel: async () => {},
    };
    coord.setPeerWiring({ client, keyLookupFactory: () => PINS });

    try {
      // Drain the peer through its route, as its owner would.
      const drained = await request(peerApp).post('/local-verify/peer-drain').send({ minutes: 30, reason: 'exclusive window', requestedBy: 'echo-machine-stewardship' });
      expect(drained.status).toBe(200);
      expect(drained.body.windowOpen).toBe(true);

      // (a) A stale "not busy" status: the coordinator offers, the peer turns it away, nothing is left reserved.
      staleNotBusy = true;
      await coord.boot();
      await coord.tick();
      expect((await coord.request(3)).ok).toBe(true);
      await waitFor(() => offers.length >= 1);
      expect(offers.length).toBeGreaterThanOrEqual(1);
      await waitFor(() => coord.snapshot().peers.reserved.length === 0);
      expect(coord.snapshot().peers.reserved).toEqual([]);
      expect(peer.peerDrainStatus().holdsRun).toBeNull();
      expect(auditOf(p.stateDir, 'peer-drain-refused').length).toBeGreaterThanOrEqual(1);

      // (b) A fresh status: the coordinator sends nothing more to the drained peer.
      staleNotBusy = false;
      const before = offers.length;
      for (let i = 0; i < 3; i++) { (coord as unknown as { peerHealth: Map<string, { statusAt: number }> }).peerHealth.get('m_peer')!.statusAt = 0; await coord.tick(); await new Promise((r) => setTimeout(r, 20)); }
      expect(offers.length).toBe(before);
      expect(peer.peerDrainStatus().holdsRun).toBeNull();

      // (c) Lift: the next offer is accepted, and the peer now holds that run.
      const lifted = await request(peerApp).post('/local-verify/peer-drain').send({ lift: true });
      expect(lifted.status).toBe(200);
      (coord as unknown as { peerHealth: Map<string, { statusAt: number }> }).peerHealth.get('m_peer')!.statusAt = 0;
      await coord.tick();
      await waitFor(() => peer.peerDrainStatus().holdsRun !== null);
      expect(peer.peerDrainStatus().holdsRun).toMatchObject({ pr: 3 });
      await waitFor(() => coord.snapshot().peers.reserved.length === 1);
      expect(coord.snapshot().peers.reserved).toEqual([expect.objectContaining({ pr: 3 })]);
      expect(auditOf(p.stateDir, 'peer-drain-ended')).toEqual([expect.objectContaining({ how: 'lifted' })]);
    } finally { coord.shutdown(); peer.shutdown(); }
  });
});
