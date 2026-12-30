// safe-fs-allow: test fixture teardown uses SafeFsExecutor.safeRmSync on tmp dirs only.
/**
 * Tier-3 lifecycle for the Chief of Staff store (docs/specs/chief-of-staff-topic.md §1.2,
 * "Multi-machine posture"): the PRODUCTION replication path, in-process. Machine A emits
 * through the real ReplicatedRecordEmitter (store-flag gated, HLC clock, registry) into a real
 * CoherenceJournal; the stream is applied on machine B through JournalSyncApplier and read back
 * through ReplicatedPeerStreamReader; B's folds equal A's. Then both machines write concurrently
 * (A closes, B edits the binding) and the union folds to the same answer on both sides — the
 * immutable-event design the spec relies on, proven on the substrate rather than asserted.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

import { CoherenceJournal } from '../../src/core/CoherenceJournal.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { ReplicatedRecordEmitter } from '../../src/core/ReplicatedRecordEmitter.js';
import { ReplicatedPeerStreamReader } from '../../src/core/ReplicatedPeerStreamReader.js';
import { JournalSyncApplier } from '../../src/core/JournalSyncApplier.js';
import { HybridLogicalClock } from '../../src/core/HybridLogicalClock.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  CHIEF_OF_STAFF_KIND_REGISTRATION, CHIEF_OF_STAFF_RECORD_KIND, CHIEF_OF_STAFF_STORE_KEY,
  buildNoteSent, noteRecordKey, foldNoteState, buildBindingPut, buildLifecycleEvent, buildIntent, buildOutcome, buildRenewal,
  foldBindingState, foldIntentState, foldTreeState, deriveLeaseExpiry, type UnionEntry,
} from '../../src/core/ChiefOfStaffStore.js';
import * as chiefStore from '../../src/core/ChiefOfStaffStore.js';
import { ChatPlacements } from '../../src/core/ChatPlacements.js';

const CK = 'telegram:141014';
const T0 = Date.parse('2026-11-09T00:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

function machine(root: string, id: string, reg: ReplicatedKindRegistry, enabled: boolean) {
  const dir = path.join(root, id);
  fs.mkdirSync(path.join(dir, 'state', 'sessions'), { recursive: true });
  const journal = new CoherenceJournal({ stateDir: dir, machineId: id, flushIntervalMs: 1_000_000 });
  journal.open(); journal.setReplicatedKindRegistry(reg);
  let t = T0;
  const emitter = new ReplicatedRecordEmitter({
    journal, clock: new HybridLogicalClock({ node: id, now: () => (t += 1000) }), registry: reg,
    origin: id, stores: () => ({ [CHIEF_OF_STAFF_STORE_KEY]: { enabled } }), loadWitness: () => undefined,
  });
  return { id, dir, journal, emitter };
}

function ownEntries(j: CoherenceJournal): UnionEntry[] {
  return j.readTail(CHIEF_OF_STAFF_RECORD_KIND, 1000).entries.map((e) => ({ data: e.data as Record<string, unknown>, origin: String((e.data as Record<string, unknown>).origin ?? '') }));
}

async function peerEntries(dir: string, reg: ReplicatedKindRegistry, selfId: string): Promise<UnionEntry[]> {
  const streams = new ReplicatedPeerStreamReader({ stateDir: dir, registry: reg, selfMachineId: selfId, autoRebuild: false });
  await streams.rebuildWitnessIndexAsync();
  const out: UnionEntry[] = [];
  for (const byOrigin of streams.loadAllOriginRecords(CHIEF_OF_STAFF_STORE_KEY).values()) {
    for (const r of byOrigin) out.push({ data: { ...r.data, recordKey: r.envelope.recordKey, hlc: r.envelope.hlc, op: r.envelope.op, origin: r.origin }, origin: r.origin });
  }
  return out;
}

/** What the running server adds to its own records. */
const { peerUnionEntries } = chiefStore as unknown as { peerUnionEntries?: (streams: ReplicatedPeerStreamReader) => UnionEntry[] };

