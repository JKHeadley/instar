// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-1 tests for the stacked start (POST /local-verify `stackOnPr`): a dependent PR verified
 * while its one base PR is still running on another lane. Its green is provisional: no journal
 * line, no index entry, no onRecord (status projection / merge watcher wake) and no merge offer
 * until a fresh read proves the base merged and both the current main tree and the prospective
 * dependent tree match. The dependent runs ON the pinned base head; its green never enters
 * complete() before proof and lives in its own durable store, which a restart re-proves (never
 * indexes). A fallback remains blocked until the parent landed or the child was independently rebuilt.
 * Real fs in a temp state dir; the child process, gh and the clock are fakes.
 */

import { waitFor } from '../../helpers/setup.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import {
  LocalVerifyService, STACKED_START_LIMITS, type LocalVerifyServiceSeams, type MergeHandoffContext, type PrView, type RequestResult,
} from '../../../src/localVerify/LocalVerifyService.js';
import { computePolicyHash } from '../../../src/localVerify/policy.js';
import { executionKey, recordKey, type LocalVerifyRecord } from '../../../src/localVerify/record.js';
import type { VerifyRunResult } from '../../../src/localVerify/orchestrator.js';
import { parseVerifyRequestBody, statusForResult } from '../../../src/localVerify/localVerifyRoutes.js';
import { projectLocal } from '../../../src/localVerify/statusProjection.js';
import type { CommitInfo } from '../../../src/localVerify/mainHealth.js';
import type { ReleaseProofResult } from '../../../src/localVerify/releaseLocalProof.js';

const REPO = 'JKHeadley/instar';
const sha = (c: string) => c.repeat(40);
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'stackedStart.test.ts' }); });

const M0 = sha('b'); // main when both runs start
const M1 = sha('e'); // main after the base PR's squash merge
const BASE_HEAD = sha('1');
const DEP_HEAD = sha('2');
const BASE_TREE = sha('3'); // the base PR's verified merge tree (= main's tree after it lands)
const DEP_TREE = sha('4'); // the dependent's tested union tree (main + base + dependent)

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
    nodeVersion: 'v24', machineId: 'm1', startedAt: '2026-10-21T10:00:00.000Z', finishedAt: '2026-10-21T10:40:00.000Z',
    outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
    verifierVersion: '1.0.0', policyHash: computePolicyHash(), ...over,
  };
}

const ok = (r: LocalVerifyRecord): VerifyRunResult => ({ kind: 'record', record: r, reasons: [], overlaps: [], keptWorktree: null });

interface Spawned { pid: number; args: string[]; resultPath: string; resolve: (x: { status: number | null; signal: string | null }) => void; input: Record<string, unknown> | null }

function setup(opts: { stateDir?: string } = {}) {
  const stateDir = opts.stateDir ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvstack-')));
  if (!opts.stateDir) {
    dirs.push(stateDir);
    fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({
      v: 1, machineId: 'm1', state: 'healthy', redHead: null, lastGreenHead: M0, reason: 'green', updatedAt: '2026-10-21T00:00:00.000Z',
    }));
  }
  const world = {
    main: M0,
    views: { 1: view({ headRefOid: BASE_HEAD }), 2: view({ headRefOid: DEP_HEAD }), 3: view({ headRefOid: sha('5') }) } as Record<number, PrView>,
    open: { 1: true, 2: true, 3: true } as Record<number, boolean>,
    mergedBase: false,
    mainTree: BASE_TREE,
    prospectiveTree: DEP_TREE,
    prospectiveReady: true,
    /** Extra commits (the release bridge): answered before the world.main fallback. */
    commits: {} as Record<string, CommitInfo>,
    /** The base PR's merge commit when it is not live main (a release followed it). */
    baseMergeCommit: null as string | null,
    releaseProof: null as null | ((i: { testedBase: string; mainSha: string; headSha: string; releases?: ReadonlyArray<{ sha: string; parent: string }> }) => Promise<ReleaseProofResult>),
  };
  const spawned: Spawned[] = [];
  const alive = new Set<number>();
  const records: LocalVerifyRecord[] = [];
  let pid = 7000;
  let t = Date.parse('2026-10-21T12:00:00.000Z');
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
      spawned.push({ pid: p, args: [a.command, ...a.args], resultPath: a.args[a.args.indexOf('--result') + 1], resolve, input });
      return { pid: p, exited };
    },
    isGroupAlive: (g) => alive.has(g),
    killGroup: (g) => { alive.delete(g); },
    readProcessArgs: async () => null,
    foreignSuiteHolders: () => [],
    suiteCapacity: () => 1,
    onRecord: (r) => { records.push(r); },
    mergedPr: async (pr, s, head) => world.mergedBase && pr === 1 && s === (world.baseMergeCommit ?? world.main) && head === BASE_HEAD,
    mergedPrOnMain: async (pr, main, head) => {
      if (!world.mergedBase || pr !== 1 || head !== BASE_HEAD || main !== world.main) return false;
      const landing = world.baseMergeCommit ?? world.main;
      // The release fixture has one commit above the landing. Unknown ancestry stays held.
      return main === landing || world.commits[main]?.parents[0] === landing;
    },
    commitInfo: async (s) => world.commits[s] ?? (s === world.main ? { subject: 'squash of PR 1', parents: [M0], tree: world.mainTree, files: [] } : null),
    releaseProof: (i) => (world.releaseProof ? world.releaseProof(i) : Promise.resolve({ ok: false, reason: 'merge-failed', ms: 0 } as ReleaseProofResult)),
    prospectiveMergeTree: async (pr) => (pr === 2 && world.prospectiveReady ? {
      state: 'OPEN', baseRefName: 'main', baseSha: world.main, headSha: world.views[2].headRefOid,
      mergeable: 'MERGEABLE', commitSha: sha('f'), parents: [world.main, world.views[2].headRefOid], tree: world.prospectiveTree,
    } : null),
    now: () => t,
    setTimer: () => { /* timers are not driven here */ },
  };
  const svc = new LocalVerifyService({
    repo: REPO, stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'm1', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' },
  }, seams);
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
  return { svc, stateDir, world, spawned, records, handoffs, journal, audit, finish, flush, tickStacked, advance: (ms: number) => { t += ms; } };
}

type S = ReturnType<typeof setup>;

const lvFile = (s: { stateDir: string }, name: string) => path.join(s.stateDir, 'state', 'local-verify', name);
const internals = (s: S) => s.svc as unknown as {
  execIndex: Map<string, LocalVerifyRecord>;
  stackProvisional: Map<string, { record: LocalVerifyRecord }>;
  seams: LocalVerifyServiceSeams;
};

/** Base PR 1 running here, dependent PR 2 stacked on it and run on the base head, base green, dependent green: provisional. */
async function toProvisional(s: S): Promise<void> {
  expect(await s.svc.request(1)).toMatchObject({ ok: true, status: 'queued' });
  await waitFor(() => s.spawned.length === 1, 2000, 5);
  expect(await s.svc.requestStacked(2, 1)).toMatchObject({ ok: true, status: 'queued' });
  await s.finish(0, ok(record()));
  await waitFor(() => s.spawned.length === 2, 2000, 5);
  // The pin reaches the ACTUAL child input: the merge base is the pinned base PR head, and the flags
  // and independent review are judged on the pinned main → dependent head (the exact union).
  expect(s.spawned[1].input).toMatchObject({ pr: 2, headSha: DEP_HEAD, baseSha: BASE_HEAD, stackReviewBaseSha: M0 });
  // The watcher is wired now, so a merge offer for the dependent would be seen.
  s.svc.setMergeHandoff(async (rec, ctx) => { s.handoffs.push({ record: rec, ctx }); return { acted: false, reason: 'handoff-not-eligible:held' }; });
  await s.finish(1, ok(depGreen()));
  await waitFor(() => s.audit().some((l) => l.event === 'stacked-start-provisional'), 2000, 5);
}

/** The dependent's green as its stacked child reports it: run on the pinned base PR head. */
function depGreen(over: Partial<LocalVerifyRecord> = {}): LocalVerifyRecord {
  return record({ pr: 2, headSha: DEP_HEAD, baseSha: BASE_HEAD, mergeTree: DEP_TREE, ...over });
}

const queued = (s: S) => (s.svc as unknown as { queue: Array<{ pr: number; baseSha: string; stack?: unknown }> }).queue;

/** The base PR squash-merged: main moved to its merge commit, whose tree is the base's verified tree. */
function mergeBase(s: S): void {
  s.world.open[1] = false;
  s.world.mergedBase = true;
  s.world.main = M1;
}

const depRecords = (s: S) => s.records.filter((r) => r.pr === 2);
const depJournalLines = (s: { journal(): string }) => s.journal().split('\n').filter((l) => l.includes(DEP_HEAD));
/** Every ordinary reader of a dependent green: index, execution cache, status listener, journal, merge offer. */
function hidden(s: S): void {
  expect(s.svc.getRecord(2, DEP_HEAD, 'main')).toBeNull();
  expect([...internals(s).execIndex.values()].some((r) => r.headSha === DEP_HEAD)).toBe(false);
  expect(depRecords(s)).toHaveLength(0);
  expect(depJournalLines(s)).toHaveLength(0);
  expect(s.handoffs.filter((h) => h.record.pr === 2)).toHaveLength(0);
}

async function heldFallback(s: S, reason: string): Promise<void> {
  await waitFor(() => s.audit().some(l => l.event === 'stacked-start-fallback-requested'
    && l.pr === 2 && l.result === 'stack-dependency-held'), 2000, 5);
  expect(s.audit()).toContainEqual(expect.objectContaining({ event: 'stacked-start-fallback', pr: 2, reason }));
  expect(s.svc.stackedFallbacksOwed()).toContainEqual(expect.objectContaining({ pr: 2, reason }));
  expect(s.svc.stackedInfo()).toEqual([]);
  expect(queued(s).some(e => e.pr === 2)).toBe(false);
  hidden(s);
}

