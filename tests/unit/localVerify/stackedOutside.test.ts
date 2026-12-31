// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Two changes tested outside at the same time (docs/specs/local-verify-main-on-peer.md "Tests done outside"):
 * this machine leads the first, the peer named by `secondLaneOutsidePeer` leads its one dependent. Real fs in a
 * temp state dir; the run children, GitHub, the peer and the clock are fakes.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { generateSigningKeyPair, sign as edSign } from '../../../src/core/MachineIdentity.js';
import { signerKeyHashOf } from '../../../src/core/AppRecordSignatures.js';
import { LANES } from '../../../src/localVerify/inventory.js';
import { LocalVerifyService, type LocalVerifyServiceSeams, type PeerFit, type PrView } from '../../../src/localVerify/LocalVerifyService.js';
import type { VerifyRunResult } from '../../../src/localVerify/orchestrator.js';
import { parsePeerRunRequest, type PeerResult, type PeerRunRequest } from '../../../src/localVerify/peer.js';
import { requestDigest, signPeerResult } from '../../../src/localVerify/peerResultSignature.js';
import { computePolicyHash } from '../../../src/localVerify/policy.js';
import type { LocalVerifyRecord } from '../../../src/localVerify/record.js';
import * as smallPeerMemory from '../../../src/localVerify/smallPeerMemory.js';
import { parseRoutineMainDispatchPolicy } from '../../../src/localVerify/routineMainDispatch.js';

const REPO = 'JKHeadley/instar';
const POLICY = computePolicyHash();
const SMALL = 'm_' + 'a'.repeat(32);
const PROGRAM = process.execPath; // any file that is there: without its program no machine sends or takes such a run
const START = 'b'.repeat(40);
const NOTE = { run: 'run-7', files: 3, home: 2, again: 0 };
const KEYS = generateSigningKeyPair();
const KEY_HASH = signerKeyHashOf(KEYS.publicKey);
const signer = (id: string) => ({ machineId: () => id, signerKeyHash: () => KEY_HASH, sign: (text: string) => ({ machineId: id, signerKeyHash: KEY_HASH, sig: edSign(text, KEYS.privateKey) }) });
const head = (pr: number) => String(pr).repeat(40);
const landing = (pr: number) => `${pr}f`.repeat(20);
/** What GitHub and the run would call the tree with these changes on START. */
const TREES: Record<number, string> = { 1: 'd1'.repeat(20), 2: 'd2'.repeat(20) };
const lanes = LANES.filter((l) => l.gating).map((l) => ({ name: l.name, gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 }));
const RESTING = { enabled: true, preferredPeerMachineId: 'fast', reserveOrdinaryForPreferredPeer: false, secondLaneOutside: PROGRAM, secondLaneOutsidePeer: SMALL };
const TOO_SMALL: PeerFit = { eligible: false, reason: 'machine-too-small', score: 0.2, smallPeerHeadroom: true };

/** The terms on which a small machine takes a whole change on trial, named in the settings of both machines. */
const TERMS = smallPeerMemory.parseSmallPeerTrialPolicy({ version: 1, machineId: SMALL, collector: smallPeerMemory.SMALL_PEER_COLLECTOR,
  floorBytes: 5_500_000_000, reserveBytes: 4_294_967_296, recoveryMs: 3000, unitWorkers: 1, integration: 1, e2e: 1 })!;

const dirs: string[] = [];
const services: LocalVerifyService[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const svc of services.splice(0)) svc.shutdown();
  for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'stackedOutside.test.ts' });
});

interface World {
  stateDir: string; views: Record<number, PrView>; main: string[]; landed: number[]; policy: Record<string, unknown>; now: number;
  sent: PeerRunRequest[]; cancelled: string[]; answers: Map<string, LocalVerifyRecord>; fit: PeerFit; terms?: typeof TERMS;
}

function world(files: Record<number, string[]> = {}): World {
  const stateDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvtwo-')));
  dirs.push(stateDir);
  const dir = path.join(stateDir, 'state', 'local-verify');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'main-health.json'), JSON.stringify({ v: 1, machineId: 'coord', state: 'healthy', redHead: null, reason: 'green',
    lastGreenHead: START, lastGreenAt: '2026-10-21T12:00:00.000Z', updatedAt: '2026-10-21T12:00:00.000Z' }));
  const views = Object.fromEntries([1, 2, 3].map((pr) => [pr, {
    author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: `echo/${pr}`, headRefOid: head(pr), baseRefName: 'main', baseRefOid: START,
    title: `change ${pr}`, body: '', files: (files[pr] ?? [`src/part${pr}.ts`]).map((f) => ({ path: f })),
  } as PrView]));
  return { stateDir, views, main: [START], landed: [], policy: { ...RESTING }, now: Date.parse('2026-10-21T12:00:00.000Z'), sent: [], cancelled: [], answers: new Map(), fit: TOO_SMALL };
}

