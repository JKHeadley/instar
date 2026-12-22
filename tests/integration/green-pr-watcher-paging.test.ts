// safe-fs-allow: test file — temporary cleanup uses SafeFsExecutor.
/**
 * Tier-2: the real watcher, deps and routes over the HTTP tick, with 155 open PRs on main
 * (watcher paging, 2026-12-13 Pacific: #4661 ranked 155 of 155 and the first-100 listing never
 * saw it). The later green is reached once through the normal gates; any failed, malformed or
 * inconsistent page (including a corrupt check) means no action and no verify request from a
 * partial list; automatic verify requests go to the REAL LocalVerifyService.request, at most the
 * budget a pass from a finite readiness cycle, with each GitHub read it makes counted by kind;
 * exact handoffs still read one PR directly.
 */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import request from 'supertest'; import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { AUTO_VERIFY_REQUESTS_PER_PASS, GreenPrAutoMerger, VERIFY_HEAD_STABLE_MS } from '../../src/monitoring/GreenPrAutoMerger.js';
import { OPEN_PR_LIST_PAGE_SIZE } from '../../src/monitoring/greenPrOpenPrList.js';
import { watcherPagingFixture, PAGING_LOGIN, PAGING_OPEN_PRS, type PagingFault, type PagingFixtureOpts, type VerifySeamReads } from '../helpers/watcher-paging-fixture.js';

const clean: Array<() => void> = [];
afterEach(() => { for (const fn of clean.splice(0)) fn(); });
const PAGES = Math.ceil(PAGING_OPEN_PRS / OPEN_PR_LIST_PAGE_SIZE);
/** The fixture's own, non-draft, unheld PRs: every number not divisible by 4 (others') or 7 (drafts). */
const readyUnrecorded = (exclude: number[] = []) => Array.from({ length: PAGING_OPEN_PRS }, (_, i) => i + 1)
  .filter((n) => n % 4 !== 0 && n % 7 !== 0 && !exclude.includes(n));

function setup(o: PagingFixtureOpts = {}) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'watcher-paging-')));
  const f = watcherPagingFixture(home, o);
  clean.push(() => SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'watcher-paging-test' }));
  return f;
}
type F = ReturnType<typeof setup>;
const tick = async (f: F) => (await request(f.app).post('/green-pr-automerge/tick')).body as { acted: boolean; reason: string };
/** One normal pass ten minutes after the last (the watcher's cadence). */
const pass = async (f: F) => { const r = await tick(f); f.clock.t += 10 * 60_000; return r; };

