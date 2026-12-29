// safe-fs-allow: test file — SafeFsExecutor cleans up temporary checkouts.
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PEER_LIMITS } from '../../src/localVerify/peer.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { LocalVerifyServiceSeams } from '../../src/localVerify/LocalVerifyService.js';
import { projectLocal } from '../../src/localVerify/statusProjection.js';
import { validateRecord, type LocalVerifyRecord } from '../../src/localVerify/record.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { buildLocalVerifyService, wireLocalVerifyPeers, wireLocalVerifySwitches } from '../../src/localVerify/localVerifyWiring.js';
import { authMiddleware } from '../../src/server/middleware.js';
import type { LocalVerifyService } from '../../src/localVerify/LocalVerifyService.js';

const ROOT = path.resolve(__dirname, '..', '..');
const DIST_ENTRY = path.join(ROOT, 'dist', 'localVerify', 'runVerifyMain.js');
const dirs: string[] = [];
const servers: http.Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) await new Promise((resolve) => s.close(resolve));
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'local-verify-stacked-start-lifecycle.test.ts' });
});

function sourceCheckout(): { home: string; stateDir: string } {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvlife-')));
  dirs.push(home);
  fs.mkdirSync(path.join(home, '.git'));
  fs.mkdirSync(path.join(home, 'scripts'));
  fs.writeFileSync(path.join(home, 'scripts', 'safe-merge.mjs'), '// stand-in\n');
  const stateDir = path.join(home, '.instar');
  fs.mkdirSync(stateDir);
  return { home, stateDir };
}

function ctx(stateDir: string, localVerify: RouteContext['localVerify'], localVerifyStatus: RouteContext['localVerifyStatus'] = null): RouteContext {
  return {
    config: { projectName: 'echo', projectDir: path.dirname(stateDir), stateDir, port: 0 } as never,
    sessionManager: { listRunningSessions: () => [] } as never,
    state: { getJobState: () => null, getSession: () => null } as never,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null, discoveryEvaluator: null,
    greenPrAutoMerger: null, guardLatchStore: null, localVerify, localVerifyStatus,
    startTime: new Date(),
  } as never;
}

function serve(c: RouteContext) {
  const a = express();
  a.use(express.json());
  a.use(authMiddleware('fixture-only', 'echo'));
  a.use(createRoutes(c));
  return a;
}

/**
 * SEC-113 D1: give the peer a real machine identity (renamed to the configured peer id) and pin it
 * on the coordinator, the way pairing does, so the coordinator dispatches to it and verifies its
 * signed answers through the production wiring.
 */
async function pairPeerIdentity(peerStateDir: string, coordStateDir: string, peerId: string): Promise<void> {
  await new MachineIdentityManager(peerStateDir).generateIdentity({ name: 'lv e2e peer' });
  const own = path.join(peerStateDir, 'machine', 'identity.json');
  const identity = { ...JSON.parse(fs.readFileSync(own, 'utf-8')), machineId: peerId };
  fs.writeFileSync(own, JSON.stringify(identity));
  const pinned = path.join(coordStateDir, 'machines', peerId, 'identity.json');
  fs.mkdirSync(path.dirname(pinned), { recursive: true });
  fs.writeFileSync(pinned, JSON.stringify(identity));
}

const repo = 'JKHeadley/instar';
const basePr = 41, depPr = 42;
const originalMain = 'a'.repeat(40), landedMain = 'b'.repeat(40);
const baseHead = 'c'.repeat(40), depHead = 'd'.repeat(40);
const baseTree = 'e'.repeat(40), unionTree = 'f'.repeat(40);

