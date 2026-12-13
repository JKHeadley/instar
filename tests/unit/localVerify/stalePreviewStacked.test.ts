// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-1 tests for the stale merge preview proof inside the stacked start
 * (docs/specs/local-verify-stale-preview-proof.md). The shape is #4656: the parent PR 1 landed on
 * live main M1 (squash of M0), GitHub's preview for the dependent PR 2 still names M0 as its first
 * parent with the tested tree. With `monitoring.localVerify.stalePreviewProof` on, an independent
 * merge on exact live main that yields the tested tree promotes the held green once, with one
 * hand-off pinned to live main. Off, absent or any failed condition keeps today's bounded wait
 * and the tenth-read fallback. Real fs in a temp state dir; gh, the run child, the clock and the
 * Git calculation are fakes (the real Git calculation is covered in stalePreviewProof.test.ts and
 * the lifecycle test).
 */

import { waitFor } from '../../helpers/setup.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import {
  LocalVerifyService, STACKED_START_LIMITS, type LocalVerifyServiceSeams, type MergeHandoffContext, type PrView,
} from '../../../src/localVerify/LocalVerifyService.js';
import { computePolicyHash } from '../../../src/localVerify/policy.js';
import type { LocalVerifyRecord } from '../../../src/localVerify/record.js';
import type { VerifyRunResult } from '../../../src/localVerify/orchestrator.js';
import type { IndependentMergeResult } from '../../../src/localVerify/stalePreviewProof.js';
import { wireLocalVerifySwitches } from '../../../src/localVerify/localVerifyWiring.js';

const REPO = 'JKHeadley/instar';
const sha = (c: string) => c.repeat(40);
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'stalePreviewStacked.test.ts' }); });

const M0 = sha('b'); // 370643e4: main when both runs start
const M1 = sha('e'); // de7b971c: the parent's squash landing
const BASE_HEAD = sha('1'); // 60f99126
const DEP_HEAD = sha('2'); // 195730dc
const BASE_TREE = sha('3'); // f651f1c3
const DEP_TREE = sha('4'); // ea62c407
const STALE_PREVIEW = sha('8'); // e85bac71

const lanes: LocalVerifyRecord['lanes'] = [
  { name: 'unit', gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 },
  { name: 'integration', gating: true, files: 1, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, seconds: 1 },
  { name: 'e2e', gating: true, files: 1, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, seconds: 1 },
];

function view(over: Partial<PrView> = {}): PrView {
  return { author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: sha('a'), baseRefName: 'main', baseRefOid: M0, ...over };
}
function record(over: Partial<LocalVerifyRecord> = {}): LocalVerifyRecord {
  return {
    repo: REPO, pr: 1, headSha: BASE_HEAD, baseSha: M0, baseRefName: 'main', mergeTree: BASE_TREE, lanes,
    nodeVersion: 'v24', machineId: 'm1', startedAt: '2026-12-12T18:30:00.000Z', finishedAt: '2026-12-12T19:00:00.000Z',
    outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
    verifierVersion: '1.0.0', policyHash: computePolicyHash(), ...over,
  };
}
const depGreen = (over: Partial<LocalVerifyRecord> = {}) => record({ pr: 2, headSha: DEP_HEAD, baseSha: BASE_HEAD, mergeTree: DEP_TREE, ...over });
const ok = (r: LocalVerifyRecord): VerifyRunResult => ({ kind: 'record', record: r, reasons: [], overlaps: [], keptWorktree: null });

interface Spawned { pid: number; resultPath: string; resolve: (x: { status: number | null; signal: string | null }) => void; input: Record<string, unknown> | null }

