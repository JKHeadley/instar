// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * cos-measured-done-items (docs/specs/cos-measured-done-items.md §§2.1–2.6) through the server: scoped session tokens on
 * the real auth middleware, the real routes, the real Chief of Staff loop and wait cards, and both stores on a real
 * journal on disk. The owner's saved card is read back by a second board service built from that disk, and GET /needs is
 * read with the owner filter off and on, before a move, after it, and after the owner's restore from the notice's link.
 */
import { describe, it, expect, afterAll, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import express from 'express';
import request from 'supertest';
import { authMiddleware } from '../../src/server/middleware.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { restorePath } from '../../src/server/chiefOfStaffAgentItemRoute.js';
import { CoherenceJournal } from '../../src/core/CoherenceJournal.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { ReplicatedRecordEmitter } from '../../src/core/ReplicatedRecordEmitter.js';
import { HybridLogicalClock } from '../../src/core/HybridLogicalClock.js';
import { CHIEF_OF_STAFF_KIND_REGISTRATION, CHIEF_OF_STAFF_RECORD_KIND, CHIEF_OF_STAFF_STORE_KEY, buildBindingPut, buildIntent, buildOutcome, buildCheckEvent, buildLifecycleEvent, buildOwnerWordEvent, foldBindingState, doneItemCheckRef, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import { ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS, clampLoopConfig, type ChiefOfStaffLoopDeps, type EvidenceBundle } from '../../src/core/ChiefOfStaffLoop.js';
import { telegramNoticeReceipt } from '../../src/core/ChiefOfStaffMeasuredItems.js';
import { composeProjects } from '../../src/server/workProjectsRoutes.js';
import { ChiefOfStaffWaitCards, waitCardId } from '../../src/core/ChiefOfStaffWaitCards.js';
import { answerCardQuestion } from '../../src/server/workCardTelegramTap.js';
import { WorkBoardService, resolveWorkBoardSettings } from '../../src/core/WorkBoardService.js';
import { WORK_BOARD_STORE_KEY, WORK_CARD_KIND_REGISTRATION, WORK_CARD_RECORD_KIND } from '../../src/core/WorkCardStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { detectTmuxPath } from '../../src/core/Config.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { usePrivateTmuxServer } from '../helpers/privateTmuxServer.js';

usePrivateTmuxServer(detectTmuxPath(), 'tests/integration/cos-measured-restore.test.ts');

const AUTH = 'tok-measured';
const CK = 'telegram:42';
const ROOT_TOPIC = 900;
const GOAL = 'Agent Management';
const ITEM = 'The retest passes on the M5 twice';
const OWN = 'Justin likes the new layout <b>';
const COND = 'Two consecutive green retests on the M5';
const WHY = 'A test result anyone can read, not a choice for the owner';
const T0 = Date.parse('2026-12-21T08:00:00Z');
const SESSIONS: Record<string, { sessionId: string; placeKey: string }> = {
  mps_chief: { sessionId: 'echo-chief', placeKey: `telegram:topic:${ROOT_TOPIC}` },
  mps_reviewer: { sessionId: 'echo-reviewer', placeKey: 'telegram:topic:777' },
  mps_project: { sessionId: 'echo-project', placeKey: 'telegram:topic:42' },
};
const dirs: string[] = []; const servers: Server[] = []; const journals: CoherenceJournal[] = [];
afterAll(() => {
  for (const s of servers) s.close();
  for (const j of journals) j.close();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/cos-measured-restore.test.ts' });
});

type Row = { id: string; source: string; title: string };
async function rig(doneDefinition: Array<Record<string, unknown>>, momentum = false, sessionManager: unknown = { listRunningSessions: () => [], killSession: () => true }, telegram: unknown = null) {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cos-measured-')); dirs.push(stateDir);
  const w = { now: T0, holds: true, deterministic: 'pass' as 'pass' | 'fail', verdict: 'moving' as 'moving' | 'waiting-on-user', log: [] as Array<Record<string, unknown>>, notes: [] as unknown[][], during: null as (() => void) | null, durable: null as (() => void) | null, gathers: 0, lost: 0 };
  /** Runs once: what happens while the server is waiting. */
  const once = (k: 'during' | 'durable') => { const f = w[k]; w[k] = null; f?.(); };
  const reg = new ReplicatedKindRegistry(); reg.register(CHIEF_OF_STAFF_KIND_REGISTRATION); reg.register(WORK_CARD_KIND_REGISTRATION as never);
  const journal = new CoherenceJournal({ stateDir, machineId: 'm1', flushIntervalMs: 1_000_000 }); journal.open(); journal.setReplicatedKindRegistry(reg); journals.push(journal);
  let tick = 0;
  const emitter = new ReplicatedRecordEmitter({ journal, clock: new HybridLogicalClock({ node: 'm1', now: () => w.now + ++tick }), registry: reg, origin: 'm1', stores: () => ({ [CHIEF_OF_STAFF_STORE_KEY]: { enabled: true }, [WORK_BOARD_STORE_KEY]: { enabled: true } }), loadWitness: () => undefined });
  const read = (kind: string) => { journal.flush(); return journal.readTail(kind, 10_000).entries.map((e) => ({ data: e.data as Record<string, unknown>, origin: 'm1' })).reverse(); };
  /** Without the `lost` oldest checks: the server reads only the newest records of all projects together. */
  const loadUnion = (): UnionEntry[] => { let lost = w.lost; return read(CHIEF_OF_STAFF_RECORD_KIND).filter((e) => e.data.recordType !== 'check-event' || lost-- <= 0); };
  const settings = resolveWorkBoardSettings({});
  /** A board service over what is on disk: used live, and built again to read a card back as a restarted server would. */
  const board = () => new WorkBoardService({
    machineId: 'm1', emit: (key, build) => emitter.emit(WORK_BOARD_STORE_KEY, key, build) as never,
    loadUnion: () => read(WORK_CARD_RECORD_KIND) as never, now: () => w.now, settings: () => settings, ownerPersonKey: () => 'owner', detectCredential: () => null,
    dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: new Date(Math.ceil(ms / 86_400_000) * 86_400_000).toISOString() }), displayName: (k) => k,
  });
  const svc = board();
  const deps: ChiefOfStaffLoopDeps = {
    now: () => ++w.now, machineId: 'm1', enabled: () => true, holdsLease: () => w.holds, config: () => clampLoopConfig({ ...CHIEF_OF_STAFF_LOOP_DEFAULTS }),
    journal: { emit: (k, b) => { const r = emitter.emit(CHIEF_OF_STAFF_STORE_KEY, k, b); return { outcome: r.outcome, ...(r.seq !== undefined ? { seq: r.seq } : {}) }; }, loadUnion, loadUnionComplete: loadUnion, loadUnionCompleteReadOnly: loadUnion, readDashboard: async () => ({ complete: loadUnion(), recent: loadUnion() }), awaitDurable: async () => { once('durable'); } } as ChiefOfStaffLoopDeps['journal'],
    verifyRenewal: () => true,
    gather: async (): Promise<EvidenceBundle> => { w.gathers++; once('during'); return { conversationKey: CK, items: [{ id: 'run', source: 'run', ageMs: 1000, value: 'none', unknown: false }], netDiffLines: 0, mergedPrsSinceLastCheck: 0, doneItems: { pr: w.deterministic }, liveSession: false, conversationTail: [], lastOwnerMessageAt: null, lastAgentMessageAt: null, overdueCommitments: 0 }; },
    judge: async () => ({ verdict: w.verdict, citedIds: ['run'], reason: 'r' }),
    protocol: { claim: async () => ({ outcome: 'started', runId: 'r' }), standDown: () => null, settleOpenIntent: async () => 'lost', operatorLeaseLive: () => true } as never,
    mirrorInitiativeStatus: () => {}, sendNote: async (...a: unknown[]) => { w.notes.push(a); }, sendImmediate: async () => {}, statusUrl: () => null, localHour: () => 8,
    rootConversationKey: () => `telegram:${ROOT_TOPIC}`, restoreSecret: () => AUTH, restoreLink: (ck, item, token) => `https://echo.example.dev${restorePath(ck, item, token)}`,
    noticeReceipt: (ref) => telegramNoticeReceipt(w.log.filter((r) => r.messageId === Number(ref)) as never, ROOT_TOPIC, ref),
    waitCards: new ChiefOfStaffWaitCards({ enabled: () => true, board: () => svc, ensureConversation: () => {}, telegramAnswer: answerCardQuestion, ownerName: () => 'Justin', ...(momentum ? { momentumOwnerWait: () => true } : {}) }),
    ...(momentum ? { momentumFacet: () => ({ facet: null, coveredNodes: ['n1'], uncoveredNodes: ['n2'], ownerWait: true }) } : {}),
  };
  const loop = new ChiefOfStaffLoop(deps);
  emitter.emit(CHIEF_OF_STAFF_STORE_KEY, `binding:${CK}`, buildBindingPut({ conversationKey: CK, goal: GOAL, doneDefinition, checkCadenceHours: 24, linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: new Date(T0 - 3_600_000).toISOString() } as never));

  let lastCtx: RouteContext;
  const boot = async (filterOn: boolean) => {
    const config = { projectName: 'echo', projectDir: stateDir, stateDir, port: 0, authToken: AUTH, developmentAgent: true, needsYou: { ownerAdmission: { enabled: filterOn } }, sessions: {}, scheduler: {}, threadline: { operatorChannel: { enabled: false } } };
    const ctx = {
      config, startTime: new Date(), scheduler: null, meshSelfId: 'm1', resolvePeerUrls: () => [],
      sessionManager, telegram, state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], getCoherenceJournal: () => undefined, get: () => null },
      chiefOfStaffLoop: loop, workBoardLate: { ledgerNote: null, ownerPersonKey: null, displayName: null },
      workBoard: () => ({ svc, controller: null, settings: () => settings, conversationAvailable: () => true, ensureConversation: () => {}, behind: () => null, lastWrittenOn: () => null, repliedAfterQuestion: () => false, brokenAttachments: () => [], when: (iso: string) => iso, holdsLease: () => w.holds }),
    } as unknown as RouteContext;
    lastCtx = ctx;
    const app = express(); app.use(express.json());
    app.use(authMiddleware(() => AUTH, 'echo', undefined, undefined, (t) => (SESSIONS[t] ? { ...SESSIONS[t], audience: { kind: 'operator' } } as never : null), undefined, (t) => t === 'dst_dashboard'));
    app.use(createRoutes(ctx));
    const s = await new Promise<Server>((ok) => { const l = app.listen(0, '127.0.0.1', () => ok(l)); }); servers.push(s);
    config.port = (s.address() as { port: number }).port;
    return app;
  };
  const off = await boot(false);
  const post = (session: string, name: string, item: string, body: Record<string, unknown>) => request(off).post(`/chief-of-staff/projects/${encodeURIComponent(CK)}/items/${item}/${name}`).set('Authorization', `Bearer ${session}`).send(body);
  /** A fresh server for each read: a running one serves its list from a 10-second cache. */
  const needs = async (filterOn: boolean, v2 = false) => {
    const app = await boot(filterOn);
    const q = request(app).get('/needs').set('Authorization', `Bearer ${AUTH}`);
    const r = await (v2 ? q.set('X-Instar-Needs-Contract', 'in-place-v2') : q).expect(200);
    // Schema 2 is served only to a client that asks for it, and only with the filter on.
    expect(r.body.schemaVersion).toBe(filterOn && v2 ? 2 : 1);
    return (r.body.items as Row[]).filter((i) => JSON.stringify(i).includes(CK) || JSON.stringify(i).includes(waitCardId(CK)));
  };
  /** Every way a client can read the list: both contracts, with the filter off and on. */
  const allNeeds = async () => ({ v1off: await needs(false), v1on: await needs(true), v2off: await needs(false, true), v2on: await needs(true, true) });
  /** The card as a restarted server reads it from disk. */
  const savedCard = () => { const again = board(); again.rebuild(); const v = again.view(waitCardId(CK)); return v?.card.created ? { open: !v.card.done && !v.card.currentClaim, need: v.card.need, title: v.card.title, waitKind: v.card.mirror?.waitKind, brief: v.card.brief } : null; };
  const step = async () => { w.now += 25 * 3_600_000; await loop.tick(); };
  /** Classify, review, designate and record the sent notice, all over HTTP with scoped tokens. */
  const move = async (item: string, text: string, messageId: number, restoreKey = 'none') => {
    const checkRef = doneItemCheckRef(GOAL, item, text);
    await post('mps_reviewer', 'classify', item, { checkRef, classification: 'technical', reason: 'A measurable retest' }).expect(201);
    const rv = await post('mps_reviewer', 'review', item, { checkRef, verdict: 'agree', condition: COND, restoreKey }).expect(201);
    const d = await post('mps_chief', 'designate', item, { condition: COND, why: WHY, reviewKey: rv.body.reviewKey, restoreKey }).expect(201);
    const link = loop.restoreAction(CK, item, d.body.assignmentId)!;
    w.log.push({ messageId, topicId: ROOT_TOPIC, fromUser: false, timestamp: new Date(w.now).toISOString(), text: `Agents now measure "${text}". ${WHY}. Take it back: ${link}` });
    await post('mps_chief', 'move-notice', item, { assignmentId: d.body.assignmentId, messageRef: String(messageId) }).expect(201);
    return { link, path: link.replace('https://echo.example.dev', '') };
  };
  const decisions = () => loadUnion().filter((e) => e.data.event === 'item-owner-decision').length;
  const put = (key: string, build: unknown) => emitter.emit(CHIEF_OF_STAFF_STORE_KEY, key, build as never);
  return { put, union: loadUnion, ctx: () => lastCtx, svc, w, loop, off, post, allNeeds, savedCard, step, move, decisions };
}
const det = { id: 'pr', kind: 'deterministic', text: 'PR merged' };
const b = { id: 'b', kind: 'judgment', text: ITEM };
const own = { id: 'c', kind: 'judgment', text: OWN };