describe('stacked start: admission', () => {
  it('parses one optional stackOnPr and refuses lists, extra keys and a self stack', () => {
    expect(parseVerifyRequestBody({ pr: 7 })).toEqual({ pr: 7 });
    expect(parseVerifyRequestBody({ pr: 7, stackOnPr: 6 })).toEqual({ pr: 7, stackOnPr: 6 });
    for (const b of [{ pr: 7, stackOnPr: 7 }, { pr: 7, stackOnPr: [6] }, { pr: 7, stackOnPr: '6' }, { pr: 7, stackOnPr: 0 },
      { pr: 7, stackOnPr: 6, extra: 1 }, { stackOnPr: 6 }, { pr: 7, stackOnPrs: [6, 5] }]) {
      expect(parseVerifyRequestBody(b)).toBeNull();
    }
    expect(statusForResult({ ok: true, status: 'stacked-pending' })).toBe(202);
    for (const code of ['stack-nested', 'stack-base-not-active', 'stack-base-moved', 'stack-dependent-active', 'stack-base-behind-main'] as const) {
      expect(statusForResult({ ok: false, code })).toBe(409);
    }
    expect(statusForResult({ ok: false, code: 'stack-invalid' })).toBe(400);
  });

  it('refuses a base that is not running on any lane', async () => {
    const s = setup();
    try {
      expect(await s.svc.requestStacked(2, 1)).toEqual({ ok: false, code: 'stack-base-not-active' });
      expect(s.spawned).toHaveLength(0);
      expect(fs.existsSync(lvFile(s, 'stacked-intents.json'))).toBe(false);
    } finally { s.svc.shutdown(); }
  });

  it('refuses a base whose head moved after its run started (immutable base head)', async () => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      s.world.views[1] = view({ headRefOid: sha('9') });
      expect(await s.svc.requestStacked(2, 1)).toEqual({ ok: false, code: 'stack-base-moved' });
    } finally { s.svc.shutdown(); }
  });

  it('refuses a base head that does not contain live main', async () => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      const asked: Array<[string, string]> = [];
      internals(s).seams.isAncestor = async (a, d) => { asked.push([a, d]); return false; };
      expect(await s.svc.requestStacked(2, 1)).toEqual({ ok: false, code: 'stack-base-behind-main' });
      expect(asked).toEqual([[M0, BASE_HEAD]]); // live main (baseHead), never the PR view's baseRefOid
      expect(s.svc.snapshot().queue.some((e) => e.pr === 2)).toBe(false);
    } finally { s.svc.shutdown(); }
  });

  it('refuses nested stacks in both directions and a second base for the same dependent', async () => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      expect(await s.svc.requestStacked(2, 1)).toMatchObject({ ok: true });
      expect(await s.svc.requestStacked(3, 2)).toEqual({ ok: false, code: 'stack-nested' }); // base is itself stacked
      expect(await s.svc.requestStacked(1, 3)).toEqual({ ok: false, code: 'stack-nested' }); // something stacks on the dependent
      expect(await s.svc.requestStacked(2, 3)).toEqual({ ok: false, code: 'stack-invalid' }); // exactly one base
      expect(await s.svc.requestStacked(2, 1)).toMatchObject({ ok: true, status: 'already-queued' }); // the same pair: no second entry
      expect(s.svc.snapshot().queue.filter((e) => e.pr === 2)).toHaveLength(1);
    } finally { s.svc.shutdown(); }
  });

  it('refuses to bind a stack to an ordinary dependent entry that is already queued, and never reuses a cached result', async () => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      expect(await s.svc.request(2)).toMatchObject({ ok: true, status: 'queued' });
      expect(await s.svc.requestStacked(2, 1)).toEqual({ ok: false, code: 'stack-dependent-active' });
      expect(s.svc.stackedInfo()).toEqual([]);
      expect(s.svc.snapshot().queue.find((e) => e.pr === 2)).toMatchObject({ baseSha: M0 });
    } finally { s.svc.shutdown(); }
  });

  it('keeps the changed parent pin after the stack ends', async () => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      expect(await s.svc.requestStacked(2, 1)).toMatchObject({ ok: true, status: 'queued' });
      s.world.views[1] = view({ headRefOid: sha('7') }); // the base was pushed while the dependent waited
      await s.finish(0, ok(record()));
      await heldFallback(s, 'base-head-moved-or-unreadable');
      expect(s.spawned).toHaveLength(1);
    } finally { s.svc.shutdown(); }
  });
});

describe('stacked start: the binding belongs to its own entry and attempt', () => {
  it('never attaches to an ordinary dependent entry that is already queued, and leaves it ordinary', async () => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      expect(await s.svc.request(2)).toMatchObject({ ok: true, status: 'queued' }); // ordinary, waiting behind PR 1
      expect(await s.svc.requestStacked(2, 1)).toEqual({ ok: false, code: 'stack-dependent-active' });
      expect(statusForResult({ ok: false, code: 'stack-dependent-active' })).toBe(409);
      expect(s.svc.stackedInfo()).toEqual([]);
      expect(queued(s).find((e) => e.pr === 2)).toMatchObject({ baseSha: M0 });
      expect(queued(s).find((e) => e.pr === 2)?.stack).toBeUndefined();
      await s.finish(0, ok(record()));
      await waitFor(() => s.spawned.length === 2, 2000, 5);
      expect(s.spawned[1].input).toMatchObject({ pr: 2, baseSha: M0 });
      expect(s.spawned[1].input).not.toHaveProperty('stackReviewBaseSha');
    } finally { s.svc.shutdown(); }
  });

  it('never reuses an ordinary record or cached result: a stacked request runs fresh on the pinned base', async () => {
    const s = setup();
    try {
      await s.svc.request(2);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      await s.finish(0, ok(record({ pr: 2, headSha: DEP_HEAD, mergeTree: DEP_TREE }))); // an ordinary green on M0
      await waitFor(() => depRecords(s).length === 1, 2000, 5);
      expect(await s.svc.request(2)).toMatchObject({ ok: true, status: 'recorded' });
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 2, 2000, 5);
      expect(await s.svc.requestStacked(2, 1)).toMatchObject({ ok: true, status: 'queued' });
      await s.finish(1, ok(record()));
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(s.spawned[2].input).toMatchObject({ pr: 2, headSha: DEP_HEAD, baseSha: BASE_HEAD, stackReviewBaseSha: M0 });
      expect(s.audit().some((l) => l.event === 'derived-at-start' && l.pr === 2)).toBe(false);
    } finally { s.svc.shutdown(); }
  });

  it('a main move alone never proves the parent landed', async () => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      expect(await s.svc.requestStacked(2, 1)).toMatchObject({ ok: true, status: 'queued' });
      expect(queued(s).find((e) => e.pr === 2)).toMatchObject({ baseSha: BASE_HEAD, stack: { basePr: 1, baseHeadSha: BASE_HEAD, observedMainSha: M0 } });
      const M2 = sha('d');
      s.world.main = M2; // another change landed before the dependent's start
      await s.finish(0, ok(record()));
      await heldFallback(s, 'main-moved');
      expect(s.spawned).toHaveLength(1);
    } finally { s.svc.shutdown(); }
  });

  it('a parent push keeps the original child blocked', async () => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      await s.svc.requestStacked(2, 1);
      s.world.views[1] = view({ headRefOid: sha('9') });
      await s.finish(0, ok(record()));
      await heldFallback(s, 'base-head-moved-or-unreadable');
      expect(s.spawned).toHaveLength(1);
    } finally { s.svc.shutdown(); }
  });
});

describe('stacked start: provisional green stays out of complete() and every normal reader', () => {
  it('writes no journal line, index entry, execution cache entry, status or merge offer before proof, and is not reused', async () => {
    const s = setup();
    try {
      const completeSpy = vi.spyOn(s.svc as unknown as { complete: (...a: unknown[]) => unknown }, 'complete');
      await toProvisional(s);
      // complete() was never called with any dependent record: the green went to its own store.
      expect(completeSpy.mock.calls.filter((c) => (c[0] as LocalVerifyRecord).pr === 2)).toHaveLength(0);
      expect(s.records.map((r) => r.pr)).toEqual([1]); // the base's own record only
      hidden(s);
      // The durable provisional store holds it, in its own file.
      const store = JSON.parse(fs.readFileSync(lvFile(s, 'stacked-provisional.json'), 'utf-8')) as { items: Array<{ key: string; record: LocalVerifyRecord }> };
      expect(store.items).toEqual([expect.objectContaining({ key: `2:${DEP_HEAD}`, record: expect.objectContaining({ pr: 2, baseSha: BASE_HEAD, mergeTree: DEP_TREE }) })]);
      // No normal result reuse: neither a watcher nor an explicit request gets a `recorded` answer, and nothing re-runs.
      expect(await s.svc.request(2, { explicit: false })).toEqual({ ok: true, status: 'stacked-pending' });
      expect(await s.svc.request(2)).toEqual({ ok: true, status: 'stacked-pending' });
      expect(await s.svc.requestStacked(2, 1)).toEqual({ ok: true, status: 'stacked-pending' });
      // A chain through a finished-but-unpromoted dependent is refused too.
      expect(await s.svc.requestStacked(3, 2)).toEqual({ ok: false, code: 'stack-nested' });
      expect(s.spawned).toHaveLength(2);
      // A journal replay (the index rebuild) cannot find it either, nor can the stranded-green
      // rescan that re-offers indexed greens to the merge watcher.
      await s.svc.rebuildIndex();
      const rescan = s.svc as unknown as { restoreStranded(): void; reofferStranded(): void };
      rescan.restoreStranded();
      rescan.reofferStranded();
      hidden(s);
      // While the base is still open the proof waits; still nothing is published.
      await s.tickStacked();
      hidden(s);
      expect(s.audit().some((l) => l.event === 'stacked-start-pending' && l.reason === 'base-not-merged')).toBe(true);
    } finally { s.svc.shutdown(); }
  });

  const redLanes = [{ ...lanes[0], passed: 2, failed: 1 }, lanes[1], lanes[2]];
  it.each([
    { name: 'a red', result: (): VerifyRunResult => ok(depGreen({ outcome: 'failure', lanes: redLanes })), reason: 'stacked-run-failure' },
    { name: 'an error record', result: (): VerifyRunResult => ok(depGreen({ outcome: 'error', errorStep: 'install' })), reason: 'stacked-run-error' },
    { name: 'a crash', result: (): VerifyRunResult => ({ kind: 'crash', detail: 'boom' }) as unknown as VerifyRunResult, reason: 'stacked-run-no-record' },
  ])('$name stacked run publishes no ordinary verdict: it is discarded and the dependent gets an ordinary run', async ({ result, reason }) => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      await s.svc.requestStacked(2, 1);
      await s.finish(0, ok(record()));
      await waitFor(() => s.spawned.length === 2, 2000, 5);
      mergeBase(s);
      await s.finish(1, result());
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(s.audit().some((l) => l.event === 'stacked-start-discarded' && l.reason === reason)).toBe(true);
      expect(depRecords(s)).toHaveLength(0); // no status (red or error) from the stacked run
      expect(depJournalLines(s)).toHaveLength(0);
      expect(s.svc.stackedInfo()).toEqual([]);
      // The ordinary verify: current main, no pin, no union classification.
      expect(s.spawned[2].input).toMatchObject({ pr: 2, headSha: DEP_HEAD, baseSha: M1 });
      expect(s.spawned[2].input).not.toHaveProperty('stackReviewBaseSha');
      const red = record({ pr: 2, headSha: DEP_HEAD, baseSha: M1, mergeTree: DEP_TREE, outcome: 'failure', lanes: redLanes });
      await s.finish(2, ok(red));
      await waitFor(() => depRecords(s).length === 1, 2000, 5);
      expect(depRecords(s)[0]).toMatchObject({ outcome: 'failure', baseSha: M1 }); // the ordinary verdict
    } finally { s.svc.shutdown(); }
  });

  it('rejects a completion whose actual base is not the pinned base head (no record, ordinary run)', async () => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      await s.svc.requestStacked(2, 1);
      await s.finish(0, ok(record()));
      await waitFor(() => s.spawned.length === 2, 2000, 5);
      mergeBase(s);
      await s.finish(1, ok(depGreen({ baseSha: M0 }))); // a green, but not on the pinned base
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(s.audit().some((l) => l.event === 'stacked-start-discarded' && l.reason === 'actual-base-mismatch')).toBe(true);
      expect(s.audit().some((l) => l.event === 'stacked-start-provisional')).toBe(false);
      expect(depRecords(s)).toHaveLength(0);
      expect(s.spawned[2].input).toMatchObject({ pr: 2, baseSha: M1 });
    } finally { s.svc.shutdown(); }
  });
});

