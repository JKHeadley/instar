/**
 * Chief of Staff store (docs/specs/chief-of-staff-topic.md §1.2, §2.4, §2.7) — the pure
 * half: schema, builders, legal transitions and the folds that derive every mutable view
 * from immutable event records. Both sides of every decision boundary are covered, and the
 * convergence tests prove arrival order cannot change a derived view.
 */
import { describe, it, expect } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import {
  CHIEF_OF_STAFF_KIND_REGISTRATION, CHIEF_OF_STAFF_RECORD_KIND, CHIEF_OF_STAFF_STORE_KEY,
  chiefOfStaffRecordStoreSchema, LEGAL_TRANSITIONS, isLegalTransition,
  buildOwnerNeedsWithdrawal, buildTreePut, buildTreeTombstone, buildBindingPut, buildLifecycleEvent, buildCheckEvent, buildIntent, buildOutcome, buildRenewal, buildGraduation, buildLastTick,
  foldBindingState, foldIntentState, foldProjectCheckState, deriveLeaseExpiry, cachedKeyLookup, foldLastTicks, latestPerKey, deriveIntentKey, deriveOutcomeKey,
  findOwnerNeedsWithdrawal,
  buildOwnerNeedsCompletion,
  ownerNeedsCompletionRecordKey,
  confirmsOwnerNeedsDecision,
  buildLinkedProgressEvent, linkedProgressRecordKey, foldLinkedProgress, boundProgressEvidenceIds, LINKED_PROGRESS_WRITER, COS_LIFECYCLE_EVENTS, unknownLifecycleEvents,
  buildOwnerItemCheckEvent, buildMeasureEvent, buildOwnerPauseEvent, doneItemCheckRef, ownerGoOnTime,
  type UnionEntry,
} from '../../src/core/ChiefOfStaffStore.js';
import { JOURNAL_KINDS, DEFAULT_RETENTION } from '../../src/core/CoherenceJournal.js';

import { ownerNeedsAskKey } from '../../src/core/OwnerNeedsWithdrawal.js';

