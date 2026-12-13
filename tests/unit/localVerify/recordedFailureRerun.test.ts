// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-1: the one explicit full rerun of a recorded failure (docs/specs/local-verify-recorded-failure-rerun.md).
 * Real fs in a temp state dir and a real LocalVerifyService; the run child, gh, the lease and the
 * clock are fakes. Covers the recorded answer, explicit opt-in, duplicates (sequential and
 * concurrent), a capacity refusal, restart, a changed head, the lease and preservation of the
 * original failure.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { waitFor } from '../../helpers/setup.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { LocalVerifyService, type LocalVerifyServiceSeams, type PrView } from '../../../src/localVerify/LocalVerifyService.js';
import { computePolicyHash } from '../../../src/localVerify/policy.js';
import type { LocalVerifyRecord } from '../../../src/localVerify/record.js';
import type { VerifyRunResult } from '../../../src/localVerify/orchestrator.js';
import {
  FAILURE_RERUN_LIMITS, failureRefOf, parseFailureRerunBody, statusForFailureRerunRefusal, type FailureRerunRequest,
} from '../../../src/localVerify/recordedFailureRerun.js';

const REPO = 'JKHeadley/instar';
const sha = (c: string) => c.repeat(40);
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'recordedFailureRerun.test.ts' }); });

const view = (over: Partial<PrView> = {}): PrView => ({
  author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: sha('a'), baseRefName: 'main', baseRefOid: sha('b'), ...over,
});

const record = (over: Partial<LocalVerifyRecord> = {}): LocalVerifyRecord => ({
  repo: REPO, pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', mergeTree: sha('d'),
  lanes: [{ name: 'unit', gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 }],
  nodeVersion: 'v24', machineId: 'm1', startedAt: '2026-12-12T23:00:00.000Z', finishedAt: '2026-12-13T02:00:00.000Z',
  outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
  verifierVersion: '1.0.0', policyHash: computePolicyHash(), ...over,
});
const ok = (r: LocalVerifyRecord): VerifyRunResult => ({ kind: 'record', record: r, reasons: [], overlaps: [], keptWorktree: null });

const READERS = [
  { name: 'decision-card', verdict: 'unrelated' as const, rationale: 'the two changed lines only frame a diagnostic' },
  { name: 'echo-turns', verdict: 'unrelated' as const, rationale: 'the failing file does not import the changed module' },
];

function setup(o: { stateDir?: string; views?: Record<number, PrView>; controls?: boolean; beforePrView?: () => Promise<void> } = {}) {
  const stateDir = o.stateDir ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvrerun-')));
  if (!o.stateDir) {
    dirs.push(stateDir);
    fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({
      v: 1, machineId: 'm1', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-12-12T00:00:00.000Z',
    }));
  }
  const views: Record<number, PrView> = o.views ?? { 1: view() };
  const spawned: Array<{ resultPath: string; resolve: (x: { status: number | null; signal: string | null }) => void }> = [];
  const alive = new Set<number>();
  let pid = 7000;
  let t = Date.parse('2026-12-13T02:10:00.000Z');
  const lease = { epoch: 4, holder: 'm1', holds: true };
  const seams: LocalVerifyServiceSeams = {
    prView: async (pr) => { if (o.beforePrView) await o.beforePrView(); return views[pr] ?? null; },
    baseHead: async () => views[1]?.baseRefOid ?? sha('b'),
    isPrOpen: async () => true,
    spawnRun: (a) => {
      const p = ++pid;
      alive.add(p);
      let resolve!: (x: { status: number | null; signal: string | null }) => void;
      const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { resolve = r; });
      spawned.push({ resultPath: a.args[a.args.indexOf('--result') + 1], resolve: (x) => { alive.delete(p); resolve(x); } });
      return { pid: p, exited };
    },
    isGroupAlive: (g) => alive.has(g),
    killGroup: (g) => { alive.delete(g); },
    readProcessArgs: async () => null,
    foreignSuiteHolders: () => [],
    suiteCapacity: () => 1,
    now: () => t,
    setTimer: () => {},
  };
  const svc = new LocalVerifyService({
    repo: REPO, stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'm1', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' },
  }, seams);
  svc.setQueueControlsEnabled(() => o.controls ?? true);
  svc.setPeerWiring({ lease: { holdsLease: () => lease.holds, leaseEpoch: () => lease.epoch, holderMachineId: () => lease.holder } });
  const flush = () => new Promise((r) => setImmediate(r));
  const finish = async (i: number, result: VerifyRunResult) => {
    fs.writeFileSync(spawned[i].resultPath, JSON.stringify(result));
    spawned[i].resolve({ status: 0, signal: null });
    await flush(); await flush();
  };
  const audits = () => {
    const p = path.join(stateDir, 'logs', 'local-verify.jsonl');
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown> & { event: string }) : [];
  };
  const journal = () => fs.readFileSync(path.join(stateDir, 'state', 'local-verify', 'journal.jsonl'), 'utf-8').split('\n').filter(Boolean)
    .map((l) => (JSON.parse(l) as { record: LocalVerifyRecord }).record);
  const storeFile = path.join(stateDir, 'state', 'local-verify', 'failure-reruns.json');
  return { svc, stateDir, views, spawned, lease, finish, flush, audits, journal, storeFile, advance: (ms: number) => { t += ms; } };
}