describe('stacked start: exact proof promotes; any failed proof falls back', () => {
  it('promotes only after the base merged at live main and both trees match, through complete() with the exact provisional record', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      const held = internals(s).stackProvisional.get(`2:${DEP_HEAD}`)!.record;
      const completeSpy = vi.spyOn(s.svc as unknown as { complete: (...a: unknown[]) => unknown }, 'complete');
      mergeBase(s);
      await s.tickStacked();
      await waitFor(() => s.handoffs.some((h) => h.record.pr === 2), 2000, 5);
      const depCalls = completeSpy.mock.calls.filter((c) => (c[0] as LocalVerifyRecord).pr === 2);
      expect(depCalls).toHaveLength(1);
      expect(depCalls[0][0]).toBe(held); // the identical object, never a copy
      expect(depRecords(s)).toHaveLength(1);
      expect(depJournalLines(s)).toHaveLength(1);
      expect(s.svc.getRecord(2, DEP_HEAD, 'main')).toMatchObject({ baseSha: BASE_HEAD, outcome: 'success' });
      expect(internals(s).execIndex.has(executionKey(DEP_HEAD, BASE_HEAD))).toBe(true);
      const h = s.handoffs.find((x) => x.record.pr === 2)!;
      expect(h.ctx.stackedTreeProof).toMatchObject({ expectedBaseSha: M1, testedBaseSha: BASE_HEAD, testedTree: DEP_TREE, prospectiveTree: DEP_TREE });
      expect(s.spawned).toHaveLength(2); // no second full run
      expect(s.audit().some((l) => l.event === 'stacked-start-proven')).toBe(true);
      expect(s.svc.stackedInfo()).toEqual([]);
      expect((JSON.parse(fs.readFileSync(lvFile(s, 'stacked-provisional.json'), 'utf-8')) as { items: unknown[] }).items).toEqual([]);
    } finally { s.svc.shutdown(); }
  });

  it.each([
    { name: 'the prospective dependent tree differs', change: (s: S) => { s.world.prospectiveTree = sha('c'); }, reason: 'prospective-tree-differs' },
    { name: 'the current main tree is not the base verified tree', change: (s: S) => { s.world.mainTree = sha('c'); }, reason: 'main-tree-differs' },
    { name: 'the base merge is not confirmed at live main', change: (s: S) => { s.world.mergedBase = false; }, reason: 'base-merge-not-confirmed-at-main' },
    { name: 'the dependent head moved', change: (s: S) => { s.world.views[2] = view({ headRefOid: sha('6') }); }, reason: 'dependent-head-moved-or-unreadable' },
    { name: 'the base head moved', change: (s: S) => { s.world.views[1] = view({ headRefOid: sha('7') }); }, reason: 'base-head-moved-or-unreadable' },
  ])('falls back to an ordinary verify when $name', async ({ change, reason }) => {
    const s = setup();
    try {
      await toProvisional(s);
      mergeBase(s);
      change(s);
      await s.tickStacked();
      if (!s.world.mergedBase) {
        await heldFallback(s, reason);
        expect(s.spawned).toHaveLength(2);
        return;
      }
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(s.audit().some((l) => l.event === 'stacked-start-fallback' && l.reason === reason)).toBe(true);
      expect(s.spawned[2].input).toMatchObject({ pr: 2, baseSha: M1 }); // an ordinary run on current main
      expect(depRecords(s)).toHaveLength(0); // the provisional green never published a status
      expect(s.handoffs.filter((x) => x.record.pr === 2)).toHaveLength(0);
      expect(s.svc.stackedInfo()).toEqual([]);
    } finally { s.svc.shutdown(); }
  });

  it('a flagged union still needs its independent review after promotion: tree equality never stands in for it', async () => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      await s.svc.requestStacked(2, 1);
      await s.finish(0, ok(record()));
      await waitFor(() => s.spawned.length === 2, 2000, 5);
      s.svc.setMergeHandoff(async (rec, ctx) => { s.handoffs.push({ record: rec, ctx }); return { acted: false, reason: 'handoff-not-eligible:held' }; });
      // The child classified main→dependent head (the union) and found a protected path with no covering review.
      await s.finish(1, ok(depGreen({ protectedPath: true })));
      await waitFor(() => s.audit().some((l) => l.event === 'stacked-start-provisional'), 2000, 5);
      mergeBase(s);
      await s.tickStacked();
      await waitFor(() => depRecords(s).length === 1, 2000, 5);
      const promoted = depRecords(s)[0];
      expect(promoted.protectedPath).toBe(true);
      expect(promoted.independentReview).toBeUndefined();
      // The existing gate still holds it: the status projection says it awaits the independent review.
      expect(projectLocal({ repo: REPO, record: promoted, verifying: false, mainHealth: { state: 'healthy', mainHeadSha: M1 },
        pr: { number: 2, headSha: DEP_HEAD, baseRefName: 'main', eligible: true, floor: 'local' } } as Parameters<typeof projectLocal>[0]))
        .toMatchObject({ state: 'pending', reason: 'awaiting-independent-review' });
    } finally { s.svc.shutdown(); }
  });

  it('a failed parent prevents ordinary and stacked child starts', async () => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      await s.svc.requestStacked(2, 1);
      await s.finish(0, ok(record({ outcome: 'failure', lanes: [{ ...lanes[0], passed: 2, failed: 1 }, lanes[1], lanes[2]] })));
      await heldFallback(s, 'base-not-green');
      expect(s.spawned).toHaveLength(1);
    } finally { s.svc.shutdown(); }
  });

  it('a red parent while a provisional result is held prevents fallback', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      const index = (s.svc as unknown as { index: Map<string, LocalVerifyRecord> }).index;
      index.set(recordKey(REPO, 1, BASE_HEAD, 'main'), record({ outcome: 'failure', lanes: [{ ...lanes[0], passed: 2, failed: 1 }, lanes[1], lanes[2]] }));
      await s.tickStacked();
      await heldFallback(s, 'base-red');
      expect(s.spawned).toHaveLength(2);
    } finally { s.svc.shutdown(); }
  });

  it('never promotes a stale preview (first parent is old main, equal trees); promotes on the next one whose actual first parent is live main, though the PR row base still lags', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      mergeBase(s);
      let fresh = false;
      // #4605: GitHub kept the preview on the old main for several reads, with the same tree. The PR row's
      // baseRefOid lags too (M0), so only the preview's actual first parent against the live main read counts.
      internals(s).seams.prospectiveMergeTree = async (pr) => (pr !== 2 ? null : {
        state: 'OPEN', baseRefName: 'main', baseSha: M0, headSha: DEP_HEAD, mergeable: 'MERGEABLE',
        commitSha: fresh ? sha('f') : sha('8'), parents: [fresh ? M1 : M0, DEP_HEAD], tree: DEP_TREE,
      });
      for (let i = 0; i < 3; i++) await s.tickStacked();
      expect(s.audit().some((l) => l.event === 'stacked-start-pending' && l.reason === 'prospective-merge-not-ready')).toBe(true);
      expect(s.audit().some((l) => l.event === 'stacked-start-preview-stale' && l.previewFirstParent === M0 && l.liveMain === M1)).toBe(true);
      expect(s.audit().some((l) => l.event === 'stacked-start-proven')).toBe(false);
      hidden(s);
      fresh = true;
      await s.tickStacked();
      await waitFor(() => s.handoffs.some((h) => h.record.pr === 2), 2000, 5);
      expect(s.handoffs.find((h) => h.record.pr === 2)!.ctx.stackedTreeProof)
        .toMatchObject({ expectedBaseSha: M1, testedBaseSha: BASE_HEAD, potentialMergeCommitSha: sha('f') });
      expect(depRecords(s)).toHaveLength(1);
      expect(s.spawned).toHaveLength(2); // no second full run
    } finally { s.svc.shutdown(); }
  });

  it('waits a bounded number of ticks for GitHub to compute the prospective merge, then falls back', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      mergeBase(s);
      s.world.prospectiveReady = false;
      await s.tickStacked();
      expect(s.audit().some((l) => l.event === 'stacked-start-pending' && l.reason === 'prospective-merge-not-ready')).toBe(true);
      expect(s.spawned).toHaveLength(2);
      for (let i = 0; i < 12 && s.spawned.length === 2; i++) await s.tickStacked();
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(s.audit().some((l) => l.event === 'stacked-start-fallback' && l.reason === 'prospective-merge-unavailable')).toBe(true);
      expect(depRecords(s)).toHaveLength(0);
    } finally { s.svc.shutdown(); }
  });
});