function setup(opts: { stateDir?: string; enabled?: boolean } = {}) {
  const stateDir = opts.stateDir ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvstale-')));
  if (!opts.stateDir) {
    dirs.push(stateDir);
    fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({ /* state-registry: local-verify-main-health */
      v: 1, machineId: 'm1', state: 'healthy', redHead: null, lastGreenHead: M0, reason: 'green', updatedAt: '2026-12-12T00:00:00.000Z',
    }));
  }
  const world = {
    main: M0,
    mainParents: [M0] as string[],
    views: { 1: view({ headRefOid: BASE_HEAD }), 2: view({ headRefOid: DEP_HEAD }) } as Record<number, PrView>,
    open: { 1: true, 2: true } as Record<number, boolean>,
    mergedBase: false,
    mainTree: BASE_TREE,
    previewFirstParent: M0 as string, // stale until changed
    previewTree: DEP_TREE,
    previewSecondParent: null as string | null,
    enabled: opts.enabled ?? true,
    independent: (): IndependentMergeResult => ({ ok: true, tree: DEP_TREE, mergeBase: M0, mainParents: [...world.mainParents], childHasBaseHead: true, usedAlternates: true, ms: 1200 }),
    duringIndependent: null as null | (() => void),
  };
  const spawned: Spawned[] = [];
  const alive = new Set<number>();
  const records: LocalVerifyRecord[] = [];
  let pid = 9000;
  let t = Date.parse('2026-12-12T19:04:22.000Z');
  const independentMergeTree = vi.fn(async (i: { mainSha: string; headSha: string; ancestorSha: string }) => {
    world.duringIndependent?.();
    return world.independent();
  });
  const seams: LocalVerifyServiceSeams = {
    prView: async (pr) => world.views[pr] ?? null,
    baseHead: async () => world.main,
    isPrOpen: async (pr) => world.open[pr] ?? true,
    spawnRun: (a) => {
      const p = ++pid;
      alive.add(p);
      let input: Record<string, unknown> | null = null;
      try { input = JSON.parse(fs.readFileSync(a.args[a.args.indexOf('--input') + 1], 'utf-8')); } catch { /* no input */ }
      let resolve!: Spawned['resolve'];
      const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { resolve = r; });
      spawned.push({ pid: p, resultPath: a.args[a.args.indexOf('--result') + 1], resolve, input });
      return { pid: p, exited };
    },
    isGroupAlive: (g) => alive.has(g),
    killGroup: (g) => { alive.delete(g); },
    readProcessArgs: async () => null,
    foreignSuiteHolders: () => [],
    suiteCapacity: () => 1,
    onRecord: (r) => { records.push(r); },
    mergedPr: async (pr, s, head) => world.mergedBase && pr === 1 && s === world.main && head === BASE_HEAD,
    commitInfo: async (s) => (s === world.main ? { subject: 'group: six verified changes (#4655)', parents: [...world.mainParents], tree: world.mainTree, files: [] }
      : s === BASE_HEAD ? { subject: 'base head', parents: [M0], tree: BASE_TREE, files: [] } : null),
    // The PR row's baseRefOid lags (M0); the preview's first parent is the stale part.
    prospectiveMergeTree: async (pr) => (pr === 2 ? {
      state: 'OPEN', baseRefName: 'main', baseSha: M0, headSha: world.views[2].headRefOid, mergeable: 'MERGEABLE',
      commitSha: world.previewFirstParent === world.main ? sha('f') : STALE_PREVIEW,
      parents: [world.previewFirstParent, world.previewSecondParent ?? world.views[2].headRefOid], tree: world.previewTree,
    } : null),
    independentMergeTree,
    now: () => t,
    setTimer: () => { /* not driven here */ },
  };
  const svc = new LocalVerifyService({
    repo: REPO, stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'm1', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' },
  }, seams);
  // The production switch wiring, over a live-config stand-in.
  const cfg: Record<string, unknown> = {};
  const liveConfig = { get: <T,>(key: string, fallback: T): T => (key === 'monitoring.localVerify.stalePreviewProof' ? (world.enabled ? true : fallback) as T : (key in cfg ? cfg[key] as T : fallback)) };
  wireLocalVerifySwitches(svc, liveConfig);
  const flush = () => new Promise((r) => setImmediate(r));
  const finish = async (i: number, result: VerifyRunResult) => {
    const s = spawned[i];
    fs.writeFileSync(s.resultPath, JSON.stringify(result));
    alive.delete(s.pid);
    s.resolve({ status: 0, signal: null });
    await flush();
  };
  const handoffs: Array<{ record: LocalVerifyRecord; ctx: MergeHandoffContext }> = [];
  const journal = () => (fs.existsSync(svc.journalPath) ? fs.readFileSync(svc.journalPath, 'utf-8') : '');
  const audit = () => {
    const p = path.join(stateDir, 'logs', 'local-verify.jsonl');
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf-8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>) : [];
  };
  const tickStacked = () => (svc as unknown as { tickStacked(): Promise<void> }).tickStacked();
  return { svc, stateDir, world, spawned, records, handoffs, journal, audit, finish, flush, tickStacked, independentMergeTree, seams,
    advance: (ms: number) => { t += ms; }, now: () => t };
}
type S = ReturnType<typeof setup>;

