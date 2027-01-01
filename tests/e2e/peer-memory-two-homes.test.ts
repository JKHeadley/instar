// safe-fs-allow: test fixture teardown uses SafeFsExecutor.safeRmSync on tmp dirs only.
/**
 * E2E: what one machine of the agent knows about its person is there at the session start of another
 * machine. Two homes with the real journal between them; machine B answers through its real routes.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

import { CoherenceJournal } from '../../src/core/CoherenceJournal.js';
import { JournalSyncApplier } from '../../src/core/JournalSyncApplier.js';
import { ReplicatedPeerStreamReader } from '../../src/core/ReplicatedPeerStreamReader.js';
import { ReplicatedRecordEmitter } from '../../src/core/ReplicatedRecordEmitter.js';
import { ReplicatedStoreReader } from '../../src/core/ReplicatedStoreReader.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { ConflictStore } from '../../src/core/ConflictStore.js';
import { DroppedOriginRegistry } from '../../src/core/RollbackUnmerge.js';
import { HybridLogicalClock } from '../../src/core/HybridLogicalClock.js';
import { PreferencesManager } from '../../src/core/PreferencesManager.js';
import { PREF_KIND_REGISTRATION, PREF_RECORD_KIND, PREF_STORE_KEY, prefTierOf, buildPrefRecordData } from '../../src/core/PreferencesReplicatedStore.js';
import { TOPIC_OPERATOR_KIND_REGISTRATION, TOPIC_OPERATOR_RECORD_KIND, TOPIC_OPERATOR_STORE_KEY, buildTopicOperatorRecordData, buildTopicOperatorTombstoneData, deriveTopicOperatorRecordKey } from '../../src/core/TopicOperatorReplicatedStore.js';
import { TOPIC_NAMES_KIND_REGISTRATION, TOPIC_NAMES_STORE_KEY, TOPIC_NAME_RECORD_KIND, buildTopicNameRecordData, deriveTopicNameRecordKey } from '../../src/messaging/TelegramTopicNameReplication.js';
import { TopicOperatorStore } from '../../src/users/TopicOperatorStore.js';
import { announceWithdrawnPreferences, peerOperatorContext, readOtherMachines, readPreferenceRecords, type PeerMemoryDeps } from '../../src/core/PeerMemoryReads.js';
import { EvolutionManager } from '../../src/core/EvolutionManager.js';
import { KnowledgeManager } from '../../src/knowledge/KnowledgeManager.js';
import { LEARNING_KIND_REGISTRATION, LEARNING_RECORD_KIND, LEARNING_STORE_KEY, buildLearningRecordData, buildLearningTombstoneData, deriveLearningRecordKey } from '../../src/core/LearningsReplicatedStore.js';
import { EVOLUTION_ACTION_KIND_REGISTRATION, EVOLUTION_ACTION_RECORD_KIND, EVOLUTION_ACTION_STORE_KEY, buildEvolutionActionRecordData, deriveEvolutionActionRecordKey } from '../../src/core/EvolutionActionsReplicatedStore.js';
import { KNOWLEDGE_KIND_REGISTRATION, KNOWLEDGE_RECORD_KIND, KNOWLEDGE_STORE_KEY, buildKnowledgeRecordData, deriveKnowledgeRecordKey } from '../../src/core/KnowledgeReplicatedStore.js';
import type { ActionItem, LearningEntry } from '../../src/core/types.js';
import { createRoutes } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const CHAT = '-1000000000001';
const KINDS = [PREF_RECORD_KIND, TOPIC_OPERATOR_RECORD_KIND, TOPIC_NAME_RECORD_KIND, LEARNING_RECORD_KIND, EVOLUTION_ACTION_RECORD_KIND, KNOWLEDGE_RECORD_KIND];

function makeMachine(id: string, active: () => string[]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `peer-memory-${id}-`));
  const registry = new ReplicatedKindRegistry();
  for (const k of [PREF_KIND_REGISTRATION, TOPIC_OPERATOR_KIND_REGISTRATION, TOPIC_NAMES_KIND_REGISTRATION, LEARNING_KIND_REGISTRATION, EVOLUTION_ACTION_KIND_REGISTRATION, KNOWLEDGE_KIND_REGISTRATION]) registry.register(k);
  const journal = new CoherenceJournal({ stateDir: dir, machineId: id, flushIntervalMs: 1_000_000 });
  journal.open();
  journal.setReplicatedKindRegistry(registry);
  const applier = new JournalSyncApplier({ stateDir: dir, replicatedRegistry: registry });
  const reader = new ReplicatedPeerStreamReader({ stateDir: dir, registry, selfMachineId: id });
  const stores = { preferences: { enabled: true }, topicOperator: { enabled: true }, telegramTopicNames: { enabled: true }, learnings: { enabled: true }, evolutionActions: { enabled: true }, knowledge: { enabled: true } };
  const emitter = new ReplicatedRecordEmitter({
    journal, clock: new HybridLogicalClock({ node: id, now: () => Date.now() }), registry, origin: id,
    stores: () => stores as never, loadWitness: (s, k) => reader.loadWitness(s, k),
  });
  const prefs = new PreferencesManager(dir);
  prefs.setReplicationEmitter({ emitPut: (entry) => { emitter.emit(PREF_STORE_KEY, entry.dedupeKey, (hlc, origin, observed) => buildPrefRecordData({ entry, hlc, op: 'put', origin, observed })); } });
  const ops = new TopicOperatorStore(dir);
  ops.setOperatorReplicationEmitter({ emitPut: (topicId, record) => { emitter.emit(TOPIC_OPERATOR_STORE_KEY, deriveTopicOperatorRecordKey(topicId, record.uid), (hlc, origin, observed) => buildTopicOperatorRecordData({ topicId, record, hlc, origin, observed })); } });
  const evolution = new EvolutionManager({ stateDir: dir });
  const putAction = (record: ActionItem): void => { emitter.emit(EVOLUTION_ACTION_STORE_KEY, deriveEvolutionActionRecordKey(record.title, record.commitTo, record.createdAt), (hlc, origin, observed) => buildEvolutionActionRecordData({ record, hlc, origin, observed })); };
  evolution.setLearningReplicationEmitter({
    emitPut: (record: LearningEntry) => { emitter.emit(LEARNING_STORE_KEY, deriveLearningRecordKey(record.title, record.category, record.source), (hlc, origin, observed) => buildLearningRecordData({ record, hlc, origin, observed })); },
    emitDelete: () => undefined,
  });
  evolution.setEvolutionActionReplicationEmitter({ emitPut: putAction, emitDelete: () => undefined });
  const knowledge = new KnowledgeManager(dir);
  knowledge.setKnowledgeReplicationEmitter({
    emitPut: (record) => { emitter.emit(KNOWLEDGE_STORE_KEY, deriveKnowledgeRecordKey(record.title, record.url, record.type), (hlc, origin, observed) => buildKnowledgeRecordData({ record, hlc, origin, observed })); },
    emitDelete: () => undefined,
  });
  const deps: PeerMemoryDeps = { streams: () => reader, activePeers: () => new Set(active().filter((m) => m !== id)) };
  const records = (s: string) => (s === PREF_STORE_KEY ? readPreferenceRecords(id, prefs.getAllForSync(), deps, prefs.read().removed) : new Map());
  const preferencesUnionReader = new ReplicatedStoreReader({
    registry, stores: stores as never, tierOf: prefTierOf, loadAllOriginRecords: records,
    loadOriginRecords: (s, k) => records(s).get(k) ?? [], listRecordKeys: (s) => [...records(s).keys()],
    droppedOrigins: new DroppedOriginRegistry({ stateDir: dir }), conflictStore: new ConflictStore({ stateDir: dir, now: () => new Date() }),
  });
  return {
    id, dir, journal, applier, reader, emitter, prefs, ops, evolution, putAction, knowledge, preferencesUnionReader, deps,
    bind: (topicId: number, uid: string, name: string) => ops.setAuthenticatedOperator(topicId, { platform: 'telegram', uid, displayName: name },
      { kind: 'authenticated-inbound', ingress: 'telegram-polling', authorization: 'telegram-is-authorized-sender', senderUid: uid, messageId: `tg-${topicId}` }),
    unbind: (topicId: number, uid: string) => emitter.emit(TOPIC_OPERATOR_STORE_KEY, deriveTopicOperatorRecordKey(topicId, uid),
      (hlc, origin, observed) => buildTopicOperatorTombstoneData({ topicId, uid, deletedAt: new Date().toISOString(), hlc, origin, observed })),
    nameTopic: (topicId: number, chat = CHAT) => {
      const row = { eventId: `00000000-0000-4000-8000-${String(topicId).padStart(12, '0')}`, chat, topicId, name: 'A conversation', atMs: 1_790_000_000_000, source: 'rename' as const };
      emitter.emit(TOPIC_NAMES_STORE_KEY, deriveTopicNameRecordKey(row.eventId), buildTopicNameRecordData(row));
    },
    forget: (dedupeKey: string) => {
      const file = path.join(dir, 'preferences.json');
      const store = JSON.parse(fs.readFileSync(file, 'utf-8'));
      store.preferences = store.preferences.filter((p: { dedupeKey: string }) => p.dedupeKey !== dedupeKey);
      fs.writeFileSync(file, JSON.stringify(store));
    },
    start: () => announceWithdrawnPreferences({
      readFile: () => fs.readFileSync(path.join(dir, 'preferences.json'), 'utf-8'), loadOwn: () => reader.loadOwnOriginRecordsAsync(PREF_STORE_KEY),
      emit: (k, build) => { emitter.emit(PREF_STORE_KEY, k, build); }, now: () => new Date(),
    }),
  };
}
type Machine = ReturnType<typeof makeMachine>;

function send(from: Machine, to: Machine): void {
  from.journal.flush();
  for (const kind of KINDS) {
    const batch = from.applier.buildServeBatch(kind as never, 0, from.id);
    if (batch.entries.length > 0) to.applier.apply(from.id, [batch]);
  }
}

describe('what one machine knows about its person reaches the session start of another', () => {
  let provider: (() => never) | undefined;
  let active: string[], a: Machine, b: Machine, c: Machine, server: Server, url: string;

  beforeEach(async () => {
    active = ['m_a', 'm_b', 'm_c']; provider = undefined;
    a = makeMachine('m_a', () => active); b = makeMachine('m_b', () => active); c = makeMachine('m_c', () => active);
    const config = { authToken: 'test', stateDir: b.dir, port: 0, developmentAgent: true, monitoring: { correctionLearning: { enabled: true } }, multiMachine: { stateSync: { preferences: { enabled: true }, topicOperator: { enabled: true } } } };
    const app = express();
    app.use(express.json());
    app.use(createRoutes({
      config, stateDir: b.dir, meshSelfId: b.id, topicOperatorStore: b.ops, preferencesUnionReader: b.preferencesUnionReader, replicatedRecordEmitter: b.emitter,
      peerOperatorContext: (topicId: string) => peerOperatorContext(topicId, CHAT, b.deps),
      evolution: b.evolution, otherMachines: (store: string, wanted: (data: Record<string, unknown>) => boolean) => provider?.() ?? readOtherMachines(store, b.id, { streams: () => b.reader, activePeers: b.deps.activePeers }, wanted),
    } as never));
    server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterEach(async () => {
    await new Promise((r) => server.close(r));
    for (const m of [a, b, c]) {
      m.journal.close();
      SafeFsExecutor.safeRmSync(m.dir, { recursive: true, force: true, operation: 'tests/e2e/peer-memory-two-homes.test.ts' });
    }
  });
  const wishes = async () => (await (await fetch(`${url}/preferences/session-context`)).json()) as { present: boolean; block: string };
  const owner = async (topicId: number) => (await (await fetch(`${url}/topic-operator/session-context?topicId=${topicId}`)).json()) as { present: boolean; block?: string };

  const ask = async (route: string): Promise<Record<string, unknown>> => {
    const answer = await fetch(`${url}${route}`);
    expect(answer.status, route).toBe(200);
    return answer.json() as Promise<Record<string, unknown>>;
  };
  const lesson = (m: Machine, title: string, category = 'ops') => m.evolution.addLearning({ title, category, description: `${title} in full.`, source: { discoveredAt: '2026-01-01T00:00:00.000Z' } });

  it('B answers a question for learnings with its own list and beside it what A learned, by the same filter', async () => {
    const own = lesson(b, 'Own lesson');
    lesson(a, 'Lesson of A'); lesson(a, 'Other field', 'design');
    send(a, b); send(c, b);
    expect(await ask('/evolution/learnings?category=ops')).toEqual({
      learnings: [JSON.parse(JSON.stringify(own))],
      otherMachines: {
        records: [{ title: 'Lesson of A', category: 'ops', description: 'Lesson of A in full.', source: { discoveredAt: '2026-01-01T00:00:00.000Z' }, applied: false, tags: [], machine: 'm_a' }],
        total: 1, missing: ['m_c'], // C has sent nothing yet: named, not taken for "nothing there"
      },
    });
  });

  it('an action finished on A is seen as finished on B, which still lists it as open', async () => {
    const action = a.evolution.addAction({ title: 'Check the backup', description: 'Once.' });
    fs.mkdirSync(path.join(b.dir, 'state', 'evolution'), { recursive: true });
    fs.copyFileSync(path.join(a.dir, 'state', 'evolution', 'action-queue.json'), path.join(b.dir, 'state', 'evolution', 'action-queue.json'));
    b.putAction(action); b.journal.flush();
    send(a, b);
    await new Promise((r) => setTimeout(r, 5));
    b.putAction(action); b.journal.flush();
    expect(await ask('/evolution/actions?status=pending')).toMatchObject({ actions: [{ title: 'Check the backup' }], otherMachines: { records: [], total: 0 } });
    await new Promise((r) => setTimeout(r, 5));
    a.evolution.updateAction(action.id, { status: 'completed', resolution: 'Done.' });
    send(a, b);
    expect(await ask('/evolution/actions?status=pending')).toMatchObject({
      actions: [{ status: 'pending' }], otherMachines: { records: [{ title: 'Check the backup', status: 'completed', resolution: 'Done.', machine: 'm_a' }], total: 1 },
    });
  });

  it('a record its machine deleted, or of a machine no longer active, is not shown, and that machine is not named', async () => {
    const gone = lesson(a, 'Withdrawn lesson'); lesson(a, 'Kept lesson'); lesson(c, 'Lesson of C');
    await new Promise((r) => setTimeout(r, 5));
    a.emitter.emit(LEARNING_STORE_KEY, deriveLearningRecordKey(gone.title, gone.category, gone.source), (hlc, origin, observed) => buildLearningTombstoneData({ title: gone.title, category: gone.category, source: gone.source, hlc, origin, deletedAt: new Date().toISOString(), observed }));
    send(a, b); send(c, b);
    active = ['m_a', 'm_b'];
    expect(await ask('/evolution/learnings')).toMatchObject({ learnings: [], otherMachines: { records: [{ title: 'Kept lesson', machine: 'm_a' }], total: 1, missing: [] } });
  });

  it('a long list is cut to the newest and says how many there are', async () => {
    // From two machines: one alone may write 100 records in one go, the journal slows it down after that.
    for (let i = 0; i < 55; i++) { lesson(a, `Lesson ${i}`); lesson(c, `Other lesson ${i}`); }
    send(a, b); send(c, b);
    const { otherMachines } = await ask('/evolution/learnings') as { otherMachines?: { records: unknown[]; total: number } };
    expect([otherMachines?.records.length, otherMachines?.total]).toEqual([100, 110]);
  });

  it('a damaged copy or machine list leaves the own list whole, and no text of a record in the log', async () => {
    lesson(b, 'Own lesson'); lesson(a, 'Lesson of A');
    send(a, b); send(c, b);
    active = ['m_a', 'm_b'];
    fs.appendFileSync(path.join(b.dir, 'state', 'coherence-journal', 'peers', `m_a.${LEARNING_RECORD_KIND}.jsonl`), '{ broken\n');
    expect(await ask('/evolution/learnings')).toMatchObject({ learnings: [{ title: 'Own lesson' }], otherMachines: { records: [{ title: 'Lesson of A' }], missing: ['m_a'] } });
    b.deps.activePeers = () => { throw new Error('Lesson of A'); };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const body = await ask('/evolution/learnings');
    const said = warn.mock.calls.flat().join(' ');
    warn.mockRestore();
    expect(body).toMatchObject({ learnings: [{ title: 'Own lesson' }] });
    expect(body).not.toHaveProperty('otherMachines');
    expect(said).toContain('learnings: the other machines are left out (Error)');
    expect(said).not.toContain('Lesson of A');
  });

  it('the list of knowledge sources names those of A, without their text or file', async () => {
    b.knowledge.ingest('Own text.', { title: 'Own source', type: 'doc', tags: ['x'] });
    a.knowledge.ingest('Text that stays on A.', { title: 'Source of A', type: 'doc', tags: ['x'], summary: 'What it says.' });
    a.knowledge.ingest('Another.', { title: 'Untagged source', type: 'doc' });
    send(a, b);
    const body = await ask('/knowledge/catalog?tag=x');
    expect(body).toMatchObject({ sources: [{ title: 'Own source' }], otherMachines: { records: [{ title: 'Source of A', summary: 'What it says.', machine: 'm_a' }], total: 1 } });
    const { records } = body.otherMachines as { records: Array<Record<string, unknown>> };
    const fields = ['ingestedAt', 'summary', 'tags', 'title', 'type', 'url', 'wordCount'];
    expect(Object.keys(records[0]).sort()).toEqual([...fields, 'machine'].sort());
    expect(Object.keys((body.sources as object[])[0]).sort()).toEqual(fields);
  });

  it('a machine dropped while the copies are read is neither shown nor named', async () => {
    lesson(a, 'Lesson of A'); lesson(c, 'Lesson of C');
    send(a, b); send(c, b);
    let asked = 0;
    b.deps.activePeers = () => new Set(asked++ === 0 ? ['m_a', 'm_c', 'm_new'] : ['m_a']);
    expect(await ask('/evolution/learnings')).toEqual({ learnings: [], otherMachines: { records: [expect.objectContaining({ title: 'Lesson of A' })], total: 1, missing: [] } });
  });

  it('with its own stream damaged, B shows no older copy as news and says that the others are unknown', async () => {
    lesson(b, 'Own lesson'); b.journal.flush(); lesson(a, 'Lesson of A');
    send(a, b);
    fs.appendFileSync(path.join(b.dir, 'state', 'coherence-journal', `m_b.${LEARNING_RECORD_KIND}.jsonl`), '{ broken\n');
    expect(await ask('/evolution/learnings')).toMatchObject({ learnings: [{ title: 'Own lesson' }], otherMachines: { records: [], total: 0, missing: ['m_a', 'm_c'] } });
  });

  it.each([['throws', () => { throw new Error('off'); }], ['fails later', () => Promise.reject(new Error('off')) as never]])('a reader that %s leaves the own list answered', async (_how, fail) => {
    lesson(b, 'Own lesson');
    provider = fail as () => never;
    const body = await ask('/evolution/learnings');
    expect(body).toMatchObject({ learnings: [{ title: 'Own lesson' }] });
    expect(body).not.toHaveProperty('otherMachines');
  });

  it('a wish learned on A stands in the session start of B', async () => {
    a.prefs.recordPreference({ learning: 'Lead with the outcome.', dedupeKey: 'outcome-first', confidence: 0.9 });
    send(a, b);
    const body = await wishes();
    expect(body.present).toBe(true);
    expect(body.block).toContain('Lead with the outcome.');
  });

  it('a wish both machines learned appears once, in the words recorded last, on both, and opens no conflict', async () => {
    b.prefs.recordPreference({ learning: 'Keep sentences short.', dedupeKey: 'short', confidence: 0.9 });
    b.prefs.recordPreference({ learning: 'Lead with the outcome.', dedupeKey: 'outcome-first', confidence: 0.9 });
    a.prefs.recordPreference({ learning: 'The outcome comes last.', dedupeKey: 'outcome-first', confidence: 0.9 });
    await new Promise((r) => setTimeout(r, 5));
    a.prefs.recordPreference({ learning: 'Short sentences please.', dedupeKey: 'short', confidence: 0.9 });
    b.prefs.recordPreference({ learning: 'The outcome comes first.', dedupeKey: 'outcome-first', confidence: 0.9 });
    send(a, b); send(b, a);
    const body = await wishes();
    expect(body.block).toContain('Short sentences please.');
    expect(body.block).not.toContain('Keep sentences short.');
    expect(body.block).toContain('The outcome comes first.');
    for (const m of [a, b]) {
      const read = m.preferencesUnionReader.readAll(PREF_STORE_KEY);
      expect([...read].map(([k, r]) => [k, r.value!.data.learning, r.conflict]).sort()).toEqual([['outcome-first', 'The outcome comes first.', null], ['short', 'Short sentences please.', null]]);
    }
  });

  it('a wish withdrawn on A is gone on B too, also where B had learned it itself', async () => {
    for (const m of [a, b]) m.prefs.recordPreference({ learning: 'Use many symbols.', dedupeKey: 'symbols', confidence: 0.9 });
    a.prefs.recordPreference({ learning: 'Lead with the outcome.', dedupeKey: 'outcome-first', confidence: 0.9 });
    send(a, b);
    expect((await wishes()).block).toContain('Use many symbols.');
    a.forget('symbols');
    expect(await a.start()).toBe(1);
    send(a, b);
    const body = await wishes();
    expect(body.block).not.toContain('Use many symbols.');
    expect(body.block).not.toContain('withdrawn');
    expect(body.block).toContain('Lead with the outcome.');
    expect(await a.start()).toBe(0); // told once
  });

  it('a wish withdrawn on B does not come back from A', async () => {
    b.prefs.recordPreference({ learning: 'Use many symbols.', dedupeKey: 'symbols', confidence: 0.9 });
    b.prefs.recordPreference({ learning: 'Keep sentences short.', dedupeKey: 'short', confidence: 0.9 });
    a.prefs.recordPreference({ learning: 'Use many symbols.', dedupeKey: 'symbols', confidence: 0.9 });
    b.journal.flush(); // written within moments in use; here the interval is long, and B must know it once held the wish
    b.forget('symbols');
    send(a, b);
    expect((await wishes()).block).not.toContain('Use many symbols.');
  });

  it('removing a peer wish hides it before flush and sends the withdrawal without restarting', async () => {
    a.prefs.recordPreference({ learning: 'Put shells first.', dedupeKey: 'shells', recordedAt: '2026-01-01T00:00:00.000Z' });
    send(a, b);
    expect((await wishes()).block).toContain('Put shells first.');
    await fetch(`${url}/preferences/shells`, { method: 'DELETE' });
    expect((await wishes()).block).not.toContain('Put shells first.');
    send(b, a);
    expect(a.preferencesUnionReader.readAll(PREF_STORE_KEY).has('shells')).toBe(false);
    expect(a.prefs.read().preferences).toHaveLength(1);
    await new Promise(resolve => setTimeout(resolve, 5));
    a.prefs.recordPreference({ learning: 'Delayed shell order.', dedupeKey: 'shells', recordedAt: '2026-01-02T00:00:00.000Z' });
    send(a, b);
    expect((await wishes()).block).not.toContain('Delayed shell order.');
    expect(a.preferencesUnionReader.readAll(PREF_STORE_KEY).has('shells')).toBe(false);
    const recordedAt = new Date().toISOString();
    a.prefs.recordPreference({ learning: 'Put shells last.', dedupeKey: 'shells', recordedAt });
    send(a, b);
    expect((await wishes()).block).toContain('Put shells last.');
    // A third machine's old wording arrives last: it neither comes back nor hides the new one.
    await new Promise(resolve => setTimeout(resolve, 5));
    c.prefs.recordPreference({ learning: 'Forgotten shell order.', dedupeKey: 'shells', recordedAt: '2026-01-03T00:00:00.000Z' });
    send(c, b);
    const after = (await wishes()).block;
    expect(after).toContain('Put shells last.');
    expect(after).not.toContain('Forgotten shell order.');
  });

  it('a missing or broken file withdraws nothing', async () => {
    a.prefs.recordPreference({ learning: 'Lead with the outcome.', dedupeKey: 'outcome-first', confidence: 0.9 });
    a.journal.flush();
    const file = path.join(a.dir, 'preferences.json');
    for (const text of ['{ broken', '{}', '{"preferences":[]}']) { fs.writeFileSync(file, text); expect(await a.start()).toBe(0); }
    SafeFsExecutor.safeUnlinkSync(file, { operation: 'tests/e2e/peer-memory-two-homes.test.ts' });
    expect(await a.start()).toBe(0);
  });

  it('a lost file that starts anew withdraws nothing, however many wishes it holds later', async () => {
    const at = (n: number) => new Date(Date.UTC(2026, 0, n)).toISOString();
    for (const n of [1, 2, 3]) a.prefs.recordPreference({ learning: `Old wish ${n}.`, dedupeKey: `old-${n}`, confidence: 0.9, recordedAt: at(n) });
    a.journal.flush();
    const file = path.join(a.dir, 'preferences.json');
    SafeFsExecutor.safeUnlinkSync(file, { operation: 'tests/e2e/peer-memory-two-homes.test.ts' });
    for (const n of [5, 6, 7, 8]) {
      a.prefs.recordPreference({ learning: `New wish ${n}.`, dedupeKey: `new-${n}`, confidence: 0.9, recordedAt: at(n) });
      a.journal.flush();
      expect(await a.start()).toBe(0);
    }
    // The same for a file from before the field: its oldest wish says how far back it reaches.
    const store = JSON.parse(fs.readFileSync(file, 'utf-8'));
    delete store.startedAt;
    fs.writeFileSync(file, JSON.stringify(store));
    expect(await a.start()).toBe(0);
    a.forget('new-7');
    expect(await a.start()).toBe(1);
  });

  it('taking back the oldest wish, and then the last one, is passed on', async () => {
    for (const k of ['first', 'second']) a.prefs.recordPreference({ learning: `Wish ${k}.`, dedupeKey: k, confidence: 0.9 });
    for (const k of ['first', 'second']) { a.journal.flush(); a.forget(k); expect(await a.start()).toBe(1); }
    send(a, b);
    expect((await wishes()).present).toBe(false);
  });

  it('a wish saved while the server starts is not taken for a withdrawn one', async () => {
    a.prefs.recordPreference({ learning: 'Lead with the outcome.', dedupeKey: 'outcome-first', confidence: 0.9 });
    const told = await announceWithdrawnPreferences({
      readFile: () => fs.readFileSync(path.join(a.dir, 'preferences.json'), 'utf-8'),
      loadOwn: async () => {
        a.prefs.recordPreference({ learning: 'Keep sentences short.', dedupeKey: 'short', confidence: 0.9 });
        a.journal.flush();
        return a.reader.loadOwnOriginRecordsAsync(PREF_STORE_KEY);
      },
      emit: () => { throw new Error('nothing was withdrawn'); }, now: () => new Date(),
    });
    expect(told).toBe(0);
  });

  it('a damaged list of machines costs neither B\'s own wishes nor the session start', async () => {
    a.bind(4711, '900100', 'Example Person'); a.nameTopic(4711);
    b.prefs.recordPreference({ learning: 'Keep sentences short.', dedupeKey: 'short', confidence: 0.9 });
    send(a, b);
    b.deps.activePeers = () => { throw new Error('the machine list is damaged'); };
    expect((await wishes()).block).toContain('Keep sentences short.');
    expect((await owner(4711)).present).toBe(false);
  });

  it('B says whom A recorded for a conversation, marked as not verified, and stores nothing', async () => {
    a.bind(4711, '900100', 'Example Person'); a.nameTopic(4711);
    send(a, b);
    const body = await owner(4711);
    expect(body.present).toBe(true);
    expect(body.block).toContain('replicated-untrusted-data');
    expect(body.block).toContain('900100');
    expect(body.block).toContain('NOT the verified operator');
    expect(b.ops.getOperator(4711)).toBeNull();
    expect(b.ops.getBinding(4711)).toBeNull();
    expect((await owner(4712)).present).toBe(false);
  });

  it('B\'s own record goes first', async () => {
    a.bind(4711, '900100', 'Example Person'); a.nameTopic(4711);
    b.bind(4711, '900200', 'Second Person');
    send(a, b);
    const body = await owner(4711);
    expect(body.block).toContain('900200');
    expect(body.block).not.toContain('900100');
  });

  it('two machines naming different people: B says nothing', async () => {
    a.bind(4711, '900100', 'Example Person'); a.nameTopic(4711);
    c.bind(4711, '900200', 'Second Person'); c.nameTopic(4711);
    send(a, b); send(c, b);
    expect((await owner(4711)).present).toBe(false);
  });

  it('a later removal on another machine: B says nothing', async () => {
    a.bind(4711, '900100', 'Example Person'); a.nameTopic(4711);
    a.unbind(4711, '900100');
    send(a, b);
    expect((await owner(4711)).present).toBe(false);
  });

  it('a machine that is not active is not read, neither for the owner nor for wishes', async () => {
    a.bind(4711, '900100', 'Example Person'); a.nameTopic(4711);
    a.prefs.recordPreference({ learning: 'Lead with the outcome.', dedupeKey: 'outcome-first', confidence: 0.9 });
    send(a, b);
    expect((await owner(4711)).present).toBe(true);
    active = ['m_b', 'm_c'];
    expect((await owner(4711)).present).toBe(false);
    expect((await wishes()).present).toBe(false);
  });

  it('the same conversation number in another Telegram group: B says nothing', async () => {
    a.bind(4711, '900100', 'Example Person'); a.nameTopic(4711, '-1000000000002');
    send(a, b);
    expect((await owner(4711)).present).toBe(false);
  });

  it('without the journal only B\'s own wishes are read, and nothing fails', async () => {
    b.prefs.recordPreference({ learning: 'Keep sentences short.', dedupeKey: 'short', confidence: 0.9 });
    b.deps.streams = () => undefined;
    expect((await wishes()).block).toContain('Keep sentences short.');
    expect((await owner(4711)).present).toBe(false);
  });
});

describe('the server hands both reads over', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf-8');
  it('server.ts builds them from the journal of the other machines and passes them on', () => {
    expect(src).toContain('loadAllOriginRecords: _preferenceRecords');
    expect(src).toContain('streams: () => replicatedPeerStreamReader');
    expect(src).toContain('peerOperatorContext: _peerOperatorContext');
    expect(src).toMatch(/announceWithdrawnPreferences\(\{/);
  });
});
