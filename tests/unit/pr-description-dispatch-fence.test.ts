// safe-git-allow: test file — SafeFsExecutor.safeRmSync is per-test tmpdir cleanup only.
/**
 * Section 3 of docs/specs/pr-description-route.md, the dispatch fence and the baseline rules:
 * - F1: a description dispatch (and its single-winner baseline claim) is written only under the current lease epoch;
 * - one dispatch per baseline, decided by evidence and never a clock: a `match` readback releases at once, while
 *   `previous-text` / `unknown` release only through a caller closure or an owner-approved replacement card;
 * - the read budget: the caller's deadline minus elapsed time minus the measured delivery reserve.
 * Each rule is tested on both sides of its boundary.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { baselineClaimKey, LocalFileTrustSink, TrustJourneyStore, TRUST_READER_VERSION } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { createTrustJourneyRuntime, summarizeChange, type TrustAccountPathRuntime } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { proofSubject } from '../../src/core/trustJourney/AccountPathService.js';
import { proposalHashOf } from '../../src/core/TrustRaiseGuard.js';
import type { TrustChange } from '../../src/core/trustJourney/TrustJourneyStore.js';
import {
  BASELINE_REPLACES_NOTICE, DIFF_CARD_FOOTER, bodySha, fitDiffCard, deliveryReserve, deliveryReserveMs, descriptionReadBudgetMs, DELIVERY_RESERVE_SAMPLES, DELIVERY_RESERVE_START_MS, type LiveRead,
} from '../../src/core/trustJourney/prDescriptionDiff.js';
import { deriveEffect } from '../../src/data/effect-kinds.js';
import { PrDescriptionHandover } from '../../src/core/trustJourney/prDescriptionHandover.js';
import { isPathShaped } from '../../src/core/ReplicatedRecordEnvelope.js';
import { PR_DESCRIPTION_TUNING_DEFAULTS } from '../../src/core/trustJourney/prDescriptionTuning.js';

const REPO = 'JKHeadley/instar';
const OLD_SHA = 'a'.repeat(64);
const NEW_SHA = 'b'.repeat(64);
let dir: string;
let epoch: number | null;
let store: TrustJourneyStore;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-fence-'));
  epoch = 4;
  store = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust.jsonl')), undefined, undefined, () => epoch);
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/pr-description-dispatch-fence.test.ts' }); });

const resolution = (approvalId: string, extra: Record<string, unknown> = {}) => store.write('pr-description-resolution', {
  approvalId, outcome: 'dispatch', actionIdentity: `id-${approvalId}`, repository: REPO, prNumber: 12, oldBodySha: OLD_SHA, newBodySha: NEW_SHA, leaseEpoch: 4, ...extra,
}, `tj:pr-description-resolution:${approvalId}`);
const claim = (approvalId: string, generation = 0, extra: Record<string, unknown> = {}) => store.write('pr-description-baseline', {
  approvalId, repository: REPO, prNumber: 12, oldBodySha: OLD_SHA, leaseEpoch: 4, ...extra,
}, baselineClaimKey(REPO, 12, OLD_SHA, generation));
const readback = (approvalId: string, result: string) => store.write('pr-description-readback', { approvalId, repository: REPO, prNumber: 12, result }, `tj:pr-description-readback:${approvalId}`);
const dispatched = async (approvalId: string, generation = 0) => { expect((await claim(approvalId, generation)).ok).toBe(true); expect((await resolution(approvalId)).ok).toBe(true); };
const hold = (except: string | null = null) => store.baselineHold(REPO, 12, OLD_SHA, except);

describe('F1: the dispatch is fenced by the lease epoch', () => {
  it('accepts a dispatch carrying the current epoch', async () => {
    expect((await resolution('a1')).ok).toBe(true);
    expect((await claim('a1')).ok).toBe(true);
  });

  it('refuses a dispatch or a claim carrying a stale epoch, and writes nothing', async () => {
    epoch = 5;
    expect((await resolution('a1')).ok).toBe(false);
    expect((await claim('a1')).ok).toBe(false);
    expect(store.resolution('a1')).toBeNull();
    expect(hold().held).toBe(false);
  });

  it('refuses a dispatch with no epoch, and refuses every dispatch while the epoch is unknown or has no source', async () => {
    expect((await resolution('a1', { leaseEpoch: undefined })).ok).toBe(false);
    epoch = null;
    expect((await resolution('a2')).ok).toBe(false);
    const sourceless = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'other.jsonl')));
    expect((await sourceless.write('pr-description-resolution', { approvalId: 'a3', outcome: 'dispatch', leaseEpoch: 0 }, 'tj:pr-description-resolution:a3')).ok).toBe(false);
  });

  it('does not fence a void: a stale holder that never dispatches can still use an approval up', async () => {
    epoch = 9;
    expect((await resolution('a1', { outcome: 'void', reason: 'baseline-changed', leaseEpoch: undefined })).ok).toBe(true);
  });

  it('only one claim per baseline key wins', async () => {
    expect((await claim('a1')).ok).toBe(true);
    expect((await claim('a2')).ok).toBe(false);
    expect(baselineClaimKey('JKHeadley/Instar', 12, OLD_SHA, 0)).toBe(`tj:pr-description-baseline:jkheadley~instar#12:${OLD_SHA}:0`);
    expect(baselineClaimKey(REPO, 12, OLD_SHA, 2)).toBe(`tj:pr-description-baseline:jkheadley~instar#12:${OLD_SHA}:2`);
    // Round 12: the replicated journal refuses a path-shaped record key, so the claim key carries no slash.
    expect(isPathShaped(baselineClaimKey(REPO, 12, OLD_SHA, 0))).toBe(false);
  });
});

describe('round 11: the handover is decided by evidence (PrDescriptionHandover)', () => {
  const KIND = 'trust-grant-record';
  it('round 14: no peer known (no exchange since boot) is pending, never the timer path', () => {
    const h = new PrDescriptionHandover(KIND, () => 1_000);
    expect(h.caughtUp(0)).toBe(false);
    expect(h.lastHeardMs()).toBeNull();
  });
  it('round 14: lastHeardMs is the predecessor\'s last exchange, or with none seen the stalest peer\'s', () => {
    let t = 1_000;
    const h = new PrDescriptionHandover(KIND, () => t);
    h.noteJournalExchange('m-a', {}, {});
    t = 5_000; h.noteJournalExchange('m-b', {}, {});
    expect(h.lastHeardMs()).toBe(1_000);
    h.noteLeaseHolder('m-old', 'm-new');
    expect(h.lastHeardMs()).toBeNull(); // the predecessor has not exchanged since boot
    t = 9_000; h.noteJournalExchange('m-old', {}, {});
    expect(h.lastHeardMs()).toBe(9_000);
  });
  it('the predecessor must have exchanged after the takeover, at the same incarnation, at or past its advertised seq', () => {
    let t = 1_000;
    const h = new PrDescriptionHandover(KIND, () => t);
    h.noteLeaseHolder('m-old', 'm-new');
    h.noteLeaseHolder('m-new', 'm-new'); // this machine takes over; the predecessor stays remembered
    expect(h.predecessor()).toBe('m-old');
    h.noteJournalExchange('m-old', { [KIND]: { incarnation: 'i1', lastSeq: 7 } }, { [KIND]: { incarnation: 'i1', lastSeq: 7 } });
    expect(h.caughtUp(1_000)).toBe(false); // that exchange did not complete AFTER the takeover
    t = 2_000;
    h.noteJournalExchange('m-old', { [KIND]: { incarnation: 'i1', lastSeq: 8 } }, { [KIND]: { incarnation: 'i1', lastSeq: 7 } });
    expect(h.caughtUp(1_000)).toBe(false); // one entry still to apply
    h.noteJournalExchange('m-old', { [KIND]: { incarnation: 'i2', lastSeq: 8 } }, { [KIND]: { incarnation: 'i1', lastSeq: 9 } });
    expect(h.caughtUp(1_000)).toBe(false); // another incarnation: no seq comparison holds
    h.noteJournalExchange('m-old', { [KIND]: { incarnation: 'i1', lastSeq: 8 } }, { [KIND]: { incarnation: 'i1', lastSeq: 8 } });
    expect(h.caughtUp(1_000)).toBe(true);
    // An unrelated peer does not count while the predecessor is known; a predecessor with no trust stream holds nothing.
    h.noteJournalExchange('m-other', { [KIND]: { incarnation: 'i9', lastSeq: 99 } }, {});
    expect(h.caughtUp(1_000)).toBe(true);
    const h2 = new PrDescriptionHandover(KIND, () => t);
    h2.noteLeaseHolder('m-old', 'm-new');
    h2.noteJournalExchange('m-old', {}, {});
    expect(h2.caughtUp(1_000)).toBe(true);
  });

  it('two stores racing on one baseline key: the new holder claims nothing until the predecessor\'s claim is applied, then cannot claim it', async () => {
    let t = 1_000;
    const fileA = path.join(dir, 'a.jsonl'); const fileB = path.join(dir, 'b.jsonl');
    let epochA: number | null = 4; let epochB: number | null = 5;
    const a = new TrustJourneyStore(new LocalFileTrustSink(fileA), undefined, undefined, () => epochA);
    const b = new TrustJourneyStore(new LocalFileTrustSink(fileB), undefined, undefined, () => epochB);
    const key = baselineClaimKey(REPO, 12, OLD_SHA, 0);
    // A (the old holder) claimed and dispatched against the baseline just before the lease moved.
    expect((await a.write('pr-description-baseline', { approvalId: 'a1', repository: REPO, prNumber: 12, oldBodySha: OLD_SHA, leaseEpoch: 4 }, key)).ok).toBe(true);
    expect((await a.write('pr-description-resolution', { approvalId: 'a1', outcome: 'dispatch', actionIdentity: 'id-a1', repository: REPO, prNumber: 12, oldBodySha: OLD_SHA, newBodySha: NEW_SHA, leaseEpoch: 4 },
      'tj:pr-description-resolution:a1')).ok).toBe(true);
    epochA = 5; // fenced: A can no longer claim or dispatch under the old epoch
    expect((await a.write('pr-description-baseline', { approvalId: 'a9', repository: REPO, prNumber: 12, oldBodySha: OLD_SHA, leaseEpoch: 4 }, baselineClaimKey(REPO, 12, OLD_SHA, 1))).ok).toBe(false);
    // B took over at t=1000. Its store does not yet hold A's claim, so the key looks free there: the race this guards.
    expect(b.baselineHold(REPO, 12, OLD_SHA, null).held).toBe(false);
    const h = new PrDescriptionHandover('trust-grant-record', () => t);
    h.noteLeaseHolder('m-a', 'm-b');
    t = 2_000;
    h.noteJournalExchange('m-a', { 'trust-grant-record': { incarnation: 'ia', lastSeq: 2 } }, { 'trust-grant-record': { incarnation: 'ia', lastSeq: 0 } });
    expect(h.caughtUp(1_000)).toBe(false); // so the runtime keeps B's request (handover-pending) and B writes no claim
    // Replication applies A's two entries to B; the next exchange shows them applied.
    b.applyCommitted(readRecords(fileA));
    h.noteJournalExchange('m-a', { 'trust-grant-record': { incarnation: 'ia', lastSeq: 2 } }, { 'trust-grant-record': { incarnation: 'ia', lastSeq: 2 } });
    expect(h.caughtUp(1_000)).toBe(true);
    // Now B sees A's dispatch holding the baseline, and the single-winner key is taken: one dispatch, agent-wide.
    expect(b.baselineHold(REPO, 12, OLD_SHA, null)).toMatchObject({ held: true, holders: ['a1'] });
    expect((await b.write('pr-description-baseline', { approvalId: 'b1', repository: REPO, prNumber: 12, oldBodySha: OLD_SHA, leaseEpoch: 5 }, key)).ok).toBe(false);
  });
});

/** The records a sink file holds, as replication hands them to applyCommitted. */
function readRecords(file: string): Array<{ recordKey: string; data: Record<string, unknown> }> {
  return new LocalFileTrustSink(file).loadAll().map((r) => ({ recordKey: String((r as { recordKey?: unknown }).recordKey), data: r as unknown as Record<string, unknown> }));
}

