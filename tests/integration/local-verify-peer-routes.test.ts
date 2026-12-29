// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-2 integration: the peer verifier routes (spec docs/specs/local-verify-capacity.md
 * Part D) over the real HTTP pipeline (createRoutes on a listening express server), driven
 * by the coordinator's real HTTP client (`makePeerClient`, real fetch). Only the run child
 * and gh are fakes.
 */

import { generateSigningKeyPair, sign as edSign } from '../../src/core/MachineIdentity.js';
import { signerKeyHashOf, type MachineKeyLookup, type MachineSigner } from '../../src/core/AppRecordSignatures.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import { requestDigest, signPeerResult, verifyPeerResult } from '../../src/localVerify/peerResultSignature.js';
import { bindTrial, importTrialPacket, receivedTrial } from '../../src/localVerify/smallPeerReceipts.js';
import { trialDirectory } from '../../src/localVerify/smallPeerWatchdog.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { LocalVerifyService, type PrView } from '../../src/localVerify/LocalVerifyService.js';
import { computePolicyHash, LOCAL_VERIFY_DEADLINES } from '../../src/localVerify/policy.js';
import { makePeerClient, updatePendingFromAutoUpdater } from '../../src/localVerify/localVerifyWiring.js';
import { makeDiagnosisPeerClient } from '../../src/localVerify/failedFileDiagnosisClient.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';

const REPO = 'JKHeadley/instar';
const sha = (c: string) => c.repeat(40);
const ATT = 'c'.repeat(32);
const AUTH = 'test-token';
const dirs: string[] = [];
const servers: http.Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) await new Promise((r) => s.close(() => r(null)));
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'local-verify-peer-routes.test.ts' });
});

function ctx(stateDir: string, svc: LocalVerifyService, holdsLease: boolean): RouteContext {
  return {
    config: { projectName: 'echo', projectDir: path.dirname(stateDir), stateDir, port: 0 } as never,
    sessionManager: { listRunningSessions: () => [] } as never,
    state: { getJobState: () => null, getSession: () => null } as never,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null, discoveryEvaluator: null,
    greenPrAutoMerger: null, guardLatchStore: null, localVerify: svc,
    coordinator: { holdsLease: () => holdsLease, getSyncStatus: () => ({ leaseHolder: holdsLease ? 'peer1' : 'coord', leaseEpoch: 7 }) } as never,
    startTime: new Date(),
  } as never;
}

function peerService(prRead?: (pr: number) => Promise<PrView | null>, machineId = 'peer1', peerSlots?: 2) {
  const stateDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvpeerroutes-')));
  dirs.push(stateDir);
  const views: Record<number, PrView> = { 3: { author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: sha('a'), baseRefName: 'main', baseRefOid: sha('b') } };
  const children: string[] = [];
  const svc = new LocalVerifyService({
    repo: REPO, stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId, nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' }, nice: false, peerOnly: true, ...(peerSlots ? { peerSlots } : {}),
  }, {
    ...(peerSlots ? { suiteCapacity: () => 2, peerSlotCapacity: () => true, peerSlotMemory: async () => 30 * 1024 ** 3, selfMemoryPressure: () => null } : {}),
    prView: (pr) => prRead ? prRead(pr) : Promise.resolve(views[pr] ?? null),
    isPrOpen: async () => true, baseHead: async () => sha('b'),
    spawnRun: (a) => { children.push(a.args[a.args.indexOf('--input') + 1]); return { pid: 91_000 + children.length, exited: new Promise(() => {}) }; },
    isGroupAlive: () => false, killGroup: () => {}, readProcessArgs: async () => null, foreignSuiteHolders: () => [], setTimer: () => {},
  });
  svc.setPeerWiring({ peerRoleEnabled: () => true,
    lease: { holdsLease: () => false, leaseEpoch: () => 7, holderMachineId: () => 'coord' } });
  return { stateDir, svc, children };
}

async function listen(a: express.Express): Promise<string> {
  const s = http.createServer(a);
  servers.push(s);
  await new Promise((r) => s.listen(0, '127.0.0.1', () => r(null)));
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
}

