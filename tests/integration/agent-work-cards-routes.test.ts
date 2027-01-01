/**
 * agent-work-cards-default, slice 1 — the HTTP pipeline: the request-to-card gate behind POST /commitments (the owner's
 * own sender-verified request is the yes; a member's request is not-started), the derived cardId in the response,
 * `?cardPending=1`, the notes route, deliver with an item, the /feedback source rule, the aggregated row's controls
 * (PIN), and DELETE /trust/requests/:id. The AgentServer is real; the Work Board runtime runs over an in-memory journal;
 * the gate's row lookups are fakes attached before the server boots (the server never overwrites an attached gate).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { applyOwnerMutation } from '../../src/core/CommitmentMutation.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { createBoundPolicyPort } from '../../src/core/trustJourney/boundBoardPolicyPort.js';
import { FeedbackManager } from '../../src/core/FeedbackManager.js';
import { WorkBoardRuntime, type WorkBoardRuntimeSeams } from '../../src/core/WorkBoardRuntime.js';
import { workCardRecordStoreSchema, requestCardId, type UnionEntry } from '../../src/core/WorkCardStore.js';
import type { TelegramRow } from '../../src/core/WorkBoardRequestGate.js';
import { createTempProject, createMockSessionManager, waitFor, type TempProject } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';

const AUTH = 'awc-int-token';
const PIN = '246813';
const OWNER_TEXT = 'Please fix the venue list before Friday.';

describe('agent work cards over HTTP', () => {
  let project: TempProject; let server: AgentServer; let app: ReturnType<AgentServer['getApp']>; let rt: WorkBoardRuntime; let tracker: CommitmentTracker;
  const telegramRows = new Map<string, TelegramRow>();
  const newest = new Map<string, Array<{ messageId: string; at: string }>>();
  const noteEvents = new Map<string, Array<{ eventId: string; text: string; at: string }>>();
  const withdrawn: string[] = [];
  const proposals: unknown[] = [];

  beforeAll(() => {
    project = createTempProject();
    const journal: UnionEntry[] = []; let clock = Date.parse('2026-11-20T20:00:00Z'); let logical = 0;
    const seams: WorkBoardRuntimeSeams = {
      machineId: 'm1', enabled: () => true, rawSettings: () => ({}), saveSettings: () => true,
      emit: (_k, build) => { const hlc: HlcTimestamp = { physical: clock++, logical: logical++, node: 'm1' }; const data = build(hlc, 'm1'); if (!data) return { outcome: 'skipped' }; if (!workCardRecordStoreSchema.validate(data, { countDroppedField: () => {} } as never)) return { outcome: 'dropped:invalid' }; journal.push({ data, origin: 'm1' }); return { outcome: 'emitted', seq: journal.length, hlc }; },
      awaitDurable: async () => {}, loadUnion: () => journal, journalBytes: () => 0,
      conversation: {
        create: () => {}, exists: () => true, appendSystemLine: () => {}, remove: () => {}, serves: () => true, aliasFor: () => 7, hasLiveSession: () => false,
        dispatchSystem: async () => ({ outcome: 'spawned' }), injectLive: () => false, attachment: () => null, lastPersonMessageAt: () => null,
        appendNoteEvent: (ck, eventId, text) => { const l = noteEvents.get(ck) ?? []; l.push({ eventId, text, at: new Date().toISOString() }); noteEvents.set(ck, l); return 'appended'; },
        noteEvent: (ck, id) => { const e = noteEvents.get(ck)?.find((x) => x.eventId === id); return e ? { text: e.text, at: e.at } : null; },
        noteEventIds: (ck) => (noteEvents.get(ck) ?? []).map((e) => ({ eventId: e.eventId, at: e.at })),
        recordingSessionLive: () => true,
      },
      relayReady: () => true, capacityProbe: () => ({ ok: true }), ownerPersonKey: () => 'owner', displayName: () => 'Justin', timezone: () => 'UTC',
      detectCredential: (t) => (/sk-ant-[A-Za-z0-9]{10,}/.test(t) ? 'anthropic-api-key' : null), ledgerNote: () => {}, degradation: () => {}, leaseHolder: () => 'm1',
    };
    rt = new WorkBoardRuntime(seams); rt.start();
    tracker = new CommitmentTracker({ stateDir: project.stateDir, originMachineId: 'm1' } as never);
    rt.attachRequestGate({
      operatorConversation: (k) => (k.startsWith('telegram:') ? { ok: true, projectKey: null } : { ok: false }),
      telegramRow: (topic, mid) => ({ entry: telegramRows.get(`${topic}:${mid}`) ?? null }),
      newestMessages: (k) => newest.get(k) ?? [],
      deviceRecord: () => null, telegramOwnerId: () => 777, teamPersonForTelegramId: (id) => (id === 888 ? 'juniper' : null),
      commitments: {
        list: () => tracker.getAll().map((c) => ({ ...c, originMachineId: c.originMachineId ?? 'm1' })) as never,
        annotate: (id, patch) => { tracker.annotateCard(id, patch); },
        supersedeSentinels: (ck, ur, ar, by) => tracker.supersedeSentinelsFor(ck, ur, ar, by),
      },
      teamKey: () => 'owner',
    });
    const feedback = new FeedbackManager({ enabled: true, webhookUrl: 'https://example.invalid/feedback', feedbackFile: path.join(project.stateDir, 'feedback.json') } as never);
    const config = {
      projectName: 'awc', projectDir: project.projectDir, stateDir: project.stateDir, port: 0, authToken: AUTH, dashboardPin: PIN, version: '0.0.0',
      workBoard: { enabled: true },
      sessions: { tmuxPath: '/usr/bin/tmux', claudePath: '/usr/bin/echo', projectDir: project.projectDir, maxSessions: 3, protectedSessions: [], completionPatterns: [] },
      scheduler: { jobsFile: '', enabled: false, maxParallelJobs: 1 }, users: [], messaging: [], monitoring: {}, updates: {},
    } as unknown as InstarConfig;
    const trustAccountPath = {
      boundPolicy: createBoundPolicyPort(() => rt.svc),
      service: {
        withdraw: async (id: string) => { withdrawn.push(id); return id === 'tr-aaaaaaaaaaaa-GONE' ? { ok: false, reason: 'not-found' } : id === 'tr-aaaaaaaaaaaa-POLICY' ? { ok: false, reason: 'board-policy-not-withdrawable' } : { ok: true, status: 'withdrawn', cardTold: true }; },
      },
      store: { allRequests: () => [], sinkDescription: 'fake' },
      propose: async (change: unknown) => { proposals.push(change); return { status: 'sent', requestId: 'tr-bbbbbbbbbbbb-ABCD', code: 'ABCD', expiresAt: '2026-12-01T00:00:00Z' }; },
      bindDevices: () => {}, deviceListing: () => [],
    };
    server = new AgentServer({ config, sessionManager: createMockSessionManager() as never, state: project.state, commitmentTracker: tracker, feedback, workBoard: () => rt, workBoardLate: { ledgerNote: null, ownerPersonKey: null, displayName: null }, trustAccountPath: trustAccountPath as never });
    app = server.getApp();
  });
  afterAll(() => { project.cleanup(); });
  const auth = () => ({ Authorization: `Bearer ${AUTH}` });

  it('the owner\'s sender-verified request becomes a request-approved card by itself; the response carries the derived cardId; the card asks nothing', async () => {
    telegramRows.set('42:1001', { text: OWNER_TEXT, fromUser: true, forwarded: false, telegramUserId: 777 });
    const r = await request(app).post('/commitments').set(auth()).send({ type: 'one-time-action', userRequest: 'fix the venue list', agentResponse: 'I will tidy it today', topicId: 42, source: 'agent', sourceMessageId: '1001', externalKey: 'req:42:1001', followThroughOptOutReason: 'tracked on the work board' });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const cardId = requestCardId('m1', r.body.id);
    expect(r.body).toMatchObject({ cardId, cardPending: true, sourceVerified: true, requesterIsOwner: true, requestText: OWNER_TEXT, sourceConversationKey: 'telegram:42' });
    await waitFor(() => rt.svc.cardIds().includes(cardId));
    const card = await request(app).get(`/work-board/cards/${cardId}`).set(auth());
    expect(card.status, JSON.stringify(card.body)).toBe(200);
    expect(card.body.card).toMatchObject({ status: 'with-agent', lane: 'with-agent', agentWork: true, pickupHeld: true, approved: true, need: OWNER_TEXT, requester: { isOwner: true } });
    expect(card.body.card.approvedBy.by.proof).toBe('their own request');
    expect(card.body.card.asked).toMatchObject({ need: OWNER_TEXT, needLocked: true, recordedInAgentWords: true, changedSinceAsked: false });
    expect(card.body.card.asked.agoWords).toMatch(/asked/);
    expect(card.body.card.refs).toEqual([{ kind: 'commitment', id: `m1:${r.body.id}` }]);
    const stored = tracker.get(r.body.id)!;
    expect(stored).toMatchObject({ cardId, cardWritten: true, cardPending: false });
    const pending = await request(app).get('/commitments?cardPending=1').set(auth());
    expect(pending.body.commitments).toEqual([]);
    const board = await request(app).get('/work-board').set(auth());
    expect(board.body.lanes.find((l: { lane: string }) => l.lane === 'waiting-on-you').cards).toEqual([]);
    expect(board.body.myBoard.sections.find((s: { reason: string }) => s.reason === 'approval').cardIds).toEqual([]);
    // the same request recorded again under its externalKey is one commitment and one card
    const again = await request(app).post('/commitments').set(auth()).send({ type: 'one-time-action', userRequest: 'fix the venue list', agentResponse: 'I will tidy it today', topicId: 42, source: 'agent', sourceMessageId: '1001', externalKey: 'req:42:1001', followThroughOptOutReason: 'tracked on the work board' });
    expect(again.body.id).toBe(r.body.id);
    await rt.controller.tick();
    expect(rt.svc.cardIds()).toHaveLength(1);
  });

  it('a promise without a message is refused once, naming the newest message; named it gets its card, as own work it is recorded without one', async () => {
    telegramRows.set('77:5005', { text: 'Please sort the photos', fromUser: true, forwarded: false, telegramUserId: 777 });
    const at = new Date().toISOString(); newest.set('telegram:77', [{ messageId: '5005', at }]);
    const body = { type: 'one-time-action', userRequest: 'sort the photos', agentResponse: 'I will sort them', topicId: 77, source: 'agent', followThroughOptOutReason: 'tracked on the work board' };
    const post = (extra: Record<string, unknown> = {}) => request(app).post('/commitments').set(auth()).send({ ...body, ...extra });
    const had = tracker.getAll().length;
    const asked = await post();
    expect(asked.status, JSON.stringify(asked.body)).toBe(400);
    expect(asked.body).toMatchObject({ error: 'request-message-needed', newestMessage: { messageId: '5005', at, text: 'Please sort the photos' } });
    expect(tracker.getAll()).toHaveLength(had);
    expect((await post({ ownWork: 'yes' })).status).toBe(400);
    const own = await post({ ownWork: true });
    expect(own.status, JSON.stringify(own.body)).toBe(201);
    expect(own.body.cardReason).toBe('no-request-message');
    expect(own.body.cardId).toBeUndefined();
    const named = await post({ sourceMessageId: '5005' });
    expect(named.body).toMatchObject({ cardId: requestCardId('m1', named.body.id), cardPending: true, requesterIsOwner: true });
    await waitFor(() => rt.svc.cardIds().includes(named.body.cardId));
    expect(rt.svc.cardIds()).not.toContain(requestCardId('m1', own.body.id));
    // Where no recent message of a person exists nothing is asked, and the answer still says that there is no card.
    const quiet = await post({ topicId: 78 });
    expect(quiet.status).toBe(201);
    expect(quiet.body).toMatchObject({ cardReason: 'no-request-message' });
  });

  it('a member\'s request is an actual owner approval; its PIN control starts it; a chosen cardId is refused', async () => {
    telegramRows.set('42:2002', { text: 'Can you also sort the list?', fromUser: true, forwarded: false, telegramUserId: 888 });
    const r = await request(app).post('/commitments').set(auth()).send({ type: 'one-time-action', userRequest: 'sort the venue list', agentResponse: 'I will sort it', topicId: 42, source: 'agent', sourceMessageId: '2002', followThroughOptOutReason: 'tracked on the work board' });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body).toMatchObject({ sourceVerified: true, requesterIsOwner: false, requesterPersonKey: 'juniper' });
    const cardId = requestCardId('m1', r.body.id);
    await waitFor(() => rt.svc.cardIds().includes(cardId));
    const card = await request(app).get(`/work-board/cards/${cardId}`).set(auth());
    expect(card.body.card.status).toBe('not-started');
    expect(card.body.card.needLine).toBe('Needs your approval before the agent starts');
    const board = await request(app).get('/work-board').set(auth());
    expect(board.body.notStartedCards).toMatchObject({ count: 1, cardIds: [cardId], more: 0 });
    expect(board.body.notStartedCards.shown[0]).toMatchObject({ id: cardId, requester: { personKey: 'juniper', isOwner: false } });
    expect(board.body.lanes.find((l: { lane: string }) => l.lane === 'waiting-on-you').cards.map((c: { id: string }) => c.id)).toContain(cardId);
    // the agent's note and evidence are refused while it is not started
    const note = await request(app).post(`/work-board/cards/${cardId}/notes`).set(auth()).send({ text: 'starting' });
    expect(note.status).toBe(409); expect(note.body.error).toBe('not-started');
    const ev = await request(app).post(`/work-board/cards/${cardId}/records`).set(auth()).send({ kind: 'evidence', itemId: 'm1', text: 'done' });
    expect(ev.status).toBe(409); expect(ev.body.error).toBe('not-started');
    // the agent cannot approve; the owner's PIN on the aggregated control can
    const noPin = await request(app).post('/work-board/not-started/approve').set(auth()).send({ cards: [{ id: cardId, materialHash: card.body.card.materialHash, titleHash: card.body.card.titleHash }] });
    expect(noPin.status).toBe(403);
    const approved = await request(app).post('/work-board/not-started/approve').set(auth()).send({ pin: PIN, cards: [{ id: cardId, materialHash: card.body.card.materialHash, titleHash: card.body.card.titleHash }] });
    expect(approved.status, JSON.stringify(approved.body)).toBe(200);
    expect(approved.body.results[0]).toMatchObject({ id: cardId, approved: true });
    expect(approved.body.notStarted).toBe(0);
    const stale = await request(app).post('/work-board/not-started/approve').set(auth()).send({ pin: PIN, cards: [{ id: cardId, materialHash: 'f'.repeat(64), titleHash: card.body.card.titleHash }] });
    expect(stale.body.results[0].error).toBe('stale-card');
    expect((await request(app).get(`/work-board/cards/${cardId}`).set(auth())).body.card.status).toBe('with-agent');
    const chosen = await request(app).post('/commitments').set(auth()).send({ type: 'one-time-action', userRequest: 'x', agentResponse: 'y', topicId: 42, source: 'agent', cardId: 'wc_0123456789abcdef', followThroughOptOutReason: 'n/a' });
    expect(chosen.status).toBe(400); expect(chosen.body.error).toBe('card-id-not-accepted');
  });

  it('notes: a Bearer note lands in the card\'s conversation at once and shows as the last note; a long note names the limit; a person cannot write one here', async () => {
    const cardId = rt.svc.cardIds().find((id) => rt.svc.view(id)!.card.requestApproved)!;
    const n = await request(app).post(`/work-board/cards/${cardId}/notes`).set(auth()).send({ text: 'Started on the list' });
    expect(n.status, JSON.stringify(n.body)).toBe(201);
    const ck = rt.svc.view(cardId)!.card.conversationKey;
    expect(noteEvents.get(ck)![0].text).toBe('Work board: the agent noted: Started on the list');
    const card = await request(app).get(`/work-board/cards/${cardId}`).set(auth());
    expect(card.body.card.lastNote).toMatchObject({ text: 'Started on the list', eventId: n.body.eventId });
    const long = await request(app).post(`/work-board/cards/${cardId}/notes`).set(auth()).send({ text: 'x'.repeat(4001) });
    expect(long.status).toBe(413); expect(long.body.limit).toBe(4000);
    const pin = await request(app).post(`/work-board/cards/${cardId}/notes`).set(auth()).send({ pin: PIN, text: 'from the console' });
    expect(pin.status).toBe(403);
    await rt.controller.tick();
    expect(rt.svc.view(cardId)!.card.notes).toHaveLength(1);
  });

  it('deliver: without itemId a note only; with itemId and evidence the item is evidenced and the last one claims the card done', async () => {
    const owned = tracker.getAll().find((c) => c.requesterIsOwner)!;
    const cardId = requestCardId('m1', owned.id);
    // make the card workable for the write (lift its hold as the holder would)
    rt.svc.liftHold(cardId, 'quiet');
    const d = await request(app).post(`/commitments/${owned.id}/deliver`).set(auth()).send({ deliveryMessageId: '77', evidence: 'Tidied and sorted', itemId: 'm1' });
    expect(d.status, JSON.stringify(d.body)).toBe(200);
    expect(d.body.card).toMatchObject({ cardId, noted: true, evidenced: true, claimed: true });
    const card = await request(app).get(`/work-board/cards/${cardId}`).set(auth());
    expect(card.body.card.done).toBe(true);
    expect(card.body.card.closeoutLabel).toBe('closed by the agent on its own word');
    const tooLong = await request(app).post('/commitments/CMT-999/deliver').set(auth()).send({ evidence: 'x'.repeat(501) });
    expect(tooLong.status).toBe(400);
  });

  it('/feedback requires a source when the board is on and refuses an operator conversation, naming the routes', async () => {
    const none = await request(app).post('/feedback').set(auth()).send({ type: 'bug', title: 'A real bug in the thing', description: 'When I do X the server answers Y instead of Z, every time, since the last update.' });
    expect(none.status).toBe(400); expect(none.body.error).toBe('source-required'); expect(none.body.routes.commitments).toContain('/commitments');
    const op = await request(app).post('/feedback').set(auth()).send({ type: 'feature', title: 'Justin asked for a thing', description: 'He wants the list sorted by date, with the newest first, in the app.', source: { kind: 'operator-conversation', conversationKey: 'telegram:42' } });
    expect(op.status).toBe(400); expect(op.body.error).toBe('operator-request-not-feedback');
    const ok = await request(app).post('/feedback').set(auth()).send({ type: 'bug', title: 'A real bug in the thing', description: 'When I do X the server answers Y instead of Z, every time, since the last update.', source: { kind: 'agent' } });
    expect([201, 422, 500]).toContain(ok.status); // past the source rule: the manager's own checks decide
    expect(ok.body.error).not.toBe('source-required');
  });

  it('DELETE /trust/requests/:id withdraws through the service and maps its refusals; approve-and-widen raises the board-policy request with the record', async () => {
    const ok = await request(app).delete('/trust/requests/tr-aaaaaaaaaaaa-ABCD').set(auth());
    expect(ok.status).toBe(200); expect(ok.body.status).toBe('withdrawn'); expect(withdrawn).toContain('tr-aaaaaaaaaaaa-ABCD');
    expect((await request(app).delete('/trust/requests/tr-aaaaaaaaaaaa-GONE').set(auth())).status).toBe(404);
    expect((await request(app).delete('/trust/requests/tr-aaaaaaaaaaaa-POLICY').set(auth())).status).toBe(409);
    expect((await request(app).delete('/trust/requests/not-an-id').set(auth())).status).toBe(400);
    telegramRows.set('42:3003', { text: 'And archive the old ones', fromUser: true, forwarded: false, telegramUserId: 888 });
    const r = await request(app).post('/commitments').set(auth()).send({ type: 'one-time-action', userRequest: 'archive old venues', agentResponse: 'I will archive them', topicId: 42, source: 'agent', sourceMessageId: '3003', followThroughOptOutReason: 'tracked on the work board' });
    const cardId = requestCardId('m1', r.body.id);
    await waitFor(() => rt.svc.cardIds().includes(cardId));
    const c = await request(app).get(`/work-board/cards/${cardId}`).set(auth());
    // Widening proposes the cards still waiting after the selected card is approved.
    const waiting = rt.svc.createCard({ kind: 'agent' }, {
      title: 'Tidy archive labels', need: 'Make labels consistent', outward: false,
      doneWhen: [{ id: 'd1', text: 'Labels are consistent', certify: 'agent-may-certify' }],
    });
    if (!waiting.ok) throw new Error(JSON.stringify(waiting));
    const widen = await request(app).post('/work-board/not-started/approve-and-widen').set(auth()).send({ pin: PIN, cards: [{ id: cardId, materialHash: c.body.card.materialHash, titleHash: c.body.card.titleHash }] });
    expect(widen.status, JSON.stringify(widen.body)).toBe(200);
    expect(widen.body.results[0]).toMatchObject({ approved: true });
    expect(widen.body.request.status).toBe('sent');
    const cohort = rt.svc.cardsReleasedUnder('outward-only');
    expect(cohort).toContain(`${waiting.cardId}:${rt.svc.view(waiting.cardId)!.card.materialHash}`);
    expect(proposals).toEqual([expect.objectContaining({ kind: 'board-policy-bound', cohort, count: cohort.length })]);
    expect(widen.body.message).toContain('answer it in your chat or on your phone');
  });

  it('with the board off every new route answers 503, and /feedback no longer asks for a source', async () => {
    const off = { ...((server as unknown as { options?: unknown }).options ?? {}) };
    void off;
    const cfg = { projectName: 'awc-off', projectDir: project.projectDir, stateDir: project.stateDir, port: 0, authToken: AUTH, dashboardPin: PIN, version: '0.0.0', workBoard: { enabled: false }, sessions: { tmuxPath: '/usr/bin/tmux', claudePath: '/usr/bin/echo', projectDir: project.projectDir, maxSessions: 3, protectedSessions: [], completionPatterns: [] }, scheduler: { jobsFile: '', enabled: false, maxParallelJobs: 1 }, users: [], messaging: [], monitoring: {}, updates: {} } as unknown as InstarConfig;
    const feedback = new FeedbackManager({ enabled: true, webhookUrl: 'https://example.invalid/feedback', feedbackFile: path.join(project.stateDir, 'feedback-off.json') } as never);
    const s2 = new AgentServer({ config: cfg, sessionManager: createMockSessionManager() as never, state: project.state, feedback });
    const a2 = s2.getApp();
    for (const p of ['/work-board/cards/wc_0123456789abcdef/notes', '/work-board/not-started/approve', '/work-board/not-started/approve-and-widen']) {
      const r = await request(a2).post(p).set(auth()).send({});
      expect(r.status, p).toBe(503); expect(r.body.error).toBe('work-board-disabled');
    }
    const fb = await request(a2).post('/feedback').set(auth()).send({ type: 'bug', title: 'A real bug in the thing', description: 'When I do X the server answers Y instead of Z, every time, since the last update.' });
    expect(fb.body.error).not.toBe('source-required');
    expect(fs.existsSync(project.stateDir)).toBe(true);
  });
  it('keeps agent-internal work out of default board, Projects and Needs while retaining an explicit agent view', async () => {
    const before=await request(app).get('/work-board').set(auth());
    const created=await request(app).post('/work-board/cards').set(auth()).send({source:{conversationKey:'telegram:987654',messageId:'1'},title:'Keep the model registry current',need:'Keep the model registry current',carrier:'agent',outward:false,doneWhen:[{id:'d1',text:'Checked',certify:'agent-may-certify'}]});
    expect(created.status,JSON.stringify(created.body)).toBe(201);
    const id=created.body.cardId;
    const card=await request(app).get('/work-board/cards/'+id).set(auth());
    expect(card.body.card).toMatchObject({agentInternal:true,conversationAvailable:false,status:'not-started',lane:'with-agent'});
    expect(card.body.card.needLine).not.toMatch(/your approval/);
    const board=await request(app).get('/work-board').set(auth());
    expect(board.body.ownerProjectionVersion).toBe(1);
    expect(board.body.waitingOnYou).toBe(before.body.waitingOnYou);
    expect(board.body.lanes.flatMap((l:any)=>l.cards).some((c:any)=>c.id===id)).toBe(false);
    const agents=await request(app).get('/mobile/work-board?view=agent').set(auth());
    expect(agents.status).toBe(200);
    expect(agents.body.view).toBe('agent');
    expect(agents.body.waitingOnYou).toBe(0);
    expect(agents.body.lanes.flatMap((l:any)=>l.cards).find((c:any)=>c.id===id)?.agentInternal).toBe(true);
    const projects=await request(app).get('/work/projects').set(auth());
    expect(JSON.stringify(projects.body)).not.toContain(id);
    const needs=await request(app).get('/needs?view=agent').set(auth());
    expect(needs.status).toBe(200);
    expect(JSON.stringify(needs.body)).not.toContain(id);
    expect(needs.body.items.some((n:any)=>n.id==='work:not-started'||n.key==='work:not-started')).toBe(false);
    expect((await request(app).get('/work-board?view=other').set(auth())).status).toBe(400);
    const source = await request(app).get('/work-board?sourceConversationKey=telegram%3A987654').set(auth());
    expect(source.status).toBe(200);
    expect(source.body.cards).toEqual([]);
    expect(source.body.total).toBe(0);
    const owner = {kind:'person',personKey:'owner',proof:'pin',isOwner:true} as const;
    expect(rt.svc.tap(owner,id,{action:'approve',materialHash:rt.svc.view(id)!.card.materialHash}).ok).toBe(true);
    const pickup = rt.svc.view(id)!.pickups.find(p=>p.status==='pending')!;
    expect(pickup).toBeTruthy();
    expect(rt.svc.writeSystem('dispatched',id,{for:pickup.cause.id,attempt:1,outcome:'parked',reason:'decision:test'}).ok).toBe(true);
    const ownerBoard = await request(app).get('/work-board').set(auth());
    const agentBoard = await request(app).get('/work-board?view=agent').set(auth());
    expect(agentBoard.body.pickups.parked).toBeGreaterThanOrEqual(1);
    expect(ownerBoard.body.pickups.parked).toBe(before.body.pickups.parked);

  });


  it('returns the live card address when a withdrawn promise is written again', async () => {
    telegramRows.set('42:508', { text: 'Order the samples', fromUser: true, forwarded: false, telegramUserId: 777 });
    const record = () => request(app).post('/commitments').set(auth()).send({ type: 'one-time-action',
      userRequest: 'Order the samples', agentResponse: 'I will sort the samples', topicId: 42, source: 'agent',
      sourceMessageId: '508', followThroughOptOutReason: 'tracked on the work board' });
    const first = await record().expect(201);
    await waitFor(() => rt.svc.cardIds().includes(first.body.cardId));
    await request(app).post(`/commitments/${first.body.id}/withdraw`).set(auth()).send({ reason: 'Replaced' }).expect(200);
    const next = await record().expect(201);
    expect(next.body.id).not.toBe(first.body.id);
    expect(next.body).toMatchObject({ cardId: first.body.cardId, cardPending: false });
    expect(rt.svc.view(first.body.cardId)!.card.refs.map(r => r.id)).toEqual([`m1:${first.body.id}`, `m1:${next.body.id}`]);
  });

  it('joins an earlier duplicate without losing its HTTP address or its history', async () => {
    telegramRows.set('42:510', { text: 'Arrange the samples', fromUser: true, forwarded: false, telegramUserId: 777 });
    const record = () => request(app).post('/commitments').set(auth()).send({ type: 'one-time-action',
      userRequest: 'Arrange the samples', agentResponse: 'I will arrange the samples', topicId: 42, source: 'agent',
      sourceMessageId: '510', followThroughOptOutReason: 'tracked on the work board' });
    const first = await record().expect(201);
    await waitFor(() => rt.svc.cardIds().includes(first.body.cardId));
    await request(app).post(`/commitments/${first.body.id}/withdraw`).set(auth()).send({ reason: 'Replaced' }).expect(200);
    const gate = rt.gate!;
    const original = gate.linkRepeat;
    let id: string;
    try {
      gate.linkRepeat = () => null;
      const second = await record().expect(201);
      id = second.body.cardId;
      await waitFor(() => rt.svc.cardIds().includes(id));
    } finally { gate.linkRepeat = original; }
    expect(id).not.toBe(first.body.cardId);
    const before = rt.svc.recordsOf(id);
    gate.sweep();
    const get = (key: string) => request(app).get('/work-board/cards/' + key).set(auth()).expect(200);
    expect((await get(id)).body.card).toMatchObject({ joinedInto: first.body.cardId,
      needLine: 'Joined with the other card of the same request', archives: [] });
    expect((await get(first.body.cardId)).body.card.joinedCards).toEqual([id]);
    expect(rt.svc.recordsOf(id)).toEqual(before);
    const list = await request(app).get('/work-board').set(auth()).expect(200);
    const ids = list.body.lanes.flatMap((l: { cards: { id: string }[] }) => l.cards.map(c => c.id));
    expect(ids).toContain(first.body.cardId);
    expect(ids).not.toContain(id);
  });

  it('returns the recorded promise even when linking fails before the response', async () => {
    const gate = rt.gate!;
    const before = tracker.getAll().length;
    const original = Reflect.get(gate, 'linkRepeat');
    let failed = false;
    try {
      Reflect.set(gate, 'linkRepeat', () => {
        if (!failed) { failed = true; throw new Error('link unavailable'); }
        return null;
      });
      const result = await request(app).post('/commitments').set(auth()).send({ type: 'one-time-action',
        userRequest: 'Check a sample', agentResponse: 'I will check the sample', topicId: 42, source: 'agent',
        sourceMessageId: '509', followThroughOptOutReason: 'tracked on the work board' });
      expect(result.status).toBe(201);
      expect(tracker.getAll()).toHaveLength(before + 1);
      expect(result.body.cardId).toBe(requestCardId('m1', result.body.id));
      await waitFor(() => rt.svc.cardIds().includes(result.body.cardId));
    } finally { Reflect.set(gate, 'linkRepeat', original); }
  });

  async function sampleDelivery(message: string) {
    const text = 'Label the sample ' + message;
    telegramRows.set('42:' + message, { text, fromUser: true, forwarded: false, telegramUserId: 777 });
    const r = await request(app).post('/commitments').set(auth()).send({ type: 'one-time-action',
      userRequest: text, agentResponse: 'I will label the sample', topicId: 42, source: 'agent',
      sourceMessageId: message, followThroughOptOutReason: 'tracked on the work board' }).expect(201);
    await waitFor(() => rt.svc.cardIds().includes(r.body.cardId));
    return { id: r.body.id as string, view: () => rt.svc.view(r.body.cardId)!.card };
  }

  it('accepts an item after delivery without duplicating the note, evidence or claim', async () => {
    const { id, view } = await sampleDelivery('31');
    const submit = (itemId?: string) => request(app).post(`/commitments/${id}/deliver`).set(auth())
      .send({ evidence: 'Label in the catalogue', itemId });
    await submit().expect(200);
    const original = tracker.get(id)!.resolvedAt;
    const answer = await submit('m1');
    expect(answer.status).toBe(200);
    expect(answer.body.card).toMatchObject({ noted: false, evidenced: true, claimed: true });
    await submit('m1').expect(200);
    expect(view().evidence).toHaveLength(1);
    expect(view().claims).toHaveLength(1);
    expect(noteEvents.get(view().conversationKey)).toHaveLength(1);
    expect(tracker.get(id)!.resolvedAt).toBe(original);
  });

  it('checks the author and conversation at the owner and never applies part of a refused link', async () => {
    const { id } = await sampleDelivery('61');
    const own = { text: 'Label the blue sample', fromUser: true, forwarded: false, telegramUserId: 777 };
    telegramRows.set('42:62', own);
    telegramRows.set('42:63', { ...own, fromUser: false });
    telegramRows.set('43:64', own);
    telegramRows.set('42:65', { ...own, telegramUserId: 888 });
    const forward = (args: Record<string, unknown>, gate = rt.gate) => applyOwnerMutation(tracker, {
      id, origin: 'm1', callerMachineId: 'm2', requestedAt: new Date().toISOString(), opKey: JSON.stringify(args),
      op: 'patch-beacon', args,
    }, gate);
    const original = tracker.get(id);
    const args = { answersMessageId: '62' };
    for (const bad of [{ ...args, priority: 'low' }, ...['63', '64', '65', '66'].map(answersMessageId => ({ answersMessageId }))]) {
      expect(await forward(bad)).toMatchObject({ verdict: 'invalid-transition', reason: expect.any(String) });
    }
    expect(await forward(args, null)).toMatchObject({ verdict: 'invalid-transition', reason: expect.any(String) });
    expect(tracker.get(id)).toEqual(original);
    expect((await forward(args)).verdict).toBe('applied');
    const linked = tracker.get(id);
    expect(linked).toMatchObject({ sourceMessageId: '61', answersMessages: ['62'] });
    // A repeat is answered from the promise itself, also once the message is too old to be read.
    telegramRows.delete('42:62');
    expect((await forward(args)).verdict).toBe('applied');
    expect(tracker.get(id)).toEqual(linked);
    const closing = tracker.mutate(id, c => ({ ...c, status: 'delivered' }));
    const racing = forward({ answersMessageId: '61' });
    const finished = await closing;
    expect((await racing).verdict).toBe('invalid-transition');
    expect((await request(app).patch('/commitments/' + id).set(auth()).send(args)).status).toBe(409);
    expect(tracker.get(id)).toEqual(finished);
    // A promise without a person takes both facts of the message: who asked, and that it was not the owner.
    const open = tracker.record({ type: 'one-time-action', topicId: 42, source: 'manual', userRequest: 'Sort the samples', agentResponse: 'I will sort them' });
    const taken = await request(app).patch('/commitments/' + open.id).set(auth()).send({ answersMessageId: '65' });
    expect(taken.body).toMatchObject({ requesterPersonKey: 'juniper', requesterIsOwner: false, answersMessages: ['65'] });
  });

  it('serializes competing message links without losing one or admitting more than one hundred', async () => {
    const { id } = await sampleDelivery('70');
    const ids = Array.from({ length: 11 }, (_, i) => String(i + 71));
    for (const mid of ids) telegramRows.set('42:' + mid, { text: 'Label sample ' + mid, fromUser: true, forwarded: false, telegramUserId: 777 });
    const patch = (answersMessageId: string) => request(app).patch('/commitments/' + id).set(auth()).send({ answersMessageId });
    const earlier = Array.from({ length: 90 }, (_, i) => String(i + 1001));
    await tracker.mutate(id, row => ({ ...row, answersMessages: earlier }));
    const initial = tracker.get(id);
    const mixed = await request(app).patch('/commitments/' + id).set(auth()).send({ answersMessageId: ids[0], priority: 'high' });
    expect(mixed.status).toBe(400);
    expect(tracker.get(id)).toEqual(initial);
    const results = await Promise.all(ids.map(patch));
    expect(results.filter(r => r.status === 409)).toHaveLength(1);
    const accepted = ids.filter((_, i) => results[i].status === 200);
    expect(accepted).toHaveLength(10);
    expect(results.find(r => r.status === 409)!.body.error).toContain('100 messages');
    const full = tracker.get(id);
    expect(new Set(full?.answersMessages)).toEqual(new Set([...earlier, ...accepted]));
    expect((await patch(accepted[0]!)).status).toBe(200);
    expect(tracker.get(id)).toEqual(full);
  });

  it('keeps the item and message proof on the owning machine', async () => {
    const { id, view } = await sampleDelivery('32');
    const forward = (opKey: string) => applyOwnerMutation(tracker, {
      id, origin: 'm1', callerMachineId: 'm2', requestedAt: new Date().toISOString(), opKey,
      op: 'deliver', args: { itemId: 'm1', deliveryMessageId: '33' },
    }, rt.gate);
    expect(await forward('first')).toMatchObject({ verdict: 'applied', card: { evidenced: true, claimed: true } });
    await forward('retry');
    expect(view().evidence.map(e => e.text)).toEqual(['message 33']);
    expect(view().claims).toHaveLength(1);
  });
});