/**
 * The first coordinator read of a moved dependent head: records the clock at that read, which is the
 * time the reader passes to observeGithubHead. Each test advances the clock afterwards, so a later
 * observation that wrongly replaced the first would show a different time.
 */
function watchFirstRead(s: S, pr: number, head: string): () => number | null {
  const read = s.seams.prView;
  let at: number | null = null;
  s.seams.prView = async (n) => {
    const v = await read(n);
    if (n === pr && v?.headRefOid === head && at === null) at = s.now();
    return v;
  };
  return () => at;
}
const observationFile = (s: S, pr: number) => JSON.parse(fs.readFileSync(
  path.join(s.stateDir, 'state', 'local-verify', 'head-observations', encodeURIComponent(REPO), `${pr}.json`), 'utf-8')) as Record<string, number>;

const internals = (s: S) => s.svc as unknown as {
  stackProvisional: Map<string, { record: LocalVerifyRecord; prospectivePending: number }>;
  mergeHold: unknown;
  stalePreviewProofs: Map<string, unknown>;
  stackSignedEvidenceProblem: (...a: unknown[]) => string | null;
  prepareStackedMergeCandidate: (r: LocalVerifyRecord, hold: { pr: number; headSha: string; since: number }) => Promise<Record<string, unknown> | null>;
};

async function toProvisional(s: S): Promise<void> {
  expect(await s.svc.request(1)).toMatchObject({ ok: true, status: 'queued' });
  await waitFor(() => s.spawned.length === 1, 2000, 5);
  expect(await s.svc.requestStacked(2, 1)).toMatchObject({ ok: true, status: 'queued' });
  await s.finish(0, ok(record()));
  await waitFor(() => s.spawned.length === 2, 2000, 5);
  s.svc.setMergeHandoff(async (rec, ctx) => { s.handoffs.push({ record: rec, ctx }); return { acted: false, reason: 'handoff-not-eligible:held' }; });
  await s.finish(1, ok(depGreen()));
  await waitFor(() => s.audit().some((l) => l.event === 'stacked-start-provisional'), 2000, 5);
}

/** The parent landed: squash by default (one parent M0), or a merge landing [M0, BASE_HEAD]. */
function land(s: S, how: 'squash' | 'merge' = 'squash'): void {
  s.world.open[1] = false;
  s.world.mergedBase = true;
  s.world.main = M1;
  s.world.mainParents = how === 'squash' ? [M0] : [M0, BASE_HEAD];
}

const depRecords = (s: S) => s.records.filter((r) => r.pr === 2);
const depHandoffs = (s: S) => s.handoffs.filter((h) => h.record.pr === 2);
const events = (s: S, name: string) => s.audit().filter((l) => l.event === name);