describe('stacked start: the release bridge (a certified release after the base landed, Chief 884b32ec)', () => {
  const R = sha('9'); // the release on top of the base's landing M1
  const RELEASE_TREE = sha('a');
  const DELTA = 'd'.repeat(64);
  const PREDICTED = sha('8'); // the dependent's merge on the release (tested union plus the release change)
  const withRelease = (s: S, proof: Partial<Extract<ReleaseProofResult, { ok: true }>> | null = {}) => {
    mergeBase(s); // main M1, tree BASE_TREE, the base merged there
    s.world.commits[M1] = { subject: 'squash of PR 1', parents: [M0], tree: BASE_TREE, files: [] };
    s.world.commits[R] = { subject: 'chore: release v1.3.9 [skip ci]', parents: [M1], tree: RELEASE_TREE, releaseDelta: DELTA,
      files: [{ filename: 'package.json', patch: '@@ -1,4 +1,4 @@\n {\n   "name": "instar",\n-  "version": "1.3.8",\n+  "version": "1.3.9",' },
        { filename: 'package-lock.json' }, { filename: 'upgrades/1.3.9.md' }] };
    s.world.main = R;
    s.world.mainTree = RELEASE_TREE;
    s.world.mergedBase = true;
    s.world.baseMergeCommit = M1; // GitHub's merge_commit_sha: the landing, not the release on top
    s.world.prospectiveTree = PREDICTED;
    const calls: unknown[] = [];
    s.world.releaseProof = async (i) => {
      calls.push(i);
      return proof === null ? { ok: false, reason: 'delta-unavailable', ms: 1 }
        : { ok: true, testedTree: DEP_TREE, prospectiveTree: PREDICTED, delta: DELTA, usedAlternates: false, fetched: false, ms: 1, ...proof } as ReleaseProofResult;
    };
    return calls;
  };

  it('finds only a certified single-parent path back to the tested landing', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      withRelease(s);
      const path = () => s.svc['stackReleasePath'](BASE_TREE, R);
      expect(await path()).toEqual({ landing: M1, releases: [{ sha: R, parent: M1, delta: DELTA }] });
      const release = s.world.commits[R]!;
      s.world.commits[R] = { ...release, parents: [M1, M0] };
      expect(await path()).toBeNull();
      s.world.commits[R] = { ...release, subject: 'ordinary change' };
      expect(await path()).toBeNull();
    } finally { s.svc.shutdown(); }
  });

  it('promotes across one certified release when the local proof gives exactly the release delta and GitHub agrees', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      const calls = withRelease(s);
      await s.tickStacked();
      await waitFor(() => s.handoffs.some((h) => h.record.pr === 2), 2000, 5);
      expect(calls).toEqual([{ testedBase: M1, mainSha: R, headSha: DEP_HEAD }]);
      const h = s.handoffs.find((x) => x.record.pr === 2)!;
      expect(h.ctx.stackedTreeProof).toMatchObject({ expectedBaseSha: R, testedTree: DEP_TREE, prospectiveTree: PREDICTED });
      expect(s.audit().some((l) => l.event === 'stacked-start-release-bridge' && l.credit === true && l.landing === M1)).toBe(true);
      expect(s.spawned).toHaveLength(2); // no second full run
    } finally { s.svc.shutdown(); }
  });

  it.each([
    { name: 'the local proof refuses', proof: null, change: (_s: S) => {}, reason: 'base-merge-not-confirmed-at-main' },
    { name: 'the release delta is not the certified one', proof: { delta: 'e'.repeat(64) }, change: (_s: S) => {}, reason: 'base-merge-not-confirmed-at-main' },
    { name: 'GitHub\'s preview tree is not the local prediction', proof: {}, change: (s: S) => { s.world.prospectiveTree = sha('c'); }, reason: 'prospective-tree-differs' },
    { name: 'an ordinary commit, not a release, sits on the landing', proof: {}, change: (s: S) => { s.world.commits[R] = { ...s.world.commits[R], subject: 'fix: something' }; }, reason: 'base-merge-not-confirmed-at-main' },
    { name: 'the commit under the release is not the base\'s verified tree', proof: {}, change: (s: S) => { s.world.commits[M1] = { ...s.world.commits[M1], tree: sha('c') }; }, reason: 'base-merge-not-confirmed-at-main' },
    { name: 'the base\'s merge commit is not the commit under the release', proof: {}, change: (s: S) => { s.world.baseMergeCommit = sha('7'); }, held: true, reason: 'base-merge-not-confirmed-at-main' },
  ])('rejects release promotion when $name', async ({ proof, change, reason, held = false }) => {
    const s = setup();
    try {
      await toProvisional(s);
      withRelease(s, proof);
      change(s);
      await s.tickStacked();
      if (held) {
        await heldFallback(s, reason);
        expect(s.spawned).toHaveLength(2);
        expect(s.handoffs.filter((x) => x.record.pr === 2)).toHaveLength(0);
        return;
      }
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(s.audit().some((l) => l.event === 'stacked-start-fallback' && l.reason === reason)).toBe(true);
      expect(s.handoffs.filter((x) => x.record.pr === 2)).toHaveLength(0);
    } finally { s.svc.shutdown(); }
  });
});

