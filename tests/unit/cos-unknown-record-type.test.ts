/**
 * CMT-2419: the Chief of Staff record validator stores and ignores a record type this
 * build does not know, instead of rejecting it. A rejected entry marks the writer's whole
 * peer stream suspect and stops every later batch at that entry (JournalSyncApplier), so
 * a single new record type would freeze all Chief of Staff replication from that writer on
 * every older machine, and on every machine after a rollback.
 */
import { describe, it, expect } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { chiefOfStaffRecordStoreSchema, buildBindingPut, buildProjectPriorityPut, foldBindingState, foldProjectPriorities, latestPerKey, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import { boundProjects } from '../../src/core/ChiefOfStaffLoop.js';

const CK = 'telegram:102965';
let dropped = 0;
const ctx = () => ({ countDroppedField: () => { dropped++; }, countJailReject: () => {} });

class FakeJournal {
  entries: UnionEntry[] = []; clock = 1;
  emit(origin: string) {
    return (recordKey: string, build: (hlc: HlcTimestamp, origin: string) => Record<string, unknown> | null) => {
      const hlc: HlcTimestamp = { physical: ++this.clock, logical: 0, node: origin };
      const data = build(hlc, origin); if (!data) return 'dropped';
      const v = chiefOfStaffRecordStoreSchema.validate({ recordKey, ...data }, ctx()); if (!v) return 'dropped:schema';
      this.entries.push({ data: { ...v, recordKey, hlc, op: 'put', origin }, origin }); return 'emitted';
    };
  }
}

function bind(j: FakeJournal) {
  return j.emit('m_a')(`binding:${CK}`, buildBindingPut({ conversationKey: CK, goal: 'Instar 2.0', checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }], linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: '2026-11-16T07:00:00.000Z' } as never));
}