describe('green-pr watcher paging (integration)', () => {
  it('a green beyond the first 100, the sole eligible PR, is merged once through the normal gates', async () => {
    const f = setup();
    expect((await tick(f)).reason).toBe('warm-up');
    expect(f.listPages()).toBe(PAGES);
    expect(await tick(f)).toMatchObject({ acted: true, reason: 'acted' });
    expect(f.attempts.map((a) => [a.pr, a.headRefOid])).toEqual([[155, f.headOf(155)]]);
    // Merged and gone from the list: no second attempt.
    expect(await tick(f)).toMatchObject({ acted: false, reason: 'no-candidate' });
    expect(f.attempts).toHaveLength(1);
    const reads = f.auditLines().filter((l) => l.event === 'list-read');
    expect(reads[0]).toMatchObject({ pages: PAGES, prs: 155, authored: 155 - Math.floor(155 / 4), duplicates: 0 });
  });

  it('#41 and #155 are both owned and eligible; the oldest wins, one merge per pass', async () => {
    const f = setup({ verified: [41, 155] });
    // Both are listed as the signed-in account's ready, unheld, same-repo PRs with a record at their head.
    const listed = await f.deps.listOpenPrs();
    for (const n of [41, 155]) {
      expect(listed.find((p) => p.number === n)).toMatchObject({
        authorLogin: PAGING_LOGIN, isDraft: false, labels: [], isCrossRepository: false, mergeable: 'MERGEABLE', baseRefName: 'main', headRefOid: f.headOf(n),
      });
    }
    await tick(f); // warm-up
    expect(await tick(f)).toMatchObject({ acted: true });
    expect(f.attempts.map((a) => a.pr)).toEqual([41]);
    expect(await tick(f)).toMatchObject({ acted: true });
    expect(f.attempts.map((a) => a.pr)).toEqual([41, 155]);
    expect(await tick(f)).toMatchObject({ acted: false, reason: 'no-candidate' });
    expect(f.attempts).toHaveLength(2);
  });

  it.each([
    ['held', { held: [155] }],
    ['stale-head record', { verified: [], staleRecord: [155] }],
  ] as Array<[string, PagingFixtureOpts]>)('a %s PR beyond 100 is listed but never acted on', async (_name, o) => {
    const f = setup(o);
    await tick(f);
    expect(await tick(f)).toMatchObject({ acted: false, reason: 'no-candidate' });
    expect(f.attempts).toEqual([]);
  });

  it.each([
    ['a 502 on the page holding the green', PAGES, 'http-502'],
    ['a rate limit on a middle page', 4, 'rate-limit'],
    ['a looping cursor', 6, 'loop-cursor'],
    ['the signed-in account changing on a later page', PAGES, 'viewer-change'],
    ['a malformed node on the last page', PAGES, 'malformed-node'],
    ['a conflicting duplicate (hold added) at a later page boundary', 4, 'conflicting-duplicate'],
    ['a completed check without a conclusion on the last page', PAGES, 'corrupt-check'],
    ['a null check entry on a middle page', 5, 'null-check'],
  ] as Array<[string, number, PagingFault]>)('%s after earlier eligible and unrecorded rows: no action, no verify request, breaker fed', async (_name, page, kind) => {
    const f = setup({ verified: [] });
    expect((await pass(f)).reason).toBe('warm-up');
    await pass(f); // first acting pass: heads first seen, none stable yet
    f.clock.t += VERIFY_HEAD_STABLE_MS;
    f.verify(41); f.verify(155); // eligible on pages 3 and 11; dozens of stable unrecorded heads on every page
    const pagesBefore = f.listPages(), callsBefore = f.calls.length;
    const clearsBefore = f.clears.length;
    f.fault(page, kind);
    expect(await tick(f)).toMatchObject({ acted: false, reason: 'list-failed' });
    expect(f.attempts).toEqual([]);
    expect(f.verifyRequests).toEqual([]);
    expect(f.verifyReads()).toBe(0);
    // The listing read pages up to the faulted one (a failed request once more, an unreadable answer
    // not); no PR view, ruleset read or verify read followed.
    expect(f.listPages() - pagesBefore).toBe(kind === 'http-502' || kind === 'rate-limit' ? page + 1 : page);
    expect(f.calls.slice(callsBefore).filter((a) => a[0] === 'pr' || String(a[1]).includes('/rules/'))).toEqual([]);
    expect(f.auditLines().filter((l) => l.event === 'tick-failed' && l.class === 'list')).toHaveLength(1);
    expect(f.deps.loadState().breaker).toMatchObject({ consecutiveTickFailures: 1, open: false });
    expect(f.alerts).toHaveLength(1);
    expect(f.alerts[0].summary).toContain(`page ${page}`);
    if (kind === 'malformed-node') expect(f.alerts[0].summary).toContain('#155');
    expect(f.clears).toHaveLength(clearsBefore);
    f.clearFaults();
    // The next whole list acts on the oldest eligible PR and makes the bounded verify requests.
    expect(await tick(f)).toMatchObject({ acted: true });
    expect(f.clears.slice(clearsBefore)).toEqual([f.alerts[0].id]);
    expect(f.attempts.map((a) => a.pr)).toEqual([41]);
    expect(f.verifyRequests).toHaveLength(AUTO_VERIFY_REQUESTS_PER_PASS);
    expect(f.deps.loadState().breaker).toMatchObject({ consecutiveTickFailures: 0, open: false });
  });

  it('three late faults in a row open the breaker; the open breaker reads no page and requests nothing', async () => {
    const f = setup({ verified: [] });
    await pass(f); await pass(f);
    f.clock.t += VERIFY_HEAD_STABLE_MS;
    f.verify(41);
    f.fault(PAGES, 'malformed-node');
    for (let i = 1; i <= 3; i++) {
      expect(await pass(f)).toMatchObject({ reason: 'list-failed' });
      expect(f.alerts).toHaveLength(1);
      expect(f.deps.loadState().breaker.consecutiveTickFailures).toBe(i);
    }
    expect(f.deps.loadState().breaker.open).toBe(true);
    const pagesBefore = f.listPages();
    expect(await tick(f)).toMatchObject({ acted: false, reason: 'breaker-open' });
    expect(f.listPages()).toBe(pagesBefore);
    expect(f.attempts).toEqual([]);
    expect(f.verifyRequests).toEqual([]);
    expect(f.verifyReads()).toBe(0);
  });

  it('an exact handoff is unchanged: one direct read, no paged listing', async () => {
    const f = setup({ verified: [155] });
    await tick(f);
    const pagesBefore = f.listPages();
    expect(await f.watcher.tick({ handoff: { pr: 155, head: f.headOf(155) } })).toEqual({ acted: true, reason: 'merged' });
    expect(f.listPages()).toBe(pagesBefore);
    expect(f.directReads()).toBe(1);
    expect(f.verifyRequests).toEqual([]);
    expect(f.attempts.map((a) => a.pr)).toEqual([155]);
  });
});


