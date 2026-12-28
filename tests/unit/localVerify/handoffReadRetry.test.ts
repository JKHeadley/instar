// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * current-base-read-retry (#4661, 12 Dec 2026). A green verified on current main whose merge
 * hand-off failed on a READ before any merge attempt keeps its green, releases the hold, and is
 * offered once more on the next successful status reconciliation of its head — never a new
 * verification, at most one extra attempt per PR/head across every transient cause, bounded in
 * time, coalesced, and invalidated by a lease change or a newer record.
 *
 * The replay: Studio accepted #4661 on current main at 00:19:28, a read failed at 00:19:37, the
 * watcher refused at 00:19:54, and GitHub's settings recovered at 00:21:16 (82 s later).
 * Real fs in a temp state dir; the child process, gh and the clock are fakes.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { mergeHoldPath } from '../../../src/core/PlannedRestartVerifyGuard.js';
import { LocalVerifyService, type LocalVerifyServiceSeams, type MergeHandoffResult, type PrView } from '../../../src/localVerify/LocalVerifyService.js';
import { HANDOFF_READ_RETRY, HandoffReadRetryStore, RETRYABLE_HANDOFF_READ_REASONS, isRetryableHandoffReadFailure } from '../../../src/localVerify/handoffReadRetry.js';
import { computePolicyHash } from '../../../src/localVerify/policy.js';
import type { LocalVerifyRecord } from '../../../src/localVerify/record.js';
import type { VerifyRunResult } from '../../../src/localVerify/orchestrator.js';

const REPO = 'JKHeadley/instar';
const sha = (c: string) => c.repeat(40);
const SEC = 1000;
const MIN = 60 * SEC;
const HEAD = sha('a');
const MAIN = sha('b');
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'handoffReadRetry.test.ts' }); });

function record(over: Partial<LocalVerifyRecord> = {}): LocalVerifyRecord {
  return {
    repo: REPO, pr: 4661, headSha: HEAD, baseSha: MAIN, baseRefName: 'main', mergeTree: sha('d'),
    lanes: [{ name: 'unit', gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 }],
    nodeVersion: 'v24', machineId: 'm1', startedAt: '2026-12-13T08:00:00.000Z', finishedAt: '2026-12-13T08:19:19.000Z',
    outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
    verifierVersion: '1.0.0', policyHash: computePolicyHash(), ...over,
  };
}
const ok = (r: LocalVerifyRecord): VerifyRunResult => ({ kind: 'record', record: r, reasons: [], overlaps: [], keptWorktree: null });
const view = (head: string, base: string = MAIN): PrView => ({
  author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: head, baseRefName: 'main', baseRefOid: base,
  title: 'fix: handoff', body: 'nothing about the check', files: [{ path: 'src/core/Foo.ts' }],
});