describe('one dispatch per baseline: evidence, not a clock', () => {
  it('a baseline nobody claimed is free; a claimed dispatch with no readback holds it, unsettled', async () => {
    expect(hold()).toEqual({ held: false, holders: [], settled: false });
    await dispatched('a1');
    expect(hold()).toEqual({ held: true, holders: ['a1'], settled: false });
    expect(hold('a1').held).toBe(false); // its own claim never blocks itself
  });

  it('a match readback releases at once', async () => {
    await dispatched('a1');
    await readback('a1', 'match');
    expect(hold().held).toBe(false);
  });

  for (const result of ['previous-text', 'unknown', 'mismatch']) {
    it(`a ${result} readback alone does not release it, but marks it settled`, async () => {
      await dispatched('a1');
      await readback('a1', result);
      expect(hold()).toEqual({ held: true, holders: ['a1'], settled: true });
    });
  }

  it('a caller closure as superseded-by-person or no-longer-wanted releases it', async () => {
    for (const [id, reason] of [['a1', 'superseded-by-person'], ['a2', 'no-longer-wanted']] as const) {
      await dispatched(id, id === 'a1' ? 0 : 1);
      await readback(id, 'previous-text');
      await store.write('pr-description-closure', { approvalId: id, reason, closedVia: 'caller-session' }, `tj:pr-description-closure:${id}`);
    }
    expect(hold().held).toBe(false);
  });

  it("a closure with the Chief of Staff's capability releases it too, whatever closedVia says", async () => {
    for (const [id, reason] of [['a1', 'no-longer-wanted'], ['a2', 'superseded-by-person']] as const) {
      await dispatched(id, id === 'a1' ? 0 : 1);
      await readback(id, id === 'a1' ? 'unknown' : 'mismatch');
      await store.write('pr-description-closure', { approvalId: id, reason, closedVia: 'chief-item' }, `tj:pr-description-closure:${id}`);
    }
    expect(hold().held).toBe(false);
  });

  it('a closure as made-again does not release it, through either capability', async () => {
    for (const [id, via] of [['a1', 'caller-session'], ['a2', 'chief-item']] as const) {
      await dispatched(id, id === 'a1' ? 0 : 1);
      await readback(id, 'previous-text');
      await store.write('pr-description-closure', { approvalId: id, reason: 'made-again', closedVia: via }, `tj:pr-description-closure:${id}`);
    }
    expect(hold().holders).toEqual(['a1', 'a2']);
  });

  it('a mismatch readback is released the same way as previous-text and unknown: by the approved replacement card', async () => {
    await dispatched('a1');
    await readback('a1', 'mismatch');
    expect(hold()).toEqual({ held: true, holders: ['a1'], settled: true });
    await store.write('pr-description-baseline-release', { approvalId: 'a1', repository: REPO, prNumber: 12, oldBodySha: OLD_SHA, reason: 'owner-replacement', releasedBy: 'r1' }, 'tj:pr-description-baseline-release:a1:r1');
    expect(hold().held).toBe(false);
  });

  it("an owner-approved replacement releases it; a release naming another baseline does not", async () => {
    await dispatched('a1');
    await readback('a1', 'previous-text');
    await store.write('pr-description-baseline-release', { approvalId: 'a1', repository: REPO, prNumber: 12, oldBodySha: 'c'.repeat(64), reason: 'owner-replacement', releasedBy: 'r9' }, 'tj:pr-description-baseline-release:a1:r9');
    expect(hold().held).toBe(true);
    await store.write('pr-description-baseline-release', { approvalId: 'a1', repository: 'jkheadley/INSTAR', prNumber: 12, oldBodySha: OLD_SHA, reason: 'owner-replacement', releasedBy: 'r10' }, 'tj:pr-description-baseline-release:a1:r10');
    expect(hold().held).toBe(false);
  });

  it('a claim whose dispatch was never recorded holds nothing; an unreadable claim and resolution still hold', async () => {
    expect((await claim('orphan')).ok).toBe(true);
    expect(hold().held).toBe(false);
    await claim('future', 1, { aFieldFromTheFuture: true });
    await resolution('future', { minReader: TRUST_READER_VERSION + 1 });
    expect(hold()).toEqual({ held: true, holders: ['future'], settled: false });
    expect(store.baselineClaimCount(REPO, 12, OLD_SHA)).toBe(2);
  });
});