describe('stale preview proof: promotion', () => {
  it.each(['squash', 'merge'] as const)('#4656 (%s landing): one independent calculation, one record, one hand-off pinned to live main', async (how) => {
    const s = setup();
    try {
      await toProvisional(s);
      land(s, how);
      await s.tickStacked();
      await waitFor(() => depHandoffs(s).length === 1, 2000, 5);
      expect(s.independentMergeTree).toHaveBeenCalledTimes(1);
      expect(s.independentMergeTree).toHaveBeenCalledWith({ mainSha: M1, headSha: DEP_HEAD, ancestorSha: BASE_HEAD });
      expect(depRecords(s)).toHaveLength(1);
      expect(s.journal().split('\n').filter((l) => l.includes(DEP_HEAD))).toHaveLength(1);
      expect(s.svc.getRecord(2, DEP_HEAD, 'main')).toMatchObject({ baseSha: BASE_HEAD, mergeTree: DEP_TREE });
      // The real pinned base for the exact-base merge guard is LIVE main, never the stale preview's parent.
      expect(depHandoffs(s)[0].ctx.stackedTreeProof).toMatchObject({ expectedBaseSha: M1, testedBaseSha: BASE_HEAD, testedTree: DEP_TREE, potentialMergeCommitSha: STALE_PREVIEW });
      expect(depHandoffs(s)[0].ctx.currentMainHead).toBe(M1);
      expect(s.spawned).toHaveLength(2); // the repeat run is saved
      // Stale and fresh evidence are recorded separately and bound to this decision.
      const proven = events(s, 'stacked-start-proven')[0] as { stalePreview: Record<string, Record<string, unknown>> };
      expect(proven.stalePreview.stale).toMatchObject({ previewCommitSha: STALE_PREVIEW, previewFirstParent: M0, previewTree: DEP_TREE, prBaseRefOid: M0 });
      expect(proven.stalePreview.fresh).toMatchObject({ liveMain: M1, computedTree: DEP_TREE, mergeBase: M0 });
      expect(proven).toMatchObject({ provisionalAgeMs: expect.any(Number), pendingReads: 0 });
      expect(events(s, 'merge-handoff-stacked-tree-accepted')[0]).toMatchObject({ currentBaseSha: M1, stalePreview: expect.any(Object) });
      expect(s.svc.stalePreviewInfo()).toMatchObject({ enabled: true, proven: 1, refused: 0, fallbacksAfterStale: 0 });
    } finally { s.svc.shutdown(); }
  });

  it('a fresh preview never runs the calculation (ordinary path unchanged)', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      land(s);
      s.world.previewFirstParent = M1;
      await s.tickStacked();
      await waitFor(() => depHandoffs(s).length === 1, 2000, 5);
      expect(s.independentMergeTree).not.toHaveBeenCalled();
      expect((events(s, 'stacked-start-proven')[0] as Record<string, unknown>).stalePreview).toBeUndefined();
    } finally { s.svc.shutdown(); }
  });

  it('duplicate ticks: one calculation, one record, one hand-off', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      land(s);
      await Promise.all([s.tickStacked(), s.tickStacked(), s.tickStacked()]);
      await waitFor(() => depHandoffs(s).length >= 1, 2000, 5);
      await s.tickStacked();
      await s.flush();
      expect(s.independentMergeTree).toHaveBeenCalledTimes(1);
      expect(depRecords(s)).toHaveLength(1);
      expect(depHandoffs(s)).toHaveLength(1);
    } finally { s.svc.shutdown(); }
  });
});

