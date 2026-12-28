// safe-fs-allow: test file — SafeFsExecutor owns the isolated fixture directory.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { generateSigningKeyPair, sign } from '../../src/core/MachineIdentity.js';
import { signerKeyHashOf, type MachineSigner } from '../../src/core/AppRecordSignatures.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { LocalVerifyService, LocalVerifyServiceSeams } from '../../src/localVerify/LocalVerifyService.js';
import { buildLocalVerifyService, wireLocalVerifyPeers, wireLocalVerifySwitches } from '../../src/localVerify/localVerifyWiring.js';
import type { PeerRunRequest, PeerTarget } from '../../src/localVerify/peer.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';

export const auth = 'local-pair-test';
export const main = 'b'.repeat(40);
export const head = (pr: number) => (pr === 1 ? 'a' : 'c').repeat(40);
const keys = generateSigningKeyPair();
const signerKeyHash = signerKeyHashOf(keys.publicKey);
const signer: MachineSigner = {
  machineId: () => 'm5', signerKeyHash: () => signerKeyHash,
  sign: payload => ({ machineId: 'm5', signerKeyHash, sig: sign(payload, keys.privateKey) }),
};

type Endpoint = { app: express.Express; service: LocalVerifyService; seams: LocalVerifyServiceSeams };
type PairFixture = {
  worker: Endpoint;
  coordinator: Endpoint;
  target: PeerTarget;
  offers: PeerRunRequest[];
  armedBeforeSend: string[];
  inputs: Array<{ slotId: number; attemptId: string; pr: number }>;
  journal: string;
  permit: (repairs: number[]) => void;
};

/** Real boot, production config readers, peer client and authenticated loopback routes.
 * Replace GitHub, repository predictions, machine readings and process creation. */