describe('the replacement card states the replacement, and binds it', () => {
  const base: TrustChange = { kind: 'pr-description-diff', actionIdentity: 'id', toolName: 't', effectKind: 'k', repository: REPO, prNumber: 12, title: 'T', oldBodySha: OLD_SHA, newBodySha: NEW_SHA, entries: ['- a', '+ b'] };
  it('an ordinary card has no notice; a replacement card shows it just before the footer', () => {
    expect(summarizeChange(base)).not.toContain(BASELINE_REPLACES_NOTICE);
    const lines = summarizeChange({ ...base, replaces: ['a1'] });
    expect(lines.slice(-2)).toEqual([BASELINE_REPLACES_NOTICE, DIFF_CARD_FOOTER]);
  });
  it('the replaced dispatches are in the proof subject only when present, so an ordinary card hashes as before', () => {
    expect(proofSubject(base)).not.toHaveProperty('replaces');
    expect(proposalHashOf(proofSubject({ ...base, replaces: ['a1'] }))).not.toBe(proposalHashOf(proofSubject(base)));
    expect(proposalHashOf(proofSubject({ ...base, replaces: [] }))).toBe(proposalHashOf(proofSubject(base)));
  });
  it('the notice counts against the card limits', () => {
    // Ten lines, every other one changed: 15 entries with full context, well inside the 40-entry card. (Thirty lines
    // made 45 entries at every context, so even the plain card could not fit and the test never reached the notice.)
    const old = Array.from({ length: 10 }, (_, i) => `line ${i}`).join('\n');
    const next = old.split('\n').map((l, i) => (i % 2 ? `${l} changed` : l)).join('\n');
    expect(fitDiffCard(old, next, 'H', 3000).ok).toBe(true);
    expect(fitDiffCard(old, next, 'H', 3000, BASELINE_REPLACES_NOTICE).ok).toBe(true);
    const tight = fitDiffCard(old, next, 'H', 3000);
    const used = tight.ok ? ['H', ...tight.entries, DIFF_CARD_FOOTER].join('\n').length : 0;
    expect(fitDiffCard(old, next, 'H', used).ok).toBe(true);
    const withNotice = fitDiffCard(old, next, 'H', used, BASELINE_REPLACES_NOTICE);
    expect(withNotice.ok && withNotice.entries.length === (tight.ok ? tight.entries.length : -1)).toBe(false);
  });
});

