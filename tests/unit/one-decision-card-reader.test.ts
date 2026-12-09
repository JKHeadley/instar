/**
 * One Decision Card, release A, "the reader" (shared card contract §1.1, §1.3, §1.4, §2, §9).
 *
 * A `waiting-on` record may carry a `decision` (the bound act of a decision card). This release reads it and writes
 * nothing. Covered here, both sides of each boundary:
 *   - the record validator keeps a valid `decision` whole and rejects the record for an invalid one;
 *   - the material hash includes `decision` only when present, so a card without one keeps its exact old hash;
 *   - `tap()` refuses an answer that is not exactly one of the options, and any answer after `expiresAt`;
 *   - a body field named `decision` on the agent's waiting-on write is ignored (nothing writes the field yet).
 */
import { describe, it, expect } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { WorkBoardService, resolveWorkBoardSettings, type WorkPrincipal } from '../../src/core/WorkBoardService.js';
import {
  workCardRecordStoreSchema, buildRecord, toFoldRecords, partitionRecords, foldCard, materialHashOf, canonicalJson, sha256Hex,
  type UnionEntry, type By, type CardDecision,
} from '../../src/core/WorkCardStore.js';

const ID = 'wc_0123456789abcdef';
const T0 = Date.parse('2026-12-08T20:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
const ctx = () => ({ countDroppedField: () => {}, countJailReject: () => {} }) as never;
const AGENT_BY: By = { kind: 'agent' };
const OWNER_BY: By = { kind: 'person', personKey: 'justin', proof: 'presence' };
const OPTIONS = ['Keep holding', 'Let the Chief of Staff close'];

function decision(over: Partial<CardDecision> = {}): CardDecision {
  return { kind: 'purpose-close-policy', action: { target: 'purpose-review', params: { policy: 'close' }, version: 1 }, level: 1, expiresAt: iso(T0 + 7 * 86_400_000), ...over };
}

let tick = 0;
function raw(type: Parameters<typeof buildRecord>[0], fields: Record<string, unknown>, at?: number): Record<string, unknown> {
  tick++;
  const t = at ?? T0 + tick * 1000;
  const h: HlcTimestamp = { physical: t, logical: 0, node: 'm_a' };
  return buildRecord(type, ID, { at: iso(t), ...fields })(h, 'm_a')!;
}
function rec(type: Parameters<typeof buildRecord>[0], fields: Record<string, unknown>): UnionEntry {
  const data = raw(type, fields);
  const v = workCardRecordStoreSchema.validate(data, ctx());
  if (!v) throw new Error(`schema rejected ${type}: ${JSON.stringify(data)}`);
  return { data: { ...v, recordKey: data.recordKey, hlc: data.hlc, op: 'put', origin: 'm_a' }, origin: 'm_a' };
}
function fold(entries: UnionEntry[]) {
  const { byCard, policies } = partitionRecords(toFoldRecords(entries));
  return foldCard(ID, byCard.get(ID) ?? [], policies);
}

const baseCard = { title: 'Close policy', need: 'Choose how held projects close', doneWhen: [{ id: 'd1', text: 'Policy recorded' }], carrier: 'agent', outward: false };
const question = { text: 'How should held projects close?', options: OPTIONS };
const waiting = (d?: unknown) => ({ by: AGENT_BY, principal: { personKey: 'justin' }, question, writer: { via: 'bearer' }, ...(d !== undefined ? { decision: d } : {}) });

describe('the record validator reads `decision` on a waiting-on record', () => {
  it('keeps a valid decision whole, dropping nothing', () => {
    const v = workCardRecordStoreSchema.validate(raw('waiting-on', waiting(decision())), ctx());
    expect(v).not.toBeNull();
    expect(v!.decision).toEqual(decision());
  });
  it('a record without decision validates exactly as before', () => {
    const v = workCardRecordStoreSchema.validate(raw('waiting-on', waiting()), ctx());
    expect(v).not.toBeNull();
    expect(v!.decision).toBeUndefined();
  });
  it('rejects the record for an invalid decision, the same way as other invalid fields', () => {
    const bad: unknown[] = [
      'yes',
      [],
      { ...decision(), extra: 1 },
      decision({ level: 4 as never }),
      decision({ kind: 'Bad Kind' }),
      decision({ expiresAt: 'tomorrow' }),
      decision({ action: { target: '', params: {}, version: 1 } }),
      decision({ action: { target: 'x', params: [] as never, version: 1 } }),
      decision({ action: { target: 'x', params: {}, version: 0 } }),
      decision({ action: { target: 'x', params: { big: 'x'.repeat(16_001) }, version: 1 } }),
      { ...decision(), action: { target: 'x', params: {}, version: 1, more: true } },
    ];
    for (const d of bad) expect(workCardRecordStoreSchema.validate(raw('waiting-on', waiting(d)), ctx()), JSON.stringify(d).slice(0, 80)).toBeNull();
  });
  it('rejects a decision with no question beside it', () => {
    expect(workCardRecordStoreSchema.validate(raw('waiting-on', { by: AGENT_BY, principal: 'agent', decision: decision() }), ctx())).toBeNull();
  });
});

describe('the material hash covers `decision` only when present', () => {
  it('a card without decision keeps its old hash (the pre-change formula)', () => {
    const f = fold([rec('created', { by: AGENT_BY, ...baseCard }), rec('waiting-on', waiting())]);
    const old = sha256Hex(canonicalJson({ title: f.title, need: f.need, doneWhen: f.doneWhen, carrier: f.carrier, outward: f.outward, links: f.links }));
    expect(f.decision).toBeUndefined();
    expect(f.materialHash).toBe(old);
  });
  it('a card with decision hashes differently, and a changed expiry or act changes the hash again', () => {
    const created = rec('created', { by: AGENT_BY, ...baseCard });
    const plain = fold([created, rec('waiting-on', waiting())]);
    const withD = fold([created, rec('waiting-on', waiting(decision()))]);
    expect(withD.openQuestion?.decision).toEqual(decision());
    expect(withD.materialHash).not.toBe(plain.materialHash);
    expect(withD.materialHash).toBe(materialHashOf({ ...withD, decision: decision() }));
    const later = fold([created, rec('waiting-on', waiting(decision({ expiresAt: iso(T0 + 8 * 86_400_000) })))]);
    expect(later.materialHash).not.toBe(withD.materialHash);
    const otherAct = fold([created, rec('waiting-on', waiting(decision({ action: { target: 'purpose-review', params: { policy: 'hold' }, version: 1 } })))]);
    expect(otherAct.materialHash).not.toBe(withD.materialHash);
  });
  it('answering the decision question does not move the hash', () => {
    const created = rec('created', { by: AGENT_BY, ...baseCard });
    const q = rec('waiting-on', waiting(decision()));
    const before = fold([created, q]);
    const after = fold([created, q, rec('tap', { by: OWNER_BY, action: 'answer', questionId: q.data.recordKey, answer: OPTIONS[0] })]);
    expect(after.openQuestion).toBeNull();
    expect(after.materialHash).toBe(before.materialHash);
  });
});

// ── the service's tap ──────────────────────────────────────────────────────

const OWNER: WorkPrincipal = { kind: 'person', personKey: 'justin', proof: 'presence', isOwner: true };
const AGENT: WorkPrincipal = { kind: 'agent' };

function makeService() {
  const journal: UnionEntry[] = [];
  let clock = T0; let logical = 0;
  const settings = resolveWorkBoardSettings({});
  const svc = new WorkBoardService({
    machineId: 'm_a',
    emit: (_key, build) => {
      const hlc: HlcTimestamp = { physical: clock, logical: logical++, node: 'm_a' };
      const data = build(hlc, 'm_a');
      if (!data) return { outcome: 'skipped' };
      if (!workCardRecordStoreSchema.validate(data, ctx())) return { outcome: 'dropped:invalid' };
      journal.push({ data, origin: 'm_a' });
      return { outcome: 'emitted', seq: journal.length, hlc };
    },
    loadUnion: () => journal, now: () => clock, settings: () => settings, ownerPersonKey: () => 'justin',
    detectCredential: () => null,
    dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: '' }),
    displayName: (k) => k,
  });
  /** No route or service writes `decision` in this release, so a test writes the record into the store directly. */
  const askDecision = (cardId: string, d: CardDecision) => {
    clock += 1000;
    const data = buildRecord('waiting-on', cardId, { by: AGENT_BY, at: iso(clock), principal: { personKey: 'justin' }, question, writer: { via: 'bearer' }, decision: d })({ physical: clock, logical: logical++, node: 'm_a' }, 'm_a')!;
    svc.apply([{ data, origin: 'm_a' }]);
    clock += 1000;
    return String(data.recordKey);
  };
  return { svc, askDecision, advance: (ms: number) => { clock += ms; }, now: () => clock };
}

