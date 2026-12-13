// safe-git-allow: test file — SafeFsExecutor.safeRmSync is per-test tmpdir cleanup only.
/**
 * Section 4 of docs/specs/pr-description-route.md: the server reads back every description edit that
 * went through a card, at 1, 5 and 15 minutes after dispatch, on the lease holder only, rebuilt from the
 * records. A non-match is re-read up to 3 times before it is recorded (decision 7). Nothing is sent to a session by
 * name: the caller's capability was minted at proposal time (its sha is copied onto the result). The Chief hears an
 * hour after the result (at once with no caller capability); only a linked replacement card holds that, never past
 * 24 hours. Capabilities never appear in a topic line (decision 12).
 * Closures stop the alert but are still listed. At most 4 reads at once, fewer after a rate limit. Nothing is
 * restored.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { baselineClaimKey, LocalFileTrustSink, TRUST_READER_VERSION, TrustJourneyStore } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { bindPrDescriptionTuning } from '../../src/core/trustJourney/prDescriptionTuning.js';
import { closureCapabilityMatch, closureCapabilitySha, madeAgainVerified, mintClosureCapabilities, nextReadbackConcurrency, PrDescriptionReadback, readbackAfterFailedRead, readbackChiefStep, readbackRepairNext, readbackResultsList, readbackResultsPage, readbackResultsVisibleTo, RESULTS_LIST_WINDOW_MS, READBACK_MAX_RETRIES, READBACK_OUTER_BOUND_MS, type ReadbackAttention } from '../../src/core/trustJourney/prDescriptionReadback.js';
import { bodySha, type LiveRead } from '../../src/core/trustJourney/prDescriptionDiff.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const MIN = 60_000;
const T0 = Date.parse('2026-12-06T10:00:00.000Z');
const OLD = 'old description';
const NEW = 'new description';

let dir: string; let file: string; let store: TrustJourneyStore;
let now: number; let holds: boolean; let live: LiveRead; let reads: number; let maxConcurrent: number; let inFlight: number;
let raised: ReadbackAttention[]; let chiefPosts: string[]; let withCaller: boolean; let matched: string[]; let chiefDown = false;
/** The caller capabilities minted at proposal time, by approval id (the test plays the caller's own HTTP answer). */
let callerCaps: Map<string, string>;

let ledgerKeys: Set<string>;
/** The caller's closure capability for an approval: returned to it at proposal time, never sent afterwards. */
function callerCap(approvalId: string): string {
  const c = callerCaps.get(approvalId);
  if (!c) throw new Error(`no caller capability minted for ${approvalId}`);
  return c;
}
/** The closure capability delivered privately to the Chief of Staff's session for an approval (decision 12). */
function chiefCap(approvalId: string): string {
  const m = chiefPosts.map((t) => t.match(new RegExp(`approval ${approvalId}: ([0-9a-f]{32})`))).find(Boolean);
  if (!m) throw new Error(`no Chief capability delivered for ${approvalId}`);
  return m[1];
}
/** The bounded repair (decision 7): three re-reads 1, 2 and 4 minutes apart after a non-match is found at `foundAt`. */
async function heal(rb: PrDescriptionReadback, foundAt: number): Promise<void> {
  for (const m of [1, 3, 7]) { now = foundAt + m * MIN; await rb.tick(); }
}
function readback(s: TrustJourneyStore = store) {
  return new PrDescriptionReadback({
    store: s, holdsLease: () => holds,
    noticeLedger: { has: (k) => ledgerKeys.has(k), add: (k) => { ledgerKeys.add(k); } },
    read: async () => { reads++; inFlight++; maxConcurrent = Math.max(maxConcurrent, inFlight); await new Promise((r) => setTimeout(r, 5)); inFlight--; return live; },
    raiseAttention: async (item) => { raised.push(item); },
    deliverToChief: async (text) => { if (chiefDown) return false; chiefPosts.push(text); return true; },
    onMatch: async (id) => { matched.push(id); },
    now: () => now,
  });
}

