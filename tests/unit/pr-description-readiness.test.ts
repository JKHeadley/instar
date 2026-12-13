// safe-git-allow: test file — SafeFsExecutor.safeRmSync is per-test tmpdir cleanup only.
/**
 * Section 6 of docs/specs/pr-description-route.md: the holder checks the readiness conditions per protected
 * repository (F4: the last end-to-end canary within its cadence must show `match`; a historical readback no longer
 * counts) and publishes a record with a result per repository on change plus a 6-hour heartbeat. The shell guard asks the server, which answers
 * from the latest record (F6: no copy file). Not ready opens a degradation naming the failed condition in
 * plain words; ready clears it. Raw edits the guard allowed are parsed strictly and recorded on the holder.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { foldableRawEdit, LocalFileTrustSink, RAW_EDITS_KEPT, TrustJourneyStore } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { DEGRADE_STATE_FILE, guardReadiness, parseRawEditReport, PrDescriptionReadiness, READINESS_BACKOFF_CAP_MS, READINESS_BACKOFF_STATE_FILE, READINESS_FRESH_MS, READINESS_MAX_REPOS_PER_PASS, readinessRepoNextCheckMs, readinessReposToCheck } from '../../src/core/trustJourney/prDescriptionReadiness.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { migratePrDescriptionGuardEnforcement } from '../../src/core/trustJourney/prDescriptionReadiness.js';

const HOUR = 3_600_000;
let dir: string; let store: TrustJourneyStore; let now: number;
let holds: boolean; let cardOn: boolean; let approval: boolean; let access: 'ok' | 'no-credential' | 'no-access';
let currentHolder: string | null; let degraded: Array<string | null>; let guardOn: boolean; let reads: number;

function readiness(machineId = 'm-holder') {
  return new PrDescriptionReadiness({
    store, holdsLease: () => holds, machineId, currentHolder: () => currentHolder,
    cardOn: () => cardOn, guardOn: () => guardOn, approvalPathAvailable: async () => approval,
    protectedRepositories: () => ['jkheadley/instar'],
    readRepository: async () => { reads++; return access === 'ok' ? { ok: true } : { ok: false, why: access }; },
    stateDir: dir, degrade: (m) => { degraded.push(m); }, now: () => now,
  });
}
const brake = () => JSON.parse(fs.readFileSync(path.join(dir, DEGRADE_STATE_FILE), 'utf8'));
const latest = () => store.descriptionReadiness()!;
const records = () => fs.readFileSync(path.join(dir, 'trust.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.recordType === 'pr-description-readiness');

let canaryN = 0;
/** One canary record for a repository, `hoursAgo` before now. */
async function canary(result: 'match' | 'failed', hoursAgo = 1, repository = 'JKHeadley/instar') {
  canaryN++;
  await store.write('pr-description-canary', {
    runId: `canary-run-${canaryN}`, repository, prNumber: 7, result, steps: result === 'match' ? ['card', 'approve', 'dispatch', 'readback'] : ['card'],
    ...(result === 'failed' ? { failedStep: 'approve' } : {}), at: new Date(now - hoursAgo * HOUR).toISOString(),
  }, `tj:pr-description-canary:${repository.toLowerCase()}#7:canary-run-${canaryN}`);
}
/** The old evidence (F4): a historical readback match. It must no longer make anything ready. */
async function matchedEditWithin(days: number) {
  await store.write('pr-description-readback', { approvalId: 'x', prNumber: 1, repository: 'JKHeadley/instar', result: 'match', at: new Date(now - days * 24 * HOUR).toISOString() }, 'tj:pr-description-readback:x');
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-readiness-'));
  store = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust.jsonl')));
  now = Date.parse('2026-12-06T12:00:00.000Z');
  holds = true; cardOn = true; approval = true; access = 'ok'; currentHolder = 'm-holder'; degraded = []; guardOn = true; reads = 0;
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'pr-readiness test cleanup' }); });