export async function withPairFixture(mode: 'on' | 'off' | 'paused', check: (f: PairFixture) => Promise<void>) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pair-credit-')));
  // A stall over five seconds would close the idle connection, and the next status reading would be lost.
  const server = http.createServer({ keepAliveTimeout: 0 });
  const services: LocalVerifyService[] = [];
  const offers: PeerRunRequest[] = [];
  const armedBeforeSend: string[] = [];
  const inputs: PairFixture['inputs'] = [];
  const journal = path.join(root, 'studio', '.instar', 'state', 'local-verify', 'pair-credit');
  const target: PeerTarget = { machineId: 'm5', url: '', slots: 2 };
  const now = new Date().toISOString();

  async function build(machineId: 'studio' | 'm5'): Promise<Endpoint> {
    const holds = machineId === 'studio';
    const home = path.join(root, machineId);
    const stateDir = path.join(home, '.instar');
    const lv = path.join(stateDir, 'state', 'local-verify');
    fs.mkdirSync(lv, { recursive: true });
    if (holds) {
      fs.mkdirSync(path.join(home, '.git'));
      fs.mkdirSync(path.join(home, 'scripts'));
      fs.writeFileSync(path.join(home, 'scripts', 'safe-merge.mjs'), '// fixture\n');
      fs.writeFileSync(path.join(lv, 'main-health.json'), JSON.stringify({
        v: 1, machineId, state: 'healthy', redHead: null, lastGreenHead: main, lastGreenAt: now, reason: 'green', updatedAt: now,
      }));
      fs.writeFileSync(path.join(lv, 'peer-trust.json'), JSON.stringify({
        v: 1, holding: { holder: 'studio', epoch: 8 }, anchor: { head: main, finishedAt: now },
        notLocallyVerifiedAt: null, locallyVerified: [main], peerMainGreens: [], quarantine: {}, arbitration: null, durations: [],
      }));
    }
    const built = buildLocalVerifyService({
      config: { enabled: true, performanceCores: false, peer: { enabled: !holds, slots: 2 } },
      stateDir, machineId, repo: 'JKHeadley/instar', expectedGhLogin: 'EchoOfDawn', repoPath: home,
      agentHome: home, mainEntry: path.resolve(__dirname, '../../src/localVerify/runVerifyMain.ts'), reapDeps: null,
    });
    const service = built.service;
    if (!service) throw Error(String(built.reason));
    services.push(service);
    const seams = (service as unknown as { seams: LocalVerifyServiceSeams }).seams;
    seams.prView = async pr => ({ author: { login: 'EchoOfDawn' }, isCrossRepository: false,
      headRefName: 'echo/pr-' + pr, headRefOid: head(pr), baseRefName: 'main', baseRefOid: main });
    seams.baseHead = async () => main;
    seams.readMainForDispatch = async () => main;
    seams.prospectiveMergeTree = async () => null;
    seams.compareMainHeads = async () => null;
    seams.releasePreviewDelta = async () => null;
    seams.commitInfo = async () => null;
    seams.firstPartHistory = async () => null;
    seams.squashLanding = async () => null;
    seams.squashAuditInputsUnchanged = async () => false;
    seams.mergedPr = async () => false;
    seams.mergedPrOnMain = async () => false;
    delete seams.releaseProof;
    delete seams.independentMergeTree;
    seams.isPrOpen = async () => true;
    seams.listOpenPrs = async () => new Set([1, 2]);
    seams.isAncestor = async () => false;
    seams.proveIndependent = async () => true;
    seams.predictTrain = async s => ({ ...s, prefix: [
      { ...s.cars[0], baseSha: main, commit: '4'.repeat(40), tree: '5'.repeat(40) },
      { ...s.cars[1], baseSha: '4'.repeat(40), commit: '6'.repeat(40), tree: '7'.repeat(40) },
    ] });
    seams.foreignSuiteHolders = () => holds ? [{ pid: 9001 }] : [];
    seams.peerSlotMemory = async () => 64 * 1024 ** 3;
    seams.peerSlotCapacity = () => true;
    seams.suiteCapacity = () => 2;
    seams.setSuitePriority = () => {};
    seams.isPidAlive = () => false;
    seams.isGroupAlive = () => false;
    seams.killGroup = () => {};
    seams.readProcessArgs = async () => null;
    seams.spawnRun = ({ args }) => {
      if (holds) throw Error('Unexpected coordinator start');
      inputs.push(JSON.parse(fs.readFileSync(args[args.indexOf('--input') + 1], 'utf8')));
      return { pid: 92000 + inputs.length, exited: new Promise(() => {}) };
    };
    const values: Record<string, unknown> = {
      'monitoring.localVerify.peer.enabled': !holds,
      'monitoring.localVerify.peers': holds ? [target] : [],
      'monitoring.localVerify.routineMainDispatch': { enabled: true, preferredPeerMachineId: 'm5',
        reserveOrdinaryForPreferredPeer: true, train: { enabled: true, machineId: 'm5', predict: false } },
    };
    const liveConfig = { get: <T,>(key: string, fallback: T): T => key in values ? values[key] as T : fallback };
    const lease = { holdsLease: () => holds, holderMachineId: () => 'studio', leaseEpoch: () => 8 };
    // The server installs live switches before boot and attaches peers afterwards.
    wireLocalVerifySwitches(service, liveConfig);
    await service.boot();
    wireLocalVerifyPeers(service, { liveConfig, lease, stateDir, authToken: auth, agentId: 'echo',
      peerFit: () => ({ eligible: true, reason: 'ok', score: 1,
        reading: { cpuIdlePctWindow: 50, loadPerCore: 0.5, chargePts: 0, loadThreshold: 1 } }) });
    service.setPeerWiring({ signer: holds ? null : signer, keyLookupFactory: () => (id, hash) =>
      id === 'm5' && hash === signerKeyHash ? { status: 'ok', publicKeyPem: keys.publicKey } : { status: 'unknown' } });
    const app = express();
    app.use(express.json());
    app.use(authMiddleware(() => auth, 'echo'));
    if (!holds) app.post('/local-verify/peer-run', (req, _res, next) => {
      offers.push(req.body);
      // Observe the reservation at the wire boundary, before the worker can accept.
      const file = path.join(journal, 'outcome-1.json');
      if (req.body.stackPin && fs.existsSync(file)) {
        const row = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (row.sendArmed === true) armedBeforeSend.push(row.childAttemptId);
      }
      next();
    });
    app.use(createRoutes({
      config: { projectName: 'echo', projectDir: home, stateDir, port: 0 }, startTime: new Date(),
      sessionManager: { listRunningSessions: () => [] }, state: { getJobState: () => null, getSession: () => null },
      scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
      updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
      publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
      triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null, discoveryEvaluator: null,
      greenPrAutoMerger: null, guardLatchStore: null, localVerify: service, localVerifyStatus: null,
      coordinator: { holdsLease: lease.holdsLease, getSyncStatus: () => ({ leaseHolder: 'studio', leaseEpoch: 8 }) },
    } as unknown as RouteContext));
    return { app, service, seams };
  }

  try {
    const worker = await build('m5');
    server.on('request', worker.app);
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw Error('Expected a loopback port');
    target.url = 'http://127.0.0.1:' + addr.port;
    const { policyHash, verifierVersion } = worker.service.peerStatus();
    const permit = (repairs: number[]) => {
      fs.mkdirSync(journal, { recursive: true });
      fs.writeFileSync(path.join(journal, 'permission.json'), JSON.stringify({
        activationId: 'trial', coordinator: 'studio', machineId: 'm5', generation: 1,
        enabled: true, repairs, leaseEpoch: 8, policyHash, verifierVersion,
      }));
    };
    if (mode !== 'off') permit(mode === 'paused' ? [3] : []);
    const coordinator = await build('studio');
    coordinator.service.noteMainHead(main, false);
    await coordinator.service.tick();
    await check({ worker, coordinator, target, offers, armedBeforeSend, inputs, journal, permit });
  } finally {
    for (const service of services.reverse()) service.shutdown();
    if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()));
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'pairCreditHarness.ts' });
  }
}