describe('the read budget: deadline minus elapsed minus the delivery reserve', () => {
  it('A: 3 s with no samples, then an EWMA over the last 20 samples times 1.2 headroom (defaults, tunable)', () => {
    expect(DELIVERY_RESERVE_SAMPLES).toBe(20);
    expect(deliveryReserve([])).toEqual({ ms: DELIVERY_RESERVE_START_MS, source: 'start' });
    const one = deliveryReserve([800]);
    expect(one.source).toBe('ewma');
    expect(one.ms).toBeGreaterThanOrEqual(960); expect(one.ms).toBeLessThanOrEqual(961);
    // Recent samples weigh more: a slow tail raises the reserve, a fast tail lowers it.
    const slowTail = deliveryReserveMs([...Array(19).fill(100), 5000]);
    const fastTail = deliveryReserveMs([...Array(19).fill(5000), 100]);
    expect(slowTail).toBeGreaterThan(1500); expect(slowTail).toBeLessThan(2500);
    expect(fastTail).toBeGreaterThan(4000); expect(fastTail).toBeLessThan(6000);
    // Only the last 20 count: an old outlier ahead of them is forgotten.
    expect(deliveryReserveMs([60_000, ...Array(20).fill(100)])).toBeLessThanOrEqual(121);
  });

  it('A: the reserve is computed together with the deadline: never more than 75% of it', () => {
    expect(deliveryReserve(Array(20).fill(5000), undefined, 4000)).toEqual({ ms: 3000, source: 'deadline-share' });
    const under = deliveryReserve(Array(20).fill(1000), undefined, 4000);
    expect(under.source).toBe('ewma');
    expect(under.ms).toBeLessThan(3000);
    expect(deliveryReserve([], undefined, 2000)).toEqual({ ms: 1500, source: 'deadline-share' });
    expect(deliveryReserve([], undefined, 10_000)).toEqual({ ms: DELIVERY_RESERVE_START_MS, source: 'start' });
  });

  it('decision 2: a measured reserve has no floor', () => {
    expect(deliveryReserveMs(Array(DELIVERY_RESERVE_SAMPLES).fill(200))).toBeLessThanOrEqual(241);
    expect(deliveryReserveMs(Array(DELIVERY_RESERVE_SAMPLES).fill(200))).toBeGreaterThanOrEqual(240);
  });

  it('decision 2: an operator setting is authoritative with no floor, and overrides the measured value', () => {
    expect(deliveryReserve([], 500)).toEqual({ ms: 500, source: 'operator' });
    expect(deliveryReserveMs([], 2500)).toBe(2500);
    expect(deliveryReserveMs(Array(DELIVERY_RESERVE_SAMPLES).fill(4000), 1000)).toBe(1000);
    // A zero, negative, non-finite or non-number setting is not a setting: the measured or start value applies.
    expect(deliveryReserveMs([], 'fast')).toBe(DELIVERY_RESERVE_START_MS);
    expect(deliveryReserveMs([], 0)).toBe(DELIVERY_RESERVE_START_MS);
    expect(deliveryReserveMs([], -5)).toBe(DELIVERY_RESERVE_START_MS);
    expect(deliveryReserveMs([], Number.POSITIVE_INFINITY)).toBe(DELIVERY_RESERVE_START_MS);
  });

  it('the budget is what is left: positive leaves time to read, zero or less reads nothing', () => {
    expect(descriptionReadBudgetMs(8000, 1000, 3000)).toBe(4000);
    expect(descriptionReadBudgetMs(6000, 2999, 3000)).toBe(1);
    expect(descriptionReadBudgetMs(6000, 3000, 3000)).toBe(0);
    expect(descriptionReadBudgetMs(6000, 5000, 1500)).toBeLessThan(0);
    expect(descriptionReadBudgetMs(Number.NaN, 0, 0)).toBe(0);
  });
});