function setup(opts: { stateDir?: string; startAt?: string } = {}) {
  const stateDir = opts.stateDir ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvreadretry-')));
  if (!opts.stateDir) {
    dirs.push(stateDir);
    fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({
      v: 1, machineId: 'm1', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-12-13T00:00:00.000Z',
    }));
  }
  const views: Record<number, PrView> = { 4661: view(HEAD) };
  const spawned: Array<{ inputPath: string; resultPath: string; resolve: (x: { status: number | null; signal: string | null }) => void }> = [];
  const timers: Array<{ fn: () => void; ms: number }> = [];
  let t = Date.parse(opts.startAt ?? '2026-12-13T08:19:19.000Z');
  /** Each live-main read: a sha, null for a failed read, or a function run at the read (to race ownership with it). */
  const mainReads: Array<string | null | (() => string | null)> = [];
  /** Authoritative main once the scripted reads run out; moveMain moves it and the PR view together. */
  const main = { sha: MAIN };
  const seams: LocalVerifyServiceSeams = {
    prView: async (pr) => views[pr] ?? null,
    isPrOpen: async () => true,
    baseHead: async () => {
      const scriptedRead = mainReads.length > 0 ? mainReads.shift()! : main.sha;
      const next = typeof scriptedRead === 'function' ? scriptedRead() : scriptedRead;
      if (next === null) throw new Error('HTTP 502');
      return next;
    },
    spawnRun: (a) => {
      let resolve!: (x: { status: number | null; signal: string | null }) => void;
      const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { resolve = r; });
      spawned.push({ inputPath: a.args[a.args.indexOf('--input') + 1], resultPath: a.args[a.args.indexOf('--result') + 1], resolve });
      return { pid: 8000 + spawned.length, exited };
    },
    isGroupAlive: () => false,
    killGroup: () => {},
    readProcessArgs: async () => null,
    foreignSuiteHolders: () => [],
    isAncestor: async () => false,
    now: () => t,
    setTimer: (fn, ms) => { timers.push({ fn, ms }); },
  };
  const svc = new LocalVerifyService({
    repo: REPO, stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/x/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'm1', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' }, nice: false,
  }, seams);
  const lease = { holds: true, epoch: 7 as number | null, holder: 'm1' as string | null };
  svc.setPeerWiring({ lease: { holdsLease: () => lease.holds, leaseEpoch: () => lease.epoch, holderMachineId: () => lease.holder } });
  const flush = async () => {
    for (let i = 0; i < 4; i++) { await new Promise((r) => setImmediate(r)); await svc.settle(); }
  };
  /** Flush until an observable outcome holds (bounded; never a sleep). */
  const until = async (cond: () => boolean, what: string) => {
    for (let i = 0; i < 25 && !cond(); i++) await flush();
    if (!cond()) throw new Error(`never observed: ${what}`);
  };
  const moveMain = (to: string) => { main.sha = to; for (const v of Object.values(views)) v.baseRefOid = to; };
  const input = (i: number) => JSON.parse(fs.readFileSync(spawned[i].inputPath, 'utf-8')) as { headSha: string; baseSha: string };
  const finish = async (i: number, result: VerifyRunResult) => {
    fs.writeFileSync(spawned[i].resultPath, JSON.stringify(result));
    spawned[i].resolve({ status: 0, signal: null });
    await flush();
  };
  const auditLines = () => fs.readFileSync(path.join(stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
  const events = (name: string) => auditLines().filter((l) => l.event === name);
  const fireTimer = async (ms: number) => {
    const i = timers.findIndex((timer) => timer.ms === ms);
    if (i < 0) throw new Error(`no timer scheduled for ${ms}ms`);
    const [timer] = timers.splice(i, 1);
    timer.fn();
    await flush();
  };
  /** One successful status reconciliation of the head whose reads began now. */
  const reconciled = async (head = HEAD, startedAt = t) => { svc.onStatusReconciled(head, startedAt); await flush(); };
  /** Verify #4661 on current main and let its hand-off run once. */
  const greenOnCurrentMain = async (reads: Array<string | null | (() => string | null)> = []) => {
    expect((await svc.request(4661)).ok).toBe(true);
    mainReads.push(...reads); // scripted only for the reads after the verify finished
    await finish(0, ok(record()));
  };
  return { svc, seams, stateDir, spawned, timers, mainReads, main, moveMain, input, until, lease, views, finish, auditLines, events, fireTimer, reconciled, greenOnCurrentMain, flush,
    advance: (ms: number) => { t += ms; }, now: () => t, at: (iso: string) => { t = Date.parse(iso); } };
}

/** A hand-off that answers from a script, recording each call and the context it got. */
function scripted(s: ReturnType<typeof setup>, answers: Array<MergeHandoffResult | Error>, enabled: () => boolean = () => true) {
  const calls: Array<{ pr: number; expectedBaseSha?: string }> = [];
  s.svc.setMergeHandoff(async (rec, ctx) => {
    calls.push({ pr: rec.pr, expectedBaseSha: ctx.expectedBaseSha });
    const a = answers.shift() ?? { acted: false, reason: 'handoff-not-eligible:not-listed' };
    if (a instanceof Error) throw a;
    return a;
  }, { enabled });
  return calls;
}

describe('HandoffReadRetryStore (bounded, coalesced, expiring)', () => {
  const store = () => {
    const audits: Record<string, unknown>[] = [];
    const timers: Array<{ fn: () => void; ms: number }> = [];
    let t = 1_000;
    const s = new HandoffReadRetryStore<string>({ now: () => t, setTimer: (fn, ms) => { timers.push({ fn, ms }); }, audit: (e) => audits.push(e) });
    const arm = (pr: number) => s.arm({ key: `${pr}:h`, pr, headSha: `h${pr}`, record: `r${pr}`, reason: 'current-base-main-unreadable', expectedBaseSha: MAIN,
      requireCurrentBase: true, handoffStartedAt: t, leaseEpoch: 1, leaseHolder: 'm1' });
    return { s, audits, timers, arm, advance: (ms: number) => { t += ms; } };
  };

  it('the retryable set is exactly the transient reads before any merge call', () => {
    expect([...RETRYABLE_HANDOFF_READ_REASONS].sort()).toEqual(['current-base-main-unreadable', 'current-base-pins-changed', 'current-base-pr-unreadable', 'error:counterpart-unreadable', 'error:pr-unreadable',
      'handoff-held:settings-unreadable', 'handoff-not-eligible:code-owners-unverifiable', 'handoff-read-failed', 'refused:contexts-unverifiable', 'refused:stack-protection', 'refused:stacked-base-unreadable', 'refused:verify-record-unmeasurable']);
    // A missing counterpart line is a definite refusal: only its failed read is retried.
    expect(RETRYABLE_HANDOFF_READ_REASONS.has('refused:constitution-counterpart')).toBe(false);
    // Only an unread base: one that was read and had moved is a definite answer.
    expect(RETRYABLE_HANDOFF_READ_REASONS.has('refused:stacked-base-moved')).toBe(false);
    // Never retryable: anything after a merge call was sent (unconfirmed, confirmation unreadable),
    // and anything whose position relative to the merge call cannot be told (timeout, a thrown
    // hand-off, no result line, a killed run, a post-run error).
    for (const no of ['current-base-ownership-lost', 'current-base-pr-absent', 'current-base-pr-not-main', 'current-base-moved', 'refused:main-base-moved', 'timeout', 'error:handoff',
      'status-pending', 'floor-actions', 'handoff-not-eligible:held', 'stacked-base-unreadable',
      'error:merge-unconfirmed', 'error:confirm-unreadable', 'error:no-result-line', 'refused:checks-timeout', 'error:post-run', 'refused-or-unknown', 'merged', 'armed']) {
      expect(isRetryableHandoffReadFailure(no)).toBe(false);
    }
  });

  it('wakes only for a pass whose reads began at or after the arm, and only once (take coalesces)', () => {
    const k = store();
    const p = k.arm(1);
    expect(k.s.due('h1', 999)).toEqual([]);
    expect(k.s.due('h2', 1_000)).toEqual([]);
    expect(k.s.due('h1', 1_000)).toEqual([p]);
    expect(k.s.take(p)).toBe(true);
    expect(k.s.take(p)).toBe(false);
    expect(k.s.size).toBe(0);
  });

  it('expires visibly at its lifetime and on a late due() read; evicts the oldest beyond the bound', () => {
    const k = store();
    k.arm(1);
    expect(k.timers.map((x) => x.ms)).toEqual([HANDOFF_READ_RETRY.lifetimeMs]);
    k.timers[0].fn();
    expect(k.audits.map((a) => [a.event, a.why])).toEqual([['merge-handoff-read-retry-expired', 'lifetime']]);
    // Visible: the ending names the watcher it is left for, the paging it depends on, and the spent budget.
    expect(k.audits[0]).toMatchObject({ outcome: 'left-for-watcher', dependsOn: 'complete-watcher-paging', budgetSpent: true });
    expect(k.s.ended().counts.expired).toBe(1);
    expect(k.s.ended().last).toMatchObject({ pr: 1, ending: 'expired', why: 'lifetime' });
    k.arm(2);
    k.advance(HANDOFF_READ_RETRY.lifetimeMs);
    expect(k.s.due('h2', 2_000_000)).toEqual([]);
    expect(k.audits.at(-1)).toMatchObject({ event: 'merge-handoff-read-retry-expired', pr: 2 });
    for (let pr = 10; pr < 10 + HANDOFF_READ_RETRY.maxPending + 1; pr++) k.arm(pr);
    expect(k.s.size).toBe(HANDOFF_READ_RETRY.maxPending);
    expect(k.audits.at(-1)).toMatchObject({ event: 'merge-handoff-read-retry-evicted', pr: 10, why: 'capacity', budgetSpent: true });
    expect(k.s.ended().counts).toMatchObject({ expired: 2, evicted: 1 });
    expect(k.s.list().map((e) => e.pr)).not.toContain(10);
  });
});

describe('#4661 replay: a current-main hand-off that failed on a read keeps its green for one retry', () => {
  it('82-second outage: the hold is released, no new test run, and the next successful reconciliation re-offers it once', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason: 'current-base-main-unreadable' }, { acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain();
    expect(calls).toEqual([{ pr: 4661, expectedBaseSha: MAIN }]);
    expect(s.svc.mergeLine().hold).toBeNull(); // released while waiting
    expect(s.spawned).toHaveLength(1); // no new verification for a transient read failure
    expect(s.events('merge-handoff-retry-scheduled')).toEqual([expect.objectContaining({ pr: 4661, reason: 'current-base-main-unreadable', waitFor: 'status-reconciled',
      attempt: 1, maxAttempts: HANDOFF_READ_RETRY.budgetPerHead })]);
    expect(s.svc.mergeLine().readRetries).toEqual([expect.objectContaining({ pr: 4661, reason: 'current-base-main-unreadable', waitingFor: 'status-reconciled' })]);
    // Passes during the outage are not successful reconciliations: nothing is called.
    s.advance(30 * SEC);
    expect(calls).toHaveLength(1);
    // Settings recover 82 s after the refusal; that pass reconciles the head as success.
    s.advance(52 * SEC);
    await s.reconciled();
    expect(calls).toHaveLength(2);
    expect(s.events('merge-handoff-retry-ready')).toEqual([expect.objectContaining({ pr: 4661, trigger: 'status-reconciled', waitedMs: 82 * SEC })]);
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['current-base-main-unreadable', 'merged']);
    // Another pass never offers it again.
    await s.reconciled();
    expect(calls).toHaveLength(2);
    expect(s.spawned).toHaveLength(1);
  });

  it('the ready line records the time from the settings read working again to the re-offer (record only, #4707: 221 s)', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason: 'current-base-main-unreadable' }, { acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain();
    s.advance(60 * SEC);
    const readableAgain = s.now();
    s.advance(221 * SEC);
    s.svc.onStatusReconciled(HEAD, s.now(), readableAgain);
    await s.flush();
    expect(calls).toHaveLength(2);
    expect(s.events('merge-handoff-retry-ready')).toEqual([expect.objectContaining({ pr: 4661, sinceSettingsReadableMs: 221 * SEC })]);
  });

  it('the ready line leaves the field out when the settings read never failed during the hand-off', async () => {
    const s = setup();
    const before = s.now() - 3_600 * SEC; // a recovery from an older spell, before this hand-off
    scripted(s, [{ acted: false, reason: 'current-base-main-unreadable' }, { acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain();
    s.advance(30 * SEC);
    s.svc.onStatusReconciled(HEAD, s.now(), before);
    await s.flush();
    const [ready] = s.events('merge-handoff-retry-ready');
    expect(ready).toBeDefined();
    expect('sinceSettingsReadableMs' in ready).toBe(false);
  });

  it('#4707 replay (14 Dec): a main read fails, the re-offer fails on an unclassified checks read, the next re-offer merges', async () => {
    const s = setup();
    const calls = scripted(s, [
      { acted: false, reason: 'current-base-main-unreadable' },
      { acted: false, reason: 'refused:contexts-unverifiable', detail: 'unclassified-read-error' },
      { acted: true, reason: 'merged' },
    ]);
    await s.greenOnCurrentMain();
    s.advance(4 * MIN);
    await s.reconciled();
    expect(calls).toHaveLength(2);
    s.advance(5 * MIN);
    await s.reconciled();
    expect(calls).toHaveLength(3);
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['current-base-main-unreadable', 'refused:contexts-unverifiable', 'merged']);
    expect(s.events('merge-handoff-retry-scheduled').map((l) => [l.reason, l.attempt, l.waitFor])).toEqual([
      ['current-base-main-unreadable', 1, 'status-reconciled'], ['refused:contexts-unverifiable', 2, 'status-reconciled']]);
    expect(s.spawned).toHaveLength(1); // never a new test run
  });

  it.each([['http-status:403'], ['http-status:404'], [undefined]])('a merge-script read failure with category %s (a definite answer, or none) is never re-offered, as on main', async (detail) => {
    for (const reason of ['refused:contexts-unverifiable', 'error:pr-unreadable', 'refused:verify-record-unmeasurable', 'refused:stack-protection']) {
      const s = setup();
      const calls = scripted(s, [{ acted: false, reason, ...(detail ? { detail } : {}) }, { acted: true, reason: 'merged' }]);
      await s.greenOnCurrentMain();
      s.advance(SEC);
      await s.reconciled();
      expect(calls).toHaveLength(1);
      expect(s.events('merge-handoff-retry-scheduled')).toHaveLength(0);
    }
  });

  it('#4925 replay (21 Dec): the verify record could not be read, and the re-offer merges without a new run', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason: 'refused:verify-record-unmeasurable', detail: 'unclassified-read-error' }, { acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain();
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(2);
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['refused:verify-record-unmeasurable', 'merged']);
    expect(s.spawned).toHaveLength(1);
  });

  it('#5071 replay (24 Dec): GitHub did not answer which pull requests build on the branch, and the re-offer merges without a new run', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason: 'refused:stack-protection', detail: 'unclassified-read-error' }, { acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain();
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(2);
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['refused:stack-protection', 'merged']);
    expect(s.spawned).toHaveLength(1);
  });

  it('#5084 replay (24 Dec): the last base read before the merge failed for a green on current main, and the re-offer merges without a new run', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason: 'refused:stacked-base-unreadable' }, { acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain();
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(2);
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['refused:stacked-base-unreadable', 'merged']);
    expect(s.spawned).toHaveLength(1);
  });

  it('unreadable verify records stop at the shared budget of three re-offers', async () => {
    const s = setup();
    const calls = scripted(s, Array.from({ length: 6 }, () => ({ acted: false, reason: 'refused:verify-record-unmeasurable', detail: 'unclassified-read-error' })));
    await s.greenOnCurrentMain();
    for (let i = 0; i < 5; i++) { s.advance(MIN); await s.reconciled(); }
    expect(calls).toHaveLength(1 + HANDOFF_READ_RETRY.budgetPerHead);
    expect(s.spawned).toHaveLength(1);
  });

  it('a failed opening PR read (error:pr-unreadable) is kept, and its re-offer merges', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason: 'error:pr-unreadable', detail: 'network:ETIMEDOUT' }, { acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain();
    expect(s.events('merge-handoff-result')).toEqual([expect.objectContaining({ outcome: 'error:pr-unreadable', detail: 'network:ETIMEDOUT' })]);
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(2);
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['error:pr-unreadable', 'merged']);
  });

  it.each([...RETRYABLE_HANDOFF_READ_REASONS])('a hand-off failing with %s is kept for a re-offer', async (reason) => {
    const s = setup();
    // safe-merge's own read failures carry the runner's kept category; the service's own carry none.
    const calls = scripted(s, [{ acted: false, reason, detail: 'unclassified-read-error' }, { acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain();
    expect(s.events('merge-handoff-retry-scheduled').map((l) => l.reason)).toEqual([reason]);
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(2);
    expect(s.spawned).toHaveLength(1);
  });

  it.each([
    ['current-base-pr-absent'], ['current-base-pr-not-main'], ['floor-actions'], ['refused:code-owner-review'], ['stacked-base-unreadable'],
  ])('%s is a real answer: not kept, no new test run', async (reason) => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason }]);
    await s.greenOnCurrentMain();
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(1);
    expect(s.events('merge-handoff-retry-scheduled')).toHaveLength(0);
    expect(s.svc.mergeLine().readRetries).toEqual([]);
  });

  // A hold was a real answer here until 19 Dec. A hold usually ends minutes later (#4807 was held
  // at 11:44:37 and released at 11:44:43), so it is now a merger-not-ready answer (Chief 527d9581):
  // a timed re-offer that asks the merger again, so a hold still in force is refused again. It is
  // not kept for the read retry and starts no new test run. strandedGreenReoffer.test.ts covers the schedule.
  it('handoff-not-eligible:held is re-offered after 45 s against the live hold: not a read retry, no new test run', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason: 'handoff-not-eligible:held' }]);
    await s.greenOnCurrentMain();
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(1);
    expect(s.events('merge-handoff-retry-scheduled').map((l) => [l.reason, l.delayMs])).toEqual([['handoff-not-eligible:held', 45_000]]);
    expect(s.svc.mergeLine().readRetries).toEqual([]);
    expect(s.spawned).toHaveLength(1);
  });

  it.each([
    ['error:merge-unconfirmed'], ['error:confirm-unreadable'], ['error:no-result-line'], ['refused:checks-timeout'], ['error:post-run'],
  ])('%s (after a merge call, or position unknown) is never re-offered, even with acted false', async (reason) => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason, detail: 'unclassified-read-error' }, { acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain();
    s.advance(SEC);
    await s.reconciled();
    s.advance(MIN);
    await s.reconciled();
    expect(calls).toHaveLength(1);
    expect(s.events('merge-handoff-retry-scheduled')).toHaveLength(0);
    expect(s.svc.mergeLine().readRetries).toEqual([]);
  });

  it('a thrown hand-off (ambiguous execution) is never retried', async () => {
    const s = setup();
    const calls = scripted(s, [new Error('watcher crashed mid-attempt')]);
    await s.greenOnCurrentMain();
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(1);
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['error:handoff']);
    expect(s.events('merge-handoff-retry-scheduled')).toHaveLength(0);
  });

  it('a proven moved main follows the existing stale-base policy: exactly one fresh verify on the new main, not the read retry', async () => {
    const s = setup();
    const MOVED = sha('c');
    let calls = 0;
    // The watcher reads main, sees it moved, and answers current-base-moved: authoritative main and
    // the PR view move together and stay moved through admission and spawn.
    s.svc.setMergeHandoff(async () => { calls++; s.moveMain(MOVED); return { acted: false, reason: 'current-base-moved' }; }, { enabled: () => true });
    await s.greenOnCurrentMain();
    await s.until(() => s.spawned.length === 2, 'the replacement verify spawned');
    expect(calls).toBe(1);
    expect(s.events('merge-handoff-current-base-declined').map((l) => l.reason)).toEqual(['current-base-moved']);
    expect(s.events('merge-handoff-stale-base-reverify')).toEqual([expect.objectContaining({ pr: 4661, headSha: HEAD })]);
    expect(s.input(1)).toMatchObject({ headSha: HEAD, baseSha: MOVED });
    expect(s.events('merge-handoff-retry-scheduled')).toHaveLength(0);
    expect(s.svc.mergeLine().readRetries).toEqual([]);
    // Later passes add nothing: exactly one replacement.
    s.advance(SEC);
    await s.reconciled();
    await s.reconciled();
    expect(s.spawned).toHaveLength(2);
    expect(calls).toBe(1);
  });

  it('keeps the front mark and blocks local and peer picks while stale admission is pending (#4768)', async () => {
    const s = setup();
    s.svc.setQueueControlsEnabled(() => true);
    s.views[4765] = view(sha('d'));
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    let reading = false;
    s.svc.setMergeHandoff(async () => {
      s.moveMain(sha('c'));
      const read = s.seams.prView;
      s.seams.prView = async pr => {
        if (pr === 4661) { reading = true; await pending; }
        return read(pr);
      };
      return { acted: false, reason: 'current-base-moved' };
    }, { enabled: () => true });
    expect((await s.svc.request(4661)).ok).toBe(true);
    expect(await s.svc.operatorFront({pr:4661, by:'test', reason:'priority retry'})).toMatchObject({ok:true});
    expect((await s.svc.request(4765)).ok).toBe(true);
    await s.finish(0, ok(record()));
    // The declined hand-off's one re-offer (#4914) runs first, under its own merge hold (no pick meanwhile).
    await s.until(() => reading, 'the stale admission reads the PR');
    const state = s.svc as unknown as {
      queue: Array<{pr:number}>;
      dispatchable(entry:unknown, held:Set<number>, peer:string):boolean;
    };
    expect(s.spawned).toHaveLength(1);
    const waiting = state.queue.find(e => e.pr === 4765);
    expect(waiting).toBeDefined();
    expect(state.dispatchable(waiting,new Set<number>(),'peer1')).toBe(false);
    expect(s.svc.operatorQueue()?.fronted.map(f => f.pr)).toEqual([4661]);
    release();
    await s.until(() => s.spawned.length === 2, 'the priority repair starts first');
    expect(s.input(1)).toMatchObject({headSha:HEAD,baseSha:sha('c')});
    expect(s.events('operator-front-ended')).toEqual([]);
    expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(1);
    s.svc.shutdown();
  });

  it('a watcher-reported move on an unchanged main reuses the record: one re-offer, then no new verify, no read retry', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason: 'current-base-moved' }, { acted: false, reason: 'current-base-moved' }]);
    await s.greenOnCurrentMain();
    await s.until(() => s.events('merge-handoff-stale-base-reverify').length === 1, 'the stale-base request answered');
    expect(calls).toHaveLength(2);
    expect(s.events('merge-handoff-moved-base-reoffer')).toHaveLength(1);
    expect(s.events('merge-handoff-stale-base-reverify')).toEqual([expect.objectContaining({ pr: 4661, result: 'recorded' })]);
    expect(s.spawned).toHaveLength(1);
    expect(s.events('merge-handoff-retry-scheduled')).toHaveLength(0);
  });
});

