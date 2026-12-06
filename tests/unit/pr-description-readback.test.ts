// safe-git-allow: test file — SafeFsExecutor.safeRmSync is per-test tmpdir cleanup only.
/**
 * CMT-2708 section 4 (docs/specs/pr-description-route.md): the server reads back every description edit that
 * went through a card, at 1, 5 and 15 minutes after dispatch, on the lease holder only, rebuilt from the
 * records. Results go to the calling session first; the Chief hears an hour later (or at once with no
 * topic). Closures stop the alert but are still listed. At most 4 reads at once. Nothing is restored.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LocalFileTrustSink, TRUST_READER_VERSION, TrustJourneyStore } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { PrDescriptionReadback, readbackAfterFailedRead, READBACK_MAX_RETRIES, type ReadbackAttention } from '../../src/core/trustJourney/prDescriptionReadback.js';
import { bodySha, type LiveRead } from '../../src/core/trustJourney/prDescriptionDiff.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const MIN = 60_000;
const T0 = Date.parse('2026-12-06T10:00:00.000Z');
const OLD = 'old description';
const NEW = 'new description';

let dir: string; let file: string; let store: TrustJourneyStore;
let now: number; let holds: boolean; let live: LiveRead; let reads: number; let maxConcurrent: number; let inFlight: number;
let raised: ReadbackAttention[]; let posts: Array<{ caller: string; text: string }>; let callerHasTopic: boolean; let cardPending: boolean;

let ledgerKeys: Set<string>;
function readback(s: TrustJourneyStore = store) {
  return new PrDescriptionReadback({
    store: s, holdsLease: () => holds,
    noticeLedger: { has: (k) => ledgerKeys.has(k), add: (k) => { ledgerKeys.add(k); } },
    read: async () => { reads++; inFlight++; maxConcurrent = Math.max(maxConcurrent, inFlight); await new Promise((r) => setTimeout(r, 5)); inFlight--; return live; },
    raiseAttention: async (item) => { raised.push(item); },
    postToCaller: async (caller, text) => { if (!callerHasTopic) return false; posts.push({ caller, text }); return true; },
    freshCardPending: () => cardPending,
    now: () => now,
  });
}

async function dispatch(approvalId: string, extra: Record<string, unknown> = {}, at = T0) {
  const w = await store.write('pr-description-resolution', {
    approvalId, outcome: 'dispatch', actionIdentity: `id-${approvalId}`, repository: 'JKHeadley/instar', prNumber: 12,
    oldBodySha: bodySha(OLD), newBodySha: bodySha(NEW), caller: 'echo-some-session', at: new Date(at).toISOString(), ...extra,
  }, `tj:pr-description-resolution:${approvalId}`);
  expect(w.ok).toBe(true);
}
const body = (b: string): LiveRead => ({ ok: true, pr: { title: 'T', body: b, state: 'open' } });

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-readback-'));
  file = path.join(dir, 'trust.jsonl');
  store = new TrustJourneyStore(new LocalFileTrustSink(file));
  now = T0; holds = true; reads = 0; maxConcurrent = 0; inFlight = 0; raised = []; posts = []; callerHasTopic = true; cardPending = false;
  live = body(OLD);
  ledgerKeys = new Set();
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'pr-readback test cleanup' }); });

describe('description readback: reads and results', () => {
  it('records match at the first read that shows the new body, and stops', async () => {
    await dispatch('a1');
    const rb = readback();
    now = T0 + 30_000; await rb.tick();
    expect(reads).toBe(0);
    now = T0 + MIN; live = body(NEW); await rb.tick();
    expect(store.readback('a1')).toMatchObject({ result: 'match', observedSha: bodySha(NEW), prNumber: 12, repository: 'JKHeadley/instar' });
    now = T0 + 20 * MIN; await rb.tick();
    expect(reads).toBe(1);
    expect(posts).toEqual([]);
  });

  it('a delayed write: early reads of the old text keep polling, and a late landing records match', async () => {
    await dispatch('a1b');
    const rb = readback();
    now = T0 + MIN; await rb.tick();
    now = T0 + 5 * MIN; await rb.tick();
    expect(store.readback('a1b')).toBeNull();
    now = T0 + 15 * MIN; live = body(NEW); await rb.tick();
    expect(store.readback('a1b')?.result).toBe('match');
  });

  it('reads at 1, 5 and 15 minutes; still the old body at 15 is previous-text', async () => {
    await dispatch('a2');
    const rb = readback();
    for (const at of [1, 2, 5, 6, 15, 16]) { now = T0 + at * MIN; await rb.tick(); }
    expect(reads).toBe(3);
    expect(store.readback('a2')?.result).toBe('previous-text');
  });

  it('any other body at 15 minutes is a mismatch', async () => {
    await dispatch('a3');
    live = body('someone else wrote this');
    now = T0 + 15 * MIN; await readback().tick();
    expect(store.readback('a3')).toMatchObject({ result: 'mismatch', observedSha: bodySha('someone else wrote this') });
  });

  it('a small edit target is read only once its ordinary dispatch is durable, and a non-match is not-matched', async () => {
    await store.write('pr-description-target', { approvalId: 's1', actionIdentity: 'id-s1', repository: 'JKHeadley/instar', prNumber: 12, newBodySha: bodySha(NEW), caller: 'echo-some-session', at: new Date(T0).toISOString() }, 'tj:pr-description-target:s1');
    const rb = readback();
    now = T0 + 15 * MIN; live = body('other'); await rb.tick();
    expect(reads).toBe(0); // an orphan target never records an outcome
    await store.write('dispatch', { approvalId: 's1', actionIdentity: 'id-s1' }, 'tj:dispatch:s1');
    await rb.tick();
    expect(store.readback('s1')?.result).toBe('not-matched');
  });

  it('retries a failed read with doubling delays and a longer Retry-After, then records unknown', async () => {
    await dispatch('a4');
    live = { ok: false, why: 'failed' };
    const rb = readback();
    const at = async (ms: number) => { now = T0 + ms; await rb.tick(); };
    await at(MIN); expect(reads).toBe(1);
    await at(MIN + 20_000); expect(reads).toBe(1);
    await at(MIN + 30_000); expect(reads).toBe(2);
    live = { ok: false, why: 'failed', retryAfterMs: 5 * MIN };
    await at(MIN + 90_000); expect(reads).toBe(3);
    await at(MIN + 90_000 + 4 * MIN); expect(reads).toBe(3);
    await at(MIN + 90_000 + 5 * MIN); expect(reads).toBe(4);
    live = { ok: false, why: 'failed' };
    for (const m of [16, 20, 28]) await at(m * MIN);
    expect(store.readback('a4')).toBeNull();
    await at(30 * MIN);
    expect(store.readback('a4')).toMatchObject({ result: 'unknown' });
    expect(store.readback('a4')?.observedSha).toBeUndefined();
  });

  it('a Retry-After past the 30-minute mark gets exactly one more read at that time', async () => {
    await dispatch('a5');
    live = { ok: false, why: 'failed', retryAfterMs: 20 * MIN };
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    expect(reads).toBe(1);
    now = T0 + 30 * MIN; await rb.tick();
    expect(reads).toBe(1);
    now = T0 + 35 * MIN; live = body(NEW); await rb.tick();
    expect(reads).toBe(2);
    expect(store.readback('a5')?.result).toBe('match');
  });

  it('runs at most 4 reads at once', async () => {
    for (const id of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']) await dispatch(id);
    now = T0 + MIN; live = body(NEW); await readback().tick();
    expect(reads).toBe(6);
    expect(maxConcurrent).toBe(4);
  });

  it('two dispatches of the same edit each get their own record; the first record wins', async () => {
    await dispatch('d1'); await dispatch('d2', { actionIdentity: 'id-d1' });
    now = T0 + MIN; live = body(NEW); await readback().tick();
    expect(store.readback('d1')?.result).toBe('match');
    expect(store.readback('d2')?.result).toBe('match');
    expect((await store.write('pr-description-readback', { approvalId: 'd1', prNumber: 12, repository: 'JKHeadley/instar', result: 'mismatch' }, 'tj:pr-description-readback:d1')).ok).toBe(false);
    expect(store.readback('d1')?.result).toBe('match');
  });

  it('does nothing away from the lease holder, and is rebuilt on lease acquisition', async () => {
    await dispatch('e1');
    holds = false;
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    expect(reads).toBe(0);
    holds = true; live = body(NEW); await rb.tick();
    expect(store.readback('e1')?.result).toBe('match');
  });

  it('is rebuilt from the records after a restart: a pending dispatch is read, a finished one is not', async () => {
    await dispatch('done'); await dispatch('pending');
    await store.write('pr-description-readback', { approvalId: 'done', prNumber: 12, repository: 'JKHeadley/instar', result: 'match', observedSha: bodySha(NEW) }, 'tj:pr-description-readback:done');
    const restarted = new TrustJourneyStore(new LocalFileTrustSink(file));
    expect(restarted.pendingDescriptionReadbacks().map((x) => x.approvalId)).toEqual(['pending']);
    now = T0 + 40 * MIN; live = body(NEW);
    await readback(restarted).tick();
    expect(reads).toBe(1);
    expect(restarted.readback('pending')?.result).toBe('match');
  });

  it('never writes the body back (no restore)', async () => {
    await dispatch('f1');
    live = body('other');
    now = T0 + 15 * MIN; await readback().tick();
    const types = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l).recordType);
    expect(types).toEqual(['pr-description-resolution', 'pr-description-readback']);
  });
});

describe('description readback: self-heal before the Chief hears', () => {
  it('a result goes to the caller first, and to the Chief only an hour later', async () => {
    await dispatch('g1');
    live = body('other');
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    expect(posts).toHaveLength(1);
    expect(posts[0].text).toContain('https://github.com/JKHeadley/instar/pull/12');
    expect(posts[0].text).toContain('g1');
    expect(raised).toEqual([]);
    now = T0 + 74 * MIN; await rb.tick();
    expect(raised).toEqual([]);
    now = T0 + 76 * MIN; await rb.tick();
    expect(raised).toHaveLength(1);
    expect(raised[0].lines[0]).toContain(bodySha(NEW).slice(0, 12));
  });

  it('with no topic for the caller, the Chief hears at once', async () => {
    callerHasTopic = false;
    await dispatch('g2');
    live = body('other');
    now = T0 + 15 * MIN; await readback().tick();
    expect(raised).toHaveLength(1);
  });

  it('a fresh card pending for the same pull request restarts the hour once, at most', async () => {
    await dispatch('g3');
    live = body('other'); cardPending = true;
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    now = T0 + 76 * MIN; await rb.tick();
    expect(raised).toEqual([]);
    now = T0 + 137 * MIN; await rb.tick();
    expect(raised).toHaveLength(1);
  });

  it('a later edit closes a result only when it read back match and was made against the text the result saw', async () => {
    await dispatch('h1');
    const other = 'someone else wrote this';
    live = body(other);
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    // A later edit made against the observed text, which lands.
    await dispatch('h2', { oldBodySha: bodySha(other), newBodySha: bodySha('final') }, T0 + 20 * MIN);
    now = T0 + 21 * MIN; live = body('final'); await rb.tick();
    expect(store.readback('h2')?.result).toBe('match');
    now = T0 + 80 * MIN; await rb.tick();
    expect(raised).toEqual([]);
  });

  it('merely making a later edit does not close it', async () => {
    await dispatch('h3');
    live = body('other');
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await dispatch('h4', { oldBodySha: bodySha('unrelated'), newBodySha: bodySha('final') }, T0 + 20 * MIN);
    now = T0 + 21 * MIN; live = body('final'); await rb.tick();
    now = T0 + 80 * MIN; await rb.tick();
    expect(raised.flatMap((r) => r.lines).some((l) => l.includes('does not match'))).toBe(true);
  });

  it('a closure stops the alert, and a closed mismatch is still listed with who closed it and why', async () => {
    await dispatch('k1');
    live = body('other');
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    expect(await rb.close('k1', 'superseded-by-person', 'echo-some-session')).toEqual({ ok: true });
    expect(store.closure('k1')).toMatchObject({ reason: 'superseded-by-person', closedBy: 'echo-some-session' });
    now = T0 + 80 * MIN; await rb.tick();
    expect(raised).toHaveLength(1);
    expect(raised[0].lines[0]).toContain('closed by echo-some-session (superseded-by-person)');
  });

  it('refuses a closure with an unknown reason, for a match, twice, away from the holder, and made-again with no newer dispatch', async () => {
    await dispatch('m1'); await dispatch('m2');
    const rb = readback();
    live = body('other');
    now = T0 + 15 * MIN; await rb.tick();
    expect(await rb.close('m1', 'because' as never, 's')).toMatchObject({ ok: false, error: 'unknown-reason' });
    expect(await rb.close('m1', 'made-again', 's')).toMatchObject({ ok: false, error: 'made-again-needs-a-newer-dispatch' });
    await dispatch('m3', {}, T0 + 16 * MIN);
    expect(await rb.close('m1', 'made-again', 's')).toEqual({ ok: true });
    expect(await rb.close('m1', 'no-longer-wanted', 's')).toMatchObject({ ok: false, error: 'already-closed' });
    expect(await rb.close('nope', 'no-longer-wanted', 's')).toMatchObject({ ok: false, status: 404 });
    holds = false;
    expect(await rb.close('m2', 'no-longer-wanted', 's')).toMatchObject({ ok: false, error: 'not-holder' });
  });
});

describe('description readback: lease handover', () => {
  it('a second lease acquisition picks up results and closures another holder recorded meanwhile', async () => {
    await dispatch('a1'); await dispatch('b1');
    const rb = readback();
    await rb.tick(); // first acquisition
    holds = false; now = T0 + 2 * MIN; await rb.tick();
    // Another holder read both back and a session closed one, while this machine was not the holder.
    for (const id of ['a1', 'b1']) {
      await store.write('pr-description-readback', { approvalId: id, prNumber: 12, repository: 'JKHeadley/instar', result: 'mismatch', observedSha: bodySha('someone else'), at: new Date(T0 + 15 * MIN).toISOString() }, `tj:pr-description-readback:${id}`);
    }
    await store.write('pr-description-closure', { approvalId: 'b1', reason: 'superseded-by-person', closedBy: 'echo-other', at: new Date(T0 + 16 * MIN).toISOString() }, 'tj:pr-description-closure:b1');
    holds = true; now = T0 + 20 * MIN; await rb.tick(); // second acquisition
    const lines = () => raised.flatMap((r) => r.lines);
    expect(lines().some((l) => l.includes('closed by echo-other (superseded-by-person)'))).toBe(true);
    now = T0 + 20 * MIN + 61 * MIN; await rb.tick();
    expect(lines().some((l) => l.includes('does not match the approved edit'))).toBe(true);
    // Listed once each, however many ticks follow.
    now += 2 * 60 * MIN; await rb.tick();
    expect(lines().filter((l) => l.includes('closed by echo-other')).length).toBe(1);
  });
});

describe('the reader rule for description records (spec 6a)', () => {
  const approval = (approvalId: string, extra: Record<string, unknown> = {}) => store.write('pr-description-approval', {
    approvalId, actionIdentity: 'ident', consumptionId: approvalId, expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    oldBodySha: bodySha(OLD), newBodySha: bodySha(NEW), ...extra,
  }, `tj:pr-description-approval:${approvalId}`);

  it('a request stamped for a newer reader is closed as superseded, never left open', async () => {
    await store.write('request', { requestId: 'r-future', code: 'ABC123', proposalHash: 'h', principal: 'owner', adapter: 'telegram', approverPlatformId: '1', expiresAt: new Date(Date.now() + 86_400_000).toISOString(), status: 'open', change: { kind: 'pr-description-diff' }, summary: [], cardMessageId: '', cardChatId: '', minReader: TRUST_READER_VERSION + 1 }, 'tj:request:r-future');
    expect(store.openRequests().find((r) => r.requestId === 'r-future')).toBeUndefined();
  });

  it('a description card request (minReader 3) is open on this build and never open for a version-2 reader (main before CMT-2708)', async () => {
    const req = { code: 'ABC124', proposalHash: 'h', principal: 'owner', adapter: 'telegram', approverPlatformId: '1', expiresAt: new Date(Date.now() + 86_400_000).toISOString(), status: 'open', change: { kind: 'pr-description-diff' }, summary: [], cardMessageId: '', cardChatId: '', minReader: 3 };
    await store.write('request', { requestId: 'r-card', ...req }, 'tj:request:r-card');
    expect(TRUST_READER_VERSION).toBe(3);
    expect(store.openRequests().find((r) => r.requestId === 'r-card')).toBeDefined();
    const v2 = new TrustJourneyStore(new LocalFileTrustSink(file), () => new Date(), 2);
    expect(v2.openRequests().find((r) => r.requestId === 'r-card')).toBeUndefined();
    expect(v2.allRequests().find((r) => r.requestId === 'r-card')).toBeUndefined();
  });

  it('an approval this build cannot read grants nothing', async () => {
    await approval('ap-future', { aFieldFromTheFuture: true });
    expect(store.unusedDescriptionApproval('ident')).toBeNull();
  });

  it('a resolution this build cannot read still uses its approval up', async () => {
    await approval('ap1');
    expect(store.unusedDescriptionApproval('ident')?.approvalId).toBe('ap1');
    await store.write('pr-description-resolution', { approvalId: 'ap1', outcome: 'dispatch', minReader: TRUST_READER_VERSION + 1 }, 'tj:pr-description-resolution:ap1');
    expect(store.unusedDescriptionApproval('ident')).toBeNull();
  });
});

describe('description readback: restarts never extend or repeat (self-action brakes)', () => {
  it('a restart before every pass still gives up 30 minutes after dispatch, one read a pass at most', async () => {
    await dispatch('r1');
    live = { ok: false, why: 'failed', retryAfterMs: 4 * 60 * MIN }; // GitHub keeps asking for hours
    for (now = T0; now <= T0 + 60 * MIN; now += 30_000) await readback().tick();
    expect(store.readback('r1')).toMatchObject({ result: 'unknown' });
    expect(reads).toBeLessThanOrEqual(59);
    const after = reads;
    for (let i = 0; i < 20; i++) { now += 30_000; await readback().tick(); }
    expect(reads).toBe(after);
  });

  it('a failed read at or past the 30-minute mark is final, whatever Retry-After says', () => {
    expect(readbackAfterFailedRead({ failures: 1, dispatchedAtMs: 0, nowMs: 30 * MIN, final: false, retryAfterMs: 60 * MIN })).toEqual({ action: 'unknown' });
    expect(readbackAfterFailedRead({ failures: READBACK_MAX_RETRIES + 1, dispatchedAtMs: 0, nowMs: 5 * MIN, final: false })).toEqual({ action: 'unknown' });
    expect(readbackAfterFailedRead({ failures: 6, dispatchedAtMs: 0, nowMs: 20 * MIN, final: false, retryAfterMs: 20 * MIN })).toEqual({ action: 'final', atMs: 40 * MIN });
  });

  it('a result raised to the Chief is not raised again after a restart', async () => {
    await dispatch('c1');
    live = body('someone else');
    let rb = readback();
    for (now = T0; now <= T0 + 16 * MIN; now += 30_000) await rb.tick();
    expect(store.readback('c1')).toMatchObject({ result: 'mismatch' });
    now += 61 * MIN; await rb.tick();
    const count = () => raised.flatMap((r) => r.lines).filter((l) => l.includes('does not match')).length;
    expect(count()).toBe(1);
    rb = readback(); // restart
    for (let i = 0; i < 4; i++) { now += 61 * MIN; await rb.tick(); }
    expect(count()).toBe(1);
  });
});
