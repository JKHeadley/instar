// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-3 lifecycle test for docs/specs/local-verify-per-peer-lane-limit.md D1 (CMT-2085). Two services built
 * through buildLocalVerifyService, the peer's real routes mounted on express, the coordinator's client calling
 * them. It proves: a peer entry with deadlineScale 2 sends a scaled request; the peer's run child receives the
 * doubled limits; GET /local-verify shows the configured and reserved scale. It does NOT prove the import path:
 * the result fake always answers "running", so no signed record with effectiveLimits is imported here (that is
 * covered by unit tests in peerVerifier.test.ts). Harness adapted from local-verify-peer-drain-lifecycle.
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
import { LOCAL_VERIFY_DEADLINES } from '../../src/localVerify/policy.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

const ROOT = path.resolve(__dirname, '..', '..');
const DIST_ENTRY = path.join(ROOT, 'dist', 'localVerify', 'runVerifyMain.js');
const HEAD = 'a'.repeat(40);
const BASE = 'b'.repeat(40);
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'local-verify-per-peer-lane-limit-lifecycle.test.ts' }); });

function checkout(machineId: string): { home: string; stateDir: string } {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvscale-e2e-')));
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

function fakeSeams(svc: LocalVerifyService, opts: { localSlotTaken: boolean; spawned?: string[][] }) {
  const seams = (svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
  seams.prView = async () => ({ author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: HEAD, baseRefName: 'main', baseRefOid: BASE });
  seams.baseHead = async () => BASE;
  seams.isPrOpen = async () => true;
  seams.foreignSuiteHolders = () => (opts.localSlotTaken ? [{ pid: 9001 }] : []);
  seams.spawnRun = (a) => { opts.spawned?.push(a.args); return { pid: 92_001, exited: new Promise(() => {}) }; };
}

const KEYS = generateSigningKeyPair();
const HASH = signerKeyHashOf(KEYS.publicKey);
const PINS: MachineKeyLookup = (_m, hash) => (hash === HASH ? { status: 'ok', publicKeyPem: KEYS.publicKey } : { status: 'unknown' });
const waitFor = async (until: () => boolean) => { for (let i = 0; i < 300 && !until(); i++) await new Promise((r) => setTimeout(r, 10)); };
const auditOf = (stateDir: string, event: string) => {
  const f = path.join(stateDir, 'logs', 'local-verify.jsonl');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>).filter((r) => r.event === event) : [];
};

describe('local-verify per-peer lane limit (production wiring, two services over the real peer routes)', () => {
  it('a peer entry with deadlineScale 2 sends a scaled run whose child input carries the doubled limits, and /local-verify shows the scale', async () => {
    const lease = { holds: true, holder: 'm_coord', epoch: 7 };
    const p = checkout('m_peer');
    const builtPeer = buildLocalVerifyService({ config: { enabled: true }, expectedGhLogin: 'EchoOfDawn', repo: 'JKHeadley/instar',
      repoPath: p.home, stateDir: p.stateDir, agentHome: p.home, machineId: 'm_peer', mainEntry: DIST_ENTRY });
    expect(builtPeer.reason).toBeNull();
    const peer = builtPeer.service!;
    const spawned: string[][] = [];
    fakeSeams(peer, { localSlotTaken: false, spawned });
    peer.setPeerWiring({ peerRoleEnabled: () => true });
    const peerApp = express();
    peerApp.use(express.json());
    peerApp.use(createRoutes(routeCtx(p.stateDir, peer, { holds: false, holder: 'm_coord', epoch: 7 })));

    const c = checkout('m_coord');
    const built = buildLocalVerifyService({ config: { enabled: true }, expectedGhLogin: 'EchoOfDawn', repo: 'JKHeadley/instar',
      repoPath: c.home, stateDir: c.stateDir, agentHome: c.home, machineId: 'm_coord', mainEntry: DIST_ENTRY });
    expect(built.reason).toBeNull();
    const coord = built.service!;
    const values: Record<string, unknown> = { 'monitoring.localVerify.peers': [{ machineId: 'm_peer', url: 'http://127.0.0.1:1', deadlineScale: 2 }] };
    const get = <T,>(k: string, fb: T): T => (k in values ? values[k] as T : fb);
    wireLocalVerifySwitches(coord, { get });
    wireLocalVerifyPeers(coord, { liveConfig: { get }, authToken: 'test-token', agentId: 'echo', stateDir: c.stateDir,
      lease: { holdsLease: () => lease.holds, leaseEpoch: () => lease.epoch, holderMachineId: () => lease.holder } });
    fakeSeams(coord, { localSlotTaken: true });
    const sent: Array<Record<string, unknown>> = [];
    const client: PeerClient = {
      status: async () => {
        const b = (await request(peerApp).get('/local-verify/peer-status')).body as PeerStatus;
        return { inFlight: b.inFlight ?? null, verifierVersion: b.verifierVersion, policyHash: b.policyHash, slotBusy: b.slotBusy, signerKeyHash: HASH };
      },
      run: async (_p, req) => { sent.push(req as unknown as Record<string, unknown>); return (await request(peerApp).post('/local-verify/peer-run').send(req)).body as PeerRunAnswer; },
      result: async () => ({ state: 'running' }),
      cancel: async () => {},
    };
    coord.setPeerWiring({ client, keyLookupFactory: () => PINS });
    const coordApp = express();
    coordApp.use(express.json());
    coordApp.use(createRoutes(routeCtx(c.stateDir, coord, lease)));

    try {
      await coord.boot();
      await coord.tick();
      expect((await coord.request(3)).ok).toBe(true);
      await waitFor(() => spawned.length >= 1);
      // The coordinator sent the scale, and the peer's run child got the doubled limits from it.
      expect(sent[0]).toMatchObject({ pr: 3, deadlineScale: 2 });
      const argv = spawned[0]!;
      const input = JSON.parse(fs.readFileSync(argv[argv.indexOf('--input') + 1]!, 'utf-8')) as { deadlineScale?: number; deadlines?: { totalActiveMs: number; lanes: Record<string, number> } };
      expect(input.deadlineScale).toBe(2);
      expect(LOCAL_VERIFY_DEADLINES.lanes.integration).toBe(60 * 60_000);
      expect(input.deadlines?.lanes.integration).toBe(2 * LOCAL_VERIFY_DEADLINES.lanes.integration);
      expect(input.deadlines?.totalActiveMs).toBe(240 * 60_000);
      // The status surface shows the configured scale and the reservation's scale (the feature is alive, not 503).
      await waitFor(() => coord.snapshot().peers.reserved.length === 1);
      const res = await request(coordApp).get('/local-verify');
      expect(res.status).toBe(200);
      const peers = (res.body.peers ?? res.body.localVerify?.peers) as { configured: Array<Record<string, unknown>>; reserved: Array<Record<string, unknown>> } | undefined;
      expect(peers?.configured).toEqual([expect.objectContaining({ machineId: 'm_peer', deadlineScale: 2 })]);
      expect(peers?.reserved).toEqual([expect.objectContaining({ pr: 3, deadlineScale: 2 })]);
    } finally { coord.shutdown(); peer.shutdown(); }
  });
});