function appFor(c: RouteContext): express.Express {
  const a = express();
  a.use(express.json());
  a.use(authMiddleware(() => AUTH, 'echo'));
  a.use(createRoutes(c));
  return a;
}

const runBody = () => ({
  attemptId: ATT, pr: 3, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', verifierVersion: '1.0.0',
  policyHash: computePolicyHash(), coordinatorMachineId: 'coord', leaseEpoch: 7,
});

/** SEC-113 D1: peer1's machine key, used by the peer to sign and pinned on the coordinator. */
const TEST_PEER_KEYS = generateSigningKeyPair();
const TEST_PEER_HASH = signerKeyHashOf(TEST_PEER_KEYS.publicKey);
const TEST_PEER_SIGNER: MachineSigner = {
  machineId: () => 'peer1', signerKeyHash: () => TEST_PEER_HASH,
  sign: (payload) => ({ machineId: 'peer1', signerKeyHash: TEST_PEER_HASH, sig: edSign(payload, TEST_PEER_KEYS.privateKey) }),
};
const TEST_PEER_PINS: MachineKeyLookup = (_m, hash) => (hash === TEST_PEER_HASH ? { status: 'ok', publicKeyPem: TEST_PEER_KEYS.publicKey } : { status: 'unknown' });

describe('peer verifier routes (integration, real HTTP)', () => {
  it('redelivers a signed capacity receipt after disconnect and accepts a repeated acknowledgement', async () => {
    const p = peerService();
    const coordinator = peerService(undefined, 'coord');
    const ck = generateSigningKeyPair();
    const hash = signerKeyHashOf(ck.publicKey);
    const signer: MachineSigner = {machineId: ()=>'coord', signerKeyHash:()=>hash,
      sign: payload=>({machineId:'coord',signerKeyHash:hash,sig:edSign(payload,ck.privateKey)})};
    p.svc.setPeerWiring({signer:TEST_PEER_SIGNER,keyLookupFactory:()=> (machineId,key)=>
      machineId==='coord' && key===hash ? {status:'ok',publicKeyPem:ck.publicKey} : {status:'unknown'}});
    const url = await listen(appFor(ctx(p.stateDir,p.svc,false)));
    const client = makePeerClient(AUTH,'echo');
    const target = {machineId:'peer1',url};
    bindTrial(p.stateDir,runBody(),'peer1');
    bindTrial(coordinator.stateDir,runBody(),'peer1',true);
    const receipt = {attemptId:ATT, outcome:'capacity', reason:'memory', elapsedMs:487,
      minimumAvailableBytes:3200, peakRssBytes:1200, samples:1, cleanupProven:true, reserveBreached:false};
    fs.writeFileSync(path.join(trialDirectory(p.stateDir, ATT),'receipt.json'),JSON.stringify(receipt));
    expect((await request(url).get('/local-verify/trial-receipts?coordinator=coord')).status).toBe(401);
    const first = (await client.trialReceipts!(target,'coord',[ATT]))[0];
    const {ack} = importTrialPacket(coordinator.stateDir,first,'peer1',Date.now(),TEST_PEER_PINS,signer);
    expect((await client.trialReceipts!(target,'coord',[ATT]))[0].receipt).toEqual(receipt);
    expect(await client.acknowledgeTrial!(target,{...ack,packetDigest:'d'.repeat(64)})).toBe(false);
    expect(await client.acknowledgeTrial!(target,ack)).toBe(true);
    expect(await client.acknowledgeTrial!(target,ack)).toBe(true);
    expect(await client.trialReceipts!(target,'coord',[ATT])).toEqual([]);
    expect(receivedTrial(coordinator.stateDir,ATT)?.receipt).toEqual(receipt);
    p.svc.shutdown();
    coordinator.svc.shutdown();
  });
  it('a small verifier refuses unmarked work, main arbitration and unsupported trial policies over HTTP', async () => {
    const machineId = 'm_' + '3'.repeat(32);
    const p = peerService(undefined, machineId);
    const policy = { version: 1, machineId, collector: 'darwin-vm-stat-native-pressure-v1',
      floorBytes: 8192, reserveBytes: 4096, recoveryMs: 3000, unitWorkers: 2, integration: 1, e2e: 1 };
    p.svc.setPeerWiring({ smallPeerTrial: () => policy });
    p.svc.setLaneShards(() => ({ unitWorkers: 2, integration: 1, e2e: 1 }));
    const url = await listen(appFor(ctx(p.stateDir, p.svc, false)));
    const headers = { Authorization: `Bearer ${AUTH}` };
    const run = (b: object) => request(url).post('/local-verify/peer-run').set(headers).send(b);
    expect((await run(runBody())).body.reason).toBe('peer-disabled');
    expect((await run({ ...runBody(), kind: 'main-arbitration', pr: 0, headSha: sha('b'), smallPeerTrial: policy })).status).toBe(400);
    expect((await run({ ...runBody(), smallPeerTrial: { ...policy, e2e: 3 } })).status).toBe(400);
    expect((await run({ ...runBody(), smallPeerTrial: { ...policy, unitWorkers: 1 } })).body.reason).toBe('peer-disabled');
    expect((await run({ ...runBody(), smallPeerTrial: { ...policy, floorBytes: 9999 } })).body.reason).toBe('peer-disabled');
    expect((await request(url).post('/local-verify/peer-trial-lease').set(headers).send({
      attemptId: ATT, leaseEpoch: 7, coordinatorMachineId: 'coord',
    })).status).toBe(409);
    p.svc.setPeerWiring({ smallPeerTrial: () => null });
    expect((await run(runBody())).body.reason).toBe('peer-disabled');
    expect(p.children).toHaveLength(0);
    p.svc.shutdown();
  });

  it('refuses a new peer attempt over HTTP while installed bytes still await a restart', async () => {
    const p = peerService();
    let activation: string | null = new Date().toISOString();
    p.svc.setUpdatePendingProvider(() => updatePendingFromAutoUpdater({
      config: { autoApply: false }, pendingUpdate: null, coalescingUntil: null,
      pendingUpdateDetectedAt: null, restartDeferral: null, updateActivationPendingSince: activation,
    }, []));
    const url = await listen(appFor(ctx(p.stateDir, p.svc, false)));
    const headers = { Authorization: `Bearer ${AUTH}`, 'X-Instar-AgentId': 'echo' };
    expect((await request(url).get('/local-verify/peer-status').set(headers)).body.slotBusy).toBe(true);
    expect((await request(url).post('/local-verify/peer-run').set(headers).send(runBody())).body)
      .toMatchObject({ ok: false, reason: 'peer-busy' });
    expect(p.children).toHaveLength(0);

    activation = null; // A new process has activated the installed version.
    expect((await request(url).get('/local-verify/peer-status').set(headers)).body.slotBusy).toBe(false);
    expect((await request(url).post('/local-verify/peer-run').set(headers).send(runBody())).status).toBe(202);
    expect(p.children).toHaveLength(1);
    p.svc.shutdown();
  });

  it('authenticates diagnosis routes and accepts only an exact, current peer request', async () => {
    const p = peerService();
    await p.svc.wireFailedFileDiagnosis(() => 'auto', makeDiagnosisPeerClient(AUTH, 'echo'));
    const url = await listen(appFor(ctx(p.stateDir, p.svc, false)));
    const client = makeDiagnosisPeerClient(AUTH, 'echo');
    const target = { machineId: 'peer1', url };
    const body = { repo: REPO, pr: 3, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main',
      verifierVersion: '1.0.0', policyHash: computePolicyHash(), failedFiles: ['tests/unit/localVerify/record.test.ts'],
      attemptId: ATT, coordinatorMachineId: 'coord', leaseEpoch: 7 };
    expect((await request(url).get('/local-verify/peer-diagnosis-status')).status).toBe(401);
    expect(await client.status(target)).toMatchObject({ enabled: true, busy: false });
    expect((await request(url).post('/local-verify/peer-diagnose').set('Authorization', `Bearer ${AUTH}`)
      .send({ ...body, leaseEpoch: 8 })).status).toBe(409);
    expect(await client.diagnose(target, body)).toEqual({ accepted: true });
    expect(p.children).toHaveLength(1);
    expect(await client.result(target, ATT)).toEqual({ state: 'running' });
    p.svc.shutdown();
  });

  it('preempts a diagnosis admitted while full-verify PR validation was waiting', async () => {
    let release!: (view: PrView | null) => void;
    let reads = 0;
    const currentView: PrView = { author: { login: 'EchoOfDawn' }, isCrossRepository: false,
      headRefName: 'echo/x', headRefOid: sha('a'), baseRefName: 'main', baseRefOid: sha('b') };
    const p = peerService(async () => ++reads === 1
      ? new Promise((resolve) => { release = resolve; }) : currentView);
    await p.svc.wireFailedFileDiagnosis(() => 'auto', makeDiagnosisPeerClient(AUTH, 'echo'));
    const url = await listen(appFor(ctx(p.stateDir, p.svc, false)));
    const full = request(url).post('/local-verify/peer-run').set('Authorization', `Bearer ${AUTH}`).send(runBody());
    const fullPromise = full.then((r) => r);
    for (let i = 0; i < 100 && !release; i++) await new Promise((r) => setTimeout(r, 5));
    expect(release).toBeTypeOf('function');
    const diagnosis = { repo: REPO, pr: 3, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main',
      verifierVersion: '1.0.0', policyHash: computePolicyHash(), failedFiles: ['tests/unit/localVerify/record.test.ts'],
      attemptId: 'd'.repeat(32), coordinatorMachineId: 'coord', leaseEpoch: 7 };
    expect((await request(url).post('/local-verify/peer-diagnose').set('Authorization', `Bearer ${AUTH}`)
      .send(diagnosis)).status).toBe(202);
    expect(p.children).toHaveLength(1);
    release(currentView);
    expect((await fullPromise).status).toBe(202);
    expect(p.children).toHaveLength(2);
    expect(p.svc.diagnosisPeerStatus().busy).toBe(true); // full verify owns capacity now
    expect(p.svc.diagnosisPeerResult(diagnosis.attemptId)).toEqual({ state: 'unknown' }); // tombstoned
    p.svc.shutdown();
  });
  it('dispatches over real HTTP while an unrelated suite occupies the coordinator slot', async () => {
    const p = peerService();
    p.svc.setPeerWiring({ signer: TEST_PEER_SIGNER }); // SEC-113 D1: the peer signs, and reports its key in peer-status
    const url = await listen(appFor(ctx(p.stateDir, p.svc, false)));
    const stateDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvpeercoord-')));
    dirs.push(stateDir);
    const localStarts: number[] = [];
    const svc = new LocalVerifyService({
      repo: REPO, stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
      verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js',
      remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'coord', nodeVersion: 'v24',
      protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' }, nice: false,
    }, {
      prView: async (pr) => pr === 3 ? { author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: sha('a'), baseRefName: 'main', baseRefOid: sha('b') } : null,
      isPrOpen: async () => true, baseHead: async () => sha('b'),
      spawnRun: () => { localStarts.push(1); throw new Error('local slot is occupied'); },
      isGroupAlive: () => false, killGroup: () => {}, readProcessArgs: async () => null,
      foreignSuiteHolders: () => [{ pid: 42_001 }], setSuitePriority: () => {},
    });
    svc.setPeerWiring({
      peers: () => [{ machineId: 'peer1', url }], client: makePeerClient(AUTH, 'echo'),
      lease: { holdsLease: () => true, leaseEpoch: () => 7, holderMachineId: () => 'coord' },
      keyLookupFactory: () => TEST_PEER_PINS, // SEC-113 D1: the coordinator has peer1's key pinned
    });
    expect((await svc.request(3)).ok).toBe(true);
    for (let i = 0; i < 200 && svc.snapshot().peers.reserved[0]?.state !== 'accepted'; i++) {
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(localStarts).toHaveLength(0);
    expect(p.children).toHaveLength(1);
    expect(svc.snapshot().peers.reserved).toEqual([expect.objectContaining({ pr: 3, state: 'accepted' })]);
    svc.shutdown();
  });

  it('the coordinator\'s real client reads status, dispatches, reads the result and cancels over HTTP', async () => {
    const p = peerService();
    const url = await listen(appFor(ctx(p.stateDir, p.svc, false)));
    const client = makePeerClient(AUTH, 'echo');
    const peer = { machineId: 'peer1', url };
    expect((await request(url).get('/local-verify/peer-status')).status).toBe(401);
    expect((await request(url).get('/local-verify/peer-status').set('Authorization', 'Bearer wrong-token')).status).toBe(403);
    expect(await makePeerClient('wrong-token', 'echo').status(peer)).toBeNull();
    expect(await makePeerClient(AUTH, 'wrong-agent').status(peer)).toBeNull();
    expect(await client.status(peer)).toMatchObject({ inFlight: null, verifierVersion: '1.0.0', policyHash: computePolicyHash(), slotBusy: false });
    expect(await client.run(peer, runBody())).toEqual({ ok: true, attemptId: ATT });
    expect(p.children).toHaveLength(1);
    expect(await client.status(peer)).toMatchObject({ inFlight: { attemptId: ATT, pr: 3 }, slotBusy: true });
    expect(await client.result(peer, ATT)).toEqual({ state: 'running' });
    expect(await client.result(peer, 'd'.repeat(32))).toEqual({ state: 'unknown' });
    expect(await makePeerClient('wrong-token', 'echo').cancel(peer, ATT)).toBe(false); // refused: nothing is cancelled
    expect(await client.result(peer, ATT)).toEqual({ state: 'running' });
    expect(await client.cancel(peer, ATT)).toBe(true);
    // The fake child has not exited. An unknown result alone cannot release its slot.
    expect(await client.result(peer, ATT)).toEqual({ state: 'unknown' });
    expect(await client.status(peer)).toMatchObject({ inFlight: null, slotBusy: true });
    expect(await client.run(peer, runBody())).toEqual({ ok: false, reason: 'attempt-cancelled' });
  });

  it('never converts missing peer activity evidence to an idle slot', async () => {
    const api = express();
    let complete = false;
    api.get('/local-verify/peer-status', (_req, res) => {
      res.json({ slotBusy: false, policyHash: computePolicyHash(), verifierVersion: '1.0.0', ...(complete ? { inFlight: null } : {}) });
    });
    const client = makePeerClient(AUTH, 'echo');
    const peer = { machineId: 'peer1', url: await listen(api) };
    expect(await client.status(peer)).toBeNull();
    complete = true;
    expect(await client.status(peer)).toMatchObject({ inFlight: null, slotBusy: false });
  });

  it('rejects malformed slot identifiers before running a child or cancelling an attempt', async () => {
    const p = peerService();
    const url = await listen(appFor(ctx(p.stateDir, p.svc, false)));
    const headers = { Authorization: `Bearer ${AUTH}`, 'X-Instar-AgentId': 'echo' };
    for (const slotId of [null, false, '0', '1', -1, 2, 0.5, [1], {}]) {
      expect((await request(url).post('/local-verify/peer-run').set(headers).send({ ...runBody(), slotId })).status).toBe(400);
      expect((await request(url).post('/local-verify/peer-cancel').set(headers).send({ attemptId: ATT, slotId })).status).toBe(400);
    }
    for (const value of ['', '00', '1.0', '2', '0&slotId=1']) {
      expect((await request(url).get(`/local-verify/peer-result?attemptId=${ATT}&slotId=${value}`).set(headers)).status).toBe(400);
    }
    for (const slotId of [0, 1]) {
      const reply = await request(url).post('/local-verify/peer-run').set(headers).send({ ...runBody(), slotId });
      expect(reply.body).toMatchObject({ ok: false, reason: 'invalid-request' });
    }
    expect(p.children).toHaveLength(0);
    expect((await request(url).post('/local-verify/peer-run').set(headers).send(runBody())).status).toBe(202);
    p.svc.shutdown();
  });

  it('routes a PR and main independently and cancels only the matching slot and attempt', async () => {
    const p = peerService(undefined, 'peer1', 2);
    p.svc.setPeerWiring({ signer: TEST_PEER_SIGNER });
    const url = await listen(appFor(ctx(p.stateDir, p.svc, false)));
    const client = makePeerClient(AUTH, 'echo');
    const peer = { machineId: 'peer1', url };
    const main = { ...runBody(), attemptId: 'd'.repeat(32), kind: 'main' as const, pr: 0, headSha: sha('b'), slotId: 1 as const };
    expect((await client.status(peer))?.slots).toMatchObject([{ slotId: 0, busy: false }, { slotId: 1, busy: false }]);
    expect(await client.run(peer, { ...runBody(), slotId: 0 })).toMatchObject({ ok: true, attemptId: ATT, slotId: 0 });
    // Only a byte-equivalent request in the same slot is an idempotent retry.
    expect(await client.run(peer, { ...runBody(), slotId: 0 })).toMatchObject({ ok: true, attemptId: ATT, slotId: 0 });
    expect(await client.run(peer, { ...runBody(), slotId: 1 })).toMatchObject({ ok: false, reason: 'invalid-request' });
    expect(await client.run(peer, { ...runBody(), slotId: 0, headSha: sha('e') })).toMatchObject({ ok: false, reason: 'invalid-request' });
    expect(await client.run(peer, main)).toMatchObject({ ok: true, attemptId: main.attemptId, slotId: 1 });
    expect(p.children).toHaveLength(2);
    expect((await client.status(peer))?.slots).toMatchObject([
      { slotId: 0, busy: true, inFlight: { attemptId: ATT } },
      { slotId: 1, busy: true, inFlight: { attemptId: main.attemptId } },
    ]);
    await client.cancel(peer, ATT, 1);
    await client.cancel(peer, ATT);
    expect((await client.result(peer, ATT, 0))?.state).toBe('running');
    expect((await client.result(peer, ATT, 1))?.state).not.toBe('running');
    expect((await client.result(peer, ATT))?.state).not.toBe('running');
    await client.cancel(peer, ATT, 0);
    expect((await client.result(peer, ATT, 0))?.state).not.toBe('running');
    expect((await client.result(peer, main.attemptId, 1))?.state).toBe('running');
    p.svc.shutdown();
  });

  it('preserves the exact signed answer and slot through the HTTP client', async () => {
    const peer = { machineId: 'peer1', url: 'http://peer.test' };
    for (const slotId of [0, 1] as const) {
      const digest = requestDigest({ ...runBody(), slotId });
      const body = { record: { attempt: { id: ATT } }, requestDigest: digest, slotId };
      const sig = signPeerResult(TEST_PEER_SIGNER, body);
      const client = makePeerClient(AUTH, 'echo', async () => Response.json({ state: 'done', ...body, sig }));
      const result = await client.result(peer, ATT, slotId);
      if (result?.state !== 'done' || !result.raw) throw new Error('Missing raw peer answer');
      expect(verifyPeerResult(result.raw, { peerMachineId: peer.machineId, requestDigest: digest, slotId },
        TEST_PEER_PINS, Date.now())).toBeNull();
    }
  });

  it('refuses an old peer or another slot echoing only the right attempt', async () => {
    const peer = { machineId: 'peer1', url: 'http://peer.test' };
    for (const slotId of [undefined, 1, '0']) {
      const client = makePeerClient(AUTH, 'echo', async () => Response.json({ ok: true, attemptId: ATT, slotId }, { status: 202 }));
      expect(await client.run(peer, { ...runBody(), slotId: 0 })).toBeNull();
      for (const state of ['running', 'done']) {
        const reader = makePeerClient(AUTH, 'echo', async () => Response.json({ state, record: {}, slotId }));
        expect(await reader.result(peer, ATT, 0)).toBeNull();
      }
    }
  });

  it('a main verify travels the same routes: accepted in its exact shape, started as a main run, refused when malformed', async () => {
    const p = peerService();
    const url = await listen(appFor(ctx(p.stateDir, p.svc, false)));
    const client = makePeerClient(AUTH, 'echo');
    const peer = { machineId: 'peer1', url };
    // The peer's own read of main is sha('b') (the harness's baseHead): that is the head to verify.
    const mainBody = { ...runBody(), pr: 0, headSha: sha('b'), baseSha: sha('b'), kind: 'main' as const };
    const headers = { Authorization: `Bearer ${AUTH}`, 'X-Instar-AgentId': 'echo' };
    // A main body with a PR number, or a PR body with number 0, is not a request at all.
    expect((await request(url).post('/local-verify/peer-run').set(headers).send({ ...mainBody, pr: 3 })).status).toBe(400);
    expect((await request(url).post('/local-verify/peer-run').set(headers).send({ ...runBody(), pr: 0 })).status).toBe(400);
    // A head main does not contain is refused before anything starts.
    expect(await client.run(peer, { ...mainBody, attemptId: 'e'.repeat(32), headSha: sha('9'), baseSha: sha('9') })).toEqual({ ok: false, reason: 'head-moved' });
    expect(p.children).toHaveLength(0);
    expect(await client.run(peer, mainBody)).toEqual({ ok: true, attemptId: ATT });
    expect(p.children).toHaveLength(1);
    const input = JSON.parse(fs.readFileSync(p.children[0], 'utf-8'));
    expect(input).toMatchObject({ pr: 0, kind: 'main', headSha: sha('b'), baseSha: sha('b'), attempt: { id: ATT, coordinatorMachineId: 'coord', leaseEpoch: 7 } });
    expect(await client.status(peer)).toMatchObject({ inFlight: { attemptId: ATT, pr: 0 }, slotBusy: true });
    expect(await client.result(peer, ATT)).toEqual({ state: 'running' });
    p.svc.shutdown();
  });

  it('deadlineScale (CMT-2085 D1): 2 is accepted and reaches the run child with the scaled deadlines and the same policy hash; 3 is a 400', async () => {
    const headers = { Authorization: `Bearer ${AUTH}`, 'X-Instar-AgentId': 'echo' };
    const input = (file: string) => JSON.parse(fs.readFileSync(file, 'utf-8')) as { deadlineScale?: number; deadlines?: { lanes: Record<string, number>; totalActiveMs: number }; policyHash: string };
    const p = peerService();
    const url = await listen(appFor(ctx(p.stateDir, p.svc, false)));
    expect((await request(url).post('/local-verify/peer-run').set(headers).send({ ...runBody(), deadlineScale: 3 })).status).toBe(400);
    expect(p.children).toHaveLength(0);
    expect((await request(url).post('/local-verify/peer-run').set(headers).send({ ...runBody(), deadlineScale: 2 })).status).toBe(202);
    expect(p.children).toHaveLength(1);
    const child = input(p.children[0]);
    expect(child.deadlineScale).toBe(2);
    expect(child.deadlines).toMatchObject({
      totalActiveMs: 2 * LOCAL_VERIFY_DEADLINES.totalActiveMs,
      lanes: {
        unit: 2 * LOCAL_VERIFY_DEADLINES.lanes.unit,
        integration: 2 * LOCAL_VERIFY_DEADLINES.lanes.integration,
        e2e: 2 * LOCAL_VERIFY_DEADLINES.lanes.e2e,
      },
    });
    expect(child.policyHash).toBe(runBody().policyHash);
    p.svc.shutdown();
  });

  it('a peer-run request with the import-related fields is accepted over HTTP and reaches the run child; a malformed one is refused whole (spec local-verify-import-related-rerun.md)', async () => {
    const headers = { Authorization: `Bearer ${AUTH}`, 'X-Instar-AgentId': 'echo' };
    const test = { test: 's flaky', at: '2026-10-20T09:00:00.000Z', line: 'Error: main boom', setHash: 'ab'.repeat(32), runLog: 'cd'.repeat(16) + '.log' };
    const isolation = { allowed: true, notCleanOnGreenMain: [], importRelatedRerun: true, flakyOnMain: [{ file: 'tests/unit/x.test.ts', tests: [test] }] };
    const childIsolation = (file: string) => (JSON.parse(fs.readFileSync(file, 'utf-8')) as { isolation: unknown }).isolation;

    // The peer's own switch is on: the coordinator's block reaches the run child as sent.
    const on = peerService();
    on.svc.setImportRelatedRerunEnabled(() => true);
    const urlOn = await listen(appFor(ctx(on.stateDir, on.svc, false)));
    expect((await request(urlOn).post('/local-verify/peer-run').set(headers).send({ ...runBody(), isolation })).status).toBe(202);
    expect(on.children).toHaveLength(1);
    expect(childIsolation(on.children[0])).toEqual(isolation);
    on.svc.shutdown();

    // The peer's own switch is off (the default): accepted, and the rule is passed off with an empty list.
    const off = peerService();
    const urlOff = await listen(appFor(ctx(off.stateDir, off.svc, false)));
    expect((await request(urlOff).post('/local-verify/peer-run').set(headers).send({ ...runBody(), isolation })).status).toBe(202);
    expect(childIsolation(off.children[0])).toEqual({ allowed: true, notCleanOnGreenMain: [], importRelatedRerun: false, flakyOnMain: [] });
    off.svc.shutdown();

    // Malformed: an unknown key inside isolation, a list over its bound, a name over its bound. Each is a 400 and starts nothing.
    const bad = peerService();
    bad.svc.setImportRelatedRerunEnabled(() => true);
    const urlBad = await listen(appFor(ctx(bad.stateDir, bad.svc, false)));
    for (const broken of [
      { ...isolation, surprise: true },
      { ...isolation, flakyOnMain: Array.from({ length: 201 }, (_, i) => ({ file: `tests/unit/f${i}.test.ts`, tests: [test] })) },
      { ...isolation, flakyOnMain: [{ file: 'tests/unit/x.test.ts', tests: [{ ...test, test: 'n'.repeat(301) }] }] },
      { ...isolation, importRelatedRerun: 'yes' },
    ]) {
      expect((await request(urlBad).post('/local-verify/peer-run').set(headers).send({ ...runBody(), isolation: broken })).status).toBe(400);
    }
    expect(bad.children).toHaveLength(0);
    bad.svc.shutdown();
  });

  it('the lease holder refuses peer-run; a malformed body is a 400; a bad attempt id is a 400', async () => {
    const p = peerService();
    const holder = appFor(ctx(p.stateDir, p.svc, true));
    const r = await request(holder).post('/local-verify/peer-run').set('Authorization', `Bearer ${AUTH}`).send(runBody());
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ ok: false, reason: 'is-lease-holder' });
    const standby = appFor(ctx(p.stateDir, p.svc, false));
    expect((await request(standby).post('/local-verify/peer-run').set('Authorization', `Bearer ${AUTH}`).send({ pr: 3 })).status).toBe(400);
    expect((await request(standby).get('/local-verify/peer-result?attemptId=xyz').set('Authorization', `Bearer ${AUTH}`)).status).toBe(400);
  });

  it('a peer-only service answers the coordinator routes as the standby it is (409), and peer-status works', async () => {
    const p = peerService();
    const a = appFor(ctx(p.stateDir, p.svc, false));
    expect((await request(a).get('/local-verify').set('Authorization', `Bearer ${AUTH}`)).status).toBe(409);
    expect((await request(a).get('/local-verify/peer-status').set('Authorization', `Bearer ${AUTH}`)).body).toMatchObject({ enabled: true, inFlight: null });
  });
});