describe('stale preview proof: off and refused keep the bounded wait', () => {
  it('off (absent setting): waits, never calculates, and the tenth stale read falls back with the measured refusal', async () => {
    const s = setup({ enabled: false });
    try {
      await toProvisional(s);
      land(s);
      for (let i = 0; i < STACKED_START_LIMITS.prospectivePendingMax + 2 && s.spawned.length === 2; i++) await s.tickStacked();
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(s.independentMergeTree).not.toHaveBeenCalled();
      expect(events(s, 'stacked-start-fallback').some((l) => l.reason === 'prospective-merge-unavailable')).toBe(true);
      expect(events(s, 'stacked-start-stale-preview-fallback')[0]).toMatchObject({ pr: 2, lastRefusal: 'disabled', reads: STACKED_START_LIMITS.prospectivePendingMax });
      expect(events(s, 'stacked-start-stale-preview-refused').every((l) => l.reason === 'disabled')).toBe(true);
      expect(s.spawned[2].input).toMatchObject({ pr: 2, baseSha: M1 });
      expect(depRecords(s)).toHaveLength(0);
      expect(s.svc.stalePreviewInfo()).toMatchObject({ enabled: false, proven: 0, fallbacksAfterStale: 1 });
    } finally { s.svc.shutdown(); }
  });

  it.each([
    ['the preview second parent differs', (s: S) => { s.world.previewSecondParent = sha('9'); }],
    ['the preview tree differs from the tested tree', (s: S) => { s.world.previewTree = sha('9'); }],
    ['the stale first parent is not the pinned main', (s: S) => { s.world.previewFirstParent = sha('7'); }],
    ['an intervening commit (main first parent is not the pinned main)', (s: S) => { s.world.mainParents = [sha('7')]; }],
    ['a merge landing whose second parent is not the pinned head', (s: S) => { s.world.mainParents = [M0, sha('7')]; }],
  ])('refused without calculation when %s', async (_n, change) => {
    const s = setup();
    try {
      await toProvisional(s);
      land(s);
      change(s);
      await s.tickStacked();
      expect(s.independentMergeTree).not.toHaveBeenCalled();
      expect(depRecords(s)).toHaveLength(0);
      expect(depHandoffs(s)).toHaveLength(0);
    } finally { s.svc.shutdown(); }
  });

  it.each([
    ['objects unavailable', { ok: false, reason: 'objects-unavailable', ms: 3 } as IndependentMergeResult],
    ['a shallow history', { ok: false, reason: 'shallow-history', ms: 3 } as IndependentMergeResult],
    ['a timeout', { ok: false, reason: 'timeout', ms: 120_000 } as IndependentMergeResult],
    ['an ambiguous merge base', { ok: false, reason: 'merge-base-ambiguous', ms: 3 } as IndependentMergeResult],
  ])('%s gives no proof: pending, then the tenth read falls back', async (_n, result) => {
    const s = setup();
    try {
      await toProvisional(s);
      land(s);
      s.world.independent = () => result;
      await s.tickStacked();
      expect(events(s, 'stacked-start-pending').some((l) => l.reason === 'prospective-merge-not-ready')).toBe(true);
      for (let i = 0; i < STACKED_START_LIMITS.prospectivePendingMax + 2 && s.spawned.length === 2; i++) await s.tickStacked();
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(events(s, 'stacked-start-stale-preview-fallback')[0]).toMatchObject({ lastRefusal: `git-${(result as { reason: string }).reason}` });
      expect(depRecords(s)).toHaveLength(0);
    } finally { s.svc.shutdown(); }
  });

  it.each([
    ['Group 6s: the independent merge conflicts', { ok: false, reason: 'conflict', ms: 3 } as IndependentMergeResult, 'prospective-merge-conflict'],
    ['the independent tree differs', { ok: true, tree: sha('c'), mergeBase: M0, mainParents: [M0], childHasBaseHead: true, usedAlternates: true, ms: 3 } as IndependentMergeResult, 'prospective-tree-differs'],
    ['the dependent lacks the pinned base head', { ok: true, tree: DEP_TREE, mergeBase: M0, mainParents: [M0], childHasBaseHead: false, usedAlternates: true, ms: 3 } as IndependentMergeResult, 'prospective-tree-differs'],
  ])('%s: the existing failure path (an ordinary verify on live main)', async (_n, result, reason) => {
    const s = setup();
    try {
      await toProvisional(s);
      land(s);
      s.world.independent = () => result;
      await s.tickStacked();
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(events(s, 'stacked-start-fallback').some((l) => l.reason === reason)).toBe(true);
      expect(s.spawned[2].input).toMatchObject({ pr: 2, baseSha: M1 });
      expect(depRecords(s)).toHaveLength(0);
    } finally { s.svc.shutdown(); }
  });
});