const hlc = (physical: number, logical = 0, node = 'm_a'): HlcTimestamp => ({ physical, logical, node });
const ctx = () => ({ countDroppedField: () => {}, countJailReject: () => {} });
const CK = 'telegram:141014';
const T0 = Date.parse('2026-11-09T00:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
const H = 3_600_000;
const SHA = 'a'.repeat(64);

function entry(build: (h: HlcTimestamp, o: string) => Record<string, unknown> | null, h: HlcTimestamp, origin = h.node): UnionEntry {
  const data = build(h, origin);
  if (!data) throw new Error('builder returned null');
  const validated = chiefOfStaffRecordStoreSchema.validate(data, ctx());
  if (!validated) throw new Error(`schema rejected: ${JSON.stringify(data)}`);
  return { data: { ...validated, recordKey: data.recordKey, hlc: data.hlc, op: data.op, origin: data.origin }, origin };
}

const bindingInput = {
  conversationKey: CK, goal: 'Ship the thing', checkCadenceHours: 24,
  doneDefinition: [{ id: 'pr', kind: 'deterministic' as const, text: 'PR merged' }, { id: 'ok', kind: 'judgment' as const, text: 'Owner happy' }],
  linked: { repos: ['JKHeadley/instar'], branches: ['echo/x'] }, confirmedBy: 'owner' as const, confirmedAt: iso(T0),
};

describe('ChiefOfStaffStore — registration + retention', () => {
  it('registers kind + store + schema, and the kind is in the static JOURNAL_KINDS half', () => {
    expect(CHIEF_OF_STAFF_KIND_REGISTRATION.kind).toBe('chief-of-staff-record');
    expect(CHIEF_OF_STAFF_KIND_REGISTRATION.store).toBe('chiefOfStaff');
    expect(CHIEF_OF_STAFF_KIND_REGISTRATION.schema).toBe(chiefOfStaffRecordStoreSchema);
    expect(JOURNAL_KINDS).toContain(CHIEF_OF_STAFF_RECORD_KIND);
    expect(CHIEF_OF_STAFF_STORE_KEY).toBe('chiefOfStaff');
  });
  it('retention is never-delete (rotateKeep 0) at 8 MiB — a dropped archive would erase bindings and the breaker window', () => {
    expect(DEFAULT_RETENTION['chief-of-staff-record']).toEqual({ maxFileBytes: 8 * 1024 * 1024, rotateKeep: 0 });
  });
});

describe('ChiefOfStaffStore — schema (both sides of each boundary)', () => {
  it("keeps the owner's Yes a close rests on, and drops an unfit one without losing the close", () => {
    const yes = `wc:wc_${'a'.repeat(16)}:t:${'b'.repeat(16)}`;
    const kept = (event: 'closed' | 'reopened', by: 'owner-tap' | 'chief-of-staff', ref?: string) => entry(buildLifecycleEvent(CK, event, hlc(2), by, iso(T0), ref ? { tapRef: ref } : {}), hlc(3)).data;
    expect(kept('closed', 'owner-tap', yes)).toMatchObject({ event: 'closed', tapRef: yes });
    for (const data of [kept('closed', 'owner-tap'), kept('closed', 'owner-tap', 'not a tap'), kept('closed', 'chief-of-staff', yes), kept('reopened', 'owner-tap', yes)]) {
      expect(data).toMatchObject({ recordType: 'binding-lifecycle' }); expect(data).not.toHaveProperty('tapRef');
    }
    expect(foldBindingState([entry(buildBindingPut(bindingInput), hlc(2)), entry(buildLifecycleEvent(CK, 'closed', hlc(2), 'owner-tap', iso(T0), { tapRef: yes }), hlc(3))]).get(CK)!.closed).toBe(true);
  });
  it('a reopening that names its close undoes that close only, and resets the judgments only then, in whatever order the records arrive', () => {
    const at = (n: number) => iso(T0 + n * 1000);
    const binding = entry(buildBindingPut(bindingInput), hlc(1));
    const close = (n: number) => entry(buildLifecycleEvent(CK, 'closed', hlc(1), 'owner-tap', at(n)), hlc(n));
    const reopen = (n: number, closeHlc?: HlcTimestamp) => entry(buildLifecycleEvent(CK, 'reopened', hlc(1), 'owner-tap', at(n), closeHlc ? { closeHlc } : {}), hlc(n));
    const check = (n: number) => entry(buildOwnerItemCheckEvent(CK, hlc(1), { itemId: 'ok', checked: true, checkRef: doneItemCheckRef(bindingInput.goal, 'ok', 'Owner happy'), at: at(n), who: 'owner', messageRef: 'm' }, `a${n}`), hlc(n));
    const read = (...e: UnionEntry[]) => { const s = foldBindingState([binding, ...e]).get(CK)!; return { closed: s.closed, checked: Object.keys(s.ownerChecks), generations: s.measureEvents.length, goOn: ownerGoOnTime([binding, ...e], CK) }; };
    const undone = { closed: false, checked: [], generations: 1, goOn: at(30) };
    expect(read(check(5), close(10), reopen(30, hlc(10)))).toEqual(undone);
    // Another close, written between the two on another machine, arrives before or after the reopening: it stays, and so do the judgments.
    const kept = { closed: true, checked: ['ok'], generations: 0, goOn: '' };
    expect(read(check(5), close(10), close(20), reopen(30, hlc(10)))).toEqual(kept);
    expect(read(reopen(30, hlc(10)), close(10), check(5), close(20))).toEqual(kept);
    // A close after the reopening closes; naming the later close, or none, undoes it as before.
    expect(read(close(10), reopen(30, hlc(10)), close(40)).closed).toBe(true);
    expect(read(check(5), close(10), close(20), reopen(30, hlc(20)))).toEqual(undone);
    expect(read(check(5), close(10), close(20), reopen(30))).toEqual(undone);
    // A close of an earlier list is not in force; an unfit reference names no close at all.
    const closeOfEarlierList = (n: number) => entry(buildLifecycleEvent(CK, 'closed', hlc(0), 'owner-tap', at(n)), hlc(n));
    expect(read(check(5), closeOfEarlierList(10), reopen(30, hlc(10)))).toEqual({ closed: false, checked: ['ok'], generations: 0, goOn: '' });
    // It does not hide the close in force when it arrives late; and a reopening made on an earlier list undoes nothing.
    expect(read(check(5), close(10), closeOfEarlierList(20), reopen(30, hlc(10)))).toEqual(undone);
    expect(read(check(5), close(10), entry(buildLifecycleEvent(CK, 'reopened', hlc(0), 'owner-tap', at(30), { closeHlc: hlc(10) }), hlc(30)))).toEqual(kept);
    expect(read(close(10), reopen(30, 'x' as never)).closed).toBe(true);
    // A list changed AFTER a genuine reopening takes nothing from it; a reopening of the old list written after the change does nothing.
    const relisted = (n: number) => entry(buildBindingPut(bindingInput), hlc(n));
    expect(read(check(5), close(10), reopen(30, hlc(10)), relisted(35))).toEqual(undone);
    expect(read(check(5), close(10), relisted(25), reopen(30, hlc(10)))).toEqual({ closed: false, checked: ['ok'], generations: 0, goOn: '' });
    // A third list does not bring that one back.
    expect(read(check(5), close(10), relisted(25), reopen(30, hlc(10)), relisted(35))).toEqual({ closed: false, checked: ['ok'], generations: 0, goOn: '' });
  });
  it('accepts every record type via its builder', () => {
    expect(() => entry(buildTreePut(CK, 'app:cos', 'project'), hlc(1))).not.toThrow();
    expect(() => entry(buildBindingPut(bindingInput), hlc(2))).not.toThrow();
    expect(() => entry(buildLifecycleEvent(CK, 'closed', hlc(2), 'chief-of-staff', iso(T0)), hlc(3))).not.toThrow();
    expect(() => entry(buildCheckEvent({ conversationKey: CK, verdict: 'moving', evidenceHash: SHA, evidenceIds: ['pr#1'], progressSeen: true, machine: 'm_a', at: iso(T0) }), hlc(4))).not.toThrow();
    expect(() => entry(buildIntent({ conversationKey: CK, action: 'restart-run', leaseEpoch: 1, sequence: 1, claimedAt: iso(T0), machine: 'm_a', holderSignature: 'sig' }), hlc(5))).not.toThrow();
    expect(() => entry(buildOutcome({ intentKey: `${CK}:1:1`, transition: 'executing', writer: 'ownership-machine', machine: 'm_b', at: iso(T0) }), hlc(6))).not.toThrow();
    expect(() => entry(buildRenewal({ renewedAt: iso(T0), renewedVia: 'telegram', principal: 'owner:1', machine: 'm_a', machineSignature: 'sig' }), hlc(7))).not.toThrow();
    expect(() => entry(buildGraduation('2026-11-23', { restarts: 3 }, 'pass'), hlc(8))).not.toThrow();
    expect(() => entry(buildLastTick('m_a', iso(T0)), hlc(9))).not.toThrow();
  });
  it('keeps a bounded unknown recordType as a bare record (forward-compatible, CMT-2419); rejects a malformed one, a bad conversation key, and a path-shaped machine', () => {
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'bogus', recordKey: 'bogus:1' }, ctx())).toEqual({ recordType: 'bogus' });
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'bogus' }, ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'Bogus!' }, ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'tree', conversationKey: '../etc', parentConversationKey: null }, ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'last-tick', machine: '../x', tickAt: iso(T0) }, ctx())).toBeNull();
    expect(buildTreePut('not-a-key', null)(hlc(1), 'm_a')).toBeNull();
  });
  it('a "waiting on us until" entry: at most 14 days, a reason and the Chief session as writer; an older build\'s bare copy is kept', () => {
    const base = { recordType: 'binding-lifecycle', conversationKey: CK, event: 'agent-wait', bindingHlc: hlc(2), at: iso(T0), by: 'chief-of-staff-session' };
    const full = { ...base, itemId: 'ok', checkRef: SHA, until: iso(T0 + 14 * 86_400_000), reason: 'Our part first', session: 's', requestId: 'r1' };
    const v = (over: Record<string, unknown>) => chiefOfStaffRecordStoreSchema.validate({ ...full, ...over }, ctx());
    expect(v({})).toEqual(full);
    expect(v({ until: null })).toMatchObject({ until: null });
    for (const bad of [{ until: iso(T0 + 14 * 86_400_000 + 1000) }, { until: iso(T0) }, { until: 'soon' }, { until: undefined }, { reason: ' ' }, { reason: 'x'.repeat(201) }, { by: 'project-session' }, { checkRef: 'x' }]) expect(v(bad), JSON.stringify(bad)).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate(base, ctx())).toEqual(base);
  });
  it('rejects a binding without a done definition, with a cadence under 1h, or a non-owner confirmedBy', () => {
    const base = buildBindingPut(bindingInput)(hlc(1), 'm_a')!;
    expect(chiefOfStaffRecordStoreSchema.validate({ ...base, doneDefinition: [] }, ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ ...base, checkCadenceHours: 0.5 }, ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ ...base, confirmedBy: 'member' }, ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ ...base, doneDefinition: [{ id: 'x', kind: 'judgment', text: 't', certify: 'anyone' }] }, ctx())).toBeNull();
  });
  it('judgment items default to owner-confirms', () => {
    const v = chiefOfStaffRecordStoreSchema.validate(buildBindingPut(bindingInput)(hlc(1), 'm_a')!, ctx())!;
    const items = v.doneDefinition as Array<{ id: string; certify?: string }>;
    expect(items.find((i) => i.id === 'ok')?.certify).toBe('owner-confirms');
  });
  it('rejects an outcome whose transition is `claimed`, or whose writer is not a known role', () => {
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'outcome', intentKey: 'k', transition: 'claimed', writer: 'holder', machine: 'm', at: iso(T0) }, ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'outcome', intentKey: 'k', transition: 'started', writer: 'anyone', machine: 'm', at: iso(T0) }, ctx())).toBeNull();
  });
  it('rejects a check-event with a non-sha256 evidence hash or an unknown verdict', () => {
    const ok = buildCheckEvent({ conversationKey: CK, verdict: 'moving', evidenceHash: SHA, evidenceIds: [], progressSeen: false, machine: 'm_a', at: iso(T0) })(hlc(1), 'm_a')!;
    expect(chiefOfStaffRecordStoreSchema.validate({ ...ok, evidenceHash: 'nope' }, ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ ...ok, verdict: 'fine' }, ctx())).toBeNull();
  });
  it('a tree tombstone carries only deletedAt', () => {
    const d = buildTreeTombstone(CK, iso(T0))(hlc(1), 'm_a')!;
    expect(d.op).toBe('delete');
    expect(chiefOfStaffRecordStoreSchema.validate(d, ctx())).toEqual({ recordType: 'tree', deletedAt: iso(T0) });
  });
  it('keys: intent and outcome keys are derived, and invalid inputs yield null', () => {
    expect(deriveIntentKey(CK, 3, 7)).toBe(`${CK}:3:7`);
    expect(deriveIntentKey(CK, -1, 7)).toBeNull();
    expect(deriveOutcomeKey(`${CK}:3:7`, 'started')).toBe(`${CK}:3:7:outcome:started`);
  });
});

describe('ChiefOfStaffStore — LEGAL_TRANSITIONS', () => {
  it('encodes the §1.2 table', () => {
    expect(isLegalTransition('claimed', 'executing')).toBe(true);
    expect(isLegalTransition('executing', 'started')).toBe(true);
    expect(isLegalTransition('executing', 'rejected')).toBe(true);
    expect(isLegalTransition('started', 'superseded')).toBe(true);
    expect(isLegalTransition('rejected', 'lost')).toBe(true);
    expect(isLegalTransition('claimed', 'lost')).toBe(false);
    expect(isLegalTransition('executing', 'lost')).toBe(false);
    expect(isLegalTransition('claimed', 'started')).toBe(false);
    expect(isLegalTransition('started', 'rejected')).toBe(false);
    expect(isLegalTransition('lost', 'started')).toBe(false);
    expect(LEGAL_TRANSITIONS.aborted).toEqual([]);
  });
});

