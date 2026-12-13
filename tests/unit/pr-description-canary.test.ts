// safe-git-allow: test file — SafeFsExecutor.safeRmSync is per-test tmpdir cleanup only.
/**
 * The description route spec, section 6, F4 and F5 (docs/specs/pr-description-route.md): the daily end-to-end canary and the per-repository
 * canary readiness. Each decision is tested on both sides of its boundary:
 * - readiness: ready, stale (at the cadence-plus-grace boundary), failed, the breaker opening, an unknown repository;
 * - breaker and backoff: 1 h doubling to the 24 h cap, three consecutive failures open it, a match closes it, the daily cap;
 * - containment: a proper fixture passes; a live name, echo, the real HOME, a wildcard bind, multi-machine on, the mesh
 *   not explicitly off, and state roots outside the fixture are each refused;
 * - the run's outcome comes from the server's own records, never from the caller; a refused server writes nothing.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { bindPrDescriptionTuning } from '../../src/core/trustJourney/prDescriptionTuning.js';
import type { Receipt } from '../../src/core/trustJourney/accountPath.js';
import { foldableCanary, LocalFileTrustSink, TrustJourneyStore, type PrDescriptionCanaryRecord } from '../../src/core/trustJourney/TrustJourneyStore.js';
import {
  CANARY_BACKOFF_CAP_MS, CANARY_CADENCE_MS, CANARY_GRACE_MS, CANARY_HALF_OPEN_MS, CANARY_MAX_PROBES_PER_DAY, CANARY_SCRIPTED_ORIGIN, CANARY_SETTLE_CAP_MS, PrDescriptionCanary, canaryBackoffMs, canaryBreaker, canaryFixtureCheck, canaryReadiness,
  canaryRunDecision, canaryWriteBreaker, demoOwnerReceipt, parseCanaryTargets, prDescriptionCanaryJob, type CanaryFixtureInput, type CanaryTarget,
} from '../../src/core/trustJourney/prDescriptionCanary.js';

const HOUR = 3_600_000;
const NOW = Date.parse('2026-12-08T12:00:00.000Z');
const REPO = 'JKHeadley/instar';
const FULL = ['card', 'approve', 'dispatch', 'readback'] as const;
const rec = (result: 'match' | 'failed', hoursAgo: number, extra: Partial<PrDescriptionCanaryRecord> = {}): PrDescriptionCanaryRecord => ({
  runId: `run-${hoursAgo}-${result}`, repository: REPO, prNumber: 7, result, steps: result === 'match' ? [...FULL] : ['card'],
  ...(result === 'failed' ? { failedStep: 'approve' as const } : {}), at: new Date(NOW - hoursAgo * HOUR).toISOString(), ...extra,
});

describe('canary readiness, per repository (F4)', () => {
  it('ready: the last run within a day plus the grace matched', () => {
    expect(canaryReadiness(REPO, [rec('failed', 5), rec('match', 2)], NOW)).toEqual({ ok: true });
    expect(canaryReadiness(REPO, [rec('match', (CANARY_CADENCE_MS + CANARY_GRACE_MS) / HOUR)], NOW)).toEqual({ ok: true });
  });
  it('stale: just past a day plus the grace, a future date, or an unreadable date', () => {
    const past = (CANARY_CADENCE_MS + CANARY_GRACE_MS) / HOUR + 0.001;
    expect(canaryReadiness(REPO, [rec('match', past)], NOW)).toMatchObject({ ok: false, code: 'canary-stale' });
    expect(canaryReadiness(REPO, [rec('match', -1)], NOW)).toMatchObject({ ok: false, code: 'canary-stale' });
    expect(canaryReadiness(REPO, [rec('match', 1, { at: 'garbage' })], NOW)).toMatchObject({ ok: false, code: 'canary-stale' });
  });
  it('failed: a later failure outweighs an earlier match, and names the step', () => {
    expect(canaryReadiness(REPO, [rec('match', 5), rec('failed', 1)], NOW)).toEqual({ ok: false, code: 'canary-failed', sentence: `the last end-to-end canary for ${REPO} failed at the approve step` });
  });
  it('the breaker opening: two failures are failed, three are breaker-open', () => {
    expect(canaryReadiness(REPO, [rec('failed', 3), rec('failed', 1)], NOW)).toMatchObject({ code: 'canary-failed' });
    expect(canaryReadiness(REPO, [rec('failed', 5), rec('failed', 3), rec('failed', 1)], NOW)).toMatchObject({ code: 'canary-breaker-open' });
  });
  it('an unknown repository has no canary record, and is not ready', () => {
    expect(canaryReadiness('someone/else', [], NOW)).toEqual({ ok: false, code: 'no-canary-record', sentence: 'no end-to-end canary has run for someone/else' });
  });
  it('the store keeps canary records per repository; another repository and an unknown one read empty', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-canary-store-'));
    try {
      const store = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust.jsonl')));
      expect((await store.write('pr-description-canary', rec('match', 1), 'tj:pr-description-canary:a')).ok).toBe(true);
      expect(store.canaryRecords('jkheadley/INSTAR')).toHaveLength(1);
      expect(store.canaryRecords('jkheadley/other')).toEqual([]);
      // A `match` that does not show all four steps is not folded: the outcome must be the full route.
      await store.write('pr-description-canary', { ...rec('match', 0.5), runId: 'short-run-1', steps: ['card'] }, 'tj:pr-description-canary:b');
      expect(store.canaryRecords(REPO)).toHaveLength(1);
      expect(new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust.jsonl'))).unreadable).toBe(0);
    } finally { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/pr-description-canary.test.ts' }); }
  });
  it('foldableCanary accepts a full match and a failure, and refuses bad steps and shapes', () => {
    expect(foldableCanary(rec('match', 1))).toBe(true);
    expect(foldableCanary(rec('failed', 1))).toBe(true);
    expect(foldableCanary({ ...rec('failed', 1), steps: ['launch' as never] })).toBe(false);
    expect(foldableCanary({ ...rec('failed', 1), prNumber: 0 })).toBe(false);
    expect(foldableCanary({ ...rec('failed', 1), result: 'passed' as never })).toBe(false);
  });
});

describe('breaker and backoff (F5)', () => {
  it('backoff: one cadence after a match, then 1 h doubling to the 24 h cap', () => {
    expect(canaryBackoffMs(0)).toBe(CANARY_CADENCE_MS);
    expect([1, 2, 3, 4, 5, 6, 7, 40].map(canaryBackoffMs)).toEqual([1, 2, 4, 8, 16, 24, 24, 24].map((h) => h * HOUR));
    expect(canaryBackoffMs(40)).toBe(CANARY_BACKOFF_CAP_MS);
  });
  it('three consecutive failures open the breaker; a match closes it', () => {
    expect(canaryBreaker([rec('failed', 3), rec('failed', 2)])).toMatchObject({ consecutiveFailures: 2, open: false });
    expect(canaryBreaker([rec('failed', 3), rec('failed', 2), rec('failed', 1)])).toMatchObject({ consecutiveFailures: 3, open: true });
    expect(canaryBreaker([rec('failed', 4), rec('failed', 3), rec('failed', 2), rec('match', 1)])).toMatchObject({ consecutiveFailures: 0, open: false });
  });
  it('decision: the first run is due; after a match it waits a cadence', () => {
    expect(canaryRunDecision([], NOW)).toMatchObject({ decision: 'full-run' });
    expect(canaryRunDecision([rec('match', 23)], NOW)).toMatchObject({ decision: 'wait', reason: 'cadence' });
    expect(canaryRunDecision([rec('match', 24)], NOW)).toMatchObject({ decision: 'full-run' });
  });
  it('decision: after one failure it retries once the 1 h backoff passed, not before', () => {
    expect(canaryRunDecision([rec('failed', 0.5)], NOW)).toMatchObject({ decision: 'wait', reason: 'backoff' });
    expect(canaryRunDecision([rec('failed', 1)], NOW)).toMatchObject({ decision: 'full-run', reason: 'retry' });
  });
  it('decision: with the breaker open only the probe runs, after the backoff', () => {
    const open = [rec('failed', 30), rec('failed', 28), rec('failed', 25)];
    expect(canaryRunDecision(open, NOW)).toMatchObject({ decision: 'probe', reason: 'breaker-open' });
    expect(canaryRunDecision([rec('failed', 30), rec('failed', 28), rec('failed', 3)], NOW)).toMatchObject({ decision: 'wait', reason: 'backoff' });
  });
  it('decision: at most 3 write/approval runs in any rolling day, whatever the backoff says', () => {
    expect(canaryRunDecision([rec('match', 20), rec('failed', 10), rec('failed', 5)], NOW)).toMatchObject({ decision: 'wait', reason: 'daily-run-cap', writeRunsLeft: 0 });
    expect(canaryRunDecision([rec('match', 25), rec('failed', 10), rec('failed', 5)], NOW)).toMatchObject({ decision: 'full-run', writeRunsLeft: 1 });
  });
  it('decision 4: read-only probes have their own budget of 12 a day and never use up the write runs', () => {
    expect(CANARY_MAX_PROBES_PER_DAY).toBe(12);
    const probe = (h: number) => rec('failed', h, { runId: `probe-${h}`, failedStep: 'probe', steps: [] });
    const writeCheck = (h: number) => rec('failed', h, { runId: `wc-${h}`, failedStep: 'write-access', steps: ['card'] });
    // Three failed write runs over a day ago open the breaker; three failed probes and a failed write check today leave
    // the write budget whole.
    const history = [rec('failed', 40), rec('failed', 36), rec('failed', 30), probe(20), probe(12), writeCheck(9), probe(4)];
    expect(canaryRunDecision(history, NOW)).toMatchObject({ writeRunsLeft: 3, probesLeft: 12 - 4 });
    // Twelve read-only probes in the day (passing ones read from the store's probe records) stop the probe, not the write budget.
    const open = [rec('failed', 30), rec('failed', 28), rec('failed', 25)];
    const passed = Array.from({ length: 12 }, (_, i) => NOW - (12 - i) * HOUR);
    expect(canaryRunDecision(open, NOW, passed)).toEqual({ decision: 'wait', reason: 'daily-probe-cap', nextAtMs: passed[0] + CANARY_CADENCE_MS, writeRunsLeft: 3, probesLeft: 0 });
    // Below the probe cap, with the breaker open past its backoff, the probe runs.
    expect(canaryRunDecision([rec('failed', 30), rec('failed', 28), rec('failed', 25)], NOW, [NOW - HOUR])).toMatchObject({ decision: 'probe', probesLeft: 11, writeRunsLeft: 3 });
  });
});

describe('fixture-identity preflight (containment)', () => {
  let tmp: string; let home: string; let accountHome: string; let good: CanaryFixtureInput;
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-canary-fixture-'));
    home = path.join(tmp, 'instar-fixture-canary-test');
    accountHome = path.join(tmp, 'account-home');
    fs.mkdirSync(path.join(home, '.instar'), { recursive: true });
    fs.mkdirSync(accountHome, { recursive: true });
    good = { projectName: 'instar-fixture-canary-test', home, accountHome, stateDir: path.join(home, '.instar'), host: '127.0.0.1', multiMachineEnabled: false, meshTransportEnabled: false, liveProjectNames: ['luna'] };
  });
  afterEach(() => { SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/pr-description-canary.test.ts' }); });

  it('a fixture name, fixture HOME and state root, loopback and mesh off pass', () => {
    expect(canaryFixtureCheck(good)).toEqual({ ok: true });
  });
  it('negative control: a live name is refused, echo always, and any non-fixture name', () => {
    expect(canaryFixtureCheck({ ...good, projectName: 'echo' })).toMatchObject({ ok: false, refusals: expect.arrayContaining(['projectName-is-a-live-agent', 'projectName-not-a-fixture-name']) });
    expect(canaryFixtureCheck({ ...good, liveProjectNames: ['Instar-Fixture-Canary-Test'] })).toMatchObject({ ok: false, refusals: ['projectName-is-a-live-agent'] });
    expect(canaryFixtureCheck({ ...good, projectName: 'luna' })).toMatchObject({ ok: false, refusals: expect.arrayContaining(['projectName-is-a-live-agent']) });
  });
  it('negative control: the real HOME is refused whatever the root, and so is an unset or enclosing HOME', () => {
    expect(canaryFixtureCheck({ ...good, home: accountHome })).toMatchObject({ ok: false, refusals: expect.arrayContaining(['home-is-the-real-home']) });
    expect(canaryFixtureCheck({ ...good, home: undefined })).toMatchObject({ ok: false, refusals: expect.arrayContaining(['home-unset']) });
    expect(canaryFixtureCheck({ ...good, home: tmp })).toMatchObject({ ok: false, refusals: expect.arrayContaining(['home-contains-the-real-home']) });
  });
  it('negative control: a wildcard bind is refused; only a literal loopback (127.0.0.1 or ::1) passes', () => {
    for (const host of ['0.0.0.0', '::', undefined, 'localhost', '[::1]', '::2']) expect(canaryFixtureCheck({ ...good, host })).toMatchObject({ ok: false, refusals: ['listener-not-loopback'] });
    expect(canaryFixtureCheck({ ...good, host: '::1' }).refusals ?? []).not.toContain('listener-not-loopback');
  });
  it('multi-machine on, and a mesh transport not explicitly off (it defaults to on), are refused', () => {
    expect(canaryFixtureCheck({ ...good, multiMachineEnabled: true })).toMatchObject({ ok: false, refusals: ['multi-machine-on'] });
    expect(canaryFixtureCheck({ ...good, meshTransportEnabled: undefined })).toMatchObject({ ok: false, refusals: ['mesh-transport-not-off'] });
  });
  it('a state root outside the fixture HOME, or a temp root not named for the fixture, is refused', () => {
    const outside = path.join(tmp, 'elsewhere', '.instar'); fs.mkdirSync(outside, { recursive: true });
    expect(canaryFixtureCheck({ ...good, stateDir: outside })).toMatchObject({ ok: false, refusals: expect.arrayContaining(['state-root-outside-fixture-home']) });
    // The temp-root rule disqualifies a temp root that contains the account home (ThrowawayAgentGuard.tempRoots), and
    // this rig's account home sits under the test temp directory; whether that root is dropped depended on where TMPDIR
    // points (/private/tmp versus /var/folders). The account home is therefore placed outside every temp root here, so the
    // rule is exercised the same way on every machine.
    expect(canaryFixtureCheck({ ...good, stateDir: outside, accountHome: '/nonexistent-canary-account-home' })).toMatchObject({ ok: false, refusals: expect.arrayContaining(['state-root-outside-fixture-home', 'temp-state-root-not-named-for-the-fixture']) });
    const underReal = path.join(accountHome, '.instar'); fs.mkdirSync(underReal, { recursive: true });
    expect(canaryFixtureCheck({ ...good, stateDir: underReal })).toMatchObject({ ok: false, refusals: expect.arrayContaining(['state-root-under-real-home']) });
  });
  it('the job definition ships disabled, and its gate and steps call only the loopback canary routes', () => {
    const job = prDescriptionCanaryJob(4123);
    expect(job.enabled).toBe(false);
    expect(job.gate).toContain('http://127.0.0.1:4123/github/pr-description/canary/preflight');
    expect(job.execute.value).toContain('/github/pr-description/canary/settle');
    expect(`${job.gate}\n${job.execute.value}`).not.toMatch(/localhost|0\.0\.0\.0/);
  });
  it('round 6: the job is framework-neutral: defaults are haiku and the github tool; any configured model, engine and connector tool is used', () => {
    const d = prDescriptionCanaryJob(4123);
    expect(d.model).toBe('haiku');
    expect(d.framework).toBeUndefined();
    expect(d.execute.value).toContain('github_update_pull_request');
    const local = prDescriptionCanaryJob(4123, { model: 'sonnet', framework: 'pi-cli', frameworkModel: 'local-model-x', connectorTool: 'gh_pr_edit_body' });
    expect(local).toMatchObject({ model: 'sonnet', framework: 'pi-cli', frameworkModel: 'local-model-x' });
    expect(local.execute.value).toContain('gh_pr_edit_body');
    expect(local.execute.value).not.toContain('github_update_pull_request');
    // A half pin (engine without its model) is not applied, and an unsafe tool name falls back to the default.
    expect(prDescriptionCanaryJob(4123, { framework: 'pi-cli' }).framework).toBeUndefined();
    expect(prDescriptionCanaryJob(4123, { connectorTool: 'x; echo unsafe' }).execute.value).toContain('github_update_pull_request');
  });
});

describe('M and rounds 6/7: per-repository budgets; the write budget is a soft tunable default (3), with no ceiling', () => {
  afterEach(() => bindPrDescriptionTuning(null));
  it('a lower maxRunsPerDay makes a repository wait sooner; a higher one is honoured as configured', () => {
    const oneFailure = [rec('failed', 2)];
    expect(canaryRunDecision(oneFailure, NOW)).toMatchObject({ decision: 'full-run', writeRunsLeft: 2 });
    expect(canaryRunDecision(oneFailure, NOW, [], { maxRunsPerDay: 1 })).toMatchObject({ decision: 'wait', reason: 'daily-run-cap', writeRunsLeft: 0 });
    expect(canaryRunDecision([], NOW, [], { maxRunsPerDay: 4 })).toMatchObject({ writeRunsLeft: 4 });
    expect(canaryRunDecision([], NOW, [], { maxRunsPerDay: 1000 })).toMatchObject({ writeRunsLeft: 1000 });
  });
  it('a fourth run after a confirmed repair: waits for the rolling day at the default (with its time), admitted when the operator raises it', () => {
    const three = [rec('failed', 6), rec('failed', 4), rec('match', 2)];
    expect(canaryRunDecision(three, NOW)).toMatchObject({ writeRunsLeft: 0 });
    expect(canaryRunDecision(three, NOW + 3 * HOUR).nextAtMs).toBeGreaterThan(NOW); // queued with a time, not refused for good
    bindPrDescriptionTuning(() => ({ trustJourney: { prDescription: { tuning: { canaryMaxRunsPerDay: 4 } } } }));
    expect(canaryRunDecision(three, NOW)).toMatchObject({ writeRunsLeft: 1 });
  });
  it('maxProbesPerDay is a tunable per repository, on both sides', () => {
    const open = [rec('failed', 30), rec('failed', 28), rec('failed', 25)];
    expect(canaryRunDecision(open, NOW, [NOW - HOUR, NOW - 2 * HOUR], { maxProbesPerDay: 2 })).toMatchObject({ decision: 'wait', reason: 'daily-probe-cap' });
    expect(canaryRunDecision(open, NOW, [NOW - HOUR, NOW - 2 * HOUR], { maxProbesPerDay: 3 })).toMatchObject({ decision: 'probe', probesLeft: 1 });
  });
  it('parseCanaryTargets keeps well-formed entries once each, with their budgets', () => {
    expect(parseCanaryTargets([{ repository: 'a/b', prNumber: 3, maxRunsPerDay: 1 }, { repository: 'A/B', prNumber: 4 }, { repository: 'c/d', prNumber: 0 }, 'x', { repository: 'e/f', prNumber: 9, maxProbesPerDay: 4 }]))
      .toEqual([{ repository: 'a/b', prNumber: 3, maxRunsPerDay: 1 }, { repository: 'e/f', prNumber: 9, maxProbesPerDay: 4 }]);
    expect(parseCanaryTargets({ repository: 'a/b', prNumber: 3 })).toEqual([]);
  });
});

describe('the canary run (F5): outcome from the server\'s own records', () => {
  let dir: string; let store: TrustJourneyStore; let fixtureOk: boolean; let canaryOn: boolean; let degraded: string[]; let probeOk: boolean; let now: number;
  let writeOk: { ok: true } | { ok: false; why: string }; let ingested: Receipt[];
  let nextRead: { atMs: number; why: 'retry-after' | 'repair' } | null;
  let targets: CanaryTarget[] | undefined;
  const OLD = 'a'.repeat(64); const NEW = 'b'.repeat(64);
  const make = () => new PrDescriptionCanary({
    readbackNextReadAt: () => nextRead,
    checkWrite: async () => writeOk, ingest: async (r) => { ingested.push(r); return 'approved'; }, machineId: 'fixture-m1',
    store, holdsLease: () => true, canaryOn: () => canaryOn, cardOn: () => true, target: () => ({ repository: REPO, prNumber: 7 }), targets: () => targets ?? [],
    fixture: () => (fixtureOk
      ? { projectName: 'instar-fixture-canary-run', home: path.join(dir, 'instar-fixture-canary-run'), accountHome: path.join(dir, 'acct'), stateDir: path.join(dir, 'instar-fixture-canary-run', '.instar'), host: '127.0.0.1', multiMachineEnabled: false, meshTransportEnabled: false, liveProjectNames: [] }
      : { projectName: 'echo', home: path.join(dir, 'acct'), accountHome: path.join(dir, 'acct'), stateDir: path.join(dir, 'acct', '.instar'), host: '0.0.0.0', multiMachineEnabled: false, meshTransportEnabled: undefined, liveProjectNames: [] }),
    readRepository: async () => (probeOk ? { ok: true } : { ok: false, why: 'no-access' }), degrade: (m) => { degraded.push(m); }, now: () => now,
  });
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-canary-run-'));
    for (const d of [path.join(dir, 'instar-fixture-canary-run', '.instar'), path.join(dir, 'acct', '.instar')]) fs.mkdirSync(d, { recursive: true });
    store = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust.jsonl')), undefined, undefined, () => 1);
    fixtureOk = true; canaryOn = true; degraded = []; probeOk = true; now = NOW; writeOk = { ok: true }; ingested = []; nextRead = null; targets = undefined;
  });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/pr-description-canary.test.ts' }); });

  async function card() {
    await store.write('request', { requestId: 'rq1', code: 'c1', proposalHash: 'h1', principal: 'owner', adapter: 'telegram', approverPlatformId: '1', cardMessageId: '9001', cardChatId: '1',
      expiresAt: new Date(NOW + HOUR).toISOString(), status: 'open', summary: [],
      change: { kind: 'pr-description-diff', actionIdentity: 'aid', toolName: 'github_update_pull_request', effectKind: 'k', repository: REPO, prNumber: 7, title: 't', oldBodySha: OLD, newBodySha: NEW, entries: ['+ x'] } }, 'tj:request:rq1');
  }
  async function approve() {
    await store.write('consumption', { consumptionId: 'cs1', requestId: 'rq1', receiptId: 'rc1', acceptanceId: 'ac1', proposalHash: 'h1', principal: 'owner' }, 'tj:consumption:cs1');
    await store.write('pr-description-approval', { approvalId: 'ap1', actionIdentity: 'aid', consumptionId: 'cs1', expiresAt: new Date(NOW + HOUR).toISOString(), oldBodySha: OLD, newBodySha: NEW }, 'tj:pr-description-approval:ap1');
  }
  async function dispatch() {
    expect((await store.write('pr-description-resolution', { approvalId: 'ap1', outcome: 'dispatch', actionIdentity: 'aid', repository: REPO, prNumber: 7, oldBodySha: OLD, newBodySha: NEW, leaseEpoch: 1 }, 'tj:pr-description-resolution:ap1')).ok).toBe(true);
  }
  const readback = () => store.write('pr-description-readback', { approvalId: 'ap1', repository: REPO, prNumber: 7, result: 'match', observedSha: NEW }, 'tj:pr-description-readback:ap1');

  it('a server that is not a fixture refuses every route and writes nothing, even with the switch on', async () => {
    fixtureOk = false;
    const c = make();
    expect(c.preflight()).toMatchObject({ ok: false, refusals: expect.arrayContaining(['projectName-is-a-live-agent', 'home-is-the-real-home', 'listener-not-loopback', 'mesh-transport-not-off']) });
    expect((await c.settle({ runId: 'canary-run-x', final: true })).status).toBe(409);
    expect((await c.probe()).status).toBe(409);
    expect(store.canaryRecords(REPO)).toEqual([]);
  });
  it('the switch off refuses too', async () => {
    canaryOn = false;
    expect(make().preflight()).toMatchObject({ ok: false, refusals: ['canary-switched-off'] });
  });
  it('a full run records match only once the server\'s own readback matched; before that a non-final settle is pending', async () => {
    const c = make();
    await card(); await approve(); await dispatch();
    expect(await c.settle({ runId: 'canary-run-1', requestId: 'rq1' })).toEqual({ status: 202, body: { pending: true, steps: ['card', 'approve', 'dispatch'] } });
    expect(store.canaryRecords(REPO)).toEqual([]);
    await readback();
    expect(await c.settle({ runId: 'canary-run-1', requestId: 'rq1' })).toMatchObject({ status: 200, body: { recorded: true, result: 'match', steps: [...FULL] } });
    expect(store.canaryRecords(REPO)).toEqual([expect.objectContaining({ result: 'match', approvalId: 'ap1', runId: 'canary-run-1' })]);
    expect(degraded).toEqual([]);
    // The same run id cannot be recorded twice.
    expect((await c.settle({ runId: 'canary-run-1', requestId: 'rq1' })).status).toBe(409);
  });
  it('round 9: settling a run that already dispatched is never gated by new-run admission or budgets; an undispatched one is', async () => {
    // Daily cap spent: three runs today. A new run would wait, but this run already dispatched.
    bindPrDescriptionTuning(() => ({ trustJourney: { prDescription: { tuning: { canaryMaxRunsPerDay: 1 } } } }));
    try {
      await store.write('pr-description-canary', { runId: 'canary-run-earlier', repository: REPO, prNumber: 7, result: 'match', steps: [...FULL], at: new Date(NOW - HOUR).toISOString() }, 'tj:pr-description-canary:jkheadley/instar#7:canary-run-earlier');
      const c = make();
      expect(c.preflight()).toMatchObject({ ok: true, decision: 'wait' });
      await card(); await approve();
      expect(await c.settle({ runId: 'canary-run-gated', requestId: 'rq1', final: true })).toMatchObject({ status: 409, body: { error: 'no-run-due' } });
      await dispatch(); await readback();
      expect(await c.settle({ runId: 'canary-run-late', requestId: 'rq1' })).toMatchObject({ status: 200, body: { recorded: true, result: 'match' } });
    } finally { bindPrDescriptionTuning(null); }
  });
  it('decision 5: a final settle while the readback waits on Retry-After is pending, not failed, up to 2 hours after dispatch', async () => {
    const c = make();
    await card(); await approve();
    const dispatchedAt = NOW - 30 * 60_000;
    expect((await store.write('pr-description-resolution', { approvalId: 'ap1', outcome: 'dispatch', actionIdentity: 'aid', repository: REPO, prNumber: 7, oldBodySha: OLD, newBodySha: NEW, leaseEpoch: 1, at: new Date(dispatchedAt).toISOString() }, 'tj:pr-description-resolution:ap1')).ok).toBe(true);
    nextRead = { atMs: NOW + 20 * 60_000, why: 'retry-after' };
    expect(await c.settle({ runId: 'canary-run-ra', requestId: 'rq1', final: true })).toEqual({ status: 202, body: { pending: true, steps: ['card', 'approve', 'dispatch'], waitingOn: 'retry-after', retryAtMs: NOW + 20 * 60_000, settleBy: dispatchedAt + CANARY_SETTLE_CAP_MS } });
    expect(store.canaryRecords(REPO)).toEqual([]);
    expect(degraded).toEqual([]);
    // A retry time past the 2-hour cap, or no scheduled read at all, settles as failed at the readback step.
    nextRead = { atMs: dispatchedAt + CANARY_SETTLE_CAP_MS + 1, why: 'retry-after' };
    expect(await c.settle({ runId: 'canary-run-ra', requestId: 'rq1', final: true })).toMatchObject({ status: 200, body: { result: 'failed', failedStep: 'readback' } });
  });
  it('decision 5: past 2 hours after dispatch the final settle records a failure even while a read is scheduled', async () => {
    const c = make();
    await card(); await approve();
    const dispatchedAt = NOW - CANARY_SETTLE_CAP_MS;
    await store.write('pr-description-resolution', { approvalId: 'ap1', outcome: 'dispatch', actionIdentity: 'aid', repository: REPO, prNumber: 7, oldBodySha: OLD, newBodySha: NEW, leaseEpoch: 1, at: new Date(dispatchedAt).toISOString() }, 'tj:pr-description-resolution:ap1');
    nextRead = { atMs: NOW - 1, why: 'repair' };
    expect(await c.settle({ runId: 'canary-run-rb', requestId: 'rq1', final: true })).toMatchObject({ status: 200, body: { result: 'failed', failedStep: 'readback' } });
  });
  it('a final settle records the first missing step as failed and raises the readiness degradation', async () => {
    const c = make();
    await card();
    expect(await c.settle({ runId: 'canary-run-2', requestId: 'rq1', final: true })).toMatchObject({ status: 200, body: { result: 'failed', failedStep: 'approve', steps: ['card'] } });
    expect(degraded).toEqual([expect.stringContaining('failed at the approve step')]);
  });
  it('the caller cannot claim steps: an unknown field is refused, and a request for another pull request shows no card', async () => {
    const c = make();
    expect((await c.settle({ runId: 'canary-run-3', result: 'match' })).status).toBe(400);
    await store.write('request', { requestId: 'rq2', code: 'c2', proposalHash: 'h2', principal: 'owner', adapter: 'telegram', approverPlatformId: '1', cardMessageId: '', cardChatId: '',
      expiresAt: new Date(NOW + HOUR).toISOString(), status: 'open', summary: [],
      change: { kind: 'pr-description-diff', actionIdentity: 'aid2', toolName: 'github_update_pull_request', effectKind: 'k', repository: REPO, prNumber: 99, title: 't', oldBodySha: OLD, newBodySha: NEW, entries: ['+ x'] } }, 'tj:request:rq2');
    expect(await c.settle({ runId: 'canary-run-4', requestId: 'rq2', final: true })).toMatchObject({ body: { result: 'failed', failedStep: 'card', steps: [] } });
  });
  it('three failures open the breaker; then only the probe runs, a failing probe is a further failure, a passing one lets a full run through', async () => {
    const c = make();
    for (const [i, h] of [[1, 30], [2, 28], [3, 25]] as const) {
      now = NOW - h * HOUR;
      await c.settle({ runId: `canary-run-f${i}`, final: true });
    }
    now = NOW;
    expect(c.preflight()).toMatchObject({ ok: true, decision: 'probe' });
    // With the breaker open, a run is admitted only after a passing probe: settle and approve refuse before one.
    expect(await c.settle({ runId: 'canary-run-early', final: true })).toMatchObject({ status: 409, body: { error: 'probe-first' } });
    expect(await c.approve({ runId: 'canary-run-early', requestId: 'rq1' })).toMatchObject({ status: 409, body: { error: 'probe-first' } });
    expect(store.canaryRecords(REPO)).toHaveLength(3);
    // A probe is due again only after the doubled backoff; reset to a clean three-failure history for the probe rows.
    store = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust2.jsonl')), undefined, undefined, () => 1);
    const d = make();
    for (const [i, h] of [[1, 30], [2, 28], [3, 25]] as const) { now = NOW - h * HOUR; await d.settle({ runId: `canary-run-g${i}`, final: true }); }
    now = NOW;
    probeOk = false;
    expect(await d.probe()).toMatchObject({ status: 200, body: { result: 'failed', failedStep: 'probe' } });
    expect(canaryBreaker(store.canaryRecords(REPO)).consecutiveFailures).toBe(4);
    expect(d.preflight()).toMatchObject({ ok: true, decision: 'wait' });
    now = NOW + 8 * HOUR;
    probeOk = true;
    expect(await d.probe()).toEqual({ status: 200, body: { probe: 'passed', decision: 'full-run' } });
  });
  it('breaker settle: an open breaker closes exactly on a matching run after a passing probe after the backoff, and on nothing else', async () => {
    const c = make();
    for (const [i, h] of [[1, 30], [2, 28], [3, 25]] as const) { now = NOW - h * HOUR; await c.settle({ runId: `canary-run-b${i}`, final: true }); }
    expect(canaryBreaker(store.canaryRecords(REPO)).open).toBe(true);
    // Inside the 4 h backoff after the third failure: nothing runs, not even the probe.
    now = NOW - 23 * HOUR;
    expect(c.preflight()).toMatchObject({ ok: true, decision: 'wait', reason: 'backoff' });
    expect((await c.probe()).status).toBe(409);
    expect(await c.settle({ runId: 'canary-run-in-backoff', final: true })).toMatchObject({ status: 409, body: { error: 'no-run-due' } });
    // After the backoff: a passing probe opens the half-open window, and the one full run that matches closes the breaker.
    now = NOW;
    expect((await c.probe()).body).toEqual({ probe: 'passed', decision: 'full-run' });
    await card();
    expect(await c.approve({ runId: 'canary-run-half-open', requestId: 'rq1' })).toEqual({ status: 200, body: { approved: true } });
    await approve(); await dispatch(); await readback();
    expect(await c.settle({ runId: 'canary-run-half-open', requestId: 'rq1' })).toMatchObject({ status: 200, body: { result: 'match' } });
    expect(canaryBreaker(store.canaryRecords(REPO))).toMatchObject({ open: false, consecutiveFailures: 0 });
    expect(canaryReadiness(REPO, store.canaryRecords(REPO), now)).toEqual({ ok: true });
    expect(c.preflight()).toMatchObject({ ok: true, decision: 'wait', reason: 'cadence' });
  });
  it('the half-open window expires: a passing probe admits a run only for CANARY_HALF_OPEN_MS, and a failed half-open run keeps the breaker open', async () => {
    const c = make();
    for (const [i, h] of [[1, 30], [2, 28], [3, 25]] as const) { now = NOW - h * HOUR; await c.settle({ runId: `canary-run-h${i}`, final: true }); }
    now = NOW;
    expect((await c.probe()).status).toBe(200);
    now = NOW + CANARY_HALF_OPEN_MS + 1;
    expect(await c.settle({ runId: 'canary-run-late', final: true })).toMatchObject({ status: 409, body: { error: 'probe-first' } });
    expect((await c.probe()).status).toBe(200);
    expect(await c.settle({ runId: 'canary-run-half-fail', final: true })).toMatchObject({ status: 200, body: { result: 'failed' } });
    expect(canaryBreaker(store.canaryRecords(REPO))).toMatchObject({ open: true, consecutiveFailures: 4 });
    // The failed run ended the window: another settle needs another passing probe after the doubled backoff.
    expect(await c.settle({ runId: 'canary-run-again', final: true })).toMatchObject({ status: 409 });
  });
  const openBreaker = async (c: PrDescriptionCanary, tag: string) => {
    for (const [i, h] of [[1, 30], [2, 28], [3, 25]] as const) { now = NOW - h * HOUR; await c.settle({ runId: `canary-run-${tag}${i}`, final: true }); }
    now = NOW;
  };
  it('L: a passing probe and its half-open window survive a restart and a fresh load of the journal', async () => {
    await openBreaker(make(), 'l');
    expect((await make().probe()).body).toEqual({ probe: 'passed', decision: 'full-run' });
    // A new instance and a new store over the same journal: still inside the window, so a run is admitted.
    store = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust.jsonl')), undefined, undefined, () => 1);
    expect(store.canaryProbeRecords(REPO).map((p) => p.state)).toEqual(['probe-pass', 'half-open']);
    expect(await make().settle({ runId: 'canary-run-after-restart', final: true })).toMatchObject({ status: 200, body: { result: 'failed' } });
  });
  it('L: without a recorded probe pass a restarted server still demands a probe first', async () => {
    await openBreaker(make(), 'lp');
    store = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust.jsonl')), undefined, undefined, () => 1);
    expect(await make().settle({ runId: 'canary-run-no-probe', final: true })).toMatchObject({ status: 409, body: { error: 'probe-first' } });
  });
  it('L: the probe budget counts passing probes from the store, across restarts', async () => {
    await openBreaker(make(), 'lb');
    for (let i = 0; i < 12; i++) {
      await store.write('pr-description-canary-probe', { repository: REPO, state: 'probe-pass', at: new Date(NOW - (i + 1) * 60_000).toISOString() }, `tj:pr-description-canary-probe:x:${i}`);
    }
    expect(make().preflight()).toMatchObject({ ok: true, decision: 'wait', reason: 'daily-probe-cap', probesLeft: 0 });
  });
  it('M: each configured repository runs on its own pull request and its own records; an unlisted one is refused', async () => {
    targets = [{ repository: REPO, prNumber: 7 }, { repository: 'JKHeadley/instar-app', prNumber: 3, maxRunsPerDay: 1 }];
    const c = make();
    expect(c.preflight('JKHeadley/instar-app')).toMatchObject({ ok: true, repository: 'JKHeadley/instar-app', prNumber: 3, writeRunsLeft: 1 });
    expect(c.preflight('someone/else')).toEqual({ ok: false, refusals: ['repository-has-no-canary-pull-request'] });
    now = NOW - 2 * HOUR;
    expect(await c.settle({ runId: 'canary-run-app-1', final: true, repository: 'JKHeadley/instar-app' })).toMatchObject({ status: 200, body: { result: 'failed' } });
    now = NOW;
    expect(store.canaryRecords('JKHeadley/instar-app').map((r) => r.prNumber)).toEqual([3]);
    expect(store.canaryRecords(REPO)).toEqual([]);
    // The app repository's budget of 1 is spent; the other repository is untouched.
    expect(c.preflight('JKHeadley/instar-app')).toMatchObject({ decision: 'wait', reason: 'daily-run-cap' });
    expect(c.preflight(REPO)).toMatchObject({ decision: 'full-run', reason: 'first-run', writeRunsLeft: 3 });
    // Readiness is per repository: one repository's records never make another ready.
    expect(canaryReadiness(REPO, store.canaryRecords(REPO), now)).toMatchObject({ ok: false });
  });
  it('A: a final settle while a durable pending read (a far Retry-After) waits stays pending past the settle default', async () => {
    await card(); await approve();
    const dispatchedAt = NOW - 3 * HOUR;
    const dispatchRec = { approvalId: 'ap1', outcome: 'dispatch', actionIdentity: 'aid', repository: REPO, prNumber: 7, oldBodySha: OLD, newBodySha: NEW, leaseEpoch: 1, at: new Date(dispatchedAt).toISOString() };
    await store.write('pr-description-resolution', dispatchRec, 'tj:pr-description-resolution:ap1');
    await store.write('pr-description-readback-pending', { approvalId: 'ap1', readAt: new Date(NOW + 5 * HOUR).toISOString() }, 'tj:pr-description-readback-pending:ap1');
    nextRead = { atMs: NOW + 5 * HOUR, why: 'retry-after' };
    expect(await make().settle({ runId: 'canary-run-durable', requestId: 'rq1', final: true })).toMatchObject({ status: 202, body: { pending: true, durable: true, retryAtMs: NOW + 5 * HOUR } });
    // Without the durable record the same wait past the default settles as failed.
    store = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'other.jsonl')), undefined, undefined, () => 1);
    await card(); await approve();
    await store.write('pr-description-resolution', dispatchRec, 'tj:pr-description-resolution:ap1');
    expect(await make().settle({ runId: 'canary-run-durable2', requestId: 'rq1', final: true })).toMatchObject({ status: 200, body: { result: 'failed', failedStep: 'readback' } });
  });
});

describe('the scripted demo-owner approval and the pre-dispatch write check (test agent only)', () => {
  let dir: string; let store: TrustJourneyStore; let fixtureOk: boolean; let writeOk: { ok: true } | { ok: false; why: string }; let ingested: Receipt[]; let degraded: string[];
  const OLD = 'a'.repeat(64); const NEW = 'b'.repeat(64);
  const make = (opts: { scripted?: boolean; connectorCheck?: boolean } = {}) => new PrDescriptionCanary({
    store, holdsLease: () => true, canaryOn: () => true, cardOn: () => true, target: () => ({ repository: REPO, prNumber: 7 }),
    fixture: () => (fixtureOk
      ? { projectName: 'instar-fixture-canary-appr', home: path.join(dir, 'instar-fixture-canary-appr'), accountHome: path.join(dir, 'acct'), stateDir: path.join(dir, 'instar-fixture-canary-appr', '.instar'), host: '127.0.0.1', multiMachineEnabled: false, meshTransportEnabled: false, liveProjectNames: [] }
      : { projectName: 'echo', home: path.join(dir, 'acct'), accountHome: path.join(dir, 'acct'), stateDir: path.join(dir, 'acct', '.instar'), host: '0.0.0.0', multiMachineEnabled: false, meshTransportEnabled: undefined, liveProjectNames: [] }),
    readRepository: async () => ({ ok: true }), degrade: (m) => { degraded.push(m); }, now: () => NOW,
    ...(opts.scripted === false ? {} : { ...(opts.connectorCheck === false ? {} : { checkWrite: async () => writeOk }), ingest: async (r: Receipt) => { ingested.push(r); return 'approved'; }, machineId: 'fixture-m1' }),
  });
  async function card(adapter = 'telegram', prNumber = 7, status = 'open', delivered = true) {
    await store.write('request', { requestId: 'rq1', code: 'K7Q2ZP', proposalHash: 'h1', principal: 'owner', adapter, approverPlatformId: '4242', cardMessageId: delivered ? '9001' : '', cardChatId: delivered ? '4242' : '',
      expiresAt: new Date(NOW + HOUR).toISOString(), status, summary: [],
      change: { kind: 'pr-description-diff', actionIdentity: 'aid', toolName: 'github_update_pull_request', effectKind: 'k', repository: REPO, prNumber, title: 't', oldBodySha: OLD, newBodySha: NEW, entries: ['+ x'] } }, 'tj:request:rq1');
  }
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-canary-approve-'));
    for (const d of [path.join(dir, 'instar-fixture-canary-appr', '.instar'), path.join(dir, 'acct', '.instar')]) fs.mkdirSync(d, { recursive: true });
    store = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust.jsonl')), undefined, undefined, () => 1);
    fixtureOk = true; writeOk = { ok: true }; ingested = []; degraded = [];
  });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/pr-description-canary.test.ts' }); });

  it('refuses on a server that is not a fixture, exactly like the other canary routes, and approves and writes nothing', async () => {
    fixtureOk = false;
    await card();
    const r = await make().approve({ runId: 'canary-run-a1', requestId: 'rq1' });
    expect(r).toMatchObject({ status: 409, body: { error: 'canary-refused', refusals: expect.arrayContaining(['projectName-is-a-live-agent', 'listener-not-loopback']) } });
    expect(ingested).toEqual([]);
    expect(store.canaryRecords(REPO)).toEqual([]);
    expect(make().status(REPO)).toMatchObject({ status: 409, body: { error: 'canary-refused' } });
  });
  it('round 10: every canary-refused answer writes a local trace record first; a trace that fails leaves the refusal a refusal', async () => {
    fixtureOk = false;
    await card();
    const traced: Array<{ route: string; refusals: string[] }> = [];
    const c = new PrDescriptionCanary({ ...(make() as unknown as { d: ConstructorParameters<typeof PrDescriptionCanary>[0] }).d, traceRefusal: (e) => { traced.push(e); } });
    expect((await c.approve({ runId: 'canary-run-t1', requestId: 'rq1' })).status).toBe(409);
    expect(c.status(REPO).status).toBe(409);
    expect(traced.map((t) => t.route)).toEqual(['approve', 'status']);
    expect(traced[0]!.refusals).toEqual(expect.arrayContaining(['listener-not-loopback']));
    const broken = new PrDescriptionCanary({ ...(make() as unknown as { d: ConstructorParameters<typeof PrDescriptionCanary>[0] }).d, traceRefusal: () => { throw new Error('disk full'); } });
    expect(broken.status(REPO)).toMatchObject({ status: 409, body: { error: 'canary-refused' } });
  });
  it('approves an open canary card as the demo owner through the account path: a direct-chat approve <code> receipt', async () => {
    await card();
    expect(await make().approve({ runId: 'canary-run-a2', requestId: 'rq1' })).toEqual({ status: 200, body: { approved: true } });
    expect(ingested).toEqual([expect.objectContaining({ adapter: 'telegram', senderId: '4242', chatId: '4242', chatType: 'private', replyToMessageId: '9001', text: 'approve K7Q2ZP', senderIsBot: false, forwarded: false, uniqueKey: 'canary-approve:rq1', receivedBy: 'fixture-m1' })]);
  });
  it('decision 16: the scripted approval carries its own origin, never passing as a human reply', async () => {
    await card();
    await make().approve({ runId: 'canary-run-a2p', requestId: 'rq1' });
    expect(CANARY_SCRIPTED_ORIGIN).toBe('pr-description-canary-fixture');
    expect(ingested[0].scriptedBy).toBe('pr-description-canary-fixture');
    // The origin survives the journal: the store keeps the field on the receipt it folds.
    await store.write('receipt', { ...ingested[0] }, `tj:receipt:${ingested[0].uniqueKey}`);
    expect(store.receipt(ingested[0].uniqueKey)?.scriptedBy).toBe('pr-description-canary-fixture');
    // An ordinary receipt carries no such origin.
    const plain = { ...ingested[0], uniqueKey: 'plain', receiptId: 'plain' } as Receipt; delete plain.scriptedBy;
    expect(plain.scriptedBy).toBeUndefined();
  });
  it('no write access is recorded as a failed run at the write-access step and says so; nothing is approved', async () => {
    await card();
    writeOk = { ok: false, why: 'no-write-access' };
    expect(await make().approve({ runId: 'canary-run-a3', requestId: 'rq1' })).toEqual({ status: 409, body: { error: 'no-write-access', why: 'no-write-access', recorded: true } });
    expect(ingested).toEqual([]);
    expect(store.canaryRecords(REPO)).toEqual([expect.objectContaining({ result: 'failed', failedStep: 'write-access', steps: ['card'] })]);
    // Round 6 wording: the write ability checked is the connector's, never the server credential's.
    expect(degraded).toEqual([expect.stringContaining('the GitHub connector cannot write JKHeadley/instar, checked before dispatch')]);
    expect(degraded[0]).not.toMatch(/readback/);
    expect(canaryReadiness(REPO, store.canaryRecords(REPO), NOW)).toMatchObject({ ok: false, sentence: expect.stringContaining('failed at the write-access step') });
  });
  it('a write check that could not run is recorded at the same step, told apart from a missing permission', async () => {
    await card();
    writeOk = { ok: false, why: 'failed' };
    expect(await make().approve({ runId: 'canary-run-a4', requestId: 'rq1' })).toMatchObject({ status: 409, body: { error: 'write-access-unverified', why: 'failed' } });
    expect(store.canaryRecords(REPO)[0]).toMatchObject({ failedStep: 'write-access' });
  });
  it('round 6: with no connector write check, the scripted approval still runs and records nothing (the dispatch and readback prove the write)', async () => {
    await card();
    writeOk = { ok: false, why: 'no-write-access' };
    expect(await make({ connectorCheck: false }).approve({ runId: 'canary-run-c1', requestId: 'rq1' })).toMatchObject({ status: 200, body: { approved: true } });
    expect(store.canaryRecords(REPO)).toEqual([]);
    expect(ingested).toHaveLength(1);
  });
  it('only an open card on the canary pull request; Slack, unknown fields and a server without the scripted path are refused', async () => {
    await card('telegram', 99);
    expect(await make().approve({ runId: 'canary-run-a5', requestId: 'rq1' })).toMatchObject({ status: 409, body: { error: 'not-an-open-canary-card' } });
    expect(await make().approve({ runId: 'canary-run-a5', requestId: 'rq1', code: 'X' })).toMatchObject({ status: 400 });
    expect(await make({ scripted: false }).approve({ runId: 'canary-run-a5', requestId: 'rq1' })).toMatchObject({ status: 503, body: { error: 'scripted-approval-unavailable' } });
    expect(demoOwnerReceipt({ requestId: 'r', code: 'C', adapter: 'slack', approverPlatformId: 'U1', cardMessageId: '1', cardChatId: 'D1' }, 'canary-run-x', 'm', new Date(NOW).toISOString())).toBeNull();
    expect(demoOwnerReceipt({ requestId: 'r', code: 'C', adapter: 'telegram', approverPlatformId: '4242', cardMessageId: '', cardChatId: '' }, 'canary-run-x', 'm', new Date(NOW).toISOString())).toBeNull();
    // Round 13: the account path's threaded replies go to a real message (the card), so the approval is not refused.
    expect(demoOwnerReceipt({ requestId: 'r', code: 'C', adapter: 'telegram', approverPlatformId: '4242', cardMessageId: '77', cardChatId: '4242' }, 'canary-run-x', 'm', new Date(NOW).toISOString()))
      .toMatchObject({ messageId: '77', replyToMessageId: '77', uniqueKey: 'canary-approve:r', scriptedBy: 'pr-description-canary-fixture' });
    expect(ingested).toEqual([]);
  });
  it('the status route serves the latest canary record for the repository and writes nothing', async () => {
    const c = make();
    expect(c.status(REPO)).toEqual({ status: 200, body: { repository: 'jkheadley/instar', latest: null } });
    await store.write('pr-description-canary', rec('match', 2), 'tj:pr-description-canary:s1');
    await store.write('pr-description-canary', rec('failed', 1), 'tj:pr-description-canary:s2');
    expect(c.status(REPO).body.latest).toMatchObject({ result: 'failed', runId: 'run-1-failed' });
    expect(store.canaryRecords(REPO)).toHaveLength(2);
  });
});

describe('round 7, Capacity Safety: the canary write breaker', () => {
  afterEach(() => bindPrDescriptionTuning(null));
  const writeFail = (hoursAgo: number, step: 'dispatch' | 'readback' = 'dispatch') => rec('failed', hoursAgo, { failedStep: step, runId: `w-${hoursAgo}` });
  it('opens after canaryWriteBreakerFailures consecutive failed connector writes; failures before the write do not count', () => {
    expect(canaryWriteBreaker([writeFail(30), writeFail(20, 'readback')]).open).toBe(false);
    expect(canaryWriteBreaker([writeFail(30), writeFail(20, 'readback'), writeFail(10)])).toEqual({ consecutiveWriteFailures: 3, open: true });
    expect(canaryWriteBreaker([rec('failed', 30), rec('failed', 20), rec('failed', 10)]).open).toBe(false); // approve-step failures
  });
  it('while open, no write run is admitted, half-open included, however many read-only probes passed', () => {
    const recs = [writeFail(70), writeFail(50), writeFail(30)];
    const d = canaryRunDecision(recs, NOW, [NOW - HOUR, NOW - 2 * HOUR, NOW - 3 * HOUR]);
    expect(d).toMatchObject({ decision: 'wait', reason: 'write-breaker-open', nextAtMs: null });
  });
  it('a later readback match or an operator reset re-admits writes (the other side)', () => {
    const recs = [writeFail(70), writeFail(50), writeFail(30)];
    expect(canaryWriteBreaker(recs, NOW - 10 * HOUR).open).toBe(false);
    expect(canaryRunDecision(recs, NOW, [], {}, NOW - 10 * HOUR).reason).not.toBe('write-breaker-open');
    expect(canaryWriteBreaker([...recs, rec('match', 5)]).open).toBe(false);
  });
  it('the threshold is a tunable', () => {
    bindPrDescriptionTuning(() => ({ trustJourney: { prDescription: { tuning: { canaryWriteBreakerFailures: 1 } } } }));
    expect(canaryWriteBreaker([writeFail(10)]).open).toBe(true);
  });
  it('round 8: after corroboration (permission re-verified) exactly one fenced trial is admitted; a failed trial needs a new corroboration', () => {
    const recs = [writeFail(70), writeFail(50), writeFail(30)];
    expect(canaryRunDecision(recs, NOW, [], {}, 0, NOW - HOUR)).toMatchObject({ decision: 'full-run', reason: 'write-breaker-trial' });
    // A corroboration older than the last write run admits nothing.
    expect(canaryRunDecision(recs, NOW, [], {}, 0, NOW - 40 * HOUR).reason).toBe('write-breaker-open');
    // The trial ran and failed after the corroboration: the breaker stays open.
    const afterTrial = [...recs, writeFail(0.5)];
    expect(canaryRunDecision(afterTrial, NOW, [], {}, 0, NOW - HOUR).reason).not.toBe('write-breaker-trial');
    // No corroboration at all: still open.
    expect(canaryRunDecision(recs, NOW, [], {}, 0, 0).reason).toBe('write-breaker-open');
  });
  it('round 9: after canaryWriteTrialMax failed trials the breaker latches; no corroboration re-admits; a reset or non-canary match does', () => {
    const opened = [writeFail(90), writeFail(80), writeFail(70)];
    // One failed trial: a fresh corroboration still admits the second.
    expect(canaryRunDecision([...opened, writeFail(60)], NOW, [], {}, 0, NOW - HOUR)).toMatchObject({ reason: 'write-breaker-trial' });
    // Two failed trials (the default limit): latched, whatever the corroboration.
    const latched = [...opened, writeFail(60), writeFail(50)];
    expect(canaryRunDecision(latched, NOW, [], {}, 0, NOW - HOUR)).toMatchObject({ decision: 'wait', reason: 'write-breaker-latched' });
    expect(canaryRunDecision(latched, NOW, [], {}, 0, NOW - 1000)).toMatchObject({ reason: 'write-breaker-latched' });
    // A re-admission (the reset, or a readback match of a non-canary write) after the failures clears the latch.
    expect(canaryRunDecision(latched, NOW, [], {}, NOW - 2 * HOUR, 0).reason).not.toMatch(/write-breaker/);
    // The cumulative failed writes converge: threshold plus the trial limit.
    bindPrDescriptionTuning(() => ({ trustJourney: { prDescription: { tuning: { canaryWriteTrialMax: 3 } } } }));
    try { expect(canaryRunDecision(latched, NOW, [], {}, 0, NOW - HOUR)).toMatchObject({ reason: 'write-breaker-trial' }); }
    finally { bindPrDescriptionTuning(null); }
  });
});