describe('description route readiness', () => {
  it('is ready when all four conditions hold, publishes it per repository, and the guard answer says ready', async () => {
    await canary('match', 3);
    const r = readiness();
    await r.tick();
    expect(records()).toHaveLength(1);
    expect(latest()).toMatchObject({ ready: true, holder: 'm-holder', reasons: [], repositories: [{ repository: 'jkheadley/instar', ready: true, reasons: [] }] });
    expect(r.forGuard('JKHeadley/instar')).toEqual({ ready: true, reason: 'ready' });
    expect(degraded).toEqual([]);
  });

  it('writes no readiness copy file for the guard (F6)', async () => {
    await canary('match', 3);
    await readiness().tick();
    expect(fs.existsSync(path.join(dir, 'state', 'pr-description-guard-readiness.json'))).toBe(false);
  });

  it('names each failed condition in plain words', async () => {
    cardOn = false; approval = false; access = 'no-access';
    await readiness().tick();
    const c = latest();
    expect(c.ready).toBe(false);
    expect(c.reasons).toEqual([
      'the description card is switched off',
      'no approval path is available (no paired device with a current acceptance and no chat acceptance)',
      'no GitHub read access to jkheadley/instar on this machine',
      'no end-to-end canary has run for jkheadley/instar',
    ]);
    // Round 8: card off, no approval path and no read access each mean no governed route can complete, so the guard
    // observes (the transient-failure case below keeps the ruled refusal).
    expect(degraded[0]).toMatch(/^Description card not ready: .*no GitHub read access to jkheadley\/instar on this machine.*the shell guard observes \(allows, records and reads back raw description edits\) instead of refusing/);
    expect(degraded[0]).not.toMatch(/keeps refusing/);
    expect(degraded[0]).not.toMatch(/allowed again/);
  });

  it('a missing credential is not ready; a recent historical readback match no longer stands in for the canary (F4)', async () => {
    access = 'no-credential';
    await matchedEditWithin(1);
    await readiness().tick();
    expect(latest().reasons).toEqual(['no GitHub read credential on this machine for jkheadley/instar', 'no end-to-end canary has run for jkheadley/instar']);
  });

  describe('per-repository canary readiness (F4/F5)', () => {
    it('ready: the last canary within a day plus the grace shows match', async () => {
      await canary('failed', 30);
      await canary('match', 24 + 5);
      await readiness().tick();
      expect(latest().repositories).toEqual([{ repository: 'jkheadley/instar', ready: true, reasons: [] }]);
    });
    it('stale: the last canary is older than a day plus the grace, even though it matched', async () => {
      await canary('match', 24 + 6 + 0.01);
      await readiness().tick();
      expect(latest().ready).toBe(false);
      expect(latest().reasons).toEqual([expect.stringMatching(/^the last end-to-end canary for jkheadley\/instar is older than its cadence plus 6 hours$/)]);
    });
    it('failed: an older match does not count once a later run failed', async () => {
      await canary('match', 5);
      await canary('failed', 1);
      await readiness().tick();
      expect(latest().reasons).toEqual(['the last end-to-end canary for jkheadley/instar failed at the approve step']);
      expect(degraded[0]).toContain('failed at the approve step');
    });
    it('the breaker opening is named: three consecutive failures', async () => {
      await canary('failed', 5); await canary('failed', 3); await canary('failed', 1);
      await readiness().tick();
      expect(latest().reasons[0]).toMatch(/failed 3 times in a row .*full runs are paused until a probe passes/);
    });
    it("one repository's success never makes another ready; the guard answers per repository", async () => {
      const two = new PrDescriptionReadiness({
        store, holdsLease: () => true, machineId: 'm-holder', currentHolder: () => 'm-holder', cardOn: () => true, guardOn: () => true,
        approvalPathAvailable: async () => true, protectedRepositories: () => ['jkheadley/instar', 'jkheadley/other'],
        readRepository: async () => ({ ok: true }), stateDir: dir, degrade: (m) => { degraded.push(m); }, now: () => now,
      });
      await canary('match', 1, 'JKHeadley/instar');
      await two.tick();
      expect(latest().ready).toBe(false);
      expect(latest().repositories).toEqual([
        { repository: 'jkheadley/instar', ready: true, reasons: [] },
        { repository: 'jkheadley/other', ready: false, reasons: ['no end-to-end canary has run for jkheadley/other'] },
      ]);
    });
    it('an injected canary source is read instead of the local journal (the serving agent reading the test agent\'s records)', async () => {
      const r = new PrDescriptionReadiness({
        store, holdsLease: () => true, machineId: 'm-holder', currentHolder: () => 'm-holder', cardOn: () => true, guardOn: () => true,
        approvalPathAvailable: async () => true, protectedRepositories: () => ['jkheadley/instar'], readRepository: async () => ({ ok: true }),
        stateDir: dir, degrade: () => {}, now: () => now,
        canaryRecords: () => [{ runId: 'remote-run-1', repository: 'JKHeadley/instar', prNumber: 7, result: 'match', steps: ['card', 'approve', 'dispatch', 'readback'], at: new Date(now - HOUR).toISOString() }],
      });
      await r.tick();
      expect(latest().ready).toBe(true);
    });
  });

  describe('round 6: write ability is the connector\'s, never the server credential\'s push permission', () => {
    const withWrite = (write: (repo: string) => Promise<{ ok: true } | { ok: false; why: string }>) => new PrDescriptionReadiness({
      store, holdsLease: () => true, machineId: 'm-holder', currentHolder: () => 'm-holder', cardOn: () => true, guardOn: () => true,
      approvalPathAvailable: async () => true, protectedRepositories: () => ['jkheadley/instar', 'someone/else'], readRepository: async () => ({ ok: true }),
      connectorWriteAccess: write, stateDir: dir, degrade: () => {}, now: () => now,
    });
    it('a repository the connector cannot write is not ready; another the connector can write stays ready', async () => {
      await canary('match', 1); await canary('match', 1, 'someone/else');
      const out = await withWrite(async (repo) => (repo === 'jkheadley/instar' ? { ok: false, why: 'no-write-access' } : { ok: true })).evaluate();
      expect(out.repositories).toEqual([
        { repository: 'jkheadley/instar', ready: false, reasons: ['the GitHub connector cannot write jkheadley/instar'], observe: true }, // round 8: a failed connector observes
        { repository: 'someone/else', ready: true, reasons: [] },
      ]);
      expect(out.ready).toBe(false);
    });
    it('a write check that could not run is named differently from a missing permission', async () => {
      await canary('match', 1); await canary('match', 1, 'someone/else');
      const out = await withWrite(async () => ({ ok: false, why: 'failed' })).evaluate();
      expect(out.repositories[0].reasons).toEqual(["the GitHub connector's write ability for jkheadley/instar could not be checked just now"]);
    });
    it('with push on every repository and a current canary, every repository is ready', async () => {
      await canary('match', 1); await canary('match', 1, 'someone/else');
      expect((await withWrite(async () => ({ ok: true })).evaluate()).ready).toBe(true);
    });
    it('with no connector check (a read-only server credential), a current canary match is the write proof: ready', async () => {
      await canary('match', 1); await canary('match', 1, 'someone/else');
      const r = new PrDescriptionReadiness({
        store, holdsLease: () => true, machineId: 'm-holder', currentHolder: () => 'm-holder', cardOn: () => true, guardOn: () => true,
        approvalPathAvailable: async () => true, protectedRepositories: () => ['jkheadley/instar', 'someone/else'], readRepository: async () => ({ ok: true }),
        stateDir: dir, degrade: () => {}, now: () => now,
      });
      expect((await r.evaluate()).ready).toBe(true);
    });
    it('round 6 observe mode: with no full-diff surface the guard is told observe, not ready; with one it gets the ordinary answer', () => {
      const mk = (surface: boolean) => new PrDescriptionReadiness({
        store, holdsLease: () => true, machineId: 'm-holder', currentHolder: () => 'm-holder', cardOn: () => true, guardOn: () => true,
        approvalPathAvailable: async () => true, protectedRepositories: () => ['jkheadley/instar'], readRepository: async () => ({ ok: true }),
        fullDiffSurface: () => surface, stateDir: dir, degrade: () => {}, now: () => now,
      });
      expect(mk(false).forGuard('JKHeadley/instar')).toMatchObject({ ready: false, observe: true });
      expect(mk(true).forGuard('JKHeadley/instar').observe).toBeUndefined();
      expect(mk(false).forGuard('someone/unprotected').observe).toBeUndefined();
    });
  });

  it('publishes only on change, plus a heartbeat every 6 hours', async () => {
    await canary('match', 1);
    const r = readiness();
    await r.tick();
    now += 15 * 60_000; await r.tick();
    now += 15 * 60_000; await r.tick();
    expect(records()).toHaveLength(1);
    now += 6 * HOUR; await r.tick();
    expect(records()).toHaveLength(2);
    access = 'no-access'; now += 15 * 60_000; await r.tick();
    expect(records()).toHaveLength(3);
    expect(records()[2].ready).toBe(false);
  });

  it('clears the degradation when readiness returns', async () => {
    access = 'no-access';
    await canary('match', 1);
    const r = readiness();
    await r.tick();
    access = 'ok'; now += 15 * 60_000; await r.tick();
    expect(degraded).toEqual([expect.stringContaining('not ready'), null]);
  });

  it('a non-holder publishes nothing, and answers the guard from the latest record with its own view of the holder', async () => {
    await canary('match', 1);
    await readiness().tick();
    holds = false;
    const other = readiness('m-other');
    await other.tick();
    expect(records()).toHaveLength(1);
    expect(other.forGuard('jkheadley/instar')).toEqual({ ready: true, reason: 'ready' });
    currentHolder = 'm-new';
    expect(other.forGuard('jkheadley/instar')).toEqual({ ready: false, reason: 'not-written-by-current-holder' });
  });

  it('a lease move makes the new holder publish under its own name', async () => {
    await canary('match', 1);
    await readiness().tick();
    currentHolder = 'm-new';
    await readiness('m-new').tick();
    expect(records().map((x) => x.holder)).toEqual(['m-holder', 'm-new']);
    expect(readiness('m-new').forGuard('jkheadley/instar')).toEqual({ ready: true, reason: 'ready' });
  });

  it('with no record yet, the guard answer is not ready', async () => {
    holds = false;
    const r = readiness();
    await r.tick();
    expect(r.forGuard('jkheadley/instar')).toEqual({ ready: false, reason: 'no-readiness-record' });
  });

  it('with the guard switched off (the shipped default) it reads nothing, records nothing and degrades nothing', async () => {
    guardOn = false; cardOn = false; approval = false; access = 'no-access';
    const r = readiness();
    await r.tick();
    now += 25 * 60_000; await r.tick();
    expect(reads).toBe(0);
    expect(fs.existsSync(path.join(dir, 'trust.jsonl')) ? records() : []).toHaveLength(0);
    expect(degraded).toEqual([]);
    expect(r.forGuard('jkheadley/instar')).toEqual({ ready: false, reason: 'guard-switched-off' });
  });

  it('switching the guard off clears an open degradation and makes the copy not ready', async () => {
    access = 'no-access';
    const r = readiness();
    await r.tick();
    expect(degraded).toEqual([expect.stringContaining('not ready')]);
    guardOn = false; now += 15 * 60_000; await r.tick();
    expect(degraded).toEqual([expect.stringContaining('not ready'), null]);
    expect(r.forGuard('jkheadley/instar').ready).toBe(false);
    expect(brake()).toEqual({ degraded: null });
  });

  it('a restart does not repeat the degradation early: its last report time is kept in its own state file', async () => {
    access = 'no-access';
    await readiness().tick();
    expect(degraded).toHaveLength(1);
    expect(brake().degraded).toMatchObject({ atMs: now });
    now += 15 * 60_000; await readiness().tick(); // a fresh instance, as after a restart
    expect(degraded).toHaveLength(1);
    now += 15 * 60_000; await readiness().tick();
    expect(degraded).toHaveLength(2);
  });
});