describe('ChiefOfStaffStore — foldBindingState', () => {
  const binding = entry(buildBindingPut(bindingInput), hlc(100));
  it('no lifecycle ⇒ open and confirmed', () => {
    const st = foldBindingState([binding]).get(CK)!;
    expect(st.confirmed).toBe(true); expect(st.closed).toBe(false);
  });
  it('a closed event whose bindingHlc matches the winning binding closes the project', () => {
    const closed = entry(buildLifecycleEvent(CK, 'closed', hlc(100), 'chief-of-staff', iso(T0)), hlc(200));
    expect(foldBindingState([binding, closed]).get(CK)!.closed).toBe(true);
  });
  it('a closed event verified against an OLDER binding is invalid once the owner edits the binding', () => {
    const closed = entry(buildLifecycleEvent(CK, 'closed', hlc(100), 'chief-of-staff', iso(T0)), hlc(200));
    const edited = entry(buildBindingPut({ ...bindingInput, goal: 'Ship the better thing' }), hlc(150, 0, 'm_b'));
    expect(foldBindingState([binding, closed, edited]).get(CK)!.closed).toBe(false);
  });
  it('reopened and unpark count only from an owner tap', () => {
    const closed = entry(buildLifecycleEvent(CK, 'closed', hlc(100), 'chief-of-staff', iso(T0)), hlc(200));
    const cosReopen = entry(buildLifecycleEvent(CK, 'reopened', hlc(100), 'chief-of-staff', iso(T0 + H)), hlc(300));
    expect(foldBindingState([binding, closed, cosReopen]).get(CK)!.closed).toBe(true);
    const ownerReopen = entry(buildLifecycleEvent(CK, 'reopened', hlc(100), 'owner-tap', iso(T0 + H)), hlc(300));
    expect(foldBindingState([binding, closed, ownerReopen]).get(CK)!.closed).toBe(false);
    const cosUnpark = entry(buildLifecycleEvent(CK, 'unpark', hlc(100), 'chief-of-staff', iso(T0 + H)), hlc(400));
    expect(foldBindingState([binding, cosUnpark]).get(CK)!.lastUnparkAt).toBeNull();
    const ownerUnpark = entry(buildLifecycleEvent(CK, 'unpark', hlc(100), 'owner-tap', iso(T0 + H)), hlc(400));
    expect(foldBindingState([binding, ownerUnpark]).get(CK)!.lastUnparkAt).toBe(iso(T0 + H));
  });
  it('an agent ends a park only with a reason, and never an owner pause', () => {
    const unpark = (by: string, fields: object, at = T0 + H, h = 400) => entry(buildMeasureEvent(CK, 'agent-unpark' as never, hlc(100), { by, at: iso(at), ...fields }), hlc(h));
    for (const by of ['project-session', 'chief-of-staff-session']) expect(foldBindingState([binding, unpark(by, { reason: 'The garden plan changed.' })]).get(CK)!.agentUnparkAt).toBe(iso(T0 + H));
    const valid = (data: object) => chiefOfStaffRecordStoreSchema.validate({ recordType: 'binding-lifecycle', conversationKey: CK, bindingHlc: hlc(100), at: iso(T0), event: 'agent-unpark', ...data }, ctx());
    for (const by of ['owner-tap', 'chief-of-staff', 'someone']) expect(valid({ by, reason: 'x' })).toBeNull();
    // A copy an older build cut down is kept, so its stream goes on, and ends nothing.
    expect(valid({ by: 'project-session' })).toMatchObject({ event: 'agent-unpark' });
    expect(foldBindingState([binding, unpark('project-session', {})]).get(CK)!.agentUnparkAt).toBeUndefined();
    const rec = { who: 'Owner', at: iso(T0), quote: 'pause it', messageRef: 'telegram:1:2' };
    const pause = entry(buildOwnerPauseEvent(CK, 'owner-pause', hlc(100), rec, 'a'.repeat(16)), hlc(300));
    expect(foldBindingState([binding, pause, unpark('chief-of-staff-session', { reason: 'Go on.' })]).get(CK)!.pausedBy).toMatchObject({ quote: 'pause it' });
    // A stop on record that no longer says who wrote it counts as the owner's.
    const bare = entry(buildOwnerPauseEvent(CK, 'owner-pause', hlc(100), rec, 'a'.repeat(16)), hlc(300));
    bare.data = { recordType: 'binding-lifecycle', conversationKey: CK, recordKey: 'bare', hlc: hlc(300), bindingHlc: hlc(100), event: 'owner-word-pause', by: 'owner-message', at: iso(T0) };
    expect(foldBindingState([binding, bare, unpark('chief-of-staff-session', { reason: 'Go on.' })]).get(CK)!.pausedBy).toMatchObject({ who: 'owner' });
  });
  it('a draft binding (no owner confirm) is not confirmed', () => {
    const draft = entry(buildBindingPut({ ...bindingInput, confirmedBy: undefined, confirmedAt: undefined }), hlc(100));
    expect(foldBindingState([draft]).get(CK)!.confirmed).toBe(false);
  });
});

describe('ChiefOfStaffStore — foldIntentState (transition log)', () => {
  const key = `${CK}:1:1`;
  const intent = entry(buildIntent({ conversationKey: CK, action: 'restart-run', leaseEpoch: 1, sequence: 1, claimedAt: iso(T0), machine: 'm_a', holderSignature: 'sig' }), hlc(10));
  const out = (transition: Parameters<typeof buildOutcome>[0]['transition'], writer: 'ownership-machine' | 'holder', h: number, extra: Record<string, string> = {}) =>
    entry(buildOutcome({ intentKey: key, transition, writer, machine: writer === 'holder' ? 'm_a' : 'm_b', at: iso(T0 + h), ...extra }), hlc(h));

  it('claimed → executing → started, with the run id carried', () => {
    const st = foldIntentState([intent, out('executing', 'ownership-machine', 20), out('started', 'ownership-machine', 30, { runId: 'run-1' })]).get(key)!;
    expect(st.state).toBe('started'); expect(st.runId).toBe('run-1'); expect(st.open).toBe(false);
  });
  it('an open intent (claimed or executing) blocks; settled ones do not', () => {
    expect(foldIntentState([intent]).get(key)!.open).toBe(true);
    expect(foldIntentState([intent, out('executing', 'ownership-machine', 20)]).get(key)!.open).toBe(true);
    expect(foldIntentState([intent, out('rejected', 'ownership-machine', 20)]).get(key)!.open).toBe(false);
  });
  it('`lost` is ignored unless written by the holder AFTER a `rejected`', () => {
    expect(foldIntentState([intent, out('lost', 'holder', 20)]).get(key)!.state).toBe('claimed');
    expect(foldIntentState([intent, out('lost', 'ownership-machine', 20)]).get(key)!.state).toBe('claimed');
    expect(foldIntentState([intent, out('rejected', 'ownership-machine', 20), out('lost', 'holder', 30)]).get(key)!.state).toBe('lost');
  });
  it('an illegal transition is ignored (claimed → started without executing)', () => {
    expect(foldIntentState([intent, out('started', 'ownership-machine', 20, { runId: 'r' })]).get(key)!.state).toBe('claimed');
  });
  it('a wrong-writer transition is ignored (holder writing started)', () => {
    expect(foldIntentState([intent, out('executing', 'ownership-machine', 20), out('started', 'holder', 30)]).get(key)!.state).toBe('executing');
  });
  it('started → superseded (fence failed after spawn) → aborted is legal', () => {
    const st = foldIntentState([intent, out('executing', 'ownership-machine', 20), out('started', 'ownership-machine', 30, { runId: 'r' }), out('superseded', 'ownership-machine', 40), out('aborted', 'ownership-machine', 50)]).get(key)!;
    expect(st.state).toBe('aborted');
  });
  it('arrival order never changes the terminal state (convergence)', () => {
    const recs = [intent, out('executing', 'ownership-machine', 20), out('started', 'ownership-machine', 30, { runId: 'r' }), out('rejected', 'ownership-machine', 25), out('lost', 'holder', 35)];
    const a = foldIntentState(recs).get(key)!;
    const b = foldIntentState(recs.slice().reverse()).get(key)!;
    const c = foldIntentState([recs[3], recs[4], recs[1], recs[0], recs[2]]).get(key)!;
    expect(a.state).toBe(b.state); expect(b.state).toBe(c.state);
    // executing → started is legal and ranks before rejected; from `started`, rejected is illegal, so lost never applies.
    expect(a.state).toBe('started');
  });
});

