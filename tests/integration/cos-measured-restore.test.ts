// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * cos-measured-done-items (docs/specs/cos-measured-done-items.md §§2.1–2.6) through the server: scoped session tokens on
 * the real auth middleware, the real routes, the real Chief of Staff loop and wait cards, and both stores on a real
 * journal on disk. The owner's saved card is read back by a second board service built from that disk, and GET /needs is
 * read with the owner filter off and on, before a move, after it, and after the owner's restore from the notice's link.
 */
import { describe, it, expect, afterAll } from 'vitest';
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
import { CHIEF_OF_STAFF_KIND_REGISTRATION, CHIEF_OF_STAFF_RECORD_KIND, CHIEF_OF_STAFF_STORE_KEY, buildBindingPut, doneItemCheckRef, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import { ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS, clampLoopConfig, type ChiefOfStaffLoopDeps, type EvidenceBundle } from '../../src/core/ChiefOfStaffLoop.js';
import { telegramNoticeReceipt } from '../../src/core/ChiefOfStaffMeasuredItems.js';
import { ChiefOfStaffWaitCards, waitCardId } from '../../src/core/ChiefOfStaffWaitCards.js';
import { WorkBoardService, resolveWorkBoardSettings } from '../../src/core/WorkBoardService.js';
import { WORK_BOARD_STORE_KEY, WORK_CARD_KIND_REGISTRATION, WORK_CARD_RECORD_KIND } from '../../src/core/WorkCardStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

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
async function rig(doneDefinition: Array<Record<string, unknown>>, momentum = false) {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cos-measured-')); dirs.push(stateDir);
  const w = { now: T0, holds: true, deterministic: 'pass' as 'pass' | 'fail', log: [] as Array<Record<string, unknown>>, notes: [] as unknown[][] };
  const reg = new ReplicatedKindRegistry(); reg.register(CHIEF_OF_STAFF_KIND_REGISTRATION); reg.register(WORK_CARD_KIND_REGISTRATION as never);
  const journal = new CoherenceJournal({ stateDir, machineId: 'm1', flushIntervalMs: 1_000_000 }); journal.open(); journal.setReplicatedKindRegistry(reg); journals.push(journal);
  let tick = 0;
  const emitter = new ReplicatedRecordEmitter({ journal, clock: new HybridLogicalClock({ node: 'm1', now: () => w.now + ++tick }), registry: reg, origin: 'm1', stores: () => ({ [CHIEF_OF_STAFF_STORE_KEY]: { enabled: true }, [WORK_BOARD_STORE_KEY]: { enabled: true } }), loadWitness: () => undefined });
  const read = (kind: string) => { journal.flush(); return journal.readTail(kind, 10_000).entries.map((e) => ({ data: e.data as Record<string, unknown>, origin: 'm1' })).reverse(); };
  const loadUnion = (): UnionEntry[] => read(CHIEF_OF_STAFF_RECORD_KIND);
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
    journal: { emit: (k, b) => { const r = emitter.emit(CHIEF_OF_STAFF_STORE_KEY, k, b); return { outcome: r.outcome, ...(r.seq !== undefined ? { seq: r.seq } : {}) }; }, loadUnion, loadUnionCompleteReadOnly: loadUnion, readDashboard: async () => ({ complete: loadUnion(), recent: loadUnion() }), awaitDurable: async () => {} } as ChiefOfStaffLoopDeps['journal'],
    verifyRenewal: () => true,
    gather: async (): Promise<EvidenceBundle> => ({ conversationKey: CK, items: [{ id: 'run', source: 'run', ageMs: 1000, value: 'none', unknown: false }], netDiffLines: 0, mergedPrsSinceLastCheck: 0, doneItems: { pr: w.deterministic }, liveSession: false, conversationTail: [], lastOwnerMessageAt: null, lastAgentMessageAt: null, overdueCommitments: 0 }),
    judge: async () => ({ verdict: 'moving', citedIds: ['run'], reason: 'r' }),
    protocol: { claim: async () => ({ outcome: 'started', runId: 'r' }), standDown: () => null, settleOpenIntent: async () => 'lost', operatorLeaseLive: () => true } as never,
    mirrorInitiativeStatus: () => {}, sendNote: async (...a: unknown[]) => { w.notes.push(a); }, sendImmediate: async () => {}, statusUrl: () => null, localHour: () => 8,
    rootConversationKey: () => `telegram:${ROOT_TOPIC}`, restoreSecret: () => AUTH, restoreLink: (ck, item, token) => `https://echo.example.dev${restorePath(ck, item, token)}`,
    noticeReceipt: (ref) => telegramNoticeReceipt(w.log.filter((r) => r.messageId === Number(ref)) as never, ROOT_TOPIC, ref),
    waitCards: new ChiefOfStaffWaitCards({ enabled: () => true, board: () => svc, ensureConversation: () => {}, ...(momentum ? { momentumOwnerWait: () => true } : {}) }),
    ...(momentum ? { momentumFacet: () => ({ facet: null, coveredNodes: ['n1'], uncoveredNodes: ['n2'], ownerWait: true }) } : {}),
  };
  const loop = new ChiefOfStaffLoop(deps);
  emitter.emit(CHIEF_OF_STAFF_STORE_KEY, `binding:${CK}`, buildBindingPut({ conversationKey: CK, goal: GOAL, doneDefinition, checkCadenceHours: 24, linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: new Date(T0 - 3_600_000).toISOString() } as never));

  const boot = async (filterOn: boolean) => {
    const config = { projectName: 'echo', projectDir: stateDir, stateDir, port: 0, authToken: AUTH, developmentAgent: true, needsYou: { ownerAdmission: { enabled: filterOn } }, sessions: {}, scheduler: {}, threadline: { operatorChannel: { enabled: false } } };
    const ctx = {
      config, startTime: new Date(), scheduler: null, meshSelfId: 'm1', resolvePeerUrls: () => [],
      sessionManager: { listRunningSessions: () => [], killSession: () => true }, state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], getCoherenceJournal: () => undefined, get: () => null },
      chiefOfStaffLoop: loop, workBoardLate: { ledgerNote: null, ownerPersonKey: null, displayName: null },
      workBoard: () => ({ svc, controller: null, settings: () => settings, conversationAvailable: () => true, ensureConversation: () => {}, behind: () => null, lastWrittenOn: () => null, repliedAfterQuestion: () => false, brokenAttachments: () => [], when: (iso: string) => iso, holdsLease: () => w.holds }),
    } as unknown as RouteContext;
    const app = express(); app.use(express.json());
    app.use(authMiddleware(() => AUTH, 'echo', undefined, undefined, (t) => (SESSIONS[t] ? { ...SESSIONS[t], audience: { kind: 'operator' } } as never : null)));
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
  return { w, loop, off, post, allNeeds, savedCard, step, move, decisions };
}
const det = { id: 'pr', kind: 'deterministic', text: 'PR merged' };
const b = { id: 'b', kind: 'judgment', text: ITEM };
const own = { id: 'c', kind: 'judgment', text: OWN };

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
    expect(card.brief!.ask).toContain('Decide: Justin likes the new layout');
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
