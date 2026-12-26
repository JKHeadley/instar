// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * A green PR whose merge hand-off was refused because its posted status was not yet `success`
 * (`status-pending`, e.g. while main was suspect) is offered again once main is green, one at a
 * time, and only while it is still that PR's latest record. Before (#4526, 10 Dec 2026) a hand-off
 * never retried and the watcher's tick, which reads only the oldest open PRs, never saw it.
 * Real fs in a temp state dir; the child process, gh and the clock are fakes.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { LocalVerifyService, type LocalVerifyServiceSeams, type PrView } from '../../../src/localVerify/LocalVerifyService.js';
import { LOCAL_VERIFY_LIMITS, computePolicyHash } from '../../../src/localVerify/policy.js';
import type { LocalVerifyRecord } from '../../../src/localVerify/record.js';
import type { VerifyRunResult } from '../../../src/localVerify/orchestrator.js';

const REPO = 'JKHeadley/instar';
const sha = (c: string) => c.repeat(40);
const MIN = 60_000;
const FILE = 'tests/unit/no-silent-fallbacks.test.ts';
const HOLD_KEY = 'local-verify:main-red-hold';
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'strandedGreenReoffer.test.ts' }); });

function record(over: Partial<LocalVerifyRecord> = {}): LocalVerifyRecord {
  return {
    repo: REPO, pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', mergeTree: sha('d'),
    lanes: [{ name: 'unit', gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 }],
    nodeVersion: 'v24', machineId: 'm1', startedAt: '2026-10-21T10:00:00.000Z', finishedAt: '2026-10-21T10:40:00.000Z',
    outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
    verifierVersion: '1.0.0', policyHash: computePolicyHash(), ...over,
  };
}
const mainRecord = (head: string, outcome: 'success' | 'failure'): LocalVerifyRecord => record({ kind: 'main', pr: 0, headSha: head, baseSha: head, outcome });
const ok = (r: LocalVerifyRecord): VerifyRunResult => ({ kind: 'record', record: r, reasons: [], overlaps: [], keptWorktree: null });
/** A failed `main` run naming the one failing file (the 2026-10-26 shape). */
const redMain = (head: string): VerifyRunResult => ({
  kind: 'record', record: mainRecord(head, 'failure'), overlaps: [], keptWorktree: null,
  reasons: ['lane-failed:unit:1', `file-failed:${FILE}:1`],
  failures: [{ file: FILE, lane: 'unit', failed: 1, message: 'no new silent fallbacks beyond tracked baseline: AssertionError: expected 495 to be less than or equal to 494' }],
});
const view = (head: string, over: Partial<PrView> = {}): PrView => ({
  author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: head, baseRefName: 'main', baseRefOid: sha('b'),
  title: 'chore: unrelated', body: 'nothing about the check', files: [{ path: 'src/core/Foo.ts' }], ...over,
});