describe('ChiefOfStaffStore — foldProjectCheckState (brakes)', () => {
  const cfg = { checkCadenceHours: 24, maxRestartsWithoutProgress: 3, breakerRestartsPerWeek: 5 };
  const check = (h: number, progress: boolean, hw?: number) => entry(buildCheckEvent({ conversationKey: CK, verdict: progress ? 'moving' : 'stalled', evidenceHash: SHA, evidenceIds: [], progressSeen: progress, netDiffHighWater: hw, machine: 'm_a', at: iso(T0 + h) }), hlc(h));
  const attempt = (seq: number, h: number, settled: 'started' | 'lost' | 'rejected' = 'started') => {
    const k = `${CK}:1:${seq}`;
    const recs = [entry(buildIntent({ conversationKey: CK, action: 'restart-run', leaseEpoch: 1, sequence: seq, claimedAt: iso(T0 + h), machine: 'm_a', holderSignature: 's' }), hlc(h))];
    if (settled === 'started') recs.push(entry(buildOutcome({ intentKey: k, transition: 'executing', writer: 'ownership-machine', machine: 'm_b', at: iso(T0 + h + 1) }), hlc(h + 1)), entry(buildOutcome({ intentKey: k, transition: 'started', writer: 'ownership-machine', machine: 'm_b', at: iso(T0 + h + 2), runId: `r${seq}` }), hlc(h + 2)));
    else if (settled === 'lost') recs.push(entry(buildOutcome({ intentKey: k, transition: 'rejected', writer: 'ownership-machine', machine: 'm_b', at: iso(T0 + h + 1) }), hlc(h + 1)), entry(buildOutcome({ intentKey: k, transition: 'lost', writer: 'holder', machine: 'm_a', at: iso(T0 + h + 2) }), hlc(h + 2)));
    else recs.push(entry(buildOutcome({ intentKey: k, transition: 'rejected', writer: 'ownership-machine', machine: 'm_b', at: iso(T0 + h + 1) }), hlc(h + 1)));
    return recs;
  };
  const now = new Date(T0 + 10 * 24 * H);

  it('no records ⇒ nothing derived, nothing parked', () => {
    const st = foldProjectCheckState([], CK, cfg, now);
    expect(st.restartsWithoutProgress).toBe(0); expect(st.parked).toBe(false); expect(st.nextCheckAt).toBeNull(); expect(st.nextActionAllowedAt).toBeNull();
  });

  const enrolled = { ...cfg, momentum: { floorHours: 1, floorWakesPerWeek: 10 } };
  it('retries delivered stalled wakes at half, one, two and four hours without parking on the sixth', () => {
    const entries = [check(0, false)];
    for (const [i, hours] of [0.5, 1, 2, 4, 4, 4, 4].entries()) {
      const at = (i + 1) * 5 * H;
      entries.push(...attempt(i + 1, at));
      const st = foldProjectCheckState(entries, CK, enrolled, new Date(T0 + at + 10));
      expect(st.nextActionAllowedAt).toBe(iso(T0 + at + 2 + hours * H));
      expect(st.parked).toBe(false);
      expect(st.breakerTripped).toBe(false);
    }
  });
  it('counts a delivered intent once and ignores lost, refused and dropped delivery attempts', () => {
    const delivered = attempt(1, H);
    const dropped = attempt(4, 4 * H);
    dropped[0].data.action = 'restart-inject';
    dropped[2].data.injectId = 'sample:' + CK + ':1:4:turn-running';
    delete dropped[2].data.runId;
    const registration = attempt(5, 5 * H);
    registration[2].data.reason = 'settled-from-registry';
    const entries = [check(0, false), ...registration, ...delivered, ...delivered, ...attempt(2, 2 * H, 'lost'), ...attempt(3, 3 * H, 'rejected'), ...dropped];
    const st = foldProjectCheckState(entries, CK, enrolled, now);
    expect(st.restartsWithoutProgress).toBe(1);
    expect(st.nextActionAllowedAt).toBe(iso(T0 + 1.5 * H + 2));
  });
  it('returns to half an hour after verified progress and leaves other project limits in force', () => {
    const entries = [check(0, false), ...attempt(1, H), ...attempt(2, 2 * H), check(3 * H, true), check(4 * H, false), ...attempt(3, 5 * H)];
    const limits = { maxRestartsWithoutProgress: 1, breakerRestartsPerWeek: 1 };
    const st = foldProjectCheckState(entries, CK, { ...enrolled, ...limits }, new Date(T0 + 6 * H));
    expect(st.nextActionAllowedAt).toBe(iso(T0 + 5.5 * H + 2));
    expect(st.parked).toBe(false);
    expect(foldProjectCheckState(entries, CK, { ...cfg, ...limits }, new Date(T0 + 6 * H)).parked).toBe(true);
    const redirects = attempt(4, 6 * H);
    redirects[0].data.action = 'redirect';
    expect(foldProjectCheckState([check(0, false), ...redirects], CK, { ...enrolled, ...limits }, now).parked).toBe(true);
  });

  it('uses the current Momentum stall even with an unknown Chief check and yields to a later wait', () => {
    const unknown = check(0, false); unknown.data.verdict = 'unknown';
    const observation = { at: T0 + H, state: 'stalled' as const, reason: 'A runnable review has no evidence.' };
    const records = [unknown, ...attempt(1, H)];
    const st = foldProjectCheckState(records, CK, { ...enrolled, momentumObservation: observation }, now);
    expect(st.nextActionAllowedAt).toBe(iso(T0 + 1.5 * H + 2));
    const held = foldProjectCheckState(records, CK, { ...enrolled, momentumObservation: { ...observation, state: 'waiting', at: T0 + 2 * H } }, now);
    expect(held.stalledRetry).toBeUndefined();
  });
  it('spaces a day of delivered corrections without counting refusals or advancing the wake step', () => {
    const entries = [check(0, false), ...attempt(1, 1)];
    let due = H / 2 + 3;
    for (let seq = 2; due < 24 * H; seq++) {
      const drifting = check(due - 1, false); drifting.data.verdict = 'drifting';
      const redirect = attempt(seq, due); redirect[0].data.action = 'redirect';
      entries.push(drifting, ...redirect);
      const state = foldProjectCheckState(entries, CK, enrolled, new Date(T0 + due + 3));
      due += Math.min(4, 2 ** (seq - 2)) * H + 2;
      expect(state.nextActionAllowedAt).toBe(iso(T0 + due));
      expect(state).toMatchObject({ parked: false, breakerTripped: false, restartsWithoutProgress: 1 });
      expect(state.stalledRetry?.thirdIntent).toBeUndefined();
    }
    const refused = attempt(90, due - 100, 'rejected'); refused[0].data.action = 'redirect';
    entries.push(...refused, check(due - 50, false));
    expect(foldProjectCheckState(entries, CK, enrolled, now).nextActionAllowedAt).toBe(iso(T0 + due));
    entries.push(...attempt(91, due));
    expect(foldProjectCheckState(entries, CK, enrolled, now).nextActionAllowedAt).toBe(iso(T0 + due + H + 2));
  });
  it('does not count redirects or restore the weekly park inside a run of stalled wakes', () => {
    const redirect = attempt(7, 7 * H); redirect[0].data.action = 'redirect';
    const entries = [check(0, false), ...[1,2,3,4,5,6].flatMap(i => attempt(i, i * H)), ...redirect];
    const at = new Date(T0 + 8 * H);
    const st = foldProjectCheckState(entries, CK, enrolled, at);
    expect(st).toMatchObject({ parked: false, breakerTripped: false, restartsWithoutProgress: 6 });
    expect(st.nextActionAllowedAt).toBe(iso(T0 + 11 * H + 2));
    expect(foldProjectCheckState(entries, CK, { ...enrolled, stalledRetries: false }, at))
      .toMatchObject({ parked: true, breakerTripped: true });
  });
  it('started and lost attempts count; a rejected one does not', () => {
    const st = foldProjectCheckState([...attempt(1, 1 * H), ...attempt(2, 2 * H, 'lost'), ...attempt(3, 3 * H, 'rejected')], CK, cfg, now);
    expect(st.restartsWithoutProgress).toBe(2);
  });
  it('progress resets the count; activity does not', () => {
    const recs = [...attempt(1, 1 * H), ...attempt(2, 2 * H), check(3 * H, false), check(4 * H, true), ...attempt(3, 5 * H)];
    const st = foldProjectCheckState(recs, CK, cfg, now);
    expect(st.lastProgressAt).toBe(iso(T0 + 4 * H));
    expect(st.restartsWithoutProgress).toBe(1);
  });
  it('three attempts without progress park the project', () => {
    const st = foldProjectCheckState([...attempt(1, 1 * H), ...attempt(2, 2 * H), ...attempt(3, 3 * H)], CK, cfg, now);
    expect(st.parked).toBe(true); expect(st.breakerTripped).toBe(false);
  });
  it('a landed change after the newest attempt ends a park, one before it does not, and the next attempt without work parks again', () => {
    const bs = foldBindingState([entry(buildBindingPut(bindingInput), hlc(1))]).get(CK)!;
    const momentum = { ...enrolled, stalledRetries: false }; // followed by Momentum, not to be restarted
    const tries = [1, 2, 3].flatMap((i) => attempt(i, i * H));
    const landed = (at: number) => entry(buildLinkedProgressEvent(CK, hlc(1), { changeKey: 'c'.repeat(64), firstObservedAt: iso(T0 + at), attemptKey: null }, iso(T0 + at)), hlc(at));
    const parked = (recs: UnionEntry[], limits = {}) => { const s = foldProjectCheckState(recs, CK, { ...momentum, ...limits }, new Date(T0 + 6 * H), bs); return [s.parked, s.breakerTripped]; };
    expect(parked([...tries, check(3.5 * H, false)])).toEqual([true, false]); // no sign: it stays
    expect(parked([...tries, landed(2.5 * H)])).toEqual([true, false]);
    expect(parked([...tries, landed(4 * H)])).toEqual([false, false]);
    expect(parked([...tries, landed(4 * H)], { breakerRestartsPerWeek: 2 })).toEqual([false, false]);
    expect(parked([...tries, landed(4 * H), ...attempt(4, 5 * H)], { breakerRestartsPerWeek: 2 })).toEqual([true, true]);
  });
  it('the breaker trips on more than 5 attempts in 7 days EVEN WITH progress between them; progress after the last one or an unpark ends it', () => {
    const recs: UnionEntry[] = [];
    for (let i = 1; i <= 6; i++) { recs.push(...attempt(i, i * 24 * H), ...(i < 6 ? [check(i * 24 * H + 60_000, true)] : [])); }
    const tripped = foldProjectCheckState(recs, CK, cfg, new Date(T0 + 7 * 24 * H));
    expect(tripped.breakerTripped).toBe(true); expect(tripped.parked).toBe(true); expect(tripped.restartsWithoutProgress).toBe(1);
    expect(foldProjectCheckState([...recs, check(6 * 24 * H + 60_000, true)], CK, cfg, new Date(T0 + 7 * 24 * H))).toMatchObject({ parked: false, breakerTripped: false });
    const binding = entry(buildBindingPut(bindingInput), hlc(1));
    const unpark = entry(buildLifecycleEvent(CK, 'unpark', hlc(1), 'owner-tap', iso(T0 + 6 * 24 * H + 2 * H)), hlc(6 * 24 * H + 2 * H));
    const bs = foldBindingState([binding, unpark]).get(CK)!;
    const cleared = foldProjectCheckState([...recs, binding, unpark], CK, cfg, new Date(T0 + 7 * 24 * H), bs);
    expect(cleared.breakerTripped).toBe(false); expect(cleared.parked).toBe(false);
  });
  it('past the weekly limit each sign of work from an agent allows one more attempt, never a new count', () => {
    const recs: UnionEntry[] = [1, 2, 3, 4, 5, 6].flatMap((i) => [...attempt(i, i * 24 * H), ...(i < 6 ? [check(i * 24 * H + 60_000, true)] : [])]);
    const binding = entry(buildBindingPut(bindingInput), hlc(1));
    const sign = (h: number) => entry(buildMeasureEvent(CK, 'agent-unpark' as never, hlc(1), { by: 'project-session', at: iso(T0 + h), reason: 'The project reported.' }), hlc(h));
    const state = (day: number, ...more: UnionEntry[]) => foldProjectCheckState([...recs, binding, ...more], CK, cfg, new Date(T0 + day * 24 * H), foldBindingState([binding, ...more]).get(CK)!);
    const first = sign(6 * 24 * H + H);
    expect(state(6.5, first)).toMatchObject({ parked: false, breakerTripped: false });
    const next = attempt(7, 7 * 24 * H - H);
    expect(state(7, first, ...next)).toMatchObject({ parked: true, breakerTripped: true });
    expect(state(7, first, ...next, sign(7 * 24 * H - 60_000))).toMatchObject({ parked: false, breakerTripped: false });
  });
  it('attempts older than 7 days fall out of the breaker window', () => {
    const recs: UnionEntry[] = [];
    for (let i = 1; i <= 6; i++) recs.push(...attempt(i, i * H));
    expect(foldProjectCheckState(recs, CK, cfg, new Date(T0 + 1 * 24 * H)).breakerTripped).toBe(true);
    expect(foldProjectCheckState(recs, CK, cfg, new Date(T0 + 9 * 24 * H)).breakerTripped).toBe(false);
  });
  it('backoff doubles nextActionAllowedAt per attempt without progress, independent of nextCheckAt', () => {
    const one = foldProjectCheckState([check(0, false), ...attempt(1, 1 * H)], CK, cfg, now);
    expect(one.nextActionAllowedAt).toBe(iso(T0 + 1 * H + 24 * H));
    const two = foldProjectCheckState([check(0, false), ...attempt(1, 1 * H), ...attempt(2, 2 * H)], CK, cfg, now);
    expect(two.nextActionAllowedAt).toBe(iso(T0 + 2 * H + 48 * H));
    expect(two.nextCheckAt).toBe(iso(T0 + 24 * H)); // a check can come before an action may
  });
  it('net-diff high-water mark is the max ever recorded', () => {
    expect(foldProjectCheckState([check(0, true, 20), check(H, false, 0), check(2 * H, true, 35)], CK, cfg, now).netDiffHighWater).toBe(35);
  });
  it('two machines’ streams fold identically in either order (convergence)', () => {
    const a = [...attempt(1, 1 * H), check(2 * H, false)];
    const b = [...attempt(2, 3 * H), check(4 * H, true)].map((e) => ({ ...e, origin: 'm_b' }));
    const ab = foldProjectCheckState([...a, ...b], CK, cfg, now);
    const ba = foldProjectCheckState([...b, ...a], CK, cfg, now);
    expect(ab).toEqual(ba);
  });
  it('jitter stays within ±10% of the cadence', () => {
    const lo = foldProjectCheckState([check(0, false)], CK, { ...cfg, jitter: 0 }, now).nextCheckAt!;
    const hi = foldProjectCheckState([check(0, false)], CK, { ...cfg, jitter: 1 }, now).nextCheckAt!;
    expect(Date.parse(lo)).toBe(T0 + 24 * H * 0.9);
    expect(Date.parse(hi)).toBe(T0 + 24 * H * 1.1);
  });
});