describe('stale preview proof: every mutable pin is read again after the calculation', () => {
  it('main moved during the calculation: no promotion', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      land(s);
      s.world.duringIndependent = () => { s.world.main = sha('5'); };
      await s.tickStacked();
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(events(s, 'stacked-start-fallback').some((l) => l.reason === 'main-moved-during-proof')).toBe(true);
      expect(depRecords(s)).toHaveLength(0);
    } finally { s.svc.shutdown(); }
  });

  it('the dependent head moved during the calculation: no promotion', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      land(s);
      s.world.duringIndependent = () => { s.world.views[2] = view({ headRefOid: sha('6') }); };
      await s.tickStacked();
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(events(s, 'stacked-start-fallback').some((l) => l.reason === 'dependent-head-moved-or-unreadable')).toBe(true);
      expect(depRecords(s)).toHaveLength(0);
    } finally { s.svc.shutdown(); }
  });

  it('a dependent head first seen by the stack proof\'s re-read is observed there, still fails the proof and keeps that time at a later observation', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      land(s);
      const MOVED = sha('6');
      const firstRead = watchFirstRead(s, 2, MOVED);
      s.world.duringIndependent = () => { s.world.views[2] = view({ headRefOid: MOVED }); };
      await s.tickStacked();
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(events(s, 'stacked-start-fallback').some((l) => l.reason === 'dependent-head-moved-or-unreadable')).toBe(true);
      expect(depRecords(s)).toHaveLength(0);
      const readAt = firstRead();
      expect(readAt).not.toBeNull();
      expect(observationFile(s, 2)[MOVED]).toBe(readAt);
      // A later observation of the same head (request() records through the same call) keeps the first time.
      s.advance(60_000);
      expect(s.svc.observeGithubHead(2, MOVED)).toBe(readAt);
    } finally { s.svc.shutdown(); }
  });

  it('main health turned red during the calculation: no promotion', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      land(s);
      const health = (s.svc as unknown as { health: { isHealthy(): boolean } }).health;
      s.world.duringIndependent = () => { vi.spyOn(health, 'isHealthy').mockReturnValue(false); };
      await s.tickStacked();
      await s.flush();
      expect(depRecords(s)).toHaveLength(0);
      expect(depHandoffs(s)).toHaveLength(0);
    } finally { s.svc.shutdown(); }
  });

  it('the merge hold was lost during the calculation: no promotion', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      land(s);
      s.world.duringIndependent = () => { (s.svc as unknown as { mergeHold: unknown }).mergeHold = { pr: 99, headSha: sha('9'), since: 0 }; };
      await s.tickStacked();
      await s.flush();
      expect(depRecords(s)).toHaveLength(0);
      expect(depHandoffs(s)).toHaveLength(0);
    } finally { s.svc.shutdown(); }
  });

  it('peer trust revoked during the calculation (signed evidence refused): no promotion', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      land(s);
      const spy = vi.spyOn(internals(s), 'stackSignedEvidenceProblem');
      s.world.duringIndependent = () => { spy.mockReturnValue('signed-evidence-key-revoked'); };
      await s.tickStacked();
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(events(s, 'stacked-start-fallback').some((l) => l.reason === 'signed-evidence-key-revoked')).toBe(true);
      expect(depRecords(s)).toHaveLength(0);
    } finally { s.svc.shutdown(); }
  });

  it('the switch turned off during the calculation: no promotion, the bounded wait continues', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      land(s);
      s.world.duringIndependent = () => { s.world.enabled = false; };
      await s.tickStacked();
      expect(events(s, 'stacked-start-stale-preview-refused').some((l) => l.reason === 'disabled-during-proof')).toBe(true);
      expect(depRecords(s)).toHaveLength(0);
      expect(s.spawned).toHaveLength(2);
      expect(internals(s).stackProvisional.get(`2:${DEP_HEAD}`)!.prospectivePending).toBe(1);
    } finally { s.svc.shutdown(); }
  });
});

