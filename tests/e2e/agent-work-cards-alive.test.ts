// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tier-3 E2E "feature is alive" for agent-work-cards-default, slice 1 (docs/specs/agent-work-cards-default.md).
 *
 * The REAL AgentServer on the production init path (`AgentServer.start()`), a REAL WorkBoardRuntime over a real
 * CoherenceJournal, the real ReplicatedRecordEmitter and peer-stream reader, a real CommitmentTracker, and the gate
 * attached with fake durable-row lookups. Then, over HTTP: an owner's commitment appears as a workable card in
 * GET /work-board (with the agent, never waiting on him) and under GET /work/projects; a note appears in the card's
 * conversation; a member's commitment under the strict policy appears in GET /needs as a genuine per-card approval and never
 * as an aggregate; a second boot over the same journal shows the same cards and writes the team's enabled-at once.
 */
import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { IntentReview } from '../../src/intentAlignment/IntentReview.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CoherenceJournal } from '../../src/core/CoherenceJournal.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { ReplicatedRecordEmitter } from '../../src/core/ReplicatedRecordEmitter.js';
import { ReplicatedPeerStreamReader } from '../../src/core/ReplicatedPeerStreamReader.js';
import { HybridLogicalClock } from '../../src/core/HybridLogicalClock.js';
import { WORK_CARD_KIND_REGISTRATION, WORK_BOARD_STORE_KEY, requestCardId, type UnionEntry } from '../../src/core/WorkCardStore.js';
import { WorkBoardRuntime } from '../../src/core/WorkBoardRuntime.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { waitFor } from '../helpers/setup.js';
import type { TelegramRow } from '../../src/core/WorkBoardRequestGate.js';

const AUTH = 'test-e2e-agent-work-cards';
const PIN = '482913';
const OWNER_TEXT = 'Please fix the venue list before Friday.';
const tmpDirs: string[] = [];