describe('ChiefOfStaffStore — deriveLeaseExpiry', () => {
  const renewal = (h: number, sigOk: boolean) => entry(buildRenewal({ renewedAt: iso(T0 + h), renewedVia: 'telegram', principal: 'owner:1', machine: 'm_a', machineSignature: sigOk ? 'good' : 'bad' }), hlc(h || 1));
  const verify = (r: Record<string, unknown>) => r.machineSignature === 'good';
  it('no renewals ⇒ expired, never live', () => {
    expect(deriveLeaseExpiry([], verify, 72, new Date(T0))).toMatchObject({ live: false, expiresAt: null });
  });
  it('the max signature-valid renewal + lease hours is the expiry; invalid signatures are ignored', () => {
    const st = deriveLeaseExpiry([renewal(0, true), renewal(10 * H, false), renewal(5 * H, true)], verify, 72, new Date(T0 + 6 * H));
    expect(st.renewedAt).toBe(iso(T0 + 5 * H)); expect(st.expiresAt).toBe(iso(T0 + 77 * H)); expect(st.live).toBe(true); expect(st.ignored).toBe(1);
  });
  it('expires exactly after operatorLeaseHours', () => {
    expect(deriveLeaseExpiry([renewal(0, true)], verify, 72, new Date(T0 + 72 * H - 1)).live).toBe(true);
    expect(deriveLeaseExpiry([renewal(0, true)], verify, 72, new Date(T0 + 72 * H)).live).toBe(false);
  });
  it('checks the newest renewals first and stops at the first valid one (one verify for a long history)', () => {
    const history = Array.from({ length: 500 }, (_, i) => renewal(i * 60_000, true));
    let calls = 0;
    const counting = (r: Record<string, unknown>) => { calls++; return verify(r); };
    const st = deriveLeaseExpiry(history, counting, 72, new Date(T0 + 600 * 60_000));
    expect(st.renewedAt).toBe(iso(T0 + 499 * 60_000));
    expect(calls).toBe(1);
  });
  it('a newer invalid renewal is skipped and counted; the next valid one wins; older ones are not checked', () => {
    let calls = 0;
    const counting = (r: Record<string, unknown>) => { calls++; return verify(r); };
    const st = deriveLeaseExpiry([renewal(1 * H, true), renewal(2 * H, true), renewal(4 * H, false), renewal(3 * H, false)], counting, 72, new Date(T0 + 5 * H));
    expect(st.renewedAt).toBe(iso(T0 + 2 * H));
    expect(st.ignored).toBe(2);
    expect(calls).toBe(3);
  });
  it('ties on the same instant resolve as the full scan did (first valid in input order)', () => {
    const a = entry(buildRenewal({ renewedAt: iso(T0 + 2 * H), renewedVia: 'telegram', principal: 'owner:1', machine: 'm_a', machineSignature: 'bad' }), hlc(1));
    const b = entry(buildRenewal({ renewedAt: iso(T0 + 2 * H), renewedVia: 'app', principal: 'owner:1', machine: 'm_b', machineSignature: 'good' }), hlc(2));
    const st = deriveLeaseExpiry([a, b, renewal(1 * H, true)], verify, 72, new Date(T0 + 3 * H));
    expect(st.renewedAt).toBe(iso(T0 + 2 * H)); expect(st.ignored).toBe(1);
  });
  it('matches a reference full scan on random histories', () => {
    const reference = (list: ReturnType<typeof renewal>[], now: number) => {
      let best: string | null = null;
      for (const e of list) { const d = e.data; const t = Date.parse(d.renewedAt as string); if (t - now > 2 * H) continue; if (!verify(d)) continue; if (best === null || t > Date.parse(best)) best = d.renewedAt as string; }
      return best;
    };
    let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let run = 0; run < 200; run++) {
      const list = Array.from({ length: 1 + Math.floor(rnd() * 12) }, () => renewal(Math.floor(rnd() * 20) * H, rnd() > 0.4));
      const now = T0 + 10 * H;
      expect(deriveLeaseExpiry(list, verify, 72, new Date(now)).renewedAt).toBe(reference(list, now));
    }
  });
  it('same result as checking every renewal, for any input order', () => {
    const list = [renewal(0, true), renewal(10 * H, false), renewal(5 * H, true), renewal(7 * H, false), renewal(2 * H, true)];
    const expected = iso(T0 + 5 * H);
    for (let k = 0; k < list.length; k++) {
      const rotated = [...list.slice(k), ...list.slice(0, k)];
      expect(deriveLeaseExpiry(rotated, verify, 72, new Date(T0 + 11 * H)).renewedAt).toBe(expected);
    }
  });
  it('a renewal from the future beyond clock tolerance is ignored; a verifier that throws counts as invalid', () => {
    expect(deriveLeaseExpiry([renewal(3 * H, true)], verify, 72, new Date(T0)).live).toBe(false);
    expect(deriveLeaseExpiry([renewal(0, true)], () => { throw new Error('boom'); }, 72, new Date(T0)).live).toBe(false);
  });
});