describe('bounded readiness checks (decision 15: per-repository backoff, breaker, per-pass cap)', () => {
  const MIN = 60_000;
  it('a passing repository is checked every pass; a failing one backs off 15, 30, 60, 120 minutes, and the breaker opens at 5', () => {
    expect(readinessRepoNextCheckMs(null)).toEqual({ atMs: Number.NEGATIVE_INFINITY, breakerOpen: false });
    expect(readinessRepoNextCheckMs({ failures: 0, lastCheckedMs: 0 }).atMs).toBe(Number.NEGATIVE_INFINITY);
    expect(readinessRepoNextCheckMs({ failures: 1, lastCheckedMs: 0 })).toEqual({ atMs: 15 * MIN, breakerOpen: false });
    expect(readinessRepoNextCheckMs({ failures: 2, lastCheckedMs: 0 })).toEqual({ atMs: 30 * MIN, breakerOpen: false });
    expect(readinessRepoNextCheckMs({ failures: 4, lastCheckedMs: 0 })).toEqual({ atMs: 120 * MIN, breakerOpen: false });
    expect(readinessRepoNextCheckMs({ failures: 5, lastCheckedMs: 0 })).toEqual({ atMs: READINESS_BACKOFF_CAP_MS, breakerOpen: true });
    expect(readinessRepoNextCheckMs({ failures: 40, lastCheckedMs: 0 })).toEqual({ atMs: 24 * HOUR, breakerOpen: true });
  });
  it('at most the per-pass cap of repositories is checked, oldest check first', () => {
    const repos = Array.from({ length: READINESS_MAX_REPOS_PER_PASS + 3 }, (_, i) => `o/r${i}`);
    const state = new Map(repos.map((r, i) => [r, { failures: 0, lastCheckedMs: 1000 - i, last: null }]));
    const picked = readinessReposToCheck(repos, state, 2000);
    expect(picked).toHaveLength(READINESS_MAX_REPOS_PER_PASS);
    expect(picked[0]).toBe(repos[repos.length - 1]);
    // A repository in backoff is not picked.
    state.set('o/r0', { failures: 3, lastCheckedMs: 1999, last: null });
    expect(readinessReposToCheck(['o/r0', 'o/r1'], state, 2000)).toEqual(['o/r1']);
  });
  it('a failing repository is not re-read every pass, keeps its last reasons, and the backoff survives a restart', async () => {
    access = 'no-access';
    await canary('match', 1);
    await readiness().tick();
    expect(reads).toBe(1);
    now += 15 * MIN; await readiness().tick(); // a fresh instance: the backoff state is on disk
    expect(reads).toBe(2);
    now += 15 * MIN; await readiness().tick(); // 2 failures: the next check is 30 minutes after the last
    expect(reads).toBe(2);
    expect(latest().repositories[0]).toMatchObject({ ready: false, reasons: expect.arrayContaining([expect.stringContaining('no GitHub read access'), expect.stringContaining('re-checked after a backoff')]) });
    expect(JSON.parse(fs.readFileSync(path.join(dir, READINESS_BACKOFF_STATE_FILE), 'utf8')).repositories['jkheadley/instar']).toMatchObject({ failures: 2 });
    now += 15 * MIN; await readiness().tick();
    expect(reads).toBe(3);
    // A passing check resets the backoff.
    access = 'ok'; now += 60 * MIN; await readiness().tick();
    expect(reads).toBe(4);
    expect(latest().repositories[0]).toMatchObject({ ready: true });
    now += 15 * MIN; await readiness().tick();
    expect(reads).toBe(5);
  });
  it('the breaker: after 5 consecutive failures a repository is checked once per 24 hours', async () => {
    access = 'no-access';
    const r = readiness();
    for (let i = 0; i < 5; i++) { await r.tick(); now += 24 * HOUR; }
    expect(reads).toBe(5);
    expect(r.repositoryCheckState('jkheadley/instar')).toMatchObject({ failures: 5 });
    const after = reads;
    for (let i = 0; i < 95; i++) { now += 15 * MIN; await r.tick(); } // just under 24 hours of passes
    expect(reads).toBe(after + 1);
  });
});

