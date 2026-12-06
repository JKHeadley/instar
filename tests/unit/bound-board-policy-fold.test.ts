/**
 * Bound board-policy approval: the pure fold rule (docs/specs/bound-board-policy-approval.md rows 4-7, 9).
 * Both sides of every boundary: a shown card with its shown content starts; a changed, unshown, paused,
 * outward or fixed-id card does not; the record is in force only as the newest policy record directly
 * after its strict base, and never once voided; a split-lease double consumption leaves neither in force.
 */
import { describe, it, expect } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import {
  workCardRecordStoreSchema, buildRecord, toFoldRecords, foldCard, partitionRecords, boundPolicyAt, cohortDigestOf,
  BOUND_KEY_PREFIX, type UnionEntry, type By,
} from '../../src/core/WorkCardStore.js';

const A = 'wc_0123456789abcdef';
const B = 'wc_fedcba9876543210';
const T0 = Date.parse('2026-12-03T08:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
const ctx = () => ({ countDroppedField: () => {}, countJailReject: () => {} }) as never;
const AGENT: By = { kind: 'agent' };
const OWNER: By = { kind: 'person', personKey: 'justin', proof: 'presence', isOwner: true } as By;

let tick = 0;
function rec(type: Parameters<typeof buildRecord>[0], fields: Record<string, unknown>, opts: { node?: string; cardId?: string | null; key?: string; at?: number } = {}): UnionEntry {
  tick++;
  const at = opts.at ?? T0 + tick * 1000;
  const h: HlcTimestamp = { physical: at, logical: 0, node: opts.node ?? 'm_a' };
  const cardId = opts.cardId === undefined ? A : opts.cardId;
  const data = buildRecord(type, cardId, { at: iso(at), ...fields }, opts.key)(h, h.node);
  if (!data) throw new Error('builder null');
  const v = workCardRecordStoreSchema.validate(data, ctx());
  if (!v) throw new Error(`schema rejected ${type}: ${JSON.stringify(data)}`);
  return { data: { ...v, recordKey: data.recordKey, hlc: data.hlc, op: 'put', origin: data.origin }, origin: h.node };
}

const card = (id: string, extra: Record<string, unknown> = {}) => rec('created', {
  title: 'Tidy the release notes', need: 'Rewrite the notes in plain words', doneWhen: [{ id: 'd1', text: 'Notes rewritten' }],
  carrier: 'agent', outward: false, by: AGENT, ...extra,
}, { cardId: id });

const strict = (key = 'wb-policy:strict-1') => rec('policy', { policy: 'every-agent-card', by: OWNER }, { cardId: null, key });

function bound(consumptionId: string, base: string, cohort: string[], pausedIds: string[] = [], node = 'm_a') {
  return rec('policy', {
    policy: 'every-agent-card', by: OWNER,
    bound: { requestId: 'tr-1', consumptionId, basePolicyRecordId: base, cohortDigest: cohortDigestOf(cohort), cohort, pausedIds },
  }, { cardId: null, key: `${BOUND_KEY_PREFIX}${consumptionId}`, node });
}

function view(entries: UnionEntry[], id = A) {
  const all = toFoldRecords(entries);
  const { byCard, policies } = partitionRecords(all);
  return { f: foldCard(id, byCard.get(id) ?? [], policies), policies };
}
const hashOf = (entries: UnionEntry[], id = A) => view(entries, id).f.materialHash;

describe('schema', () => {
  it('keeps a bound record strict-valued and refuses one written as outward-only', () => {
    const c = card(A);
    const h = hashOf([c]);
    expect(() => bound('c:1', 'wb-policy:strict-1', [`${A}:${h}`])).not.toThrow();
    const data = buildRecord('policy', null, { at: iso(T0), policy: 'outward-only', by: OWNER,
      bound: { requestId: 'tr-1', consumptionId: 'c:1', basePolicyRecordId: 'none', cohortDigest: cohortDigestOf([]), cohort: [], pausedIds: [] } }, `${BOUND_KEY_PREFIX}c:1`)({ physical: T0, logical: 0, node: 'm_a' }, 'm_a');
    expect(workCardRecordStoreSchema.validate(data!, ctx())).toBeNull();
  });
  it('refuses a malformed cohort entry and a caller-chosen marker that is not a bound key', () => {
    expect(() => bound('c:1', 'none', ['wc_0123456789abcdef:nothex'])).toThrow();
    expect(() => card(B, { seenPolicy: 'not-a-bound-key' })).toThrow();
  });
});

describe('fold rule', () => {
  it('starts a shown card with its shown content, and nothing else', () => {
    const a = card(A); const b = card(B);
    const base = strict();
    const h = hashOf([a]);
    const entries = [a, b, base, bound('c:1', base.data.recordKey as string, [`${A}:${h}`])];
    expect(view(entries, A).f.approvalRequired).toBe(false);
    expect(view(entries, A).f.approvedBy?.source).toBe('bound-policy');
    expect(view(entries, B).f.approvalRequired).toBe(true);
  });
  it('asks again once the card changes, and releases again if changed back to exactly what was shown', () => {
    const a = card(A); const base = strict();
    const h = hashOf([a]);
    const b1 = bound('c:1', base.data.recordKey as string, [`${A}:${h}`]);
    const edit = rec('edited', { title: 'Something else entirely', by: AGENT });
    expect(view([a, base, b1, edit]).f.approvalRequired).toBe(true);
    const back = rec('edited', { title: 'Tidy the release notes', by: AGENT });
    expect(view([a, base, b1, edit, back]).f.approvalRequired).toBe(false);
  });
  it('never releases an outward card or a paused id, even when listed', () => {
    const a = card(A, { outward: true }); const base = strict();
    const h = hashOf([a]);
    expect(view([a, base, bound('c:1', base.data.recordKey as string, [`${A}:${h}`])]).f.approvalRequired).toBe(true);
    const p = card(A); const h2 = hashOf([p]);
    expect(view([p, base, bound('c:2', base.data.recordKey as string, [`${A}:${h2}`], [A])]).f.approvalRequired).toBe(true);
  });
  it('releases a later card only through the server marker naming this approval', () => {
    const base = strict();
    const b1 = bound('c:1', base.data.recordKey as string, []);
    const marked = card(B, { seenPolicy: `${BOUND_KEY_PREFIX}c:1` });
    expect(view([base, b1, marked], B).f.approvalRequired).toBe(false);
    const otherMarker = card(B, { seenPolicy: `${BOUND_KEY_PREFIX}c:9` });
    expect(view([base, b1, otherMarker], B).f.approvalRequired).toBe(true);
    const unmarked = card(B);
    expect(view([base, b1, unmarked], B).f.approvalRequired).toBe(true);
  });
});

describe('in force', () => {
  it('is in force only directly after its strict base', () => {
    const base = strict();
    expect(boundPolicyAt(toFoldRecords([base, bound('c:1', base.data.recordKey as string, [])]))).not.toBeNull();
    expect(boundPolicyAt(toFoldRecords([base, bound('c:1', 'wb-policy:someone-else', [])]))).toBeNull();
    expect(boundPolicyAt(toFoldRecords([bound('c:1', 'none', [])]))).not.toBeNull();
  });
  it('a later strict record (the PIN brake) takes it out of force', () => {
    const base = strict();
    const b1 = bound('c:1', base.data.recordKey as string, []);
    expect(boundPolicyAt(toFoldRecords([base, b1, strict('wb-policy:strict-2')]))).toBeNull();
  });
  it('a void for its consumption keeps it out of force whatever the timestamps', () => {
    const base = strict();
    const v = rec('policy', { policy: 'every-agent-card', voids: 'c:1', by: OWNER }, { cardId: null, key: 'wb-policy:void:c:1', at: T0 - 60_000 });
    const b1 = bound('c:1', base.data.recordKey as string, []);
    expect(boundPolicyAt(toFoldRecords([base, b1, v]).sort((x, y) => x.hlc.physical - y.hlc.physical))).toBeNull();
  });
  it('a late void of an older consumption leaves a newer approval in force (a void is not a setting)', () => {
    const base = strict();
    const b2 = bound('c:2', base.data.recordKey as string, []);
    const lateVoid = rec('policy', { policy: 'every-agent-card', voids: 'c:1', by: OWNER }, { cardId: null, key: 'wb-policy:void:c:1' });
    expect(boundPolicyAt(toFoldRecords([base, b2, lateVoid]))?.consumptionId).toBe('c:2');
  });
  it('a voided approval reads as a strict base for the next one', () => {
    const base = strict();
    const b1 = bound('c:1', base.data.recordKey as string, []);
    const v = rec('policy', { policy: 'every-agent-card', voids: 'c:1', by: OWNER }, { cardId: null, key: 'wb-policy:void:c:1' });
    const b3 = bound('c:3', b1.data.recordKey as string, []);
    expect(boundPolicyAt(toFoldRecords([base, b1, v, b3]))?.consumptionId).toBe('c:3');
    const b4 = bound('c:4', b1.data.recordKey as string, []);
    expect(boundPolicyAt(toFoldRecords([base, b1, b4]))).toBeNull();
  });
  it('two consumptions on a split lease leave neither in force once both are seen', () => {
    const base = strict();
    const b1 = bound('c:1', base.data.recordKey as string, [], [], 'm_a');
    const b2 = bound('c:2', base.data.recordKey as string, [], [], 'm_b');
    const recs = toFoldRecords([base, b1, b2]);
    const { policies } = partitionRecords(recs);
    expect(boundPolicyAt(policies)).toBeNull();
  });
});