describe('ChiefOfStaffStore — cachedKeyLookup', () => {
  it('reads each machine key once per window, and again after the window', () => {
    let reads = 0; let now = 0;
    const get = cachedKeyLookup((m) => { reads++; return m === 'm_a' ? 'PEM-A' : null; }, 30_000, () => now);
    expect(get('m_a')).toBe('PEM-A'); expect(get('m_a')).toBe('PEM-A'); expect(reads).toBe(1);
    expect(get('m_b')).toBeNull(); expect(get('m_b')).toBeNull(); expect(reads).toBe(2);
    now = 30_000;
    expect(get('m_a')).toBe('PEM-A'); expect(reads).toBe(3);
  });
});

describe('ChiefOfStaffStore — tree + last-tick folds', () => {
  it('latestPerKey: highest HLC wins and a newer tombstone suppresses', () => {
    const put = entry(buildTreePut(CK, 'app:cos', 'project'), hlc(1));
    const del = entry(buildTreeTombstone(CK, iso(T0)), hlc(2));
    expect(latestPerKey([put, del]).get(CK)!.data.op).toBe('delete');
    expect(latestPerKey([del, put]).get(CK)!.data.op).toBe('delete');
  });
  it('foldLastTicks keeps the newest tick per machine', () => {
    const a = entry(buildLastTick('m_a', iso(T0)), hlc(1));
    const a2 = entry(buildLastTick('m_a', iso(T0 + H)), hlc(2));
    const b = entry(buildLastTick('m_b', iso(T0)), hlc(1, 0, 'm_b'));
    const m = foldLastTicks([a2, b, a]);
    expect(m.get('m_a')).toBe(iso(T0 + H)); expect(m.get('m_b')).toBe(iso(T0));
  });
});

describe('owner request withdrawal journal records', () => {
  it('preserves the exact request without affecting the project binding', () => {
    const ask = { project: CK, bindingVersion: 'v1', episode: 'e1', requestVersion: 'r1' };
    const withdrawal = { kind: 'owner-ask-withdrawal' as const, ask, key: ownerNeedsAskKey(ask), coordinator: 'coordinator', leaseEpoch: 1 };
    const record = entry(buildOwnerNeedsWithdrawal(withdrawal), hlc(2));
    const bound = entry(buildBindingPut(bindingInput), hlc(1));
    expect(record.data.withdrawal).toEqual(withdrawal);
    expect(findOwnerNeedsWithdrawal([bound, record], ask)).toEqual(withdrawal);
    expect(findOwnerNeedsWithdrawal([bound, record], { ...ask, requestVersion: 'r2' })).toBeNull();
    expect(findOwnerNeedsWithdrawal([bound], ask)).toBeNull();
    expect(foldBindingState([bound, record])).toEqual(foldBindingState([bound]));
    for (const invalid of [
      { ...record.data, op: 'delete' },
      { ...record.data, recordType: 'tree', conversationKey: CK },
      { ...record.data, recordKey: 'owner-ask-withdrawal:wrong-key' },
    ]) {
      expect(chiefOfStaffRecordStoreSchema.validate(invalid, ctx())).toBeNull();
    }
  });
});


describe('owner request completion journal records', () => {
  it('binds the verification and close to the same exact request and lease', () => {
    const binding = hlc(1);
    const ask = { project: CK, bindingVersion: '1.0.m_a', episode: 'e1', requestVersion: 'r1' };
    const evidence = { evidenceHash: SHA, evidenceIds: ['pr'], machine: 'm_a', at: iso(T0), doneItems: { pr: 'pass' as const } };
    const { data } = entry(buildOwnerNeedsCompletion(ask, binding, 4, evidence), hlc(2));
    expect(data).toMatchObject({
      recordKey: ownerNeedsCompletionRecordKey(ask),
      recordType: 'binding-lifecycle',
      event: 'owner-ask-completed',
      verdict: 'done-verified',
      completionAsk: ask,
      bindingHlc: binding,
      leaseEpoch: 4,
      ...evidence,
    });
    const config = { checkCadenceHours: 24, maxRestartsWithoutProgress: 3, breakerRestartsPerWeek: 5 };
    const journal = [{ data, origin: 'm_a' }, entry(buildBindingPut(bindingInput), binding)];
    const current = foldBindingState(journal).get(CK);
    expect(current?.closed).toBe(true);
    expect(foldProjectCheckState(journal, CK, config, new Date(T0), current).lastVerdict).toBe('done-verified');

    const rebound = [...journal, entry(buildBindingPut(bindingInput), hlc(3))];
    const replacement = foldBindingState(rebound).get(CK);
    expect(replacement?.closed).toBe(false);
    expect(foldProjectCheckState(rebound, CK, config, new Date(T0), replacement).lastVerdict).toBeNull();
    for (const change of [
      { op: 'delete' },
      { by: 'chief-of-staff' },
      { event: 'closed' },
      { leaseEpoch: 0 },
      { bindingHlc: hlc(3) },
      { completionAsk: { ...ask, requestVersion: 'r2' } },
      { evidenceHash: undefined },
    ]) {
      expect(chiefOfStaffRecordStoreSchema.validate({ ...data, ...change }, ctx())).toBeNull();
    }
  });
});