describe('stale preview proof: restart and re-offer', () => {
  it('a restart keeps the provisional green unindexed and proves it again from the durable pins', async () => {
    const s = setup();
    await toProvisional(s);
    s.svc.shutdown();
    const r = setup({ stateDir: s.stateDir });
    try {
      r.svc.setMergeHandoff(async (rec, ctx) => { r.handoffs.push({ record: rec, ctx }); return { acted: false, reason: 'handoff-not-eligible:held' }; });
      await r.svc.boot();
      await r.flush();
      expect(r.svc.getRecord(2, DEP_HEAD, 'main')).toBeNull();
      land(r);
      await r.tickStacked();
      await waitFor(() => depHandoffs(r).length === 1, 2000, 5);
      expect(r.independentMergeTree).toHaveBeenCalledTimes(1);
      expect(depHandoffs(r)[0].ctx.stackedTreeProof).toMatchObject({ expectedBaseSha: M1 });
      expect(r.spawned).toHaveLength(0);
    } finally { r.svc.shutdown(); }
  });

  it('a later offer re-proves the same stack evidence; without it (after a restart) the re-offer stays strict', async () => {
    const s = setup();
    let restarted: S | null = null;
    try {
      await toProvisional(s);
      land(s);
      await s.tickStacked();
      await waitFor(() => depHandoffs(s).length === 1, 2000, 5);
      expect(internals(s).stalePreviewProofs.has(`2:${DEP_HEAD}`)).toBe(true);
      const rec = s.svc.getRecord(2, DEP_HEAD, 'main')!;
      // The hand-off was declined; the re-offer goes through prepareStackedMergeCandidate.
      await waitFor(() => internals(s).mergeHold === null, 2000, 5);
      const hold = { pr: 2, headSha: DEP_HEAD, since: 0 };
      internals(s).mergeHold = hold;
      const again = await internals(s).prepareStackedMergeCandidate(rec, hold);
      expect(again).toMatchObject({ expectedBaseSha: M1, stalePreview: expect.objectContaining({ path: 'reoffer' }) });
      expect(s.independentMergeTree).toHaveBeenCalledTimes(2);
      // Main moved again (an intervening landing): the same stack evidence no longer holds; strict.
      s.world.main = sha('5'); s.world.mainParents = [M1];
      expect(await internals(s).prepareStackedMergeCandidate(rec, hold)).toBeNull();
      expect(s.independentMergeTree).toHaveBeenCalledTimes(2);
      internals(s).mergeHold = null;
      s.world.main = M1; s.world.mainParents = [M0];
      s.svc.shutdown();
      restarted = setup({ stateDir: s.stateDir });
      await restarted.svc.boot();
      restarted.world.main = M1; restarted.world.mergedBase = true; restarted.world.open[1] = false;
      const rec2 = restarted.svc.getRecord(2, DEP_HEAD, 'main') ?? rec;
      const hold2 = { pr: 2, headSha: DEP_HEAD, since: 0 };
      internals(restarted).mergeHold = hold2;
      expect(await internals(restarted).prepareStackedMergeCandidate(rec2, hold2)).toBeNull();
      expect(restarted.independentMergeTree).not.toHaveBeenCalled();
      internals(restarted).mergeHold = null;
    } finally { s.svc.shutdown(); restarted?.svc.shutdown(); }
  });

  it('a moved head first seen by the stale-preview re-offer read is observed there, gives no proof and keeps that time at a later observation', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      land(s);
      await s.tickStacked();
      await waitFor(() => depHandoffs(s).length === 1, 2000, 5);
      const rec = s.svc.getRecord(2, DEP_HEAD, 'main')!;
      await waitFor(() => internals(s).mergeHold === null, 2000, 5);
      const MOVED = sha('7');
      // The push lands during the calculation, after the preview was read with the tested head.
      s.world.duringIndependent = () => { s.world.views[2] = view({ headRefOid: MOVED }); };
      const firstRead = watchFirstRead(s, 2, MOVED);
      const hold = { pr: 2, headSha: DEP_HEAD, since: 0 };
      internals(s).mergeHold = hold;
      expect(await internals(s).prepareStackedMergeCandidate(rec, hold)).toBeNull();
      internals(s).mergeHold = null;
      expect(s.independentMergeTree).toHaveBeenCalledTimes(2);
      const readAt = firstRead();
      expect(readAt).not.toBeNull();
      expect(observationFile(s, 2)[MOVED]).toBe(readAt);
      s.advance(60_000);
      expect(s.svc.observeGithubHead(2, MOVED)).toBe(readAt);
    } finally { s.svc.shutdown(); }
  });

  it('an ordinary (never stacked) stale-base record is never given the exception', async () => {
    const s = setup();
    try {
      const plain = record({ pr: 2, headSha: DEP_HEAD, baseSha: M0, mergeTree: DEP_TREE });
      land(s);
      const hold = { pr: 2, headSha: DEP_HEAD, since: 0 };
      internals(s).mergeHold = hold;
      expect(await internals(s).prepareStackedMergeCandidate(plain, hold)).toBeNull();
      expect(s.independentMergeTree).not.toHaveBeenCalled();
      internals(s).mergeHold = null;
    } finally { s.svc.shutdown(); }
  });
});