async function dispatch(approvalId: string, extra: Record<string, unknown> = {}, at = T0) {
  const w = await store.write('pr-description-resolution', {
    approvalId, outcome: 'dispatch', actionIdentity: `id-${approvalId}`, repository: 'JKHeadley/instar', prNumber: 12,
    oldBodySha: bodySha(OLD), newBodySha: bodySha(NEW), caller: 'test-caller-session', leaseEpoch: 0, at: new Date(at).toISOString(), ...extra,
  }, `tj:pr-description-resolution:${approvalId}`);
  expect(w.ok).toBe(true);
  // The card's consumption (approval id = consumption id) and the caller capability minted when its card was proposed.
  await store.write('consumption', { consumptionId: approvalId, requestId: `req-${approvalId}`, receiptId: `rc-${approvalId}`, principal: 'owner', proposalHash: 'h' }, `tj:consumption:req-${approvalId}`);
  if (withCaller) {
    const cap = randomBytes(16).toString('hex');
    callerCaps.set(approvalId, cap);
    await store.write('pr-description-caller-capability', { requestId: `req-${approvalId}`, callerCapabilitySha: closureCapabilitySha(cap) }, `tj:pr-description-caller-capability:req-${approvalId}`);
  }
}
/** A replacement card's request (open) naming earlier results, from a given baseline. */
async function replacementCard(requestId: string, replaces: string[], oldBodySha = bodySha(OLD)) {
  await store.write('request', { requestId, code: `C${requestId.slice(-5)}`, proposalHash: `h-${requestId}`, principal: 'owner', adapter: 'telegram', approverPlatformId: '1',
    expiresAt: new Date(T0 + 7 * 86_400_000).toISOString(), status: 'open', summary: [], cardMessageId: '', cardChatId: '', minReader: 3,
    change: { kind: 'pr-description-diff', actionIdentity: 'id-r', toolName: 't', effectKind: 'github.write', repository: 'JKHeadley/instar', prNumber: 12, title: 'T', oldBodySha, newBodySha: bodySha('replacement'), entries: [], replaces } }, `tj:request:${requestId}`);
}
const body = (b: string): LiveRead => ({ ok: true, pr: { title: 'T', body: b, state: 'open' } });

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-readback-'));
  file = path.join(dir, 'trust.jsonl');
  // The dispatch fence (section 3, F1): a dispatch is written under the current lease epoch.
  store = new TrustJourneyStore(new LocalFileTrustSink(file), undefined, undefined, () => 0);
  now = T0; holds = true; reads = 0; maxConcurrent = 0; inFlight = 0; raised = []; chiefPosts = []; withCaller = true; matched = []; chiefDown = false; callerCaps = new Map();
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
    expect(raised).toEqual([]);
  });

  it('round 10, No Manual Work: a recorded result is pushed to the calling session (no capability in it); a conflict is never called a match', async () => {
    const pushed: Array<{ session: string; text: string }> = [];
    const mk = () => new PrDescriptionReadback({ ...(readback() as unknown as { d: ConstructorParameters<typeof PrDescriptionReadback>[0] }).d, deliverToCaller: async (session, text) => { pushed.push({ session, text }); return true; } });
    await dispatch('p1');
    const rb = mk();
    now = T0 + MIN; live = body(NEW); await rb.tick();
    expect(pushed).toEqual([{ session: 'test-caller-session', text: expect.stringContaining('landed exactly as approved') }]);
    await dispatch('p2', { approvalId: 'p2' }, T0 + 2 * MIN);
    live = body('someone else wrote this');
    // A non-match is classified at the last read point (readbackPoint3Ms after the dispatch), then healed by the repair.
    now = T0 + 2 * MIN + 15 * MIN; await rb.tick(); await heal(rb, now);
    expect(store.readback('p2')?.result).toBe('mismatch');
    const conflict = pushed.find((p) => p.text.includes('approval p2'));
    expect(conflict?.session).toBe('test-caller-session');
    expect(conflict?.text).toContain('mismatch: a conflicting edit, never a match');
    expect(conflict?.text).not.toMatch(/[0-9a-f]{32}/);
  });
  it('round 10: a result recorded while the lease is lost before delivery is not pushed (ownership checked at delivery)', async () => {
    const pushed: string[] = [];
    let leaseAfterRecord = true;
    const base = (readback() as unknown as { d: ConstructorParameters<typeof PrDescriptionReadback>[0] }).d;
    const rb = new PrDescriptionReadback({ ...base, holdsLease: () => holds && leaseAfterRecord, deliverToCaller: async (_s, text) => { pushed.push(text); return true; },
      onMatch: async () => {} });
    const realWrite = store.write.bind(store);
    (store as unknown as { write: typeof realWrite }).write = (async (type: string, ...rest: unknown[]) => {
      const r = await (realWrite as (...a: unknown[]) => Promise<{ ok: boolean }>)(type, ...rest);
      if (type === 'pr-description-readback') leaseAfterRecord = false; // the lease moves between the record and the push
      return r;
    }) as typeof realWrite;
    try {
      await dispatch('p3');
      now = T0 + MIN; live = body(NEW); await rb.tick();
      expect(store.readback('p3')?.result).toBe('match');
      expect(pushed).toEqual([]);
    } finally { (store as unknown as { write: typeof realWrite }).write = realWrite; }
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

  it('reads at 1, 5 and 15 minutes; still the old body at 15 and after three re-reads is previous-text', async () => {
    await dispatch('a2');
    const rb = readback();
    for (const at of [1, 2, 5, 6, 15]) { now = T0 + at * MIN; await rb.tick(); }
    expect(reads).toBe(3);
    expect(store.readback('a2')).toBeNull(); // the bounded repair re-reads before recording (decision 7)
    await heal(rb, T0 + 15 * MIN);
    expect(reads).toBe(6);
    expect(store.readback('a2')?.result).toBe('previous-text');
  });

  it('self-heal before notify: a re-read that finds the approved text records match, and nobody is told', async () => {
    await dispatch('a2h');
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    expect(store.readback('a2h')).toBeNull();
    now = T0 + 16 * MIN; await rb.tick();
    expect(store.readback('a2h')).toBeNull();
    now = T0 + 18 * MIN; live = body(NEW); await rb.tick();
    expect(store.readback('a2h')?.result).toBe('match');
    expect(raised).toEqual([]);
    expect(raised).toEqual([]);
  });

  it('any other body at 15 minutes is a mismatch', async () => {
    await dispatch('a3');
    live = body('someone else wrote this');
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    expect(store.readback('a3')).toMatchObject({ result: 'mismatch', observedSha: bodySha('someone else wrote this') });
  });

  it('a small edit target is read only once its ordinary dispatch is durable, and a non-match is not-matched', async () => {
    await store.write('pr-description-target', { approvalId: 's1', actionIdentity: 'id-s1', repository: 'JKHeadley/instar', prNumber: 12, newBodySha: bodySha(NEW), caller: 'test-caller-session', at: new Date(T0).toISOString() }, 'tj:pr-description-target:s1');
    const rb = readback();
    now = T0 + 15 * MIN; live = body('other'); await rb.tick();
    expect(reads).toBe(0); // an orphan target never records an outcome
    await store.write('dispatch', { approvalId: 's1', actionIdentity: 'id-s1' }, 'tj:dispatch:s1');
    await rb.tick();
    await heal(rb, T0 + 15 * MIN);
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
    expect(store.readback('a4')).toBeNull(); // re-read three times first (decision 7)
    await heal(rb, T0 + 30 * MIN);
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

  it('a rate-limited pass halves the simultaneous reads, down to 1, and quiet time grows them back (decision 6)', async () => {
    for (const id of ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8']) await dispatch(id);
    const rb = readback();
    expect(rb.currentConcurrency()).toBe(4);
    live = { ok: false, why: 'failed', rateLimited: true, retryAfterMs: 60_000 };
    now = T0 + MIN; await rb.tick();
    expect(rb.currentConcurrency()).toBe(2);
    now = T0 + 2 * MIN + 1; maxConcurrent = 0; await rb.tick();
    expect(maxConcurrent).toBeLessThanOrEqual(2);
    expect(rb.currentConcurrency()).toBe(1);
    now = T0 + 3 * MIN + 2; await rb.tick();
    expect(rb.currentConcurrency()).toBe(1); // never below 1
    live = body(OLD);
    now = T0 + 14 * MIN; await rb.tick(); // 10+ quiet minutes
    expect(rb.currentConcurrency()).toBe(2);
  });

  it('nextReadbackConcurrency: halve on a rate limit (minimum 1), +1 after 10 quiet minutes (maximum 4)', () => {
    expect(nextReadbackConcurrency({ current: 4, rateLimitedThisPass: true, msSinceLastRateLimit: 0 })).toBe(2);
    expect(nextReadbackConcurrency({ current: 1, rateLimitedThisPass: true, msSinceLastRateLimit: 0 })).toBe(1);
    expect(nextReadbackConcurrency({ current: 2, rateLimitedThisPass: false, msSinceLastRateLimit: 9 * MIN })).toBe(2);
    expect(nextReadbackConcurrency({ current: 2, rateLimitedThisPass: false, msSinceLastRateLimit: 10 * MIN })).toBe(3);
    expect(nextReadbackConcurrency({ current: 4, rateLimitedThisPass: false, msSinceLastRateLimit: Infinity })).toBe(4);
  });

  it('nextReadAt names a Retry-After wait and a repair wait, so the canary can settle as pending (decision 5)', async () => {
    await dispatch('w1'); await dispatch('w2');
    const rb = readback();
    live = { ok: false, why: 'failed', retryAfterMs: 20 * MIN };
    now = T0 + 15 * MIN; await rb.tick();
    expect(rb.nextReadAt('w1')).toEqual({ atMs: T0 + 35 * MIN, why: 'retry-after' });
    live = body('other');
    now = T0 + 35 * MIN; await rb.tick();
    expect(rb.nextReadAt('w1')).toEqual({ atMs: T0 + 36 * MIN, why: 'repair' });
    expect(rb.nextReadAt('nope')).toBeNull();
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
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    const types = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l).recordType);
    expect(types).toEqual(['pr-description-resolution', 'consumption', 'pr-description-caller-capability', 'pr-description-readback']);
  });
});

describe('description readback: self-heal before the Chief hears', () => {
  it('a result is recorded with the caller capability sha minted at proposal time, and reaches the Chief only an hour later', async () => {
    await dispatch('g1');
    live = body('other');
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    expect(raised).toEqual([]); // nothing is raised before the bounded repair fails (decision 7)
    await heal(rb, T0 + 15 * MIN);
    expect(store.readback('g1')?.callerCapabilitySha).toBe(closureCapabilitySha(callerCap('g1')));
    // The caller sees its own result by presenting its capability; nothing was sent to it by session name.
    const own = readbackResultsVisibleTo(store, [callerCap('g1')]) as { all: false; approvalIds: Set<string> };
    expect(readbackResultsList(store, now, undefined, (id) => own.approvalIds.has(id)).open.map((r) => r.approvalId)).toEqual(['g1']);
    expect(raised).toEqual([]);
    now = T0 + 81 * MIN; await rb.tick();
    expect(raised).toEqual([]);
    now = T0 + 83 * MIN; await rb.tick();
    expect(raised).toHaveLength(1);
    expect(raised[0].lines[0]).toContain(bodySha(NEW).slice(0, 12));
  });

  it('with no caller capability minted, the Chief hears at once (after the repair)', async () => {
    withCaller = false;
    await dispatch('g2');
    live = body('other');
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    expect(raised).toEqual([]);
    await heal(rb, T0 + 15 * MIN);
    expect(raised).toHaveLength(1);
  });

  it('decision 12: no topic line carries a closure capability; each goes privately to its session', async () => {
    await dispatch('p1');
    live = body('other');
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    now = T0 + 83 * MIN; await rb.tick();
    const callerC = callerCap('p1'); const chiefC = chiefCap('p1');
    const topicText = JSON.stringify(raised);
    expect(topicText).not.toContain(callerC);
    expect(topicText).not.toContain(chiefC);
    expect(topicText).not.toMatch(/[0-9a-f]{32}(?![0-9a-f])/);
    expect(raised[0].lines[0]).toContain("delivered privately to the Chief of Staff's session");
  });

  it('D: a linked replacement card (same baseline, naming this result) holds the Chief notice while open', async () => {
    await dispatch('g3');
    live = body('other');
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    await replacementCard('req-linked', ['g3']);
    now = T0 + 83 * MIN; await rb.tick();
    now = T0 + 150 * MIN; await rb.tick();
    expect(raised).toEqual([]);
  });

  it('D: an open card that does not name this result, or names it from another baseline, holds nothing', async () => {
    await dispatch('g3u');
    live = body('other');
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    await replacementCard('req-unlinked', ['someone-else']);
    await replacementCard('req-otherbase', ['g3u'], bodySha('another baseline'));
    now = T0 + 83 * MIN; await rb.tick();
    expect(raised).toHaveLength(1);
  });

  it('D: a linked replacement never holds the Chief notice past 24 hours after the result', async () => {
    await dispatch('g3c');
    live = body('other');
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    await replacementCard('req-forever', ['g3c']);
    now = T0 + 22 * MIN + 23 * 60 * MIN; await rb.tick();
    expect(raised).toEqual([]);
    now = T0 + 22 * MIN + 24 * 60 * MIN; await rb.tick();
    expect(raised).toHaveLength(1);
  });

  it('D: a newer dispatch from the same baseline that is not a linked replacement no longer holds the Chief notice', async () => {
    await dispatch('g4');
    live = body('other');
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    await dispatch('g5', { newBodySha: bodySha('another try') }, T0 + 70 * MIN);
    now = T0 + 83 * MIN; await rb.tick();
    expect(store.readback('g5')).toBeNull();
    expect(raised).toHaveLength(1);
  });

  it('readbackChiefStep: progress restarts, an unreachable caller raises, an hour raises, and 24 hours caps it', () => {
    const H = 60 * MIN;
    expect(readbackChiefStep({ sinceMs: 0, deliveredAtMs: 0, noCaller: true }, 0, true)).toBe('restart');
    expect(readbackChiefStep({ sinceMs: 0, deliveredAtMs: 0, noCaller: true }, 0, false)).toBe('raise');
    expect(readbackChiefStep({ sinceMs: 0, deliveredAtMs: 0, noCaller: false }, H - 1, false)).toBe('wait');
    expect(readbackChiefStep({ sinceMs: 0, deliveredAtMs: 0, noCaller: false }, H, false)).toBe('raise');
    expect(readbackChiefStep({ sinceMs: 24 * H, deliveredAtMs: 0, noCaller: false }, 24 * H, false)).toBe('raise');
    // D: the 24-hour cap is checked before progress, so a linked replacement never holds past it.
    expect(readbackChiefStep({ sinceMs: 24 * H, deliveredAtMs: 0, noCaller: false }, 24 * H, true)).toBe('raise');
    expect(readbackChiefStep({ sinceMs: 23 * H, deliveredAtMs: 0, noCaller: false }, 24 * H - 1, true)).toBe('restart');
  });

  it('readbackRepairNext: three re-reads at 1, 2 and 4 minutes, never past 45 minutes after dispatch', () => {
    expect(readbackRepairNext({ triesDone: 0, dispatchedAtMs: 0, nowMs: 15 * MIN })).toEqual({ action: 'retry', atMs: 16 * MIN });
    expect(readbackRepairNext({ triesDone: 1, dispatchedAtMs: 0, nowMs: 16 * MIN })).toEqual({ action: 'retry', atMs: 18 * MIN });
    expect(readbackRepairNext({ triesDone: 2, dispatchedAtMs: 0, nowMs: 18 * MIN })).toEqual({ action: 'retry', atMs: 22 * MIN });
    expect(readbackRepairNext({ triesDone: 3, dispatchedAtMs: 0, nowMs: 22 * MIN })).toEqual({ action: 'record' });
    expect(readbackRepairNext({ triesDone: 0, dispatchedAtMs: 0, nowMs: 45 * MIN })).toEqual({ action: 'record' });
    expect(readbackRepairNext({ triesDone: 0, dispatchedAtMs: NaN, nowMs: 0 })).toEqual({ action: 'record' });
  });

  it('D: a later match closes a result only when it is the linked replacement, and the closure says so', async () => {
    await dispatch('h1');
    live = body('someone else wrote this');
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    // The linked replacement: its card named h1 in replaces, from the same baseline, and it lands.
    await dispatch('h2', { newBodySha: bodySha('final') }, T0 + 23 * MIN);
    await store.write('request', { requestId: 'req-h2', code: 'CH2', proposalHash: 'h', principal: 'owner', adapter: 'telegram', approverPlatformId: '1', expiresAt: new Date(T0 + 86_400_000).toISOString(), status: 'open', summary: [], cardMessageId: '', cardChatId: '', minReader: 3,
      change: { kind: 'pr-description-diff', actionIdentity: 'id-h2', toolName: 't', effectKind: 'github.write', repository: 'JKHeadley/instar', prNumber: 12, title: 'T', oldBodySha: bodySha(OLD), newBodySha: bodySha('final'), entries: [], replaces: ['h1'] } }, 'tj:request:req-h2');
    now = T0 + 24 * MIN; live = body('final'); await rb.tick();
    expect(store.readback('h2')?.result).toBe('match');
    expect(store.closure('h1')).toMatchObject({ closedVia: 'linked-replacement', replacedBy: 'h2', reason: 'superseded-by-person' });
    expect(matched).toContain('h2');
    now = T0 + 85 * MIN; await rb.tick();
    expect(raised.flatMap((r) => r.lines).some((l) => l.includes('by its linked replacement edit'))).toBe(true);
    expect(raised.flatMap((r) => r.lines).some((l) => l.includes('does not match the approved edit'))).toBe(false);
  });

  it('D: a later match made against the observed text, but not a linked replacement, closes nothing', async () => {
    await dispatch('h1u');
    const other = 'someone else wrote this';
    live = body(other);
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    await dispatch('h2u', { oldBodySha: bodySha(other), newBodySha: bodySha('final') }, T0 + 23 * MIN);
    now = T0 + 24 * MIN; live = body('final'); await rb.tick();
    expect(store.readback('h2u')?.result).toBe('match');
    expect(store.closure('h1u')).toBeNull();
    now = T0 + 85 * MIN; await rb.tick();
    expect(raised.flatMap((r) => r.lines).some((l) => l.includes('does not match'))).toBe(true);
  });

  it('merely making a later edit does not close it', async () => {
    await dispatch('h3');
    live = body('other');
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    await dispatch('h4', { oldBodySha: bodySha('unrelated'), newBodySha: bodySha('final') }, T0 + 23 * MIN);
    now = T0 + 24 * MIN; live = body('final'); await rb.tick();
    now = T0 + 85 * MIN; await rb.tick();
    expect(raised.flatMap((r) => r.lines).some((l) => l.includes('does not match'))).toBe(true);
  });

  it('a closure stops the alert, and a closed mismatch is still listed with which delivery closed it and why', async () => {
    await dispatch('k1');
    live = body('other');
    const rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    expect(await rb.close('k1', 'superseded-by-person', callerCap('k1'))).toEqual({ ok: true, closedVia: 'caller-session' });
    expect(store.closure('k1')).toMatchObject({ reason: 'superseded-by-person', closedVia: 'caller-session' });
    now = T0 + 85 * MIN; await rb.tick();
    expect(raised).toHaveLength(1);
    expect(raised[0].lines[0]).toContain("closed with the calling session's capability (superseded-by-person)");
  });

  it('refuses a closure with an unknown reason, for a match, twice, away from the holder, and an unverified made-again', async () => {
    await dispatch('m1'); await dispatch('m2');
    const rb = readback();
    live = body('other');
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    const cap = callerCap('m1');
    expect(await rb.close('m1', 'because' as never, cap)).toMatchObject({ ok: false, error: 'unknown-reason' });
    expect(await rb.close('m1', 'made-again', cap)).toMatchObject({ ok: false, status: 409, error: 'made-again-not-verified' });
    // F3: a newer dispatch alone, or one made against other text, does not verify it.
    await dispatch('m3', {}, T0 + 23 * MIN);
    expect(await rb.close('m1', 'made-again', cap)).toMatchObject({ ok: false, error: 'made-again-not-verified' });
    // Made against the text m1 found, but not yet read back as match: still not verified.
    // Made against the text m1 found, read back as match, but it wrote different text: still not verified (F3).
    await dispatch('m5', { oldBodySha: bodySha('other'), newBodySha: bodySha('final') }, T0 + 24 * MIN);
    await store.write('pr-description-readback', { approvalId: 'm5', prNumber: 12, repository: 'JKHeadley/instar', result: 'match', observedSha: bodySha('final') }, 'tj:pr-description-readback:m5');
    expect(await rb.close('m1', 'made-again', cap)).toMatchObject({ ok: false, error: 'made-again-not-verified' });
    await dispatch('m4', { oldBodySha: bodySha('other'), newBodySha: bodySha(NEW) }, T0 + 25 * MIN);
    expect(await rb.close('m1', 'made-again', cap)).toMatchObject({ ok: false, error: 'made-again-not-verified' });
    await store.write('pr-description-readback', { approvalId: 'm4', prNumber: 12, repository: 'JKHeadley/instar', result: 'match', observedSha: bodySha(NEW) }, 'tj:pr-description-readback:m4');
    expect(await rb.close('m1', 'made-again', cap)).toEqual({ ok: true, closedVia: 'caller-session' });
    expect(await rb.close('m1', 'no-longer-wanted', cap)).toMatchObject({ ok: false, status: 409, error: 'already-closed' });
    expect(await rb.close('nope', 'no-longer-wanted', cap)).toMatchObject({ ok: false, status: 404 });
    // A matched result has no capabilities, so nothing closes it.
    expect(await rb.close('m4', 'no-longer-wanted', cap)).toMatchObject({ ok: false, error: 'nothing-to-close' });
    holds = false;
    expect(await rb.close('m2', 'no-longer-wanted', callerCap('m2'))).toMatchObject({ ok: false, error: 'not-holder' });
  });

  it('closure capability: a non-match result stores two sha256s, never the capabilities; a match stores none', async () => {
    await dispatch('s1'); await dispatch('s2');
    const rb = readback();
    live = body(NEW);
    now = T0 + MIN; await rb.tick();
    const matched = store.readback('s1');
    expect(matched?.result).toBe('match');
    expect(matched?.callerCapabilitySha).toBeUndefined();
    expect(matched?.chiefCapabilitySha).toBeUndefined();
    expect(raised).toEqual([]);
    await dispatch('s3', {}, T0 + 2 * MIN);
    live = body('other');
    now = T0 + 17 * MIN; await rb.tick();
    await heal(rb, T0 + 17 * MIN);
    const rec = store.readback('s3');
    expect(rec?.result).toBe('mismatch');
    expect(rec?.callerCapabilitySha).toMatch(/^[0-9a-f]{64}$/);
    expect(rec?.chiefCapabilitySha).toMatch(/^[0-9a-f]{64}$/);
    expect(rec?.callerCapabilitySha).not.toBe(rec?.chiefCapabilitySha);
    const cap = callerCap('s3');
    expect(rec?.callerCapabilitySha).toBe(closureCapabilitySha(cap));
    expect(await rb.close('s3', 'no-longer-wanted', cap)).toEqual({ ok: true, closedVia: 'caller-session' });
    // Neither the trust journal on disk nor any record in memory holds the capability.
    const onDisk = fs.readFileSync(file, 'utf8');
    expect(onDisk).not.toContain(cap);
    expect(onDisk).toContain(closureCapabilitySha(cap));
    expect(JSON.stringify(store.allReadbacks())).not.toContain(cap);
    expect(JSON.stringify(store.allClosures())).not.toContain(cap);
    expect(store.closure('s3')).toEqual(expect.not.objectContaining({ capability: expect.anything() }));
  });

  it('closure capability: the Chief\'s item capability closes the result and is recorded as chief-item; a wrong or missing one gets 403', async () => {
    withCaller = false; // no caller capability: the Chief hears at once; its capability goes privately to its session
    await dispatch('c1');
    const rb = readback();
    live = body('other');
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    // With no caller capability the Chief hears at once (readbackChiefStep: noCaller raises): one topic line, which names
    // the result and says the capability went privately, and never carries the capability itself (decision 12).
    const cap = chiefCap('c1');
    expect(raised.flatMap((r) => r.lines)).toEqual([expect.stringContaining('delivered privately to the Chief of Staff\'s session (approval c1)')]);
    expect(JSON.stringify(raised)).not.toContain(cap);
    const denied = { ok: false, status: 403, error: 'not-the-holder-of-this-result' };
    expect(await rb.close('c1', 'no-longer-wanted', undefined)).toEqual(denied);
    expect(await rb.close('c1', 'no-longer-wanted', '')).toEqual(denied);
    expect(await rb.close('c1', 'no-longer-wanted', 'test-coordinator-session')).toEqual(denied);
    expect(await rb.close('c1', 'no-longer-wanted', '0'.repeat(32))).toEqual(denied);
    expect(await rb.close('c1', 'no-longer-wanted', { capability: cap })).toEqual(denied);
    // The stored sha256 itself is not the capability.
    expect(await rb.close('c1', 'no-longer-wanted', store.readback('c1')?.chiefCapabilitySha)).toEqual(denied);
    expect(store.closure('c1')).toBeNull();
    expect(await rb.close('c1', 'no-longer-wanted', cap)).toEqual({ ok: true, closedVia: 'chief-item' });
    expect(store.closure('c1')).toMatchObject({ reason: 'no-longer-wanted', closedVia: 'chief-item' });
    // A second closure, with either capability, is 409.
    expect(await rb.close('c1', 'superseded-by-person', cap)).toMatchObject({ ok: false, status: 409, error: 'already-closed' });
    expect(fs.readFileSync(file, 'utf8')).not.toContain(cap);
  });

  it('closure capability: each result\'s capabilities close only that result', async () => {
    await dispatch('x1'); await dispatch('x2');
    const rb = readback();
    live = body('other');
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    expect(await rb.close('x1', 'no-longer-wanted', callerCap('x2'))).toMatchObject({ ok: false, status: 403 });
    expect(await rb.close('x1', 'no-longer-wanted', callerCap('x1'))).toEqual({ ok: true, closedVia: 'caller-session' });
  });
});

describe('closure rules (pure)', () => {
  it('closureCapabilityMatch: each capability names its own delivery; anything else is no match', () => {
    const caps = mintClosureCapabilities();
    expect(caps.caller).toMatch(/^[0-9a-f]{32}$/);
    expect(caps.chief).toMatch(/^[0-9a-f]{32}$/);
    expect(caps.caller).not.toBe(caps.chief);
    const stored = { callerCapabilitySha: caps.callerSha, chiefCapabilitySha: caps.chiefSha };
    expect(closureCapabilityMatch(caps.caller, stored)).toBe('caller-session');
    expect(closureCapabilityMatch(caps.chief, stored)).toBe('chief-item');
    expect(closureCapabilityMatch(caps.caller.toUpperCase(), stored)).toBeNull();
    expect(closureCapabilityMatch(caps.callerSha, stored)).toBeNull();
    expect(closureCapabilityMatch(undefined, stored)).toBeNull();
    expect(closureCapabilityMatch('', stored)).toBeNull();
    expect(closureCapabilityMatch(42, stored)).toBeNull();
    expect(closureCapabilityMatch('x'.repeat(201), stored)).toBeNull();
    // No stored hashes (a match, or a malformed record): nothing matches.
    expect(closureCapabilityMatch(caps.caller, {})).toBeNull();
    expect(closureCapabilityMatch(caps.caller, { callerCapabilitySha: 'not-a-sha' })).toBeNull();
  });

  it('madeAgainVerified: needs a newer dispatch from the observed text with its own match', () => {
    const failed = { approvalId: 'f', at: '2026-12-06T10:00:00.000Z', observedSha: 'seen', newBodySha: 'intended' };
    const newer = { approvalId: 'n', at: '2026-12-06T10:20:00.000Z', oldBodySha: 'seen', newBodySha: 'intended' };
    expect(madeAgainVerified(failed, [newer], () => 'match')).toBe(true);
    // A newer edit that matched but wrote different text does not make the approved text live (F3).
    expect(madeAgainVerified(failed, [{ ...newer, newBodySha: 'something-else' }], () => 'match')).toBe(false);
    expect(madeAgainVerified({ ...failed, newBodySha: undefined }, [newer], () => 'match')).toBe(false);
    expect(madeAgainVerified(failed, [newer], () => null)).toBe(false);
    expect(madeAgainVerified(failed, [newer], () => 'mismatch')).toBe(false);
    expect(madeAgainVerified(failed, [{ ...newer, oldBodySha: 'other' }], () => 'match')).toBe(false);
    expect(madeAgainVerified(failed, [{ ...newer, at: '2026-12-06T09:00:00.000Z' }], () => 'match')).toBe(false);
    expect(madeAgainVerified({ ...failed, observedSha: undefined }, [newer], () => 'match')).toBe(false);
    expect(madeAgainVerified(failed, [{ ...newer, approvalId: 'f' }], () => 'match')).toBe(false);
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
    await store.write('pr-description-closure', { approvalId: 'b1', reason: 'superseded-by-person', closedVia: 'chief-item', at: new Date(T0 + 16 * MIN).toISOString() }, 'tj:pr-description-closure:b1');
    holds = true; now = T0 + 20 * MIN; await rb.tick(); // second acquisition
    const lines = () => raised.flatMap((r) => r.lines);
    expect(lines().some((l) => l.includes("closed with the Chief of Staff's private capability (superseded-by-person)"))).toBe(true);
    now = T0 + 20 * MIN + 61 * MIN; await rb.tick();
    expect(lines().some((l) => l.includes('does not match the approved edit'))).toBe(true);
    // Listed once each, however many ticks follow.
    now += 2 * 60 * MIN; await rb.tick();
    expect(lines().filter((l) => l.includes("closed with the Chief of Staff's private capability")).length).toBe(1);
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

  it('a description card request (minReader 3) is open on this build and never open for a version-2 reader (main before the description route)', async () => {
    const req = { code: 'ABC124', proposalHash: 'h', principal: 'owner', adapter: 'telegram', approverPlatformId: '1', expiresAt: new Date(Date.now() + 86_400_000).toISOString(), status: 'open', change: { kind: 'pr-description-diff' }, summary: [], cardMessageId: '', cardChatId: '', minReader: 3 };
    await store.write('request', { requestId: 'r-card', ...req }, 'tj:request:r-card');
    expect(TRUST_READER_VERSION).toBe(4);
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
    await store.write('pr-description-resolution', { approvalId: 'ap1', outcome: 'dispatch', leaseEpoch: 0, minReader: TRUST_READER_VERSION + 1 }, 'tj:pr-description-resolution:ap1');
    expect(store.unusedDescriptionApproval('ident')).toBeNull();
  });
});

describe('description readback: restarts never extend or repeat (self-action brakes)', () => {
  it('A: a far Retry-After is a durable scheduled read at that date, kept across every restart; the read budget ends it', async () => {
    await dispatch('r1');
    live = { ok: false, why: 'failed', retryAfterMs: 4 * 60 * MIN }; // GitHub asks for four hours
    for (now = T0; now <= T0 + 60 * MIN; now += 30_000) await readback().tick();
    expect(store.readback('r1')).toBeNull(); // pending, not given up
    expect(store.readbackPending('r1')?.readAt).toBe(new Date(T0 + MIN + 4 * 60 * MIN).toISOString());
    expect(reads).toBe(1); // a restart before every pass restores the date; nothing reads early
    const types = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l).recordType);
    expect(types.filter((t) => t === 'pr-description-resolution')).toHaveLength(1); // no new write
    // Round 8 replaced round 6's count of three with a time budget: every provider Retry-After within readbackReadBudgetMs
    // (24 hours after the 30-minute mark) gets its deferred read, never a write. Round 9: one that points past the budget,
    // from a read inside it, gets one last read at its time (inside the 7-day outer bound); that read gets no further
    // deferral, and the result is unknown.
    now = T0 + MIN + 4 * 60 * MIN; await readback().tick();
    expect(reads).toBe(2);
    expect(store.readback('r1')).toBeNull();
    expect(store.readbackPendingCount('r1')).toBe(2);
    for (let k = 2; k <= 6; k++) { now = T0 + MIN + k * 4 * 60 * MIN; await readback().tick(); }
    expect(reads).toBe(7); // the sixth deferred read, at 24 h 1 min, is still inside the budget (24 h 30 min)
    expect(store.readback('r1')).toBeNull();
    expect(store.readbackPendingCount('r1')).toBe(7);
    now = T0 + MIN + 28 * 60 * MIN; await readback().tick(); // the one read past the budget
    expect(reads).toBe(8);
    expect(store.readback('r1')).toMatchObject({ result: 'unknown' });
    const types2 = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l).recordType);
    expect(types2.filter((t) => t === 'pr-description-resolution')).toHaveLength(1); // still no new write
    const after = reads;
    for (let i = 0; i < 20; i++) { now += 30_000; await readback().tick(); }
    expect(reads).toBe(after);
  });

  it('A: the durable pending read finds the edit landed: match', async () => {
    await dispatch('r2');
    live = { ok: false, why: 'failed', retryAfterMs: 3 * 60 * MIN };
    now = T0 + 20 * MIN; await readback().tick();
    expect(store.readbackPending('r2')).not.toBeNull();
    live = body(NEW);
    now = T0 + 20 * MIN + 3 * 60 * MIN; await readback().tick();
    expect(store.readback('r2')?.result).toBe('match');
  });

  it('a failed read past the mark with no Retry-After is final; a Retry-After past the mark is a deferred read within the read budget', () => {
    expect(readbackAfterFailedRead({ failures: 1, dispatchedAtMs: 0, nowMs: 30 * MIN, final: false })).toEqual({ action: 'unknown' });
    expect(readbackAfterFailedRead({ failures: READBACK_MAX_RETRIES + 1, dispatchedAtMs: 0, nowMs: 5 * MIN, final: false })).toEqual({ action: 'unknown' });
    expect(readbackAfterFailedRead({ failures: 6, dispatchedAtMs: 0, nowMs: 20 * MIN, final: false, retryAfterMs: 20 * MIN })).toEqual({ action: 'final', atMs: 40 * MIN });
    expect(readbackAfterFailedRead({ failures: 6, dispatchedAtMs: 0, nowMs: 20 * MIN, final: false, retryAfterMs: 100 * MIN + 1 })).toEqual({ action: 'final', atMs: 120 * MIN + 1 });
  });
  it('round 8: every further Retry-After gets a read at GitHub\'s stated time while it is within the time budget; no count cuts it', () => {
    expect(readbackAfterFailedRead({ failures: 1, dispatchedAtMs: 0, nowMs: 30 * MIN, final: true, retryAfterMs: 60 * MIN })).toEqual({ action: 'final', atMs: 90 * MIN });
    // A fourth, fifth and tenth provider-directed read inside the budget are all scheduled at the stated time.
    for (const at of [4, 5, 10]) expect(readbackAfterFailedRead({ failures: at, dispatchedAtMs: 0, nowMs: at * 60 * MIN, final: true, retryAfterMs: 30 * MIN })).toEqual({ action: 'final', atMs: at * 60 * MIN + 30 * MIN });
    expect(readbackAfterFailedRead({ failures: 1, dispatchedAtMs: 0, nowMs: 30 * MIN, final: true })).toEqual({ action: 'unknown' }); // no Retry-After: no deferral
  });
  it('round 6: the read budget\'s time window bounds a far Retry-After, on both sides of its edge, and is tunable', () => {
    const edge = 30 * MIN + 24 * 60 * MIN;
    expect(readbackAfterFailedRead({ failures: 1, dispatchedAtMs: 0, nowMs: 30 * MIN, final: false, retryAfterMs: edge - 30 * MIN })).toEqual({ action: 'final', atMs: edge });
    // Round 9: past the budget, one durable read at the stated time (inside the outer bound), not unknown.
    expect(readbackAfterFailedRead({ failures: 1, dispatchedAtMs: 0, nowMs: 30 * MIN, final: false, retryAfterMs: edge - 30 * MIN + 1 })).toEqual({ action: 'final', atMs: edge + 1 });
    // That read, running past the budget, gets no further deferral; and nothing past the outer bound is scheduled.
    expect(readbackAfterFailedRead({ failures: 1, dispatchedAtMs: 0, nowMs: edge + 1, final: true, retryAfterMs: 60 * MIN })).toEqual({ action: 'unknown' });
    expect(readbackAfterFailedRead({ failures: 1, dispatchedAtMs: 0, nowMs: 30 * MIN, final: false, retryAfterMs: READBACK_OUTER_BOUND_MS + 1 })).toEqual({ action: 'unknown' });
    bindPrDescriptionTuning(() => ({ trustJourney: { prDescription: { tuning: { readbackReadBudgetMs: 72 * 60 * MIN } } } }));
    try {
      expect(readbackAfterFailedRead({ failures: 1, dispatchedAtMs: 0, nowMs: 30 * MIN, final: false, retryAfterMs: 48 * 60 * MIN })).toEqual({ action: 'final', atMs: 30 * MIN + 48 * 60 * MIN });
    } finally { bindPrDescriptionTuning(null); }
  });

  it('a result raised to the Chief is not raised again after a restart', async () => {
    await dispatch('c1');
    live = body('someone else');
    let rb = readback();
    for (now = T0; now <= T0 + 23 * MIN; now += 30_000) await rb.tick();
    expect(store.readback('c1')).toMatchObject({ result: 'mismatch' });
    now += 61 * MIN; await rb.tick();
    const count = () => raised.flatMap((r) => r.lines).filter((l) => l.includes('does not match')).length;
    expect(count()).toBe(1);
    rb = readback(); // restart
    for (let i = 0; i < 4; i++) { now += 61 * MIN; await rb.tick(); }
    expect(count()).toBe(1);
  });
});