describe('guard readiness answer (F6, pure)', () => {
  type Entry = { repository: string; ready: boolean; reasons: string[] };
  const rec = (over: Partial<{ ready: boolean; holder: string; reasons: string[]; repositories: Entry[]; at: string }> = {}) => ({
    ready: true, holder: 'm1', reasons: [], repositories: [{ repository: 'jkheadley/instar', ready: over.ready ?? true, reasons: over.reasons ?? [] }], at: new Date(now).toISOString(), ...over,
  });
  const base = () => ({ guardOn: true, protectedRepositories: ['jkheadley/instar'], latest: rec(), currentHolder: 'm1', nowMs: now, repo: 'JKHeadley/Instar' });

  it('ready: switch on, protected repository (any case), fresh, written by the current holder, ready', () => {
    expect(guardReadiness(base())).toEqual({ ready: true, reason: 'ready' });
  });
  it('stale: at or past 7 hours old, or dated well in the future', () => {
    expect(guardReadiness({ ...base(), latest: rec({ at: new Date(now - READINESS_FRESH_MS).toISOString() }) })).toEqual({ ready: false, reason: 'stale-readiness-record' });
    expect(guardReadiness({ ...base(), latest: rec({ at: new Date(now - READINESS_FRESH_MS + 1000).toISOString() }) }).ready).toBe(true);
    expect(guardReadiness({ ...base(), latest: rec({ at: new Date(now + 10 * 60_000).toISOString() }) }).reason).toBe('stale-readiness-record');
    expect(guardReadiness({ ...base(), latest: rec({ at: 'garbage' }) }).reason).toBe('stale-readiness-record');
  });
  it('non-holder: written by a machine that no longer holds the lease, or the holder is unknown', () => {
    expect(guardReadiness({ ...base(), currentHolder: 'm2' })).toEqual({ ready: false, reason: 'not-written-by-current-holder' });
    expect(guardReadiness({ ...base(), currentHolder: null })).toEqual({ ready: false, reason: 'lease-holder-unknown' });
  });
  it('unknown repository: not-a-protected-repository', () => {
    expect(guardReadiness({ ...base(), repo: 'someone/else' })).toEqual({ ready: false, reason: 'not-a-protected-repository' });
  });
  it('switch off: never ready', () => {
    expect(guardReadiness({ ...base(), guardOn: false })).toEqual({ ready: false, reason: 'guard-switched-off' });
  });
  it("per repository: the answer is that repository's entry; a record without an entry for it is not ready", () => {
    const protectedTwo = { ...base(), protectedRepositories: ['jkheadley/instar', 'jkheadley/other'] };
    const mixed = rec({ ready: false, reasons: ['no end-to-end canary has run for jkheadley/other'], repositories: [
      { repository: 'jkheadley/instar', ready: true, reasons: [] },
      { repository: 'jkheadley/other', ready: false, reasons: ['no end-to-end canary has run for jkheadley/other'] },
    ] });
    expect(guardReadiness({ ...protectedTwo, latest: mixed })).toEqual({ ready: true, reason: 'ready' });
    expect(guardReadiness({ ...protectedTwo, latest: mixed, repo: 'jkheadley/other' })).toEqual({ ready: false, reason: 'route-not-ready: no end-to-end canary has run for jkheadley/other' });
    expect(guardReadiness({ ...protectedTwo, latest: rec({ repositories: [] }), repo: 'jkheadley/other' })).toEqual({ ready: false, reason: 'repository-not-in-readiness-record' });
  });
  it('a not-ready record says why; no record says so', () => {
    expect(guardReadiness({ ...base(), latest: rec({ ready: false, reasons: ['a', 'b'] }) })).toEqual({ ready: false, reason: 'route-not-ready: a; b' });
    expect(guardReadiness({ ...base(), latest: null })).toEqual({ ready: false, reason: 'no-readiness-record' });
  });
});