/** Two machines, each with its own folder: what one writes reaches the other through the real applier and is read by the real reader. */
function twoPlaces(root: string) {
  const reg = new ReplicatedKindRegistry(); reg.register(CHIEF_OF_STAFF_KIND_REGISTRATION);
  let t = T0;
  const place = (id: string) => {
    const dir = path.join(root, id); fs.mkdirSync(path.join(dir, 'state', 'sessions'), { recursive: true });
    const journal = new CoherenceJournal({ stateDir: dir, machineId: id, flushIntervalMs: 1_000_000 });
    journal.open(); journal.setReplicatedKindRegistry(reg);
    const emitter = new ReplicatedRecordEmitter({ journal, clock: new HybridLogicalClock({ node: id, now: () => (t += 1000) }), registry: reg, origin: id, stores: () => ({ [CHIEF_OF_STAFF_STORE_KEY]: { enabled: true } }), loadWitness: () => undefined });
    const streams = new ReplicatedPeerStreamReader({ stateDir: dir, registry: reg, selfMachineId: id, autoRebuild: false });
    const own = () => { journal.flush(); return journal.readKindComplete(CHIEF_OF_STAFF_RECORD_KIND).entries.sort((x, y) => x.seq - y.seq); };
    const newest = () => [...streams.loadAllOriginRecords(CHIEF_OF_STAFF_STORE_KEY).values()].flat().map((r) => ({ data: { ...r.data, recordKey: r.envelope.recordKey, hlc: r.envelope.hlc, op: r.envelope.op, origin: r.origin }, origin: r.origin }));
    const all = (): UnionEntry[] => [...own().map((e) => ({ data: e.data as Record<string, unknown>, origin: id })), ...(peerUnionEntries ? peerUnionEntries(streams) : newest())];
    const chats = new ChatPlacements({ enabled: () => true, holdsLease: () => true, root: () => null, now: () => t, loadComplete: all, emit: (key, build) => ({ outcome: emitter.emit(CHIEF_OF_STAFF_STORE_KEY, key, build).outcome }) });
    chats.connect({ ownerChoices: async () => new Set(), machinesWithout: () => [], registryProjects: () => new Set(['telegram:41', 'telegram:42', 'telegram:43']), projectParents: () => new Map(), mayShow: () => true });
    return { id, dir, journal, own, chats, streams, under: (chat: string) => { const w = foldTreeState(all()).get(chat); return w ? w.parentConversationKey : 'nowhere'; } };
  };
  const a = place('m_a'), b = place('m_b');
  const tell = (from: typeof a, to: typeof a) => new JournalSyncApplier({ stateDir: to.dir, replicatedRegistry: reg }).apply(from.id, [{ kind: CHIEF_OF_STAFF_RECORD_KIND, incarnation: `${from.id}-1`, entries: from.own() }]);
  return { a, b, tell, close: () => { a.journal.close(); b.journal.close(); } };
}

describe('E2E: a move that is taken back looks the same on every machine', () => {
  const CHAT = 'telegram:7', ONE = 'telegram:41', TWO = 'telegram:42', THREE = 'telegram:43', yes = () => true, to = (parent: string) => ({ parent, group: null });
  const row = (parent: string) => [{ chat: CHAT, parent, kind: 'project' as const, basis: 'content' as const }];
  const run = async (body: (f: ReturnType<typeof twoPlaces>) => Promise<void>) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cos-undo-e2e-')), f = twoPlaces(root);
    try { await body(f); } finally { f.close(); SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/e2e/chief-of-staff-store-lifecycle' }); }
  };

  it('the agent placed the chat, the owner moved it and took that back: the other machine shows the agent place too', () => run(async ({ a, b, tell }) => {
    await a.chats.place('first', row(ONE), false);
    expect(await a.chats.ownerPlaces(CHAT, to(TWO), 'move-1', yes)).toBe('saved');
    tell(a, b); expect([a.under(CHAT), b.under(CHAT)]).toEqual([TWO, TWO]);
    expect(await a.chats.ownerUndoes('move-1', yes)).toBe('saved');
    tell(a, b); expect([a.under(CHAT), b.under(CHAT)]).toEqual([ONE, ONE]);
  }));

  it('of two moves the second is taken back: the first stands on the other machine too, and its agent cannot place the chat', () => run(async ({ a, b, tell }) => {
    await a.chats.ownerPlaces(CHAT, to(ONE), 'move-1', yes); await a.chats.ownerPlaces(CHAT, to(TWO), 'move-2', yes);
    expect(await a.chats.ownerUndoes('move-2', yes)).toBe('saved');
    tell(a, b); expect([a.under(CHAT), b.under(CHAT)]).toEqual([ONE, ONE]);
    const tried = await b.chats.place('late', row(THREE), false);
    expect(tried.ok && tried.rows).toEqual([{ chat: CHAT, result: 'skipped', reason: 'owner-decided' }]);
  }));

  it('moved on one machine and taken back on the other, where the agent then places the chat: the move does not come back', () => run(async ({ a, b, tell }) => {
    expect(await b.chats.ownerPlaces(CHAT, to(TWO), 'move-1', yes)).toBe('saved'); tell(b, a);
    expect(await a.chats.ownerUndoes('move-1', yes)).toBe('saved');
    await a.chats.place('after', row(THREE), false);
    tell(a, b); expect([a.under(CHAT), b.under(CHAT)]).toEqual([THREE, THREE]);
  }));

  it('a sealed move that is canceled leaves the same place on the other machine', () => run(async ({ a, b, tell }) => {
    await a.chats.place('first', row(ONE), false);
    expect(await a.chats.ownerMoved(CHAT, TWO, 'sealed-1', new Date(T0 + 900_000).toISOString())).toBe(true);
    expect(await a.chats.ownerCanceled('sealed-1')).toBe(true);
    tell(a, b); expect([a.under(CHAT), b.under(CHAT)]).toEqual([ONE, ONE]);
    // Every other kind of record is given once per machine and key, as before.
    expect(b.streams.loadAllOriginRecords(CHIEF_OF_STAFF_STORE_KEY).get(CHAT)).toHaveLength(1);
  }));

  it('a group the owner named, filled and then removed is gone on both machines, and Undo on the other one brings back title and chats', () => run(async ({ a, b, tell }) => {
    const made = await a.chats.makeGroup({ title: 'Harbour walk', chats: ['telegram:1', 'telegram:2'] });
    if (!made.ok) throw new Error(made.reason);
    const group = a.chats.ownerGroup.bind(a.chats) as (id: string, title: string | null, change: string, may: () => boolean) => Promise<string>;
    expect(await group(made.id, 'Boat trip', 'name-1', yes)).toBe('saved');
    expect(await a.chats.ownerPlaces(CHAT, { parent: null, group: made.id }, 'in-1', yes)).toBe('saved');
    tell(a, b);
    const both = () => [a.chats.groups(), b.chats.groups()], stands = [{ id: made.id, title: 'Boat trip', chats: ['telegram:1', 'telegram:2', CHAT], place: null, owner: true }];
    expect(both()).toEqual([stands, stands]);
    // The other machine knows the removal as the owner's: it wins over the name they gave before and over their chat in the group.
    expect(await group(made.id, null, 'gone-1', yes)).toBe('saved');
    tell(a, b); expect([both(), a.under(CHAT), b.under(CHAT)]).toEqual([[[], []], null, null]);
    expect(b.chats.ownerSaved('gone-1')).toEqual({ chat: null, group: made.id, title: null, takenBack: false, current: true });
    expect(await b.chats.ownerUndoes('gone-1', yes)).toBe('saved');
    tell(b, a); expect(both()).toEqual([stands, stands]);
  }));
});