describe('stacked start: restart', () => {
  it('the durable provisional green survives a restart unindexed and is re-proved (no re-run), never indexed first', async () => {
    const s = setup();
    await toProvisional(s);
    s.svc.shutdown();
    const intents = JSON.parse(fs.readFileSync(lvFile(s, 'stacked-intents.json'), 'utf-8')) as { intents: Array<Record<string, unknown>> };
    expect(intents.intents).toEqual([expect.objectContaining({ pr: 2, basePr: 1, headSha: DEP_HEAD, baseHeadSha: BASE_HEAD, observedMainSha: M0 })]);
    const r = setup({ stateDir: s.stateDir });
    try {
      r.svc.setMergeHandoff(async (rec, ctx) => { r.handoffs.push({ record: rec, ctx }); return { acted: false, reason: 'handoff-not-eligible:held' }; });
      await r.svc.boot();
      await r.flush();
      hidden(r);
      expect(r.svc.stackedInfo()).toEqual([expect.objectContaining({ pr: 2, basePr: 1, provisional: true })]);
      expect(r.audit().some((l) => l.event === 'stacked-start-provisional-restored')).toBe(true);
      expect(r.audit().some((l) => l.event === 'stacked-start-fallback')).toBe(false);
      expect(await r.svc.request(2)).toEqual({ ok: true, status: 'stacked-pending' });
      expect(r.spawned).toHaveLength(0);
      await r.tickStacked(); // base still open: waits, still hidden
      hidden(r);
      mergeBase(r);
      await r.tickStacked();
      await waitFor(() => r.svc.getRecord(2, DEP_HEAD, 'main') !== null, 2000, 5);
      expect(r.svc.getRecord(2, DEP_HEAD, 'main')).toMatchObject({ baseSha: BASE_HEAD, mergeTree: DEP_TREE });
      expect(r.records.filter((x) => x.pr === 2)).toHaveLength(1);
      expect(r.spawned).toHaveLength(0); // the valid proof was not re-run
    } finally { r.svc.shutdown(); }
  });

  it('a restart after the base merged but before promotion promotes on the retained base green (rebuildIndex leaves the merged base out), no re-run', async () => {
    const s = setup();
    await toProvisional(s);
    // The base's exact green was copied onto the open stack when it was recorded, before any merge.
    const saved = JSON.parse(fs.readFileSync(lvFile(s, 'stacked-intents.json'), 'utf-8')) as { intents: Array<Record<string, unknown>> };
    expect(saved.intents[0]).toMatchObject({ basePr: 1, baseHeadSha: BASE_HEAD, baseGreen: { testedBaseSha: M0, mergeTree: BASE_TREE, verifierVersion: '1.0.0' } });
    expect(s.audit().some((l) => l.event === 'stacked-start-base-green-retained' && l.basePr === 1)).toBe(true);
    s.svc.shutdown();
    // The base merges while the server is down: the rebuilt index has no record for the closed base PR.
    const r = setup({ stateDir: s.stateDir });
    mergeBase(r);
    try {
      r.svc.setMergeHandoff(async (rec, ctx) => { r.handoffs.push({ record: rec, ctx }); return { acted: false, reason: 'handoff-not-eligible:held' }; });
      await r.svc.boot();
      await r.flush();
      expect(r.svc.getRecord(1, BASE_HEAD, 'main')).toBeNull();
      hidden(r);
      await r.tickStacked();
      await waitFor(() => r.svc.getRecord(2, DEP_HEAD, 'main') !== null, 2000, 5);
      expect(r.svc.getRecord(2, DEP_HEAD, 'main')).toMatchObject({ baseSha: BASE_HEAD, mergeTree: DEP_TREE });
      expect(r.spawned).toHaveLength(0); // the valid dependent was not re-run
      expect(r.audit().some((l) => l.event === 'stacked-start-fallback')).toBe(false);
    } finally { r.svc.shutdown(); }
  });

  it('a failed write of the retained base green is not claimed: the next call retries it, and the copy then survives a restart', async () => {
    const s = setup();
    expect(await s.svc.request(1)).toMatchObject({ ok: true, status: 'queued' });
    await waitFor(() => s.spawned.length === 1, 2000, 5);
    expect(await s.svc.requestStacked(2, 1)).toMatchObject({ ok: true, status: 'queued' });
    const memIntents = () => [...(s.svc as unknown as { stackIntents: Map<string, { baseGreen?: unknown }> }).stackIntents.values()];
    const savedCopy = () => (JSON.parse(fs.readFileSync(lvFile(s, 'stacked-intents.json'), 'utf-8')) as { intents: Array<{ baseGreen?: unknown }> }).intents[0].baseGreen;
    const realRename = fs.renameSync;
    let fail = true;
    const spy = vi.spyOn(fs, 'renameSync').mockImplementation(((from: fs.PathLike, to: fs.PathLike) => {
      if (fail && String(to).endsWith('stacked-intents.json')) throw new Error('disk full (test)');
      return realRename.call(fs, from, to);
    }) as typeof fs.renameSync);
    try {
      await s.finish(0, ok(record()));
      await waitFor(() => s.spawned.length === 2, 2000, 5);
      expect(s.audit().some((l) => l.event === 'stacked-start-persist-failed' && l.file === 'intents')).toBe(true);
      expect(s.audit().some((l) => l.event === 'stacked-start-base-green-retained')).toBe(false);
      // Neither memory nor the file holds a copy, so the next call is not skipped.
      expect(memIntents()[0].baseGreen).toBeUndefined();
      expect(savedCopy()).toBeUndefined();
      fail = false;
    } finally { spy.mockRestore(); }
    // The next call (an index hit) retries the write, and now it lands.
    expect((s.svc as unknown as { stackBaseGreen(p: number, h: string): unknown }).stackBaseGreen(1, BASE_HEAD)).toEqual({ outcome: 'success', mergeTree: BASE_TREE });
    expect(savedCopy()).toMatchObject({ testedBaseSha: M0, mergeTree: BASE_TREE, verifierVersion: '1.0.0', policyHash: computePolicyHash() });
    expect(s.audit().some((l) => l.event === 'stacked-start-base-green-retained' && l.basePr === 1)).toBe(true);
    s.svc.setMergeHandoff(async (rec, ctx) => { s.handoffs.push({ record: rec, ctx }); return { acted: false, reason: 'handoff-not-eligible:held' }; });
    await s.finish(1, ok(depGreen()));
    await waitFor(() => s.audit().some((l) => l.event === 'stacked-start-provisional'), 2000, 5);
    s.svc.shutdown();
    // The base merges while the server is down; the retried copy is what the restart promotes on.
    const r = setup({ stateDir: s.stateDir });
    mergeBase(r);
    try {
      r.svc.setMergeHandoff(async (rec, ctx) => { r.handoffs.push({ record: rec, ctx }); return { acted: false, reason: 'handoff-not-eligible:held' }; });
      await r.svc.boot();
      await r.flush();
      expect(r.svc.getRecord(1, BASE_HEAD, 'main')).toBeNull();
      await r.tickStacked();
      await waitFor(() => r.svc.getRecord(2, DEP_HEAD, 'main') !== null, 2000, 5);
      expect(r.spawned).toHaveLength(0);
      expect(r.audit().some((l) => l.event === 'stacked-start-fallback')).toBe(false);
    } finally { r.svc.shutdown(); }
  });

  it('a later accepted exact green with a different main, tested tree or policy replaces the first copy, and the restart uses it', async () => {
    const OLD_POLICY = sha('0');
    const M2 = sha('6');
    const TREE2 = sha('7');
    for (const variant of ['main-and-tree', 'policy'] as const) {
      const s = setup();
      await toProvisional(s);
      const savedCopy = () => (JSON.parse(fs.readFileSync(lvFile(s, 'stacked-intents.json'), 'utf-8')) as { intents: Array<{ baseGreen?: Record<string, unknown> }> }).intents[0].baseGreen;
      expect(savedCopy()).toMatchObject({ testedBaseSha: M0, mergeTree: BASE_TREE });
      let expectTree = BASE_TREE;
      if (variant === 'main-and-tree') {
        // A later accepted exact green for the same base head, on a newer main with a different tree.
        const later = record({ baseSha: M2, mergeTree: TREE2, finishedAt: '2026-10-21T11:20:00.000Z' });
        (s.svc as unknown as { index: Map<string, LocalVerifyRecord> }).index.set(recordKey(REPO, 1, BASE_HEAD, 'main'), later);
        expect((s.svc as unknown as { stackBaseGreen(p: number, h: string): unknown }).stackBaseGreen(1, BASE_HEAD)).toEqual({ outcome: 'success', mergeTree: TREE2 });
        expect(savedCopy()).toMatchObject({ testedBaseSha: M2, mergeTree: TREE2, finishedAt: '2026-10-21T11:20:00.000Z' });
        expectTree = TREE2;
        s.svc.shutdown();
      } else {
        // The first copy was taken under an older policy; the current exact green (same head) replaces it.
        s.svc.shutdown();
        const f = lvFile(s, 'stacked-intents.json');
        const o = JSON.parse(fs.readFileSync(f, 'utf-8')) as { intents: Array<{ baseGreen: Record<string, unknown> }> };
        o.intents[0].baseGreen.policyHash = OLD_POLICY;
        fs.writeFileSync(f, JSON.stringify(o));
        const m = setup({ stateDir: s.stateDir });
        try {
          await m.svc.boot();
          await m.flush();
          expect((m.svc as unknown as { stackBaseGreen(p: number, h: string): unknown }).stackBaseGreen(1, BASE_HEAD)).toEqual({ outcome: 'success', mergeTree: BASE_TREE });
          expect(savedCopy()).toMatchObject({ testedBaseSha: M0, mergeTree: BASE_TREE, policyHash: computePolicyHash() });
          expect(m.audit().some((l) => l.event === 'stacked-start-base-green-retained' && l.replaced === 1)).toBe(true);
        } finally { m.svc.shutdown(); }
      }
      // Restart after the base merged: main's tree is the LATER verified tree, so only the replaced copy proves it.
      const r = setup({ stateDir: s.stateDir });
      mergeBase(r);
      r.world.mainTree = expectTree;
      try {
        r.svc.setMergeHandoff(async (rec, ctx) => { r.handoffs.push({ record: rec, ctx }); return { acted: false, reason: 'handoff-not-eligible:held' }; });
        await r.svc.boot();
        await r.flush();
        expect(r.svc.getRecord(1, BASE_HEAD, 'main')).toBeNull();
        await r.tickStacked();
        await waitFor(() => r.svc.getRecord(2, DEP_HEAD, 'main') !== null, 2000, 5);
        expect(r.spawned).toHaveLength(0);
        expect(r.audit().some((l) => l.event === 'stacked-start-main-tree-differs')).toBe(false);
        expect(r.audit().some((l) => l.event === 'stacked-start-fallback')).toBe(false);
      } finally { r.svc.shutdown(); }
    }
  });

  it('the same order without a retained base green (missing or for another verifier) falls back to an ordinary verify, never promoted', async () => {
    for (const change of ['drop', 'other-verifier'] as const) {
      const s = setup();
      await toProvisional(s);
      s.svc.shutdown();
      const f = lvFile(s, 'stacked-intents.json');
      const o = JSON.parse(fs.readFileSync(f, 'utf-8')) as { intents: Array<Record<string, unknown> & { baseGreen?: Record<string, unknown> }> };
      if (change === 'drop') delete o.intents[0].baseGreen;
      else o.intents[0].baseGreen!.verifierVersion = '0.9.0';
      fs.writeFileSync(f, JSON.stringify(o));
      const r = setup({ stateDir: s.stateDir });
      mergeBase(r);
      try {
        await r.svc.boot();
        await r.tickStacked();
        await waitFor(() => r.spawned.some((x) => x.input?.pr === 2), 2000, 5);
        expect(r.spawned.find((x) => x.input?.pr === 2)!.input).toMatchObject({ baseSha: M1 });
        expect(r.audit().some((l) => l.event === 'stacked-start-fallback' && l.reason === 'base-not-verified-green')).toBe(true);
        hidden(r);
      } finally { r.svc.shutdown(); }
    }
  });

  it('a restored provisional green whose proof then fails takes the ordinary path, never credited', async () => {
    const s = setup();
    await toProvisional(s);
    s.svc.shutdown();
    const r = setup({ stateDir: s.stateDir });
    try {
      await r.svc.boot();
      mergeBase(r);
      r.world.mainTree = sha('c'); // a third change landed: main's tree is not the base's verified tree
      await r.tickStacked();
      await waitFor(() => r.spawned.some((x) => x.input?.pr === 2), 2000, 5);
      expect(r.spawned.find((x) => x.input?.pr === 2)!.input).toMatchObject({ baseSha: M1 });
      hidden(r);
      expect(r.svc.stackedInfo()).toEqual([]);
    } finally { r.svc.shutdown(); }
  });

  it('a dependent still queued at restart stays stacked on its pins, so its later green is provisional too', async () => {
    const s = setup();
    await s.svc.request(1);
    await waitFor(() => s.spawned.length === 1, 2000, 5);
    await s.svc.requestStacked(2, 1);
    s.svc.shutdown();
    const saved = JSON.parse(fs.readFileSync(path.join(s.stateDir, 'state', 'local-verify', 'queue.json'), 'utf-8')) as { entries: Array<{ pr: number; baseSha: string; stack?: unknown }> };
    expect(saved.entries.find((e) => e.pr === 2)).toMatchObject({ baseSha: BASE_HEAD, stack: { basePr: 1, baseHeadSha: BASE_HEAD, observedMainSha: M0 } });
    const r = setup({ stateDir: s.stateDir });
    try {
      await r.svc.boot();
      await r.flush();
      expect(queued(r).find((e) => e.pr === 2)).toMatchObject({ baseSha: BASE_HEAD, stack: { basePr: 1, baseHeadSha: BASE_HEAD, observedMainSha: M0 } });
      expect(r.svc.stackedInfo()).toEqual([expect.objectContaining({ pr: 2, basePr: 1, provisional: false })]);
      expect(r.svc.snapshot().queue.find((e) => e.pr === 2)).toMatchObject({ baseSha: BASE_HEAD });
      expect(r.audit().some((l) => l.event === 'stacked-start-fallback')).toBe(false);
    } finally { r.svc.shutdown(); }
  });

  it('an interrupted stacked run past its retries is never recorded as an error at the base head; it falls back', async () => {
    const s = setup();
    await s.svc.request(1);
    await waitFor(() => s.spawned.length === 1, 2000, 5);
    await s.svc.requestStacked(2, 1);
    await s.finish(0, ok(record()));
    await waitFor(() => s.spawned.length === 2, 2000, 5);
    // The server dies mid-run (no clean shutdown): the queue file still marks the stacked entry in flight.
    const q = JSON.parse(fs.readFileSync(lvFile(s, 'queue.json'), 'utf-8')) as { entries: Array<Record<string, unknown>> };
    const dep = q.entries.find((e) => e.pr === 2)!;
    expect(dep).toMatchObject({ inFlight: true, baseSha: BASE_HEAD, stack: { basePr: 1, baseHeadSha: BASE_HEAD, observedMainSha: M0 } });
    dep.errorRetries = 99;
    fs.writeFileSync(lvFile(s, 'queue.json'), JSON.stringify(q));
    const r = setup({ stateDir: s.stateDir });
    try {
      await r.svc.boot();
      await waitFor(() => r.audit().some((l) => l.event === 'stacked-start-discarded' && l.reason === 'restart-retries-exhausted'), 2000, 5);
      expect(depJournalLines(r)).toHaveLength(0);
      expect(r.records.filter((x) => x.pr === 2)).toHaveLength(0);
      await heldFallback(r, 'restart-retries-exhausted');
      expect(r.spawned.some(x => x.input?.pr === 2)).toBe(false);
      expect(r.svc.stackedInfo()).toEqual([]);
    } finally { r.svc.shutdown(); s.svc.shutdown(); }
  });

  it('an interrupted stacked run within its retries keeps its binding and re-runs on the pinned base head', async () => {
    const s = setup();
    await s.svc.request(1);
    await waitFor(() => s.spawned.length === 1, 2000, 5);
    await s.svc.requestStacked(2, 1);
    await s.finish(0, ok(record()));
    await waitFor(() => s.spawned.length === 2, 2000, 5);
    const r = setup({ stateDir: s.stateDir });
    try {
      await r.svc.boot();
      // Boot restores the interrupted entry with its binding (one error retry used) and starts nothing itself.
      expect(r.audit().some((l) => l.event === 'queue-restore-unclean' && l.pr === 2)).toBe(true);
      expect(queued(r).find((e) => e.pr === 2)).toMatchObject({ baseSha: BASE_HEAD, stack: { basePr: 1, baseHeadSha: BASE_HEAD, observedMainSha: M0 } });
      expect(r.svc.stackedInfo()).toEqual([expect.objectContaining({ pr: 2, basePr: 1, provisional: false })]);
      // The production tick is what pumps the restored queue: it re-reads the pins and starts the run.
      await r.svc.tick();
      await waitFor(() => r.spawned.some((x) => x.input?.pr === 2), 2000, 5);
      expect(r.spawned.find((x) => x.input?.pr === 2)!.input).toMatchObject({ headSha: DEP_HEAD, baseSha: BASE_HEAD });
      expect(r.svc.stackedInfo()).toEqual([expect.objectContaining({ pr: 2, provisional: false })]);
      expect(depJournalLines(r)).toHaveLength(0);
    } finally { r.svc.shutdown(); s.svc.shutdown(); }
  });
});

// ---- fix pass 5 (Small Failures' non-author review of 9c5ba534): a stack that ends never strands its dependent ----

const owedFile = (s: { stateDir: string }) => ((JSON.parse(fs.readFileSync(lvFile(s, 'stacked-intents.json'), 'utf-8')) as { owed?: Array<Record<string, unknown>> }).owed ?? []);
const fallbackAsks = (s: { audit(): Array<Record<string, unknown>> }) => s.audit().filter((l) => l.event === 'stacked-start-fallback-requested' && l.pr === 2);