function setup(opts: { views: Record<number, PrView>; stateDir?: string; holdEnabled?: () => boolean }) {
  const stateDir = opts.stateDir ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvstranded-')));
  if (!opts.stateDir) {
    dirs.push(stateDir);
    fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({
      v: 1, machineId: 'm1', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-10-21T00:00:00.000Z',
    }));
  }
  const spawned: Array<{ inputPath: string; resultPath: string; resolve: (x: { status: number | null; signal: string | null }) => void }> = [];
  const signals: Array<{ key: string; detail: Record<string, unknown> }> = [];
  const cleared: Array<{ key: string; resolution: string }> = [];
  const timers: Array<{ fn: () => void; ms: number }> = [];
  let t = Date.parse('2026-10-26T13:00:00.000Z');
  const seams: LocalVerifyServiceSeams = {
    prView: async (pr) => opts.views[pr] ?? null,
    isPrOpen: async () => true,
    baseHead: async () => Object.values(opts.views).find((candidate) => candidate.baseRefName === 'main')?.baseRefOid ?? sha('b'),
    spawnRun: (a) => {
      let resolve!: (x: { status: number | null; signal: string | null }) => void;
      const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { resolve = r; });
      spawned.push({ inputPath: a.args[a.args.indexOf('--input') + 1], resultPath: a.args[a.args.indexOf('--result') + 1], resolve });
      return { pid: 7000 + spawned.length, exited };
    },
    isGroupAlive: () => false,
    killGroup: () => {},
    readProcessArgs: async () => null,
    foreignSuiteHolders: () => [],
    isAncestor: async (a,d) => a === sha('9') && d === sha('b'),
    signal: (key, detail) => { signals.push({ key, detail }); },
    clearSignal: (key, resolution) => { cleared.push({ key, resolution }); },
    now: () => t,
    setTimer: (fn, ms) => { timers.push({ fn, ms }); },
  };
  const svc = new LocalVerifyService({
    repo: REPO, stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/x/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'm1', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' }, nice: false,
  }, seams);
  if (opts.holdEnabled) svc.setMainRedHoldEnabled(opts.holdEnabled);
  const finish = async (i: number, result: VerifyRunResult) => {
    fs.writeFileSync(spawned[i].resultPath, JSON.stringify(result));
    spawned[i].resolve({ status: 0, signal: null });
    await new Promise((r) => setImmediate(r));
    await svc.settle();
    await new Promise((r) => setImmediate(r));
  };
  const inputOf = (i: number) => JSON.parse(fs.readFileSync(spawned[i].inputPath, 'utf-8')) as { pr: number; headSha: string; baseSha: string; kind?: string };
  const auditLines = () => fs.readFileSync(path.join(stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
  /** Drive `main` to a failed head: first failure (main-suspect) and, when asked, the failed re-run (main-red). */
  const goRed = async (head: string, red: boolean) => {
    svc.noteMainHead(head);
    const first = spawned.length - 1;
    expect(inputOf(first)).toMatchObject({ kind: 'main', headSha: head });
    await finish(first, redMain(head));
    if (!red) return;
    const rerun = spawned.length - 1;
    expect(inputOf(rerun)).toMatchObject({ kind: 'main', headSha: head });
    await finish(rerun, redMain(head));
    expect(svc.mainHealth().state).toBe('main-red');
  };
  const fireTimer = async (ms: number) => {
    const i = timers.findIndex((timer) => timer.ms === ms);
    if (i < 0) throw new Error(`no timer scheduled for ${ms}ms`);
    const [timer] = timers.splice(i, 1);
    timer.fn();
    await new Promise((r) => setImmediate(r));
    await svc.settle();
    await new Promise((r) => setImmediate(r));
  };
  return { svc, stateDir, spawned, signals, cleared, finish, inputOf, auditLines, goRed, fireTimer,
    setMainBase: (head: string) => { for (const candidate of Object.values(opts.views)) candidate.baseRefOid = head; },
    advance: (ms: number) => { t += ms; } };
}

/** Drive main from healthy to green on a new head (a full local main verify). */
async function mainGoesGreen(s: ReturnType<typeof setup>, head: string): Promise<void> {
  const before = s.spawned.length; // earlier runs have finished and their input files are gone
  s.setMainBase(head);
  s.svc.noteMainHead(head); s.advance(10 * MIN); s.svc.noteMainHead(head);
  let i = -1;
  for (let k = before; k < s.spawned.length && i < 0; k++) if (s.inputOf(k).kind === 'main' && s.inputOf(k).headSha === head) i = k;
  expect(i).toBeGreaterThanOrEqual(0);
  await s.finish(i, ok(mainRecord(head, 'success')));
  expect(s.svc.mainHealth().state).toBe('healthy');
}

describe('a green whose hand-off was refused for its status is offered again when main is green', () => {
  it('refused with status-pending: remembered, then re-offered once main is green, and merged', async () => {
    const s = setup({ views: { 1: view(sha('a')) } });
    const answers = [{ acted: false, reason: 'status-pending' }, { acted: true, reason: 'merged' }];
    const calls: number[] = [];
    s.svc.setMergeHandoff(async (rec) => { calls.push(rec.pr); return answers.shift()!; });
    expect((await s.svc.request(1)).ok).toBe(true);
    await s.finish(0, ok(record({ pr: 1, headSha: sha('a') })));
    expect(calls).toEqual([1]);
    expect(s.auditLines().filter((l) => l.event === 'merge-handoff-stranded').map((l) => [l.pr, l.outcome])).toEqual([[1, 'status-pending']]);
    await mainGoesGreen(s, sha('b'));
    expect(calls).toEqual([1, 1]); // offered again, once
    expect(s.auditLines().filter((l) => l.event === 'merge-handoff-reoffer').map((l) => l.pr)).toEqual([1]);
    expect(s.auditLines().filter((l) => l.event === 'merge-handoff-result').map((l) => l.outcome)).toEqual(['status-pending', 'merged']);
    // Merged: nothing left to re-offer on the next green.
    await mainGoesGreen(s, sha('9'));
    expect(calls).toEqual([1, 1]);
  });

  it('uses the 30 s contexts-unverifiable timer only once for the same PR/head and records only scrubbed detail', async () => {
    const s = setup({ views: { 1: view(sha('a')) } });
    const calls: number[] = [];
    s.svc.setMergeHandoff(async (rec) => {
      calls.push(rec.pr);
      return { acted: false, reason: 'refused:contexts-unverifiable', detail: 'http-status:503' };
    });
    expect((await s.svc.request(1)).ok).toBe(true);
    await s.finish(0, ok(record({ pr: 1, headSha: sha('a') })));
    expect(calls).toEqual([1]);
    expect(s.auditLines().filter((l) => l.event === 'merge-handoff-result').map((l) => l.detail)).toEqual(['http-status:503']);
    await s.fireTimer(30_000);
    expect(calls).toEqual([1, 1]);
    const scheduled = s.auditLines().filter((l) => l.event === 'merge-handoff-retry-scheduled');
    // The timer is only ever the first re-offer; any later one waits for a successful reconciliation.
    expect(scheduled.filter((l) => l.delayMs === 30_000).map((l) => [l.attempt, l.maxAttempts])).toEqual([[1, 3]]);
    expect(scheduled.every((l) => l.maxAttempts === 3)).toBe(true);
    expect(s.auditLines().filter((l) => l.event === 'merge-handoff-result').map((l) => l.detail)).toEqual(['http-status:503', 'http-status:503']);
    expect(calls).toEqual([1, 1]);
  });

  it('does not retry an authentication refusal or a context failure without a transient category', async () => {
    const s = setup({ views: { 1: view(sha('a')), 2: view(sha('c')) } });
    s.svc.setMergeHandoff(async (rec) => ({
      acted: false,
      reason: 'refused:contexts-unverifiable',
      detail: rec.pr === 1 ? 'http-status:403' : undefined,
    }));
    await s.svc.request(1);
    await s.svc.request(2);
    await s.finish(0, ok(record({ pr: 1, headSha: sha('a') })));
    await s.finish(1, ok(record({ pr: 2, headSha: sha('c') })));
    expect(s.auditLines().filter((l) => l.event === 'merge-handoff-retry-scheduled')).toHaveLength(0);
  });

  it('re-requests verification on the current base instead of handing an old green record to the watcher', async () => {
    const pr = view(sha('a'));
    const s = setup({ views: { 1: pr } });
    const calls: number[] = [];
    s.svc.setMergeHandoff(async (rec) => { calls.push(rec.pr); return { acted: true, reason: 'merged' }; });
    expect((await s.svc.request(1)).ok).toBe(true);
    s.svc.noteMainHead(sha('f'), false);
    pr.baseRefOid = sha('f');
    await s.finish(0, ok(record({ pr: 1, headSha: sha('a'), baseSha: sha('b') })));
    expect(calls).toEqual([]);
    expect(s.spawned).toHaveLength(2);
    expect(s.inputOf(1)).toMatchObject({ pr: 1, headSha: sha('a'), baseSha: sha('f') });
    expect(s.auditLines().filter((l) => l.event === 'merge-handoff-stale-base').map((l) => l.action)).toEqual(['fresh-verify-requested']);
  });

  it('a hand-off refused for any other reason is not re-offered; a stranded green with a newer record for its PR is skipped', async () => {
    const views: Record<number, PrView> = { 1: view(sha('a')), 2: view(sha('c')) };
    const s = setup({ views });
    const calls: number[] = [];
    s.svc.setMergeHandoff(async (rec) => {
      calls.push(rec.pr);
      return rec.pr === 2 ? { acted: false, reason: 'handoff-not-eligible:held' } : { acted: false, reason: 'status-pending' };
    });
    await s.svc.request(1);
    await s.svc.request(2);
    await s.finish(0, ok(record({ pr: 1, headSha: sha('a') })));   // stranded (status-pending)
    await s.finish(1, ok(record({ pr: 2, headSha: sha('c') })));   // refused for another reason: not stranded
    expect(calls).toEqual([1, 2]);
    // PR 1 gets a newer record (its head moved and was verified again), placed straight in the index.
    (s.svc as unknown as { index: Map<string, LocalVerifyRecord> }).index.set('pr1-newer',
      record({ pr: 1, headSha: sha('d'), outcome: 'failure', finishedAt: '2026-10-21T11:40:00.000Z' }));
    await mainGoesGreen(s, sha('f'));
    expect(calls).toEqual([1, 2]); // neither re-offered
    expect(s.auditLines().filter((l) => l.event === 'merge-handoff-reoffer-skipped').map((l) => [l.pr, l.reason])).toEqual([[1, 'superseded']]);
  });

  it('a stranded green survives a server restart: the new server re-offers it once main is green (#4542, 10 Dec 2026)', async () => {
    const s = setup({ views: { 1: view(sha('a')) } });
    s.svc.setMergeHandoff(async () => ({ acted: false, reason: 'status-pending' }));
    expect((await s.svc.request(1)).ok).toBe(true);
    await s.finish(0, ok(record({ pr: 1, headSha: sha('a') })));
    expect(s.auditLines().filter((l) => l.event === 'merge-handoff-stranded').map((l) => l.pr)).toEqual([1]);
    s.svc.shutdown();
    // A new server over the same state dir: nothing in memory, only the journal and the stranded file.
    const s2 = setup({ views: { 1: view(sha('a')) }, stateDir: s.stateDir });
    const calls: number[] = [];
    s2.svc.setMergeHandoff(async (rec) => { calls.push(rec.pr); return { acted: true, reason: 'merged' }; });
    await s2.svc.boot();
    expect(s2.auditLines().filter((l) => l.event === 'merge-handoff-stranded-restored').map((l) => [l.restored, l.dropped])).toEqual([[1, 0]]);
    await mainGoesGreen(s2, sha('b'));
    expect(calls).toEqual([1]);
    expect(s2.auditLines().filter((l) => l.event === 'merge-handoff-reoffer').map((l) => l.pr)).toEqual([1]);
  });

  it('after a restart, a stranded entry whose PR has a newer record is not restored', async () => {
    const pr = view(sha('a'));
    const s = setup({ views: { 1: pr } });
    s.svc.setMergeHandoff(async () => ({ acted: false, reason: 'status-pending' }));
    await s.svc.request(1);
    await s.finish(0, ok(record({ pr: 1, headSha: sha('a') })));   // stranded, written to the file
    pr.headRefOid = sha('d');
    await s.svc.request(1);
    const i = s.spawned.findIndex((_, k) => k > 0 && s.inputOf(k).pr === 1 && s.inputOf(k).headSha === sha('d'));
    expect(i).toBeGreaterThan(0);
    await s.finish(i, ok(record({ pr: 1, headSha: sha('d'), outcome: 'failure', finishedAt: '2026-10-21T11:40:00.000Z' })));
    s.svc.shutdown();
    const s2 = setup({ views: { 1: pr }, stateDir: s.stateDir });
    const calls: number[] = [];
    s2.svc.setMergeHandoff(async (rec) => { calls.push(rec.pr); return { acted: true, reason: 'merged' }; });
    await s2.svc.boot();
    expect(s2.auditLines().filter((l) => l.event === 'merge-handoff-stranded-restored').map((l) => [l.restored, l.dropped])).toEqual([[0, 1]]);
    const file = JSON.parse(fs.readFileSync(path.join(s.stateDir, 'state', 'local-verify', 'stranded-greens.json'), 'utf-8')) as { entries: unknown[] };
    expect(file.entries).toEqual([]);
    await mainGoesGreen(s2, sha('f'));
    expect(calls).toEqual([]);
  });

  it('a damaged stranded file (null, wrong types) never stops boot: bad rows are dropped, good ones restored', async () => {
    const s = setup({ views: { 1: view(sha('a')) } });
    s.svc.setMergeHandoff(async () => ({ acted: false, reason: 'status-pending' }));
    await s.svc.request(1);
    await s.finish(0, ok(record({ pr: 1, headSha: sha('a') })));
    s.svc.shutdown();
    const file = path.join(s.stateDir, 'state', 'local-verify', 'stranded-greens.json');
    const good = (JSON.parse(fs.readFileSync(file, 'utf-8')) as { entries: unknown[] }).entries;
    fs.writeFileSync(file, JSON.stringify({ v: 1, entries: [null, 7, 'x', { pr: '1', headSha: sha('a') }, { pr: 2 }, ...good] }));
    const s2 = setup({ views: { 1: view(sha('a')) }, stateDir: s.stateDir });
    await expect(s2.svc.boot()).resolves.toBeUndefined();
    expect(s2.auditLines().filter((l) => l.event === 'merge-handoff-stranded-restored').map((l) => [l.restored, l.dropped])).toEqual([[1, 5]]);
  });
});

describe('a green the merger was not ready for is offered again after 45 s, 4 min and 6 min, without holding dispatch', () => {
  it('warm-up: re-offered once after 45 s, then merged', async () => {
    const s = setup({ views: { 1: view(sha('a')) } });
    const answers = [{ acted: false, reason: 'warm-up' }, { acted: true, reason: 'merged' }];
    const calls: number[] = [];
    s.svc.setMergeHandoff(async (rec) => { calls.push(rec.pr); return answers.shift()!; });
    expect((await s.svc.request(1)).ok).toBe(true);
    await s.finish(0, ok(record({ pr: 1, headSha: sha('a') })));
    expect(calls).toEqual([1]);
    expect(s.auditLines().filter((l) => l.event === 'merge-handoff-retry-scheduled').map((l) => [l.reason, l.delayMs, l.attempt, l.maxAttempts]))
      .toEqual([['warm-up', 45_000, 1, 3]]);
    await s.fireTimer(45_000);
    expect(calls).toEqual([1, 1]);
    expect(s.auditLines().filter((l) => l.event === 'merge-handoff-result').map((l) => l.outcome)).toEqual(['warm-up', 'merged']);
    await expect(s.fireTimer(45_000)).rejects.toThrow('no timer scheduled');
  });

  it.each(['warm-up', 'skipped:busy-in-act', 'handoff-not-eligible:hold-release-debounce', 'handoff-not-eligible:held', 'skipped:operator-held'])(
    '%s every time: three re-offers from the per-head budget, then left to the watcher', async (reason) => {
      const s = setup({ views: { 1: view(sha('a')) } });
      const calls: number[] = [];
      s.svc.setMergeHandoff(async (rec) => { calls.push(rec.pr); return { acted: false, reason }; });
      expect((await s.svc.request(1)).ok).toBe(true);
      await s.finish(0, ok(record({ pr: 1, headSha: sha('a') })));
      for (const ms of [45_000, 240_000, 360_000]) await s.fireTimer(ms);
      expect(calls).toEqual([1, 1, 1, 1]);
      expect(s.auditLines().filter((l) => l.event === 'merge-handoff-retry-scheduled').map((l) => [l.attempt, l.delayMs]))
        .toEqual([[1, 45_000], [2, 240_000], [3, 360_000]]);
      const exhausted = s.auditLines().filter((l) => l.event === 'merge-handoff-retry-exhausted');
      expect(exhausted.map((l) => [l.reason, l.attempts, l.outcome])).toEqual([[reason, 3, 'left-for-watcher']]);
      for (const ms of [45_000, 240_000, 360_000]) await expect(s.fireTimer(ms)).rejects.toThrow('no timer scheduled');
      expect(calls).toHaveLength(4);
    });

  it('a hold still in force when re-offered is refused again, and the green merges once it is released', async () => {
    const s = setup({ views: { 1: view(sha('a')) } });
    const answers = [
      { acted: false, reason: 'handoff-not-eligible:held' },
      { acted: false, reason: 'handoff-not-eligible:held' },
      { acted: false, reason: 'handoff-not-eligible:hold-release-debounce' },
      { acted: true, reason: 'merged' },
    ];
    const calls: number[] = [];
    s.svc.setMergeHandoff(async (rec) => { calls.push(rec.pr); return answers.shift()!; });
    expect((await s.svc.request(1)).ok).toBe(true);
    await s.finish(0, ok(record({ pr: 1, headSha: sha('a') })));
    for (const ms of [45_000, 240_000, 360_000]) await s.fireTimer(ms);
    expect(calls).toEqual([1, 1, 1, 1]);
    expect(s.auditLines().filter((l) => l.event === 'merge-handoff-result').map((l) => l.outcome))
      .toEqual(['handoff-not-eligible:held', 'handoff-not-eligible:held', 'handoff-not-eligible:hold-release-debounce', 'merged']);
    expect(s.auditLines().filter((l) => l.event === 'merge-handoff-retry-exhausted')).toHaveLength(0);
  });

  it('an unmeasurable verify record stays a refusal: no re-offer', async () => {
    const s = setup({ views: { 1: view(sha('a')) } });
    const calls: number[] = [];
    s.svc.setMergeHandoff(async (rec) => { calls.push(rec.pr); return { acted: false, reason: 'refused:verify-record-unmeasurable' }; });
    expect((await s.svc.request(1)).ok).toBe(true);
    await s.finish(0, ok(record({ pr: 1, headSha: sha('a') })));
    expect(s.auditLines().filter((l) => l.event === 'merge-handoff-retry-scheduled')).toHaveLength(0);
    await expect(s.fireTimer(45_000)).rejects.toThrow('no timer scheduled');
    expect(calls).toEqual([1]);
  });

  it('dispatch is not held: the next queued PR starts while the re-offer waits', async () => {
    const s = setup({ views: { 1: view(sha('a')), 2: view(sha('c')) } });
    s.svc.setMergeHandoff(async () => ({ acted: false, reason: 'handoff-not-eligible:hold-release-debounce' }));
    expect((await s.svc.request(1)).ok).toBe(true);
    expect((await s.svc.request(2)).ok).toBe(true);
    await s.finish(0, ok(record({ pr: 1, headSha: sha('a') })));
    expect(s.auditLines().filter((l) => l.event === 'merge-handoff-retry-scheduled').map((l) => l.pr)).toEqual([1]);
    expect(s.spawned).toHaveLength(2);
    expect(s.inputOf(1)).toMatchObject({ pr: 2, headSha: sha('c') });
  });
});
it('ops waits through red then reoffers',async()=>{
 const s=setup({views:{1:view(sha('a'))}});let n=0;
 s.svc.setMergeHandoff(async()=>++n===1?{acted:false,reason:'warm-up'}:{acted:true,reason:'merged'});
 await s.svc.request(1);await s.finish(0,ok(record({pr:1,headSha:sha('a')})));
 await s.goRed(sha('9'),true);await s.fireTimer(45000);expect(n).toBe(1);
 expect(s.auditLines().some(l=>l.event==='merge-handoff-retry-waiting-main-green')).toBe(true);
 await mainGoesGreen(s,sha('b'));expect(n).toBe(2);
});
it('ops exhaustion survives green recovery',async()=>{
 const s=setup({views:{1:view(sha('a'))}});let n=0;
 s.svc.setMergeHandoff(async()=>{n++;return {acted:false,reason:'warm-up'}});
 await s.svc.request(1);await s.finish(0,ok(record({pr:1,headSha:sha('a')})));
 for(const ms of [45000,240000,360000])await s.fireTimer(ms);
 await mainGoesGreen(s,sha('b'));expect(n).toBe(4);
});