function record(w: World, over: Partial<LocalVerifyRecord>): LocalVerifyRecord {
  return { repo: REPO, pr: 1, headSha: head(1), baseSha: START, baseRefName: 'main', mergeTree: TREES[1], lanes, nodeVersion: 'v24', machineId: 'coord',
    startedAt: new Date(w.now - 60_000).toISOString(), finishedAt: new Date(w.now).toISOString(), outcome: 'success', harnessChanging: false, protectedPath: false,
    skipsAdded: false, testsRemoved: false, verifierVersion: '1.0.0', policyHash: POLICY, ...over };
}

/** One machine's service in that world. The same state folder again is the machine after a restart. */
function machine(w: World, machineId = 'coord', restarted = false) {
  const spawned: Array<{ input: Record<string, unknown>; result: string; end: (x: { status: number; signal: null }) => void }> = [];
  const timers: Array<() => void> = [];
  let pid = 7000;
  const seams: LocalVerifyServiceSeams = {
    prView: async (pr) => w.views[pr] ?? null,
    isPrOpen: async (pr) => !w.landed.includes(pr),
    baseHead: async () => w.main.at(-1)!,
    mergedPr: async (pr, at) => w.landed.at(-1) === pr && w.main.at(-1) === at,
    commitInfo: async (x) => {
      const i = w.main.indexOf(x);
      return i > 0 ? { subject: 'fix: a landing', parents: [w.main[i - 1]], tree: TREES[w.landed[i - 1]], files: null } as never : { subject: 'start', parents: [], tree: 'c'.repeat(40), files: null } as never;
    },
    prospectiveMergeTree: async (pr) => ({ state: 'OPEN', baseRefName: 'main', headSha: head(pr), mergeable: 'MERGEABLE', baseSha: w.main.at(-1)!,
      parents: [w.main.at(-1)!, head(pr)], tree: TREES[pr], commitSha: 'a9'.repeat(20) }) as never,
    spawnRun: (a) => {
      let end!: (x: { status: number; signal: null }) => void;
      const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { end = r; });
      spawned.push({ input: JSON.parse(fs.readFileSync(a.args[a.args.indexOf('--input') + 1], 'utf-8')) as Record<string, unknown>, result: a.args[a.args.indexOf('--result') + 1], end });
      return { pid: ++pid, exited };
    },
    isGroupAlive: () => false, killGroup: () => undefined, readProcessArgs: async () => null, foreignSuiteHolders: () => [],
    now: () => w.now, setTimer: (fn) => { timers.push(fn); },
  };
  const svc = new LocalVerifyService({
    repo: REPO, stateDir: w.stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley', verifierVersion: '1.0.0',
    nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js', remoteUrl: 'https://github.com/JKHeadley/instar.git',
    machineId, nodeVersion: 'v24', protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' },
  }, seams);
  services.push(svc);
  const lead = machineId === 'coord';
  svc.setPeerWiring({
    peers: () => (lead ? [{ machineId: SMALL, url: 'http://small:4042' }] : []),
    client: {
      status: async () => ({ inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: false, signerKeyHash: KEY_HASH, ...(w.terms ? { smallPeerTrial: w.terms } : {}) }),
      run: async (_peer, req) => { w.sent.push(JSON.parse(JSON.stringify(req)) as PeerRunRequest); return { ok: true, attemptId: req.attemptId }; },
      result: async (peer, id): Promise<PeerResult> => {
        const answer = w.answers.get(id);
        if (!answer) return w.cancelled.includes(id) ? { state: 'unknown' } : { state: 'running' };
        const digest = requestDigest(w.sent.find((r) => r.attemptId === id)!);
        return { state: 'done', record: answer, requestDigest: digest, sig: signPeerResult(signer(peer.machineId), { record: answer, requestDigest: digest }) };
      },
      cancel: async (_peer, id) => { w.cancelled.push(id); return true; },
    },
    lease: { holdsLease: () => lead, leaseEpoch: () => 7, holderMachineId: () => 'coord' },
    keyLookupFactory: () => (_id, hash) => (hash === KEY_HASH ? { status: 'ok', publicKeyPem: KEYS.publicKey } : { status: 'unknown' }),
    peerFit: () => w.fit,
    smallPeerTrial: () => w.terms,
    ...(lead ? {} : { peerRoleEnabled: () => true }),
  });
  svc.setRoutineMainDispatch(() => w.policy);
  if (lead) {
    svc.setMergeHandoff(async (r) => { w.landed.push(r.pr); w.main.push(landing(r.pr)); return { acted: true, reason: 'merged' }; });
    if (!restarted) svc.noteMainHead(w.main.at(-1)!, false);
  }
  const flush = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };
  const settle = async (rounds = 3) => {
    for (let i = 0; i < rounds; i++) {
      w.now += 31_000;
      await svc.tick();
      await flush();
      for (let k = 0; k < 5; k++) { for (const fn of timers.splice(0)) fn(); await flush(); }
    }
  };
  const ends = async (i: number, result: VerifyRunResult) => {
    fs.writeFileSync(spawned[i].result, JSON.stringify(result));
    spawned[i].end({ status: 0, signal: null });
    await flush();
    await settle();
  };
  const events = (name: string) => fs.readFileSync(svc.auditPath, 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>).filter((l) => l.event === name);
  return { svc, spawned, flush, settle, ends, events };
}