describe('raw-edit reports (F6)', () => {
  const SHA = 'a'.repeat(64);
  it('accepts the guard body, with or without prNumber, and repo unknown', () => {
    expect(parseRawEditReport({ kind: 'unverified-raw-edit', repo: 'JKHeadley/instar', prNumber: 12, commandSha256: SHA }, { forwarded: false }))
      .toEqual({ ok: true, report: { kind: 'unverified-raw-edit', repo: 'JKHeadley/instar', prNumber: 12, commandSha256: SHA } });
    expect(parseRawEditReport({ kind: 'unverified-raw-edit', repo: 'unknown', commandSha256: SHA }, { forwarded: false }).ok).toBe(true);
  });
  it('refuses unknown fields, a bad kind, a bad repo, prNumber or sha', () => {
    expect(parseRawEditReport({ kind: 'unverified-raw-edit', repo: 'unknown', commandSha256: SHA, command: 'gh pr edit' }, { forwarded: false })).toMatchObject({ ok: false, error: expect.stringContaining('command') });
    expect(parseRawEditReport({ kind: 'raw-edit', repo: 'unknown', commandSha256: SHA }, { forwarded: false }).ok).toBe(false);
    // A lapse is a refusal, never an allowed-and-recorded edit (the spec's lapse rule).
    expect(parseRawEditReport({ kind: 'raw-edit-during-lapse', repo: 'JKHeadley/instar', commandSha256: SHA }, { forwarded: false }).ok).toBe(false);
    expect(parseRawEditReport({ kind: 'unverified-raw-edit', repo: 'not a repo', commandSha256: SHA }, { forwarded: false }).ok).toBe(false);
    expect(parseRawEditReport({ kind: 'unverified-raw-edit', repo: 'a/b', prNumber: 0, commandSha256: SHA }, { forwarded: false }).ok).toBe(false);
    expect(parseRawEditReport({ kind: 'unverified-raw-edit', repo: 'a/b', commandSha256: 'A'.repeat(64) }, { forwarded: false }).ok).toBe(false);
    expect(parseRawEditReport([], { forwarded: false }).ok).toBe(false);
  });
  it('machine is accepted only on a forwarded report', () => {
    const body = { kind: 'unverified-raw-edit', repo: 'a/b', commandSha256: SHA, machine: 'm2' };
    expect(parseRawEditReport(body, { forwarded: false }).ok).toBe(false);
    expect(parseRawEditReport(body, { forwarded: true })).toMatchObject({ ok: true, machine: 'm2' });
  });
  it('the holder records it; the store folds it; a non-holder records nothing', async () => {
    const r = readiness();
    expect(await r.recordRawEdit({ kind: 'unverified-raw-edit', repo: 'JKHeadley/instar', prNumber: 12, commandSha256: SHA }, 'm-holder')).toEqual({ ok: true });
    expect(store.rawEdits()).toEqual([expect.objectContaining({ kind: 'unverified-raw-edit', repository: 'JKHeadley/instar', prNumber: 12, commandSha256: SHA, machine: 'm-holder' })]);
    const reloaded = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust.jsonl')));
    expect(reloaded.rawEdits()).toHaveLength(1);
    expect(reloaded.unreadable).toBe(0);
    holds = false;
    expect(await r.recordRawEdit({ kind: 'unverified-raw-edit', repo: 'unknown', commandSha256: SHA }, 'm-holder')).toEqual({ ok: false, error: 'not-holder' });
    expect(store.rawEdits()).toHaveLength(1);
  });
  it('the fold drops malformed records and keeps only the most recent RAW_EDITS_KEPT', async () => {
    expect(foldableRawEdit({ kind: 'unverified-raw-edit', repository: 'unknown', commandSha256: SHA, machine: 'm', at: 'x' })).toBe(true);
    expect(foldableRawEdit({ kind: 'nope' as never, repository: 'unknown', commandSha256: SHA, machine: 'm', at: 'x' })).toBe(false);
    expect(foldableRawEdit({ kind: 'unverified-raw-edit', repository: 'unknown', commandSha256: 'short', machine: 'm', at: 'x' })).toBe(false);
    expect(foldableRawEdit({ kind: 'unverified-raw-edit', repository: 'unknown', commandSha256: SHA, machine: 'm', at: 'x', prNumber: -1 })).toBe(false);
    await store.write('pr-description-raw-edit', { kind: 'bogus', repository: 'a/b', commandSha256: SHA, machine: 'm' });
    expect(store.rawEdits()).toEqual([]);
    for (let i = 0; i < RAW_EDITS_KEPT + 3; i++) {
      await store.write('pr-description-raw-edit', { kind: 'unverified-raw-edit', repository: 'a/b', commandSha256: SHA, machine: 'm', at: new Date(now + i * 1000).toISOString() });
    }
    const kept = store.rawEdits();
    expect(kept).toHaveLength(RAW_EDITS_KEPT);
    expect(kept[0].at).toBe(new Date(now + 3000).toISOString());
  });
});

