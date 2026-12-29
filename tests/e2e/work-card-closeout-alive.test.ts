// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tier-3 E2E "feature is alive" test for Work Board slice 3 (docs/specs/work-front-doors.md §6, decision 3).
 *
 * Boots the REAL AgentServer on the production init path with a REAL WorkBoardRuntime over a real
 * CoherenceJournal and the real replicated emitter/reader: with the board off the lessons read is an honest
 * 503; with it on, an agent card is closed "Not important" with the PIN, the reason is the agent's lesson and
 * rides its next create answer, a second card closed "Done" sits in the Done lane with its note and its
 * conversation line, every card names its turn and conversation, and a restart (a fresh index from the
 * journal) still shows both closes.
 */
import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CoherenceJournal, type JournalKind } from '../../src/core/CoherenceJournal.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { ReplicatedRecordEmitter } from '../../src/core/ReplicatedRecordEmitter.js';
import { ReplicatedPeerStreamReader } from '../../src/core/ReplicatedPeerStreamReader.js';
import { HybridLogicalClock } from '../../src/core/HybridLogicalClock.js';
import { WORK_CARD_KIND_REGISTRATION, WORK_CARD_RECORD_KIND, WORK_BOARD_STORE_KEY, type UnionEntry } from '../../src/core/WorkCardStore.js';
import { WorkBoardRuntime } from '../../src/core/WorkBoardRuntime.js';

const AUTH = 'test-e2e-work-board';
const PIN = '482913';
const tmpDirs: string[] = [];

function mkConfig(enabled: boolean): { config: InstarConfig; stateDir: string } {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'work-card-closeout-e2e-')); tmpDirs.push(tmpDir);
  const stateDir = path.join(tmpDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
  const config = {
    projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH, dashboardPin: PIN, requestTimeoutMs: 10000, version: '0.0.0',
    workBoard: { enabled },
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
  } as unknown as InstarConfig;
  return { config, stateDir };
}
const sm = () => ({ listRunningSessions: () => [], getSession: () => null }) as never;
const auth = () => ({ Authorization: `Bearer ${AUTH}` });

