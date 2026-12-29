// safe-fs-allow: test file — SafeFsExecutor owns the isolated fixture directory.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import * as signatures from '../../src/core/AppRecordSignatures.js';
import { vi } from 'vitest';
import { waitFor } from './setup.js';
import * as seamFactory from '../../src/localVerify/serviceSeams.js';
import { generateSigningKeyPair, sign } from '../../src/core/MachineIdentity.js';
import { signerKeyHashOf, type MachineKeyLookup, type MachineSigner } from '../../src/core/AppRecordSignatures.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { LocalVerifyService, LocalVerifyServiceSeams } from '../../src/localVerify/LocalVerifyService.js';
import { buildLocalVerifyService, wireLocalVerifyPeers, wireLocalVerifySwitches } from '../../src/localVerify/localVerifyWiring.js';
import { PEER_LIMITS } from '../../src/localVerify/peer.js';
import { MAIN_VERIFY_LIMITS } from '../../src/localVerify/mainHealth.js';
import { computeInventory } from '../../src/localVerify/inventory.js';
import { evaluateRun } from '../../src/localVerify/laneReport.js';
import { createRentalSigner } from '../../src/localVerify/rentalEvidence.js';
import { runRental } from '../../src/localVerify/rentalRunner.js';
import type { SplitAssignment, SplitReport } from '../../src/localVerify/splitEvidence.js';
import type { VerifyRunInput } from '../../src/localVerify/orchestrator.js';
import type { PeerRunRequest, PeerTarget } from '../../src/localVerify/peer.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';

export const auth = 'ordered-full-peers-test';
export const landed = '9'.repeat(40);
export const main = 'b'.repeat(40);
export const bases = [main, landed, 'f'.repeat(40), '10'.repeat(20)];
export const head = (pr: number) => ['a', 'c', 'd', 'e'][pr - 1].repeat(40);

type WorkerId = 'm5' | 'm5b';
type Mode = 'rental-error' | 'rental-retried' | 'rental-retried-before' | 'rental-main' | 'rental' | 'unbooked' | 'two-predecessors' | 'three-predecessors' | 'no-injection' | 'distinct' | 'same-key' | 'busy-at-start' | 'busy-during-prediction';
type Endpoint = { app: express.Express; service: LocalVerifyService; seams: LocalVerifyServiceSeams };
type OrderedFixture = {
  worker: Endpoint;
  second: Endpoint;
  coordinator: Endpoint;
  target: PeerTarget;
  secondTarget: PeerTarget;
  receipts: Array<{ machineId: WorkerId; body: PeerRunRequest }>;
  armedBeforeSend: string[];
  journal: string;
  settle: (pr: number, tree: string) => void | Promise<void>;
  landFirst: () => void;
  landSecond: () => void;
};

export type LocalMode = 'ready' | 'busy' | 'low-disk' | 'missing-activation' | 'wrong-verifier'
  | 'one-predecessor' | 'two-predecessors' | 'too-long' | 'too-short' | 'extra-opening' | 'no-signer' | 'missing-vacancy';
export type LocalFixture = Omit<OrderedFixture, 'second' | 'secondTarget'> & {
  lookup: MachineKeyLookup;
  reboot: (image: string) => Promise<Endpoint>;
  advanceClock: (ms: number) => void;
  advanceMain: (index: 1 | 2 | 3, schedule?: boolean) => void;
  localRuns: Array<{ input: VerifyRunInput; token: string; pid: number; digest: string; armedAtSpawn: boolean }>;
};

export async function withOrderedPeers(mode: Mode, check: (f: OrderedFixture & Pick<LocalFixture, 'reboot' | 'advanceMain'>) => Promise<void>) {
  return withServices(mode, undefined, async f => {
    if (!f.second) throw Error('Missing remote worker');
    await check({ ...f, second: f.second });
  });
}

export async function withLocalHelper(mode: LocalMode, check: (f: LocalFixture) => Promise<void>) {
  return withServices('distinct', mode, check);
}

/** Real boot, production config readers, peer client and authenticated loopback routes.
 * Replace GitHub, repository predictions, machine readings and process creation. */