describe('each read on the service side', () => {
  it('initial preparation: a failed first live-main read keeps the green (no hand-off, no new test run), then retries', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain([null]);
    expect(calls).toHaveLength(0);
    expect(s.svc.mergeLine().hold).toBeNull();
    expect(s.events('merge-handoff-main-base-unreadable').map((l) => l.stage)).toEqual(['first-read']);
    expect(s.events('merge-handoff-stale-base')).toHaveLength(0);
    expect(s.spawned).toHaveLength(1);
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toEqual([{ pr: 4661, expectedBaseSha: MAIN }]);
  });

  it('initial preparation: a failed stability read is the same transient failure', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain([MAIN, null]);
    expect(s.events('merge-handoff-main-base-unreadable').map((l) => l.stage)).toEqual(['stability-read']);
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(1);
  });

  it('the pre-hand-off recheck: an unreadable main is current-base-main-unreadable, never refused:main-base-moved', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain([MAIN, MAIN, null]);
    expect(calls).toHaveLength(0);
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['current-base-main-unreadable']);
    expect(s.events('merge-handoff-current-base-declined')).toHaveLength(0);
    expect(s.spawned).toHaveLength(1);
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(1);
  });

  it('the pre-hand-off recheck: a main moved by a real change is refused:main-base-moved, re-offered once, then one fresh verify', async () => {
    const s = setup();
    const MOVED = sha('c');
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain([MAIN, MAIN, () => { s.moveMain(MOVED); return MOVED; }]);
    await s.until(() => s.spawned.length === 2, 'the fresh verify spawned');
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['refused:main-base-moved']);
    expect(s.events('merge-handoff-moved-base-reoffer')).toHaveLength(1);
    expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(1);
    expect(s.input(1)).toMatchObject({ headSha: HEAD, baseSha: MOVED });
    expect(calls).toHaveLength(0);
    expect(s.events('merge-handoff-retry-scheduled')).toHaveLength(0);
  });

  it('the pre-hand-off recheck: a move seen only at the final read, main then unchanged: the one re-offer merges, no new run', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain([MAIN, MAIN, sha('c')]);
    await s.until(() => calls.length === 1, 'the re-offer reached the merger');
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['refused:main-base-moved', 'merged']);
    expect(s.spawned).toHaveLength(1);
  });
});