/** Per-kind seam reads between two snapshots. */
const readsSince = (f: F, before: VerifySeamReads): VerifySeamReads => {
  const now = f.seamReads();
  return { prView: now.prView - before.prView, isPrOpen: now.isPrOpen - before.isPrOpen, baseHead: now.baseHead - before.baseHead };
};
/** One pass, measured: requests made, the real request's reads by kind, and the listing's pages and other gh calls. */
async function measuredPass(f: F) {
  const req = f.verifyRequests.length, res = f.verifyResults.length, reads = f.seamReads(), pages = f.listPages(), calls = f.calls.length;
  const out = await pass(f);
  return {
    out, requested: f.verifyRequests.slice(req), results: f.verifyResults.slice(res).map((r) => r.result), reads: readsSince(f, reads),
    pages: f.listPages() - pages,
    // Watcher-side gh calls that are not the listing (ruleset policy, merge-time reads). The real
    // request's reads go through its own seams, never through the watcher's gh.
    otherGh: f.calls.slice(calls).filter((a) => !(a[0] === 'api' && a[1] === 'graphql')),
  };
}
/** Warm-up, first sight, then past the stable window: every unrecorded ready head is stable. */
async function stable(o: PagingFixtureOpts = { verified: [] }) {
  const f = setup(o);
  await pass(f); await pass(f);
  f.clock.t += VERIFY_HEAD_STABLE_MS;
  return f;
}