describe('a park the program made', () => {
  it('is ended by the project\'s own session or the Chief\'s with a reason, by nobody else, and a stranger cannot tell whether the project exists', async () => {
    for (const session of ['mps_project', 'mps_chief']) {
      const t = await rig([det, b]);
      for (let s = 1; s <= 3; s++) {
        const key = `${CK}:1:${s}`; const at = new Date(T0 - (4 - s) * 60_000).toISOString();
        t.put(key, buildIntent({ conversationKey: CK, action: 'restart-run', leaseEpoch: 1, sequence: s, claimedAt: at, machine: 'm1', holderSignature: 's' }));
        for (const transition of ['executing', 'started'] as const) t.put(`${key}:outcome:${transition}`, buildOutcome({ intentKey: key, transition, writer: 'ownership-machine', machine: 'm1', at, ...(transition === 'started' ? { runId: `r${s}` } : {}) }));
      }
      const parked = () => { t.w.now += 60_000; return t.loop.projectsSummary()[0]!.parked; };
      const end = (by: string, body: object, key = CK) => request(t.off).post(`/chief-of-staff/projects/${encodeURIComponent(key)}/unpark`).set('Authorization', `Bearer ${by}`).send(body);
      expect(parked()).toBe(true);
      for (const [by, key] of [['mps_reviewer', CK], ['mps_reviewer', 'telegram:999'], [AUTH, CK]]) await end(by, { reason: 'New plan.' }, key).expect(403, { error: 'project-or-chief-session-required' });
      await end(session, {}).expect(400);
      expect(parked()).toBe(true);
      await end(session, { reason: 'New plan.' }).expect(201, { ok: true });
      expect(parked()).toBe(false);
      await end(session, { reason: 'New plan.' }).expect(409, { error: 'not-parked' });
    }
  });
});