function mkConfig(): { config: InstarConfig; stateDir: string } {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-work-cards-alive-')); tmpDirs.push(tmpDir);
  const stateDir = path.join(tmpDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
  const config = {
    projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH, dashboardPin: PIN, requestTimeoutMs: 10000, version: '0.0.0',
    workBoard: { enabled: true }, developmentAgent: true, mobilePairing: { multiRoute: { enabled: false } },
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
  } as unknown as InstarConfig;
  return { config, stateDir };
}
const sm = () => ({ listRunningSessions: () => [], getSession: () => null }) as never;
const auth = () => ({ Authorization: `Bearer ${AUTH}` });
afterAll(() => { for (const d of tmpDirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/agent-work-cards-alive.test.ts' }); });

interface Rig { runtime: WorkBoardRuntime; journal: CoherenceJournal; tracker: CommitmentTracker; noteEvents: Map<string, Array<{ eventId: string; text: string; at: string }>>; telegramRows: Map<string, TelegramRow> }

function mkRig(stateDir: string, telegramRows: Map<string, TelegramRow>, noteEvents: Rig['noteEvents'], attachGate = true, quietRecipients?: string[], router = { ready: true, lines: [] as string[] }): Rig {
  const reg = new ReplicatedKindRegistry(); reg.register(WORK_CARD_KIND_REGISTRATION);
  const journal = new CoherenceJournal({ stateDir, machineId: 'm1', flushIntervalMs: 1_000_000 } as never);
  journal.open(); journal.setReplicatedKindRegistry(reg);
  let t = Date.now() - 60_000; // near wall-clock: the holder's quiet rule reads Date.now()
  const emitter = new ReplicatedRecordEmitter({ journal, clock: new HybridLogicalClock({ node: 'm1', now: () => (t += 1000) }), registry: reg, origin: 'm1', stores: () => ({ [WORK_BOARD_STORE_KEY]: { enabled: true } }), loadWitness: () => undefined });
  const streams = new ReplicatedPeerStreamReader({ stateDir, registry: reg, selfMachineId: 'm1', autoRebuild: false });
  const conversations = new Set<string>();
  const runtime = new WorkBoardRuntime({
    machineId: 'm1', enabled: () => true, rawSettings: () => ({ quietParkLetters: !!quietRecipients }), saveSettings: () => true,
    emit: (k, b) => { const r = emitter.emit(WORK_BOARD_STORE_KEY, k, b); journal.flush(); return { outcome: r.outcome, ...(r.seq !== undefined ? { seq: r.seq } : {}), ...(r.hlc ? { hlc: r.hlc } : {}) }; },
    awaitDurable: async () => { journal.flush(); },
    loadUnion: () => {
      journal.flush();
      const out: UnionEntry[] = [];
      for (const byOrigin of streams.loadAllOriginRecords(WORK_BOARD_STORE_KEY).values()) for (const r of byOrigin) out.push({ data: { ...r.data, recordKey: r.envelope.recordKey, hlc: r.envelope.hlc, op: r.envelope.op, origin: r.origin }, origin: r.origin });
      return out;
    },
    journalBytes: () => 0,
    conversation: {
      create: (_id, key) => { conversations.add(key); }, exists: (key) => conversations.has(key), appendSystemLine: (...line: unknown[]) => { router.lines.push(line.join(' ')); }, remove: (key) => { conversations.delete(key); },
      serves: () => true, aliasFor: () => 7, hasLiveSession: () => false, dispatchSystem: async () => ({ outcome: 'spawned' }), injectLive: () => false, attachment: () => null, lastPersonMessageAt: () => null,
      appendNoteEvent: (ck, eventId, text) => { const l = noteEvents.get(ck) ?? []; l.push({ eventId, text, at: new Date().toISOString() }); noteEvents.set(ck, l); return 'appended'; },
      noteEvent: (ck, id) => { const e = noteEvents.get(ck)?.find((x) => x.eventId === id); return e ? { text: e.text, at: e.at } : null; },
      noteEventIds: (ck) => (noteEvents.get(ck) ?? []).map((e) => ({ eventId: e.eventId, at: e.at })),
      ...(quietRecipients && {
        quietRouterReady: () => router.ready,
        supervisorConversation: () => router.ready ? 'telegram:6' : null,
        letterToRecordingSession: async (key: string) => { quietRecipients.push(key); return 'accepted'; },
      }),
      recordingSessionLive: () => true,
    },
    relayReady: () => true, capacityProbe: () => ({ ok: true }), ownerPersonKey: () => 'owner', displayName: () => 'Justin', timezone: () => 'America/Los_Angeles',
    detectCredential: (text) => (/sk-ant-[A-Za-z0-9]{10,}/.test(text) ? 'anthropic-api-key' : null), ledgerNote: () => {}, degradation: () => {}, leaseHolder: () => 'm1',
  });
  const tracker = new CommitmentTracker({ stateDir, originMachineId: 'm1' } as never);
  // Without a gate here, AgentServer attaches its own at start: the production wiring.
  if (attachGate) runtime.attachRequestGate({
    operatorConversation: (k) => (k.startsWith('telegram:') ? { ok: true, projectKey: null } : { ok: false }),
    telegramRow: (topic, mid) => ({ entry: telegramRows.get(`${topic}:${mid}`) ?? null }),
    deviceRecord: () => null, telegramOwnerId: () => 777, teamPersonForTelegramId: (id) => (id === 888 ? 'adriana' : null),
    commitments: {
      list: () => tracker.getAll().map((c) => ({ ...c, originMachineId: c.originMachineId ?? 'm1' })) as never,
      annotate: (id, patch) => { tracker.annotateCard(id, patch); },
      supersedeSentinels: (ck, ur, ar, by) => tracker.supersedeSentinelsFor(ck, ur, ar, by),
    },
    teamKey: () => 'owner',
  });
  return { runtime, journal, tracker, noteEvents, telegramRows };
}

describe('Agent work cards E2E (feature is alive)', () => {
  it('an owner\'s request recorded over HTTP is a card with the agent, under the projects read, with a note in its conversation; a member\'s is one genuine approval; a second boot writes enabled-at once', async () => {
    const { config, stateDir } = mkConfig();
    const telegramRows = new Map<string, TelegramRow>();
    telegramRows.set('42:1001', { text: OWNER_TEXT, fromUser: true, forwarded: false, telegramUserId: 777 });
    telegramRows.set('42:2002', { text: 'Sort it too please', fromUser: true, forwarded: false, telegramUserId: 888 });
    const noteEvents: Rig['noteEvents'] = new Map();
    const rig = mkRig(stateDir, telegramRows, noteEvents);
    // The rig is stopped and its journal closed exactly once: before the second boot, or here on an
    // early failure. A still-open first journal would hold the lock and lock out the second boot's writer.
    let rigClosed = false;
    const closeRig = () => { if (rigClosed) return; rigClosed = true; try { rig.runtime.stop(); } finally { rig.journal.close(); } };
    try {
      rig.runtime.start();
      const late = { ledgerNote: null, ownerPersonKey: null, displayName: null };
      let ready = true;
      const server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir), workBoard: () => ready ? rig.runtime : null, workBoardLate: late, commitmentTracker: rig.tracker });
      await server.start();
      const app = server.getApp();
      try {
        // The owner's request becomes a card by itself.
        const r = await request(app).post('/commitments').set(auth()).send({ type: 'one-time-action', userRequest: 'fix the venue list', agentResponse: 'I will tidy it today', topicId: 42, source: 'agent', sourceMessageId: '1001', externalKey: 'e2e:42:1001', followThroughOptOutReason: 'tracked on the work board' });
        expect(r.status, JSON.stringify(r.body)).toBe(201);
        const ownerCard = requestCardId('m1', r.body.id);
        expect(r.body.cardId).toBe(ownerCard);
        await waitFor(() => rig.runtime.svc.cardIds().includes(ownerCard));
        const board = await request(app).get('/work-board').set(auth());
        expect(board.status).toBe(200);
        const withAgent = board.body.lanes.find((l: { lane: string }) => l.lane === 'with-agent').cards.map((c: { id: string }) => c.id);
        expect(withAgent).toContain(ownerCard);
        expect(board.body.lanes.find((l: { lane: string }) => l.lane === 'waiting-on-you').cards).toEqual([]);
        expect(board.body.waitingOnYou).toBe(0);
        const card = await request(app).get(`/work-board/cards/${ownerCard}`).set(auth());
        expect(card.body.card).toMatchObject({ status: 'with-agent', approved: true, agentWork: true, need: OWNER_TEXT });
        expect(card.body.card.asked).toMatchObject({ needLocked: true });
        // Under the projects read (no Chief of Staff here: the card lists apart from any project).
        const projects = await request(app).get('/work/projects').set(auth());
        expect(projects.status, JSON.stringify(projects.body)).toBe(200);
        expect(projects.body.notInProject.map((c: { id: string }) => c.id)).toContain(ownerCard);
        // A note lands in the card's conversation at once.
        const note = await request(app).post(`/work-board/cards/${ownerCard}/notes`).set(auth()).send({ text: 'Started on the list' });
        expect(note.status, JSON.stringify(note.body)).toBe(201);
        const ck = rig.runtime.svc.view(ownerCard)!.card.conversationKey;
        expect(noteEvents.get(ck)!.map((e) => e.text)).toEqual(['Work board: the agent noted: Started on the list']);
        // A verified member request really needs owner approval; internal work never creates an aggregate.
        const m = await request(app).post('/commitments').set(auth()).send({ type: 'one-time-action', userRequest: 'sort the venue list', agentResponse: 'I will sort it', topicId: 42, source: 'agent', sourceMessageId: '2002', followThroughOptOutReason: 'tracked on the work board' });
        expect(m.status).toBe(201);
        const memberCard = requestCardId('m1', m.body.id);
        await waitFor(() => rig.runtime.svc.cardIds().includes(memberCard));
        expect((await request(app).get(`/work-board/cards/${memberCard}`).set(auth())).body.card.status).toBe('not-started');
        // The Needs-you list's work-board source is the console model over the board read (needsRoutes imports it); the
        // list itself self-reads every source over HTTP, which a port-0 test server cannot serve, so the derivation is
        // run here on the REAL board read exactly as needs-model.js does.
        const needs = await request(app).get('/needs').set(auth());
        expect(needs.status).toBe(200);
        const b2 = await request(app).get('/work-board').set(auth());
        expect(b2.body.notStartedCards).toMatchObject({ count: 1, cardIds: [memberCard] });
        const { workBoardNeedRows } = await import(pathToFileURL(path.join(process.cwd(), 'dashboard', 'console', 'work-model.js')).href) as { workBoardNeedRows: (wb: unknown) => Array<{ key: string; main: string }> | null };
        const rows = workBoardNeedRows({ ok: true, data: b2.body })!;
        expect(rows.map((r) => r.key)).toEqual(['work:'+memberCard]);
        expect(rows[0].main).toBe('sort the venue list');
        expect(rows.some((r) => r.key === 'work:not-started' || r.key === 'work:'+ownerCard)).toBe(false);
        // Production initialization binds the actual App store to the late-bound board runtime.
        expect(server.appConversations).not.toBeNull();
        const internal = rig.runtime.svc.createCard({ kind: 'agent' }, {
          title: 'Maintain the registry', need: 'Keep the registry current', carrier: 'agent', outward: false,
          doneWhen: [{ id: 'checked', text: 'Registry checked', certify: 'agent-may-certify' }],
        });
        expect(internal.ok).toBe(true);
        if (!internal.ok) throw Error(internal.error);
        const internalKey = rig.runtime.svc.view(internal.cardId)!.card.conversationKey;
        rig.runtime.ensureConversation(internal.cardId);
        expect(rig.runtime.conversationAvailable(internal.cardId)).toBe(false);
        // Simulate a durable empty chat left by the older eager-creation path, without deleting its history.
        const store = server.appConversations!.store;
        store.append({ eventId: 'old-internal-created', kind: 'created', conversationKey: internalKey,
          title: 'Maintain the registry', at: new Date().toISOString(), machineId: 'm1' });
        expect(store.isHiddenConversation(internalKey)).toBe(true);
        ready = false;
        expect(() => store.listConversations({ limit: 100 })).toThrow('work-card-visibility-unavailable');
        ready = true;
        expect(store.isHiddenConversation(internalKey)).toBe(true);
        expect(store.getConversation(internalKey)).not.toBeNull();
        expect(store.listConversations({ limit: 100 }).conversations.some(c => c.conversationKey === internalKey)).toBe(false);
        expect((await request(app).get('/work-board').set(auth())).body.lanes.flatMap((l: { cards: Array<{ id: string }> }) => l.cards).some((c: { id: string }) => c.id === internal.cardId)).toBe(false);
        const explicit = await request(app).get('/work-board?view=agent').set(auth());
        expect(explicit.status).toBe(200);
        expect(explicit.body.waitingOnYou).toBe(0);
        expect(explicit.body.lanes.flatMap((l: { cards: Array<{ id: string }> }) => l.cards).map((c: { id: string }) => c.id)).toEqual([internal.cardId]);
        const rewrite = await request(app).post('/commitments').set(auth()).send({ type: 'one-time-action',
          userRequest: 'fix the venue list', agentResponse: 'I will reorder the entries', topicId: 42,
          source: 'agent', sourceMessageId: '1001', followThroughOptOutReason: 'tracked on the work board' });
        expect(rewrite.status).toBe(201);
        expect(rewrite.body.id).not.toBe(r.body.id);
        expect(rewrite.body.cardId).toBe(ownerCard);
        // A second machine used the old writer for the same promise before learning about the first card.
        const original = rig.runtime.svc.view(ownerCard)!.card;
        const duplicate = rig.runtime.svc.createCard({ kind: 'agent', server: true }, {
          title: original.title, need: original.need, doneWhen: original.doneWhen, carrier: 'agent', outward: false,
          source: original.source, requester: original.requester, requestTextHash: original.requestTextHash,
          recordedAsHash: original.recordedAsHash, pickupHold: { kind: 'backfill' },
          refs: [{ kind: 'commitment', id: `m1:${rewrite.body.id}` }],
        }, { cardId: requestCardId('m1', rewrite.body.id) });
        if (!duplicate.ok) throw new Error(duplicate.error);
        expect(rig.runtime.svc.cardForRef('commitment', `m1:${rewrite.body.id}`)).toBe(ownerCard);
        // The holder's first pass wrote the team's enabled-at once.
        expect(rig.runtime.svc.enabledAt('owner')).not.toBeNull();
        // A card without a project arrives parked in the journal. The next boot must
        // reach only the supervisor, even across repeated ticks of the live server.
        const trail = rig.runtime.svc.createCard({ kind: 'person', personKey: 'owner', proof: 'pin', isOwner: true },
          { title: 'Trail signs', need: 'List the signs', outward: false, doneWhen: [{ id: 'd', text: 'Listed' }] });
        if (!trail.ok) throw Error(trail.error);
        const quiet = rig.runtime.svc.quietRepickup(trail.cardId);
        if (!quiet.ok) throw Error(quiet.error);
        expect(rig.runtime.svc.writeSystem('dispatched', trail.cardId,
          { for: quiet.recordId, outcome: 'parked', reason: 'decision:agent-churn' }).ok).toBe(true);
        const enabledAt = rig.runtime.svc.enabledAt('owner')!.at;
        await server.stop();
        closeRig();
        // A second boot over the same journal: the same cards, the same enabled-at, no new backfill.
        const recipients: string[] = [];
        const router = { ready: false, lines: [] as string[] };
        const rig2 = mkRig(stateDir, telegramRows, noteEvents, true, recipients, router);
        try {
          expect(rig2.journal.status).toBe('active');
          rig2.runtime.start();
          const server2 = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir), workBoard: () => rig2.runtime, workBoardLate: late, commitmentTracker: rig2.tracker });
          await server2.start();
          try {
            // Until letters can be sent, the quiet card waits instead of writing into its chat.
            await rig2.runtime.controller.tick();
            expect(recipients).toEqual([]);
            expect(router.lines.filter((line) => line.includes('No progress'))).toEqual([]);
            router.ready = true;
            await rig2.runtime.controller.tick();
            expect(rig2.runtime.svc.cardForRef('commitment', `m1:${rewrite.body.id}`)).toBe(ownerCard);
            expect(rig2.runtime.svc.cardIds().sort()).toEqual([ownerCard, memberCard, internal.cardId, duplicate.cardId, trail.cardId].sort());
            expect(rig2.runtime.svc.enabledAt('owner')!.at).toBe(enabledAt);
            expect(rig2.runtime.gate!.needsCard()).toEqual([]);
            const oldLink = await request(server2.getApp()).get('/work-board/cards/' + duplicate.cardId).set(auth()).expect(200);
            expect(oldLink.body.card.joinedInto).toBe(ownerCard);
            const b2 = await request(server2.getApp()).get('/work-board').set(auth());
            expect(recipients).toEqual(['telegram:6']);
            expect(router.lines.filter((line) => line.includes('No progress'))).toEqual([]);
            const parked = await request(server2.getApp()).get('/work-board/cards/' + trail.cardId).set(auth()).expect(200);
            expect(parked.body.card).toMatchObject({ status: 'quiet', needLine: expect.stringContaining('No progress') });
            expect(b2.body.notStartedCards.count).toBe(1);
          } finally { await server2.stop(); }
        } finally { try { rig2.runtime.stop(); } finally { rig2.journal.close(); } }
      } finally { try { await server.stop(); } catch { /* stopped above */ } }
    } finally { closeRig(); }
  });

  it('through the server\'s own gate wiring, a promise without a message is asked for the newest one of the owner, and its card stands under the project of the conversation', async () => {
    const { config, stateDir } = mkConfig();
    const rig = mkRig(stateDir, new Map(), new Map(), false);
    const now = new Date().toISOString();
    const rows = [{ messageId: 9, topicId: 42, text: OWNER_TEXT, fromUser: true, forwarded: false, telegramUserId: 777, timestamp: now }, { messageId: 10, topicId: 42, text: 'On it', fromUser: false, timestamp: now }];
    const telegram = { getOwnerUserId: () => 777, getTopicHistory: () => rows, findTopicMessage: (_t: number, id: number) => ({ entry: rows.find((r) => r.messageId === id) ?? null }) };
    // A project of the registry; no Chief of Staff tracks it.
    const initiatives = new InitiativeTracker(stateDir);
    await initiatives.create({ id: 'harbour', kind: 'project', title: 'Harbour Lights', description: 'Keep the harbour lit.', phases: [{ id: 'p', name: 'P' }], telegramTopicId: '42' });
    try {
      rig.runtime.start();
      const server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir), telegram: telegram as never, workBoard: () => rig.runtime, workBoardLate: { ledgerNote: null, ownerPersonKey: null, displayName: null }, commitmentTracker: rig.tracker, initiativeTracker: initiatives });
      await server.start();
      try {
        await waitFor(() => rig.runtime.gate !== null);
        const r = await request(server.getApp()).post('/commitments').set(auth()).send({ type: 'one-time-action', userRequest: 'fix the list', agentResponse: 'I will fix it', topicId: 42, source: 'agent', followThroughOptOutReason: 'test fixture' });
        expect(r.status, JSON.stringify(r.body)).toBe(400);
        expect(r.body).toMatchObject({ error: 'request-message-needed', newestMessage: { messageId: '9', at: now } });
        const kept = await request(server.getApp()).post('/commitments').set(auth()).send({ type: 'one-time-action', userRequest: 'fix the list', agentResponse: 'I will fix it', topicId: 42, source: 'agent', sourceMessageId: '9', followThroughOptOutReason: 'test fixture' });
        expect(kept.status, JSON.stringify(kept.body)).toBe(201);
        await waitFor(() => rig.runtime.svc.cardIds().includes(kept.body.cardId));
        const card = await request(server.getApp()).get(`/work-board/cards/${kept.body.cardId}`).set(auth());
        expect(card.body.card).toMatchObject({ projectKey: 'telegram:42', projectTitle: 'Harbour Lights' });
        const projects = await request(server.getApp()).get('/work/projects').set(auth());
        expect(projects.body.projects.find((p: { key: string }) => p.key === 'telegram:42').cards.map((c: { id: string }) => c.id)).toEqual([kept.body.cardId]);
        // An older promise without a source can cover that request without opening another card.
        const old = rig.tracker.record({ type: 'one-time-action', topicId: 42, source: 'manual',
          userRequest: 'Check the entries', agentResponse: 'I will check each entry', checkInAt: now });
        const patch = (answersMessageId: string) => request(server.getApp()).patch('/commitments/' + old.id).set(auth()).send({ answersMessageId });
        const refused = await patch('99');
        expect(refused.status).toBe(409);
        expect(rig.tracker.get(old.id)).toEqual(old);
        const linked = await patch('9');
        expect(linked.status).toBe(200);
        expect(linked.body).toMatchObject({ answersMessages: ['9'], checkInAt: now });
        expect(linked.body.sourceMessageId).toBeUndefined();
        const mesh = await request(server.getApp()).get('/commitments?scope=mesh').set(auth()).expect(200);
        const fold = { passes: [], aliases: new Map(), receipts: [
          { sourceKey: 'source', conversationKey: 'telegram:42', nativeId: '9', aliases: [], asks: [{ requestId: 'print' }] },
        ] };
        const review = new IntentReview({ store: { fold: () => fold },
          commitments: () => ({ rows: mesh.body.commitments, fresh: true }) } as never);
        expect(review.linkCommitments(fold as never).byRequest.get('print')?.map(c => c.id)).toContain(old.id);
        expect(rig.runtime.svc.cardIds()).toEqual([kept.body.cardId]);
        const result = await request(server.getApp()).post(`/commitments/${kept.body.id}/deliver`).set(auth())
          .send({ evidence: 'The corrected list is in the folder.' }).expect(200);
        expect(result.body.card).toMatchObject({
          cardId: kept.body.cardId, noted: true, evidenced: false, claimed: false,
          request: OWNER_TEXT, openItems: [{ id: 'm1', text: expect.any(String) }],
          question: expect.stringContaining('Is everything the person asked for done?'),
        });
        expect(rig.runtime.svc.view(kept.body.cardId)!.card).toMatchObject({ done: false, evidence: [], claims: [] });
      } finally { await server.stop(); }
    } finally { try { rig.runtime.stop(); } finally { rig.journal.close(); } }
  }, 60_000);

  it('through the server\'s own gate wiring, a delivered promise takes its never-started card off the open board, and the card is kept as archived', async () => {
    const { config, stateDir } = mkConfig();
    const rig = mkRig(stateDir, new Map(), new Map(), false);
    try {
      rig.runtime.start();
      // The last reader report came before this computer went to sleep.
      const flags = { agentArchiveReader: true, agentDestinationReader: false };
      const pool = { getCapacities: () => [{ machineId: 'sleeping', seamlessnessFlags: flags,
        seamlessnessFlagsReceivedAt: new Date(Date.now() - 3_600_000).toISOString() }] };
      const server = new AgentServer({ machinePoolRegistry: pool as never, config, sessionManager: sm(), state: new StateManager(stateDir), workBoard: () => rig.runtime, workBoardLate: { ledgerNote: null, ownerPersonKey: null, displayName: null }, commitmentTracker: rig.tracker });
      await server.start();
      const app = server.getApp();
      try {
        await waitFor(() => rig.runtime.gate !== null);
        const r = await request(app).post('/commitments').set(auth()).send({ type: 'one-time-action', userRequest: 'tidy the notes', agentResponse: 'I will tidy them', topicId: 42, source: 'agent', followThroughOptOutReason: 'test fixture' });
        expect(r.status, JSON.stringify(r.body)).toBe(201);
        // No messaging adapter in this test, so the gate writes no card by itself; the card is written as the gate writes it.
        const made = rig.runtime.svc.createCard({ kind: 'agent', server: true }, { title: 'tidy the notes', need: 'tidy the notes', doneWhen: [{ id: 'm1', text: 'Done', certify: 'agent-may-certify' }], carrier: 'agent', outward: false, refs: [{ kind: 'commitment', id: `m1:${r.body.id}` }] }, { cardId: requestCardId('m1', r.body.id) });
        if (!made.ok) throw new Error(made.error);
        rig.runtime.holderPass();
        expect((await request(app).get(`/work-board/cards/${made.cardId}`).set(auth())).body.card.status).toBe('not-started');
        const d = await request(app).post(`/commitments/${r.body.id}/deliver`).set(auth()).send({ evidence: 'The notes are tidied.' });
        expect(d.status, JSON.stringify(d.body)).toBe(200);
        rig.runtime.holderPass();
        const after = await request(app).get(`/work-board/cards/${made.cardId}`).set(auth());
        expect(after.status).toBe(200);
        expect(after.body.card).toMatchObject({ status: 'archived', agentWithdrawal: { reason: 'The promise behind this card was delivered, and the card itself never started.' } });
        const started = rig.runtime.svc.createCard({ kind: 'agent' }, { title: 'Map the beds', need: 'Record the layout', recommendation: 'Use the survey', whyYou: 'Choose the scale',
          doneWhen: [{ id: 'plot', text: 'Mapped', certify: 'agent-may-certify' }], carrier: 'agent', outward: false });
        if (!started.ok) throw new Error(started.error);
        const url = `/work-board/cards/${started.cardId}`;
        const record = (body: Record<string, unknown>) => request(app).post(url + '/records').set(auth()).send(body);
        await record({ kind: 'evidence', itemId: 'plot', text: 'First bed mapped' }).expect(200);
        const archive = { kind: 'archive', reason: 'The map now covers both beds', destination: 'Garden map' };
        const count = rig.runtime.svc.recordsOf(started.cardId).length;
        expect((await record(archive)).body.error).toBe('mixed-versions');
        expect(rig.runtime.svc.recordsOf(started.cardId)).toHaveLength(count);
        flags.agentDestinationReader = true;
        await record(archive).expect(200);
        rig.runtime.svc.rebuild();
        rig.runtime.holderPass();
        const kept = await request(app).get(url).set(auth()).expect(200);
        expect(kept.body.card).toMatchObject({ status: 'archived', done: false, approved: false,
          agentWithdrawal: { destination: 'Garden map' }, evidence: [{ text: 'First bed mapped' }] });
        await record({ kind: 'unarchive' }).expect(200);
        expect(rig.runtime.svc.view(started.cardId)!.status).toBe('needs-approval');
      } finally { await server.stop(); }
    } finally { try { rig.runtime.stop(); } finally { rig.journal.close(); } }
  }, 60_000);
});