async function fixture(localParent = false) {
  const coordinator = sourceCheckout(), peerHome = sourceCheckout();
  const services: LocalVerifyService[] = [];
  const completed: LocalVerifyRecord[] = [];
  const children: Array<{ pr: number; machineId: string; baseSha: string; finish(): void }> = [];
  let main = originalMain, baseOpen = true, coordBusy = true, clock = Date.now();
  const proof = {
    merged: vi.fn(async (pr: number, sha: string, head: string) =>
      !baseOpen && pr === basePr && sha === landedMain && head === baseHead),
    onMain: vi.fn(async (pr: number, sha: string, head: string) =>
      !baseOpen && pr === basePr && sha === landedMain && head === baseHead),
    mainTree: baseTree, prospectiveTree: unionTree,
  };
  function build(location: ReturnType<typeof sourceCheckout>, machineId: string) {
    const { home, stateDir } = location;
    const result = buildLocalVerifyService({ config: { enabled: true }, expectedGhLogin: 'EchoOfDawn',
      repo, repoPath: home, agentHome: home, stateDir, machineId, mainEntry: DIST_ENTRY,
      hooks: { onRecord: record => { if (machineId === 'm_coord') completed.push(record); } } });
    expect(result.reason).toBeNull();
    const svc = result.service!;
    services.push(svc);
    const seams = (svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    vi.spyOn(svc as unknown as { now(): number }, 'now').mockImplementation(() => clock);
    seams.foreignSuiteHolders = () => machineId === 'm_coord' && coordBusy ? [{ pid: 9001 }] : [];
    seams.prView = async (pr) => ({ author: { login: 'EchoOfDawn' }, isCrossRepository: false,
      headRefName: 'echo/change-' + pr, headRefOid: pr === basePr ? baseHead : depHead, baseRefName: 'main', baseRefOid: main });
    seams.baseHead = async () => main;
    seams.isPrOpen = async pr => pr !== basePr || baseOpen;
    seams.listOpenPrs = async () => new Set(baseOpen ? [basePr, depPr] : [depPr]);
    seams.mergedPr = proof.merged;
    seams.mergedPrOnMain = proof.onMain;
    // The dependent head sits on the base head: admission asks for that as well as main-in-base.
    seams.isAncestor = async (ancestor, descendant) => ancestor === descendant || ancestor === originalMain ||
      (ancestor === baseHead && descendant === depHead);
    seams.commitInfo = async () => ({ subject: 'fixture', parents: [originalMain], tree: proof.mainTree });
    seams.prospectiveMergeTree = async pr => pr !== depPr ? null : ({ state: 'OPEN', baseRefName: 'main',
      baseSha: main, headSha: depHead, mergeable: 'MERGEABLE', commitSha: '1'.repeat(40),
      parents: [main, depHead], tree: proof.prospectiveTree });

    seams.killGroup = () => {};
    seams.isGroupAlive = () => false;
    seams.spawnRun = ({ args }) => {
      const input = JSON.parse(fs.readFileSync(args[args.indexOf('--input') + 1], 'utf8'));
      const out = args[args.indexOf('--result') + 1];
      const exited = new Promise<{ status: number; signal: null }>(resolve => {
        children.push({ pr: input.pr, baseSha: input.baseSha, machineId, finish() {
          const record: LocalVerifyRecord = {
            repo, pr: input.pr, headSha: input.headSha, baseSha: input.baseSha, baseRefName: input.baseRefName,
            mergeTree: input.pr === basePr ? baseTree : unionTree,
            lanes: (['unit', 'integration', 'e2e'] as const).map(name => ({ name, gating: true,
              files: 1, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, seconds: 1 })),
            nodeVersion: input.nodeVersion, machineId, startedAt: new Date(clock - 1000).toISOString(),
            finishedAt: new Date(clock).toISOString(), outcome: 'success', harnessChanging: false,
            protectedPath: false, skipsAdded: false, testsRemoved: false,
            verifierVersion: input.verifierVersion, policyHash: input.policyHash,
            ...(input.attempt ? { attempt: input.attempt } : {}),
          };
          expect(validateRecord(record).ok).toBe(true);
          fs.writeFileSync(out, JSON.stringify({ kind: 'record', record, reasons: [], overlaps: [], keptWorktree: null }));
          resolve({ status: 0, signal: null });
        } });
      });
      return { pid: 90000 + children.length, exited };
    };
    return svc;
  }

  const lease = { holdsLease: () => true, leaseEpoch: () => 7, holderMachineId: () => 'm_coord' };
  const peer = build(peerHome, 'm_peer');
  await pairPeerIdentity(peerHome.stateDir, coordinator.stateDir, 'm_peer');
  wireLocalVerifyPeers(peer, { liveConfig: { get: <T,>(key: string, fallback: T) =>
    key === 'monitoring.localVerify.peer.enabled' ? true as T : fallback }, authToken: 'fixture-only',
    agentId: 'echo', stateDir: peerHome.stateDir, lease: { ...lease, holdsLease: () => false } });
  const peerApp = serve({ ...ctx(peerHome.stateDir, peer), coordinator: {
    holdsLease: () => false, getSyncStatus: () => ({ leaseHolder: 'm_coord', leaseEpoch: 7 }) } } as unknown as RouteContext);
  const server = http.createServer(peerApp);
  servers.push(server);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const peerUrl = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  function coordinatorService() {
    const svc = build(coordinator, 'm_coord');
    if (localParent) wireLocalVerifySwitches(svc, { get: <T,>(key: string, fallback: T) =>
      key === 'monitoring.localVerify.routineMainDispatch'
        ? { enabled: true, groupPr: basePr, preferredPeerMachineId: 'm_peer', allowPeerStackOnLocal: true } as T
        : fallback });
    wireLocalVerifyPeers(svc, { liveConfig: { get: <T,>(key: string, fallback: T) =>
      key === 'monitoring.localVerify.peers' ? [{ machineId: 'm_peer', url: peerUrl }] as T : fallback },
      authToken: 'fixture-only', agentId: 'echo', stateDir: coordinator.stateDir, lease });
    return svc;
  }
  let svc = coordinatorService();
  const healthDir = path.join(coordinator.stateDir, 'state', 'local-verify');
  fs.mkdirSync(healthDir, { recursive: true });
  fs.writeFileSync(path.join(healthDir, 'main-health.json'), JSON.stringify({ v: 1, machineId: 'm_coord',
    state: 'healthy', redHead: null, lastGreenHead: originalMain, reason: 'green', updatedAt: new Date(clock).toISOString() }));
  await peer.boot();
  await svc.boot();
  let app = serve(ctx(coordinator.stateDir, svc));
  const post = (body: object) => request(app).post('/local-verify').set('Authorization', 'Bearer fixture-only').set('X-Instar-AgentId', 'echo').send(body);
  async function until(check: () => boolean) {
    for (let i = 0; i < 200 && !check(); i++) {
      await svc.tick();
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    expect(check()).toBe(true);
  }
  function credit() {
    const record = svc.getRecord(depPr, depHead, 'main');
    return projectLocal({ pr: { number: depPr, headSha: depHead, baseRefName: 'main', eligible: true, floor: 'local' },
      repo, record, verifying: false, mainHealth: { state: 'healthy', mainHeadSha: main } }).state;
  }
  function hidden() {
    expect(svc.getRecord(depPr, depHead, 'main')).toBeNull();
    expect(credit()).toBe('pending');
    expect(completed.filter(record => record.pr === depPr)).toEqual([]);
    const { execIndex } = svc as unknown as { execIndex: Map<string, LocalVerifyRecord> };
    expect([...execIndex.values()].some(record => record.headSha === depHead)).toBe(false);
  }
  return { post, proof, children, completed, until, credit, hidden,
    async runLocalParentPair() {
      coordBusy = false;
      svc.noteMainHead(originalMain, false);
      await svc.tick();
      expect((await post({ pr: basePr })).body.ok).toBe(true);
      await until(() => children.some(child => child.pr === basePr && child.machineId === 'm_coord'));
      expect((await post({ pr: depPr, stackOnPr: basePr })).body.ok).toBe(true);
      await until(() => children.some(child => child.pr === depPr && child.machineId === 'm_peer'));
      const child = children.find(candidate => candidate.pr === depPr)!;
      expect(child.baseSha).toBe(baseHead);
      const attempt = svc.snapshot().peers.reserved.find(entry => entry.pr === depPr)!.attemptId;
      child.finish();
      await until(() => peer.peerResult(attempt).state === 'done');
      clock += PEER_LIMITS.pollMs + 1;
      await until(() => svc.stackedInfo().some(item => item.pr === depPr && item.provisional));
      hidden();
      children.find(candidate => candidate.pr === basePr)!.finish();
      await until(() => svc.getRecord(basePr, baseHead, 'main')?.outcome === 'success');
      hidden();
    },
    async start() {
      await svc.tick();
      expect((await post({ pr: basePr })).body).toMatchObject({ ok: true, status: 'queued' });
      await until(() => svc.snapshot().peers.reserved.some(entry => entry.pr === basePr));
      coordBusy = false;
      expect((await post({ pr: depPr, stackOnPr: basePr })).body.ok).toBe(true);
      await until(() => children.some(child => child.pr === depPr && child.machineId === 'm_coord'));
      // A green from running against old main alone says nothing about the combined changes.
      expect(children.find(child => child.pr === depPr)?.baseSha).toBe(baseHead);
    },
    async finishDependent() {
      children.find(child => child.pr === depPr)!.finish();
      await until(() => svc.stackedInfo().some(i => i.pr === depPr && i.provisional));
    },
    async finishBase() {
      // The reservation is listed from the moment it is sent; wait for the peer's child itself.
      await until(() => children.some(child => child.pr === basePr && child.machineId === 'm_peer'));
      children.find(child => child.pr === basePr)!.finish();
      const attempt = svc.snapshot().peers.reserved.find(entry => entry.pr === basePr)!.attemptId;
      await until(() => peer.peerResult(attempt).state === 'done');
      clock += PEER_LIMITS.pollMs + 1;
      await until(() => svc.getRecord(basePr, baseHead, 'main')?.outcome === 'success');
    },
    land() { main = landedMain; baseOpen = false; },
    stacked: () => svc.stackedInfo(),
    replay: () => svc.rebuildIndex(),
    async restart() {
      svc.shutdown();
      svc = coordinatorService();
      app = serve(ctx(coordinator.stateDir, svc));
      await svc.boot();
    },
    stop() { for (const service of services) service.shutdown(); },
  };
}

describe('stacked verification through the production startup and HTTP routes', () => {
  it('holds a preferred peer child until its local parent lands with exact tree proof', async () => {
    const f = await fixture(true);
    try {
      await f.runLocalParentPair();
      f.land();
      await f.until(() => f.credit() === 'success');
      expect(f.proof.merged).toHaveBeenCalledWith(basePr, landedMain, baseHead);
      expect(f.completed.filter(r => r.pr === depPr)).toHaveLength(1);
      expect(f.children.filter(c => c.pr === depPr)).toHaveLength(1);
    } finally { f.stop(); }
  });

  it('rejects self-dependency, caller-chosen base and a third PR stacked on the dependent', async () => {
    const f = await fixture();
    try {
      for (const body of [{ pr: basePr, stackOnPr: basePr }, { pr: depPr, baseSha: baseHead },
        { pr: depPr, stackOnPr: basePr, baseSha: baseHead }]) expect((await f.post(body)).status).toBe(400);
      expect(f.children).toHaveLength(0);
      await f.start();
      const nested = await f.post({ pr: 43, stackOnPr: depPr });
      expect(nested.status).toBe(409);
      expect(nested.body.code).toBe('stack-nested');
    } finally { f.stop(); }
  });

  it.each(['base first', 'dependent first'])('publishes the green once after exact proof (%s)', async order => {
    const f = await fixture();
    try {
      await f.start();
      if (order === 'base first') await f.finishBase();
      await f.finishDependent();
      f.hidden();
      await f.replay();
      f.hidden();
      if (order === 'dependent first') await f.finishBase();
      f.hidden();
      f.land();
      await f.until(() => f.credit() === 'success');
      expect(f.proof.merged).toHaveBeenCalledWith(basePr, landedMain, baseHead);
      expect(f.completed.filter(r => r.pr === depPr)).toHaveLength(1);
      expect(f.children.filter(c => c.pr === depPr)).toHaveLength(1);
    } finally { f.stop(); }
  });

  it('holds the dependent across restart until the exact parent landing is confirmed', async () => {
    const f = await fixture();
    try {
      await f.start();
      await f.finishDependent();
      await f.finishBase();
      f.proof.merged.mockResolvedValue(false);
      f.proof.onMain.mockResolvedValue(false);
      f.land();
      await f.until(() => !f.stacked().some(i => i.pr === depPr));
      for (const restart of [false, true]) {
        if (restart) await f.restart();
        const refused = await f.post({ pr: depPr });
        expect(refused.status).toBe(409);
        expect(refused.body).toMatchObject({ ok: false, code: 'stack-dependency-held' });
        expect(f.proof.merged).toHaveBeenCalledWith(basePr, landedMain, baseHead);
        expect(f.proof.onMain).toHaveBeenCalledWith(basePr, landedMain, baseHead);
        expect(f.children.filter(c => c.pr === depPr)).toHaveLength(1);
        f.hidden();
      }
      // Recovery permits a fresh run only. The old provisional result was discarded.
      f.proof.onMain.mockImplementation(async (pr, sha, head) => pr === basePr && sha === landedMain && head === baseHead);
      expect((await f.post({ pr: depPr })).body.ok).toBe(true);
      await f.until(() => f.children.some(c => c.pr === depPr && c.baseSha === landedMain));
      expect(f.children.filter(c => c.pr === depPr)).toHaveLength(2);
      f.hidden();
    } finally { f.stop(); }
  });

  it.each(['main tree changed', 'prospective tree changed'])(
    'starts ordinary verification against fresh main when %s', async mismatch => {
      const f = await fixture();
      try {
        await f.start();
        await f.finishDependent();
        await f.finishBase();
        if (mismatch === 'main tree changed') f.proof.mainTree = '2'.repeat(40);
        if (mismatch === 'prospective tree changed') f.proof.prospectiveTree = '3'.repeat(40);
        f.land();
        await f.until(() => f.children.some(c => c.pr === depPr && c.baseSha === landedMain));
        f.hidden();
      } finally { f.stop(); }
    });

  it('boot and journal replay cannot turn a provisional green into merge credit; the durable green is re-proved without a run', async () => {
    const f = await fixture();
    try {
      await f.start();
      await f.finishDependent();
      await f.finishBase();
      f.hidden();
      await f.restart();
      await f.replay();
      f.hidden();
      expect(f.stacked()).toContainEqual(expect.objectContaining({ pr: depPr, provisional: true }));
      f.land();
      await f.until(() => f.credit() === 'success');
      expect(f.children.filter(c => c.pr === depPr)).toHaveLength(1);
      expect(f.completed.filter(r => r.pr === depPr)).toHaveLength(1);
    } finally { f.stop(); }
  });
});