describe('Chief of Staff validator: an unknown record type is stored and ignored', () => {
  it('keeps a bounded unknown type as a minimal record, so an older machine does not reject it', () => {
    dropped = 0;
    const v = chiefOfStaffRecordStoreSchema.validate({ recordType: 'roster-inventory', recordKey: 'roster-inventory:2026-11-29:r1:0', conversationKey: CK, goal: 'x', runId: 'r1', chunkIndex: 0 }, ctx());
    expect(v).toEqual({ recordType: 'roster-inventory' });
    expect(dropped).toBeGreaterThan(0); // known fields the old build cannot interpret are counted, not kept
  });

  it('still rejects a record type that is not a bounded lower-case name', () => {
    for (const recordType of ['Roster', 'roster_inventory', 'roster-', '-x', 'a'.repeat(65), '', 7, null, undefined]) {
      expect(chiefOfStaffRecordStoreSchema.validate({ recordType, recordKey: `${String(recordType)}:1`, conversationKey: CK }, ctx())).toBeNull();
    }
  });

  it('known record types are validated exactly as before', () => {
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'binding', conversationKey: 'not a key', goal: 'g' }, ctx())).toBeNull();
    const j = new FakeJournal();
    expect(bind(j)).toBe('emitted');
  });

  it('every fold ignores an unknown record type: bindings and bound projects are unchanged', () => {
    const plain = new FakeJournal(); bind(plain);
    const mixed = new FakeJournal(); bind(mixed);
    expect(mixed.emit('m_b')('roster-inventory:2026-11-29:r1:0', () => ({ recordType: 'roster-inventory', registryMachine: 'm_b', rows: [] }))).toBe('emitted');
    expect(mixed.entries).toHaveLength(2);
    const strip = (m: Map<string, unknown>) => JSON.parse(JSON.stringify([...m.entries()], (k, v) => (k === 'hlc' || k === 'bindingHlc' || k === 'physical' ? undefined : v)));
    expect(strip(foldBindingState(mixed.entries))).toEqual(strip(foldBindingState(plain.entries)));
    expect(boundProjects(mixed.entries).map((p) => p.conversationKey)).toEqual(boundProjects(plain.entries).map((p) => p.conversationKey));
  });

  it('an unknown record cannot take a known record\'s key: it must be namespaced by its own, non-reserved type', () => {
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'future-thing', recordKey: `binding:${CK}` }, ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'future-thing', recordKey: CK }, ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'future-thing' }, ctx())).toBeNull();
    for (const reserved of ['telegram', 'lifecycle', 'check', 'cos-settle', 'owner-ask-completion']) {
      expect(chiefOfStaffRecordStoreSchema.validate({ recordType: reserved, recordKey: `${reserved}:${CK}` }, ctx())).toBeNull();
    }
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'future-thing', recordKey: 'future-thing:1' }, ctx())).toEqual({ recordType: 'future-thing' });
  });

  it('a newer unknown record at a binding key never hides the binding in any merge', () => {
    const j = new FakeJournal(); bind(j);
    const known = j.entries[0];
    // Inject directly, as a stored peer entry would arrive, with a newer HLC at the same key.
    j.entries.push({ data: { recordType: 'future-thing', recordKey: known.data.recordKey, hlc: { physical: 999, logical: 0, node: 'm_b' }, op: 'put', origin: 'm_b' }, origin: 'm_b' });
    expect(latestPerKey(j.entries).get(String(known.data.recordKey))?.data.recordType).toBe('binding');
    expect(boundProjects(j.entries).map((p) => p.conversationKey)).toEqual([CK]);
  });

  it('a builder\'s own record type cannot be overridden by its input', () => {
    const data = buildBindingPut({ conversationKey: CK, goal: 'g', checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }], linked: {}, recordType: 'bindng' } as never)({ physical: 1, logical: 0, node: 'm_a' }, 'm_a');
    expect(data?.recordType).toBe('binding');
  });

  it('a known record or a delete in an unknown namespace is rejected as malformed, so no unknown put can share its key', () => {
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'tree', recordKey: 'future-thing:1', conversationKey: 'telegram:555', parentConversationKey: null, op: 'put' }, ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'binding-lifecycle', recordKey: 'future-thing:1', op: 'put', conversationKey: CK, event: 'owner-pause', bindingHlc: { physical: 1, logical: 0, node: 'm_a' }, at: '2026-11-28T00:00:00.000Z', by: 'owner-tap' }, ctx())).toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'future-thing', recordKey: 'future-thing:1', op: 'delete' }, ctx())).toBeNull();
    // Known records under reserved prefixes, conversation keys and date keys are untouched.
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'tree', recordKey: 'telegram:555', conversationKey: 'telegram:555', parentConversationKey: null, op: 'put' }, ctx())).not.toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'tree', recordKey: 'telegram:555', op: 'delete' }, ctx())).not.toBeNull();
  });

  it('an owner priority record keeps its own reserved namespace: it validates, folds, and an unknown type cannot claim it', () => {
    const data = buildProjectPriorityPut({ conversationKey: CK, priority: 'high', confirmedBy: 'owner', confirmedAt: '2026-11-29T00:00:00.000Z' })({ physical: 1, logical: 0, node: 'm_a' }, 'm_a');
    expect(data).not.toBeNull();
    expect(chiefOfStaffRecordStoreSchema.validate(data as never, ctx())).not.toBeNull();
    expect(foldProjectPriorities([{ data: data as never, origin: 'm_a' }]).get(CK)?.priority).toBe('high');
    expect(chiefOfStaffRecordStoreSchema.validate({ recordType: 'future-thing', recordKey: `priority:${CK}` }, ctx())).toBeNull();
  });

  it('a recordType that cannot be turned into text is rejected cleanly, never thrown', () => {
    for (const recordType of [{ toString: null }, { toString: 1 }, ['a'], {}]) {
      expect(() => chiefOfStaffRecordStoreSchema.validate({ recordType, recordKey: 'x:1', op: 'put' } as never, ctx())).not.toThrow();
      expect(chiefOfStaffRecordStoreSchema.validate({ recordType, recordKey: 'x:1', op: 'put' } as never, ctx())).toBeNull();
      expect(() => latestPerKey([{ data: { recordType, recordKey: 'x:1', hlc: { physical: 1, logical: 0, node: 'm_a' }, op: 'put' } as never, origin: 'm_a' }])).not.toThrow();
    }
  });
});