describe('bounds: three re-offers per head, shared budget, persistent failure, expiry', () => {
  it('persistent failure: three re-offers across mixed read causes, then the fourth refusal is left for the watcher (no fifth call, no new test run)', async () => {
    const s = setup();
    const calls = scripted(s, [
      { acted: false, reason: 'handoff-read-failed' },
      { acted: false, reason: 'refused:contexts-unverifiable', detail: 'unclassified-read-error' },
      { acted: false, reason: 'error:pr-unreadable', detail: 'unclassified-read-error' },
      { acted: false, reason: 'current-base-main-unreadable' },
      { acted: true, reason: 'merged' },
    ]);
    await s.greenOnCurrentMain();
    for (let i = 0; i < 4; i++) { s.advance(MIN); await s.reconciled(); }
    expect(calls).toHaveLength(4);
    expect(s.events('merge-handoff-retry-scheduled').map((l) => [l.reason, l.attempt, l.maxAttempts])).toEqual([
      ['handoff-read-failed', 1, 3], ['refused:contexts-unverifiable', 2, 3], ['error:pr-unreadable', 3, 3]]);
    expect(s.events('merge-handoff-retry-exhausted')).toEqual([expect.objectContaining({ pr: 4661, reason: 'current-base-main-unreadable', attempts: 3,
      outcome: 'left-for-watcher', dependsOn: 'complete-watcher-paging', budgetSpent: true })]);
    expect(s.svc.mergeLine().readRetryEnded.counts.exhausted).toBe(1);
    expect(s.spawned).toHaveLength(1);
  });

  it('the budget is shared with the CI-context retry; its 30 s timer is only ever the first re-offer', async () => {
    const s = setup();
    const calls = scripted(s, [
      { acted: false, reason: 'refused:contexts-unverifiable', detail: 'http-status:503' },
      { acted: false, reason: 'refused:contexts-unverifiable', detail: 'http-status:503' },
      { acted: true, reason: 'merged' },
    ]);
    await s.greenOnCurrentMain();
    await s.fireTimer(30_000); // attempt 1: the CI-context timer
    expect(calls).toHaveLength(2); // attempt 2 waits for a successful reconciliation, not a timer
    s.advance(30_000);
    await s.flush();
    expect(calls).toHaveLength(2);
    expect(s.events('merge-handoff-retry-scheduled').map((l) => [l.attempt, l.delayMs ?? null, l.waitFor ?? null])).toEqual([[1, 30_000, null], [2, null, 'status-reconciled']]);
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(3);
    expect(s.events('merge-handoff-result').map((l) => l.outcome).at(-1)).toBe('merged');
  });

  it('22 Dec replay: GitHub answers again 26 minutes after the failed read, and the kept green merges with no new test run', async () => {
    const s = setup();
    const calls = scripted(s, [
      { acted: false, reason: 'current-base-main-unreadable' },
      { acted: true, reason: 'merged' },
    ]);
    await s.greenOnCurrentMain();
    s.advance(26 * MIN);
    await s.reconciled();
    expect(calls).toHaveLength(2);
    expect(s.events('merge-handoff-result').map((l) => l.outcome).at(-1)).toBe('merged');
    expect(s.events('merge-handoff-read-retry-expired')).toEqual([]);
    expect(s.spawned).toHaveLength(1);
  });

  it('expires visibly at its lifetime when no successful reconciliation came', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason: 'handoff-held:settings-unreadable' }]);
    await s.greenOnCurrentMain();
    s.advance(HANDOFF_READ_RETRY.lifetimeMs);
    await s.fireTimer(HANDOFF_READ_RETRY.lifetimeMs);
    expect(s.events('merge-handoff-read-retry-expired')).toEqual([expect.objectContaining({ pr: 4661, why: 'lifetime', outcome: 'left-for-watcher',
      dependsOn: 'complete-watcher-paging', budgetSpent: true })]);
    await s.reconciled();
    expect(calls).toHaveLength(1);
    expect(s.svc.mergeLine().readRetries).toEqual([]);
    expect(s.svc.mergeLine().readRetryEnded).toMatchObject({ counts: { expired: 1 }, leftFor: 'ordinary-watcher', dependsOn: 'complete-watcher-paging' });
  });

  it('an expired entry still spent its slot: three expiries leave the fourth read failure exhausted, never kept', async () => {
    const s = setup();
    const fail = { acted: false, reason: 'current-base-main-unreadable' };
    const calls = scripted(s, [fail, fail, fail, fail]);
    await s.greenOnCurrentMain();
    for (let i = 0; i < 3; i++) {
      s.advance(HANDOFF_READ_RETRY.lifetimeMs);
      await s.fireTimer(HANDOFF_READ_RETRY.lifetimeMs);
      // The same record offered again (e.g. the health re-offer) fails on a read again.
      (s.svc as unknown as { offerMerge(r: LocalVerifyRecord, requireCurrentBase?: boolean): void }).offerMerge(record(), true);
      await s.flush();
    }
    expect(calls).toHaveLength(4);
    expect(s.events('merge-handoff-retry-scheduled').map((l) => l.attempt)).toEqual([1, 2, 3]);
    expect(s.events('merge-handoff-retry-exhausted')).toEqual([expect.objectContaining({ attempts: 3 })]);
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(4);
    expect(s.spawned).toHaveLength(1);
  });
});

describe('a failed rule-book read (error:counterpart-unreadable, #4840, 20 Dec)', () => {
  const unreadable = (): MergeHandoffResult => ({ acted: false, reason: 'error:counterpart-unreadable' }); // the runner keeps no category for it

  it('is kept without a category, and its re-offer merges with no new test run', async () => {
    const s = setup();
    const calls = scripted(s, [unreadable(), { acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain();
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(2);
    expect(s.spawned).toHaveLength(1);
  });

  it('main moved before the re-offer: the merger is not called again and one fresh verify runs on the new main', async () => {
    const s = setup();
    const MOVED = sha('c');
    const calls = scripted(s, [unreadable(), { acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain();
    s.moveMain(MOVED);
    s.advance(SEC);
    await s.reconciled();
    await s.until(() => s.spawned.length === 2, 'the fresh verify spawned');
    expect(calls).toHaveLength(1);
    expect(s.input(1)).toMatchObject({ headSha: HEAD, baseSha: MOVED });
  });

  it('keeps failing: three re-offers, then it is left for the watcher', async () => {
    const s = setup();
    const calls = scripted(s, [unreadable(), unreadable(), unreadable(), unreadable(), { acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain();
    for (let i = 0; i < 4; i++) { s.advance(MIN); await s.reconciled(); }
    expect(calls).toHaveLength(4);
    expect(s.events('merge-handoff-retry-exhausted')).toEqual([expect.objectContaining({ reason: 'error:counterpart-unreadable', attempts: 3 })]);
    expect(s.spawned).toHaveLength(1);
  });
});

describe('races, invalidation and late answers', () => {
  it('a recovery that raced the failure is not lost: a pass that read before the failure does not wake it, the next one does', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason: 'current-base-main-unreadable' }, { acted: true, reason: 'merged' }]);
    const passStartedBeforeFailure = s.now() - SEC;
    await s.greenOnCurrentMain();
    await s.reconciled(HEAD, passStartedBeforeFailure);
    expect(calls).toHaveLength(1);
    s.advance(MIN);
    await s.reconciled();
    expect(calls).toHaveLength(2);
  });

  it('a reconciliation that lands while the failing hand-off is still settling (before the green is kept) is not lost: the next pass wakes it', async () => {
    const s = setup();
    const calls: number[] = [];
    s.svc.setMergeHandoff(async (rec) => {
      calls.push(rec.pr);
      if (calls.length === 1) {
        s.svc.onStatusReconciled(HEAD, s.now()); // the racing pass: nothing kept yet, so a no-op
        return { acted: false, reason: 'handoff-held:settings-unreadable' };
      }
      return { acted: true, reason: 'merged' };
    }, { enabled: () => true });
    await s.greenOnCurrentMain();
    expect(calls).toHaveLength(1);
    expect(s.svc.mergeLine().readRetries).toHaveLength(1);
    s.advance(MIN);
    await s.reconciled();
    expect(calls).toHaveLength(2);
    expect(s.spawned).toHaveLength(1);
  });

  it('concurrent wakes (the pass and a success post) coalesce into one attempt', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason: 'current-base-main-unreadable' }, { acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain();
    s.advance(SEC);
    s.svc.onStatusReconciled(HEAD, s.now());
    s.svc.onStatusReconciled(HEAD, s.now());
    await s.flush();
    expect(calls).toHaveLength(2);
    expect(s.events('merge-handoff-retry-ready')).toHaveLength(1);
  });

  it('a lost or changed lease invalidates the kept green', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason: 'current-base-main-unreadable' }]);
    await s.greenOnCurrentMain();
    s.lease.epoch = 8;
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(1);
    expect(s.events('merge-handoff-read-retry-invalidated').map((l) => l.why)).toEqual(['lease-changed']);
  });

  it('a newer record for the PR (changed head) supersedes the kept green', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason: 'current-base-main-unreadable' }]);
    await s.greenOnCurrentMain();
    (s.svc as unknown as { index: Map<string, LocalVerifyRecord> }).index.set('pr4661-newer',
      record({ headSha: sha('f'), outcome: 'failure', finishedAt: '2026-12-13T08:30:00.000Z' }));
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(1);
    expect(s.events('merge-handoff-read-retry-invalidated').map((l) => l.why)).toEqual(['superseded']);
  });

  it('a closed gate defers (audited once) and the next successful pass after it opens re-offers', async () => {
    const s = setup();
    let on = true;
    const calls = scripted(s, [{ acted: false, reason: 'current-base-main-unreadable' }, { acted: true, reason: 'merged' }], () => on);
    await s.greenOnCurrentMain();
    on = false;
    s.advance(SEC);
    await s.reconciled();
    await s.reconciled();
    expect(s.events('merge-handoff-read-retry-deferred').map((l) => l.why)).toEqual(['merge-line-off']);
    on = true;
    await s.reconciled();
    expect(calls).toHaveLength(2);
  });

  it('a late answer after the hold timed out never arms a retry', async () => {
    const s = setup();
    let answer!: (r: MergeHandoffResult) => void;
    const calls: number[] = [];
    s.svc.setMergeHandoff(async (rec) => { calls.push(rec.pr); return new Promise<MergeHandoffResult>((r) => { answer = r; }); });
    await s.greenOnCurrentMain();
    await s.fireTimer(30 * MIN);
    answer({ acted: false, reason: 'current-base-main-unreadable' });
    await s.flush();
    expect(s.events('merge-handoff-late-answer').map((l) => l.outcome)).toEqual(['current-base-main-unreadable']);
    expect(s.events('merge-handoff-retry-scheduled')).toHaveLength(0);
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(1);
  });

  it('a restart drops the kept green: the new server holds nothing to retry', async () => {
    const s = setup();
    scripted(s, [{ acted: false, reason: 'current-base-main-unreadable' }]);
    await s.greenOnCurrentMain();
    expect(s.svc.mergeLine().readRetries).toHaveLength(1);
    s.svc.shutdown();
    const s2 = setup({ stateDir: s.stateDir });
    const calls = scripted(s2, [{ acted: true, reason: 'merged' }]);
    await s2.svc.boot();
    expect(s2.svc.mergeLine().readRetries).toEqual([]);
    s2.advance(SEC);
    await s2.reconciled();
    expect(calls).toHaveLength(0);
  });
});