const FROM_COORD = { holdsLease: false, holderMachineId: 'coord' };
/** The small machine itself, managed by the terms of its trial; `room` is what its memory says. */
function onTrial(room = true) {
  const w = world();
  w.terms = TERMS;
  w.policy = { ...RESTING, secondLaneOutsidePeer: undefined };
  const m = machine(w, SMALL);
  vi.spyOn(m.svc as unknown as { trialPolicyCurrent: () => boolean }, 'trialPolicyCurrent').mockReturnValue(true); // the terms are read on a Mac only
  vi.spyOn(smallPeerMemory, 'smallPeerStartHasHeadroom').mockResolvedValue(room);
  return { w, m };
}

const green = (r: LocalVerifyRecord): VerifyRunResult => ({ kind: 'record', record: r, reasons: [], overlaps: [], keptWorktree: null });
const child = (w: World, over: Partial<LocalVerifyRecord> = {}) => record(w, { pr: 2, headSha: head(2), baseSha: head(1), mergeTree: TREES[2], machineId: SMALL,
  attempt: { id: w.sent[0].attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 }, outside: NOTE, ...over });

/** Change 1 is tested outside from here and change 2, which stands on it, from the other machine. */
async function both(w = world()) {
  const m = machine(w);
  await m.svc.request(1);
  await m.flush();
  expect(m.spawned.map((s) => [s.input.pr, s.input.outside])).toEqual([[1, PROGRAM]]);
  expect(await m.svc.requestStacked(2, 1)).toMatchObject({ ok: true });
  await m.settle();
  return { w, m };
}