describe('tap() on a decision card', () => {
  const card = { title: 'Close policy', need: 'Choose', doneWhen: [{ id: 'd1', text: 'Recorded' }], outward: false };

  it('refuses an answer that is not exactly one of the options, and records one that is', () => {
    const t = makeService();
    const c = t.svc.createCard(AGENT, card); if (!c.ok) throw new Error('create');
    const qid = t.askDecision(c.cardId, decision({ expiresAt: iso(t.now() + 86_400_000) }));
    expect(t.svc.view(c.cardId)!.card.openQuestion?.decision).toBeDefined();
    expect(t.svc.tap(OWNER, c.cardId, { action: 'answer', questionId: qid, answer: 'yes' })).toMatchObject({ ok: false, status: 400, error: 'not-an-option' });
    expect(t.svc.tap(OWNER, c.cardId, { action: 'answer', questionId: qid, answer: 'keep holding' })).toMatchObject({ ok: false, error: 'not-an-option' });
    expect(t.svc.tap(OWNER, c.cardId, { action: 'answer', questionId: qid, answer: `${OPTIONS[0]} ` })).toMatchObject({ ok: false, error: 'not-an-option' });
    expect(t.svc.tap(OWNER, c.cardId, { action: 'answer', questionId: qid, answer: OPTIONS[1] }).ok).toBe(true);
    const q = t.svc.view(c.cardId)!.card.questions.find((x) => x.id === qid)!;
    expect(q.state).toBe('answered');
    expect(q.answer).toBe(OPTIONS[1]);
  });

  it('refuses any answer after expiresAt with `expired`, and takes it just before', () => {
    const t = makeService();
    const c = t.svc.createCard(AGENT, card); if (!c.ok) throw new Error('create');
    const qid = t.askDecision(c.cardId, decision({ expiresAt: iso(t.now() + 60_000) }));
    t.advance(60_000);
    expect(t.svc.tap(OWNER, c.cardId, { action: 'answer', questionId: qid, answer: OPTIONS[0] })).toMatchObject({ ok: false, status: 409, error: 'expired' });
    const t2 = makeService();
    const c2 = t2.svc.createCard(AGENT, card); if (!c2.ok) throw new Error('create');
    const q2 = t2.askDecision(c2.cardId, decision({ expiresAt: iso(t2.now() + 60_000) }));
    t2.advance(50_000); // the ask itself moved the clock 2 seconds; 52 seconds in, before expiry
    expect(t2.svc.tap(OWNER, c2.cardId, { action: 'answer', questionId: q2, answer: OPTIONS[0] }).ok).toBe(true);
  });

  it('a question without decision still takes any non-empty answer (unchanged)', () => {
    const t = makeService();
    const c = t.svc.createCard(AGENT, card); if (!c.ok) throw new Error('create');
    const q = t.svc.setWaitingOn(AGENT, c.cardId, { principal: { personKey: 'justin' }, question }); if (!q.ok) throw new Error('q');
    t.advance(1000);
    expect(t.svc.tap(OWNER, c.cardId, { action: 'answer', questionId: q.questionId, answer: 'something else entirely' }).ok).toBe(true);
  });
});

describe('nothing writes `decision` in this release', () => {
  it('the agent\'s waiting-on write ignores a body field named decision, top-level or inside the question', () => {
    const t = makeService();
    const c = t.svc.createCard(AGENT, { title: 'x', need: 'y', doneWhen: [{ id: 'd', text: 'z' }], outward: false }); if (!c.ok) throw new Error('create');
    const before = t.svc.view(c.cardId)!.card.materialHash;
    const q = t.svc.setWaitingOn(AGENT, c.cardId, { principal: { personKey: 'justin' }, question: { ...question, decision: decision() }, decision: decision() } as never);
    expect(q.ok).toBe(true);
    const v = t.svc.view(c.cardId)!.card;
    expect(v.openQuestion?.decision).toBeUndefined();
    expect(v.decision).toBeUndefined();
    expect(v.materialHash).toBe(before);
  });
});