describe("the Chief of Staff's results list: every unresolved result, and closed ones for 7 days after closure (decision 8)", () => {
  const DAY = 24 * 3_600_000;
  const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
  async function result(id: string, result: string, msAgo: number, extra: Record<string, unknown> = {}) {
    expect((await store.write('pr-description-readback', { approvalId: id, repository: 'JKHeadley/instar', prNumber: 12, result, observedSha: 'f'.repeat(64), at: iso(msAgo), ...extra }, `tj:pr-description-readback:${id}`)).ok).toBe(true);
  }
  async function closure(id: string, closedVia: string, reason: string, msAgo: number) {
    expect((await store.write('pr-description-closure', { approvalId: id, reason, closedVia, at: iso(msAgo) }, `tj:pr-description-closure:${id}`)).ok).toBe(true);
  }
  it('the window is 7 days', () => { expect(RESULTS_LIST_WINDOW_MS).toBe(7 * DAY); });
  it('lists every open result whatever its age, and closed ones with closedVia, reason and time; match results are left out', async () => {
    const shas = mintClosureCapabilities();
    await result('open-mismatch', 'mismatch', 3_600_000, { callerCapabilitySha: shas.callerSha, chiefCapabilitySha: shas.chiefSha });
    await result('closed-unknown', 'unknown', 2 * DAY);
    await closure('closed-unknown', 'chief-item', 'no-longer-wanted', DAY);
    await result('closed-previous', 'previous-text', 3 * DAY);
    await closure('closed-previous', 'caller-session', 'superseded-by-person', 2 * DAY);
    await result('old-closed-recently', 'not-matched', 9 * DAY);
    await closure('old-closed-recently', 'caller-session', 'made-again', 6 * DAY);
    await result('too-old', 'mismatch', 8 * DAY);
    await result('matched', 'match', 3_600_000);
    const list = readbackResultsList(store, now);
    // Close the Loop: an unresolved result stays listed however old it is.
    expect(list.open.map((r) => r.approvalId)).toEqual(['open-mismatch', 'too-old']);
    expect(list.open[0]).toEqual({ approvalId: 'open-mismatch', repository: 'JKHeadley/instar', prNumber: 12, result: 'mismatch', at: iso(3_600_000), state: 'open' });
    expect(list.closed).toEqual([
      expect.objectContaining({ approvalId: 'closed-unknown', state: 'closed', result: 'unknown', closure: { closedVia: 'chief-item', reason: 'no-longer-wanted', at: iso(DAY) } }),
      expect.objectContaining({ approvalId: 'closed-previous', result: 'previous-text', closure: { closedVia: 'caller-session', reason: 'superseded-by-person', at: iso(2 * DAY) } }),
      expect.objectContaining({ approvalId: 'old-closed-recently', result: 'not-matched', closure: { closedVia: 'caller-session', reason: 'made-again', at: iso(6 * DAY) } }),
    ]);
    // Never a capability hash.
    expect(JSON.stringify(list)).not.toContain(shas.callerSha);
    expect(JSON.stringify(list)).not.toContain(shas.chiefSha);
  });
  it('H and round 6 Team: every capability, the Chief\'s included, lists only the result it was issued for; none lists nothing', async () => {
    const a = mintClosureCapabilities(); const b = mintClosureCapabilities();
    await result('ra', 'mismatch', 3_600_000, { callerCapabilitySha: a.callerSha, chiefCapabilitySha: a.chiefSha });
    await result('rb', 'unknown', 3_600_000, { callerCapabilitySha: b.callerSha, chiefCapabilitySha: b.chiefSha });
    // The Chief's capability for ra reads ra only, never rb (another result, possibly another repository or caller).
    expect(readbackResultsVisibleTo(store, [a.chief])).toEqual({ all: false, approvalIds: new Set(['ra']) });
    expect(readbackResultsVisibleTo(store, [a.chief, b.chief])).toEqual({ all: false, approvalIds: new Set(['ra', 'rb']) });
    const own = readbackResultsVisibleTo(store, [a.caller]) as { all: false; approvalIds: Set<string> };
    expect(own).toEqual({ all: false, approvalIds: new Set(['ra']) });
    expect(readbackResultsList(store, now, undefined, (id) => own.approvalIds.has(id)).open.map((r) => r.approvalId)).toEqual(['ra']);
    expect(readbackResultsVisibleTo(store, [])).toEqual({ all: false, approvalIds: new Set() });
    expect(readbackResultsVisibleTo(store, ['0'.repeat(32), a.callerSha])).toEqual({ all: false, approvalIds: new Set() });
  });
  it('a closed result falls off 7 days after its closure; an open one never falls off', async () => {
    await result('aging', 'mismatch', 10 * DAY);
    await closure('aging', 'chief-item', 'no-longer-wanted', 7 * DAY + 1);
    expect(readbackResultsList(store, now).closed).toEqual([]);
    expect(readbackResultsList(store, now, 8 * DAY).closed.map((r) => r.approvalId)).toEqual(['aging']);
    await result('ancient-open', 'unknown', 90 * DAY);
    expect(readbackResultsList(store, now).open.map((r) => r.approvalId)).toEqual(['ancient-open']);
  });
});