describe('two changes tested outside at the same time', () => {
  it('names the second machine only while the preferred one rests and a program is set', () => {
    expect(parseRoutineMainDispatchPolicy(RESTING)).toMatchObject({ secondLaneOutsidePeer: SMALL });
    for (const over of [{ reserveOrdinaryForPreferredPeer: true }, { secondLaneOutside: undefined }, { secondLaneOutsidePeer: 'fast' }, { secondLaneOutsidePeer: 'a b' }, { secondLaneOutsidePeer: 7 }])
      expect(parseRoutineMainDispatchPolicy({ ...RESTING, ...over })).not.toHaveProperty('secondLaneOutsidePeer');
  });

  it('hands the dependent to the other machine and lands both, in order', async () => {
    const { w, m } = await both();
    expect(w.sent).toMatchObject([{ pr: 2, baseSha: head(1), outside: true, stackPin: { basePr: 1, observedMainSha: START } }]);
    w.answers.set(w.sent[0].attemptId, child(w));
    await m.settle();
    expect(w.landed).toEqual([]); // never before the first one
    await m.ends(0, green(record(w, { outside: NOTE })));
    await m.settle();
    expect(w.landed).toEqual([1, 2]);
    expect(m.spawned).toHaveLength(1);
  });

  it('hands it over just the same when the first was already being tested here as the setting came', async () => {
    const w = world();
    w.policy = { ...RESTING, secondLaneOutside: undefined };
    const m = machine(w);
    await m.svc.request(1);
    await m.flush();
    expect(m.spawned.map((s) => [s.input.pr, s.input.outside])).toEqual([[1, undefined]]);
    w.policy = { ...RESTING };
    await m.svc.requestStacked(2, 1);
    await m.settle();
    expect(w.sent).toMatchObject([{ pr: 2, outside: true }]);
    w.answers.set(w.sent[0].attemptId, child(w));
    await m.settle();
    expect(w.landed).toEqual([]);
    await m.ends(0, green(record(w, {})));
    await m.settle();
    expect(w.landed).toEqual([1, 2]);
  });

  it('sends nothing when the first must stay here for its files: the second holds them too', async () => {
    const w = world({ 1: ['src/localVerify/peer.ts'], 2: ['src/localVerify/peer.ts', 'src/part2.ts'] });
    const m = machine(w);
    await m.svc.request(1);
    await m.flush();
    expect(m.spawned.map((s) => [s.input.pr, s.input.outside])).toEqual([[1, undefined]]);
    await m.svc.requestStacked(2, 1);
    await m.settle();
    expect(w.sent).toEqual([]);
  });

  it('sends no second during the pause after a run outside gave no answer', async () => {
    const w = world();
    const m = machine(w);
    await m.svc.request(1);
    await m.flush();
    await m.ends(0, { kind: 'requeue', reason: 'outside-incomplete', overlaps: [] });
    expect(m.spawned.map((s) => [s.input.pr, s.input.outside])).toEqual([[1, PROGRAM], [1, undefined]]);
    await m.svc.requestStacked(2, 1);
    await m.settle();
    expect(w.sent).toEqual([]);
  });

  it('sends a small machine that is on trial for whole changes no terms with such a run, and that machine takes it', async () => {
    const w = world();
    w.terms = TERMS;
    await both(w);
    expect(w.sent).toMatchObject([{ pr: 2, outside: true }]);
    const asked = parsePeerRunRequest(w.sent[0]);
    expect(asked).not.toBeNull();
    expect(asked).not.toHaveProperty('smallPeerTrial');
    const there = onTrial();
    expect(await there.m.svc.peerRun(asked!, FROM_COORD)).toEqual({ ok: true, attemptId: w.sent[0].attemptId });
    expect(there.m.spawned.map((s) => [s.input.pr, s.input.outside])).toEqual([[2, PROGRAM]]);
  });

  it.each<[string, (w: World) => void]>([
    ['the setting is not there', (w) => { delete w.policy.secondLaneOutsidePeer; }],
    ['the other machine is short of room', (w) => { w.fit = { ...TOO_SMALL, smallPeerHeadroom: false }; }],
    ['the dependent may not go outside', (w) => { w.views[2].files = [{ path: 'src/localVerify/peer.ts' }] as PrView['files']; }],
  ])('sends nothing when %s', async (_name, change) => {
    const w = world();
    change(w);
    expect((await both(w)).w.sent).toEqual([]);
  });

  it.each<[string, PeerFit]>([['too small', TOO_SMALL], ['large enough', { eligible: true, reason: 'ok', score: 0.1 }]])('offers the other machine no ordinary change, %s or not', async (_name, fit) => {
    const w = world();
    w.fit = fit;
    const m = machine(w);
    for (const pr of [1, 3]) await m.svc.request(pr);
    await m.settle();
    expect(m.spawned.map((s) => s.input.pr)).toEqual([1]);
    expect(w.sent).toEqual([]);
  });

  it('ends the second when the first comes back red, and tests the first here', async () => {
    const { w, m } = await both();
    await m.ends(0, { kind: 'requeue', reason: 'outside-red', overlaps: [] });
    expect(w.cancelled).toEqual([w.sent[0].attemptId]);
    w.answers.set(w.sent[0].attemptId, child(w)); // a green that arrives late
    await m.settle();
    expect(m.spawned.map((s) => [s.input.pr, s.input.outside])).toEqual([[1, PROGRAM], [1, undefined]]);
    expect(w.landed).toEqual([]);
  });

  it('lands the first and takes nothing from the second when that one gives no answer', async () => {
    const { w, m } = await both();
    w.answers.set(w.sent[0].attemptId, child(w, { outcome: 'error', errorStep: 'peer-requeue', lanes: [], outside: undefined }));
    await m.settle();
    await m.ends(0, green(record(w, { outside: NOTE })));
    expect(w.landed).toEqual([1]);
    expect(m.events('stacked-start-discarded')).toMatchObject([{ pr: 2, reason: 'stacked-run-error' }]);
  });

  it('keeps the second through a restart here', async () => {
    const { w, m } = await both();
    m.svc.shutdown();
    const again = machine(w, 'coord', true);
    await again.svc.boot(); // first the saved queue, then main, as the server does
    again.svc.noteMainHead(w.main.at(-1)!, false);
    w.answers.set(w.sent[0].attemptId, child(w));
    await again.settle();
    expect(again.events('stacked-start-provisional')).toMatchObject([{ pr: 2, source: 'peer' }]);
    expect(w.sent).toHaveLength(1);
    expect(w.landed).toEqual([]);
    expect(again.spawned.map((s) => s.input.pr)).toEqual([1]); // the first one's run ended with the old process
    await again.ends(0, green(record(w, { outside: again.spawned[0].input.outside ? NOTE : undefined })));
    await again.settle();
    expect(w.landed).toEqual([1, 2]);
  });

  it('refuses an answer from outside that was not asked for', async () => {
    const w = world();
    w.fit = { eligible: true, reason: 'ok', score: 0.1 };
    const { m } = await both(w);
    const queue = (m.svc as unknown as { queue: Array<{ pr: number; remote?: { dispatched: { outside?: true } } }> }).queue;
    delete queue.find((e) => e.pr === 2)!.remote!.dispatched.outside;
    w.answers.set(w.sent[0].attemptId, child(w));
    await m.settle(1);
    expect(m.events('peer-record-rejected')).toMatchObject([{ pr: 2, reason: 'outside-not-asked' }]);
    expect(m.events('stacked-start-provisional')).toEqual([]);
  });
});