/**
 * r1 (Chief f86afa3e): the retry used to wait while ANY verify was in flight, starting or being
 * dispatched. On 13 Dec a local main confirmation ran from 00:13:50 PT past 00:29:54, so the kept
 * #4661 green expired unoffered. The ordinary hand-off runs beside a running check; so does the retry.
 */
type Internals = {
  enqueueMain(sha: string, why: 'head-changed' | 'rerun', mustRun?: boolean): void;
  pump(): void;
  complete(r: LocalVerifyRecord, source: 'run' | 'derived' | 'peer'): LocalVerifyRecord | null;
  mergeHold: { pr: number; headSha: string; since: number } | null;
  starting: unknown;
  dispatching: unknown;
};
const internals = (s: ReturnType<typeof setup>) => s.svc as unknown as Internals;

describe('#4661 replay with a real parked local main confirmation (r1)', () => {
  it('main runs 00:13:50 to past 00:29:54; peer green 00:19:19, read fails 00:19:54, settings recover 00:21:16: exactly one hand-off while main still runs', async () => {
    const s = setup({ startAt: '2026-12-13T08:13:50.000Z' }); // 00:13:50 PT
    const calls: string[] = [];
    s.svc.setMergeHandoff(async (rec) => {
      calls.push(new Date(s.now()).toISOString());
      if (calls.length === 1) { s.at('2026-12-13T08:19:54.000Z'); return { acted: false, reason: 'current-base-main-unreadable' }; }
      return { acted: true, reason: 'merged' };
    }, { enabled: () => true });
    // The local main confirmation starts and stays running (its child never exits in this test).
    internals(s).enqueueMain(MAIN, 'rerun');
    internals(s).pump();
    await s.flush();
    expect(s.spawned).toHaveLength(1);
    expect(s.svc.snapshot().inFlight).toMatchObject({ kind: 'main', headSha: MAIN });
    // 00:19:19 the peer's green for #4661 arrives; its hand-off fails on the live main read at 00:19:54.
    s.at('2026-12-13T08:19:19.000Z');
    internals(s).complete(record({ machineId: 'm2' }), 'peer');
    await s.flush();
    expect(calls).toHaveLength(1);
    expect(s.events('merge-handoff-retry-scheduled')).toHaveLength(1);
    expect(s.svc.mergeLine().hold).toBeNull();
    // 00:21:16 settings recover and a successful reconciliation of the head wakes the retry, with main still running.
    s.at('2026-12-13T08:21:16.000Z');
    await s.reconciled();
    expect(calls).toHaveLength(2);
    expect(s.events('merge-handoff-read-retry-deferred')).toHaveLength(0);
    expect(s.events('merge-handoff-retry-ready')).toEqual([expect.objectContaining({ pr: 4661, waitedMs: 82 * SEC })]);
    expect(s.svc.snapshot().inFlight).toMatchObject({ kind: 'main', headSha: MAIN }); // the running check was not cancelled
    // Later wakes, past 00:29:54 with main still running: no duplicate, no second verification.
    for (const iso of ['2026-12-13T08:22:16.000Z', '2026-12-13T08:29:55.000Z', '2026-12-13T08:31:00.000Z']) {
      s.at(iso);
      await s.reconciled();
    }
    expect(calls).toHaveLength(2);
    expect(s.spawned).toHaveLength(1);
    expect(s.svc.snapshot().queue.filter((e) => e.pr === 4661)).toEqual([]);
    expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(0);
    expect(s.svc.snapshot().inFlight).toMatchObject({ kind: 'main' });
  });

  it.each([['starting'], ['dispatching']] as const)('a verify %s at the wake does not defer the retry (the race resolves to one hand-off)', async (field) => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason: 'current-base-main-unreadable' }, { acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain();
    const marker = { pr: 4700, headSha: sha('e'), kind: 'pr' };
    internals(s)[field] = marker;
    s.advance(SEC);
    s.svc.onStatusReconciled(HEAD, s.now());
    s.svc.onStatusReconciled(HEAD, s.now()); // a concurrent second wake in the same race
    await s.flush();
    expect(calls).toHaveLength(2);
    expect(s.events('merge-handoff-retry-ready')).toHaveLength(1);
    expect(internals(s)[field]).toBe(marker); // the start or dispatch is untouched
  });

  it('a competing merge hold defers it (never clears or fights the other hold); the next wake after release hands it off once', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: false, reason: 'current-base-main-unreadable' }, { acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain();
    const other = { pr: 4700, headSha: sha('e'), since: s.now() };
    internals(s).mergeHold = other;
    s.advance(SEC);
    await s.reconciled();
    await s.reconciled();
    expect(calls).toHaveLength(1);
    expect(internals(s).mergeHold).toBe(other);
    expect(s.events('merge-handoff-read-retry-deferred').map((l) => l.why)).toEqual(['hold-active']);
    expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(0);
    internals(s).mergeHold = null;
    await s.reconciled();
    await s.reconciled();
    expect(calls).toHaveLength(2);
    expect(s.spawned).toHaveLength(1);
  });
});

describe('main reads: ownership loss is not a moved main (r1)', () => {
  it('first read fails while the lease is lost: no fresh verify, no retry, hold released', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain([() => { s.lease.holds = false; return null; }]);
    expect(calls).toHaveLength(0);
    expect(s.events('merge-handoff-ownership-lost')).toEqual([expect.objectContaining({ pr: 4661, why: 'lease-lost', action: 'none' })]);
    expect(s.events('merge-handoff-stale-base')).toHaveLength(0);
    expect(s.events('merge-handoff-retry-scheduled')).toHaveLength(0);
    expect(s.svc.mergeLine().hold).toBeNull();
    await s.flush();
    expect(s.spawned).toHaveLength(1);
  });

  it('first read fails after another owner took the hold: that hold is kept, nothing is requested', async () => {
    const s = setup();
    scripted(s, [{ acted: true, reason: 'merged' }]);
    const other = { pr: 4700, headSha: sha('e'), since: 0 };
    await s.greenOnCurrentMain([() => { internals(s).mergeHold = other; return null; }]);
    expect(internals(s).mergeHold).toBe(other);
    expect(s.events('merge-handoff-ownership-lost').map((l) => l.why)).toEqual(['hold-lost']);
    expect(s.events('merge-handoff-stale-base')).toHaveLength(0);
    expect(s.spawned).toHaveLength(1);
  });

  it('stability read races a lease change: ownership lost, not stale-base', async () => {
    const s = setup();
    scripted(s, [{ acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain([MAIN, () => { s.lease.epoch = 8; return null; }]);
    expect(s.events('merge-handoff-ownership-lost').map((l) => l.why)).toEqual(['lease-lost']);
    expect(s.events('merge-handoff-main-base-unreadable')).toHaveLength(0);
    expect(s.events('merge-handoff-stale-base')).toHaveLength(0);
    expect(s.spawned).toHaveLength(1);
  });

  it('a proven moved main in the stability read still follows the stale-base repair', async () => {
    const s = setup();
    scripted(s, [{ acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain([MAIN, sha('c')]);
    expect(s.events('merge-handoff-stale-base')).toHaveLength(1);
    expect(s.events('merge-handoff-ownership-lost')).toHaveLength(0);
  });

  it('pre-hand-off recheck fails while the lease changes: current-base-ownership-lost, no repair, no retry', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain([MAIN, MAIN, () => { s.lease.epoch = 8; return null; }]);
    expect(calls).toHaveLength(0);
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['current-base-ownership-lost']);
    expect(s.events('merge-handoff-current-base-declined')).toHaveLength(0);
    expect(s.events('merge-handoff-retry-scheduled')).toHaveLength(0);
    expect(s.svc.mergeLine().hold).toBeNull();
    expect(s.spawned).toHaveLength(1);
  });

  it('pre-hand-off recheck reads the same main after a pins change: kept for the budgeted retry, not repaired', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain([MAIN, MAIN, () => {
      (s.svc as unknown as { mainCreditGeneration: number }).mainCreditGeneration++;
      return MAIN;
    }]);
    expect(calls).toHaveLength(0);
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['current-base-pins-changed']);
    expect(s.events('merge-handoff-current-base-declined')).toHaveLength(0);
    expect(s.events('merge-handoff-retry-scheduled').map((l) => l.reason)).toEqual(['current-base-pins-changed']);
    s.advance(SEC);
    await s.reconciled();
    expect(calls).toHaveLength(1);
    expect(s.spawned).toHaveLength(1);
  });

  it('pre-hand-off recheck reads a main moved by a real change: refused:main-base-moved, then one fresh verify and no merge', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain([MAIN, MAIN, () => { s.moveMain(sha('c')); return sha('c'); }]);
    await s.until(() => s.spawned.length === 2, 'the fresh verify spawned');
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['refused:main-base-moved']);
    expect(s.events('merge-handoff-current-base-declined').map((l) => l.reason)).toEqual(['refused:main-base-moved']);
    expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(1);
    expect(calls).toHaveLength(0);
  });
});