describe('stacked start: a refused fallback stays owed until the dependent is queued (review bug 1, item 9)', () => {
  it.each([
    { code: 'pr-unreadable' as const, name: 'one failed GitHub read' },
    { code: 'queue-full' as const, name: 'a full queue' },
  ])('a fallback refused by $name leaves the dependent owed on disk, waits, retries from the tick and ends queued', async ({ code }) => {
    const s = setup();
    try {
      await toProvisional(s);
      mergeBase(s);
      s.world.mainTree = sha('c'); // the proof fails: main is not the base's verified tree
      const refusal: RequestResult = { ok: false, code };
      const spy = vi.spyOn(s.svc, 'request').mockResolvedValueOnce(refusal).mockResolvedValueOnce(refusal);
      await s.tickStacked();
      await waitFor(() => fallbackAsks(s).length === 1, 2000, 5);
      expect(fallbackAsks(s)[0]).toMatchObject({ result: code, tries: 1 });
      // Neither stacked nor queued, but owed: in memory, on the read surface and on disk.
      expect(s.svc.stackedInfo()).toEqual([]);
      expect(s.svc.snapshot().queue.some((e) => e.pr === 2)).toBe(false);
      expect(s.svc.stackedFallbacksOwed()).toEqual([expect.objectContaining({ pr: 2, headSha: DEP_HEAD, reason: 'main-tree-differs', tries: 1 })]);
      expect(owedFile(s)).toEqual([expect.objectContaining({ pr: 2, headSha: DEP_HEAD, reason: 'main-tree-differs' })]);
      expect(s.spawned).toHaveLength(2);
      // Before the wait is over a tick asks nothing.
      await s.tickStacked();
      expect(fallbackAsks(s)).toHaveLength(1);
      // First retry: refused again, still owed, the wait doubles.
      s.advance(STACKED_START_LIMITS.fallbackRetryMs);
      await s.tickStacked();
      expect(fallbackAsks(s)).toHaveLength(2);
      expect(s.svc.stackedFallbacksOwed()).toEqual([expect.objectContaining({ pr: 2, tries: 2 })]);
      s.advance(STACKED_START_LIMITS.fallbackRetryMs);
      await s.tickStacked();
      expect(fallbackAsks(s)).toHaveLength(2); // 30 s after a second refusal is too early
      // Second retry: the real request is accepted, and the row leaves memory and the file.
      s.advance(STACKED_START_LIMITS.fallbackRetryMs);
      await s.tickStacked();
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(spy).toHaveBeenCalledTimes(3);
      expect(fallbackAsks(s)[2]).toMatchObject({ result: 'queued', tries: 3 });
      expect(s.spawned[2].input).toMatchObject({ pr: 2, headSha: DEP_HEAD, baseSha: M1 }); // an ordinary run on current main
      expect(s.spawned[2].input).not.toHaveProperty('stackReviewBaseSha');
      expect(s.svc.stackedFallbacksOwed()).toEqual([]);
      expect(owedFile(s)).toEqual([]);
      expect(depRecords(s)).toHaveLength(0);
    } finally { s.svc.shutdown(); }
  });

  function fallbackControl(s: S) {
    return s.svc as unknown as {
      oweStackFallback(pr: number, head: string, reason: string): void;
      settleStackFallback(pr: number): Promise<RequestResult | null>;
      persistStackIntents(): boolean;
      stackFallbackOwed: Map<number, { tries: number }>;
    };
  }

  it('dispatches nothing if the reservation cannot be saved and keeps a failed settlement visible', async () => {
    const s = setup();
    try {
      const c = fallbackControl(s);
      c.oweStackFallback(2, DEP_HEAD, 'parent-failed');
      const ask = vi.spyOn(s.svc, 'request').mockResolvedValue({ ok: true, status: 'queued' });
      const save = c.persistStackIntents.bind(c);
      const writes = vi.spyOn(c, 'persistStackIntents').mockReturnValueOnce(false);
      await c.settleStackFallback(2);
      expect(ask).not.toHaveBeenCalled();
      expect(owedFile(s)[0]).toMatchObject({ tries: 0 });
      c.stackFallbackOwed.get(2)!.tries = 9;
      writes.mockImplementationOnce(save).mockReturnValueOnce(false);
      await c.settleStackFallback(2);
      expect(s.svc.stackedFallbacksOwed()[0]).toMatchObject({ settlementPending: true, tries: 10 });
      expect(owedFile(s)[0]).toMatchObject({ tries: 10 });
      await c.settleStackFallback(2);
      expect(ask).toHaveBeenCalledTimes(1);
      expect(c.persistStackIntents()).toBe(true);
      expect(owedFile(s)).toEqual([]);
      expect(s.svc.stackedFallbacksOwed()).toEqual([]);
    } finally { s.svc.shutdown(); }
  });

  it('keeps the interrupted tenth reservation through boot and clears the exact alert only on durable restack', async () => {
    const s = setup();
    try {
      const c = fallbackControl(s);
      c.oweStackFallback(2, DEP_HEAD, 'parent-failed');
      c.stackFallbackOwed.get(2)!.tries = 9;
      vi.spyOn(s.svc, 'request').mockImplementationOnce(() => new Promise<RequestResult>(() => {}));
      void c.settleStackFallback(2);
      expect(owedFile(s)[0]).toMatchObject({ tries: 10 });
    } finally { s.svc.shutdown(); }
    const r = setup({ stateDir: s.stateDir });
    const clear = vi.fn();
    internals(r).seams.clearSignal = clear;
    const key = 'local-verify:stack-fallback-stopped:2:' + DEP_HEAD;
    try {
      await r.svc.boot();
      expect(fallbackAsks(r)).toHaveLength(0);
      expect(r.svc.stackedFallbacksOwed()[0]).toMatchObject({ stopped: true });
      await r.svc.request(1);
      await waitFor(() => r.spawned.length === 1, 2000, 5);
      vi.spyOn(fallbackControl(r), 'persistStackIntents').mockReturnValueOnce(false);
      expect(await r.svc.requestStacked(2, 1)).toMatchObject({ ok: false, code: 'stack-state-unwritable' });
      expect(clear).not.toHaveBeenCalledWith(key, expect.any(String));
      expect(await r.svc.requestStacked(2, 1)).toMatchObject({ ok: true, status: 'queued' });
      expect(clear).toHaveBeenCalledWith(key, expect.any(String));
      expect(owedFile(r)).toEqual([]);
    } finally { r.svc.shutdown(); }
  });

  it('stops at ten requests across restart and keeps the debt visible without any further automatic requests', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      mergeBase(s);
      s.world.mainTree = sha('c');
      vi.spyOn(s.svc, 'request').mockResolvedValue({ ok: false, code: 'pr-unreadable' });
      await s.tickStacked();
      await waitFor(() => fallbackAsks(s).length === 1, 2000, 5);
      for (let i = 1; i < 9; i++) {
        s.advance(STACKED_START_LIMITS.fallbackRetryMaxMs);
        await s.tickStacked();
      }
      expect(owedFile(s)[0]).toMatchObject({ tries: 9 });
    } finally { s.svc.shutdown(); }
    const r = setup({ stateDir: s.stateDir });
    const signal = vi.fn();
    internals(r).seams.signal = signal;
    const restarted = vi.spyOn(r.svc, 'request').mockResolvedValue({ ok: false, code: 'queue-full' });
    try {
      await r.svc.boot();
      await waitFor(() => fallbackAsks(r).length === 10, 2000, 5);
      for (let i = 0; i < 20; i++) {
        r.advance(STACKED_START_LIMITS.fallbackRetryMaxMs);
        await r.tickStacked();
      }
      expect(restarted).toHaveBeenCalledTimes(1);
      expect(fallbackAsks(r)).toHaveLength(10);
      expect(owedFile(r)[0]).toMatchObject({ tries: 10 });
      expect(signal.mock.calls.filter(([key]) => key === 'local-verify:stack-fallback-stopped:2:' + DEP_HEAD)).toHaveLength(1);
      expect(r.svc.stackedFallbacksOwed()[0]).toMatchObject({ stopped: true, tries: 10, nextTryAt: null });
    } finally { r.svc.shutdown(); }
  });

  it('an owed fallback survives a restart: the next boot asks for the ordinary verify', async () => {
    const s = setup();
    await toProvisional(s);
    mergeBase(s);
    s.world.mainTree = sha('c');
    vi.spyOn(s.svc, 'request').mockResolvedValue({ ok: false, code: 'pr-unreadable' });
    await s.tickStacked();
    await waitFor(() => fallbackAsks(s).length === 1, 2000, 5);
    s.svc.shutdown();
    expect(owedFile(s)).toEqual([expect.objectContaining({ pr: 2, headSha: DEP_HEAD })]);
    const r = setup({ stateDir: s.stateDir });
    mergeBase(r);
    try {
      await r.svc.boot();
      await waitFor(() => fallbackAsks(r).length === 2, 2000, 5);
      expect(r.audit().some((l) => l.event === 'stacked-start-fallback-owed-restored' && l.pr === 2)).toBe(true);
      expect(fallbackAsks(r)[1]).toMatchObject({ result: 'queued' });
      // Queued or already started: an ordinary entry on current main, with no stack.
      await waitFor(() => r.spawned.some((x) => x.input?.pr === 2) || queued(r).some((e) => e.pr === 2), 2000, 5);
      const started = r.spawned.find((x) => x.input?.pr === 2)?.input ?? null;
      const waiting = queued(r).find((e) => e.pr === 2) ?? null;
      expect(started ?? waiting).toMatchObject({ baseSha: M1 });
      expect(started ? 'stackReviewBaseSha' in started : waiting?.stack !== undefined).toBe(false);
      expect(r.svc.stackedFallbacksOwed()).toEqual([]);
      expect(owedFile(r)).toEqual([]);
      expect(r.svc.stackedInfo()).toEqual([]);
    } finally { r.svc.shutdown(); }
  });

  it('a final refusal (the dependent closed) settles the owed fallback: no retry, nothing left on disk', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      mergeBase(s);
      s.world.mainTree = sha('c');
      s.world.open[2] = false; // the dependent was closed while its green was held
      await s.tickStacked();
      await waitFor(() => fallbackAsks(s).length === 1, 2000, 5);
      expect(fallbackAsks(s)[0]).toMatchObject({ result: 'pr-closed' });
      expect(s.svc.stackedFallbacksOwed()).toEqual([]);
      expect(owedFile(s)).toEqual([]);
      s.advance(STACKED_START_LIMITS.fallbackRetryMaxMs);
      await s.tickStacked();
      expect(fallbackAsks(s)).toHaveLength(1);
      expect(s.spawned).toHaveLength(2);
    } finally { s.svc.shutdown(); }
  });
});