describe('the owner answers "Yes, close the project" on the project\'s own card', () => {
  const YES = 'Yes, close the project'; const HOUR = 3_600_000; const id = waitCardId(CK);
  const owner = { kind: 'person', personKey: 'owner', proof: 'presence', isOwner: true };
  type T = Awaited<ReturnType<typeof rig>>;
  const card = (t: T) => t.svc.view(id)!.card;
  const answer = (t: T, text: string, by: Record<string, unknown> = owner, questionId = card(t).openQuestion?.id) => { t.w.now += 60_000; return t.svc.tap(by as never, id, { action: 'answer', questionId, answer: text } as never); };
  const reopen = (t: T, claimId: string) => { t.w.now += 60_000; return t.svc.tap(owner as never, id, { action: 'reopen', claimId } as never); };
  /** What the shared record says was done to the project, in order. */
  const acts = (t: T) => t.union().filter((e) => e.data.recordType === 'binding-lifecycle' && ['closed', 'reopened'].includes(String(e.data.event))).map((e) => e.data.event);
  const checkIn = (t: T) => t.loop.recordRenewal({ renewedVia: 'telegram', principal: 'telegram:1', eventRef: `m${t.w.now}`, sign: () => 's' } as never);
  const asked = async (list: Array<Record<string, unknown>> = [det, b], live = true, first: (t: Awaited<ReturnType<typeof rig>>) => void = () => {}) => { const t = await rig(list); first(t); t.w.now += 25 * HOUR; if (live) checkIn(t); await t.loop.tick(); if (live) checkIn(t); return t; };

  it('closes the project at once, finishes the card, hands the answer to no session, and does it once', async () => {
    const t = await asked();
    expect(card(t).openQuestion!.options).toEqual([YES, 'Not yet']);
    expect(card(t).brief!.ask).toBe(`Last open point of ${GOAL}: “${ITEM}”. Is that true?`);
    expect(answer(t, YES).ok).toBe(true);
    await t.loop.onCardTap(id);
    expect(acts(t)).toEqual(['closed']);
    expect(t.savedCard()).toMatchObject({ open: false }); expect(card(t).brief!.ask).toBe(`${GOAL} is closed.`); expect(card(t).brief!.checks!.map((c) => c.status)).toEqual(['passes', 'passes']);
    expect(t.svc.view(id)!.pickups.filter((p) => p.cause.kind === 'answer')).toEqual([]);
    for (const [client, rows] of Object.entries(await t.allNeeds())) expect(rows, client).toEqual([]);
    await Promise.all([t.loop.onCardTap(id), t.loop.onCardTap(id)]); await t.step();
    expect(acts(t)).toEqual(['closed']);
  });

  it('a Yes given with one touch on the phone closes the project too', async () => {
    const t = await asked();
    expect(answer(t, YES, { ...owner, proof: 'device' }).ok).toBe(true);
    await t.loop.onCardTap(id);
    expect(acts(t)).toEqual(['closed']); expect(card(t).brief!.ask).toBe(`${GOAL} is closed.`);
  });

  it('a check that fails between question and Yes keeps the project open, says which, and is not read again until the next check', async () => {
    const t = await asked();
    expect(answer(t, YES).ok).toBe(true); t.w.deterministic = 'fail';
    await t.loop.onCardTap(id);
    expect(acts(t)).toEqual([]);
    expect(card(t).brief!.ask).toBe(`${GOAL} is still open: “PR merged” does not pass its check right now.`); expect(card(t).brief!.checks!.map((c) => c.status)).toEqual(['fails', 'needs-you']);
    const reads = t.w.gathers; await t.loop.onCardTap(id); expect(t.w.gathers).toBe(reads);
    t.w.deterministic = 'pass'; t.w.now += 25 * HOUR; checkIn(t); await t.loop.tick();
    expect(acts(t)).toEqual(['closed']); // the same Yes, for the same list and the same wait
  });

  it('a saved Yes is tried again after a new check, also when an old check leaves the view at the same time', async () => {
    const t = await asked([det, b], true, (t) => { t.put(`check:${CK}:early`, buildCheckEvent({ conversationKey: CK, verdict: 'moving', note: 'early', evidenceHash: 'd'.repeat(64), evidenceIds: [], progressSeen: true, netDiffHighWater: 0, machine: 'm1', at: new Date(t.w.now).toISOString(), doneItems: { pr: 'pass' } })); });
    const checks = () => t.union().filter((e) => e.data.recordType === 'check-event').length;
    expect(answer(t, YES).ok).toBe(true); t.w.deterministic = 'fail'; await t.loop.onCardTap(id);
    expect(acts(t)).toEqual([]); const before = checks();
    t.w.during = () => { t.w.lost = 1; };
    t.w.deterministic = 'pass'; t.w.now += 25 * HOUR; checkIn(t); await t.loop.tick();
    expect(acts(t)).toEqual(['closed']);
    expect(checks()).toBe(before + 1); // one out, one in, and the check of the close
  });

  it('a Yes given for a list that changed closes nothing, and the new point is asked', async () => {
    const t = await asked();
    t.loop.bindProject({ conversationKey: CK, goal: GOAL, doneDefinition: [det, own] as never, linked: { repos: ['o/r'], branches: ['b'] } });
    expect(answer(t, YES).ok).toBe(true);
    await t.loop.onCardTap(id);
    expect(acts(t)).toEqual([]); expect(card(t).brief!.ask).toBe(`${GOAL} is still open: its list changed after I asked.`);
    t.w.now += 25 * HOUR; checkIn(t); await t.loop.tick();
    expect(acts(t)).toEqual([]); expect(card(t).openQuestion).toMatchObject({ options: [YES, 'Not yet'] }); expect(card(t).openQuestion!.text).toContain('likes the new layout');
  });

  it('a list that changes while the Yes is carried out closes nothing', async () => {
    const t = await asked();
    answer(t, YES);
    t.w.during = () => { t.loop.bindProject({ conversationKey: CK, goal: GOAL, doneDefinition: [det, own] as never, linked: { repos: ['o/r'], branches: ['b'] } }); };
    await t.loop.onCardTap(id);
    expect(acts(t)).toEqual([]);
  });

  it('a Yes to the same words on another card, or to a question the server did not ask here, closes nothing', async () => {
    const t = await asked();
    const agent = { kind: 'agent' } as never;
    const other = t.svc.createCard(agent, { title: 'Another card of this project', need: 'n', conversationKey: 'telegram:43', projectKey: CK, doneWhen: [{ id: 'd', text: 'd', certify: 'owner-confirms' }] } as never);
    expect(other.ok, JSON.stringify(other)).toBe(true);
    const oid = (other as unknown as { cardId: string }).cardId;
    expect(t.svc.setWaitingOn(agent, oid, { principal: 'owner', question: { text: card(t).openQuestion!.text, options: [YES, 'Not yet'] } } as never).ok).toBe(true);
    const q = t.svc.view(oid)!.card.openQuestion!;
    expect(q.options).toEqual([YES, 'Not yet']); t.w.now += 60_000;
    expect(t.svc.tap(owner as never, oid, { action: 'answer', questionId: q.id, answer: YES } as never).ok).toBe(true);
    await t.loop.onCardTap(oid); await t.loop.settleCardAnswers();
    expect(acts(t)).toEqual([]);
    // On the project's own card, but under an id that is not the server's close question.
    const plain = t.svc.setWaitingOn({ kind: 'agent', server: true } as never, id, { principal: 'owner', question: { text: 'Is the project finished?', options: [YES, 'Not yet'] }, supersedes: card(t).openQuestion!.id, reason: 'r' } as never);
    expect(plain.ok, JSON.stringify(plain)).toBe(true);
    expect(answer(t, YES).ok).toBe(true); await t.loop.onCardTap(id);
    expect(acts(t)).toEqual([]);
  });

  it('"Not yet", a finish of the card alone, and a person who is not the owner close nothing', async () => {
    const no = await asked(); expect(answer(no, 'Not yet').ok).toBe(true); await no.loop.onCardTap(id); expect(acts(no)).toEqual([]);
    const done = await asked(); done.w.now += 60_000;
    expect(done.svc.tap(owner as never, id, { action: 'archive', closeAs: 'done', note: 'Yes' } as never).ok).toBe(true);
    await done.loop.onCardTap(id); await done.step(); expect(acts(done)).toEqual([]);
    const guest = await asked(); expect(answer(guest, YES, { ...owner, personKey: 'guest', isOwner: false }).ok).toBe(false);
    await guest.loop.onCardTap(id); expect(acts(guest)).toEqual([]);
  });

  it('two open points are never closed by one Yes', async () => {
    const t = await asked([det, b, own]);
    expect(card(t).openQuestion!.options).toEqual(['Not yet']);
  });

  it('a point too long to be read in full on the card is asked without a Yes', async () => {
    const long = 'The page explains the garden to a new visitor. '.repeat(8).trim();
    for (const end of ['It has a map.', 'It has a price list.']) {
      const t = await asked([det, { ...b, text: `${long} ${end}` }]);
      expect(card(t).openQuestion!.options).toEqual(['Not yet']);
      expect(card(t).brief!.ask).not.toContain('Last open point');
    }
  });

  it('another confirmation that ends the wait while the Yes is carried out wins', async () => {
    for (const when of ['during', 'durable'] as const) {
      const t = await asked(); answer(t, YES);
      t.w[when] = () => { t.put(`check:${CK}:other`, buildCheckEvent({ conversationKey: CK, verdict: 'done-verified', note: 'owner-confirmed', evidenceHash: 'c'.repeat(64), evidenceIds: [], progressSeen: false, netDiffHighWater: 0, machine: 'm2', at: new Date(t.w.now).toISOString(), doneItems: { pr: 'pass' } })); };
      await t.loop.onCardTap(id);
      expect([when, acts(t)]).toEqual([when, []]);
    }
  });

  it('another close that lands while the Reopen is being saved keeps the project closed, and the card says so', async () => {
    const t = await asked(); answer(t, YES); await t.loop.onCardTap(id);
    expect(reopen(t, card(t).claims.at(-1)!.id).ok).toBe(true);
    const bound = foldBindingState(t.union()).get(CK)!.bindingHlc!;
    t.w.durable = () => { t.put(`lifecycle:${CK}:other`, buildLifecycleEvent(CK, 'closed', bound, 'owner-tap', new Date(t.w.now).toISOString())); };
    await t.loop.onCardTap(id); await t.loop.onCardTap(id);
    expect(foldBindingState(t.union()).get(CK)!.closed).toBe(true);
    expect(card(t).brief!.ask).toBe(`${GOAL} is closed.`);
  });

  it('a newer question that lands while the Yes is carried out wins', async () => {
    for (const when of ['during', 'durable'] as const) {
      const t = await asked(); answer(t, YES); let landed = false;
      t.w[when] = () => { landed = t.svc.setWaitingOn({ kind: 'agent', server: true } as never, id, { principal: 'owner', question: { text: 'Something else?', options: ['Not yet'] } } as never).ok; };
      await t.loop.onCardTap(id);
      expect([when, landed, acts(t)]).toEqual([when, true, []]);
    }
  });

  it('the lead lost while the record is being saved: this machine closes nothing, and the next lead asks once more', async () => {
    const t = await asked(); answer(t, YES);
    t.w.durable = () => { t.w.holds = false; };
    await t.loop.onCardTap(id); expect(acts(t)).toEqual([]);
    await t.loop.onCardTap(id); expect(acts(t)).toEqual([]); // without the lead nothing is done
    t.w.holds = true; t.w.now += 25 * HOUR; checkIn(t); await t.loop.tick(); await t.loop.tick();
    expect(acts(t)).toEqual([]); expect(card(t).openQuestion!.options).toEqual([YES, 'Not yet']);
    answer(t, YES); await t.loop.onCardTap(id); expect(acts(t)).toEqual(['closed']);
  });

  it('a Yes given while the Chief of Staff is paused is kept, and carried out after the next check-in', async () => {
    const t = await asked([det, b], false);
    expect(answer(t, YES).ok).toBe(true); await t.loop.onCardTap(id);
    expect(acts(t)).toEqual([]); expect(card(t).brief!.ask).toBe(`Your Yes is saved. ${GOAL} closes after your next check-in.`);
    checkIn(t); await t.loop.tick();
    expect(acts(t)).toEqual(['closed']);
  });

  it('Reopen brings back the project that this Yes closed, once; the old Yes never closes it again', async () => {
    const t = await asked(); answer(t, YES); await t.loop.onCardTap(id);
    const first = card(t).currentClaim ?? card(t).claims.at(-1)!;
    expect(first.id).toMatch(/:c:cos-yes-[0-9a-f]{16}$/);
    expect(reopen(t, first.id).ok).toBe(true);
    await Promise.all([t.loop.onCardTap(id), t.loop.onCardTap(id)]);
    expect(acts(t)).toEqual(['closed', 'reopened']); expect(card(t).brief!.ask).toBe(`${GOAL} is open again.`);
    await t.loop.onCardTap(id); expect(acts(t)).toEqual(['closed', 'reopened']);
    // Asked again with a new question; the second close is not undone by the first Reopen.
    t.w.now += 25 * HOUR; checkIn(t); await t.loop.tick();
    expect(acts(t)).toEqual(['closed', 'reopened']); expect(card(t).openQuestion!.options).toEqual([YES, 'Not yet']);
    answer(t, YES); await t.loop.onCardTap(id); await t.loop.onCardTap(id); await t.step();
    expect(acts(t)).toEqual(['closed', 'reopened', 'closed']);
  });

  describe('the same question under a Telegram message', () => {
    type Sent = [string, Array<{ label: string; id: string }>];
    const inTelegram = async (list: Array<Record<string, unknown>> = [det, own], first?: (t: Awaited<ReturnType<typeof rig>>) => void) => {
      const t = await asked(list, true, first); const sent = t.w.notes as Sent[]; const data = (label: string) => sent[0][1].find((x) => x.label === label)!.id;
      const tap = async (label: string) => { t.w.now += 60_000; const r = await t.loop.telegramTap(data(label), { chatId: '-1', messageId: 5 }) as { text: string; line?: string; later?: Promise<string | null> }; return { text: r.text, line: r.later ? await r.later : r.line ?? null }; };
      return { t, sent, tap };
    };
    it('one message with both answers; Done is the card\'s own Yes: recorded there, closed once, and Reopen brings it back', async () => {
      const { t, sent, tap } = await inTelegram();
      expect(sent).toHaveLength(1); expect(sent[0][1].map((x) => x.label)).toEqual(['Done', 'Not yet']);
      expect(sent[0][0]).toContain(`Is ${GOAL} finished?`); expect(sent[0][0]).toContain(`“${OWN}”`);
      for (const x of sent[0][1]) expect(Buffer.byteLength(x.id)).toBeLessThanOrEqual(64);
      expect(await tap('Done')).toEqual({ text: 'Yes, saved.', line: `You said yes: ${GOAL} is closed.` });
      expect(acts(t)).toEqual(['closed']);
      expect(card(t).taps.at(-1)).toMatchObject({ action: 'answer', answer: YES, by: { proof: 'telegram', isOwner: true } });
      expect(card(t).brief!.ask).toBe(`${GOAL} is closed.`);
      const taps = card(t).taps.length;
      expect(await tap('Not yet')).toEqual({ text: 'You already said yes. Nothing changed.', line: `You said yes: ${GOAL} is closed.` });
      expect(await tap('Done')).toMatchObject({ text: 'You already said yes. Nothing changed.' });
      expect(card(t).taps).toHaveLength(taps); expect(acts(t)).toEqual(['closed']);
      expect(reopen(t, card(t).claims.at(-1)!.id).ok).toBe(true); await t.loop.onCardTap(id);
      expect(acts(t)).toEqual(['closed', 'reopened']);
    });
    it('"Not yet" leaves the project open and the owner\'s list, a later Done under the old message closes nothing, and it is asked again after 14 days', async () => {
      const { t, sent, tap } = await inTelegram();
      const first = await tap('Not yet');
      expect(first.text).toBe('Not yet. It stays open.'); expect(first.line).toMatch(new RegExp(`^You said not yet: ${GOAL} stays open\\. I ask again after \\w+ \\d+\\. `));
      expect(card(t).taps.at(-1)).toMatchObject({ action: 'answer', answer: 'Not yet', by: { proof: 'telegram' } });
      expect(await tap('Done')).toEqual({ text: 'You already said not yet. Nothing changed.', line: first.line });
      expect(acts(t)).toEqual([]);
      t.w.now += HOUR; await t.loop.tick(); expect((await t.allNeeds()).v1off).toEqual([]);
      for (let d = 0; d < 12; d++) { await t.step(); checkIn(t); } expect(sent).toHaveLength(1);
      for (let d = 0; d < 4; d++) { await t.step(); checkIn(t); } expect(sent.length).toBeGreaterThan(1);
      expect(sent.at(-1)![0]).toBe(sent[0][0]);
    });
    it('an answer given on the card first wins, and a question replaced meanwhile takes no answer', async () => {
      const a = await inTelegram(); expect(answer(a.t, 'Not yet').ok).toBe(true);
      expect((await a.tap('Done')).text).toBe('You already said not yet. Nothing changed.'); expect(acts(a.t)).toEqual([]);
      const c = await inTelegram(); c.t.w.deterministic = 'fail'; c.t.w.verdict = 'waiting-on-user'; await c.t.step();
      expect((await c.tap('Done')).text).toBe('This question is no longer open, so nothing changed.'); expect(acts(c.t)).toEqual([]);
    });
    it('a check that fails at the tap keeps the project open; the saved Yes closes it once the checks pass', async () => {
      const { t, tap } = await inTelegram(); t.w.deterministic = 'fail';
      expect((await tap('Done')).line).toBe(`You said yes: ${GOAL} closes as soon as all its checks pass.`); expect(acts(t)).toEqual([]);
      t.w.deterministic = 'pass'; t.w.now += 25 * HOUR; checkIn(t); await t.loop.tick(); expect(acts(t)).toEqual(['closed']);
    });
    it('"… is happy with …" is the owner\'s own judgment too', async () => {
      expect((await inTelegram([det, { ...own, text: 'Justin is happy with the tone' }])).sent).toHaveLength(1);
    });
    it('a project that got no card, because the limit of open cards is reached, is still asked, with Done alone; that Done closes it', async () => {
      const { t, sent, tap } = await inTelegram([det, own], (x) => { vi.spyOn(x.svc, 'atSoftBudget').mockReturnValue(true); });
      expect(t.svc.view(id)?.card.created ?? null).toBeFalsy();
      expect(sent).toHaveLength(1); expect(sent[0][1].map((x) => x.label)).toEqual(['Done']); expect(sent[0][0]).not.toContain('Not yet');
      expect(await tap('Done')).toEqual({ text: `${GOAL} is closed.`, line: `You said yes: ${GOAL} is closed.` });
      expect(acts(t)).toEqual(['closed']);
    });
    const word = (t: T, event: 'owner-word-pause' | 'owner-word-resume' | 'owner-word-reopen') => {
      t.w.now += HOUR; const at = new Date(t.w.now).toISOString();
      expect(t.put(`lifecycle:${CK}:${event}:${t.w.now}`, buildOwnerWordEvent(CK, event, foldBindingState(t.union()).get(CK)!.bindingHlc!, 'owner-message', { who: 'owner', at, quote: 'The garden plan, please.', messageRef: 'm1' }, `${event}:${t.w.now}`)).outcome).toBe('emitted');
    };
    describe('an old Done, on a project without a card', () => {
      const alone = async () => {
        const { t, sent } = await inTelegram([det, own], (x) => { vi.spyOn(x.svc, 'atSoftBudget').mockReturnValue(true); });
        expect(sent[0][1].map((x) => x.label)).toEqual(['Done']);
        return { t, sent, done: sent[0][1][0].id };
      };
      const press = async (t: T, data: string) => { t.w.now += 60_000; const r = await t.loop.telegramTap(data, { chatId: '-1', messageId: 5 }); return typeof r === 'string' ? r : r.text; };
      const old = (state: string) => `This is an old question. ${GOAL} is ${state}.`;
      const closed = (t: T) => foldBindingState(t.union()).get(CK)!.closed;
      it('does not close a project again that the owner has reopened since', async () => {
        const { t, done } = await alone();
        expect(await press(t, done)).toBe(`${GOAL} is closed.`);
        word(t, 'owner-word-reopen'); expect(closed(t)).toBe(false);
        expect(await press(t, done)).toBe(old('still open')); expect(closed(t)).toBe(false);
        expect(await t.loop.ownerTap(`cos:confirm-done:${CK}`, 'owner-tap')).toBe('ok'); expect(await press(t, done)).toBe(old('already closed'));
      });
      it('leaves a pause the owner has asked for since, also after they resume; the console still closes', async () => {
        const { t, done } = await alone(); word(t, 'owner-word-pause');
        expect(await press(t, done)).toBe(old('paused')); expect(foldBindingState(t.union()).get(CK)!.pausedBy).toBeTruthy();
        word(t, 'owner-word-resume'); expect(await press(t, done)).toBe(old('still open')); expect(acts(t)).toEqual([]);
        expect(await t.loop.ownerTap(`cos:confirm-done:${CK}`, 'owner-tap')).toBe('ok'); expect(acts(t)).toEqual(['closed']);
      });
      it('a pause that lands while the tap is carried out wins', async () => {
        const { t, done } = await alone(); t.w.during = () => word(t, 'owner-word-pause');
        expect(await press(t, done)).toBe(old('paused')); expect(acts(t)).toEqual([]);
      });
      it('counts only under the newest message; one from before this rule never counts', async () => {
        const { t, sent, done } = await alone(); await t.step(); checkIn(t); expect(sent).toHaveLength(2);
        for (const data of [done, `cos:confirm-done:${CK}`, `cos:confirm-done:${id}`]) expect(await press(t, data)).toBe(old('still open'));
        expect(acts(t)).toEqual([]);
        expect(await press(t, sent[1][1][0].id)).toBe(`${GOAL} is closed.`); expect(acts(t)).toEqual(['closed']);
      });
      it('does not close a list the owner has confirmed since', async () => {
        const { t, done } = await alone(); t.w.now += HOUR;
        expect(t.put(`binding:${CK}`, buildBindingPut({ conversationKey: CK, goal: GOAL, doneDefinition: [det, own, { ...own, id: 'd', text: 'The gate is painted green' }], checkCadenceHours: 24, linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: new Date(t.w.now).toISOString() } as never)).outcome).toBe('emitted');
        expect(await press(t, done)).toBe(old('still open')); expect(acts(t)).toEqual([]);
      });
      it('does not overrule a later "Not yet" on the card', async () => {
        const { t, sent } = await alone(); vi.mocked(t.svc.atSoftBudget).mockRestore();
        await t.step(); checkIn(t); const done = sent.map((x) => x[1][0].id).filter((x) => x.startsWith('cos:confirm-done:')).at(-1)!;
        expect(answer(t, 'Not yet').ok).toBe(true);
        expect(await press(t, done)).toBe(old('still open')); expect(acts(t)).toEqual([]);
      });
    });
    it('Done beside "Not yet" closes nothing after a pause or a reopening in the owner\'s own words', async () => {
      const p = await inTelegram(); word(p.t, 'owner-word-pause'); await p.tap('Done'); expect(acts(p.t)).toEqual([]);
      word(p.t, 'owner-word-resume'); await p.t.loop.onCardTap(id); expect(acts(p.t)).toEqual([]);
      const r = await inTelegram(); await r.tap('Done'); expect(acts(r.t)).toEqual(['closed']);
      word(r.t, 'owner-word-reopen'); await r.tap('Done'); await r.t.loop.onCardTap(id); expect(foldBindingState(r.t.union()).get(CK)!.closed).toBe(false);
    });
    it('a machine that has not received the card or its question keeps the buttons; the tap counts once they are there', async () => {
      const { t, sent, tap } = await inTelegram(); const done = sent[0][1][0].id; const v = t.svc.view(id)!;
      const missing = [null, { ...v, card: { ...v.card, questions: [], openQuestion: null } }];
      for (const m of missing) {
        const spy = vi.spyOn(t.svc, 'view').mockReturnValue(m as never);
        expect(await t.loop.telegramTap(done, {})).toBe('write-failed');
        spy.mockRestore();
      }
      expect((await tap('Done')).line).toBe(`You said yes: ${GOAL} is closed.`); expect(acts(t)).toEqual(['closed']);
    });
    it.each([['a fact agents can check', [det, b]], ['two open points', [det, own, { ...own, id: 'd', text: 'Justin likes the colours' }]]])('%s stays on the card and is not asked in Telegram', async (_n, list) => {
      const { t, sent } = await inTelegram(list);
      expect(sent).toEqual([]); expect(card(t).openQuestion).not.toBeNull();
    });
  });

  it('a project closed another way is not reopened from its card', async () => {
    const t = await asked();
    await t.loop.ownerTap(`cos:confirm-done:${CK}`, 'owner-tap');
    expect(acts(t)).toEqual(['closed']);
    t.w.now += HOUR; checkIn(t); await t.loop.tick();
    const claim = card(t).claims.at(-1)!;
    expect(claim.id).not.toContain('cos-yes'); reopen(t, claim.id);
    await t.loop.onCardTap(id); expect(acts(t)).toEqual(['closed']);
  });
});