describe('the machine that is asked', () => {
  const ask = (over: Record<string, unknown> = {}) => ({ attemptId: 'a'.repeat(32), pr: 2, headSha: head(2), baseSha: head(1), baseRefName: 'main', verifierVersion: '1.0.0', policyHash: POLICY,
    coordinatorMachineId: 'coord', leaseEpoch: 7, outside: true, stackPin: { basePr: 1, baseHeadSha: head(1), headSha: head(2), observedMainSha: START }, ...over });

  it('reads the wish only together with the change it stands on', () => {
    expect(parsePeerRunRequest(ask())).toMatchObject({ outside: true });
    for (const over of [{ outside: false }, { stackPin: undefined }, { slotId: 0 }]) expect(parsePeerRunRequest(ask(over))).toBeNull();
  });

  it.each<[string, string | undefined, boolean]>([['has the tests run outside', PROGRAM, true], ['refuses without a program, and never tests the change whole', undefined, false]])('%s', async (_name, program, starts) => {
    const w = world();
    w.policy = { ...RESTING, secondLaneOutsidePeer: undefined, secondLaneOutside: program };
    const m = machine(w, SMALL);
    const answer = await m.svc.peerRun(parsePeerRunRequest(ask())!, FROM_COORD);
    expect(answer).toEqual(starts ? { ok: true, attemptId: 'a'.repeat(32) } : { ok: false, reason: 'peer-busy' });
    expect(m.spawned.map((s) => [s.input.pr, s.input.outside, s.input.stackReviewBaseSha])).toEqual(starts ? [[2, PROGRAM, START]] : []);
  });

  it('on trial for whole changes, it still refuses the same change when it is not asked for a run outside, and has to have room', async () => {
    const { m, w } = onTrial();
    expect(await m.svc.peerRun(parsePeerRunRequest(JSON.parse(JSON.stringify(ask({ outside: undefined }))))!, FROM_COORD)).toEqual({ ok: false, reason: 'peer-disabled' });
    delete w.terms; // the terms are gone from the settings: it stays managed
    expect(await m.svc.peerRun(parsePeerRunRequest(ask())!, FROM_COORD)).toEqual({ ok: false, reason: 'peer-disabled' });
    const full = onTrial(false);
    expect(await full.m.svc.peerRun(parsePeerRunRequest(ask())!, FROM_COORD)).toEqual({ ok: false, reason: 'peer-busy' });
    expect([...m.spawned, ...full.m.spawned]).toEqual([]);
  });
});