describe('owner decision journal reconciliation', () => {
  it('requires the exact verified local entry and rejects conflicting or incomplete peer history', () => {
    const ask = { project: CK, bindingVersion: '1.0.m_a', episode: 'e1', requestVersion: 'r1' };
    const key = ownerNeedsAskKey(ask);
    const completion = entry(buildOwnerNeedsCompletion(ask, hlc(1), 4, {
      evidenceHash: SHA, evidenceIds: [], machine: 'm_a', at: iso(T0),
    }), hlc(2));
    const withdrawal = entry(buildOwnerNeedsWithdrawal({
      kind: 'owner-ask-withdrawal', ask, key, coordinator: 'm_a', leaseEpoch: 4,
    }), hlc(3));

    expect(confirmsOwnerNeedsDecision(completion, [completion], [completion])).toBe(true);
    expect(confirmsOwnerNeedsDecision(withdrawal, [withdrawal], [])).toBe(true);
    expect(confirmsOwnerNeedsDecision(completion, [], [completion])).toBe(false);
    expect(confirmsOwnerNeedsDecision(completion, [completion], null)).toBe(false);
    expect(confirmsOwnerNeedsDecision(completion, [completion], [withdrawal])).toBe(false);
    expect(confirmsOwnerNeedsDecision(withdrawal, [withdrawal], [completion])).toBe(false);
    const changed = { ...completion, data: { ...completion.data, evidenceHash: 'b'.repeat(64) } };
    expect(confirmsOwnerNeedsDecision(completion, [completion], [changed])).toBe(false);
  });
});

// ── Project Momentum S12 (docs/specs/project-momentum-s12-states.md §1, §6, §7) ──

describe('ChiefOfStaffStore — S12 linked-progress lifecycle events (§7)', () => {
  const bHlc = hlc(1);
  const lp = (changeKey: string, observedH: number, atH = observedH, node = 'm_a', binding = bHlc) => entry(buildLinkedProgressEvent(CK, binding, { changeKey, firstObservedAt: iso(T0 + observedH * H), attemptKey: null }, iso(T0 + atH * H)), hlc(atH * H + 1, 0, node));
  const raw = (over: Record<string, unknown>) => ({ recordType: 'binding-lifecycle', conversationKey: CK, event: 'linked-progress', bindingHlc: bHlc, by: LINKED_PROGRESS_WRITER, at: iso(T0), changeKey: 'a'.repeat(64), firstObservedAt: iso(T0), attemptKey: null, ...over });

  it('is a known lifecycle event, so it is no longer counted as unknown', () => {
    expect(COS_LIFECYCLE_EVENTS).toContain('linked-progress');
    expect(unknownLifecycleEvents([lp('a'.repeat(64), 1)])).toEqual({});
  });
  it('accepts Momentum\'s own write with its fields, and refuses any other writer', () => {
    expect(chiefOfStaffRecordStoreSchema.validate(raw({}), ctx())).toMatchObject({ event: 'linked-progress', changeKey: 'a'.repeat(64), by: 'project-momentum' });
    expect(chiefOfStaffRecordStoreSchema.validate(raw({ by: 'chief-of-staff' }), ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate(raw({ by: 'owner-tap' }), ctx())).toBeNull();
  });
  it('keeps a copy without its change key (an older build stored only the base fields), and the fold ignores it', () => {
    const kept = chiefOfStaffRecordStoreSchema.validate(raw({ changeKey: undefined, firstObservedAt: undefined, attemptKey: undefined }), ctx());
    expect(kept).toEqual({ recordType: 'binding-lifecycle', conversationKey: CK, event: 'linked-progress', bindingHlc: bHlc, by: 'project-momentum', at: iso(T0) });
    expect(foldLinkedProgress([{ data: { ...kept!, hlc: hlc(5) }, origin: 'm_a' }], CK, null)).toEqual([]);
  });
  it('refuses a malformed change key or first-observed time, and an over-long attempt key', () => {
    expect(chiefOfStaffRecordStoreSchema.validate(raw({ changeKey: 'xyz' }), ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate(raw({ firstObservedAt: 'yesterday' }), ctx())).toBeNull();
    const timestamp = '2026-99-01T00:00:00Z';
    const malformed = raw({ firstObservedAt: timestamp });
    expect(chiefOfStaffRecordStoreSchema.validate(malformed, ctx())).toBeNull();
    expect(buildLinkedProgressEvent(CK, bHlc, { changeKey: 'a'.repeat(64), firstObservedAt: timestamp, attemptKey: null }, iso(T0))(hlc(2), 'm_a')).toBeNull();
    expect(foldLinkedProgress([{ data: malformed, origin: 'm_a' }], CK, bHlc)).toEqual([]);
    expect(chiefOfStaffRecordStoreSchema.validate(raw({ attemptKey: 'k'.repeat(300) }), ctx())).not.toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate(raw({ attemptKey: 'k'.repeat(301) }), ctx())).toBeNull();
  });
  it('equal observations share a key while different observed times both survive replication', () => {
    expect(linkedProgressRecordKey(CK, bHlc, 'a'.repeat(64), iso(T0))).toContain(`:${'a'.repeat(64)}:${T0}`);
    const a = buildLinkedProgressEvent(CK, bHlc, { changeKey: 'a'.repeat(64), firstObservedAt: iso(T0), attemptKey: null }, iso(T0))(hlc(1), 'm_a');
    const b = buildLinkedProgressEvent(CK, bHlc, { changeKey: 'a'.repeat(64), firstObservedAt: iso(T0), attemptKey: null }, iso(T0 + H))(hlc(2, 0, 'm_b'), 'm_b');
    expect(a!.recordKey).toBe(b!.recordKey);
    const later = buildLinkedProgressEvent(CK, bHlc, { changeKey: 'a'.repeat(64), firstObservedAt: iso(T0 + H), attemptKey: null }, iso(T0 + H))(hlc(3, 0, 'm_b'), 'm_b');
    expect(later!.recordKey).not.toBe(a!.recordKey);
    const entries: UnionEntry[] = [{ data: a!, origin: 'm_a' }, { data: later!, origin: 'm_b' }];
    const read = (rows: UnionEntry[]) => foldLinkedProgress([...latestPerKey(rows).values()].map(({ data }) => ({ data, origin: String(data.origin) })), CK, bHlc);
    expect(read(entries)).toEqual([{ changeKey: 'a'.repeat(64), firstObservedAt: iso(T0), attemptKey: null }]);
    expect(read([...entries].reverse())).toEqual(read(entries));
    expect(buildLinkedProgressEvent(CK, bHlc, { changeKey: 'nothex', firstObservedAt: iso(T0), attemptKey: null }, iso(T0))(hlc(1), 'm_a')).toBeNull();
  });
  it('the fold dedupes by change key at the earliest first-observed time, and binds to the current binding', () => {
    const k = 'b'.repeat(64);
    const out = foldLinkedProgress([lp(k, 3, 3, 'm_b'), lp(k, 2, 4, 'm_a'), lp('c'.repeat(64), 5)], CK, bHlc);
    expect(out).toEqual([{ changeKey: k, firstObservedAt: iso(T0 + 2 * H), attemptKey: null }, { changeKey: 'c'.repeat(64), firstObservedAt: iso(T0 + 5 * H), attemptKey: null }]);
    expect(foldLinkedProgress([lp(k, 2)], CK, hlc(99))).toEqual([]); // an older binding's change counts for nothing
  });
});

describe('ChiefOfStaffStore — S12 check-event fields (§1, §6)', () => {
  const base = { recordType: 'check-event', conversationKey: CK, verdict: 'moving', evidenceHash: SHA, evidenceIds: [], progressSeen: false, machine: 'm_a', at: iso(T0) };
  it('keeps a wait facet from its closed list and refuses any other', () => {
    expect(chiefOfStaffRecordStoreSchema.validate({ ...base, waitFacet: 'all-held' }, ctx())).toMatchObject({ waitFacet: 'all-held' });
    expect(chiefOfStaffRecordStoreSchema.validate({ ...base, waitFacet: 'fix-in-progress' }, ctx())).toMatchObject({ waitFacet: 'fix-in-progress' });
    expect(chiefOfStaffRecordStoreSchema.validate({ ...base, waitFacet: 'waiting' }, ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate(base, ctx())).not.toHaveProperty('waitFacet');
  });
  it('bounds progress evidence ids at 256 ids of 128 characters', () => {
    const ids = (n: number, len = 10) => Array.from({ length: n }, (_, i) => `${i}`.padStart(len, 'x'));
    expect(chiefOfStaffRecordStoreSchema.validate({ ...base, progressEvidenceIds: ids(256) }, ctx())).not.toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ ...base, progressEvidenceIds: ids(257) }, ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ ...base, progressEvidenceIds: ids(1, 128) }, ctx())).not.toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ ...base, progressEvidenceIds: ids(1, 129) }, ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ ...base, progressEvidenceTruncated: true }, ctx())).toMatchObject({ progressEvidenceTruncated: true });
    expect(chiefOfStaffRecordStoreSchema.validate({ ...base, progressEvidenceTruncated: 'yes' }, ctx())).toBeNull();
  });
  it('boundProgressEvidenceIds keeps what fits and says when anything did not', () => {
    expect(boundProgressEvidenceIds(['prs:o/r', 'done:a'])).toEqual({ ids: ['prs:o/r', 'done:a'], truncated: false });
    expect(boundProgressEvidenceIds(['ok', 'x'.repeat(129)])).toEqual({ ids: ['ok'], truncated: true });
    expect(boundProgressEvidenceIds(['x'.repeat(128)]).truncated).toBe(false);
    const many = Array.from({ length: 257 }, (_, i) => `id${i}`);
    expect(boundProgressEvidenceIds(many.slice(0, 256))).toMatchObject({ truncated: false });
    expect(boundProgressEvidenceIds(many)).toMatchObject({ truncated: true });
    expect(boundProgressEvidenceIds(many).ids).toHaveLength(256);
  });
});