describe('the owner answers "Not yet" on a project whose checks all pass', () => {
  const DAY = 24 * 3_600_000;
  const tapNotYet = (t: Awaited<ReturnType<typeof rig>>) => {
    const q = t.svc.view(waitCardId(CK))!.card.openQuestion!;
    expect(q.options).toEqual(['Yes, close the project', 'Not yet']); expect(q.text).toMatch(/^Last open point of .+: “.+”\. Is that true\? Yes closes the project\. .+14 days\.$/);
    w1(t); // the tap is later than the check it answers
    return t.svc.tap({ kind: 'person', personKey: 'owner', proof: 'pin', isOwner: true } as never, waitCardId(CK), { action: 'answer', questionId: q.id, answer: 'Not yet' } as never);
  };
  const w1 = (t: Awaited<ReturnType<typeof rig>>) => { t.w.now += 60 * 60_000; };

  it('the next tick takes the row away; it stays away 14 days, then the same question comes back with a new answer', async () => {
    const t = await rig([det, b]);
    await t.step();
    expect((await t.allNeeds()).v1off).toHaveLength(1); expect((await t.allNeeds()).v2on).toHaveLength(1);
    expect(tapNotYet(t).ok).toBe(true);
    // No session is handed this answer: the checks read it.
    expect(t.svc.view(waitCardId(CK))!.pickups.filter((p) => p.cause.kind === 'answer')).toEqual([]);

    w1(t); await t.loop.tick(); // well before the 24-hour cadence
    expect(t.savedCard()).toMatchObject({ open: false });
    const gone = await t.allNeeds();
    for (const [client, rows] of Object.entries(gone)) expect(rows, client).toEqual([]);
    for (let d = 0; d < 13; d++) await t.step();
    expect((await t.allNeeds()).v1off).toEqual([]);

    t.w.now += 2 * DAY; await t.loop.tick();
    expect(t.savedCard()).toMatchObject({ open: true, waitKind: 'confirm' });
    expect(t.svc.view(waitCardId(CK))!.card.openQuestion?.options).toEqual(['Yes, close the project', 'Not yet']);
    expect((await t.allNeeds()).v1off).toHaveLength(1);
  });

  const owner = { kind: 'person', personKey: 'owner', proof: 'pin', isOwner: true } as const;
  it('Done removes just this confirmation on every client, including after later checks and until restored', async () => {
    const t = await rig([det, b]);
    await t.step();
    const id = waitCardId(CK);
    expect((await t.allNeeds()).v1off).toHaveLength(1);
    w1(t);
    expect(t.svc.tap(owner, id, { action: 'archive', closeAs: 'done', note: 'It is true.' }).ok).toBe(true);
    const absent = async () => {
      for (const [client, rows] of Object.entries(await t.allNeeds())) {
        expect(rows, client + JSON.stringify(rows.map(r => [r.source, r.title]))).toEqual([]);
      }
    };
    await absent();
    w1(t); await t.loop.tick();
    await absent();
    for (let d = 0; d < 3; d++) await t.step();
    await absent();
    w1(t);
    const names = t.svc.view(id)!.card.closeout!.tapId;
    expect(t.svc.tap(owner, id, { action: 'unarchive', names }).ok).toBe(true);
    for (const rows of Object.values(await t.allNeeds())) expect(rows).toHaveLength(1);
  });

  it('the daily note no longer asks for the same confirmation after Done', async () => {
    const t = await rig([det, own]);
    await t.step();
    expect(JSON.stringify(t.w.notes)).toContain('cos:done:' + waitCardId(CK));
    t.w.notes.length = 0;
    w1(t);
    expect(t.svc.tap(owner, waitCardId(CK), { action: 'archive', closeAs: 'done', note: 'Yes.' }).ok).toBe(true);
    await t.step();
    const after = JSON.stringify(t.w.notes);
    expect(after, after).not.toMatch(/cos:(done|confirm-done):/);
    expect(after).not.toContain(OWN);
  });

  it('the same checklist asks again on every client and in the note after a failed check recovers', async () => {
    const t = await rig([det, own]);
    await t.step(); w1(t);
    expect(t.svc.tap(owner, waitCardId(CK), { action: 'archive', closeAs: 'done', note: 'Yes.' }).ok).toBe(true);
    for (const rows of Object.values(await t.allNeeds())) expect(rows).toEqual([]);
    t.w.deterministic = 'fail';
    await t.step();
    t.w.notes.length = 0;
    t.w.deterministic = 'pass';
    await t.step();
    for (const [client, rows] of Object.entries(await t.allNeeds())) expect(rows, client).toHaveLength(1);
    expect(JSON.stringify(t.w.notes)).toContain('cos:confirm-done:' + CK); // that card is closed: Done alone
  });

  it('a plain archive leaves the project waiting, and Done cannot answer a changed list', async () => {
    for (const done of [false, true]) {
      const t = await rig([det, b]);
      await t.step(); w1(t);
      expect(t.svc.tap(owner, waitCardId(CK), { action: 'archive', ...(done ? { closeAs: 'done', note: 'Yes.' } : {}) }).ok).toBe(true);
      if (done) {
        t.loop.bindProject({ conversationKey: CK, goal: GOAL, doneDefinition: [det, own] as never, linked: { repos: ['o/r'], branches: ['b'] } });
        await t.step();
      }
      for (const rows of Object.values(await t.allNeeds())) expect(rows).toHaveLength(1);
    }
  });

  it('a check that fails again takes the answer off the card, and it returns when the checks pass', async () => {
    const t = await rig([det, b]);
    await t.step();
    expect(t.svc.view(waitCardId(CK))!.card.openQuestion?.options).toEqual(['Yes, close the project', 'Not yet']);
    t.w.deterministic = 'fail'; t.w.verdict = 'waiting-on-user';
    await t.step();
    expect(t.savedCard()).toMatchObject({ open: true, waitKind: 'answer' });
    expect(t.svc.view(waitCardId(CK))!.card.openQuestion).toBeNull();
    t.w.deterministic = 'pass';
    await t.step();
    expect(t.savedCard()).toMatchObject({ open: true, waitKind: 'confirm' });
    expect(t.svc.view(waitCardId(CK))!.card.openQuestion?.options).toEqual(['Yes, close the project', 'Not yet']);
  });

  it('a changed done list asks at once, and an unanswered card asks its question only once', async () => {
    const t = await rig([det, b]);
    await t.step(); await t.step();
    expect(t.svc.view(waitCardId(CK))!.card.questions).toHaveLength(1);
    expect(tapNotYet(t).ok).toBe(true);
    w1(t); await t.loop.tick();
    expect((await t.allNeeds()).v1off).toEqual([]);

    t.loop.bindProject({ conversationKey: CK, goal: GOAL, doneDefinition: [det, own] as never, linked: { repos: ['o/r'], branches: ['b'] } });
    w1(t); await t.loop.tick();
    expect(t.savedCard()).toMatchObject({ open: true, waitKind: 'confirm' });
    expect((await t.allNeeds()).v1off).toHaveLength(1);
  });
});