describe('J (round 8): a claim left with no resolution is released only on proof its claimant cannot dispatch, and the release fences it', () => {
  const claimOnly = (approvalId: string, atMs: number) => store.write('pr-description-baseline', {
    approvalId, repository: 'JKHeadley/instar', prNumber: 12, oldBodySha: bodySha(OLD), leaseEpoch: 0, claimant: 'boot-a', at: new Date(atMs).toISOString(),
  }, baselineClaimKey('JKHeadley/instar', 12, bodySha(OLD), 0));
  const releases = () => fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.recordType === 'pr-description-baseline-release');
  let proof: 'epoch-moved' | 'process-restarted' | 'admission-ended' | null = null;
  const proving = () => new PrDescriptionReadback({
    store, holdsLease: () => holds, read: async () => live, raiseAttention: async (item) => { raised.push(item); }, now: () => now,
    claimantGone: () => proof,
  });

  it('old enough but no proof (the claiming call is still running): never released, however old', async () => {
    expect((await claimOnly('slow1', T0)).ok).toBe(true);
    proof = null;
    now = T0 + 24 * 60 * MIN; await proving().tick();
    expect(releases()).toEqual([]);
  });

  it('round 9: proof (the process restarted) releases at once, with no quiet period, once, naming the proof', async () => {
    expect((await claimOnly('crash1', T0)).ok).toBe(true);
    store = new TrustJourneyStore(new LocalFileTrustSink(file), undefined, undefined, () => 0);
    proof = 'process-restarted';
    now = T0 + 30_000; await proving().tick();
    expect(releases()).toEqual([expect.objectContaining({ approvalId: 'crash1', reason: 'claimant-gone', proof: 'process-restarted', releasedBy: 'recovery-index' })]);
    now += 30 * MIN; await proving().tick();
    expect(releases()).toHaveLength(1);
  });

  it('fencing: once released, the resumed claimant\'s dispatch is refused by the store', async () => {
    expect((await claimOnly('fence1', T0)).ok).toBe(true);
    proof = 'admission-ended';
    now = T0 + 10 * MIN; await proving().tick();
    const w = await store.write('pr-description-resolution', { approvalId: 'fence1', outcome: 'dispatch', actionIdentity: 'id-fence1', repository: 'JKHeadley/instar', prNumber: 12,
      oldBodySha: bodySha(OLD), newBodySha: bodySha(NEW), leaseEpoch: 0, at: new Date(now).toISOString() }, 'tj:pr-description-resolution:fence1');
    expect(w.ok).toBe(false);
  });

  it('round 9: with no proof source wired, the fallback releases only after baselineClaimTimeoutMs, as claim-timeout, and fences', async () => {
    expect((await claimOnly('nowire1', T0)).ok).toBe(true);
    now = T0 + 9 * MIN; await readback().tick();
    expect(releases()).toEqual([]);
    now = T0 + 10 * MIN; await readback().tick();
    expect(releases()).toEqual([expect.objectContaining({ approvalId: 'nowire1', reason: 'claim-timeout', releasedBy: 'recovery-index' })]);
    const w = await store.write('pr-description-resolution', { approvalId: 'nowire1', outcome: 'dispatch', actionIdentity: 'id-nowire1', repository: 'JKHeadley/instar', prNumber: 12,
      oldBodySha: bodySha(OLD), newBodySha: bodySha(NEW), leaseEpoch: 0, at: new Date(now).toISOString() }, 'tj:pr-description-resolution:nowire1');
    expect(w.ok).toBe(false);
  });

  it('a claim whose dispatch was recorded is never released', async () => {
    expect((await claimOnly('ok1', T0)).ok).toBe(true);
    await dispatch('ok1');
    proof = 'process-restarted';
    now = T0 + 60 * MIN; live = { ok: false, why: 'failed' }; await proving().tick();
    expect(releases()).toEqual([]);
  });

  it('a machine that does not hold the lease releases nothing', async () => {
    expect((await claimOnly('nh1', T0)).ok).toBe(true);
    proof = 'process-restarted';
    holds = false; now = T0 + 60 * MIN; await proving().tick();
    expect(releases()).toEqual([]);
  });
});

