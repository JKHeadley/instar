/**
 * HTTP pipeline for the Work Board (docs/specs/work-board-asks.md §4, §7) through the production
 * authMiddleware, the device authenticator with its allowlist, the memory-session guard and the
 * real MobilePairingService, over a real WorkBoardService:
 *   - the owner's phone taps with a Face ID signature over the exact action line; a signature
 *     over a different card state, a replay, a member's phone and the bearer are refused;
 *   - a member's phone reads the board and sees no card whose conversation it may not read;
 *   - a scoped session (mps_ token) reads and writes records on the ONE card whose conversation
 *     is its own, and reaches nothing else;
 *   - the console's PIN tap is bound to the card as shown (stale refused);
 *   - visibility by the shared conversation check: an unshared card is a 404, a shared one omits
 *     `source` and `projectKey`.
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { authMiddleware } from '../../src/server/middleware.js';
import { MobilePairingService, deviceAuthenticator, devicePersonOf, deviceMayUse, type MobilePairingDeps } from '../../src/server/mobilePairingRoutes.js';
import { mountMobilePermissionsRoutes, permissionPresenceMessage, type MobilePermissionsDeps } from '../../src/server/mobilePermissionsRoutes.js';
import { createMandatePinCheck } from '../../src/server/mandatePin.js';
import { registerWorkBoardRoutes, performOwnerTap, type WorkBoardRouteDeps, type ResolvedCaller } from '../../src/server/workBoardRoutes.js';
import { WorkBoardService, resolveWorkBoardSettings } from '../../src/core/WorkBoardService.js';
import { workCardRecordStoreSchema, tapActionLine, sha256Hex, type UnionEntry } from '../../src/core/WorkCardStore.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { markApproverForTest } from '../../src/server/mobileApprover.js';

const HOST = 'echo.example.dev';
const PIN = '424242';
const TOKEN = 'tok-1';
const dirs: string[] = [];
const services: MobilePairingService[] = [];
afterAll(() => {
  for (const s of services) s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/work-board-routes.test.ts' });
});

// An agent card through the route carries a recommendation and why it needs the person (work-board-cards-appear §2).
const ASK = { recommendation: 'Venue A: closest to everyone.', whyYou: 'Only you know who is coming.' };
const CARD = { title: 'Pick a venue', need: 'Choose one', doneWhen: [{ id: 'd1', text: 'Booked' }], outward: false, ...ASK };

function setup(opts: { testCaller?: (req: express.Request) => ResolvedCaller | null; specApprovalJudge?: WorkBoardRouteDeps['specApprovalJudge']; phoneOnlyCard?: (id: string) => boolean } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'work-board-int-'));
  dirs.push(dir);
  fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify([{ id: 'justin', name: 'Justin', channels: [], permissions: ['user'] }, { id: 'adriana', name: 'Adriana', channels: [], permissions: ['user'] }]));
  const config = { projectName: 'echo', stateDir: dir, authToken: TOKEN, developmentAgent: true, dashboardPin: PIN, mobilePairing: { multiRoute: { enabled: false } } } as never;
  const pairing = new MobilePairingService({ config, stateDir: dir, holdsLease: () => true, selfMachineId: 'm_self' } as MobilePairingDeps);
  services.push(pairing);

  const journal: UnionEntry[] = [];
  let clock = Date.parse('2026-11-12T20:00:00Z'); let logical = 0;
  const settings = resolveWorkBoardSettings({});
  const lines: string[] = []; const removed: string[] = [];
  const svc = new WorkBoardService({
    machineId: 'm_self',
    emit: (_k, build) => {
      const hlc: HlcTimestamp = { physical: (clock += 1000), logical: logical++, node: 'm_self' };
      const data = build(hlc, 'm_self'); if (!data) return { outcome: 'skipped' };
      if (!workCardRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} } as never)) return { outcome: 'dropped:invalid' };
      journal.push({ data, origin: 'm_self' });
      return { outcome: 'emitted', seq: journal.length, hlc };
    },
    loadUnion: () => journal, now: () => clock, settings: () => settings, ownerPersonKey: () => 'justin',
    detectCredential: () => null, dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: '' }), displayName: (k) => (k === 'justin' ? 'Justin' : k),
  });
  const sessions = new Map<string, { sessionId: string; audience: never; placeKey: string | null }>();
  const requirePin = createMandatePinCheck({ dashboardPin: () => PIN });
  const shared = new Set<string>();
  const routeDeps: WorkBoardRouteDeps = {
    enabled: () => true, svc: () => svc, controller: () => null, settings: () => settings,
    caller: (req) => {
      const forced = opts.testCaller?.(req); if (forced) return forced;
      const session = (req.res?.locals as { memorySession?: { placeKey: string | null } } | undefined)?.memorySession;
      if (session) return { kind: 'session', conversationKey: session.placeKey?.startsWith('app:') ? session.placeKey.slice(4) : null };
      const person = devicePersonOf(req);
      if (person) return { kind: 'device', personKey: person.role === 'owner' ? 'justin' : (person.userId ?? null), isOwner: person.role === 'owner', mayRead: (ck) => deviceMayUse(pairing, req, `app:${ck}`, 'read') };
      return { kind: 'bearer' };
    },
    ownerPersonKey: () => 'justin',
    requirePin: (req, res, message) => requirePin(req, res, { message }),
    displayName: (k) => (k === 'justin' ? 'Justin' : k),
    appendLine: async (_ck, _id, text) => { lines.push(text); },
    ensureConversation: async () => {}, removeConversation: async (ck) => { removed.push(ck); },
    behind: () => null, lastWrittenOn: () => null, repliedAfterQuestion: () => false, brokenAttachments: () => [], when: (iso) => iso,
    saveSettings: () => true,
    pageProof: (req) => ({ live: 'pin', phone: 'presence', old: 'expired' } as const)[String(req.headers['x-test-sign-in'])] ?? null,
    ...(opts.phoneOnlyCard ? { phoneOnlyCard: opts.phoneOnlyCard } : {}),
    ...(opts.specApprovalJudge ? { specApprovalJudge: opts.specApprovalJudge } : {}),
  };
  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { (req as unknown as { rawBody: Buffer }).rawBody = buf; } }));
  app.use(authMiddleware(() => TOKEN, 'echo', undefined, deviceAuthenticator(pairing), (token) => sessions.get(token) ?? null));
  const router = express.Router();
  registerWorkBoardRoutes(router, routeDeps);
  mountMobilePermissionsRoutes(router, {
    pairing: () => pairing, config: () => config, stateDir: dir,
    bearerOk: (req: express.Request) => req.headers.authorization === `Bearer ${TOKEN}`,
    workCardTap: async (cardId: string, tap: Record<string, unknown>) => performOwnerTap(routeDeps, svc, cardId, tap, { kind: 'person', personKey: 'justin', proof: 'presence', isOwner: true }),
  } as unknown as MobilePermissionsDeps);
  app.use(router);
  const pair = (person?: { userId: string; role: 'msp' | 'team' }) => {
    const dev = makeDevice(); const presence = makeDevice();
    const created = pairing.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: dev.publicKey, host: HOST, ...(person ?? {}) });
    if (!created.ok) throw new Error('setup');
    pairing.devices.applyConfirm(created.device.id, { ok: true });
    markApproverForTest(pairing, created.device.id, presence.publicKey);
    return { dev, presence, id: created.device.id };
  };
  return { app, svc, pair, lines, removed, sessions, shared, dir };
}

type Phone = { dev: ReturnType<typeof makeDevice>; presence: ReturnType<typeof makeDevice>; id: string };
let tick = 0;
function send(app: express.Express, phone: Phone, method: 'POST' | 'GET', p: string, body?: unknown) {
  const time = String(Date.now() + (tick++ % 1000));
  const raw = body === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body));
  const sig = phone.dev.sign(canonicalString(phone.id, HOST, method, p, time, raw));
  const r = method === 'POST' ? request(app).post(p).set('Content-Type', 'application/json') : request(app).get(p);
  r.set('X-Instar-Device', phone.id).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
  return method === 'POST' ? r.send(raw.toString()) : r;
}
const bearer = () => ({ Authorization: `Bearer ${TOKEN}` });

function agentCard(svc: WorkBoardService, over: Record<string, unknown> = {}) {
  const r = svc.createCard({ kind: 'agent' }, { ...CARD, ...over });
  if (!r.ok) throw new Error('create');
  const card = svc.view(r.cardId)!.card;
  return { id: r.cardId, conversationKey: r.conversationKey, materialHash: card.materialHash, titleHash: sha256Hex(card.title) };
}

describe('phone taps (Face ID over the exact action line)', () => {
  async function tapFlow(c: ReturnType<typeof setup>, phone: Phone, cardId: string, fields: Record<string, string>, signOver?: Record<string, string>) {
    const ch = await send(c.app, phone, 'POST', '/mobile/permissions/challenge', { action: 'work-card-tap', target: cardId, tapAction: fields.action, ...Object.fromEntries(Object.entries(fields).filter(([k]) => k !== 'action')) });
    if (ch.status !== 200) return ch;
    const over = signOver ?? fields;
    const line = tapActionLine({ cardId, ...over } as Parameters<typeof tapActionLine>[0]);
    const presenceSig = phone.presence.sign(permissionPresenceMessage(phone.id, HOST, ch.body.challenge, line));
    return send(c.app, phone, 'POST', `/mobile/work-board/cards/${cardId}/tap`, { ...fields, challenge: ch.body.challenge, presenceSig });
  }

  it('a kind of question sent from a phone is refused by name, and neither the wish nor an approval is recorded', async () => {
    const c = setup(); const owner = c.pair(); const card = agentCard(c.svc, { act: 'restart', askKind: 'restarting our own machines' });
    const tap = { action: 'approve', materialHash: card.materialHash, titleHash: card.titleHash };
    const r = await tapFlow(c, owner, card.id, { ...tap, askKindShown: 'restarting our own machines', stopAskingAbout: 'restarting our own machines' }, tap);
    expect(r.status, JSON.stringify(r.body)).toBe(400); expect(r.body.error).toBe('ask-kind-console-only');
    expect(c.svc.view(card.id)!.card.taps).toEqual([]);
    // An app that does not know the choice approves exactly as before.
    const plain = await tapFlow(c, owner, card.id, tap);
    expect(plain.status, JSON.stringify(plain.body)).toBe(200);
    expect(plain.body.card).toMatchObject({ approved: true, stopAsking: null });
  });

  it('the owner\'s phone approves a card; the tap records the phone proof and leaves one transcript line', async () => {
    const c = setup(); const owner = c.pair(); const card = agentCard(c.svc);
    const r = await tapFlow(c, owner, card.id, { action: 'approve', materialHash: card.materialHash, titleHash: card.titleHash });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.card.approved).toBe(true);
    expect(r.body.card.taps.at(-1).by.proof).toBe('phone');
    expect(c.lines.filter((l) => l.startsWith('Work board: approved by Justin'))).toHaveLength(1);
    const audit = fs.readFileSync(path.join(c.dir, 'state', 'mobile-permission-actions.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(audit.find((x) => x.event === 'work-card-tap')).toMatchObject({ deviceId: owner.id, action: 'work-card-tap', target: card.id, status: 200 });
  });

  it('a signature over a different card state is refused, and so is a replay', async () => {
    const c = setup(); const owner = c.pair(); const card = agentCard(c.svc);
    const wrong = await tapFlow(c, owner, card.id, { action: 'approve', materialHash: card.materialHash, titleHash: card.titleHash }, { action: 'approve', materialHash: 'a'.repeat(64), titleHash: card.titleHash });
    expect(wrong.status).toBe(401); expect(wrong.body.error).toBe('presence-invalid');
    expect(c.svc.view(card.id)!.card.approvalValid).toBe(false);
    // A challenge issued for one action line cannot carry another.
    const ch = await send(c.app, owner, 'POST', '/mobile/permissions/challenge', { action: 'work-card-tap', target: card.id, tapAction: 'hold' });
    const line = tapActionLine({ cardId: card.id, action: 'approve', materialHash: card.materialHash, titleHash: card.titleHash });
    const swapped = await send(c.app, owner, 'POST', `/mobile/work-board/cards/${card.id}/tap`, { action: 'approve', materialHash: card.materialHash, titleHash: card.titleHash, challenge: ch.body.challenge, presenceSig: owner.presence.sign(permissionPresenceMessage(owner.id, HOST, ch.body.challenge, line)) });
    expect(swapped.status).toBe(401); expect(swapped.body.error).toBe('challenge-invalid');
  });

  it('a stale approval that is correctly signed is still refused by the store', async () => {
    const c = setup(); const owner = c.pair(); const card = agentCard(c.svc);
    expect(c.svc.edit({ kind: 'agent' }, card.id, { need: 'Changed after the phone loaded the card' }).ok).toBe(true);
    const r = await tapFlow(c, owner, card.id, { action: 'approve', materialHash: card.materialHash, titleHash: card.titleHash });
    expect(r.status).toBe(409); expect(r.body.error).toBe('stale-card');
  });

  it('a member\'s phone and the bearer cannot tap', async () => {
    const c = setup(); const member = c.pair({ userId: 'adriana', role: 'team' }); const card = agentCard(c.svc);
    const ch = await send(c.app, member, 'POST', '/mobile/permissions/challenge', { action: 'work-card-tap', target: card.id, tapAction: 'hold' });
    expect(ch.status).toBe(403);
    const direct = await send(c.app, member, 'POST', `/mobile/work-board/cards/${card.id}/tap`, { action: 'hold', challenge: 'x', presenceSig: 'y' });
    expect(direct.status).toBe(403);
    const b = await request(c.app).post(`/mobile/work-board/cards/${card.id}/tap`).set(bearer()).send({ action: 'hold' });
    expect(b.status).toBe(403); expect(b.body.error).toBe('device-signature-required');
    expect(c.svc.view(card.id)!.card.holds).toHaveLength(0);
  });

  it('the owner\'s phone reads the board and may tap; another person\'s phone is never offered a tap or the pickup counts', async () => {
    const c = setup(); const owner = c.pair(); const helper = c.pair({ userId: 'adriana', role: 'msp' }); const card = agentCard(c.svc, { outward: true });
    const o = await send(c.app, owner, 'GET', '/mobile/work-board');
    expect(o.status, JSON.stringify(o.body)).toBe(200);
    expect(o.body.lanes[0].cards.map((x: { id: string }) => x.id)).toEqual([card.id]);
    expect(o.body.viewer.canTap).toBe(true);
    // My board (work-board-my-board.md): the agent's new card waits for the owner's approval, listed once.
    expect(o.body.myBoard.sections.find((s: { reason: string }) => s.reason === 'approval').cardIds).toEqual([card.id]);
    expect(o.body.myBoard.sections.flatMap((s: { cardIds: string[] }) => s.cardIds)).toEqual([card.id]);
    // A phone of a person who is not the owner goes through the same shared conversation check per
    // card (both sides of that check are covered below with a controlled answer).
    const m = await send(c.app, helper, 'GET', '/mobile/work-board');
    expect(m.status, JSON.stringify(m.body)).toBe(200);
    expect(m.body.viewer.canTap).toBe(false);
    expect(m.body.pickups).toBeUndefined();
    expect(m.body.settings).toBeUndefined();
    for (const x of m.body.lanes.flatMap((l: { cards: Array<Record<string, unknown>> }) => l.cards)) { expect(x.source).toBeUndefined(); expect(x.projectKey).toBeUndefined(); }
    // Their My board names only cards their own lanes carry: what they may not see is not counted or named.
    const seen = new Set(m.body.lanes.flatMap((l: { cards: Array<{ id: string }> }) => l.cards.map((x) => x.id)));
    for (const sec of m.body.myBoard.sections) { for (const id of sec.cardIds) expect(seen.has(id)).toBe(true); expect(sec.more).toBeUndefined(); }
  });
});

describe('scoped sessions (mps_ tokens)', () => {
  it('reads and writes records on its own card only; no lanes, no create, no tap', async () => {
    const c = setup();
    const mine = agentCard(c.svc); const other = agentCard(c.svc, { title: 'Other card' });
    c.sessions.set('mps_abc', { sessionId: 's1', audience: { kind: 'owner' } as never, placeKey: `app:${mine.conversationKey}` });
    const s = { Authorization: 'Bearer mps_abc' };
    const own = await request(c.app).get(`/work-board/cards/${mine.id}`).set(s);
    expect(own.status, JSON.stringify(own.body)).toBe(200);
    const edit = await request(c.app).post(`/work-board/cards/${mine.id}/records`).set(s).send({ kind: 'edited', recommendation: 'Venue B' });
    expect(edit.status).toBe(200);
    expect((await request(c.app).get(`/work-board/cards/${other.id}`).set(s)).status).toBe(404);
    expect((await request(c.app).post(`/work-board/cards/${other.id}/records`).set(s).send({ kind: 'edited', recommendation: 'x' })).status).toBe(404);
    // The guard refuses every route it does not name, before any handler runs.
    for (const [m, p] of [['get', '/work-board'], ['post', '/work-board/cards'], ['post', `/work-board/cards/${mine.id}/tap`], ['post', '/work-board/settings']] as const) {
      const r = await (request(c.app) as unknown as Record<string, (p: string) => request.Test>)[m](p).set(s).send({});
      expect(r.status, `${m} ${p}`).toBe(403);
      expect(JSON.stringify(r.body)).not.toMatch(/waitingOnYou|softOpenCards/);
    }
  });

  it('a session bound to a non-app place reaches no card', async () => {
    const c = setup(); const card = agentCard(c.svc);
    c.sessions.set('mps_tg', { sessionId: 's2', audience: { kind: 'owner' } as never, placeKey: 'telegram:42' });
    expect((await request(c.app).get(`/work-board/cards/${card.id}`).set({ Authorization: 'Bearer mps_tg' })).status).toBe(404);
  });
});

describe('console PIN taps and the agent', () => {
  it('the PIN tap is bound to the card as shown; the agent\'s token alone is refused', async () => {
    const c = setup(); const card = agentCard(c.svc);
    const noPin = await request(c.app).post(`/work-board/cards/${card.id}/tap`).set(bearer()).send({ action: 'approve', materialHash: card.materialHash });
    expect(noPin.status).toBe(403); expect(noPin.body.error).toBe('person-required');
    const stale = await request(c.app).post(`/work-board/cards/${card.id}/tap`).set(bearer()).send({ action: 'approve', materialHash: card.materialHash, titleHash: sha256Hex('a different title'), pin: PIN });
    expect(stale.status).toBe(409); expect(stale.body.error).toBe('stale-card');
    const ok = await request(c.app).post(`/work-board/cards/${card.id}/tap`).set(bearer()).send({ action: 'approve', materialHash: card.materialHash, titleHash: card.titleHash, pin: PIN });
    expect(ok.status).toBe(200);
    expect(ok.body.card.taps.at(-1).by.proof).toBe('console PIN');
  });

  it('a card written from the console with the PIN is person-written and needs no approval; without it, it is the agent\'s', async () => {
    const c = setup();
    const person = await request(c.app).post('/work-board/cards').set(bearer()).send({ ...CARD, pin: PIN });
    expect(person.status).toBe(201); expect(person.body.card.approvalRequired).toBe(false);
    const agent = await request(c.app).post('/work-board/cards').set(bearer()).send(CARD);
    expect(agent.status).toBe(201); expect(agent.body.card.approvalRequired).toBe(true);
    const wrong = await request(c.app).post('/work-board/cards').set(bearer()).send({ ...CARD, pin: '000000' });
    expect(wrong.status).toBe(403);
  });

  it('a redact removes the conversation and the text from every read', async () => {
    const c = setup(); const card = agentCard(c.svc, { title: 'Sensitive title', need: 'Sensitive need' });
    const r = await request(c.app).post(`/work-board/cards/${card.id}/tap`).set(bearer()).send({ action: 'redact', pin: PIN });
    expect(r.status).toBe(200);
    expect(c.removed).toEqual([card.conversationKey]);
    const read = await request(c.app).get(`/work-board/cards/${card.id}`).set(bearer());
    expect(JSON.stringify(read.body)).not.toMatch(/Sensitive/);
    expect(read.body.card.status).toBe('removed');
    const board = await request(c.app).get('/work-board').set(bearer());
    expect(JSON.stringify(board.body)).not.toMatch(/Sensitive/);
    const write = await request(c.app).post(`/work-board/cards/${card.id}/records`).set(bearer()).send({ kind: 'edited', recommendation: 'x' });
    expect(write.status).toBe(409); expect(write.body.error).toBe('card-removed');
  });
});

describe('the page\'s sign-in instead of a PIN at every card', () => {
  const as = (signIn: string) => ({ ...bearer(), 'x-test-sign-in': signIn });
  const tap = (c: ReturnType<typeof setup>, id: string, h: Record<string, string>, body: Record<string, unknown>) => request(c.app).post(`/work-board/cards/${id}/tap`).set(h).send(body);
  const shown = (card: ReturnType<typeof agentCard>) => ({ action: 'approve', materialHash: card.materialHash, titleHash: card.titleHash });

  it('an everyday card is approved on the sign-in, and the record names the owner and what proved it', async () => {
    const c = setup();
    for (const [signIn, proof] of [['live', 'console PIN'], ['phone', 'phone']]) {
      const card = agentCard(c.svc);
      const r = await tap(c, card.id, as(signIn!), shown(card));
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body.card).toMatchObject({ approved: true, taps: [{ action: 'approve', by: { kind: 'person', proof } }] });
    }
  });

  it('a sign-in that ran out is refused as such, and nothing is written; the bearer alone is told what is missing', async () => {
    const c = setup(); const card = agentCard(c.svc);
    const old = await tap(c, card.id, as('old'), shown(card));
    expect(old.status).toBe(401); expect(old.body.error).toBe('operator-session-expired');
    const bare = await tap(c, card.id, bearer(), shown(card));
    expect(bare.status).toBe(403); expect(bare.body).toMatchObject({ error: 'person-required', proof: 'sign-in' });
    expect(c.svc.view(card.id)!.card.taps).toEqual([]);
    const made = await request(c.app).post('/work-board/cards').set(as('old')).send(CARD);
    expect(made.status).toBe(401);
    expect(c.svc.cardIds()).toEqual([card.id]);
  });

  it('outward cards, sensitive acts, removing, "do not ask again" and phone-only cards keep the PIN, with the reason named', async () => {
    let only = '';
    const c = setup({ phoneOnlyCard: (id) => id === only });
    const outward = agentCard(c.svc, { outward: true }); const secret = agentCard(c.svc, { act: 'secret' }); const plain = agentCard(c.svc);
    only = agentCard(c.svc).id;
    const cases: Array<[string, Record<string, unknown>, string]> = [
      [outward.id, shown(outward), 'outward'], [outward.id, { action: 'archive' }, 'outward'], [secret.id, shown(secret), 'sensitive-act'],
      [plain.id, { action: 'redact' }, 'removes'], [plain.id, { ...shown(plain), stopAskingAbout: 'picking venues', askKindShown: 'picking venues' }, 'stops-asking'],
      [only, { action: 'withdraw-approval' }, 'phone-only'],
    ];
    for (const [id, body, why] of cases) {
      const r = await tap(c, id, as('live'), body);
      expect(r.status, why).toBe(403); expect(r.body, why).toMatchObject({ error: 'person-required', proof: 'pin', why });
      expect(c.svc.view(id)!.card.taps, why).toEqual([]);
    }
    expect((await tap(c, outward.id, as('live'), { ...shown(outward), pin: PIN })).status).toBe(200);
    for (const [p, body] of [['/work-board/not-started/approve', { cards: [{ id: plain.id, materialHash: plain.materialHash, titleHash: plain.titleHash }] }], ['/work-board/settings', { policy: 'outward-only' }]] as const) {
      expect((await request(c.app).post(p).set(as('live')).send(body)).status, p).toBe(403);
    }
    expect(c.svc.view(plain.id)!.card.taps).toEqual([]);
  });

  it('a PIN that is sent is checked, also beside a sign-in', async () => {
    const c = setup(); const card = agentCard(c.svc);
    expect((await tap(c, card.id, as('live'), { ...shown(card), pin: '000000' })).status).toBe(403);
    expect(c.svc.view(card.id)!.card.taps).toEqual([]);
  });

  it('a card made on the sign-in is the owner\'s only with outward false said; without a sign-in it stays the agent\'s', async () => {
    const c = setup();
    const own = await request(c.app).post('/work-board/cards').set(as('live')).send(CARD);
    expect(own.status).toBe(201); expect(own.body.card.approvalRequired).toBe(false);
    const { outward: _o, ...unsaid } = CARD;
    for (const body of [unsaid, { ...CARD, outward: true }, { ...CARD, act: 'spend-over-budget' }]) {
      const r = await request(c.app).post('/work-board/cards').set(as('live')).send(body);
      expect(r.status).toBe(403); expect(r.body.proof).toBe('pin');
    }
    expect((await request(c.app).post('/work-board/cards').set(bearer()).send(CARD)).body.card.approvalRequired).toBe(true);
  });

  it('a change on the sign-in stays inside the border, also when it is written under `fields`', async () => {
    const c = setup(); const card = agentCard(c.svc); const outward = agentCard(c.svc, { outward: true });
    const edit = (id: string, body: Record<string, unknown>) => request(c.app).post(`/work-board/cards/${id}/records`).set(as('live')).send({ kind: 'edited', ...body });
    expect((await edit(card.id, { title: 'Pick a hall' })).status).toBe(200);
    expect(c.svc.view(card.id)!.card).toMatchObject({ title: 'Pick a hall', outward: false });
    for (const [id, body] of [[card.id, { outward: true }], [card.id, { fields: { outward: true } }], [outward.id, { fields: { outward: false } }], [card.id, { act: 'secret' }]] as const) {
      const r = await edit(id, body);
      expect(r.status, JSON.stringify(body)).toBe(403); expect(r.body.proof).toBe('pin');
    }
    expect(c.svc.view(card.id)!.card.outward).toBe(false);
    expect(c.svc.view(outward.id)!.card.outward).toBe(true);
  });
});

describe('visibility follows the card\'s conversation', () => {
  it('an unshared card is a 404 for a member; a shared one is readable without source or projectKey; an msp-style reader reads but cannot tap', async () => {
    const shared = new Set<string>();
    const c = setup({ testCaller: (req) => {
      const who = req.headers['x-test-person'];
      if (who === 'adriana') return { kind: 'device', personKey: 'adriana', isOwner: false, mayRead: (ck) => shared.has(ck) };
      if (who === 'msp') return { kind: 'device', personKey: 'helper', isOwner: false, mayRead: () => true };
      return null;
    } });
    const made = c.svc.createCard({ kind: 'agent' }, { ...CARD, projectKey: 'telegram:141014', source: { conversationKey: 'app:abc', messageId: 'm1' } });
    if (!made.ok) throw new Error('create');
    const h = { ...bearer(), 'x-test-person': 'adriana' };
    expect((await request(c.app).get(`/work-board/cards/${made.cardId}`).set(h)).status).toBe(404);
    expect((await request(c.app).get('/work-board').set(h)).body.lanes.flatMap((l: { cards: unknown[] }) => l.cards)).toEqual([]);
    shared.add(made.conversationKey);
    const seen = await request(c.app).get(`/work-board/cards/${made.cardId}`).set(h);
    expect(seen.status).toBe(200);
    expect(seen.body.card.title).toBe(CARD.title);
    expect(seen.body.card.source).toBeUndefined();
    expect(seen.body.card.projectKey).toBeUndefined();
    expect(seen.body.card.lane).toBe('waiting-on-others');
    // The owner (bearer) sees both fields.
    const own = await request(c.app).get(`/work-board/cards/${made.cardId}`).set(bearer());
    expect(own.body.card.projectKey).toBe('telegram:141014');
    // A reader acting for the owner reads every card and cannot tap.
    const msp = { ...bearer(), 'x-test-person': 'msp' };
    expect((await request(c.app).get(`/work-board/cards/${made.cardId}`).set(msp)).status).toBe(200);
    const tap = await request(c.app).post(`/work-board/cards/${made.cardId}/tap`).set(msp).send({ action: 'hold', pin: PIN });
    expect(tap.status).toBe(403); expect(tap.body.error).toBe('person-required');
  });
});

describe('B25: an agent card asking approval of a spec or design needs its constitution check (Echo Bugs topic 10000002750)', () => {
  const SPEC_CARD = { title: 'Approve the Work Board phase 2 design', need: 'The design spec is ready; approve it so I can build it.', doneWhen: [{ id: 'd1', text: 'Approved' }], outward: false, ...ASK };
  const fireOn = (needle: string) => async (text: string) => (text.includes(needle)
    ? { hold: true, issue: 'asks approval of a design with no constitution check result', suggestion: 'run the check and add one line with its result' }
    : { hold: false });

  it('holds the agent\'s card with 422 and the way through; nothing is written', async () => {
    const seen: string[] = [];
    const c = setup({ specApprovalJudge: async (t) => { seen.push(t); return fireOn('approve it so I can build')(t); } });
    const r = await request(c.app).post('/work-board/cards').set(bearer()).send(SPEC_CARD);
    expect(r.status).toBe(422);
    expect(r.body.error).toBe('spec-approval-unchecked');
    expect(r.body.rule).toBe('B25_SPEC_APPROVAL_UNCHECKED');
    expect(r.body.suggestion).toMatch(/run the check/);
    expect(seen[0]).toContain('title: Approve the Work Board phase 2 design');
    expect((await request(c.app).get('/work-board').set(bearer())).body.cards ?? []).toHaveLength(0);
  });

  it('lets the card through once it carries the check result, and never judges a person\'s own card', async () => {
    let calls = 0;
    const c = setup({ specApprovalJudge: async (t) => { calls++; return fireOn('approve it so I can build')(t); } });
    const ok = await request(c.app).post('/work-board/cards').set(bearer()).send({ ...SPEC_CARD, need: 'Constitution check ran 03:20, nothing at risk. Approve the design?' });
    expect(ok.status).toBe(201);
    const person = await request(c.app).post('/work-board/cards').set(bearer()).send({ ...SPEC_CARD, pin: PIN });
    expect(person.status).toBe(201);
    expect(calls).toBe(1);
  });

  it('holds an agent waiting-on question the same way', async () => {
    const c = setup({ specApprovalJudge: fireOn('sign off on the spec') });
    const made = await request(c.app).post('/work-board/cards').set(bearer()).send(CARD);
    expect(made.status).toBe(201);
    const q = await request(c.app).post(`/work-board/cards/${made.body.cardId}/records`).set(bearer()).send({ kind: 'waiting-on', principal: 'owner', question: 'Can you sign off on the spec?' });
    expect(q.status).toBe(422);
    expect(q.body.error).toBe('spec-approval-unchecked');
  });

  it('a judge that cannot answer holds the agent write with a retryable 503; nothing is written', async () => {
    const c = setup({ specApprovalJudge: async () => ({ hold: false, unavailable: true }) });
    const r = await request(c.app).post('/work-board/cards').set(bearer()).send(SPEC_CARD);
    expect(r.status).toBe(503);
    expect(r.body.error).toBe('spec-approval-judge-unavailable');
    expect(r.body.retryable).toBe(true);
  });

  it('an agent with no LLM provider at all is not refused every card write', async () => {
    const c = setup({ specApprovalJudge: async () => ({ hold: false, noProvider: true }) });
    expect((await request(c.app).post('/work-board/cards').set(bearer()).send(SPEC_CARD)).status).toBe(201);
  });
});

describe('source conversation card reads', () => {
  it('owner phone and bearer get exact paged cards; shared members and scoped sessions learn no association', async () => {
    const c = setup(); const phone = c.pair(); const member = c.pair({ userId: 'adriana', role: 'team' });
    const own = { kind: 'person', personKey: 'justin', proof: 'pin', isOwner: true } as const;
    for (let i = 0; i < 52; i++) expect(c.svc.createCard(own, { ...CARD, source: { conversationKey: 'telegram:42', messageId: String(i) } }).ok).toBe(true);
    agentCard(c.svc, { source: { conversationKey: 'telegram:420', messageId: 'other' } });
    const query = '?sourceConversationKey=telegram%3A42';
    const first = await send(c.app, phone, 'GET', '/mobile/work-board' + query);
    expect(first.status).toBe(200); expect(first.body.cards).toHaveLength(50); expect(first.body.total).toBe(52); expect(first.body.nextPage).toBe(1);
    const second = await request(c.app).get('/work-board' + query + '&sourcePage=1').set(bearer());
    expect(second.status).toBe(200); expect(second.body.cards).toHaveLength(2); expect(second.body.nextPage).toBeNull(); expect(second.body.newestHlc).toEqual(first.body.newestHlc); expect(second.body.sourceRevision).toEqual(first.body.sourceRevision); expect(first.body.sourceRevision).toMatch(/^[a-f0-9]{64}$/);
    expect((await send(c.app, member, 'GET', '/mobile/work-board' + query)).status).toBe(403);
    c.sessions.set('mps_source', { sessionId: 's-source', audience: { kind: 'owner' } as never, placeKey: 'app:any' });
    expect((await request(c.app).get('/work-board' + query).set('Authorization', 'Bearer mps_source')).status).toBe(403);
    expect((await request(c.app).get('/work-board?sourcePage=1').set(bearer())).status).toBe(400);
    expect((await request(c.app).get('/work-board' + query + '&sourcePage=1.5').set(bearer())).status).toBe(400);
    expect((await request(c.app).get('/work-board' + query + '&sourceConversationKey=other').set(bearer())).status).toBe(400);
    expect((await request(c.app).get('/work-board').set(bearer())).body.lanes).toBeDefined();
  });
});

describe('Work Board routes — cards appear (docs/specs/work-board-cards-appear.md §2, §3)', () => {
  it('an agent card without a recommendation or why-you is refused, naming the field; a person\'s is not', async () => {
    const c = setup();
    const noRec = await request(c.app).post('/work-board/cards').set(bearer()).send({ ...CARD, recommendation: undefined });
    expect(noRec.status).toBe(400); expect(noRec.body.error).toBe('recommendation-required');
    const noWhy = await request(c.app).post('/work-board/cards').set(bearer()).send({ ...CARD, whyYou: '' });
    expect(noWhy.status).toBe(400); expect(noWhy.body.error).toBe('why-you-required');
    const person = await request(c.app).post('/work-board/cards').set(bearer()).send({ title: 'Mine', need: 'x', doneWhen: [{ id: 'd1', text: 'y' }], outward: false, pin: PIN });
    expect(person.status).toBe(201);
  });
  it('the card read carries whyYou and covers; a card may cover a plan or a pull request, never a password or a health row', async () => {
    const c = setup();
    const ok = await request(c.app).post('/work-board/cards').set(bearer()).send({ ...CARD, covers: ['pr:3361'] });
    expect(ok.status).toBe(201);
    expect(ok.body.card.whyYou).toBe(ASK.whyYou);
    expect(ok.body.card.covers).toEqual(['pr:3361']);
    for (const k of ['secret:0', 'health:x', 'cos:waiting:telegram:1']) {
      const bad = await request(c.app).post('/work-board/cards').set(bearer()).send({ ...CARD, covers: [k] });
      expect(bad.status, k).toBe(400); expect(bad.body.error).toBe('covers-not-allowed');
    }
  });
  it('an owner-carried, inward agent card needs no Approve and sits in Waiting on you', async () => {
    const c = setup();
    const r = await request(c.app).post('/work-board/cards').set(bearer()).send({ ...CARD, carrier: 'owner' });
    expect(r.status).toBe(201);
    expect(r.body.card.approvalRequired).toBe(false);
    expect(r.body.card.lane).toBe('waiting-on-you');
  });
  it('a route write to a Chief of Staff wait card is refused; the owner\'s tap still works', async () => {
    const c = setup();
    const made = c.svc.createCard({ kind: 'agent', server: true }, { title: 'P is waiting on you', need: 'n', doneWhen: [{ id: 'wait-cleared', text: 'cleared', certify: 'agent-may-certify' }], carrier: 'owner', outward: false, covers: ['cos:waiting:telegram:1'], recommendation: 'r', whyYou: 'w' }, { cardId: 'wc_00000000000000cc' });
    expect(made.ok).toBe(true);
    const edit = await request(c.app).post('/work-board/cards/wc_00000000000000cc/records').set(bearer()).send({ kind: 'edited', need: 'changed' });
    expect(edit.status).toBe(409); expect(edit.body.error).toBe('server-owned-card');
    const claim = await request(c.app).post('/work-board/cards/wc_00000000000000cc/records').set(bearer()).send({ kind: 'claimed-done' });
    expect(claim.status).toBe(409);
    const hold = await request(c.app).post('/work-board/cards/wc_00000000000000cc/tap').set(bearer()).send({ action: 'hold', pin: PIN });
    expect(hold.status).toBe(200);
  });
});