describe('E2E: Chief of Staff store — production replication path + concurrent-write convergence', () => {
  it('A emits → B applies → both fold identically; then concurrent writes on A and B converge', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cos-lifecycle-e2e-'));
    const reg = new ReplicatedKindRegistry(); reg.register(CHIEF_OF_STAFF_KIND_REGISTRATION);
    const A = machine(root, 'm_a', reg, true);
    const B = machine(root, 'm_b', reg, true);
    try {
      // ── A: binding + intent + outcomes + renewal, through the REAL emitter (flag-gated).
      const binding = { conversationKey: CK, goal: 'Ship it', checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic' as const, text: 'PR merged' }], linked: { repos: ['JKHeadley/instar'] }, confirmedBy: 'owner' as const, confirmedAt: iso(T0) };
      expect(A.emitter.emit(CHIEF_OF_STAFF_STORE_KEY, `binding:${CK}`, buildBindingPut(binding)).outcome).toBe('emitted');
      expect(A.emitter.emit(CHIEF_OF_STAFF_STORE_KEY, `${CK}:1:1`, buildIntent({ conversationKey: CK, action: 'restart-run', leaseEpoch: 1, sequence: 1, claimedAt: iso(T0), machine: 'm_a', holderSignature: 's' })).outcome).toBe('emitted');
      expect(A.emitter.emit(CHIEF_OF_STAFF_STORE_KEY, `${CK}:1:1:outcome:executing`, buildOutcome({ intentKey: `${CK}:1:1`, transition: 'executing', writer: 'ownership-machine', machine: 'm_a', at: iso(T0) })).outcome).toBe('emitted');
      expect(A.emitter.emit(CHIEF_OF_STAFF_STORE_KEY, `${CK}:1:1:outcome:started`, buildOutcome({ intentKey: `${CK}:1:1`, transition: 'started', writer: 'ownership-machine', machine: 'm_a', at: iso(T0), runId: 'run-1' })).outcome).toBe('emitted');
      expect(A.emitter.emit(CHIEF_OF_STAFF_STORE_KEY, 'renewal', buildRenewal({ renewedAt: iso(T0), renewedVia: 'telegram', principal: 'owner:1', machine: 'm_a', machineSignature: 'good' })).outcome).toBe('emitted');
      A.journal.flush();
      const aEntries = ownEntries(A.journal);
      expect(aEntries).toHaveLength(5);

      // ── The flag OFF path emits nothing (dark on the fleet until PR 3 forces it on).
      const dark = machine(root, 'm_dark', reg, false);
      expect(dark.emitter.emit(CHIEF_OF_STAFF_STORE_KEY, `binding:${CK}`, buildBindingPut(binding)).outcome).toBe('disabled');
      dark.journal.flush();
      expect(ownEntries(dark.journal)).toHaveLength(0);
      dark.journal.close();

      // ── B applies A's stream through the production applier and reads it back.
      const applier = new JournalSyncApplier({ stateDir: B.dir, replicatedRegistry: reg });
      const entries = A.journal.readTail(CHIEF_OF_STAFF_RECORD_KIND, 1000).entries.sort((x, y) => x.seq - y.seq);
      const applied = applier.apply('m_a', [{ kind: CHIEF_OF_STAFF_RECORD_KIND, incarnation: 'a-1', entries }]);
      expect(applied.applied).toBe(5);
      const bView = await peerEntries(B.dir, reg, 'm_b');
      expect(bView).toHaveLength(5);

      const bsA = foldBindingState(aEntries).get(CK)!; const bsB = foldBindingState(bView).get(CK)!;
      expect(bsB.confirmed).toBe(true); expect(bsB.closed).toBe(false); expect(bsB.bindingHlc).toEqual(bsA.bindingHlc);
      expect(foldIntentState(bView).get(`${CK}:1:1`)!.state).toBe('started');
      expect(deriveLeaseExpiry(bView, (r) => r.machineSignature === 'good', 72, new Date(T0 + 3_600_000)).live).toBe(true);

      // ── Concurrent writes: A closes against the binding it saw; B (the owner's tap) edits
      // the binding at the same moment. Whichever order the union is read in, the closure is
      // INVALID (its bindingHlc no longer matches the winning binding) — an older verification
      // can never override a concurrent owner edit (§1.2).
      expect(A.emitter.emit(CHIEF_OF_STAFF_STORE_KEY, `lifecycle:${CK}:close`, buildLifecycleEvent(CK, 'closed', bsA.bindingHlc!, 'chief-of-staff', iso(T0 + 60_000))).outcome).toBe('emitted');
      expect(B.emitter.emit(CHIEF_OF_STAFF_STORE_KEY, `binding:${CK}`, buildBindingPut({ ...binding, goal: 'Ship the better thing' })).outcome).toBe('emitted');
      const receipt = { kind: 'stall' as const, at: iso(T0), nonce: 'abc12345', machine: 'm_a', itemKeys: ['a'.repeat(64)] };
      expect(A.emitter.emit(CHIEF_OF_STAFF_STORE_KEY, noteRecordKey(receipt), buildNoteSent(receipt)).outcome).toBe('emitted');
      A.journal.flush(); B.journal.flush();
      const aNew = A.journal.readTail(CHIEF_OF_STAFF_RECORD_KIND, 1000).entries.sort((x, y) => x.seq - y.seq);
      const bNew = B.journal.readTail(CHIEF_OF_STAFF_RECORD_KIND, 1000).entries.sort((x, y) => x.seq - y.seq);
      // Cross-apply so each side holds the full union.
      new JournalSyncApplier({ stateDir: B.dir, replicatedRegistry: reg }).apply('m_a', [{ kind: CHIEF_OF_STAFF_RECORD_KIND, incarnation: 'a-1', entries: aNew }]);
      new JournalSyncApplier({ stateDir: A.dir, replicatedRegistry: reg }).apply('m_b', [{ kind: CHIEF_OF_STAFF_RECORD_KIND, incarnation: 'b-1', entries: bNew }]);
      const unionOnA = [...ownEntries(A.journal), ...(await peerEntries(A.dir, reg, 'm_a'))];
      const unionOnB = [...ownEntries(B.journal), ...(await peerEntries(B.dir, reg, 'm_b'))];
      expect(unionOnB.some(e => e.data.kind === 'stall' && e.data.recordType === 'note')).toBe(true);
      expect(foldNoteState(unionOnB, new Date(T0))).toEqual({ lastNoteAt: null, immediatesLast24h: 0 });
      const viewA = foldBindingState(unionOnA).get(CK)!; const viewB = foldBindingState(unionOnB).get(CK)!;
      expect(viewA.closed).toBe(false); expect(viewB.closed).toBe(false);
      expect((viewA.binding as Record<string, unknown>).goal).toBe('Ship the better thing');
      expect(viewA.bindingHlc).toEqual(viewB.bindingHlc);
      expect(foldIntentState(unionOnA).get(`${CK}:1:1`)!.state).toBe(foldIntentState(unionOnB).get(`${CK}:1:1`)!.state);
    } finally {
      A.journal.close(); B.journal.close();
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/e2e/chief-of-staff-store-lifecycle.test.ts' });
    }
  });
});