/** PR 1 has one recorded failure on base b; returns its reference. */
async function recordedFailure(s: ReturnType<typeof setup>): Promise<string> {
  await s.svc.request(1);
  await s.finish(0, ok(record({ outcome: 'failure', failedFiles: ['tests/unit/graph-member-loss-historical-execution.test.ts'] })));
  const r = await s.svc.request(1);
  if (!r.ok || r.status !== 'recorded' || !r.failureRef) throw new Error(`expected a recorded failure, got ${JSON.stringify(r)}`);
  return r.failureRef;
}

const ask = (ref: string, over: Partial<FailureRerunRequest> = {}): FailureRerunRequest =>
  ({ pr: 1, headSha: sha('a'), failureRef: ref, by: 'echo-increasing-throughput', reason: 'two readers judged it unrelated', readers: READERS, ...over });

describe('recordedFailureRerun pure parts', () => {
  it('failureRefOf names one exact failure and changes with any identifying field', () => {
    const r = record({ outcome: 'failure' });
    expect(failureRefOf(r)).toMatch(/^[0-9a-f]{16}$/);
    expect(failureRefOf(r)).toBe(failureRefOf({ ...r }));
    expect(failureRefOf({ ...r, finishedAt: '2026-12-13T02:00:01.000Z' })).not.toBe(failureRefOf(r));
    expect(failureRefOf({ ...r, baseSha: sha('c') })).not.toBe(failureRefOf(r));
  });

  it('parseFailureRerunBody needs two distinct readers judging it unrelated, none the requester, and no other field', () => {
    const good = { pr: 1, headSha: sha('a'), failureRef: 'a'.repeat(16), by: 'steward', reason: 'r', readers: READERS };
    expect(parseFailureRerunBody(good)).toMatchObject({ ok: true, pr: 1, readers: READERS });
    expect(parseFailureRerunBody({ ...good, force: true }).ok).toBe(false);
    expect(parseFailureRerunBody({ ...good, readers: [READERS[0]] }).ok).toBe(false);
    expect(parseFailureRerunBody({ ...good, readers: [READERS[0], { ...READERS[0], rationale: 'x' }] }).ok).toBe(false);
    expect(parseFailureRerunBody({ ...good, readers: [READERS[0], { ...READERS[1], verdict: 'related' }] }).ok).toBe(false);
    expect(parseFailureRerunBody({ ...good, by: 'echo-turns' }).ok).toBe(false);
    expect(parseFailureRerunBody({ ...good, readers: [READERS[0], { ...READERS[1], rationale: 'r'.repeat(FAILURE_RERUN_LIMITS.rationaleChars + 1) }] }).ok).toBe(false);
    expect(parseFailureRerunBody({ ...good, headSha: 'abc' }).ok).toBe(false);
    expect(parseFailureRerunBody({ ...good, failureRef: 'TOKEN' }).ok).toBe(false);
  });

  it('refusal statuses', () => {
    expect(statusForFailureRerunRefusal('rerun-spent')).toBe(409);
    expect(statusForFailureRerunRefusal('head-moved')).toBe(409);
    expect(statusForFailureRerunRefusal('queue-full')).toBe(429);
    expect(statusForFailureRerunRefusal('disabled')).toBe(404);
    expect(statusForFailureRerunRefusal('state-unwritable')).toBe(503);
  });
});

