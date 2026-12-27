/** The one dated maturation record: when it is counted, what it may say, and that unknown never passes. Invented projects. */
import { describe, it, expect } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { buildBindingPut, buildCheckEvent, buildIntent, buildLifecycleEvent, buildOutcome, chiefOfStaffRecordStoreSchema, deriveIntentKey, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import { measureGraduation } from '../../src/core/ChiefOfStaffGraduation.js';

const CK = 'telegram:12';
const T0 = Date.parse('2026-11-01T08:00:00Z');
const H = 3_600_000;
const DAY = 24 * H;
const iso = (t: number) => new Date(t).toISOString();

function store() {
  const entries: UnionEntry[] = [];
  let clock = 0;
  const put = (key: string, build: (hlc: HlcTimestamp, origin: string) => Record<string, unknown> | null) => {
    const hlc = { physical: ++clock, logical: 0, node: 'm_a' };
    const data = build(hlc, 'm_a');
    const v = data && chiefOfStaffRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} } as never);
    if (!v) throw new Error(`refused record ${key}`);
    entries.push({ data: { ...v, recordKey: data!.recordKey ?? key, hlc, op: 'put', origin: 'm_a' }, origin: 'm_a' });
    return hlc;
  };
  const bindingHlc = put(`binding:${CK}`, buildBindingPut({ conversationKey: CK, goal: 'Paint the shed', checkCadenceHours: 24, doneDefinition: [{ id: 'a', kind: 'judgment', text: 'It is blue' }], linked: {}, confirmedBy: 'owner', confirmedAt: iso(T0) }));
  let seq = 0;
  return {
    entries,
    check: (at: number, over: Record<string, unknown> = {}) => put(`check:${CK}:${at}`, buildCheckEvent({ conversationKey: CK, verdict: 'moving', evidenceHash: 'a'.repeat(64), evidenceIds: [], progressSeen: false, machine: 'm_a', at: iso(at), ...over } as never)),
    restart: (at: number, started = true) => {
      const key = deriveIntentKey(CK, 1, ++seq)!;
      put(key, buildIntent({ conversationKey: CK, action: 'restart-inject', leaseEpoch: 1, sequence: seq, claimedAt: iso(at), machine: 'm_a', holderSignature: 'sig' }));
      if (started) put(`outcome:${key}`, buildOutcome({ intentKey: key, transition: 'started', writer: 'ownership-machine', machine: 'm_a', at: iso(at) }));
    },
    life: (at: number, event: 'closed' | 'reopened', by: 'chief-of-staff' | 'owner-tap') => put(`lifecycle:${CK}:${at}`, buildLifecycleEvent(CK, event, bindingHlc, by, iso(at))),
  };
}

describe('the maturation record', () => {
  it('is counted from day 14, not before', () => {
    const s = store();
    expect(measureGraduation(s.entries, T0 + 14 * DAY - 1)).toBeNull();
    expect(measureGraduation(s.entries, T0 + 14 * DAY)?.metrics.days).toBe(14);
    expect(measureGraduation([], T0 + 99 * DAY)).toBeNull();
  });
  it('says incomplete when nothing happened, and names what nobody records', () => {
    const m = measureGraduation(store().entries, T0 + 15 * DAY)!;
    expect(m.decision).toBe('incomplete');
    expect(m.metrics).toMatchObject({ chiefRestarts: { attempts: 0 }, selfClosed: { closed: 0, reopened: 0 }, ownerRestarts: 'not-recorded', ownerFoundFaults: 'not-recorded' });
  });
  it('does not pass even when every restart was followed by progress', () => {
    const s = store();
    for (let i = 1; i <= 5; i++) { s.restart(T0 + i * 2 * DAY); s.check(T0 + i * 2 * DAY + 26 * H, { progressSeen: true }); }
    const m = measureGraduation(s.entries, T0 + 15 * DAY)!;
    expect(m.metrics.chiefRestarts).toMatchObject({ attempts: 5, started: 5, followedByProgress: 5 });
    expect(m.decision).toBe('incomplete');
  });
  it('fails when fewer than four of five restarts were followed by progress', () => {
    const s = store();
    for (let i = 1; i <= 5; i++) { s.restart(T0 + i * 2 * DAY); s.check(T0 + i * 2 * DAY + 20 * H, { progressSeen: i <= 3 }); }
    expect(measureGraduation(s.entries, T0 + 15 * DAY)).toMatchObject({ decision: 'fail', metrics: { chiefRestarts: { followedByProgress: 3, noProgress: 2 } } });
  });
  it('shows a missing receipt and a missing later check as numbers of their own; neither decides', () => {
    const s = store();
    s.restart(T0 + DAY, false); s.restart(T0 + 5 * DAY);
    expect(measureGraduation(s.entries, T0 + 15 * DAY)).toMatchObject({ decision: 'incomplete', metrics: { chiefRestarts: { attempts: 2, started: 1, withoutReceipt: 1, noLaterCheck: 1, noProgress: 0 } } });
  });
  it('fails when a project it closed by itself was opened again; an owner closing does not count', () => {
    const s = store();
    s.life(T0 + DAY, 'closed', 'owner-tap'); s.life(T0 + 2 * DAY, 'reopened', 'owner-tap');
    expect(measureGraduation(s.entries, T0 + 15 * DAY)).toMatchObject({ decision: 'incomplete', metrics: { selfClosed: { closed: 0, reopened: 0 } } });
    s.life(T0 + 3 * DAY, 'closed', 'chief-of-staff'); s.life(T0 + 4 * DAY, 'reopened', 'owner-tap');
    expect(measureGraduation(s.entries, T0 + 15 * DAY)).toMatchObject({ decision: 'fail', metrics: { selfClosed: { closed: 1, reopened: 1 } } });
  });
  it('counts repeated checks apart from fresh ones, beside the result', () => {
    const s = store();
    s.check(T0 + DAY, { verdict: 'unknown' }); s.check(T0 + 2 * DAY, { verdict: 'unknown', note: 'no new evidence' }); s.check(T0 + 3 * DAY);
    expect(measureGraduation(s.entries, T0 + 15 * DAY)).toMatchObject({ decision: 'incomplete', metrics: { ordinaryChecks: { fresh: 2, repeats: 1, cannotTell: 1, cannotTellRepeats: 1 } } });
  });
});