async function withServices(mode: Mode, local: LocalMode | undefined,
  check: (f: LocalFixture & { second?: Endpoint; secondTarget: PeerTarget }) => Promise<void>) {
  const localRuns: LocalFixture['localRuns'] = [];
  const rental = mode === 'rental-error' || mode === 'rental-main' || mode === 'rental-retried' || mode === 'rental-retried-before' || mode === 'rental' || mode === 'unbooked';
  // These cases credit main itself, so main first needs a green run of its own.
  const ownMain = !!local || mode === 'rental-retried' || mode === 'rental-retried-before';
  let baseline = ownMain;
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ordered-peers-')));
  const servers: http.Server[] = [];
  const services: LocalVerifyService[] = [];
  const receipts: OrderedFixture['receipts'] = [];
  const armedBeforeSend: string[] = [];
  const journal = path.join(root, 'studio', '.instar', 'state', 'local-verify', 'ordered-credit');
  const target: PeerTarget = { machineId: 'm5', url: '', ...(local || rental ? {} : { slots: 2 as const }) };
  const secondTarget: PeerTarget = { machineId: 'm5b', url: '', ...(rental ? {} : { slots: 2 as const }) };
  const first = generateSigningKeyPair();
  const keys = new Map([
    ['m5', first],
    ['m5b', mode === 'same-key' ? first : generateSigningKeyPair()],
  ]);
  if (local && local !== 'no-signer') keys.set('studio', generateSigningKeyPair());
  const lookup: MachineKeyLookup = (id, hash) => {
    const pinned = keys.get(id);
    return pinned && hash === signerKeyHashOf(pinned.publicKey)
      ? { status: 'ok', publicKeyPem: pinned.publicKey } : { status: 'unknown' };
  };
  const now = new Date().toISOString();
  const predecessors = local
    ? local === 'one-predecessor' ? 1 : local === 'two-predecessors' ? 2 : 3
    : mode === 'two-predecessors' ? 2 : mode === 'three-predecessors' ? 3 : 1;
  const finishes = new Map<number, (tree: string) => void | Promise<void>>();
  let currentMain = main;
  const depth = () => bases.indexOf(currentMain);
  let elapsed = 0;
  const clock = () => Date.now() + elapsed;
  const settle = (pr: number, tree: string) => {
    const finish = finishes.get(pr);
    if (!finish) throw Error('No worker child for change ' + pr);
    if (!baseline) elapsed += PEER_LIMITS.pollMs + 1;
    finishes.delete(pr);
    return finish(tree);
  };

  async function build(machineId: 'studio' | WorkerId, image?: string): Promise<Endpoint> {
    const holds = machineId === 'studio';
    const home = image ?? path.join(root, machineId);
    const stateDir = path.join(home, '.instar');
    const lv = path.join(stateDir, 'state', 'local-verify');
    fs.mkdirSync(lv, { recursive: true });
    if (rental && mode !== 'unbooked' && machineId === 'm5b') {
      const controller = path.join(home, 'controller');
      fs.writeFileSync(controller, '#!/bin/sh\nexit 1\n', { mode: 0o700 });
      fs.writeFileSync(path.join(lv, 'rental-booking.json'), JSON.stringify({
        v: 1, generation: 1, untilMs: Date.now() + 3600000, controller,
        macFiles: ['tests/unit/mac.test.ts'],
      }), { mode: 0o600 });
    }
    if (holds) {
      fs.mkdirSync(path.join(home, '.git'), { recursive: true });
      fs.mkdirSync(path.join(home, 'scripts'), { recursive: true });
      fs.writeFileSync(path.join(home, 'scripts', 'safe-merge.mjs'), '// fixture\n');
      if (!image) fs.writeFileSync(path.join(lv, 'main-health.json'), JSON.stringify({
        v: 1, machineId, state: 'healthy', redHead: null, lastGreenHead: main, lastGreenAt: now, reason: 'green', updatedAt: now,
      }));
      if (!image) fs.writeFileSync(path.join(lv, 'peer-trust.json'), JSON.stringify({
        v: 1, holding: { holder: 'studio', epoch: 8 }, anchor: { head: main, finishedAt: now },
        notLocallyVerifiedAt: null, locallyVerified: [main], peerMainGreens: [], quarantine: {}, arbitration: null, durations: [],
      }));
    }
    // Local helpers use the production activation file. The two-remote fixture
    // has a separate, private trial seam on both workers and the coordinator.
    const factory = seamFactory.buildDefaultServiceSeams;
    const inject = mode !== 'no-injection'
      ? vi.spyOn(seamFactory, 'buildDefaultServiceSeams').mockImplementationOnce(opts => ({
        ...factory(opts), now: clock,
        ...(local || rental ? {} : { orderedTrial: { maxOpenings: 1, maxElapsedMs: 600000 } }),
      })) : null;
    let built: ReturnType<typeof buildLocalVerifyService>;
    try {
      built = buildLocalVerifyService({
        ...(holds && ownMain ? { localFreeKiB: () => !baseline && local === 'low-disk' ? 0 : 128 * 1024 ** 2 } : {}),
        config: { enabled: true, performanceCores: false, peer: { enabled: !holds, ...(local || rental ? {} : { slots: 2 as const }) } },
        stateDir, machineId, repo: 'JKHeadley/instar', expectedGhLogin: 'EchoOfDawn', repoPath: home,
        agentHome: home, mainEntry: path.resolve(__dirname, '../../src/localVerify/runVerifyMain.ts'), reapDeps: null,
      });
    } finally { inject?.mockRestore(); }
    const service = built.service;
    if (!service) throw Error(String(built.reason));
    services.push(service);
    const seams = (service as unknown as { seams: LocalVerifyServiceSeams }).seams;
    seams.prView = async pr => ({ author: { login: 'EchoOfDawn' }, isCrossRepository: false,
      headRefName: 'echo/pr-' + pr, headRefOid: head(pr), baseRefName: 'main', baseRefOid: currentMain });
    seams.baseHead = async () => currentMain;
    seams.readMainForDispatch = async () => currentMain;
    seams.prospectiveMergeTree = async pr => depth() === predecessors && pr === predecessors + 1 ? {
      state: 'OPEN', baseRefName: 'main', baseSha: currentMain, headSha: head(pr),
      mergeable: 'MERGEABLE', commitSha: '11'.repeat(20), parents: [currentMain, head(pr)], tree: String(pr + 4).repeat(40),
    } : null;
    seams.compareMainHeads = async () => null;
    seams.releasePreviewDelta = async () => null;
    seams.commitInfo = async sha => {
      const index = bases.indexOf(sha);
      return index > 0 && index <= depth()
        ? { subject: 'Change ' + index, parents: [bases[index - 1]], tree: String(index + 4).repeat(40) } : null;
    };
    seams.firstPartHistory = async () => null;
    seams.squashLanding = async () => null;
    seams.squashAuditInputsUnchanged = async () => false;
    seams.mergedPr = async (pr, sha, revision) =>
      pr >= 1 && pr <= depth() && sha === bases[pr] && revision === head(pr);
    seams.mergedPrOnMain = async () => false;
    delete seams.releaseProof;
    delete seams.independentMergeTree;
    seams.isPrOpen = async pr => pr > depth();
    seams.listOpenPrs = async () => new Set([1, 2, 3, 4].slice(depth()));
    seams.isAncestor = async () => false;
    seams.proveIndependent = async () => true;
    seams.predictTrain = async s => ({ ...s, prefix: s.cars.map((car, i) => ({
      ...car, baseSha: i === 0 ? s.mainSha : String(i).repeat(40),
      commit: String(i + 1).repeat(40), tree: String(i + 5).repeat(40),
    })) });
    seams.foreignSuiteHolders = () => (holds && mode !== 'rental-main' && !baseline && (!local || local === 'busy'))
      || (machineId === 'm5b' && mode === 'busy-at-start') ? [{ pid: 9001 }] : [];
    seams.orderedSlotVacant = () => (holds || local !== 'missing-vacancy') && seams.foreignSuiteHolders!().length === 0;
    seams.peerSlotMemory = async () => 64 * 1024 ** 3;
    seams.peerSlotCapacity = () => true;
    seams.suiteCapacity = () => 2;
    seams.setSuitePriority = () => {};
    seams.isPidAlive = () => false;
    seams.isGroupAlive = pgid => !!local && holds && finishes.has(4) && localRuns[0]?.pid === pgid;
    seams.killGroup = () => {};
    seams.readProcessArgs = async () => null;
    seams.spawnRun = ({ args }) => {
      if (holds && !local && !baseline && mode !== 'rental-main') throw Error('Unexpected coordinator start');
      const input: VerifyRunInput = JSON.parse(fs.readFileSync(args[args.indexOf('--input') + 1], 'utf8'));
      const { pr, repo, nodeVersion, headSha, baseSha, baseRefName, attempt, policyHash, verifierVersion } = input;
      const startedAt = new Date(clock()).toISOString();
      const result = args[args.indexOf('--result') + 1];
      const pid = 92000 + receipts.length + localRuns.length;
      if (holds && !baseline) {
        const token = args[args.indexOf('--attempt-token') + 1];
        const digest = createHash('sha256').update(JSON.stringify(input)).digest('hex');
        const file = path.join(journal, 'outcome-1.json');
        const row = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
        localRuns.push({ input, pid, token, digest, armedAtSpawn: row?.sendArmed === true && row.childAttemptId === token });
      }
      return { pid, exited: new Promise(resolve => {
        finishes.set(pr, mergeTree => {
          const publish = (joined?: Awaited<ReturnType<typeof splitChild>>) => {
          fs.writeFileSync(result, JSON.stringify({
            kind: 'record', reasons: [], overlaps: [], keptWorktree: null,
            record: {
              ...(input.kind === 'main' ? { kind: 'main' } : {}),
              repo, pr, nodeVersion, machineId, headSha, baseSha, baseRefName, attempt, policyHash, verifierVersion,
              startedAt, finishedAt: new Date(clock()).toISOString(), mergeTree, outcome: 'success',
              harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
              lanes: ['unit', 'integration', 'e2e'].map(name => ({
                name, gating: true, files: 1, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, seconds: 1,
              })),
              ...joined,
              ...(input.rental && mode.startsWith('rental-retried') ? {
                flakyRetried: [{ file: 'tests/unit/linux.test.ts', lane: 'unit', firstMessage: 'Error: Hook timed out in 10000ms.' }],
              } : {}),
              ...(input.rental && mode === 'rental-error' ? {
                outcome: 'error', errorStep: 'rental-incomplete', lanes: [],
                firstPart: { setting: 'off', group: 'without', ran: false },
              } : {}),
            },
          }));
          resolve({ status: 0, signal: null });
          };
          if (input.rental && mode !== 'rental-error') return splitChild(input).then(publish);
          publish();
        });
      }) };
    };
    const values: Record<string, unknown> = {
      'monitoring.localVerify.peer.enabled': !holds,
      'monitoring.localVerify.peers': holds ? (local ? [target] : [target, secondTarget]) : [],
      'monitoring.localVerify.routineMainDispatch': { enabled: true, preferredPeerMachineId: 'm5',
        reserveOrdinaryForPreferredPeer: true, train: { enabled: true, machineId: 'm5', predict: false } },
    };
    const liveConfig = { get: <T,>(key: string, fallback: T): T => key in values ? values[key] as T : fallback };
    const lease = { holdsLease: () => holds, holderMachineId: () => 'studio', leaseEpoch: () => 8 };
    // The server installs live switches before boot and attaches peers afterwards.
    wireLocalVerifySwitches(service, liveConfig);
    const pins = image ? vi.spyOn(signatures, 'identityKeyLookup').mockReturnValue(lookup) : null;
    try { await service.boot(); } finally { pins?.mockRestore(); }
    wireLocalVerifyPeers(service, { liveConfig, lease, stateDir, authToken: auth, agentId: 'echo',
      peerFit: () => ({ eligible: true, reason: 'ok', score: 1,
        reading: { cpuIdlePctWindow: 50, loadPerCore: 0.5, chargePts: 0, loadThreshold: 1 } }) });
    const key = keys.get(machineId);
    const signer: MachineSigner | null = key ? {
      machineId: () => machineId, signerKeyHash: () => signerKeyHashOf(key.publicKey),
      sign: data => ({ machineId, signerKeyHash: signerKeyHashOf(key.publicKey), sig: sign(data, key.privateKey) }),
    } : null;
    service.setPeerWiring({ signer, keyLookupFactory: () => lookup });
    const app = express();
    app.use(express.json());
    app.use(authMiddleware(() => auth, 'echo'));
    if (machineId !== 'studio') app.post('/local-verify/peer-run', (req, _res, next) => {
      receipts.push({ machineId, body: req.body });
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

  async function start(id: WorkerId, peer: PeerTarget) {
    const worker = await build(id);
    // A stall over five seconds would close the idle connection, and the next status reading would be lost.
    const server = http.createServer({ keepAliveTimeout: 0 });
    servers.push(server);
    server.on('request', worker.app);
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw Error('Expected a loopback port');
    peer.url = 'http://127.0.0.1:' + addr.port;
    return worker;
  }

  try {
    const worker = await start('m5', target);
    const second = local ? undefined : await start('m5b', secondTarget);
    const { policyHash, verifierVersion } = worker.service.peerStatus();
    fs.mkdirSync(journal, { recursive: true, mode: 0o700 });
    if (rental) {
      fs.writeFileSync(path.join(journal, 'activation.json'), JSON.stringify({
        version: 2, repeatable: true, activationId: 'trial', coordinator: 'studio', machineId: 'm5',
        localHelper: false, remoteHelperId: 'm5b', startAt: Date.now() - 5000, endAt: Date.now() + 4000000,
        leaseEpoch: 8, generation: 1, predecessors: 1, maxOpenings: 5, maxElapsedMs: 3900000,
        policyHash, verifierVersion,
      }), { mode: 0o600 });
    }
    if (local && local !== 'missing-activation') {
      fs.writeFileSync(path.join(journal, 'activation.json'), JSON.stringify({
        version: 1, activationId: 'trial', coordinator: 'studio', machineId: 'm5', localHelper: true,
        startAt: Date.now() - 5000, endAt: Date.now() + 4000000, leaseEpoch: 8, generation: 1, predecessors: 3,
        maxOpenings: local === 'extra-opening' ? 2 : 1,
        maxElapsedMs: local === 'too-long' ? 3900001 : local === 'too-short' ? 3899999 : 3900000,
        policyHash,
        verifierVersion: local === 'wrong-verifier' ? 'vh3:' + '0'.repeat(32) : verifierVersion,
      }), { mode: 0o600 });
    }
    fs.writeFileSync(path.join(journal, 'permission.json'), JSON.stringify({
      activationId: 'trial', coordinator: 'studio', machineId: 'm5', orderedPeerId: local ? 'studio' : 'm5b', predecessors, generation: 1,
      enabled: true, repairs: [], leaseEpoch: 8, policyHash, verifierVersion,
    }), { mode: 0o600 });
    const coordinator = await build('studio');
    if (!local) coordinator.service.noteMainHead(main, false);
    await coordinator.service.tick();
    if (mode === 'rental-main') {
      coordinator.service.noteMainHead(main, true);
      await waitFor(() => finishes.has(0));
    }
    if (ownMain) {
      // A healthy watermark alone does not establish a current independent
      // baseline. Feed a full main result back through the real child exit.
      coordinator.service.noteMainHead(main, true);
      await waitFor(() => finishes.has(0));
      settle(0, '12'.repeat(20));
      await waitFor(() => {
        const h = coordinator.service.mainHealth();
        return !!h.localBaseline?.completedAt && !h.localBaseline.due
          && h.lastGreenHead === main && !h.mainInFlight;
      });
      baseline = false;
    }
    const advanceMain = (index: 1 | 2 | 3, schedule = false) => {
      currentMain = bases[index];
      coordinator.service.noteMainHead(currentMain, schedule);
      if (schedule) {
        elapsed += MAIN_VERIFY_LIMITS.debounceMs + 1;
        coordinator.service.noteMainHead(currentMain, true);
      }
    };
    const landFirst = () => advanceMain(1);
    const landSecond = () => advanceMain(2);
    await check({ reboot: image => build('studio', image), advanceClock: ms => { elapsed += ms; }, lookup, localRuns, advanceMain, landSecond, worker, second, coordinator, target, secondTarget,
      receipts, armedBeforeSend, journal, settle, landFirst });
  } finally {
    for (const service of services.reverse()) service.shutdown();
    for (const server of servers) {
      if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()));
    }
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'orderedPeerHarness.ts' });
  }
}