afterAll(() => { for (const d of tmpDirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/work-card-closeout-alive.test.ts' }); });

interface Rig { runtime: WorkBoardRuntime; journal: CoherenceJournal; lines: Array<{ key: string; id: string; text: string }>; briefs: string[]; conversations: Set<string>; removed: string[] }

function mkRuntime(stateDir: string, opts: { rotateBytes?: number } = {}): Rig {
  const reg = new ReplicatedKindRegistry(); reg.register(WORK_CARD_KIND_REGISTRATION);
  const journal = new CoherenceJournal({
    stateDir, machineId: 'm1', flushIntervalMs: 1_000_000,
    ...(opts.rotateBytes ? { retention: { [WORK_CARD_RECORD_KIND]: { maxFileBytes: opts.rotateBytes, rotateKeep: 0 } } } : {}),
  } as never);
  journal.open(); journal.setReplicatedKindRegistry(reg);
  let t = Date.parse('2026-11-12T20:00:00Z');
  const emitter = new ReplicatedRecordEmitter({ journal, clock: new HybridLogicalClock({ node: 'm1', now: () => (t += 1000) }), registry: reg, origin: 'm1', stores: () => ({ [WORK_BOARD_STORE_KEY]: { enabled: true } }), loadWitness: () => undefined });
  const streams = new ReplicatedPeerStreamReader({ stateDir, registry: reg, selfMachineId: 'm1', autoRebuild: false });
  const lines: Rig['lines'] = []; const briefs: string[] = []; const conversations = new Set<string>(); const removed: string[] = [];
  const runtime = new WorkBoardRuntime({
    machineId: 'm1', enabled: () => true, rawSettings: () => ({}), saveSettings: () => true,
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
      create: (_id, key) => { conversations.add(key); }, exists: (key) => conversations.has(key),
      appendSystemLine: (key, id, text) => { if (!lines.some((l) => l.id === id)) lines.push({ key, id, text }); },
      remove: (key) => { conversations.delete(key); removed.push(key); },
      serves: () => true, aliasFor: () => 7, hasLiveSession: () => false,
      dispatchSystem: async (input) => { briefs.push(input.text); return { outcome: 'spawned' }; },
      injectLive: () => false, attachment: () => null, lastPersonMessageAt: () => null,
    },
    relayReady: () => true, capacityProbe: () => ({ ok: true }),
    ownerPersonKey: () => 'owner', displayName: () => 'Justin', timezone: () => 'America/Los_Angeles',
    detectCredential: (text) => (/sk-ant-[A-Za-z0-9]{10,}/.test(text) ? 'anthropic-api-key' : null),
    ledgerNote: () => {}, degradation: () => {}, leaseHolder: () => 'm1',
  });
  return { runtime, journal, lines, briefs, conversations, removed };
}

describe('Work Board slice 3 E2E (feature is alive)', () => {
  it('with the board off the lessons read answers an honest 503', async () => {
    const { config, stateDir } = mkConfig(false);
    const server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir) });
    await server.start();
    try {
      const r = await request(server.getApp()).get('/work-board/lessons').set(auth());
      expect(r.status).toBe(503); expect(r.body.error).toBe('work-board-disabled');
    } finally { await server.stop(); }
  });

  it('Done and Not important through the real routes, the lessons, the turn and the conversation, across a restart', async () => {
    const { config, stateDir } = mkConfig(true);
    const rig = mkRuntime(stateDir);
    rig.runtime.start();
    const late = { ledgerNote: null, ownerPersonKey: null, displayName: null };
    const server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir), workBoard: () => rig.runtime, workBoardLate: late });
    await server.start();
    const app = server.getApp();
    let first = ''; let second = '';
    try {
      const a = await request(app).post('/work-board/cards').set(auth()).send({ title: 'Pick a venue', need: 'Choose one', doneWhen: [{ id: 'd1', text: 'Booked' }], outward: true, recommendation: 'Book Hall A: it fits 40 and is near the station.', whyYou: 'Only you can choose where the launch is held.' });
      expect(a.status, JSON.stringify(a.body)).toBe(201);
      first = a.body.cardId;
      expect(a.body.card).toMatchObject({ turn: 'you', started: false, conversation: { kind: 'app', key: a.body.conversationKey } });
      expect(a.body.lessons).toEqual([]);

      // The agent's token cannot close it; the PIN can. Done needs its note; a waiting card is declined without a reason.
      expect((await request(app).post(`/work-board/cards/${first}/tap`).set(auth()).send({ action: 'archive', closeAs: 'not-important', note: 'no' })).status).toBe(403);
      const noNote = await request(app).post(`/work-board/cards/${first}/tap`).set(auth()).send({ action: 'archive', closeAs: 'done', pin: PIN });
      expect(noNote.status).toBe(400); expect(noNote.body.error).toBe('note-required');
      const declined = await request(app).post(`/work-board/cards/${first}/tap`).set(auth()).send({ action: 'archive', closeAs: 'not-important', pin: PIN });
      expect(declined.status, JSON.stringify(declined.body)).toBe(200);
      expect(declined.body.card).toMatchObject({ lane: 'archived', closeout: { as: 'not-important', note: 'No reason given.' } });
      const reopened = await request(app).post(`/work-board/cards/${first}/tap`).set(auth()).send({ action: 'unarchive', names: declined.body.card.closeout.tapId, titleHash: declined.body.card.titleHash, pin: PIN });
      expect(reopened.status, JSON.stringify(reopened.body)).toBe(200);
      const closed = await request(app).post(`/work-board/cards/${first}/tap`).set(auth()).send({ action: 'archive', closeAs: 'not-important', note: 'We already chose last week', pin: PIN });
      expect(closed.status, JSON.stringify(closed.body)).toBe(200);
      expect(closed.body.card).toMatchObject({ lane: 'archived', turn: 'nobody', closeout: { as: 'not-important', note: 'We already chose last week' } });

      const lessons = await request(app).get('/work-board/lessons').set(auth());
      expect(lessons.status).toBe(200);
      expect(lessons.body.lessons.map((l: { reason: string; cardId: string }) => [l.reason, l.cardId])).toEqual([['We already chose last week', first]]);
      // SEC-122: the lesson names the title that was closed; the card's close-out carries it too.
      expect(lessons.body.lessons[0]).toMatchObject({ cardTitle: 'Pick a venue' });
      expect(lessons.body.lessons[0].retitledAfterClose).toBeUndefined();
      expect(closed.body.card.closeout).toMatchObject({ title: 'Pick a venue' });

      const b = await request(app).post('/work-board/cards').set(auth()).send({ title: 'Book catering', need: 'Order food', doneWhen: [{ id: 'd1', text: 'Ordered' }], outward: true, recommendation: 'Order from the usual caterer.', whyYou: 'You approve the catering budget.' });
      expect(b.status).toBe(201);
      second = b.body.cardId;
      expect(b.body.lessons.map((l: { reason: string }) => l.reason)).toEqual(['We already chose last week']);
      const done = await request(app).post(`/work-board/cards/${second}/tap`).set(auth()).send({ action: 'archive', closeAs: 'done', note: 'Ordered by phone', pin: PIN });
      expect(done.status, JSON.stringify(done.body)).toBe(200);
      const board = await request(app).get('/work-board').set(auth());
      const doneLane = board.body.lanes.find((l: { lane: string }) => l.lane === 'done');
      expect(doneLane.cards.map((c: { id: string }) => c.id)).toEqual([second]);
      // The route names the person from the agent's own config (not the rig's displayName), so match the close itself.
      expect(rig.lines.some((l) => l.text.startsWith('Work board: ') && l.text.includes(' closed this as done: "Ordered by phone"')), JSON.stringify(rig.lines.map((l) => l.text))).toBe(true);
    } finally { await server.stop(); rig.runtime.stop(); rig.journal.close(); }

    const again = mkRuntime(stateDir);
    again.runtime.start();
    try {
      expect(again.runtime.svc.view(first)!.card.closeout).toMatchObject({ as: 'not-important', note: 'We already chose last week', title: 'Pick a venue' });
      expect(again.runtime.svc.view(second)!.card.closeout).toMatchObject({ as: 'done', note: 'Ordered by phone' });
      expect(again.runtime.svc.dismissalLessons().map((l) => l.cardId)).toEqual([first]);
    } finally { again.runtime.stop(); again.journal.close(); }
  });

  it('"don\'t ask me again about this kind": recorded with the PIN approval, read by the next agent, taken back on another card, kept across a restart', async () => {
    const { config, stateDir } = mkConfig(true);
    const boot = async () => {
      const rig = mkRuntime(stateDir); rig.runtime.start();
      const server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir), workBoard: () => rig.runtime, workBoardLate: { ledgerNote: null, ownerPersonKey: null, displayName: null } });
      await server.start();
      return { rig, server, app: server.getApp() };
    };
    const KIND = 'restarting our own machines';
    const body = { title: 'Restart the test machine', need: 'It holds an old version', doneWhen: [{ id: 'd1', text: 'Restarted' }], outward: false, act: 'restart', askKind: KIND, recommendation: 'Restart it now.', whyYou: 'You asked to see restarts first.' };
    let one = await boot(); let id = '';
    try {
      const made = await request(one.app).post('/work-board/cards').set(auth()).send(body);
      expect(made.status, JSON.stringify(made.body)).toBe(201);
      expect(made.body.card.askKind).toBe(KIND); expect(made.body.stopAsking).toEqual([]);
      id = made.body.cardId;
      const { materialHash, titleHash } = made.body.card;
      const tap = { action: 'approve', materialHash, titleHash, askKindShown: KIND, stopAskingAbout: 'restarting test machines' };
      expect((await request(one.app).post(`/work-board/cards/${id}/tap`).set(auth()).send(tap)).status).toBe(403);
      const r = await request(one.app).post(`/work-board/cards/${id}/tap`).set(auth()).send({ ...tap, pin: PIN });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body.card).toMatchObject({ approved: true, stopAsking: { about: 'restarting test machines' } });
      // A second agent opening the same kind of card gets the entry, and its card still waits for the owner.
      const next = await request(one.app).post('/work-board/cards').set(auth()).send({ ...body, title: 'Restart the second test machine' });
      expect(next.status, JSON.stringify(next.body)).toBe(201);
      expect(next.body.stopAsking).toHaveLength(1);
      expect(next.body.stopAsking[0]).toMatchObject({ kind: 'stop-asking', about: 'restarting test machines', cardId: id });
      expect(next.body.card.approved).toBe(false);
      // On the second card the owner asks for the same thing and takes it back again.
      const other = `/work-board/cards/${next.body.cardId}/tap`;
      const wished = await request(one.app).post(other).set(auth()).send({ action: 'approve', materialHash: next.body.card.materialHash, titleHash: next.body.card.titleHash, askKindShown: KIND, stopAskingAbout: KIND, pin: PIN });
      expect(wished.status, JSON.stringify(wished.body)).toBe(200);
      expect((await request(one.app).get('/work-board/lessons').set(auth())).body.stopAsking).toHaveLength(2);
      const back = await request(one.app).post(other).set(auth()).send({ action: 'ask-again', names: wished.body.card.stopAsking.tapId, titleHash: next.body.card.titleHash, pin: PIN });
      expect(back.status, JSON.stringify(back.body)).toBe(200);
      expect(back.body.card).toMatchObject({ approved: true, stopAsking: null });
    } finally { await one.server.stop(); one.rig.runtime.stop(); one.rig.journal.close(); }

    one = await boot();
    try {
      const read = await request(one.app).get('/work-board/lessons').set(auth());
      expect(read.body.stopAsking.map((s: { about: string }) => s.about)).toEqual(['restarting test machines']);
    } finally { await one.server.stop(); one.rig.runtime.stop(); one.rig.journal.close(); }
  });
});
const _kind: JournalKind = WORK_CARD_RECORD_KIND as JournalKind; void _kind;