describe('stacked start: review bugs 2 to 4', () => {
  it('a promotion that complete() refuses falls back to an ordinary verify and frees the merge hold (bug 2)', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      mergeBase(s);
      const completeSpy = vi.spyOn(s.svc as unknown as { complete: (...a: unknown[]) => unknown }, 'complete').mockReturnValueOnce(null);
      await s.tickStacked();
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(completeSpy.mock.calls.filter((c) => (c[0] as LocalVerifyRecord).pr === 2)).toHaveLength(1);
      expect(s.audit().some((l) => l.event === 'stacked-start-fallback' && l.reason === 'promotion-refused')).toBe(true);
      expect(fallbackAsks(s)[0]).toMatchObject({ result: 'queued' });
      expect(s.spawned[2].input).toMatchObject({ pr: 2, headSha: DEP_HEAD, baseSha: M1 });
      expect(s.spawned[2].input).not.toHaveProperty('stackReviewBaseSha');
      expect((s.svc as unknown as { mergeHold: unknown }).mergeHold).toBeNull();
      expect(s.svc.stackedInfo()).toEqual([]);
      expect(s.svc.stackedFallbacksOwed()).toEqual([]);
      hidden(s); // the refused record was never published
    } finally { s.svc.shutdown(); }
  });

  it('a repeated stackOnPr after a new push answers for the new head, never stacked-pending for the old one (bug 3)', async () => {
    const s = setup();
    try {
      await toProvisional(s);
      expect(await s.svc.requestStacked(2, 1)).toEqual({ ok: true, status: 'stacked-pending' }); // same head: the held green
      const NEW_HEAD = sha('6');
      internals(s).seams.isAncestor = async (a, d) => !(a === BASE_HEAD && d === NEW_HEAD);
      s.world.views[2] = view({ headRefOid: NEW_HEAD }); // pushed while the green for DEP_HEAD is held
      const answer = await s.svc.requestStacked(2, 1);
      expect(answer).not.toEqual({ ok: true, status: 'stacked-pending' });
      expect(answer).toMatchObject({ ok: true, status: 'queued' }); // the new head's own ordinary verify
      expect(s.audit().some((l) => l.event === 'stacked-start-repeat-new-head' && l.stackedHead === DEP_HEAD && l.liveHead === NEW_HEAD)).toBe(true);
      expect(s.audit().some((l) => l.event === 'stacked-start-dropped' && l.reason === 'dependent-head-moved')).toBe(true);
      await waitFor(() => s.spawned.length === 3, 2000, 5);
      expect(s.spawned[2].input).toMatchObject({ pr: 2, headSha: NEW_HEAD, baseSha: M0 });
      expect(s.spawned[2].input).not.toHaveProperty('stackReviewBaseSha');
      expect(s.svc.stackedInfo()).toEqual([]);
      expect(s.svc.stackedFallbacksOwed()).toEqual([]);
      expect((JSON.parse(fs.readFileSync(lvFile(s, 'stacked-provisional.json'), 'utf-8')) as { items: unknown[] }).items).toEqual([]);
      expect(depRecords(s)).toHaveLength(0); // the old head's held green was never published
    } finally { s.svc.shutdown(); }
  });

  it('a repeated stackOnPr after a new push, while the old head is still queued stacked, replaces that entry with the new head (bug 3)', async () => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      expect(await s.svc.requestStacked(2, 1)).toMatchObject({ ok: true, status: 'queued' });
      const NEW_HEAD = sha('6');
      internals(s).seams.isAncestor = async (a, d) => !(a === BASE_HEAD && d === NEW_HEAD);
      s.world.views[2] = view({ headRefOid: NEW_HEAD });
      expect(await s.svc.requestStacked(2, 1)).toMatchObject({ ok: true, status: 'queued' });
      expect(queued(s).filter((e) => e.pr === 2)).toHaveLength(1);
      expect(queued(s).find((e) => e.pr === 2)).toMatchObject({ baseSha: M0 }); // ordinary, on live main
      expect(queued(s).find((e) => e.pr === 2)?.stack).toBeUndefined();
      expect(s.svc.stackedInfo()).toEqual([]);
    } finally { s.svc.shutdown(); }
  });

  it('refuses at admission a dependent that does not contain the base head: no intent, no queue entry, no lane spent (bug 4)', async () => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      const asked: Array<[string, string]> = [];
      // Main is in the base head, but the base head is not in the dependent head.
      internals(s).seams.isAncestor = async (a, d) => { asked.push([a, d]); return !(a === BASE_HEAD && d === DEP_HEAD); };
      expect(await s.svc.requestStacked(2, 1)).toEqual({ ok: false, code: 'stack-dependent-not-on-base' });
      expect(statusForResult({ ok: false, code: 'stack-dependent-not-on-base' })).toBe(409);
      expect(asked).toEqual([[M0, BASE_HEAD], [BASE_HEAD, DEP_HEAD]]);
      expect(s.audit().some((l) => l.event === 'stacked-start-refused' && l.reason === 'dependent-not-on-base')).toBe(true);
      expect(s.svc.snapshot().queue.some((e) => e.pr === 2)).toBe(false);
      expect(s.svc.stackedInfo()).toEqual([]);
      expect(fs.existsSync(lvFile(s, 'stacked-intents.json'))).toBe(false);
      // The caller's ordinary request still works.
      expect(await s.svc.request(2)).toMatchObject({ ok: true, status: 'queued' });
      expect(queued(s).find((e) => e.pr === 2)).toMatchObject({ baseSha: M0 });
    } finally { s.svc.shutdown(); }
  });

  it('admits when the dependent contains the base head', async () => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      internals(s).seams.isAncestor = async () => true;
      expect(await s.svc.requestStacked(2, 1)).toMatchObject({ ok: true, status: 'queued' });
      expect(s.audit().some((l) => l.event === 'stacked-start-ancestry-unknown')).toBe(false);
    } finally { s.svc.shutdown(); }
  });
});

describe('stacked start: review items 5 and 9', () => {
  it('the merge re-offer and the stranded-green rescan never find a provisional green, before or after a restart (item 5)', async () => {
    const s = setup();
    await toProvisional(s);
    const lists = (x: S) => x.svc as unknown as {
      strandedGreens: Map<number, LocalVerifyRecord>; strandedRetry: LocalVerifyRecord[]; restoreStranded(): void; reofferStranded(): void;
    };
    for (let i = 0; i < 3; i++) { lists(s).restoreStranded(); lists(s).reofferStranded(); }
    expect(lists(s).strandedGreens.has(2)).toBe(false);
    expect(lists(s).strandedRetry.some((r) => r.pr === 2)).toBe(false);
    expect(s.audit().some((l) => l.event === 'merge-handoff-reoffer' && l.pr === 2)).toBe(false);
    hidden(s);
    s.svc.shutdown();
    // Boot runs the rescan itself (restoreStranded after rebuildIndex): still nothing to re-offer.
    const r = setup({ stateDir: s.stateDir });
    try {
      r.svc.setMergeHandoff(async (rec, ctx) => { r.handoffs.push({ record: rec, ctx }); return { acted: false, reason: 'handoff-not-eligible:held' }; });
      await r.svc.boot();
      await r.flush();
      for (let i = 0; i < 3; i++) { lists(r).restoreStranded(); lists(r).reofferStranded(); }
      expect(lists(r).strandedGreens.has(2)).toBe(false);
      expect(lists(r).strandedRetry.some((x) => x.pr === 2)).toBe(false);
      expect(r.audit().some((l) => l.event === 'merge-handoff-reoffer' && l.pr === 2)).toBe(false);
      expect(r.handoffs.filter((h) => h.record.pr === 2)).toHaveLength(0);
      hidden(r);
      expect(r.svc.stackedInfo()).toEqual([expect.objectContaining({ pr: 2, provisional: true })]);
    } finally { r.svc.shutdown(); }
  });

  it.each([
    { name: 'the base is closed unmerged', change: (s: S) => { s.world.open[1] = false; }, reason: 'base-merge-not-confirmed-at-main' },
    { name: 'the base head moves while the base is still open', change: (s: S) => { s.world.views[1] = view({ headRefOid: sha('7') }); }, reason: 'base-head-moved-or-unreadable' },
  ])('dependent green held first, then $name: no ordinary pickup until cleared', async ({ change, reason }) => {
    const s = setup();
    try {
      await toProvisional(s);
      change(s);
      await s.tickStacked();
      await heldFallback(s, reason);
      expect(s.audit()).toContainEqual(expect.objectContaining({ event: 'stacked-start-dropped', pr: 2, reason }));
      expect(s.spawned).toHaveLength(2);
      expect(await s.svc.request(2, { explicit: false })).toEqual({ ok: false, code: 'stack-dependency-held' });
      expect(await s.svc.request(2)).toEqual({ ok: false, code: 'stack-dependency-held' });
    } finally { s.svc.shutdown(); }
  });
});

describe('stack dependency survives a discarded run', () => {
  async function discarded(s: S): Promise<void> {
    await toProvisional(s);
    s.world.open[1] = false;
    await s.tickStacked();
    await heldFallback(s, 'base-merge-not-confirmed-at-main');
  }

  it('rejects a delayed ordinary result and a direct handoff after the dependent lost its stack', async () => {
    const s = setup();
    try {
      await discarded(s);
      const raw = s.svc as unknown as {
        complete(record: LocalVerifyRecord, source: 'run'): LocalVerifyRecord | null;
        offerMerge(record: LocalVerifyRecord): void;
      };
      const stale = depGreen({ baseSha: M0 });
      expect(raw.complete(stale, 'run')).toBeNull();
      raw.offerMerge(stale);
      await s.flush();
      expect(s.audit()).toContainEqual(expect.objectContaining({ event: 'merge-handoff-skipped', pr: 2, reason: 'stack-dependency-held' }));
      hidden(s);
    } finally { s.svc.shutdown(); }
  });

  it('restores the pin before the first fallback or automatic request, then releases only on exact parent proof', async () => {
    const s = setup();
    try { await discarded(s); } finally { s.svc.shutdown(); }
    const r = setup({ stateDir: s.stateDir });
    try {
      await r.svc.boot();
      await waitFor(() => fallbackAsks(r).length === 2, 2000, 5);
      expect(fallbackAsks(r)[1]).toMatchObject({ result: 'stack-dependency-held' });
      expect(await r.svc.request(2, { explicit: false })).toEqual({ ok: false, code: 'stack-dependency-held' });
      expect(r.spawned.some(x => x.input?.pr === 2)).toBe(false);
      hidden(r);
      mergeBase(r);
      expect(await r.svc.request(2)).toMatchObject({ ok: true, status: 'queued' });
      await waitFor(() => r.spawned.some(x => x.input?.pr === 2), 2000, 5);
    } finally { r.svc.shutdown(); }
  });

  it('requires negative ancestry on a rebuilt head and does not reuse that decision after rollback', async () => {
    const s = setup();
    try {
      await discarded(s);
      const rebuilt = sha('6');
      s.world.views[2] = view({ headRefOid: rebuilt });
      for (const result of [true, null]) {
        internals(s).seams.isAncestor = async () => result;
        expect(await s.svc.request(2, { explicit: true, admission: true })).toEqual({ ok: false, code: 'stack-dependency-held' });
      }
      internals(s).seams.isAncestor = async (a, b) => a === BASE_HEAD && b === rebuilt ? false : null;
      expect(await s.svc.request(2, { explicit: false })).toEqual({ ok: false, code: 'stack-dependency-held' });
      expect(await s.svc.request(2, { explicit: true })).toEqual({ ok: false, code: 'stack-dependency-held' });
      expect(await s.svc.request(2, { explicit: true, admission: true })).toMatchObject({ ok: true, status: 'queued' });
      s.world.views[2] = view({ headRefOid: DEP_HEAD });
      expect(await s.svc.request(2)).toEqual({ ok: false, code: 'stack-dependency-held' });
    } finally { s.svc.shutdown(); }
  });

  it('keeps an old fallback with no parent identity on hold and allows unrelated requests', async () => {
    const s = setup();
    try {
      fs.writeFileSync(lvFile(s, 'stacked-intents.json'), JSON.stringify({
        v: 2, intents: [], owed: [{ pr: 2, headSha: DEP_HEAD, reason: 'interrupted', since: 1 }],
      }));
      await s.svc.boot();
      expect(await s.svc.request(2)).toEqual({ ok: false, code: 'stack-dependency-held' });
      expect(await s.svc.request(3)).toMatchObject({ ok: true, status: 'queued' });
    } finally { s.svc.shutdown(); }
  });

  it('preserves a corrupt dependency file and refuses ordinary pickup', async () => {
    const s = setup();
    try {
      const file = lvFile(s, 'stacked-intents.json');
      fs.writeFileSync(file, '{"v":3,"intents":[');
      await s.svc.boot();
      expect(await s.svc.request(2)).toEqual({ ok: false, code: 'stack-dependency-held' });
      expect(fs.readFileSync(file, 'utf8')).toBe('{"v":3,"intents":[');
    } finally { s.svc.shutdown(); }
  });
});