describe('round 6: suspicion readback of opaque raw edits (Verify the State)', () => {
  const rawEdit = async (prNumber: number | undefined, kind = 'unverified-raw-edit', at = T0) => {
    await store.write('pr-description-raw-edit', { kind, repository: 'JKHeadley/instar', ...(prNumber !== undefined ? { prNumber } : {}), commandSha256: 'c'.repeat(64), machine: 'm1', at: new Date(at).toISOString() });
  };
  it('an opaque edit with a known baseline is read back after the delay: unchanged when the body still matches', async () => {
    await dispatch('s1');
    await store.write('pr-description-readback', { approvalId: 's1', prNumber: 12, repository: 'JKHeadley/instar', result: 'match', observedSha: bodySha(NEW) }, 'tj:pr-description-readback:s1');
    await rawEdit(12);
    live = body(NEW);
    const rb = readback();
    now = T0 + 30_000; await rb.tick();
    expect(store.suspicionReadback(`${'c'.repeat(32)}:${new Date(T0).toISOString()}`, 'JKHeadley/instar', 12)).toBeNull(); // not before the delay
    now = T0 + MIN; await rb.tick();
    expect(store.suspicionReadback(`${'c'.repeat(32)}:${new Date(T0).toISOString()}`, 'JKHeadley/instar', 12)).toMatchObject({ result: 'unchanged', baselineSha: bodySha(NEW), observedSha: bodySha(NEW) });
    expect(raised).toEqual([]);
  });
  it('changed since the last known body: recorded and raised to the Chief, once (a restart does not repeat it)', async () => {
    await dispatch('s2');
    await store.write('pr-description-readback', { approvalId: 's2', prNumber: 12, repository: 'JKHeadley/instar', result: 'match', observedSha: bodySha(NEW) }, 'tj:pr-description-readback:s2');
    await rawEdit(12);
    live = body('someone rewrote it');
    now = T0 + MIN; await readback().tick();
    const id = `${'c'.repeat(32)}:${new Date(T0).toISOString()}`;
    expect(store.suspicionReadback(id, 'JKHeadley/instar', 12)).toMatchObject({ result: 'changed' });
    expect(raised.flatMap((r) => r.lines).filter((l) => l.includes('has changed since it was last read'))).toHaveLength(1);
    const before = reads;
    now += MIN; await readback().tick();
    expect(reads).toBe(before);
  });
  it('an edit naming no pull request is checked on each pull request with a known body; a title-only record is not checked', async () => {
    await dispatch('s3');
    await rawEdit(undefined);
    await rawEdit(12, 'title-only-allowed', T0 + 1);
    live = body(OLD);
    now = T0 + MIN; await readback().tick();
    const id = `${'c'.repeat(32)}:${new Date(T0).toISOString()}`;
    expect(store.suspicionReadback(id, 'JKHeadley/instar', 12)).toMatchObject({ result: 'unchanged', baselineSha: bodySha(OLD) });
    expect(store.suspicionReadback(`${'c'.repeat(32)}:${new Date(T0 + 1).toISOString()}`, 'JKHeadley/instar', 12)).toBeNull();
  });
  it('no known body to compare with: recorded as no-baseline and raised', async () => {
    await rawEdit(99, 'observe-mode-allowed');
    live = body('anything');
    now = T0 + MIN; await readback().tick();
    expect(store.suspicionReadback(`${'c'.repeat(32)}:${new Date(T0).toISOString()}`, 'JKHeadley/instar', 99)).toMatchObject({ result: 'no-baseline' });
    expect(raised.flatMap((r) => r.lines).some((l) => l.includes('never read the description before'))).toBe(true);
  });
  it('only the lease holder reads', async () => {
    await rawEdit(12);
    holds = false;
    now = T0 + MIN; await readback().tick();
    expect(reads).toBe(0);
  });
});