describe('the runtime: re-check, epoch and budget at dispatch', () => {
  const TOOL = 'mcp__codex_apps__github_update_pull_request';
  const lines = Array.from({ length: 60 }, (_, i) => `Line ${String(i + 1).padStart(2, '0')} of the description, written out at some length to reach a realistic size here.`);
  const OLD = lines.join('\n');
  const NEW = lines.map((l, i) => (i === 30 ? `${l} Revised.` : l)).join('\n');
  const input = { repository_full_name: REPO, pr_number: 12, body: NEW };
  let rt: TrustAccountPathRuntime; let epochs: Array<number | null>; let reads: number[];

  const build = (leaseEpoch?: () => number | null, handoverCaughtUp?: (sinceMs: number) => boolean | null, extra: Record<string, unknown> = {}) => {
    const stateDir = path.join(dir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    rt = createTrustJourneyRuntime({
      stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: { trustJourney: { prDescriptionCard: true } }, installationId: 'tj', machineId: 'm1',
      adaptiveTrust: null, autonomyManager: null, trustRecovery: null, telegram: null, slack: null, slackOwnerUserId: () => null, holdsLease: () => true,
      ...(leaseEpoch ? { leaseEpoch, leaseHeldSinceMs: () => heldSince } : {}),
      ...(handoverCaughtUp ? { handoverCaughtUp } : {}),
      githubReader: async (_r, _n, deadlineMs): Promise<LiveRead> => { reads.push(deadlineMs); return { ok: true, pr: { title: 'T', body: OLD, state: 'open' } }; },
      ...extra,
    });
  };
  const approve = async () => {
    const effect = deriveEffect(TOOL, input)!;
    const w = await rt.store.write('pr-description-approval', { approvalId: 'ap1', actionIdentity: effect.actionIdentity, consumptionId: 'ap1',
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(), oldBodySha: bodySha(OLD), newBodySha: bodySha(NEW) }, 'tj:pr-description-approval:ap1');
    expect(w.ok).toBe(true);
  };
  let heldSince: number | null = 0;
  beforeEach(() => { epochs = []; reads = []; heldSince = 0; });

  it('round 11 fallback (no evidence source): within baselineHandoverMs of holding the epoch the request is kept as handover-pending, then dispatched', async () => {
    heldSince = Date.now() - 30_000;
    build(() => 3);
    await approve();
    const kept = await rt.admit(TOOL, input);
    // Kept, not refused as holder-unreachable: the approval stays unused and the server re-invokes the caller later.
    expect(kept.decision).toEqual({ verdict: 'ask', why: 'handover-pending' });
    expect(kept.ask).toMatchObject({ status: 'handover-pending' });
    expect(rt.store.waitingRequests().some((w) => (w as { reason?: string }).reason === 'handover-pending')).toBe(true);
    expect(rt.store.resolution('ap1')).toBeNull();
    expect(rt.store.unusedDescriptionApproval(deriveEffect(TOOL, input)!.actionIdentity)?.approvalId).toBe('ap1');
    heldSince = Date.now() - 3 * 60_000;
    expect((await rt.admit(TOOL, input)).decision.verdict).toBe('proceed-once');
  });

  it('round 11 evidence: the predecessor\'s last trust-journal entry applied decides, never the clock; null falls back to the clock', async () => {
    let caught: boolean | null = false;
    heldSince = Date.now() - 60 * 60_000; // long past the clock: only the evidence can hold it
    build(() => 3, () => caught);
    await approve();
    expect((await rt.admit(TOOL, input)).decision).toEqual({ verdict: 'ask', why: 'handover-pending' });
    expect(rt.store.resolution('ap1')).toBeNull();
    caught = null; heldSince = Date.now() - 30_000; // null: no evidence source (trust records do not replicate), so the timer: inside it, still kept
    expect((await rt.admit(TOOL, input)).decision).toEqual({ verdict: 'ask', why: 'handover-pending' });
    caught = true; heldSince = Date.now(); // just took over, but the evidence shows every record applied
    expect((await rt.admit(TOOL, input)).decision.verdict).toBe('proceed-once');
  });

  // Round 14, independent review: the handover's escalation, a second takeover, and losing the lease while a request is kept.
  const UNREACHABLE_MS = PR_DESCRIPTION_TUNING_DEFAULTS.handoverUnreachableSyncIntervals * PR_DESCRIPTION_TUNING_DEFAULTS.handoverSyncIntervalMs;
  const keptHandover = () => rt.store.waitingRequests().filter((w) => (w as { reason?: string }).reason === 'handover-pending');

  it('round 14: an open kept request is never pruned from the scan; a closed one whose approval was used is', async () => {
    const store = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'prune.jsonl')));
    const base = { toolName: TOOL, repository: REPO, prNumber: 12, oldBodySha: bodySha(OLD) };
    expect((await store.write('pr-description-waiting', { ...base, waitId: 'w1', state: 'waiting', body: NEW }, 'tj:pr-description-waiting:w1')).ok).toBe(true);
    expect(store.pruneKeptRequest('w1')).toBe(false);
    expect(store.keptRequestRecords().map((w) => w.waitId)).toEqual(['w1']);
    await store.write('pr-description-waiting', { ...base, waitId: 'w1', state: 'proposed', outcome: 'sent' }, 'tj:pr-description-waiting:w1:closed');
    const id = deriveEffect(TOOL, input)!.actionIdentity;
    expect(store.descriptionApprovalUsedSince(id, new Date(0).toISOString())).toBe(false);
    await store.write('pr-description-approval', { approvalId: 'apx', actionIdentity: id, consumptionId: 'apx', expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      oldBodySha: bodySha(OLD), newBodySha: bodySha(NEW) }, 'tj:pr-description-approval:apx');
    await store.write('pr-description-resolution', { approvalId: 'apx', outcome: 'void' }, 'tj:pr-description-resolution:apx');
    expect(store.descriptionApprovalUsedSince(id, new Date(0).toISOString())).toBe(true);
    expect(store.descriptionApprovalUsedSince(id, new Date(Date.now() + 60_000).toISOString())).toBe(false); // used before that closure: not this one
    expect(store.pruneKeptRequest('w1')).toBe(true);
    expect(store.keptRequestRecords()).toEqual([]);
  });

  it('round 14: a predecessor that is never heard again: the kept request is raised to the Chief once, never dispatched', async () => {
    heldSince = Date.now() - UNREACHABLE_MS - 60_000; // took over past the bound, and nothing heard since
    build(() => 3, () => false, { handoverLastHeardMs: () => null });
    await approve();
    expect((await rt.admit(TOOL, input, { raisedBy: 'sid:sess-asker' })).decision).toEqual({ verdict: 'ask', why: 'handover-pending' });
    expect(keptHandover()).toHaveLength(1);
    const first = await rt.drainWaiting(Date.now());
    expect(first.gaveUp).toEqual([expect.objectContaining({ repository: REPO, prNumber: 12, outcome: 'handover-unreachable' })]);
    expect(first.asks).toEqual([]);
    // Not dispatched: no resolution, the approval unused, the request still kept and nothing re-invoked.
    expect(rt.store.resolution('ap1')).toBeNull();
    expect(rt.store.unusedDescriptionApproval(deriveEffect(TOOL, input)!.actionIdentity)?.approvalId).toBe('ap1');
    expect(keptHandover()).toHaveLength(1);
    expect((await rt.reinvokeApproved(Date.now() + 3 * 60_000)).reinvoked).toEqual([]);
    // Raised once: a later pass past the retry cap does not raise it again.
    expect((await rt.drainWaiting(Date.now() + PR_DESCRIPTION_TUNING_DEFAULTS.waitingRetryCapMs + 1)).gaveUp).toEqual([]);
  });

  it('round 14: the bound counts from the last exchange: a predecessor heard recently is not raised, even long after the takeover', async () => {
    heldSince = Date.now() - UNREACHABLE_MS - 60_000;
    build(() => 3, () => false, { handoverLastHeardMs: () => Date.now() - 60_000 });
    await approve();
    await rt.admit(TOOL, input, { raisedBy: 'sid:sess-asker' });
    expect((await rt.drainWaiting(Date.now())).gaveUp).toEqual([]);
    expect(rt.store.resolution('ap1')).toBeNull();
  });

  it('round 14: inside the bound nothing is raised; the evidence arriving releases the kept request to the re-invocation', async () => {
    let caught = false;
    const sent: string[] = [];
    heldSince = Date.now() - 60_000; // well inside the bound
    build(() => 3, () => caught, { handoverLastHeardMs: () => null, reinvoke: async (s: string) => { sent.push(s); return true; } });
    await approve();
    await rt.admit(TOOL, input, { raisedBy: 'sid:sess-asker' });
    expect((await rt.drainWaiting(Date.now())).gaveUp).toEqual([]);
    expect((await rt.reinvokeApproved(Date.now() + 3 * 60_000)).reinvoked).toEqual([]);
    caught = true;
    expect((await rt.reinvokeApproved(Date.now() + 3 * 60_000)).reinvoked).toEqual(['ap1']);
    expect(sent).toEqual(['sid:sess-asker']);
  });

  it('round 14: a second takeover before the re-invocation waits for the new predecessor\'s evidence again', async () => {
    let epoch = 3;
    const caughtFor = new Map<number, boolean>([[3, false]]);
    const sinceFor = new Map<number, number>([[3, Date.now() - 60_000]]);
    const sent: string[] = [];
    build(() => epoch, () => caughtFor.get(epoch) ?? false, {
      leaseHeldSinceMs: (e: number) => sinceFor.get(e) ?? null,
      handoverLastHeardMs: () => Date.now(),
      reinvoke: async (s: string) => { sent.push(s); return true; },
    });
    await approve();
    expect((await rt.admit(TOOL, input, { raisedBy: 'sid:sess-asker' })).decision).toEqual({ verdict: 'ask', why: 'handover-pending' });
    // The lease moves again (epoch 4) before the first handover completes; the epoch-3 evidence no longer counts.
    caughtFor.set(3, true);
    epoch = 4; sinceFor.set(4, Date.now()); caughtFor.set(4, false);
    expect((await rt.reinvokeApproved(Date.now() + 3 * 60_000)).reinvoked).toEqual([]);
    expect((await rt.admit(TOOL, input, { raisedBy: 'sid:sess-asker' })).decision).toEqual({ verdict: 'ask', why: 'handover-pending' });
    expect(rt.store.resolution('ap1')).toBeNull();
    // Once epoch 4's predecessor is applied, the re-invocation runs and the caller's call dispatches under epoch 4.
    caughtFor.set(4, true);
    expect((await rt.reinvokeApproved(Date.now() + 3 * 60_000)).reinvoked).toEqual(['ap1']);
    expect((await rt.admit(TOOL, input)).decision.verdict).toBe('proceed-once');
    expect(rt.store.resolution('ap1')).toMatchObject({ outcome: 'dispatch', leaseEpoch: 4 });
  });

  it('round 14: losing the lease while a request is kept: nothing is drained, raised, re-invoked or dispatched; regained, it waits again', async () => {
    let holds = true; let epoch = 3; let caught = false;
    const sinceFor = new Map<number, number>([[3, Date.now() - UNREACHABLE_MS - 60_000]]);
    const sent: string[] = [];
    build(() => epoch, () => caught, {
      holdsLease: () => holds, leaseHeldSinceMs: (e: number) => sinceFor.get(e) ?? null, handoverLastHeardMs: () => null,
      reinvoke: async (s: string) => { sent.push(s); return true; },
    });
    await approve();
    await rt.admit(TOOL, input, { raisedBy: 'sid:sess-asker' });
    holds = false; caught = true;
    expect(await rt.drainWaiting(Date.now())).toEqual({ asks: [], gaveUp: [] });
    expect(await rt.reinvokeApproved(Date.now() + 3 * 60_000)).toEqual({ reinvoked: [], unreached: [] });
    expect(sent).toEqual([]);
    expect(rt.store.resolution('ap1')).toBeNull();
    expect(keptHandover()).toHaveLength(1); // still kept, for whichever machine holds the lease
    // Regained under a new epoch: a fresh handover, so nothing is re-invoked until its evidence arrives.
    holds = true; epoch = 5; sinceFor.set(5, Date.now()); caught = false;
    expect((await rt.reinvokeApproved(Date.now() + 3 * 60_000)).reinvoked).toEqual([]);
    caught = true;
    expect((await rt.reinvokeApproved(Date.now() + 3 * 60_000)).reinvoked).toEqual(['ap1']);
    expect(sent).toEqual(['sid:sess-asker']);
  });

  it('dispatches under the epoch read at the re-check, with a claim under the same epoch', async () => {
    build(() => 3);
    await approve();
    const r = await rt.admit(TOOL, input);
    expect(r.decision.verdict).toBe('proceed-once');
    expect(rt.store.resolution('ap1')).toMatchObject({ outcome: 'dispatch', leaseEpoch: 3 });
    expect(rt.store.baselineHold(REPO, 12, bodySha(OLD), null).holders).toEqual(['ap1']);
  });

  it('an epoch that moves between the re-check and the write dispatches nothing', async () => {
    let n = 0;
    build(() => { n++; epochs.push(n === 1 ? 3 : 4); return n === 1 ? 3 : 4; });
    await approve();
    const r = await rt.admit(TOOL, input);
    expect(r.decision.verdict).toBe('ask');
    expect(rt.store.resolution('ap1')).toBeNull();
    expect(rt.store.unusedDescriptionApproval(deriveEffect(TOOL, input)!.actionIdentity)?.approvalId).toBe('ap1');
  });

  it('an unknown epoch at the re-check answers holder-unreachable and writes nothing', async () => {
    build(() => null);
    await approve();
    const r = await rt.admit(TOOL, input);
    expect(r.decision).toEqual({ verdict: 'ask', why: 'holder-unreachable' });
    expect(rt.store.resolution('ap1')).toBeNull();
  });

  it('reads with the deadline minus elapsed minus the reserve; a spent deadline reads nothing and asks nothing new', async () => {
    build();
    await approve();
    await rt.admit(TOOL, input, { deadlineMs: 6000, startedAt: Date.now() });
    expect(reads).toHaveLength(1);
    expect(reads[0]).toBeLessThanOrEqual(6000 - DELIVERY_RESERVE_START_MS);
    expect(reads[0]).toBeGreaterThan(6000 - DELIVERY_RESERVE_START_MS - 1000);
    const before = rt.store.openRequests().length;
    build(); // fresh runtime, same records
    const r = await rt.admit(TOOL, { ...input, body: `${NEW}\nmore` }, { deadlineMs: 6000, startedAt: Date.now() - 3500 });
    expect(reads).toHaveLength(1);
    expect(r.ask).toMatchObject({ status: 'baseline-unreadable' });
    expect(rt.store.openRequests().length).toBe(before);
  });
});