describe('round 8, A Safeguard Must Leave a Benefit: where no governed route can complete, the guard observes', () => {
  it('a missing read credential, no read access, card off or no approval path mark the repository observe; the guard is answered observe', async () => {
    for (const set of [() => { access = 'no-credential'; }, () => { access = 'no-access'; }, () => { cardOn = false; }, () => { approval = false; }]) {
      access = 'ok'; cardOn = true; approval = true; set();
      await canary('match', 1);
      const r = readiness(); now += 7 * HOUR; await r.tick();
      expect(latest().repositories[0]).toMatchObject({ ready: false, observe: true });
      expect(r.forGuard('JKHeadley/instar')).toMatchObject({ ready: false, observe: true });
    }
  });
  it('a connector that cannot write marks observe; a connector check that could not run (transient) keeps the ruled refusal', async () => {
    await canary('match', 1);
    const mk = (why: string) => new PrDescriptionReadiness({
      store, holdsLease: () => holds, machineId: 'm-holder', currentHolder: () => currentHolder, cardOn: () => true, guardOn: () => true,
      approvalPathAvailable: async () => true, protectedRepositories: () => ['jkheadley/instar'], readRepository: async () => ({ ok: true }),
      connectorWriteAccess: async () => ({ ok: false, why }), stateDir: dir, degrade: () => {}, now: () => now,
    });
    const a = mk('no-write-access'); await a.tick();
    expect(a.forGuard('JKHeadley/instar')).toMatchObject({ observe: true });
    now += 7 * HOUR;
    const b = mk('failed'); await b.tick();
    expect(b.forGuard('JKHeadley/instar').observe).toBeUndefined();
  });
  it('round 10: an observe for a failed connector is persisted in the agent config (and cleared when it ends), written only on change', async () => {
    await canary('match', 1);
    const persisted: Array<Record<string, string> | null> = [];
    let why = 'no-write-access';
    const r = new PrDescriptionReadiness({
      store, holdsLease: () => true, machineId: 'm-holder', currentHolder: () => 'm-holder', cardOn: () => true, guardOn: () => true,
      approvalPathAvailable: async () => true, protectedRepositories: () => ['jkheadley/instar'], readRepository: async () => ({ ok: true }),
      connectorWriteAccess: async () => (why === 'ok' ? { ok: true } : { ok: false, why }), persistObserveReasons: (m) => { persisted.push(m); },
      stateDir: dir, degrade: () => {}, now: () => now,
    });
    await r.tick();
    expect(persisted).toEqual([{ 'jkheadley/instar': expect.stringContaining('cannot write') }]);
    now += 7 * HOUR; await r.tick();
    expect(persisted).toHaveLength(1); // unchanged: not written again
    why = 'ok'; now += 7 * HOUR; await r.tick();
    expect(persisted[persisted.length - 1]).toBeNull();
  });
  it('a transient read failure keeps the ruled refusal (no observe)', async () => {
    await canary('match', 1);
    const r = new PrDescriptionReadiness({
      store, holdsLease: () => holds, machineId: 'm-holder', currentHolder: () => currentHolder, cardOn: () => true, guardOn: () => true,
      approvalPathAvailable: async () => true, protectedRepositories: () => ['jkheadley/instar'], readRepository: async () => ({ ok: false, why: 'failed' }),
      stateDir: dir, degrade: (m) => { degraded.push(m); }, now: () => now,
    });
    await r.tick();
    expect(r.forGuard('JKHeadley/instar')).toMatchObject({ ready: false });
    expect(r.forGuard('JKHeadley/instar').observe).toBeUndefined();
    expect(degraded[degraded.length - 1]).toMatch(/keeps refusing raw description edits and names this lapse/); // the refusal wording (round 11 moved it here)
  });
});