describe('round 6: the server re-issues a Chief capability after a restart for a result with no caller (Close the Loop)', () => {
  it('a no-caller result open across a restart gets a re-issued capability, recorded by sha, delivered privately, and closes by id as chief-reissued', async () => {
    withCaller = false;
    await dispatch('z1');
    live = body('other');
    let rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    expect(store.readback('z1')).toMatchObject({ result: 'mismatch' });
    // The Chief was told at once (no caller), then a restart lost the capability with the memory.
    expect(raised).toHaveLength(1);
    const first = chiefCap('z1');
    chiefPosts = [];
    rb = readback();
    now += 30_000; await rb.tick();
    expect(store.chiefReissueShas('z1')).toHaveLength(1);
    const m = chiefPosts.map((t) => t.match(/approval z1: ([0-9a-f]{32}) is its re-issued capability/)).find(Boolean);
    expect(m).toBeTruthy();
    const cap = m![1];
    expect(cap).not.toBe(first);
    expect(store.chiefReissueShas('z1')[0]).toBe(closureCapabilitySha(cap));
    expect(raised).toHaveLength(1); // no second topic raise, and no capability in any topic text
    expect(JSON.stringify(raised)).not.toContain(cap);
    // The re-issued capability reads that one result and closes it by id.
    expect(readbackResultsVisibleTo(store, [cap]).approvalIds).toEqual(new Set(['z1']));
    expect(await rb.close('z1', 'no-longer-wanted', cap)).toEqual({ ok: true, closedVia: 'chief-reissued' });
    expect(store.closure('z1')).toMatchObject({ closedVia: 'chief-reissued', reason: 'no-longer-wanted' });
  });
  it('round 7: a result WITH a caller capability is re-issued too (the caller may have lost it in the restart); the caller\'s still closes it; a wrong one is refused', async () => {
    await dispatch('z2');
    live = body('other');
    let rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    rb = readback();
    now += 30_000; await rb.tick();
    expect(store.chiefReissueShas('z2')).toHaveLength(1);
    expect(await rb.close('z2', 'no-longer-wanted', 'f'.repeat(32))).toMatchObject({ ok: false, status: 403 });
    expect(await rb.close('z2', 'no-longer-wanted', callerCap('z2'))).toEqual({ ok: true, closedVia: 'caller-session' });
    expect(closureCapabilityMatch('f'.repeat(32), { reissuedChiefShas: [closureCapabilitySha('e'.repeat(32))] })).toBeNull();
    expect(closureCapabilityMatch('e'.repeat(32), { reissuedChiefShas: [closureCapabilitySha('e'.repeat(32))] })).toBe('chief-reissued');
  });
});