describe('"waiting on us until": the agents must finish something before the owner can judge the item', () => {
  const DAY = 24 * 3_600_000;
  type Rig = Awaited<ReturnType<typeof rig>>;
  const until = (t: Rig, days: number) => new Date(t.w.now + days * DAY).toISOString();
  const say = (t: Rig, body: Record<string, unknown>, session = 'mps_chief', item = 'b') => t.post(session, 'agent-wait', item, body);
  /** The project's row as the Projects page prints it, in the list and in the opened row. */
  const row = (t: Rig) => composeProjects(t.loop.projectsOverview() as never, null, { here: true, tickMs: 60_000, now: t.w.now, timeZone: 'UTC' }).projects[0];
  const records = (t: Rig) => t.union().filter((e) => e.data.event === 'agent-wait').length;

  it('the row leaves Needs you on every client, says why on the Projects page, and comes back by itself on the date', async () => {
    const t = await rig([det, b]);
    await t.step();
    for (const rows of Object.values(await t.allNeeds())) expect(rows).toHaveLength(1);
    const his = { done: { waitingForYou: 1 }, actions: { finish: { allowed: false, why: '1 item still needs your check.' } } };
    expect(row(t)).toMatchObject(his);
    const end = until(t, 10);
    expect((await say(t, { until: end, reason: 'The laptop has not been read yet' }).expect(201)).body).toMatchObject({ ok: true, until: end });

    t.w.now += 60 * 60_000; await t.loop.tick(); // well before the 24-hour cadence
    for (const [client, rows] of Object.entries(await t.allNeeds())) expect(rows, client).toEqual([]);
    expect(t.savedCard()).toMatchObject({ open: false });
    expect(row(t)).toMatchObject({ state: 'moving', stateWords: 'Waiting on us until Jan 1: The laptop has not been read yet' });
    expect(row(t)).toMatchObject({ waitingOnYou: null, latestReport: { text: 'We must finish our part first; then I ask you.' } });
    expect(row(t).done.items.find((i) => i.id === 'b')).toMatchObject({ stateWords: 'We must finish our part first', checkedByYou: null });
    // Not counted as the owner's turn meanwhile, and Finish stays closed with our reason.
    expect(row(t)).toMatchObject({ chatActivity: 'waiting', done: { waitingForYou: 0 }, actions: { finish: { allowed: false, why: 'We must finish our part first. Your check comes after that.' } } });

    for (let d = 0; d < 9; d++) await t.step();
    expect((await t.allNeeds()).v1off).toEqual([]);
    t.w.now = Date.parse(end) + 60_000; await t.loop.tick(); // the date itself brings it back, not the next cadence
    for (const [client, rows] of Object.entries(await t.allNeeds())) expect(rows, client).toHaveLength(1);
    expect(t.savedCard()).toMatchObject({ open: true, waitKind: 'confirm' });
    expect(row(t).stateWords).not.toContain('Waiting on us');
    expect(row(t)).toMatchObject({ ...his, chatActivity: null }); // past its day it hides nothing
  });

  it('at most 14 days, and each new entry needs its own reason; the same call again writes nothing', async () => {
    const t = await rig([det, b]);
    await t.step();
    expect((await say(t, { until: until(t, 15), reason: 'Too long' }).expect(400)).body.error).toBe('until must be in the next 14 days');
    for (const bad of [{ until: until(t, -1), reason: 'Past' }, { until: 'soon', reason: 'No date' }, { until: until(t, 1), reason: ' ' }, { reason: 'No date at all' }]) await say(t, bad).expect(400);
    const first = { until: until(t, 2), reason: 'The laptop has not been read yet' };
    await say(t, first).expect(201);
    await say(t, first).expect(200);
    expect(records(t)).toBe(1);
    await t.step(); await t.step(); await t.step();
    expect((await t.allNeeds()).v1off).toHaveLength(1);
    expect((await say(t, { until: until(t, 3), reason: 'the laptop has  not been read yet.' }).expect(409)).body.error).toBe('reason-used');
    await say(t, { until: until(t, 3), reason: 'The laptop is back on 5 January' }).expect(201);
    await t.step();
    expect((await t.allNeeds()).v1off).toEqual([]);
  });

  it('never for something the owner can decide today: another open item, a failing check, an item he checked', async () => {
    const two = await rig([det, b, own]);
    await two.step();
    expect((await say(two, { until: until(two, 3), reason: 'r' }).expect(409)).body.error).toBe('owner-can-decide');
    const failing = await rig([det, b]);
    failing.w.deterministic = 'fail'; await failing.step();
    expect((await say(failing, { until: until(failing, 3), reason: 'r' }).expect(409)).body.error).toBe('owner-can-decide');
    expect((await say(failing, { until: until(failing, 3), reason: 'r' }, 'mps_chief', 'pr').expect(409)).body.error).toBe('not-a-judged-item');
    expect(records(two) + records(failing)).toBe(0);
  });

  it('a check that fails meanwhile can still ask the owner, and an entry can be ended early', async () => {
    const t = await rig([det, b]);
    await t.step();
    await say(t, { until: until(t, 10), reason: 'The app session has not tried it yet' }).expect(201);
    await t.step();
    expect((await t.allNeeds()).v1off).toEqual([]);
    t.w.deterministic = 'fail'; t.w.verdict = 'waiting-on-user'; await t.step();
    expect((await t.allNeeds()).v1off).toHaveLength(1); // a real question of the project is never held back
    t.w.deterministic = 'pass'; t.w.verdict = 'moving'; await t.step();
    expect((await t.allNeeds()).v1off).toEqual([]);
    await say(t, { until: null, reason: 'The app session tried it' }).expect(201);
    await t.step();
    expect((await t.allNeeds()).v1off).toHaveLength(1);
    expect((await say(t, { until: null, reason: 'Again' }).expect(409)).body.error).toBe('no-wait');
  });

  it('a check the owner takes back asks again: the old entry does not come back', async () => {
    const t = await rig([det, b]);
    await t.step();
    await say(t, { until: until(t, 10), reason: 'The laptop has not been read yet' }).expect(201);
    await t.step();
    expect((await t.allNeeds()).v1off).toEqual([]);
    const tap = (checked: boolean) => t.loop.appItemCheck({ conversationKey: CK, itemId: 'b', checkRef: doneItemCheckRef(GOAL, 'b', ITEM), checked, who: 'owner', deviceId: 'd', tapId: `tap-${checked}` });
    expect(await tap(true)).toMatchObject({ ok: true });
    t.w.now += 60_000;
    expect(await tap(false)).toMatchObject({ ok: true });
    await t.step();
    expect((await t.allNeeds()).v1off).toHaveLength(1);
    expect(t.savedCard()).toMatchObject({ open: true, waitKind: 'confirm' });
    expect(row(t).stateWords).not.toContain('Waiting on us');
  });

  it('a changed done list asks at once, and only the Chief of Staff session may write an entry', async () => {
    const t = await rig([det, b]);
    await t.step();
    const entry = { until: until(t, 10), reason: 'The laptop has not been read yet' };
    for (const s of ['mps_project', 'mps_reviewer', AUTH]) expect((await say(t, entry, s).expect(403)).body.error, s).toBe('chief-session-required');
    expect(records(t)).toBe(0);
    await say(t, entry).expect(201);
    await t.step();
    expect((await t.allNeeds()).v1off).toEqual([]);
    t.loop.bindProject({ conversationKey: CK, goal: GOAL, doneDefinition: [det, { ...b, text: 'The retest passes on the Mini' }] as never, linked: { repos: ['o/r'], branches: ['b'] } });
    await t.step();
    expect((await t.allNeeds()).v1off).toHaveLength(1);
  });
});

