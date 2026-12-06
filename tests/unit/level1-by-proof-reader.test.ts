/**
 * docs/specs/level1-everyday-answers.md, reader release (Multi-machine posture rule 1, §3 "Record"):
 * the work-card `By` parser reads `proof: 'device'` and `proof: 'telegram'` a release before anything writes them,
 * still rejects any other proof, and shows them sensibly. Nothing grants more on them: the checks that need Face ID
 * ask for `presence` by name.
 */
import { describe, it, expect } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import {
  workCardRecordStoreSchema, buildRecord, toFoldRecords, partitionRecords, foldCard, BY_PROOFS,
  type UnionEntry, type By,
} from '../../src/core/WorkCardStore.js';
import { byJson } from '../../src/core/workBoardViews.js';
import { byWords } from '../../dashboard/console/work-model.js';

const ID = 'wc_0123456789abcdef';
const T0 = Date.parse('2026-12-03T20:00:00Z');
const ctx = () => ({ countDroppedField: () => {}, countJailReject: () => {} }) as never;
const AGENT: By = { kind: 'agent' };
const baseCard = { title: 'Pick a venue', need: 'Choose one of three venues', doneWhen: [{ id: 'd1', text: 'Venue booked' }], carrier: 'agent', outward: false };

let tick = 0;
function data(type: Parameters<typeof buildRecord>[0], fields: Record<string, unknown>): Record<string, unknown> {
  tick++;
  const at = T0 + tick * 1000;
  const h: HlcTimestamp = { physical: at, logical: 0, node: 'm_a' };
  const d = buildRecord(type, ID, { at: new Date(at).toISOString(), ...fields })(h, h.node);
  if (!d) throw new Error('builder null');
  return d;
}
function entry(d: Record<string, unknown>): UnionEntry {
  const v = workCardRecordStoreSchema.validate(d, ctx());
  if (!v) throw new Error(`schema rejected ${JSON.stringify(d)}`);
  return { data: { ...v, recordKey: d.recordKey, hlc: d.hlc, op: 'put', origin: d.origin }, origin: 'm_a' };
}
function fold(entries: UnionEntry[]) {
  const { byCard, policies } = partitionRecords(toFoldRecords(entries));
  return foldCard(ID, byCard.get(ID) ?? [], policies);
}
const person = (proof: string) => ({ kind: 'person', personKey: 'justin', proof, isOwner: true });

describe('By.proof parser (reader release)', () => {
  it('lists exactly the four proofs', () => {
    expect([...BY_PROOFS].sort()).toEqual(['device', 'pin', 'presence', 'telegram']);
  });

  for (const proof of ['pin', 'presence', 'device', 'telegram']) {
    it(`a tap record with proof '${proof}' validates and keeps its proof`, () => {
      const v = workCardRecordStoreSchema.validate(data('tap', { by: person(proof), action: 'hold' }), ctx());
      expect(v).not.toBeNull();
      expect((v as { by: { proof: string } }).by.proof).toBe(proof);
    });
  }

  for (const proof of ['sms', 'message', 'Device', '', 42, null]) {
    it(`a tap record with proof ${JSON.stringify(proof)} is still rejected`, () => {
      expect(workCardRecordStoreSchema.validate(data('tap', { by: person(proof as string), action: 'hold' }), ctx())).toBeNull();
    });
  }

  it('a person by with no proof is rejected', () => {
    expect(workCardRecordStoreSchema.validate(data('tap', { by: { kind: 'person', personKey: 'justin' }, action: 'hold' }), ctx())).toBeNull();
  });

  it('a folded device tap and a folded telegram hold are read into the card', () => {
    const c = entry(data('created', { by: AGENT, ...baseCard }));
    const f0 = fold([c]);
    const approve = entry(data('tap', { by: person('device'), action: 'approve', materialHash: f0.materialHash }));
    const f1 = fold([c, approve]);
    expect(f1.taps.at(-1)?.by).toEqual(person('device'));
    // Approval validity does not read proof (spec §3 "Record"): the reader folds it like any tap.
    expect(f1.approvalValid).toBe(true);
    expect(f1.approvedBy?.by).toEqual(person('device'));
    const hold = entry(data('tap', { by: person('telegram'), action: 'hold' }));
    expect(fold([c, approve, hold]).taps.at(-1)?.by).toEqual(person('telegram'));
  });
});

describe('approval-source label', () => {
  const name = () => 'Justin';
  it('device reads "your phone (one tap)"; telegram reads "a Telegram button"', () => {
    expect(byJson(person('device'), name)).toMatchObject({ proof: 'your phone (one tap)' });
    expect(byJson(person('telegram'), name)).toMatchObject({ proof: 'a Telegram button' });
  });
  it('the existing labels are unchanged', () => {
    expect(byJson(person('presence'), name)).toMatchObject({ proof: 'phone' });
    expect(byJson(person('message'), name)).toMatchObject({ proof: 'their own request' });
    expect(byJson(person('pin'), name)).toMatchObject({ proof: 'console PIN' });
    expect(byJson({ kind: 'person', personKey: 'justin', proof: 'toString' }, name)).toMatchObject({ proof: 'console PIN' });
  });
  it('the console words name the new proofs', () => {
    expect(byWords({ kind: 'person', name: 'Justin', proof: 'your phone (one tap)' })).toBe('Justin, proved by their phone (one tap)');
    expect(byWords({ kind: 'person', name: 'Justin', proof: 'a Telegram button' })).toBe('Justin, proved by a Telegram button');
  });
});