describe('round 7: the re-issue reaches every open result, whatever its age, and none that is closed or matched', () => {
  it('an open result older than the rebuild window is re-issued and delivered privately; a closed one is not', async () => {
    await dispatch('old1'); await dispatch('old2', { actionIdentity: 'id-old2' });
    live = body('other');
    let rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    expect(await rb.close('old2', 'no-longer-wanted', callerCap('old2'))).toMatchObject({ ok: true });
    chiefPosts = [];
    now = T0 + 3 * 24 * 3_600_000;
    rb = readback(); await rb.tick();
    expect(store.chiefReissueShas('old1')).toHaveLength(1);
    expect(store.chiefReissueShas('old2')).toEqual([]);
    expect(chiefPosts.some((t) => t.includes('approval old1') && t.includes('re-issued capability'))).toBe(true);
  });
});

describe('round 9: capability re-issue is bounded across restart loops', () => {
  it('a delivered re-issue stays usable, so restarts within chiefReissueValidMs mint and send nothing new', async () => {
    await dispatch('loop1');
    live = body('other');
    let rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    now = T0 + 2 * 24 * 3_600_000;
    rb = readback(); await rb.tick();
    expect(store.chiefReissueShas('loop1')).toHaveLength(1);
    expect(store.chiefReissueHistory('loop1').some((h) => h.delivered)).toBe(true);
    chiefPosts = [];
    // Three more restarts, hours apart: the delivered capability is still valid, so nothing new is minted or sent.
    for (const h of [1, 5, 30]) { now = T0 + 2 * 24 * 3_600_000 + h * 3_600_000; rb = readback(); await rb.tick(); }
    expect(store.chiefReissueShas('loop1')).toHaveLength(1);
    expect(chiefPosts.filter((t) => t.includes('approval loop1'))).toEqual([]);
  });
  it('an undelivered re-issue backs off for chiefReissueBackoffMs across restarts, then tries again', async () => {
    await dispatch('loop2');
    live = body('other');
    let rb = readback();
    now = T0 + 15 * MIN; await rb.tick();
    await heal(rb, T0 + 15 * MIN);
    chiefDown = true;
    now = T0 + 2 * 24 * 3_600_000;
    rb = readback(); await rb.tick();
    expect(store.chiefReissueShas('loop2')).toHaveLength(1);
    now += 10 * MIN; rb = readback(); await rb.tick();
    expect(store.chiefReissueShas('loop2')).toHaveLength(1); // inside the backoff: no new mint
    chiefDown = false;
    now += 2 * 3_600_000; rb = readback(); await rb.tick();
    expect(store.chiefReissueShas('loop2')).toHaveLength(2);
  });
  it('at most chiefReissueMaxPerPass are minted and delivered per pass; the rest follow on later passes', async () => {
    bindPrDescriptionTuning(() => ({ trustJourney: { prDescription: { tuning: { chiefReissueMaxPerPass: 1 } } } }));
    try {
      await dispatch('cap1'); await dispatch('cap2', { actionIdentity: 'id-cap2' });
      live = body('other');
      let rb = readback();
      now = T0 + 15 * MIN; await rb.tick();
      await heal(rb, T0 + 15 * MIN);
      now = T0 + 3 * 24 * 3_600_000;
      rb = readback(); await rb.tick();
      expect(store.chiefReissueShas('cap1').length + store.chiefReissueShas('cap2').length).toBe(1);
      now += 30_000; await rb.tick();
      expect(store.chiefReissueShas('cap1').length + store.chiefReissueShas('cap2').length).toBe(2);
    } finally { bindPrDescriptionTuning(null); }
  });
});

