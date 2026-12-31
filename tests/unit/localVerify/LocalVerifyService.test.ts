// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-1 tests for LocalVerifyService (spec local-verify-merge-authority.md §2:
 * queue, Keys, Retry transitions, Single flight, the in-flight protocol, the
 * completion journal and its boot rebuild). Real fs in a temp state dir; the
 * child process, gh, ps and the clock are fakes.
 */

import { waitFor } from '../../helpers/setup.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { exitSeenPath, markPlannedRestartDeferred, plannedRestartVerifyState, VERIFY_RESTART_HOLD_MS } from '../../../src/core/PlannedRestartVerifyGuard.js';
import { recordRestartRequest } from '../../../src/core/restartRequestAttribution.js';
import {
  LocalVerifyService, checkEligibility, decideBaseRefresh, decideMergeHandoff, decideStarved, INTERRUPTION_LIMITS, MERGE_LINE, RELEASE_RECHECK,
  MERGE_THROUGHPUT_LABEL, QUEUE_PRIORITY, capFor, THROUGHPUT_AGING_MS, effectivePriority, prPriority,
  EQUAL_TREE_REPEAT_RETRY_WINDOW_MS, restartHoldUntil, type LocalVerifyServiceSeams, type PrView, type InFlightIntent, type MergeHandoffResult,
} from '../../../src/localVerify/LocalVerifyService.js';
import { LOCAL_VERIFY_LIMITS, computePolicyHash } from '../../../src/localVerify/policy.js';
import { buildDefaultServiceSeams } from '../../../src/localVerify/serviceSeams.js';
import { SignedImportProofStore, buildSignedImportProof } from '../../../src/localVerify/signedImportProof.js';
import { LANES } from '../../../src/localVerify/inventory.js';
import { MAIN_VERIFY_LIMITS, type MainHealth } from '../../../src/localVerify/mainHealth.js';
import { parseVerifyRequestBody } from '../../../src/localVerify/localVerifyRoutes.js';
import { projectLocal } from '../../../src/localVerify/statusProjection.js';
import type { HostMainRun } from '../../../src/localVerify/hostMain.js';
import type { QueueEntry } from '../../../src/localVerify/LocalVerifyService.js';
import type { LocalVerifyRecord } from '../../../src/localVerify/record.js';
import type { VerifyRunResult } from '../../../src/localVerify/orchestrator.js';
import { PreflightReplayStore, replayKey, REPLAY_ADMISSION_MAX } from '../../../src/localVerify/preflightReplay.js';
import { writeStandInScript } from '../../helpers/standInScript.js';

const REPO = 'JKHeadley/instar';
const sha = (c: string) => c.repeat(40);
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'LocalVerifyService.test.ts' }); });

function view(over: Partial<PrView> = {}): PrView {
  return {
    author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x',
    headRefOid: sha('a'), baseRefName: 'main', baseRefOid: sha('b'), ...over,
  };
}

function record(over: Partial<LocalVerifyRecord> = {}): LocalVerifyRecord {
  return {
    repo: REPO, pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', mergeTree: sha('d'),
    lanes: [{ name: 'unit', gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 }],
    nodeVersion: 'v24', machineId: 'm1', startedAt: '2026-10-21T10:00:00.000Z', finishedAt: '2026-10-21T10:40:00.000Z',
    outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
    verifierVersion: '1.0.0', policyHash: computePolicyHash(), ...over,
  };
}

interface Spawned { pid: number; args: string[]; resultPath: string; token: string; resolve: (x: { status: number | null; signal: string | null }) => void; intentAtSpawn: InFlightIntent | null; inputAtSpawn: Record<string, unknown> | null }

function setup(opts: { peerOnly?: boolean; firstPid?: number; beforePrView?: () => Promise<void>; views?: Record<number, PrView>; open?: Record<number, boolean | null>; stateDir?: string; verifierVersion?: string; suiteCap?: number; liveOperatorGhLogin?: () => string | null; watermark?: Record<string, unknown> } = {}) {
  const stateDir = opts.stateDir ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvsvc-')));
  if (!opts.stateDir) {
    dirs.push(stateDir);
    // A healthy main-health watermark for this machine (main health has its own tests).
    fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({
      v: 1, machineId: 'm1', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-10-21T00:00:00.000Z', ...(opts.watermark ?? {}),
    }));
  }
  const views: Record<number, PrView> = opts.views ?? {};
  const open: Record<number, boolean | null> = opts.open ?? {};
  const spawned: Spawned[] = [];
  const alive = new Set<number>();
  const stubborn = new Set<number>();
  /** Leaders that died while something else in their group lives on (the group stays in `alive`). */
  const deadLeaders = new Set<number>();
  const kills: Array<{ pgid: number; signal: string }> = [];
  const procArgs = new Map<number, string>();
  const timers: Array<() => void> = [];
  const starved: Array<{ pr: number }> = [];
  const records: LocalVerifyRecord[] = [];
  const signals: Array<{ key: string; detail: Record<string, unknown> }> = [];
  const degradations: Array<Record<string, unknown>> = [];
  const priorities: boolean[] = [];
  let holders: number[] = [];
  /** What the verifier files on disk compute right now; null (the default) = unknown, never holds. */
  let diskVersion: string | null = null;
  let t = Date.parse('2026-10-21T12:00:00.000Z');
  let pid = opts.firstPid ?? 5000;
  const intentPath = path.join(stateDir, 'state', 'local-verify', 'inflight.json');

  const seams: LocalVerifyServiceSeams = {
    prView: async (pr) => { if (opts.beforePrView) await opts.beforePrView(); return views[pr] ?? null; },
    baseHead: async (baseRefName) => Object.values(views).find((candidate) => candidate.baseRefName === baseRefName)?.baseRefOid
      ?? (baseRefName === 'main' ? sha('b') : null),
    isPrOpen: async (pr) => (pr in open ? open[pr] : true),
    spawnRun: (a) => {
      const p = ++pid;
      alive.add(p);
      let intentAtSpawn: InFlightIntent | null = null;
      try { intentAtSpawn = JSON.parse(fs.readFileSync(intentPath, 'utf-8')); } catch { /* none */ }
      let inputAtSpawn: Record<string, unknown> | null = null;
      try { inputAtSpawn = JSON.parse(fs.readFileSync(a.args[a.args.indexOf('--input') + 1], 'utf-8')); } catch { /* no run input */ }
      let resolve!: Spawned['resolve'];
      const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { resolve = r; });
      const resultPath = a.args[a.args.indexOf('--result') + 1];
      const token = a.args[a.args.indexOf('--attempt-token') + 1];
      spawned.push({ pid: p, args: [a.command, ...a.args], resultPath, token, resolve, intentAtSpawn, inputAtSpawn });
      return { pid: p, exited };
    },
    isGroupAlive: (g) => alive.has(g),
    isPidAlive: (p) => alive.has(p) && !deadLeaders.has(p),
    killGroup: (g, s) => { kills.push({ pgid: g, signal: s }); if (!stubborn.has(g)) alive.delete(g); },
    readProcessArgs: async (p) => procArgs.get(p) ?? null,
    foreignSuiteHolders: () => holders.map((pid) => ({ pid })),
    suiteCapacity: () => opts.suiteCap ?? 1,
    setSuitePriority: (active) => { priorities.push(active); },
    onStarved: (i) => { starved.push(i); },
    onRecord: (r) => { records.push(r); },
    onDegradation: (e) => { degradations.push(e as unknown as Record<string, unknown>); },
    signal: (key, detail) => { signals.push({ key, detail }); },
    installedVerifierVersion: () => diskVersion,
    now: () => t,
    setTimer: (fn) => { timers.push(fn); },
  };
  const svc = new LocalVerifyService({
    repo: REPO, stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    ...(opts.liveOperatorGhLogin ? { liveOperatorGhLogin: opts.liveOperatorGhLogin } : {}),
    verifierVersion: opts.verifierVersion ?? '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'm1', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' },
    ...(opts.peerOnly ? { peerOnly: true } : {}),
  }, seams);

  const flush = () => new Promise((r) => setImmediate(r));
  /** Finish spawned run `i` with a result (or none = crash). */
  const finish = async (i: number, result: VerifyRunResult | null) => {
    const s = spawned[i];
    if (result) fs.writeFileSync(s.resultPath, JSON.stringify(result));
    alive.delete(s.pid);
    s.resolve({ status: 0, signal: null });
    await flush();
  };
  return {
    svc, stateDir, views, open, spawned, alive, stubborn, deadLeaders, kills, procArgs, timers, starved, records, signals, degradations, priorities, intentPath,
    setHolders: (h: number[]) => { holders = h; },
    setDiskVersion: (v: string | null) => { diskVersion = v; },
    advance: (ms: number) => { t += ms; },
    now: () => t,
    finish, flush,
  };
}

function wireMainLine(svc: LocalVerifyService, ...heads: string[]): void {
  const { seams } = svc as unknown as { seams: LocalVerifyServiceSeams };
  seams.isAncestor = async (a, b) => heads.includes(a) && heads.indexOf(a) <= heads.indexOf(b);
}

function pinMainDispatch(svc: LocalVerifyService, read: () => Promise<string | null>): void {
  (svc as unknown as { seams: LocalVerifyServiceSeams }).seams.readMainForDispatch = read;
}

const ok = (r: LocalVerifyRecord): VerifyRunResult => ({ kind: 'record', record: r, reasons: [], overlaps: [], keptWorktree: null });

describe('routine main dispatch grace', () => {
  const now = Date.parse('2026-10-21T12:00:00.000Z');
  const entry = (pr: number): QueueEntry => ({
    id: String(pr), pr, headSha: sha('b'), baseSha: sha('b'), baseRefName: 'main',
    firstQueuedAt: now, attempts: 0, errorRetries: 0, starvedRaised: false, priority: 1,
    ...(pr === 0 ? { kind: 'main' as const } : {}),
  });
  const readyPolicy = { enabled: true, groupPr: 12, expectedReadyAt: new Date(now + 60_000).toISOString() };

  function dispatchFixture() {
    const s = setup({ watermark: { lastGreenHead: sha('b') } });
    s.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => 7, holderMachineId: () => 'm1' } });
    const internal = s.svc as unknown as {
      localMainBaselineAt: number | null;
      trust: () => { anchor?: { head: string; finishedAt: string } };
      applyRoutineMainDispatch: (
        selected: QueueEntry, queue: QueueEntry[], fairShare: import('../../../src/localVerify/LocalVerifyService.js').FairShareState,
        now: number, allowGrace: boolean,
      ) => QueueEntry | null;
    };
    s.svc.noteMainHead(sha('b'), false);
    internal.localMainBaselineAt = now;
    internal.trust().anchor = { head: sha('a'), finishedAt: new Date(now - 60_000).toISOString() };
    return { ...s, internal, fairShare: { mainHealthy: true, mainRed: false, oldestUnverifiedMainAt: now - 2 * 60_000, lastStartWasMain: false } };
  }

  it('reserves local main at 45 minutes and looks ahead without changing peer fair share', () => {
    const { svc, internal, fairShare } = dispatchFixture();
    const policy = { ...readyPolicy, preferredPeerMachineId: 'm5', reserveOrdinaryForPreferredPeer: true };
    const local = svc as unknown as {
      reserveLocalMain(s: typeof fairShare & { oldestUnverifiedMainUnknown?: boolean }, t: number, other: boolean, grace?: number): boolean;
    };
    const due = (age: number, other = false, grace = 0) =>
      local.reserveLocalMain({ ...fairShare, oldestUnverifiedMainAt: now - age }, now, other, grace);
    try {
      const limit = 45 * 60_000;
      expect(due(limit)).toBe(false);
      svc.setRoutineMainDispatch(() => policy);
      expect(due(limit - 1)).toBe(false);
      expect(due(limit)).toBe(true);
      expect(due(limit - 60_000, false, 60_000)).toBe(true);
      expect(due(1, true)).toBe(true);
      expect(due(-1)).toBe(true);
      expect(local.reserveLocalMain({ ...fairShare, oldestUnverifiedMainUnknown: true }, now, false)).toBe(true);
      expect(local.reserveLocalMain({ ...fairShare, mainHealthy: false }, now, true)).toBe(false);
      expect(local.reserveLocalMain({ ...fairShare, mainRed: true }, now, true)).toBe(false);
      internal.localMainBaselineAt = null;
      expect(due(1)).toBe(true);
      svc.setPeerWiring({ lease: { holdsLease: () => false, leaseEpoch: () => 8, holderMachineId: () => 'other' } });
      expect(due(limit)).toBe(false);
    } finally { svc.shutdown(); }
  });

  it('reserves local main ahead of a resumed fallback while respecting backoff and remote main', () => {
    const { svc, internal } = dispatchFixture();
    const q = svc as unknown as {
      queue: QueueEntry[]; nextRunnableQueuedEntry(): QueueEntry | null;
      trust(): { notLocallyVerifiedAt: number | null };
    };
    const main = entry(0);
    const retry: QueueEntry = { ...entry(12), resumeFirst: true, preflightBypassRetry: true };
    try {
      svc.setRoutineMainDispatch(() => ({ ...readyPolicy, preferredPeerMachineId: 'm5', reserveOrdinaryForPreferredPeer: true }));
      internal.localMainBaselineAt = now;
      q.trust().notLocallyVerifiedAt = now - 46 * 60_000;
      q.queue.push(retry, main);
      expect(q.nextRunnableQueuedEntry()).toBe(main);
      main.notBefore = Number.MAX_SAFE_INTEGER;
      expect(q.nextRunnableQueuedEntry()).toBe(retry);
      delete main.notBefore;
      main.remote = { machineId: 'm5' } as NonNullable<QueueEntry['remote']>;
      expect(q.nextRunnableQueuedEntry()).toBe(retry);
      delete main.remote;
      svc.setRoutineMainDispatch(() => null);
      expect(q.nextRunnableQueuedEntry()).toBe(retry);
    } finally { svc.shutdown(); }
  });

  it('holds once and yields to the nominated ready group without extending the window on a head move', () => {
    const { svc, internal, fairShare } = dispatchFixture();
    const main = entry(0);
    const group = entry(12);
    try {
      svc.setRoutineMainDispatch(() => readyPolicy);
      expect(internal.applyRoutineMainDispatch(main, [main], fairShare, now, true)).toBeNull();
      expect(internal.applyRoutineMainDispatch(group, [main, group], fairShare, now + 60_000, false)).toBe(group);
      svc.noteMainHead(sha('c'), false);
      expect(internal.applyRoutineMainDispatch(main, [main], fairShare, now + 5 * 60_000, true)).toBe(main);
    } finally { svc.shutdown(); }
  });

  it('gives a nearly due main the slot even when the nominated group is ready', () => {
    const { svc, internal, fairShare } = dispatchFixture();
    const main = entry(0);
    const group = entry(12);
    try {
      svc.setRoutineMainDispatch(() => readyPolicy);
      const late = { ...fairShare, oldestUnverifiedMainAt: now - 89 * 60_000 };
      expect(internal.applyRoutineMainDispatch(group, [main, group], late, now, true)).toBe(main);
    } finally { svc.shutdown(); }
  });

  it('bypasses grace for the live off switch, unhealthy or unknown age, owed baseline and must-run check', () => {
    const { svc, internal, fairShare } = dispatchFixture();
    const main = entry(0);
    try {
      svc.setRoutineMainDispatch(() => ({ ...readyPolicy, enabled: false }));
      expect(internal.applyRoutineMainDispatch(main, [main], fairShare, now, true)).toBe(main);
      svc.setRoutineMainDispatch(() => readyPolicy);
      expect(internal.applyRoutineMainDispatch(main, [main], { ...fairShare, mainHealthy: false }, now, true)).toBe(main);
      expect(internal.applyRoutineMainDispatch(main, [main], { ...fairShare, oldestUnverifiedMainUnknown: true }, now, true)).toBe(main);
      main.explicitRerun = true;
      expect(internal.applyRoutineMainDispatch(main, [main], fairShare, now, true)).toBe(main);
      delete main.explicitRerun;
      internal.localMainBaselineAt = null;
      expect(internal.applyRoutineMainDispatch(main, [main], fairShare, now, true)).toBe(main);
    } finally { svc.shutdown(); }
  });
});

describe('protected main equal-tree verification credit', () => {
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../../fixtures/local-verify-equal-tree/pr4339-4346.json'), 'utf8')) as {
    landed: Array<{ pr: number; mergeCommit: string; parents: string[]; tree: string }>;
    records: LocalVerifyRecord[];
  };
  const landed = fixture.landed[0];
  const independentSince = Date.parse('2026-10-21T12:00:00.000Z');
  const wireLease = (svc: LocalVerifyService, epoch: number | null) => svc.setPeerWiring({
    lease: { holdsLease: () => true, leaseEpoch: () => epoch, holderMachineId: () => 'm1' },
  });
  const beforeLanding = (over: Partial<LocalVerifyRecord> = {}) => record({
    ...fixture.records[1],
    verifierVersion: '1.0.0',
    policyHash: computePolicyHash(),
    nodeVersion: 'v24',
    attempt: { ...fixture.records[1].attempt!, coordinatorMachineId: 'm1' },
    ...over,
  });

  // A separate, fully completed local main is needed to model the clean baseline
  // between the 02:30 retried main and the #4569 retry. Keep this fixture local to
  // this describe so the startup-receipt suite's helper remains independently scoped.
  async function completeCleanLocalMain(head: string): Promise<string> {
    const previous = setup();
    previous.svc.setPeerWiring({ lease: {
      holdsLease: () => true,
      leaseEpoch: () => 7,
      holderMachineId: () => 'm1',
    } });
    await previous.svc.boot();
    await previous.svc.tick();
    previous.svc.noteMainHead(head);
    await previous.flush();
    expect(previous.spawned).toHaveLength(1);
    await previous.finish(0, ok(record({ kind: 'main', pr: 0, headSha: head, baseSha: head,
      finishedAt: new Date(independentSince).toISOString(), lanes: fixture.records[1].lanes })));
    await previous.svc.settle();
    previous.svc.shutdown();
    return previous.stateDir;
  }

  function seed(svc: LocalVerifyService, retained: LocalVerifyRecord, withProof: boolean, source: 'run' | 'derived' | 'peer' = 'peer'): void {
    fs.appendFileSync(svc.journalPath, JSON.stringify({ v: 1, writtenAt: '2026-10-21T12:00:00.000Z', source, record: retained }) + '\n');
    if (!withProof) return;
    // Reproduce the durable shape written by a successfully authenticated peer import.
    // The signature-validation path itself is covered by peerVerifier.test.ts.
    const proof = buildSignedImportProof(retained, {
      requestDigest: 'f'.repeat(64),
      sig: { machineId: retained.machineId, signerKeyHash: 'a'.repeat(64), sig: 's'.repeat(88) },
      signedRecord: retained,
      coordinatorMachineId: 'm1',
      writtenAt: '2026-10-21T12:00:01.000Z',
    });
    if (!proof) throw new Error('invalid signed import test fixture');
    new SignedImportProofStore(svc.signedImportProofsPath).append(proof);
  }

  async function observe({
    retained = beforeLanding(),
    withProof = true,
    source = 'peer',
    linked = true,
    landing = landed,
    current = landing.mergeCommit,
    squash = false,
    initialBaseline = true,
    initialLastGreenHead = landing.parents[0],
    advanceMs = 0,
    credits = 0,
    retryFilesBeforeInitialBaseline = [],
    retryFilesBeforeLanding = [],
    retryHistoryKnownBeforeLanding,
    unchangedAuditInputs = true,
    auditInputCheck,
    duringLookup,
    duringRead,
    duringAuditInputs,
    stackedCandidateRecordBaseSha,
    stackedCandidateBaseTree = sha('f'),
    byClock = false,
    epoch,
  }: {
    retained?: LocalVerifyRecord;
    withProof?: boolean;
    source?: 'run' | 'derived' | 'peer';
    linked?: boolean;
    landing?: typeof landed;
    current?: string | null;
    squash?: boolean;
    initialBaseline?: boolean;
    initialLastGreenHead?: string;
    advanceMs?: number;
    credits?: number;
    retryFilesBeforeInitialBaseline?: string[];
    retryFilesBeforeLanding?: string[];
    retryHistoryKnownBeforeLanding?: boolean;
    unchangedAuditInputs?: boolean;
    auditInputCheck?: LocalVerifyServiceSeams['squashAuditInputsUnchanged'];
    duringLookup?: (svc: LocalVerifyService) => void;
    duringRead?: (svc: LocalVerifyService) => void;
    duringAuditInputs?: (svc: LocalVerifyService) => Promise<void> | void;
    stackedCandidateRecordBaseSha?: string;
    stackedCandidateBaseTree?: string;
    byClock?: boolean;
    /** A held lease at this epoch, as on the machine that runs the line; without it nothing is kept for a restart. */
    epoch?: number;
  } = {}) {
    const s = setup({ watermark: { lastGreenHead: initialLastGreenHead }, views: { 1: view({ baseRefOid: landing.mergeCommit }) } });
    const trustPath = path.join(s.stateDir, 'state/local-verify/peer-trust.json');
    const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    let protectedMain = landing.parents[0];
    const checkedLineage: Array<[number, string, string]> = [];
    seams.commitInfo = async (head) => head === landing.mergeCommit ? {
        subject: squash ? 'A title without any PR number' : `Merge pull request #${landing.pr} from EchoOfDawn/fixture`,
        parents: squash ? landing.parents.slice(0, 1) : landing.parents,
        tree: landing.tree,
        files: [],
      } : stackedCandidateRecordBaseSha && head === landing.parents[0] ? {
        subject: 'stacked candidate current base', parents: [], tree: stackedCandidateBaseTree, files: [],
      } : null;
    seams.mergedPr = async (pr, head, sourceHead) => {
      checkedLineage.push([pr, head, sourceHead]);
      return linked;
    };
    seams.squashLanding = async (head) => {
      duringLookup?.(s.svc);
      if (head !== landing.mergeCommit || !linked) return null;
      return { pr: landing.pr, headSha: landing.parents[1] };
    };
    seams.squashAuditInputsUnchanged = async (base, head) => {
      await duringAuditInputs?.(s.svc);
      return auditInputCheck ? auditInputCheck(base, head)
        : unchangedAuditInputs && base === landing.parents[0] && head === landing.mergeCommit;
    };
    seed(s.svc, retained, withProof, source);
    s.svc.setMainCheckByClock(() => byClock);
    if (epoch !== undefined) wireLease(s.svc, epoch);
    await s.svc.boot();
    if (epoch !== undefined) await s.svc.tick();
    const retryHistory = s.svc as unknown as { equalTreeRetryHistoryKnown: boolean; equalTreeRepeatRetryFiles: Map<string, number> };
    // Models a prior full main retry whose path is already in this process's history.
    for (const file of retryFilesBeforeInitialBaseline) retryHistory.equalTreeRepeatRetryFiles.set(file, independentSince - 60 * 60_000);
    if (initialBaseline) {
      const head = landing.parents[0];
      s.svc.noteMainHead(head);
      await s.svc.settle();
      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: head, baseSha: head,
        finishedAt: new Date(independentSince).toISOString(), lanes: fixture.records[1].lanes })));
      await s.svc.settle();
    }
    for (const file of retryFilesBeforeLanding) retryHistory.equalTreeRepeatRetryFiles.set(file, independentSince);
    if (retryHistoryKnownBeforeLanding !== undefined) retryHistory.equalTreeRetryHistoryKnown = retryHistoryKnownBeforeLanding;
    (s.svc as unknown as { equalTreeMainCredits: number }).equalTreeMainCredits = credits;
    if (stackedCandidateRecordBaseSha) {
      const internals = s.svc as unknown as {
        mainCreditGeneration: number;
        stackedCandidatesByLandingKey: Map<string, Record<string, unknown>>;
      };
      internals.stackedCandidatesByLandingKey.set(`${landing.pr}:${landing.parents[1]}`, {
        pr: landing.pr, headSha: landing.parents[1], recordBaseSha: stackedCandidateRecordBaseSha,
        testedTree: landing.tree, testedBaseTree: stackedCandidateBaseTree,
        expectedBaseSha: landing.parents[0], expectedBaseTree: stackedCandidateBaseTree,
        potentialMergeCommitSha: sha('9'), preparedAt: Date.parse('2026-10-21T12:00:00.000Z'),
        generation: internals.mainCreditGeneration, leaseEpoch: null, leaseHolder: null,
      });
    }
    seams.baseHead = async () => { duringRead?.(s.svc); return current; };
    s.advance(advanceMs);
    protectedMain = landing.mergeCommit;
    s.svc.noteMainHead(landing.mergeCommit);
    s.advance(2 * 60_000);
    s.svc.noteMainHead(landing.mergeCommit);
    await s.svc.settle();
    await s.flush();
    return { ...s, checkedLineage, landingRuns: s.spawned.slice(initialBaseline ? 1 : 0), trustPath };
  }

  describe('queued main retarget credit', () => {
    const old = sha('9');
    const fresh = landed.mergeCommit;
    const parent = landed.parents[0];

    function queued(options: { baselineDue?: boolean; secondStrike?: boolean; wrongTree?: boolean } = {}) {
      const s = setup({ watermark: { lastGreenHead: parent, ...(options.secondStrike
        ? { state: 'main-suspect', redHead: old, reason: 'first-failure' } : {}) } });
      const state = s.svc as unknown as {
        seams: LocalVerifyServiceSeams;
        localMainBaselineAt: number | null;
        enqueueMain(head: string, why: 'head-changed' | 'rerun'): void;
        queue: Array<{ id: string; headSha: string }>;
      };
      state.localMainBaselineAt = options.baselineDue ? null : independentSince;
      const retained = beforeLanding({ machineId: 'm1', attempt: undefined,
        finishedAt: '2026-10-21T11:50:00.000Z', startedAt: '2026-10-21T11:00:00.000Z',
        mergeTree: options.wrongTree ? sha('0') : landed.tree });
      seed(s.svc, retained, false, 'run');
      state.seams.readMainForDispatch = async () => fresh;
      state.seams.baseHead = async () => fresh;
      state.seams.commitInfo = async (head) => head === fresh
        ? { parents: [parent], tree: landed.tree, files: [], subject: 'Squash landing' } : null;
      state.seams.squashLanding = async () => ({ pr: landed.pr, headSha: landed.parents[1] });
      state.seams.squashAuditInputsUnchanged = async () => true;
      const start = (why: 'head-changed' | 'rerun' = 'head-changed') => {
        s.svc.noteMainHead(old, false);
        state.enqueueMain(old, why);
        expect(s.svc.snapshot().queue.map(entry => entry.headSha)).toEqual([old]);
      };
      return { ...s, state, start };
    }

    it('spares a local main run when the freshly read landing has exact local evidence', async () => {
      const s = queued();
      try {
        s.start();
        await s.flush();
        expect(s.svc.mainHealth().lastGreenHead).toBe(fresh);
        expect(s.spawned).toHaveLength(0);
        expect(s.svc.snapshot().queue).toHaveLength(0);
        const rows = fs.readFileSync(s.svc.auditPath, 'utf8').trim().split('\n').map(line => JSON.parse(line));
        expect(rows).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit',
          headSha: fresh, evidenceSource: 'local-run' }));
      } finally { s.svc.shutdown(); }
    });

    it.each(['wrong tree', 'failed lookup', 'required baseline', 'explicit rerun', 'pinned second strike'] as const)(
      'keeps the full main check for %s', async (reason) => {
        const s = queued({ wrongTree: reason === 'wrong tree', baselineDue: reason === 'required baseline',
          secondStrike: reason === 'pinned second strike' });
        let lookupFailed = false;
        if (reason === 'failed lookup') s.state.seams.squashLanding = async () => {
          lookupFailed = true;
          throw new Error('lookup unavailable');
        };
        try {
          s.start(reason === 'explicit rerun' || reason === 'pinned second strike' ? 'rerun' : 'head-changed');
          await s.flush();
          if (reason === 'failed lookup') expect(lookupFailed).toBe(true);
          const expected = reason === 'pinned second strike' ? old : fresh;
          expect(s.spawned.map(run => run.inputAtSpawn)).toEqual([
            expect.objectContaining({ kind: 'main', headSha: expected, baseSha: expected }),
          ]);
          expect(s.svc.mainHealth().lastGreenHead).toBe(parent);
        } finally { s.svc.shutdown(); }
      },
    );

    // Fable review finding 2: both triggers queue a deliberate full check as `head-changed`.
    it.each(['shared failure', 'local corroboration'] as const)(
      'keeps the full main check asked for by a %s when a creditable landing arrives', async (trigger) => {
        const s = queued();
        const internals = s.svc as unknown as {
          queue: Array<{ headSha: string; explicitRerun?: true }>;
          pump(): void;
          trust(): { notLocallyVerifiedAt: number | null };
          onSharedFailure(shared: { kind: 'shared' | 'stale-head'; file: string; prs: number[] }): void;
          maybeEnqueueLocalCorroboration(): void;
        };
        try {
          // A busy suite slot keeps the check queued so its mark can be read before it starts.
          s.setHolders([999]);
          s.svc.noteMainHead(old, false);
          if (trigger === 'shared failure') {
            internals.onSharedFailure({ kind: 'shared', file: 'tests/unit/example.test.ts', prs: [11, 12] });
          } else {
            // Only peers have checked main for longer than any refresh age.
            internals.trust().notLocallyVerifiedAt = 1;
            internals.maybeEnqueueLocalCorroboration();
          }
          expect(internals.queue.map(entry => [entry.headSha, entry.explicitRerun])).toEqual([[old, true]]);
          const rows = () => fs.readFileSync(s.svc.auditPath, 'utf8').trim().split('\n').map(line => JSON.parse(line));
          expect(rows()).toContainEqual(expect.objectContaining({
            event: trigger === 'shared failure' ? 'main-shared-failure' : 'main-local-corroboration', headSha: old }));
          s.setHolders([]);
          internals.pump();
          await s.flush();
          // The landing has exact local evidence and main is healthy: only the mark keeps the full run.
          expect(s.spawned.map(run => run.inputAtSpawn)).toEqual([
            expect.objectContaining({ kind: 'main', headSha: fresh, baseSha: fresh }),
          ]);
          expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: parent });
          expect(rows().filter(row => row.event === 'main-equal-tree-credit' || row.event === 'main-retarget-credited')).toEqual([]);
        } finally { s.svc.shutdown(); }
      },
    );

    it.each([
      'a deliberate check of the pending head',
      'a rerun asked for another head',
      'a head-changed request that replaces a rerun entry',
    ] as const)('retains the must-run mark through %s, and the entry then runs in full on a creditable landing', async (route) => {
      const s = queued();
      const internals = s.svc as unknown as {
        queue: Array<{ id: string; headSha: string; explicitRerun?: true }>;
        pump(): void;
        enqueueMain(head: string, why: 'head-changed' | 'rerun', mustRun?: boolean): void;
      };
      const next = sha('8');
      try {
        s.setHolders([999]);
        s.svc.noteMainHead(old, false);
        if (route === 'a deliberate check of the pending head') {
          internals.enqueueMain(old, 'head-changed');
          const [pending] = internals.queue;
          expect(pending.explicitRerun).toBeUndefined();
          internals.enqueueMain(old, 'head-changed', true);
          expect(internals.queue).toHaveLength(1);
          expect(internals.queue[0]).toBe(pending); // coalesced into the same entry
        } else if (route === 'a rerun asked for another head') {
          internals.enqueueMain(old, 'head-changed');
          const [pending] = internals.queue;
          internals.enqueueMain(next, 'rerun');
          expect(internals.queue).toHaveLength(1);
          expect(internals.queue[0]).toBe(pending); // the pending head covers the rerun
        } else {
          internals.enqueueMain(old, 'rerun');
          const [pending] = internals.queue;
          internals.enqueueMain(next, 'head-changed');
          expect(internals.queue).toHaveLength(1);
          expect(internals.queue[0]).not.toBe(pending); // a new entry replaced the rerun
        }
        const kept = route === 'a head-changed request that replaces a rerun entry' ? next : old;
        expect(internals.queue.map(entry => [entry.headSha, entry.explicitRerun])).toEqual([[kept, true]]);
        s.setHolders([]);
        internals.pump();
        await s.flush();
        expect(s.spawned.map(run => run.inputAtSpawn)).toEqual([
          expect.objectContaining({ kind: 'main', headSha: fresh, baseSha: fresh }),
        ]);
        expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: parent });
      } finally { s.svc.shutdown(); }
    });

    it('carries no must-run mark when an ordinary head-changed request replaces an ordinary entry', async () => {
      const s = queued();
      const internals = s.svc as unknown as {
        queue: Array<{ headSha: string; explicitRerun?: true }>;
        enqueueMain(head: string, why: 'head-changed' | 'rerun', mustRun?: boolean): void;
      };
      const next = sha('8');
      try {
        s.setHolders([999]);
        s.svc.noteMainHead(old, false);
        internals.enqueueMain(old, 'head-changed');
        internals.enqueueMain(next, 'head-changed');
        expect(internals.queue.map(entry => [entry.headSha, entry.explicitRerun])).toEqual([[next, undefined]]);
      } finally { s.svc.shutdown(); }
    });

    it.each(['head', 'lease', 'queue identity'] as const)('discards in-flight proof after a change of %s', async (change) => {
      const s = queued();
      let release!: (value: boolean) => void;
      const proof = new Promise<boolean>(resolve => { release = resolve; });
      let proving = false;
      wireLease(s.svc, 7);
      s.state.seams.squashAuditInputsUnchanged = () => { proving = true; return proof; };
      try {
        s.start();
        await s.flush();
        expect(proving).toBe(true);
        // Keep replacement work pending so only the original proof can affect health.
        s.setHolders([9001]);
        if (change === 'head') s.svc.noteMainHead(sha('8'), false);
        if (change === 'lease') wireLease(s.svc, 8);
        if (change === 'queue identity') {
          const [entry] = s.state.queue;
          s.state.queue.splice(0, 1, { ...entry, id: 'replacement' });
        }
        release(true);
        await s.flush();
        expect(s.svc.mainHealth().lastGreenHead).toBe(parent);
        expect(s.spawned).toHaveLength(0);
        if (change === 'queue identity') expect(s.state.queue.map(entry => entry.id)).toEqual(['replacement']);
      } finally { release(true); s.svc.shutdown(); }
    });
  });

  it('credits the exact protected landing while retaining the independent proof clock', async () => {
    const s = await observe();
    try {
      expect(s.checkedLineage).toEqual([[landed.pr, landed.mergeCommit, landed.parents[1]]]);
      expect(s.svc.mainHealth()).toMatchObject({ lastGreenHead: landed.mergeCommit });
      expect(s.landingRuns).toHaveLength(0);
      const trust = JSON.parse(fs.readFileSync(s.trustPath, 'utf8'));
      expect(trust.notLocallyVerifiedAt).toBe(independentSince);
    } finally {
      s.svc.shutdown();
    }
  });

  it('credits an authenticated squash landing without depending on the subject', async () => {
    const s = await observe({ squash: true });
    try {
      expect(s.svc.mainHealth().lastGreenHead).toBe(landed.mergeCommit);
      expect(s.landingRuns).toHaveLength(0);
    } finally { s.svc.shutdown(); }
  });

  it('credits a squash whose audit inputs changed from the tested base when they equal the tested PR head', async () => {
    const proofs: Array<[string, string]> = [];
    const s = await observe({ squash: true, auditInputCheck: async (from, landedSha) => {
      proofs.push([from, landedSha]);
      return from === landed.parents[1] && landedSha === landed.mergeCommit;
    } });
    try {
      expect(proofs).toEqual([[landed.parents[0], landed.mergeCommit], [landed.parents[1], landed.mergeCommit]]);
      expect(s.svc.mainHealth().lastGreenHead).toBe(landed.mergeCommit);
      expect(s.landingRuns).toHaveLength(0);
    } finally { s.svc.shutdown(); }
  });

  it('refuses a squash whose audit inputs match neither the tested base nor the tested PR head', async () => {
    const s = await observe({ squash: true, auditInputCheck: async (from) => from !== landed.parents[0] && from !== landed.parents[1] });
    try {
      expect(s.svc.mainHealth().lastGreenHead).toBe(landed.parents[0]);
      expect(s.landingRuns).toHaveLength(1);
      const declines = fs.readFileSync(s.svc.auditPath, 'utf8').split('\n').filter(Boolean)
        .map((line) => JSON.parse(line) as { event?: string; reason?: string })
        .filter((entry) => entry.event === 'main-equal-tree-credit-declined');
      expect(declines).toContainEqual(expect.objectContaining({ reason: 'squash-audit-inputs-unproved' }));
    } finally { s.svc.shutdown(); }
  });

  it('audits a declined credit by condition and leaves the full main verify queued', async () => {
    const s = await observe({ withProof: false });
    try {
      expect(s.landingRuns).toHaveLength(1);
      const declines = fs.readFileSync(s.svc.auditPath, 'utf8').split('\n').filter(Boolean)
        .map((line) => JSON.parse(line) as { event?: string; reason?: string })
        .filter((entry) => entry.event === 'main-equal-tree-credit-declined');
      expect(declines).toContainEqual(expect.objectContaining({ reason: 'signed-import-proof-unqualified' }));
    } finally { s.svc.shutdown(); }
  });

  it('replays #4569: a named retry credits only its exact landing and does not refresh the no-retry baseline', async () => {
    const landing = {
      pr: 4569,
      mergeCommit: '1a992708d747ec0c6a3be57b196ca4141c2f2193',
      parents: ['f0df4cfc97adf94d69ea0f1fdf28ef16c2b4b246', 'b5313b14fed2a998a48744716079981e0c7927bc'],
      tree: 'a46a294e7ba38158e02360c17c75a61fdfb32616',
    };
    const file = 'tests/e2e/agy-wall-held-message-replay-lifecycle.test.ts';
    const test = 'D92 e2e: wall → held message → lift → the session answers that message wave 3: an APP conversation goes the same way (held, told in the app, replayed and bound, deleted by the app reply)';
    const retained = beforeLanding({
      pr: landing.pr, headSha: landing.parents[1], baseSha: landing.parents[0], mergeTree: landing.tree,
      flakyRetried: [{ file, lane: 'e2e', firstMessage: 'failed once in the full lane', namedRetry: true,
        failedTests: [test], failedTestsTotal: 1, soloPassedByName: [test], testSetHash: 'f75b1e67cc557e58a3ed216aca8fc0cc98b568a4b42000ea6a25f99445b4d5c0' }],
    });
    // Exact line sequence: the 02:30 main retry added agy-wall, the clean 03:26
    // main cleared it, and #4569's same-file retry was then eligible for its own tree.
    const s = await observe({ landing, retained, retryFilesBeforeInitialBaseline: [file] });
    try {
      expect(s.landingRuns).toHaveLength(0);
      expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: landing.mergeCommit,
        localBaseline: { completedAt: independentSince, credits: 1 } });
      expect((s.svc as unknown as { equalTreeRepeatRetryFiles: Map<string, number> })
        .equalTreeRepeatRetryFiles.has(file)).toBe(true);
      for (const name of ['equal-tree-retry-history.json', 'equal-tree-retry-history.dirty']) {
        expect(fs.existsSync(path.join(s.stateDir, 'state/local-verify', name))).toBe(false);
      }
      const trust = JSON.parse(fs.readFileSync(s.trustPath, 'utf8')) as Record<string, unknown>;
      expect(trust).not.toHaveProperty('equalTreeRetryHistorySha256');
      const rows = fs.readFileSync(s.svc.auditPath, 'utf8').split('\n').filter(Boolean)
        .map((line) => JSON.parse(line) as Record<string, unknown>);
      expect(rows).toContainEqual(expect.objectContaining({
        event: 'main-equal-tree-credit', headSha: landing.mergeCommit, pr: landing.pr,
        flakyRetried: [expect.objectContaining({ file, lane: 'e2e', failedTests: [test], failedTestsTotal: 1 })],
      }));
      expect(rows.filter((entry) => entry.event === 'main-equal-tree-credit-declined'
        && entry.headSha === landing.mergeCommit)).toEqual([]);
    } finally { s.svc.shutdown(); }
  });

  it('credits a signed retry without a recorded repeat when history is partial', async () => {
    const landing = {
      pr: 4569,
      mergeCommit: '1a992708d747ec0c6a3be57b196ca4141c2f2193',
      parents: ['f0df4cfc97adf94d69ea0f1fdf28ef16c2b4b246', 'b5313b14fed2a998a48744716079981e0c7927bc'],
      tree: 'a46a294e7ba38158e02360c17c75a61fdfb32616',
    };
    const file = 'tests/e2e/agy-wall-held-message-replay-lifecycle.test.ts';
    const retained = beforeLanding({ pr: landing.pr, headSha: landing.parents[1], baseSha: landing.parents[0],
      mergeTree: landing.tree, flakyRetried: [{ file, lane: 'e2e', firstMessage: 'failed once', namedRetry: true,
        failedTests: ['held message replay'], failedTestsTotal: 1, soloPassedByName: ['held message replay'], testSetHash: 'f'.repeat(64) }] });
    const s = await observe({ landing, retained, retryHistoryKnownBeforeLanding: false });
    try {
      expect(s.landingRuns).toHaveLength(0);
      expect(s.svc.mainHealth().localBaseline).toMatchObject({ completedAt: independentSince, due: false, credits: 1 });
      expect(s.svc.mainHealth().lastGreenHead).toBe(landing.mergeCommit);
    } finally { s.svc.shutdown(); }
  });

  it.each([[false, 1], [true, 0]])('refuses #4569 when the same file was retried in its baseline, reports the flaky file and clears the baseline (mainCheckByClock %s: %i own check)', async (byClock, checks) => {
    const landing = {
      pr: 4569, mergeCommit: '1a992708d747ec0c6a3be57b196ca4141c2f2193',
      parents: ['f0df4cfc97adf94d69ea0f1fdf28ef16c2b4b246', 'b5313b14fed2a998a48744716079981e0c7927bc'],
      tree: 'a46a294e7ba38158e02360c17c75a61fdfb32616',
    };
    const file = 'tests/e2e/agy-wall-held-message-replay-lifecycle.test.ts';
    const test = 'D92 e2e: wall → held message → lift → the session answers that message wave 3: an APP conversation goes the same way (held, told in the app, replayed and bound, deleted by the app reply)';
    const retry = [{ file, lane: 'e2e', firstMessage: 'failed once in the full e2e lane', namedRetry: true as const,
      failedTests: [test], failedTestsTotal: 1, soloPassedByName: [test], testSetHash: 'f75b1e67cc557e58a3ed216aca8fc0cc98b568a4b42000ea6a25f99445b4d5c0' }];
    const retained = beforeLanding({ pr: landing.pr, headSha: landing.parents[1], baseSha: landing.parents[0], mergeTree: landing.tree,
      flakyRetried: retry });
    const s = await observe({ landing, retained, retryFilesBeforeLanding: [file], byClock });
    try {
      expect(s.landingRuns).toHaveLength(checks);
      expect(s.svc.mainHealth().localBaseline).toMatchObject({ completedAt: null, due: true, credits: 0 });
      const rows = fs.readFileSync(s.svc.auditPath, 'utf8').split('\n').filter(Boolean)
        .map((line) => JSON.parse(line) as Record<string, unknown>);
      expect(rows).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined',
        headSha: landing.mergeCommit, pr: landing.pr, reason: 'repeat-retry',
        comparison: { field: 'flakyRetried.files', actual: [{ file, firstSeenAt: expect.any(Number) }],
          expected: { noRepeatWithinMs: EQUAL_TREE_REPEAT_RETRY_WINDOW_MS } } }));
      expect(s.signals).toContainEqual(expect.objectContaining({ key: `local-verify:flaky:${file}`,
        detail: expect.objectContaining({ owner: 'Small Failures', category: 'repeated-retry' }) }));
      const left = rows.filter((row) => row.event === 'main-check-left-to-clock' && row.headSha === landing.mergeCommit);
      expect(left.length > 0).toBe(byClock);
      if (byClock) expect(s.svc.snapshot().queue.filter((entry) => entry.kind === 'main')).toEqual([]);
    } finally { s.svc.shutdown(); }
  });

  it('rejects a repeat retry on a main run and does not use that green as a baseline', async () => {
    const parent = sha('a');
    const child = sha('c');
    const grandchild = sha('e');
    const file = 'tests/e2e/repeat-retry.test.ts';
    const retry = [{ file, lane: 'e2e', firstMessage: 'failed once', namedRetry: true as const,
      failedTests: ['unstable assertion'], failedTestsTotal: 1, soloPassedByName: ['unstable assertion'], testSetHash: 'a'.repeat(64) }];
    const s = setup({ watermark: { lastGreenHead: parent } });
    wireMainLine(s.svc, parent, child, grandchild);
    let protectedMain = parent;
    pinMainDispatch(s.svc, async () => protectedMain);
    const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    seams.commitInfo = async () => null;
    try {
      await s.svc.boot();
      s.svc.noteMainHead(parent);
      await s.svc.settle();
      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: parent, baseSha: parent, lanes: fixture.records[1].lanes })));
      await s.svc.settle();
      expect((s.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(true);

      protectedMain = child;
      s.svc.noteMainHead(child);
      s.advance(10 * 60_000);
      s.svc.noteMainHead(child);
      await s.svc.settle();
      expect(s.spawned).toHaveLength(2);
      await s.finish(1, ok(record({ kind: 'main', pr: 0, headSha: child, baseSha: child, finishedAt: new Date(independentSince + 10 * 60_000).toISOString(), lanes: fixture.records[1].lanes, flakyRetried: retry })));
      await s.svc.settle();
      expect(s.svc.mainHealth().localBaseline).toMatchObject({ completedAt: independentSince + 10 * 60_000, due: false, credits: 0 });

      protectedMain = grandchild;
      s.svc.noteMainHead(grandchild);
      s.advance(10 * 60_000);
      s.svc.noteMainHead(grandchild);
      await s.svc.settle();
      expect(s.spawned).toHaveLength(3);
      await s.finish(2, ok(record({ kind: 'main', pr: 0, headSha: grandchild, baseSha: grandchild, lanes: fixture.records[1].lanes, flakyRetried: retry })));
      await s.svc.settle();
      expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: grandchild,
        localBaseline: { completedAt: null, due: true, credits: 0 } });
      expect(fs.readFileSync(s.svc.auditPath, 'utf8')).toContain('"event":"main-equal-tree-repeat-retry"');
      expect(s.signals).toContainEqual(expect.objectContaining({ key: `local-verify:flaky:${file}`,
        detail: expect.objectContaining({ owner: 'Small Failures', category: 'repeated-retry' }) }));
    } finally { s.svc.shutdown(); }
  });

  it('tracks alternating retry files and ages them out after 24 hours', () => {
    const s = setup();
    const files = (s.svc as unknown as {
      inspectEqualTreeRetryFiles: (r: LocalVerifyRecord) => { files: string[]; repeats: string[] };
      rememberEqualTreeRetryFiles: (files: string[]) => void;
      equalTreeRepeatRetryFiles: Map<string, number>;
    });
    const run = (file: string) => record({ flakyRetried: [{ file, lane: 'unit', firstMessage: 'failed once' }] });
    try {
      expect(files.inspectEqualTreeRetryFiles(run('A.test.ts')).repeats).toEqual([]);
      files.rememberEqualTreeRetryFiles(['A.test.ts']);
      s.advance(1_000);
      expect(files.inspectEqualTreeRetryFiles(run('B.test.ts')).repeats).toEqual([]);
      files.rememberEqualTreeRetryFiles(['B.test.ts']);
      s.advance(1_000);
      expect(files.inspectEqualTreeRetryFiles(run('A.test.ts')).repeats).toEqual(['A.test.ts']);
      s.advance(EQUAL_TREE_REPEAT_RETRY_WINDOW_MS);
      expect(files.inspectEqualTreeRetryFiles(run('A.test.ts')).repeats).toEqual([]);
      expect(files.equalTreeRepeatRetryFiles.size).toBe(0);
    } finally { s.svc.shutdown(); }
  });

  it('clears retry history only after a clean full local main establishes baseline', async () => {
    const head = sha('d');
    const file = 'tests/unit/previous-flake.test.ts';
    const s = setup({ watermark: { lastGreenHead: head } });
    pinMainDispatch(s.svc, async () => head);
    const retrySet = (s.svc as unknown as { equalTreeRepeatRetryFiles: Map<string, number> }).equalTreeRepeatRetryFiles;
    try {
      await s.svc.boot();
      retrySet.set(file, independentSince);
      s.svc.noteMainHead(head);
      await s.svc.settle();
      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: head, baseSha: head, finishedAt: new Date(independentSince).toISOString(), lanes: fixture.records[1].lanes })));
      await s.svc.settle();
      expect(retrySet.size).toBe(0);
      expect((s.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(true);
      expect(s.svc.mainHealth().localBaseline).toMatchObject({ completedAt: independentSince, due: false, credits: 0 });
    } finally { s.svc.shutdown(); }
  });

  it('refreshes the direct baseline for a first retry after restart without marking history known', async () => {
    const head = 'f0df4cfc97adf94d69ea0f1fdf28ef16c2b4b246';
    const baselineHead = sha('b');
    const stateDir = await completeCleanLocalMain(baselineHead);
    // Model a receipt written by a pre-upgrade version: it has no durable repeat-set state.
    const historyPath = path.join(stateDir, 'state/local-verify/flaky-history.json');
    const legacyHistory = JSON.parse(fs.readFileSync(historyPath, 'utf8')) as Record<string, unknown>;
    delete legacyHistory.equalTreeRetryHistory;
    fs.writeFileSync(historyPath, JSON.stringify(legacyHistory));
    const file = 'tests/e2e/agy-wall-held-message-replay-lifecycle.test.ts';
    const test = 'D92 e2e: wall → held message → lift → the session answers that message wave 3: an APP conversation goes the same way (held, told in the app, replayed and bound, deleted by the app reply)';
    const s = setup({ stateDir });
    wireMainLine(s.svc, baselineHead, head);
    wireLease(s.svc, 8);
    s.setDiskVersion('1.0.0');
    const flakyRetried = [{ file, lane: 'e2e', firstMessage: 'failed once in the full e2e lane', namedRetry: true as const,
      failedTests: [test], failedTestsTotal: 1, soloPassedByName: [test], testSetHash: 'f75b1e67cc557e58a3ed216aca8fc0cc98b568a4b42000ea6a25f99445b4d5c0' }];
    try {
      await s.svc.boot();
      s.svc.noteMainHead(baselineHead);
      await s.svc.settle();
      expect(s.spawned).toHaveLength(0);
      s.svc.noteMainHead(head, false);
      const internals = s.svc as unknown as { enqueueMain(sha: string, reason: 'head-changed'): void };
      internals.enqueueMain(head, 'head-changed');
      await s.svc.settle();
      expect(s.spawned).toHaveLength(1);
      expect(s.svc.mainHealth().localBaseline).toMatchObject({ completedAt: independentSince, due: false, credits: 0 });
      const budget = s.svc as unknown as { equalTreeMainCredits: number };
      budget.equalTreeMainCredits = 2;
      expect((s.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(false);
      s.advance(10 * 60_000);
      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: head, baseSha: head,
        finishedAt: new Date(independentSince + 10 * 60_000).toISOString(), lanes: fixture.records[1].lanes, flakyRetried })));
      await s.svc.settle();
      expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: head,
        localBaseline: { completedAt: independentSince + 10 * 60_000, due: false, credits: 0 } });
      expect((s.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(false);
      expect((s.svc as unknown as { equalTreeRepeatRetryFiles: Map<string, number> })
        .equalTreeRepeatRetryFiles.has(file)).toBe(true);
      expect(fs.readFileSync(s.svc.auditPath, 'utf8')).not.toContain('"reason":"retry-history-unknown"');
      const history = JSON.parse(fs.readFileSync(path.join(s.stateDir, 'state/local-verify/flaky-history.json'), 'utf8'));
      expect(history.greenMain).toMatchObject({ headSha: head, notClean: [file] });
      const trust = JSON.parse(fs.readFileSync(path.join(stateDir, 'state/local-verify/peer-trust.json'), 'utf8'));
      expect(trust.anchor).toMatchObject({ head, finishedAt: new Date(independentSince + 10 * 60_000).toISOString() });
      expect(trust.anchor.fullEvidence).toBe(true);

      s.svc.shutdown();
      const rebooted = setup({ stateDir });
      rebooted.advance(10 * 60_000);
      wireLease(rebooted.svc, 8);
      rebooted.setDiskVersion('1.0.0');
      try {
        await rebooted.svc.boot();
        rebooted.svc.noteMainHead(head);
        await rebooted.svc.settle();
        expect(rebooted.spawned).toHaveLength(1);
        expect(rebooted.spawned[0].inputAtSpawn).toMatchObject({ kind: 'main', headSha: head });
      } finally { rebooted.svc.shutdown(); }
    } finally { s.svc.shutdown(); }
  });

  it('after a clean current local main, a non-repeating retried main may establish baseline and remains not-clean', async () => {
    const parent = 'f0df4cfc97adf94d69ea0f1fdf28ef16c2b4b246';
    const current = sha('7');
    const file = 'tests/e2e/agy-wall-held-message-replay-lifecycle.test.ts';
    const test = 'D92 e2e: wall → held message → lift → the session answers that message wave 3: an APP conversation goes the same way (held, told in the app, replayed and bound, deleted by the app reply)';
    const s = setup({ watermark: { lastGreenHead: parent } });
    wireMainLine(s.svc, parent, current);
    const flakyRetried = [{ file, lane: 'e2e', firstMessage: 'failed once in the full e2e lane', namedRetry: true as const,
      failedTests: [test], failedTestsTotal: 1, soloPassedByName: [test], testSetHash: 'f75b1e67cc557e58a3ed216aca8fc0cc98b568a4b42000ea6a25f99445b4d5c0' }];
    try {
      await s.svc.boot();
      s.svc.noteMainHead(parent);
      await s.svc.settle();
      expect(s.spawned).toHaveLength(1);
      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: parent, baseSha: parent, lanes: fixture.records[1].lanes })));
      await s.svc.settle();
      expect((s.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(true);

      s.svc.noteMainHead(current, false);
      s.advance(10 * 60_000);
      const internals = s.svc as unknown as { enqueueMain(sha: string, reason: 'head-changed'): void };
      internals.enqueueMain(current, 'head-changed');
      await s.svc.settle();
      await s.flush();
      expect(s.spawned).toHaveLength(2);
      await s.finish(1, ok(record({ kind: 'main', pr: 0, headSha: current, baseSha: current,
        finishedAt: new Date(independentSince + 10 * 60_000).toISOString(), lanes: fixture.records[1].lanes, flakyRetried })));
      await s.svc.settle();
      await s.flush();
      await s.flush();
      expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: current,
        localBaseline: { completedAt: independentSince + 10 * 60_000, due: false, credits: 0 } });
      expect((s.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(true);
      expect((s.svc as unknown as { equalTreeRepeatRetryFiles: Map<string, number> })
        .equalTreeRepeatRetryFiles.has(file)).toBe(true);
      const history = JSON.parse(fs.readFileSync(path.join(s.stateDir, 'state/local-verify/flaky-history.json'), 'utf8'));
      expect(history.greenMain).toMatchObject({ headSha: current, notClean: [file] });
    } finally { s.svc.shutdown(); }
  });

  it.each(['first', 'recorded', 'unreadable', 'lease-changed'] as const)(
    'judges a direct main retry without a second run (%s)',
    async (scenario) => {
      const head = sha('b');
      const s = setup({ watermark: { lastGreenHead: head } });
      wireLease(s.svc, 7);
      pinMainDispatch(s.svc, async () => head);
      s.setDiskVersion('1.0.0');
      const firstFile = 'tests/unit/first.test.ts';
      const result = (file: string, coverage: string, minute: number): VerifyRunResult => ({
        kind: 'record', reasons: [], overlaps: [], keptWorktree: null,
        record: record({
          kind: 'main', pr: 0, headSha: head, baseSha: head, lanes: fixture.records[1].lanes,
          startedAt: new Date(independentSince + (minute - 1) * 60_000).toISOString(),
          finishedAt: new Date(independentSince + minute * 60_000).toISOString(),
          flakyRetried: [{ file, lane: 'unit', firstMessage: 'failed once' }],
        }),
        retriedMainEvidence: { coverage, failedFiles: [file] },
      });
      try {
        await s.svc.boot();
        s.svc.noteMainHead(head);
        await s.svc.settle();
        expect(s.spawned).toHaveLength(1);
        const historyPath = path.join(s.stateDir, 'state/local-verify/flaky-history.json');
        if (scenario === 'unreadable') fs.writeFileSync(historyPath, '{');
        if (scenario === 'lease-changed') wireLease(s.svc, 8);
        if (scenario === 'recorded') {
          const internal = s.svc as unknown as { rememberEqualTreeRetryFiles(files: string[]): void };
          internal.rememberEqualTreeRetryFiles([firstFile]);
        }
        s.advance(60_000);
        await s.finish(0, result(firstFile, 'a'.repeat(64), 1));
        await s.svc.settle();
        const audit = fs.readFileSync(s.svc.auditPath, 'utf8');
        if (scenario === 'first') {
          expect(s.svc.mainHealth().localBaseline).toMatchObject({ due: false, credits: 0, completedAt: independentSince + 60_000 });
          expect(s.spawned).toHaveLength(1);
          expect(JSON.parse(fs.readFileSync(historyPath, 'utf8')).equalTreeRetryHistory)
            .toMatchObject({ known: false, cleanMain: null, files: [{ file: firstFile }] });
          expect(audit).not.toContain('main-retried-baseline-confirmation-queued');
        } else {
          expect(s.svc.mainHealth().localBaseline?.completedAt ?? null).toBeNull();
          if (scenario === 'unreadable') expect(audit).toContain('retry-history-unreadable');
          if (scenario === 'recorded') expect(audit).toContain('main-equal-tree-repeat-retry');
        }
      } finally { s.svc.shutdown(); }
    },
  );

  it('restores a durable non-repeating retry set across a same-holder restart', async () => {
    const cleanHead = sha('8');
    const retryHead = sha('9');
    const file = 'tests/e2e/non-repeating-retry.test.ts';
    const retry = [{ file, lane: 'e2e', firstMessage: 'failed once', namedRetry: true as const,
      failedTests: ['one transient failure'], failedTestsTotal: 1, soloPassedByName: ['one transient failure'], testSetHash: 'a'.repeat(64) }];
    const first = setup({ watermark: { lastGreenHead: cleanHead } });
    wireLease(first.svc, 7);
    pinMainDispatch(first.svc, async () => cleanHead);
    try {
      await first.svc.boot();
      await first.svc.tick();
      first.svc.noteMainHead(cleanHead);
      await first.svc.settle();
      expect(first.spawned).toHaveLength(1);
      await first.finish(0, ok(record({ kind: 'main', pr: 0, headSha: cleanHead, baseSha: cleanHead,
        finishedAt: new Date(independentSince).toISOString(), lanes: fixture.records[1].lanes })));
      await first.svc.settle();
      expect((first.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(true);
    } finally { first.svc.shutdown(); }

    const second = setup({ stateDir: first.stateDir });
    wireMainLine(second.svc, cleanHead, retryHead);
    wireLease(second.svc, 7);
    second.setDiskVersion('1.0.0');
    let current = cleanHead;
    pinMainDispatch(second.svc, async () => current);
    try {
      await second.svc.boot();
      const restoredOnBoot = (second.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown;
      expect(restoredOnBoot, fs.readFileSync(second.svc.auditPath, 'utf8')).toBe(true);
      second.svc.noteMainHead(cleanHead);
      await second.svc.settle();
      expect(second.spawned).toHaveLength(0);
      current = retryHead;
      second.svc.noteMainHead(retryHead, false);
      second.advance(10 * 60_000);
      (second.svc as unknown as { enqueueMain(sha: string, reason: 'head-changed'): void }).enqueueMain(retryHead, 'head-changed');
      await second.svc.settle();
      expect(second.spawned).toHaveLength(1);
      await second.finish(0, ok(record({ kind: 'main', pr: 0, headSha: retryHead, baseSha: retryHead,
        finishedAt: new Date(independentSince + 10 * 60_000).toISOString(), lanes: fixture.records[1].lanes, flakyRetried: retry })));
      await second.svc.settle();
      expect(second.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: retryHead,
        localBaseline: { completedAt: independentSince + 10 * 60_000, due: false, credits: 0 } });
      const history = JSON.parse(fs.readFileSync(path.join(second.stateDir, 'state/local-verify/flaky-history.json'), 'utf8'));
      expect(history.equalTreeRetryHistory).toMatchObject({ known: true, files: [{ file }], cleanMain: { headSha: cleanHead } });
      expect(history.greenMain).toMatchObject({ headSha: retryHead, notClean: [file] });
    } finally { second.svc.shutdown(); }

    const third = setup({ stateDir: first.stateDir });
    wireLease(third.svc, 7);
    third.setDiskVersion('1.0.0');
    third.advance(10 * 60_000);
    try {
      await third.svc.boot();
      third.svc.noteMainHead(retryHead);
      await third.svc.settle();
      expect(third.spawned).toHaveLength(0);
      const internals = third.svc as unknown as {
        equalTreeRetryHistoryKnown: boolean;
        equalTreeRepeatRetryFiles: Map<string, number>;
        inspectEqualTreeRetryFiles(record: LocalVerifyRecord): { repeats: string[] };
      };
      expect(internals.equalTreeRetryHistoryKnown).toBe(true);
      expect(internals.equalTreeRepeatRetryFiles.has(file)).toBe(true);
      expect(internals.inspectEqualTreeRetryFiles(record({ flakyRetried: retry })).repeats).toEqual([file]);
    } finally { third.svc.shutdown(); }

    const brokenLease = setup({ stateDir: first.stateDir });
    wireLease(brokenLease.svc, 9);
    brokenLease.setDiskVersion('1.0.0');
    brokenLease.advance(10 * 60_000);
    try {
      await brokenLease.svc.boot();
      brokenLease.svc.noteMainHead(retryHead);
      await brokenLease.svc.settle();
      expect((brokenLease.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(false);
      expect(brokenLease.spawned).toHaveLength(1);
    } finally { brokenLease.svc.shutdown(); }
  });

  // ── 2026-12-14: retry history restores from its own evidence (Identity design CONCUR) ──
  // A clean local main, then a current main with a first retry of `file`: the saved state is a
  // retrying receipt whose startup credit depends on the restored retry history.
  async function retriedGreenState() {
    const cleanHead = sha('8');
    const retryHead = sha('9');
    const file = 'tests/e2e/non-repeating-retry.test.ts';
    const retryOf = (f: string) => [{ file: f, lane: 'e2e', firstMessage: 'failed once', namedRetry: true as const,
      failedTests: ['one transient failure'], failedTestsTotal: 1, soloPassedByName: ['one transient failure'], testSetHash: 'a'.repeat(64) }];
    const stateDir = await completeCleanLocalMain(cleanHead);
    const second = setup({ stateDir });
    wireMainLine(second.svc, cleanHead, retryHead);
    wireLease(second.svc, 7);
    second.setDiskVersion('1.0.0');
    let current = cleanHead;
    pinMainDispatch(second.svc, async () => current);
    try {
      await second.svc.boot();
      expect((second.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(true);
      second.svc.noteMainHead(cleanHead);
      await second.svc.settle();
      current = retryHead;
      second.svc.noteMainHead(retryHead, false);
      second.advance(10 * 60_000);
      (second.svc as unknown as { enqueueMain(sha: string, reason: 'head-changed'): void }).enqueueMain(retryHead, 'head-changed');
      await second.svc.settle();
      expect(second.spawned).toHaveLength(1);
      await second.finish(0, ok(record({ kind: 'main', pr: 0, headSha: retryHead, baseSha: retryHead,
        finishedAt: new Date(independentSince + 10 * 60_000).toISOString(), lanes: fixture.records[1].lanes, flakyRetried: retryOf(file) })));
      await second.svc.settle();
    } finally { second.svc.shutdown(); }
    return { stateDir, cleanHead, retryHead, file, retryOf };
  }
  const lv = (dir: string, name: string) => path.join(dir, 'state/local-verify', name);
  const editJson = (file: string, edit: (o: Record<string, any>) => void) => {
    const o = JSON.parse(fs.readFileSync(file, 'utf8'));
    edit(o);
    fs.writeFileSync(file, JSON.stringify(o));
  };
  const bootRows = (auditPath: string) => {
    const rows = fs.readFileSync(auditPath, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>);
    return rows.slice(rows.map((r) => r.event).lastIndexOf('boot'));
  };

  // ── 2026-12-30: a landing that had needed a second try left no receipt, so the next start checked
  // main in full at once, ahead of the changes that waited. That one reason is the clock's now.
  const secondTryLanding = {
    pr: 4569, mergeCommit: '1a992708d747ec0c6a3be57b196ca4141c2f2193',
    parents: ['f0df4cfc97adf94d69ea0f1fdf28ef16c2b4b246', 'b5313b14fed2a998a48744716079981e0c7927bc'],
    tree: 'a46a294e7ba38158e02360c17c75a61fdfb32616',
  };
  const secondTryOf = (file: string) => [{ file, lane: 'e2e', firstMessage: 'failed once', namedRetry: true as const,
    failedTests: ['one transient failure'], failedTestsTotal: 1, soloPassedByName: ['one transient failure'], testSetHash: 'a'.repeat(64) }];
  const releaseHead = sha('4');
  /** The state a landing with a second try leaves behind; with `release`, main then moved on to the release of it. */
  async function landedAfterSecondTry(release = false, before?: (svc: LocalVerifyService) => void, notedBy?: string): Promise<{ stateDir: string; head: string }> {
    const landing = secondTryLanding;
    const s = await observe({ landing, byClock: true, epoch: 7, retained: beforeLanding({ pr: landing.pr, headSha: landing.parents[1],
      baseSha: landing.parents[0], mergeTree: landing.tree, flakyRetried: secondTryOf('tests/e2e/one-second-try.test.ts') }) });
    try {
      expect(s.landingRuns).toHaveLength(0);
      expect(s.svc.mainHealth().lastGreenHead).toBe(landing.mergeCommit);
      if (release) {
        const inner = s.svc as unknown as { seams: LocalVerifyServiceSeams; trust(): { mainSecondTry?: { verifierVersion: string } }; creditRelease(sha: string, parent: string, info: object, current: () => boolean): Promise<boolean> };
        inner.seams.baseHead = async () => releaseHead;
        const note = inner.trust().mainSecondTry;
        if (notedBy && note) note.verifierVersion = notedBy;
        const info = { subject: 'chore: release v1.0.1 [skip ci]', parents: [landing.mergeCommit], tree: sha('e'), releaseDelta: '9'.repeat(64),
          files: [{ filename: 'package-lock.json' }] };
        expect(await inner.creditRelease(releaseHead, landing.mergeCommit, info, () => true)).toBe(true);
      }
      before?.(s.svc);
    } finally { s.svc.shutdown(); }
    return { stateDir: s.stateDir, head: release ? releaseHead : landing.mergeCommit };
  }
  /** Main's own full check is green, but only by the second try of a file that had needed one before. */
  async function checkedWithRepeatedSecondTry(): Promise<{ stateDir: string; head: string }> {
    const r = await retriedGreenState();
    const head = sha('6');
    const s = setup({ stateDir: r.stateDir });
    wireMainLine(s.svc, r.cleanHead, r.retryHead, head);
    wireLease(s.svc, 7);
    s.setDiskVersion('1.0.0');
    s.svc.setMainCheckByClock(() => true);
    s.advance(20 * 60_000);
    pinMainDispatch(s.svc, async () => head);
    try {
      await s.svc.boot();
      s.svc.noteMainHead(head, false);
      (s.svc as unknown as { enqueueMain(sha: string, reason: 'rerun'): void }).enqueueMain(head, 'rerun');
      await s.svc.settle();
      expect(s.spawned).toHaveLength(1);
      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: head, baseSha: head,
        finishedAt: new Date(s.now()).toISOString(), lanes: fixture.records[1].lanes, flakyRetried: r.retryOf(r.file) })));
      await s.svc.settle();
      expect(bootRows(s.svc.auditPath)).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-repeat-retry', headSha: head }));
    } finally { s.svc.shutdown(); }
    return { stateDir: r.stateDir, head };
  }
  async function startAgain(state: { stateDir: string; head: string }, o: { epoch?: number; byClock?: boolean; version?: string } = {}) {
    const next = setup({ stateDir: state.stateDir, ...(o.version ? { verifierVersion: o.version } : {}) });
    wireLease(next.svc, o.epoch ?? 7);
    next.setDiskVersion(o.version ?? '1.0.0');
    next.svc.setMainCheckByClock(() => o.byClock ?? true);
    next.advance(30 * 60_000);
    await next.svc.boot();
    next.svc.noteMainHead(state.head);
    await next.svc.settle();
    // The regular tick carries the holding on to the new lease number, as between two real restarts.
    await next.svc.tick();
    await next.svc.settle();
    return { ...next, rows: () => bootRows(next.svc.auditPath) };
  }

  it.each([
    ['a landing that needed a second try', () => landedAfterSecondTry()],
    ['the release of such a landing', () => landedAfterSecondTry(true)],
    ['a check of main that repeated a second try', () => checkedWithRepeatedSecondTry()],
  ] as const)('two restarts in a row after %s leave the full check of main to the clock', async (_name, make) => {
    const state = await make();
    for (const epoch of [8, 9]) {
      const next = await startAgain(state, { epoch });
      try {
        expect(next.spawned, JSON.stringify(next.rows())).toHaveLength(0);
        expect(next.svc.snapshot().queue).toEqual([]);
        expect(next.rows()).toContainEqual(expect.objectContaining({ event: 'main-check-left-to-clock', headSha: state.head, reason: 'second-try' }));
        expect(next.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: state.head });
        // Left to the clock is not checked: nothing here counts as this machine's own proof.
        expect(next.svc.mainHealth().localBaseline).toMatchObject({ completedAt: null, due: true });
      } finally { next.svc.shutdown(); }
    }
  });

  it('the clock still brings the full check when its hour has come', async () => {
    const next = await startAgain(await landedAfterSecondTry(), { epoch: 8 });
    try {
      expect(next.spawned).toHaveLength(0);
      next.advance(24 * 60 * 60_000);
      (next.svc as unknown as { maybeEnqueueLocalCorroboration(): void }).maybeEnqueueLocalCorroboration();
      await next.svc.settle();
      expect(next.spawned).toHaveLength(1);
      expect(next.rows()).toContainEqual(expect.objectContaining({ event: 'main-local-corroboration' }));
    } finally { next.svc.shutdown(); }
  });

  it('a release does not renew the note of an older program: main is checked at once', async () => {
    const next = await startAgain(await landedAfterSecondTry(true, undefined, '0.9.0'), { epoch: 8 });
    try {
      expect(next.spawned, JSON.stringify(next.rows())).toHaveLength(1);
    } finally { next.svc.shutdown(); }
  });

  // Everything else about the start stays: main is checked in full at once.
  const trustOf = (dir: string) => lv(dir, 'peer-trust.json');
  it.each([
    { name: 'the clock is off', start: { byClock: false } },
    { name: 'the program has changed', start: { version: '2.0.0' } },
    { name: 'the history cannot be read', edit: (dir: string) => fs.writeFileSync(lv(dir, 'flaky-history.json'), '{') },
    { name: 'nothing says why the receipt is missing', edit: (dir: string) => editJson(trustOf(dir), (t) => { delete t.mainSecondTry; }) },
    { name: 'the second try belonged to another head', edit: (dir: string) => editJson(trustOf(dir), (t) => { if (t.mainSecondTry) t.mainSecondTry.head = sha('5'); }) },
    { name: 'the second try was noted under other rules', edit: (dir: string) => editJson(trustOf(dir), (t) => { if (t.mainSecondTry) t.mainSecondTry.policyHash = 'f'.repeat(64); }) },
    { name: 'this machine never checked main itself', edit: (dir: string) => editJson(trustOf(dir), (t) => { t.anchor = null; }) },
    { name: 'another computer led in between', start: { epoch: 11 } },
    { name: 'somebody had ordered the check', before: (svc: LocalVerifyService) =>
      (svc as unknown as { enqueueMain(sha: string, why: 'rerun'): void }).enqueueMain(secondTryLanding.mergeCommit, 'rerun') },
  ] as Array<{ name: string; start?: { byClock?: boolean; version?: string; epoch?: number }; edit?: (dir: string) => void; before?: (svc: LocalVerifyService) => void }>)(
    'checks main at once, as before, when $name', async ({ start, edit, before }) => {
      const state = await landedAfterSecondTry(false, before);
      edit?.(state.stateDir);
      const next = await startAgain(state, { epoch: 8, ...start });
      try {
        expect(next.spawned, JSON.stringify(next.rows())).toHaveLength(1);
        expect(next.rows().filter((row) => row.event === 'main-check-left-to-clock' && row.reason === 'second-try')).toEqual([]);
      } finally { next.svc.shutdown(); }
    });

  // Identity term 4, call site one (the startup observation): identical retry files on a different
  // head or time of the local green give no direct credit; the same run still does.
  it.each([
    { name: 'the same run', mutate: (_g: Record<string, any>) => {}, reused: true },
    { name: 'a different time', mutate: (g: Record<string, any>) => { g.finishedAt = new Date(independentSince + 9 * 60_000).toISOString(); }, reused: false },
    { name: 'a different head', mutate: (g: Record<string, any>) => { g.headSha = sha('7'); }, reused: false },
  ])('a retrying startup receipt on $name with identical retry files: direct credit reused = $reused', async ({ mutate, reused }) => {
    const r = await retriedGreenState();
    editJson(lv(r.stateDir, 'flaky-history.json'), (h) => mutate(h.greenMain));
    const next = setup({ stateDir: r.stateDir });
    wireLease(next.svc, 7);
    next.setDiskVersion('1.0.0');
    next.advance(10 * 60_000);
    try {
      await next.svc.boot();
      // The retry evidence itself is intact, so the history is known either way.
      expect((next.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(true);
      next.svc.noteMainHead(r.retryHead);
      await next.svc.settle();
      const rows = bootRows(next.svc.auditPath);
      expect(rows.some((row) => row.event === 'main-startup-receipt-reused')).toBe(reused);
      expect(next.spawned).toHaveLength(reused ? 0 : 1);
      if (!reused) {
        expect(rows).toContainEqual(expect.objectContaining({ event: 'main-startup-receipt-rejected', reason: 'prior-main-not-clean-or-unknown' }));
        expect(next.svc.mainHealth().localBaseline?.completedAt ?? null).toBeNull();
      }
    } finally { next.svc.shutdown(); }
  });

  // Stale, mismatched, invalidated and incomplete retry evidence: the restore is refused with its
  // B16 `failed` cause and the retrying receipt gets no credit.
  it.each([
    { name: 'stale (past the 2.5 h cap)', failed: 'history-age', advanceMs: 3 * 60 * 60_000 },
    { name: 'another machine', failed: 'history-machine', history: (s: Record<string, any>) => { s.proof.machineId = 'm9'; } },
    { name: 'another verifier', failed: 'history-verifier-version', history: (s: Record<string, any>) => { s.proof.verifierVersion = '0.9.0'; } },
    { name: 'another policy', failed: 'history-policy', history: (s: Record<string, any>) => { s.proof.policyHash = 'another-policy'; } },
    { name: 'another Node', failed: 'history-node-version', history: (s: Record<string, any>) => { s.proof.nodeVersion = 'v22'; } },
    { name: 'a broken lease holding', failed: 'history-holding-changed', epoch: 9 },
    { name: 'a missing stored history holding', failed: 'history-no-holding', history: (s: Record<string, any>) => { s.holding = null; } },
    { name: 'a missing stored trust holding', failed: 'trust-no-holding', trust: (t: Record<string, any>) => { t.holding = null; } },
    { name: 'a retried file missing from the rows', failed: 'not-clean-file-missing', history: (s: Record<string, any>) => { s.files = []; } },
    { name: 'no clean origin', failed: 'history-no-clean-main', history: (s: Record<string, any>) => { s.cleanMain = null; } },
    { name: 'no proof of who wrote it', failed: 'history-proof-missing', history: (s: Record<string, any>) => { delete s.proof; s.anchor = null; } },
    { name: 'a persistence failure (written not known)', failed: 'history-not-known', history: (s: Record<string, any>) => { s.known = false; } },
    { name: 'an outstanding pending write', failed: 'pending-attempt', pending: true },
  ])('retry evidence with $name is not restored and gives no credit', async (c) => {
    const r = await retriedGreenState();
    if (c.history) editJson(lv(r.stateDir, 'flaky-history.json'), (h) => c.history!(h.equalTreeRetryHistory));
    if (c.trust) editJson(lv(r.stateDir, 'peer-trust.json'), c.trust);
    if (c.pending) {
      fs.writeFileSync(lv(r.stateDir, 'equal-tree-retry-history.pending.json'), JSON.stringify({
        v: 1, processToken: 'a-process-that-died', attempts: [{ attemptToken: 'interrupted', at: new Date(independentSince).toISOString() }],
      }));
    }
    const next = setup({ stateDir: r.stateDir });
    wireLease(next.svc, c.epoch ?? 7);
    next.setDiskVersion('1.0.0');
    next.advance(c.advanceMs ?? 10 * 60_000);
    try {
      await next.svc.boot();
      expect((next.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(false);
      const refused = bootRows(next.svc.auditPath).filter((row) => row.event === 'equal-tree-retry-history-restore-refused');
      expect(refused[0]).toMatchObject({ failed: c.failed });
      next.svc.noteMainHead(r.retryHead);
      await next.svc.settle();
      const rows = bootRows(next.svc.auditPath);
      expect(rows.some((row) => row.event === 'main-startup-receipt-reused')).toBe(false);
      expect(rows.some((row) => row.event === 'main-startup-credit-restored')).toBe(false);
      expect(next.spawned).toHaveLength(1);
      expect(next.svc.mainHealth().localBaseline?.completedAt ?? null).toBeNull();
    } finally { next.svc.shutdown(); }
  });

  it('a genuine later full run: the history survives an anchor without full evidence, a repeat is still refused after restart, a first retry is still accepted', async () => {
    const r = await retriedGreenState();
    const head3 = sha('a');
    const otherFile = 'tests/e2e/another-transient.test.ts';
    // Process three: a later current main repeats the same retried file. The repeat invalidates
    // the baseline and replaces the anchor without full evidence.
    const third = setup({ stateDir: r.stateDir });
    wireMainLine(third.svc, r.cleanHead, r.retryHead, head3);
    wireLease(third.svc, 7);
    third.setDiskVersion('1.0.0');
    let current = r.retryHead;
    pinMainDispatch(third.svc, async () => current);
    third.advance(10 * 60_000);
    try {
      await third.svc.boot();
      third.svc.noteMainHead(r.retryHead);
      await third.svc.settle();
      expect(third.spawned).toHaveLength(0);
      current = head3;
      third.svc.noteMainHead(head3, false);
      third.advance(10 * 60_000);
      (third.svc as unknown as { enqueueMain(sha: string, reason: 'head-changed'): void }).enqueueMain(head3, 'head-changed');
      await third.svc.settle();
      expect(third.spawned).toHaveLength(1);
      await third.finish(0, ok(record({ kind: 'main', pr: 0, headSha: head3, baseSha: head3,
        finishedAt: new Date(independentSince + 20 * 60_000).toISOString(), lanes: fixture.records[1].lanes, flakyRetried: r.retryOf(r.file) })));
      await third.svc.settle();
      expect(third.spawned).toHaveLength(1);
      expect(fs.readFileSync(third.svc.auditPath, 'utf8')).toContain('"event":"main-equal-tree-repeat-retry"');
      const trust = JSON.parse(fs.readFileSync(lv(r.stateDir, 'peer-trust.json'), 'utf8'));
      expect(trust.anchor).toMatchObject({ head: head3 });
      expect(trust.anchor.fullEvidence).toBeUndefined();
      expect(trust.mainCredit).toBeUndefined();
      const history = JSON.parse(fs.readFileSync(lv(r.stateDir, 'flaky-history.json'), 'utf8'));
      // Before this change the missing full anchor wrote known:false here.
      expect(history.equalTreeRetryHistory).toMatchObject({ known: true, anchor: null, files: [{ file: r.file }],
        proof: { machineId: 'm1', verifierVersion: '1.0.0', nodeVersion: 'v24' } });
    } finally { third.svc.shutdown(); }

    // Process four: the history is known again, the repeat is still a repeat, and the invalidated
    // receipt gives no credit: the head is checked in full.
    const fourth = setup({ stateDir: r.stateDir });
    wireMainLine(fourth.svc, r.cleanHead, r.retryHead, head3);
    wireLease(fourth.svc, 7);
    fourth.setDiskVersion('1.0.0');
    pinMainDispatch(fourth.svc, async () => head3);
    fourth.advance(30 * 60_000);
    try {
      await fourth.svc.boot();
      const internals = fourth.svc as unknown as {
        equalTreeRetryHistoryKnown: boolean;
        inspectEqualTreeRetryFiles(record: LocalVerifyRecord): { repeats: string[] };
      };
      expect(internals.equalTreeRetryHistoryKnown, fs.readFileSync(fourth.svc.auditPath, 'utf8')).toBe(true);
      expect(internals.inspectEqualTreeRetryFiles(record({ flakyRetried: r.retryOf(r.file) })).repeats).toEqual([r.file]);
      expect(internals.inspectEqualTreeRetryFiles(record({ flakyRetried: r.retryOf(otherFile) })).repeats).toEqual([]);
      fourth.svc.noteMainHead(head3);
      await fourth.svc.settle();
      const rows = bootRows(fourth.svc.auditPath);
      expect(rows.some((row) => row.event === 'main-startup-receipt-reused')).toBe(false);
      expect(fourth.spawned).toHaveLength(1);
      // The full check retries a different file for the first time: a first retry with known
      // history is accepted as the baseline, which an unknown history refused before.
      await fourth.finish(0, ok(record({ kind: 'main', pr: 0, headSha: head3, baseSha: head3,
        finishedAt: new Date(independentSince + 30 * 60_000).toISOString(), lanes: fixture.records[1].lanes, flakyRetried: r.retryOf(otherFile) })));
      await fourth.svc.settle();
      expect(fourth.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: head3,
        localBaseline: { completedAt: independentSince + 30 * 60_000, due: false, credits: 0 } });
      expect(bootRows(fourth.svc.auditPath).some((row) => row.reason === 'retry-history-unknown')).toBe(false);
      expect(internals.inspectEqualTreeRetryFiles(record({ flakyRetried: r.retryOf(r.file) })).repeats).toEqual([r.file]);
    } finally { fourth.svc.shutdown(); }
  });

  it('a persistence failure reaches the history file: a restart does not restore the older known history', async () => {
    const head = sha('c');
    const stateDir = await completeCleanLocalMain(head);
    const second = setup({ stateDir });
    wireLease(second.svc, 7);
    second.setDiskVersion('1.0.0');
    try {
      await second.svc.boot();
      const internals = second.svc as unknown as { equalTreeRetryHistoryKnown: boolean; failEqualTreeRetryHistoryPersistence(reason: string): void };
      expect(internals.equalTreeRetryHistoryKnown).toBe(true);
      internals.failEqualTreeRetryHistoryPersistence('late-parent-anchor-write-failed');
      expect(JSON.parse(fs.readFileSync(lv(stateDir, 'flaky-history.json'), 'utf8')).equalTreeRetryHistory.known).toBe(false);
      expect(fs.existsSync(lv(stateDir, 'equal-tree-retry-history.pending.json'))).toBe(false);
    } finally { second.svc.shutdown(); }
    const restarted = setup({ stateDir });
    wireLease(restarted.svc, 7);
    restarted.setDiskVersion('1.0.0');
    try {
      await restarted.svc.boot();
      expect((restarted.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(false);
      expect(bootRows(restarted.svc.auditPath).filter((row) => row.event === 'equal-tree-retry-history-restore-refused')[0])
        .toMatchObject({ failed: 'history-not-known' });
    } finally { restarted.svc.shutdown(); }
  });

  it('when the not-known rewrite also fails, a pending marker keeps a restart from restoring', async () => {
    const head = sha('c');
    const stateDir = await completeCleanLocalMain(head);
    const second = setup({ stateDir });
    wireLease(second.svc, 7);
    second.setDiskVersion('1.0.0');
    try {
      await second.svc.boot();
      const internals = second.svc as unknown as { writeFlakyHistory: (history: unknown) => boolean; failEqualTreeRetryHistoryPersistence(reason: string): void };
      internals.writeFlakyHistory = () => false;
      internals.failEqualTreeRetryHistoryPersistence('history-write-failed');
      expect(JSON.parse(fs.readFileSync(lv(stateDir, 'equal-tree-retry-history.pending.json'), 'utf8')))
        .toMatchObject({ attempts: [expect.objectContaining({ attemptToken: 'retry-history-persistence-failed' })] });
    } finally { second.svc.shutdown(); }
    const restarted = setup({ stateDir });
    wireLease(restarted.svc, 7);
    restarted.setDiskVersion('1.0.0');
    try {
      await restarted.svc.boot();
      expect((restarted.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(false);
      expect(bootRows(restarted.svc.auditPath).filter((row) => row.event === 'equal-tree-retry-history-restore-refused')[0])
        .toMatchObject({ reason: 'pending-attempt', failed: 'pending-attempt' });
    } finally { restarted.svc.shutdown(); }
  });

  it('a successful trust invalidation alone keeps a restart from restoring when the history rewrite and the marker both fail; a fresh clean run lifts it', async () => {
    const r = await retriedGreenState();
    // Process three: the trust write succeeds, the not-known history rewrite fails, and the pending
    // marker cannot be created (none exists). The old known history stays on disk.
    const failing = setup({ stateDir: r.stateDir });
    wireLease(failing.svc, 7);
    failing.setDiskVersion('1.0.0');
    failing.advance(10 * 60_000);
    try {
      await failing.svc.boot();
      const internals = failing.svc as unknown as {
        equalTreeRetryHistoryKnown: boolean;
        writeFlakyHistory: (history: unknown) => boolean;
        beginEqualTreeRetryHistoryAttempt: (token: string) => boolean;
        failEqualTreeRetryHistoryPersistence(reason: string): void;
      };
      expect(internals.equalTreeRetryHistoryKnown).toBe(true);
      internals.writeFlakyHistory = () => false;
      internals.beginEqualTreeRetryHistoryAttempt = () => false;
      internals.failEqualTreeRetryHistoryPersistence('history-write-failed');
      expect(JSON.parse(fs.readFileSync(lv(r.stateDir, 'flaky-history.json'), 'utf8')).equalTreeRetryHistory.known).toBe(true);
      expect(fs.existsSync(lv(r.stateDir, 'equal-tree-retry-history.pending.json'))).toBe(false);
      const trust = JSON.parse(fs.readFileSync(lv(r.stateDir, 'peer-trust.json'), 'utf8'));
      expect(typeof trust.retryHistoryInvalidatedAt).toBe('string');
      expect(trust.anchor.fullEvidence).toBeUndefined();
    } finally { failing.svc.shutdown(); }

    // Process four: the invalidation is honored. History unknown, a named refusal, no retry credit.
    const restarted = setup({ stateDir: r.stateDir });
    wireLease(restarted.svc, 7);
    restarted.setDiskVersion('1.0.0');
    pinMainDispatch(restarted.svc, async () => r.retryHead);
    restarted.advance(15 * 60_000);
    try {
      await restarted.svc.boot();
      expect((restarted.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(false);
      expect(bootRows(restarted.svc.auditPath).filter((row) => row.event === 'equal-tree-retry-history-restore-refused')[0])
        .toMatchObject({ reason: 'receipt-or-identity-mismatch', failed: 'trust-retry-invalidated' });
      restarted.svc.noteMainHead(r.retryHead);
      await restarted.svc.settle();
      const rows = bootRows(restarted.svc.auditPath);
      expect(rows.some((row) => row.event === 'main-startup-receipt-reused')).toBe(false);
      expect(rows.some((row) => row.event === 'main-startup-credit-restored')).toBe(false);
      expect(restarted.svc.mainHealth().localBaseline?.completedAt ?? null).toBeNull();
      expect(restarted.spawned).toHaveLength(1);
      // Recovery: a fresh clean full run of the current head establishes new evidence and lifts it.
      await restarted.finish(0, ok(record({ kind: 'main', pr: 0, headSha: r.retryHead, baseSha: r.retryHead,
        finishedAt: new Date(independentSince + 15 * 60_000).toISOString(), lanes: fixture.records[1].lanes })));
      await restarted.svc.settle();
      expect((restarted.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(true);
      expect(fs.readFileSync(restarted.svc.auditPath, 'utf8')).toContain('"event":"equal-tree-retry-history-invalidation-cleared"');
      const trust = JSON.parse(fs.readFileSync(lv(r.stateDir, 'peer-trust.json'), 'utf8'));
      expect(trust.retryHistoryInvalidatedAt ?? null).toBeNull();
      expect(JSON.parse(fs.readFileSync(lv(r.stateDir, 'flaky-history.json'), 'utf8')).equalTreeRetryHistory)
        .toMatchObject({ known: true, cleanMain: { headSha: r.retryHead } });
    } finally { restarted.svc.shutdown(); }

    // Process five: the fresh history restores again after a further restart.
    const recovered = setup({ stateDir: r.stateDir });
    wireLease(recovered.svc, 7);
    recovered.setDiskVersion('1.0.0');
    recovered.advance(20 * 60_000);
    try {
      await recovered.svc.boot();
      expect((recovered.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown,
        fs.readFileSync(recovered.svc.auditPath, 'utf8')).toBe(true);
      const rows = bootRows(recovered.svc.auditPath);
      expect(rows.some((row) => row.event === 'equal-tree-retry-history-restored')).toBe(true);
      expect(rows.some((row) => row.event === 'equal-tree-retry-history-restore-refused')).toBe(false);
    } finally { recovered.svc.shutdown(); }
  });

  it('does not restore an older retry receipt after a retry-state write fails', async () => {
    const head = sha('c');
    const stateDir = await completeCleanLocalMain(head);
    const second = setup({ stateDir });
    wireLease(second.svc, 7);
    second.setDiskVersion('1.0.0');
    try {
      await second.svc.boot();
      await second.svc.settle();
      expect(second.spawned).toHaveLength(0);
      const internals = second.svc as unknown as {
        beginEqualTreeRetryHistoryAttempt(token: string): boolean;
        persistEqualTreeRetryHistory(clearPendingMarker?: boolean, token?: string): boolean;
        clearEqualTreeRetryHistoryAttempt(token?: string): boolean;
        writeFlakyHistory: (history: unknown) => boolean;
        equalTreeRetryHistoryKnown: boolean;
      };
      expect(internals.beginEqualTreeRetryHistoryAttempt('failed-write-attempt')).toBe(true);
      internals.writeFlakyHistory = () => false;
      expect(internals.persistEqualTreeRetryHistory(false)).toBe(false);
      expect(fs.existsSync(path.join(stateDir, 'state/local-verify/equal-tree-retry-history.pending.json'))).toBe(true);
      expect(JSON.parse(fs.readFileSync(path.join(stateDir, 'state/local-verify/equal-tree-retry-history.pending.json'), 'utf8')))
        .toMatchObject({ attempts: [expect.objectContaining({ attemptToken: 'failed-write-attempt' })] });
      expect(internals.equalTreeRetryHistoryKnown).toBe(false);
    } finally { second.svc.shutdown(); }

    const restarted = setup({ stateDir });
    wireLease(restarted.svc, 7);
    restarted.setDiskVersion('1.0.0');
    try {
      await restarted.svc.boot();
      restarted.svc.noteMainHead(head);
      await restarted.svc.settle();
      expect((restarted.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(false);
      expect(fs.readFileSync(restarted.svc.auditPath, 'utf8')).toContain('"reason":"pending-attempt"');
      expect(fs.existsSync(path.join(stateDir, 'state/local-verify/equal-tree-retry-history.pending.json'))).toBe(true);
      expect(restarted.spawned).toHaveLength(1);
    } finally { restarted.svc.shutdown(); }
  });

  it('keeps a newer failed-main marker when an older completion persists', async () => {
    const head = sha('c');
    const stateDir = await completeCleanLocalMain(head);
    const second = setup({ stateDir });
    wireLease(second.svc, 7);
    second.setDiskVersion('1.0.0');
    try {
      await second.svc.boot();
      const internals = second.svc as unknown as {
        beginEqualTreeRetryHistoryAttempt(token: string): boolean;
        persistEqualTreeRetryHistory(clearPendingMarker?: boolean, token?: string): boolean;
      };
      expect(internals.beginEqualTreeRetryHistoryAttempt('older-async-completion')).toBe(true);
      expect(internals.beginEqualTreeRetryHistoryAttempt('newer-failed-main')).toBe(true);
      // The older completion may persist its snapshot, but it cannot erase the newer main run's token.
      expect(internals.persistEqualTreeRetryHistory(true, 'older-async-completion')).toBe(true);
      expect(JSON.parse(fs.readFileSync(path.join(stateDir, 'state/local-verify/equal-tree-retry-history.pending.json'), 'utf8')))
        .toMatchObject({ attempts: [expect.objectContaining({ attemptToken: 'newer-failed-main' })] });
    } finally { second.svc.shutdown(); }

    const restarted = setup({ stateDir });
    wireLease(restarted.svc, 7);
    restarted.setDiskVersion('1.0.0');
    try {
      await restarted.svc.boot();
      restarted.svc.noteMainHead(head);
      await restarted.svc.settle();
      expect((restarted.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(false);
      expect(restarted.spawned).toHaveLength(0);
      expect(fs.readFileSync(restarted.svc.auditPath, 'utf8')).toContain('"reason":"pending-attempt"');
      expect(fs.existsSync(path.join(stateDir, 'state/local-verify/equal-tree-retry-history.pending.json'))).toBe(true);
    } finally { restarted.svc.shutdown(); }
  });

  it('declines an actual failed record with its outcome comparison', async () => {
    const s = await observe({ withProof: false });
    const internals = s.svc as unknown as {
      retainedSignedImport: () => { record: LocalVerifyRecord; verdict: { qualifies: true; proof: { attemptId: string } } };
      retainedLocalRun: () => null;
      maybeCreditEqualTreeMain: (head: string, info: { subject: string; parents: string[]; tree: string; files: string[] }) => Promise<boolean>;
    };
    internals.retainedSignedImport = () => ({ record: beforeLanding({ outcome: 'failure' }),
      verdict: { qualifies: true, proof: { attemptId: 'replay-failed-record' } } });
    internals.retainedLocalRun = () => null;
    try {
      expect(await internals.maybeCreditEqualTreeMain(landed.mergeCommit, {
        subject: 'Merge pull request #4339 from fixture', parents: landed.parents, tree: landed.tree, files: [],
      })).toBe(false);
      const decline = fs.readFileSync(s.svc.auditPath, 'utf8').split('\n').filter(Boolean)
        .map((line) => JSON.parse(line) as Record<string, unknown>)
        .find((entry) => entry.event === 'main-equal-tree-credit-declined'
          && entry.headSha === landed.mergeCommit && entry.reason === 'record-outcome-mismatch');
      expect(decline).toMatchObject({ comparison: { source: 'signed-record', field: 'outcome', actual: 'failure', expected: 'success' } });
    } finally { s.svc.shutdown(); }
  });

  it.each([
    ['a different tree', 'record-tree-mismatch', 'mergeTree', sha('e'), landed.tree, { mergeTree: sha('e') }, 'peer', true],
    ['a different verifier', 'record-verifier-mismatch', 'verifierVersion', 'old-verifier', '1.0.0', { verifierVersion: 'old-verifier' }, 'peer', true],
  ] as const)('declines retried-credit candidates with the exact reason and comparison for %s', async (_label, reason, field, actual, expected, override, source, withProof) => {
    const s = await observe({
      retained: beforeLanding({ ...override, flakyRetried: [{
        file: 'tests/e2e/agy-wall-held-message-replay-lifecycle.test.ts', lane: 'e2e',
        firstMessage: 'failed once', namedRetry: true, failedTests: ['held message replay'],
        failedTestsTotal: 1, soloPassedByName: ['held message replay'], testSetHash: 'f75b1e67cc557e58a3ed216aca8fc0cc98b568a4b42000ea6a25f99445b4d5c0',
      }] }),
      source, withProof,
    });
    try {
      expect(s.landingRuns).toHaveLength(1);
      const decline = fs.readFileSync(s.svc.auditPath, 'utf8').split('\n').filter(Boolean)
        .map((line) => JSON.parse(line) as Record<string, unknown>)
        .find((entry) => entry.event === 'main-equal-tree-credit-declined'
          && entry.headSha === landed.mergeCommit && entry.reason === reason);
      expect(decline).toMatchObject({ comparison: { source: source === 'peer' ? 'signed-record' : 'local-run-record', field, actual, expected } });
    } finally { s.svc.shutdown(); }
  });

  it('replays #4560: first local parent baseline credits the signed child merged before the parent turns green', async () => {
    const parent = 'ccbe7dbc541b72a3d1c46ec55c7afc4acfa2a45c';
    const priorGreen = '9422fb051dea52b34d60809da9da5493a3cfbc71';
    const child = 'fe3bf8988bc5ae8df6e3941b47ba5b8a20d00c5f';
    const prHead = '46374998c5bb7d5404579b1c8308e664a50efae5';
    const tree = '69644ae9806e1201a00a239e3f6335f8f17c14bf';
    const s = setup({ watermark: { lastGreenHead: priorGreen }, views: { 4560: view({ baseRefOid: parent, headRefOid: prHead }) } });
    const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    seams.commitInfo = async (candidate) => candidate === child ? {
      subject: 'PR #4560 squash', parents: [parent], tree, files: [],
    } : candidate === parent ? {
      subject: 'parent main verify', parents: [priorGreen], tree: sha('f'), files: [],
    } : null;
    seams.squashLanding = async (candidate) => candidate === child ? { pr: 4560, headSha: prHead } : null;
    seams.squashAuditInputsUnchanged = async (base, candidate) => base === parent && candidate === child;
    seams.baseHead = async () => child;
    const retained = beforeLanding({
      pr: 4560, headSha: prHead, baseSha: parent, mergeTree: tree, machineId: 'm2',
      verifierVersion: '1.0.0', policyHash: computePolicyHash(), nodeVersion: 'v24',
      attempt: { ...fixture.records[1].attempt!, coordinatorMachineId: 'm1' },
    });
    seed(s.svc, retained, true);

    try {
      await s.svc.boot();
      s.svc.noteMainHead(parent);
      await s.svc.settle();
      expect(s.spawned).toHaveLength(1);
      expect(JSON.parse(fs.readFileSync(s.spawned[0].args[s.spawned[0].args.indexOf('--input') + 1], 'utf8')))
        .toMatchObject({ kind: 'main', headSha: parent });

      s.svc.noteMainHead(child);
      s.advance(2 * 60_000);
      s.svc.noteMainHead(child);
      await s.svc.settle();
      expect(s.svc.snapshot().queue.filter((entry) => entry.kind === 'main').map((entry) => entry.headSha)).toEqual([child]);

      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: parent, baseSha: parent, lanes: fixture.records[1].lanes })));
      await s.svc.settle();
      expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: child });
      expect(s.svc.snapshot().queue.filter((entry) => entry.kind === 'main')).toEqual([]);
      expect(s.spawned).toHaveLength(1);
      const auditRows = fs.readFileSync(s.svc.auditPath, 'utf8').split('\n').filter(Boolean)
        .map((line) => JSON.parse(line) as { event?: string; headSha?: string; outcome?: string; reason?: string });
      const initialDecline = auditRows.findIndex((entry) => entry.event === 'main-equal-tree-credit-declined'
        && entry.headSha === child && entry.reason === 'landing-parent-not-last-green');
      const parentGreen = auditRows.findIndex((entry) => entry.event === 'main-record' && entry.headSha === parent && entry.outcome === 'success');
      expect(initialDecline).toBeGreaterThanOrEqual(0);
      expect(initialDecline).toBeLessThan(parentGreen);
      expect(auditRows).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit', headSha: child }));
      expect(auditRows).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-queued-verify-dropped', headSha: child }));
    } finally { s.svc.shutdown(); }
  });

  it('parent continuity: a local full main run names its head from start until its record is decided', async () => {
    const parent = 'ccbe7dbc541b72a3d1c46ec55c7afc4acfa2a45c';
    const priorGreen = '9422fb051dea52b34d60809da9da5493a3cfbc71';
    const s = setup({ watermark: { lastGreenHead: priorGreen } });
    const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    seams.commitInfo = async (candidate) => candidate === parent ? { subject: 'parent main verify', parents: [priorGreen], tree: sha('f'), files: [] } : null;
    seams.baseHead = async () => parent;
    const internal = s.svc as unknown as { localFullMainParent: string | null };
    try {
      await s.svc.boot();
      expect(internal.localFullMainParent).toBeNull();
      s.svc.noteMainHead(parent);
      await s.svc.settle();
      expect(s.spawned).toHaveLength(1);
      expect(internal.localFullMainParent).toBe(parent);
      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: parent, baseSha: parent, lanes: fixture.records[1].lanes })));
      await s.svc.settle();
      expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: parent });
      expect(internal.localFullMainParent).toBeNull();
    } finally { s.svc.shutdown(); }
  });

  describe('the 12 Dec morning: a late clean parent is written down only by the exact child credit it qualified', () => {
    const parent = '96fbc182064ee01118919aacfbd82ad538fb944b';
    const priorGreen = '6c03b98f0372bf7718786ff6b410760638697456';
    const child = 'cdb5c3ae02a17c4c2c005de59a6de58894d836d6';
    const prHead = 'd258ac18e153e02e8014ce00204db0f5872043e6';
    const tree = '841f428defa18a705c2a53a78b1f9482ff6395e2';
    const parentFinishedAt = '2026-10-21T11:50:00.000Z';
    const lvFile = (dir: string, name: string) => path.join(dir, 'state', 'local-verify', name);
    const wireLanding = (svc: LocalVerifyService, childParent = parent,
      merge?: { confirmed: boolean; tree?: string }) => {
      const seams = (svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
      seams.commitInfo = async (candidate) => candidate === child ? {
        subject: merge ? 'Merge pull request #4613 from example/branch' : 'PR #4613 squash',
        parents: merge ? [childParent, prHead] : [childParent], tree: merge?.tree ?? tree, files: [],
      } : candidate === parent ? {
        subject: 'parent main verify', parents: [priorGreen], tree: sha('f'), files: [],
      } : null;
      seams.squashLanding = async (candidate) => candidate === child ? { pr: 4613, headSha: prHead } : null;
      seams.squashAuditInputsUnchanged = async (base, candidate) => base === parent && candidate === child;
      seams.mergedPr = async (pr, landing, head) => !!merge?.confirmed && pr === 4613 && landing === child && head === prHead;
      seams.baseHead = async () => child;
    };
    /** Parent check starts on main, #4613 lands while it runs, the parent finishes clean. */
    async function lateParent(opts: { unknown?: string; childParent?: string; childRetried?: boolean; epochAtFinish?: number; holderAtFinish?: string; runNotOnObservedHead?: boolean; retainedRetry?: string; anchorWriteFails?: boolean; foldedRelease?: string; merge?: { confirmed: boolean; tree?: string } } = {}) {
      const s = setup({ watermark: { lastGreenHead: priorGreen }, views: { 4613: view({ baseRefOid: parent, headRefOid: prHead }) } });
      let epoch = 7;
      let holder = 'm1';
      s.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => epoch, holderMachineId: () => holder } });
      wireLanding(s.svc, opts.childParent, opts.merge);
      seed(s.svc, beforeLanding({
        pr: 4613, headSha: prHead, baseSha: parent, mergeTree: tree, machineId: 'm2',
        ...(opts.childRetried ? { flakyRetried: [{ file: 'tests/unit/x.test.ts', lane: 'unit', firstMessage: 'failed once' }] as LocalVerifyRecord['flakyRetried'] } : {}),
      }), true);
      await s.svc.boot();
      await s.svc.tick(); // records the lease holding
      s.svc.noteMainHead(parent);
      await s.svc.settle();
      expect(s.spawned).toHaveLength(1);
      s.svc.noteMainHead(child);
      s.advance(2 * 60_000);
      s.svc.noteMainHead(child);
      await s.svc.settle();
      if (opts.foldedRelease) {
        // The landing's release arrives while the parent still runs: it joins the queued landing check.
        const release = opts.foldedRelease;
        const seams = s.svc['seams'];
        const landing = seams.commitInfo!;
        seams.commitInfo = async candidate => candidate === release ? {
          subject: 'chore: release v1.3.2410 [skip ci]', parents: [child], tree: sha('e'),
          releaseDelta: '9'.repeat(64), files: [{ filename: 'package-lock.json' }],
        } : landing(candidate);
        seams.baseHead = async () => release;
        seams.readMainForDispatch = async () => release;
        s.svc.noteMainHead(release);
        s.advance(2 * 60_000);
        s.svc.noteMainHead(release);
        await s.svc.settle();
        expect(s.svc['releaseAlias'].get(release)).toBe(child);
        expect(s.svc.snapshot().queue.filter(entry => entry.kind === 'main').map(entry => entry.headSha)).toEqual([child]);
      }
      if (opts.unknown) {
        // A busy suite keeps the queued child waiting until the health write has finished.
        if (opts.unknown !== 'overtaken') s.setHolders([999]);
        const mode = opts.unknown;
        const release = sha('a');
        const seams = s.svc['seams'];
        const landing = seams.commitInfo!;
        seams.commitInfo = async candidate => candidate === release ? {
          subject: 'chore: release v1.3.2410 [skip ci]', parents: [mode === 'wrong' ? sha('d') : child],
          tree: sha('e'), releaseDelta: '9'.repeat(64), files: [{ filename: 'package-lock.json' }],
        } : landing(candidate);
        seams.readMainForDispatch = async () => {
          if (mode === 'generation') s.svc['mainCreditGeneration']++;
          if (mode === 'lease') epoch++;
          return mode === 'null' ? null : mode === 'same' ? child : release;
        };
        seams.baseHead = async () => release;
        if (mode === 'rerun') s.svc['enqueueMain'](child, 'rerun');
        s.svc.noteMainHead(null);
      }
      if (opts.epochAtFinish !== undefined) epoch = opts.epochAtFinish;
      if (opts.holderAtFinish !== undefined) holder = opts.holderAtFinish;
      // The parent eligibility predicate's first gate: the run must have started on the observed head.
      if (opts.runNotOnObservedHead) (s.svc as unknown as { mainRunOnCurrentHead: string | null }).mainRunOnCurrentHead = null;
      // A retry seen on a credited head within the last 24 hours, before this parent finished.
      if (opts.retainedRetry) (s.svc as unknown as { equalTreeRepeatRetryFiles: Map<string, number> }).equalTreeRepeatRetryFiles.set(opts.retainedRetry, (s.svc as unknown as { now: () => number }).now() - 60 * 60_000);
      // The trust file cannot be written from here on (the parent's plain anchor and the adoption alike).
      if (opts.anchorWriteFails) (s.svc as unknown as { saveTrust: () => boolean }).saveTrust = () => false;
      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: parent, baseSha: parent, finishedAt: parentFinishedAt, lanes: fixture.records[1].lanes })));
      await s.svc.settle();
      if (opts.unknown && opts.unknown !== 'overtaken') {
        if (opts.unknown === 'four' || opts.unknown === 'five') {
          s.svc['localMainBaselineAt'] = Date.parse(parentFinishedAt);
          s.svc['equalTreeMainCredits'] = opts.unknown === 'four' ? 4 : 5;
        }
        s.setHolders([]);
        s.svc['pump']();
        await s.flush();
        await s.svc.settle();
        if (opts.unknown === 'null') {
          pinMainDispatch(s.svc, async () => sha('a'));
          s.advance(61_000);
          s.svc['pump']();
          await s.flush();
          await s.svc.settle();
        }
      }
      const events = fs.readFileSync(s.svc.auditPath, 'utf8');
      const trust = JSON.parse(fs.readFileSync(lvFile(s.stateDir, 'peer-trust.json'), 'utf8'));
      const history = JSON.parse(fs.readFileSync(lvFile(s.stateDir, 'flaky-history.json'), 'utf8'));
      return { s, events, trust, history };
    }

    it.each(['release', 'null', 'same', 'generation', 'lease', 'rerun', 'wrong', 'anchor', 'overtaken', 'four', 'five'])(
      'takes the unknown-main parent once at the next protected start (%s)', async unknown => {
        const { s, events } = await lateParent({ unknown, anchorWriteFails: unknown === 'anchor' });
        try {
          expect(s.svc['deferredParent']).toBeNull();
          expect(s.svc['lateParentEvidence']).toBeNull();
          const rows = events.trim().split('\n').map(line => JSON.parse(line));
          if (!['anchor', 'overtaken'].includes(unknown)) expect(rows).toContainEqual(expect.objectContaining({ event: 'main-parent-credit-deferred' }));
          const credited = unknown === 'release' || unknown === 'four';
          expect(rows.filter(row => row.event === 'main-credit-debit')).toHaveLength(credited ? 1 : 0);
          if (credited) {
            expect(s.svc['equalTreeMainCredits']).toBe(unknown === 'four' ? 5 : 1);
            expect(s.svc.mainHealth().lastGreenHead).toBe(sha('a'));
            expect(s.spawned).toHaveLength(1);
            expect(s.svc.snapshot().queue).toHaveLength(0);
          } else {
            expect(s.svc.mainHealth().lastGreenHead).toBe(unknown === 'overtaken' ? priorGreen : parent);
            if (['same', 'rerun', 'wrong', 'null', 'five'].includes(unknown)) expect(s.spawned).toHaveLength(2);
          }
        } finally { s.svc.shutdown(); }
      });

    it('decides the landing from the finished parent when its release was already folded into the queued check', async () => {
      const release = sha('a');
      const { s, events } = await lateParent({ foldedRelease: release });
      try {
        await s.flush();
        await s.svc.settle();
        expect(s.spawned).toHaveLength(1);
        expect(events).not.toContain('"why":"protected-read-at-start"');
        expect(events).toContain('"event":"main-late-parent-adopted"');
        expect(s.svc['localMainBaselineAt']).toBe(Date.parse(parentFinishedAt));
        expect(s.svc['equalTreeMainCredits']).toBe(1);
        expect(s.svc.mainHealth().lastGreenHead).toBe(release);
        expect(s.svc.snapshot().queue).toHaveLength(0);
      } finally { s.svc.shutdown(); }
    });

    it.each([
      { name: 'exact proof', merge: { confirmed: true }, credited: true },
      { name: 'missing merge association', merge: { confirmed: false }, credited: false },
      { name: 'different merge tree', merge: { confirmed: true, tree: sha('e') }, credited: false },
    ])('rechecks a late two-parent landing with $name', async ({ merge, credited }) => {
      const { s, events } = await lateParent({ merge });
      try {
        expect(events.includes('"event":"main-equal-tree-credit"')).toBe(credited);
        expect(events.includes('"event":"main-equal-tree-queued-verify-dropped"')).toBe(credited);
      } finally { s.svc.shutdown(); }
    });

    it('allows an ordered opening on a proved landing and stops when the receipt or lease changes', async () => {
      const { s } = await lateParent();
      const gate = s.svc as unknown as { localMainAllowsOpening(): boolean;
        trust(): { mainCredit?: unknown }; equalTreeMainCredits: number };
      try {
        expect(gate.localMainAllowsOpening()).toBe(true);
        const trust = gate.trust();
        const original = trust.mainCredit;
        trust.mainCredit = JSON.parse(JSON.stringify(original));
        expect(gate.localMainAllowsOpening()).toBe(false);
        trust.mainCredit = original;
        gate.equalTreeMainCredits = 5;
        expect(gate.localMainAllowsOpening()).toBe(false);
        gate.equalTreeMainCredits = 1;
        expect(gate.localMainAllowsOpening()).toBe(true);
        s.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => 8, holderMachineId: () => 'm1' } });
        expect(gate.localMainAllowsOpening()).toBe(false);
      } finally { s.svc.shutdown(); }
    });

    it('credits the child, then writes the parent full anchor, the matching green and a known history; a restart restores credit and history with no check', async () => {
      const { s, events, trust, history } = await lateParent();
      try {
        expect(events).toContain('"event":"main-equal-tree-credit"');
        expect(events).toContain('"event":"main-late-parent-adopted"');
        expect(trust.anchor).toMatchObject({ head: parent, finishedAt: parentFinishedAt, fullEvidence: true, machineId: 'm1' });
        expect(history.greenMain).toMatchObject({ headSha: parent, finishedAt: parentFinishedAt, origin: 'local', notClean: [] });
        expect(history.equalTreeRetryHistory).toMatchObject({ known: true, cleanMain: { headSha: parent }, anchor: { head: parent, fullEvidence: true } });
        expect(trust.mainCredit).toMatchObject({ head: child, evidenceSource: 'signed-import', credits: 1, anchor: { head: parent, finishedAt: parentFinishedAt } });
        expect(events).not.toContain('equal-tree-retry-history-write-failed');
      } finally { s.svc.shutdown(); }

      // The install restart on the credited child, same holder, next epoch.
      const next = setup({ stateDir: s.stateDir });
      next.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => 8, holderMachineId: () => 'm1' } });
      wireLanding(next.svc);
      next.setDiskVersion('1.0.0');
      next.advance(5 * 60_000);
      try {
        await next.svc.boot();
        const before = fs.readFileSync(next.svc.auditPath, 'utf8').length;
        next.svc.noteMainHead(child);
        await next.svc.settle();
        await next.flush();
        const all = fs.readFileSync(next.svc.auditPath, 'utf8');
        const since = all.slice(all.lastIndexOf('"event":"boot"'));
        expect(since).toContain('"event":"equal-tree-retry-history-restored"');
        expect(since).not.toContain('equal-tree-retry-history-restore-refused');
        expect(all.slice(before)).toContain('"event":"main-startup-credit-restored"');
        expect(next.spawned).toHaveLength(0);
        expect(next.svc.mainHealth()).toMatchObject({ lastGreenHead: child, localBaseline: { credits: 1 } });
        expect((next.svc as unknown as { localMainAllowsOpening(): boolean }).localMainAllowsOpening()).toBe(true);
      } finally { next.svc.shutdown(); }
    });

    // ── 2026-12-13 (ledger B16): a refused restore names the check that failed (recording only) ──
    const restartRefusal = async (opts: { advanceMs: number; verifierVersion?: string }) => {
      const { s } = await lateParent();
      s.svc.shutdown();
      const next = setup({ stateDir: s.stateDir, ...(opts.verifierVersion ? { verifierVersion: opts.verifierVersion } : {}) });
      next.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => 8, holderMachineId: () => 'm1' } });
      wireLanding(next.svc);
      next.setDiskVersion(opts.verifierVersion ?? '1.0.0');
      next.advance(opts.advanceMs);
      try {
        await next.svc.boot();
        await next.svc.settle();
        const rows = fs.readFileSync(next.svc.auditPath, 'utf8').split('\n').filter(Boolean)
          .map((line) => JSON.parse(line) as Record<string, unknown>);
        const all = rows.slice(rows.map((r) => r.event).lastIndexOf('boot'));
        return {
          refused: all.filter((r) => r.event === 'equal-tree-retry-history-restore-refused'),
          restored: all.some((r) => r.event === 'equal-tree-retry-history-restored'),
          known: (next.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown,
        };
      } finally { next.svc.shutdown(); }
    };

    it('a restart past the 2.5 h cap names history-age, with the age, and keeps the old reason', async () => {
      const r = await restartRefusal({ advanceMs: 3 * 60 * 60_000 });
      expect(r.restored).toBe(false);
      expect(r.known).toBe(false);
      expect(r.refused.length).toBeGreaterThan(0);
      for (const row of r.refused) {
        expect(row).toMatchObject({ reason: 'receipt-or-identity-mismatch', failed: 'history-age' });
        expect(row.historyAgeMs).toBeGreaterThanOrEqual(2.5 * 60 * 60_000);
      }
    });

    it('a restart on a new verifier version names history-verifier-version', async () => {
      const r = await restartRefusal({ advanceMs: 5 * 60_000, verifierVersion: '2.0.0' });
      expect(r.restored).toBe(false);
      expect(r.refused.length).toBeGreaterThan(0);
      for (const row of r.refused) expect(row).toMatchObject({ reason: 'receipt-or-identity-mismatch', failed: 'history-verifier-version' });
    });

    it('names the cause from the clock reading that decided: a history inside the cap at decision time is never named history-age later', async () => {
      const { s } = await lateParent();
      s.svc.shutdown();
      // A later mismatch: the saved retry evidence names another policy.
      const historyPath = lvFile(s.stateDir, 'flaky-history.json');
      const history = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
      history.equalTreeRetryHistory.proof.policyHash = 'another-policy';
      fs.writeFileSync(historyPath, JSON.stringify(history));
      const next = setup({ stateDir: s.stateDir });
      next.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => 8, holderMachineId: () => 'm1' } });
      wireLanding(next.svc);
      next.setDiskVersion('1.0.0');
      try {
        await next.svc.boot();
        const internals = next.svc as unknown as { now: () => number; restoreEqualTreeRetryHistory(): boolean };
        // The decision reads the clock 1 ms inside the 2.5 h cap; any later read would be past it.
        const atDecision = Date.parse(history.equalTreeRetryHistory.writtenAt) + 2.5 * 60 * 60_000 - 1;
        let reads = 0;
        internals.now = () => (reads++ === 0 ? atDecision : atDecision + 10_000);
        expect(internals.restoreEqualTreeRetryHistory()).toBe(false);
        const refused = fs.readFileSync(next.svc.auditPath, 'utf8').split('\n').filter(Boolean)
          .map((line) => JSON.parse(line) as Record<string, unknown>)
          .filter((r) => r.event === 'equal-tree-retry-history-restore-refused');
        expect(refused[refused.length - 1]).toMatchObject({ reason: 'receipt-or-identity-mismatch', failed: 'history-policy' });
        expect(refused[refused.length - 1]).not.toHaveProperty('historyAgeMs');
      } finally { next.svc.shutdown(); }
    });

    it('a restart inside the cap on the same version still restores (no refusal line)', async () => {
      const r = await restartRefusal({ advanceMs: 5 * 60_000 });
      expect(r.restored).toBe(true);
      expect(r.refused).toEqual([]);
    });

    it('a valid receipt with an outstanding retry-history marker is refused at restart: one full check, no restored credit', async () => {
      const { s } = await lateParent();
      s.svc.shutdown();
      // The process died after the receipt was saved and before the run's pending marker was cleared.
      fs.writeFileSync(lvFile(s.stateDir, 'equal-tree-retry-history.pending.json'), JSON.stringify({
        v: 1, processToken: 'a-process-that-died', attempts: [{ attemptToken: 'interrupted', at: parentFinishedAt }],
      }));
      const next = setup({ stateDir: s.stateDir });
      next.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => 8, holderMachineId: () => 'm1' } });
      wireLanding(next.svc);
      next.setDiskVersion('1.0.0');
      next.advance(5 * 60_000);
      try {
        await next.svc.boot();
        const before = fs.readFileSync(next.svc.auditPath, 'utf8').length;
        next.svc.noteMainHead(child);
        await next.svc.settle();
        await next.flush();
        const since = fs.readFileSync(next.svc.auditPath, 'utf8').slice(before);
        expect(since).toContain('"reason":"retry-history-pending-attempt"');
        expect(since).not.toContain('"event":"main-startup-credit-restored"');
        expect(next.spawned).toHaveLength(1);
        expect(next.spawned[0].inputAtSpawn).toMatchObject({ kind: 'main', headSha: child });
        expect(next.svc.mainHealth().localBaseline?.credits ?? 0).toBe(0);
      } finally { next.svc.shutdown(); }
    });

    // ── 2026-12-14 (Identity design CONCUR): stacked credit on a retrying parent receipt ──
    /** Turn the adopted clean parent into a retrying receipt with the retried file in the saved rows. */
    const retryingParent = (stateDir: string, retried: string, green?: (g: Record<string, any>) => void) => {
      const historyPath = lvFile(stateDir, 'flaky-history.json');
      const history = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
      history.greenMain.notClean = [retried];
      history.equalTreeRetryHistory.files = [{ file: retried, seenAt: Date.parse(history.equalTreeRetryHistory.writtenAt) }];
      green?.(history.greenMain);
      return { historyPath, history };
    };
    const restartOnChild = async (stateDir: string, opts: { epoch?: number; advanceMs?: number } = {}) => {
      const next = setup({ stateDir });
      next.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => opts.epoch ?? 8, holderMachineId: () => 'm1' } });
      wireLanding(next.svc);
      next.setDiskVersion('1.0.0');
      next.advance(opts.advanceMs ?? 5 * 60_000);
      try {
        await next.svc.boot();
        const known = (next.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown;
        const before = fs.readFileSync(next.svc.auditPath, 'utf8').length;
        next.svc.noteMainHead(child);
        await next.svc.settle();
        await next.flush();
        const all = fs.readFileSync(next.svc.auditPath, 'utf8');
        const rows = all.split('\n').filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>);
        return { known, since: all.slice(before), rows: rows.slice(rows.map((r) => r.event).lastIndexOf('boot')),
          spawned: next.spawned.length, credits: next.svc.mainHealth().localBaseline?.credits ?? 0 };
      } finally { next.svc.shutdown(); }
    };

    // Identity term 4, call site two (the signed-import baseline anchor of a restored credit).
    it.each([
      { name: 'the same run', green: undefined, credited: true },
      { name: 'a different time', green: (g: Record<string, any>) => { g.finishedAt = '2026-10-21T11:51:00.000Z'; }, credited: false },
      { name: 'a different head', green: (g: Record<string, any>) => { g.headSha = sha('7'); }, credited: false },
    ])('a retrying parent receipt on $name with identical retry files: stacked credit restored = $credited', async ({ green, credited }) => {
      const { s } = await lateParent();
      s.svc.shutdown();
      const { historyPath, history } = retryingParent(s.stateDir, 'tests/unit/retried-on-the-parent.test.ts', green);
      fs.writeFileSync(historyPath, JSON.stringify(history));
      const r = await restartOnChild(s.stateDir);
      // The retry evidence is intact either way, so the history is known; only the pair decides credit.
      expect(r.known).toBe(true);
      expect(r.since.includes('"event":"main-startup-credit-restored"')).toBe(credited);
      expect(r.spawned).toBe(credited ? 0 : 1);
      if (!credited) {
        expect(r.since).toContain('"reason":"baseline-anchor-mismatch"');
        expect(r.credits).toBe(0);
      }
    });

    it.each([
      { name: 'stale', advanceMs: 3 * 60 * 60_000, failed: 'history-age' },
      { name: 'another machine', edit: (h: Record<string, any>) => { h.proof.machineId = 'm9'; }, failed: 'history-machine' },
      { name: 'another verifier', edit: (h: Record<string, any>) => { h.proof.verifierVersion = '0.9.0'; }, failed: 'history-verifier-version' },
      { name: 'another policy', edit: (h: Record<string, any>) => { h.proof.policyHash = 'another-policy'; }, failed: 'history-policy' },
      { name: 'another Node', edit: (h: Record<string, any>) => { h.proof.nodeVersion = 'v22'; }, failed: 'history-node-version' },
      { name: 'a broken lease holding', epoch: 10, failed: 'history-holding-changed' },
      { name: 'a missing stored history holding', edit: (h: Record<string, any>) => { h.holding = null; }, failed: 'history-no-holding' },
      { name: 'invalidated by a persistence failure', edit: (h: Record<string, any>) => { h.known = false; }, failed: 'history-not-known' },
      { name: 'incomplete rows', edit: (h: Record<string, any>) => { h.files = []; }, failed: 'not-clean-file-missing' },
    ])('retry evidence that is $name gives no stacked credit on a retrying parent receipt', async (c) => {
      const { s } = await lateParent();
      s.svc.shutdown();
      const { historyPath, history } = retryingParent(s.stateDir, 'tests/unit/retried-on-the-parent.test.ts');
      c.edit?.(history.equalTreeRetryHistory);
      fs.writeFileSync(historyPath, JSON.stringify(history));
      const r = await restartOnChild(s.stateDir, { epoch: c.epoch, advanceMs: c.advanceMs });
      expect(r.known).toBe(false);
      expect(r.rows.filter((row) => row.event === 'equal-tree-retry-history-restore-refused')[0]).toMatchObject({ failed: c.failed });
      expect(r.since).not.toContain('"event":"main-startup-credit-restored"');
      expect(r.spawned).toBe(1);
      expect(r.credits).toBe(0);
    });

    it('adopts nothing when the landing does not name the verified parent (child mismatch)', async () => {
      const { s, events, trust, history } = await lateParent({ childParent: sha('7') });
      try {
        expect(events).not.toContain('"event":"main-equal-tree-credit"');
        expect(events).not.toContain('main-late-parent-adopted');
        expect(trust.anchor?.fullEvidence).toBeUndefined();
        expect(history.equalTreeRetryHistory?.known ?? false).toBe(false);
      } finally { s.svc.shutdown(); }
    });

    it('adopts nothing when the lease epoch changed during the parent run', async () => {
      const { s, events, trust, history } = await lateParent({ epochAtFinish: 8 });
      try {
        expect(events).toContain('parent-lease-epoch-mismatch');
        expect(events).not.toContain('main-late-parent-adopted');
        expect(trust.anchor?.fullEvidence).toBeUndefined();
        expect(history.equalTreeRetryHistory?.known ?? false).toBe(false);
      } finally { s.svc.shutdown(); }
    });

    it('an independently signed child retry can use its completed clean parent with partial history', async () => {
      const { s, events, trust, history } = await lateParent({ childRetried: true });
      try {
        expect(events).toContain('"event":"main-equal-tree-credit"');
        expect(events).toContain('main-late-parent-adopted');
        expect(trust.anchor?.fullEvidence).toBe(true);
        expect(history.equalTreeRetryHistory?.known).toBe(true);
      } finally { s.svc.shutdown(); }
    });

    it.each([
      ['the lease holder changed during the parent run', { holderAtFinish: 'm9' }, 'parent-lease-holder-mismatch'],
      ['the parent run did not start on the observed head', { runNotOnObservedHead: true }, 'parent-run-not-started-on-observed-head'],
    ] as const)('adopts nothing when %s', async (_label, opts, reason) => {
      const { s, events, trust, history } = await lateParent(opts);
      try {
        expect(events).toContain(reason);
        expect(events).not.toContain('main-late-parent-adopted');
        expect(trust.anchor?.fullEvidence).toBeUndefined();
        expect(history.equalTreeRetryHistory?.known ?? false).toBe(false);
      } finally { s.svc.shutdown(); }
    });

    it('fails closed when the adopted anchor cannot be saved: credit declined, no reusable receipt, history not known', async () => {
      const { s, events, history } = await lateParent({ anchorWriteFails: true });
      try {
        expect(events).toContain('late-parent-adoption-persistence-failed');
        expect(events).not.toContain('"event":"main-late-parent-adopted"');
        expect(events).not.toContain('"event":"main-equal-tree-credit"');
        const live = (s.svc as unknown as { trust: () => { anchor: { fullEvidence?: boolean } | null; mainCredit?: unknown } }).trust();
        expect(live.mainCredit ?? null).toBeNull();
        expect(live.anchor?.fullEvidence).toBeUndefined();
        expect(history.equalTreeRetryHistory?.known ?? false).toBe(false);
      } finally { s.svc.shutdown(); }
    });

    it('keeps a retry row seen within 24 hours when the adoption makes the history known', async () => {
      const retried = 'tests/unit/seen-on-a-credited-head.test.ts';
      const { s, events, history } = await lateParent({ retainedRetry: retried });
      try {
        expect(events).toContain('"event":"main-late-parent-adopted"');
        expect(history.equalTreeRetryHistory.known).toBe(true);
        expect(history.equalTreeRetryHistory.files.map((row: { file: string }) => row.file)).toContain(retried);
      } finally { s.svc.shutdown(); }
    });
  });

  it('replays #4563: a Studio-run PR record credits its exact squash after the local parent turns green', async () => {
    const parent = '91c08f7f6bce1942ff86a431f1e3c918920f828a';
    const priorGreen = '9422fb051dea52b34d60809da9da5493a3cfbc71';
    const child = '4dc0b2f02905759a8c526f0af347356cb958934a';
    const prHead = '7ae7720fabcd4a0efdc10471a349836df32d32b7';
    const tree = '3db12762fa2c872159dd6d271f12e90122fffe3a';
    const s = setup({ watermark: { lastGreenHead: priorGreen }, views: { 4563: view({ baseRefOid: parent, headRefOid: prHead }) } });
    const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    seams.commitInfo = async (candidate) => candidate === child ? {
      subject: 'PR #4563 squash', parents: [parent], tree, files: [],
    } : candidate === parent ? {
      subject: 'parent main verify', parents: [priorGreen], tree: sha('f'), files: [],
    } : null;
    seams.squashLanding = async (candidate) => candidate === child ? { pr: 4563, headSha: prHead } : null;
    seams.squashAuditInputsUnchanged = async (base, candidate) => base === parent && candidate === child;
    seams.baseHead = async () => child;
    seed(s.svc, beforeLanding({ pr: 4563, headSha: prHead, baseSha: parent, mergeTree: tree, machineId: 'm1',
      startedAt: '2026-10-21T11:00:00.000Z', finishedAt: '2026-10-21T11:50:00.000Z' }), false, 'run');

    try {
      await s.svc.boot();
      expect(s.svc.retainedLocalRun({ repo: REPO, pr: 4563, headSha: prHead, baseSha: parent, baseRefName: 'main' })).not.toBeNull();
      s.svc.noteMainHead(parent);
      await s.svc.settle();
      expect(s.spawned).toHaveLength(1);
      s.svc.noteMainHead(child);
      s.advance(2 * 60_000);
      s.svc.noteMainHead(child);
      await s.svc.settle();
      expect(s.svc.snapshot().queue.filter((entry) => entry.kind === 'main').map((entry) => entry.headSha)).toEqual([child]);

      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: parent, baseSha: parent, lanes: fixture.records[1].lanes })));
      await s.svc.settle();
      expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: child });
      expect(s.svc.snapshot().queue.filter((entry) => entry.kind === 'main')).toEqual([]);
      expect(s.spawned).toHaveLength(1);
      const auditRows = fs.readFileSync(s.svc.auditPath, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>);
      expect(auditRows).toContainEqual(expect.objectContaining({
        event: 'main-equal-tree-credit', headSha: child, pr: 4563, evidenceSource: 'local-run',
      }));
      expect(auditRows).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-queued-verify-dropped', headSha: child }));
      expect(s.svc.mainHealth().localBaseline).toMatchObject({ completedAt: Date.parse('2026-10-21T11:50:00.000Z'), credits: 0 });
    } finally { s.svc.shutdown(); }
  });

  it('replays #4558: an exact Studio-run squash can establish the baseline without a signed peer import', async () => {
    const parent = '9422fb051dea52b34d60809da9da5493a3cfbc71';
    const child = 'ccbe7dbc541b72a3d1c46ec55c7afc4acfa2a45c';
    const prHead = '58b9b6fa5784504c5f0118ca5ef5b40aa5d93eb8';
    const tree = '5988c19ef68326ca2c0573a16ebf0b91a8cc5f97';
    const s = setup({ watermark: { lastGreenHead: parent }, views: { 4558: view({ baseRefOid: parent, headRefOid: prHead }) } });
    const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    seams.commitInfo = async (candidate) => candidate === child ? {
      subject: 'PR #4558 squash', parents: [parent], tree, files: [],
    } : null;
    seams.squashLanding = async (candidate) => candidate === child ? { pr: 4558, headSha: prHead } : null;
    seams.squashAuditInputsUnchanged = async (base, candidate) => base === parent && candidate === child;
    seams.baseHead = async () => child;
    seed(s.svc, beforeLanding({ pr: 4558, headSha: prHead, baseSha: parent, mergeTree: tree, machineId: 'm1',
      startedAt: '2026-10-21T11:00:00.000Z', finishedAt: '2026-10-21T11:50:00.000Z' }), false, 'run');

    try {
      await s.svc.boot();
      expect(s.svc.retainedLocalRun({ repo: REPO, pr: 4558, headSha: prHead, baseSha: parent, baseRefName: 'main' })).not.toBeNull();
      s.svc.noteMainHead(child);
      await s.svc.settle();
      const replayAudits = fs.readFileSync(s.svc.auditPath, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>);
      expect(replayAudits.filter((entry) => entry.event === 'main-equal-tree-credit-declined' && entry.headSha === child)).toEqual([]);
      expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: child });
      expect(s.spawned).toHaveLength(0);
      expect(s.svc.mainHealth().localBaseline).toMatchObject({ completedAt: Date.parse('2026-10-21T11:50:00.000Z'), credits: 0 });
      expect(fs.readFileSync(s.svc.auditPath, 'utf8')).toContain('"evidenceSource":"local-run"');
    } finally { s.svc.shutdown(); }
  });

  describe('a release-carried landing is credited through exactly one certified release (#4750, Chief 95c1a916)', () => {
    // #4750: tested on T (545cce14); the certified release R (67d70bf5, sole parent T) landed; then
    // the change landed on R as L (84427c17, tree 82b845fa). Its evidence lives under T, not R.
    const T = '545cce14919e27c336ac99e121a9ebf87fd6a807';
    const R = '67d70bf5bad0680c0117cb5bdfe2b64f82c575c8';
    const L = '84427c1740f374a122eb9e68bb434b9f14a61cc7';
    const prHead = '70aeb2bb00000000000000000000000000000000'.slice(0, 40);
    const testedTree = '17c65d6900000000000000000000000000000000';
    const landedTree = '82b845fa00000000000000000000000000000000';
    const D = '2ef32f6d981d1a18186334c2d28848956fedfc7986939d9e8036764fb25c3a37';

    function carried(opts: {
      releaseSubject?: string; proof?: 'ok' | 'other-delta' | 'other-tree' | 'throws'; landingTree?: string;
      evidenceUnder?: 'T' | 'R' | 'none'; baseline?: 'fresh' | 'due' | 'cap'; green?: string;
    } = {}) {
      const s = setup({ watermark: { lastGreenHead: opts.green ?? R }, views: { 4750: view({ baseRefOid: T, headRefOid: prHead }) } });
      const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
      const calls: Array<{ testedBase: string; mainSha: string; headSha: string }> = [];
      seams.commitInfo = async (candidate) => candidate === L ? {
        subject: 'fix(group): drain the native hook test backlog (#4750)', parents: [R], tree: opts.landingTree ?? landedTree, files: [],
      } : candidate === R ? {
        subject: opts.releaseSubject ?? 'chore: release v1.3.2230 [skip ci]', parents: [T], tree: sha('e'),
        files: [{ filename: 'package-lock.json' }, { filename: 'upgrades/1.3.2230.md' }], releaseDelta: D,
      } : null;
      seams.squashLanding = async (candidate) => candidate === L ? { pr: 4750, headSha: prHead } : null;
      seams.squashAuditInputsUnchanged = async (base, candidate) => base === R && candidate === L;
      seams.baseHead = async () => L;
      seams.releaseProof = async (i) => {
        calls.push(i);
        if (opts.proof === 'throws') throw new Error('scratch exploded');
        return { ok: true, testedTree: opts.proof === 'other-tree' ? sha('9') : testedTree, prospectiveTree: landedTree,
          delta: opts.proof === 'other-delta' ? 'c'.repeat(64) : D, usedAlternates: true, fetched: false, ms: 1200 };
      };
      const under = opts.evidenceUnder ?? 'T';
      if (under !== 'none') seed(s.svc, beforeLanding({ pr: 4750, headSha: prHead, baseSha: under === 'T' ? T : R,
        mergeTree: under === 'T' ? testedTree : landedTree, machineId: 'm1',
        startedAt: '2026-10-21T11:00:00.000Z', finishedAt: '2026-10-21T11:50:00.000Z' }), false, 'run');
      const rows = () => fs.readFileSync(s.svc.auditPath, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>);
      const baselineAt = Date.parse('2026-10-21T11:58:00.000Z');
      const internal = s.svc as unknown as { localMainBaselineAt: number | null; equalTreeMainCredits: number };
      // Boot, then give the line the independent baseline the case needs (the carried run must never stand in for it).
      const start = async () => {
        await s.svc.boot();
        internal.localMainBaselineAt = opts.baseline === 'due' ? null : baselineAt;
        internal.equalTreeMainCredits = opts.baseline === 'cap' ? MAIN_VERIFY_LIMITS.maxEqualTreeCredits : 0;
      };
      return { s, calls, rows, start, internal, baselineAt };
    }

    it('credits L from the evidence stored under T when the local proof reproduces the tested tree, the certified delta and L\'s tree', async () => {
      const { s, start, calls, rows, internal, baselineAt } = carried();
      try {
        await start();
        s.svc.noteMainHead(L);
        await s.svc.settle();
        expect(calls).toEqual([{ testedBase: T, mainSha: R, headSha: prHead }]);
        expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: L });
        expect(s.spawned).toHaveLength(0);
        expect(rows()).toContainEqual(expect.objectContaining({ event: 'main-release-carried-proof', headSha: L, pr: 4750,
          release: R, testedBase: T, certified: D, testedTree, predictedTree: landedTree, landingTree: landedTree, credit: true }));
        expect(rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit', headSha: L, pr: 4750, evidenceSource: 'local-run',
          releaseCarried: { release: R, testedBase: T, releaseDelta: D, testedTree, predictedTree: landedTree } }));
        expect(rows().filter((row) => row.event === 'main-equal-tree-credit' && row.headSha === L)).toHaveLength(1);
        // The carried run tested the pre-release tree: it never becomes the local baseline. One credit is charged
        // against the existing baseline, and no restart receipt is kept (a restart re-proves it).
        expect(internal.localMainBaselineAt).toBe(baselineAt);
        expect(internal.equalTreeMainCredits).toBe(1);
        expect((s.svc as unknown as { trust: () => { mainCredit?: unknown } }).trust().mainCredit ?? null).toBeNull();
      } finally { s.svc.shutdown(); }
    });

    // The next ordinary landing after #4750 (Ops b22a8aad corrected by 0cd75380; Chief c8a0751d). Live,
    // #4754 landed on L and was declined landing-parent-not-last-green because L was never credited. A missing parent
    // credit alone no longer refuses an exact tested landing. Missing or unqualified evidence for the landed tree still does.
    const M = sha('4');      // #4754's landing on L
    const mHead = sha('5');  // #4754's PR head
    const mTree = sha('6');  // M's tree = #4754's tested merge on L
    const nextLanding = (c: ReturnType<typeof carried>, evidence: 'local' | 'none' = 'local') => {
      const seams = (c.s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
      c.s.views[4754] = view({ baseRefOid: L, headRefOid: mHead });
      const info = seams.commitInfo!; const squash = seams.squashLanding!; const unchanged = seams.squashAuditInputsUnchanged!;
      seams.commitInfo = async (candidate) => candidate === M ? { subject: 'fix(x): the next change (#4754)', parents: [L], tree: mTree, files: [] } : info(candidate);
      seams.squashLanding = async (candidate) => candidate === M ? { pr: 4754, headSha: mHead } : squash(candidate);
      seams.squashAuditInputsUnchanged = async (base, candidate) => (base === L && candidate === M) || unchanged(base, candidate);
      // #4754's own full run, tested on L, inside the test clock.
      if (evidence !== 'none') seed(c.s.svc, beforeLanding({ pr: 4754, headSha: mHead, baseSha: L, mergeTree: mTree,
        machineId: 'm1', startedAt: '2026-10-21T11:15:00.000Z', finishedAt: '2026-10-21T11:59:00.000Z' }), false, 'run');
      // Observe, wait out the debounce, observe again, then settle, as the restart fixture does (Scaling 65774c6b).
      return async (head = M) => {
        seams.baseHead = async () => head;
        c.s.svc.noteMainHead(head);
        c.s.advance(MAIN_VERIFY_LIMITS.debounceMs);
        c.s.svc.noteMainHead(head);
        await c.s.svc.settle();
      };
    };
    const landL = async (c: ReturnType<typeof carried>) => { await c.start(); c.s.svc.noteMainHead(L); await c.s.svc.settle(); };

    it.each([false, true])('after the carried credit of L, the next ordinary landing (#4754) is credited from its own run, with no second release proof (mainCheckByClock %s)', async (byClock) => {
      const c = carried();
      c.s.svc.setMainCheckByClock(() => byClock);
      const land = nextLanding(c);
      try {
        await landL(c);
        expect(c.s.svc.mainHealth().lastGreenHead).toBe(L);
        await land();
        expect(c.rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit', headSha: M, pr: 4754, evidenceSource: 'local-run' }));
        const credit = c.rows().find((row) => row.event === 'main-equal-tree-credit' && row.headSha === M)!;
        expect(credit.releaseCarried).toBeUndefined();
        expect(credit.parentContinuity).toBeUndefined();
        expect(c.s.svc.mainHealth().lastGreenHead).toBe(M);
        expect(c.calls).toHaveLength(1); // only L's release proof
        expect(c.s.svc.snapshot().queue.filter((e) => e.kind === 'main')).toEqual([]);
      } finally { c.s.svc.shutdown(); }
    });

    it('L never credited: the exact tested landing M is still credited (parent continuity relaxed), and the audit says so', async () => {
      const c = carried({ green: G, proof: 'other-tree' });
      const land = nextLanding(c);
      try {
        await tRunning(c); // L waits queued behind T's local run; it never starts before M
        expect(c.s.spawned).toHaveLength(1);
        expect(c.s.svc.mainHealth().lastGreenHead).toBe(G);
        expect(c.s.spawned).toHaveLength(1);
        await land();
        expect(c.rows().filter((row) => row.event === 'main-equal-tree-credit-declined' && row.headSha === M)).toEqual([]);
        expect(c.rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit', headSha: M, pr: 4754,
          parentContinuity: { relaxed: true, landingParent: L, lastGreenAtStart: G } }));
        expect(c.s.svc.mainHealth().lastGreenHead).toBe(M);
      } finally { c.s.svc.shutdown(); }
    });

    it('L never credited and no evidence for M\'s tree: M is declined and main stays at the last green', async () => {
      const c = carried({ green: G, proof: 'other-tree' });
      const land = nextLanding(c, 'none');
      try {
        await tRunning(c); // L waits queued behind T's local run; it never starts before M
        expect(c.s.spawned).toHaveLength(1);
        await land();
        expect(c.rows().filter((row) => row.event === 'main-equal-tree-credit' && row.headSha === M)).toEqual([]);
        expect(c.rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: M, reason: 'signed-import-proof-missing' }));
        expect(c.s.svc.mainHealth().lastGreenHead).toBe(G);
        expect(c.s.spawned).toHaveLength(1);
      } finally { c.s.svc.shutdown(); }
    });

    it('a landed tree other than the tested one is declined even with the parent relaxed', async () => {
      const c = carried({ green: G, proof: 'other-tree' });
      const land = nextLanding(c);
      const seams = (c.s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
      const info = seams.commitInfo!;
      seams.commitInfo = async (candidate) => candidate === M ? { subject: 'fix(x): the next change (#4754)', parents: [L], tree: sha('8'), files: [] } : info(candidate);
      try {
        await tRunning(c); // L waits queued behind T's local run; it never starts before M
        expect(c.s.spawned).toHaveLength(1);
        await land();
        expect(c.rows().filter((row) => row.event === 'main-equal-tree-credit' && row.headSha === M)).toEqual([]);
        expect(c.rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: M, reason: 'record-tree-mismatch' }));
        expect(c.s.svc.mainHealth().lastGreenHead).toBe(G);
        expect(c.s.spawned).toHaveLength(1);
      } finally { c.s.svc.shutdown(); }
    });

    // Parent continuity (Scaling 108e869e parts 1 and 2, HOLD c6e92413). The live 19989714 shape: this machine runs
    // T; main moves straight to L, the landing over the certified release R (R itself is never observed, so no R -> T
    // alias exists). L's carried proof binds R to T; T's own result decides first. When T turns green, part 2 retries L.
    type PcInternal = { localFullMainParent: string | null; mainCreditGeneration: number; mainSupersededAt: Map<string, number>;
      queue: Array<Record<string, unknown>>; parentResultPending(b: string): boolean };
    const pc = (c: ReturnType<typeof carried>) => c.s.svc as unknown as PcInternal;
    const creditsOf = (c: ReturnType<typeof carried>, h: string) => c.rows().filter((row) => row.event === 'main-equal-tree-credit' && row.headSha === h);
    const G = sha('a'); // the last green before T
    const observe = async (c: ReturnType<typeof carried>, head: string) => {
      const seams = (c.s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
      seams.baseHead = async () => head;
      c.s.svc.noteMainHead(head);
      c.s.advance(MAIN_VERIFY_LIMITS.debounceMs);
      c.s.svc.noteMainHead(head);
      await c.s.svc.settle();
    };
    const tRunning = async (c: ReturnType<typeof carried>) => {
      const seams = (c.s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
      const info = seams.commitInfo!;
      seams.commitInfo = async (candidate, o) => candidate === T ? { subject: 'fix(y): T itself (#4749)', parents: [G], tree: sha('f'), files: [] } : info(candidate, o);
      await c.start();
      await observe(c, T);
      expect(c.s.spawned).toHaveLength(1);
      expect(JSON.parse(fs.readFileSync(c.s.spawned[0].args[c.s.spawned[0].args.indexOf('--input') + 1], 'utf8'))).toMatchObject({ kind: 'main', headSha: T });
      expect(pc(c).localFullMainParent).toBe(T);
      await observe(c, L);
    };
    const tFinishes = async (c: ReturnType<typeof carried>, outcome: 'success' | 'failure' = 'success') => {
      await c.s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: T, baseSha: T, outcome, lanes: fixture.records[1].lanes })));
      await c.s.svc.settle();
    };
    const queuedMain = (c: ReturnType<typeof carried>, h: string) => pc(c).queue.filter((entry) => entry.kind === 'main' && entry.headSha === h);

    it.each(['head', 'lease', 'generation', 'evidence'])('rejects a late child read after a change of %s', async change => {
      const c = carried({ green: G });
      try {
        await tRunning(c);
        const state = pc(c) as PcInternal & { seams: LocalVerifyServiceSeams; mainObs: { head: string }; lateParentEvidence: unknown };
        const info = state.seams.commitInfo!;
        let checked = false;
        state.seams.commitInfo = async (candidate, observation) => {
          const answer = await info(candidate, observation);
          if (candidate === L && observation?.lateChild) {
            const before = observation.current();
            observation.report('timeout', 1, 30_000);
            if (change === 'head') state.mainObs.head = G;
            if (change === 'lease') c.s.svc.setPeerWiring({ lease: { holdsLease: () => false, leaseEpoch: () => 9, holderMachineId: () => 'other' } });
            if (change === 'generation') state.mainCreditGeneration++;
            if (change === 'evidence') state.lateParentEvidence = null;
            checked = before && !observation.current();
          }
          return answer;
        };
        await tFinishes(c);
        expect(checked).toBe(true);
        expect(creditsOf(c, L)).toEqual([]);
        expect(c.rows()).toContainEqual(expect.objectContaining({ event: 'main-late-child-read', category: 'timeout', headSha: L }));
      } finally { c.s.svc.shutdown(); }
    });

    it('rule A through the release: T running, L (over R, never observed) is refused after the release lookup; T green then credits L (part 2)', async () => {
      const c = carried({ green: G });
      try {
        await tRunning(c);
        expect(creditsOf(c, L)).toEqual([]);
        expect(c.rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: L, reason: 'landing-parent-result-pending',
          comparison: expect.objectContaining({ field: 'releaseTestedBase', actual: T, at: 'after-release-lookup' }) }));
        expect(c.s.svc.mainHealth().lastGreenHead).toBe(G);
        expect(queuedMain(c, L)).toEqual([expect.not.objectContaining({ explicitRerun: true })]); // an ordinary queued check of L
        await tFinishes(c);
        expect(pc(c).localFullMainParent).toBeNull();
        expect(c.rows()).toContainEqual(expect.objectContaining({ event: 'main-late-green-moved-head-credit', parentHead: T, headSha: L, landingParent: R }));
        expect(creditsOf(c, L)).toEqual([expect.objectContaining({ pr: 4750, evidenceSource: 'local-run',
          releaseCarried: expect.objectContaining({ release: R, testedBase: T }),
          parentContinuity: { relaxed: true, landingParent: R, lastGreenAtStart: T } })]);
        expect(c.s.svc.mainHealth().lastGreenHead).toBe(L);
        expect(queuedMain(c, L)).toEqual([]);
        expect(c.s.spawned).toHaveLength(1);
        expect(c.calls).toHaveLength(2); // the release proof is recomputed for the retry, never stored
        // The carried run is evidence, not a baseline, and T's green on a moved head refreshes nothing: one charge.
        expect(c.internal.localMainBaselineAt).toBe(c.baselineAt);
        expect(c.internal.equalTreeMainCredits).toBe(1);
      } finally { c.s.svc.shutdown(); }
    });

    it('rule A through the release: a previously green T under a mandatory recheck still holds back L (R never observed); its green then credits L', async () => {
      const c = carried({ green: T });
      const seams = (c.s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
      const info = seams.commitInfo!;
      seams.commitInfo = async (candidate, o) => candidate === T ? { subject: 'fix(y): T itself (#4749)', parents: [G], tree: sha('f'), files: [] } : info(candidate, o);
      try {
        await c.start();
        seams.baseHead = async () => T; // carried() points it at L; a queued rerun of T must not be retargeted before it spawns
        // Main's head is T when its recheck starts (no schedule: only the observation), so the run counts as parent
        // evidence: the late credit requires a run started on the observed head ('parent-run-not-started-on-observed-head').
        c.s.svc.noteMainHead(T, false);
        (c.s.svc as unknown as { enqueueMain(sha: string, why: 'rerun'): void }).enqueueMain(T, 'rerun');
        await c.s.svc.settle();
        expect(c.s.spawned).toHaveLength(1);
        expect(c.s.spawned[0].inputAtSpawn).toMatchObject({ kind: 'main', headSha: T });
        expect(pc(c).localFullMainParent).toBe(T);
        await observe(c, L);
        expect(creditsOf(c, L)).toEqual([]);
        expect(c.rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: L, reason: 'landing-parent-result-pending',
          comparison: expect.objectContaining({ field: 'releaseTestedBase', actual: T, at: 'after-release-lookup' }) }));
        expect(c.s.svc.mainHealth().lastGreenHead).toBe(T);
        await tFinishes(c);
        expect(creditsOf(c, L)).toEqual([expect.objectContaining({ parentContinuity: { relaxed: true, landingParent: R, lastGreenAtStart: T } })]);
        expect(c.s.svc.mainHealth().lastGreenHead).toBe(L);
      } finally { c.s.svc.shutdown(); }
    });

    it('part 2 keeps a must-run queued check of L after the credit', async () => {
      const c = carried({ green: G });
      try {
        await tRunning(c);
        queuedMain(c, L)[0].explicitRerun = true;
        await tFinishes(c);
        expect(creditsOf(c, L)).toHaveLength(1);
        // Kept, and the pump starts it once T has finished (the 3239-3253 pattern).
        expect(c.rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-queued-verify-kept', headSha: L, parentHead: T, reason: 'must-run' }));
        expect(c.rows()).not.toContainEqual(expect.objectContaining({ event: 'main-equal-tree-queued-verify-dropped', headSha: L }));
        expect(c.s.spawned).toHaveLength(2);
        expect(c.s.spawned[1].inputAtSpawn).toMatchObject({ kind: 'main', headSha: L });
        expect(queuedMain(c, L)).toEqual([]);
      } finally { c.s.svc.shutdown(); }
    });

    it('part 2 refusals: T red, a non-predicted tree, a missing signed import, a superseded head, a moved lease, a due baseline', async () => {
      const cases: Array<[string, Parameters<typeof carried>[0], (c: ReturnType<typeof carried>) => void, string | null, 'success' | 'failure']> = [
        ['T red', {}, () => {}, null, 'failure'],
        ['non-predicted tree', { landingTree: sha('8') }, () => {}, 'release-carried-landing-tree-differs', 'success'],
        ['missing signed import', { evidenceUnder: 'none' }, () => {}, 'signed-import-proof-missing', 'success'],
        ['superseded head', {}, (c) => { pc(c).mainSupersededAt.set(L, Date.parse('2026-10-21T12:00:00.000Z')); }, 'child-head-superseded', 'success'],
        ['moved lease', {}, (c) => {
          const seams = (c.s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams; const proof = seams.releaseProof!;
          seams.releaseProof = async (i) => { pc(c).mainCreditGeneration++; return proof(i); };
        }, null, 'success'],
        ['due baseline', { baseline: 'due' }, () => {}, null, 'success'],
      ];
      for (const [name, opts, arm, reason, outcome] of cases) {
        const c = carried({ green: G, ...opts });
        try {
          await tRunning(c);
          arm(c);
          await tFinishes(c, outcome);
          expect(creditsOf(c, L), name).toEqual([]);
          expect(c.rows().filter((row) => row.event === 'main-late-green-moved-head-credit'), name).toEqual([]);
          if (reason) expect(c.rows(), name).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: L, reason }));
          expect(c.s.svc.mainHealth().lastGreenHead, name).toBe(outcome === 'success' ? T : G);
        } finally { c.s.svc.shutdown(); }
      }
    });

    it('rule A ordinary queue: L queued (not running) behind T does not hold back M, the exact tested landing on L', async () => {
      const c = carried({ green: G, proof: 'other-tree' });
      const land = nextLanding(c);
      try {
        await tRunning(c);
        expect(c.s.spawned).toHaveLength(1); // T still runs; L only waits in the queue
        expect(queuedMain(c, L)).toEqual([expect.not.objectContaining({ explicitRerun: true })]);
        expect(pc(c).parentResultPending(L)).toBe(false);
        await land();
        expect(creditsOf(c, M)).toEqual([expect.objectContaining({ pr: 4754, parentContinuity: { relaxed: true, landingParent: L, lastGreenAtStart: G } })]);
        expect(c.s.svc.mainHealth().lastGreenHead).toBe(M);
      } finally { c.s.svc.shutdown(); }
    });

    it('rule A at commit: a local run of L starting while M\'s proof awaits declines M; nothing is written', async () => {
      const c = carried({ green: G, proof: 'other-tree' });
      const land = nextLanding(c);
      const seams = (c.s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
      const unchanged = seams.squashAuditInputsUnchanged!;
      seams.squashAuditInputsUnchanged = async (base, candidate) => {
        if (base === L && candidate === M) pc(c).localFullMainParent = L; // the start() write, timed inside the proof
        return unchanged(base, candidate);
      };
      try {
        await tRunning(c);
        expect(c.s.spawned).toHaveLength(1);
        await land();
        expect(creditsOf(c, M)).toEqual([]);
        expect(c.rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: M, reason: 'landing-parent-result-pending' }));
        expect(c.s.svc.mainHealth().lastGreenHead).toBe(G);
      } finally { c.s.svc.shutdown(); }
    });

    it('rule A queue: a queued must-run recheck of L vetoes; an ordinary or remote queued L does not', () => {
      const c = carried();
      const svc = pc(c);
      try {
        expect(svc.parentResultPending(L)).toBe(false);
        svc.queue.push({ kind: 'main', pr: 0, headSha: L });
        expect(svc.parentResultPending(L)).toBe(false);
        svc.queue[0].explicitRerun = true;
        expect(svc.parentResultPending(L)).toBe(true);
        svc.queue[0].remote = { machineId: 'm2' };
        expect(svc.parentResultPending(L)).toBe(false);
        svc.queue.length = 0;
        svc.localFullMainParent = L;
        expect(svc.parentResultPending(L)).toBe(true);
        expect(svc.parentResultPending(M)).toBe(false);
      } finally { c.s.svc.shutdown(); }
    });

    it('a due independent baseline or an exhausted credit cap declines; the carried run does not bypass either', async () => {
      for (const baseline of ['due', 'cap'] as const) {
        const { s, start, rows } = carried({ baseline });
        try {
          await start();
          s.svc.noteMainHead(L);
          await s.svc.settle();
          expect(rows().filter((row) => row.event === 'main-equal-tree-credit')).toEqual([]);
          expect(rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: L }));
          expect(s.svc.mainHealth().lastGreenHead).toBe(R);
        } finally { s.svc.shutdown(); }
      }
    });

    it('an existing non-qualifying signed record under the landing parent is direct evidence: no fallback to the release path', async () => {
      const { s, start, calls, rows } = carried({ evidenceUnder: 'none' });
      const internals = s.svc as unknown as { retainedSignedImport: (q: unknown) => unknown };
      const original = internals.retainedSignedImport.bind(s.svc);
      internals.retainedSignedImport = (q: unknown) => (q as { baseSha: string }).baseSha === R
        ? { record: {}, verdict: { qualifies: false, reason: 'signature-epoch-mismatch' } } : original(q);
      try {
        await start();
        s.svc.noteMainHead(L);
        await s.svc.settle();
        expect(calls).toEqual([]);
        expect(rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: L, reason: 'signed-import-proof-unqualified' }));
      } finally { s.svc.shutdown(); }
    });

    it('refuses when L\'s actual tree is not the predicted one', async () => {
      const { s, start, rows } = carried({ landingTree: sha('3') });
      try {
        await start();
        s.svc.noteMainHead(L);
        await s.svc.settle();
        expect(rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: L, reason: 'release-carried-landing-tree-differs' }));
        expect(rows().filter((row) => row.event === 'main-equal-tree-credit')).toEqual([]);
        expect(s.svc.mainHealth().lastGreenHead).toBe(R);
      } finally { s.svc.shutdown(); }
    });

    it('refuses a proof whose delta is not the certified one, or whose tested tree is not the record\'s', async () => {
      for (const proof of ['other-delta', 'other-tree'] as const) {
        const { s, start, rows } = carried({ proof });
        try {
          await start();
          s.svc.noteMainHead(L);
          await s.svc.settle();
          expect(rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: L, reason: 'release-carried-proof-refused' }));
          expect(rows().filter((row) => row.event === 'main-equal-tree-credit')).toEqual([]);
        } finally { s.svc.shutdown(); }
      }
    });

    it('a thrown calculation is a refusal, never a crash or a credit', async () => {
      const { s, start, rows } = carried({ proof: 'throws' });
      try {
        await start();
        s.svc.noteMainHead(L);
        await s.svc.settle();
        expect(rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: L, reason: 'release-carried-proof-refused' }));
        expect(s.svc.mainHealth().lastGreenHead).toBe(R);
      } finally { s.svc.shutdown(); }
    });

    it('a parent that is not a certified release keeps the ordinary decline and never runs the proof', async () => {
      const { s, start, calls, rows } = carried({ releaseSubject: 'feat: an ordinary change' });
      try {
        await start();
        s.svc.noteMainHead(L);
        await s.svc.settle();
        expect(calls).toEqual([]);
        expect(rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: L, reason: 'signed-import-proof-missing' }));
      } finally { s.svc.shutdown(); }
    });

    it('no evidence under T either: the ordinary decline, no proof run', async () => {
      const { s, start, calls, rows } = carried({ evidenceUnder: 'none' });
      try {
        await start();
        s.svc.noteMainHead(L);
        await s.svc.settle();
        expect(calls).toEqual([]);
        expect(rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: L, reason: 'signed-import-proof-missing' }));
      } finally { s.svc.shutdown(); }
    });

    it('direct evidence under the landing parent comes first: the release path is not consulted', async () => {
      const { s, start, calls, rows } = carried({ evidenceUnder: 'R' });
      try {
        await start();
        s.svc.noteMainHead(L);
        await s.svc.settle();
        expect(calls).toEqual([]);
        expect(rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit', headSha: L, pr: 4750 }));
        expect(rows().filter((row) => row.event === 'main-release-carried-proof')).toEqual([]);
      } finally { s.svc.shutdown(); }
    });
  });

  describe('a release-carried credit survives a restart only by re-proving the release (Scaling dad63f55, e6049c49)', () => {
    const T = '545cce14919e27c336ac99e121a9ebf87fd6a807';
    const R = '67d70bf5bad0680c0117cb5bdfe2b64f82c575c8';
    const L = '84427c1740f374a122eb9e68bb434b9f14a61cc7';
    const prHead = '70aeb2bb11111111111111111111111111111111';
    const testedTree = '17c65d6911111111111111111111111111111111';
    const landedTree = '82b845fa11111111111111111111111111111111';
    const D = '2ef32f6d981d1a18186334c2d28848956fedfc7986939d9e8036764fb25c3a37';
    const tFinishedAt = '2026-10-21T11:50:00.000Z';
    const lvFile = (dir: string, name: string) => path.join(dir, 'state', 'local-verify', name);
    const wire = (svc: LocalVerifyService, proofCalls: unknown[], proof: 'ok' | 'other-tree' = 'ok', during?: () => void) => {
      const seams = (svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
      seams.commitInfo = async (candidate) => candidate === L ? {
        subject: 'fix(group): native hook backlog (#4750)', parents: [R], tree: landedTree, files: [],
      } : candidate === T ? {
        subject: 'main T verify', parents: [sha('0')], tree: sha('f'), files: [],
      } : candidate === R ? {
        subject: 'chore: release v1.3.2230 [skip ci]', parents: [T], tree: sha('e'),
        files: [{ filename: 'package-lock.json' }, { filename: 'upgrades/1.3.2230.md' }], releaseDelta: D,
      } : null;
      seams.squashLanding = async (candidate) => candidate === L ? { pr: 4750, headSha: prHead } : null;
      seams.squashAuditInputsUnchanged = async (base, candidate) => base === R && candidate === L;
      seams.releaseProof = async (i) => {
        proofCalls.push(i);
        during?.();
        return { ok: true, testedTree, prospectiveTree: proof === 'other-tree' ? sha('3') : landedTree, delta: D,
          usedAlternates: true, fetched: false, ms: 800 };
      };
    };

    /** A run that started 40 minutes before it finished (an override finish keeps start before finish; Scaling 7c9d2605). */
    const evidenceTimes = (finishedAt: string) => ({ startedAt: new Date(Date.parse(finishedAt) - 40 * 60_000).toISOString(), finishedAt });

    /** Main T runs clean (the anchor), release R collapses into it, then #4750 lands on R as L. */
    async function carriedThenRestart(source: 'local' | 'signed', evidenceFinishedAt?: string) {
      const s = setup({ watermark: { lastGreenHead: sha('0') }, views: { 4750: view({ baseRefOid: T, headRefOid: prHead }) } });
      s.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => 7, holderMachineId: () => 'm1' } });
      const firstCalls: unknown[] = [];
      wire(s.svc, firstCalls);
      const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
      let mainHead = T;
      seams.baseHead = async () => mainHead;
      seed(s.svc, beforeLanding({ pr: 4750, headSha: prHead, baseSha: T, mergeTree: testedTree,
        machineId: source === 'local' ? 'm1' : 'm2', ...evidenceTimes(evidenceFinishedAt ?? '2026-10-21T11:40:00.000Z') }),
        source === 'signed', ...(source === 'local' ? ['run' as const] : []));
      await s.svc.boot();
      await s.svc.tick();
      s.svc.noteMainHead(T);
      await s.svc.settle();
      expect(s.spawned).toHaveLength(1); // the main check of T
      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: T, baseSha: T, finishedAt: tFinishedAt, lanes: fixture.records[1].lanes })));
      await s.svc.settle();
      expect(s.svc.mainHealth().lastGreenHead).toBe(T);
      mainHead = R;
      s.svc.noteMainHead(R); s.advance(10 * 60_000); s.svc.noteMainHead(R);
      await s.svc.settle();
      expect(s.svc.mainHealth().lastGreenHead).toBe(R);
      mainHead = L;
      s.svc.noteMainHead(L); s.advance(2 * 60_000); s.svc.noteMainHead(L);
      await s.svc.settle();
      const trust = JSON.parse(fs.readFileSync(lvFile(s.stateDir, 'peer-trust.json'), 'utf8'));
      const credits = (s.svc as unknown as { equalTreeMainCredits: number }).equalTreeMainCredits;
      s.svc.shutdown();
      return { s, trust, firstCalls, credits };
    }

    for (const source of ['local', 'signed'] as const) {
      it(`${source} evidence: the receipt binds the tested base and tree apart from the release and the landing, and a restart re-proves before restoring`, async () => {
        const { s, trust, firstCalls, credits } = await carriedThenRestart(source);
        expect(firstCalls).toHaveLength(1);
        expect(credits).toBe(1);
        expect(trust.mainCredit).toMatchObject({ head: L, tree: landedTree, prHead, proofBaseSha: T, credits: 1,
          evidenceSource: source === 'local' ? 'local-run' : 'signed-import',
          anchor: { head: T, finishedAt: tFinishedAt },
          releaseCarried: { release: R, testedBase: T, testedTree, releaseDelta: D, predictedTree: landedTree } });

        const next = setup({ stateDir: s.stateDir });
        next.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => 8, holderMachineId: () => 'm1' } });
        next.setDiskVersion('1.0.0'); // the installed verifier matches, as in the passing restore neighbour
        const again: unknown[] = [];
        wire(next.svc, again);
        (next.svc as unknown as { seams: LocalVerifyServiceSeams }).seams.baseHead = async () => L;
        next.advance(15 * 60_000); // past the first service's credit time (it advanced 12 minutes)
        try {
          await next.svc.boot();
          next.svc.noteMainHead(L);
          next.svc.noteMainHead(L); // a concurrent observation of the same head waits on the one proof
          await next.svc.settle();
          await next.flush();
          const all = fs.readFileSync(next.svc.auditPath, 'utf8');
          expect(again).toEqual([{ testedBase: T, mainSha: R, headSha: prHead }]);
          expect(all).toContain('"event":"main-startup-credit-restored"');
          expect(next.spawned).toHaveLength(0);
          // The anchor stays the baseline and the count is restored as recorded (no reset, no refund).
          expect(next.svc.mainHealth()).toMatchObject({ lastGreenHead: L, localBaseline: { completedAt: Date.parse(tFinishedAt), credits: 1 } });
        } finally { next.svc.shutdown(); }
      });

      it(`${source} evidence lost, or the release no longer re-proves: the restart rejects and runs the full check`, async () => {
        for (const breakIt of ['lost', 'proof'] as const) {
          const { s } = await carriedThenRestart(source);
          const next = setup({ stateDir: s.stateDir });
          next.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => 8, holderMachineId: () => 'm1' } });
          next.setDiskVersion('1.0.0'); // the installed verifier matches, as in the passing restore neighbour
          wire(next.svc, [], breakIt === 'proof' ? 'other-tree' : 'ok');
          (next.svc as unknown as { seams: LocalVerifyServiceSeams }).seams.baseHead = async () => L;
          if (breakIt === 'lost') {
            const internals = next.svc as unknown as { retainedLocalRun: () => null; retainedSignedImport: () => null };
            internals.retainedLocalRun = () => null;
            internals.retainedSignedImport = () => null;
          }
          next.advance(15 * 60_000); // past the first service's credit time (it advanced 12 minutes)
          try {
            await next.svc.boot();
            next.svc.noteMainHead(L);
            await next.svc.settle();
            await next.flush();
            const all = fs.readFileSync(next.svc.auditPath, 'utf8');
            const rejected = all.split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>)
              .filter((row) => row.event === 'main-startup-credit-rejected');
            expect(rejected).toContainEqual(expect.objectContaining(breakIt === 'lost'
              ? { reason: 'evidence-missing' }
              : { reason: 'release-carried-proof-refused', proofReason: 'landing-tree-not-predicted' }));
            expect(all).not.toContain('"event":"main-startup-credit-restored"');
            expect(next.svc.snapshot().queue.some((e) => e.kind === 'main' && e.headSha === L) || next.spawned.length === 1).toBe(true);
          } finally { next.svc.shutdown(); }
        }
      });
    }

    it('a carried local run older than the fresh anchor expires before the restart: rejected on its own age', async () => {
      // Credited 23 h after the PR run (inside the 24 h limit); the restart comes 2 h later. The anchor (T's
      // main run, minutes old at credit) is still fresh, so only the evidence's own age can refuse.
      const { s, trust } = await carriedThenRestart('local', '2026-10-20T13:00:00.000Z');
      expect(trust.mainCredit).toMatchObject({ head: L, evidenceSource: 'local-run', releaseCarried: { testedBase: T } });
      const next = setup({ stateDir: s.stateDir });
      next.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => 8, holderMachineId: () => 'm1' } });
      next.setDiskVersion('1.0.0'); // the installed verifier matches, as in the passing restore neighbour
      const calls: unknown[] = [];
      wire(next.svc, calls);
      (next.svc as unknown as { seams: LocalVerifyServiceSeams }).seams.baseHead = async () => L;
      next.advance(15 * 60_000 + 2 * 60 * 60_000);
      try {
        await next.svc.boot();
        next.svc.noteMainHead(L);
        await next.svc.settle();
        await next.flush();
        const all = fs.readFileSync(next.svc.auditPath, 'utf8');
        expect(all).toContain('"reason":"evidence-expired-or-invalid"');
        expect(all).not.toContain('"event":"main-startup-credit-restored"');
        expect(calls).toEqual([]);
      } finally { next.svc.shutdown(); }
    });

    it('the carried local run expires while the restart proof runs: rejected after the await', async () => {
      const { s } = await carriedThenRestart('local', '2026-10-20T13:00:00.000Z');
      const next = setup({ stateDir: s.stateDir });
      next.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => 8, holderMachineId: () => 'm1' } });
      next.setDiskVersion('1.0.0'); // the installed verifier matches, as in the passing restore neighbour
      // Fresh at the start of the restore; the calculation itself crosses the 24 h line.
      wire(next.svc, [], 'ok', () => next.advance(2 * 60 * 60_000));
      next.advance(15 * 60_000);
      (next.svc as unknown as { seams: LocalVerifyServiceSeams }).seams.baseHead = async () => L;
      try {
        await next.svc.boot();
        next.svc.noteMainHead(L);
        await next.svc.settle();
        await next.flush();
        const all = fs.readFileSync(next.svc.auditPath, 'utf8');
        expect(all).toContain('"reason":"evidence-expired-during-proof"');
        expect(all).not.toContain('"event":"main-startup-credit-restored"');
      } finally { next.svc.shutdown(); }
    });

    it('late-parent caller (freshParentGreen): a carried child keeps the existing baseline and charges a credit on top of prior ones', async () => {
      const s = setup({ watermark: { lastGreenHead: R }, views: { 4750: view({ baseRefOid: T, headRefOid: prHead }) } });
      wire(s.svc, []);
      (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams.baseHead = async () => L;
      seed(s.svc, beforeLanding({ pr: 4750, headSha: prHead, baseSha: T, mergeTree: testedTree, machineId: 'm1',
        startedAt: '2026-10-21T11:00:00.000Z', finishedAt: '2026-10-21T11:50:00.000Z' }), false, 'run');
      const internal = s.svc as unknown as { localMainBaselineAt: number | null; equalTreeMainCredits: number; mainObs: { head: string | null };
        maybeCreditEqualTreeMain(sha: string, info: unknown, freshParentGreen?: boolean): Promise<boolean> };
      try {
        await s.svc.boot();
        const baselineAt = Date.parse('2026-10-21T11:58:00.000Z');
        internal.localMainBaselineAt = baselineAt;
        internal.equalTreeMainCredits = 2;
        internal.mainObs.head = L;
        const info = { subject: 'fix(group): native hook backlog (#4750)', parents: [R], tree: landedTree, files: [] };
        expect(await internal.maybeCreditEqualTreeMain(L, info, true)).toBe(MAIN_VERIFY_LIMITS.maxEqualTreeCredits > 2);
        if (MAIN_VERIFY_LIMITS.maxEqualTreeCredits > 2) {
          expect(internal.localMainBaselineAt).toBe(baselineAt);
          expect(internal.equalTreeMainCredits).toBe(3);
        }
      } finally { s.svc.shutdown(); }
    });
  });

  describe('release credit at hand-off: GitHub preview first, local proof when stale or unreadable (Operations release-proof-20261218.md)', () => {
    const T = sha('b'); // tested base (record.baseSha)
    const R = sha('7'); // live main: the certified release child of T
    const H = sha('a'); // the PR head
    const D = '2ef32f6d981d1a18186334c2d28848956fedfc7986939d9e8036764fb25c3a37';
    const X = sha('8'); // the prospective tree
    type Preview = { state: string; baseRefName: string; baseSha: string; headSha: string; mergeable: string; commitSha: string; parents: string[]; tree: string };
    const preview = (over: Partial<Preview> = {}): Preview => ({ state: 'OPEN', baseRefName: 'main', baseSha: T, headSha: H,
      mergeable: 'MERGEABLE', commitSha: sha('f'), parents: [sha('c'), H], tree: sha('6'), ...over });
    const gated = () => record({ pr: 1, headSha: H, baseSha: T, mergeTree: sha('d'),
      lanes: (['unit', 'integration', 'e2e'] as const).map((name) => ({ ...record().lanes[0], name })) });

    function release(opts: { previews: Array<Preview | null>; remote?: string | null; local?: 'ok' | 'other-tree' | 'none' }) {
      const s = setup();
      const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
      const reads = [...opts.previews];
      const localCalls: unknown[] = [];
      const remoteCalls: unknown[] = [];
      seams.commitInfo = async (h) => h === R ? { subject: 'chore: release v1.2.3 [skip ci]', parents: [T], tree: sha('5'),
        files: [{ filename: 'package-lock.json' }], releaseDelta: D } : null;
      seams.prospectiveMergeTree = async () => (reads.length > 1 ? reads.shift()! : reads[0]) as never;
      seams.releasePreviewDelta = async (...a) => { remoteCalls.push(a); return opts.remote === undefined ? null : opts.remote; };
      if (opts.local !== 'none') seams.releaseProof = async (i) => { localCalls.push(i);
        return { ok: true, testedTree: sha('d'), prospectiveTree: opts.local === 'other-tree' ? sha('4') : X, delta: D,
          usedAlternates: true, fetched: false, ms: 900 }; };
      const check = () => (s.svc as unknown as { matchesReleasePreview(r: LocalVerifyRecord, b: string): Promise<boolean> })
        .matchesReleasePreview(gated(), R);
      const rows = () => fs.existsSync(s.svc.auditPath)
        ? fs.readFileSync(s.svc.auditPath, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>) : [];
      const last = () => rows().filter((r) => r.event === 'merge-handoff-release-proof').at(-1);
      return { s, check, localCalls, remoteCalls, last };
    }

    it('a stale preview (first parent not live main) is proved locally, and the re-read PR is unchanged: credit', async () => {
      const r = release({ previews: [preview({ tree: X })] });
      try {
        expect(await r.check()).toBe(true);
        expect(r.localCalls).toEqual([{ testedBase: T, mainSha: R, headSha: H }]);
        expect(r.remoteCalls).toEqual([]);
        expect(r.last()).toMatchObject({ source: 'local', credit: true, prospectiveTree: X, delta: D });
      } finally { r.s.svc.shutdown(); }
    });

    it('an authoritative preview with a readable remote delta decides alone; a different delta fails closed', async () => {
      for (const [remote, want] of [[D, true], ['c'.repeat(64), false]] as const) {
        const r = release({ previews: [preview({ parents: [R, H], tree: X })], remote });
        try {
          expect(await r.check()).toBe(want);
          expect(r.localCalls).toEqual([]);
          expect(r.last()).toMatchObject({ source: 'remote', credit: want });
        } finally { r.s.svc.shutdown(); }
      }
    });

    it('authoritative preview, unreadable remote delta: the local prediction must equal GitHub\'s tree exactly', async () => {
      const agree = release({ previews: [preview({ parents: [R, H], tree: X })], remote: null });
      try {
        expect(await agree.check()).toBe(true);
        expect(agree.last()).toMatchObject({ source: 'local', credit: true, liveTree: X });
      } finally { agree.s.svc.shutdown(); }
      const differ = release({ previews: [preview({ parents: [R, H], tree: X })], remote: null, local: 'other-tree' });
      try {
        expect(await differ.check()).toBe(false);
        expect(differ.last()).toMatchObject({ source: 'local', credit: false, reason: 'local-prediction-differs-from-live-preview' });
      } finally { differ.s.svc.shutdown(); }
    });

    it('a malformed authoritative preview refuses without any proof', async () => {
      const r = release({ previews: [preview({ parents: [R, H], tree: 'not-a-tree' })], remote: D });
      try {
        expect(await r.check()).toBe(false);
        expect(r.localCalls).toEqual([]);
        expect(r.remoteCalls).toEqual([]);
      } finally { r.s.svc.shutdown(); }
    });

    it('the PR changes during the calculation (closed, a new head, no longer mergeable, unreadable): no credit', async () => {
      for (const after of [preview({ state: 'CLOSED' }), preview({ headSha: sha('9'), parents: [sha('c'), sha('9')] }),
        preview({ mergeable: 'CONFLICTING' }), null]) {
        const r = release({ previews: [preview(), after] });
        try {
          expect(await r.check()).toBe(false);
          expect(r.last()).toMatchObject({ source: 'local', credit: false, reason: 'pr-changed-during-proof' });
        } finally { r.s.svc.shutdown(); }
      }
    });

    it('the preview turns authoritative during the calculation: its tree must be the prediction', async () => {
      const same = release({ previews: [preview(), preview({ parents: [R, H], tree: X })] });
      try { expect(await same.check()).toBe(true); } finally { same.s.svc.shutdown(); }
      const other = release({ previews: [preview(), preview({ parents: [R, H], tree: sha('3') })] });
      try {
        expect(await other.check()).toBe(false);
        expect(other.last()).toMatchObject({ credit: false, reason: 'local-prediction-differs-from-live-preview' });
      } finally { other.s.svc.shutdown(); }
    });

    it('without the local seam a stale preview gives no credit (the ordinary fresh run)', async () => {
      const r = release({ previews: [preview()], local: 'none' });
      try { expect(await r.check()).toBe(false); } finally { r.s.svc.shutdown(); }
    });

    // 20 Dec, #4853: the release reached main seven seconds before the pass, and the pass was dropped for a whole new run.
    function handoff(opts: { previews?: Array<Preview | null>; infos?: Array<'good' | 'uncertified' | 'unreadable' | 'ordinary'>; mains?: Array<string | null>; onWait?: (p: Internals, advance: (ms: number) => void) => void; alter?: (r: LocalVerifyRecord) => LocalVerifyRecord }) {
      const r = release({ previews: opts.previews ?? [preview({ tree: X })] });
      const p = r.s.svc as unknown as Internals;
      const infos = [...(opts.infos ?? ['good' as const])]; const mains = [...(opts.mains ?? [R])]; const waits: number[] = [];
      const good = p.seams.commitInfo!;
      p.seams.commitInfo = async (h) => {
        const info = await good(h); if (!info) return null;
        const kind = infos.length > 1 ? infos.shift()! : infos[0];
        return kind === 'good' ? info : kind === 'unreadable' ? null
          : { ...info, releaseDelta: undefined, ...(kind === 'ordinary' ? { subject: 'fix: an ordinary change' } : {}) };
      };
      p.seams.baseHead = async () => (mains.length > 1 ? mains.shift()! : mains[0]);
      p.seams.setTimer = (fn, ms) => { waits.push(ms); opts.onWait?.(p, r.s.advance); fn(); };
      const hold = { pr: 1, headSha: H, since: r.s.now() };
      p.mergeHold = hold;
      const events = (name: string) => fs.readFileSync(r.s.svc.auditPath, 'utf8').split('\n').filter(Boolean)
        .map((l) => JSON.parse(l) as Record<string, unknown>).filter((l) => l.event === name);
      return { r, waits, events, run: () => p.prepareMainBaseHandoff(opts.alter ? opts.alter(gated()) : gated(), hold, true) };
    }
    type Internals = { seams: LocalVerifyServiceSeams; mergeHold: unknown; prepareMainBaseHandoff(r: LocalVerifyRecord, h: unknown, current: boolean): Promise<unknown> };

    it.each([
      ['the release cannot be read yet', { infos: ['unreadable', 'good'] }, 'chain', 'unreadable'],
      ['the release is not certified yet', { infos: ['uncertified', 'good'] }, 'chain', 'uncertified-release'],
      ['GitHub has not decided the merge yet', { previews: [null, preview({ tree: X })] }, 'preview', 'unreadable-or-undecided'],
    ] as const)('keeps the pass and checks again when %s', async (_name, opts, stage, reason) => {
      const h = handoff(opts as unknown as Parameters<typeof handoff>[0]);
      try {
        expect(await h.run()).toMatchObject({ currentBaseProof: { expectedBaseSha: R } });
        expect(h.waits).toEqual([RELEASE_RECHECK.waitsMs[0]]);
        expect(h.events('merge-handoff-release-refused')).toEqual([expect.objectContaining({ stage, reason, mayPass: true, main: R })]);
        expect(h.events('merge-handoff-release-recheck')).toHaveLength(1);
      } finally { h.r.s.svc.shutdown(); }
    });

    // 20 Dec, #4885: a short run met a release-only move and the refusal read only 'seams-or-record'.
    it.each([
      ['seams', (r: LocalVerifyRecord) => r, true],
      ['shortRun', (r: LocalVerifyRecord) => ({ ...r, shortRun: { files: { unit: 32, integration: 6, e2e: 4 } } }), false],
      ['borrowed', (r: LocalVerifyRecord) => ({ ...r, borrowed: { helper: 'h1' } as never }), false],
      ['mergeTree', (r: LocalVerifyRecord) => ({ ...r, mergeTree: 'not-a-tree' }), false],
      ['verifierVersion', (r: LocalVerifyRecord) => ({ ...r, verifierVersion: 'other' }), false],
      ['policyHash', (r: LocalVerifyRecord) => ({ ...r, policyHash: 'other' }), false],
      ['nodeVersion', (r: LocalVerifyRecord) => ({ ...r, nodeVersion: 'v0' }), false],
      ['gatingLanes', (r: LocalVerifyRecord) => ({ ...r, lanes: r.lanes.slice(0, 1) }), false],
    ] as const)('names the failed precondition (%s) before any tree is compared', async (reason, alter, dropSeam) => {
      const h = handoff({ alter });
      if (dropSeam) (h.r.s.svc as unknown as Internals).seams.prospectiveMergeTree = undefined;
      try {
        expect(await h.run()).toBeNull();
        expect(h.waits).toEqual([]);
        expect(h.events('merge-handoff-release-refused')).toEqual([expect.objectContaining({ stage: 'precondition', reason, mayPass: false, main: R })]);
      } finally { h.r.s.svc.shutdown(); }
    });

    it('gives up after the listed waits, and does not wait at all for an answer that cannot change', async () => {
      const never = handoff({ infos: ['uncertified'] });
      try {
        expect(await never.run()).toEqual({ unreadableMain: 'landing-read' }); // the green is kept, not run again
        expect(never.waits).toEqual([...RELEASE_RECHECK.waitsMs]);
        expect(never.waits.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(RELEASE_RECHECK.maxMs);
      } finally { never.r.s.svc.shutdown(); }
      for (const opts of [{ infos: ['ordinary' as const] }, { previews: [preview({ headSha: sha('9') })] }, { previews: [preview({ mergeable: 'CONFLICTING' })] }]) {
        const h = handoff(opts);
        try {
          expect(await h.run()).toBeNull();
          expect(h.waits).toEqual([]);
          expect(h.events('merge-handoff-release-refused')).toEqual([expect.objectContaining({ mayPass: false })]);
        } finally { h.r.s.svc.shutdown(); }
      }
    });

    describe('a landing that leaves the run alone (one open survivor)', () => {
      const L = sha('3'); // live main: an ordinary landing on T
      function survive(path = 'src/other.ts', info: Record<string, unknown> = {}) {
        const h = handoff({ mains: [L] });
        const p = h.r.s.svc as unknown as Internals & { index: Map<string, LocalVerifyRecord>; trust(): { openSurvivors?: unknown }; trustState: unknown; saveTrust(): boolean; peerTrustPath: string };
        p.seams.commitInfo = async (c) => (c === L ? { subject: 'fix: a landing (#2)', parents: [T], tree: sha('5'), files: null, ...info } : null);
        p.seams.changedPaths = async (_from, to) => [to === L ? path : 'src/own.ts'];
        p.seams.prView = async () => ({ headRefOid: H }) as never;
        const offer = (over: Partial<LocalVerifyRecord> = {}) => {
          const rec = { ...gated(), ...over };
          const hold = { pr: rec.pr, headSha: rec.headSha, since: h.r.s.now() };
          p.mergeHold = hold;
          return p.prepareMainBaseHandoff(rec, hold, false);
        };
        const last = () => h.events('merge-handoff-landing-apart').at(-1);
        const reason = () => last()?.reason;
        return { p, advance: h.r.s.advance, offer, last, reason, end: () => h.r.s.svc.shutdown() };
      }
      const accepted = { currentBaseProof: { expectedBaseSha: L } };

      it('hands the pass over on live main and saves the survivor first; a shared file still asks for a fresh run', async () => {
        const s = survive();
        try {
          expect(await s.offer()).toMatchObject(accepted);
          s.p.trustState = null; // as after a restart: read from disk
          expect(s.p.trust().openSurvivors).toEqual([1]);
        } finally { s.end(); }
        const shared = survive('src/own.ts');
        try {
          expect(await shared.offer()).toBeNull();
          expect(shared.reason()).toBe('not-apart');
        } finally { shared.end(); }
      });

      it.each([
        ['a certified release alone', { subject: 'chore: release v1.2.3 [skip ci]', files: [{ filename: 'package-lock.json' }], releaseDelta: D }, accepted, undefined],
        ['a release that is not certified', { subject: 'chore: release v1.2.3 [skip ci]' }, { unreadableMain: 'landing-read' }, 'not-apart'],
      ])('%s is left to the release proof', async (_name, info, want, why) => {
        const s = survive('src/other.ts', info);
        try {
          expect(await s.offer()).toMatchObject(want);
          expect(s.reason()).toBe(why);
        } finally { s.end(); }
      });

      // 22 Dec, #4947: a failed read at the hand-off was taken for a shared file, and the finished pass was given up.
      it.each(['its own files', 'the files of the landing', 'the landing itself'])('keeps the pass for one read retry when %s cannot be read, and hands it over once they can', async (what) => {
        const s = survive();
        const { changedPaths, commitInfo } = s.p.seams;
        let reads = 0;
        s.p.seams.changedPaths = async (from, to) => (what === (to === L ? 'the files of the landing' : 'its own files') ? null : changedPaths!(from, to));
        s.p.seams.commitInfo = async (c) => (what === 'the landing itself' && ++reads > 1 ? null : commitInfo!(c)); // the release check could still read it
        try {
          expect(await s.offer()).toEqual({ unreadableMain: 'landing-read' });
          expect(s.reason()).toBe('unreadable');
          expect(s.p.trust().openSurvivors).toBeUndefined();
          Object.assign(s.p.seams, { changedPaths, commitInfo });
          expect(await s.offer()).toMatchObject(accepted);
        } finally { s.end(); }
      });

      it('lets no second one through, also after a restart, until a complete pass ran on a main that holds the first landing', async () => {
        const s = survive();
        try {
          await s.offer();
          s.p.trustState = null;
          expect(await s.offer({ pr: 2 })).toBeNull();
          expect(s.reason()).toBe('earlier-survivor-untested');
          expect(await s.offer()).toMatchObject(accepted); // the same change again is not a second one
          const unrelated = sha('9'); const holding = sha('8');
          s.p.seams.mergedPrOnMain = async (pr, main, head) => pr === 1 && head === H && main === holding;
          const pass = (baseSha: string, minute: number, over = {}) => ({ ...gated(), pr: 3, baseSha, finishedAt: `2099-01-01T00:0${minute}:00.000Z`, ...over });
          // A newer main without the landing (it is still pending), then a short run on one with it.
          s.p.index.set('unrelated', pass(unrelated, 1));
          expect(await s.offer({ pr: 2 })).toBeNull();
          s.p.index.set('short', pass(holding, 2, { shortRun: { files: { unit: 1, integration: 0, e2e: 0 } } }));
          expect(await s.offer({ pr: 2 })).toBeNull();
          s.p.index.set('complete', pass(holding, 3));
          expect(await s.offer({ pr: 2 })).toMatchObject(accepted);
          expect(s.p.trust().openSurvivors).toEqual([2]);
        } finally { s.end(); }
      });

      it('refuses a short run, a survivor that cannot be saved, a damaged trust file, and one saved meanwhile by another hand-off', async () => {
        const s = survive();
        try {
          expect(await s.offer({ shortRun: { files: { unit: 1, integration: 0, e2e: 0 } } } as never)).toBeNull();
          expect(s.reason()).toBe('not-a-complete-pass');
          const save = s.p.saveTrust.bind(s.p);
          s.p.saveTrust = () => false;
          expect(await s.offer()).toBeNull();
          expect(s.reason()).toBe('not-saved');
          s.p.saveTrust = save;
          fs.mkdirSync(path.dirname(s.p.peerTrustPath), { recursive: true });
          fs.writeFileSync(s.p.peerTrustPath, '{ damaged');
          s.p.trustState = null;
          expect(await s.offer()).toBeNull();
          expect(s.reason()).toBe('survivors-unreadable');
          s.p.trust().openSurvivors = [7];
          s.p.seams.mergedPrOnMain = async () => { s.p.trust().openSurvivors = [8]; return true; };
          s.p.index.set('complete', { ...gated(), pr: 3 });
          expect(await s.offer()).toBeNull();
          expect(s.reason()).toBe('changed-while-asking');
        } finally { s.end(); }
      });

      describe('several at once, and the list others read (main-health.json)', () => {
        const M = sha('8'); // the landing's own commit on main
        type Landing = Awaited<ReturnType<NonNullable<LocalVerifyServiceSeams['landingOf']>>>;
        function several(max: unknown = 1) {
          const s = survive();
          const p = s.p as typeof s.p & { setOpenSurvivorsMax(fn: () => unknown): void; settleSurvivors(): Promise<void>; settlingSurvivors: boolean; pump(): void; mergeHandoff: unknown;
            startMergeHandoff(r: LocalVerifyRecord, c: null, main: string, hold: unknown, proof: unknown): void; health: { watermarkPath: string; noteUntestedLandings(): boolean } };
          const setting = { max };
          const github: { landing: Landing; onMain: boolean } = { landing: { state: 'open' }, onMain: false };
          p.setOpenSurvivorsMax(() => setting.max);
          p.seams.landingOf = async () => github.landing;
          p.seams.mergedPrOnMain = async () => github.onMain;
          p.seams.setTimer = () => {};
          p.pump = () => {};
          const list = () => (JSON.parse(fs.readFileSync(p.health.watermarkPath, 'utf8')) as { untestedLandings: Array<{ pr: number; mainSha: string | null; at: string }> | null }).untestedLandings;
          /** The hand-off itself, with the merger's answer. */
          const handOver = async (answer: { acted: boolean; reason: string }) => {
            const { currentBaseProof } = await s.offer() as { currentBaseProof: unknown };
            const merger = vi.fn(async () => answer);
            p.mergeHandoff = merger;
            p.startMergeHandoff(gated(), null, L, p.mergeHold, currentBaseProof);
            await vi.waitFor(() => expect([p.mergeHold, p.settlingSurvivors]).toEqual([null, false]));
            expect(merger).toHaveBeenCalledTimes(1);
            await p.settleSurvivors();
          };
          const completePass = (baseSha: string) => p.index.set('complete', { ...gated(), pr: 9, baseSha, finishedAt: '2099-01-01T00:01:00.000Z' });
          return { ...s, p, setting, github, list, handOver, completePass };
        }

        it('lets as many through as the setting says at that moment, and writes the number with each decision', async () => {
          const s = several(3);
          try {
            for (const pr of [1, 2, 3]) expect(await s.offer({ pr })).toMatchObject(accepted);
            expect(s.list()!.map((l) => [l.pr, l.mainSha])).toEqual([[1, null], [2, null], [3, null]]);
            expect(await s.offer({ pr: 4 })).toBeNull();
            expect(s.last()).toMatchObject({ reason: 'earlier-survivor-untested', open: 3, limit: 3 });
            s.setting.max = 1; // back without an installation
            s.p.trust().openSurvivors = [1];
            expect(await s.offer({ pr: 2 })).toBeNull();
            expect(s.last()).toMatchObject({ open: 1, limit: 1 });
          } finally { s.end(); }
        });

        it('names the landing once it is on main and takes it out after the complete pass that holds it, also over a restart', async () => {
          const s = several();
          try {
            s.github.landing = { state: 'merged', sha: M };
            await s.handOver({ acted: true, reason: 'merged' });
            expect(s.list()).toEqual([{ pr: 1, mainSha: M, at: expect.stringMatching(/^\d{4}-.*Z$/) }]);
            s.p.trustState = null;
            s.completePass(L);
            await s.p.settleSurvivors();
            expect(s.list()).toHaveLength(1); // that pass did not hold it
            s.github.onMain = true;
            await s.p.settleSurvivors();
            expect(s.list()).toEqual([]);
          } finally { s.end(); }
        });

        it('takes out a change that was refused, at once, and takes it in again when it comes back', async () => {
          const s = several();
          try {
            await s.handOver({ acted: false, reason: 'refused:checks-not-green' });
            expect(s.list()).toEqual([]);
            expect(await s.offer()).toMatchObject(accepted);
            await s.p.settleSurvivors(); // under way again: it stays
            expect(s.list()!.map((l) => l.pr)).toEqual([1]);
          } finally { s.end(); }
        });

        it('keeps a change whose hand-off ended without a clear answer until it is closed; unreadable stays', async () => {
          const s = several();
          try {
            await s.handOver({ acted: false, reason: 'error:merge-unconfirmed' });
            expect(s.list()!.map((l) => l.pr)).toEqual([1]);
            s.github.landing = null;
            await s.p.settleSurvivors();
            expect(s.list()).toHaveLength(1);
            s.github.landing = { state: 'closed' };
            await s.p.settleSurvivors();
            expect(s.list()).toEqual([]);
          } finally { s.end(); }
        });

        it('an entry of an earlier version has no time: still open, it leaves once a hand-off would be over', async () => {
          const s = several();
          try {
            s.p.trust().openSurvivors = [1];
            await s.p.settleSurvivors();
            expect(s.p.trust().openSurvivors).toEqual([1]);
            s.advance(31 * 60_000);
            await s.p.settleSurvivors();
            expect(s.list()).toEqual([]);
          } finally { s.end(); }
        });

        it('an unreadable list reads as null, and starts anew only after a complete pass on the main that is live', async () => {
          const s = several(3);
          try {
            fs.mkdirSync(path.dirname(s.p.peerTrustPath), { recursive: true });
            fs.writeFileSync(s.p.peerTrustPath, '{ damaged');
            s.p.trustState = null;
            expect(await s.offer()).toBeNull();
            s.p.mergeHold = null;
            s.completePass(T); // not the live main
            await s.p.settleSurvivors();
            s.p.health.noteUntestedLandings();
            expect(s.list()).toBeNull();
            s.completePass(L);
            await s.p.settleSurvivors();
            expect(s.list()).toEqual([]);
            expect(await s.offer()).toMatchObject(accepted);
          } finally { s.end(); }
        });

        it('refuses when the list others read cannot be written', async () => {
          const s = several();
          try {
            const file = s.p.health.watermarkPath;
            fs.mkdirSync(`${file}.tmp`, { recursive: true }); // the write of the file fails
            expect(await s.offer()).toBeNull();
            expect(s.reason()).toBe('not-saved');
          } finally { s.end(); }
        });
      });
    });

    it('stops waiting once the hand-off is a minute old', async () => {
      const h = handoff({ infos: ['uncertified'], onWait: (_p, advance) => advance(RELEASE_RECHECK.maxMs) });
      try {
        expect(await h.run()).toEqual({ unreadableMain: 'landing-read' });
        expect(h.waits).toHaveLength(1);
      } finally { h.r.s.svc.shutdown(); }
    });

    it('reads main again after a wait: a landing refuses, an unreadable or stale answer keeps the green, a lost hold does nothing', async () => {
      const cases: Array<[Parameters<typeof handoff>[0], unknown]> = [
        [{ infos: ['uncertified'], mains: [R, sha('6')] }, 'landing'],
        [{ infos: ['uncertified'], mains: [R, null] }, { unreadableMain: 'first-read' }],
        [{ infos: ['uncertified'], mains: [R, T] }, { unreadableMain: 'first-read' }],
        [{ infos: ['uncertified'], onWait: (p) => { p.mergeHold = null; } }, { ownershipLost: 'hold-lost' }],
      ];
      for (const [opts, want] of cases) {
        const h = handoff(opts);
        if (want === 'landing') {
          const p = h.r.s.svc as unknown as Internals; const inner = p.seams.commitInfo!;
          p.seams.commitInfo = async (c) => (c === sha('6') ? { subject: 'fix: landed meanwhile', parents: [R], tree: sha('5'), files: [] } : inner(c));
        }
        try {
          expect(await h.run()).toEqual(want === 'landing' ? null : want);
          expect(h.waits).toHaveLength(1);
        } finally { h.r.s.svc.shutdown(); }
      }
    });
  });

  describe('a queued main check retargeted at start to a fresh landing (#4603)', () => {
    // The #4558 landing: its exact tree passed in a Studio run before it landed.
    const parent = '9422fb051dea52b34d60809da9da5493a3cfbc71';
    const child = 'ccbe7dbc541b72a3d1c46ec55c7afc4acfa2a45c';
    const prHead = '58b9b6fa5784504c5f0118ca5ef5b40aa5d93eb8';
    const tree = '5988c19ef68326ca2c0573a16ebf0b91a8cc5f97';
    const queuedHead = sha('7');

    async function retargetAtStart(opts: {
      withRun?: boolean; why?: 'head-changed' | 'rerun'; duringAuditInputs?: (svc: LocalVerifyService) => void;
      // Deferred inner read: the proof waits here (after its first await) until the test releases it.
      holdAuditInputs?: Promise<void>; proofMs?: number; noSettle?: boolean; baselineDue?: boolean;
      beforePump?: (internals: { equalTreeMainCreditPending: Map<string, Promise<boolean>> }, svc: LocalVerifyService) => void;
    } = {}) {
      const s = setup({ watermark: { lastGreenHead: parent }, views: { 4558: view({ baseRefOid: parent, headRefOid: prHead }) } });
      const internals = s.svc as unknown as {
        seams: LocalVerifyServiceSeams;
        enqueueMain(sha: string, why: 'head-changed' | 'rerun'): void;
        pump(): void;
        retargetProofMs: number;
        localMainBaselineAt: number | null;
        starting: unknown;
        queue: Array<{ id: string; headSha: string }>;
        equalTreeMainCreditPending: Map<string, Promise<boolean>>;
        equalTreeMainCreditedHeads: Set<string>;
      };
      const seams = internals.seams;
      if (opts.proofMs !== undefined) internals.retargetProofMs = opts.proofMs;
      let proving = false;
      let protectedMain = child;
      seams.commitInfo = async (candidate) => candidate === child ? { subject: 'PR #4558 squash', parents: [parent], tree, files: [] } : null;
      seams.squashLanding = async (candidate) => candidate === child ? { pr: 4558, headSha: prHead } : null;
      seams.squashAuditInputsUnchanged = async (base, candidate) => {
        proving = true;
        if (opts.holdAuditInputs) await opts.holdAuditInputs;
        if (opts.duringAuditInputs) { protectedMain = sha('6'); opts.duringAuditInputs(s.svc); }
        return base === parent && candidate === child;
      };
      seams.baseHead = async () => protectedMain;
      seams.readMainForDispatch = async () => protectedMain;
      if (opts.withRun !== false) {
        seed(s.svc, beforeLanding({ pr: 4558, headSha: prHead, baseSha: parent, mergeTree: tree, machineId: 'm1',
          startedAt: '2026-10-21T11:00:00.000Z', finishedAt: '2026-10-21T11:50:00.000Z' }), false, 'run');
      }
      await s.svc.boot();
      // An independent baseline is in place unless the test makes one due (a due baseline always runs in full).
      internals.localMainBaselineAt = opts.baselineDue ? null : independentSince;
      // A busy suite slot keeps the queued main check waiting while main moves under it.
      s.setHolders([999]);
      internals.enqueueMain(queuedHead, opts.why ?? 'head-changed');
      await s.flush();
      expect(s.spawned).toHaveLength(0);
      s.setHolders([]);
      opts.beforePump?.(internals, s.svc);
      internals.pump();
      if (!opts.noSettle) {
        await s.svc.settle();
        await s.flush();
      }
      const rows = () => fs.readFileSync(s.svc.auditPath, 'utf8').split('\n').filter(Boolean)
        .map((line) => JSON.parse(line) as Record<string, unknown>);
      return { ...s, rows, internals, proving: () => proving };
    }

    it('proves a skipped landing at its own commit and credits only the live release at retarget', async () => {
      const release = sha('a');
      const lookedUp: string[] = [];
      const s = await retargetAtStart({ beforePump: (_, svc) => {
        const seams = svc['seams'];
        const landing = seams.commitInfo!;
        const association = seams.squashLanding!;
        seams.commitInfo = async candidate => candidate === release ? {
          subject: 'chore: release v1.3.2410 [skip ci]', parents: [child], tree: sha('e'),
          releaseDelta: '9'.repeat(64), files: [{ filename: 'package-lock.json' }],
        } : landing(candidate);
        seams.squashLanding = async candidate => { lookedUp.push(candidate); return association(candidate); };
        seams.baseHead = async () => release;
        seams.readMainForDispatch = async () => release;
        svc['trust']().holding = { holder: 'm1', epoch: 7 };
      } });
      try {
        expect(lookedUp).toEqual([child]);
        expect(s.spawned).toHaveLength(0);
        expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: release });
        expect(s.internals.equalTreeMainCreditedHeads).toEqual(new Set([release]));
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-release-credit',
          headSha: release, parent: child, inheritedLanding: true }));
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-retarget-credited',
          oldHead: queuedHead, headSha: release }));
        expect(s.svc['openingCredit']).toMatchObject({ release, receipt: { head: child, tree } });
        s.setHolders([999]);
        s.internals.enqueueMain(release, 'rerun');
        expect(s.svc['openingCredit']).toBeNull();
        expect(s.svc['trust']().mainCredit).toBeUndefined();
      } finally { s.svc.shutdown(); }
    });

    it.each(['missing-delta', 'uncertified-file', 'missing-parent', 'wrong-tree', 'missing-association',
      'audit-changed', 'must-run', 'lease-changed', 'protected-head-moved'] as const)(
      'withholds release inheritance at retarget for %s', async reason => {
        const release = sha('a');
        const s = await retargetAtStart({ beforePump: (_, svc) => {
          const seams = svc['seams'];
          seams.commitInfo = async candidate => candidate === release ? {
            subject: 'chore: release v1.3.2410 [skip ci]', parents: [child], tree: sha('e'),
            releaseDelta: reason === 'missing-delta' ? null : '9'.repeat(64),
            files: [{ filename: reason === 'uncertified-file' ? 'src/index.ts' : 'package-lock.json' }],
          } : candidate === child && reason !== 'missing-parent'
            ? { subject: 'PR #4558 squash', parents: [parent], tree: reason === 'wrong-tree' ? sha('4') : tree }
            : null;
          seams.squashLanding = async candidate => reason !== 'missing-association' && candidate === child
            ? { pr: 4558, headSha: prHead } : null;
          seams.squashAuditInputsUnchanged = async () => {
            if (reason === 'must-run') svc['enqueueMain'](queuedHead, 'rerun');
            if (reason === 'lease-changed') wireLease(svc, 8);
            return reason !== 'audit-changed';
          };
          seams.baseHead = async () => reason === 'protected-head-moved' ? sha('3') : release;
          seams.readMainForDispatch = async () => release;
        } });
        try {
          expect(s.internals.equalTreeMainCreditedHeads.has(release)).toBe(false);
          expect(s.internals.equalTreeMainCreditedHeads.has(child)).toBe(false);
          expect(s.svc.mainHealth().lastGreenHead).toBe(parent);
          expect(s.rows().filter(row => row.event === 'main-release-credit')).toHaveLength(0);
        } finally { s.svc.shutdown(); }
      });

    it('charges one signed landing on a release-first observation and retains the independent clock', async () => {
      const release = sha('a');
      const s = setup({ watermark: { lastGreenHead: parent } });
      const seams = s.svc['seams'];
      seams.commitInfo = async candidate => candidate === release ? {
        subject: 'chore: release v1.3.2410 [skip ci]', parents: [child], tree: sha('e'),
        releaseDelta: '9'.repeat(64), files: [{ filename: 'package-lock.json' }],
      } : candidate === child ? { subject: 'PR #4558 squash', parents: [parent], tree } : null;
      seams.squashLanding = async candidate => candidate === child ? { pr: 4558, headSha: prHead } : null;
      seams.squashAuditInputsUnchanged = async (from, to) => from === parent && to === child;
      seams.baseHead = async () => release;
      seed(s.svc, beforeLanding({ pr: 4558, headSha: prHead, baseSha: parent, mergeTree: tree }), true);
      try {
        await s.svc.boot();
        s.svc['localMainBaselineAt'] = independentSince - 60000;
        s.svc.noteMainHead(release);
        await s.svc.settle();
        expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: release });
        expect(s.svc['equalTreeMainCreditedHeads']).toEqual(new Set([release]));
        expect(s.svc['equalTreeMainCredits']).toBe(1);
        expect(s.svc['localMainBaselineAt']).toBe(independentSince - 60000);
        expect(s.spawned).toHaveLength(0);
      } finally { s.svc.shutdown(); }
    });

    it('credits the landing from its exact Studio run instead of starting a full main run', async () => {
      const s = await retargetAtStart();
      try {
        expect(s.spawned).toHaveLength(0);
        expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: child });
        expect(s.svc.snapshot().queue.filter((entry) => entry.kind === 'main')).toEqual([]);
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit', headSha: child, pr: 4558, evidenceSource: 'local-run' }));
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-retarget-credited', oldHead: queuedHead, headSha: child }));
        // One head, one credit: exactly one credit row and one retarget row.
        expect(s.rows().filter((row) => row.event === 'main-equal-tree-credit' && row.headSha === child)).toHaveLength(1);
        expect(s.rows().filter((row) => row.event === 'main-retarget-credited')).toHaveLength(1);
      } finally { s.svc.shutdown(); }
    });

    it('runs a due independent baseline in full, even with an exact local run on record', async () => {
      const s = await retargetAtStart({ baselineDue: true });
      try {
        await waitFor(() => s.spawned.length === 1, 2000, 10);
        expect(s.rows().filter((row) => String(row.event).startsWith('main-retarget-credit'))).toEqual([]);
        expect(s.rows().filter((row) => row.event === 'main-equal-tree-credit' && row.headSha === child)).toEqual([]);
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-replaced', oldHead: queuedHead, newHead: child, why: 'protected-read-at-start' }));
      } finally { s.svc.shutdown(); }
    });

    it('refuses a late credit once the proof timeout has started the full run (deferred inner read)', async () => {
      let release!: () => void;
      const hold = new Promise<void>((resolve) => { release = resolve; });
      const s = await retargetAtStart({ holdAuditInputs: hold, proofMs: 20, noSettle: true });
      try {
        await waitFor(() => s.spawned.length === 1, 2000, 10);
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-retarget-credit-missed', oldHead: queuedHead, headSha: child, reason: 'proof-timeout' }));
        // The inner read returns only now, after the full run started: it must not commit health.
        release();
        await waitFor(() => s.rows().some((row) => row.event === 'main-equal-tree-credit-declined' && row.headSha === child), 2000, 10);
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: child, reason: 'retarget-proof-not-owned' }));
        expect(s.rows().filter((row) => row.event === 'main-equal-tree-credit')).toEqual([]);
        expect(s.svc.mainHealth().lastGreenHead).toBe(parent);
        expect(s.spawned).toHaveLength(1);
      } finally { release(); s.svc.shutdown(); }
    });

    it('holds the start slot through the proof and refuses credit when the entry is replaced during an inner read', async () => {
      let release!: () => void;
      const hold = new Promise<void>((resolve) => { release = resolve; });
      const s = await retargetAtStart({ holdAuditInputs: hold, noSettle: true });
      try {
        await waitFor(() => s.proving(), 2000, 10);
        // A second pump during the proof starts nothing: the start slot is still held.
        expect(s.internals.starting).not.toBeNull();
        s.internals.pump();
        await s.flush();
        expect(s.spawned).toHaveLength(0);
        // Keep replacement work pending so only the original proof could touch health.
        s.setHolders([9001]);
        const [entry] = s.internals.queue;
        s.internals.queue.splice(0, 1, { ...entry, id: 'replacement' });
        release();
        await s.svc.settle();
        await s.flush();
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: child, reason: 'retarget-proof-not-owned' }));
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-retarget-credit-missed', oldHead: queuedHead, headSha: child, reason: 'moved-during-proof' }));
        expect(s.rows().filter((row) => row.event === 'main-equal-tree-credit')).toEqual([]);
        expect(s.svc.mainHealth().lastGreenHead).toBe(parent);
        expect(s.spawned).toHaveLength(0);
        expect(s.internals.queue.map((e) => e.id)).toEqual(['replacement']);
      } finally { release(); s.svc.shutdown(); }
    });

    it('runs the full check when the entry is marked an explicit rerun during its own proof', async () => {
      let release!: () => void;
      const hold = new Promise<void>((resolve) => { release = resolve; });
      const s = await retargetAtStart({ holdAuditInputs: hold, noSettle: true });
      try {
        await waitFor(() => s.proving(), 2000, 10);
        // enqueueMain upgrades the same queued object in place while the proof awaits.
        s.internals.enqueueMain(queuedHead, 'rerun');
        release();
        await waitFor(() => s.spawned.length === 1, 2000, 10);
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: child, reason: 'retarget-proof-not-owned' }));
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-retarget-credit-missed', oldHead: queuedHead, headSha: child, reason: 'not-eligible-after-proof' }));
        expect(s.rows().filter((row) => row.event === 'main-retarget-credited')).toEqual([]);
        expect(s.rows().filter((row) => row.event === 'main-equal-tree-credit')).toEqual([]);
        expect(s.spawned.map((run) => run.inputAtSpawn)).toEqual([expect.objectContaining({ kind: 'main', headSha: child, baseSha: child })]);
        expect(s.svc.mainHealth().lastGreenHead).toBe(parent);
      } finally { release(); s.svc.shutdown(); }
    });

    it('does not drop a newly explicit rerun when an existing shared proof of the landing resolves', async () => {
      let resolveShared!: (value: boolean) => void;
      const shared = new Promise<boolean>((resolve) => { resolveShared = resolve; });
      // An observation's credit of the same head is already pending: the retarget proof shares it
      // and never reads its own ownership check.
      const s = await retargetAtStart({ noSettle: true, beforePump: (internals) => internals.equalTreeMainCreditPending.set(child, shared) });
      try {
        await s.flush();
        expect(s.spawned).toHaveLength(0);
        s.internals.enqueueMain(queuedHead, 'rerun');
        s.internals.equalTreeMainCreditedHeads.add(child);
        resolveShared(true);
        await waitFor(() => s.spawned.length === 1, 2000, 10);
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-retarget-credit-missed', oldHead: queuedHead, headSha: child, reason: 'not-eligible-after-proof' }));
        expect(s.rows().filter((row) => row.event === 'main-retarget-credited')).toEqual([]);
        expect(s.spawned.map((run) => run.inputAtSpawn)).toEqual([expect.objectContaining({ kind: 'main', headSha: child, baseSha: child })]);
      } finally { resolveShared(false); s.svc.shutdown(); }
    });

    // Throughput hold 00088ea9: the shared credit was committed by its own caller; this caller's
    // entry, head or lease moved before the shared promise answered true.
    it.each(['head', 'lease'] as const)('drops nothing when a shared prior credit of the landing resolves true after a change of %s', async (change) => {
      let resolveShared!: (value: boolean) => void;
      const shared = new Promise<boolean>((resolve) => { resolveShared = resolve; });
      const newer = sha('6');
      const s = await retargetAtStart({ noSettle: true, beforePump: (internals, svc) => {
        wireLease(svc, 7);
        internals.equalTreeMainCreditPending.set(child, shared);
      } });
      try {
        // The retarget read main, took the shared pending proof and now waits on it.
        await s.flush();
        await s.flush();
        expect(s.spawned).toHaveLength(0);
        expect(s.internals.starting).not.toBeNull();
        const [entry] = s.internals.queue;
        expect(entry.headSha).toBe(queuedHead);
        // Keep follow-up work pending so only this retarget's own decision can touch the queue.
        s.setHolders([9001]);
        if (change === 'head') {
          s.internals.seams.baseHead = async () => newer;
          s.internals.seams.readMainForDispatch = async () => newer;
          s.svc.noteMainHead(newer, false);
        }
        if (change === 'lease') wireLease(s.svc, 8);
        s.internals.equalTreeMainCreditedHeads.add(child);
        resolveShared(true);
        await waitFor(() => s.rows().some((row) => row.event === 'main-retarget-credit-missed'), 2000, 10);
        await s.flush();
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-retarget-credit-missed', oldHead: queuedHead, headSha: child, reason: 'moved-during-proof' }));
        expect(s.rows().filter((row) => row.event === 'main-retarget-credited')).toEqual([]);
        // The same queued object is still there, on its old head: nothing was spliced or retargeted.
        expect(s.internals.queue).toHaveLength(1);
        expect(s.internals.queue[0]).toBe(entry);
        expect(entry.headSha).toBe(queuedHead);
        expect(s.spawned).toHaveLength(0);
      } finally { resolveShared(false); s.svc.shutdown(); }
    });

    it('runs a baseline that comes due during the proof in full, even with an exact local run on record', async () => {
      let release!: () => void;
      const hold = new Promise<void>((resolve) => { release = resolve; });
      const s = await retargetAtStart({ holdAuditInputs: hold, noSettle: true });
      try {
        await waitFor(() => s.proving(), 2000, 10);
        // The baseline was in place at start and is due by the time the proof would commit.
        s.internals.localMainBaselineAt = null;
        release();
        await waitFor(() => s.spawned.length === 1, 2000, 10);
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: child, reason: 'retarget-proof-not-owned' }));
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-retarget-credit-missed', oldHead: queuedHead, headSha: child, reason: 'not-eligible-after-proof' }));
        expect(s.rows().filter((row) => row.event === 'main-equal-tree-credit')).toEqual([]);
        expect(s.spawned.map((run) => run.inputAtSpawn)).toEqual([expect.objectContaining({ kind: 'main', headSha: child, baseSha: child })]);
        expect(s.svc.mainHealth().lastGreenHead).toBe(parent);
      } finally { release(); s.svc.shutdown(); }
    });

    it('still runs the full main check on the landing when the proof fails', async () => {
      const s = await retargetAtStart({ withRun: false });
      try {
        await waitFor(() => s.spawned.length === 1, 2000, 10);
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: child, reason: 'signed-import-proof-missing' }));
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-retarget-credit-missed', oldHead: queuedHead, headSha: child, reason: 'proof-declined' }));
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-replaced', oldHead: queuedHead, newHead: child, why: 'protected-read-at-start' }));
      } finally { s.svc.shutdown(); }
    });

    it('never credits an explicit rerun, even with an exact proof on record', async () => {
      const s = await retargetAtStart({ why: 'rerun' });
      try {
        await waitFor(() => s.spawned.length === 1, 2000, 10);
        expect(s.rows().filter((row) => String(row.event).startsWith('main-retarget-credit'))).toEqual([]);
        expect(s.rows().filter((row) => row.event === 'main-equal-tree-credit' && row.headSha === child)).toEqual([]);
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-replaced', oldHead: queuedHead, newHead: child, why: 'protected-read-at-start' }));
      } finally { s.svc.shutdown(); }
    });

    it('starts nothing on the landing when main moves during the proof, and runs the newer head', async () => {
      const newer = sha('6');
      const s = await retargetAtStart({ duringAuditInputs: (svc) => svc.noteMainHead(newer, false) });
      try {
        await waitFor(() => s.spawned.length === 1, 2000, 10);
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-retarget-credit-missed', oldHead: queuedHead, headSha: child, reason: 'moved-during-proof' }));
        expect(s.rows().filter((row) => row.event === 'main-replaced' && row.newHead === child)).toEqual([]);
        expect(s.rows()).toContainEqual(expect.objectContaining({ event: 'main-replaced', oldHead: queuedHead, newHead: newer, why: 'protected-read-at-start' }));
        expect(s.svc.mainHealth().lastGreenHead).toBe(parent);
      } finally { s.svc.shutdown(); }
    });
  });

  it('does not credit main from a short run (tests and documents only), though the same record without it is credited', async () => {
    const control = await observe({});
    try {
      expect(control.svc.mainHealth().lastGreenHead).toBe(landed.mergeCommit);
      expect(control.landingRuns).toHaveLength(0);
    } finally { control.svc.shutdown(); }
    const s = await observe({ retained: beforeLanding({ shortRun: { files: { unit: 3, integration: 1, e2e: 1 } } }) });
    try {
      // main runs its own full verify of the landing instead of taking the short pass as proof.
      expect(s.landingRuns).toHaveLength(1);
      expect(s.svc.mainHealth().lastGreenHead).toBe(landed.parents[0]);
      expect(fs.readFileSync(s.svc.auditPath, 'utf8')).toContain('"reason":"record-short-run"');
    } finally { s.svc.shutdown(); }
  });

  it('does not treat a stopped 715-test local run with missing gating lanes as proof', async () => {
    const partial = beforeLanding({
      machineId: 'm1',
      lanes: [{ name: 'unit', gating: true, files: 2300, tests: 715, passed: 715, failed: 0, skipped: 0, todo: 0, seconds: 100 }],
    });
    const s = await observe({ retained: partial, withProof: false, source: 'run' });
    try {
      expect(s.landingRuns).toHaveLength(1);
      expect(s.svc.mainHealth().lastGreenHead).toBe(landed.parents[0]);
      expect(fs.readFileSync(s.svc.auditPath, 'utf8')).toContain('"reason":"record-gating-lanes-incomplete"');
    } finally { s.svc.shutdown(); }
  });

  it.each([
    ['from another machine', { machineId: 'm2' }],
    ['older than the independent baseline window', { finishedAt: '2026-10-20T11:50:00.000Z' }],
    ['with a future completion time', { finishedAt: '2026-10-22T11:50:00.000Z' }],
  ])('keeps the full main check for local-run evidence %s', async (_reason, over) => {
    const s = await observe({
      source: 'run', withProof: false,
      retained: beforeLanding({ machineId: 'm1', ...over }),
    });
    try {
      expect(s.landingRuns).toHaveLength(1);
      expect(s.svc.mainHealth().lastGreenHead).toBe(landed.parents[0]);
    } finally { s.svc.shutdown(); }
  });

  it.each(['rejects', 'lease changes during the pending write', 'local run expires during the pending write'] as const)('keeps the full check when the health write %s', async (mode) => {
    const parent = 'ccbe7dbc541b72a3d1c46ec55c7afc4acfa2a45c';
    const priorGreen = '9422fb051dea52b34d60809da9da5493a3cfbc71';
    const child = 'fe3bf8988bc5ae8df6e3941b47ba5b8a20d00c5f';
    const prHead = '46374998c5bb7d5404579b1c8308e664a50efae5';
    const tree = '69644ae9806e1201a00a239e3f6335f8f17c14bf';
    const s = setup({ watermark: { lastGreenHead: priorGreen }, views: { 4560: view({ baseRefOid: parent, headRefOid: prHead }) } });
    const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    seams.commitInfo = async (candidate) => candidate === child ? {
      subject: 'PR #4560 squash', parents: [parent], tree, files: [],
    } : candidate === parent ? {
      subject: 'parent main verify', parents: [priorGreen], tree: sha('f'), files: [],
    } : null;
    seams.squashLanding = async (candidate) => candidate === child ? { pr: 4560, headSha: prHead } : null;
    seams.squashAuditInputsUnchanged = async (base, candidate) => base === parent && candidate === child;
    seams.baseHead = async () => child;
    const localRunExpires = mode === 'local run expires during the pending write';
    seed(s.svc, beforeLanding({ pr: 4560, headSha: prHead, baseSha: parent, mergeTree: tree,
      ...(localRunExpires ? { machineId: 'm1', startedAt: '2026-10-21T11:00:00.000Z', finishedAt: '2026-10-21T11:50:00.000Z' } : {}) }), !localRunExpires,
    localRunExpires ? 'run' : 'peer');
    const health = (s.svc as unknown as { health: { onVerify: (...args: never[]) => Promise<unknown> } }).health;
    const originalOnVerify = health.onVerify.bind(health);
    let releaseChildWrite!: () => void;
    let childWriteEntered!: () => void;
    const childWriteGate = new Promise<void>((resolve) => { releaseChildWrite = resolve; });
    const childWriteStarted = new Promise<void>((resolve) => { childWriteEntered = resolve; });
    const onVerify = vi.spyOn(health, 'onVerify').mockImplementation(async (...args) => {
      if (args[0] === child) {
        if (mode === 'rejects') throw new Error('simulated health write failure');
        childWriteEntered();
        await childWriteGate;
      }
      return originalOnVerify(...args);
    });

    try {
      await s.svc.boot();
      s.svc.noteMainHead(parent);
      await s.svc.settle();
      s.svc.noteMainHead(child);
      s.advance(2 * 60_000);
      s.svc.noteMainHead(child);
      await s.svc.settle();
      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: parent, baseSha: parent, lanes: fixture.records[1].lanes })));
      if (mode === 'lease changes during the pending write') {
        await childWriteStarted;
        s.svc.onLeaseAcquired({ foreignHolder: false, epoch: 2 });
        releaseChildWrite();
      } else if (localRunExpires) {
        await childWriteStarted;
        s.advance(24 * 60 * 60_000);
        releaseChildWrite();
      }
      await s.svc.settle();
      await s.flush();

      expect(s.spawned).toHaveLength(2);
      expect(s.spawned[1].inputAtSpawn).toMatchObject({ kind: 'main', headSha: child });
      expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: parent, localBaseline: { due: true, credits: 0 } });
      const creditState = s.svc as unknown as { equalTreeMainCredits: number; equalTreeMainCreditedHeads: Set<string> };
      expect(creditState.equalTreeMainCredits).toBe(0);
      expect(creditState.equalTreeMainCreditedHeads.has(child)).toBe(false);
      const info = { subject: 'PR #4560 squash', parents: [parent], tree, files: [] } as never;
      expect(await (s.svc as unknown as { maybeCreditEqualTreeMain: (head: string, commit: never) => Promise<boolean> })
        .maybeCreditEqualTreeMain(child, info)).toBe(false);
      expect(s.svc.snapshot().queue.some((entry) => entry.kind === 'main' && entry.headSha === child)
        || s.spawned.some((run) => run.inputAtSpawn?.headSha === child)).toBe(true);
      expect(fs.readFileSync(s.svc.auditPath, 'utf8')).not.toContain('"event":"main-equal-tree-credit","headSha":"fe3bf898');
    } finally { onVerify.mockRestore(); s.svc.shutdown(); }
  });

  it('credits a queued squash after its full local parent verify turns green and drops that full run', async () => {
    const parent = sha('8');
    const priorGreen = sha('7');
    const head = landed.mergeCommit;
    const s = setup({ watermark: { lastGreenHead: priorGreen }, views: { 1: view({ baseRefOid: head }) } });
    const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    seams.commitInfo = async (candidate) => candidate === head ? {
      subject: 'A title without any PR number', parents: [parent], tree: landed.tree, files: [],
    } : candidate === parent ? {
      subject: 'parent main verify', parents: [priorGreen], tree: sha('f'), files: [],
    } : null;
    seams.squashLanding = async (candidate) => candidate === head
      ? { pr: landed.pr, headSha: landed.parents[1] } : null;
    seams.squashAuditInputsUnchanged = async (base, candidate) => base === parent && candidate === head;
    seams.baseHead = async () => head;
    seed(s.svc, beforeLanding({ pr: landed.pr, baseSha: parent, headSha: landed.parents[1], mergeTree: landed.tree }), true);

    try {
      await s.svc.boot();
      s.svc.noteMainHead(priorGreen);
      await s.svc.settle();
      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: priorGreen, baseSha: priorGreen, lanes: fixture.records[1].lanes })));
      await s.svc.settle();

      s.svc.noteMainHead(parent);
      s.advance(10 * 60_000);
      s.svc.noteMainHead(parent);
      await s.svc.settle();
      expect(s.spawned).toHaveLength(2);
      expect(JSON.parse(fs.readFileSync(s.spawned[1].args[s.spawned[1].args.indexOf('--input') + 1], 'utf8')))
        .toMatchObject({ kind: 'main', headSha: parent });

      s.svc.noteMainHead(head);
      s.advance(10 * 60_000);
      s.svc.noteMainHead(head);
      await s.svc.settle();
      expect(s.svc.snapshot().queue.filter((entry) => entry.kind === 'main').map((entry) => entry.headSha)).toEqual([head]);

      await s.finish(1, ok(record({ kind: 'main', pr: 0, headSha: parent, baseSha: parent, lanes: fixture.records[1].lanes })));
      await s.svc.settle();
      expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: head });
      expect(s.svc.snapshot().queue.filter((entry) => entry.kind === 'main')).toEqual([]);
      expect(s.spawned).toHaveLength(2);
      const audits = fs.readFileSync(s.svc.auditPath, 'utf8');
      expect(audits).toContain('"event":"main-equal-tree-credit"');
      expect(audits).toContain('"event":"main-equal-tree-queued-verify-dropped"');
    } finally { s.svc.shutdown(); }
  });

  // A parent's retry refuses the child that landed during the parent run only
  // where it refuses the parent itself as a baseline (a repeat, or a retry with unknown history).
  describe('a retried parent main and the child that landed during its run', () => {
    const parent = sha('8');
    const priorGreen = sha('7');
    const head = landed.mergeCommit;
    const file = 'tests/e2e/parent-retry.test.ts';
    const retry = [{ file, lane: 'e2e', firstMessage: 'failed once', namedRetry: true as const,
      failedTests: ['unstable assertion'], failedTestsTotal: 1, soloPassedByName: ['unstable assertion'], testSetHash: 'a'.repeat(64) }];

    /** Runs the parent's main verify to a retried green while `head` (its squash child) is already main. */
    async function parentRetriedGreen(opts: { cleanMainFirst: boolean; repeat?: boolean; childTree?: string;
      mustRun?: 'before the parent turns green' | 'while the child proof awaits' }) {
      const s = setup({ watermark: { lastGreenHead: priorGreen }, views: { 1: view({ baseRefOid: head }) } });
      const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
      seams.commitInfo = async (candidate) => candidate === head ? {
        subject: 'A title without any PR number', parents: [parent], tree: landed.tree, files: [],
      } : candidate === parent ? {
        subject: 'parent main verify', parents: [priorGreen], tree: sha('f'), files: [],
      } : null;
      seams.squashLanding = async (candidate) => candidate === head ? { pr: landed.pr, headSha: landed.parents[1] } : null;
      seams.squashAuditInputsUnchanged = async (base, candidate) => base === parent && candidate === head;
      seams.baseHead = async () => head;
      seed(s.svc, beforeLanding({ pr: landed.pr, baseSha: parent, headSha: landed.parents[1], mergeTree: opts.childTree ?? landed.tree }), true);
      await s.svc.boot();
      if (opts.cleanMainFirst) {
        // A clean, complete, current local main makes retry history known in this process.
        s.svc.noteMainHead(priorGreen);
        await s.svc.settle();
        await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: priorGreen, baseSha: priorGreen, lanes: fixture.records[1].lanes })));
        await s.svc.settle();
        expect((s.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(true);
      }
      if (opts.repeat) {
        (s.svc as unknown as { equalTreeRepeatRetryFiles: Map<string, number> }).equalTreeRepeatRetryFiles.set(file, independentSince);
      }
      const parentRun = s.spawned.length;
      s.svc.noteMainHead(parent);
      s.advance(10 * 60_000);
      s.svc.noteMainHead(parent);
      await s.svc.settle();
      expect(s.spawned).toHaveLength(parentRun + 1);
      expect(s.spawned[parentRun].inputAtSpawn).toMatchObject({ kind: 'main', headSha: parent });
      s.svc.noteMainHead(head);
      s.advance(10 * 60_000);
      s.svc.noteMainHead(head);
      await s.svc.settle();
      expect(s.svc.snapshot().queue.filter((entry) => entry.kind === 'main').map((entry) => entry.headSha)).toEqual([head]);
      // A shared failure asks for a deliberate full check of the observed head (the child): must-run.
      const askFullCheck = (): void => (s.svc as unknown as {
        onSharedFailure(shared: { kind: 'shared' | 'stale-head'; file: string; prs: number[] }): void;
      }).onSharedFailure({ kind: 'shared', file: 'tests/unit/example.test.ts', prs: [11, 12] });
      if (opts.mustRun === 'before the parent turns green') askFullCheck();
      if (opts.mustRun === 'while the child proof awaits') {
        // The child's proof awaits this read after the parent is green; the request arrives inside it.
        const unchanged = seams.squashAuditInputsUnchanged!;
        let asked = false;
        seams.squashAuditInputsUnchanged = async (base, candidate) => {
          if (!asked && base === parent && candidate === head) { asked = true; askFullCheck(); }
          return unchanged(base, candidate);
        };
      }
      await s.finish(parentRun, ok(record({ kind: 'main', pr: 0, headSha: parent, baseSha: parent,
        finishedAt: new Date(independentSince + 19 * 60_000).toISOString(), lanes: fixture.records[1].lanes, flakyRetried: retry })));
      await s.svc.settle();
      await s.flush();
      const rows = fs.readFileSync(s.svc.auditPath, 'utf8').split('\n').filter(Boolean)
        .map((line) => JSON.parse(line) as Record<string, unknown>);
      const declines = rows.filter((entry) => entry.event === 'main-equal-tree-credit-declined' && entry.parentHead === parent);
      const credited = rows.some((entry) => entry.event === 'main-equal-tree-credit' && entry.headSha === head);
      return { s, rows, declines, credited, runsBeforeChild: parentRun + 1 };
    }

    it('credits the proven child when the parent retry is a first one and retry history is known', async () => {
      const { s, rows, declines, credited, runsBeforeChild } = await parentRetriedGreen({ cleanMainFirst: true });
      try {
        expect(declines).toEqual([]);
        expect(credited).toBe(true);
        expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: head, localBaseline: { due: false } });
        expect(s.svc.snapshot().queue.filter((entry) => entry.kind === 'main')).toEqual([]);
        expect(s.spawned).toHaveLength(runsBeforeChild);
        expect(rows).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-queued-verify-dropped', headSha: head }));
        // The parent's retried file stays in the repeat set, so the next retry of it is a repeat.
        expect((s.svc as unknown as { equalTreeRepeatRetryFiles: Map<string, number> }).equalTreeRepeatRetryFiles.has(file)).toBe(true);
      } finally { s.svc.shutdown(); }
    });

    // The credit sweep removes the child's queued full check. A must-run entry (here a shared-failure
    // check) is kept and runs, whether it was asked for before the parent turned green or during the proof.
    it.each(['before the parent turns green', 'while the child proof awaits'] as const)(
      'keeps and runs a must-run full check of the child asked for %s, after a known first parent retry', async (mustRun) => {
        const { s, rows, declines, credited, runsBeforeChild } = await parentRetriedGreen({ cleanMainFirst: true, mustRun });
        try {
          expect(rows).toContainEqual(expect.objectContaining({ event: 'main-shared-failure', headSha: head }));
          // The credit itself stands: the landing is green on its exact proof.
          expect(declines).toEqual([]);
          expect(credited).toBe(true);
          expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: head });
          // The deliberate full check was not removed, and it started on the child.
          expect(rows).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-queued-verify-kept',
            headSha: head, parentHead: parent, reason: 'must-run' }));
          expect(rows).not.toContainEqual(expect.objectContaining({ event: 'main-equal-tree-queued-verify-dropped', headSha: head }));
          expect(s.spawned).toHaveLength(runsBeforeChild + 1);
          expect(s.spawned[runsBeforeChild].inputAtSpawn).toMatchObject({ kind: 'main', headSha: head });
          expect(s.svc.snapshot().queue.filter((entry) => entry.kind === 'main')).toEqual([]);
        } finally { s.svc.shutdown(); }
      },
    );

    it('accepts a signed child after a first observed parent retry with partial history', async () => {
      const { s, declines, credited, runsBeforeChild } = await parentRetriedGreen({ cleanMainFirst: false });
      try {
        expect(declines).toEqual([]);
        expect(credited).toBe(true);
        expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: head, localBaseline: { due: false, credits: 1 } });
        expect(s.spawned).toHaveLength(runsBeforeChild);
      } finally { s.svc.shutdown(); }
    });

    it.each([true, false])('refuses a known repeat even with partial history (clean baseline %s)', async cleanMainFirst => {
      const { s, declines, credited, runsBeforeChild } = await parentRetriedGreen({ cleanMainFirst, repeat: true });
      try {
        expect(declines).toContainEqual(expect.objectContaining({ headSha: head, reason: 'parent-repeat-retry',
          comparison: expect.objectContaining({ retriedFiles: [file], repeatedFiles: [{ file, firstSeenAt: independentSince }], retryHistoryKnown: cleanMainFirst }) }));
        expect(credited).toBe(false);
        expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: parent, localBaseline: { completedAt: null, due: true } });
        expect(s.spawned).toHaveLength(runsBeforeChild + 1);
        expect(s.spawned[runsBeforeChild].inputAtSpawn).toMatchObject({ kind: 'main', headSha: head });
        expect((s.svc as unknown as { independentBaselineMissingDiagnostic: () => Record<string, unknown> })
          .independentBaselineMissingDiagnostic()).toMatchObject({ clearedBy: { cause: 'repeat-retry' }, retryHistoryKnown: cleanMainFirst });
      } finally { s.svc.shutdown(); }
    });

    it('still refuses a child whose own proof fails, even after a known first parent retry', async () => {
      const { s, rows, declines, credited, runsBeforeChild } = await parentRetriedGreen({ cleanMainFirst: true, childTree: sha('e') });
      try {
        // The parent line lets the attempt through; the child's own record gate refuses it.
        expect(declines).toEqual([]);
        expect(rows).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: head,
          reason: 'record-tree-mismatch', comparison: expect.objectContaining({ field: 'mergeTree', actual: sha('e'), expected: landed.tree }) }));
        expect(credited).toBe(false);
        expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: parent });
        expect(s.spawned).toHaveLength(runsBeforeChild + 1);
        expect(s.spawned[runsBeforeChild].inputAtSpawn).toMatchObject({ kind: 'main', headSha: head });
      } finally { s.svc.shutdown(); }
    });
  });

  it('names what cleared the baseline when it declines a credit as independent-baseline-missing', async () => {
    const s = await observe({ initialBaseline: false });
    const internals = s.svc as unknown as {
      maybeCreditEqualTreeMain: (head: string, info: { subject: string; parents: string[]; tree: string; files: string[] }) => Promise<boolean>;
    };
    try {
      expect(await internals.maybeCreditEqualTreeMain(landed.mergeCommit, {
        subject: `Merge pull request #${landed.pr} from EchoOfDawn/fixture`, parents: landed.parents, tree: landed.tree, files: [],
      })).toBe(false);
      const decline = fs.readFileSync(s.svc.auditPath, 'utf8').split('\n').filter(Boolean)
        .map((line) => JSON.parse(line) as Record<string, unknown>)
        .find((entry) => entry.event === 'main-equal-tree-credit-declined'
          && entry.headSha === landed.mergeCommit && entry.reason === 'independent-baseline-missing');
      expect(decline).toMatchObject({ comparison: { field: 'independentBaseline', diagnostic: {
        clearedBy: { cause: expect.stringMatching(/^(service-boot|lease-acquired)$/), at: expect.any(String) },
        startupReceiptRefused: null, lastGreenLocalMainRefusedAsBaseline: null,
        retryHistoryKnown: false, retryHistoryFiles: 0, anchorFullEvidence: false, leaseHeld: true,
      } } });
    } finally { s.svc.shutdown(); }
  });

  it('refuses a stacked credit when the actual landing tree differs and queues current main immediately', async () => {
    const parent = sha('8');
    const priorGreen = sha('7');
    const testedBase = sha('6');
    const head = landed.mergeCommit;
    const testedBaseTree = sha('f');
    const actualLandingTree = sha('c');
    const s = setup({ watermark: { lastGreenHead: priorGreen }, views: { 1: view({ baseRefOid: head }) } });
    const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    seams.commitInfo = async (candidate) => candidate === head ? {
      subject: 'stacked second PR landing', parents: [parent], tree: actualLandingTree, files: [],
    } : candidate === parent ? {
      subject: 'first stacked PR squash', parents: [priorGreen], tree: testedBaseTree, files: [],
    } : candidate === testedBase ? {
      subject: 'second PR tested base', parents: [priorGreen], tree: testedBaseTree, files: [],
    } : null;
    seams.squashLanding = async (candidate) => candidate === head
      ? { pr: landed.pr, headSha: landed.parents[1] } : null;
    seams.squashAuditInputsUnchanged = async (base, candidate) => base === parent && candidate === head;
    seams.baseHead = async () => head;
    seed(s.svc, beforeLanding({ pr: landed.pr, baseSha: testedBase, headSha: landed.parents[1], mergeTree: landed.tree }), true);
    const internals = s.svc as unknown as {
      stackedCandidatesByLandingKey: Map<string, {
        pr: number; headSha: string; recordBaseSha: string; testedTree: string; testedBaseTree: string;
        expectedBaseSha: string; expectedBaseTree: string; potentialMergeCommitSha: string;
        preparedAt: number; generation: number;
      }>;
      mainCreditGeneration: number;
    };

    try {
      await s.svc.boot();
      s.svc.noteMainHead(priorGreen);
      await s.svc.settle();
      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: priorGreen, baseSha: priorGreen, lanes: fixture.records[1].lanes })));
      await s.svc.settle();

      s.svc.noteMainHead(parent);
      s.advance(10 * 60_000);
      s.svc.noteMainHead(parent);
      await s.svc.settle();
      expect(s.spawned).toHaveLength(2);
      s.svc.noteMainHead(head);
      s.advance(10 * 60_000);
      s.svc.noteMainHead(head);
      await s.svc.settle();
      internals.stackedCandidatesByLandingKey.set(`${landed.pr}:${landed.parents[1]}`, {
        pr: landed.pr, headSha: landed.parents[1], recordBaseSha: testedBase,
        testedTree: landed.tree, testedBaseTree, expectedBaseSha: parent,
        expectedBaseTree: testedBaseTree, potentialMergeCommitSha: head,
        preparedAt: Date.parse('2026-10-21T12:20:00.000Z'), generation: internals.mainCreditGeneration,
      });

      await s.finish(1, ok(record({ kind: 'main', pr: 0, headSha: parent, baseSha: parent, lanes: fixture.records[1].lanes })));
      await s.svc.settle();
      const audit = fs.readFileSync(s.svc.auditPath, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as Record<string, unknown>);
      const rows = audit.filter((line) => line.event === 'main-equal-tree-credit-declined');
      expect(rows).toContainEqual(expect.objectContaining({ headSha: head, pr: landed.pr, reason: 'stacked-landing-tree-differs' }));
      const mismatchRow = rows.find((line) => line.headSha === head && line.reason === 'stacked-landing-tree-differs');
      expect(JSON.stringify(mismatchRow)).toContain(landed.tree);
      expect(JSON.stringify(mismatchRow)).toContain(actualLandingTree);
      expect(audit.some((line) => line.event === 'main-equal-tree-credit' && line.headSha === head)).toBe(false);
      expect(internals.stackedCandidatesByLandingKey.has(`${landed.pr}:${landed.parents[1]}`)).toBe(false);
      expect(s.svc.snapshot().queue.some((entry) => entry.kind === 'main' && entry.headSha === head)
        || s.spawned.some((run) => run.inputAtSpawn?.kind === 'main' && run.inputAtSpawn.headSha === head)).toBe(true);
    } finally { s.svc.shutdown(); }
  });

  it('credits a prepared stacked landing when the actual base tree and landing tree match the proof', async () => {
    const testedBase = sha('e');
    const baseTree = sha('f');
    const retained = beforeLanding({ pr: landed.pr, headSha: landed.parents[1], baseSha: testedBase, mergeTree: landed.tree });
    const s = await observe({ retained, stackedCandidateRecordBaseSha: testedBase, stackedCandidateBaseTree: baseTree });
    try {
      expect(s.landingRuns).toHaveLength(0);
      expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: landed.mergeCommit,
        localBaseline: { completedAt: independentSince, due: false, credits: 1 } });
      const rows = fs.readFileSync(s.svc.auditPath, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as Record<string, unknown>);
      expect(rows).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit', headSha: landed.mergeCommit, pr: landed.pr }));
      expect(rows.some((line) => line.event === 'main-equal-tree-credit-declined' && line.headSha === landed.mergeCommit)).toBe(false);
    } finally { s.svc.shutdown(); }
  });

  it('refuses a proven stacked credit if last green changes from the actual landing parent before health commit', async () => {
    const testedBase = sha('e');
    const baseTree = sha('f');
    const changedGreen = sha('9');
    const retained = beforeLanding({ pr: landed.pr, headSha: landed.parents[1], baseSha: testedBase, mergeTree: landed.tree });
    const s = await observe({
      retained, squash: true, stackedCandidateRecordBaseSha: testedBase, stackedCandidateBaseTree: baseTree,
      auditInputCheck: async () => true,
      duringAuditInputs: async (svc) => {
        await (svc as unknown as { health: { onVerify(head: string, outcome: 'success'): Promise<unknown> } })
          .health.onVerify(changedGreen, 'success');
      },
    });
    try {
      expect(s.landingRuns).toHaveLength(1);
      expect(s.svc.mainHealth().lastGreenHead).toBe(changedGreen);
      expect(s.svc.mainHealth().lastGreenHead).not.toBe(landed.mergeCommit);
      expect(s.svc.mainHealth().localBaseline).toMatchObject({ credits: 0 });
      const internals = s.svc as unknown as { equalTreeMainCredits: number };
      expect(internals.equalTreeMainCredits).toBe(0);
      const rows = fs.readFileSync(s.svc.auditPath, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as Record<string, unknown>);
      expect(rows).toContainEqual(expect.objectContaining({ event: 'main-equal-tree-credit-declined', headSha: landed.mergeCommit,
        pr: landed.pr, reason: 'health-write-guard-rejected' }));
      expect(rows.some((line) => line.event === 'main-equal-tree-credit' && line.headSha === landed.mergeCommit)).toBe(false);
      expect(s.svc.snapshot().queue.some((entry) => entry.kind === 'main' && entry.headSha === landed.mergeCommit)
        || s.spawned.some((run) => run.inputAtSpawn?.kind === 'main' && run.inputAtSpawn.headSha === landed.mergeCommit)).toBe(true);
    } finally { s.svc.shutdown(); }
  });

  it.each([true, false])('uses the audit seam and credits the real #4401 squash only when the signed tree matches (%s)', async (matches) => {
    // Public #4401 squash commit, exact first parent and source PR head.
    // The Git tree objects were read from the two commits and the API responses are replayed locally.
    const landing = {
      pr: 4401,
      mergeCommit: 'd68d1ae15a7114e456869747b1a021e04768bb74',
      parents: ['ad77c117b73712fd0cd87347182dc166b387d4bd', '6f66eb0b4dd6fd82c61dcfe1989a5340f68137ab'],
      tree: '8776d0d9e491dc9b87b22c480746970f268999be',
    };
    const [base, source] = landing.parents;
    const baseTree = '0df2d21bf5bc91303030c6164c64b09050c5674d';
    const auditObjects = {
      'docs/audits': 'fc514183e8760310c7c789999d8c2e3c53ce9197',
      'docs/STANDARDS-REGISTRY.md': '8ecf62421b2aa72a788e5c68930f31452a2c88a7',
      'scripts/write-audit-convergence.mjs': 'ae75497fbbad2277eefcfd8da1228ddf47499738',
      'scripts/audit-secret-patterns.mjs': '4fcab2d4bde1417a0c9a04a88c0478e603bd05b3',
      'scripts/standards-registry-article-core.mjs': '358ade771596eac5ad3b468d3eb79dff80f96524',
      'tests/unit/audit-convergence-reports.test.ts': 'e17e2e2e8cfbf9ea11f2be75f1ce29e0e9870ebc',
    };
    const entries = Object.entries(auditObjects).map(([path, sha]) => ({
      path, sha, mode: path === 'docs/audits' ? '040000' : '100644',
    }));
    const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-squash-gh-'));
    dirs.push(bin);
    const calls = path.join(bin, 'calls');
    writeStandInScript(path.join(bin, 'gh'), `#!/bin/sh
printf '%s\\n' "$2" >> ${JSON.stringify(calls)}
case "$2" in
  */git/commits/${base}) echo '${JSON.stringify({ sha: base, tree: baseTree })}' ;;
  */git/commits/${landing.mergeCommit}) echo '${JSON.stringify({ sha: landing.mergeCommit, tree: landing.tree })}' ;;
  */git/trees/${baseTree}?recursive=1) echo '${JSON.stringify({ sha: baseTree, truncated: false, entries })}' ;;
  */git/trees/${landing.tree}?recursive=1) echo '${JSON.stringify({ sha: landing.tree, truncated: false, entries })}' ;;
  *) exit 1 ;;
esac
`);
    const github = buildDefaultServiceSeams({
      repo: REPO,
      resolveGitHubEnv: () => ({ ...process.env, PATH: `${bin}:${process.env.PATH}` }),
    });
    const s = await observe({
      landing, squash: true, auditInputCheck: github.squashAuditInputsUnchanged,
      retained: beforeLanding({ pr: landing.pr, baseSha: base, headSha: source,
        mergeTree: matches ? landing.tree : baseTree }),
    });
    try {
      expect(s.svc.mainHealth().lastGreenHead).toBe(matches ? landing.mergeCommit : base);
      expect(s.landingRuns).toHaveLength(matches ? 0 : 1);
      if (matches) {
        expect(fs.readFileSync(calls, 'utf8').trim().split('\n').sort()).toEqual([
          `repos/${REPO}/git/commits/${base}`, `repos/${REPO}/git/commits/${landing.mergeCommit}`,
          `repos/${REPO}/git/trees/${baseTree}?recursive=1`, `repos/${REPO}/git/trees/${landing.tree}?recursive=1`,
        ].sort());
      } else {
        const args = s.landingRuns[0].args;
        const input = JSON.parse(fs.readFileSync(args[args.indexOf('--input') + 1], 'utf8'));
        expect(input).toMatchObject({ kind: 'main', headSha: landing.mergeCommit });
      }
    } finally { s.svc.shutdown(); }
  });

  it.each([
    ['unconfirmed squash linkage', { squash: true, linked: false }],
    ['a same-tree squash with changed or unproved audit inputs', { squash: true, unchangedAuditInputs: false }],
    ['the sixth otherwise eligible landing', { squash: true, credits: 5 }],
    ['a boot without an independent baseline', { squash: true, initialBaseline: false }],
    ['an independent baseline at least 24 hours old', { squash: true, advanceMs: 24 * 60 * 60_000 }],
    ['a signed record for a different tree', { retained: beforeLanding({ mergeTree: sha('e') }) }],
    ['the same tree tested before the landed first parent', { retained: beforeLanding({ baseSha: fixture.records[0].baseSha }) }],
    ['a merge without an authenticated PR association', { linked: false }],
    ['a correctly bound signed record from an old policy', { retained: beforeLanding({ policyHash: '0'.repeat(64) }) }],
    ['a correctly bound signed record from another Node version', { retained: beforeLanding({ nodeVersion: 'v22' }) }],
    ['a legacy attempt without a durable signed proof', { withProof: false }],
    ['a run without all three gating suites', { retained: beforeLanding({ lanes: fixture.records[1].lanes.slice(0, 2) }) }],
  ] as const)('schedules a full run for %s', async (_case, variation) => {
    const s = await observe(variation);
    try {
      expect(s.svc.mainHealth().lastGreenHead).toBe(landed.parents[0]);
      expect(s.landingRuns).toHaveLength(1);
      const args = s.landingRuns[0].args;
      const input = JSON.parse(fs.readFileSync(args[args.indexOf('--input') + 1], 'utf8'));
      expect(input).toMatchObject({ kind: 'main', headSha: landed.mergeCommit });
    } finally {
      s.svc.shutdown();
    }
  });

  it.each([
    ['missing passed count', { passed: undefined }],
    ['nonnumeric skipped count', { skipped: '33' }],
    ['negative todo count', { todo: -1 }],
    ['unaccounted tests', { tests: fixture.records[1].lanes[0].tests + 1 }],
  ] as const)('runs main for signed squash evidence with %s', async (_case, counts) => {
    const lanes = [...fixture.records[1].lanes];
    // Retained JSON can omit counts or carry the wrong type despite the static type.
    lanes[0] = { ...lanes[0], ...counts } as LocalVerifyRecord['lanes'][number];
    const s = await observe({ squash: true, retained: beforeLanding({ lanes }) });
    try {
      expect(s.svc.mainHealth().lastGreenHead).toBe(landed.parents[0]);
      expect(s.landingRuns).toHaveLength(1);
    } finally {
      s.svc.shutdown();
    }
  });

  it('uses the final credit once for repeated observations of the same squash', async () => {
    const s = await observe({ squash: true, credits: 4 });
    try {
      s.svc.noteMainHead(landed.mergeCommit);
      await s.svc.settle();
      expect(s.svc.mainHealth().localBaseline).toEqual({ completedAt: independentSince, due: true, credits: 5 });
      expect(s.spawned).toHaveLength(1); // the original baseline only
    } finally { s.svc.shutdown(); }
  });

  it('queues the idle daily baseline once and gives it the next slot ahead of waiting PRs', async () => {
    const s = await observe({ squash: true, credits: 4 });
    try {
      expect(s.landingRuns).toHaveLength(0);
      s.setHolders([6000]);
      expect((await s.svc.request(1)).ok).toBe(true);
      s.advance(24 * 60 * 60_000);
      s.svc.noteMainHead(landed.mergeCommit);
      s.svc.noteMainHead(landed.mergeCommit);
      await s.svc.settle();
      expect(s.svc.snapshot().queue.filter((entry) => entry.kind === 'main')).toHaveLength(1);
      expect(s.svc.mainHealth().localBaseline).toEqual({ completedAt: independentSince, due: true, credits: 5 });
      s.setHolders([]);
      await s.svc.tick();
      await s.svc.settle();
      expect(s.spawned).toHaveLength(2);
      const args = s.spawned[1].args;
      expect(JSON.parse(fs.readFileSync(args[args.indexOf('--input') + 1], 'utf8')))
        .toMatchObject({ kind: 'main', headSha: landed.mergeCommit });
    } finally { s.svc.shutdown(); }
  });

  it('gives an unchanged green boot head a local baseline slot despite ready PR work', async () => {
    const head = landed.parents[0];
    const s = setup({ watermark: { lastGreenHead: head }, views: { 1: view({ baseRefOid: head }) } });
    try {
      await s.svc.boot();
      s.setHolders([6000]);
      expect((await s.svc.request(1)).ok).toBe(true);
      s.svc.noteMainHead(head);
      s.setHolders([]);
      await s.svc.tick();
      await s.svc.settle();
      const args = s.spawned[0].args;
      expect(JSON.parse(fs.readFileSync(args[args.indexOf('--input') + 1], 'utf8')))
        .toMatchObject({ kind: 'main', headSha: head });
    } finally { s.svc.shutdown(); }
  });

  it.each(['boot with a newer head', 'foreign-holder acquisition'] as const)(
    'gives the required fresh baseline the next slot after %s', async (event) => {
      const green = landed.parents[0];
      const head = landed.mergeCommit;
      const s = setup({
        watermark: { lastGreenHead: green, oldestUnverifiedAt: independentSince },
        views: { 1: view({ baseRefOid: head }) },
      });
      try {
        await s.svc.boot();
        if (event === 'foreign-holder acquisition') {
          s.svc.noteMainHead(green);
          await s.flush();
          await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: green, baseSha: green, lanes: fixture.records[1].lanes })));
          await s.svc.settle();
          s.svc.onLeaseAcquired({ foreignHolder: true, epoch: 2 });
        }
        const started = s.spawned.length;
        s.setHolders([6000]);
        expect((await s.svc.request(1)).ok).toBe(true);
        s.svc.noteMainHead(head);
        await s.svc.settle();
        expect(s.svc.snapshot().queue.map((entry) => entry.kind ?? 'pr')).toEqual(
          expect.arrayContaining(['main', 'pr']),
        );
        s.setHolders([]);
        await s.svc.tick();
        await s.flush();
        expect(s.spawned).toHaveLength(started + 1);
        const args = s.spawned[started].args;
        expect(JSON.parse(fs.readFileSync(args[args.indexOf('--input') + 1], 'utf8'))).toMatchObject({ kind: 'main', headSha: head });
      } finally { s.svc.shutdown(); }
    },
  );

  it.each([1, 2])('gives a waiting PR its turn when main moves %i times during the startup full', async (moves) => {
    const first = landed.parents[0];
    const heads = [sha('6'), sha('7')];
    const s = setup({
      watermark: { lastGreenHead: first },
      views: { 1: view({ baseRefOid: heads[moves - 1] }), 2: view({ headRefOid: sha('8') }) },
    });
    const readInput = (index: number) => {
      const args = s.spawned[index].args;
      return JSON.parse(fs.readFileSync(args[args.indexOf('--input') + 1], 'utf8'));
    };
    try {
      await s.svc.boot();
      s.svc.noteMainHead(first);
      await s.flush();
      expect(readInput(0)).toMatchObject({ kind: 'main', headSha: first });
      expect((await s.svc.request(1)).ok).toBe(true);
      for (const head of heads.slice(0, moves)) {
        s.svc.noteMainHead(head);
        s.advance(10 * 60_000);
        s.svc.noteMainHead(head);
      }
      await s.finish(0, ok(record({
        kind: 'main', pr: 0, headSha: first, baseSha: first, lanes: fixture.records[1].lanes,
      })));
      await s.svc.settle();
      await s.flush();
      expect(readInput(1)).toMatchObject({ pr: 1 });
      expect(s.svc.mainHealth().localBaseline?.due).toBe(true);

      // The next acquisition is independently entitled to one startup-priority attempt.
      expect((await s.svc.request(2)).ok).toBe(true);
      s.svc.onLeaseAcquired({ foreignHolder: false, epoch: 2 });
      s.svc.noteMainHead(heads[moves - 1]);
      await s.finish(1, ok(record({ pr: 1 })));
      await s.svc.settle();
      await s.flush();
      expect(readInput(2)).toMatchObject({ kind: 'main', headSha: heads[moves - 1] });
    } finally { s.svc.shutdown(); }
  });

  it('cannot use a green local run that started before this lease as the new baseline', async () => {
    const s = setup({ watermark: { lastGreenHead: landed.parents[0] } });
    try {
      await s.svc.boot();
      s.svc.noteMainHead(landed.parents[0]);
      expect(s.spawned).toHaveLength(1);
      s.svc.onLeaseAcquired({ foreignHolder: false, epoch: 2 });
      s.svc.noteMainHead(landed.parents[0]);
      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: landed.parents[0], baseSha: landed.parents[0] })));
      await s.svc.settle();
      s.svc.noteMainHead(landed.parents[0]);
      await s.svc.settle();
      expect(s.spawned).toHaveLength(2);
    } finally { s.svc.shutdown(); }
  });

  it('abandons a pending lookup when lease acquisition changes the generation', async () => {
    let changed = false;
    const s = await observe({ squash: true, duringLookup: (svc) => {
      if (changed) return;
      changed = true;
      svc.onLeaseAcquired({ foreignHolder: false, epoch: 2 });
    } });
    try {
      expect(s.svc.mainHealth().lastGreenHead).toBe(landed.parents[0]);
      expect(s.landingRuns).toHaveLength(0);
      expect((s.svc as unknown as { equalTreeRetryHistoryKnown: boolean }).equalTreeRetryHistoryKnown).toBe(false);
      expect((s.svc as unknown as { equalTreeRepeatRetryFiles: Map<string, number> }).equalTreeRepeatRetryFiles.size).toBe(0);
      s.svc.noteMainHead(landed.mergeCommit);
      await s.svc.settle();
      // The first lookup lost ownership. A fresh observation can now
      // reprove the same landing under the restored budget.
      expect(s.spawned).toHaveLength(1);
      expect(s.svc.mainHealth().lastGreenHead).toBe(landed.mergeCommit);
      expect(s.svc.mainHealth().localBaseline?.credits).toBe(1);
    } finally { s.svc.shutdown(); }
  });

  it('refuses credit when the read returns a previously superseded head', async () => {
    const s = await observe({ squash: true, duringRead: (svc) => {
      svc.noteMainHead(sha('e'));
      svc.noteMainHead(landed.mergeCommit);
    } });
    try {
      expect(s.svc.mainHealth()).toMatchObject({ lastGreenHead: landed.parents[0], localBaseline: { credits: 0 } });
      expect(s.landingRuns).toHaveLength(1);
    } finally { s.svc.shutdown(); }
  });

  it('defers when the protected-ref reread fails during evaluation', async () => {
    const s = await observe({ current: null });
    try {
      expect(s.svc.mainHealth().lastGreenHead).toBe(landed.parents[0]);
      expect(s.landingRuns).toHaveLength(0);
    } finally {
      s.svc.shutdown();
    }
  });
});

describe('named flake quarantine', () => {
  it('keeps the first three proved results and quarantines future retries by name', () => {
    const { svc, stateDir } = setup();
    const history = svc as unknown as {
      noteNamedFlakes: (result: LocalVerifyRecord) => void;
      namedFlakeRetryInput: () => { quarantined: { file: string; test: string }[] };
    };
    const file = 'tests/unit/repeated.test.ts';
    const test = 'suite recurring failure';
    svc.setNamedFlakeRetryEnabled(() => true);
    for (let i = 0; i < 3; i++) {
      expect(history.namedFlakeRetryInput().quarantined).toEqual([]);
      const result = record({
        finishedAt: `2026-10-21T10:40:0${i}.000Z`,
        flakyRetried: [{ file, lane: 'unit', namedRetry: true, firstMessage: 'failure',
          failedTests: [test], failedTestsTotal: 1, soloPassedByName: [test], testSetHash: 'a'.repeat(64) }],
      });
      history.noteNamedFlakes(result);
      history.noteNamedFlakes(result);
      expect(result.outcome).toBe('success');
    }
    expect(history.namedFlakeRetryInput().quarantined).toEqual([{ file, test }]);
    const stored = JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'local-verify', 'flaky-history.json'), 'utf-8'));
    expect(stored.named[0]).toMatchObject({ owner: 'Scaling the Test Line' });
    svc.shutdown();
  });
});

const preflightRed = () => record({ outcome: 'failure', lanes: [], preflight: {
  mode: 'enforce', outcome: 'red', reason: 'preflight-red', elapsedMs: 1000, changedFiles: 1,
  selectedFiles: ['tests/unit/a.test.ts'], selectedCases: 1, repeatedFailedFile: 'tests/unit/a.test.ts',
  headSha: sha('a'), baseSha: sha('b'),
} });

describe('degradations carried by the run child', () => {
  it('hands each degradation in the result to the seam, and the record still lands', async () => {
    const h = setup({ views: { 1: view() } });
    await h.svc.request(1, { explicit: false });
    expect(h.spawned).toHaveLength(1);
    const d = { feature: 'LocalVerify.keptList', primary: 'kept-failed.json names kept runs', fallback: 'left untouched', reason: 'not a JSON array', impact: 'nothing swept' };
    await h.finish(0, { ...ok(record({ outcome: 'success' })), degradations: [d] });
    expect(h.degradations).toEqual([d]);
    expect(h.records).toHaveLength(1);
  });

  it('a result without degradations calls the seam for none', async () => {
    const h = setup({ views: { 1: view() } });
    await h.svc.request(1, { explicit: false });
    await h.finish(0, ok(record({ outcome: 'success' })));
    expect(h.degradations).toEqual([]);
  });
});

describe('the automatic re-run after an error', () => {
  it('a merge conflict is NOT re-run (same head and base give the same conflict); another error still is', async () => {
    const h = setup({ views: { 1: view(), 2: view() } });
    await h.svc.request(1, { explicit: false });
    expect(h.spawned).toHaveLength(1);
    await h.finish(0, ok(record({ outcome: 'error', errorStep: 'conflict', lanes: [], mergeTree: '' })));
    expect(h.spawned).toHaveLength(1);
    expect(fs.readFileSync(h.svc.auditPath, 'utf8')).not.toContain('"event":"error-auto-retry"');
    await h.svc.request(2, { explicit: false });
    expect(h.spawned).toHaveLength(2);
    await h.finish(1, ok(record({ pr: 2, outcome: 'error', errorStep: 'fetch', lanes: [], mergeTree: '' })));
    expect(h.spawned).toHaveLength(3);
    expect(fs.readFileSync(h.svc.auditPath, 'utf8')).toContain('"event":"error-auto-retry"');
  });
});

describe('automatic full-suite replay after enforced preflight red', () => {
  it('bypasses preflight on a fresh-tree retry after a preflight cleanup error', async () => {
    const h = setup({ views: { 1: view() } });
    h.svc.setPreflightMode(() => 'enforce');
    await h.svc.request(1, { explicit: false });
    expect(h.spawned).toHaveLength(1);
    await h.finish(0, ok(record({ outcome: 'error', errorStep: 'preflight-dirty-tree', lanes: [] })));
    expect(h.spawned).toHaveLength(2);
    const args = h.spawned[1].args;
    const input = JSON.parse(fs.readFileSync(args[args.indexOf('--input') + 1], 'utf8')) as { preflightMode: string };
    expect(input.preflightMode).toBe('off');
    expect(fs.readFileSync(h.svc.auditPath, 'utf8')).toContain('"event":"error-auto-retry"');
  });
  it('persists before red publication, joins a same-head request, and supersedes red with full green', async () => {
    const h = setup({ views: { 1: view() } });
    h.svc.setPreflightMode(() => 'enforce');
    await h.svc.request(1, { explicit: false });
    expect(h.spawned).toHaveLength(1);
    await h.finish(0, ok(preflightRed()));
    const key = replayKey(preflightRed());
    const store = () => new PreflightReplayStore(path.join(h.stateDir, 'state'));
    expect(store().get(key)?.state).toBe('pending');
    expect(h.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('failure');
    // The service's deterministic fake timer runs the pending admission poll.
    h.timers.shift()?.();
    await h.flush();
    await h.flush();
    expect(h.spawned).toHaveLength(2);
    const args = h.spawned[1].args;
    const input = JSON.parse(fs.readFileSync(args[args.indexOf('--input') + 1], 'utf8')) as { preflightMode: string };
    expect(input.preflightMode).toBe('off');
    expect(store().get(key)?.state).toBe('running');
    expect((await h.svc.request(1)).ok).toBe(true);
    await h.finish(1, ok(record()));
    expect(store().get(key)?.state).toBe('completed');
    expect(h.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('success');
    expect(fs.readFileSync(h.svc.auditPath, 'utf8')).toContain('"event":"preflight-false-red"');
  });
  it('reconstructs one obligation from a published red when the marker was lost before restart', async () => {
    const h = setup({ views: { 1: view() } });
    await h.svc.request(1, { explicit: false });
    await h.finish(0, ok(preflightRed()));
    const file = path.join(h.stateDir, 'state', 'local-verify', 'preflight-replays.json');
    SafeFsExecutor.safeUnlinkSync(file, { operation: 'LocalVerifyService.test.ts:simulate-lost-replay-marker' });
    h.svc.shutdown();
    const restarted = setup({ stateDir: h.stateDir, views: { 1: view() } });
    await restarted.svc.boot();
    const marker = new PreflightReplayStore(path.join(h.stateDir, 'state')).get(replayKey(preflightRed()));
    expect(marker?.state).toBe('pending');
    expect(restarted.svc.getRecord(1, sha('a'), 'main')?.preflight?.reason).toBe('preflight-red');
    restarted.svc.shutdown();
  });
  it('cancels a phantom marker when publication of its red record was interrupted', async () => {
    const h = setup({ views: { 1: view() } });
    const store = new PreflightReplayStore(path.join(h.stateDir, 'state'));
    store.ensureRed(preflightRed(), Date.parse('2026-10-21T12:00:00Z'));
    h.svc.shutdown();
    const restarted = setup({ stateDir: h.stateDir, views: { 1: view() } });
    await restarted.svc.boot();
    expect(new PreflightReplayStore(path.join(h.stateDir, 'state')).get(replayKey(preflightRed()))).toBeNull();
    restarted.svc.shutdown();
  });
  it('gives a blocked same-head replay one chance after a verifier upgrade', async () => {
    const h = setup({ views: { 1: view() } });
    await h.svc.request(1, { explicit: false });
    await h.finish(0, ok(preflightRed()));
    const store = new PreflightReplayStore(path.join(h.stateDir, 'state'));
    const key = replayKey(preflightRed());
    for (let n = 0; n < REPLAY_ADMISSION_MAX; n++) store.admissionFailed(key, Date.parse('2026-10-21T12:00:00Z') + n, 'queue-full');
    expect(store.get(key)?.state).toBe('blocked');
    h.svc.shutdown();
    const upgraded = setup({ stateDir: h.stateDir, views: { 1: view() }, verifierVersion: '2.0.0' });
    await upgraded.svc.boot();
    const rearmed = new PreflightReplayStore(path.join(h.stateDir, 'state')).get(key);
    expect(rearmed).toMatchObject({ state: 'pending', rearmed: true, admissionAttempts: 0, verifierVersion: '1.0.0' });
    upgraded.svc.shutdown();
  });
  it('preserves a completed replay after its red journal proof was compacted and the verifier upgraded', async () => {
    const h = setup({ views: { 1: view() } });
    const store = new PreflightReplayStore(path.join(h.stateDir, 'state'));
    const key = store.ensureRed(preflightRed(), Date.parse('2026-10-21T12:00:00Z')).key;
    store.completeFromJournal(key, Date.parse('2026-10-21T12:01:00Z'));
    // Compaction retained only the full green record; the old verifier version
    // makes even that record ineligible for the upgraded server's live index.
    fs.writeFileSync(h.svc.journalPath, JSON.stringify({ v: 1, writtenAt: '2026-10-21T12:02:00Z', record: record() }) + '\n');
    h.svc.shutdown();
    const upgraded = setup({ stateDir: h.stateDir, views: { 1: view() }, verifierVersion: '2.0.0' });
    await upgraded.svc.boot();
    expect(new PreflightReplayStore(path.join(h.stateDir, 'state')).get(key)?.state).toBe('completed');
    upgraded.svc.setPreflightMode(() => 'enforce');
    expect((await upgraded.svc.request(1, { explicit: false })).ok).toBe(true);
    const args = upgraded.spawned[0].args;
    const input = JSON.parse(fs.readFileSync(args[args.indexOf('--input') + 1], 'utf8')) as { preflightMode: string };
    expect(input.preflightMode).toBe('off');
    upgraded.svc.shutdown();
  });
  it('lets the replay marker, not a restored queue copy, enforce restart backoff and the breaker', async () => {
    const h = setup({ views: { 1: view() } });
    const state = path.join(h.stateDir, 'state');
    const store = new PreflightReplayStore(state);
    const key = store.ensureRed(preflightRed(), Date.parse('2026-10-21T12:00:00Z')).key;
    store.admitted(key, Date.parse('2026-10-21T12:00:01Z'));
    fs.writeFileSync(h.svc.journalPath, JSON.stringify({ v: 1, writtenAt: '2026-10-21T12:00:00Z', record: preflightRed() }) + '\n');
    h.svc.shutdown();
    fs.writeFileSync(h.svc.queuePath, JSON.stringify({ v: 1, entries: [{
      pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main',
      firstQueuedAt: Date.parse('2026-10-21T12:00:00Z'), attempts: 1, errorRetries: 0,
      starvedRaised: false, inFlight: true,
    }] }));
    const restarted = setup({ stateDir: h.stateDir, views: { 1: view() } });
    await restarted.svc.boot();
    expect(new PreflightReplayStore(state).get(key)).toMatchObject({ state: 'retryable-error', executionAttempts: 1 });
    expect(restarted.svc.snapshot().queue).toHaveLength(0);
    expect(restarted.spawned).toHaveLength(0);
    expect(fs.readFileSync(restarted.svc.auditPath, 'utf8')).toContain('"reason":"replay-managed"');
    restarted.svc.shutdown();
  });
  describe('rebuildIndex reads open PRs in one call', () => {
    const seed = (h: ReturnType<typeof setup>, prs: number[]) => {
      fs.mkdirSync(path.dirname(h.svc.journalPath), { recursive: true });
      fs.writeFileSync(h.svc.journalPath, prs.map((pr, n) => JSON.stringify({ v: 1, writtenAt: new Date(Date.parse('2026-10-21T12:00:00Z') + n).toISOString(), record: record({ pr }) })).join('\n') + '\n');
    };
    const seamsOf = (h: ReturnType<typeof setup>) => (h.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    const countIsPrOpen = (h: ReturnType<typeof setup>) => {
      const counter = { calls: 0 };
      const original = seamsOf(h).isPrOpen;
      seamsOf(h).isPrOpen = async (pr) => { counter.calls += 1; return original(pr); };
      return counter;
    };

    it('makes no per-PR call when the list is available, and treats a PR missing from it as not open', async () => {
      const h = setup();
      seed(h, [1, 2, 3]);
      const perPr = countIsPrOpen(h);
      let lists = 0;
      seamsOf(h).listOpenPrs = async () => { lists += 1; return new Set([1, 3]); };
      const res = await h.svc.rebuildIndex();
      expect(lists).toBe(1);
      expect(perPr.calls).toBe(0);
      expect(res).toMatchObject({ loaded: 2, skippedClosed: 1 });
      h.svc.shutdown();
    });

    it('makes no GitHub call at all for an empty journal', async () => {
      const h = setup();
      let lists = 0;
      seamsOf(h).listOpenPrs = async () => { lists += 1; return new Set<number>(); };
      await h.svc.rebuildIndex();
      expect(lists).toBe(0);
      h.svc.shutdown();
    });

    it('gives the same answer as the per-PR path', async () => {
      const viaList = setup();
      seed(viaList, [1, 2, 3]);
      seamsOf(viaList).listOpenPrs = async () => new Set([1, 3]);
      const viaPerPr = setup({ open: { 2: false } });
      seed(viaPerPr, [1, 2, 3]);
      expect(await viaList.svc.rebuildIndex()).toEqual(await viaPerPr.svc.rebuildIndex());
      viaList.svc.shutdown();
      viaPerPr.svc.shutdown();
    });

    const closedSeenOf = (h: ReturnType<typeof setup>) => (h.svc as unknown as { readClosedSeen(): Record<number, number> }).readClosedSeen();
    const journalPrs = (h: ReturnType<typeof setup>) => fs.readFileSync(h.svc.journalPath, 'utf-8').trim().split('\n').filter(Boolean).map((l) => (JSON.parse(l) as { record: { pr: number } }).record.pr).sort();

    it('starts the retention clock for a PR missing from the list, and writes the same state as the per-PR path', async () => {
      const viaList = setup();
      seed(viaList, [1, 2, 3]);
      seamsOf(viaList).listOpenPrs = async () => new Set([1, 3]);
      const viaPerPr = setup({ open: { 2: false } });
      seed(viaPerPr, [1, 2, 3]);
      await viaList.svc.rebuildIndex();
      await viaPerPr.svc.rebuildIndex();
      expect(Object.keys(closedSeenOf(viaList))).toEqual(['2']);
      expect(closedSeenOf(viaList)).toEqual(closedSeenOf(viaPerPr));
      expect(journalPrs(viaList)).toEqual(journalPrs(viaPerPr));
      const key = (h: ReturnType<typeof setup>, pr: number) => h.svc.getRecord(pr, record({ pr }).headSha, 'main') !== null;
      for (const h of [viaList, viaPerPr]) expect([1, 2, 3].map((pr) => key(h, pr))).toEqual([true, false, true]);
      viaList.svc.shutdown();
      viaPerPr.svc.shutdown();
    });

    it('clears the clock when a later list shows the PR open again', async () => {
      const h = setup();
      seed(h, [1, 2]);
      seamsOf(h).listOpenPrs = async () => new Set([1]);
      await h.svc.rebuildIndex();
      expect(closedSeenOf(h)[2]).toBeDefined();
      seamsOf(h).listOpenPrs = async () => new Set([1, 2]);
      await h.svc.rebuildIndex();
      expect(closedSeenOf(h)[2]).toBeUndefined();
      h.svc.shutdown();
    });

    it('drops a listed-missing PR from the journal only after the retention window', async () => {
      const h = setup();
      seed(h, [1, 2]);
      seamsOf(h).listOpenPrs = async () => new Set([1]);
      await h.svc.rebuildIndex();
      expect(journalPrs(h)).toEqual([1, 2]);
      h.advance(LOCAL_VERIFY_LIMITS.retentionAfterCloseMs + 1);
      await h.svc.rebuildIndex();
      expect(journalPrs(h)).toEqual([1]);
      expect(closedSeenOf(h)[2]).toBeUndefined();
      h.svc.shutdown();
    });

    it('a PR GitHub cannot resolve: unknown and kept on the per-PR path, closed on the list path', async () => {
      const perPr = setup({ open: { 2: null } });
      seed(perPr, [1, 2]);
      await perPr.svc.rebuildIndex();
      expect(closedSeenOf(perPr)[2]).toBeUndefined();
      const viaList = setup();
      seed(viaList, [1, 2]);
      seamsOf(viaList).listOpenPrs = async () => new Set([1]);
      await viaList.svc.rebuildIndex();
      expect(closedSeenOf(viaList)[2]).toBeDefined();
      perPr.svc.shutdown();
      viaList.svc.shutdown();
    });

    const audits = (h: ReturnType<typeof setup>) => vi.spyOn(h.svc as unknown as { audit(e: Record<string, unknown>): void }, 'audit');
    const failedReads = (seen: ReturnType<typeof audits>) => seen.mock.calls.map(([e]) => e).filter((e) => e.event === 'open-pr-list-failed');

    it.each([
      ['returns null', async (failed?: (why: string) => void) => { failed?.('HTTP 502'); return null; }, 'HTTP 502'],
      ['throws', async () => { throw new Error('gh down'); }, 'gh down'],
    ])('asks for the list again, never one read per PR, when it %s', async (_label, broken, why) => {
      const h = setup({ open: { 2: false } });
      seed(h, [1, 2, 3]);
      const perPr = countIsPrOpen(h);
      const seen = audits(h);
      let asked = 0;
      seamsOf(h).listOpenPrs = async (failed) => (++asked === 1 ? broken(failed) : new Set([1, 3]));
      expect(await h.svc.rebuildIndex()).toMatchObject({ loaded: 2, skippedClosed: 1 });
      expect([asked, perPr.calls]).toEqual([2, 0]);
      expect(failedReads(seen)).toMatchObject([{ attempt: 1, why }]);
      h.svc.shutdown();
    });

    it('a peer goes on after two failed reads: every line stays, none counts', async () => {
      const h = setup({ peerOnly: true });
      seed(h, [1, 2]);
      seamsOf(h).listOpenPrs = async () => null;
      expect(await h.svc.rebuildIndex()).toMatchObject({ loaded: 0, kept: 2 });
      expect(journalPrs(h)).toEqual([1, 2]);
      expect(closedSeenOf(h)).toEqual({});
      h.svc.shutdown();
    });

    describe('a start while GitHub gives no list', () => {
      afterEach(() => { vi.useRealTimers(); });
      const queued = (h: ReturnType<typeof setup>) => JSON.parse(fs.readFileSync(h.svc.queuePath, 'utf-8')).entries.map((x: { pr: number }) => x.pr);
      const settle = async (h: ReturnType<typeof setup>) => { for (let n = 0; n < 50; n++) await h.flush(); };
      const views = () => ({ 1: view(), 2: view({ headRefOid: sha('c') }), 5: view({ headRefOid: sha('e') }) });
      /** A line with two saved changes and one record, restarted while `list` answers for GitHub. */
      const lateStart = async (list: LocalVerifyServiceSeams['listOpenPrs']) => {
        const before = setup({ views: views() });
        await before.svc.request(1);
        await before.svc.request(2);
        seed(before, [3]);
        const h = setup({ stateDir: before.stateDir, views: views() });
        seamsOf(h).listOpenPrs = list;
        const perPr = countIsPrOpen(h);
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        let up = false;
        const booting = h.svc.boot().then(() => { up = true; });
        await settle(h);
        expect(up).toBe(false);
        await vi.advanceTimersByTimeAsync(10_000);
        await booting; // the server can listen now
        return { h, perPr };
      };

      it.each([
        ['fails', () => async () => null],
        ['never answers', () => () => new Promise<null>(() => {})],
      ])('%s: the server comes up, and nothing is started, judged or written', async (_label, list) => {
        const { h, perPr } = await lateStart(list());
        h.svc.noteMainHead(sha('7'));
        await h.svc.tick();
        await settle(h);
        expect(h.svc.isStarting()).toBe(true);
        expect(h.svc.snapshot()).toMatchObject({ blocked: true, startWaitsForGitHub: true });
        expect(await h.svc.request(5)).toEqual({ ok: false, code: 'stopping' });
        expect([h.spawned.length, perPr.calls]).toEqual([0, 0]);
        h.svc.shutdown();
        await settle(h);
        expect(queued(h)).toEqual([1, 2]);
        expect(journalPrs(h)).toEqual([3]);
      });

      it('takes up its queue and its records when the list comes', async () => {
        let answer: ReadonlySet<number> | null = null;
        const { h } = await lateStart(async () => answer);
        expect(h.svc.getRecord(3, record({ pr: 3 }).headSha, 'main')).toBeNull();
        answer = new Set([1, 2, 3]);
        for (const run of h.timers.splice(0)) run();
        await settle(h);
        expect(h.svc.isStarting()).toBe(false);
        expect(h.svc.snapshot().startWaitsForGitHub).toBeUndefined();
        expect(h.svc.getRecord(3, record({ pr: 3 }).headSha, 'main')).not.toBeNull();
        expect(await h.svc.request(5)).toMatchObject({ ok: true });
        expect(queued(h)).toEqual(expect.arrayContaining([1, 2, 5]));
        h.svc.shutdown();
      });

      it('tells the session that operates the line once, after ten minutes', async () => {
        const { h } = await lateStart(async () => null);
        const told: string[] = [];
        h.svc.setOperatorNotifier(async (m) => { told.push(m.body); return { sent: true }; });
        const again = async (ms: number) => { h.advance(ms); for (const run of h.timers.splice(0)) run(); await settle(h); };
        await again(9 * 60_000);
        expect(told).toEqual([]);
        await again(60_000);
        await again(60_000);
        expect(told).toHaveLength(1);
        expect(told[0]).toContain('no complete list');
        expect(h.signals.filter((s) => s.key.startsWith('local-verify:start-'))).toEqual([]);
        h.svc.shutdown();
      });

      it.each([
        ['at the end', (h: ReturnType<typeof setup>) => {
          vi.spyOn(h.svc as unknown as { restoreStranded(): void }, 'restoreStranded').mockImplementation(() => { throw new Error('broken file'); });
        }],
        ['at the second saved change', (h: ReturnType<typeof setup>) => {
          const read = h.svc.getRecord.bind(h.svc);
          vi.spyOn(h.svc, 'getRecord').mockImplementation((pr, ...rest) => { if (pr === 2) throw new Error('broken file'); return read(pr, ...rest); });
        }],
      ])('a restore that breaks %s stops the line for good and keeps the saved queue', async (_label, breaks) => {
        let answer: ReadonlySet<number> | null = null;
        const { h } = await lateStart(async () => answer);
        breaks(h);
        answer = new Set([1, 2, 3]);
        for (const run of h.timers.splice(0)) run();
        await settle(h);
        expect(h.signals.filter((s) => s.key === 'local-verify:start-failed')).toHaveLength(1); // no session set: an attention item
        expect(h.svc.isStarting()).toBe(true);
        expect(queued(h)).toEqual([1, 2]);
      });

      it('a restore that breaks before the server is up keeps the saved queue too, also when the line is stopped', async () => {
        const before = setup({ views: views() });
        await before.svc.request(1);
        await before.svc.request(2);
        const h = setup({ stateDir: before.stateDir, views: views() });
        seamsOf(h).listOpenPrs = async () => new Set([1, 2]);
        const read = h.svc.getRecord.bind(h.svc);
        vi.spyOn(h.svc, 'getRecord').mockImplementation((pr, ...rest) => { if (pr === 2) throw new Error('broken file'); return read(pr, ...rest); });
        await expect(h.svc.boot()).rejects.toThrow('broken file');
        h.svc.shutdown();
        expect(queued(h)).toEqual([1, 2]);
      });
    });
  });
  it('a start that waits for its list spends no try of a waiting repeat', async () => {
    const before = setup({ views: { 1: view() } });
    await before.svc.request(1, { explicit: false });
    await before.finish(0, ok(preflightRed()));
    before.svc.shutdown();
    const h = setup({ stateDir: before.stateDir, views: { 1: view() } });
    (h.svc as unknown as { seams: { listOpenPrs(): Promise<null> } }).seams.listOpenPrs = async () => null;
    await h.svc.boot();
    h.svc.noteMainHead(sha('7'));
    for (let round = 0; round < 3; round++) { for (const run of h.timers.splice(0)) run(); for (let n = 0; n < 60; n++) await h.flush(); }
    expect(h.svc.isStarting()).toBe(true);
    expect(new PreflightReplayStore(path.join(h.stateDir, 'state')).get(replayKey(preflightRed()))).toMatchObject({ state: 'pending', admissionAttempts: 0 });
    h.svc.shutdown();
  });
  it('keeps the journal cap when pending replay proofs fill every slot', async () => {
    const h = setup();
    const state = path.join(h.stateDir, 'state');
    const sample = new PreflightReplayStore(state).ensureRed(preflightRed(), Date.parse('2026-10-21T12:00:00Z'));
    const reds = Array.from({ length: LOCAL_VERIFY_LIMITS.journalCap }, (_, n) => ({ ...preflightRed(), pr: n + 1 }));
    const entries = reds.map((r) => ({ ...sample, pr: r.pr, key: replayKey(r) }));
    fs.writeFileSync(path.join(state, 'local-verify', 'preflight-replays.json'), JSON.stringify({ v: 1, entries }));
    const lines = [...reds, record({ pr: LOCAL_VERIFY_LIMITS.journalCap + 1 })]
      .map((r, n) => JSON.stringify({ v: 1, writtenAt: new Date(Date.parse('2026-10-21T12:00:00Z') + n).toISOString(), record: r }));
    fs.writeFileSync(h.svc.journalPath, lines.join('\n') + '\n');
    const restarted = setup({ stateDir: h.stateDir });
    await restarted.svc.rebuildIndex();
    expect(fs.readFileSync(h.svc.journalPath, 'utf8').trim().split('\n')).toHaveLength(LOCAL_VERIFY_LIMITS.journalCap);
    expect(fs.readFileSync(h.svc.journalPath, 'utf8')).not.toContain(`"pr":${LOCAL_VERIFY_LIMITS.journalCap + 1}`);
    restarted.svc.shutdown();
  });
  it('runs in observe mode at capacity, then reclaims a closed terminal key in a bounded tick', async () => {
    const h = setup({ views: { 1: view() } });
    const state = path.join(h.stateDir, 'state');
    const sample = new PreflightReplayStore(state).ensureRed(preflightRed(), Date.parse('2026-10-21T12:00:00Z'));
    const entries = Array.from({ length: 500 }, (_, n) => ({ ...sample, pr: n + 1,
      key: replayKey({ ...preflightRed(), pr: n + 1 }), state: 'completed' as const }));
    fs.writeFileSync(path.join(state, 'local-verify', 'preflight-replays.json'), JSON.stringify({ v: 1, entries }));
    h.svc.shutdown();
    const restarted = setup({ stateDir: h.stateDir, views: { 1: view() }, open: { 1: false } });
    restarted.svc.setPreflightMode(() => 'enforce');
    expect(restarted.svc.snapshot().preflight.mode).toBe('observe');
    await restarted.svc.tick();
    expect(restarted.svc.snapshot().preflight.mode).toBe('enforce');
    restarted.svc.shutdown();
  });
});

describe('checkEligibility', () => {
  const logins = { expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley' };
  it('trusted logins from this repository are eligible', () => {
    expect(checkEligibility(view(), logins)).toEqual({ eligible: true });
    expect(checkEligibility(view({ author: { login: 'JKHeadley' } }), logins)).toEqual({ eligible: true });
  });
  it('anyone else, a fork, or a missing author is untrusted-head', () => {
    expect(checkEligibility(view({ author: { login: 'stranger' } }), logins)).toEqual({ eligible: false, reason: 'untrusted-head' });
    expect(checkEligibility(view({ isCrossRepository: true }), logins)).toEqual({ eligible: false, reason: 'untrusted-head' });
    expect(checkEligibility(view({ author: null }), logins)).toEqual({ eligible: false, reason: 'untrusted-head' });
    expect(checkEligibility(view({ author: { login: 'JKHeadley' } }), { expectedGhLogin: 'EchoOfDawn' })).toEqual({ eligible: false, reason: 'untrusted-head' });
  });
});

describe('request + queue', () => {
  it('refuses a confirmed conflict on the current main and notifies once per PR head', async () => {
    const s = setup({ views: { 1: view({ mergeable: 'CONFLICTING' }) } });
    const notices: Array<{ subject: string; body: string }> = [];
    s.svc.setOperatorNotifier(async (message) => { notices.push(message); return { sent: true }; });

    expect(await s.svc.request(1)).toEqual({ ok: false, code: 'merge-conflict' });
    expect(await s.svc.request(1)).toEqual({ ok: false, code: 'merge-conflict' });
    await s.flush();

    expect(s.spawned).toHaveLength(0);
    expect(s.svc.snapshot().queue).toHaveLength(0);
    expect(s.signals.filter((x) => x.key.startsWith('local-verify:merge-conflict:'))).toHaveLength(1);
    expect(notices).toHaveLength(1);
    expect(notices[0].body).toContain('PR #1');
    expect(notices[0].body).toContain(sha('a').slice(0, 12));
    s.svc.shutdown();
  });

  it('does not treat unknown mergeability as a conflict', async () => {
    const s = setup({ views: { 1: view({ mergeable: 'UNKNOWN' }) } });
    expect(await s.svc.request(1)).toMatchObject({ ok: true, status: 'queued' });
    expect(s.spawned).toHaveLength(1);
    s.svc.shutdown();
  });

  it('removes a queued PR when a new main head makes it conflict', async () => {
    const s = setup({ views: { 1: view({ baseRefOid: sha('b'), mergeable: 'MERGEABLE' }) } });
    let current = sha('b');
    (s.svc as unknown as { seams: { baseHead: (branch: string) => Promise<string | null> } }).seams.baseHead = async () => current;
    s.svc.noteMainHead(sha('b'));
    await s.svc.settle();
    expect(await s.svc.request(1)).toMatchObject({ ok: true, status: 'queued' });
    expect(s.svc.snapshot().queue.some((entry) => entry.pr === 1)).toBe(true);

    current = sha('c');
    s.views[1] = view({ baseRefOid: sha('c'), mergeable: 'CONFLICTING' });
    s.svc.noteMainHead(sha('c'));
    await s.svc.settle();

    expect(s.svc.snapshot().queue.some((entry) => entry.pr === 1)).toBe(false);
    expect(s.svc.snapshot().inFlight?.kind).toBe('main');
    expect(s.signals.some((x) => x.key === `local-verify:merge-conflict:1:${sha('a').slice(0, 12)}`)).toBe(true);
    s.svc.shutdown();
  });

  it('does not hold runnable starts while a waiting PR conflict read is slow', async () => {
    const s = setup({ views: {
      1: view({ baseRefOid: sha('c'), mergeable: 'MERGEABLE' }),
      2: view({ baseRefOid: sha('c'), mergeable: 'MERGEABLE' }),
      99: view({ baseRefOid: sha('c'), mergeable: 'MERGEABLE' }),
    } });
    s.setHolders([999]); // Keep the first queued PR from starting until the main-head scan is set up.
    expect(await s.svc.request(1)).toMatchObject({ ok: true, status: 'queued' });
    (s.svc as unknown as { waiting: { refused(pr: number): unknown } }).waiting.refused(99);

    let releaseWaiter!: () => void;
    let waiterReadStarted = false;
    const waiterRead = new Promise<void>((resolve) => { releaseWaiter = resolve; });
    const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    const prView = seams.prView;
    seams.prView = async (pr) => {
      if (pr === 99) { waiterReadStarted = true; await waiterRead; }
      return prView(pr);
    };

    s.svc.noteMainHead(sha('c'), false);
    await s.svc.settle();
    expect(waiterReadStarted).toBe(true);
    expect((s.svc as unknown as { mergeConflictCheckHead: string | null }).mergeConflictCheckHead).toBeNull();

    s.setHolders([]);
    await s.svc.request(2);
    await s.flush();
    expect(s.spawned.length).toBeGreaterThan(0);
    releaseWaiter();
    await s.flush();
    s.svc.shutdown();
  });

  it("verifies against the base branch's CURRENT head, not the PR's stale baseRefOid", async () => {
    const s = setup({ views: { 1: view({ baseRefOid: sha('b') }) } });
    (s.svc as unknown as { seams: { baseHead?: (b: string) => Promise<string | null> } }).seams.baseHead = async (b) => (b === 'main' ? sha('c') : null);
    expect(await s.svc.request(1)).toMatchObject({ ok: true, status: 'queued' });
    const input = JSON.parse(fs.readFileSync(s.spawned[0].args[s.spawned[0].args.indexOf('--input') + 1], 'utf-8'));
    expect(input.baseSha).toBe(sha('c'));
  });

  it('refuses rather than fall back to the stale base when the current base cannot be read', async () => {
    const s = setup({ views: { 1: view() } });
    (s.svc as unknown as { seams: { baseHead?: (b: string) => Promise<string | null> } }).seams.baseHead = async () => null;
    expect(await s.svc.request(1)).toEqual({ ok: false, code: 'pr-unreadable' });
    expect(s.spawned).toHaveLength(0);
  });

  it('reads the trusted operator login live: a config change applies without a restart (2026-11-16)', async () => {
    // Boot-time login is JKHeadley; the live reader says nobody is trusted yet, then JKHeadley.
    let live: string | null = null;
    const s = setup({ views: { 1: view({ author: { login: 'JKHeadley' } }) }, liveOperatorGhLogin: () => live });
    expect(await s.svc.request(1)).toEqual({ ok: false, code: 'untrusted-head' });
    live = 'JKHeadley';
    const accepted = await s.svc.request(1);
    expect(accepted.ok).toBe(true);
  });

  it('refuses an untrusted head, an unreadable PR and an invalid number', async () => {
    const s = setup({ views: { 1: view({ isCrossRepository: true }) } });
    expect(await s.svc.request(1)).toEqual({ ok: false, code: 'untrusted-head' });
    expect(await s.svc.request(2)).toEqual({ ok: false, code: 'pr-unreadable' });
    expect(await s.svc.request(0)).toEqual({ ok: false, code: 'invalid-pr' });
    expect(s.spawned).toHaveLength(0);
  });

  it('writes the intent before the spawn and patches pid after; spawns nice + node + token', async () => {
    const s = setup({ views: { 1: view() } });
    expect(await s.svc.request(1)).toMatchObject({ ok: true, status: 'queued' });
    const sp = s.spawned[0];
    expect(sp.intentAtSpawn).toMatchObject({ pr: 1, attemptToken: sp.token, pid: null, pgid: null });
    expect(JSON.parse(fs.readFileSync(s.intentPath, 'utf-8'))).toMatchObject({ pid: sp.pid, pgid: sp.pid });
    expect(sp.args.slice(0, 4)).toEqual(['nice', '-n', '10', '/usr/bin/node']);
    expect(sp.args).toContain('--attempt-token');
    await s.finish(0, ok(record()));
    expect(fs.existsSync(s.intentPath)).toBe(false);
  });

  it('one pending entry per PR, cap 10, one run at a time', async () => {
    const views: Record<number, PrView> = {};
    for (let i = 1; i <= 12; i++) views[i] = view({ headRefOid: sha(String(i % 10)), baseRefOid: sha('b') });
    views[12] = view({ headRefOid: sha('f') });
    views[11] = view({ headRefOid: sha('e') });
    const s = setup({ views });
    for (let i = 1; i <= 11; i++) expect((await s.svc.request(i)).ok).toBe(true);
    expect(s.spawned).toHaveLength(1);
    expect(s.svc.snapshot().queue).toHaveLength(10);
    expect(await s.svc.request(12)).toEqual({ ok: false, code: 'queue-full' });
    expect(await s.svc.request(5)).toMatchObject({ ok: true, status: 'already-queued' });
    expect(await s.svc.request(1)).toMatchObject({ ok: true, status: 'in-flight' });
  });

  it('a full queue still admits a merge-throughput PR, up to the bounded overflow, at the head of the PR order', async () => {
    const views: Record<number, PrView> = {};
    for (let i = 1; i <= 11; i++) views[i] = view({ headRefOid: sha(String(i % 10)), baseRefOid: sha('b') });
    views[11] = view({ headRefOid: sha('e') });
    const cap = LOCAL_VERIFY_LIMITS.queueCap, over = LOCAL_VERIFY_LIMITS.throughputOverflow;
    for (let k = 0; k <= over; k++) views[100 + k] = view({ headRefOid: `${'a'.repeat(39)}${k.toString(16)}`, labels: [{ name: MERGE_THROUGHPUT_LABEL }] });
    views[200] = view({ headRefOid: `${'c'.repeat(39)}1` });
    const s = setup({ views });
    for (let i = 1; i <= 11; i++) expect((await s.svc.request(i)).ok).toBe(true);
    expect(s.svc.snapshot().queue).toHaveLength(cap);
    for (let k = 0; k < over; k++) expect(await s.svc.request(100 + k)).toMatchObject({ ok: true, status: 'queued' });
    expect(s.svc.snapshot().queue).toHaveLength(cap + over);
    // The overflow is bounded, and an ordinary PR is still refused.
    expect(await s.svc.request(100 + over)).toEqual({ ok: false, code: 'queue-full' });
    expect(await s.svc.request(200)).toEqual({ ok: false, code: 'queue-full' });
    expect(capFor(QUEUE_PRIORITY.mergeThroughput)).toBe(cap + over);
    expect(capFor(QUEUE_PRIORITY.ordinary)).toBe(cap);
  });

  it('an ordinary queued PR whose head moves keeps its place while the overflow is in use', async () => {
    const views: Record<number, PrView> = {};
    for (let i = 1; i <= 11; i++) views[i] = view({ headRefOid: sha(String(i % 10)), baseRefOid: sha('b') });
    views[11] = view({ headRefOid: sha('e') });
    views[100] = view({ headRefOid: `${'a'.repeat(39)}1`, labels: [{ name: MERGE_THROUGHPUT_LABEL }] });
    const s = setup({ views });
    for (let i = 1; i <= 11; i++) await s.svc.request(i);
    await s.svc.request(100); // the queue is now 10 ordinary + 1 labelled
    const before = s.svc.snapshot().queue.map((e) => e.pr);
    s.views[5] = view({ headRefOid: `${'c'.repeat(39)}5`, baseRefOid: sha('b') }); // a new push
    expect(await s.svc.request(5)).toMatchObject({ ok: true, status: 'queued' });
    const q = s.svc.snapshot().queue;
    expect(q.map((e) => e.pr)).toEqual(before);
    expect(q.find((e) => e.pr === 5)?.headSha).toBe(`${'c'.repeat(39)}5`);
  });

  it('a restart with a run in flight and the overflow full restores every entry', async () => {
    const cap = LOCAL_VERIFY_LIMITS.queueCap, over = LOCAL_VERIFY_LIMITS.throughputOverflow;
    const views: Record<number, PrView> = {};
    for (let i = 1; i <= cap + 1; i++) views[i] = view({ headRefOid: `${'d'.repeat(38)}${i.toString(16).padStart(2, '0')}`, baseRefOid: sha('b') });
    for (let k = 0; k < over; k++) views[100 + k] = view({ headRefOid: `${'a'.repeat(39)}${k.toString(16)}`, labels: [{ name: MERGE_THROUGHPUT_LABEL }] });
    const s = setup({ views });
    for (let i = 1; i <= cap + 1; i++) await s.svc.request(i); // one runs, cap wait
    for (let k = 0; k < over; k++) expect(await s.svc.request(100 + k)).toMatchObject({ ok: true, status: 'queued' });
    const before = [...s.svc.snapshot().queue.map((e) => e.pr), 1].sort((a, b) => a - b);
    s.svc.shutdown();
    const s2 = setup({ stateDir: s.stateDir, views: s.views });
    await s2.svc.boot();
    expect(s2.svc.snapshot().queue.map((e) => e.pr).sort((a, b) => a - b)).toEqual(before);
  });

  it('labelled PRs admitted past the cap survive a restart (the restore uses the same bounded cap)', async () => {
    const views: Record<number, PrView> = {};
    for (let i = 1; i <= 11; i++) views[i] = view({ headRefOid: sha(String(i % 10)), baseRefOid: sha('b') });
    views[11] = view({ headRefOid: sha('e') });
    views[100] = view({ headRefOid: `${'a'.repeat(39)}1`, labels: [{ name: MERGE_THROUGHPUT_LABEL }] });
    views[101] = view({ headRefOid: `${'a'.repeat(39)}2`, labels: [{ name: MERGE_THROUGHPUT_LABEL }] });
    const s = setup({ views });
    for (let i = 1; i <= 11; i++) await s.svc.request(i);
    await s.svc.request(100);
    await s.svc.request(101);
    const before = s.svc.snapshot().queue.map((e) => e.pr).sort((a, b) => a - b);
    expect(before).toContain(100);
    expect(before).toContain(101);
    s.svc.shutdown();
    const s2 = setup({ stateDir: s.stateDir, views: s.views });
    await s2.svc.boot();
    const after = s2.svc.snapshot().queue.map((e) => e.pr).sort((a, b) => a - b);
    // Every durably queued entry comes back (the ordinary ones below the cap and the labelled
    // overflow), plus the in-flight run, which shutdown puts back at the head.
    expect(after).toEqual([...before, 1].sort((a, b) => a - b));
  });

  it('a moved head replaces the pending entry', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    s.views[2] = view({ headRefOid: sha('e') });
    await s.svc.request(2);
    const q = s.svc.snapshot().queue;
    expect(q).toHaveLength(1);
    expect(q[0].headSha).toBe(sha('e'));
  });

  it('a moved head cancels the in-flight run for the old head; the cancelled run writes no record', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    s.views[1] = view({ headRefOid: sha('e') });
    await s.svc.request(1);
    expect(s.kills[0]).toEqual({ pgid: s.spawned[0].pid, signal: 'SIGTERM' });
    await s.finish(0, ok(record()));
    expect(s.records).toHaveLength(0);
    expect(s.spawned).toHaveLength(2);
    expect(s.spawned[1].args.join(' ')).toContain('--input');
    await s.finish(1, ok(record({ headSha: sha('e') })));
    expect(s.svc.getRecord(1, sha('e'), 'main')?.outcome).toBe('success');
    expect(s.svc.getRecord(1, sha('a'), 'main')).toBeNull();
  });

  it('the SIGKILL fallback fires after the grace when the group survives SIGTERM', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    s.stubborn.add(s.spawned[0].pid);
    s.views[1] = view({ headRefOid: sha('e') });
    await s.svc.request(1);
    s.timers.forEach((fn) => fn());
    expect(s.kills.map((k) => k.signal)).toEqual(['SIGTERM', 'SIGKILL']);
  });
});

describe('merge-throughput label priority', () => {
  const MIN = 60_000;
  const labelled = (head: string) => view({ headRefOid: sha(head), labels: [{ name: MERGE_THROUGHPUT_LABEL }] });

  it('levels: the main verify > a labelled PR > an ordinary PR; labels come from the PR view', () => {
    expect(QUEUE_PRIORITY.main).toBeGreaterThan(QUEUE_PRIORITY.mergeThroughput);
    expect(QUEUE_PRIORITY.mergeThroughput).toBeGreaterThan(QUEUE_PRIORITY.ordinary);
    expect(prPriority(view({ labels: [{ name: 'hold' }, { name: MERGE_THROUGHPUT_LABEL }] }))).toBe(QUEUE_PRIORITY.mergeThroughput);
    expect(prPriority(view({ labels: [{ name: 'merge-throughput-ish' }] }))).toBe(QUEUE_PRIORITY.ordinary);
    expect(prPriority(view())).toBe(QUEUE_PRIORITY.ordinary);
    expect(prPriority(null)).toBe(QUEUE_PRIORITY.ordinary);
  });

  it('aging bounds the label: an ordinary PR that waited THROUGHPUT_AGING_MS (pauses excluded) ranks with it; main is never changed', () => {
    const t0 = 1_000_000;
    expect(effectivePriority({ priority: 0, firstQueuedAt: t0 }, t0 + THROUGHPUT_AGING_MS - 1)).toBe(0);
    expect(effectivePriority({ priority: 0, firstQueuedAt: t0 }, t0 + THROUGHPUT_AGING_MS)).toBe(QUEUE_PRIORITY.mergeThroughput);
    expect(effectivePriority({ priority: 0, firstQueuedAt: t0, pausedMs: 10 * MIN }, t0 + THROUGHPUT_AGING_MS)).toBe(0);
    expect(effectivePriority({ priority: QUEUE_PRIORITY.mergeThroughput, firstQueuedAt: t0 }, t0 + 10 * THROUGHPUT_AGING_MS)).toBe(QUEUE_PRIORITY.mergeThroughput);
    // A PR that waited outside the queue (first refused earlier) ages from that refusal.
    expect(effectivePriority({ priority: 0, firstQueuedAt: t0, firstRefusedAt: t0 - THROUGHPUT_AGING_MS }, t0)).toBe(QUEUE_PRIORITY.mergeThroughput);
    expect(effectivePriority({ priority: 0, firstQueuedAt: t0, firstRefusedAt: t0 - 1 }, t0)).toBe(0);
    expect(effectivePriority({ priority: QUEUE_PRIORITY.main, kind: 'main', firstQueuedAt: t0 }, t0)).toBe(QUEUE_PRIORITY.main);
    // The bound sits well inside the starved alarm, which is unchanged.
    expect(THROUGHPUT_AGING_MS).toBeLessThan(LOCAL_VERIFY_LIMITS.starvedAfterMs);
  });

  it('a labelled PR queued after ordinary ones starts next', async () => {
    const s = setup({ views: { 1: view({ headRefOid: sha('1') }), 2: view({ headRefOid: sha('2') }), 3: labelled('3') } });
    for (const pr of [1, 2, 3]) expect((await s.svc.request(pr)).ok).toBe(true);
    expect(s.svc.snapshot().inFlight?.pr).toBe(1);
    expect(Object.fromEntries(s.svc.snapshot().queue.map((e) => [e.pr, e.priority]))).toEqual({ 2: 0, 3: QUEUE_PRIORITY.mergeThroughput });
    await s.finish(0, ok(record({ pr: 1, headSha: sha('1') })));
    expect(s.svc.snapshot().inFlight?.pr).toBe(3);
    await s.finish(1, ok(record({ pr: 3, headSha: sha('3') })));
    expect(s.svc.snapshot().inFlight?.pr).toBe(2);
  });

  it('an ordinary PR that has waited past the aging bound is not passed by a later labelled PR', async () => {
    const s = setup({ views: { 1: view({ headRefOid: sha('1') }), 2: view({ headRefOid: sha('2') }), 3: labelled('3') } });
    await s.svc.request(1);
    await s.svc.request(2);
    s.advance(THROUGHPUT_AGING_MS);
    await s.svc.request(3);
    await s.finish(0, ok(record({ pr: 1, headSha: sha('1') })));
    expect(s.svc.snapshot().inFlight?.pr).toBe(2);
  });

  it('a restore whose PR view cannot be read keeps the saved label level; a readable view re-reads it', async () => {
    const s = setup({ views: { 1: view({ headRefOid: sha('1') }), 2: labelled('2'), 3: labelled('3') } });
    for (const pr of [1, 2, 3]) await s.svc.request(pr);
    const saved = JSON.parse(fs.readFileSync(s.svc.queuePath, 'utf-8')) as { entries: Array<{ pr: number; priority?: number }> };
    expect(saved.entries.find((e) => e.pr === 2)?.priority).toBe(QUEUE_PRIORITY.mergeThroughput);
    expect(saved.entries.find((e) => e.pr === 1)?.priority).toBeUndefined();
    s.alive.clear();
    // PR 2's view is unreadable at boot; PR 3's label was removed meanwhile.
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view({ headRefOid: sha('1') }), 3: view({ headRefOid: sha('3') }) } });
    await s2.svc.boot();
    const pri = Object.fromEntries(s2.svc.snapshot().queue.map((e) => [e.pr, e.priority]));
    expect(pri).toMatchObject({ 2: QUEUE_PRIORITY.mergeThroughput, 3: QUEUE_PRIORITY.ordinary });
  });

  it('adding the label to an already-queued PR raises it in place; removing it lowers it', async () => {
    const s = setup({ views: { 1: view({ headRefOid: sha('1') }), 2: view({ headRefOid: sha('2') }), 3: view({ headRefOid: sha('3') }) } });
    for (const pr of [1, 2, 3]) await s.svc.request(pr);
    s.views[3] = labelled('3');
    expect(await s.svc.request(3)).toMatchObject({ ok: true, status: 'already-queued' });
    await s.finish(0, ok(record({ pr: 1, headSha: sha('1') })));
    expect(s.svc.snapshot().inFlight?.pr).toBe(3);
    s.views[2] = labelled('2');
    await s.svc.request(2);
    s.views[2] = view({ headRefOid: sha('2') });
    await s.svc.request(2);
    expect(s.svc.snapshot().queue.find((e) => e.pr === 2)?.priority).toBe(QUEUE_PRIORITY.ordinary);
  });
});

describe('keys and execution dedupe', () => {
  it('a success record answers a repeat request without a run', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.finish(0, ok(record()));
    expect(await s.svc.request(1)).toMatchObject({ ok: true, status: 'recorded' });
    expect(s.spawned).toHaveLength(1);
  });

  it('a second PR with the same head and base gets a derived record, not a second run', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefName: 'echo/y' }) } });
    await s.svc.request(1);
    await s.svc.request(2); // queued behind the same execution
    await s.finish(0, ok(record()));
    expect(s.spawned).toHaveLength(1);
    expect(s.svc.getRecord(2, sha('a'), 'main')).toMatchObject({ pr: 2, outcome: 'success' });
    const s3 = await s.svc.request(2);
    expect(s3).toMatchObject({ status: 'recorded' });
  });

  it('a retargeted PR (new baseRefName) has no matching record and is verified on its own', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.finish(0, ok(record()));
    s.views[1] = view({ baseRefName: 'release', baseRefOid: sha('c') });
    expect(await s.svc.request(1)).toMatchObject({ status: 'queued' });
    expect(s.svc.getRecord(1, sha('a'), 'release')).toBeNull();
  });
});

describe('retry table', () => {
  it('an error re-runs once automatically, then stays until someone asks', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.finish(0, ok(record({ outcome: 'error', errorStep: 'npm-ci', mergeTree: '' })));
    expect(s.spawned).toHaveLength(2);
    await s.finish(1, ok(record({ outcome: 'error', errorStep: 'npm-ci', mergeTree: '' })));
    expect(s.spawned).toHaveLength(2);
    expect(s.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('error');
    // A non-explicit (watcher) request leaves it; an explicit one re-runs.
    expect(await s.svc.request(1, { explicit: false })).toMatchObject({ status: 'recorded' });
    expect(await s.svc.request(1)).toMatchObject({ status: 'queued' });
    expect(s.spawned).toHaveLength(3);
  });

  it('a crash without a result is an error record with step crash, auto-retried once', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.finish(0, null);
    expect(s.records[0]).toMatchObject({ outcome: 'error', errorStep: 'crash' });
    expect(s.spawned).toHaveLength(2);
  });

  it('a failure re-runs only on an explicit request against a new base, once per base', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.finish(0, ok(record({ outcome: 'failure' })));
    expect(await s.svc.request(1)).toMatchObject({ status: 'recorded' }); // same base
    s.views[1] = view({ baseRefOid: sha('c') });
    expect(await s.svc.request(1, { explicit: false })).toMatchObject({ status: 'recorded' }); // not asked
    expect(await s.svc.request(1)).toMatchObject({ status: 'queued' }); // asked, new base
    await s.finish(1, ok(record({ outcome: 'failure', baseSha: sha('c') })));
    expect(await s.svc.request(1)).toMatchObject({ status: 'recorded' }); // same new base again
    expect(s.spawned).toHaveLength(2);
  });

  it('a failure re-runs when the head moves', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.finish(0, ok(record({ outcome: 'failure' })));
    s.views[1] = view({ headRefOid: sha('e') });
    expect(await s.svc.request(1, { explicit: false })).toMatchObject({ status: 'queued' });
  });

  it('a requeue result (capacity) is not an attempt and keeps the queue position', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    s.setHolders([999]);
    await s.finish(0, { kind: 'requeue', reason: 'foreign-suite-wait-exceeded', overlaps: [] });
    expect(s.spawned).toHaveLength(1); // a foreign suite is still there: nothing starts
    const q = s.svc.snapshot().queue;
    expect(q.map((e) => e.pr)).toEqual([1, 2]);
    expect(q[0].attempts).toBe(0);
    s.setHolders([]);
    await s.svc.tick();
    expect(s.spawned).toHaveLength(2);
    expect(s.spawned[1].args.join(' ')).toContain('--input');
    expect(s.records).toHaveLength(0);
  });
});

describe('single flight and starvation', () => {
  it('keeps renewing the next suite slot through child preparation, then releases it on exit', async () => {
    const s = setup({ views: { 1: view() } });
    s.setHolders([4242]);
    await s.svc.request(1);
    expect(s.priorities.at(-1)).toBe(true);
    expect(s.spawned).toHaveLength(0);
    s.setHolders([]);
    await s.svc.tick();
    expect(s.spawned).toHaveLength(1);
    expect(s.priorities.at(-1)).toBe(true);
    await s.svc.tick();
    expect(s.priorities.at(-1)).toBe(true);
    // Another holder does not complete the handoff; the child's own PID does.
    s.setHolders([4242]);
    await s.svc.tick();
    expect(s.priorities.at(-1)).toBe(true);
    s.setHolders([s.spawned[0].pid]);
    await s.svc.tick();
    expect(s.priorities.at(-1)).toBe(false);
    await s.finish(0, ok(record()));
    expect(s.priorities.at(-1)).toBe(false);
  });

  it('keeps the next-slot claim while one verify holds the only suite slot and another is queued', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('b') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    expect(s.spawned).toHaveLength(1);
    s.setHolders([s.spawned[0].pid]);
    await s.svc.tick();
    expect(s.priorities.at(-1)).toBe(true);
  });

  it('leaves a spare suite slot available when the host cap exceeds one', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('b') }) }, suiteCap: 2 });
    await s.svc.request(1);
    await s.svc.request(2);
    s.setHolders([s.spawned[0].pid]);
    await s.svc.tick();
    expect(s.priorities.at(-1)).toBe(false);
  });

  it('clears the claim when shutdown stops the queued verifier', async () => {
    const s = setup({ views: { 1: view() } });
    s.setHolders([4242]);
    await s.svc.request(1);
    s.svc.shutdown();
    expect(s.priorities.at(-1)).toBe(false);
  });

  it('clears the claim if the queued verifier is held by a changed installed version', async () => {
    const s = setup({ views: { 1: view() } });
    s.setHolders([4242]);
    await s.svc.request(1);
    expect(s.priorities.at(-1)).toBe(true);
    s.setDiskVersion('vh3:changed');
    await s.svc.tick();
    expect(s.priorities.at(-1)).toBe(false);
  });

  it('does not start while a foreign full suite holds the slot; starts once it is gone', async () => {
    const s = setup({ views: { 1: view() } });
    s.setHolders([4242]);
    await s.svc.request(1);
    expect(s.spawned).toHaveLength(0);
    const audit = fs.readFileSync(s.svc.auditPath, 'utf-8');
    expect(audit).toContain('"event":"overlap"');
    s.setHolders([]);
    await s.svc.tick();
    expect(s.spawned).toHaveLength(1);
  });

  it('raises local-verify:starved once when the oldest entry has waited over 3 hours', async () => {
    const s = setup({ views: { 1: view() } });
    s.setHolders([4242]);
    await s.svc.request(1);
    s.advance(LOCAL_VERIFY_LIMITS.starvedAfterMs - 1000);
    await s.svc.tick();
    expect(s.starved).toHaveLength(0);
    s.advance(2000);
    await s.svc.tick();
    await s.svc.tick();
    expect(s.starved).toEqual([{ pr: 1, headSha: sha('a'), waitedMs: LOCAL_VERIFY_LIMITS.starvedAfterMs + 1000, interruptions: 0, reason: 'waited' }]);
  });
});

describe('journal and boot rebuild', () => {
  it('the completion path journals every record; boot keeps only matching version + policy + open PR', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.finish(0, ok(record()));
    const lines = fs.readFileSync(s.svc.journalPath, 'utf-8').trim().split('\n');
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]).source).toBe('run');
    // Append foreign-version, foreign-policy, closed-PR and open-PR entries.
    const extra = [
      record({ pr: 2, verifierVersion: '0.9.0' }),
      record({ pr: 3, policyHash: 'x'.repeat(64) }),
      record({ pr: 4 }),
      record({ pr: 5, headSha: sha('e') }),
    ].map((r) => JSON.stringify({ v: 1, writtenAt: new Date().toISOString(), record: r }));
    fs.appendFileSync(s.svc.journalPath, extra.join('\n') + '\n{torn');

    // A fresh service (a restart) over the same state dir.
    const svc2 = setup({ stateDir: s.stateDir, open: { 4: false } }).svc;
    const res = await svc2.rebuildIndex();
    expect(res).toMatchObject({ loaded: 2, skippedVersion: 2, skippedClosed: 1 });
    expect(svc2.getRecord(1, sha('a'), 'main')).not.toBeNull();
    expect(svc2.getRecord(5, sha('e'), 'main')).not.toBeNull();
    expect(svc2.getRecord(2, sha('a'), 'main')).toBeNull();
    expect(svc2.getRecord(3, sha('a'), 'main')).toBeNull();
    expect(svc2.getRecord(4, sha('a'), 'main')).toBeNull();
    // The torn line was dropped by compaction; closed PR 4 is kept (within 14 days).
    const compacted = fs.readFileSync(svc2.journalPath, 'utf-8').trim().split('\n').map((l) => JSON.parse(l));
    const after = compacted.map((line) => line.record.pr);
    expect(after.sort()).toEqual([1, 2, 3, 4, 5]);
    expect(compacted.find((line) => line.record.pr === 1).source).toBe('run');
  });

  it('a closed PR record is dropped from the journal 14 days after it was first seen closed; cap 500', async () => {
    const s = setup({ open: { 7: false } });
    fs.mkdirSync(path.dirname(s.svc.journalPath), { recursive: true });
    const many = Array.from({ length: 510 }, (_, i) => JSON.stringify({ v: 1, writtenAt: new Date(1_700_000_000_000 + i).toISOString(), record: record({ pr: 100 + i }) }));
    many.push(JSON.stringify({ v: 1, writtenAt: new Date(1_800_000_000_000).toISOString(), record: record({ pr: 7 }) }));
    fs.writeFileSync(s.svc.journalPath, many.join('\n') + '\n');
    await s.svc.rebuildIndex();
    let prs = fs.readFileSync(s.svc.journalPath, 'utf-8').trim().split('\n').map((l) => JSON.parse(l).record.pr);
    expect(prs).toHaveLength(500);
    expect(prs).toContain(7);
    s.advance(LOCAL_VERIFY_LIMITS.retentionAfterCloseMs + 1);
    await s.svc.rebuildIndex();
    prs = fs.readFileSync(s.svc.journalPath, 'utf-8').trim().split('\n').map((l) => JSON.parse(l).record.pr);
    expect(prs).not.toContain(7);
  });
});

describe('in-flight protocol at boot', () => {
  const intent = (over: Partial<InFlightIntent> = {}): InFlightIntent => ({
    pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', attemptToken: 'ab'.repeat(16),
    startedAt: 0, pid: 7001, pgid: 7001, ...over,
  });
  const write = (s: ReturnType<typeof setup>, i: InFlightIntent) => {
    fs.mkdirSync(path.dirname(s.intentPath), { recursive: true });
    fs.writeFileSync(s.intentPath, JSON.stringify(i));
  };

  it('a pid-less intent is cleared', async () => {
    const s = setup();
    write(s, intent({ pid: null, pgid: null }));
    expect(await s.svc.reapOrphan()).toBe('cleared-pidless');
    expect(fs.existsSync(s.intentPath)).toBe(false);
  });

  it('a recorded group that is gone is cleared without a kill', async () => {
    const s = setup();
    write(s, intent());
    expect(await s.svc.reapOrphan()).toBe('gone');
    expect(s.kills).toHaveLength(0);
  });

  it('a live group is killed only after its attempt token is corroborated on argv', async () => {
    const s = setup();
    const i = intent();
    write(s, i);
    s.alive.add(7001);
    s.procArgs.set(7001, `node runVerifyMain.js --input x --result y --attempt-token ${i.attemptToken}`);
    expect(await s.svc.reapOrphan()).toBe('reaped');
    expect(s.kills).toEqual([{ pgid: 7001, signal: 'SIGKILL' }]);
    expect(fs.existsSync(s.intentPath)).toBe(false);
  });

  it('an uncorroborated live group is kept, audited orphan-reap-incomplete, and blocks new runs until it is gone', async () => {
    const s = setup({ views: { 1: view() } });
    write(s, intent());
    s.alive.add(7001);
    s.procArgs.set(7001, 'some unrelated process');
    await s.svc.boot();
    expect(s.kills).toHaveLength(0);
    expect(fs.existsSync(s.intentPath)).toBe(true);
    expect(fs.readFileSync(s.svc.auditPath, 'utf-8')).toContain('orphan-reap-incomplete');
    expect(s.svc.snapshot().blocked).toBe(true);
    await s.svc.request(1);
    expect(s.spawned).toHaveLength(0);
    s.alive.delete(7001);
    await s.svc.tick();
    expect(s.svc.snapshot().blocked).toBe(false);
    expect(s.spawned).toHaveLength(1);
  });
});

// ── Restart safety (2026-10-22: three releases, each auto-update restart lost work) ──

import { AutoUpdater } from '../../../src/core/AutoUpdater.js';
import type { UpdateChecker } from '../../../src/core/UpdateChecker.js';
import type { StateManager } from '../../../src/core/StateManager.js';
import { restartHoldUntil } from '../../../src/localVerify/LocalVerifyService.js';
import { registerLocalVerifyRestartHold } from '../../../src/localVerify/localVerifyWiring.js';
import { LOCAL_VERIFY_DEADLINES } from '../../../src/localVerify/policy.js';
import { computeVerifierVersion } from '../../../src/localVerify/verifierVersion.js';
import { vi } from 'vitest';

/**
 * A restart that goes ahead pauses 2 s before the AutoUpdater writes the request. Only that pause is cut;
 * every other timer keeps its real length. Restore it when the case ends.
 */
function skipRestartPause() {
  const realTimeout = globalThis.setTimeout;
  return vi.spyOn(globalThis, 'setTimeout').mockImplementation(((callback: (...args: unknown[]) => void, delay?: number, ...args: unknown[]) =>
    realTimeout(callback, delay === 2_000 ? 0 : delay, ...args)) as typeof setTimeout);
}

describe('restart hold', () => {
  const H = 3_600_000;
  it('holds while a verify runs, until the run ceiling (active budget + two in-place waits), capped by max deferral', async () => {
    const s = setup({ views: { 1: view() } });
    expect(s.svc.restartHolds(4 * H)).toEqual([]);
    await s.svc.request(1);
    const ceiling = Date.parse('2026-10-21T12:00:00.000Z') + LOCAL_VERIFY_DEADLINES.totalActiveMs + 2 * LOCAL_VERIFY_LIMITS.waitInPlaceMs;
    expect(s.svc.restartHolds(4 * H)).toEqual([{ name: 'local-verify:pr-1', until: ceiling, reason: expect.stringContaining('PR #1') }]);
    s.advance(60_000);
    expect(s.svc.restartHolds(10 * 60_000)[0].until).toBe(Date.parse('2026-10-21T12:00:00.000Z') + 60_000 + 10 * 60_000);
    await s.finish(0, ok(record()));
    expect(s.svc.restartHolds(4 * H)).toEqual([]);
    expect(restartHoldUntil(0, 0, 4 * H)).toBe(LOCAL_VERIFY_DEADLINES.totalActiveMs + 2 * LOCAL_VERIFY_LIMITS.waitInPlaceMs);
  });

  it('retains the child preflight allowance when the live mode changes during an update wait', async () => {
    const s = setup({ views: { 1: view() } });
    s.svc.setPreflightMode(() => 'observe');
    await s.svc.request(1);
    const startedAt = Date.parse('2026-10-21T12:00:00.000Z');
    const fullCeiling = startedAt + LOCAL_VERIFY_DEADLINES.totalActiveMs + 2 * LOCAL_VERIFY_LIMITS.waitInPlaceMs;
    expect(s.svc.restartHolds(4 * H)[0].until).toBe(fullCeiling + 90_000);
    s.svc.setPreflightMode(() => 'off');
    expect(s.svc.restartHolds(4 * H)[0].until).toBe(fullCeiling + 90_000);
    await s.finish(0, ok(record()));
  });

  describe('through the real AutoUpdater', () => {
    let tmp: string;
    const checker = () => ({ getInstalledVersion: vi.fn().mockReturnValue('0.9.8'), check: vi.fn(), applyUpdate: vi.fn(), getLastCheck: vi.fn().mockReturnValue(null) } as unknown as UpdateChecker);
    const state = () => ({ get: vi.fn().mockReturnValue(997), set: vi.fn() } as unknown as StateManager);
    const gated = (u: AutoUpdater, bypassWindow: boolean, bypassHolds = false) =>
      (u as unknown as { gatedRestart(v: string, w?: boolean, h?: boolean): Promise<void> })
        .gatedRestart('0.9.9', bypassWindow, bypassHolds);

    it('automatic and manual updates wait for a running verify unless the caller explicitly forces a restart', async () => {
      tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lv-au-')));
      dirs.push(tmp);
      fs.mkdirSync(path.join(tmp, 'state'), { recursive: true });
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      const pause = skipRestartPause();
      try {
        const s = setup({ views: { 1: view() } });
        s.advance(Date.now() - Date.parse('2026-10-21T12:00:00.000Z')); // the AutoUpdater reads the real clock
        await s.svc.request(1);
        const u = new AutoUpdater(checker(), state(), tmp, { preRestartDelaySecs: 0 });
        u.setSessionDeps({ listRunningSessions: () => [] });
        registerLocalVerifyRestartHold(u, s.svc);
        await gated(u, false);
        expect(u.getStatus().restartDeferral).toMatchObject({ active: true, currentBlockers: ['local-verify:pr-1'] });
        expect(fs.existsSync(path.join(tmp, 'state', 'restart-requested.json'))).toBe(false);
        u.stop();
        const m = new AutoUpdater(checker(), state(), tmp, { preRestartDelaySecs: 0 });
        m.setSessionDeps({ listRunningSessions: () => [] });
        registerLocalVerifyRestartHold(m, s.svc);
        await gated(m, true);
        await new Promise((r) => setTimeout(r, 50)); // fixed-wait-ok: observe no restart request while local verification blocks it
        expect(fs.existsSync(path.join(tmp, 'state', 'restart-requested.json'))).toBe(false);
        expect(m.getStatus().restartDeferral?.currentBlockers).toEqual(['local-verify:pr-1']);
        await gated(m, true, true);
        await waitFor(() => fs.existsSync(path.join(tmp, 'state', 'restart-requested.json')), 3000);
        expect(fs.existsSync(path.join(tmp, 'state', 'restart-requested.json'))).toBe(true);
        m.stop();
      } finally {
        pause.mockRestore();
        log.mockRestore();
      }
    });

    it('when the verify ends, a restart deferred on its hold goes ahead at once (no 5-minute wait)', async () => {
      tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lv-au-')));
      dirs.push(tmp);
      fs.mkdirSync(path.join(tmp, 'state'), { recursive: true });
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      // Only setTimeout is moved by hand: setImmediate, file work and Date stay real.
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      try {
        const s = setup({ views: { 1: view() } });
        s.advance(Date.now() - Date.parse('2026-10-21T12:00:00.000Z'));
        await s.svc.request(1);
        const u = new AutoUpdater(checker(), state(), tmp, { preRestartDelaySecs: 0 });
        u.setSessionDeps({ listRunningSessions: () => [] });
        registerLocalVerifyRestartHold(u, s.svc);
        await gated(u, false);
        expect(u.getStatus().restartDeferral).toMatchObject({ active: true, currentBlockers: ['local-verify:pr-1'] });
        await s.finish(0, null); // the verify ends (here as a crash; any end releases the hold)
        // 4.5 s of timer time in small steps, so the file work between two timers can finish.
        for (let moved = 0; moved < 4_500; moved += 100) await vi.advanceTimersByTimeAsync(100);
        await vi.waitFor(() => expect(fs.existsSync(path.join(tmp, 'state', 'restart-requested.json'))).toBe(true), { timeout: 5_000 });
        // The restart went ahead on the run's end, long before the 300 s re-check, exactly once.
        expect(log.mock.calls.some((c) => String(c[0]).includes('restart hold ended — attempting restart for v0.9.9'))).toBe(true);
        expect(u.getStatus().restartDeferral).toBeNull();
        expect(fs.existsSync(path.join(tmp, 'state', 'restart-requested.json'))).toBe(true);
        expect(log.mock.calls.filter((c) => String(c[0]).includes('attempting restart for v0.9.9')).length).toBe(1);
        expect(s.spawned).toHaveLength(1); // nothing new started while the update waited
        u.stop();
      } finally {
        vi.useRealTimers();
        log.mockRestore();
      }
    }, 15_000);
  });
});

describe('run-ended listener', () => {
  it('fires once per run end, and a throwing listener never breaks the run bookkeeping', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    let calls = 0;
    s.svc.setRunEndedListener(() => { calls++; throw new Error('listener broke'); });
    await s.svc.request(1);
    await s.svc.request(2);
    await s.finish(0, null);
    expect(calls).toBe(1);
    expect(s.spawned).toHaveLength(2); // the next run still started
  });
});

describe('shutdown', () => {
  it('cancels the in-flight run, starts nothing new, arms no timer, and puts the entry back at the head of the durable queue', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    s.svc.shutdown();
    expect(s.kills).toEqual([{ pgid: s.spawned[0].pid, signal: 'SIGTERM' }]);
    expect(s.timers).toHaveLength(0);
    await s.finish(0, null); // the child dies of the SIGTERM
    await s.svc.tick();
    expect(s.spawned).toHaveLength(1); // PR 2 did NOT start during shutdown
    expect(s.records).toHaveLength(0);
    expect(s.svc.restartHolds(3_600_000)).toEqual([]);
    expect(await s.svc.request(3)).toEqual({ ok: false, code: 'stopping' });
    const q = JSON.parse(fs.readFileSync(s.svc.queuePath, 'utf-8'));
    // The killed run stays counted (attempt 1) and is recorded as an interruption.
    expect(q.entries.map((e: { pr: number; attempts: number; interruptions?: number }) => [e.pr, e.attempts, e.interruptions ?? 0])).toEqual([[1, 1, 1], [2, 0, 0]]);
    expect(q.entries[0].resumeFirst).toBe(true);
  });
});

describe('decideStarved', () => {
  const H = 60 * 60_000;
  it('by the clock: past starvedAfterMs, once', () => {
    expect(decideStarved({ firstQueuedAt: 0, starvedRaised: false }, 3 * H + 1)).toMatchObject({ raise: true, reason: 'waited' });
    expect(decideStarved({ firstQueuedAt: 0, starvedRaised: false }, 3 * H)).toMatchObject({ raise: false, reason: null });
    expect(decideStarved({ firstQueuedAt: 0, starvedRaised: true }, 9 * H)).toMatchObject({ raise: false });
  });
  it('by interruptions: at INTERRUPTION_LIMITS.starvedAfter, without waiting for the clock', () => {
    expect(INTERRUPTION_LIMITS.starvedAfter).toBe(2);
    expect(decideStarved({ firstQueuedAt: 0, starvedRaised: false, interruptions: 1 }, H)).toMatchObject({ raise: false });
    expect(decideStarved({ firstQueuedAt: 0, starvedRaised: false, interruptions: 2 }, H)).toMatchObject({ raise: true, reason: 'interrupted' });
    expect(decideStarved({ firstQueuedAt: 0, starvedRaised: true, interruptions: 5 }, H)).toMatchObject({ raise: false });
  });
});

describe('interrupted runs (2026-10-26: restarts killed PR 2350 four times with 0 recorded attempts)', () => {
  const watermark = (dir: string, state: 'healthy' | 'main-suspect' | 'main-red') => {
    fs.writeFileSync(path.join(dir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({
      v: 1, machineId: 'm1', state, redHead: state === 'main-red' ? sha('8') : null, lastGreenHead: null, reason: state === 'healthy' ? 'green' : 'boot-unknown', updatedAt: '2026-10-21T00:00:00.000Z',
    }));
  };
  /** Run PR 1, stop the server mid-run, boot a fresh service on the same state dir. */
  const interruptOnce = async (stateDir?: string) => {
    const s = setup({ views: { 1: view() }, ...(stateDir ? { stateDir } : {}) });
    if (stateDir) await s.svc.boot();
    await s.svc.request(1);
    await s.svc.tick();
    s.svc.shutdown();
    await s.finish(s.spawned.length - 1, null);
    return s;
  };

  it('a stop records an interruption and keeps the attempt; the boot restores both', async () => {
    const s = await interruptOnce();
    const audit = fs.readFileSync(s.svc.auditPath, 'utf-8');
    expect(audit).toContain('"event":"interrupted"');
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view() } });
    await s2.svc.boot();
    expect(s2.svc.snapshot().queue[0]).toMatchObject({ pr: 1, attempts: 1, interruptions: 1, resumeFirst: true });
  });

  it('one interruption does not raise starved; the second does, at once, with reason interrupted', async () => {
    const s = await interruptOnce();
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view() } });
    await s2.svc.boot();
    await s2.svc.tick();
    expect(s2.starved).toHaveLength(0);
    await s2.flush(); // a restored entry re-reads its base before it starts
    expect(s2.spawned).toHaveLength(1); // it resumed
    s2.svc.shutdown();
    await s2.finish(0, null);
    const s3 = setup({ stateDir: s.stateDir, views: { 1: view() } });
    await s3.svc.boot();
    await s3.svc.tick();
    expect(s3.starved).toEqual([expect.objectContaining({ pr: 1, interruptions: 2, reason: 'interrupted' })]);
    await s3.svc.tick();
    expect(s3.starved).toHaveLength(1); // once per entry
  });

  it('an interrupted PR starts ahead of a main verify queued at boot (main suspect)', async () => {
    const s = await interruptOnce();
    watermark(s.stateDir, 'main-suspect');
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view() } });
    await s2.svc.boot();
    s2.svc.noteMainHead(sha('9'));
    await s2.svc.settle();
    await s2.svc.tick();
    await s2.flush(); // a restored entry re-reads its base before it starts
    expect(s2.spawned).toHaveLength(1);
    expect(s2.spawned[0].args.join(' ')).not.toContain(sha('9'));
    expect(s2.svc.snapshot().inFlight).toMatchObject({ pr: 1 });
    expect(s2.svc.snapshot().queue.map((e) => e.kind ?? e.pr)).toEqual(['main']);
  });

  it('without an interruption, the same boot starts main first (the suspect repair path is unchanged)', async () => {
    const s = setup({ views: { 1: view() } });
    s.setHolders([1]); // queued, never started
    await s.svc.request(1);
    s.svc.shutdown();
    watermark(s.stateDir, 'main-suspect');
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view() } });
    await s2.svc.boot();
    s2.svc.noteMainHead(sha('9'));
    await s2.svc.settle();
    await s2.svc.tick();
    expect(s2.svc.snapshot().inFlight).toMatchObject({ kind: 'main' });
  });

  it('with main known red, main keeps priority even over an interrupted PR', async () => {
    const s = await interruptOnce();
    watermark(s.stateDir, 'main-red');
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view() } });
    await s2.svc.boot();
    s2.svc.noteMainHead(sha('9'));
    await s2.svc.settle();
    await s2.svc.tick();
    expect(s2.svc.snapshot().inFlight).toMatchObject({ kind: 'main' });
  });

  it('resumeFirst is cleared once it starts (it does not keep jumping ahead)', async () => {
    const s = await interruptOnce();
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view() } });
    await s2.svc.boot();
    await s2.svc.tick();
    await s2.flush(); // a restored entry re-reads its base before it starts
    expect(s2.spawned).toHaveLength(1);
    const saved = JSON.parse(fs.readFileSync(s2.svc.queuePath, 'utf-8'));
    expect(saved.entries[0].resumeFirst).toBeUndefined();
    expect(saved.entries[0].interruptions).toBe(1);
  });

  it('a twice-interrupted PR alarms at boot, before a main observation can start it ahead of the first tick', async () => {
    const s = await interruptOnce();
    const s2 = await interruptOnce(s.stateDir);
    const s3 = setup({ stateDir: s2.stateDir, views: { 1: view() } });
    await s3.svc.boot();
    expect(s3.starved).toEqual([expect.objectContaining({ pr: 1, interruptions: 2, reason: 'interrupted' })]);
    expect(JSON.parse(fs.readFileSync(s3.svc.queuePath, 'utf-8')).entries[0]).toMatchObject({ pr: 1, starvedRaised: true });
    s3.svc.noteMainHead(sha('9')); // pumps at once: the interrupted PR starts before any tick
    await s3.svc.settle();
    await s3.flush(); // a restored entry re-reads its base before it starts
    expect(s3.svc.snapshot().inFlight).toMatchObject({ pr: 1 });
    await s3.svc.tick();
    expect(s3.starved).toHaveLength(1); // once
  });

  it('the running entry is part of the starved check (an entry that reached two interruptions while in flight)', async () => {
    const s = await interruptOnce();
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view() } });
    await s2.svc.boot();
    await s2.svc.tick();
    await s2.flush(); // a restored entry re-reads its base before it starts
    expect(s2.svc.snapshot().inFlight).toMatchObject({ pr: 1 });
    // Simulate the count crossing the threshold while it runs (a second interruption recorded on the live entry).
    const live = (s2.svc as unknown as { inFlight: { entry: { interruptions?: number } } }).inFlight.entry;
    live.interruptions = 2;
    await s2.svc.tick();
    expect(s2.starved).toEqual([expect.objectContaining({ pr: 1, interruptions: 2 })]);
  });

  it('a push while an interrupted PR waits keeps its turn (resumeFirst) and starts its interruptions over', async () => {
    const s = await interruptOnce();
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view() } });
    s2.setHolders([1]); // a foreign suite holds the slot: nothing starts, the entry stays queued
    await s2.svc.boot();
    s2.views[1] = view({ headRefOid: sha('c') });
    await s2.svc.request(1); // the new head takes the old entry's slot
    const e = s2.svc.snapshot().queue.find((q) => q.pr === 1)!;
    expect(e).toMatchObject({ headSha: sha('c'), resumeFirst: true });
    expect(e.interruptions).toBeUndefined();
  });

  it('a second unclean exit raises starved before the entry is dropped with its error record', async () => {
    const s = setup({ views: { 1: view() } });
    fs.writeFileSync(s.svc.queuePath, JSON.stringify({ v: 1, entries: [{ pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', firstQueuedAt: Date.parse('2026-10-21T11:00:00.000Z'), attempts: 2, errorRetries: 1, starvedRaised: false, interruptions: 1, inFlight: true }] }));
    await s.svc.boot();
    expect(s.svc.snapshot().queue).toHaveLength(0);
    expect(s.svc.getRecord(1, sha('a'), 'main')).toMatchObject({ outcome: 'error', errorStep: 'server-restarted' });
    expect(s.starved).toEqual([expect.objectContaining({ pr: 1, interruptions: 2, reason: 'interrupted' })]);
  });

  it('an unclean exit (server died mid-run) also counts as an interruption', async () => {
    const s = setup({ views: { 1: view() } });
    fs.writeFileSync(s.svc.queuePath, JSON.stringify({ v: 1, entries: [{ pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', firstQueuedAt: Date.parse('2026-10-21T11:00:00.000Z'), attempts: 1, errorRetries: 0, starvedRaised: false, inFlight: true }] }));
    await s.svc.boot();
    expect(s.svc.snapshot().queue[0]).toMatchObject({ pr: 1, interruptions: 1, resumeFirst: true, errorRetries: 1 });
  });
});

describe('durable queue', () => {
  it('persists every change and restores at boot, dropping closed PRs and moved heads', async () => {
    const views = { 1: view(), 2: view({ headRefOid: sha('c') }), 3: view({ headRefOid: sha('e') }), 4: view({ headRefOid: sha('f') }) };
    const s = setup({ views });
    for (const pr of [1, 2, 3, 4]) await s.svc.request(pr);
    s.advance(1000);
    const saved = JSON.parse(fs.readFileSync(s.svc.queuePath, 'utf-8'));
    expect(saved.entries.map((e: { pr: number }) => e.pr)).toEqual([1, 2, 3, 4]); // in-flight first
    // Crash: no shutdown; PR 1's child is gone by the next boot.
    s.alive.clear();
    const s2 = setup({ stateDir: s.stateDir, views: { ...views, 3: view({ headRefOid: sha('9') }) }, open: { 4: false } });
    await s2.svc.boot();
    const q = s2.svc.snapshot().queue.map((e) => [e.pr, e.headSha]);
    expect(q).toEqual([[1, sha('a')], [2, sha('c')]]); // 3 head moved, 4 closed
    expect(s2.svc.snapshot().queue[0].firstQueuedAt).toBe(saved.entries[0].firstQueuedAt);
    await s2.svc.tick();
    await s2.flush(); // a restored entry re-reads its base before it starts
    expect(s2.spawned).toHaveLength(1);
    expect(s2.spawned[0].args.join(' ')).toContain('--input');
  });

  it('restored entries wait for the orphan reap before starting', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1); // in flight, intent written
    const pgid = s.spawned[0].pid;
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view() } });
    s2.alive.add(pgid); // the old group still runs; its identity is unconfirmed
    await s2.svc.boot();
    await s2.svc.tick();
    await s2.flush(); // a restored start is async now: without this the next line could not fail
    expect(s2.svc.snapshot().blocked).toBe(true);
    expect(s2.svc.snapshot().queue.map((e) => e.pr)).toEqual([1]);
    expect(s2.spawned).toHaveLength(0);
    s2.alive.delete(pgid);
    await s2.svc.tick();
    await s2.flush(); // a restored entry re-reads its base before it starts
    expect(s2.spawned).toHaveLength(1);
  });

  it('priority admission rechecks a stored success only after its base moves', async () => {
    const views = { 1: view() };
    const s = setup({ views });
    s.svc.setQueueControlsEnabled(() => true);
    await s.svc.request(1);
    await s.finish(0, ok(record()));
    const front = () => s.svc.operatorFront({ pr: 1, by: 'throughput', reason: 'recover verdict after lease change' });
    expect(await front()).toMatchObject({ ok: true, status: 'recorded' });
    views[1] = view({ baseRefOid: sha('c') });
    expect(await s.svc.request(1)).toMatchObject({ ok: true, status: 'recorded' });
    expect(await front()).toMatchObject({ ok: true, status: 'admitted' });
    await s.flush();
    expect(s.spawned).toHaveLength(2);
    expect(s.svc.getRecord(1, sha('a'), 'main')).toBeNull();
    expect(await front()).toMatchObject({ ok: true, status: 'running' });
    expect(s.spawned).toHaveLength(2);
  });

  it('restores a queued replacement after restart without reusing the old-base verdict', async () => {
    const views = { 1: view() };
    const first = setup({ views });
    first.svc.setQueueControlsEnabled(() => true);
    await first.svc.request(1);
    await first.finish(0, ok(record()));
    views[1] = view({ baseRefOid: sha('c') });
    first.setHolders([999]);
    await first.svc.operatorFront({ pr: 1, by: 'throughput', reason: 'replace prior-base run' });
    expect(first.svc.snapshot().queue).toHaveLength(1);
    await first.svc.operatorHold({ pr: 1, by: 'throughput', reason: 'pause replacement' });
    expect(first.svc.getRecord(1, sha('a'), 'main')).toBeNull();
    await first.svc.operatorRelease({ pr: 1, by: 'throughput' });

    const restarted = setup({ stateDir: first.stateDir, views });
    restarted.setHolders([999]);
    restarted.svc.setQueueControlsEnabled(() => true);
    await restarted.svc.boot();
    expect(restarted.svc.snapshot().queue).toEqual([expect.objectContaining({ pr: 1, baseSha: sha('c') })]);
    expect(restarted.svc.getRecord(1, sha('a'), 'main')).toBeNull();
  });

  it('preserves a changed-base front placed while the PR is already held', async () => {
    const views = { 1: view() };
    const s = setup({ views });
    s.svc.setQueueControlsEnabled(() => true);
    await s.svc.request(1);
    await s.finish(0, ok(record()));
    views[1] = view({ baseRefOid: sha('c') });
    s.setHolders([999]);
    await s.svc.operatorHold({ pr: 1, by: 'throughput', reason: 'pause' });
    expect(await s.svc.operatorFront({ pr: 1, by: 'throughput', reason: 'new base' })).toMatchObject({ status: 'held' });
    expect(await s.svc.operatorRelease({ pr: 1, by: 'throughput' })).toMatchObject({ placed: 'queue' });
    expect(s.svc.snapshot().queue).toEqual([expect.objectContaining({ pr: 1, baseSha: sha('c') })]);
  });

  it('withdraws an explicit replacement when unfront runs during the PR lookup', async () => {
    const views = { 1: view() };
    let delay: Promise<void> | undefined;
    const s = setup({ views, beforePrView: async () => { await delay; } });
    s.svc.setQueueControlsEnabled(() => true);
    await s.svc.request(1);
    await s.finish(0, ok(record()));
    views[1] = view({ baseRefOid: sha('c') });
    let resume!: () => void;
    delay = new Promise<void>((resolve) => { resume = resolve; });
    const pending = s.svc.operatorFront({ pr: 1, by: 'throughput', reason: 'new base' });
    await s.flush();
    expect(s.svc.operatorUnfront({ pr: 1, by: 'throughput' })).toMatchObject({ ok: true });
    resume();
    expect(await pending).toMatchObject({ status: 'recorded' });
    expect(s.spawned).toHaveLength(1);
    expect(s.svc.snapshot().queue).toHaveLength(0);
  });

  it('a restored entry already recorded green is not re-queued', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    await s.finish(0, ok(record()));
    // PR 2 now in flight; a crash leaves it in the queue file.
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    await s2.svc.boot();
    expect(s2.svc.snapshot().queue.map((e) => e.pr)).toEqual([2]);
  });
});

// ── Second pass (2026-10-22): indefinite hold, crash re-run loop, restore race, version hash, corrupt queue, write-on-change ──

import { decideUpdatePause, UPDATE_PAUSE_MAX_MS, type UpdatePendingState } from '../../../src/localVerify/LocalVerifyService.js';
import { updatePendingFromAutoUpdater } from '../../../src/localVerify/localVerifyWiring.js';
import { localImportGraph } from '../../../src/localVerify/verifierVersion.js';
import { checkVerifierVersion, main as runVerifyMainEntry } from '../../../src/localVerify/runVerifyMain.js';

const T0 = Date.parse('2026-10-21T12:00:00.000Z');

describe('rule (b): a pending update pauses NEW starts so the queue cannot hold updates forever', () => {
  const pending = (over: Partial<UpdatePendingState> = {}): UpdatePendingState => ({ pending: true, pendingSinceMs: T0, otherBlockers: false, ...over });

  it('decideUpdatePause: both sides of every condition', () => {
    expect(decideUpdatePause(null, T0)).toBe(false);
    expect(decideUpdatePause(pending({ pending: false }), T0)).toBe(false);
    expect(decideUpdatePause(pending({ otherBlockers: true }), T0)).toBe(false);
    expect(decideUpdatePause(pending(), T0 + UPDATE_PAUSE_MAX_MS)).toBe(true);
    expect(decideUpdatePause(pending(), T0 + UPDATE_PAUSE_MAX_MS + 1)).toBe(false);
    expect(decideUpdatePause(pending({ pendingSinceMs: null }), T0 + 10 * UPDATE_PAUSE_MAX_MS)).toBe(true);
  });

  it('updatePendingFromAutoUpdater reads autoApply, pendingUpdate, coalescingUntil and the other blockers', () => {
    const base = { config: { autoApply: true }, pendingUpdate: null, coalescingUntil: null, pendingUpdateDetectedAt: '2026-10-21T12:00:00.000Z' };
    expect(updatePendingFromAutoUpdater({ ...base, pendingUpdate: '1.3.1395' }, [])).toEqual({ pending: true, pendingSinceMs: T0, otherBlockers: false });
    expect(updatePendingFromAutoUpdater({ ...base, coalescingUntil: '2026-10-21T12:10:00.000Z' }, []).pending).toBe(true);
    expect(updatePendingFromAutoUpdater({ ...base, coalescingUntil: 'notified' }, []).pending).toBe(false);
    expect(updatePendingFromAutoUpdater({ ...base, config: { autoApply: false }, pendingUpdate: '1.3.1395' }, []).pending).toBe(false);
    expect(updatePendingFromAutoUpdater({ ...base, pendingUpdate: 'x' }, ['hold:local-verify:pr-1']).otherBlockers).toBe(false);
    expect(updatePendingFromAutoUpdater({ ...base, pendingUpdate: 'x' }, ['echo-topic-123', 'hold:local-verify:pr-1']).otherBlockers).toBe(true);
    expect(updatePendingFromAutoUpdater({ ...base, pendingUpdate: 'x' }, ['hold:pairing-invite:ab']).otherBlockers).toBe(true);
    expect(updatePendingFromAutoUpdater({ ...base, pendingUpdate: 'x' }, null).otherBlockers).toBe(true);
  });

  it('the running verify finishes, the next does not start while the update waits only on us; starts resume after 120 min', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    let state: UpdatePendingState | null = null;
    s.svc.setUpdatePendingProvider(() => state);
    await s.svc.request(1);
    await s.svc.request(2);
    state = pending();
    await s.finish(0, ok(record()));
    await s.svc.tick();
    expect(s.spawned).toHaveLength(1); // PR 2 waits: the restart can go ahead
    expect(s.svc.restartHolds(4 * 3_600_000)).toEqual([]);
    s.advance(UPDATE_PAUSE_MAX_MS + 1);
    await s.svc.tick();
    await s.flush(); // it waited past the pre-start window: the open/base check runs first
    expect(s.spawned).toHaveLength(2);
  });

  it('the Line Steward\'s pause closes new starts through the same seam and releases them when cleared', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    let paused = true;
    s.svc.setStewardPause(() => paused);
    await s.svc.request(1);
    await s.svc.tick();
    expect(s.spawned).toHaveLength(0); // admission closed: the steward is at its idle point
    expect(s.svc.restartHolds(4 * 3_600_000)).toEqual([]); // nothing in flight: drained
    paused = false;
    await s.svc.tick();
    await s.flush();
    expect(s.spawned).toHaveLength(1);
    // A steward pause that throws never pauses the line by accident.
    s.svc.setStewardPause(() => { throw new Error('steward gone'); });
    await s.svc.request(2);
    await s.finish(0, ok(record()));
    await s.svc.tick();
    await s.flush();
    expect(s.spawned).toHaveLength(2);
  });

  it('starts are not paused when something else delays the restart anyway', async () => {
    const s = setup({ views: { 1: view() } });
    s.svc.setUpdatePendingProvider(() => pending({ otherBlockers: true }));
    await s.svc.request(1);
    expect(s.spawned).toHaveLength(1);
  });

  it('time paused for a pending update never counts toward starved', async () => {
    const s = setup({ views: { 1: view() } });
    s.svc.setUpdatePendingProvider(() => pending({ pendingSinceMs: null }));
    await s.svc.request(1);
    expect(s.spawned).toHaveLength(0);
    for (let i = 0; i < 8; i++) { s.advance(30 * 60_000); await s.svc.tick(); } // 4 h paused
    expect(s.starved).toHaveLength(0);
    s.svc.setUpdatePendingProvider(() => null);
    s.setHolders([4242]); // now a plain capacity wait, which does count
    for (let i = 0; i < 8; i++) { s.advance(30 * 60_000); await s.svc.tick(); }
    expect(s.starved).toHaveLength(1);
  });
});

describe('unclean exit: the restored in-flight entry counts one error retry, then stops', () => {
  const writeQueue = (dir: string, entries: unknown[]) => {
    fs.mkdirSync(path.join(dir, 'state', 'local-verify'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'state', 'local-verify', 'queue.json'), JSON.stringify({ v: 1, entries }));
  };
  const e = (over: Record<string, unknown> = {}) => ({ pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', firstQueuedAt: T0, attempts: 1, errorRetries: 0, starvedRaised: false, ...over });

  it('the running entry is written with an inFlight marker; a clean shutdown re-queues it unmarked', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    expect(JSON.parse(fs.readFileSync(s.svc.queuePath, 'utf-8')).entries[0]).toMatchObject({ pr: 1, inFlight: true });
    s.svc.shutdown();
    expect(JSON.parse(fs.readFileSync(s.svc.queuePath, 'utf-8')).entries[0].inFlight).toBeUndefined();
  });

  it('first unclean exit: restored as one error retry', async () => {
    const s = setup({ views: { 1: view() } });
    writeQueue(s.stateDir, [e({ inFlight: true })]);
    await s.svc.boot();
    expect(s.svc.snapshot().queue[0]).toMatchObject({ pr: 1, errorRetries: 1 });
  });

  it('past the limit: no re-run; an error record with errorStep server-restarted', async () => {
    const s = setup({ views: { 1: view() } });
    writeQueue(s.stateDir, [e({ inFlight: true, errorRetries: 1 })]);
    await s.svc.boot();
    await s.svc.tick();
    expect(s.svc.snapshot().queue).toHaveLength(0);
    expect(s.spawned).toHaveLength(0);
    expect(s.svc.getRecord(1, sha('a'), 'main')).toMatchObject({ outcome: 'error', errorStep: 'server-restarted' });
  });

  it('an unmarked entry restores with its counters unchanged', async () => {
    const s = setup({ views: { 1: view() } });
    writeQueue(s.stateDir, [e({ errorRetries: 1 })]);
    await s.svc.boot();
    expect(s.svc.snapshot().queue[0]).toMatchObject({ pr: 1, errorRetries: 1 });
  });
});

describe('restore race', () => {
  it('a POST during the restore waits behind it; queue.json never loses unrestored entries', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }), 5: view({ headRefOid: sha('e') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    s.alive.clear();
    // A fresh service whose GitHub reads are slow during restore.
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view(), 2: view({ headRefOid: sha('c') }), 5: view({ headRefOid: sha('e') }) } });
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const svc2 = s2.svc as unknown as { seams: LocalVerifyServiceSeams };
    const orig = svc2.seams.isPrOpen;
    svc2.seams.isPrOpen = async (pr) => { await gate; return orig(pr); };
    const booting = s2.svc.boot();
    await s2.flush();
    const posting = s2.svc.request(5);
    s2.svc.noteMainHead(sha('7')); // a main verify enqueued mid-restore pumps: it must not rewrite queue.json
    await s2.flush();
    expect(s2.spawned).toHaveLength(0); // nothing started mid-restore
    const onDisk = JSON.parse(fs.readFileSync(s2.svc.queuePath, 'utf-8')).entries.map((x: { pr: number }) => x.pr);
    expect(onDisk).toEqual([1, 2]); // not rewritten without the unrestored entries
    release();
    await booting;
    await posting;
    const snap = s2.svc.snapshot();
    const prs = snap.queue.filter((x) => x.kind !== 'main').map((x) => x.pr)
      .concat(snap.inFlight && snap.inFlight.kind !== 'main' ? [snap.inFlight.pr] : []).sort();
    expect(prs).toEqual([1, 2, 5]);
    // FIFO kept: the restored entries are ahead of the POST that arrived during the restore.
    // (the running one, if a PR, came off the head of that order)
    const order = (snap.inFlight && snap.inFlight.kind !== 'main' ? [snap.inFlight.pr] : []).concat(snap.queue.filter((x) => x.kind !== 'main').map((x) => x.pr));
    expect(order).toEqual([1, 2, 5]);
    const after = JSON.parse(fs.readFileSync(s2.svc.queuePath, 'utf-8')).entries.map((x: { pr: number }) => x.pr).sort();
    expect(after).toEqual([1, 2, 5]);
  });
});

describe('corrupt queue.json and restore audit', () => {
  it('an unreadable file is moved aside and audited; nothing is restored', async () => {
    const s = setup({ views: { 1: view() } });
    fs.mkdirSync(path.dirname(s.svc.queuePath), { recursive: true });
    fs.writeFileSync(s.svc.queuePath, '{not json');
    await s.svc.boot();
    const names = fs.readdirSync(path.dirname(s.svc.queuePath));
    expect(names.some((n) => n.startsWith('queue.json.corrupt-'))).toBe(true);
    expect(fs.readFileSync(s.svc.auditPath, 'utf-8')).toContain('"event":"queue-restore-unreadable"');
  });
  it('the restore audit carries the per-reason drop counts', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }), 3: view({ headRefOid: sha('9') }) }, open: { 2: false } });
    fs.mkdirSync(path.dirname(s.svc.queuePath), { recursive: true });
    const q = (pr: number, h: string) => ({ pr, headSha: sha(h), baseSha: sha('b'), baseRefName: 'main', firstQueuedAt: T0, attempts: 0, errorRetries: 0, starvedRaised: false });
    fs.writeFileSync(s.svc.queuePath, JSON.stringify({ v: 1, entries: [q(1, 'a'), q(2, 'c'), q(3, 'e')] }));
    await s.svc.boot();
    const line = fs.readFileSync(s.svc.auditPath, 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((l) => l.event === 'queue-restored');
    expect(line).toMatchObject({ restored: 1, dropped: 2, drops: { closed: 1, 'head-or-base-moved': 1, 'already-recorded': 0 } });
  });
});

describe('queue.json is written only when it changes', () => {
  it('ticks with no queue change do not rewrite the file', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    const ino = fs.statSync(s.svc.queuePath).ino;
    await s.svc.tick();
    await s.svc.tick();
    expect(fs.statSync(s.svc.queuePath).ino).toBe(ino);
    await s.finish(0, ok(record()));
    expect(fs.statSync(s.svc.queuePath).ino).not.toBe(ino); // the run ended: the content changed
  });
});

describe('verifierVersion: the real import graph, node, and a child-side check', () => {
  function pkg(files: Record<string, string>, under?: string) {
    const root = under
      ? (fs.mkdirSync(under, { recursive: true }), fs.realpathSync(under))
      : fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lv-ver-')));
    if (!under) dirs.push(root);
    for (const [rel, c] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, rel), c);
    }
    return { root, dir: path.join(root, 'dist', 'localVerify') };
  }
  const files = () => ({
    'dist/localVerify/runVerifyMain.js': "import { x } from '../core/SafeGitExecutor.js';\nimport type { T } from '../core/typesOnly.js';\n",
    'dist/localVerify/record.js': "export const r = 1;\n",
    'dist/localVerify/localVerifyWiring.js': "import '../core/Config.js';\n",
    'dist/core/SafeGitExecutor.js': "import { y } from './SourceTreeGuard.js';\nexport const x = 1;\n",
    'dist/core/SourceTreeGuard.js': "export const y = 1;\n",
    'dist/core/typesOnly.js': "export {};\n",
    'dist/core/Config.js': "export const c = 1;\n",
  });
  const v = (dir: string, over: Parameters<typeof computeVerifierVersion>[2] = {}) =>
    computeVerifierVersion(dir, 'p', { nodeVersion: 'v24.1.0', protectedList: ['.github/'], ...over });

  it('follows relative imports through core, skipping type-only imports', () => {
    const { root, dir } = pkg(files());
    const g = localImportGraph([path.join(dir, 'runVerifyMain.js')]).map((f) => path.relative(root, f));
    expect(g).toEqual(['dist/core/SafeGitExecutor.js', 'dist/core/SourceTreeGuard.js', 'dist/localVerify/runVerifyMain.js']);
  });
  it('a type alias never hides the real import or re-export after it; real type-only forms are still skipped', () => {
    const typeOnly = ['typeA', 'typeNs', 'typeD', 'typeB', 'typeStar', 'typeStarAs', 'compactA', 'compactB', 'compactNs', 'compactStar'];
    const files = (over: Record<string, string> = {}) => ({
      'dist/localVerify/runVerifyMain.js': [
        'export type Alias = string;',
        "import { run } from './runtime.js';",
        'export type Fn = (x: number) => void;',
        "export { y } from './reexported.js';",
        "import type from './typeNamedDefault.js';",
        "import type { A } from './typeA.js';",
        "import type * as N from './typeNs.js';",
        "import type D from './typeD.js';",
        "export type { B } from './typeB.js';",
        "export type * from './typeStar.js';",
        "export type * as S from './typeStarAs.js';",
        "import type{C} from './compactA.js';",
        "export type{E}from './compactB.js';",
        "import type*as M from './compactNs.js';",
        "export type*from './compactStar.js';",
        'run();',
      ].join('\n') + '\n',
      'dist/localVerify/runtime.js': 'export const run = () => 1;\n',
      'dist/localVerify/reexported.js': 'export const y = 1;\n',
      'dist/localVerify/typeNamedDefault.js': 'export default 1;\n',
      ...Object.fromEntries(typeOnly.map((n) => [`dist/localVerify/${n}.js`, 'export {};\n'])),
      ...over,
    });
    const { root, dir } = pkg(files());
    const g = localImportGraph([path.join(dir, 'runVerifyMain.js')]).map((f) => path.relative(root, f));
    expect(g).toEqual([
      'dist/localVerify/reexported.js',
      'dist/localVerify/runVerifyMain.js',
      'dist/localVerify/runtime.js',
      'dist/localVerify/typeNamedDefault.js',
    ]);
    const base = v(dir);
    // An edit to a file the build keeps changes the version; an edit to a type-only target does not.
    for (const kept of ['runtime', 'reexported', 'typeNamedDefault']) {
      expect(v(pkg(files({ [`dist/localVerify/${kept}.js`]: 'export const changed = 2;\n' })).dir)).not.toBe(base);
    }
    for (const erased of typeOnly) {
      expect(v(pkg(files({ [`dist/localVerify/${erased}.js`]: 'export const changed = 2;\n' })).dir)).toBe(base);
    }
  });
  it('a change anywhere in the graph changes the version; wiring-only and unreachable files do not', () => {
    const a = pkg(files());
    const base = v(a.dir);
    expect(base).toMatch(/^vh3:[0-9a-f]{32}$/);
    const deep = pkg({ ...files(), 'dist/core/SourceTreeGuard.js': 'export const y = 2;\n' });
    expect(v(deep.dir)).not.toBe(base);
    const wiringOnly = pkg({ ...files(), 'dist/core/Config.js': 'export const c = 2;\n', 'dist/localVerify/localVerifyWiring.js': '// changed\n' });
    expect(v(wiringOnly.dir)).toBe(base);
    const unrelated = pkg({ ...files(), 'dist/core/Other.js': 'x' });
    expect(v(unrelated.dir)).toBe(base);
  });
  it('node, the protected list and the policy each change it', () => {
    const { dir } = pkg(files());
    const base = v(dir);
    expect(v(dir, { nodeVersion: 'v24.2.0' })).not.toBe(base);
    expect(v(dir, { protectedList: ['.github/', 'x'] })).not.toBe(base);
    expect(computeVerifierVersion(dir, 'p2', { nodeVersion: 'v24.1.0', protectedList: ['.github/'] })).not.toBe(base);
  });
  it('an ambient typescript install above the package does not change it (the 2026-10-24 flip)', () => {
    // An install lives at <agent home>/.instar/shadow-install/node_modules/instar; Node's lookup from
    // it walks UP into <agent home>/node_modules, which `npm ci` there empties and refills. The old
    // `typescript:` input read that folder, so the version flipped with the state of an unrelated dir.
    const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lv-ver-home-')));
    dirs.push(base);
    const { root, dir } = pkg(files(), path.join(base, 'shadow-install', 'node_modules', 'instar'));
    const before = v(dir);
    // Two levels above the package root (base/node_modules), and inside the package root too.
    for (const planted of [path.join(base, 'node_modules'), path.join(root, 'node_modules')]) {
      fs.mkdirSync(path.join(planted, 'typescript'), { recursive: true });
      fs.writeFileSync(path.join(planted, 'typescript', 'package.json'), JSON.stringify({ name: 'typescript', version: '5.9.3' }));
      expect(v(dir)).toBe(before);
      fs.writeFileSync(path.join(planted, 'typescript', 'package.json'), JSON.stringify({ name: 'typescript', version: '5.9.4' }));
      expect(v(dir)).toBe(before);
      SafeFsExecutor.safeRmSync(planted, { recursive: true, force: true, operation: 'LocalVerifyService.test.ts' });
      expect(v(dir)).toBe(before);
    }
  });
  it('the installed verifier hashes to vh3 and is not the package version', () => {
    expect(computeVerifierVersion()).toMatch(/^vh3:/);
  });

  it('the child refuses to run when its own code differs from what the server passed', async () => {
    const { dir } = pkg(files());
    const server = computeVerifierVersion(dir, undefined, { protectedList: ['.github/'] });
    expect(checkVerifierVersion({ verifierVersion: server, protectedList: ['.github/'] }, dir)).toEqual({ ok: true });
    fs.writeFileSync(path.join(dir, '..', 'core', 'SafeGitExecutor.js'), "import { y } from './SourceTreeGuard.js';\nexport const x = 2;\n"); // npm replaced dist
    const r = checkVerifierVersion({ verifierVersion: server, protectedList: ['.github/'] }, dir);
    expect(r.ok).toBe(false);
    // Through the entry: a crash result whose detail the service maps to errorStep verifier-mismatch.
    const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lv-main-')));
    dirs.push(work);
    const input = path.join(work, 'in.json');
    const result = path.join(work, 'out.json');
    fs.writeFileSync(input, JSON.stringify({ verifierVersion: server, protectedList: ['.github/'], agentHome: work, headSha: sha('a') }));
    const errs = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    try {
      expect(await runVerifyMainEntry(['--input', input, '--result', result, '--attempt-token', 'ab'.repeat(16)], dir)).toBe(1);
    } finally { errs.mockRestore(); }
    expect(JSON.parse(fs.readFileSync(result, 'utf-8'))).toMatchObject({ kind: 'crash', detail: expect.stringMatching(/^verifier-mismatch/) });
  });

  it('the service treats a verifier-mismatch crash as a hold, never an error record (see "verifier changed on disk")', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.finish(0, { kind: 'crash', detail: 'verifier-mismatch: server vh3:a, child vh3:b' } as unknown as VerifyRunResult);
    expect(s.records).toEqual([]);
    expect(s.svc.snapshot().verifierHold).toMatchObject({ where: 'run', detail: 'verifier-mismatch: server vh3:a, child vh3:b' });
  });

  it('records survive a boot whose verifier content is unchanged, and re-verify when it changed', async () => {
    const { dir } = pkg(files());
    const version = v(dir);
    const s = setup({ views: { 1: view() } });
    fs.mkdirSync(path.dirname(s.svc.journalPath), { recursive: true });
    fs.appendFileSync(s.svc.journalPath, JSON.stringify({ v: 1, writtenAt: new Date().toISOString(), record: record({ verifierVersion: version }) }) + '\n');
    expect((await setup({ stateDir: s.stateDir, verifierVersion: v(dir) }).svc.rebuildIndex()).loaded).toBe(1);
    fs.writeFileSync(path.join(dir, 'runVerifyMain.js'), "import { x } from '../core/SafeGitExecutor.js';\n// changed\n");
    expect(await setup({ stateDir: s.stateDir, verifierVersion: v(dir) }).svc.rebuildIndex()).toMatchObject({ loaded: 0, skippedVersion: 1 });
  });
});

describe('merge line (CMT-980): queue place, pre-start base refresh, merge hand-off', () => {
  type S = ReturnType<typeof setup>;
  const completeGreenLanes: LocalVerifyRecord['lanes'] = [
    { name: 'unit', gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 },
    { name: 'integration', gating: true, files: 1, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, seconds: 1 },
    { name: 'e2e', gating: true, files: 1, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, seconds: 1 },
  ];
  const greenHandoffRecord = (over: Partial<LocalVerifyRecord> = {}) => record({ lanes: completeGreenLanes, ...over });
  const setupWithMainObservation = (opts: Parameters<typeof setup>[0] = {}) => {
    const hasWatermarkHead = opts.watermark && Object.prototype.hasOwnProperty.call(opts.watermark, 'lastGreenHead');
    const observedHead = hasWatermarkHead ? opts.watermark!.lastGreenHead as string | null : sha('b');
    const s = setup({ ...opts, watermark: { lastGreenHead: observedHead, state: 'healthy', redHead: null, ...(opts.watermark ?? {}) } });
    const state = s.svc as unknown as {
      mainObs: { head: string | null; since: number; firstUnverifiedAt: number | null; handled: string | null; immediate: boolean; oldestUnverifiedAt: number | null };
      localMainBaselineAt: number | null;
    };
    const mainObs = state.mainObs;
    Object.assign(mainObs, { head: observedHead, since: Date.parse('2026-10-21T12:00:00.000Z'), firstUnverifiedAt: null, handled: observedHead, immediate: false, oldestUnverifiedAt: null });
    state.localMainBaselineAt = Date.parse('2026-10-21T10:40:00.000Z');
    return s;
  };
  const withBaseHead = (s: S, fn: (b: string) => Promise<string | null>) => {
    (s.svc as unknown as { seams: { baseHead?: (b: string) => Promise<string | null> } }).seams.baseHead = fn;
  };
  // Main based records now prove their base asynchronously before the watcher is called.
  const inputOf = (s: S, i: number) => JSON.parse(fs.readFileSync(s.spawned[i].args[s.spawned[i].args.indexOf('--input') + 1], 'utf-8')) as { baseSha: string; headSha: string; pr: number };
  const auditLines = (s: S) => fs.readFileSync(path.join(s.stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
  const flushMergeProof = async (s: S) => {
    const terminalEvents = new Set(['merge-handoff', 'merge-handoff-skipped', 'merge-handoff-stale-base', 'merge-handoff-main-unhealthy']);
    for (let attempt = 0; attempt < 100; attempt++) {
      await s.flush();
      const logPath = path.join(s.stateDir, 'logs', 'local-verify.jsonl');
      if (fs.existsSync(logPath) && auditLines(s).some((line) => terminalEvents.has(String(line.event)))) {
        // A stale proof records its decline before queuing the full fallback run.
        await s.flush();
        await s.flush();
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error('merge proof did not reach a handoff or a decline');
  };

  async function stackedCandidate(over: {
    staleCacheAgeMs?: number;
    cachedMainHead?: string | null;
    currentTree?: string;
    prospectiveTree?: string;
    remoteAfterRead?: string | null;
    viewHeadAfterRun?: string;
    viewBaseAfterRun?: string;
    openHoldBeforeHandoff?: boolean;
    holdOpensDuringProof?: boolean;
    mainTurnsRedDuringProof?: boolean;
    failProspectiveRead?: boolean;
    moveBaseAfterProspectiveRead?: boolean;
    handoff?: (rec: LocalVerifyRecord, ctx: unknown) => Promise<MergeHandoffResult>;
    /** Wait for these exact audit events instead of the shared hand-off/decline terminal list. */
    awaitEvents?: string[];
  } = {}) {
    const testedBase = sha('b');
    const currentBase = sha('e');
    const sourceHead = sha('a');
    const baseTree = sha('9');
    const testedMergeTree = sha('d');
    let remoteBase: string | null = testedBase;
    let currentViewHead = sourceHead;
    let currentViewBase = testedBase;
    let afterTreeProof: (() => Promise<void>) | null = null;
    const s = setupWithMainObservation({
      views: { 1: view({ headRefOid: sourceHead, baseRefOid: testedBase }) },
      watermark: { lastGreenHead: testedBase, state: 'healthy', redHead: null },
    });
    const captured: Array<{ record: LocalVerifyRecord; context: unknown }> = [];
    const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    seams.prView = async () => view({ headRefOid: currentViewHead, baseRefOid: currentViewBase });
    let failedRemoteReadConsumed = false;
    withBaseHead(s, async () => {
      if (remoteBase === null && !failedRemoteReadConsumed) { failedRemoteReadConsumed = true; return null; }
      return remoteBase ?? currentBase;
    });
    seams.commitInfo = async (head) => ({
      subject: `stacked fixture ${head}`,
      parents: [],
      tree: head === testedBase ? baseTree : (over.currentTree ?? baseTree),
      files: [],
    });
    seams.prospectiveMergeTree = async () => {
        await afterTreeProof?.();
        if (over.moveBaseAfterProspectiveRead) remoteBase = sha('c');
        return over.failProspectiveRead ? null : {
          state: 'OPEN', baseRefName: 'main', baseSha: currentViewBase, headSha: currentViewHead,
          mergeable: 'MERGEABLE', commitSha: sha('f'), parents: [currentViewBase, currentViewHead],
          tree: over.prospectiveTree ?? testedMergeTree,
        };
      };
    const internals = s.svc as unknown as {
      mergeHold: { pr: number; headSha: string; since: number } | null;
      mainObs: { head: string | null };
    };
    if (Object.prototype.hasOwnProperty.call(over, 'cachedMainHead')) internals.mainObs.head = over.cachedMainHead!;
    // The setup marks the last green main head as fully observed before the base read advances.
    if (over.holdOpensDuringProof) {
      afterTreeProof = async () => { internals.mergeHold = { pr: 99, headSha: sha('f'), since: Date.parse('2026-10-21T12:00:00.000Z') }; };
    } else if (over.mainTurnsRedDuringProof) {
      afterTreeProof = async () => {
        await (s.svc as unknown as { health: { onVerify(head: string, outcome: 'failure'): Promise<unknown> } })
          .health.onVerify(testedBase, 'failure');
      };
    }
    s.svc.setMergeHandoff(async (rec, ctx) => {
      captured.push({ record: rec, context: ctx });
      return over.handoff ? over.handoff(rec, ctx) : { acted: false, reason: 'handoff-not-eligible:held' };
    });
    await s.svc.request(1); // run the second change on the original stacked base
    remoteBase = over.remoteAfterRead === undefined ? currentBase : over.remoteAfterRead;
    currentViewHead = over.viewHeadAfterRun ?? sourceHead;
    currentViewBase = over.viewBaseAfterRun ?? currentBase;
    if (over.openHoldBeforeHandoff) internals.mergeHold = { pr: 99, headSha: sha('f'), since: Date.parse('2026-10-21T12:00:00.000Z') };
    if (over.staleCacheAgeMs) s.advance(over.staleCacheAgeMs);
    await s.finish(0, ok(greenHandoffRecord({ pr: 1, headSha: sourceHead, baseSha: testedBase, mergeTree: testedMergeTree })));
    await s.svc.settle();
    if (over.awaitEvents) {
      const logPath = path.join(s.stateDir, 'logs', 'local-verify.jsonl');
      await vi.waitFor(() => {
        expect(fs.existsSync(logPath)).toBe(true);
        for (const event of over.awaitEvents!) expect(auditLines(s)).toContainEqual(expect.objectContaining({ event }));
      });
      await s.flush();
    } else {
      await flushMergeProof(s);
    }
    return { ...s, captured, testedBase, currentBase, sourceHead, baseTree, testedMergeTree, setRemoteBase: (base: string | null) => { remoteBase = base; } };
  }

  it.each([false, true])('gives a marked manual merge a bounded routine-main grace (mustRun=%s)', async (mustRun) => {
    const head = sha('b');
    const s = setupWithMainObservation({ views: { 1: view() } });
    const internals = s.svc as unknown as {
      mainObs: { oldestUnverifiedAt: number | null };
      enqueueMain(head: string, reason: 'head-changed', mustRun?: boolean): void;
    };
    internals.mainObs.oldestUnverifiedAt = s.now() - 10 * 60_000;
    s.svc.setQueueControlsEnabled(() => true);
    s.svc.setMergeHandoff(async () => ({ acted: false, reason: 'handoff-not-eligible:held' }));
    withBaseHead(s, async () => head);
    try {
      await s.svc.request(1);
      expect(inputOf(s, 0)).toMatchObject({ pr: 1 });
      await s.svc.operatorHold({ pr: 1, by: 'operator', reason: 'manual merge trial' });
      expect(s.svc.operatorNoteMergeMarker(1, '[HOLD: manual merge trial] ')).toBe(true);
      internals.enqueueMain(head, 'head-changed', mustRun);
      await s.finish(0, ok(greenHandoffRecord()));
      await flushMergeProof(s);
      await vi.waitFor(() => expect(auditLines(s)).toContainEqual(expect.objectContaining({ event: 'manual-merge-main-grace' })));
      expect(s.spawned).toHaveLength(mustRun ? 2 : 1);
      if (!mustRun) {
        await s.svc.operatorRelease({ pr: 1, by: 'operator' });
        expect(s.spawned).toHaveLength(1);
        s.advance(60_001);
        await s.svc.tick();
        await vi.waitFor(() => expect(s.spawned).toHaveLength(2));
        expect(inputOf(s, 1)).toMatchObject({ pr: 0, headSha: head });
      }
    } finally { s.svc.shutdown(); }
  });

  it('replays the 45-second stale-cache window and accepts only the fresh equal prospective tree', async () => {
    const s = await stackedCandidate({ staleCacheAgeMs: 45_000 });
    try {
      expect(s.captured).toHaveLength(1);
      expect(s.captured[0].record).toMatchObject({ baseSha: s.testedBase, headSha: s.sourceHead, mergeTree: s.testedMergeTree });
      expect(JSON.stringify(s.captured[0].context)).toContain(s.currentBase);
      expect(JSON.stringify(s.captured[0].context)).toContain(s.testedMergeTree);
      expect(s.spawned).toHaveLength(1); // no second full run for the exact stacked tree
      expect(auditLines(s).some((line) => line.event === 'merge-handoff-stacked-tree-accepted')).toBe(true);
    } finally { s.svc.shutdown(); }
  });

  it.each(['current', 'moved'] as const)('on an unhealthy main hands off at once only from the %s base', async (base) => {
    const s = setupWithMainObservation({ views: { 1: view() } });
    const handoff = vi.fn(async () => ({ acted: false, reason: 'handoff-not-eligible:held' }));
    let main = sha('b');
    withBaseHead(s, async () => main);
    s.svc.setMergeHandoff(handoff);
    try {
      await s.svc.request(1);
      expect(inputOf(s, 0)).toMatchObject({ pr: 1, baseSha: sha('b') });
      const { health } = s.svc as unknown as { health: { onVerify(head: string, outcome: 'failure'): Promise<unknown> } };
      await health.onVerify(main, 'failure');
      if (base === 'moved') main = sha('e');
      await s.finish(0, ok(greenHandoffRecord({ pr: 1, headSha: sha('a'), baseSha: sha('b') })));
      await flushMergeProof(s);
      expect(handoff).toHaveBeenCalledTimes(base === 'current' ? 1 : 0);
      const refusals = auditLines(s).filter((line) => line.event === 'merge-handoff-main-unhealthy' || line.event === 'merge-handoff-stale-base');
      expect(refusals).toEqual(base === 'current' ? [] : [expect.objectContaining({ event: 'merge-handoff-stale-base', recordedBase: sha('b') })]);
      const admitted = auditLines(s).filter((line) => line.event === 'merge-handoff-unhealthy-main-admitted');
      expect(admitted).toEqual(base === 'moved' ? [] : [expect.objectContaining({ testedBase: sha('b'), currentMainHead: sha('b'), mainHealth: 'main-suspect', releasesOnly: false })]);
    } finally { s.svc.shutdown(); }
  });

  it.each(['unchanged', 'advanced'] as const)('reoffers a retained green after health recovers with %s main', async (base) => {
    const s = setupWithMainObservation({ views: { 1: view() } });
    const handoff = vi.fn(async () => ({ acted: true, reason: 'merged' }))
      .mockResolvedValueOnce({ acted: false, reason: 'handoff-not-eligible:not-listed' });
    let main = sha('b');
    withBaseHead(s, async () => main);
    s.svc.setMergeHandoff(handoff);
    const { health, healthDeclinedGreens } = s.svc as unknown as { health: { onVerify(head: string, outcome: 'success' | 'failure'): Promise<unknown> }; healthDeclinedGreens: Map<number, unknown> };
    try {
      await s.svc.request(1);
      expect(inputOf(s, 0)).toMatchObject({ pr: 1, baseSha: main });
      await health.onVerify(main, 'failure');
      const kept = greenHandoffRecord({ pr: 1, headSha: sha('a'), baseSha: main });
      await s.finish(0, ok(kept));
      await flushMergeProof(s);
      expect(handoff).toHaveBeenCalledTimes(1);
      healthDeclinedGreens.set(1, { record: kept, leaseEpoch: null, leaseHolder: 'm1' });
      expect(s.spawned).toHaveLength(1);
      await health.onVerify(main, 'success');
      if (base === 'advanced') main = sha('e');
      await s.svc.tick();
      await vi.waitFor(() => {
        if (base === 'unchanged') expect(handoff).toHaveBeenCalledTimes(2);
        else expect(auditLines(s)).toContainEqual(expect.objectContaining({ event: 'merge-handoff-stale-base-reverify' }));
      });
      await s.svc.tick();
      expect(handoff).toHaveBeenCalledTimes(base === 'unchanged' ? 2 : 1);
    } finally { s.svc.shutdown(); }
  });

  function sameMainSetup() {
    const s = setupWithMainObservation({ views: { 1: view() } });
    const base = sha('b');
    const state = s.svc as unknown as {
      health: { noteUnverifiedAge(ms: number): void; onVerify(head: string, outcome: 'success' | 'failure'): Promise<unknown> };
      healthDeclinedGreens: Map<number, { record: LocalVerifyRecord; leaseEpoch: null; leaseHolder: string }>;
      mainObs: { oldestUnverifiedAt: number | null };
      trust(): { notLocallyVerifiedAt: number | null };
      enqueueMain(head: string, reason: 'head-changed'): void;
      reofferHealthDeclinedGreen(): void;
      inFlight: { entry: QueueEntry; cancelled: boolean; exitObserved?: boolean };
      secondFlight: unknown;
      queue: QueueEntry[];
      repairingBase: Set<LocalVerifyRecord>;
      matchesReleasePreview(): Promise<boolean>;
    };
    const retain = (pr = 1, baseSha = base) => state.healthDeclinedGreens.set(pr, {
      record: greenHandoffRecord({ pr, baseSha }), leaseHolder: 'm1', leaseEpoch: null,
    });
    const handoff = vi.fn(async () => ({ acted: true, reason: 'merged' }));
    s.svc.setMergeHandoff(handoff);
    return { s, state, retain, handoff, base };
  }

  it('same-main retention wakes without a tick and leaves both clocks owing a mid-check landing', async () => {
    const { s, state, retain, handoff, base } = sameMainSetup();
    let live = base;
    withBaseHead(s, async () => live);
    // A green of the live main is offered at once on a suspect main; this one is declined, then kept.
    handoff.mockResolvedValueOnce({ acted: false, reason: 'handoff-not-eligible:not-listed' });
    try {
      await s.svc.request(1);
      state.health.noteUnverifiedAge(s.now() - 7 * 3_600_000);
      await s.finish(0, ok(greenHandoffRecord()));
      await flushMergeProof(s);
      expect(handoff).toHaveBeenCalledTimes(1);
      handoff.mockClear();
      retain();
      state.enqueueMain(base, 'head-changed');
      await s.svc.settle();
      expect(inputOf(s, 1)).toMatchObject({ headSha: base, pr: 0 });
      await state.health.onVerify(base, 'success');
      await vi.waitFor(() => expect(handoff).toHaveBeenCalledTimes(1));
      expect(handoff).toHaveBeenCalledWith(expect.objectContaining({ pr: 1 }), expect.objectContaining({ expectedBaseSha: base }));
      expect(s.svc.mainHealth().mainInFlight).toBe(base);
      await s.svc.tick();
      expect(handoff).toHaveBeenCalledTimes(1);
      s.svc.noteMainHead(base, false); // Observe the verified parent before the first uncovered landing.
      s.advance(10_000);
      const movedAt = s.now();
      live = sha('e');
      s.svc.noteMainHead(live);
      s.advance(125_000);
      s.svc.noteMainHead(live);
      await s.svc.settle();
      expect(s.svc.mainHealth()).toMatchObject({ mainInFlight: base, pendingMainHead: live });
      expect(s.kills).toHaveLength(0);
      await s.finish(1, ok(greenHandoffRecord({ pr: 0, kind: 'main', headSha: base, baseSha: base,
        startedAt: new Date(movedAt - 10_000).toISOString(), finishedAt: new Date(s.now()).toISOString() })));
      await s.svc.settle();
      expect(s.svc.mainHealth().lastGreenHead).toBe(base);
      expect(state.mainObs.oldestUnverifiedAt).toBe(movedAt);
      expect(state.trust().notLocallyVerifiedAt).toBe(movedAt);
      expect(inputOf(s, 2)).toMatchObject({ pr: 0, headSha: live });
    } finally { s.svc.shutdown(); }
  });

  it.each(['second', 'cancelled', 'exiting', 'focused', 'explicit', 'remote', 'repair', 'wrong-base'] as const)(
    'same-main retention stays pending for %s', async reason => {
      const { s, state, retain, handoff, base } = sameMainSetup();
      try {
        state.enqueueMain(base, 'head-changed');
        await s.svc.settle();
        retain(1, reason === 'wrong-base' ? sha('f') : base);
        const f = state.inFlight;
        if (reason === 'second') state.secondFlight = f;
        if (reason === 'cancelled') f.cancelled = true;
        if (reason === 'exiting') f.exitObserved = true;
        if (reason === 'focused') f.entry.mainFailureFiles = ['test.ts'];
        if (reason === 'explicit') f.entry.explicitRerun = true;
        if (reason === 'remote') state.queue.push({ pr: 4, remote: {} } as QueueEntry);
        if (reason === 'repair') state.repairingBase.add(greenHandoffRecord());
        state.reofferHealthDeclinedGreen();
        expect(state.healthDeclinedGreens.has(1)).toBe(true);
        expect(handoff).not.toHaveBeenCalled();
      } finally { state.queue.length = 0; state.secondFlight = null; s.svc.shutdown(); }
    });

  it('same-main retention skips an older different base and coalesces repeated offers', async () => {
    const { s, state, retain, handoff, base } = sameMainSetup();
    try {
      state.enqueueMain(base, 'head-changed');
      await s.svc.settle();
      retain(2, sha('c'));
      retain();
      state.reofferHealthDeclinedGreen();
      state.reofferHealthDeclinedGreen();
      await vi.waitFor(() => expect(handoff).toHaveBeenCalledTimes(1));
      expect([...state.healthDeclinedGreens.keys()]).toEqual([2]);
    } finally { s.svc.shutdown(); }
  });

  it.each([false, true])('same-main retention declines a queued rerun at the final read (busy=%s)', async busy => {
    const { s, state, retain, handoff, base } = sameMainSetup();
    try {
      if (busy) {
        state.enqueueMain(base, 'head-changed');
        await s.svc.settle();
      }
      retain();
      let reads = 0;
      s.setHolders([9002]);
      withBaseHead(s, async () => {
        if (++reads === 3) state.queue.push({ id: 'next', pr: 1, headSha: sha('a'), baseSha: base,
          baseRefName: 'main', firstQueuedAt: s.now(), priority: 1, attempts: 0, errorRetries: 0,
          starvedRaised: false, explicitRerun: true, notBefore: s.now() + 10_000 });
        return base;
      });
      state.reofferHealthDeclinedGreen();
      await vi.waitFor(() => expect(auditLines(s)).toContainEqual(expect.objectContaining({
        event: 'merge-handoff-result', outcome: 'retained-request-superseded',
      })));
      expect(handoff).not.toHaveBeenCalled();
      expect(state.healthDeclinedGreens.size).toBe(0);
      expect(state.queue.some(q => q.id === 'next')).toBe(true);
    } finally { s.svc.shutdown(); }
  });

  it.each(['idle', 'active', 'idle-only', 'saved', 'lease', 'moved', 'newer'] as const)(
    'same-main retention keeps a pause distinct from a successor (%s)', async mode => {
      const { s, state, retain, handoff, base } = sameMainSetup();
      try {
        s.svc.setQueueControlsEnabled(() => true);
        if (mode === 'active') {
          state.enqueueMain(base, 'head-changed');
          await s.svc.settle();
        }
        retain();
        const original = state.healthDeclinedGreens.get(1)!;
        if (mode === 'idle-only') Object.assign(original, { idleOnly: true });
        let reads = 0;
        let live = base;
        withBaseHead(s, async () => {
          if (++reads === 3) {
            await s.svc.operatorHold({ pr: 1, by: 'operator', reason: 'manual review' });
            if (mode === 'saved') await s.svc.request(1);
          }
          return live;
        });
        state.reofferHealthDeclinedGreen();
        await vi.waitFor(() => expect(auditLines(s).some(row => row.event === 'merge-handoff-result')).toBe(true));
        state.reofferHealthDeclinedGreen();
        expect(handoff).not.toHaveBeenCalled();
        expect(reads).toBe(3);
        if (mode === 'saved') {
          expect(state.healthDeclinedGreens.size).toBe(0);
          return;
        }
        expect(state.healthDeclinedGreens.get(1)).toEqual(original);
        if (mode === 'lease') s.svc.setPeerWiring({ lease: {
          holdsLease: () => true, leaseEpoch: () => 8, holderMachineId: () => 'm1',
        } });
        if (mode === 'moved') live = sha('c');
        if (mode === 'newer') (s.svc as unknown as { index: Map<string, LocalVerifyRecord> }).index.set('new',
          greenHandoffRecord({ outcome: 'failure', finishedAt: '2026-10-21T11:40:00.000Z' }));
        await s.svc.operatorRelease({ pr: 1, by: 'operator' });
        await s.svc.tick();
        if (mode === 'moved' || mode === 'lease' || mode === 'newer') {
          await s.svc.settle();
          expect(handoff).not.toHaveBeenCalled();
          expect(state.healthDeclinedGreens.size).toBe(0);
          return;
        }
        await vi.waitFor(() => expect(handoff).toHaveBeenCalledTimes(1));
        await s.svc.tick();
        expect(reads).toBeGreaterThanOrEqual(6);
        expect(s.spawned).toHaveLength(mode === 'active' ? 1 : 0);
        expect(handoff).toHaveBeenCalledTimes(1);
      } finally { s.svc.shutdown(); }
    });

  it('same-main retention recovers once at idle when main completes during the final read', async () => {
    const { s, state, retain, handoff, base } = sameMainSetup();
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    try {
      state.enqueueMain(base, 'head-changed');
      await s.svc.settle();
      retain();
      let reads = 0;
      withBaseHead(s, async () => { if (++reads === 3) await gate; return base; });
      state.reofferHealthDeclinedGreen();
      await vi.waitFor(() => expect(reads).toBe(3));
      await s.finish(0, ok(greenHandoffRecord({ kind: 'main', pr: 0, headSha: base, baseSha: base })));
      await vi.waitFor(() => expect(s.svc.mainHealth().mainInFlight).toBeNull());
      expect(handoff).not.toHaveBeenCalled();
      release();
      await vi.waitFor(() => expect(handoff).toHaveBeenCalledTimes(1));
      await s.svc.tick();
      expect(reads).toBeGreaterThanOrEqual(6);
      expect(handoff).toHaveBeenCalledTimes(1);
      expect(state.healthDeclinedGreens.size).toBe(0);
      expect(s.spawned).toHaveLength(1);
      const offered = auditLines(s).filter(r => r.event === 'merge-handoff-main-healthy-reoffer');
      expect(offered.map(r => r.alongsideMain)).toEqual([base, undefined]);
    } finally { release(); s.svc.shutdown(); }
  });

  it.each(['release', 'second-at-final-read'] as const)('same-main retention refuses %s during proof', async change => {
    const { s, state, retain, handoff, base } = sameMainSetup();
    try {
      state.enqueueMain(base, 'head-changed');
      await s.svc.settle();
      retain();
      const preview = vi.spyOn(state, 'matchesReleasePreview').mockResolvedValue(true);
      let reads = 0;
      withBaseHead(s, async () => {
        if (++reads === 3 && change === 'second-at-final-read') state.secondFlight = state.inFlight;
        return change === 'release' ? sha('c') : base;
      });
      state.reofferHealthDeclinedGreen();
      await vi.waitFor(() => expect(auditLines(s).some(row => row.event === (change === 'release'
        ? 'merge-handoff-stale-base' : 'merge-handoff-result'))).toBe(true));
      expect(handoff).not.toHaveBeenCalled();
      expect(preview).not.toHaveBeenCalled();
    } finally { state.secondFlight = null; s.svc.shutdown(); }
  });

  it('reads authoritative main when the cached head still matches the tested base', async () => {
    const s = await stackedCandidate({ cachedMainHead: sha('b'), remoteAfterRead: sha('e') });
    try {
      expect(s.captured).toHaveLength(1);
      expect(JSON.stringify(s.captured[0].context)).toContain(s.currentBase);
      expect(JSON.stringify(s.captured[0].context)).toContain(s.testedMergeTree);
      expect(auditLines(s).some((line) => line.event === 'merge-handoff-stacked-tree-accepted')).toBe(true);
      expect(s.spawned).toHaveLength(1);
    } finally { s.svc.shutdown(); }
  });

  it('falls back to a full run when the first landing changed the tested base tree or prospective tree', async () => {
    for (const mode of ['base-tree-differs', 'prospective-tree-differs'] as const) {
      const s = await stackedCandidate(mode === 'base-tree-differs'
        ? { currentTree: sha('c') }
        : { prospectiveTree: sha('c') });
      try {
        expect(s.captured).toHaveLength(0);
        expect(s.spawned.length + s.svc.snapshot().queue.length).toBeGreaterThanOrEqual(2);
        expect(auditLines(s).some((line) => line.event === 'merge-handoff-stale-base'
          || line.event === 'merge-handoff-stacked-tree-declined')).toBe(true);
      } finally { s.svc.shutdown(); }
    }
  });

  it.each([
    { name: 'the PR head has moved', options: { viewHeadAfterRun: sha('c') }, expectsFreshRun: true },
    { name: 'the PR base does not match the fresh remote base', options: { viewBaseAfterRun: sha('c') }, expectsFreshRun: true },
    { name: 'the first PR is red and its tested base never landed', options: { remoteAfterRead: sha('7'), viewBaseAfterRun: sha('7'), currentTree: sha('c'), prospectiveTree: sha('c') }, expectsFreshRun: true },
    { name: 'the prospective tree cannot be read', options: { failProspectiveRead: true }, expectsFreshRun: true },
    { name: 'main turns red during tree proof', options: { mainTurnsRedDuringProof: true }, expectsFreshRun: false },
    { name: 'an open merge hold exists', options: { openHoldBeforeHandoff: true }, expectsFreshRun: true },
  ])('does not stack when $name', async ({ options, expectsFreshRun }) => {
    const s = await stackedCandidate(options);
    try {
      expect(s.captured).toHaveLength(0);
      expect(auditLines(s).some((line) => line.event === 'merge-handoff-stacked-tree-declined'
        || line.event === 'merge-handoff-stale-base' || line.event === 'merge-handoff-skipped')).toBe(true);
      if (expectsFreshRun) {
        expect(s.spawned.length + s.svc.snapshot().queue.length).toBeGreaterThanOrEqual(2);
      }
    } finally { s.svc.shutdown(); }
  });

  // A replacement hold (PR 99) that opens during prospective proof means this hand-off lost
  // ownership (r3, screen 908): it reports hold-lost with action none and leaves PR 99's hold,
  // with its exact head, in place. No hand-off, retry, stale repair, new run or queue entry.
  const expectReplacementHoldSurvives = (s: Awaited<ReturnType<typeof stackedCandidate>>) => {
    const lines = auditLines(s);
    expect(lines.filter((l) => l.event === 'merge-handoff-ownership-lost'))
      .toEqual([expect.objectContaining({ pr: 1, headSha: s.sourceHead, recordedBase: s.testedBase, why: 'hold-lost', action: 'none' })]);
    expect(s.svc.mergeLine().hold).toMatchObject({ pr: 99, headSha: sha('f') });
    expect(s.captured).toHaveLength(0);
    for (const no of ['merge-handoff', 'merge-handoff-retry-scheduled', 'merge-handoff-stale-base',
      'merge-handoff-stale-base-reverify', 'merge-handoff-stacked-tree-declined']) {
      expect(lines.filter((l) => l.event === no)).toEqual([]);
    }
    expect(s.spawned).toHaveLength(1);
    expect(s.svc.snapshot().queue).toHaveLength(0);
  };

  it('reports ownership loss and takes no action when a replacement merge hold opens during tree proof', async () => {
    const s = await stackedCandidate({ holdOpensDuringProof: true, awaitEvents: ['merge-handoff-ownership-lost'] });
    try {
      expectReplacementHoldSurvives(s);
    } finally { s.svc.shutdown(); }
  });

  // An unreadable authoritative main is NOT a proven stale base (r2, screen 908): the first read
  // fails, so the green is kept for one read retry; nothing is handed off, repaired or re-run.
  it('keeps the green for one read retry when the first authoritative main read fails, then recovers once', async () => {
    const s = await stackedCandidate({ remoteAfterRead: null,
      awaitEvents: ['merge-handoff-main-base-unreadable', 'merge-handoff-retry-scheduled'] });
    try {
      const lines = auditLines(s);
      expect(lines.filter((l) => l.event === 'merge-handoff-main-base-unreadable'))
        .toEqual([expect.objectContaining({ pr: 1, headSha: s.sourceHead, recordedBase: s.testedBase, stage: 'first-read' })]);
      expect(lines.filter((l) => l.event === 'merge-handoff-retry-scheduled'))
        .toEqual([expect.objectContaining({ pr: 1, reason: 'current-base-main-unreadable', waitFor: 'status-reconciled', attempt: 1, maxAttempts: 3 })]);
      expect(s.captured).toHaveLength(0);
      for (const no of ['merge-handoff', 'merge-handoff-stale-base', 'merge-handoff-stale-base-reverify', 'merge-handoff-stacked-tree-declined', 'merge-handoff-ownership-lost']) {
        expect(lines.filter((l) => l.event === no)).toEqual([]);
      }
      expect(s.spawned).toHaveLength(1);
      expect(s.svc.snapshot().queue).toHaveLength(0);
      expect(s.svc.mergeLine().hold).toBeNull();
      // Real reconciliation of the head (reads began after the failure) re-offers it exactly once.
      s.advance(1_000);
      s.svc.onStatusReconciled(s.sourceHead, s.now());
      await vi.waitFor(() => expect(s.captured).toHaveLength(1));
      await vi.waitFor(() => expect(auditLines(s)).toContainEqual(expect.objectContaining({ event: 'merge-handoff-result', pr: 1 })));
      expect(auditLines(s).filter((l) => l.event === 'merge-handoff-retry-ready'))
        .toEqual([expect.objectContaining({ pr: 1, reason: 'current-base-main-unreadable', trigger: 'status-reconciled' })]);
      s.advance(1_000);
      s.svc.onStatusReconciled(s.sourceHead, s.now());
      await s.flush();
      expect(s.captured).toHaveLength(1);
      expect(s.spawned).toHaveLength(1);
      expect(s.svc.snapshot().queue).toHaveLength(0);
      expect(auditLines(s).filter((l) => l.event === 'merge-handoff-stale-base-reverify')).toEqual([]);
    } finally { s.svc.shutdown(); }
  });

  it('refuses when the authoritative base moves after prospective tree computation', async () => {
    const s = await stackedCandidate({ moveBaseAfterProspectiveRead: true });
    try {
      expect(s.captured).toHaveLength(0);
      expect(auditLines(s).some((line) => line.event === 'merge-handoff-stacked-tree-declined'
        || line.event === 'merge-handoff-stale-base')).toBe(true);
    } finally { s.svc.shutdown(); }
  });

  it('never lets equal tree evidence bypass an already-red main hold', async () => {
    const testedBase = sha('b');
    const currentBase = sha('e');
    const sourceHead = sha('a');
    const s = setupWithMainObservation({ watermark: { lastGreenHead: testedBase, state: 'main-red', redHead: sha('8'), reason: 'red' } });
    const internals = s.svc as unknown as { offerMerge(rec: LocalVerifyRecord): void };
    const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    seams.prView = async () => view({ headRefOid: sourceHead, baseRefOid: currentBase });
    withBaseHead(s, async () => currentBase);
    seams.prospectiveMergeTree = async () => ({ state: 'OPEN', baseRefName: 'main', baseSha: currentBase,
      headSha: sourceHead, mergeable: 'MERGEABLE', commitSha: sha('f'), parents: [currentBase, sourceHead], tree: sha('d') });
    let called = false;
    s.svc.setMergeHandoff(async () => { called = true; return { acted: true, reason: 'merged' }; });
    try {
      internals.offerMerge(greenHandoffRecord({ pr: 1, headSha: sourceHead, baseSha: testedBase, mergeTree: sha('d') }));
      await s.svc.settle();
      await flushMergeProof(s);
      expect(called).toBe(false);
      expect(auditLines(s).some((line) => line.event === 'merge-handoff-stacked-tree-declined'
        || line.event === 'merge-handoff-stale-base' || line.event === 'merge-handoff-skipped')).toBe(true);
    } finally { s.svc.shutdown(); }
  });

  it('decideBaseRefresh and decideMergeHandoff: both sides of every rule', () => {
    const e = { baseRefName: 'main', firstQueuedAt: 1_000, baseResolvedAt: 5_000 };
    expect(decideBaseRefresh(e, { now: 6_000, mainMovedAt: null })).toBe(false);
    expect(decideBaseRefresh(e, { now: 6_000, mainMovedAt: 4_000 })).toBe(false); // moved BEFORE the base was resolved
    expect(decideBaseRefresh(e, { now: 6_000, mainMovedAt: 5_500 })).toBe(true);  // moved after
    expect(decideBaseRefresh({ ...e, baseRefName: 'dev' }, { now: 6_000, mainMovedAt: 5_500 })).toBe(false); // main is not its base
    expect(decideBaseRefresh(e, { now: 5_000 + MERGE_LINE.baseRefreshAfterMs, mainMovedAt: null })).toBe(true); // waited long enough
    // Restored after a restart (never resolved by this process): always, even on a clock near zero and on any base branch.
    expect(decideBaseRefresh({ ...e, baseResolvedAt: 0 }, { now: 1, mainMovedAt: null })).toBe(true);
    expect(decideBaseRefresh({ ...e, baseRefName: 'dev', baseResolvedAt: 0 }, { now: 1, mainMovedAt: null })).toBe(true);
    expect(decideBaseRefresh({ baseRefName: 'main', firstQueuedAt: 1_000 }, { now: 1_000 + MERGE_LINE.baseRefreshAfterMs - 1, mainMovedAt: null })).toBe(false); // falls back to firstQueuedAt
    const base = { outcome: 'success' as const, wired: true, stopped: false, holdOpen: false };
    expect(decideMergeHandoff(base)).toEqual({ handoff: true });
    expect(decideMergeHandoff({ ...base, wired: false })).toEqual({ handoff: false, skip: 'no-watcher' });
    expect(decideMergeHandoff({ ...base, stopped: true })).toEqual({ handoff: false, skip: 'stopping' });
    expect(decideMergeHandoff({ ...base, kind: 'main' })).toEqual({ handoff: false, skip: 'main-record' });
    expect(decideMergeHandoff({ ...base, outcome: 'failure' })).toEqual({ handoff: false, skip: 'not-success' });
    expect(decideMergeHandoff({ ...base, outcome: 'error' })).toEqual({ handoff: false, skip: 'not-success' });
    expect(decideMergeHandoff({ ...base, holdOpen: true })).toEqual({ handoff: false, skip: 'hold-active' });
    expect(decideMergeHandoff({ ...base, enabled: false })).toEqual({ handoff: false, skip: 'disabled' });
    expect(decideMergeHandoff({ ...base, enabled: true })).toEqual({ handoff: true });
  });

  it('a head pushed during its own run keeps the FRONT of the line (the cancelled run\'s firstQueuedAt), not the back', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    await s.svc.request(1);
    s.advance(60_000);
    await s.svc.request(2);
    const t1 = s.spawned.length; // PR 1 running
    expect(t1).toBe(1);
    s.views[1] = view({ headRefOid: sha('f') });
    s.advance(60_000);
    expect(await s.svc.request(1)).toMatchObject({ ok: true, status: 'queued', position: 0 });
    expect(s.svc.snapshot().queue.map((e) => [e.pr, e.headSha])).toEqual([[1, sha('f')], [2, sha('c')]]);
    expect(s.svc.snapshot().queue[0].firstQueuedAt).toBe(Date.parse('2026-10-21T12:00:00.000Z'));
    // The cancelled run exits: PR 1's new head starts next, ahead of PR 2.
    s.alive.delete(s.spawned[0].pid);
    s.spawned[0].resolve({ status: null, signal: 'SIGTERM' });
    await s.flush();
    expect(inputOf(s, 1)).toMatchObject({ pr: 1 });
    expect(s.spawned[1].args.join(' ')).toContain('--input');
  });

  it('a moved-head request during the pre-start base read never yields two runs for one PR', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    let release!: (b: string) => void;
    let reads = 0;
    // Reads 1–2 serve the two requests; read 3 is PR 2's pre-start read (held); later reads (the moved-head request) answer at once.
    withBaseHead(s, () => { reads += 1; if (reads <= 2) return Promise.resolve(sha('b')); if (reads === 3) return new Promise((r) => { release = r; }); return Promise.resolve(sha('e')); });
    await s.svc.request(1);
    await s.svc.request(2);
    s.advance(MERGE_LINE.baseRefreshAfterMs);
    await s.finish(0, ok(record())); // PR 2's pre-start read is now pending (release not called)
    expect(s.spawned).toHaveLength(1);
    s.views[2] = view({ headRefOid: sha('f') }); // the head moves while the read is pending
    await s.svc.request(2);
    expect(s.svc.snapshot().queue.map((e) => [e.pr, e.headSha])).toEqual([[2, sha('f')]]);
    release(sha('e')); // the stale read completes: the old entry is gone, nothing starts from it
    await s.flush();
    await s.flush();
    // Exactly one run for PR 2, for its NEW head, on the base its request just read; the queue is empty.
    expect(s.spawned).toHaveLength(2);
    expect(inputOf(s, 1)).toMatchObject({ pr: 2, headSha: sha('f'), baseSha: sha('e') });
    expect(s.svc.snapshot().queue).toHaveLength(0);
    expect(s.svc.snapshot().inFlight).toEqual({ pr: 2, headSha: sha('f'), attemptRef: expect.stringMatching(/^[0-9a-f]{16}$/) });
  });

  it('the live switch: off ⇒ no hold, no counter, no watcher call, and mergeLine says so; on again ⇒ hands off', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }), 3: view({ headRefOid: sha('d') }) } });
    const calls: number[] = [];
    let on = false;
    s.svc.setMergeHandoff(async (rec) => { calls.push(rec.pr); return { acted: false, reason: 'handoff-not-eligible:held' }; }, { enabled: () => on });
    expect(s.svc.snapshot().mergeLine).toMatchObject({ wired: true, enabled: false });
    await s.svc.request(1);
    await s.svc.request(2);
    await s.svc.request(3);
    await s.finish(0, ok(greenHandoffRecord()));
    expect(calls).toEqual([]);
    expect(s.spawned).toHaveLength(2); // PR 2 started at once: nothing was held
    expect(s.svc.snapshot().mergeLine).toMatchObject({ enabled: false, hold: null, handoffs: 0 });
    expect(auditLines(s).some((l) => l.event === 'merge-handoff')).toBe(false);
    on = true;
    await s.finish(1, ok(greenHandoffRecord({ pr: 2, headSha: sha('c') })));
    await flushMergeProof(s);
    expect(calls).toEqual([2]);
    expect(s.svc.snapshot().mergeLine).toMatchObject({ enabled: true, handoffs: 1 });
  });

  it('a watcher answer after the hold timed out does not reopen the hold; a late merge still makes the next start re-read its base', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }), 3: view({ headRefOid: sha('d') }) } });
    let base = sha('b');
    withBaseHead(s, async () => base);
    let answer!: (r: MergeHandoffResult) => void;
    s.svc.setMergeHandoff(() => new Promise((r) => { answer = r; }));
    await s.svc.request(1);
    await s.svc.request(2);
    await s.svc.request(3);
    await s.finish(0, ok(greenHandoffRecord()));
    await flushMergeProof(s);
    s.advance(MERGE_LINE.handoffMaxMs);
    s.timers[0]();
    await s.flush();
    expect(s.spawned).toHaveLength(2); // PR 2 started on the timeout
    expect(s.svc.snapshot().mergeLine).toMatchObject({ hold: null, lastOutcome: 'timeout', merged: 0 });
    base = sha('e');
    s.advance(1_000);
    answer({ acted: true, reason: 'merged' }); // late
    await s.flush();
    expect(s.svc.snapshot().mergeLine).toMatchObject({ hold: null, lastOutcome: 'timeout', merged: 0 });
    expect(auditLines(s).some((l) => l.event === 'merge-handoff-late-answer' && l.acted === true)).toBe(true);
    await s.finish(1, ok(record({ pr: 2, headSha: sha('c'), outcome: 'failure' })));
    await s.flush();
    expect(inputOf(s, 2)).toMatchObject({ pr: 3, baseSha: sha('e') }); // the late merge moved main: PR 3 re-read its base
  });

  it('CMT-973: a base that moved under a queued PR is refreshed in place — same slot, same firstQueuedAt, never dequeued', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }), 3: view({ headRefOid: sha('d') }) } });
    let currentMainBase = sha('b');
    withBaseHead(s, async () => currentMainBase);
    await s.svc.request(1); // runs
    await s.svc.request(2);
    s.advance(60_000);
    await s.svc.request(3);
    const t2 = s.svc.snapshot().queue[0].firstQueuedAt;
    s.views[2] = view({ headRefOid: sha('c'), baseRefOid: sha('e') }); // main moved
    currentMainBase = sha('e');
    s.advance(60_000);
    expect(await s.svc.request(2, { explicit: false })).toEqual({ ok: true, status: 'already-queued', position: 0 });
    const q = s.svc.snapshot().queue;
    expect(q.map((e) => e.pr)).toEqual([2, 3]);
    expect(q[0]).toMatchObject({ baseSha: sha('e'), firstQueuedAt: t2 });
    const events = auditLines(s).map((l) => l.event);
    expect(events).toContain('base-updated');
    expect(events).not.toContain('dequeued');
    // The durable queue carries the refreshed base and when it was resolved.
    const saved = JSON.parse(fs.readFileSync(s.svc.queuePath, 'utf-8')) as { entries: Array<{ pr: number; baseSha: string; baseResolvedAt?: number }> };
    expect(saved.entries.find((e) => e.pr === 2)).toMatchObject({ baseSha: sha('e'), baseResolvedAt: expect.any(Number) });
  });

  it('a moved head takes the old entry\'s slot and keeps its firstQueuedAt (attempts start over)', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }), 3: view({ headRefOid: sha('d') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    s.advance(60_000);
    await s.svc.request(3);
    const t2 = s.svc.snapshot().queue[0].firstQueuedAt;
    s.views[2] = view({ headRefOid: sha('f') });
    s.advance(60_000);
    expect(await s.svc.request(2)).toEqual({ ok: true, status: 'queued', position: 0 });
    const q = s.svc.snapshot().queue;
    expect(q.map((e) => [e.pr, e.headSha])).toEqual([[2, sha('f')], [3, sha('d')]]);
    expect(q[0]).toMatchObject({ firstQueuedAt: t2, attempts: 0, errorRetries: 0 });
    expect(auditLines(s).some((l) => l.event === 'queued' && l.pr === 2 && l.keptPlace === true && l.firstQueuedAt === t2)).toBe(true);
  });

  it('an entry that waited re-reads the base head right before it starts (the merge is tested with today\'s base)', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    let base = sha('b');
    withBaseHead(s, async () => base);
    await s.svc.request(1);
    await s.svc.request(2);
    expect(inputOf(s, 0).baseSha).toBe(sha('b'));
    base = sha('e');
    s.advance(MERGE_LINE.baseRefreshAfterMs);
    await s.finish(0, ok(greenHandoffRecord()));
    await s.flush();
    expect(s.spawned).toHaveLength(2);
    expect(inputOf(s, 1)).toMatchObject({ pr: 2, baseSha: sha('e') });
    expect(auditLines(s).some((l) => l.event === 'base-refreshed' && l.pr === 2 && l.newBase === sha('e'))).toBe(true);
    expect(s.svc.snapshot().inFlight).toEqual({ pr: 2, headSha: sha('c'), attemptRef: expect.stringMatching(/^[0-9a-f]{16}$/) });
  });

  it.each(['superseded', 'expired'])('refuses a %s initial base read before queuing or starting', async (cause) => {
    const s = setupWithMainObservation({ views: { 1: view() } });
    withBaseHead(s, async () => {
      if (cause === 'superseded') s.svc.noteMainHead(sha('e'), false);
      else s.advance(MERGE_LINE.baseRefreshAfterMs);
      return sha('b');
    });
    expect(await s.svc.request(1)).toEqual({ ok: false, code: 'pr-unreadable' });
    await s.flush();
    expect(s.spawned).toHaveLength(0);
    expect(s.svc.snapshot().queue).toHaveLength(0);
    withBaseHead(s, async () => sha('e'));
    expect((await s.svc.request(1)).ok).toBe(true);
    await s.flush();
    expect(inputOf(s, 0)).toMatchObject({ pr: 1, baseSha: sha('e') });
  });

  it('a re-request racing a main move cannot renew the old queue entry’s base', async () => {
    const s = setupWithMainObservation({ views: { 1: view() } });
    s.setHolders([9001]);
    await s.svc.request(1);
    const firstQueuedAt = s.svc.snapshot().queue[0].firstQueuedAt;
    s.advance(1_000);
    withBaseHead(s, async () => {
      s.svc.noteMainHead(sha('e'), false);
      return sha('b');
    });
    expect(await s.svc.request(1)).toEqual({ ok: false, code: 'pr-unreadable' });
    expect(s.svc.snapshot().queue[0]).toMatchObject({ pr: 1, firstQueuedAt });
    withBaseHead(s, async () => sha('e'));
    s.setHolders([]);
    await s.svc.tick();
    await s.flush();
    expect(inputOf(s, 0)).toMatchObject({ pr: 1, baseSha: sha('e') });
  });

  it('defers a failed required read without losing age, then retries on the new main', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    const firstQueuedAt = s.svc.snapshot().queue[0].firstQueuedAt;
    s.advance(1_000);
    s.svc.noteMainHead(sha('e'), false);
    await s.svc.settle();
    withBaseHead(s, async () => null);
    await s.finish(0, ok(greenHandoffRecord()));
    await s.flush();
    expect(s.spawned).toHaveLength(1);
    expect(s.svc.snapshot().queue[0]).toMatchObject({ pr: 2, firstQueuedAt, attempts: 0 });
    expect(auditLines(s).filter((l) => l.event === 'base-refresh-failed' && l.pr === 2)).toHaveLength(1);
    withBaseHead(s, async () => sha('e'));
    s.advance(59_999);
    await s.svc.tick();
    await s.flush();
    expect(s.spawned).toHaveLength(1);
    s.advance(1);
    await s.svc.tick();
    await s.flush();
    expect(s.spawned).toHaveLength(2);
    expect(inputOf(s, 1)).toMatchObject({ pr: 2, baseSha: sha('e') });
  });

  /** Change 2 waits behind change 1; at its start `read` answers the base read. Returns the waits asked of the timer. */
  const waitingBehindALanding = async (read: (s: ReturnType<typeof setupWithMainObservation>) => string | null) => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    s.advance(MERGE_LINE.baseRefreshAfterMs);
    withBaseHead(s, async () => read(s));
    const waits: Array<{ fn: () => void; ms: number }> = [];
    (s.svc as unknown as { seams: { setTimer: (fn: () => void, ms: number) => void } }).seams.setTimer = (fn, ms) => { waits.push({ fn, ms }); };
    await s.finish(0, ok(greenHandoffRecord()));
    await s.flush();
    expect(s.spawned).toHaveLength(1);
    expect(auditLines(s).filter((l) => l.event === 'base-refresh-failed' && l.pr === 2)).toHaveLength(1);
    withBaseHead(s, async () => sha('e'));
    return { s, waits };
  };

  it('looks again 5 seconds after a landing overtook a good base read, without waiting for a tick', async () => {
    const { s, waits } = await waitingBehindALanding((h) => { h.svc.noteMainHead(sha('e'), false); return sha('b'); });
    const again = waits.filter((w) => w.ms === 5_050);
    expect(again).toHaveLength(1);
    s.advance(4_999);
    await s.svc.tick();
    await s.flush();
    expect(s.spawned).toHaveLength(1);
    s.advance(51);
    again[0].fn();
    await s.flush();
    expect(s.spawned).toHaveLength(2);
    expect(inputOf(s, 1)).toMatchObject({ pr: 2, baseSha: sha('e') });
  });

  it.each([
    ['GitHub does not answer', () => null],
    ['GitHub does not answer while main moves', (h) => { h.svc.noteMainHead(sha('e'), false); return null; }],
    ['the answer came too late', (h) => { h.advance(MERGE_LINE.baseRefreshAfterMs); return sha('b'); }],
  ] as Array<[string, (h: ReturnType<typeof setupWithMainObservation>) => string | null]>)('keeps the full minute when %s', async (_name, read) => {
    const { s, waits } = await waitingBehindALanding(read);
    expect(waits.filter((w) => w.ms === 5_050)).toHaveLength(0);
    s.advance(59_999);
    await s.svc.tick();
    await s.flush();
    expect(s.spawned).toHaveLength(1);
    s.advance(1);
    await s.svc.tick();
    await s.flush();
    expect(s.spawned).toHaveLength(2);
    expect(inputOf(s, 1)).toMatchObject({ pr: 2, baseSha: sha('e') });
  });

  it('never derives a green from a superseded base read, even when the old merge inputs match', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('a') }) } });
    await s.svc.request(1);
    withBaseHead(s, async () => sha('9'));
    await s.svc.request(2);
    s.advance(MERGE_LINE.baseRefreshAfterMs);
    withBaseHead(s, async () => {
      s.svc.noteMainHead(sha('e'), false);
      return sha('b');
    });
    await s.finish(0, ok(greenHandoffRecord()));
    await s.flush();
    expect(s.spawned).toHaveLength(1);
    expect(s.svc.getRecord(2, sha('a'), 'main')).toBeNull();
    expect(s.svc.snapshot().queue[0]).toMatchObject({ pr: 2, baseSha: sha('9') });
    expect(auditLines(s)).toContainEqual(expect.objectContaining({ event: 'base-refresh-failed', pr: 2, reason: 'superseded' }));
  });

  it('identical merge inputs already verified green derive a record at start instead of a second run', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('a') }) } }); // same head, a different PR
    let base = sha('9');
    withBaseHead(s, async () => base);
    base = sha('b');
    await s.svc.request(1); // runs with base b
    base = sha('9');
    await s.svc.request(2); // queued with base z (no dedupe: different inputs)
    base = sha('b');
    s.advance(MERGE_LINE.baseRefreshAfterMs);
    await s.finish(0, ok(greenHandoffRecord()));
    await s.flush();
    expect(s.spawned).toHaveLength(1);
    expect(s.svc.getRecord(2, sha('a'), 'main')).toMatchObject({ pr: 2, outcome: 'success' });
    expect(auditLines(s).some((l) => l.event === 'derived-at-start' && l.pr === 2)).toBe(true);
    expect(s.svc.snapshot().queue).toHaveLength(0);
  });

  it('a green record is handed to the watcher at once and the queue is held until it answers; a merge makes the next verify re-read its base', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    let base = sha('b');
    withBaseHead(s, async () => base);
    const calls: Array<{ pr: number; ctx: unknown }> = [];
    let answer!: (r: MergeHandoffResult) => void;
    s.svc.setMergeHandoff((rec, ctx) => { calls.push({ pr: rec.pr, ctx }); return new Promise((r) => { answer = r; }); });
    expect(s.svc.snapshot().mergeLine).toMatchObject({ wired: true, hold: null, handoffs: 0, merged: 0 });
    await s.svc.request(1);
    await s.svc.request(2);
    await s.finish(0, ok(greenHandoffRecord()));
    await flushMergeProof(s);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ pr: 1, ctx: { baseIsCurrentMain: true, currentMainHead: sha('b') } });
    expect(s.spawned).toHaveLength(1); // PR 2 waits behind the hold
    expect(s.svc.snapshot().inFlight).toBeNull();
    expect(s.svc.snapshot().mergeLine).toMatchObject({ hold: { pr: 1, headSha: sha('a') }, handoffs: 1, merged: 0, lastPr: 1 });
    await s.svc.tick(); // a tick during the hold starts nothing
    expect(s.spawned).toHaveLength(1);
    base = sha('e'); // the merge moved main
    s.advance(1_000);
    answer({ acted: true, reason: 'merged' });
    await s.flush();
    await s.flush();
    expect(s.spawned).toHaveLength(2);
    expect(inputOf(s, 1)).toMatchObject({ pr: 2, baseSha: sha('e') }); // tested on top of the merge (well inside the 5-min refresh window)
    expect(s.svc.snapshot().mergeLine).toMatchObject({ hold: null, handoffs: 1, merged: 1, lastOutcome: 'merged' });
    const ev = auditLines(s);
    expect(ev.some((l) => l.event === 'merge-handoff' && l.pr === 1)).toBe(true);
    expect(ev.some((l) => l.event === 'merge-handoff-result' && l.pr === 1 && l.acted === true && l.outcome === 'merged')).toBe(true);
    expect(ev.some((l) => l.event === 'base-refreshed' && l.pr === 2)).toBe(true);
  });

  it('the hand-off context says whether the record\'s base is the current main head', async () => {
    const s = setupWithMainObservation({ views: { 1: view() } });
    const ctxs: unknown[] = [];
    s.svc.setMergeHandoff(async (_r, ctx) => { ctxs.push(ctx); return { acted: false, reason: 'handoff-not-eligible:held' }; });
    await s.svc.request(1); // in flight first, so the `main` verify the observation enqueues waits behind it
    s.svc.noteMainHead(sha('b'));
    await s.svc.settle();
    await s.finish(0, ok(greenHandoffRecord()));
    await flushMergeProof(s);
    expect(ctxs).toHaveLength(1);
    expect(ctxs[0]).toMatchObject({ baseIsCurrentMain: true, currentMainHead: sha('b') });
  });

  it('a refused hand-off releases the hold with no retry; failure, error and main records are never offered; a second green record during a hold is left to the watcher', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }), 3: view({ headRefOid: sha('a') }), 4: view({ headRefOid: sha('d') }) } });
    const calls: number[] = [];
    let answer!: (r: MergeHandoffResult) => void;
    s.svc.setMergeHandoff((rec) => { calls.push(rec.pr); return new Promise((r) => { answer = r; }); });
    await s.svc.request(1);
    await s.svc.request(2);
    await s.finish(0, ok(greenHandoffRecord()));
    await flushMergeProof(s);
    expect(calls).toEqual([1]);
    // PR 3 shares PR 1's merge inputs: its derived green record arrives during the hold and is NOT offered.
    expect(await s.svc.request(3)).toMatchObject({ ok: true, status: 'recorded' });
    expect(calls).toEqual([1]);
    expect(auditLines(s).some((l) => l.event === 'merge-handoff-skipped' && l.pr === 3 && l.reason === 'hold-active')).toBe(true);
    answer({ acted: false, reason: 'handoff-not-eligible:held' });
    await s.flush();
    expect(calls).toEqual([1]); // no retry inside the line
    expect(s.svc.snapshot().mergeLine).toMatchObject({ hold: null, handoffs: 1, merged: 0, lastOutcome: 'handoff-not-eligible:held' });
    expect(s.spawned).toHaveLength(2); // PR 2 started once the hold was released
    await s.finish(1, ok(record({ pr: 2, headSha: sha('c'), outcome: 'failure' })));
    expect(calls).toEqual([1]); // a failure is never offered
    await s.svc.request(4);
    await s.finish(2, null); // crash → error record
    expect(calls).toEqual([1]);
    expect(s.svc.snapshot().mergeLine.hold).toBeNull();
  });

  it('the hold is bounded: the timer releases it and the next verify starts; a hand-off that throws releases it too', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    s.svc.setMergeHandoff(() => new Promise(() => { /* never answers */ }));
    await s.svc.request(1);
    await s.svc.request(2);
    await s.finish(0, ok(greenHandoffRecord()));
    await flushMergeProof(s);
    expect(s.spawned).toHaveLength(1);
    expect(s.timers).toHaveLength(1);
    s.advance(MERGE_LINE.handoffMaxMs);
    s.timers[0]();
    await s.flush();
    expect(s.spawned).toHaveLength(2);
    expect(s.svc.snapshot().mergeLine).toMatchObject({ hold: null, lastOutcome: 'timeout' });
    expect(auditLines(s).some((l) => l.event === 'merge-handoff-result' && l.outcome === 'timeout' && l.heldMs === MERGE_LINE.handoffMaxMs)).toBe(true);

    const s2 = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    s2.svc.setMergeHandoff(async () => { throw new Error('watcher down'); });
    await s2.svc.request(1);
    await s2.svc.request(2);
    await s2.finish(0, ok(greenHandoffRecord()));
    await flushMergeProof(s2);
    await s2.flush();
    expect(s2.spawned).toHaveLength(2);
    expect(s2.svc.snapshot().mergeLine.lastOutcome).toBe('error:handoff');
    expect(auditLines(s2).some((l) => l.event === 'merge-handoff-result'
      && l.outcome === 'error:handoff' && l.detail === 'unclassified-read-error')).toBe(true);
  });

  it('a planned restart waits for the merge: the hold marker is there before the run marker goes, and it ends with the hand-off', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    const holdFile = path.join(s.stateDir, 'state', 'local-verify', 'merge-hold.json');
    const phase = () => (fs.existsSync(holdFile) ? (JSON.parse(fs.readFileSync(holdFile, 'utf-8')) as { v: number; phase: string }).phase : null);
    const seen: Array<{ run: boolean; hold: string | null }> = [];
    s.svc.setRunEndedListener(() => { seen.push({ run: fs.existsSync(s.intentPath), hold: phase() }); });
    let answer!: (r: MergeHandoffResult) => void;
    s.svc.setMergeHandoff(() => new Promise((r) => { answer = r; }));
    await s.svc.request(1);
    await s.svc.request(2);
    await s.finish(0, ok(greenHandoffRecord()));
    await flushMergeProof(s);
    // The run child is gone and the hand-off is open: the restart guard still has a marker, and
    // nothing told a waiting restart to go in between.
    expect(fs.existsSync(s.intentPath)).toBe(false);
    expect(phase()).toBe('handoff');
    expect(seen).toEqual([]);
    expect(s.svc.restartHolds(3_600_000).map((h) => h.name)).toEqual(['local-verify:merge-pr-1']);
    s.advance(10 * 60_000); // bounded: ten minutes after the hand-off opened the updater stops waiting
    expect(s.svc.restartHolds(3_600_000)).toEqual([]);
    answer({ acted: true, reason: 'merged' });
    await s.flush();
    // PR 2 started in the same tick the hold ended, so its own run marker is what holds now.
    expect(seen[0]).toMatchObject({ hold: null });
    expect(s.spawned).toHaveLength(2);
    expect(s.svc.restartHolds(3_600_000).map((h) => h.name)).toEqual(['local-verify:pr-2']);
  });

  it('a red run, a refused hand-off and a detached watcher leave no merge hold behind', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }), 3: view({ headRefOid: sha('d') }) } });
    const holdFile = path.join(s.stateDir, 'state', 'local-verify', 'merge-hold.json');
    let ended = 0;
    s.svc.setRunEndedListener(() => { ended++; });
    s.svc.setMergeHandoff(async () => ({ acted: false, reason: 'refused:needs-independent-review' }));
    await s.svc.request(1);
    await s.svc.request(2);
    await s.svc.request(3);
    await s.finish(0, ok(record({ outcome: 'failure' }))); // red: settling ends at once
    expect(fs.existsSync(holdFile)).toBe(false);
    expect(ended).toBe(1);
    await s.finish(1, ok(greenHandoffRecord({ pr: 2, headSha: sha('c') }))); // green, the watcher refuses
    await flushMergeProof(s);
    await s.flush();
    expect(fs.existsSync(holdFile)).toBe(false);
    expect(ended).toBe(2);
    s.svc.setMergeHandoff(null);
    await s.finish(2, ok(record({ pr: 3, headSha: sha('d') }))); // no merge line: exactly the old behavior
    expect(fs.existsSync(holdFile)).toBe(false);
    expect(ended).toBe(3);
  });

  it('a merge-hold marker left by the previous process is removed at boot, and a marker that cannot be written still lets a waiting restart go', async () => {
    const s = setupWithMainObservation({ views: { 1: view() } });
    const holdFile = path.join(s.stateDir, 'state', 'local-verify', 'merge-hold.json');
    fs.writeFileSync(holdFile, JSON.stringify({ v: 1, phase: 'handoff', since: Date.now() }));
    s.svc.shutdown();
    const restarted = setupWithMainObservation({ stateDir: s.stateDir, views: { 1: view() } });
    await restarted.svc.boot();
    expect(fs.existsSync(holdFile)).toBe(false);
    // The marker path is a directory: every write fails. A red run must still announce its end.
    fs.mkdirSync(holdFile);
    let ended = 0;
    restarted.svc.setRunEndedListener(() => { ended++; });
    restarted.svc.setMergeHandoff(async () => ({ acted: false, reason: 'handoff-not-eligible:held' }));
    await restarted.svc.request(1);
    await restarted.finish(0, ok(record({ outcome: 'failure' })));
    expect(ended).toBe(1);
    expect(auditLines(restarted).some((l) => l.event === 'merge-hold-write-failed')).toBe(true);
    SafeFsExecutor.safeRmSync(holdFile, { recursive: true, force: true, operation: 'LocalVerifyService.test.ts:merge-hold-unwritable' });
  });

  it('with no watcher attached (or detached again) records are left to the watcher\'s ticks and nothing is held', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    s.svc.setMergeHandoff(async () => ({ acted: true, reason: 'merged' }));
    s.svc.setMergeHandoff(null);
    expect(s.svc.snapshot().mergeLine.wired).toBe(false);
    await s.svc.request(1);
    await s.svc.request(2);
    await s.finish(0, ok(greenHandoffRecord()));
    expect(s.spawned).toHaveLength(2);
    expect(s.svc.snapshot().mergeLine).toMatchObject({ wired: false, hold: null, handoffs: 0 });
  });

  it('shutdown during a hold: nothing starts afterwards and the waiting entry is in the durable queue', async () => {
    const s = setupWithMainObservation({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    let answer!: (r: MergeHandoffResult) => void;
    s.svc.setMergeHandoff(() => new Promise((r) => { answer = r; }));
    await s.svc.request(1);
    await s.svc.request(2);
    await s.finish(0, ok(greenHandoffRecord()));
    await flushMergeProof(s);
    s.svc.shutdown();
    answer({ acted: true, reason: 'merged' });
    await s.flush();
    expect(s.spawned).toHaveLength(1);
    const saved = JSON.parse(fs.readFileSync(s.svc.queuePath, 'utf-8')) as { entries: Array<{ pr: number }> };
    expect(saved.entries.map((e) => e.pr)).toEqual([2]);
  });
});

// ── Verifier changed on disk (2026-10-24: 00:12:52Z, 10:36:40Z, 2026-10-25T02:59:55Z): an update replaced the dist under the running server ──
import { VERIFIER_HOLD_SIGNAL_MS, isVerifierMismatch } from '../../../src/localVerify/LocalVerifyService.js';

describe('verifier changed on disk: a verifier-mismatch holds the queue for the restart instead of erroring every entry', () => {
  const mismatch = (child = 'vh2:new') => ({ kind: 'crash', detail: `verifier-mismatch: server 1.0.0, child ${child}` } as unknown as VerifyRunResult);
  const audit = (dir: string) => fs.readFileSync(path.join(dir, 'logs', 'local-verify.jsonl'), 'utf-8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
  const queueOnDisk = (dir: string) => (JSON.parse(fs.readFileSync(path.join(dir, 'state', 'local-verify', 'queue.json'), 'utf-8')) as { entries: Array<{ pr: number; attempts: number; errorRetries: number }> }).entries;

  it('isVerifierMismatch: the child\'s refusal and nothing else', () => {
    expect(isVerifierMismatch({ kind: 'crash', detail: 'verifier-mismatch: server a, child b' })).toBe(true);
    expect(isVerifierMismatch({ kind: 'crash', detail: 'ENOSPC' })).toBe(false);
    expect(isVerifierMismatch({ kind: 'crash', detail: '' })).toBe(false);
    expect(isVerifierMismatch(null)).toBe(false);
    expect(isVerifierMismatch(ok(record()))).toBe(false);
  });

  it('(a) the mismatch puts the entry back at the head with its attempts unchanged, audits one event, and starts nothing further', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }), 3: view({ headRefOid: sha('e') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    await s.svc.request(3);
    expect(s.spawned).toHaveLength(1); // PR 1 running (attempts 1)
    await s.finish(0, mismatch());
    // Back at the head, in order, the attempt not counted; no retry counter burned.
    expect(s.svc.snapshot().queue.map((e) => [e.pr, e.attempts, e.errorRetries])).toEqual([[1, 0, 0], [2, 0, 0], [3, 0, 0]]);
    expect(s.svc.snapshot().inFlight).toBeNull();
    expect(s.svc.snapshot().verifierHold).toMatchObject({ where: 'run', detail: expect.stringMatching(/^verifier-mismatch/) });
    // Nothing more starts, however many ticks and requests: the cascade that burned 10 PRs in one second is closed.
    for (let i = 0; i < 5; i++) { s.advance(30_000); await s.svc.tick(); }
    expect(await s.svc.request(4)).toEqual({ ok: false, code: 'pr-unreadable' }); // an unknown PR is still refused as usual…
    s.views[4] = view({ headRefOid: sha('f') });
    expect(await s.svc.request(4)).toMatchObject({ ok: true, status: 'queued' }); // …a readable one still queues (behind the held ones)
    expect(s.spawned).toHaveLength(1);
    expect(s.svc.snapshot().queue.map((e) => e.pr)).toEqual([1, 2, 3, 4]);
    expect(audit(s.stateDir).filter((l) => l.event === 'verifier-changed')).toHaveLength(1);
    expect(audit(s.stateDir).filter((l) => l.event === 'verifier-changed')[0]).toMatchObject({ where: 'run', pr: 1, headSha: sha('a'), serverVersion: '1.0.0' });
    expect(audit(s.stateDir).some((l) => l.event === 'run-error' || l.event === 'error-auto-retry' || l.event === 'record')).toBe(false);
    // The durable queue carries every entry, intact, for the next boot.
    expect(queueOnDisk(s.stateDir).map((e) => [e.pr, e.attempts, e.errorRetries])).toEqual([[1, 0, 0], [2, 0, 0], [3, 0, 0], [4, 0, 0]]);
  });

  it('(c) no error record is written for a mismatch: the journal stays empty, GET record is null, and the next boot drops nothing as already-recorded', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    await s.finish(0, mismatch());
    expect(s.records).toEqual([]);
    expect(s.svc.getRecord(1, sha('a'), 'main')).toBeNull();
    expect(fs.existsSync(s.svc.journalPath)).toBe(false);
    expect(s.svc.snapshot().records).toBe(0);
  });

  describe('a restored entry is never tested on the PR view\'s stale base (2026-11-13: two runs on a 7-hour-old main)', () => {
    type Seams = { seams: { baseHead?: (b: string) => Promise<string | null> } };
    const inputOf = (s: ReturnType<typeof setup>, i = 0) => JSON.parse(fs.readFileSync(s.spawned[i].args[s.spawned[i].args.indexOf('--input') + 1], 'utf-8')) as { pr: number; baseSha: string };
    const savedQueue = async (currentMain: string) => {
      // PR 1 runs; PR 2 waits in the queue with the base this service resolved: today's main.
      const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
      (s.svc as unknown as Seams).seams.baseHead = async () => currentMain;
      await s.svc.request(1);
      await s.svc.request(2);
      expect(queueOnDisk(s.stateDir).find((e) => e.pr === 2)).toMatchObject({ baseSha: currentMain });
      s.svc.shutdown();
      return s;
    };

    it('restore keeps the saved base, and the pre-start refresh reads today\'s head even though the base was resolved seconds before the restart', async () => {
      const s = await savedQueue(sha('e'));
      // GitHub's view of both PRs still carries the base from when they were opened (sha('b')).
      const s2 = setup({ stateDir: s.stateDir, views: s.views });
      const reads: string[] = [];
      (s2.svc as unknown as Seams).seams.baseHead = async (b) => { reads.push(b); return sha('f'); }; // main moved again while the server was down
      await s2.svc.boot();
      for (const e of s2.svc.snapshot().queue) expect(e.baseSha, `PR ${e.pr} restored on the PR view's stale base`).not.toBe(sha('b'));
      await s2.svc.tick();
      await s2.flush(); // a restored entry re-reads its base before it starts
      expect(s2.spawned).toHaveLength(1);
      expect(reads).toContain('main');
      expect(inputOf(s2).baseSha).toBe(sha('f'));
      expect(audit(s.stateDir).map((l) => l.event)).toContain('base-refreshed');
    });

    it('keeps restored work pending when the reader is absent, then requires a new read', async () => {
      const s = await savedQueue(sha('e'));
      const s2 = setup({ stateDir: s.stateDir, views: s.views });
      delete (s2.svc as unknown as Seams).seams.baseHead;
      await s2.svc.boot();
      await s2.svc.tick();
      await s2.flush();
      expect(s2.spawned).toHaveLength(0);
      expect(s2.svc.snapshot().queue.find((e) => e.pr === 2)).toMatchObject({ baseSha: sha('e') });
      expect(audit(s.stateDir).map((l) => l.event)).toContain('base-refresh-failed');
      (s2.svc as unknown as Seams).seams.baseHead = async () => sha('f');
      s2.advance(60_000);
      await s2.svc.tick();
      await s2.flush();
      expect(inputOf(s2).baseSha).toBe(sha('f'));
    });

    it('the "never resolved" marker is not written to the durable queue, and a later request records a real resolution time', async () => {
      const s = await savedQueue(sha('e'));
      const s2 = setup({ stateDir: s.stateDir, views: s.views });
      (s2.svc as unknown as Seams).seams.baseHead = async () => sha('e');
      await s2.svc.boot();
      const onDisk = () => JSON.parse(fs.readFileSync(s2.svc.queuePath, 'utf-8')) as { entries: Array<{ pr: number; baseResolvedAt?: number }> };
      for (const e of onDisk().entries) expect(e.baseResolvedAt ?? null, `PR ${e.pr}`).toBeNull();
      s2.advance(1_000);
      await s2.svc.request(2, { explicit: false });
      expect(onDisk().entries.find((e) => e.pr === 2)?.baseResolvedAt).toBeGreaterThan(0);
    });
  });

  it('(b) after the restart the restored queue runs again, in order, on the new verifier version', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }), 3: view({ headRefOid: sha('e') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    await s.svc.request(3);
    await s.finish(0, mismatch('vh2:new'));
    s.svc.shutdown(); // the update's restart
    expect(queueOnDisk(s.stateDir).map((e) => e.pr)).toEqual([1, 2, 3]);
    // The new process computes its verifierVersion from the new files; no hold is carried over.
    const s2 = setup({ stateDir: s.stateDir, views: s.views, verifierVersion: 'vh2:new' });
    await s2.svc.boot();
    expect(s2.svc.snapshot().verifierHold).toBeNull();
    expect(s2.svc.snapshot().queue.map((e) => [e.pr, e.attempts])).toEqual([[1, 0], [2, 0], [3, 0]]); // nothing dropped as already-recorded
    expect(audit(s.stateDir).filter((l) => l.event === 'queue-restored').pop()).toMatchObject({ restored: 3, dropped: 0 });
    await s2.svc.tick();
    await s2.flush(); // a restored entry re-reads its base before it starts
    expect(s2.spawned).toHaveLength(1);
    expect(JSON.parse(fs.readFileSync(s2.spawned[0].args[s2.spawned[0].args.indexOf('--input') + 1], 'utf-8'))).toMatchObject({ pr: 1, verifierVersion: 'vh2:new' });
    await s2.finish(0, ok(record({ verifierVersion: 'vh2:new' })));
    expect(s2.records).toHaveLength(1);
    expect(s2.spawned).toHaveLength(2); // PR 2 follows
  });

  it('a `main` entry is handled the same way: re-queued, no main record, no main error retry', async () => {
    const s = setup({ views: {} });
    s.svc.noteMainHead(sha('7'));
    await s.svc.settle();
    await s.svc.tick();
    expect(s.spawned).toHaveLength(1);
    expect(JSON.parse(fs.readFileSync(s.spawned[0].args[s.spawned[0].args.indexOf('--input') + 1], 'utf-8'))).toMatchObject({ kind: 'main', headSha: sha('7') });
    const before = s.svc.mainHealth();
    await s.finish(0, mismatch());
    expect(s.svc.snapshot().queue.map((e) => [e.kind, e.headSha, e.attempts])).toEqual([['main', sha('7'), 0]]);
    expect(s.svc.mainHealth()).toMatchObject({ state: before.state, redHead: before.redHead, lastGreenHead: before.lastGreenHead });
    expect(audit(s.stateDir).some((l) => l.event === 'main-record' || l.event === 'main-error-retry' || l.event === 'run-error')).toBe(false);
    expect(audit(s.stateDir).filter((l) => l.event === 'verifier-changed')[0]).toMatchObject({ where: 'run', kind: 'main', headSha: sha('7') });
    for (let i = 0; i < 3; i++) { s.advance(30_000); await s.svc.tick(); }
    expect(s.spawned).toHaveLength(1);
  });

  it('pre-start check: files that no longer compute the server\'s version enter the hold without spawning; matching files again release it', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    s.setDiskVersion('1.0.0'); // in step: starts as usual
    await s.svc.request(1);
    expect(s.spawned).toHaveLength(1);
    await s.svc.request(2);
    s.setDiskVersion('vh2:replaced'); // npm replaced the dist while PR 1 runs
    await s.finish(0, ok(record()));
    expect(s.records).toHaveLength(1); // the finished run is recorded under the version it ran as
    expect(s.spawned).toHaveLength(1); // PR 2 is NOT spawned into a child that would refuse
    expect(s.svc.snapshot().verifierHold).toMatchObject({ where: 'before-start', detail: 'verifier-mismatch: server 1.0.0, disk vh2:replaced' });
    expect(s.svc.snapshot().queue.map((e) => [e.pr, e.attempts])).toEqual([[2, 0]]);
    expect(audit(s.stateDir).filter((l) => l.event === 'verifier-changed')).toEqual([expect.objectContaining({ where: 'before-start', serverVersion: '1.0.0' })]);
    for (let i = 0; i < 3; i++) { s.advance(30_000); await s.svc.tick(); }
    expect(s.spawned).toHaveLength(1);
    // The files compute the server's version again (a flip that undid itself): the hold lifts, the queue resumes.
    s.setDiskVersion('1.0.0');
    s.advance(30_000);
    await s.svc.tick();
    expect(s.svc.snapshot().verifierHold).toBeNull();
    expect(s.spawned).toHaveLength(2);
    expect(audit(s.stateDir).filter((l) => l.event === 'verifier-hold-released')).toHaveLength(1);
  });

  it('an unknown on-disk version (no seam answer, or a read error) never holds: the child\'s own check decides', async () => {
    const s = setup({ views: { 1: view() } });
    s.setDiskVersion(null);
    await s.svc.request(1);
    expect(s.spawned).toHaveLength(1);
    const s2 = setup({ views: { 1: view() } });
    (s2.svc as unknown as { seams: LocalVerifyServiceSeams }).seams.installedVerifierVersion = () => { throw new Error('ENOENT mid-replacement'); };
    await s2.svc.request(1);
    expect(s2.spawned).toHaveLength(1);
    expect(s2.svc.snapshot().verifierHold).toBeNull();
  });

  it('a hold that outlives the restart it waits for is signalled once (local-verify:verifier-hold), then stays quiet', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    await s.finish(0, mismatch());
    s.advance(VERIFIER_HOLD_SIGNAL_MS - 1);
    await s.svc.tick();
    expect(s.signals).toEqual([]);
    s.advance(1);
    await s.svc.tick();
    expect(s.signals).toEqual([{ key: 'local-verify:verifier-hold', detail: expect.objectContaining({ heldMs: VERIFIER_HOLD_SIGNAL_MS, queued: 2, serverVersion: '1.0.0' }) }]);
    for (let i = 0; i < 4; i++) { s.advance(VERIFIER_HOLD_SIGNAL_MS); await s.svc.tick(); }
    expect(s.signals).toHaveLength(1);
    expect(audit(s.stateDir).filter((l) => l.event === 'verifier-hold-overdue')).toHaveLength(1);
    expect(s.spawned).toHaveLength(1); // still held: only a restart (or the files matching again) resumes
  });

  it('restartNeededForQueuedWork: false with no hold, false while held with nothing queued, true while held with work waiting', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    expect(s.svc.restartNeededForQueuedWork()).toBe(false);
    await s.svc.request(1);
    expect(s.svc.restartNeededForQueuedWork()).toBe(false); // a run in flight, no hold
    await s.finish(0, mismatch());
    expect(s.svc.snapshot().verifierHold).not.toBeNull();
    expect(s.svc.snapshot().queue.map((e) => e.pr)).toEqual([1]); // the refused entry waits for the restart
    expect(s.svc.restartNeededForQueuedWork()).toBe(true);
    // The same hold with an empty queue needs no restart on anyone's behalf.
    (s.svc as unknown as { queue: unknown[] }).queue.length = 0;
    expect(s.svc.restartNeededForQueuedWork()).toBe(false);
    await s.svc.request(2);
    expect(s.svc.restartNeededForQueuedWork()).toBe(true);
    // A stopped service answers false whatever it held.
    s.svc.shutdown();
    expect(s.svc.restartNeededForQueuedWork()).toBe(false);
  });

  it('an ordinary crash is still an error record with one automatic re-run (the mismatch path changed nothing else)', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.finish(0, { kind: 'crash', detail: 'spawn ENOMEM' } as unknown as VerifyRunResult);
    expect(s.spawned).toHaveLength(2); // the error auto-retry
    await s.finish(1, null);
    expect(s.records.map((r) => r.errorStep)).toEqual(['crash', 'crash']);
    expect(s.svc.snapshot().verifierHold).toBeNull();
  });
});

// ── 2026-10-25: a restart deferred only for this verifier pauses new starts; closed PRs are skipped ──

describe('a deferred restart is a pending update (the applied-but-not-restarted gap)', () => {
  it('a planned restart from another writer holds the next PR until the flag is consumed', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    expect(s.spawned).toHaveLength(1);
    const flagPath = path.join(s.stateDir, 'state', 'restart-requested.json');
    fs.writeFileSync(flagPath, JSON.stringify({
      requestedAt: '2026-10-21T10:00:00.000Z',
      expiresAt: '2026-10-21T11:00:00.000Z',
      plannedRestart: true,
      requestedBy: 'setting-change',
    }));
    await s.finish(0, ok(record()));
    await s.svc.tick();
    expect(s.spawned).toHaveLength(1);
    expect(s.svc.snapshot().queue.map((entry) => entry.pr)).toEqual([2]);
    await s.svc.tick();
    expect(s.spawned).toHaveLength(1); // the request survives the original one-hour TTL
    SafeFsExecutor.safeUnlinkSync(flagPath, { operation: 'LocalVerifyService.test.ts:planned-restart-consumed' }); // the supervisor consumed the request
    await s.svc.tick();
    expect(s.spawned).toHaveLength(2);
  });

  it('a genuinely deferred request keeps the queue paused through its delivery window', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    const flagPath = path.join(s.stateDir, 'state', 'restart-requested.json');
    const markerPath = path.join(s.stateDir, 'state', 'local-verify', 'inflight.json');
    const flag = { requestedAt: new Date(T0).toISOString(), expiresAt: new Date(T0 + 60 * 60_000).toISOString(), plannedRestart: true };
    fs.writeFileSync(flagPath, JSON.stringify(flag));
    const marker = JSON.parse(fs.readFileSync(markerPath, 'utf8'));
    fs.writeFileSync(markerPath, JSON.stringify({ ...marker, pid: process.pid }));
    expect(markPlannedRestartDeferred(s.stateDir, flag, T0)).toBe(true);
    await s.finish(0, ok(record()));
    s.advance(VERIFY_RESTART_HOLD_MS + 1);
    await s.svc.tick();
    expect(s.spawned).toHaveLength(1); // the supervisor is due to consume this request
    SafeFsExecutor.safeUnlinkSync(flagPath, { operation: 'LocalVerifyService.test.ts:deferred-restart-consumed' });
    await s.svc.tick();
    await s.flush();
    expect(s.spawned).toHaveLength(2);
  });

  it('pauses during install and until this process restarts, even for a manual apply with no deferral', () => {
    const base = { config: { autoApply: false }, pendingUpdate: null, coalescingUntil: null,
      pendingUpdateDetectedAt: '2026-10-21T08:00:00.000Z', restartDeferral: null };
    const active = { ...base, updateActivationPendingSince: '2026-10-21T12:00:00.000Z' };
    expect(updatePendingFromAutoUpdater(active, [])).toEqual({ pending: true, pendingSinceMs: T0, otherBlockers: false });
    expect(decideUpdatePause(updatePendingFromAutoUpdater(active, []), T0 + UPDATE_PAUSE_MAX_MS)).toBe(true);
    expect(decideUpdatePause(updatePendingFromAutoUpdater(active, []), T0 + UPDATE_PAUSE_MAX_MS + 1)).toBe(false);
    expect(updatePendingFromAutoUpdater(active, ['hold:local-verify:pr-1']).otherBlockers).toBe(false);
    expect(updatePendingFromAutoUpdater(active, ['hold:pairing-invite:one']).otherBlockers).toBe(false);
    expect(updatePendingFromAutoUpdater({ ...active, updateActivationPendingSince: null }, []).pending).toBe(false);
    expect(updatePendingFromAutoUpdater({ ...active, updateActivationPendingSince: 'invalid' }, []).pending).toBe(false);
  });

  it('updatePendingFromAutoUpdater: an active restartDeferral with pendingUpdate cleared is pending, timed from firstDeferredAt', () => {
    const base = { config: { autoApply: true }, pendingUpdate: null, coalescingUntil: null, pendingUpdateDetectedAt: null };
    const deferral = { active: true, firstDeferredAt: '2026-10-21T12:00:00.000Z' };
    expect(updatePendingFromAutoUpdater({ ...base, restartDeferral: deferral }, ['hold:local-verify:pr-1']))
      .toEqual({ pending: true, pendingSinceMs: T0, otherBlockers: false });
    // Not active, absent or null: not pending (both sides of the boundary).
    expect(updatePendingFromAutoUpdater({ ...base, restartDeferral: { ...deferral, active: false } }, []).pending).toBe(false);
    expect(updatePendingFromAutoUpdater({ ...base, restartDeferral: null }, []).pending).toBe(false);
    expect(updatePendingFromAutoUpdater(base, []).pending).toBe(false);
    // The earlier of detection and first deferral starts the 120-minute cap.
    expect(updatePendingFromAutoUpdater({ ...base, pendingUpdateDetectedAt: '2026-10-21T11:00:00.000Z', restartDeferral: deferral }, []).pendingSinceMs)
      .toBe(T0 - 3_600_000);
    // Something else delaying the restart still never pauses.
    expect(updatePendingFromAutoUpdater({ ...base, restartDeferral: deferral }, ['echo-topic-1', 'hold:local-verify:pr-1']).otherBlockers).toBe(true);
  });

  it('through the real AutoUpdater: once the restart is deferred only for a running verify, the next queued verify does not start; the restart then goes ahead', async () => {
    const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lv-au-gap-')));
    dirs.push(tmp);
    fs.mkdirSync(path.join(tmp, 'state'), { recursive: true });
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const checker = { getInstalledVersion: vi.fn().mockReturnValue('0.9.8'), check: vi.fn(), applyUpdate: vi.fn(), getLastCheck: vi.fn().mockReturnValue(null) } as unknown as UpdateChecker;
    const st = { get: vi.fn().mockReturnValue(997), set: vi.fn() } as unknown as StateManager;
    const u = new AutoUpdater(checker, st, tmp, { preRestartDelaySecs: 0 });
    let restarted: AutoUpdater | null = null;
    const pause = skipRestartPause();
    try {
      const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
      s.advance(Date.now() - T0); // the AutoUpdater reads the real clock
      await s.svc.request(1);
      await s.svc.request(2);
      u.setSessionDeps({ listRunningSessions: () => [] });
      registerLocalVerifyRestartHold(u, s.svc);
      const gated = () => (u as unknown as { gatedRestart(v: string, b?: boolean): Promise<void> }).gatedRestart('0.9.9', false);
      await gated();
      // The apply already cleared pendingUpdate: only the deferral says the update is waiting.
      expect(u.getStatus().pendingUpdate).toBeNull();
      expect(u.getStatus().restartDeferral).toMatchObject({ active: true, currentBlockers: ['local-verify:pr-1'] });
      await s.finish(0, ok(record()));
      await s.svc.tick();
      expect(s.spawned).toHaveLength(1); // PR 2 waits: the running one finished, nothing new started
      expect(s.svc.snapshot().queue.map((e) => e.pr)).toEqual([2]);
      expect(fs.readFileSync(s.svc.auditPath, 'utf-8')).toContain('"event":"update-pause"');
      expect(s.svc.restartHolds(4 * 3_600_000)).toEqual([]);
      await gated(); // the 5-minute retry: nothing holds it now
      // The request file is written a moment after the gate opens. Wait for the file, not for a
      // fixed 50 ms: on a loaded machine that was sometimes too short (seen 2026-11-13).
      const requestFile = path.join(tmp, 'state', 'restart-requested.json');
      for (let waited = 0; waited < 5000 && !fs.existsSync(requestFile); waited += 25) await new Promise((r) => setTimeout(r, 25));
      expect(fs.existsSync(requestFile)).toBe(true);
      // The updater stamped the request with the real clock; bring the verifier's clock up to it before judging.
      // Left frozen at the test's start, a request stamped more than FUTURE_CLOCK_SKEW_MS (5 s) later reads as
      // from the future and pauses nothing (seen on the loaded Studio main check of 12 Dec 2026). In production
      // both read Date.now(), so the request is never ahead.
      s.advance(Math.max(0, Date.now() - s.now()));
      // The old process still runs stale code, so the new marker keeps the queue
      // paused until a fresh process replaces its updater and restarts admission.
      await s.svc.tick();
      expect(s.spawned).toHaveLength(1);
      u.stop();
      restarted = new AutoUpdater(checker, st, tmp, { preRestartDelaySecs: 0 });
      restarted.setSessionDeps({ listRunningSessions: () => [] });
      registerLocalVerifyRestartHold(restarted, s.svc);
      await s.svc.tick();
      expect(s.spawned).toHaveLength(2);
    } finally {
      restarted?.stop();
      u.stop();
      pause.mockRestore();
      log.mockRestore();
    }
  });
});

describe('closed PRs are skipped', () => {
  it('POST for a merged or closed PR answers pr-closed and queues nothing; an unknown answer queues it', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) }, open: { 1: false, 2: null } });
    expect(await s.svc.request(1)).toEqual({ ok: false, code: 'pr-closed' });
    expect(s.spawned).toHaveLength(0);
    expect(fs.readFileSync(s.svc.auditPath, 'utf-8')).toContain('"reason":"pr-closed"');
    expect(await s.svc.request(2)).toMatchObject({ ok: true, status: 'queued' });
    expect(s.spawned).toHaveLength(1);
  });

  it('a pr-closed refusal also drops the queued entry for that PR; a run in flight carries on', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    await s.svc.request(1); // in flight
    await s.svc.request(2); // queued
    s.open[1] = false;
    s.open[2] = false;
    expect(await s.svc.request(2)).toEqual({ ok: false, code: 'pr-closed' });
    expect(s.svc.snapshot().queue.map((e) => e.pr)).toEqual([]);
    expect(await s.svc.request(1)).toEqual({ ok: false, code: 'pr-closed' });
    expect(s.svc.snapshot().inFlight?.pr).toBe(1); // not cancelled
    const rows = fs.readFileSync(s.svc.auditPath, 'utf-8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(rows.some((r) => r.event === 'dequeued' && r.pr === 2 && r.reason === 'closed')).toBe(true);
  });

  it('a PR that closed while it waited is dequeued (reason closed) at pick time, not started; an unknown answer still starts', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }), 3: view({ headRefOid: sha('e') }), 4: view({ headRefOid: sha('f') }) } });
    for (const pr of [1, 2, 3, 4]) await s.svc.request(pr);
    s.advance(MERGE_LINE.baseRefreshAfterMs + 60_000); // they waited: the pre-start check runs
    s.open[2] = false; // merged while it waited
    s.open[3] = null; // GitHub unreadable: keeps its place
    await s.finish(0, ok(record()));
    await s.flush();
    await s.flush();
    expect(s.spawned).toHaveLength(2);
    const started = JSON.parse(fs.readFileSync(s.spawned[1].args[s.spawned[1].args.indexOf('--input') + 1], 'utf-8'));
    expect(started.pr).toBe(3);
    expect(s.svc.snapshot().queue.map((e) => e.pr)).toEqual([4]);
    const audit = fs.readFileSync(s.svc.auditPath, 'utf-8');
    const rows = audit.trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(rows.some((r) => r.event === 'dequeued' && r.pr === 2 && r.reason === 'closed')).toBe(true);
    expect(rows.some((r) => r.event === 'dequeued' && r.pr === 3)).toBe(false);
  });
});

describe('fail-fast switch (monitoring.localVerify.failFast)', () => {
  const inputOf = (s: ReturnType<typeof setup>) => JSON.parse(fs.readFileSync(s.spawned[0].args[s.spawned[0].args.indexOf('--input') + 1], 'utf-8'));
  it('a PR verify carries failFast when the switch is absent (on by default)', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    expect(inputOf(s).failFast).toBe(true);
  });
  it('the switch read false turns it off at the next start', async () => {
    const s = setup({ views: { 1: view() } });
    s.svc.setFailFastEnabled(() => false);
    await s.svc.request(1);
    expect(inputOf(s).failFast).toBeUndefined();
  });
  it('an unreadable switch reads as off (every lane runs)', async () => {
    const s = setup({ views: { 1: view() } });
    s.svc.setFailFastEnabled(() => { throw new Error('config unreadable'); });
    await s.svc.request(1);
    expect(inputOf(s).failFast).toBeUndefined();
  });
});

describe('lane shard setting (monitoring.localVerify.laneShards)', () => {
  const inputOf = (s: ReturnType<typeof setup>) => JSON.parse(fs.readFileSync(s.spawned[0].args[s.spawned[0].args.indexOf('--input') + 1], 'utf-8'));
  it('absent ⇒ no override in the run input (the policy defaults apply)', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    expect(inputOf(s).laneShards).toBeUndefined();
  });
  it.each([
    { integration: 5, e2e: 4 },
    { integration: 10, e2e: 8 },
  ])('passes both lane limits into the run input: %o', async (counts) => {
    const s = setup({ views: { 1: view() } });
    s.svc.setLaneShards(() => counts);
    await s.svc.request(1);
    expect(inputOf(s).laneShards).toEqual(counts);
  });
  it('drops both overrides one above the limits', async () => {
    const s = setup({ views: { 1: view() } });
    s.svc.setLaneShards(() => ({ integration: 11, e2e: 9 }));
    await s.svc.request(1);
    expect(inputOf(s).laneShards).toBeUndefined();
  });
  it('valid counts pass through; invalid ones are dropped', async () => {
    const s = setup({ views: { 1: view() } });
    s.svc.setLaneShards(() => ({ integration: 5, e2e: 9 }));
    await s.svc.request(1);
    expect(inputOf(s).laneShards).toEqual({ integration: 5 });
  });
  it('unitParts defaults to one when absent and passes through only values from 1 to 4', async () => {
    const absent = setup({ views: { 1: view() } });
    absent.svc.setLaneShards(() => ({ integration: 1 }));
    await absent.svc.request(1);
    expect(inputOf(absent).laneShards).toEqual({ integration: 1 });
    const valid = setup({ views: { 1: view() } });
    valid.svc.setLaneShards(() => ({ unitParts: 3 }));
    await valid.svc.request(1);
    expect(inputOf(valid).laneShards).toEqual({ unitParts: 3 });
    for (const bad of [0, 5, 2.5, '3']) {
      const invalid = setup({ views: { 1: view() } });
      invalid.svc.setLaneShards(() => ({ unitParts: bad }));
      await invalid.svc.request(1);
      expect(inputOf(invalid).laneShards).toBeUndefined();
    }
  });
  it('a per-machine unit worker count passes through when 1..12; anything else is dropped', async () => {
    const s = setup({ views: { 1: view() } });
    s.svc.setLaneShards(() => ({ unitWorkers: 8 }));
    await s.svc.request(1);
    expect(inputOf(s).laneShards).toEqual({ unitWorkers: 8 });
    for (const bad of [0, 13, 2.5, '8']) {
      const t = setup({ views: { 1: view() } });
      t.svc.setLaneShards(() => ({ unitWorkers: bad }));
      await t.svc.request(1);
      expect(inputOf(t).laneShards).toBeUndefined();
    }
  });
  it('an unreadable setting means the defaults', async () => {
    const s = setup({ views: { 1: view() } });
    s.svc.setLaneShards(() => { throw new Error('nope'); });
    await s.svc.request(1);
    expect(inputOf(s).laneShards).toBeUndefined();
  });
});

describe('recording what each test file reads (monitoring.localVerify.recordInputs)', () => {
  const folder = '/records/of/reads';
  it.each<[string, unknown, number, string | undefined]>([
    ['not set', null, 23, undefined],
    ['before the night', { folder, from: 22, to: 7 }, 21, undefined],
    ['at its start', { folder, from: 22, to: 7 }, 22, folder],
    ['after midnight', { folder, from: 22, to: 7 }, 6, folder],
    ['at its end', { folder, from: 22, to: 7 }, 7, undefined],
    ['inside hours of one day', { folder, from: 1, to: 5 }, 4, folder],
    ['outside hours of one day', { folder, from: 1, to: 5 }, 22, undefined],
    ['without hours', { folder }, 23, undefined],
    ['a folder that is not absolute', { folder: 'reads', from: 22, to: 7 }, 23, undefined],
  ])('%s', async (_name, setting, hour, expected) => {
    const { wireLocalVerifySwitches } = await import('../../../src/localVerify/localVerifyWiring.js');
    const s = setup({ views: { 1: view() } });
    wireLocalVerifySwitches(s.svc, { get: <T,>(key: string, fallback: T): T => (key === 'monitoring.localVerify.recordInputs' ? setting : fallback) as T });
    (s.svc as unknown as { now: () => number }).now = () => new Date(2026, 0, 5, hour, 30).getTime();
    await s.svc.request(1);
    const args = s.spawned[0].args;
    expect(JSON.parse(fs.readFileSync(args[args.indexOf('--input') + 1], 'utf-8')).baseEnv.INSTAR_TEST_INPUTS).toBe(expected);
  });
});

describe('a run that finished just before the server stopped (2026-11-13: PR 3107 cancelled 121 ms after its verdict)', () => {
  /** Start PR 1, let its child write a result, and stop the server BEFORE the exit event is handled. */
  const stopAfterResult = async (result: VerifyRunResult, opts: { childStillAlive?: boolean } = {}) => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.svc.tick();
    const run = s.spawned[0];
    fs.writeFileSync(run.resultPath, JSON.stringify(result));
    if (!opts.childStillAlive) s.alive.delete(run.pid);
    s.svc.shutdown();
    return { s, run };
  };
  const auditEvents = (s: ReturnType<typeof setup>): string[] =>
    fs.readFileSync(s.svc.auditPath, 'utf-8').trim().split('\n').map((line) => (JSON.parse(line) as { event: string }).event);
  const auditRows = (s: ReturnType<typeof setup>, event: string): Array<Record<string, unknown>> =>
    fs.readFileSync(s.svc.auditPath, 'utf-8').trim().split('\n').map((line) => JSON.parse(line) as Record<string, unknown>).filter((row) => row.event === event);

  it('keeps a green verdict: recorded, not counted as an interruption, not re-queued', async () => {
    const { s } = await stopAfterResult(ok(record({ outcome: 'success' })));
    expect(s.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('success');
    const events = auditEvents(s);
    expect(events).toContain('settled-at-shutdown');
    expect(events).not.toContain('interrupted');
    expect(events).not.toContain('cancel');
    expect(s.kills).toEqual([]); // the group was already gone: nothing to signal
    // The next boot finds the record and does not run the PR again.
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view() } });
    await s2.svc.boot();
    await s2.svc.tick();
    expect(s2.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('success');
    expect(s2.svc.snapshot().queue.filter((entry) => entry.pr === 1)).toEqual([]);
    expect(s2.spawned).toHaveLength(0);
    s2.svc.shutdown();
  });

  it('keeps a red verdict too, which is the case that was lost', async () => {
    const { s } = await stopAfterResult(ok(record({ outcome: 'failure' })));
    expect(s.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('failure');
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view() } });
    await s2.svc.boot();
    await s2.svc.tick();
    expect(s2.spawned).toHaveLength(0);
    expect(s2.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('failure');
    s2.svc.shutdown();
  });

  it('the exit event that arrives after the stop does not replace the verdict with a crash', async () => {
    const { s, run } = await stopAfterResult(ok(record({ outcome: 'success' })));
    run.resolve({ status: 0, signal: null });
    await s.flush();
    await s.flush();
    expect(s.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('success');
    const events = auditEvents(s);
    expect(events.filter((event) => event === 'run-error')).toEqual([]);
    expect(events.filter((event) => event === 'settled-at-shutdown')).toHaveLength(1);
  });

  it('whatever is left of the group is swept as after any finished run, and the next boot is not blocked by it', async () => {
    const { s, run } = await stopAfterResult(ok(record({ outcome: 'success' })), { childStillAlive: true });
    expect(s.kills).toEqual([{ pgid: run.pid, signal: 'SIGKILL' }]);
    expect(s.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('success');
    expect(fs.existsSync(s.intentPath)).toBe(false);
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view() } });
    await s2.svc.boot();
    expect(s2.svc.snapshot().blocked).toBe(false);
    s2.svc.shutdown();
  });

  it('a crash result written by the child is settled as the error it is, and its retry is queued without an interruption', async () => {
    const { s } = await stopAfterResult({ kind: 'crash', detail: 'orchestrator threw' } as unknown as VerifyRunResult);
    const events = auditEvents(s);
    expect(events).toContain('settled-at-shutdown');
    expect(events).toContain('run-error');
    expect(events).not.toContain('interrupted');
    expect(s.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('error');
    const queue = JSON.parse(fs.readFileSync(path.join(s.stateDir, 'state', 'local-verify', 'queue.json'), 'utf-8')) as { entries: Array<{ pr: number; interruptions?: number; inFlight?: boolean }> };
    const retries = queue.entries.filter((e) => e.pr === 1);
    expect(retries).toHaveLength(1);
    for (const entry of retries) {
      expect(entry.interruptions ?? 0).toBe(0);
      expect(entry.inFlight ?? false).toBe(false);
    }
  });

  it('a file that is not a result object is not a verdict', async () => {
    for (const junk of ['{}', '"done"', '0', 'null', 'not json']) {
      const s = setup({ views: { 1: view() } });
      await s.svc.request(1);
      await s.svc.tick();
      fs.writeFileSync(s.spawned[0].resultPath, junk);
      s.svc.shutdown();
      expect(auditEvents(s), junk).toContain('interrupted');
      expect(auditEvents(s), junk).not.toContain('settled-at-shutdown');
      await s.finish(0, null);
    }
  });

  it('a result file that parses to something other than an object is a crash record, not a thrown exit handler', async () => {
    // Before: '"done"' or '0' parsed fine, and the exit handler's `'degradations' in result`
    // threw a TypeError out of the exit promise (an unhandled rejection in the server).
    for (const junk of ['"done"', '0', 'true', '[1,2]']) {
      const s = setup({ views: { 1: view() } });
      await s.svc.request(1);
      await s.svc.tick();
      fs.writeFileSync(s.spawned[0].resultPath, junk);
      s.alive.delete(s.spawned[0].pid);
      await s.finish(0, null);
      const events = auditEvents(s);
      expect(events, junk).not.toContain('settled-at-shutdown');
      // The exit handler ran to its end: the run is recorded as an error and retried.
      expect(events, junk).toContain('run-error');
      expect(events, junk).toContain('record');
    }
  });

  it('is not settled when the verifier on disk changed: the next verifier would ignore the record, so the entry keeps its place', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.svc.tick();
    fs.writeFileSync(s.spawned[0].resultPath, JSON.stringify(ok(record({ outcome: 'success' }))));
    s.alive.delete(s.spawned[0].pid);
    s.setDiskVersion('vh3:changed');
    s.advance(39.6 * 60_000);
    s.svc.shutdown();
    const events = auditEvents(s);
    expect(events).toContain('interrupted');
    expect(events).not.toContain('settled-at-shutdown');
    expect(s.svc.getRecord(1, sha('a'), 'main')).toBeNull();
    expect(s.records).toEqual([]); // nothing was handed on as a record
    const queue = JSON.parse(fs.readFileSync(path.join(s.stateDir, 'state', 'local-verify', 'queue.json'), 'utf-8')) as { entries: Array<{ pr: number; resumeFirst?: boolean }> };
    expect(queue.entries[0]).toMatchObject({ pr: 1, resumeFirst: true });
    // The loss is said out loud, once, with what was lost and why.
    expect(auditRows(s, 'finished-result-discarded-at-shutdown')).toEqual([
      expect.objectContaining({ pr: 1, headSha: sha('a'), ranMs: 39.6 * 60_000, reason: 'verifier-changed-on-disk', resultKind: 'record', outcome: 'success' }),
    ]);
    expect(auditRows(s, 'restart-interrupted-runs')[0].localRuns).toEqual([
      { pr: 1, headSha: sha('a'), ranMs: 39.6 * 60_000, childExited: true, finishedResult: 'discarded' },
    ]);
  });

  it('a discarded red verdict and a discarded crash result are named as what they were', async () => {
    for (const [result, expected] of [
      [ok(record({ outcome: 'failure' })), { resultKind: 'record', outcome: 'failure' }],
      [{ kind: 'crash', detail: 'orchestrator threw' } as unknown as VerifyRunResult, { resultKind: 'crash' }],
    ] as const) {
      const s = setup({ views: { 1: view() } });
      await s.svc.request(1);
      await s.svc.tick();
      fs.writeFileSync(s.spawned[0].resultPath, JSON.stringify(result));
      s.setDiskVersion('vh3:changed');
      s.svc.shutdown();
      const rows = auditRows(s, 'finished-result-discarded-at-shutdown');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ pr: 1, reason: 'verifier-changed-on-disk', ...expected });
      if (!('outcome' in expected)) expect(rows[0]).not.toHaveProperty('outcome');
    }
  });

  it('no discard row when there was no verdict to discard, or when the verdict was settled', async () => {
    // Verifier changed, no result yet: an ordinary interruption.
    const a = setup({ views: { 1: view() } });
    await a.svc.request(1);
    await a.svc.tick();
    a.setDiskVersion('vh3:changed');
    a.svc.shutdown();
    expect(auditEvents(a)).toContain('interrupted');
    expect(auditRows(a, 'finished-result-discarded-at-shutdown')).toEqual([]);
    expect(auditRows(a, 'restart-interrupted-runs')[0].localRuns).toEqual([expect.objectContaining({ finishedResult: 'none', childExited: false })]);
    // Verifier unchanged, result on disk: settled, not discarded.
    const { s: b } = await stopAfterResult(ok(record({ outcome: 'success' })));
    expect(auditRows(b, 'finished-result-discarded-at-shutdown')).toEqual([]);
    expect(auditRows(b, 'restart-interrupted-runs')[0].localRuns).toEqual([expect.objectContaining({ pr: 1, finishedResult: 'settled', childExited: true })]);
  });

  it('a run with no result yet is still an interruption, exactly as before', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.svc.tick();
    s.svc.shutdown();
    const events = auditEvents(s);
    expect(events).toContain('interrupted');
    expect(events).not.toContain('settled-at-shutdown');
    expect(s.svc.getRecord(1, sha('a'), 'main')).toBeNull();
    await s.finish(0, null);
    const s2 = setup({ stateDir: s.stateDir, views: { 1: view() } });
    await s2.svc.boot();
    expect(s2.svc.snapshot().queue[0]).toMatchObject({ pr: 1, interruptions: 1, resumeFirst: true });
    s2.svc.shutdown();
  });

  it('a half-written result (the temporary file only) is not a verdict', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.svc.tick();
    fs.writeFileSync(`${s.spawned[0].resultPath}.tmp`, JSON.stringify(ok(record({ outcome: 'success' }))));
    s.svc.shutdown();
    expect(auditEvents(s)).toContain('interrupted');
    expect(s.svc.getRecord(1, sha('a'), 'main')).toBeNull();
    await s.finish(0, null);
  });
});

describe('the restart-interrupted-runs row: what each stop of the server cost (2026-11-19: a forced restart was found only by reading logs)', () => {
  const rows = (s: ReturnType<typeof setup>): Array<Record<string, unknown>> =>
    fs.readFileSync(s.svc.auditPath, 'utf-8').trim().split('\n').map((line) => JSON.parse(line) as Record<string, unknown>).filter((row) => row.event === 'restart-interrupted-runs');
  /** The clock the harness starts on. */
  const T = Date.parse('2026-10-21T12:00:00.000Z');
  /** A consumed request, written by the real recorder the two consumers use. */
  const consumed = (s: ReturnType<typeof setup>, flag: Record<string, unknown>, at: number) => recordRestartRequest(s.stateDir, flag, 'foreground-watcher', new Date(at));

  it('nothing running: the row is still written, with empty lists, so a clean restart is counted', async () => {
    const s = setup();
    await s.svc.boot();
    s.svc.shutdown();
    expect(rows(s)).toEqual([expect.objectContaining({ planned: null, bypassHolds: null, localRuns: [], peerAttempts: [], peerAttemptsTotal: 0 })]);
    expect(rows(s)[0]).not.toHaveProperty('restartAt');
    // One row per stop: a second shutdown call writes nothing.
    s.svc.shutdown();
    expect(rows(s)).toHaveLength(1);
  });

  it('a local PR run that was still going: which change, how long, child still alive, no verdict', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.svc.tick();
    s.advance(17 * 60_000);
    s.svc.shutdown();
    expect(rows(s)).toHaveLength(1);
    expect(rows(s)[0]).toMatchObject({
      localRuns: [{ pr: 1, headSha: sha('a'), ranMs: 17 * 60_000, childExited: false, finishedResult: 'none' }],
      peerAttempts: [], peerAttemptsTotal: 0,
    });
    // The row comes before the cancel it describes.
    const events = fs.readFileSync(s.svc.auditPath, 'utf-8').trim().split('\n').map((l) => (JSON.parse(l) as { event: string }).event);
    expect(events.indexOf('restart-interrupted-runs')).toBeLessThan(events.indexOf('cancel'));
  });

  it('a local run whose child had already exited without a result: childExited is true and no verdict is claimed', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.svc.tick();
    s.alive.delete(s.spawned[0].pid);
    s.svc.shutdown();
    expect(rows(s)[0].localRuns).toEqual([{ pr: 1, headSha: sha('a'), ranMs: 0, childExited: true, finishedResult: 'none' }]);
  });

  it('a planned restart that waited for holds: planned true, bypassHolds false or null as the request wrote it', async () => {
    const a = setup();
    await a.svc.boot();
    const rec = consumed(a, { requestedBy: 'update', plannedRestart: true }, T - 3_000);
    a.svc.shutdown();
    expect(rows(a)[0]).toMatchObject({ planned: true, bypassHolds: null, requestedBy: 'update', restartAt: rec.at, localRuns: [] });
    const b = setup();
    await b.svc.boot();
    consumed(b, { requestedBy: 'update', plannedRestart: true, bypassHolds: false }, T - 3_000);
    b.svc.shutdown();
    expect(rows(b)[0]).toMatchObject({ planned: true, bypassHolds: false });
  });

  it('a forced restart that interrupted a run: planned and bypassed, with the run it cost', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.svc.tick();
    s.advance(39.6 * 60_000);
    consumed(s, { requestedBy: 'operator', reason: 'install now', plannedRestart: true, bypassHolds: true }, T + 39.6 * 60_000 - 3_000);
    s.svc.shutdown();
    expect(rows(s)[0]).toMatchObject({
      planned: true, bypassHolds: true, requestedBy: 'operator',
      localRuns: [{ pr: 1, ranMs: 39.6 * 60_000, childExited: false, finishedResult: 'none' }],
    });
  });

  it('a request explains the stop only when it was consumed in the two minutes before it', async () => {
    const at = (ms: number) => {
      const s = setup();
      consumed(s, { requestedBy: 'update', plannedRestart: true, bypassHolds: true }, T - ms);
      s.svc.shutdown();
      return rows(s)[0];
    };
    expect(at(2 * 60_000)).toMatchObject({ planned: true, bypassHolds: true });
    const old = at(2 * 60_000 + 1);
    expect(old).toMatchObject({ planned: null, bypassHolds: null });
    expect(old).not.toHaveProperty('requestedBy');
    // A request stamped after this stop (clock trouble) does not explain it either.
    expect(at(-60_000)).toMatchObject({ planned: null, bypassHolds: null });
  });

  it('a request this process booted from explains its start, not its stop: a signal soon after is not labelled with it', async () => {
    const first = setup();
    const rec = consumed(first, { requestedBy: 'update', reason: 'update', plannedRestart: true, bypassHolds: true }, T - 30_000);
    // The process that the request started: its boot row names the request.
    const booted = setup({ stateDir: first.stateDir });
    await booted.svc.boot();
    booted.advance(60_000); // stopped by a signal one minute later, well inside the two-minute window
    booted.svc.shutdown();
    expect(rows(booted)).toHaveLength(1);
    expect(rows(booted)[0]).toMatchObject({ planned: null, bypassHolds: null });
    expect(rows(booted)[0]).not.toHaveProperty('restartAt');
    // The other side: a NEW request consumed after that boot does explain the stop.
    const again = setup({ stateDir: first.stateDir });
    await again.svc.boot(); // the old request was already named by the earlier boot row, so this boot names none
    const fresh = consumed(again, { requestedBy: 'operator', plannedRestart: true }, T - 2_000);
    again.svc.shutdown();
    expect(fresh.at).not.toBe(rec.at);
    expect(rows(again).at(-1)).toMatchObject({ planned: true, requestedBy: 'operator', restartAt: fresh.at });
  });

  it('a malformed request record and a malformed persisted peer marker never stop the shutdown: the run is cancelled, counted and the queue persisted', async () => {
    const s = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    await s.svc.request(1);
    await s.svc.request(2);
    await s.svc.tick();
    // A request-log line whose fields are the wrong types (hand-edited, or written by other code).
    fs.mkdirSync(path.join(s.stateDir, 'logs'), { recursive: true });
    fs.appendFileSync(path.join(s.stateDir, 'logs', 'restart-requests.jsonl'), JSON.stringify({
      at: new Date(T - 1_000).toISOString(), attributed: true, consumer: 'supervisor', requestedBy: { name: 'x' }, reason: 7, plannedRestart: 'yes', bypassHolds: 1,
    }) + '\n');
    // A queued entry whose peer marker came back from disk with the wrong types.
    const queue = (s.svc as unknown as { queue: Array<{ pr: number; remote?: unknown }> }).queue;
    const waiting = queue.find((e) => e.pr === 2)!;
    waiting.remote = { state: 'accepted', attemptId: 42, sentAt: 'yesterday', machineId: null };
    expect(() => s.svc.shutdown()).not.toThrow();
    // The row is written with the malformed fields left out, not guessed.
    expect(rows(s)).toHaveLength(1);
    expect(rows(s)[0]).toMatchObject({
      planned: null, bypassHolds: null,
      localRuns: [expect.objectContaining({ pr: 1, finishedResult: 'none' })],
      peerAttempts: [{ pr: 2, attemptId: null, sentAgoMs: null }], peerAttemptsTotal: 1,
    });
    expect(rows(s)[0]).not.toHaveProperty('requestedBy');
    // The stop did its work: the run was signalled, and the queue file was written by this stop.
    expect(s.kills).toEqual([{ pgid: s.spawned[0].pid, signal: 'SIGTERM' }]);
    const events = fs.readFileSync(s.svc.auditPath, 'utf-8').trim().split('\n').map((l) => JSON.parse(l) as { event: string; pr?: number; interruptions?: number });
    expect(events.map((e) => e.event)).toContain('cancel');
    expect(events.find((e) => e.event === 'interrupted')).toMatchObject({ pr: 1, interruptions: 1 });
    const persisted = JSON.parse(fs.readFileSync(path.join(s.stateDir, 'state', 'local-verify', 'queue.json'), 'utf-8')) as { entries: Array<{ pr: number; interruptions?: number; resumeFirst?: boolean }> };
    expect(persisted.entries[0]).toMatchObject({ pr: 1, interruptions: 1, resumeFirst: true });
    expect(persisted.entries.map((e) => e.pr)).toEqual([1, 2]);
  });

  it('a run in flight whose peer-attempt id is not a string is still named, without the id, and the stop still cancels it', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.svc.tick();
    const inFlight = (s.svc as unknown as { inFlight: { entry: { peerAttempt?: unknown } } }).inFlight;
    inFlight.entry.peerAttempt = { id: 99, coordinatorMachineId: 'x', leaseEpoch: null };
    expect(() => s.svc.shutdown()).not.toThrow();
    expect(rows(s)).toHaveLength(1);
    expect(rows(s)[0]).not.toHaveProperty('error');
    const run = (rows(s)[0].localRuns as Array<Record<string, unknown>>)[0];
    expect(run).toMatchObject({ pr: 1, finishedResult: 'none' });
    expect(run).not.toHaveProperty('peerAttemptId');
    expect(s.kills).toEqual([{ pgid: s.spawned[0].pid, signal: 'SIGTERM' }]);
  });

  it('even if building the row throws, the stop cancels the run, counts the interruption and persists the queue', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.svc.tick();
    const queueFile = path.join(s.stateDir, 'state', 'local-verify', 'queue.json');
    SafeFsExecutor.safeRmSync(queueFile, { force: true, operation: 'LocalVerifyService.test.ts:row-throws' });
    (s.svc as unknown as { auditRestartInterruptedRuns: () => void }).auditRestartInterruptedRuns = () => { throw new Error('row builder broke'); };
    expect(() => s.svc.shutdown()).not.toThrow();
    expect(rows(s)).toEqual([expect.objectContaining({ error: 'row builder broke' })]);
    const events = fs.readFileSync(s.svc.auditPath, 'utf-8').trim().split('\n').map((l) => JSON.parse(l) as { event: string; interruptions?: number });
    expect(events.map((e) => e.event)).toContain('cancel');
    expect(events.find((e) => e.event === 'interrupted')).toMatchObject({ pr: 1, interruptions: 1 });
    expect(s.kills).toEqual([{ pgid: s.spawned[0].pid, signal: 'SIGTERM' }]);
    const persisted = JSON.parse(fs.readFileSync(queueFile, 'utf-8')) as { entries: Array<{ pr: number; interruptions?: number; resumeFirst?: boolean }> };
    expect(persisted.entries[0]).toMatchObject({ pr: 1, interruptions: 1, resumeFirst: true });
  });

  it('a stop that a cancel was already in progress for names no interrupted run', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.svc.tick();
    s.views[1] = view({ headRefOid: sha('e') });
    await s.svc.request(1); // the head moved: the old run is being cancelled
    s.svc.shutdown();
    expect(rows(s)[0].localRuns).toEqual([]);
  });
});

describe('the exit gap, service side: the marker a restart waits on goes only when the exit is handled', () => {
  const plannedFlag = (now: number) => ({ requestedAt: new Date(now).toISOString(), requestedBy: 'update', plannedRestart: true, expiresAt: new Date(now + 3_600_000).toISOString() });
  const gone = () => false;

  it('between the child exiting and the exit handler, a planned restart holds; after the handler, the marker and the sighting are both gone', async () => {
    const s = setup({ views: { 1: view() } });
    await s.svc.request(1);
    await s.svc.tick();
    const now = Date.parse('2026-10-21T12:00:00.000Z');
    // The child has exited (its result is on disk) and the server has not handled the exit yet.
    fs.writeFileSync(s.spawned[0].resultPath, JSON.stringify(ok(record({ outcome: 'success' }))));
    s.alive.delete(s.spawned[0].pid);
    expect(fs.existsSync(s.intentPath)).toBe(true);
    expect(plannedRestartVerifyState(s.stateDir, plannedFlag(now), now, gone).hold).toBe(true);
    expect(fs.existsSync(exitSeenPath(s.stateDir))).toBe(true);
    // The exit is handled: the run is recorded and nothing of the gap is left behind.
    s.spawned[0].resolve({ status: 0, signal: null });
    await s.flush();
    expect(s.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('success');
    expect(fs.existsSync(s.intentPath)).toBe(false);
    expect(fs.existsSync(exitSeenPath(s.stateDir))).toBe(false);
    expect(plannedRestartVerifyState(s.stateDir, plannedFlag(now), now + 1, gone).hold).toBe(false);
    s.svc.shutdown();
  });
});

// spec docs/specs/local-verify-main-age-survives-restart.md
describe('the age of an unverified main survives a restart (2026-11-18: 12 boots, each under 90 minutes apart, and no main verify for 10 hours)', () => {
  const MIN = 60_000;
  const GREEN = sha('9');
  const wmPath = (dir: string) => path.join(dir, 'state', 'local-verify', 'main-health.json');
  /** A state dir whose main-health watermark is this machine's, healthy, last green head 9. */
  const stateDirWith = (extra: Record<string, unknown> = {}): string => {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvage-')));
    dirs.push(dir);
    fs.mkdirSync(path.dirname(wmPath(dir)), { recursive: true });
    fs.writeFileSync(wmPath(dir), JSON.stringify({ v: 1, machineId: 'm1', state: 'healthy', redHead: null, lastGreenHead: GREEN, reason: 'green', updatedAt: '2026-10-21T00:00:00.000Z', ...extra }));
    return dir;
  };
  const stored = (dir: string) => JSON.parse(fs.readFileSync(wmPath(dir), 'utf-8')) as Record<string, unknown>;
  const audits = (dir: string) => fs.readFileSync(path.join(dir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
  const unknownLines = (dir: string) => audits(dir).filter((a) => a.event === 'main-age-unknown').map((a) => a.reason);
  const prViews = { 1: view({ headRefOid: sha('a') }), 2: view({ headRefOid: sha('c') }), 3: view({ headRefOid: sha('e') }) };
  type S = ReturnType<typeof setup>;
  const inputOf = (s: S, i: number) => JSON.parse(fs.readFileSync(s.spawned[i].args[s.spawned[i].args.indexOf('--input') + 1], 'utf-8')) as { pr: number; headSha: string; kind?: string };
  const mainRecord = (head: string, outcome: 'success' | 'failure' | 'error', over: Partial<LocalVerifyRecord> = {}) =>
    record({ kind: 'main', pr: 0, headSha: head, baseSha: head, outcome, ...(outcome === 'error' ? { errorStep: 'fetch', mergeTree: '' } : {}), ...over });
  const prRecord = (pr: 1 | 2 | 3) => record({ pr, headSha: prViews[pr].headRefOid });
  /** Boot on `dir` with PR 1 running and PR 2 waiting, so a queued `main` has a ready PR to be weighed against. */
  const bootWithPrs = async (dir: string, at = 0) => {
    const s = setup({ stateDir: dir, views: prViews });
    s.advance(at);
    await s.svc.boot();
    expect((await s.svc.request(1)).ok).toBe(true);
    expect((await s.svc.request(2)).ok).toBe(true);
    await s.flush();
    expect(inputOf(s, 0)).toMatchObject({ pr: 1 });
    return s;
  };
  const finishAndSettle = async (s: S, i: number, r: LocalVerifyRecord) => { await s.finish(i, ok(r)); await s.svc.settle(); await s.flush(); };

  it('confirms the failed head before newer pending main, including movement during dispatch', async () => {
    const s = setup({ stateDir: stateDirWith() });
    const failed = sha('1'), newer = sha('2'), latest = sha('3');
    try {
      await s.svc.boot();
      s.svc.noteMainHead(failed);
      await s.flush();
      s.svc.noteMainHead(newer);
      s.advance(10 * MIN);
      s.svc.noteMainHead(newer);
      expect(s.svc.mainHealth().pendingMainHead).toBe(newer);
      s.setHolders([999]);
      await finishAndSettle(s, 0, mainRecord(failed, 'failure'));
      expect(s.svc.snapshot().queue.map(q => q.headSha)).toEqual([failed, newer]);
      pinMainDispatch(s.svc, async () => latest);
      s.setHolders([]);
      await s.svc.tick();
      await s.flush();
      expect(inputOf(s, 1)).toMatchObject({ kind: 'main', headSha: failed, baseSha: failed });
      expect(s.svc.mainHealth().pendingMainHead).toBe(latest);
      await finishAndSettle(s, 1, mainRecord(failed, 'failure'));
      expect(s.signals).toContainEqual({ key: 'local-verify:main-red', detail: expect.objectContaining({
        redHead: failed, lastGreenHead: GREEN,
      }) });
      expect(inputOf(s, 2)).toMatchObject({ kind: 'main', headSha: latest });
    } finally { s.svc.shutdown(); }
  });

  it('restores the confirmation and keeps the next landing behind its error backoff', async () => {
    const failed = sha('1'), newer = sha('2');
    const s = setup({ stateDir: stateDirWith({ state: 'main-suspect', reason: 'first-failure', redHead: failed }) });
    try {
      s.setHolders([999]);
      await s.svc.boot();
      s.svc.noteMainHead(newer);
      expect(s.svc.snapshot().queue.map(q => q.headSha)).toEqual([failed, newer]);
      s.setHolders([]);
      await s.svc.tick();
      await s.flush();
      expect(inputOf(s, 0).headSha).toBe(failed);
      await finishAndSettle(s, 0, mainRecord(failed, 'error'));
      expect(s.spawned).toHaveLength(1);
      expect(s.svc.snapshot().queue.map(q => q.headSha)).toEqual([failed, newer]);
      s.advance(30 * MIN);
      await s.svc.tick();
      await s.flush();
      expect(inputOf(s, 1).headSha).toBe(failed);
    } finally { s.svc.shutdown(); }
  });

  it('two boots: unverified age survives and a required startup baseline takes the next slot', async () => {
    const dir = stateDirWith();
    // First process, T: nothing unverified at boot, then a merge lands (head 1). No main verify starts yet (debounce).
    const s1 = setup({ stateDir: dir, views: prViews });
    await s1.svc.boot();
    s1.svc.noteMainHead(GREEN);
    await finishAndSettle(s1, 0, mainRecord(GREEN, 'success'));
    s1.svc.noteMainHead(sha('1'));
    expect(s1.svc.mainUnverifiedAge()).toEqual({ since: T0, atLeast: false });
    expect(stored(dir)).toMatchObject({ oldestUnverifiedAt: T0 });
    s1.svc.shutdown();
    // Second process boots at T+50 minutes: the age is restored, not started again.
    const s2 = await bootWithPrs(dir, 50 * MIN);
    expect(s2.svc.mainUnverifiedAge()).toEqual({ since: T0, atLeast: false });
    s2.svc.noteMainHead(sha('1')); // the boot-time main verify is queued behind the running PR
    expect(s2.svc.snapshot().queue.map((e) => e.kind ?? e.pr)).toContain('main');
    expect(unknownLines(dir)).toEqual([]);
    // The startup baseline takes priority even at T+89, without resetting the restored age.
    s2.advance(39 * MIN);
    await finishAndSettle(s2, 0, prRecord(1));
    expect(inputOf(s2, 1)).toMatchObject({ kind: 'main', headSha: sha('1') });
    expect(s2.svc.mainUnverifiedAge()).toEqual({ since: T0, atLeast: false });
    // The PR stays queued while startup main runs.
    expect(s2.svc.snapshot().queue.map((e) => e.pr)).toContain(2);
    s2.svc.shutdown();
  });

  it('no stored value: age unknown, main starts ahead of a ready pull request', async () => {
    const dir = stateDirWith();
    const s = await bootWithPrs(dir);
    s.svc.noteMainHead(sha('1')); // unverified at the first observation, nothing stored: unknown, never "just now"
    expect(s.svc.mainUnverifiedAge()).toEqual({ since: T0, atLeast: true });
    expect(stored(dir)).toMatchObject({ unknownSince: T0 });
    expect(stored(dir)).not.toHaveProperty('oldestUnverifiedAt');
    expect(unknownLines(dir)).toEqual(['field-absent']);
    await finishAndSettle(s, 0, prRecord(1));
    expect(inputOf(s, 1)).toMatchObject({ kind: 'main', headSha: sha('1') }); // not PR 2
    s.svc.noteMainHead(sha('1')); s.svc.noteMainHead(sha('1'));
    expect(unknownLines(dir)).toEqual(['field-absent']); // one line per process start
    s.svc.shutdown();
  });

  it('unknown persisting across two boots with erroring main verifies raises the signal 6 hours after the first unknown', async () => {
    const dir = stateDirWith();
    const s1 = setup({ stateDir: dir });
    await s1.svc.boot();
    s1.svc.noteMainHead(sha('1')); // unknown from T; the boot-time main verify starts
    await finishAndSettle(s1, 0, mainRecord(sha('1'), 'error'));
    expect(stored(dir)).toMatchObject({ unknownSince: T0 });
    s1.svc.shutdown();
    // Second boot at T+100 minutes: still unknown, and the bound is the first one.
    const s2 = setup({ stateDir: dir });
    s2.advance(100 * MIN);
    await s2.svc.boot();
    s2.svc.noteMainHead(sha('1'));
    await s2.flush();
    expect(s2.svc.mainUnverifiedAge()).toEqual({ since: T0, atLeast: true });
    expect(unknownLines(dir)).toEqual(['field-absent', 'carried']);
    if (s2.spawned.length > 0) await finishAndSettle(s2, 0, mainRecord(sha('1'), 'error'));
    s2.advance(259 * MIN); // T+359 minutes
    await s2.svc.tick();
    expect(s2.signals.map((x) => x.key)).not.toContain('local-verify:main-unverified');
    s2.advance(2 * MIN); // T+361 minutes: 261 minutes after this boot, 6 hours after the first unknown
    await s2.svc.tick();
    const raised = s2.signals.filter((x) => x.key === 'local-verify:main-unverified');
    expect(raised).toHaveLength(1);
    expect(raised[0].detail).toMatchObject({ ageMs: 361 * MIN, atLeast: true });
    expect(s2.svc.mainHealth()).toMatchObject({ state: 'main-suspect', reason: 'unverified-too-long' });
    s2.svc.shutdown();
  });

  it('unknown renders as "at least", never as 0 or an exact age', async () => {
    const dir = stateDirWith();
    const s = setup({ stateDir: dir });
    await s.svc.boot();
    expect(s.svc.mainUnverifiedAge()).toEqual({ since: null, atLeast: false }); // nothing observed yet
    s.svc.noteMainHead(sha('1'));
    s.advance(400 * MIN);
    const shown = s.svc.mainUnverifiedAge();
    expect(shown).toEqual({ since: T0, atLeast: true });
    expect(shown.since).not.toBe(T0 + 400 * MIN); // not "0 minutes old"
    await s.svc.tick();
    const detail = s.signals.find((x) => x.key === 'local-verify:main-unverified')!.detail;
    expect(detail).toEqual({ ageMs: 400 * MIN, atLeast: true });
    const line = audits(dir).find((a) => a.event === 'signal' && a.key === 'local-verify:main-unverified')!;
    expect(line).toMatchObject({ ageMs: 400 * MIN, atLeast: true });
    s.svc.shutdown();
    // A known age carries no "at least".
    const dir2 = stateDirWith({ oldestUnverifiedAt: T0 - 400 * MIN });
    const k = setup({ stateDir: dir2 });
    await k.svc.boot();
    k.svc.noteMainHead(sha('1'));
    expect(k.svc.mainUnverifiedAge()).toEqual({ since: T0 - 400 * MIN, atLeast: false });
    await k.svc.tick();
    expect(k.signals.find((x) => x.key === 'local-verify:main-unverified')!.detail).toEqual({ ageMs: 400 * MIN });
    k.svc.shutdown();
  });

  it('lease re-acquisition: own machine keeps the age, foreign holder makes it unknown', async () => {
    const dir = stateDirWith({ oldestUnverifiedAt: T0 - 50 * MIN, leaseEpoch: 4 });
    const s = await bootWithPrs(dir);
    s.svc.noteMainHead(sha('1'));
    s.advance(5 * MIN);
    s.svc.onLeaseAcquired({ foreignHolder: false, epoch: 5 }); // this machine again
    expect(s.svc.mainUnverifiedAge()).toEqual({ since: T0 - 50 * MIN, atLeast: false });
    expect(stored(dir)).toMatchObject({ oldestUnverifiedAt: T0 - 50 * MIN, state: 'healthy' });
    expect(unknownLines(dir)).toEqual([]);
    s.svc.onLeaseAcquired({ foreignHolder: true, epoch: 7 }); // another machine held it in between
    expect(s.svc.mainUnverifiedAge()).toMatchObject({ atLeast: true });
    expect(stored(dir)).not.toHaveProperty('oldestUnverifiedAt');
    expect(unknownLines(dir)).toEqual(['other-machine']);
    s.svc.noteMainHead(sha('1')); // an observation never turns unknown back into "now"
    expect(s.svc.mainUnverifiedAge()).toMatchObject({ atLeast: true });
    s.svc.shutdown();
  });

  it.each(['head', 'epoch', 'holder', 'loss', 'generation', 'stop', 'moved', 'current'] as const)(
    'the initial main read checks observation freshness and authoritative main (%s)', async change => {
      const dir = stateDirWith();
      const s = setup({ stateDir: dir });
      const control = s.svc as unknown as {
        seams: LocalVerifyServiceSeams; mainCreditGeneration: number; mainObs: { head: string | null };
        leaseView?: { holdsLease(): boolean; leaseEpoch(): number; holderMachineId(): string };
      };
      const release = sha('4');
      await s.svc.boot();
      s.svc.noteMainHead(GREEN);
      await s.svc.settle(); await s.flush();
      const lanes = (['unit', 'integration', 'e2e'] as const).map(name => ({ ...record().lanes[0], name }));
      await finishAndSettle(s, 0, mainRecord(GREEN, 'success', { lanes }));
      let epoch = 3, holder = 'm1', held = true;
      control.leaseView = { holdsLease: () => held, leaseEpoch: () => epoch, holderMachineId: () => holder };
      let observed = false, fresh = false, checks = 0;
      control.seams.baseHead = async () => { checks++; return change === 'moved' ? GREEN : release; };
      control.seams.commitInfo = async (head, observation) => {
        if (head !== release || !observation) return null;
        observed = observation.current();
        if (change === 'head') control.mainObs.head = sha('6');
        if (change === 'generation') control.mainCreditGeneration++;
        if (change === 'epoch') epoch++;
        if (change === 'holder') holder = 'm2';
        if (change === 'loss') held = false;
        if (change === 'stop') s.svc.shutdown();
        fresh = observation.current();
        return { subject: 'chore: release v1.2.3 [skip ci]', parents: [GREEN], tree: sha('5'),
          files: [{ filename: 'package-lock.json' }], releaseDelta: 'a'.repeat(64) };
      };
      s.advance(MIN);
      s.svc.noteMainHead(release);
      s.advance(10 * MIN);
      s.svc.noteMainHead(release);
      await s.svc.settle();
      expect(observed).toBe(true);
      expect(fresh).toBe(change === 'current' || change === 'moved');
      if (fresh) expect(checks).toBeGreaterThan(0);
      expect(s.svc.mainHealth().lastGreenHead).toBe(change === 'current' ? release : GREEN);
      expect(audits(dir).some(a => a.event === 'main-release-credit')).toBe(change === 'current');
      if (change === 'moved') expect(audits(dir).some(a => a.event === 'main-queued' && a.headSha === release)).toBe(true);
      s.svc.shutdown();
    });

  it('a release collapse clears the stored value and unknownSince', async () => {
    const RELEASE = sha('4');
    const commitInfo = async (h: string) => (h === RELEASE ? { releaseDelta: 'a'.repeat(64), subject: 'chore: release v1.2.3 [skip ci]', parents: [GREEN], tree: sha('5'), files: [{ filename: 'CHANGELOG.md' }] } : null);
    const withCommitInfo = (s: S) => { (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams.commitInfo = commitInfo; };
    // A known age: head 9 is verified green, its release commit lands and is seen as unverified, then collapses.
    const dir = stateDirWith();
    const s = setup({ stateDir: dir });
    withCommitInfo(s);
    await s.svc.boot();
    s.svc.noteMainHead(GREEN);
    await s.svc.settle(); await s.flush();
    const unitLane = record().lanes[0];
    const lanes = (['unit', 'integration', 'e2e'] as const).map((name) => ({ ...unitLane, name }));
    await finishAndSettle(s, 0, mainRecord(GREEN, 'success', { lanes }));
    s.advance(MIN);
    s.svc.noteMainHead(RELEASE);
    expect(stored(dir)).toMatchObject({ oldestUnverifiedAt: T0 + MIN });
    s.advance(10 * MIN);
    (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams.baseHead = async () => RELEASE;
    s.svc.noteMainHead(RELEASE); // debounce over: the release commit collapses into its verified parent
    await s.svc.settle();
    expect(audits(dir).map((a) => a.event)).toContain('main-release-collapsed');
    expect(s.svc.mainHealth().lastGreenHead).toBe(RELEASE);
    expect(s.svc.mainUnverifiedAge()).toEqual({ since: null, atLeast: false });
    expect(stored(dir)).not.toHaveProperty('oldestUnverifiedAt');
    expect(s.spawned).toHaveLength(1);
    s.svc.shutdown();
    // An unknown age carried over a boot: the verify of head 9 is still running when its release commit collapses.
    const dir2 = stateDirWith({ unknownSince: T0 - 30 * MIN });
    const u = setup({ stateDir: dir2 });
    withCommitInfo(u);
    await u.svc.boot();
    u.svc.noteMainHead(GREEN);
    await u.svc.settle(); await u.flush();
    expect(u.spawned).toHaveLength(1);
    expect(u.svc.mainUnverifiedAge()).toEqual({ since: T0 - 30 * MIN, atLeast: true });
    u.svc.noteMainHead(RELEASE);
    u.advance(10 * MIN);
    u.svc.noteMainHead(RELEASE);
    await u.svc.settle();
    expect(u.svc.mainUnverifiedAge()).toEqual({ since: null, atLeast: false });
    expect(stored(dir2)).not.toHaveProperty('unknownSince');
    expect(stored(dir2)).not.toHaveProperty('oldestUnverifiedAt');
    // The release settled before its local parent. A later protected read
    // advances time but must not give the release a newer baseline.
    (u.svc as unknown as { seams: LocalVerifyServiceSeams }).seams.baseHead = async () => {
      u.advance(MIN);
      return RELEASE;
    };
    await finishAndSettle(u, 0, mainRecord(GREEN, 'success', { lanes, finishedAt: new Date(T0 + 10 * MIN).toISOString() }));
    expect(u.svc.mainHealth()).toMatchObject({ lastGreenHead: RELEASE, localBaseline: { completedAt: T0 + 10 * MIN, credits: 0 } });
    expect(u.spawned).toHaveLength(1);
    u.svc.shutdown();
  });

  it('an unusable unknownSince is still due and restarts the bound at now', async () => {
    const dir = stateDirWith({ unknownSince: T0 + 24 * 60 * MIN }); // in the future (a wall clock that jumped back)
    const s = await bootWithPrs(dir);
    expect(s.svc.mainUnverifiedAge()).toEqual({ since: T0, atLeast: true });
    expect(stored(dir)).toMatchObject({ unknownSince: T0 });
    expect(unknownLines(dir)).toEqual(['future']);
    s.svc.noteMainHead(sha('1'));
    await finishAndSettle(s, 0, prRecord(1));
    expect(inputOf(s, 1)).toMatchObject({ kind: 'main', headSha: sha('1') });
    s.svc.shutdown();
  });

  it('foreign re-acquisition sets unknownSince to the earlier own age', async () => {
    const dir = stateDirWith({ oldestUnverifiedAt: T0 - 50 * MIN });
    const s = setup({ stateDir: dir });
    await s.svc.boot();
    s.advance(10 * MIN);
    s.svc.onLeaseAcquired({ foreignHolder: true });
    expect(s.svc.mainUnverifiedAge()).toEqual({ since: T0 - 50 * MIN, atLeast: true });
    expect(stored(dir)).toMatchObject({ unknownSince: T0 - 50 * MIN, state: 'main-suspect' });
    expect(stored(dir)).not.toHaveProperty('oldestUnverifiedAt');
    // A second lease flap 20 minutes later keeps the bound: the 3-hour signal cannot be pushed back.
    s.advance(20 * MIN);
    s.svc.onLeaseAcquired({ foreignHolder: true });
    expect(stored(dir)).toMatchObject({ unknownSince: T0 - 50 * MIN });
    s.svc.shutdown();
  });

  it('a green verify of an older head ends unknown; the next observation sets now', async () => {
    const dir = stateDirWith();
    const s = setup({ stateDir: dir });
    wireMainLine(s.svc, GREEN, sha('1'), sha('2'));
    await s.svc.boot();
    s.svc.noteMainHead(sha('1')); // unknown; the boot-time verify of head 1 starts
    await s.flush();
    expect(inputOf(s, 0)).toMatchObject({ kind: 'main', headSha: sha('1') });
    s.advance(5 * MIN);
    s.svc.noteMainHead(sha('2')); // a merge lands during the run
    expect(s.svc.mainUnverifiedAge()).toEqual({ since: T0, atLeast: true });
    s.advance(30 * MIN);
    await finishAndSettle(s, 0, mainRecord(sha('1'), 'success'));
    expect(s.svc.mainUnverifiedAge()).toEqual({ since: null, atLeast: false });
    expect(stored(dir)).toMatchObject({ lastGreenHead: sha('1') });
    expect(stored(dir)).not.toHaveProperty('unknownSince');
    expect(stored(dir)).not.toHaveProperty('oldestUnverifiedAt');
    s.svc.noteMainHead(sha('2')); // this process now sees an unverified head itself: the age starts now
    expect(s.svc.mainUnverifiedAge()).toEqual({ since: T0 + 35 * MIN, atLeast: false });
    expect(stored(dir)).toMatchObject({ oldestUnverifiedAt: T0 + 35 * MIN });
    s.svc.shutdown();
  });
});

describe('local main receipts at startup', () => {
  const head = sha('9');
  const finishedAt = '2026-10-21T12:00:00.000Z';
  const lanes: LocalVerifyRecord['lanes'] = (['unit', 'integration', 'e2e'] as const).map(name => ({
    name, gating: true, files: 1, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, seconds: 1,
  }));
  const wireLease = (svc: LocalVerifyService, epoch: number | null) => svc.setPeerWiring({
    lease: { holdsLease: () => true, leaseEpoch: () => epoch, holderMachineId: () => 'm1' },
  });

  async function completeLocalMain(mainHead = head, completedLanes = lanes, flakyRetried?: LocalVerifyRecord['flakyRetried']) {
    const previous = setup();
    wireLease(previous.svc, 7);
    await previous.svc.boot();
    await previous.svc.tick();
    previous.svc.noteMainHead(mainHead);
    await previous.svc.settle();
    await previous.flush();
    expect(previous.spawned).toHaveLength(1);
    await previous.finish(0, ok(record({ kind: 'main', pr: 0, headSha: mainHead, baseSha: mainHead, finishedAt, lanes: completedLanes, flakyRetried })));
    await previous.svc.settle();
    previous.svc.shutdown();
    return previous.stateDir;
  }

  it.each([false, true])('only resets the live baseline and writes reusable evidence for a full result (%s)', async (full) => {
    const s = setup();
    wireLease(s.svc, 7);
    try {
      await s.svc.boot();
      await s.svc.tick();
      s.svc.noteMainHead(head);
      await s.flush();
      await s.finish(0, ok(record({
        kind: 'main', pr: 0, headSha: head, baseSha: head, finishedAt,
        lanes: full ? lanes : lanes.slice(0, 1),
      })));
      await s.svc.settle();
      expect(s.svc.mainHealth().localBaseline?.due).toBe(!full);
      const stored = JSON.parse(fs.readFileSync(path.join(s.stateDir, 'state', 'local-verify', 'peer-trust.json'), 'utf8'));
      expect(stored.anchor.fullEvidence === true).toBe(full);
    } finally { s.svc.shutdown(); }
  });

  it('keeps the real persisted completion time and skips on boot and same-holder lease acquisition', async () => {
    const stateDir = await completeLocalMain();
    const next = setup({ stateDir });
    wireLease(next.svc, 8);
    next.setDiskVersion('1.0.0');
    next.advance(10 * 60_000);
    await next.svc.boot();
    next.svc.noteMainHead(head, false);
    next.svc.noteMainHead(head);
    await next.svc.settle();
    expect(next.spawned).toHaveLength(0);
    expect(next.svc.peerTrustInfo().localAnchor).toEqual({ headSha: head, ageMs: 10 * 60_000 });
    expect(fs.readFileSync(path.join(stateDir, 'logs', 'local-verify.jsonl'), 'utf8')).toContain('main-startup-receipt-reused');
    next.svc.onLeaseAcquired({ foreignHolder: false, epoch: 8 });
    next.svc.noteMainHead(head);
    await next.svc.settle();
    expect(next.spawned).toHaveLength(0);

    next.svc.noteMainHead(head);
    await next.svc.settle();
    expect(next.spawned).toHaveLength(0);
    next.advance(24 * 60 * 60_000 - 10 * 60_000);
    next.svc.noteMainHead(head);
    await next.svc.settle();
    expect(next.spawned).toHaveLength(1);
    next.svc.shutdown();
  });

  it('rechecks a fullEvidence receipt when the saved local main had retried a test', async () => {
    const stateDir = await completeLocalMain();
    const historyPath = path.join(stateDir, 'state', 'local-verify', 'flaky-history.json');
    const history = JSON.parse(fs.readFileSync(historyPath, 'utf8')) as {
      greenMain: { headSha: string; finishedAt: string; notClean: string[]; origin?: string };
    };
    // This is the durable shape written by a successful retried main: the signed local
    // fullEvidence receipt still exists, while the separate local record names its retry.
    history.greenMain.notClean = ['tests/unit/previously-retried.test.ts'];
    fs.writeFileSync(historyPath, JSON.stringify(history));

    const next = setup({ stateDir });
    wireLease(next.svc, 8);
    next.setDiskVersion('1.0.0');
    try {
      await next.svc.boot();
      next.svc.noteMainHead(head);
      await next.svc.settle();
      expect(next.spawned).toHaveLength(1);
      expect(fs.readFileSync(next.svc.auditPath, 'utf8')).toContain('prior-main-not-clean-or-unknown');
    } finally { next.svc.shutdown(); }
  });

  it('rechecks when a newer receipt disagrees with an older clean flaky-history entry for the same head', async () => {
    const stateDir = await completeLocalMain();
    const trustPath = path.join(stateDir, 'state', 'local-verify', 'peer-trust.json');
    const trust = JSON.parse(fs.readFileSync(trustPath, 'utf8')) as {
      anchor: { head: string; finishedAt: string; fullEvidence: boolean };
    };
    trust.anchor.finishedAt = new Date(Date.parse(trust.anchor.finishedAt) + 60_000).toISOString();
    fs.writeFileSync(trustPath, JSON.stringify(trust));

    const next = setup({ stateDir });
    wireLease(next.svc, 8);
    next.setDiskVersion('1.0.0');
    try {
      await next.svc.boot();
      next.svc.noteMainHead(head);
      await next.svc.settle();
      expect(next.spawned).toHaveLength(1);
      expect(fs.readFileSync(next.svc.auditPath, 'utf8')).toContain('prior-main-not-clean-or-unknown');
    } finally { next.svc.shutdown(); }
  });

  it('uses the first queued main run to complete startup before scheduled reconciliation', async () => {
    const next = setup({ watermark: { lastGreenHead: head } });
    wireLease(next.svc, 7);
    const internals = next.svc as unknown as {
      seams: LocalVerifyServiceSeams;
      enqueueMain(sha: string, reason: 'head-changed'): void;
    };
    let fresh = head;
    internals.seams.readMainForDispatch = async () => fresh;
    await next.svc.boot();
    // A main entry already owned by the queue reaches the protected dispatch read
    // before a scheduled reconcile tick. The queued-entry start owns that observation.
    internals.enqueueMain(head, 'head-changed');
    // Protected dispatch refreshes the target asynchronously outside pendingMainWork.
    await next.flush();
    expect(next.spawned).toHaveLength(1);
    await next.finish(0, ok(record({ kind: 'main', pr: 0, headSha: head, baseSha: head, finishedAt, lanes })));
    await next.svc.settle();

    next.advance(24 * 60 * 60_000);
    next.svc.noteMainHead(head);
    next.svc.noteMainHead(head);
    await next.flush();
    expect(next.spawned).toHaveLength(2);
    const secondFinish = new Date(Date.parse(finishedAt) + 24 * 60 * 60_000).toISOString();
    await next.finish(1, ok(record({ kind: 'main', pr: 0, headSha: head, baseSha: head, finishedAt: secondFinish, lanes })));
    await next.svc.settle();

    fresh = sha('8');
    next.svc.noteMainHead(fresh);
    await next.flush();
    expect(next.spawned).toHaveLength(2);
    next.advance(11 * 60_000);
    next.svc.noteMainHead(fresh);
    await next.flush();
    expect(next.spawned).toHaveLength(3);
    next.svc.shutdown();
  });

  it.each(['on-disk verifier changed', 'peer-only service'] as const)(
    'does not reuse compatible receipt bytes when %s', async (shape) => {
      const stateDir = await completeLocalMain();
      const next = setup({ stateDir, peerOnly: shape === 'peer-only service' });
      wireLease(next.svc, 8);
    next.setDiskVersion('1.0.0');
      if (shape === 'on-disk verifier changed') next.setDiskVersion('vh3:changed');
      await next.svc.boot();
      const log = path.join(stateDir, 'logs', 'local-verify.jsonl');
      const before = fs.readFileSync(log, 'utf8');
      next.svc.noteMainHead(head);
      await next.svc.settle();
      const events = fs.readFileSync(log, 'utf8').slice(before.length);
      expect(events).not.toContain('main-startup-receipt-reused');
      expect(events).toContain('main-queued');
      next.svc.shutdown();
    },
  );

  it.each(['missing reader', 'null fingerprint', 'throwing reader'] as const)(
    'launches a fresh local run when the fingerprint is unreadable (%s)', async (shape) => {
      const stateDir = await completeLocalMain();
      const next = setup({ stateDir });
      wireLease(next.svc, 8);
      const { seams } = next.svc as unknown as { seams: LocalVerifyServiceSeams };
      if (shape === 'missing reader') delete seams.installedVerifierVersion;
      if (shape === 'null fingerprint') next.setDiskVersion(null);
      if (shape === 'throwing reader') {
        seams.installedVerifierVersion = () => { throw new Error('ENOENT mid-replacement'); };
      }
      await next.svc.boot();
      next.svc.noteMainHead(head);
      await next.flush();
      expect(next.spawned).toHaveLength(1);
      const args = next.spawned[0].args;
      expect(JSON.parse(fs.readFileSync(args[args.indexOf('--input') + 1], 'utf8'))).toMatchObject({ kind: 'main', headSha: head });
      next.svc.shutdown();
    },
  );

  it('leaves an observation-only changed head pending through the normal debounce after startup', async () => {
    const stateDir = await completeLocalMain();
    const next = setup({ stateDir });
    wireLease(next.svc, 8);
    next.setDiskVersion('1.0.0');
    await next.svc.boot();
    next.svc.noteMainHead(head);
    await next.svc.settle();
    expect(next.spawned).toHaveLength(0);

    const changed = sha('8');
    next.svc.noteMainHead(changed, false);
    next.svc.noteMainHead(changed);
    expect(next.spawned).toHaveLength(0);
    next.advance(11 * 60_000);
    next.svc.noteMainHead(changed);
    await next.svc.settle();
    expect(next.spawned).toHaveLength(1);
    next.svc.shutdown();
  });

  it.each(['expired', 'changed verifier', 'changed head', 'changed policy', 'changed Node',
    'discontinuous lease', 'foreign holder', 'missing epoch', 'skipped lane', 'foreign receipt',
    'unhealthy watermark', 'different last green'])(
    'queues a local baseline when the receipt is %s', async (shape) => {
      const stateDir = await completeLocalMain(head, shape === 'skipped lane'
        ? lanes.map(lane => lane.name === 'e2e' ? { ...lane, passed: 0, skipped: 1 } : lane)
        : lanes);
      const dir = path.join(stateDir, 'state', 'local-verify');
      const rewrite = (name: string, update: (saved: Record<string, unknown>) => void) => {
        const file = path.join(dir, name);
        const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
        update(saved);
        fs.writeFileSync(file, JSON.stringify(saved));
      };
      if (shape === 'changed policy' || shape === 'changed Node' || shape === 'foreign receipt') {
        const mismatch = shape === 'changed policy' ? { policyHash: 'f'.repeat(64) }
          : shape === 'changed Node' ? { nodeVersion: 'v26' } : { machineId: 'another-machine' };
        rewrite('peer-trust.json', saved => { saved.anchor = { ...saved.anchor as object, ...mismatch }; });
      }
      if (shape === 'unhealthy watermark' || shape === 'different last green') {
        rewrite('main-health.json', saved => {
          if (shape === 'unhealthy watermark') { saved.state = 'main-suspect'; saved.reason = 'first-failure'; }
          else saved.lastGreenHead = sha('8');
        });
      }
      const next = setup({ stateDir, ...(shape === 'changed verifier' ? { verifierVersion: '2.0.0' } : {}) });
      wireLease(next.svc, shape === 'missing epoch' ? null : shape === 'discontinuous lease' ? 9 : 8);
      if (shape === 'expired') next.advance(3 * 60 * 60_000);
      await next.svc.boot();
      if (shape === 'foreign holder') next.svc.onLeaseAcquired({ foreignHolder: true, epoch: 8 });
      if (shape === 'changed head') next.svc.noteMainHead(sha('8'), false);
      next.svc.noteMainHead(shape === 'changed head' ? sha('8') : head);
      await next.svc.settle();
      expect(next.spawned).toHaveLength(1);
      next.svc.shutdown();
    },
  );
});

describe('stacked start service', () => {
  const basePr = 11, dependent = 22;
  const originalMain = sha('b'), landedMain = sha('f');
  const baseHead = sha('1'), dependentHead = sha('2');
  const baseTree = sha('3'), unionTree = sha('4');
  const lanes = LANES.filter(lane => lane.gating).map(({ name }) => ({ ...record().lanes[0], name }));

  function readers(s: ReturnType<typeof setup>) {
    const indexed = s.svc.getRecord(dependent, dependentHead, 'main');
    const { execIndex } = s.svc as unknown as { execIndex: Map<string, LocalVerifyRecord> };
    return {
      indexed: indexed?.outcome ?? null,
      cached: [...execIndex.values()].some(r => r.headSha === dependentHead && r.outcome === 'success'),
      notifications: s.records.filter(r => r.pr === dependent && r.outcome === 'success').length,
      status: projectLocal({
        repo: REPO, record: indexed, verifying: false,
        pr: { number: dependent, headSha: dependentHead, baseRefName: 'main', eligible: true, floor: 'local' },
        mainHealth: { state: 'healthy', mainHeadSha: landedMain },
      }).state,
    };
  }
  const hidden = { indexed: null, cached: false, notifications: 0, status: 'pending' };

  async function pair() {
    const s = setup({ views: {
      [basePr]: view({ headRefOid: baseHead }), [dependent]: view({ headRefOid: dependentHead }),
    } });
    const service = s.svc as unknown as {
      seams: LocalVerifyServiceSeams;
      queue: QueueEntry[];
      complete(r: LocalVerifyRecord, source: 'peer'): LocalVerifyRecord | null;
    };
    const evidence = { merged: false, mainTree: baseTree, prospectiveTree: unionTree };
    const checked: Array<[number, string, string]> = [];
    service.seams.mergedPr = async (pr, main, head) => {
      checked.push([pr, main, head]);
      return evidence.merged && pr === basePr && main === landedMain && head === baseHead;
    };
    service.seams.commitInfo = async head => head === landedMain
      ? { tree: evidence.mainTree, parents: [originalMain], files: [], subject: 'landed base' } : null;
    service.seams.prospectiveMergeTree = async pr => pr === dependent ? {
      state: 'OPEN', baseRefName: 'main', baseSha: landedMain, headSha: dependentHead,
      mergeable: 'MERGEABLE', commitSha: sha('5'), parents: [landedMain, dependentHead], tree: evidence.prospectiveTree,
    } : null;
    s.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => 7, holderMachineId: () => 'm1' } });
    await s.svc.boot();
    s.setHolders([999]);
    await s.svc.request(basePr);
    // Stand in for the peer transport after it accepts the base. The dependent uses the local child.
    const base = service.queue.find(entry => entry.pr === basePr)!;
    base.remote = { machineId: 'm2', attemptId: '1'.repeat(32), leaseEpoch: 7, state: 'accepted',
      sentAt: Date.parse('2026-10-21T12:00:00Z'), dispatched: { pr: basePr, headSha: baseHead, baseSha: originalMain,
        baseRefName: 'main', verifierVersion: '1.0.0', policyHash: computePolicyHash() } };
    s.setHolders([]);
    expect(await s.svc.requestStacked(dependent, basePr)).toMatchObject({ ok: true });
    await s.flush();
    expect(s.svc.snapshot().inFlight?.pr).toBe(dependent);
    const finishBase = () => {
      expect(service.queue).toContain(base);
      service.queue.splice(service.queue.indexOf(base), 1);
      service.complete(record({ pr: basePr, headSha: baseHead, mergeTree: baseTree, lanes }), 'peer');
    };
    const finishDependent = async () => {
      const testedBase = s.spawned[0].intentAtSpawn!.baseSha;
      await s.finish(0, ok(record({ pr: dependent, headSha: dependentHead, baseSha: testedBase, mergeTree: unionTree, lanes })));
      expect(s.svc.stackedInfo()).toContainEqual(expect.objectContaining({ pr: dependent, provisional: true }));
    };
    const closeBase = () => {
      s.open[basePr] = false;
      for (const pr of [basePr, dependent]) s.views[pr].baseRefOid = landedMain;
    };
    return { s, evidence, checked, finishBase, finishDependent, closeBase };
  }

  it('keeps ordinary PR credit reusable and rejects a client-selected base in either request form', async () => {
    expect(parseVerifyRequestBody({ pr: dependent })).toEqual({ pr: dependent });
    expect(parseVerifyRequestBody({ pr: dependent, stackOnPr: basePr })).toEqual({ pr: dependent, stackOnPr: basePr });
    expect(parseVerifyRequestBody({ pr: dependent, baseSha: baseHead })).toBeNull();
    expect(parseVerifyRequestBody({ pr: dependent, stackOnPr: basePr, baseSha: baseHead })).toBeNull();
    const s = setup({ views: { [dependent]: view({ headRefOid: dependentHead }) } });
    await s.svc.request(dependent, { explicit: true });
    await s.finish(0, ok(record({ pr: dependent, headSha: dependentHead })));
    expect(await s.svc.request(dependent)).toMatchObject({ status: 'recorded' });
    expect(s.spawned).toHaveLength(1);
    expect(readers(s)).toEqual({ indexed: 'success', cached: true, notifications: 1, status: 'success' });
  });

  it('refuses an inactive, pushed, or unreadable base before reserving dependent work', async () => {
    const s = setup({ views: { [basePr]: view({ headRefOid: baseHead }), [dependent]: view({ headRefOid: dependentHead }) } });
    expect(await s.svc.requestStacked(dependent, basePr)).toEqual({ ok: false, code: 'stack-base-not-active' });
    await s.svc.request(basePr);
    s.views[basePr].headRefOid = sha('9');
    expect(await s.svc.requestStacked(dependent, basePr)).toEqual({ ok: false, code: 'stack-base-moved' });
    delete s.views[basePr];
    expect(await s.svc.requestStacked(dependent, basePr)).toEqual({ ok: false, code: 'pr-unreadable' });
    expect(s.svc.stackedInfo()).toEqual([]);
    expect(s.svc.snapshot().queue).toHaveLength(0);
  });

  it('starts the dependent against the pinned base head so its green covers the union', async () => {
    const { s } = await pair();
    expect(s.spawned[0].intentAtSpawn).toMatchObject({ pr: dependent, headSha: dependentHead, baseSha: baseHead });
  });

  it('refuses self-dependency, both directions of nesting, and duplicate work for an admitted pair', async () => {
    const { s } = await pair();
    expect(await s.svc.requestStacked(dependent, dependent)).toEqual({ ok: false, code: 'stack-invalid' });
    for (const [pr, base] of [[33, dependent], [basePr, 33]]) {
      expect(await s.svc.requestStacked(pr, base)).toEqual({ ok: false, code: 'stack-nested' });
    }
    expect(await s.svc.requestStacked(dependent, basePr)).toMatchObject({ ok: true, status: 'in-flight' });
    expect(s.svc.stackedInfo()).toHaveLength(1);
    expect(s.spawned).toHaveLength(1);
  });

  it.each(['base first', 'dependent first'])('withholds green through replay and promotes exactly once (%s)', async order => {
    const { s, evidence, checked, finishBase, finishDependent, closeBase } = await pair();
    if (order === 'base first') finishBase();
    await finishDependent();
    if (order === 'dependent first') finishBase();
    await s.svc.tick();
    expect(readers(s)).toEqual(hidden);
    expect(await s.svc.request(dependent)).toMatchObject({ status: 'stacked-pending' });
    await s.svc.rebuildIndex();
    expect(readers(s)).toEqual(hidden);
    closeBase();
    evidence.merged = true;
    await s.svc.tick();
    await s.svc.tick();
    expect(checked).toContainEqual([basePr, landedMain, baseHead]);
    expect(readers(s)).toEqual({ indexed: 'success', cached: true, notifications: 1, status: 'success' });
    expect(s.spawned).toHaveLength(1);
  });

  it('holds ordinary pickup and keeps the provisional green hidden when the parent merge is unconfirmed', async () => {
    const { s, checked, finishBase, finishDependent, closeBase } = await pair();
    finishBase();
    await finishDependent();
    closeBase();
    await s.svc.tick();
    await s.flush();
    expect(checked).toContainEqual([basePr, landedMain, baseHead]);
    expect(s.svc.stackedInfo()).toEqual([]);
    expect(s.svc.stackedFallbacksOwed()).toContainEqual(expect.objectContaining({
      pr: dependent, headSha: dependentHead, reason: 'base-merge-not-confirmed-at-main',
    }));
    for (const explicit of [false, true]) {
      expect(await s.svc.request(dependent, { explicit })).toEqual({ ok: false, code: 'stack-dependency-held' });
    }
    expect(s.svc.snapshot().queue.some(e => e.pr === dependent)).toBe(false);
    expect(s.spawned).toHaveLength(1);
    expect(readers(s)).toEqual(hidden);
  });

  it.each(['changed main tree', 'changed prospective tree'])(
    'runs an ordinary verify against live main after %s', async failure => {
      const { s, evidence, checked, finishBase, finishDependent, closeBase } = await pair();
      finishBase();
      await finishDependent();
      closeBase();
      evidence.merged = true;
      if (failure === 'changed main tree') evidence.mainTree = sha('8');
      if (failure === 'changed prospective tree') evidence.prospectiveTree = sha('9');
      await s.svc.tick();
      await s.flush();
      expect(checked).toContainEqual([basePr, landedMain, baseHead]);
      expect(readers(s)).toEqual(hidden);
      expect(s.svc.stackedInfo()).toEqual([]);
      expect(s.spawned[1]?.intentAtSpawn).toMatchObject({ pr: dependent, headSha: dependentHead, baseSha: landedMain });
      await s.finish(1, ok(record({ pr: dependent, headSha: dependentHead, baseSha: landedMain, lanes })));
      expect(s.svc.getRecord(dependent, dependentHead, 'main')?.baseSha).toBe(landedMain);
    });

  it('keeps the dependent head first sighting from stacked admission through the saved queue, the fallback verify and its record', async () => {
    const { s, evidence, finishBase, finishDependent, closeBase } = await pair();
    const service = s.svc as unknown as { inFlight: { entry: QueueEntry } | null };
    const first = service.inFlight?.entry.firstObservedAt;
    expect(first).toEqual(expect.any(Number));
    expect(s.svc.observeGithubHead(dependent, dependentHead)).toBe(first);
    const saved = (JSON.parse(fs.readFileSync(s.svc.queuePath, 'utf8')).entries as Array<{ pr: number; firstObservedAt?: number }>).find(e => e.pr === dependent);
    expect(saved).toMatchObject({ pr: dependent, headSha: dependentHead, firstObservedAt: first });
    s.advance(60_000);
    finishBase();
    await finishDependent();
    closeBase();
    evidence.merged = false;
    await s.svc.tick();
    await s.flush();
    expect(s.spawned).toHaveLength(1);
    expect(readers(s)).toEqual(hidden);
    const owed = s.svc.stackedFallbacksOwed().find(o => o.pr === dependent);
    expect(owed).toMatchObject({ headSha: dependentHead, reason: 'base-merge-not-confirmed-at-main', nextTryAt: expect.any(String) });
    // Only the exact parent landing clears the hold. The discarded green cannot be reused.
    evidence.merged = true;
    s.advance(Date.parse(owed!.nextTryAt!) - s.now());
    await s.svc.tick();
    await s.flush();
    expect(s.svc.stackedFallbacksOwed()).toEqual([]);
    expect(readers(s)).toEqual(hidden);
    expect(s.spawned[1]?.intentAtSpawn).toMatchObject({ pr: dependent, headSha: dependentHead, baseSha: landedMain });
    // The fallback finishes on the advanced clock, after the first sighting, so complete() keeps the time.
    const finishedAt = new Date(s.now()).toISOString();
    await s.finish(1, ok(record({ pr: dependent, headSha: dependentHead, baseSha: landedMain, lanes, finishedAt })));
    expect(s.svc.getRecord(dependent, dependentHead, 'main')).toMatchObject({ baseSha: landedMain, finishedAt, firstObservedAt: first });
  });

  it('restarts after provisional completion without replaying the green to any reader, then re-proves it without a run', async () => {
    const { s, finishBase, finishDependent } = await pair();
    finishBase();
    await finishDependent();
    s.svc.shutdown();
    const restarted = setup({ stateDir: s.stateDir, views: s.views });
    const service = restarted.svc as unknown as { seams: LocalVerifyServiceSeams };
    service.seams.mergedPr = async (pr, main, head) => pr === basePr && main === landedMain && head === baseHead;
    service.seams.commitInfo = async head => head === landedMain ? { tree: baseTree, parents: [originalMain], files: [], subject: 'landed base' } : null;
    service.seams.prospectiveMergeTree = async pr => pr === dependent ? {
      state: 'OPEN', baseRefName: 'main', baseSha: landedMain, headSha: dependentHead,
      mergeable: 'MERGEABLE', commitSha: sha('5'), parents: [landedMain, dependentHead], tree: unionTree,
    } : null;
    restarted.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => 7, holderMachineId: () => 'm1' } });
    await restarted.svc.boot();
    await restarted.flush();
    // The durable provisional store comes back: still hidden from every reader, and nothing re-runs.
    expect(readers(restarted)).toEqual(hidden);
    expect(restarted.svc.stackedInfo()).toContainEqual(expect.objectContaining({ pr: dependent, basePr, provisional: true }));
    expect(restarted.spawned).toHaveLength(0);
    await restarted.svc.tick();
    expect(readers(restarted)).toEqual(hidden);
    restarted.open[basePr] = false;
    for (const pr of [basePr, dependent]) restarted.views[pr].baseRefOid = landedMain;
    await restarted.svc.tick();
    await restarted.svc.tick();
    expect(readers(restarted)).toEqual({ indexed: 'success', cached: true, notifications: 1, status: 'success' });
    expect(restarted.spawned).toHaveLength(0);
  });
});

describe('a credited main head across restarts (2026-12-11: #4585 credited at 11:06, then refused after each of four restarts)', () => {
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../../fixtures/local-verify-equal-tree/pr4339-4346.json'), 'utf8')) as {
    landed: Array<{ pr: number; mergeCommit: string; parents: string[]; tree: string }>;
    records: LocalVerifyRecord[];
  };
  const landed = fixture.landed[0];
  const parent = landed.parents[0];
  const credited = landed.mergeCommit;
  /** The full local main of the parent: the independent baseline a signed-import credit rests on. */
  const baselineFinishedAt = '2026-10-21T10:40:00.000Z';
  const localRunFinishedAt = '2026-10-21T11:50:00.000Z';
  const maxCredits = 5;
  const wireLease = (svc: LocalVerifyService, epoch: number | null) => svc.setPeerWiring({
    lease: { holdsLease: () => true, leaseEpoch: () => epoch, holderMachineId: () => 'm1' },
  });
  const evidence = (over: Partial<LocalVerifyRecord> = {}) => record({
    ...fixture.records[1],
    verifierVersion: '1.0.0',
    policyHash: computePolicyHash(),
    nodeVersion: 'v24',
    attempt: { ...fixture.records[1].attempt!, coordinatorMachineId: 'm1' },
    ...over,
  });
  type Evidence = 'signed-import' | 'local-run';
  type Stage = ReturnType<typeof setup>;

  /** The GitHub reads a credit and its restart proof use. `tree` and `protectedMain` can be moved by a test. */
  function wireLanding(s: Stage, over: { tree?: string; protectedMain?: () => string | null } = {}): void {
    const seams = (s.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    seams.commitInfo = async (head) => head === credited ? {
      subject: `Merge pull request #${landed.pr} from EchoOfDawn/fixture`, parents: landed.parents, tree: over.tree ?? landed.tree, files: [],
    } : null;
    seams.mergedPr = async () => true;
    seams.squashLanding = async () => null;
    seams.baseHead = async () => (over.protectedMain ? over.protectedMain() : credited);
  }

  /** One process: a full local main of the parent, then the landing is credited. Returns its state dir. */
  async function creditThenStop(source: Evidence = 'signed-import', creditsBefore = 0, localFinishedAt = localRunFinishedAt,
    hooks: { beforeCredit?: (s: Stage) => void; afterCredit?: (s: Stage) => void | Promise<void> } = {}): Promise<string> {
    const s = setup({ watermark: { lastGreenHead: parent } });
    wireLease(s.svc, 7);
    wireLanding(s);
    // A local run keeps the fixture's run length and ends at localFinishedAt (a record may not finish before it starts).
    const runMs = Date.parse(fixture.records[1].finishedAt) - Date.parse(fixture.records[1].startedAt);
    const retained = source === 'local-run'
      ? evidence({ machineId: 'm1', startedAt: new Date(Date.parse(localFinishedAt) - runMs).toISOString(), finishedAt: localFinishedAt })
      : evidence();
    fs.appendFileSync(s.svc.journalPath, JSON.stringify({ v: 1, writtenAt: '2026-10-21T12:00:00.000Z',
      source: source === 'local-run' ? 'run' : 'peer', record: retained }) + '\n');
    if (source === 'signed-import') {
      const proof = buildSignedImportProof(retained, {
        requestDigest: 'f'.repeat(64),
        sig: { machineId: retained.machineId, signerKeyHash: 'a'.repeat(64), sig: 's'.repeat(88) },
        signedRecord: retained, coordinatorMachineId: 'm1', writtenAt: '2026-10-21T12:00:01.000Z',
      });
      if (!proof) throw new Error('invalid signed import test fixture');
      new SignedImportProofStore(s.svc.signedImportProofsPath).append(proof);
    }
    try {
      await s.svc.boot();
      await s.svc.tick(); // records the lease holding the receipt later depends on
      s.svc.noteMainHead(parent);
      await s.svc.settle();
      await s.flush();
      expect(s.spawned).toHaveLength(1);
      await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: parent, baseSha: parent,
        finishedAt: baselineFinishedAt, lanes: fixture.records[1].lanes })));
      await s.svc.settle();
      (s.svc as unknown as { equalTreeMainCredits: number }).equalTreeMainCredits = creditsBefore;
      hooks.beforeCredit?.(s);
      s.svc.noteMainHead(credited);
      s.advance(2 * 60_000);
      s.svc.noteMainHead(credited);
      await s.svc.settle();
      await s.flush();
      const log = fs.readFileSync(s.svc.auditPath, 'utf8');
      expect(log).toContain('"event":"main-equal-tree-credit"');
      expect(s.spawned).toHaveLength(1);
      expect(s.svc.mainHealth().lastGreenHead).toBe(credited);
      await hooks.afterCredit?.(s);
    } finally { s.svc.shutdown(); }
    return s.stateDir;
  }

  const trustFile = (stateDir: string) => path.join(stateDir, 'state', 'local-verify', 'peer-trust.json');
  interface SavedTrust { mainCredit: Record<string, unknown>; anchor: { finishedAt: string; fullEvidence?: boolean } }
  function rewriteJson<T>(file: string, update: (saved: T) => void): void {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8')) as T;
    update(saved);
    fs.writeFileSync(file, JSON.stringify(saved));
  }

  /** A new process on the same state: boots, observes main, and reports what it logged since boot. */
  async function restart(stateDir: string, opts: {
    epoch?: number | null; minutesLater?: number; verifierVersion?: string; diskVersion?: string | null;
    tree?: string; protectedMain?: () => string | null; observe?: string; foreignHolder?: boolean;
  } = {}) {
    const next = setup({ stateDir, ...(opts.verifierVersion ? { verifierVersion: opts.verifierVersion } : {}) });
    wireLease(next.svc, opts.epoch === undefined ? 8 : opts.epoch);
    wireLanding(next, { tree: opts.tree, protectedMain: opts.protectedMain });
    next.setDiskVersion(opts.diskVersion === undefined ? (opts.verifierVersion ?? '1.0.0') : opts.diskVersion);
    next.advance((opts.minutesLater ?? 5) * 60_000);
    await next.svc.boot();
    const before = fs.readFileSync(next.svc.auditPath, 'utf8').length;
    if (opts.foreignHolder) next.svc.onLeaseAcquired({ foreignHolder: true, epoch: 8 });
    const observed = opts.observe ?? credited;
    if (observed !== credited) next.svc.noteMainHead(observed, false);
    next.svc.noteMainHead(observed);
    await next.svc.settle();
    await next.flush();
    const events = fs.readFileSync(next.svc.auditPath, 'utf8').slice(before);
    return { ...next, events };
  }

  it.each(['ahead', 'behind', 'diverged', 'unreadable', 'wrong base'] as const)(
    'checks a multi-hop peer green without local history after lease reset (%s)', async status => {
      const head = sha('e');
      const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-main-compare-'));
      dirs.push(bin);
      const base = status === 'wrong base' ? parent : credited;
      const response = status === 'wrong base' ? 'ahead' : status;
      const calls = path.join(bin, 'calls');
      writeStandInScript(path.join(bin, 'gh'), `#!/bin/sh
echo "$2" >> ${JSON.stringify(calls)}
${status === 'unreadable' ? 'exit 1' : `echo '${base}\t${credited}\t${response}'`}
`);
      const github = buildDefaultServiceSeams({ repo: REPO, resolveGitHubEnv: () => ({ PATH: bin }) });
      await creditThenStop('signed-import', 0, localRunFinishedAt, {
        afterCredit: async s => {
          s.svc.onLeaseAcquired({ foreignHolder: false, epoch: 8 });
          const internal = s.svc as unknown as {
            seams: LocalVerifyServiceSeams;
            completeMain(r: LocalVerifyRecord, entry: { headSha: string }, run: undefined, at: number, source: 'peer'): void;
          };
          internal.seams.isAncestor = async () => null;
          internal.seams.commitInfo = async () => ({ subject: 'later landing', parents: [sha('d')], files: [] });
          internal.seams.compareMainHeads = github.compareMainHeads;
          internal.completeMain(record({ kind: 'main', pr: 0, headSha: head, baseSha: head,
            machineId: 'peer', lanes: fixture.records[1].lanes }), { headSha: head }, undefined, s.now(), 'peer');
          await s.svc.settle();
          expect(fs.readFileSync(calls, 'utf8').trim()).toBe(`repos/${REPO}/compare/${credited}...${head}?per_page=1`);
          expect(s.svc.mainHealth().lastGreenHead).toBe(status === 'ahead' ? head : credited);
        },
      });
    });

  it.each(['ancestor', 'ancestor after lease reset', 'descendant after lease reset', 'descendant', 'diverged', 'unknown', 'direct parent', 'head moved'] as const)(
    'records a late green (%s) and advances the credited head only for a proven descendant', async (relation) => {
      const head = relation.startsWith('ancestor') ? parent : sha('e');
      const expected = relation.startsWith('descendant') || relation === 'direct parent' ? head : credited;
      const stateDir = await creditThenStop('signed-import', 0, localRunFinishedAt, {
        afterCredit: async (s) => {
          const internal = s.svc as unknown as {
            seams: LocalVerifyServiceSeams;
            completeMain: (record: LocalVerifyRecord, entry: { headSha: string }) => void;
          };
          if (relation.endsWith('after lease reset')) {
            s.svc.onLeaseAcquired({ foreignHolder: false, epoch: 8 });
            expect(s.svc.mainHealth().lastGreenHead).toBe(credited);
          }
          if (relation === 'direct parent') {
            internal.seams.commitInfo = async sha => sha === head ? { subject: 'child', parents: [credited], files: [] } : null;
          }
          internal.seams.isAncestor = async (a, b) => {
            if (relation === 'head moved') {
              s.svc.noteMainHead(sha('d'));
              return true;
            }
            if (relation === 'unknown' || relation === 'direct parent') return null;
            if (a === credited && b === head) return relation.startsWith('descendant');
            if (a === head && b === credited) return relation.startsWith('ancestor');
            return null;
          };
          const before = fs.readFileSync(s.svc.auditPath, 'utf8').length;
          // The parent already has a successful run. Identify this completion by its own finish time.
          const finishedAt = '2026-10-21T12:02:00.000Z';
          internal.completeMain(record({ kind: 'main', pr: 0, headSha: head, baseSha: head,
            lanes: fixture.records[1].lanes, finishedAt }), { headSha: head });
          await s.svc.settle();
          const events = fs.readFileSync(s.svc.auditPath, 'utf8').slice(before)
            .split('\n').filter(Boolean).map((line) => JSON.parse(line));
          expect(events).toContainEqual(expect.objectContaining({
            event: 'main-record', headSha: head, outcome: 'success', finishedAt,
          }));
          if (expected === credited) expect(events).toContainEqual(expect.objectContaining({
            event: 'main-green-retained', headSha: head, lastGreenHead: credited,
            reason: relation === 'head moved' ? 'state-changed' : 'descendant-not-proved',
          }));
          expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: expected });
        },
      });
      const saved = JSON.parse(fs.readFileSync(path.join(stateDir, 'state/local-verify/main-health.json'), 'utf8'));
      expect(saved).toMatchObject({ state: 'healthy', lastGreenHead: expected });
    });

  it('writes a receipt that carries no baseline time of its own', async () => {
    const stateDir = await creditThenStop();
    const saved = JSON.parse(fs.readFileSync(trustFile(stateDir), 'utf8'));
    expect(saved.mainCredit).toMatchObject({
      head: credited, tree: landed.tree, pr: landed.pr, prHead: landed.parents[1], proofBaseSha: parent,
      evidenceSource: 'signed-import', credits: 1, machineId: 'm1', verifierVersion: '1.0.0', nodeVersion: 'v24',
      anchor: { head: parent, finishedAt: baselineFinishedAt },
    });
    expect(Object.keys(saved.mainCredit)).not.toContain('baselineAt');
  });

  it.each(['observed', 'skipped', 'changed-parent', 'changed-delta', 'changed-tree', 'missing-landing',
    'unlinked', 'changed-file', 'must-run', 'pending-budget', 'damaged-budget'] as const)(
    'rechecks the certified release without spending the landing credit again (%s)', async scenario => {
      const release = sha('e');
      const releaseTree = sha('f');
      const delta = '7'.repeat(64);
      const wireRelease = (s: Stage, restarting: boolean) => {
        const seams = s.svc['seams'];
        wireLanding(s, { protectedMain: () => release });
        const readLanding = seams.commitInfo!;
        seams.commitInfo = async head => {
          if (head !== release) return restarting && scenario === 'missing-landing' ? null : readLanding(head);
          if (restarting && scenario === 'must-run') s.svc['enqueueMain'](release, 'rerun');
          return {
            subject: 'chore: release v1.3.2410 [skip ci]',
            parents: [restarting && scenario === 'changed-parent' ? parent : credited],
            tree: restarting && scenario === 'changed-tree' ? sha('8') : releaseTree,
            releaseDelta: restarting && scenario === 'changed-delta' ? '8'.repeat(64) : delta,
            files: [{ filename: restarting && scenario === 'changed-file' ? 'src/index.ts' : 'package-lock.json' }],
          };
        };
        seams.mergedPr = async (pr, commit, source) => (!restarting || scenario !== 'unlinked')
          && pr === landed.pr && commit === credited && source === landed.parents[1];
      };
      const skip = scenario === 'skipped';
      let stateDir: string;
      if (!skip) {
        stateDir = await creditThenStop('signed-import', 0, localRunFinishedAt, {
          afterCredit: async s => {
            wireRelease(s, false);
            s.svc.noteMainHead(release);
            s.advance(2 * 60_000);
            s.svc.noteMainHead(release);
            await s.svc.settle();
            expect(s.svc.mainHealth().lastGreenHead).toBe(release);
          },
        });
      } else {
        const s = setup({ watermark: { lastGreenHead: parent } });
        stateDir = s.stateDir;
        wireLease(s.svc, 7);
        wireRelease(s, false);
        const retained = evidence();
        fs.appendFileSync(s.svc.journalPath, JSON.stringify({ v: 1, writtenAt: '2026-10-21T12:00:00.000Z',
          source: 'peer', record: retained }) + '\n');
        new SignedImportProofStore(s.svc.signedImportProofsPath).append(buildSignedImportProof(retained, {
          requestDigest: 'f'.repeat(64), sig: { machineId: retained.machineId, signerKeyHash: 'a'.repeat(64), sig: 's'.repeat(88) },
          signedRecord: retained, coordinatorMachineId: 'm1', writtenAt: '2026-10-21T12:00:01.000Z',
        })!);
        try {
          await s.svc.boot();
          await s.svc.tick();
          s.svc.noteMainHead(parent);
          await s.svc.settle();
          await s.flush();
          await s.finish(0, ok(record({ kind: 'main', pr: 0, headSha: parent, baseSha: parent,
            finishedAt: baselineFinishedAt, lanes: fixture.records[1].lanes })));
          await s.svc.settle();
          s.svc.noteMainHead(release);
          s.advance(2 * 60_000);
          s.svc.noteMainHead(release);
          await s.svc.settle();
          expect(s.svc.mainHealth().lastGreenHead).toBe(release);
        } finally { s.svc.shutdown(); }
      }
      const saved = JSON.parse(fs.readFileSync(trustFile(stateDir), 'utf8')) as SavedTrust;
      expect(saved.mainCredit).toMatchObject({ head: credited, tree: landed.tree, credits: 1,
        followingRelease: { head: release, tree: releaseTree, delta } });
      const budget = path.join(path.dirname(trustFile(stateDir)), 'main-credit-budget.json');
      if (scenario === 'pending-budget') fs.writeFileSync(budget + '.pending', 'partial');
      if (scenario === 'damaged-budget') fs.writeFileSync(budget, 'invalid');
      const next = setup({ stateDir });
      wireLease(next.svc, 8);
      wireRelease(next, true);
      next.setDiskVersion('1.0.0');
      next.advance(5 * 60_000);
      try {
        await next.svc.boot();
        next.svc.noteMainHead(release);
        await next.svc.settle();
        await next.flush();
        const accepted = scenario === 'observed' || scenario === 'skipped';
        expect(next.svc['equalTreeMainCreditedHeads'].has(release)).toBe(accepted);
        expect(next.svc['equalTreeMainCreditedHeads'].has(credited)).toBe(false);
        if (accepted) {
          expect(next.svc['openingCredit']).toMatchObject({ release, receipt: saved.mainCredit });
          const budgetStore = next.svc['creditBudget'];
          expect(budgetStore.reserve(Date.parse(baselineFinishedAt), 1)).toBe(true);
          expect(budgetStore.recover()).toEqual({ baselineAt: Date.parse(baselineFinishedAt), credits: 2 });
          expect(next.svc.mainHealth()).toMatchObject({ lastGreenHead: release,
            localBaseline: { credits: 1, completedAt: Date.parse(baselineFinishedAt) } });
          expect(next.spawned).toHaveLength(0);
        } else {
          expect(next.svc['openingCredit']).toBeNull();
          expect(next.spawned).toHaveLength(1);
        }
      } finally { next.svc.shutdown(); }
    });

  it('keeps the credit through four restarts with the same baseline time and the same credit count', async () => {
    const stateDir = await creditThenStop();
    for (const [i, epoch] of [8, 9, 10, 11].entries()) {
      const next = await restart(stateDir, { epoch, minutesLater: 5 * (i + 1) });
      try {
        expect(next.events, `restart ${i + 1}`).toContain('"event":"main-startup-credit-restored"');
        expect(next.events).not.toContain('"event":"main-queued"');
        expect(next.events).not.toContain('main-equal-tree-credit-declined');
        expect(next.spawned).toHaveLength(0);
        // The baseline is the parent's own full run: never the restart time, never the credit time.
        expect(next.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: credited,
          localBaseline: { completedAt: Date.parse(baselineFinishedAt), due: false, credits: 1 } });
        // A later observation in the same process does not queue the head either.
        next.svc.noteMainHead(credited);
        await next.svc.settle();
        expect(next.spawned).toHaveLength(0);
        await next.svc.tick(); // moves the saved lease holding to this epoch, as the live service does
        expect(next.spawned).toHaveLength(0);
      } finally { next.svc.shutdown(); }
    }
    const lines = fs.readFileSync(path.join(stateDir, 'logs', 'local-verify.jsonl'), 'utf8').split('\n').filter(Boolean)
      .map((line) => JSON.parse(line) as { event: string });
    expect(lines.filter((l) => l.event === 'main-equal-tree-credit')).toHaveLength(1);
    expect(lines.filter((l) => l.event === 'main-startup-credit-restored')).toHaveLength(4);
  });

  it('keeps a spent budget spent: a head credited at the ceiling restarts at the ceiling', async () => {
    const stateDir = await creditThenStop('signed-import', maxCredits - 1);
    const next = await restart(stateDir);
    try {
      expect(next.events).toContain('"event":"main-startup-credit-restored"');
      expect(next.spawned).toHaveLength(0);
      // `due`: the next landing gets a full run, exactly as it would have without the restart.
      expect(next.svc.mainHealth().localBaseline).toEqual({ completedAt: Date.parse(baselineFinishedAt), due: true, credits: maxCredits });
    } finally { next.svc.shutdown(); }
  });

  it('keeps a local-run credit with the run\'s own finish time as the baseline', async () => {
    const stateDir = await creditThenStop('local-run');
    expect(JSON.parse(fs.readFileSync(trustFile(stateDir), 'utf8')).mainCredit).toMatchObject({
      head: credited, evidenceSource: 'local-run', credits: 0, attemptId: null, anchor: null });
    for (const [i, epoch] of [8, 9].entries()) {
      const next = await restart(stateDir, { epoch, minutesLater: 5 * (i + 1) });
      try {
        expect(next.events).toContain('"event":"main-startup-credit-restored"');
        expect(next.spawned).toHaveLength(0);
        expect(next.svc.mainHealth().localBaseline).toEqual({ completedAt: Date.parse(localRunFinishedAt), due: false, credits: 0 });
        await next.svc.tick();
      } finally { next.svc.shutdown(); }
    }
  });

  it.each([
    ['signed-import', 165, 'baseline-anchor-mismatch'],
    ['local-run', 20, 'baseline-expired-or-invalid'],
  ] as const)('runs the head in full once the %s baseline is too old at restart', async (source, minutesLater, reason) => {
    // The local run finished 23 h 52 min before its credit: inside the 24-hour bound then, outside it 20 minutes later.
    const stateDir = await creditThenStop(source, 0, '2026-10-20T12:10:00.000Z');
    const next = await restart(stateDir, { minutesLater });
    try {
      expect(next.events).toContain(`"reason":"${reason}"`);
      expect(next.events).not.toContain('main-startup-credit-restored');
      expect(next.events).toContain('"event":"main-queued"');
      expect(next.svc.mainHealth().localBaseline).toMatchObject({ completedAt: null, credits: 0 });
    } finally { next.svc.shutdown(); }
  });

  it.each([
    ['a changed verifier fingerprint', 'receipt-identity-mismatch'],
    ['a verifier changed on disk', 'verifier-mismatch'],
    ['a changed policy', 'receipt-identity-mismatch'],
    ['a changed Node version', 'receipt-identity-mismatch'],
    ['a receipt from another machine', 'receipt-identity-mismatch'],
    ['a tampered tree', 'evidence-mismatch'],
    ['a tampered attempt id', 'evidence-missing'],
    ['a tampered credit count', 'receipt-malformed'],
    ['a receipt with a field removed', 'receipt-malformed'],
    ['a receipt dated in the future', 'receipt-in-future'],
    ['a moved baseline anchor', 'baseline-anchor-mismatch'],
    ['an anchor that lost full evidence', 'baseline-anchor-mismatch'],
    ['a retried baseline main', 'baseline-anchor-mismatch'],
    ['the evidence record gone', 'evidence-missing'],
    ['the signed proof gone', 'evidence-missing'],
    ['a landing whose tree differs', 'landing-tree-mismatch'],
    ['an unreadable protected main', 'protected-main-unreadable'],
    ['a lease epoch gap', 'lease-not-continuous'],
    ['an unknown lease epoch', 'lease-epoch-unknown'],
    // These two are stopped by the existing startup gates before the credit receipt is read.
    ['a foreign lease holder in between', null],
    ['an unhealthy main', null],
  ] as const)('runs the head in full after a restart with %s', async (shape, reason) => {
    const stateDir = await creditThenStop();
    const dir = path.join(stateDir, 'state', 'local-verify');
    const credit = (update: (c: Record<string, unknown>) => void) => rewriteJson<SavedTrust>(trustFile(stateDir), (saved) => update(saved.mainCredit));
    if (shape === 'a changed policy') credit((c) => { c.policyHash = 'f'.repeat(64); });
    if (shape === 'a changed Node version') credit((c) => { c.nodeVersion = 'v26'; });
    if (shape === 'a receipt from another machine') credit((c) => { c.machineId = 'another-machine'; });
    if (shape === 'a tampered tree') credit((c) => { c.tree = sha('e'); });
    if (shape === 'a tampered attempt id') credit((c) => { c.attemptId = 'f'.repeat(32); });
    if (shape === 'a tampered credit count') credit((c) => { c.credits = 0; });
    if (shape === 'a receipt with a field removed') credit((c) => { delete c.prHead; });
    if (shape === 'a receipt dated in the future') credit((c) => { c.creditedAt = '2026-10-22T12:00:00.000Z'; });
    if (shape === 'a moved baseline anchor') {
      rewriteJson<SavedTrust>(trustFile(stateDir), (saved) => {
        saved.anchor.finishedAt = new Date(Date.parse(saved.anchor.finishedAt) + 60_000).toISOString();
      });
    }
    if (shape === 'an anchor that lost full evidence') rewriteJson<SavedTrust>(trustFile(stateDir), (saved) => { delete saved.anchor.fullEvidence; });
    if (shape === 'a retried baseline main') {
      rewriteJson<{ greenMain: { notClean: string[] } }>(path.join(dir, 'flaky-history.json'), (saved) => { saved.greenMain.notClean = ['tests/unit/previously-retried.test.ts']; });
    }
    if (shape === 'the evidence record gone') fs.writeFileSync(path.join(dir, 'journal.jsonl'), '');
    if (shape === 'an unhealthy main') {
      rewriteJson<Record<string, unknown>>(path.join(dir, 'main-health.json'), (saved) => { saved.state = 'main-suspect'; saved.reason = 'first-failure'; });
    }
    if (shape === 'the signed proof gone') fs.writeFileSync(path.join(dir, 'signed-import-proofs.jsonl'), '');
    const next = await restart(stateDir, {
      ...(shape === 'a changed verifier fingerprint' ? { verifierVersion: '2.0.0' } : {}),
      ...(shape === 'a verifier changed on disk' ? { diskVersion: 'vh3:changed' } : {}),
      ...(shape === 'a landing whose tree differs' ? { tree: sha('e') } : {}),
      ...(shape === 'an unreadable protected main' ? { protectedMain: () => null } : {}),
      ...(shape === 'a lease epoch gap' ? { epoch: 9 } : {}),
      ...(shape === 'an unknown lease epoch' ? { epoch: null } : {}),
      ...(shape === 'a foreign lease holder in between' ? { foreignHolder: true } : {}),
    });
    try {
      if (reason) expect(next.events).toContain(`"reason":"${reason}"`);
      expect(next.events).not.toContain('main-startup-credit-restored');
      expect(next.events).toContain('"event":"main-queued"');
      // Nothing of the old budget or baseline is carried when the proof fails.
      expect(next.svc.mainHealth().localBaseline).toMatchObject({ completedAt: null, credits: 0 });
    } finally { next.svc.shutdown(); }
  });

  it('runs the head in full when the local run behind the credit is no longer complete', async () => {
    const stateDir = await creditThenStop('local-run');
    const journal = path.join(stateDir, 'state', 'local-verify', 'journal.jsonl');
    const lines = fs.readFileSync(journal, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as { record: LocalVerifyRecord });
    for (const line of lines) if (line.record.pr === landed.pr) line.record.lanes = line.record.lanes.slice(0, 1);
    fs.writeFileSync(journal, lines.map((line) => JSON.stringify(line)).join('\n') + '\n');
    const next = await restart(stateDir);
    try {
      expect(next.events).toContain('"reason":"evidence-mismatch"');
      expect(next.events).toContain('"field":"gatingLanes"');
      expect(next.events).not.toContain('main-startup-credit-restored');
      expect(next.events).toContain('"event":"main-queued"');
    } finally { next.svc.shutdown(); }
  });

  it('does not carry the credit to a different head', async () => {
    const stateDir = await creditThenStop();
    const moved = sha('8');
    const next = await restart(stateDir, { observe: moved, protectedMain: () => moved });
    try {
      expect(next.events).not.toContain('main-startup-credit-restored');
      expect(next.svc.mainHealth().localBaseline).toMatchObject({ completedAt: null, credits: 0 });
      next.advance(11 * 60_000);
      next.svc.noteMainHead(moved);
      await next.svc.settle();
      await next.flush();
      expect(next.spawned).toHaveLength(1);
      const args = next.spawned[0].args;
      expect(JSON.parse(fs.readFileSync(args[args.indexOf('--input') + 1], 'utf8'))).toMatchObject({ kind: 'main', headSha: moved });
    } finally { next.svc.shutdown(); }
  });

  it('gives the credit up when the protected read shows main has moved during the proof', async () => {
    const stateDir = await creditThenStop();
    const moved = sha('8');
    const next = await restart(stateDir, { protectedMain: () => moved });
    try {
      expect(next.events).toContain('"reason":"protected-main-head-moved"');
      expect(next.events).not.toContain('main-startup-credit-restored');
      expect(next.svc.mainHealth().localBaseline).toMatchObject({ completedAt: null, credits: 0 });
    } finally { next.svc.shutdown(); }
  });

  // A local queued main check is not saved across a restart. While a deliberate full check of the
  // credited head is owed, no receipt may restore the credit: the restart itself pays for the check.
  describe('a must-run check of the credited head', () => {
    interface MainInternals {
      queue: Array<{ kind?: string; headSha: string; explicitRerun?: true }>;
      enqueueMain(head: string, why: 'head-changed' | 'rerun', mustRun?: boolean): void;
      startupCreditProofHead: string | null;
      saveTrust(): boolean;
    }
    const internalsOf = (s: Stage) => s.svc as unknown as MainInternals;
    const mainQueue = (s: Stage) => internalsOf(s).queue.filter((entry) => entry.kind === 'main')
      .map((entry) => [entry.headSha, entry.explicitRerun]);
    /** A shared-failure check or a local corroboration: a deliberate full check queued as `head-changed`. */
    const askFullCheck = (s: Stage, head = credited) => internalsOf(s).enqueueMain(head, 'head-changed', true);
    const savedCredit = (stateDir: string) =>
      (JSON.parse(fs.readFileSync(trustFile(stateDir), 'utf8')) as { mainCredit?: { head: string } }).mainCredit;
    const auditOf = (s: Stage) => fs.readFileSync(s.svc.auditPath, 'utf8');

    async function expectFullCheckAfterRestart(stateDir: string): Promise<void> {
      const next = await restart(stateDir);
      try {
        expect(next.events).toContain('"event":"main-startup-receipt-rejected"');
        expect(next.events).not.toContain('main-startup-credit-restored');
        expect(next.events).toContain('"event":"main-queued"');
        expect(next.spawned).toHaveLength(1);
        expect(next.spawned[0].inputAtSpawn).toMatchObject({ kind: 'main', headSha: credited });
        expect(next.svc.mainHealth().localBaseline).toMatchObject({ completedAt: null, credits: 0 });
      } finally { next.svc.shutdown(); }
    }

    it('reboot: a check owed before the credit leaves no receipt, and the restart runs the head in full', async () => {
      const stateDir = await creditThenStop('signed-import', 0, localRunFinishedAt, {
        beforeCredit: (s) => {
          s.setHolders([999]); // the slot is busy: the check stays queued while the landing is credited
          askFullCheck(s);
          expect(mainQueue(s)).toEqual([[credited, true]]);
        },
        afterCredit: (s) => {
          // The credit stood and the deliberate check is still owed.
          expect(mainQueue(s)).toEqual([[credited, true]]);
          expect(savedCredit(s.stateDir)).toBeUndefined();
        },
      });
      expect(savedCredit(stateDir)).toBeUndefined();
      await expectFullCheckAfterRestart(stateDir);
    });

    it.each(['still queued', 'already running'] as const)(
      'reboot: a check queued after the receipt was saved voids it, and the restart runs the head in full (check %s)', async (state) => {
        const stateDir = await creditThenStop('signed-import', 0, localRunFinishedAt, {
          afterCredit: async (s) => {
            expect(savedCredit(s.stateDir)).toMatchObject({ head: credited });
            if (state === 'still queued') s.setHolders([999]);
            askFullCheck(s);
            expect(savedCredit(s.stateDir)).toBeUndefined();
            expect(auditOf(s)).toContain('"event":"main-credit-receipt-voided"');
            await s.svc.settle();
            await s.flush();
            if (state === 'still queued') {
              expect(mainQueue(s)).toEqual([[credited, true]]);
              expect(s.spawned).toHaveLength(1);
            } else {
              expect(s.spawned).toHaveLength(2);
              expect(s.spawned[1].inputAtSpawn).toMatchObject({ kind: 'main', headSha: credited });
            }
          },
        });
        expect(savedCredit(stateDir)).toBeUndefined();
        await expectFullCheckAfterRestart(stateDir);
      },
    );

    it.each(['a rerun covered by the pending head', 'a mark carried over from a replaced entry'] as const)(
      'voids the receipt when the must-run mark reaches the credited head through %s', async (route) => {
        const stateDir = await creditThenStop('signed-import', 0, localRunFinishedAt, {
          afterCredit: (s) => {
            s.setHolders([999]);
            const internals = internalsOf(s);
            if (route === 'a rerun covered by the pending head') {
              internals.enqueueMain(credited, 'head-changed'); // an ordinary pending check keeps the receipt
              expect(mainQueue(s)).toEqual([[credited, undefined]]);
              expect(savedCredit(s.stateDir)).toMatchObject({ head: credited });
              internals.enqueueMain(parent, 'rerun');
            } else {
              internals.enqueueMain(parent, 'rerun');
              expect(mainQueue(s)).toEqual([[parent, true]]);
              expect(savedCredit(s.stateDir)).toMatchObject({ head: credited });
              internals.enqueueMain(credited, 'head-changed');
            }
            expect(mainQueue(s)).toEqual([[credited, true]]);
            expect(savedCredit(s.stateDir)).toBeUndefined();
          },
        });
        await expectFullCheckAfterRestart(stateDir);
      },
    );

    it('gives the credit up when the check is asked for while the restart proof awaits, and runs the head once', async () => {
      const stateDir = await creditThenStop();
      const next = setup({ stateDir });
      wireLease(next.svc, 8);
      let asked = false;
      wireLanding(next, { protectedMain: () => {
        // Only inside the proof's own protected read of main, after its receipt checks have passed.
        if (!asked && internalsOf(next).startupCreditProofHead === credited) { asked = true; askFullCheck(next); }
        return credited;
      } });
      next.setDiskVersion('1.0.0');
      next.advance(5 * 60_000);
      try {
        await next.svc.boot();
        const before = auditOf(next).length;
        next.svc.noteMainHead(credited);
        await next.svc.settle();
        await next.flush();
        const events = auditOf(next).slice(before);
        expect(asked).toBe(true);
        expect(events).toContain('"event":"main-credit-receipt-voided"');
        expect(events).toContain('"reason":"must-run-check-owed"');
        expect(events).not.toContain('main-startup-credit-restored');
        expect(savedCredit(stateDir)).toBeUndefined();
        expect(next.svc.mainHealth().localBaseline).toMatchObject({ completedAt: null, credits: 0 });
        // The deliberate check is the one full run of the head: the refused proof queues no second one.
        expect(next.spawned).toHaveLength(1);
        expect(next.spawned[0].inputAtSpawn).toMatchObject({ kind: 'main', headSha: credited });
        expect(mainQueue(next)).toEqual([]);
      } finally { next.svc.shutdown(); }
    });

    it('fails closed when the receipt deletion cannot be written: baseline and receipt authority are cleared', async () => {
      await creditThenStop('signed-import', 0, localRunFinishedAt, {
        afterCredit: (s) => {
          s.setHolders([999]);
          expect(s.svc.mainHealth().localBaseline).toMatchObject({ completedAt: expect.any(Number), credits: 1 });
          internalsOf(s).saveTrust = () => false; // the peer-trust write fails from here on
          askFullCheck(s);
          const log = auditOf(s);
          expect(log).toContain('"event":"main-credit-receipt-voided"');
          expect(log).toContain('"event":"equal-tree-retry-history-disabled"');
          expect(log).toContain('"reason":"main-credit-receipt-delete-failed"');
          // The existing persistence guard: no baseline, no credits, and a full check of the head owed.
          expect(s.svc.mainHealth().localBaseline).toMatchObject({ completedAt: null, credits: 0 });
          expect(mainQueue(s)).toEqual([[credited, true]]);
        },
      });
    });
  });

  it('prevents restart from restoring the spent balance if repeat invalidation loses the lock', async () => {
    const stateDir = await creditThenStop();
    const probe = setup({ stateDir });
    wireLease(probe.svc, 8);
    try {
      await probe.svc.boot();
      probe.svc['creditBudget'].invalidate = () => false;
      probe.svc['invalidateMainBaselineForRepeatRetry']();
    } finally { probe.svc.shutdown(); }
    expect(JSON.parse(fs.readFileSync(trustFile(stateDir), 'utf8')).retryHistoryInvalidatedAt).toBeTruthy();
    const next = await restart(stateDir, { epoch: 9, minutesLater: 5 });
    try {
      expect(next.svc['creditBudget'].recover()?.credits).toBe(1);
      expect(next.svc['recoveredBalance']).toBeNull();
      expect(next.svc['openingCredit']).toBeNull();
    } finally { next.svc.shutdown(); }
  });

  it('drops the receipt when a repeated retry invalidates the baseline', async () => {
    const stateDir = await creditThenStop();
    const probe = setup({ stateDir });
    wireLease(probe.svc, 8);
    try {
      await probe.svc.boot();
      (probe.svc as unknown as { invalidateMainBaselineForRepeatRetry(): void }).invalidateMainBaselineForRepeatRetry();
    } finally { probe.svc.shutdown(); }
    expect(JSON.parse(fs.readFileSync(trustFile(stateDir), 'utf8')).mainCredit).toBeUndefined();
  });
});

describe('first observed GitHub head', () => {
  it('a head first read by the merge-conflict sweep keeps that time when ordinary admission reads it later', async () => {
    const s = setup({ views: { 99: view({ baseRefOid: sha('c'), mergeable: 'CONFLICTING' }) } });
    (s.svc as unknown as { waiting: { refused(pr: number): unknown } }).waiting.refused(99);
    const sweptAt = s.now();
    s.svc.noteMainHead(sha('c'), false);
    await s.svc.settle();
    // The waiting-list conflict check runs apart from pendingMainWork (so it never blocks dispatch):
    // settle() can return while its PR read is still in flight. Wait for the exact signal before the
    // fake clock moves and the view changes, so the sweep's read is the first sighting.
    await vi.waitFor(() => expect(s.signals.some((x) => x.key === `local-verify:merge-conflict:99:${sha('a').slice(0, 12)}`)).toBe(true));
    s.advance(60_000);
    s.views[99] = view({ baseRefOid: sha('c'), mergeable: 'MERGEABLE' });
    s.setHolders([999]);
    await s.svc.request(99, { explicit: true });
    expect(s.svc.snapshot().queue.find((e) => e.pr === 99)?.firstObservedAt).toBe(sweptAt);
    s.svc.shutdown();
  });

  it('survives restart, a newer head and later return to the original SHA', async () => {
    const s = setup({ views: { 1: view(), 2: view() } });
    const first = s.svc.observeGithubHead(1, sha('a'));
    expect(first).toBe(Date.parse('2026-10-21T12:00:00Z'));
    s.advance(10_000);
    const replacement = s.svc.observeGithubHead(1, sha('c'));
    expect(replacement).toBe(first! + 10_000);
    const secondPr = s.svc.observeGithubHead(2, sha('a'));
    expect(secondPr).toBe(replacement);
    const next = setup({ stateDir: s.stateDir, views: { 1: view(), 2: view() } });
    next.advance(20_000);
    next.setHolders([999]);
    await next.svc.request(1);
    expect(next.svc.snapshot().queue[0].firstObservedAt).toBe(first);
    next.views[1] = view({ headRefOid: sha('c') });
    await next.svc.request(1);
    expect(next.svc.snapshot().queue[0]).toMatchObject({ headSha: sha('c'), firstObservedAt: replacement });
    expect(JSON.parse(fs.readFileSync(next.svc.queuePath, 'utf8')).entries[0].firstObservedAt).toBe(replacement);
    next.views[1] = view();
    await next.svc.request(1);
    expect(next.svc.snapshot().queue[0].firstObservedAt).toBe(first);
  });

  it('keeps each PR’s own observation for shared execution and omits an impossible interval', async () => {
    const s = setup({ views: { 1: view(), 2: view(), 3: view() } });
    const first = s.svc.observeGithubHead(1, sha('a'))!;
    await s.svc.request(1);
    s.advance(10);
    await s.svc.request(2);
    const finishedAt = new Date(first + 20).toISOString();
    await s.finish(0, ok(record({ finishedAt })));
    expect(s.svc.getRecord(1, sha('a'), 'main')?.firstObservedAt).toBe(first);
    expect(s.svc.getRecord(2, sha('a'), 'main')?.firstObservedAt).toBe(first + 10);
    s.advance(30);
    await s.svc.request(3);
    expect(s.svc.getRecord(3, sha('a'), 'main')?.firstObservedAt).toBeUndefined();
  });

  it('admits a head whose observation storage is unreadable, audits the failure and leaves the time unknown', async () => {
    const s = setup({ views: { 1: view() } });
    const dir = path.join(s.stateDir, 'state', 'local-verify', 'head-observations', encodeURIComponent(REPO));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '1.json'), '{not json');
    s.setHolders([999]);
    expect((await s.svc.request(1)).ok).toBe(true);
    const queued = s.svc.snapshot().queue.find((e) => e.pr === 1);
    expect(queued).toMatchObject({ pr: 1, headSha: sha('a') });
    expect(queued?.firstObservedAt).toBeUndefined();
    const rows = fs.readFileSync(s.svc.auditPath, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
    expect(rows).toContainEqual(expect.objectContaining({ event: 'head-observation-unavailable', pr: 1, headSha: sha('a') }));
    expect(fs.readFileSync(path.join(dir, '1.json'), 'utf8')).toBe('{not json');
    s.svc.shutdown();
  });
});

// ── 2026-12-13 (ledger B40): a deferred main check records which read check failed, and how many times in a row ──
describe('main-dispatch-deferred names its cause and the consecutive count', () => {
  type Internals = {
    queue: QueueEntry[];
    mainObs: { head: string | null };
    mainSupersededAt: Map<string, number>;
    readQueuedMainTarget(entry: QueueEntry): Promise<string | null>;
  };
  const mainEntry = (head: string): QueueEntry => ({
    id: 'main', pr: 0, headSha: head, baseSha: head, baseRefName: 'main', kind: 'main',
    firstQueuedAt: 0, attempts: 0, errorRetries: 0, starvedRaised: false, priority: 1,
  });
  const deferrals = (auditPath: string) => fs.readFileSync(auditPath, 'utf8').trim().split('\n')
    .map((l) => JSON.parse(l) as Record<string, unknown>).filter((e) => e.event === 'main-dispatch-deferred');

  function fixture() {
    const s = setup();
    const internals = s.svc as unknown as Internals;
    internals.mainObs.head = sha('a');
    const entry = mainEntry(sha('a'));
    internals.queue.push(entry);
    return { s, internals, entry };
  }

  it('a read that is not a commit is recorded as read-not-a-commit, and a thrown read the same way', async () => {
    const { s, internals, entry } = fixture();
    pinMainDispatch(s.svc, async () => 'not-a-sha');
    expect(await internals.readQueuedMainTarget(entry)).toBeNull();
    pinMainDispatch(s.svc, async () => { throw new Error('network'); });
    expect(await internals.readQueuedMainTarget(entry)).toBeNull();
    const lines = deferrals(s.svc.auditPath);
    expect(lines.map((l) => [l.reason, l.cause, l.consecutive])).toEqual([
      ['main-read-unconfirmed', 'read-not-a-commit', 1],
      ['main-read-unconfirmed', 'read-not-a-commit', 2],
    ]);
    expect(entry.notBefore).toBe(s.now() + 60_000);
  });

  it('main moving during the read to a head other than the one read is recorded as head-changed-during-read', async () => {
    const { s, internals, entry } = fixture();
    pinMainDispatch(s.svc, async () => { internals.mainObs.head = sha('c'); return sha('b'); });
    expect(await internals.readQueuedMainTarget(entry)).toBeNull();
    expect(deferrals(s.svc.auditPath).map((l) => [l.cause, l.consecutive])).toEqual([['head-changed-during-read', 1]]);
  });

  it('a read of a head already marked superseded is recorded as read-head-superseded', async () => {
    const { s, internals, entry } = fixture();
    internals.mainSupersededAt.set(sha('b'), s.now());
    pinMainDispatch(s.svc, async () => sha('b'));
    expect(await internals.readQueuedMainTarget(entry)).toBeNull();
    expect(deferrals(s.svc.auditPath).map((l) => [l.cause, l.consecutive])).toEqual([['read-head-superseded', 1]]);
  });

  it('a confirmed read returns the head, writes no deferral, and restarts the count', async () => {
    const { s, internals, entry } = fixture();
    pinMainDispatch(s.svc, async () => null);
    await internals.readQueuedMainTarget(entry);
    await internals.readQueuedMainTarget(entry);
    pinMainDispatch(s.svc, async () => sha('b'));
    expect(await internals.readQueuedMainTarget(entry)).toBe(sha('b'));
    pinMainDispatch(s.svc, async () => null);
    await internals.readQueuedMainTarget(entry);
    expect(deferrals(s.svc.auditPath).map((l) => l.consecutive)).toEqual([1, 2, 1]);
  });

  it('the count is per entry: a different queued main entry starts at one', async () => {
    const { s, internals, entry } = fixture();
    pinMainDispatch(s.svc, async () => null);
    await internals.readQueuedMainTarget(entry);
    const other = mainEntry(sha('d'));
    internals.queue.push(other);
    await internals.readQueuedMainTarget(other);
    expect(deferrals(s.svc.auditPath).map((l) => [l.headSha, l.consecutive])).toEqual([[sha('a'), 1], [sha('d'), 1]]);
  });
});

describe('failed files on green main', () => {
  const head = sha('b');
  const files = ['tests/unit/a.test.ts', 'tests/e2e/b.test.ts'];
  async function ready() {
    const s = setup({ watermark: { lastGreenHead: head } });
    const control = s.svc as unknown as {
      localMainBaselineAt: number;
      onSharedFailure(shared: { kind: string; file: string; prs: number[] }, paths: string[]): void;
      enqueueMain(head: string, why: 'rerun'): void;
    };
    await s.svc.boot();
    s.svc.noteMainHead(head, false);
    control.localMainBaselineAt = s.now();
    const trigger = () => control.onSharedFailure({ kind: 'stale-head', file: files[0], prs: [4727] }, files);
    return { s, control, trigger };
  }

  it.each(['passed', 'failed', 'inconclusive', 'crash', 'partial', 'wrong-head'] as const)(
    'keeps %s diagnostic results out of main history and falls back unless proven clean', async outcome => {
      const { s, trigger } = await ready();
      try {
        trigger();
        await s.flush();
        expect(s.spawned[0].inputAtSpawn).toMatchObject({ kind: 'main', headSha: head, mainFailureFiles: files });
        await s.finish(0, outcome === 'crash' ? null : {
          kind: 'main-focus', files: outcome === 'partial' ? files.slice(1) : files,
          headSha: outcome === 'wrong-head' ? sha('c') : head,
          outcome: outcome === 'failed' || outcome === 'inconclusive' ? outcome : 'passed',
        });
        await s.flush();
        const rows = fs.readFileSync(s.svc.auditPath, 'utf8').trim().split('\n').map(line => JSON.parse(line));
        expect(rows).toContainEqual(expect.objectContaining({ event: 'main-focus-queued', why: 'stale-head' }));
        expect(rows.some(r => r.event === 'main-record')).toBe(false);
        expect(s.signals.some(x => x.key.includes('main-focus-inconclusive'))).toBe(!['passed', 'failed'].includes(outcome));
        expect(s.spawned).toHaveLength(outcome === 'passed' ? 1 : 2);
        if (outcome !== 'passed') {
          expect(s.spawned[1].inputAtSpawn).toMatchObject({ kind: 'main', headSha: head });
          expect(s.spawned[1].inputAtSpawn).not.toHaveProperty('mainFailureFiles');
        }
      } finally { s.svc.shutdown(); }
    });

  it.each([
    { queued: true, due: false }, { queued: false, due: false },
    { queued: true, due: true }, { queued: false, due: true },
  ])('a diagnostic cannot stand in for a release parent (queued=$queued, baseline due=$due)', async ({ queued, due }) => {
    const { s, control, trigger } = await ready();
    const release = sha('c');
    const state = s.svc as unknown as { verifiedMainHeads: string[]; seams: LocalVerifyServiceSeams };
    try {
      state.verifiedMainHeads.push(head);
      if (queued) s.setHolders([999]);
      trigger();
      await s.flush();
      if (queued) expect(s.svc.snapshot().queue[0]).toMatchObject({ mainFailureFiles: files });
      else expect(s.spawned[0].inputAtSpawn).toMatchObject({ mainFailureFiles: files });
      state.seams.baseHead = async () => release;
      state.seams.commitInfo = async () => ({
        subject: 'chore: release v1.2.3 [skip ci]', parents: [head], tree: sha('5'), releaseDelta: '1'.repeat(64),
        files: [{ filename: 'package-lock.json' }],
      });
      if (due) control.localMainBaselineAt -= 24 * 60 * 60_000;
      s.svc.noteMainHead(release);
      s.advance(10 * 60_000);
      s.svc.noteMainHead(release);
      await s.svc.settle();
      expect(s.svc.mainHealth().lastGreenHead).toBe(due ? head : release);
      if (due) {
        const pending = s.svc.snapshot().queue;
        expect(pending).toHaveLength(1);
        expect(pending[0]).toMatchObject({ kind: 'main', headSha: release });
        expect(pending[0]).not.toHaveProperty('mainFailureFiles');
      } else if (!queued) {
        await s.finish(0, { kind: 'main-focus', files, headSha: head, outcome: 'passed' });
        await s.flush();
        expect(s.svc.mainHealth().lastGreenHead).toBe(release);
        expect(s.spawned).toHaveLength(1);
      }
    } finally { s.svc.shutdown(); }
  });

  it('a capacity return cannot get ahead of an independent full rerun', async () => {
    const { s, control, trigger } = await ready();
    try {
      trigger();
      await s.flush();
      expect(s.spawned[0].inputAtSpawn).toHaveProperty('mainFailureFiles');
      control.enqueueMain(head, 'rerun');
      await s.finish(0, { kind: 'requeue', reason: 'foreign-suite-at-start', overlaps: [] });
      await s.flush();
      expect(s.spawned[1].inputAtSpawn).not.toHaveProperty('mainFailureFiles');
      expect(s.svc.snapshot().queue).toHaveLength(0);
    } finally { s.svc.shutdown(); }
  });

  it('keeps an independent full request when the diagnostic is pending', async () => {
    const { s, control, trigger } = await ready();
    try {
      s.setHolders([999]);
      trigger();
      control.enqueueMain(head, 'rerun');
      expect(s.svc.snapshot().queue).toHaveLength(1);
      expect(s.svc.snapshot().queue[0]).not.toHaveProperty('mainFailureFiles');
    } finally { s.svc.shutdown(); }
  });

  describe('a red run of main at GitHub (hostMain.ts)', () => {
    const failing = sha('c'); // the commit GitHub ran
    async function atGithub(proven = sha('9')) {
      const s = setup({ watermark: { lastGreenHead: proven } });
      wireMainLine(s.svc, proven, head);
      await s.svc.boot();
      s.svc.noteMainHead(head, false);
      const p = s.svc as unknown as { localMainBaselineAt: number; hostRed: unknown; trustState: unknown; checkHostMain(): Promise<void>; seams: LocalVerifyServiceSeams };
      p.localMainBaselineAt = s.now();
      const github: { run: Awaited<ReturnType<NonNullable<LocalVerifyServiceSeams['hostMainRun']>>>; failures: { files: string[]; rest: string[]; untested?: string[] } | null; reads: number } = {
        run: { id: 1, sha: failing, red: true }, failures: { files, rest: [] }, reads: 0 };
      p.seams.hostMainRun = async () => { github.reads++; return github.run; };
      p.seams.hostRunFailures = async () => github.failures;
      p.seams.changedPaths = async () => ['src/other.ts', files[1]];
      const told: Array<{ subject: string; body: string }> = [];
      s.svc.setOperatorNotifier(async (m) => { told.push(m); return { sent: true }; });
      /** The next reading, five minutes later. */
      const read = async () => { s.advance(5 * 60_000); await p.checkHostMain(); await s.flush(); };
      const events = () => fs.readFileSync(s.svc.auditPath, 'utf8').trim().split('\n').map((l) => (JSON.parse(l) as { event: string }).event);
      return { s, p, github, told, read, events };
    }

    it.each(['passed', 'failed', 'inconclusive'] as const)('runs just its files on the newest main; %s here decides what follows', async (outcome) => {
      const { s, told, read } = await atGithub();
      try {
        await read();
        expect(s.spawned).toHaveLength(1);
        expect(s.spawned[0].inputAtSpawn).toMatchObject({ kind: 'main', headSha: head, mainFailureFiles: files });
        expect(told).toEqual([]);
        await s.finish(0, { kind: 'main-focus', files, headSha: head, outcome });
        await s.flush();
        // Only a red here goes on to the full check that can hold the line.
        expect(s.spawned).toHaveLength(outcome === 'failed' ? 2 : 1);
        if (outcome === 'failed') expect(s.spawned[1].inputAtSpawn).not.toHaveProperty('mainFailureFiles');
        expect(told).toHaveLength(outcome === 'failed' ? 0 : 1);
        if (outcome === 'passed') expect(told[0].subject).toContain('passes here');
        if (outcome === 'inconclusive') expect(told[0].body).toContain('That is no green.');
        if (told[0]) expect(told[0].body).toContain(`Changed on main since that commit: ${files[1]}.`);
        expect(s.svc.mainHealth().state).toBe('healthy');
        if (outcome === 'failed') { // the full check passes after all: not this machine's red, and GitHub still is red
          const lanes = (['unit', 'integration', 'e2e'] as const).map((name) => ({ ...record().lanes[0], name }));
          await s.finish(1, ok(record({ kind: 'main', pr: 0, headSha: head, baseSha: head, finishedAt: new Date(s.now()).toISOString(), lanes })));
          await s.svc.settle();
          await s.flush();
          expect(s.svc.mainHealth().lastGreenHead).toBe(head);
          await read();
          expect(told.map((m) => m.subject)).toEqual([expect.stringContaining('passes here')]);
        }
      } finally { s.svc.shutdown(); }
    });

    it('asks for no run when the newest main already passed whole here, and tells one set of files once a day, also after a restart and on later commits', async () => {
      const { s, p, github, told, read } = await atGithub(head);
      try {
        await read();
        await read();
        p.hostRed = null; // what a restart forgets
        p.trustState = null;
        await read();
        github.run = { id: 2, sha: sha('d'), red: true };
        await read();
        expect([s.spawned.length, told.length]).toEqual([0, 1]);
        github.failures = { files: [files[0]], rest: ['Build'] };
        github.run = { id: 3, sha: sha('d'), red: true };
        await read();
        expect(told).toHaveLength(2);
        expect(told[1].body).toContain('Failed there too and not checked here: Build.');
        s.advance(24 * 60 * 60_000); // still red a day later: said again
        p.localMainBaselineAt = s.now();
        github.run = { id: 5, sha: sha('d'), red: true };
        await read();
        expect(told).toHaveLength(3);
        github.run = { id: 6, sha: sha('d'), red: false };
        await read();
        await read();
        expect(told.map((m) => m.subject).slice(3)).toEqual([expect.stringContaining('Main is green again at GitHub')]);
      } finally { s.svc.shutdown(); }
    });

    it('no answer changes nothing: unreadable is not green, and a red without files is only told', async () => {
      const { s, github, told, read, events } = await atGithub();
      try {
        for (const run of [null, null, 'none' as const]) { github.run = run; await read(); }
        github.run = { id: 1, sha: failing, red: true };
        github.failures = null;
        for (let i = 0; i < 3; i++) await read();
        expect([s.spawned.length, told.length, events().filter((e) => e === 'host-main-unreadable').length]).toEqual([0, 0, 1]);
        github.failures = { files: [], rest: ['Type Check'] };
        await read();
        await read();
        expect([s.spawned.length, told.length]).toEqual([0, 1]);
        expect(told[0].subject).toContain('Type Check');
      } finally { s.svc.shutdown(); }
    });

    it('a part that never began is told as not tested, is no green, and does not hide a later red of the same part', async () => {
      const { s, github, told, read } = await atGithub();
      try {
        const part = 'Unit Tests (part 2)';
        github.failures = { files: [], rest: [], untested: [part] };
        await read();
        await read();
        expect([s.spawned.length, told.length]).toEqual([0, 1]);
        expect(told[0].subject).toBe(`Not tested at GitHub on ${failing.slice(0, 12)}: test model download refused`);
        expect(told[0].body).toContain('That is no green');
        github.run = { id: 2, sha: sha('d'), red: true };
        github.failures = { files: [], rest: [part] };
        await read();
        expect(told[1].subject).toContain(`Main is red at GitHub on ${sha('d').slice(0, 12)}`);
        github.run = { id: 3, sha: sha('e'), red: true };
        github.failures = { files: [], rest: ['Type Check'], untested: [part] };
        await read();
        expect(told[2].subject).toContain('Main is red at GitHub');
        expect(told[2].body).toContain(`Not tested there, because the host of the test model refused the download: ${part}.`);
      } finally { s.svc.shutdown(); }
    });

    it('waits behind what runs, once in the line, says after fifteen minutes that nothing is known, and still takes the answer', async () => {
      const { s, p, github, told, read } = await atGithub();
      try {
        s.setHolders([999]);
        for (let i = 0; i < 5; i++) await read();
        expect(github.reads).toBe(5);
        expect(s.svc.snapshot().queue.filter((e) => e.kind === 'main')).toHaveLength(1);
        expect(told.map((m) => m.subject)).toEqual([expect.stringContaining('not answered here yet')]);
        s.setHolders([]);
        await s.svc.tick();
        await s.flush();
        await s.finish(0, { kind: 'main-focus', files, headSha: head, outcome: 'passed' });
        await s.flush();
        expect(told[1].subject).toContain('passes here');
        await p.checkHostMain(); // within five minutes GitHub is not asked again
        expect(github.reads).toBe(5);
      } finally { s.svc.shutdown(); }
    });

    describe('by day a full check of main is left to GitHub (waitsForHostMain)', () => {
      const newer = failing;
      const older = sha('8');
      /** A full check of `head` waits at this local time; GitHub's newest run is about an older commit. */
      async function byDay(hour = 10, minute = 0) {
        const c = await atGithub();
        const { s, github } = c;
        const p = c.p as unknown as { queue: QueueEntry[]; enqueueMain(sha: string, why: 'head-changed' | 'rerun', mustRun?: boolean, focus?: string[]): void; seams: LocalVerifyServiceSeams };
        // GitHub knows the newer commit; this machine's clone has not fetched it.
        p.seams.compareMainHeads = async (from, to) => to === newer && from !== newer;
        const cloned = p.seams.isAncestor!;
        p.seams.isAncestor = async (from, to) => (to === newer ? null : cloned(from, to));
        s.svc.setMainCheckByClock(() => true);
        github.run = { id: 1, sha: older, red: false };
        const at = new Date(s.now());
        at.setDate(at.getDate() + 1);
        at.setHours(hour, minute, 0, 0);
        s.advance(at.getTime() - s.now());
        c.p.localMainBaselineAt = s.now(); // the night's own check was done
        p.enqueueMain(head, 'head-changed');
        await s.flush();
        const answer = async (run: Partial<HostMainRun>) => { github.run = { id: 2, sha: head, red: false, at: s.now() + 60_000, ...run }; await c.read(); await s.svc.settle(); await s.flush(); };
        const waiting = () => s.svc.snapshot().queue.filter((e) => e.kind === 'main').map((e) => e.headSha);
        return { ...c, p, answer, waiting };
      }

      const focused = async (s: Awaited<ReturnType<typeof byDay>>['s'], outcome: 'passed' | 'failed') => {
        await s.finish(0, { kind: 'main-focus', files, headSha: head, outcome });
        await s.svc.settle();
        await s.flush();
      };

      it.each([['this commit', head], ['a newer one', newer]])('a green run of %s stands in for the check here', async (_what, ran) => {
        const { s, answer, waiting } = await byDay();
        try {
          expect([s.spawned.length, waiting()]).toEqual([0, [head]]);
          await answer({ sha: ran });
          expect([s.spawned.length, waiting()]).toEqual([0, []]);
          expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: ran });
        } finally { s.svc.shutdown(); }
      });

      it('an older commit, no finished run, an unreadable one and one that never began its tests are no answer', async () => {
        const { s, github, answer, waiting, read } = await byDay();
        try {
          await answer({ sha: older });
          for (const run of ['none' as const, null]) { github.run = run; await read(); }
          github.failures = { files: [], rest: [], untested: ['Unit Tests (part 2)'] };
          await answer({ id: 3, red: true });
          expect([s.spawned.length, waiting()]).toEqual([0, [head]]);
          expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: sha('9') });
        } finally { s.svc.shutdown(); }
      });

      it('a red that names files is asked here first: passed is no answer, the check goes on waiting and nothing is red', async () => {
        const { s, p, answer, waiting } = await byDay();
        try {
          await answer({ red: true });
          expect(s.spawned.map((r) => r.inputAtSpawn?.mainFailureFiles)).toEqual([files]);
          expect(waiting()).toEqual([head]);
          p.enqueueMain(newer, 'head-changed'); // a landing meanwhile takes the place of the waiting check, not of the question
          expect(waiting()).toEqual([newer]);
          await focused(s, 'passed');
          expect([s.spawned.length, waiting()]).toEqual([1, [newer]]);
          expect(s.svc.mainHealth()).toMatchObject({ state: 'healthy', redHead: null });
          await answer({ id: 3, sha: newer });
          expect([s.spawned.length, waiting()]).toEqual([1, []]);
        } finally { s.svc.shutdown(); }
      });

      it('a red that names files on a commit that was green at GitHub before is asked here all the same', async () => {
        const { s, answer } = await byDay();
        try {
          await answer({});
          await answer({ id: 3, red: true });
          expect(s.spawned.map((r) => r.inputAtSpawn?.mainFailureFiles)).toEqual([files]);
        } finally { s.svc.shutdown(); }
      });

      it('files that fail here too bring the full check here at once', async () => {
        const { s, answer, waiting } = await byDay();
        try {
          await answer({ red: true });
          await focused(s, 'failed');
          expect(s.spawned.map((r) => [r.inputAtSpawn?.headSha, r.inputAtSpawn?.mainFailureFiles])).toEqual([[head, files], [head, undefined]]);
          expect(waiting()).toEqual([]);
        } finally { s.svc.shutdown(); }
      });

      it('a red without a file name makes main suspect, and this machine confirms it at once', async () => {
        const { s, github, answer } = await byDay();
        try {
          github.failures = { files: [], rest: ['Build'] };
          await answer({ red: true });
          expect(s.svc.mainHealth()).toMatchObject({ state: 'main-suspect', redHead: head });
          expect(s.spawned.map((r) => [r.inputAtSpawn?.headSha, r.inputAtSpawn?.mainFailureFiles])).toEqual([[head, undefined]]);
        } finally { s.svc.shutdown(); }
      });

      it.each(['a suspicion', 'a suspicion about a few files'])('%s is checked here at once, although an older green of the same commit is known', async (what) => {
        const { s, p, answer } = await byDay();
        try {
          await answer({});
          p.enqueueMain(newer, 'head-changed');
          expect(s.spawned).toHaveLength(0);
          p.enqueueMain(newer, 'head-changed', true, what === 'a suspicion' ? undefined : files);
          await s.svc.tick();
          await s.svc.settle();
          await s.flush();
          expect(s.spawned.map((r) => r.inputAtSpawn?.headSha)).toEqual([newer]);
        } finally { s.svc.shutdown(); }
      });

      it('a red main stays closed until a run that ended after the check was queued is green', async () => {
        const { s, p, answer, waiting } = await byDay();
        try {
          const health = (s.svc as unknown as { health: MainHealth }).health;
          await health.onVerify(older, 'failure', { reasons: ['test'], hold: [] });
          await health.onVerify(older, 'failure', { reasons: ['test'], hold: [] });
          expect(s.svc.mainHealth()).toMatchObject({ state: 'main-red', redHead: older });
          p.enqueueMain(head, 'head-changed');
          const still = () => expect([s.spawned.length, waiting(), s.svc.mainHealth().state]).toEqual([0, [head], 'main-red']);
          await answer({ sha: newer, at: s.now() - 60 * 60_000 }); // green, but it ended before
          still();
          await answer({ id: 3, sha: newer, red: true });
          still();
          s.advance(60_000);
          await answer({ id: 4, sha: newer, at: s.now() });
          expect([s.spawned.length, waiting(), s.svc.mainHealth().state]).toEqual([0, [], 'healthy']);
        } finally { s.svc.shutdown(); }
      });

      it('landings that keep coming do not put the answer off: a green of the commit first asked about is enough', async () => {
        const { s, p, answer, waiting } = await byDay();
        try {
          s.svc.onLeaseAcquired({ foreignHolder: true });
          s.svc.noteMainHead(head);
          await s.svc.settle();
          p.enqueueMain(newer, 'head-changed'); // a landing meanwhile; GitHub's run began before it
          expect([waiting(), s.svc.mainHealth().state]).toEqual([[newer], 'main-suspect']);
          await answer({ sha: head });
          expect([s.spawned.length, waiting(), s.svc.mainHealth().state]).toEqual([0, [], 'healthy']);
        } finally { s.svc.shutdown(); }
      });

      it('answers about older commits only: two hours after it was first asked for the check runs here', async () => {
        const { s, p, answer } = await byDay();
        try {
          for (const [id, minutes] of [[2, 50], [3, 50], [4, 4]]) {
            s.advance(minutes * 60_000);
            await answer({ id, sha: older, at: s.now() });
            if (id !== 3) continue;
            s.svc.noteMainHead(newer, false); // a newer landing does not begin the wait anew
            p.enqueueMain(newer, 'head-changed');
          }
          expect(s.spawned).toHaveLength(0);
          s.advance(2 * 60_000);
          await s.svc.tick();
          await s.svc.settle();
          expect(s.spawned.map((r) => r.inputAtSpawn?.headSha)).toEqual([newer]);
        } finally { s.svc.shutdown(); }
      });

      it('a run without an end time is no answer', async () => {
        const { s, answer, waiting } = await byDay();
        try {
          await answer({ at: undefined });
          expect([s.spawned.length, waiting()]).toEqual([0, [head]]);
        } finally { s.svc.shutdown(); }
      });

      it('after two hours without a full answer this machine runs it, once', async () => {
        const { s, answer } = await byDay();
        try {
          await answer({ sha: older }); // an answer about another commit is one all the same
          s.advance(100 * 60_000);
          await s.svc.tick();
          expect(s.spawned).toHaveLength(0);
          s.advance(20 * 60_000);
          await s.svc.tick();
          await s.svc.settle();
          expect(s.spawned.map((r) => r.inputAtSpawn?.headSha)).toEqual([head]);
          await s.svc.tick();
          expect(s.spawned).toHaveLength(1);
        } finally { s.svc.shutdown(); }
      });

      it.each([[6, 59, 1], [7, 0, 0], [22, 59, 0], [23, 0, 1]])('at %i:%i it starts %i check(s) at once', async (hour, minute, runs) => {
        const { s } = await byDay(hour, minute);
        try {
          await s.svc.settle();
          await s.flush();
          expect(s.spawned).toHaveLength(runs);
        } finally { s.svc.shutdown(); }
      });

      it('a machine that takes the lead waits too, and a green run makes its main healthy', async () => {
        const { s, answer, waiting } = await byDay();
        try {
          s.svc.onLeaseAcquired({ foreignHolder: true });
          s.svc.noteMainHead(head);
          await s.svc.settle();
          await s.flush();
          expect(s.svc.mainHealth().state).toBe('main-suspect');
          expect([s.spawned.length, waiting()]).toEqual([0, [head]]);
          await answer({});
          expect([s.spawned.length, s.svc.mainHealth().state]).toEqual([0, 'healthy']);
        } finally { s.svc.shutdown(); }
      });
    });
  });
});

describe('a run still alive after the server was killed is kept, not killed and re-run (2026-11-13: every server kill cost the run in flight)', () => {
  /**
   * Start PR 1 on a first service, then "kill the server": no shutdown runs. A second service
   * boots on the same state directory and finds the run's process group alive, with the run's
   * token in its arguments (what `ps` shows for the real child).
   */
  const killServerMidRun = async (opts: { second?: Parameters<typeof setup>[0]; alive?: boolean; confirm?: boolean; queueSecond?: boolean; beforeBoot?: (s2: ReturnType<typeof setup>, run: Spawned) => void } = {}) => {
    const s1 = setup({ views: { 1: view(), 2: view({ headRefOid: sha('c') }) } });
    await s1.svc.request(1);
    if (opts.queueSecond) await s1.svc.request(2);
    await s1.svc.tick();
    const run = s1.spawned[0];
    // Its own runs get their own pids, as on a real machine: the kept run still holds its one.
    const s2 = setup({ stateDir: s1.stateDir, firstPid: 6000, views: { 1: view(), 2: view({ headRefOid: sha('c') }) }, ...(opts.second ?? {}) });
    if (opts.alive !== false) s2.alive.add(run.pid);
    if (opts.confirm !== false) s2.procArgs.set(run.pid, `/usr/bin/node /opt/instar/dist/localVerify/runVerifyMain.js --input x --result y --attempt-token ${run.token}`);
    opts.beforeBoot?.(s2, run);
    await s2.svc.boot();
    return { s1, s2, run };
  };
  const events = (s: ReturnType<typeof setup>): string[] =>
    fs.readFileSync(s.svc.auditPath, 'utf-8').trim().split('\n').map((line) => (JSON.parse(line) as { event: string }).event);
  const endRun = async (s2: ReturnType<typeof setup>, run: Spawned, result: VerifyRunResult | null) => {
    if (result) fs.writeFileSync(run.resultPath, JSON.stringify(result));
    s2.alive.delete(run.pid);
    await s2.svc.tick();
    await s2.flush();
  };

  it('keeps the run: nothing is killed, nothing new starts, the entry is in flight and not interrupted', async () => {
    const { s2, run } = await killServerMidRun({ queueSecond: true });
    expect(s2.kills).toEqual([]);
    expect(s2.spawned).toHaveLength(0);
    const snap = s2.svc.snapshot();
    expect(snap.inFlight).toMatchObject({ pr: 1, headSha: sha('a') });
    expect(snap.blocked).toBe(false);
    expect(snap.queue.map((entry) => entry.pr)).toEqual([2]);
    const seen = events(s2).slice(events(s2).indexOf('orphan-adoptable'));
    expect(seen).toContain('adopted');
    expect(seen).not.toContain('queue-restore-unclean');
    expect(seen).not.toContain('orphan-reaped');
    // A tick while it runs starts nothing and leaves it alone.
    await s2.svc.tick();
    expect(s2.spawned).toHaveLength(0);
    expect(s2.kills).toEqual([]);
    // The in-flight marker is still there, so a planned restart is still held for this run.
    expect(JSON.parse(fs.readFileSync(s2.intentPath, 'utf-8'))).toMatchObject({ pr: 1, attemptToken: run.token, pid: run.pid });
    expect(s2.svc.restartHolds(4 * 3_600_000).map((hold) => hold.name)).toEqual(['local-verify:pr-1']);
    s2.svc.shutdown();
  });

  it('when the kept run ends green its verdict is recorded and the next PR starts', async () => {
    const { s2, run } = await killServerMidRun({ queueSecond: true });
    await endRun(s2, run, ok(record({ outcome: 'success' })));
    expect(s2.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('success');
    expect(events(s2)).toContain('adopted-run-ended');
    expect(s2.spawned).toHaveLength(1); // PR 2
    expect(s2.svc.snapshot().inFlight).toMatchObject({ pr: 2 });
    s2.svc.shutdown();
  });

  it('a red verdict from a kept run is recorded as red', async () => {
    const { s2, run } = await killServerMidRun();
    await endRun(s2, run, ok(record({ outcome: 'failure' })));
    expect(s2.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('failure');
    expect(s2.spawned).toHaveLength(0);
    s2.svc.shutdown();
  });

  it('a kept run that dies without a result is an error with one retry, as for any crashed run', async () => {
    const { s2, run } = await killServerMidRun();
    await endRun(s2, run, null);
    expect(events(s2)).toContain('run-error');
    expect(s2.spawned).toHaveLength(1); // the error retry
    expect(s2.spawned[0].token).not.toBe(run.token);
    s2.svc.shutdown();
  });

  it('the end of a kept run is handled once, however many ticks follow', async () => {
    const { s2, run } = await killServerMidRun();
    await endRun(s2, run, ok(record({ outcome: 'success' })));
    await s2.svc.tick();
    await s2.svc.tick();
    expect(events(s2).filter((event) => event === 'adopted-run-ended')).toHaveLength(1);
    expect(events(s2).filter((event) => event === 'run-error')).toEqual([]);
    expect(s2.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('success');
    s2.svc.shutdown();
  });

  it('a clean stop while a kept run is still going interrupts it like any other run', async () => {
    const { s2, run } = await killServerMidRun();
    s2.svc.shutdown();
    await s2.flush(); // the leader is identified before it is signalled
    expect(s2.kills).toEqual([{ pgid: run.pid, signal: 'SIGTERM' }]);
    expect(events(s2)).toContain('interrupted');
  });

  it('a clean stop after a kept run wrote its result settles the verdict', async () => {
    const { s2, run } = await killServerMidRun();
    fs.writeFileSync(run.resultPath, JSON.stringify(ok(record({ outcome: 'success' }))));
    s2.alive.delete(run.pid);
    s2.svc.shutdown();
    expect(events(s2)).toContain('settled-at-shutdown');
    expect(s2.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('success');
  });

  describe('is NOT kept, and is stopped and re-run as before, when', () => {
    const expectStopped = (s2: ReturnType<typeof setup>, run: Spawned, reason: string) => {
      expect(s2.kills).toContainEqual({ pgid: run.pid, signal: 'SIGKILL' });
      const rows = fs.readFileSync(s2.svc.auditPath, 'utf-8').trim().split('\n').map((line) => JSON.parse(line) as { event: string; reason?: string });
      expect(rows.filter((row) => row.event === 'orphan-not-adopted').map((row) => row.reason)).toEqual([reason]);
      expect(rows.map((row) => row.event)).not.toContain('adopted');
      expect(s2.svc.snapshot().inFlight).toBeNull();
    };

    it('the switch is off', async () => {
      const { s2, run } = await killServerMidRun({ beforeBoot: (s) => s.svc.setAdoptRunningRunEnabled(() => false) });
      expectStopped(s2, run, 'switched-off');
      expect(s2.svc.snapshot().queue[0]).toMatchObject({ pr: 1, interruptions: 1, resumeFirst: true });
    });

    it('the run was built for a different verifier than this server', async () => {
      const { s2, run } = await killServerMidRun({ second: { verifierVersion: '2.0.0' } });
      expectStopped(s2, run, 'verifier-or-policy-differs');
    });

    it('the verifier on disk has changed since', async () => {
      const { s2, run } = await killServerMidRun({ beforeBoot: (s) => s.setDiskVersion('vh3:changed') });
      expectStopped(s2, run, 'verifier-changed-on-disk');
    });

    it('its input file is missing or does not describe this run', async () => {
      const gone = await killServerMidRun({ beforeBoot: (_s, run) => SafeFsExecutor.safeUnlinkSync(run.args[run.args.indexOf('--input') + 1], { operation: 'LocalVerifyService.test.ts:adopt-input-missing' }) });
      expectStopped(gone.s2, gone.run, 'input-unreadable');
      const other = await killServerMidRun({ beforeBoot: (_s, run) => {
        const inputPath = run.args[run.args.indexOf('--input') + 1];
        fs.writeFileSync(inputPath, JSON.stringify({ ...JSON.parse(fs.readFileSync(inputPath, 'utf-8')), headSha: sha('e') }));
      } });
      expectStopped(other.s2, other.run, 'input-does-not-match-marker');
    });

    it('it started longer ago than a whole run may take', async () => {
      const { s2, run } = await killServerMidRun({ beforeBoot: (s) => s.advance(10 * 3_600_000) });
      expectStopped(s2, run, 'past-run-ceiling');
    });

    it('its PR was closed, or its head moved, while the server was down', async () => {
      const closed = await killServerMidRun({ second: { open: { 1: false } } });
      expectStopped(closed.s2, closed.run, 'no-matching-queue-entry');
      const moved = await killServerMidRun({ second: { views: { 1: view({ headRefOid: sha('f') }) } } });
      expectStopped(moved.s2, moved.run, 'no-matching-queue-entry');
      expect(moved.s2.svc.snapshot().blocked).toBe(false);
    });
  });

  describe('the end of a kept run', () => {
    it('is noticed as soon as its result is written, even while a straggler keeps the group alive', async () => {
      const { s2, run } = await killServerMidRun();
      fs.writeFileSync(run.resultPath, JSON.stringify(ok(record({ outcome: 'success' }))));
      await s2.svc.tick(); // the group is still alive
      await s2.flush();
      expect(s2.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('success');
      expect(s2.kills).toEqual([{ pgid: run.pid, signal: 'SIGKILL' }]); // the leftover is swept, as after any run
      const rows = fs.readFileSync(s2.svc.auditPath, 'utf-8').trim().split('\n').map((line) => JSON.parse(line) as { event: string; why?: string });
      expect(rows.find((row) => row.event === 'adopted-run-ended')?.why).toBe('result-written');
      s2.svc.shutdown();
    });

    it('is not waited on for ever: past the run ceiling and a grace period the group is stopped and the run handled as crashed', async () => {
      const { s2, run } = await killServerMidRun();
      s2.advance(3 * 3_600_000 - 60_000); // inside the ceiling plus grace: still waiting
      await s2.svc.tick();
      expect(s2.svc.snapshot().inFlight).toMatchObject({ pr: 1 });
      expect(s2.kills).toEqual([]);
      s2.advance(3 * 3_600_000); // far past it
      await s2.svc.tick();
      await s2.flush();
      expect(s2.kills).toContainEqual({ pgid: run.pid, signal: 'SIGKILL' });
      const rows = fs.readFileSync(s2.svc.auditPath, 'utf-8').trim().split('\n').map((line) => JSON.parse(line) as { event: string; why?: string });
      expect(rows.find((row) => row.event === 'adopted-run-ended')?.why).toBe('past-run-ceiling');
      expect(rows.map((row) => row.event)).toContain('run-error');
      s2.svc.shutdown();
    });

    it('is noticed when the leader is gone and only a straggler keeps the group alive', async () => {
      const { s2, run } = await killServerMidRun();
      s2.deadLeaders.add(run.pid); // no such process; the group is still alive
      await s2.svc.tick();
      await s2.flush();
      const rows = fs.readFileSync(s2.svc.auditPath, 'utf-8').trim().split('\n').map((line) => JSON.parse(line) as { event: string; why?: string });
      expect(rows.find((row) => row.event === 'adopted-run-ended')?.why).toBe('leader-gone');
      expect(rows.map((row) => row.event)).toContain('run-error');
      expect(s2.kills).toContainEqual({ pgid: run.pid, signal: 'SIGKILL' }); // the straggler is swept
      s2.svc.shutdown();
    });

    it('is noticed when the leader pid now belongs to another program', async () => {
      const { s2, run } = await killServerMidRun();
      s2.procArgs.set(run.pid, '/usr/bin/some-other-program --flag');
      await s2.svc.tick();
      await s2.flush();
      const rows = fs.readFileSync(s2.svc.auditPath, 'utf-8').trim().split('\n').map((line) => JSON.parse(line) as { event: string; why?: string });
      expect(rows.find((row) => row.event === 'adopted-run-ended')?.why).toBe('leader-pid-reused');
      expect(rows.map((row) => row.event)).toContain('run-error');
      expect(s2.kills).toEqual([]); // the group is the other program's now
      s2.svc.shutdown();
      await s2.flush();
      expect(s2.spawned).toHaveLength(1);
      expect(s2.kills).toEqual([{ pgid: s2.spawned[0].pid, signal: 'SIGTERM' }]); // the stop reaches the retry alone
    });

    describe('when the leader pid belongs to another program by the time of the stop, that program is never signalled:', () => {
      const reused = async () => {
        const kept = await killServerMidRun();
        kept.s2.procArgs.set(kept.run.pid, '/usr/bin/some-other-program --flag');
        return kept;
      };
      const rowsOf = (s: ReturnType<typeof setup>) => fs.readFileSync(s.svc.auditPath, 'utf-8').trim().split('\n').map((line) => JSON.parse(line) as { event: string; why?: string; reason?: string });
      const untouched = async (s: ReturnType<typeof setup>, pid: number) => {
        expect(s.kills).toEqual([]);
        s.svc.shutdown();
        await s.flush();
        expect(s.spawned.map((run) => run.pid)).not.toContain(pid);
        expect(s.kills).toEqual(s.spawned.map((run) => ({ pgid: run.pid, signal: 'SIGTERM' }))); // only what this server started
        expect(rowsOf(s).filter((row) => row.event === 'adopted-signal-withheld').map((row) => row.reason)).toEqual(['leader-pid-reused']);
      };

      it('a written result', async () => {
        const { s2, run } = await reused();
        fs.writeFileSync(run.resultPath, JSON.stringify(ok(record({ outcome: 'success' }))));
        await s2.svc.tick();
        await s2.flush();
        expect(s2.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('success'); // the verdict still counts
        await untouched(s2, run.pid);
      });

      it('the run ceiling', async () => {
        const { s2, run } = await reused();
        s2.advance(6 * 3_600_000);
        await s2.svc.tick();
        await s2.flush();
        expect(rowsOf(s2).find((row) => row.event === 'adopted-run-ended')?.why).toBe('past-run-ceiling');
        await untouched(s2, run.pid);
      });

      it('a cancel, whose run is then cleared at the next tick instead of at the ceiling', async () => {
        const { s2, run } = await reused();
        s2.views[1] = view({ headRefOid: sha('c') });
        await s2.svc.request(1);
        await s2.flush();
        for (const fire of s2.timers.splice(0)) fire(); // the cancel's own SIGKILL timer
        await s2.flush();
        await s2.svc.tick();
        await s2.flush();
        expect(rowsOf(s2).find((row) => row.event === 'adopted-run-ended')?.why).toBe('leader-pid-reused');
        expect(s2.spawned).toHaveLength(1); // the new head runs
        await untouched(s2, run.pid);
      });

      it('a server stop', async () => {
        const { s2, run } = await reused();
        await untouched(s2, run.pid);
      });
    });

    describe('a cancelled run whose leader could not be identified when it was first stopped', () => {
      /** Cancelled by a moved head; the SIGTERM and the SIGKILL timer both got no answer from ps. */
      const twiceUnanswered = async () => {
        const kept = await killServerMidRun();
        const { s2, run } = kept;
        const args = s2.procArgs.get(run.pid)!;
        s2.procArgs.delete(run.pid);
        s2.views[1] = view({ headRefOid: sha('c') });
        await s2.svc.request(1);
        await s2.flush();
        s2.advance(30_000);
        for (const fire of s2.timers.splice(0)) fire();
        await s2.flush();
        expect(s2.kills).toEqual([]);
        expect(s2.svc.snapshot().inFlight).toMatchObject({ headSha: sha('a'), cancelling: true, stopWithheld: 'identity-unreadable' });
        return { ...kept, args };
      };
      const tick = async (s: ReturnType<typeof setup>) => { s.advance(30_000); await s.svc.tick(); await s.flush(); };
      const endedWhy = (s: ReturnType<typeof setup>) => fs.readFileSync(s.svc.auditPath, 'utf-8').trim().split('\n').map((line) => JSON.parse(line) as { event: string; why?: string })
        .filter((row) => row.event === 'adopted-run-ended').map((row) => row.why);

      it('is stopped at the next tick that can identify it, and the new head starts once its group is gone', async () => {
        const { s2, run, args } = await twiceUnanswered();
        s2.procArgs.set(run.pid, args);
        await tick(s2);
        expect(s2.kills).toEqual([{ pgid: run.pid, signal: 'SIGKILL' }]);
        await tick(s2);
        expect(endedWhy(s2)).toEqual(['group-gone']);
        expect(s2.spawned).toHaveLength(1);
        s2.svc.shutdown();
      });

      it('is settled with no signal when the pid turns out to belong to another program', async () => {
        const { s2, run } = await twiceUnanswered();
        s2.procArgs.set(run.pid, '/usr/bin/some-other-program --flag');
        await tick(s2);
        expect(endedWhy(s2)).toEqual(['leader-pid-reused']);
        expect(s2.spawned).toHaveLength(1);
        expect(s2.kills).toEqual([]);
        s2.svc.shutdown();
        await s2.flush();
        expect(s2.kills).toEqual([{ pgid: s2.spawned[0].pid, signal: 'SIGTERM' }]);
      });

      it('is settled with no signal when its group has gone by itself', async () => {
        const { s2, run } = await twiceUnanswered();
        s2.alive.delete(run.pid);
        await tick(s2);
        expect(endedWhy(s2)).toEqual(['group-gone']);
        expect(s2.kills).toEqual([]);
        expect(s2.spawned).toHaveLength(1);
        s2.svc.shutdown();
      });

      it('is held, unsignalled and with its reason shown, for ten unanswered ticks across the run ceiling, then stopped when ps answers', async () => {
        const { s2, run, args } = await twiceUnanswered();
        for (let i = 0; i < 10; i++) {
          if (i === 5) s2.advance(6 * 3_600_000); // the ceiling passes halfway
          await tick(s2);
        }
        expect(s2.kills).toEqual([]);
        expect(endedWhy(s2)).toEqual([]);
        expect(s2.spawned).toHaveLength(0);
        expect(fs.existsSync(s2.intentPath)).toBe(true);
        expect(s2.svc.snapshot().inFlight).toMatchObject({ headSha: sha('a'), stopWithheld: 'identity-unreadable' });
        expect(events(s2).filter((event) => event === 'adopted-signal-withheld')).toHaveLength(1);
        s2.procArgs.set(run.pid, args);
        await tick(s2);
        expect(s2.kills).toEqual([{ pgid: run.pid, signal: 'SIGKILL' }]);
        await tick(s2);
        expect(endedWhy(s2)).toEqual(['group-gone']);
        expect(s2.spawned).toHaveLength(1);
        s2.svc.shutdown();
      });
    });

    it('past the ceiling with a live leader that cannot be identified: nothing is signalled and nothing new starts until it can', async () => {
      const { s2, run } = await killServerMidRun();
      const args = s2.procArgs.get(run.pid)!;
      s2.procArgs.delete(run.pid);
      s2.advance(6 * 3_600_000);
      await s2.svc.tick();
      await s2.svc.tick();
      expect(s2.kills).toEqual([]);
      expect(s2.spawned).toHaveLength(0);
      expect(s2.svc.snapshot().inFlight).toMatchObject({ pr: 1 });
      s2.procArgs.set(run.pid, args);
      await s2.svc.tick();
      await s2.flush();
      expect(s2.kills).toEqual([{ pgid: run.pid, signal: 'SIGKILL' }]);
      expect(events(s2)).toContain('adopted-run-ended');
      s2.svc.shutdown();
    });

    it('a process listing that cannot be read ends nothing: a live run is never ended on a ps timeout', async () => {
      const { s2, run } = await killServerMidRun();
      s2.procArgs.delete(run.pid); // readProcessArgs now answers null, as a timed-out ps does
      for (let tick = 0; tick < 5; tick++) await s2.svc.tick();
      expect(s2.svc.snapshot().inFlight).toMatchObject({ pr: 1 });
      expect(s2.kills).toEqual([]);
      expect(events(s2)).not.toContain('adopted-run-ended');
      await endRun(s2, run, ok(record({ outcome: 'success' })));
      expect(s2.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('success');
      s2.svc.shutdown();
    });

    it('a record for a different head than the entry it was kept for is not journaled', async () => {
      const { s2, run } = await killServerMidRun();
      await endRun(s2, run, ok(record({ outcome: 'success', headSha: sha('e') })));
      expect(events(s2)).toContain('adopted-record-mismatch');
      expect(s2.svc.getRecord(1, sha('e'), 'main')).toBeNull();
      expect(s2.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('error');
      s2.svc.shutdown();
    });
  });

  it('a kept run that is cancelled (its head moved) is cleared once its group is gone, and the new head starts', async () => {
    const { s2, run } = await killServerMidRun();
    s2.views[1] = view({ headRefOid: sha('c') });
    s2.stubborn.add(run.pid); // SIGTERM takes a moment
    await s2.svc.request(1);
    await s2.flush(); // the leader is identified before it is signalled
    expect(s2.kills).toContainEqual({ pgid: run.pid, signal: 'SIGTERM' });
    await s2.svc.tick(); // still shutting down: nothing ends, nothing starts
    expect(s2.spawned).toHaveLength(0);
    expect(events(s2)).not.toContain('adopted-run-ended');
    s2.stubborn.delete(run.pid);
    s2.alive.delete(run.pid);
    await s2.svc.tick();
    await s2.flush();
    expect(events(s2)).toContain('cancelled');
    expect(s2.spawned).toHaveLength(1);
    const input = JSON.parse(fs.readFileSync(s2.spawned[0].args[s2.spawned[0].args.indexOf('--input') + 1], 'utf-8')) as { headSha: string };
    expect(input.headSha).toBe(sha('c'));
    s2.svc.shutdown();
  });

  it('a cancelled kept run whose group outlives its stop is stopped again at every tick, also past the ceiling, and nothing starts beside it', async () => {
    const { s2, run } = await killServerMidRun();
    s2.views[1] = view({ headRefOid: sha('c') });
    s2.stubborn.add(run.pid);
    await s2.svc.request(1);
    s2.advance(6 * 3_600_000);
    await s2.svc.tick();
    await s2.svc.tick();
    expect(s2.kills.filter((kill) => kill.signal === 'SIGKILL')).toHaveLength(2);
    expect(s2.svc.snapshot().inFlight?.headSha).toBe(sha('a'));
    expect(s2.spawned).toHaveLength(0);
    s2.stubborn.delete(run.pid);
    await s2.svc.tick(); // this stop takes
    await s2.svc.tick();
    await s2.flush();
    const rows = fs.readFileSync(s2.svc.auditPath, 'utf-8').trim().split('\n').map((line) => JSON.parse(line) as { event: string; why?: string });
    expect(rows.find((row) => row.event === 'adopted-run-ended')?.why).toBe('group-gone');
    expect(s2.svc.snapshot().inFlight?.headSha).toBe(sha('c'));
    s2.svc.shutdown();
  });

  it('a second server kill while a kept run is still going: the next boot keeps it again', async () => {
    const { s2, run } = await killServerMidRun();
    // No shutdown: the second server is killed too.
    const s3 = setup({ stateDir: s2.stateDir, views: { 1: view() } });
    s3.alive.add(run.pid);
    s3.procArgs.set(run.pid, `/usr/bin/node runVerifyMain.js --attempt-token ${run.token}`);
    await s3.svc.boot();
    expect(s3.kills).toEqual([]);
    expect(s3.svc.snapshot().inFlight).toMatchObject({ pr: 1 });
    expect(s3.svc.snapshot().queue).toEqual([]);
    await endRun(s3, run, ok(record({ outcome: 'success' })));
    expect(s3.svc.getRecord(1, sha('a'), 'main')?.outcome).toBe('success');
    s3.svc.shutdown();
  });

  describe('only the boot may keep a run', () => {
    it('identity unreadable at boot, readable at the next tick: the run is stopped then, never kept, and the queue moves', async () => {
      const { s2, run } = await killServerMidRun({ confirm: false });
      expect(s2.svc.snapshot().blocked).toBe(true);
      s2.procArgs.set(run.pid, `/usr/bin/node runVerifyMain.js --attempt-token ${run.token}`);
      await s2.svc.tick();
      await s2.flush();
      expect(s2.kills).toContainEqual({ pgid: run.pid, signal: 'SIGKILL' });
      expect(events(s2)).not.toContain('adopted');
      expect(events(s2)).not.toContain('orphan-adoptable');
      expect(s2.svc.snapshot().blocked).toBe(false);
      expect(s2.spawned).toHaveLength(1); // the re-queued entry runs again
      s2.svc.shutdown();
    });

    it('a run that could not be matched and survives its first SIGKILL is killed again at the next tick, not kept', async () => {
      const { s2, run } = await killServerMidRun({ second: { open: { 1: false } }, beforeBoot: (s, r) => s.stubborn.add(r.pid) });
      expect(s2.svc.snapshot().blocked).toBe(true);
      expect(s2.kills.filter((kill) => kill.signal === 'SIGKILL')).toHaveLength(1);
      await s2.svc.tick();
      expect(events(s2)).not.toContain('adopted');
      expect(s2.kills.filter((kill) => kill.signal === 'SIGKILL')).toHaveLength(2);
      expect(s2.svc.snapshot().blocked).toBe(true);
      s2.stubborn.delete(run.pid);
      await s2.svc.tick();
      expect(s2.svc.snapshot().blocked).toBe(false);
      s2.svc.shutdown();
    });

    it('a boot that fails between the reap and the queue restore stops the run and leaves nothing waiting on it', async () => {
      let booted: ReturnType<typeof setup> | null = null;
      let pid = 0;
      const failing = killServerMidRun({ beforeBoot: (s, r) => {
        booted = s; pid = r.pid;
        (s.svc as unknown as { rebuildIndex: () => Promise<never> }).rebuildIndex = async () => { throw new Error('journal unreadable'); };
      } });
      await expect(failing).rejects.toThrow('journal unreadable');
      const s2 = booted as unknown as ReturnType<typeof setup>;
      expect(s2.kills).toEqual([{ pgid: pid, signal: 'SIGKILL' }]);
      expect(s2.svc.snapshot().blocked).toBe(false);
      expect(s2.svc.snapshot().inFlight).toBeNull();
      expect(fs.existsSync(s2.intentPath)).toBe(false);
      const rows = fs.readFileSync(s2.svc.auditPath, 'utf-8').trim().split('\n').map((line) => JSON.parse(line) as { event: string; reason?: string });
      expect(rows.filter((row) => row.event === 'orphan-not-adopted').map((row) => row.reason)).toEqual(['boot-did-not-finish']);
    });

    /** A boot that throws in the trial step, before the peer state is loaded: the trial folder is a file, so listing it fails. */
    const failTrialStep = async (change: (s: ReturnType<typeof setup>, r: Spawned) => void = () => {}) => {
      let booted: { s: ReturnType<typeof setup>; pid: number } | null = null;
      await expect(killServerMidRun({ beforeBoot: (s, r) => {
        booted = { s, pid: r.pid };
        const trials = path.join(s.stateDir, 'state', 'local-verify', 'small-peer-runs');
        SafeFsExecutor.safeRmSync(trials, { recursive: true, force: true, operation: 'LocalVerifyService.test.ts:trial-step-fails' });
        fs.mkdirSync(path.dirname(trials), { recursive: true });
        fs.writeFileSync(trials, 'not a folder');
        change(s, r);
      } })).rejects.toThrow('ENOTDIR');
      return booted as unknown as { s: ReturnType<typeof setup>; pid: number };
    };

    it('a boot that fails in the trial step, before the peer state is loaded, also stops the run', async () => {
      const { s, pid } = await failTrialStep();
      expect(s.kills).toEqual([{ pgid: pid, signal: 'SIGKILL' }]);
      expect(s.svc.snapshot().blocked).toBe(false);
      expect(fs.existsSync(s.intentPath)).toBe(false);
    });

    it('the same failure with the pid in another program\'s hands by then: nothing is signalled and the queue stays blocked', async () => {
      let reads = 0;
      const { s } = await failTrialStep((booting, r) => {
        const own = booting.procArgs.get(r.pid)!;
        booting.procArgs.get = (pid: number) => (pid === r.pid ? (reads++ === 0 ? own : '/usr/bin/some-other-program') : undefined);
      });
      expect(reads).toBe(2);
      expect(s.kills).toEqual([]);
      expect(s.svc.snapshot().blocked).toBe(true);
      expect(fs.existsSync(s.intentPath)).toBe(true);
    });
  });

  it('a hand-off from another machine is not kept (its coordinator re-dispatches it)', async () => {
    const { s2, run } = await killServerMidRun({ beforeBoot: (_s, r) => {
      const inputPath = r.args[r.args.indexOf('--input') + 1];
      fs.writeFileSync(inputPath, JSON.stringify({ ...JSON.parse(fs.readFileSync(inputPath, 'utf-8')), attempt: { id: 'abc' } }));
    } });
    expect(s2.kills).toContainEqual({ pgid: run.pid, signal: 'SIGKILL' });
    expect(events(s2)).not.toContain('adopted');
    s2.svc.shutdown();
  });

  const rewriteInput = (run: Spawned, change: Record<string, unknown>) => {
    const inputPath = run.args[run.args.indexOf('--input') + 1];
    fs.writeFileSync(inputPath, JSON.stringify({ ...JSON.parse(fs.readFileSync(inputPath, 'utf-8')), ...change }));
  };
  const notKept = (s: ReturnType<typeof setup>): Array<string | undefined> =>
    fs.readFileSync(s.svc.auditPath, 'utf-8').trim().split('\n').map((line) => JSON.parse(line) as { event: string; reason?: string })
      .filter((row) => row.event === 'orphan-not-adopted').map((row) => row.reason);

  it('a run that uses a borrowed helper is not kept (the restarted server never registered it with the helper side)', async () => {
    const { s2, run } = await killServerMidRun({ beforeBoot: (_s, r) => rewriteInput(r, { borrowed: { helper: 'h1' } }) });
    expect(s2.kills).toContainEqual({ pgid: run.pid, signal: 'SIGKILL' });
    expect(notKept(s2)).toEqual(['borrowed-helper']);
    expect(events(s2)).not.toContain('adopted');
    s2.svc.shutdown();
  });

  it('the rule-tests step counts toward how long a run may take, as it does for a run this server starts', async () => {
    const ceiling = restartHoldUntil(0, 0, Number.MAX_SAFE_INTEGER);
    const late = (change: Record<string, unknown>) => killServerMidRun({ beforeBoot: (s, r) => { rewriteInput(r, { preflightMode: 'off', ...change }); s.advance(ceiling + 30_000); } });
    const without = await late({ ruleTestsFirst: 'off' });
    expect(notKept(without.s2)).toEqual(['past-run-ceiling']);
    without.s2.svc.shutdown();
    const withStep = await late({ ruleTestsFirst: 'enforce' });
    expect(events(withStep.s2)).toContain('adopted');
    expect(withStep.s2.kills).toEqual([]);
    withStep.s2.svc.shutdown();
  });

  it('a second slot that cannot be cleared: the run is not kept, and the queue stays blocked until that slot is gone', async () => {
    const other = 9_100;
    const { s2, run } = await killServerMidRun({ beforeBoot: (s) => {
      // The other slot's process group is alive and its identity cannot be read.
      s.alive.add(other);
      fs.writeFileSync(`${s.intentPath}.slot1`, JSON.stringify({
        slotId: 1, attemptId: '1'.repeat(32), attemptToken: '2'.repeat(32), pr: 7, headSha: sha('d'), baseSha: sha('b'), baseRefName: 'main',
        startedAt: s.now(), pid: other, pgid: other,
      }));
    } });
    expect(notKept(s2)).toEqual(['second-slot-unresolved']);
    expect(events(s2)).not.toContain('adopted');
    expect(s2.kills).toEqual([{ pgid: run.pid, signal: 'SIGKILL' }]); // never the unconfirmed one
    expect(s2.svc.snapshot().blocked).toBe(true);
    expect(s2.spawned).toHaveLength(0);
    s2.alive.delete(other);
    await s2.svc.tick();
    await s2.flush();
    expect(s2.svc.snapshot().blocked).toBe(false);
    expect(s2.spawned).toHaveLength(1); // PR 1 runs again
    s2.svc.shutdown();
  });

  it('the live switch is wired to the config key', async () => {
    const { wireLocalVerifySwitches } = await import('../../../src/localVerify/localVerifyWiring.js');
    const s = setup({});
    const asked: string[] = [];
    wireLocalVerifySwitches(s.svc, { get: <T,>(key: string, fallback: T): T => { asked.push(key); return (key === 'monitoring.localVerify.adoptRunningRun' ? false : fallback) as T; } });
    expect((s.svc as unknown as { adoptOn(): boolean }).adoptOn()).toBe(false);
    expect(asked).toContain('monitoring.localVerify.adoptRunningRun');
  });

  it('a live group whose identity cannot be confirmed is never kept: it blocks, as before', async () => {
    const { s2, run } = await killServerMidRun({ confirm: false });
    expect(events(s2)).toContain('orphan-reap-incomplete');
    expect(events(s2)).not.toContain('adopted');
    expect(s2.svc.snapshot().blocked).toBe(true);
    expect(s2.kills).toEqual([]);
    expect(s2.spawned).toHaveLength(0);
    s2.alive.delete(run.pid);
    await s2.svc.tick();
    expect(s2.svc.snapshot().blocked).toBe(false);
    s2.svc.shutdown();
  });

  it('a group that is already gone at boot is not adopted (the run is re-queued as an unclean stop)', async () => {
    const { s2 } = await killServerMidRun({ alive: false });
    expect(events(s2)).toContain('orphan-gone');
    expect(events(s2)).not.toContain('adopted');
    expect(s2.svc.snapshot().queue[0]).toMatchObject({ pr: 1, interruptions: 1 });
    s2.svc.shutdown();
  });
});

describe('Partial retry evidence across writes', () => {
  it.each(['lease change', 'pending attempt'])('keeps recent hits through a completion without retries after a %s', async (reason) => {
    const s = setup({});
    s.svc.setPeerWiring({ lease: { holdsLease: () => true, leaseEpoch: () => 8, holderMachineId: () => 'm1' } });
    s.setDiskVersion('1.0.0');
    const dir = path.join(s.stateDir, 'state', 'local-verify');
    const history = path.join(dir, 'flaky-history.json');
    const live = { file: 'recent.test.ts', seenAt: s.now() - 500 };
    const old = { file: 'expired.test.ts', seenAt: s.now() - EQUAL_TREE_REPEAT_RETRY_WINDOW_MS };
    const internals = s.svc as unknown as {
      restoreEqualTreeRetryHistory(): boolean;
      persistEqualTreeRetryHistory(clearPendingMarker: boolean): boolean;
      equalTreeRetryHistoryKnown: boolean;
      equalTreeRepeatRetryFiles: Map<string, number>;
    };
    try {
      await s.svc.boot();
      fs.writeFileSync(history, JSON.stringify({ v: 1, files: {}, greenMain: null, equalTreeRetryHistory: {
        v: 1, known: true, files: [live, old], cleanMain: { headSha: sha('a'), finishedAt: new Date(s.now()).toISOString() },
        anchor: null, holding: { holder: 'm1', epoch: reason === 'lease change' ? 6 : 8 },
        proof: { machineId: 'm1', verifierVersion: '1.0.0', nodeVersion: 'v24', policyHash: computePolicyHash() },
        writtenAt: new Date(s.now()).toISOString(),
      } }));
      if (reason === 'pending attempt') fs.writeFileSync(path.join(dir, 'equal-tree-retry-history.pending.json'), '{}');
      expect(internals.restoreEqualTreeRetryHistory()).toBe(false);
      expect(internals.persistEqualTreeRetryHistory(false)).toBe(true);
      expect(internals.equalTreeRetryHistoryKnown).toBe(false);
      expect([...internals.equalTreeRepeatRetryFiles]).toEqual([[live.file, live.seenAt]]);
      expect(JSON.parse(fs.readFileSync(history, 'utf8')).equalTreeRetryHistory).toMatchObject({ known: false, files: [live] });
    } finally { s.svc.shutdown(); }
  });

  it('writes the first recorded retry during invalidation when the initial write fails', async () => {
    const s = setup({});
    const internals = s.svc as unknown as {
      rememberEqualTreeRetryFiles(files: string[]): void;
      persistEqualTreeRetryHistory(clearPendingMarker: boolean): boolean;
      writeFlakyHistory(history: unknown): boolean;
    };
    try {
      await s.svc.boot();
      const write = internals.writeFlakyHistory.bind(internals);
      let attempts = 0;
      internals.writeFlakyHistory = history => ++attempts > 1 && write(history);
      internals.rememberEqualTreeRetryFiles(['first.test.ts']);
      expect(internals.persistEqualTreeRetryHistory(false)).toBe(false);
      const history = path.join(s.stateDir, 'state', 'local-verify', 'flaky-history.json');
      expect(JSON.parse(fs.readFileSync(history, 'utf8')).equalTreeRetryHistory).toMatchObject({
        known: false, files: [{ file: 'first.test.ts', seenAt: s.now() }],
      });
    } finally { s.svc.shutdown(); }
  });
});