/**
 * r2 (Chief 4e014ba9, Turns 08468f13; screen 908): ownership is sampled AFTER the final main read,
 * immediately before acting, never before the await. A holder or epoch replaced while a read is
 * pending wins over an unreadable, unchanged or moved main: no watcher call, no retry, no new
 * verify, no repair, and no other owner's hold released.
 */
describe('ownership sampled after the final await (r2)', () => {
  const MOVED = sha('c');
  const noStaleOwnerAction = (s: ReturnType<typeof setup>) => {
    expect(s.events('merge-handoff-stale-base')).toHaveLength(0);
    expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(0);
    expect(s.events('merge-handoff-current-base-declined')).toHaveLength(0);
    expect(s.events('merge-handoff-retry-scheduled')).toHaveLength(0);
    expect(s.svc.mergeLine().readRetries).toEqual([]);
    expect(s.spawned).toHaveLength(1);
  };

  it.each([
    ['epoch replaced, same main', (s: ReturnType<typeof setup>) => { s.lease.epoch = 8; return MAIN; }],
    ['holder replaced, same main', (s: ReturnType<typeof setup>) => { s.lease.holder = 'm2'; return MAIN; }],
    ['epoch replaced, moved main', (s: ReturnType<typeof setup>) => { s.lease.epoch = 8; s.moveMain(MOVED); return MOVED; }],
    ['holder replaced, moved main', (s: ReturnType<typeof setup>) => { s.lease.holder = 'm2'; s.moveMain(MOVED); return MOVED; }],
  ])('pre-hand-off recheck, %s while the read is pending: current-base-ownership-lost, nothing acts', async (_name, race) => {
    const s = setup();
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain([MAIN, MAIN, () => race(s)]);
    await s.until(() => s.events('merge-handoff-result').length === 1, 'the hand-off settled');
    expect(calls).toHaveLength(0);
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['current-base-ownership-lost']);
    expect(s.svc.mergeLine().hold).toBeNull();
    noStaleOwnerAction(s);
  });

  it('pre-hand-off recheck with the lease unchanged (positive control): the watcher is called once with the proven base', async () => {
    const s = setup();
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain([MAIN, MAIN, MAIN]);
    await s.until(() => s.events('merge-handoff-result').length === 1, 'the hand-off settled');
    expect(calls).toEqual([{ pr: 4661, expectedBaseSha: MAIN }]);
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['merged']);
    expect(s.events('merge-handoff-ownership-lost')).toHaveLength(0);
  });

  it.each([
    ['epoch replaced, moved first read', (s: ReturnType<typeof setup>) => { s.lease.epoch = 8; s.moveMain(MOVED); return MOVED; }],
    ['holder replaced, moved first read', (s: ReturnType<typeof setup>) => { s.lease.holder = 'm2'; s.moveMain(MOVED); return MOVED; }],
    ['epoch replaced, unchanged first read', (s: ReturnType<typeof setup>) => { s.lease.epoch = 8; return MAIN; }],
  ])('preparation, %s: ownership lost, no stacked proof, no stale-base repair', async (_name, race) => {
    const s = setup();
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    await s.greenOnCurrentMain([() => race(s)]);
    await s.until(() => s.events('merge-handoff-ownership-lost').length === 1, 'ownership loss recorded');
    expect(calls).toHaveLength(0);
    expect(s.events('merge-handoff-ownership-lost')).toEqual([expect.objectContaining({ pr: 4661, why: 'lease-lost', action: 'none' })]);
    expect(s.events('merge-handoff-stacked-tree-accepted')).toHaveLength(0);
    expect(s.svc.mergeLine().hold).toBeNull();
    noStaleOwnerAction(s);
  });

  it('preparation: another owner takes the hold during a moved first read; that hold is kept and nothing is requested', async () => {
    const s = setup();
    scripted(s, [{ acted: true, reason: 'merged' }]);
    const other = { pr: 4700, headSha: sha('e'), since: 0 };
    await s.greenOnCurrentMain([() => { internals(s).mergeHold = other; s.moveMain(MOVED); return MOVED; }]);
    await s.until(() => s.events('merge-handoff-ownership-lost').length === 1, 'ownership loss recorded');
    expect(internals(s).mergeHold).toBe(other);
    expect(s.events('merge-handoff-ownership-lost').map((l) => l.why)).toEqual(['hold-lost']);
    noStaleOwnerAction(s);
  });

  describe('stacked hand-off (distinct stacked policy kept)', () => {
    type Hold = { pr: number; headSha: string; since: number };
    type StackedInternals = {
      startMergeHandoff(record: LocalVerifyRecord, candidate: unknown, currentMainHead: string | null, existingHold?: Hold): void;
      writeMergeHold(phase: 'settling' | 'handoff'): void;
      stackedCandidatesByLandingKey: Map<string, unknown>;
      mainCreditGeneration: number;
      mergeHold: Hold | null;
    };
    const STACK_BASE = sha('9');
    /**
     * The real four-argument entry (offerMerge after preparation, LocalVerifyService 6945, and
     * offerStackedPromotion, 7770): the hold is taken and persisted first, then that very object is
     * passed in. Each case scripts exactly one stacked main read, so the read it races runs inside
     * the hand-off's awaited baseHead call.
     */
    const startStacked = (s: ReturnType<typeof setup>, read: () => string | null) => {
      const si = s.svc as unknown as StackedInternals;
      const rec = record({ baseSha: STACK_BASE });
      const candidate = { pr: 4661, headSha: HEAD, recordBaseSha: STACK_BASE, testedTree: rec.mergeTree, testedBaseTree: sha('8'),
        expectedBaseSha: MAIN, potentialMergeCommitSha: sha('7'), preparedAt: s.now(), generation: si.mainCreditGeneration,
        leaseEpoch: 7, leaseHolder: 'm1' };
      const hold: Hold = { pr: 4661, headSha: HEAD, since: s.now() };
      si.mergeHold = hold;
      si.writeMergeHold('handoff');
      si.stackedCandidatesByLandingKey.set(`4661:${HEAD}`, candidate);
      s.mainReads.push(read);
      si.startMergeHandoff(rec, candidate, MAIN, hold);
      return hold;
    };
    /** The hand-off was entered once and its one scripted stacked read was consumed. */
    const entered = (s: ReturnType<typeof setup>) => {
      expect(s.events('merge-handoff')).toEqual([expect.objectContaining({ pr: 4661, headSha: HEAD, baseSha: STACK_BASE, baseIsCurrentMain: true, currentMainHead: MAIN })]);
      expect(s.mainReads).toHaveLength(0);
      expect(s.events('merge-hold-write-failed')).toHaveLength(0);
    };
    /** Settled exactly once with this outcome, and the hand-off's own hold was released. */
    const settledAs = (s: ReturnType<typeof setup>, outcome: string, acted: boolean) => {
      expect(s.events('merge-handoff-result')).toEqual([expect.objectContaining({ pr: 4661, headSha: HEAD, outcome, acted })]);
      expect(s.svc.mergeLine().hold).toBeNull();
      expect(fs.existsSync(mergeHoldPath(s.stateDir))).toBe(false); // the persisted hand-off marker was cleared too
    };

    it.each([
      ['epoch replaced, same main', (s: ReturnType<typeof setup>) => { s.lease.epoch = 8; return MAIN; }],
      ['holder replaced, moved main', (s: ReturnType<typeof setup>) => { s.lease.holder = 'm2'; s.moveMain(MOVED); return MOVED; }],
    ])('%s while the stacked read is pending: stacked-ownership-lost, no merge, no stacked repair', async (_name, race) => {
      const s = setup();
      const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
      startStacked(s, () => race(s));
      await s.until(() => s.events('merge-handoff-result').length === 1, 'the hand-off settled');
      entered(s);
      expect(calls).toHaveLength(0);
      settledAs(s, 'stacked-ownership-lost', false);
      expect(s.events('merge-handoff-stacked-tree-declined').map((l) => l.reason)).toEqual(['handoff-not-acted']);
      expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(0);
      expect(s.spawned).toHaveLength(0);
    });

    it('lease unchanged, main moved: the stacked policy still asks for the stacked repair', async () => {
      const s = setup();
      const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
      startStacked(s, () => { s.moveMain(MOVED); return MOVED; });
      await s.until(() => s.events('merge-handoff-stale-base-reverify').length === 1, 'the stacked repair requested');
      entered(s);
      expect(calls).toHaveLength(0);
      settledAs(s, 'refused:stacked-base-moved', false);
      expect(s.events('merge-handoff-stacked-tree-declined').map((l) => l.reason)).toEqual(['base-moved-before-merge']);
    });

    it('lease unchanged, main unchanged (positive control): the watcher gets the stacked proof once', async () => {
      const s = setup();
      const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
      startStacked(s, () => MAIN);
      await s.until(() => s.events('merge-handoff-result').length === 1, 'the hand-off settled');
      entered(s);
      expect(calls).toEqual([{ pr: 4661, expectedBaseSha: undefined }]);
      settledAs(s, 'merged', true);
      expect(s.events('merge-handoff-stacked-tree-declined')).toHaveLength(0);
      expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(0);
    });

    type RetryInternals = { mainObs: { head: string | null }; transientHandoffRetried: Map<string, number>; seams: LocalVerifyServiceSeams };
    const retryInternals = (s: ReturnType<typeof setup>) => s.svc as unknown as RetryInternals;

    it('stacked base unreadable on an unmoved main: the green is kept for the read retry, no fresh verify', async () => {
      const s = setup();
      retryInternals(s).mainObs.head = MAIN;
      const calls = scripted(s, [{ acted: false, reason: 'refused:stacked-base-unreadable' }]);
      startStacked(s, () => MAIN);
      await s.until(() => s.events('merge-handoff-result').length === 1, 'the hand-off settled');
      entered(s);
      expect(calls).toHaveLength(1);
      settledAs(s, 'refused:stacked-base-unreadable', false);
      expect(s.events('merge-handoff-retry-scheduled')).toEqual([expect.objectContaining({ pr: 4661, headSha: HEAD,
        reason: 'refused:stacked-base-unreadable', expectedBaseSha: MAIN, waitFor: 'status-reconciled' })]);
      expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(0);
      expect(s.spawned).toHaveLength(0);
    });

    it('stacked base unreadable after main moved: the fresh verify is still requested, no retry', async () => {
      const s = setup();
      retryInternals(s).mainObs.head = MAIN;
      // The service's own stacked read still sees MAIN; main moves while the watcher's read fails.
      const calls: number[] = [];
      s.svc.setMergeHandoff(async () => {
        calls.push(4661);
        s.moveMain(MOVED);
        retryInternals(s).mainObs.head = MOVED;
        return { acted: false, reason: 'refused:stacked-base-unreadable' };
      }, { enabled: () => true });
      startStacked(s, () => MAIN);
      await s.until(() => s.events('merge-handoff-stale-base-reverify').length === 1, 'the stacked repair requested');
      expect(calls).toHaveLength(1);
      expect(s.events('merge-handoff-retry-scheduled')).toHaveLength(0);
      expect(s.svc.mergeLine().readRetries).toEqual([]);
    });

    it('stacked base unreadable with the head budget already spent: the fresh verify is requested, no second retry', async () => {
      const s = setup();
      retryInternals(s).mainObs.head = MAIN;
      retryInternals(s).transientHandoffRetried.set(`4661:${HEAD}`, HANDOFF_READ_RETRY.budgetPerHead);
      const calls = scripted(s, [{ acted: false, reason: 'refused:stacked-base-unreadable' }]);
      startStacked(s, () => MAIN);
      await s.until(() => s.events('merge-handoff-stale-base-reverify').length === 1, 'the stacked repair requested');
      expect(calls).toHaveLength(1);
      expect(s.events('merge-handoff-retry-scheduled')).toHaveLength(0);
      expect(s.svc.mergeLine().readRetries).toEqual([]);
    });

    it('end to end: a real stacked green fails its base read once, then the next reconciliation re-proves it and merges', async () => {
      const s = setup();
      const eventNames = () => s.auditLines().map((l) => String(l.event)).join(', ');
      const step = async (cond: () => boolean, what: string) => {
        try { await s.until(cond, what); } catch (e) { throw new Error(`${(e as Error).message}; audit events: ${eventNames()}`); }
      };
      const calls = scripted(s, [{ acted: false, reason: 'refused:stacked-base-unreadable' }, { acted: true, reason: 'merged' }]);
      // Verified on STACK_BASE; main has since moved to MAIN with the same base tree.
      s.moveMain(STACK_BASE);
      expect((await s.svc.request(4661)).ok).toBe(true);
      s.moveMain(MAIN);
      const si = retryInternals(s);
      si.mainObs.head = MAIN;
      si.seams.prospectiveMergeTree = async () => ({ state: 'OPEN', baseRefName: 'main', baseSha: MAIN, headSha: HEAD,
        mergeable: 'MERGEABLE', commitSha: sha('7'), parents: [MAIN, HEAD], tree: sha('d') });
      si.seams.commitInfo = async () => ({ subject: 'x', parents: [], tree: sha('8') });
      // The stacked proof needs every gating lane green (hasCompleteGreenGatingLanes).
      const lanes = (['unit', 'integration', 'e2e'] as const).map((name) => ({ name, gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 }));
      await s.finish(0, ok(record({ baseSha: STACK_BASE, lanes })));
      await step(() => s.events('merge-handoff-retry-scheduled').length === 1, 'the read retry armed');
      expect(calls).toHaveLength(1);
      expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(0);
      s.advance(SEC);
      await s.reconciled();
      await step(() => s.events('merge-handoff-result').length === 2, 'the retry settled');
      expect(calls).toHaveLength(2);
      expect(s.events('merge-handoff-stacked-tree-accepted')).toHaveLength(2); // re-proved, not reused
      expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['refused:stacked-base-unreadable', 'merged']);
      expect(s.spawned).toHaveLength(1);
    });
  });
});