describe('round 7: the suspicion reader has its own per-pass budget and carries the rest (never silently cut)', () => {
  const rawEdit = async (prNumber: number | undefined, at = T0) => {
    await store.write('pr-description-raw-edit', { kind: 'unverified-raw-edit', repository: 'JKHeadley/instar', ...(prNumber !== undefined ? { prNumber } : {}), commandSha256: 'd'.repeat(64), machine: 'm1', at: new Date(at).toISOString() });
  };
  it('an edit naming no pull request over many known pull requests: the budget is read this pass, the rest are listed and read next pass', async () => {
    bindPrDescriptionTuning(() => ({ trustJourney: { prDescription: { tuning: { suspicionMaxPrsPerPass: 2 } } } }));
    try {
      for (const n of [21, 22, 23, 24, 25]) await dispatch(`k${n}`, { prNumber: n, actionIdentity: `id-k${n}` });
      await rawEdit(undefined);
      live = body(OLD);
      const rb = readback();
      const before = reads;
      now = T0 + MIN; await rb.tick();
      const suspicionReads = () => [21, 22, 23, 24, 25].filter((n) => store.suspicionReadback(`${'d'.repeat(32)}:${new Date(T0).toISOString()}`, 'JKHeadley/instar', n)).length;
      expect(suspicionReads()).toBe(2);
      expect(rb.suspicionCarried()).toHaveLength(3);
      now += 30_000; await rb.tick();
      expect(suspicionReads()).toBe(4);
      now += 30_000; await rb.tick();
      expect(suspicionReads()).toBe(5);
      expect(rb.suspicionCarried()).toEqual([]);
      expect(reads).toBeGreaterThan(before);
    } finally { bindPrDescriptionTuning(null); }
  });
  it('an edit older than the results window is still checked (no age cut)', async () => {
    await dispatch('aged', { prNumber: 31, actionIdentity: 'id-aged' });
    await rawEdit(31, T0 - 30 * 24 * 3_600_000);
    live = body(OLD);
    now = T0 + MIN; await readback().tick();
    expect(store.suspicionReadback(`${'d'.repeat(32)}:${new Date(T0 - 30 * 24 * 3_600_000).toISOString()}`, 'JKHeadley/instar', 31)).not.toBeNull();
  });
});

describe('round 7: kept requests drain on every pass, and a given-up one is raised', () => {
  it('drainWaiting runs each pass; a paused item reaches the Chief\'s item once, in plain words, with how to retire it', async () => {
    let calls = 0;
    const rb = new PrDescriptionReadback({
      store, holdsLease: () => holds, read: async () => live, raiseAttention: async (item) => { raised.push(item); }, now: () => now,
      drainWaiting: async () => { calls++; return { gaveUp: calls === 1 ? [{ waitId: 'w', repository: 'JKHeadley/instar', prNumber: 12, outcome: 'paused-baseline-unreadable' }] : [] }; },
    });
    now = T0; await rb.tick();
    now += 30_000; await rb.tick();
    expect(calls).toBe(2);
    expect(raised.flatMap((r) => r.lines).filter((l) => l.includes('is paused') && l.includes('could not be read after every quick retry'))).toHaveLength(1);
  });
});

describe('round 7: results pages and own history', () => {
  it('readbackResultsPage pages by cursor and clamps the limit', () => {
    const rows = Array.from({ length: 120 }, (_, i) => i);
    expect(readbackResultsPage(rows, undefined, undefined)).toEqual({ rows: rows.slice(0, 50), next: '50' });
    expect(readbackResultsPage(rows, '100', '50')).toEqual({ rows: rows.slice(100), next: null });
    expect(readbackResultsPage(rows, 'x', '100000').rows).toHaveLength(50);
    expect(readbackResultsPage(rows, '0', '999').rows).toHaveLength(120);
    expect(readbackResultsPage(Array.from({ length: 300 }, (_, i) => i), '0', '999').rows).toHaveLength(200);
  });
});

describe('round 6: every terminal result tells the runtime, so a waiting request is proposed (No Manual Work)', () => {
  it('onSettled is called for a non-match result and for a match, once each', async () => {
    const settled: string[] = [];
    const mk = () => new PrDescriptionReadback({
      store, holdsLease: () => holds, read: async () => { reads++; return live; }, raiseAttention: async (item) => { raised.push(item); },
      onSettled: async (id) => { settled.push(id); }, now: () => now,
    });
    await dispatch('w1'); await dispatch('w2', { actionIdentity: 'id-w2' });
    live = body(NEW);
    now = T0 + MIN; await mk().tick();
    expect(settled.sort()).toEqual(['w1', 'w2']);
  });
});