describe('round 8, Migration Parity: an upgraded installation with no canary source observes until readiness is proven', () => {
  it('the migration sets enforcement after-readiness only when no canary source is configured and none is set; idempotent', () => {
    const fresh: Record<string, unknown> = { github: { prDescriptionGuard: { enabled: true } } };
    expect(migratePrDescriptionGuardEnforcement(fresh)).toBe(true);
    expect((fresh.github as { prDescriptionGuard: { enforcement?: string } }).prDescriptionGuard.enforcement).toBe('after-readiness');
    expect(migratePrDescriptionGuardEnforcement(fresh)).toBe(false); // second run changes nothing
    const operator: Record<string, unknown> = { github: { prDescriptionGuard: { enforcement: 'immediate' } } };
    expect(migratePrDescriptionGuardEnforcement(operator)).toBe(false);
    expect((operator.github as { prDescriptionGuard: { enforcement?: string } }).prDescriptionGuard.enforcement).toBe('immediate');
    const provisioned: Record<string, unknown> = { trustJourney: { prDescriptionCanarySource: { host: '127.0.0.1', port: 4999 } } };
    expect(migratePrDescriptionGuardEnforcement(provisioned)).toBe(false);
    const empty: Record<string, unknown> = {};
    expect(migratePrDescriptionGuardEnforcement(empty)).toBe(true); // the guard may be switched on later by a fleet release
  });
  it('with enforcement after-readiness, the guard observes until the first canary match, then enforcement applies', async () => {
    const mk = () => new PrDescriptionReadiness({
      store, holdsLease: () => holds, machineId: 'm-holder', currentHolder: () => currentHolder, cardOn: () => true, guardOn: () => true,
      approvalPathAvailable: async () => true, protectedRepositories: () => ['jkheadley/instar'], readRepository: async () => ({ ok: true }),
      enforcementAfterReadiness: () => true, stateDir: dir, degrade: () => {}, now: () => now,
    });
    expect(mk().forGuard('JKHeadley/instar')).toMatchObject({ ready: false, observe: true });
    await canary('failed', 2);
    expect(mk().forGuard('JKHeadley/instar')).toMatchObject({ observe: true });
    await canary('match', 1);
    const r = mk(); await r.tick();
    expect(r.forGuard('JKHeadley/instar')).toEqual({ ready: true, reason: 'ready' });
  });
  it('a configured install with no canary source marks the repository observe (not provisioned) instead of a lapse', async () => {
    const r = new PrDescriptionReadiness({
      store, holdsLease: () => holds, machineId: 'm-holder', currentHolder: () => currentHolder, cardOn: () => true, guardOn: () => true,
      approvalPathAvailable: async () => true, protectedRepositories: () => ['jkheadley/instar'], readRepository: async () => ({ ok: true }),
      canaryConfigured: () => false, stateDir: dir, degrade: () => {}, now: () => now,
    });
    await r.tick();
    expect(r.forGuard('JKHeadley/instar')).toMatchObject({ ready: false, observe: true });
  });
});