describe('LocalVerifyService.operatorRerunRecordedFailure', () => {
  it('a recorded failure is answered with its reference and never re-run by itself', async () => {
    const s = setup();
    const ref = await recordedFailure(s);
    expect(ref).toBe(failureRefOf(s.journal()[0]));
    expect(await s.svc.request(1)).toMatchObject({ status: 'recorded', failureRef: ref, failureRerun: 'not-spent' });
    expect(await s.svc.request(1, { explicit: false })).toMatchObject({ status: 'recorded' });
    await s.flush();
    expect(s.spawned).toHaveLength(1);
  });

  it('explicit opt-in admits one durable rerun; a second red closes the route; the first red stays in the journal', async () => {
    const s = setup();
    const ref = await recordedFailure(s);
    const r = await s.svc.operatorRerunRecordedFailure(ask(ref));
    expect(r).toMatchObject({ ok: true, status: 'admitted', failureRef: ref, admission: { counts: 'first-pass-rerun', readers: READERS } });
    expect(JSON.parse(fs.readFileSync(s.storeFile, 'utf-8')).records).toHaveLength(1);
    await waitFor(() => s.spawned.length === 2);
    expect(s.audits().find((a) => a.event === 'recorded-failure-rerun-admitted')).toMatchObject({ pr: 1, failureRef: ref, counts: 'first-pass-rerun', by: 'echo-increasing-throughput' });
    await s.finish(1, ok(record({ outcome: 'failure', startedAt: '2026-12-13T02:11:00.000Z', finishedAt: '2026-12-13T05:00:00.000Z' })));
    expect(s.audits().find((a) => a.event === 'recorded-failure-rerun-result')).toMatchObject({ outcome: 'failure', counts: 'first-pass-rerun', firstPassGreen: false, failureRef: ref });
    // Closed for this head: the new red's reference is refused too, and nothing runs again.
    const again = await s.svc.request(1);
    expect(again).toMatchObject({ status: 'recorded', failureRerun: 'spent' });
    const newRef = (again as { failureRef: string }).failureRef;
    expect(await s.svc.operatorRerunRecordedFailure(ask(newRef))).toMatchObject({ ok: false, code: 'rerun-spent' });
    expect(await s.svc.operatorRerunRecordedFailure(ask(ref))).toMatchObject({ ok: false, code: 'rerun-spent' });
    expect(s.spawned).toHaveLength(2);
    expect(s.journal().map((x) => x.outcome)).toEqual(['failure', 'failure']);
  });

  it('a green rerun is linked to the failure and counted as a rerun, never a first-pass green', async () => {
    const s = setup();
    const ref = await recordedFailure(s);
    await s.svc.operatorRerunRecordedFailure(ask(ref));
    await waitFor(() => s.spawned.length === 2);
    s.advance(60_000);
    await s.finish(1, ok(record({ startedAt: '2026-12-13T02:11:00.000Z', finishedAt: '2026-12-13T05:00:00.000Z' })));
    expect(s.svc.failureRerunsInfo()[0]).toMatchObject({ failureRef: ref, counts: 'first-pass-rerun', result: { outcome: 'success', source: 'run' } });
    expect(s.audits().find((a) => a.event === 'recorded-failure-rerun-result')).toMatchObject({ outcome: 'success', firstPassGreen: false });
  });

  it('duplicates: a repeat returns the existing admission; two at once spend once and start one run', async () => {
    const s = setup();
    const ref = await recordedFailure(s);
    const [a, b] = await Promise.all([s.svc.operatorRerunRecordedFailure(ask(ref)), s.svc.operatorRerunRecordedFailure(ask(ref))]);
    expect([a, b].map((x) => (x.ok ? x.status : x.code)).sort()).toEqual(['admitted', 'already-admitted']);
    expect(await s.svc.operatorRerunRecordedFailure(ask(ref))).toMatchObject({ ok: true, status: 'already-admitted' });
    await waitFor(() => s.spawned.length === 2);
    await s.flush();
    expect(s.spawned).toHaveLength(2);
    expect(JSON.parse(fs.readFileSync(s.storeFile, 'utf-8')).records).toHaveLength(1);
  });

  it('a capacity refusal spends nothing', async () => {
    const views: Record<number, PrView> = { 1: view() };
    for (let pr = 2; pr <= 30; pr++) views[pr] = view({ headRefOid: (pr.toString(16).padStart(2, '0')).repeat(20) });
    const s = setup({ views });
    const ref = await recordedFailure(s);
    let full = false;
    for (let pr = 2; pr <= 30 && !full; pr++) { const r = await s.svc.request(pr); full = !r.ok && r.code === 'queue-full'; }
    expect(full).toBe(true);
    expect(await s.svc.operatorRerunRecordedFailure(ask(ref))).toMatchObject({ ok: false, code: 'queue-full' });
    expect(fs.existsSync(s.storeFile)).toBe(false);
    expect(s.audits().some((a) => a.event === 'recorded-failure-rerun-admitted')).toBe(false);
  });

  it('a changed head needs ordinary admission; a wrong reference, a moved lease and controls off are refused; none spends', async () => {
    const s = setup();
    const ref = await recordedFailure(s);
    expect(await s.svc.operatorRerunRecordedFailure(ask('f'.repeat(16)))).toMatchObject({ ok: false, code: 'failure-not-current' });
    s.views[1] = view({ headRefOid: sha('e') });
    expect(await s.svc.operatorRerunRecordedFailure(ask(ref))).toMatchObject({ ok: false, code: 'head-moved' });
    expect(s.svc.snapshot().inFlight).toBeNull(); // the old head's record was not disturbed and nothing started
    s.views[1] = view();
    // The lease moves while the PR is being read: refused after the read.
    const moving = setup({ beforePrView: async () => { moving.lease.epoch = 5; } });
    const ref2 = await recordedFailure(moving);
    moving.lease.epoch = 4;
    expect(await moving.svc.operatorRerunRecordedFailure(ask(ref2))).toMatchObject({ ok: false, code: 'lease-lost' });
    const off = setup({ controls: false });
    expect(await off.svc.operatorRerunRecordedFailure(ask(ref))).toMatchObject({ ok: false, code: 'disabled' });
    for (const x of [s, moving, off]) expect(fs.existsSync(x.storeFile)).toBe(false);
  });

  it('restart: the spend and the queued rerun survive; a spend that never reached the queue is placed again once', async () => {
    const views = { 1: view(), 2: view({ headRefOid: sha('c') }) };
    const s = setup({ views });
    const ref = await recordedFailure(s);
    await s.svc.request(2); // runs first, so the rerun waits in the queue
    await waitFor(() => s.spawned.length === 2);
    expect(await s.svc.operatorRerunRecordedFailure(ask(ref))).toMatchObject({ status: 'admitted' });
    const after = setup({ stateDir: s.stateDir, views });
    await after.svc.rebuildIndex();
    await after.svc.restoreQueue();
    expect(after.svc.snapshot().queue.some((e) => e.pr === 1 && e.headSha === sha('a'))).toBe(true);
    expect(await after.svc.operatorRerunRecordedFailure(ask(ref))).toMatchObject({ ok: true, status: 'already-admitted' });
    // Lost queue write (the spend was durable, the queue was not): one placement, no second spend.
    const q = path.join(s.stateDir, 'state', 'local-verify', 'queue.json');
    fs.writeFileSync(q, JSON.stringify({ v: 1, entries: [] }));
    const lost = setup({ stateDir: s.stateDir, views });
    await lost.svc.rebuildIndex();
    await lost.svc.restoreQueue();
    expect(await lost.svc.operatorRerunRecordedFailure(ask(ref))).toMatchObject({ ok: true, status: 'already-admitted' });
    expect(lost.audits().some((a) => a.event === 'recorded-failure-rerun-resumed')).toBe(true);
    expect(JSON.parse(fs.readFileSync(s.storeFile, 'utf-8')).records).toHaveLength(1);
  });

  it('the original failure stays in the journal across a boot compaction after the rerun records', async () => {
    const s = setup();
    const ref = await recordedFailure(s);
    await s.svc.operatorRerunRecordedFailure(ask(ref));
    await waitFor(() => s.spawned.length === 2);
    s.advance(60_000);
    await s.finish(1, ok(record({ startedAt: '2026-12-13T02:11:00.000Z', finishedAt: '2026-12-13T05:00:00.000Z' })));
    const booted = setup({ stateDir: s.stateDir });
    await booted.svc.rebuildIndex();
    const lines = booted.journal();
    expect(lines.map((x) => x.outcome)).toEqual(['failure', 'success']);
    expect(failureRefOf(lines[0])).toBe(ref);
    expect(await booted.svc.request(1)).toMatchObject({ status: 'recorded', record: { outcome: 'success' } });
  });
});