/**
 * #4821 (20 Dec) and #4914 (21 Dec): a release commit landed in the seconds between the pass and the
 * hand-off's last read of main, and the pass was thrown away for a whole new run. The declined hand-off
 * now gets ONE re-offer through offerMerge: the full release proof and every live check on the fresh main.
 */
describe('a release landing between the pass and the last read of main (#4821, #4914)', () => {
  const DELTA = '4'.repeat(64);
  const R1 = sha('e');
  const R2 = sha('f');
  const lanes = () => (['unit', 'integration', 'e2e'] as const).map((name) => ({ ...record().lanes[0], name }));
  /** Certified releases on top of MAIN; GitHub's live preview on each release head proves the same delta. */
  function withReleases(s: ReturnType<typeof setup>, chain: Record<string, string>) {
    s.seams.commitInfo = async (c) => chain[c]
      ? { tree: sha('9'), subject: 'chore: release v1.3.2318 [skip ci]', parents: [chain[c]], files: [{ filename: 'package-lock.json' }], releaseDelta: DELTA }
      : { tree: sha('8'), subject: 'fix: something', parents: [sha('7')] };
    s.seams.prospectiveMergeTree = async () => ({ state: 'OPEN', baseRefName: 'main', baseSha: s.main.sha, headSha: HEAD,
      mergeable: 'MERGEABLE', commitSha: sha('6'), parents: [s.main.sha, HEAD], tree: sha('5') });
    s.seams.releasePreviewDelta = async (before, after) => (before === sha('d') && after === sha('5') ? DELTA : '0'.repeat(64));
  }
  async function green(s: ReturnType<typeof setup>, reads: Array<string | null | (() => string | null)>) {
    expect((await s.svc.request(4661)).ok).toBe(true);
    s.mainReads.push(...reads);
    await s.finish(0, ok(record({ lanes: lanes() })));
  }

  it('#4914: one release at the final read is re-offered, proven on the release and landed, with no new run', async () => {
    const s = setup();
    withReleases(s, { [R1]: MAIN });
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    await green(s, [MAIN, MAIN, () => { s.moveMain(R1); return R1; }]);
    await s.until(() => calls.length === 1, 'the re-offer reached the merger');
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['refused:main-base-moved', 'merged']);
    expect(s.events('merge-handoff-moved-base-reoffer')).toEqual([expect.objectContaining({ pr: 4661, headSha: HEAD, reason: 'refused:main-base-moved', expectedBaseSha: MAIN })]);
    expect(s.events('merge-handoff-release-preview')).toEqual([expect.objectContaining({ pr: 4661, testedBase: MAIN, release: R1 })]);
    expect(calls[0].expectedBaseSha).toBe(R1);
    expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(0);
    expect(s.spawned).toHaveLength(1);
  });

  it('#4821: the hand-off reports a moved main over two releases; the re-offer proves the chain and lands, no new run', async () => {
    const s = setup();
    withReleases(s, { [R1]: MAIN, [R2]: R1 });
    let n = 0;
    s.svc.setMergeHandoff(async () => {
      n++;
      if (n === 1) { s.moveMain(R2); return { acted: false, reason: 'current-base-moved' }; }
      return { acted: true, reason: 'merged' };
    }, { enabled: () => true });
    const COMPOSED = '3'.repeat(64);
    s.seams.releaseProof = async () => ({ ok: true, testedTree: sha('d'), prospectiveTree: sha('5'), delta: COMPOSED, usedAlternates: false, fetched: false, ms: 1,
      chain: { perRelease: [{ sha: R1, delta: DELTA }, { sha: R2, delta: DELTA }], composed: COMPOSED } });
    await green(s, []);
    await s.until(() => n === 2, 'the re-offer reached the merger');
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['current-base-moved', 'merged']);
    expect(s.events('merge-handoff-moved-base-reoffer')).toHaveLength(1);
    expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(0);
    expect(s.spawned).toHaveLength(1);
  });

  it('a second move after the re-offer: exactly one fresh verify, never a second re-offer or a double dispatch', async () => {
    const s = setup();
    withReleases(s, { [R1]: MAIN, [R2]: R1 });
    let n = 0;
    s.svc.setMergeHandoff(async () => {
      n++;
      s.moveMain(n === 1 ? R1 : R2);
      return { acted: false, reason: 'current-base-moved' };
    }, { enabled: () => true });
    await green(s, []);
    await s.until(() => s.spawned.length === 2, 'the one fresh verify spawned');
    expect(n).toBe(2);
    expect(s.events('merge-handoff-moved-base-reoffer')).toHaveLength(1);
    expect(s.events('merge-handoff-current-base-declined')).toHaveLength(2);
    expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(1);
    expect(s.input(1)).toMatchObject({ headSha: HEAD, baseSha: R2 });
    s.advance(SEC);
    await s.reconciled();
    await s.flush();
    expect(s.spawned).toHaveLength(2);
    expect(n).toBe(2);
  });

  it.each(['main-suspect', 'main-red'] as const)('#5044, #5346: a green with only a release in between lands at once on a %s main, with no new run', async (state) => {
    const s = setup();
    withReleases(s, { [R1]: MAIN });
    const { health } = s.svc as unknown as { health: { onVerify(head: string, outcome: 'success' | 'failure'): Promise<unknown> } };
    const admitted: boolean[] = [];
    const calls: Array<string | undefined> = [];
    s.svc.setMergeHandoff(async (rec, ctx) => {
      calls.push(ctx.expectedBaseSha);
      // What the status, the watcher and safe-merge are told while the merge runs.
      admitted.push(s.svc.admittedOnUnhealthyMain(rec));
      expect(s.svc.mainHealth()).toMatchObject({ state, currentMainHead: R1, releaseAdmitted: [{ pr: 4661, headSha: HEAD, baseSha: MAIN }] });
      return { acted: true, reason: 'merged' };
    }, { enabled: () => true });
    expect((await s.svc.request(4661)).ok).toBe(true);
    await health.onVerify(MAIN, 'failure');
    if (state === 'main-red') await health.onVerify(MAIN, 'failure');
    s.moveMain(R1);
    await s.finish(0, ok(record({ lanes: lanes() })));
    await s.until(() => calls.length === 1, 'the green reached the merger');
    expect(calls).toEqual([R1]);
    expect(admitted).toEqual([true]);
    expect(s.svc.mainHealth().state).toBe(state);
    expect(s.events('merge-handoff-main-unhealthy')).toHaveLength(0);
    expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(0);
    // The answer was for that main only: a moved or unreadable main ends it.
    for (const next of [sha('c'), null]) {
      s.svc.noteMainHead(next);
      expect(s.svc.admittedOnUnhealthyMain(record())).toBe(false);
      expect(s.svc.mainHealth().releaseAdmitted).toEqual([]);
    }
  });

  it('a move by a real change is not a release: the re-offer refuses at the chain, never tries a stacked candidate, and one fresh verify runs', async () => {
    const s = setup();
    const MOVED = sha('c');
    withReleases(s, {});
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    // The re-offer asks for the current base: a refused release proof must not fall back to a stacked candidate.
    const stacked = vi.spyOn(s.svc as unknown as { prepareStackedMergeCandidate: (...a: unknown[]) => Promise<unknown> }, 'prepareStackedMergeCandidate');
    await green(s, [MAIN, MAIN, () => { s.moveMain(MOVED); return MOVED; }]);
    await s.until(() => s.spawned.length === 2, 'the fresh verify spawned');
    expect(calls).toHaveLength(0);
    expect(s.events('merge-handoff-release-refused')).toEqual([expect.objectContaining({ stage: 'chain' })]);
    expect(stacked).not.toHaveBeenCalled();
    expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(1);
    expect(s.input(1)).toMatchObject({ headSha: HEAD, baseSha: MOVED });
  });

  it('a real change on a suspect main refuses the green even when a stacked candidate is ready: no hand-off, one fresh verify', async () => {
    const s = setup();
    const MOVED = sha('c');
    withReleases(s, {});
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    const state = s.svc as unknown as { health: { onVerify(head: string, outcome: 'success' | 'failure'): Promise<unknown> };
      prepareStackedMergeCandidate(...a: unknown[]): Promise<unknown>; survivesLandings(...a: unknown[]): Promise<boolean | null> };
    const stacked = vi.spyOn(state, 'prepareStackedMergeCandidate').mockResolvedValue({ expectedBaseSha: MOVED });
    const survives = vi.spyOn(state, 'survivesLandings').mockResolvedValue(true);
    expect((await s.svc.request(4661)).ok).toBe(true);
    await state.health.onVerify(MAIN, 'failure');
    s.moveMain(MOVED);
    await s.finish(0, ok(record({ lanes: lanes() })));
    await s.until(() => s.events('merge-handoff-stale-base-reverify').length === 1, 'the fresh verify requested');
    expect(s.events('merge-handoff-release-refused')).toEqual([expect.objectContaining({ stage: 'chain' })]);
    expect(stacked).not.toHaveBeenCalled();
    expect(survives).not.toHaveBeenCalled();
    expect(s.events('merge-handoff-main-unhealthy')).toHaveLength(0);
    expect(calls).toHaveLength(0);
  });

  it('a retained offer (green held while main was unhealthy) with a release at the final read keeps its restrictions: no re-offer, one fresh verify', async () => {
    const s = setup();
    withReleases(s, { [R1]: MAIN });
    const { health, healthDeclinedGreens } = s.svc as unknown as { health: { onVerify(head: string, outcome: 'success' | 'failure'): Promise<unknown> }; healthDeclinedGreens: Map<number, unknown> };
    expect((await s.svc.request(4661)).ok).toBe(true);
    await health.onVerify(MAIN, 'failure');
    const kept = record({ lanes: lanes() });
    await s.finish(0, ok(kept));
    // A green of the live main is offered at once on a suspect main. Here no hand-off is connected yet; the green is then kept directly.
    await s.svc.settle();
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    healthDeclinedGreens.set(4661, { record: kept, leaseEpoch: 7, leaseHolder: 'm1' });
    // The retained re-offer: first read and stability read on MAIN, then a release lands before the last read.
    s.mainReads.push(MAIN, MAIN, () => { s.moveMain(R1); return R1; });
    await health.onVerify(MAIN, 'success');
    await s.until(() => s.spawned.length === 2, 'the fresh verify spawned');
    expect(s.events('merge-handoff-main-healthy-reoffer')).toHaveLength(1);
    expect(s.events('merge-handoff-result').map((l) => l.outcome)).toEqual(['refused:main-base-moved']);
    expect(s.events('merge-handoff-moved-base-reoffer')).toHaveLength(0);
    expect(s.events('merge-handoff-stale-base-reverify')).toHaveLength(1);
    expect(calls).toHaveLength(0);
    expect(s.input(1)).toMatchObject({ headSha: HEAD, baseSha: R1 });
  });
});