describe('discarded prediction for two independent pull requests', () => {
  const parentAttemptId = 'a'.repeat(16);
  const age = { firstQueuedAt: Date.parse('2026-10-21T11:56:00Z'), firstRefusedAt: Date.parse('2026-10-21T11:55:00Z'), pausedMs: 5000 };
  const cars = [{ pr: 1, headSha: BASE_HEAD }, { pr: 2, headSha: DEP_HEAD }];
  const train = {
    mainSha: M0, cars, leaseEpoch: 1, leaseHolder: 'm1', policyHash: 'c'.repeat(64), verifierVersion: '1.0.0',
    prefix: [{ ...cars[0], baseSha: M0, tree: BASE_TREE, commit: sha('7') },
      { ...cars[1], baseSha: sha('7'), tree: DEP_TREE, commit: sha('8') }],
  };
  const intent = { pr: 2, headSha: DEP_HEAD, basePr: 1, baseHeadSha: BASE_HEAD, observedMainSha: M0,
    at: age.firstQueuedAt, train, parentAttemptId };
  const key = '2:' + DEP_HEAD;
  const raw = (s: S) => s.svc as unknown as {
    stackDependencies: { bind(pin: typeof intent, age: { firstQueuedAt: number }): void };
    stackIntents: Map<string, typeof intent>;
    oweStackFallback(pr: number, head: string, reason: string): void;
    trainTried: WeakMap<object, string>;
  };
  function reserve(s: S) {
    raw(s).stackIntents.set(key, intent);
    raw(s).stackDependencies.bind(intent, age);
  }

  it('never releases a live reservation, then rechecks both heads and keeps the original age and prior attempt', async () => {
    const s = setup();
    try {
      await s.svc.request(1);
      await waitFor(() => s.spawned.length === 1, 2000, 5);
      reserve(s);
      const proof = vi.fn(async (parent: string, child: string) => parent === BASE_HEAD && child === DEP_HEAD);
      internals(s).seams.proveIndependent = proof;
      expect(await s.svc.request(2)).toEqual({ ok: false, code: 'stack-dependency-held' });
      expect(proof).not.toHaveBeenCalled();
      raw(s).oweStackFallback(2, DEP_HEAD, 'prediction-discarded');
      expect(await s.svc.request(2, { explicit: false })).toMatchObject({ ok: true, status: 'queued' });
      expect(proof).toHaveBeenCalledWith(BASE_HEAD, DEP_HEAD);
      const entry = queued(s).find(x => x.pr === 2)!;
      expect(entry).toMatchObject({ ...age, baseSha: M0 });
      expect(entry.stack).toBeUndefined();
      expect(raw(s).trainTried.get(entry)).toBe(parentAttemptId);
    } finally { s.svc.shutdown(); }
  });

  it('refuses a stale negative ancestry proof if a reservation appears while awaiting it', async () => {
    const s = setup();
    try {
      reserve(s);
      raw(s).oweStackFallback(2, DEP_HEAD, 'prediction-discarded');
      internals(s).seams.proveIndependent = async () => {
        raw(s).stackIntents.set(key, intent);
        return true;
      };
      expect(await s.svc.request(2)).toEqual({ ok: false, code: 'stack-dependency-held' });
      expect(s.spawned).toHaveLength(0);
    } finally { s.svc.shutdown(); }
  });

  it('requires another proof after a restart and holds on failure or unavailability', async () => {
    const s = setup();
    try {
      reserve(s);
      raw(s).oweStackFallback(2, DEP_HEAD, 'prediction-discarded');
      expect(owedFile(s)[0]).toMatchObject({ queueAge: age });
    } finally { s.svc.shutdown(); }
    const r = setup({ stateDir: s.stateDir });
    try {
      internals(r).seams.proveIndependent = async () => false;
      await r.svc.boot();
      await heldFallback(r, 'prediction-discarded');
      internals(r).seams.proveIndependent = async () => { throw new Error('reader unavailable'); };
      expect(await r.svc.request(2)).toEqual({ ok: false, code: 'stack-dependency-held' });
      internals(r).seams.proveIndependent = async (parent, child) => parent === BASE_HEAD && child === DEP_HEAD;
      expect(await r.svc.request(2)).toMatchObject({ ok: true, status: 'queued' });
      await waitFor(() => r.spawned.some(x => x.input?.pr === 2), 2000, 5);
    } finally { r.svc.shutdown(); }
  });
});

describe('stack dependency recovery', () => {
  const admitted = { event: 'stacked-start-admitted', pr: 2, headSha: DEP_HEAD, basePr: 1, baseHeadSha: BASE_HEAD, observedMainSha: M0 };
  const legacy = { v: 2, intents: [], owed: [{ pr: 2, headSha: DEP_HEAD, reason: 'interrupted', since: 1 }] };
  function legacyFile(s: S, conflict = false) {
    fs.writeFileSync(s.svc.stackIntentsPath, JSON.stringify(legacy));
    fs.mkdirSync(path.dirname(s.svc.auditPath), { recursive: true });
    const other = conflict ? { ...admitted, baseHeadSha: sha('9') } : { ...admitted, headSha: sha('9') };
    fs.writeFileSync(s.svc.auditPath + '.1', JSON.stringify(admitted) + '\n');
    fs.writeFileSync(s.svc.auditPath, JSON.stringify(other) + '\n');
  }

  it('recovers only the exact old pair from the rotated audit and still requires fresh proof', async () => {
    const s = setup();
    try {
      legacyFile(s);
      await s.svc.boot();
      await waitFor(() => fallbackAsks(s).length > 0, 2000, 5);
      expect(fallbackAsks(s)[0].result).toBe('stack-dependency-held');
      expect(s.audit()).toContainEqual(expect.objectContaining({
        event: 'stack-dependency-parent-recovered', pr: 2, headSha: DEP_HEAD, basePr: 1, baseHeadSha: BASE_HEAD,
      }));
      s.world.views[2] = view({ headRefOid: sha('6') });
      internals(s).seams.isAncestor = async () => true;
      expect(await s.svc.request(2, { explicit: true, admission: true })).toEqual({ ok: false, code: 'stack-dependency-held' });
      internals(s).seams.isAncestor = async (parent, child) => parent === BASE_HEAD && child === sha('6') ? false : null;
      expect(await s.svc.request(2, { explicit: true, admission: true })).toMatchObject({ ok: true, status: 'queued' });
    } finally { s.svc.shutdown(); }
  });

  it('signals an ambiguous legacy parent and refuses to guess even after a new push', async () => {
    const s = setup();
    try {
      legacyFile(s, true);
      const signal = vi.fn();
      internals(s).seams.signal = signal;
      await s.svc.boot();
      expect(signal).toHaveBeenCalledWith('local-verify:stack-parent-unknown:2', expect.objectContaining({ pr: 2, lift: expect.any(String) }));
      s.world.views[2] = view({ headRefOid: sha('6') });
      internals(s).seams.isAncestor = async () => false;
      expect(await s.svc.request(2, { explicit: true, admission: true })).toEqual({ ok: false, code: 'stack-dependency-held' });
    } finally { s.svc.shutdown(); }
  });

  it('isolates a damaged pin to the named child and preserves both files for repair', async () => {
    const s = setup();
    try {
      const signal = vi.fn();
      internals(s).seams.signal = signal;
      const broken = JSON.stringify({ v: 3, intents: [], owed: [], unknownParents: [], dependencies: [{ ...admitted, baseHeadSha: 'bad' }] });
      const evidence = '{"v":1,"items":[]}\n';
      fs.writeFileSync(s.svc.stackIntentsPath, broken);
      fs.writeFileSync(lvFile(s, 'stacked-provisional.json'), evidence);
      await s.svc.boot();
      expect(signal).toHaveBeenCalledWith('local-verify:stack-dependency-restore', expect.objectContaining({ prs: [2], lift: expect.any(String) }));
      expect(await s.svc.request(2)).toEqual({ ok: false, code: 'stack-dependency-held' });
      expect(await s.svc.request(3)).toMatchObject({ ok: true, status: 'queued' });
      expect(fs.readFileSync(s.svc.stackIntentsPath, 'utf8')).toBe(broken);
      expect(fs.readFileSync(lvFile(s, 'stacked-provisional.json'), 'utf8')).toBe(evidence);
    } finally { s.svc.shutdown(); }
  });

  it('restores an explicitly verified rebuild only at its immutable head', async () => {
    const s = setup();
    const clean = sha('6');
    try {
      legacyFile(s);
      await s.svc.boot();
      await waitFor(() => fallbackAsks(s).length > 0, 2000, 5);
      s.world.views[2] = view({ headRefOid: clean });
      internals(s).seams.isAncestor = async () => false;
      expect(await s.svc.request(2, { explicit: true, admission: true })).toMatchObject({ ok: true, status: 'queued' });
      expect(JSON.parse(fs.readFileSync(s.svc.stackIntentsPath, 'utf8')).dependencies[0])
        .toMatchObject({ pr: 2, headSha: DEP_HEAD, baseHeadSha: BASE_HEAD, rebuiltHeadSha: clean });
    } finally { s.svc.shutdown(); }
    const r = setup({ stateDir: s.stateDir });
    try {
      r.world.views[2] = view({ headRefOid: clean });
      await r.svc.boot();
      expect(await r.svc.request(2)).toMatchObject({ ok: true });
      for (const headRefOid of [DEP_HEAD, sha('7')]) {
        r.world.views[2] = view({ headRefOid });
        expect(await r.svc.request(2)).toEqual({ ok: false, code: 'stack-dependency-held' });
      }
    } finally { r.svc.shutdown(); }
  });

  it('does not release a rebuilt revision when the atomic snapshot write fails', async () => {
    const s = setup();
    try {
      legacyFile(s);
      await s.svc.boot();
      await waitFor(() => fallbackAsks(s).length > 0, 2000, 5);
      s.world.views[2] = view({ headRefOid: sha('6') });
      internals(s).seams.isAncestor = async () => false;
      vi.spyOn(s.svc as unknown as { persistStackIntents(): boolean }, 'persistStackIntents').mockReturnValue(false);
      expect(await s.svc.request(2, { explicit: true, admission: true })).toEqual({ ok: false, code: 'stack-dependency-held' });
      expect(s.spawned.some(x => x.input?.pr === 2)).toBe(false);
    } finally { s.svc.shutdown(); }
  });
});