describe('green-pr watcher paging — automatic verify requests reach the real Local Verify request (integration)', () => {
  it('each request costs two PR views and one branch read before dedupe or the queue check; queue-full costs the same; the listing is counted apart', async () => {
    const f = await stable();
    const ready = readyUnrecorded();
    const passes = [];
    for (let i = 0; i < 4; i++) passes.push(await measuredPass(f));
    for (const p of passes) {
      expect(p.requested).toHaveLength(AUTO_VERIFY_REQUESTS_PER_PASS);
      // 3 ordinary eligible requests = 6 PR views (prView + isPrOpen) and 3 branch reads, whatever the answer.
      expect(p.reads).toEqual({ prView: 3, isPrOpen: 3, baseHead: 3 });
      expect(p.pages).toBe(PAGES);
      expect(p.otherGh.filter((a) => a[0] === 'pr')).toEqual([]);
    }
    expect(f.verifyRequests).toEqual(ready.slice(0, 12));
    // The real queue admits ten ordinary PRs, then refuses: the refusal came after the same three reads.
    const results = f.verifyResults.map((r) => r.result as { ok: boolean; status?: string; code?: string });
    expect(results.slice(0, 10).every((r) => r.ok && r.status === 'queued')).toBe(true);
    expect(results.slice(10)).toEqual([{ ok: false, code: 'queue-full' }, { ok: false, code: 'queue-full' }]);
    expect(f.seamReads()).toEqual({ prView: 12, isPrOpen: 12, baseHead: 12 });
  });

  it('a duplicate (already queued) is answered only after the same three reads', async () => {
    // Only #1, #2, #3 and #5 are ready (every other own PR is held), so the cycle wraps on pass 2.
    const f = await stable({ verified: [], held: readyUnrecorded([1, 2, 3, 5]) });
    const first = await measuredPass(f);
    expect(first.requested).toEqual([1, 2, 3]);
    const second = await measuredPass(f);
    expect(second.requested).toEqual([5, 1, 2]);
    expect(second.results.slice(1)).toEqual([
      expect.objectContaining({ ok: true, status: 'already-queued' }), expect.objectContaining({ ok: true, status: 'already-queued' }),
    ]);
    expect(second.reads).toEqual({ prView: 3, isPrOpen: 3, baseHead: 3 });
  });

  it('early rejections: a PR closed since the listing skips the branch read; a throwing read stops at the first view; each slot is still consumed', async () => {
    const f = await stable();
    const ready = readyUnrecorded();
    f.closeRemote(ready[1]);
    const closed = await measuredPass(f);
    expect(closed.requested).toEqual(ready.slice(0, 3));
    expect(closed.results[1]).toEqual({ ok: false, code: 'pr-closed' });
    expect(closed.reads).toEqual({ prView: 3, isPrOpen: 3, baseHead: 2 });
    f.failVerifyReads(true);
    const thrown = await measuredPass(f);
    expect(thrown.requested).toEqual(ready.slice(3, 6));
    expect(thrown.reads).toEqual({ prView: 3, isPrOpen: 0, baseHead: 0 });
    expect(f.auditLines().filter((l) => l.event === 'verify-request-failed').map((l) => l.pr)).toEqual(ready.slice(3, 6));
    f.failVerifyReads(false);
    expect((await measuredPass(f)).requested).toEqual(ready.slice(6, 9));
  });

  it('a full cycle over ~100 stable heads: at most the budget a pass, three reads each, every page every pass, each head once in readiness order', async () => {
    const f = await stable();
    const ready = readyUnrecorded();
    const cycle = Math.ceil(ready.length / AUTO_VERIFY_REQUESTS_PER_PASS);
    for (let i = 0; i < cycle; i++) {
      const p = await measuredPass(f);
      expect(p.requested.length).toBeLessThanOrEqual(AUTO_VERIFY_REQUESTS_PER_PASS);
      expect(p.reads).toEqual({ prView: p.requested.length, isPrOpen: p.requested.length, baseHead: p.requested.length });
      expect(p.pages).toBe(PAGES); // discovery is never cut
    }
    expect(f.verifyRequests).toHaveLength(cycle * AUTO_VERIFY_REQUESTS_PER_PASS);
    expect(f.verifyRequests.slice(0, ready.length)).toEqual(ready);
    // The cycle ran out mid-pass: the next one started at the front in the same pass.
    expect(f.verifyRequests.slice(ready.length)).toEqual(ready.slice(0, f.verifyRequests.length - ready.length));
    expect(ready.at(-1)).toBe(155);
    expect(f.auditLines().filter((l) => l.event === 'verify-requests-bounded')[0])
      .toMatchObject({ ready: ready.length, requested: AUTO_VERIFY_REQUESTS_PER_PASS, cycleRemaining: ready.length - AUTO_VERIFY_REQUESTS_PER_PASS, nextCycle: 0, cycleStarted: true });
  });

  it('sustained churn over several cycles: served heads leave and later ones arrive every pass; the continuously ready #1 keeps getting turns', async () => {
    const pool = readyUnrecorded();
    const live = new Set([1, 2, 3, 5, 6, 9]);
    const f = await stable({ verified: [], held: pool.filter((n) => !live.has(n)) });
    let nextIdx = pool.findIndex((n) => n === 9) + 1;
    const turns: number[] = [];
    for (let i = 0; i < 12; i++) {
      const p = await measuredPass(f);
      expect(p.requested.length).toBeLessThanOrEqual(AUTO_VERIFY_REQUESTS_PER_PASS);
      expect(new Set(p.requested).size).toBe(p.requested.length);
      expect(p.reads).toEqual({ prView: p.requested.length, isPrOpen: p.requested.length, baseHead: p.requested.length });
      if (p.requested.includes(1)) turns.push(i);
      for (const n of p.requested.filter((x) => x !== 1)) { f.hold(n); f.unhold(pool[nextIdx++]); }
    }
    expect(turns[0]).toBe(0);
    expect(turns.length).toBeGreaterThanOrEqual(4);
    for (let j = 1; j < turns.length; j++) expect(turns[j] - turns[j - 1]).toBeLessThanOrEqual(3);
  });

  it('a restart continues the stored cycle; head movement and disappearance skip their slots', async () => {
    const f = await stable();
    const ready = readyUnrecorded();
    expect((await measuredPass(f)).requested).toEqual(ready.slice(0, 3));
    f.push(ready[3]); // its head moves: unstable, and its slot names the old head
    f.hold(ready[4]); // no longer ready
    const restarted = new GreenPrAutoMerger(f.deps, { agentNamespace: 'echo', repo: 'JKHeadley/instar', enabled: true, expectedGhLogin: PAGING_LOGIN });
    restarted.attachLocalVerify(f.verifyHook);
    const before = f.verifyRequests.length;
    await restarted.tick();
    expect(f.verifyRequests.slice(before)).toEqual(ready.slice(5, 8));
    expect(f.deps.loadState().verifyCycle?.[0]?.pr).toBe(ready[8]);
  });

  it('a verified later PR merges on the very next pass while the queue is full and ~90 heads wait', async () => {
    const f = await stable();
    for (let i = 0; i < 4; i++) await pass(f); // ten admitted, then queue-full refusals
    expect(f.verifyResults.at(-1)?.result).toEqual({ ok: false, code: 'queue-full' });
    f.verify(150);
    const p = await measuredPass(f);
    expect(p.out).toMatchObject({ acted: true });
    expect(f.attempts.map((a) => a.pr)).toEqual([150]);
    expect(p.requested.length).toBeLessThanOrEqual(AUTO_VERIFY_REQUESTS_PER_PASS);
  });
});