/**
 * #5501 (27 Dec): a green that shared nothing with the landing before it was tested a second time, because the
 * release above that landing came back without its proof and was taken for one that is not right.
 */
describe('a release whose proof could not be read, above a landing in other files', () => {
  const R = sha('e');
  const LANDING = sha('c');
  async function green(release: () => 'proved' | 'unread' | 'wrong') {
    const s = setup();
    s.seams.commitInfo = async (c) => {
      if (c !== R) return { tree: sha('8'), subject: 'fix: a landing (#2)', parents: [c === LANDING ? MAIN : sha('7')], files: null };
      const now = release();
      return { tree: sha('9'), subject: 'chore: release v1.2.3 [skip ci]', parents: [LANDING], files: [{ filename: 'package-lock.json' }],
        ...(now === 'proved' ? { releaseDelta: '4'.repeat(64) } : now === 'unread' ? { releaseUnread: true as const } : {}) };
    };
    s.seams.changedPaths = async (_from, to) => [to === LANDING ? 'src/other.ts' : 'src/own.ts'];
    vi.spyOn(s.svc as unknown as { prepareStackedMergeCandidate(): Promise<unknown> }, 'prepareStackedMergeCandidate').mockResolvedValue(null);
    const calls = scripted(s, [{ acted: true, reason: 'merged' }]);
    expect((await s.svc.request(4661)).ok).toBe(true);
    s.moveMain(R);
    await s.finish(0, ok(record({ lanes: (['unit', 'integration', 'e2e'] as const).map((name) => ({ ...record().lanes[0], name })) })));
    const answers = () => s.events('merge-handoff-landing-apart').map((l) => [l.reason, l.stoppedAt]);
    await s.until(() => answers().length === 1, 'the first answer');
    await s.flush();
    return { s, calls, answers };
  }

  it('keeps the green, asks again and lands it without a second run', async () => {
    let now: 'proved' | 'unread' = 'unread';
    const { s, calls, answers } = await green(() => now);
    expect(answers()).toEqual([['unreadable', R]]);
    expect(s.spawned).toHaveLength(1);
    expect(calls).toHaveLength(0); // nothing lands on an unread release
    now = 'proved';
    s.advance(SEC);
    await s.reconciled();
    await s.until(() => calls.length === 1, 'the green reached the merger');
    expect(answers().at(-1)).toEqual(['apart', undefined]);
    expect(calls[0].expectedBaseSha).toBe(R);
    expect(s.spawned).toHaveLength(1);
  });

  it('a release that was read and is not right is tested afresh at once, and the line names it', async () => {
    const { s, calls, answers } = await green(() => 'wrong');
    expect(answers()).toEqual([['not-apart', R]]);
    await s.until(() => s.spawned.length === 2, 'the fresh run');
    expect(s.input(1)).toMatchObject({ headSha: HEAD, baseSha: R });
    expect(calls).toHaveLength(0);
  });

  it('a release that stays unread is asked three times more and then tested afresh, never left waiting', async () => {
    const { s, calls, answers } = await green(() => 'unread');
    for (let i = 0; i < 3; i++) { s.advance(MIN); await s.reconciled(); await s.flush(); }
    expect(answers()).toEqual([['unreadable', R], ['unreadable', R], ['unreadable', R], ['not-apart', R]]);
    await s.until(() => s.spawned.length === 2, 'the fresh run');
    expect(s.events('merge-handoff-retry-exhausted')).toHaveLength(0);
    expect(calls).toHaveLength(0);
  });
});
