// safe-git-allow: test file — SafeFsExecutor.safeRmSync is per-test tmpdir cleanup only.
/**
 * Section 6 "How the serving agent reads the canary" of docs/specs/pr-description-route.md. The serving agent pulls the test agent's latest
 * canary result over loopback HTTP from a fixture source named in config ({host: '127.0.0.1', port, tokenSecret}), records
 * it with its source and time, and readiness reads that record. Both sides of every boundary:
 * - the source missing, a non-loopback source refused, a token value in config refused, the named secret missing;
 * - an unreachable source, a refused request, and malformed bodies (not JSON, another repository, an unknown key, a bad
 *   record) are each not ready;
 * - a stale result (just past a day plus the grace) and a match within the cadence, judged on the run's own time;
 * - the token is never logged, never recorded, never in the journal file, and only ever sent to 127.0.0.1;
 * - a repeat pull of the same run writes nothing; another source's records are not read.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { LocalFileTrustSink, TrustJourneyStore, type PrDescriptionCanaryRecord } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { CANARY_CADENCE_MS, CANARY_GRACE_MS, canaryReadiness } from '../../src/core/trustJourney/prDescriptionCanary.js';
import { PrDescriptionCanaryPull, canaryPullBrakeAfter, canaryPullGate, CLOSED_PULL_BRAKE, maskToken, parseCanarySource, parseCanaryStatusBody } from '../../src/core/trustJourney/prDescriptionCanaryPull.js';
import { bindPrDescriptionTuning } from '../../src/core/trustJourney/prDescriptionTuning.js';
import { PrDescriptionReadiness } from '../../src/core/trustJourney/prDescriptionReadiness.js';

const HOUR = 3_600_000;
const NOW = Date.parse('2026-12-08T12:00:00.000Z');
const REPO = 'JKHeadley/instar';
const TOKEN = 'fixture-bearer-0123456789abcdef';
const SOURCE = { host: '127.0.0.1', port: 47123, tokenSecret: 'test_agent_canary_token' };
const run = (result: 'match' | 'failed', hoursAgo: number, extra: Partial<PrDescriptionCanaryRecord> = {}): PrDescriptionCanaryRecord => ({
  runId: `canary-run-${hoursAgo}-${result}`, repository: REPO, prNumber: 7, result,
  steps: result === 'match' ? ['card', 'approve', 'dispatch', 'readback'] : ['card'], ...(result === 'failed' ? { failedStep: 'approve' as const } : {}),
  at: new Date(NOW - hoursAgo * HOUR).toISOString(), ...extra,
});

let dir: string; let store: TrustJourneyStore; let source: unknown; let secrets: Record<string, string>;
let served: { status: number; text: string } | Error; let calls: Array<{ url: string; init: RequestInit | undefined }>; let logs: string[];
const fetchImpl = (async (url: string, init?: RequestInit) => {
  calls.push({ url, init });
  if (served instanceof Error) throw served;
  return new Response(served.text, { status: served.status });
}) as unknown as typeof fetch;
const serve = (body: unknown, status = 200) => { served = { status, text: typeof body === 'string' ? body : JSON.stringify(body) }; };
const make = () => new PrDescriptionCanaryPull({
  store, source: () => source, resolveSecret: (n) => secrets[n] ?? null, selfMachineId: () => 'm-self', fetchImpl, now: () => NOW, log: (event, detail) => { logs.push(`${event} ${JSON.stringify(detail)}`); },
});

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-canary-pull-'));
  store = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust.jsonl')));
  source = { ...SOURCE }; secrets = { test_agent_canary_token: TOKEN }; calls = []; logs = [];
  serve({ repository: 'jkheadley/instar', latest: run('match', 2) });
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/pr-description-canary-pull.test.ts' }); });

describe('the configured source', () => {
  it('missing: no source means not ready, and nothing is fetched', async () => {
    source = undefined;
    expect(await make().pull(REPO)).toMatchObject({ ok: false, reason: 'no-canary-source', sentence: expect.stringContaining('no test agent canary source is configured') });
    expect(calls).toEqual([]);
    expect(make().records(REPO)).toEqual([]);
  });
  it('round 6: an IPv6 loopback source (::1) is accepted and read at [::1]', async () => {
    source = { ...SOURCE, host: '::1' };
    expect(parseCanarySource(source)).toEqual({ ok: true, source: { ...SOURCE, host: '::1' } });
    expect(await make().pull(REPO)).toEqual({ ok: true });
    expect(calls[0].url).toBe('http://[::1]:47123/github/pr-description/canary/status?repo=JKHeadley%2Finstar');
    expect(store.canaryPullRecords(REPO)[0]).toMatchObject({ source: '[::1]:47123' });
  });
  it('a non-loopback source is refused: another host, a hostname, a bracketed or other IPv6 address, or a url', async () => {
    for (const bad of [{ ...SOURCE, host: '10.0.0.5' }, { ...SOURCE, host: 'localhost' }, { ...SOURCE, host: '[::1]' }, { ...SOURCE, host: '::2' }, { ...SOURCE, host: '::' }, { ...SOURCE, host: '0.0.0.0' }, { url: 'http://127.0.0.1:47123', tokenSecret: 'x' }]) {
      source = bad;
      expect(await make().pull(REPO)).toMatchObject({ ok: false, reason: 'source-not-loopback' });
    }
    expect(calls).toEqual([]);
  });
  it('a token value in config is refused outright; only a secret name is accepted', () => {
    expect(parseCanarySource({ ...SOURCE, token: TOKEN })).toEqual({ ok: false, reason: 'source-token-value-in-config' });
    expect(parseCanarySource({ ...SOURCE, tokenSecret: 'has a space' })).toEqual({ ok: false, reason: 'source-malformed' });
    expect(parseCanarySource({ ...SOURCE, port: 70_000 })).toEqual({ ok: false, reason: 'source-malformed' });
    expect(parseCanarySource({ ...SOURCE, extra: 1 })).toEqual({ ok: false, reason: 'source-malformed' });
    expect(parseCanarySource({ port: 47123, tokenSecret: 'x' })).toEqual({ ok: true, source: { host: '127.0.0.1', port: 47123, tokenSecret: 'x' } });
  });
  it('decision 11: a machineId naming this machine reads over loopback; another machine is refused with its own reason', async () => {
    expect(parseCanarySource({ ...SOURCE, machineId: 'm-self' })).toEqual({ ok: true, source: { ...SOURCE, machineId: 'm-self' } });
    expect(parseCanarySource({ ...SOURCE, machineId: 'has space' })).toEqual({ ok: false, reason: 'source-malformed' });
    expect(parseCanarySource({ ...SOURCE, machineId: 7 })).toEqual({ ok: false, reason: 'source-malformed' });
    source = { ...SOURCE, machineId: 'm-self' };
    expect(await make().pull(REPO)).toEqual({ ok: true });
    expect(calls).toHaveLength(1);
    source = { ...SOURCE, machineId: 'm-other' };
    expect(await make().pull(REPO)).toMatchObject({ ok: false, reason: 'source-on-another-machine', sentence: expect.stringContaining('names another machine') });
    expect(calls).toHaveLength(1); // nothing fetched for another machine
  });
  it('the named secret missing from the vault is not ready, and nothing is fetched', async () => {
    secrets = {};
    expect(await make().pull(REPO)).toMatchObject({ ok: false, reason: 'source-token-missing' });
    expect(calls).toEqual([]);
  });
  it('the request goes only to 127.0.0.1 on the configured port, with redirects refused', async () => {
    expect(await make().pull(REPO)).toEqual({ ok: true });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('http://127.0.0.1:47123/github/pr-description/canary/status?repo=JKHeadley%2Finstar');
    expect(calls[0].init?.redirect).toBe('manual');
  });
});

describe('what the source answers', () => {
  it('unreachable and refused are each not ready', async () => {
    served = new Error('connect ECONNREFUSED 127.0.0.1:47123');
    expect(await make().pull(REPO)).toMatchObject({ ok: false, reason: 'source-unreachable' });
    serve({ error: 'canary-refused' }, 409);
    expect(await make().pull(REPO)).toMatchObject({ ok: false, reason: 'source-refused' });
    serve({ repository: 'jkheadley/instar', latest: run('match', 1) }, 302);
    expect(await make().pull(REPO)).toMatchObject({ ok: false, reason: 'source-refused' });
  });
  it('a malformed body is not ready: not JSON, another repository, an unknown key, a bad record, a short match', async () => {
    for (const body of ['<html>', { repository: 'someone/else', latest: run('match', 1) }, { repository: 'jkheadley/instar', latest: run('match', 1), ready: true },
      { repository: 'jkheadley/instar', latest: { ...run('match', 1), result: 'passed' } }, { repository: 'jkheadley/instar', latest: { ...run('match', 1), steps: ['card'] } },
      { repository: 'jkheadley/instar', latest: { ...run('match', 1), repository: 'someone/else' } }, [], null]) {
      serve(body);
      expect(await make().pull(REPO)).toMatchObject({ ok: false, reason: 'source-body-malformed' });
    }
    expect(store.canaryPullRecords(REPO)).toEqual([]);
  });
  it('a source with no run yet is not ready', async () => {
    serve({ repository: 'jkheadley/instar', latest: null });
    expect(await make().pull(REPO)).toMatchObject({ ok: false, reason: 'source-has-no-run' });
    expect(parseCanaryStatusBody({ repository: 'JKHeadley/Instar', latest: null }, REPO)).toEqual({ ok: true, latest: null });
  });
});

describe('the recorded result and readiness', () => {
  it('records the pulled run once, with its source and pull time; a repeat pull of the same run writes nothing', async () => {
    const p = make();
    await p.pull(REPO); await p.pull(REPO);
    expect(store.canaryPullRecords(REPO)).toEqual([expect.objectContaining({ runId: 'canary-run-2-match', source: '127.0.0.1:47123', runAt: new Date(NOW - 2 * HOUR).toISOString(), at: new Date(NOW).toISOString(), result: 'match' })]);
    expect(p.records(REPO)).toEqual([expect.objectContaining({ runId: 'canary-run-2-match', at: new Date(NOW - 2 * HOUR).toISOString() })]);
    // Durable: a fresh load of the journal folds the same record.
    expect(new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust.jsonl'))).canaryPullRecords(REPO)).toHaveLength(1);
  });
  it('a match within the cadence is ready; staleness is judged on the run time, not the pull time', async () => {
    const p = make();
    serve({ repository: 'jkheadley/instar', latest: run('match', (CANARY_CADENCE_MS + CANARY_GRACE_MS) / HOUR) });
    await p.pull(REPO);
    expect(canaryReadiness(REPO, p.records(REPO), NOW)).toEqual({ ok: true });
  });
  it('a stale result, just past a day plus the grace, is not ready even though it was pulled just now', async () => {
    const p = make();
    serve({ repository: 'jkheadley/instar', latest: run('match', (CANARY_CADENCE_MS + CANARY_GRACE_MS) / HOUR + 0.01) });
    await p.pull(REPO);
    expect(canaryReadiness(REPO, p.records(REPO), NOW)).toMatchObject({ ok: false, code: 'canary-stale' });
  });
  it('records pulled from another source are not read', async () => {
    await make().pull(REPO);
    source = { ...SOURCE, port: 47999 };
    expect(make().records(REPO)).toEqual([]);
  });
  it('readiness pulls first: a failed pull makes the repository not ready with the pull\'s sentence; a fresh match makes it ready', async () => {
    const degraded: Array<string | null> = [];
    // A failed check backs off before the next one (decision 15): the clock moves one check interval between evaluations.
    let t = NOW;
    // The pull has its own failure brake (canaryPullBackoffStartMs after a failed contact), so it reads the same moving
    // clock as readiness; a pull pinned at NOW would stay braked and never see the fresh match.
    const p = new PrDescriptionCanaryPull({
      store, source: () => source, resolveSecret: (n) => secrets[n] ?? null, selfMachineId: () => 'm-self', fetchImpl, now: () => t, log: (event, detail) => { logs.push(`${event} ${JSON.stringify(detail)}`); },
    });
    const readiness = new PrDescriptionReadiness({
      store, holdsLease: () => true, machineId: 'm1', currentHolder: () => 'm1', cardOn: () => true, guardOn: () => true,
      approvalPathAvailable: async () => true, protectedRepositories: () => ['jkheadley/instar'], readRepository: async () => ({ ok: true }),
      connectorWriteAccess: async () => ({ ok: true }), canaryRecords: (r) => p.records(r), canaryPull: (r) => p.pull(r),
      stateDir: dir, degrade: (m) => { degraded.push(m); }, now: () => t,
    });
    served = new Error('connect ECONNREFUSED');
    expect(await readiness.evaluate()).toMatchObject({ ready: false, repositories: [{ repository: 'jkheadley/instar', ready: false, reasons: [expect.stringContaining('test agent canary source did not answer')] }] });
    serve({ repository: 'jkheadley/instar', latest: run('match', 3) });
    t += 15 * 60_000;
    expect(await readiness.evaluate()).toMatchObject({ ready: true });
    // An unreachable source after a recorded match is still not ready: the pull itself must work.
    served = new Error('connect ECONNREFUSED');
    expect((await readiness.evaluate()).ready).toBe(false);
    source = undefined;
    t += 15 * 60_000;
    expect((await readiness.evaluate()).reasons).toEqual([expect.stringContaining('no test agent canary source is configured')]);
  });
});

describe('the token is never logged or recorded', () => {
  it('an error text carrying the token is masked before it is logged; records and the journal never hold it', async () => {
    served = new Error(`fetch failed for Authorization: Bearer ${TOKEN}`);
    await make().pull(REPO);
    serve({ error: 'nope' }, 401);
    await make().pull(REPO);
    serve({ repository: 'jkheadley/instar', latest: run('match', 1) });
    await make().pull(REPO);
    expect(logs.length).toBeGreaterThanOrEqual(2);
    expect(logs.join('\n')).not.toContain(TOKEN);
    expect(logs.join('\n')).toContain('[token]');
    expect(JSON.stringify(store.canaryPullRecords(REPO))).not.toContain(TOKEN);
    expect(fs.readFileSync(path.join(dir, 'trust.jsonl'), 'utf8')).not.toContain(TOKEN);
    expect(fs.readFileSync(path.join(dir, 'trust.jsonl'), 'utf8')).not.toContain('test_agent_canary_token');
    // The bearer is sent only in the header to the loopback source, never in the URL.
    expect(calls.every((c) => !c.url.includes(TOKEN))).toBe(true);
    expect(maskToken(`a ${TOKEN} b ${TOKEN}`, TOKEN)).toBe('a [token] b [token]');
  });
});

describe('K: the fixture\'s own machine pulls, holder or standby, and the record replicates', () => {
  const makeOn = (machine: string) => new PrDescriptionCanaryPull({
    store, source: () => source, resolveSecret: (n) => secrets[n] ?? null, selfMachineId: () => machine, fetchImpl, now: () => NOW, log: () => {},
  });
  it('the fixture machine\'s pass writes a record stamped with its own machine, keyed by machine, once per run', async () => {
    source = { ...SOURCE, machineId: 'm-fixture' };
    const p = makeOn('m-fixture');
    await p.pullAll([REPO]); await p.pullAll([REPO]);
    const recs = store.canaryPullRecords(REPO);
    expect(recs).toEqual([expect.objectContaining({ runId: 'canary-run-2-match', machine: 'm-fixture' })]);
    const lines = fs.readFileSync(path.join(dir, 'trust.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(lines.filter((l) => l.recordType === 'pr-description-canary-pull').map((l) => l.recordKey)).toEqual([expect.stringContaining(':m-fixture:127.0.0.1:47123:canary-run-2-match')]);
  });
  it('a machine whose source names another machine fetches nothing on its pass', async () => {
    source = { ...SOURCE, machineId: 'm-fixture' };
    await makeOn('m-holder').pullAll([REPO]);
    expect(calls).toEqual([]);
    expect(store.canaryPullRecords(REPO)).toEqual([]);
  });
  it('the holder reads the fixture machine\'s replicated record: ready on a fresh match, and not ready without one', async () => {
    source = { ...SOURCE, machineId: 'm-fixture' };
    const holder = makeOn('m-holder');
    expect(await holder.pullForReadiness(REPO)).toMatchObject({ ok: false, reason: 'source-on-another-machine' });
    expect(holder.records(REPO)).toEqual([]);
    await makeOn('m-fixture').pullAll([REPO]); // the same journal stands in for replication
    expect(await holder.pullForReadiness(REPO)).toEqual({ ok: true });
    expect(holder.records(REPO).map((r) => r.runId)).toEqual(['canary-run-2-match']);
    expect(canaryReadiness(REPO, holder.records(REPO), NOW)).toEqual({ ok: true });
    expect(calls).toHaveLength(1); // only the fixture machine fetched
  });
  it('a record written before machines were stamped is read only by a machine with the same local source', async () => {
    await store.write('pr-description-canary-pull', { repository: REPO, prNumber: 7, runId: 'legacy-run', result: 'match', steps: ['card', 'approve', 'dispatch', 'readback'], runAt: new Date(NOW - HOUR).toISOString(), source: '127.0.0.1:47123', at: new Date(NOW).toISOString() }, 'tj:pr-description-canary-pull:legacy');
    expect(makeOn('m-any').records(REPO).map((r) => r.runId)).toEqual(['legacy-run']);
    source = { ...SOURCE, machineId: 'm-fixture' };
    expect(makeOn('m-holder').records(REPO)).toEqual([]);
  });
});

describe('round 6: the fixture pull carries its own brakes (backoff and a breaker)', () => {
  afterEach(() => bindPrDescriptionTuning(null));
  const MIN = 60_000;
  it('pure: backoff doubles from 15 minutes to its cap; five failures open the breaker; a success closes it', () => {
    let b = CLOSED_PULL_BRAKE;
    b = canaryPullBrakeAfter(b, false, 0);
    expect(b).toEqual({ failures: 1, nextAtMs: 15 * MIN, openUntilMs: null });
    expect(canaryPullGate(b, 15 * MIN - 1)).toMatchObject({ allowed: false });
    expect(canaryPullGate(b, 15 * MIN)).toEqual({ allowed: true, halfOpen: false });
    b = canaryPullBrakeAfter(b, false, 0);
    expect(b.nextAtMs).toBe(30 * MIN);
    b = canaryPullBrakeAfter(canaryPullBrakeAfter(b, false, 0), false, 0);
    expect(b).toMatchObject({ failures: 4, openUntilMs: null });
    b = canaryPullBrakeAfter(b, false, 0);
    expect(b).toMatchObject({ failures: 5, openUntilMs: 24 * 60 * MIN });
    expect(canaryPullGate(b, 24 * 60 * MIN)).toEqual({ allowed: true, halfOpen: true });
    expect(canaryPullBrakeAfter(b, false, 24 * 60 * MIN).openUntilMs).toBe(48 * 60 * MIN); // the half-open failure reopens
    expect(canaryPullBrakeAfter(b, true, 24 * 60 * MIN)).toEqual(CLOSED_PULL_BRAKE);
  });
  it('the caps are tunable: a lower breaker threshold opens sooner', () => {
    bindPrDescriptionTuning(() => ({ trustJourney: { prDescription: { tuning: { canaryPullBreakerFailures: 2 } } } }));
    expect(canaryPullBrakeAfter(canaryPullBrakeAfter(CLOSED_PULL_BRAKE, false, 0), false, 0).openUntilMs).not.toBeNull();
  });
  it('an unreachable source is not contacted again until its backoff passes; a healthy one is contacted every pass', async () => {
    let now = NOW;
    const p = new PrDescriptionCanaryPull({ store, source: () => source, resolveSecret: (n) => secrets[n] ?? null, selfMachineId: () => 'm-self', fetchImpl, now: () => now, log: (e, d) => { logs.push(`${e} ${JSON.stringify(d)}`); } });
    served = new Error('connect ECONNREFUSED');
    expect(await p.pull(REPO)).toMatchObject({ reason: 'source-unreachable' });
    now += 5 * MIN;
    expect(await p.pull(REPO)).toMatchObject({ reason: 'source-backing-off', sentence: expect.stringContaining('waiting before asking it again') });
    expect(calls).toHaveLength(1);
    now += 10 * MIN;
    serve({ repository: 'jkheadley/instar', latest: run('match', 1) });
    expect(await p.pull(REPO)).toEqual({ ok: true });
    expect(calls).toHaveLength(2);
    now += 1;
    expect(await p.pull(REPO)).toEqual({ ok: true }); // closed again: no wait
    expect(calls).toHaveLength(3);
  });
  it('five consecutive failures open the breaker and log it once; nothing is contacted while it is open', async () => {
    let now = NOW;
    const p = new PrDescriptionCanaryPull({ store, source: () => source, resolveSecret: (n) => secrets[n] ?? null, selfMachineId: () => 'm-self', fetchImpl, now: () => now, log: (e, d) => { logs.push(`${e} ${JSON.stringify(d)}`); } });
    serve({ error: 'x' }, 500);
    for (let i = 0; i < 5; i++) { await p.pull(REPO); now += 7 * 60 * MIN; }
    expect(calls).toHaveLength(5);
    expect(logs.filter((l) => l.startsWith('pr-description-canary-pull-breaker-open'))).toHaveLength(1);
    expect(await p.pull(REPO)).toMatchObject({ reason: 'source-backing-off' });
    expect(calls).toHaveLength(5);
  });
});