describe('moved and restored through the server', () => {
  it('the saved card and both /needs answers follow the item out and back; opening the link writes nothing, one POST restores', async () => {
    const t = await rig([det, b]);
    await t.step();
    const card0 = t.savedCard(); const before = await t.allNeeds();
    expect(card0).toMatchObject({ open: true, waitKind: 'confirm' });
    expect(before.v1off).toHaveLength(1); expect(before.v2off).toHaveLength(1);

    const { path: link } = await t.move('b', ITEM, 501);
    // Designated and noticed, but nothing has re-checked the project yet: the owner still sees it.
    expect(t.savedCard()).toEqual(card0);
    await t.step();
    expect(t.savedCard()).toMatchObject({ open: false });
    expect(await t.allNeeds()).toEqual({ v1off: [], v1on: [], v2off: [], v2on: [] });

    // A link preview or an app's prefetch only opens the page, with no token header.
    const page = await request(t.off).get(link).set('Accept', 'text/html').expect(200);
    expect(page.headers['content-security-policy']).toMatch(/script-src 'nonce-/);
    expect(page.headers['cache-control']).toBe('no-store');
    expect(page.text).toContain(ITEM); expect(page.text).toContain('go();})();');
    expect(t.decisions()).toBe(0);
    expect(t.savedCard()).toMatchObject({ open: false });

    // The page's own request: no bearer token. Everything is back before the answer returns.
    const r = await request(t.off).post(link).set('X-Instar-Request', '1').expect(200);
    expect(r.body).toEqual({ ok: true, checked: true });
    expect(t.savedCard()).toMatchObject({ open: true, waitKind: 'confirm', title: card0!.title });
    const ids = (all: Record<string, Row[]>) => Object.fromEntries(Object.entries(all).map(([k, rows]) => [k, rows.map((x) => x.id.replace(/#.*/, ''))]));
    expect(ids(await t.allNeeds())).toEqual(ids(before));
    // A second tap writes nothing more, and the page says it is back.
    await request(t.off).post(link).set('X-Instar-Request', '1').expect(200);
    expect(t.decisions()).toBe(1);
    expect((await request(t.off).get(link).set('Accept', 'text/html').expect(200)).text).toContain('This is your decision again');
  });

  it.each([['', false], [' while Momentum owns the wait', true]] as const)('a personal item beside a moved one is one decision row for every client%s', async (_name, momentum) => {
    const t = await rig([det, b, own], momentum);
    await t.step();
    expect(t.savedCard()).toMatchObject({ open: true, waitKind: 'confirm' });
    await t.move('b', ITEM, 601);
    t.w.notes.length = 0;
    await t.step();
    const card = t.savedCard()!;
    expect(card).toMatchObject({ open: true, waitKind: 'answer', title: 'Agent Management needs your decision' });
    // The ask names the personal item only; the moved one is listed as the agents' work.
    expect(card.brief!.ask).toContain('Do you like the new layout');
    expect(card.brief!.ask).not.toContain(ITEM);
    expect(card.need).toContain(`${ITEM} (being measured by agents)`);
    // The question must not be filtered away as "looks done", and never shows twice.
    for (const [client, rows] of Object.entries(await t.allNeeds())) {
      expect(rows.map((x) => x.title), client).toEqual(['Agent Management needs your decision']);
      expect(JSON.stringify(rows), client).not.toContain('looks done');
    }
    // The daily note asks the same one thing and offers nothing to confirm.
    const note = JSON.stringify(t.w.notes);
    expect(t.w.notes).toHaveLength(1);
    expect(note.split('needs your decision').length).toBe(2);
    expect(note).toContain('Decide: Justin likes the new layout');
    expect(note).not.toContain(ITEM); expect(note).not.toMatch(/confirm-done|needs your OK|looks done/i);
  });

  it('an old link never restores a newer designation by itself, but its button does', async () => {
    const t = await rig([det, b]);
    await t.step();
    const first = await t.move('b', ITEM, 701);
    await request(t.off).post(first.path).set('X-Instar-Request', '1').expect(200);
    const restoreKey = (t.loop.projectDetail(CK) as { measured: { items: Array<{ itemId: string; restoreKey: string }> } }).measured.items.find((i) => i.itemId === 'b')!.restoreKey;
    await t.move('b', ITEM, 702, restoreKey);
    const old = await request(t.off).get(first.path).set('Accept', 'text/html').expect(200);
    expect(old.text).toContain('from an earlier notice'); expect(old.text).not.toContain('go();})();');
    await request(t.off).post(first.path).set('X-Instar-Request', '1').expect(200);
    expect(t.decisions()).toBe(2);
  });

  it('a machine that no longer holds the lease still records the restore, and says it was not checked yet', async () => {
    const t = await rig([det, b]);
    await t.step();
    const { path: link } = await t.move('b', ITEM, 801);
    await t.step();
    expect(t.savedCard()).toMatchObject({ open: false });
    t.w.holds = false;
    expect((await request(t.off).post(link).set('X-Instar-Request', '1').expect(200)).body).toEqual({ ok: true, checked: false });
    expect(t.decisions()).toBe(1);
    t.w.holds = true;
    t.w.now += 31 * 60_000; await t.loop.tick();
    expect(t.savedCard()).toMatchObject({ open: true });
  });
});

describe('who may do what, over HTTP', () => {
  it('a wrong token, a near-miss path and a session of the wrong place are refused and write nothing', async () => {
    const t = await rig([det, b]);
    await t.step();
    const base = `/chief-of-staff/projects/${encodeURIComponent(CK)}/items/b/restore`;
    await request(t.off).post(`${base}?t=${'0'.repeat(32)}`).set('X-Instar-Request', '1').expect(403);
    for (const target of [base, base.replace('/b/', '/absent/'), restorePath('telegram:999', 'b', '').split('?')[0]]) {
      const refused = await request(t.off).post(target).send({ t: '0'.repeat(32) }).expect(403);
      expect(refused.body).toEqual({ error: 'bad-restore-token' });
    }
    await request(t.off).post(base).set('X-Instar-Request', '1').expect(403);
    const bad = await request(t.off).get(`${base}?t=x`).set('Accept', 'text/html').expect(403);
    expect(bad.text).not.toContain(ITEM); // an invalid link shows nothing about the project
    await request(t.off).get(`${base}/more?t=x`).expect(401);
    await request(t.off).get(`/chief-of-staff/projects/${encodeURIComponent(CK)}`).expect(401);
    expect((await t.post('mps_project', 'designate', 'b', {})).status).toBe(403);
    expect((await t.post(AUTH, 'designate', 'b', {})).status).toBe(403); // the agent's own full key is not the Chief's session
    expect((await t.post(AUTH, 'review', 'b', {})).status).toBe(403);
    expect(t.decisions()).toBe(0);
    expect(t.savedCard()).toMatchObject({ open: true });
  });

  it('the page shows an item\'s text as text', async () => {
    const t = await rig([det, own]);
    await t.step();
    const { path: link } = await t.move('c', OWN, 901);
    const page = await request(t.off).get(link).set('Accept', 'text/html').expect(200);
    expect(page.text).not.toContain('<b>'); expect(page.text).toContain('&#60;b&#62;');
  });
});

/**
 * The credential an ordinary session really holds is the full agent key, never a scoped token. These sessions are started
 * by the real SessionManager in real tmux and bound in the real topic registry; only the program inside is a stand-in. It
 * calls the routes itself, with nothing but the key, the id and the name the server put in its environment.
 */
const TMUX = detectTmuxPath();
(TMUX ? describe : describe.skip)('ordinary sessions on the full agent key', () => {
  const tmuxNames: string[] = [];
  /** The report of a failed match leaves the values out, so each one carries what was really there. */
  const seen = (actual: unknown) => expect(actual, JSON.stringify(actual));
  afterAll(() => { for (const n of tmuxNames) { try { execFileSync(TMUX!, ['kill-session', '-t', `=${n}`], { timeout: 5_000, stdio: 'ignore' }); } catch { /* already gone */ } } });

  async function realSessions() {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cos-callers-')); dirs.push(home);
    const stateDir = path.join(home, '.instar');
    for (const d of ['sessions', 'jobs']) fs.mkdirSync(path.join(stateDir, 'state', d), { recursive: true });
    const box = path.join(home, 'box'); fs.mkdirSync(box);
    const program = path.join(home, 'stand-in.sh');
    fs.writeFileSync(program, `#!/bin/bash
# The manager first asks the program itself for its version and its options, outside a session.
case "$1" in --version) echo "codex-cli 0.178.0"; exit 0 ;; --help) exit 0 ;; esac
echo READY
echo "›"
while true; do
  for f in "${box}/$INSTAR_SESSION_NAME".*.req; do
    [ -f "$f" ] || continue
    { read -r method; read -r url; read -r body; } < "$f"
    args=(-q -sS -m 20 --noproxy '*' -X "$method" -H "Authorization: Bearer $INSTAR_AUTH_TOKEN" -H "X-Instar-Session-Id: $INSTAR_SESSION_ID" -H "X-Session-Name: $INSTAR_SESSION_NAME" -H 'Content-Type: application/json' -w '\n%{http_code}')
    [ "$method" = GET ] || args+=(-d "$body")
    /usr/bin/env curl "\${args[@]}" "$url" > "$f.tmp" 2>&1
    rm -f "$f"; mv "$f.tmp" "\${f%.req}.res"
  done
  sleep 0.1
done
`, { mode: 0o755 });
    const state = new StateManager(stateDir);
    const telegram = new TelegramAdapter({ token: 'x', chatId: '1' } as never, stateDir);
    const manager = new SessionManager({
      tmuxPath: TMUX!, claudePath: program, projectDir: home, maxSessions: 5, protectedSessions: [], completionPatterns: [],
      framework: 'codex-cli', frameworkBinaryPaths: { 'codex-cli': program }, authToken: AUTH, projectName: 'cos-callers', port: 0,
    } as never, state);
    const t = await rig([det, b, own], false, manager, telegram);
    const base = `http://127.0.0.1:${(servers[servers.length - 1].address() as { port: number }).port}/chief-of-staff/projects/${encodeURIComponent(CK)}`;
    const start = async (name: string, topic: number) => {
      const tmux = await manager.spawnInteractiveSession(undefined, `cos-callers-${name}-${process.pid}`, { framework: 'codex-cli', telegramTopicId: topic });
      tmuxNames.push(tmux); telegram.registerTopicSession(topic, tmux); return tmux;
    };
    let n = 0;
    /** The session itself makes the call; the test only leaves the request where the stand-in program looks. */
    const call = async (tmux: string, method: string, p: string, body: Record<string, unknown> = {}) => {
      const req = path.join(box, `${tmux}.${++n}.req`); const res = req.replace(/\.req$/, '.res');
      fs.writeFileSync(`${req}.new`, `${method}\n${base}${p}\n${JSON.stringify(body)}\n`); fs.renameSync(`${req}.new`, req);
      for (const end = Date.now() + 20_000; !fs.existsSync(res);) { if (Date.now() > end) throw new Error(`no answer for ${tmux} ${p}`); await new Promise((r) => setTimeout(r, 50)); }
      const lines = fs.readFileSync(res, 'utf8').trim().split('\n');
      return { status: Number(lines.pop()), body: JSON.parse(lines.join('\n')) as Record<string, any> };
    };
    const item = (id: string) => (t.loop.projectDetail(CK) as any).measured.items.find((x: any) => x.itemId === id);
    return { ...t, manager, telegram, state, start, call, item, base };
  }

  it('each session acts only as the conversation the server has for it: classify, review, designate, notice, report and question', async () => {
    const t = await realSessions();
    await t.step();
    const [chief, reviewer, project] = [await t.start('chief', ROOT_TOPIC), await t.start('reviewer', 777), await t.start('project', 42)];

    // The four personal items' case: a reviewer in its own conversation records a protective block.
    seen(await t.call(reviewer, 'POST', '/items/c/classify', { classification: 'personal', reason: 'His own taste' })).toMatchObject({ status: 201 });
    // Recorded as personal, the item reads as blocked: it stays the owner's.
    seen(t.item('c')).toMatchObject({ classification: 'blocked', state: 'owner-decision', moved: false });
    // The project's own session and the Chief's are not a distinct reviewer, whatever conversation the body claims.
    for (const s of [project, chief]) {
      seen(await t.call(s, 'POST', '/items/b/classify', { classification: 'personal', reason: 'r', reviewerConversation: 'telegram:777' })).toMatchObject({ status: 403, body: { error: 'review-not-distinct' } });
    }

    const checkRef = doneItemCheckRef(GOAL, 'b', ITEM);
    seen(await t.call(reviewer, 'POST', '/items/b/classify', { checkRef, classification: 'technical', reason: 'A measurable retest' })).toMatchObject({ status: 201 });
    const rv = await t.call(reviewer, 'POST', '/items/b/review', { checkRef, verdict: 'agree', condition: COND, restoreKey: 'none' });
    expect(rv.status).toBe(201);
    const designation = { condition: COND, why: WHY, reviewKey: rv.body.reviewKey, restoreKey: 'none' };
    for (const s of [reviewer, project]) seen(await t.call(s, 'POST', '/items/b/designate', designation)).toMatchObject({ status: 403, body: { error: 'chief-session-required' } });
    const d = await t.call(chief, 'POST', '/items/b/designate', designation);
    expect(d.status).toBe(201);
    t.w.log.push({ messageId: 901, topicId: ROOT_TOPIC, fromUser: false, timestamp: new Date(t.w.now).toISOString(), text: `Agents now measure "${ITEM}". ${WHY}. Take it back: ${t.loop.restoreAction(CK, 'b', d.body.assignmentId)}` });
    seen(await t.call(chief, 'POST', '/items/b/move-notice', { assignmentId: d.body.assignmentId, messageRef: '901' })).toMatchObject({ status: 201 });
    await t.step();
    seen(t.item('b')).toMatchObject({ moved: true });
    const report = { state: 'met', evidence: 'Two green retests', assignmentId: d.body.assignmentId, generation: 'none' };
    seen(await t.call(reviewer, 'POST', '/items/b/agent-report', report)).toMatchObject({ status: 403, body: { error: 'project-session-required' } });
    seen(await t.call(project, 'POST', '/items/b/agent-report', report)).toMatchObject({ status: 201 });

    // needs-you-owner-source-adapters §6: the owner still has item c to decide, so the project waits for an answer. Only the
    // project's own session reads that wait and puts its question.
    const q = await t.call(project, 'GET', '/question');
    seen(q).toMatchObject({ status: 200, body: { waitEpisode: expect.any(String), waitKind: 'answer', openQuestion: null } });
    const ask = { text: 'Which layout?', options: ['A', 'B'], idempotencyKey: 'question-1', expectedWaitEpisode: q.body.waitEpisode, expectedQuestionId: null };
    for (const s of [reviewer, chief]) {
      seen(await t.call(s, 'GET', '/question')).toMatchObject({ status: 403, body: { error: 'project-session-required' } });
      seen(await t.call(s, 'POST', '/question', ask)).toMatchObject({ status: 403, body: { error: 'project-session-required' } });
    }
    seen(await t.call(project, 'POST', '/question', ask)).toMatchObject({ status: 201, body: { ok: true } });
    seen(await t.call(project, 'GET', '/question')).toMatchObject({ status: 200, body: { openQuestion: { text: 'Which layout?', ownQuestion: true } } });
  }, 60_000);

  it('any other credential, a mismatched id and name, a released topic, a reused name or an ended session binds nobody', async () => {
    const t = await realSessions();
    const [reviewer, project] = [await t.start('r2', 777), await t.start('p2', 42)];
    const rec = (tmux: string) => t.manager.listRunningSessions().find((s) => s.tmuxSession === tmux)!;
    const post = async (key: string, p: string, body: unknown, headers: Record<string, string>) => {
      const r = await fetch(`${t.base}${p}`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
      return { status: r.status, body: await r.json() as Record<string, unknown> };
    };
    const send = (headers: Record<string, string>, key = AUTH) => post(key, '/items/c/classify', { classification: 'personal', reason: 'r' }, headers);
    const as = (id: string, name: string) => ({ 'X-Instar-Session-Id': id, 'X-Session-Name': name });
    const refused = { status: 403, body: { error: 'place-bound-session-required' } };
    const old = { ...rec(reviewer) };
    seen(await send({})).toMatchObject(refused);
    seen(await send({ 'X-Session-Name': reviewer })).toMatchObject(refused);
    seen(await send({ 'X-Instar-Session-Id': old.id })).toMatchObject(refused);
    seen(await send(as(old.id, project))).toMatchObject(refused);
    // The real middleware admits a dashboard session, but it is not the full agent key. Neither is a missing auth context.
    seen(await send(as(old.id, reviewer), 'dst_dashboard')).toMatchObject(refused);
    // A scoped token keeps its own binding; the headers of another session never widen it.
    seen(await post('mps_project', '/items/c/classify', { classification: 'personal', reason: 'r' }, as(old.id, reviewer))).toMatchObject({ status: 403, body: { error: 'review-not-distinct' } });

    // Released with the session still running and no successor, then held by another session.
    t.telegram.unregisterTopic(777);
    expect(rec(reviewer)).toBeDefined();
    seen(await send(as(old.id, reviewer))).toMatchObject(refused);
    t.telegram.registerTopicSession(777, project);
    seen(await send(as(old.id, reviewer))).toMatchObject(refused);
    t.telegram.unregisterTopic(777); t.telegram.registerTopicSession(42, project); t.telegram.registerTopicSession(777, reviewer);

    // The name comes back under a new id while the old row says running. The store keeps one running row for a name, so
    // the old row then stands alone: only the look at the live session tells them apart.
    execFileSync(TMUX!, ['kill-session', '-t', `=${reviewer}`], { timeout: 5_000 });
    t.state.saveSession({ ...old, status: 'completed' });
    expect(await t.start('r2', 777)).toBe(reviewer);
    const fresh = t.state.listSessions({ status: 'running' }).find((s) => s.tmuxSession === reviewer && s.id !== old.id)!;
    t.state.saveSession({ ...old, status: 'running' });
    expect(rec(reviewer).id).toBe(old.id);
    seen(await send(as(old.id, reviewer))).toMatchObject(refused);
    expect(t.item('c').classification).toBe('unclassified');
    t.state.saveSession({ ...fresh, status: 'running' });
    seen(await send(as(fresh.id, reviewer))).toMatchObject({ status: 201 });
    expect(t.item('c').classification).toBe('blocked');

    // Ended, with the row still running: nothing answers for it.
    execFileSync(TMUX!, ['kill-session', '-t', `=${reviewer}`], { timeout: 5_000 });
    expect(await t.manager.liveSessionHasId(reviewer, fresh.id)).toBe(false);
    seen(await send(as(fresh.id, reviewer))).toMatchObject(refused);
  }, 60_000);

  it('routes mounted without the auth middleware bind nobody', async () => {
    const t = await realSessions();
    const reviewer = await t.start('r3', 777);
    const id = t.manager.listRunningSessions().find((s) => s.tmuxSession === reviewer)!.id;
    const bare = express(); bare.use(express.json()); bare.use(createRoutes(t.ctx()));
    const headers = { 'X-Instar-Session-Id': id, 'X-Session-Name': reviewer };
    await request(bare).post(`/chief-of-staff/projects/${encodeURIComponent(CK)}/items/c/classify`).set(headers).send({ classification: 'personal', reason: 'r' }).expect(403);
  }, 60_000);
});