describe('ChiefOfStaffStore — S12 repeat-wake floor (§7)', () => {
  const bindingHlc = hlc(1);
  const binding = { bindingHlc } as import('../../src/core/ChiefOfStaffStore.js').BindingState;
  const cfg = { checkCadenceHours: 24, maxRestartsWithoutProgress: 3, breakerRestartsPerWeek: 5 };
  const momentum = { floorHours: 1, floorWakesPerWeek: 10 };
  const attempt = (seq: number, h: number) => {
    const k = `${CK}:1:${seq}`;
    return [
      entry(buildIntent({ conversationKey: CK, action: 'restart-inject', leaseEpoch: 1, sequence: seq, claimedAt: iso(T0 + h), machine: 'm_a', holderSignature: 's' }), hlc(h)),
      entry(buildOutcome({ intentKey: k, transition: 'executing', bindingHlc, writer: 'ownership-machine', machine: 'm_b', at: iso(T0 + h + 1) }), hlc(h + 1)),
      entry(buildOutcome({ intentKey: k, transition: 'started', writer: 'ownership-machine', machine: 'm_b', at: iso(T0 + h + 2), runId: `r${seq}` }), hlc(h + 2)),
    ];
  };
  let n = 0;
  const linked = (h: number, seq: number | null = 1) => entry(buildLinkedProgressEvent(CK, hlc(1), { changeKey: (++n).toString(16).padStart(64, '0'), firstObservedAt: iso(T0 + h), attemptKey: seq === null ? null : `${CK}:1:${seq}` }, iso(T0 + h)), hlc(h + 3));
  const now = new Date(T0 + 30 * H);

  it('without Momentum (no floor config) a linked change is ignored: the full cadence holds', () => {
    const st = foldProjectCheckState([...attempt(1, 0), linked(10 * 60_000)], CK, cfg, now);
    expect(st.nextActionAllowedAt).toBe(iso(T0 + 24 * H)); expect(st.floorApplied).toBe(false); expect(st.lastLinkedProgressAt).toBeNull();
  });
  it('with a linked change since the last attempt, the next attempt is allowed one floor after it', () => {
    const st = foldProjectCheckState([...attempt(1, 0), linked(10 * 60_000)], CK, { ...cfg, momentum }, now, binding);
    expect(st.nextActionAllowedAt).toBe(iso(T0 + H)); expect(st.floorApplied).toBe(true); expect(st.restartsWithoutProgress).toBe(0);
  });
  it('no linked change since the last attempt: no floor (the boundary is the attempt itself)', () => {
    const st = foldProjectCheckState([linked(-60_000, null), ...attempt(1, 0)], CK, { ...cfg, momentum }, now, binding);
    expect(st.floorApplied).toBe(false); expect(st.nextActionAllowedAt).toBe(iso(T0 + 24 * H));
  });
  it('a linked change resets restartsWithoutProgress, as progressSeen does', () => {
    const recs = [...attempt(1, 0), ...attempt(2, H), linked(-2 * H, 2)];
    expect(foldProjectCheckState(recs, CK, cfg, now).restartsWithoutProgress).toBe(2);
    expect(foldProjectCheckState(recs, CK, { ...cfg, momentum }, now, binding).restartsWithoutProgress).toBe(0);
  });
  it('a late observation for an older attempt leaves the newer attempt counted under clock skew', () => {
    const rows = [...attempt(1, H), ...attempt(2, 0), linked(3 * H, 1)];
    const fold = (entries: UnionEntry[]) => foldProjectCheckState(entries, CK, { ...cfg, momentum }, now, binding);
    expect(fold(rows)).toMatchObject({ restartsWithoutProgress: 1, restartsInWindow: 1, floorApplied: false });
    expect(fold([...rows].reverse())).toEqual(fold(rows));
  });
  it('after a floor wake with no progress the next attempt waits the full cadence; doubling and the park are unchanged', () => {
    const one = foldProjectCheckState([...attempt(1, 0), linked(10 * 60_000), ...attempt(2, H)], CK, { ...cfg, momentum }, now, binding);
    expect(one.floorApplied).toBe(false); expect(one.nextActionAllowedAt).toBe(iso(T0 + H + 24 * H)); expect(one.floorWakesInWindow).toBe(1);
    const three = foldProjectCheckState([...attempt(1, 0), linked(10 * 60_000), ...attempt(2, H), ...attempt(3, 26 * H), ...attempt(4, 75 * H)], CK, { ...cfg, momentum }, new Date(T0 + 80 * H), binding);
    expect(three.restartsWithoutProgress).toBe(3); expect(three.parked).toBe(true);
  });
  it('a progress-followed attempt never counts toward the weekly breaker', () => {
    const recs: UnionEntry[] = [];
    for (let i = 1; i <= 6; i++) recs.push(...attempt(i, i * 2 * H), linked(i * 2 * H + 30 * 60_000, i));
    expect(foldProjectCheckState(recs, CK, cfg, new Date(T0 + 20 * H), binding).breakerTripped).toBe(true); // without Momentum: as before
    const st = foldProjectCheckState(recs, CK, { ...cfg, momentum }, new Date(T0 + 20 * H), binding);
    expect(st.breakerTripped).toBe(false); expect(st.restartsInWindow).toBe(0); expect(st.parked).toBe(false);
  });
  it('the weekly floor-wake cap: the eleventh floor-shortened wake falls back to the full cadence, and nothing parks', () => {
    const recs: UnionEntry[] = [];
    for (let i = 0; i <= 10; i++) recs.push(...attempt(i + 1, i * 2 * H), linked(i * 2 * H + 30 * 60_000, i + 1));
    const st = foldProjectCheckState(recs, CK, { ...cfg, momentum }, new Date(T0 + 21 * H), binding);
    expect(st.floorWakesInWindow).toBe(10); expect(st.floorApplied).toBe(false);
    expect(st.nextActionAllowedAt).toBe(iso(T0 + 20 * H + 24 * H)); expect(st.parked).toBe(false); expect(st.breakerTripped).toBe(false);
    const under = foldProjectCheckState(recs.slice(0, recs.length - 4), CK, { ...cfg, momentum }, new Date(T0 + 19 * H), binding);
    expect(under.floorWakesInWindow).toBe(9); expect(under.floorApplied).toBe(true);
    expect(foldProjectCheckState(recs.slice(0, 8), CK, { ...cfg, momentum: { floorHours: 1, floorWakesPerWeek: 0 } }, now, binding).floorApplied).toBe(false);
  });
  it('floor-shortened wakes older than 7 days leave the cap', () => {
    const recs: UnionEntry[] = [];
    for (let i = 0; i <= 10; i++) recs.push(...attempt(i + 1, i * 2 * H), linked(i * 2 * H + 30 * 60_000, i + 1));
    expect(foldProjectCheckState(recs, CK, { ...cfg, momentum }, new Date(T0 + 9 * 24 * H), binding).floorWakesInWindow).toBe(0);
  });
  it('the newest check\'s wait facet is reported, and an old facet does not stick', () => {
    const c = (h: number, facet?: 'all-held') => entry(buildCheckEvent({ conversationKey: CK, verdict: 'moving', evidenceHash: SHA, evidenceIds: [], progressSeen: false, machine: 'm_a', at: iso(T0 + h), ...(facet ? { waitFacet: facet } : {}) }), hlc(h));
    expect(foldProjectCheckState([c(0), c(H, 'all-held')], CK, cfg, now).lastWaitFacet).toBe('all-held');
    expect(foldProjectCheckState([c(0, 'all-held'), c(H)], CK, cfg, now).lastWaitFacet).toBeNull();
  });
});