/** Only the two test processes are simulated here. Join and pin through the worker code. */
async function splitChild(input: VerifyRunInput) {
  const inventory = computeInventory(['tests/unit/mac.test.ts', 'tests/unit/linux.test.ts',
    'tests/integration/a.test.ts', 'tests/e2e/b.test.ts']);
  function report({ host, lane, files }: SplitAssignment): SplitReport {
    return { host, lane, rootDir: '/' + host, exitCode: 0, signal: null, seconds: 1, unhandledErrors: 0,
      json: JSON.stringify({
        success: true, numPendingTestSuites: 0, numFailedTestSuites: 0,
        numTotalTests: files.length, numPassedTests: files.length, numFailedTests: 0, numPendingTests: 0, numTodoTests: 0,
        testResults: files.map(name => ({ name, status: 'passed',
          assertionResults: [{ fullName: 'fixture', status: 'passed', failureMessages: [] }] })),
      }) };
  }
  const joined = await runRental({
    input, train: input.train!, inventory, lock: 'e'.repeat(64), deadlineMs: 60000,
    current: () => true, stop: new AbortController(), runMac: async group => report(group),
    transport: async (_controller, { assignment, assignments }, pin) => {
      const guest = createRentalSigner(assignment.attemptId);
      const digest = pin(guest.publicKeyPem);
      return guest.answer(digest, 0, { reports: assignments.filter(x => x.host === 'linux').map(report),
        dirty: false, runnerErrors: 0 });
    },
  });
  const { lanes, outcome } = evaluateRun(inventory, joined.lanes);
  return { lanes, outcome, rental: joined.receipt };
}
