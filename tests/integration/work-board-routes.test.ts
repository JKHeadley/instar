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
import { feedbackLink, feedbackRepo, secondLink, report } from '../fixtures/feedbackCardRepo.js';
import { describe, it, expect, afterAll, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { canonicalJson } from '../../src/core/WorkCardStore.js';
import { platformMediaMessageId } from '../../src/core/AppConversationStore.js';
import { attachmentIdFor } from '../../src/core/appMediaTypes.js';
import { AppConversationService } from '../../src/core/AppConversationService.js';
import { ConversationRegistry } from '../../src/core/ConversationRegistry.js';
import { MobileChatRequestStore } from '../../src/core/MobileChatRequests.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import type { CardAskResult } from '../../src/core/MobilePush.js';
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

function setup(opts: { memberCanRead?: WorkBoardRouteDeps['memberCanRead']; conversationAvailable?: WorkBoardRouteDeps['conversationAvailable']; testCaller?: (req: express.Request) => ResolvedCaller | null; specApprovalJudge?: WorkBoardRouteDeps['specApprovalJudge']; phoneOnlyCard?: (id: string) => boolean; phoneAsk?: WorkBoardRouteDeps['phoneAsk'] } = {}) {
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
    agentArchivePeers: () => ({ ok: true }),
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
    conversationAvailable: opts.conversationAvailable,
    memberCanRead: opts.memberCanRead,
    appendLine: async (_ck, _id, text) => { lines.push(text); },
    ensureConversation: async () => {}, removeConversation: async (ck) => { removed.push(ck); },
    behind: () => null, lastWrittenOn: () => null, repliedAfterQuestion: () => false, brokenAttachments: () => [], when: (iso) => iso,
    saveSettings: () => true,
    pageProof: (req) => ({ live: 'pin', phone: 'presence', old: 'expired' } as const)[String(req.headers['x-test-sign-in'])] ?? null,
    ...(opts.phoneOnlyCard ? { phoneOnlyCard: opts.phoneOnlyCard } : {}),
    ...(opts.phoneAsk ? { phoneAsk: opts.phoneAsk } : {}),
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
    workCardTap: async (cardId: string, tap: Record<string, unknown>, proof: 'presence' | 'device',
      evidence?: { deviceId: string; message: string; signature: string }) =>
      performOwnerTap(routeDeps, svc, cardId, tap, { kind: 'person', personKey: svc.ownerKey()!, proof, isOwner: true }, evidence),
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
  return { app, svc, routeDeps, pair, lines, removed, sessions, shared, dir };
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

it('both detail routes omit links on a shared internal card and on both neighbours', async () => {
  let shared = true;
  const c = setup({ testCaller: req => req.headers['x-viewer'] ? {
    kind: 'device', personKey: 'reader-a', isOwner: req.headers['x-viewer'] === 'owner', mayRead: () => shared,
  } : null });
  const make = (title: string) => agentCard(c.svc, { title, outward: true }).id;
  const last = make('Ship the box'), middle = make('Inspect the seal'), first = make('Fold the box');
  const read = async (prefix: string, id: string, role: string) => {
    const r = request(c.app).get(prefix + id).set(bearer());
    if (role !== 'agent') r.set('x-viewer', role);
    const response = await r;
    expect(response.status).toBe(200);
    return response.body.card;
  };
  const paths = ['/work-board/cards/', '/mobile/work-board/cards/'];
  const before = [await read(paths[0], last, 'member'), await read(paths[0], first, 'member')];
  for (const [id, blockerCardId] of [[last, middle], [middle, first]]) {
    const r = await request(c.app).post('/work-board/cards/' + id + '/records').set(bearer()).send({ kind: 'blocked-by', blockerCardId });
    expect(r.status).toBe(200);
  }
  const chain = { blockedBy: [{ cardId: first, title: 'Fold the box' }], blocks: [{ cardId: last, title: 'Ship the box' }] };
  const link = [{ cardId: middle, title: 'Inspect the seal' }];
  for (const prefix of paths) {
    expect(await read(prefix, middle, 'member')).toMatchObject(chain);
    expect((await read(prefix, last, 'member')).blockedBy).toEqual(link);
    expect((await read(prefix, first, 'member')).blocks).toEqual(link);
  }
  expect(c.svc.edit({ kind: 'agent' }, middle, { outward: false }).ok).toBe(true);
  for (const prefix of paths) {
    const detail = await read(prefix, middle, 'member');
    expect(detail).toMatchObject({ id: middle, agentInternal: true });
    expect(detail).not.toHaveProperty('blockedBy');
    expect(detail).not.toHaveProperty('blocks');
    expect(await read(prefix, last, 'member')).toEqual(before[0]);
    expect(await read(prefix, first, 'member')).toEqual(before[1]);
  }
  shared = false;
  for (const prefix of paths) {
    const hidden = await request(c.app).get(prefix + middle).set(bearer()).set('x-viewer', 'member');
    expect(hidden.status).toBe(404);
    expect(hidden.body).toEqual({ error: 'not-found' });
    for (const role of ['owner', 'agent']) {
      expect(await read(prefix, middle, role)).toMatchObject(chain);
      expect((await read(prefix, last, role)).blockedBy).toEqual(link);
      expect((await read(prefix, first, role)).blocks).toEqual(link);
    }
  }
});

it('a board reader sees only readable links in either direction with no trace of hidden work', async () => {
  const allowed = new Set<string>();
  const c = setup({ testCaller: req => req.headers['x-viewer'] ? {
    kind: 'device', personKey: 'reader', isOwner: false, mayRead: key => allowed.has(key),
  } : null });
  const make = (title: string) => agentCard(c.svc, { title, outward: true });
  const wait = make('Pack the crate'), first = make('Print a label'), second = make('Cut the foam');
  const change = (target: string, kind = 'blocked-by') => request(c.app).post(`/work-board/cards/${wait.id}/records`)
    .set(bearer()).send({ kind, blockerCardId: target });
  const read = async (id: string) => (await request(c.app).get(`/work-board/cards/${id}`).set(bearer()).set('x-viewer', 'reader')).body.card;
  allowed.add(first.conversationKey);
  const before = await read(first.id);
  expect((await change(first.id)).status).toBe(200);
  expect((await change(second.id)).status).toBe(200);
  expect(await read(first.id)).toEqual(before);
  allowed.add(wait.conversationKey);
  expect((await read(first.id)).blocks).toEqual([{ cardId: wait.id, title: 'Pack the crate' }]);
  const visible = await read(wait.id);
  expect(visible.blockedBy).toEqual([{ cardId: first.id, title: 'Print a label' }]);
  expect(JSON.stringify(visible)).not.toContain(second.id);
  expect(JSON.stringify(visible)).not.toContain('Cut the foam');
  allowed.add(second.conversationKey);
  expect((await read(wait.id)).blockedBy).toHaveLength(2);
  expect((await change(first.id, 'unblocked')).status).toBe(200);
  expect(await read(first.id)).toEqual(before);
  expect((await read(wait.id)).blockedBy).toEqual([{ cardId: second.id, title: 'Cut the foam' }]);
  expect(c.lines).toEqual([]);
});

it('only a member who owns and can still read the card can pass it to another reader', async () => {
  const readers = new Set(['reader-a', 'reader-b']);
  let actor = 'reader-a';
  const c = setup({
    memberCanRead: key => readers.has(key),
    testCaller: req => req.path.startsWith('/mobile/') ? {
      kind: 'device', team: true, personKey: actor, isOwner: false, mayRead: () => readers.has(actor),
    } : null,
  });
  const { id, materialHash } = agentCard(c.svc, { outward: true });
  const path = `/mobile/work-board/cards/${id}/owner`;
  const pass = (previous: string | null, personKey: string) => request(c.app).post(path).set(bearer()).send({ previous, to: { personKey } });
  const start = await request(c.app).post(`/work-board/cards/${id}/records`).set(bearer()).send({ kind: 'owner', previous: null, to: { personKey: actor } });
  expect(start.status).toBe(200);
  const revision = start.body.recordId;
  expect((await pass(revision, 'outside')).status).toBe(403);
  actor = 'reader-b';
  expect((await pass(revision, actor)).status).toBe(403);
  actor = 'reader-a';
  expect((await pass(revision, 'reader-b')).status).toBe(200);
  readers.delete(actor);
  expect((await pass(revision, 'reader-b')).status).toBe(404);
  const read = await request(c.app).get(`/work-board/cards/${id}`).set(bearer());
  expect(read.body.card).toMatchObject({ cardOwner: { personKey: 'reader-b' }, ownerChangedBy: { personKey: actor }, ownerChangedAt: expect.any(String), materialHash, approved: false });
  expect(c.lines).toEqual([]);
});

it('a signed owner phone can assign a card without an approval tap', async () => {
  const c = setup();
  const { id } = agentCard(c.svc, { outward: true });
  const response = await send(c.app, c.pair(), 'POST', `/mobile/work-board/cards/${id}/owner`, { previous: null, to: 'agent' });
  expect(response.status).toBe(200);
  expect(c.svc.view(id)?.card.taps).toEqual([]);
});

it('both detail routes keep shared internal cards readable without exposing ownership', async () => {
  let shared = true;
  const c = setup({ testCaller: req => req.headers['x-viewer'] ? {
    kind: 'device', personKey: 'reader-a', isOwner: req.headers['x-viewer'] === 'owner', mayRead: () => shared,
  } : null });
  const { id } = agentCard(c.svc, { outward: true });
  const paths = ['/work-board/cards/', '/mobile/work-board/cards/'];
  const read = (prefix: string, role: string) => request(c.app).get(prefix + id).set(bearer()).set('x-viewer', role);
  const assigned = await request(c.app).post('/work-board/cards/' + id + '/records').set(bearer())
    .send({ kind: 'owner', previous: null, to: 'agent' });
  expect(assigned.status).toBe(200);
  const stamp = { ownerRevision: assigned.body.recordId, cardOwner: 'agent', ownerChangedBy: { kind: 'agent' }, ownerChangedAt: expect.any(String) };
  for (const prefix of paths) expect((await read(prefix, 'member')).body.card).toMatchObject(stamp);
  expect(c.svc.edit({ kind: 'agent' }, id, { outward: false }).ok).toBe(true);
  for (const prefix of paths) {
    const detail = await read(prefix, 'member');
    expect(detail.status).toBe(200);
    expect(detail.body.card).toMatchObject({ id, agentInternal: true, ownerAction: false });
    for (const key of Object.keys(stamp)) expect(detail.body.card).not.toHaveProperty(key);
  }
  shared = false;
  for (const prefix of paths) {
    const hidden = await read(prefix, 'member');
    expect(hidden.status).toBe(404);
    expect(hidden.body).toEqual({ error: 'not-found' });
    expect((await read(prefix, 'owner')).body.card).toMatchObject(stamp);
    expect((await request(c.app).get(prefix + id).set(bearer())).body.card).toMatchObject(stamp);
  }
});

it('rejects a blank, self or oversized destination without changing a started card', async () => {
  const c = setup();
  const card = agentCard(c.svc);
  const record = (body: Record<string, unknown>) => request(c.app).post(`/work-board/cards/${card.id}/records`).set(bearer()).send(body);
  await record({ kind: 'evidence', itemId: 'd1', text: 'A sample was collected' }).expect(200);
  const before = c.svc.recordsOf(card.id).length;
  for (const destination of ['  ', card.id, 4]) {
    await record({ kind: 'archive', reason: 'Filed', destination }).expect(400);
  }
  await record({ kind: 'archive', reason: 'Filed', destination: 'x'.repeat(501) }).expect(413);
  await record({ kind: 'archive', destination: 'Sample report' }).expect(400);
  await record({ kind: 'archive', reason: 'Filed' }).expect(409);
  expect(c.svc.recordsOf(card.id)).toHaveLength(before);
  await record({ kind: 'archive', reason: 'Filed', destination: 'Sample report' }).expect(200);
  expect(c.svc.view(card.id)!.card.agentWithdrawal?.destination).toBe('Sample report');
});

describe('phone taps (Face ID over the exact action line)', () => {
  async function tapFlow(c: ReturnType<typeof setup>, phone: Phone, cardId: string, fields: Record<string, string>, signOver?: Record<string, string>) {
    const ch = await send(c.app, phone, 'POST', '/mobile/permissions/challenge', { action: 'work-card-tap', target: cardId, tapAction: fields.action, ...Object.fromEntries(Object.entries(fields).filter(([k]) => k !== 'action')) });
    if (ch.status !== 200) return ch;
    const over = signOver ?? fields;
    const line = tapActionLine({ cardId, ...over } as Parameters<typeof tapActionLine>[0]);
    const presenceSig = phone.presence.sign(permissionPresenceMessage(phone.id, HOST, ch.body.challenge, line));
    return send(c.app, phone, 'POST', `/mobile/work-board/cards/${cardId}/tap`, { ...fields, challenge: ch.body.challenge, presenceSig });
  }

  function forest(now = Date.now, testCaller?: (req: express.Request) => ResolvedCaller | null) {
    const c = setup(testCaller ? { testCaller } : {});
    const registry = new ConversationRegistry({ stateDir: c.dir, machineId: () => 'grove' });
    const requests = new MobileChatRequestStore(c.dir);
    const media = new AppConversationService({
      registry, requests, now, stateDir: c.dir, machineId: () => 'grove', ownerName: () => 'Owner',
      dispatch: () => null, holdsLease: () => true,
    });
    media.replicator.attachTransport({ peers: () => [], send: async () => ({ ok: false }) });
    Object.assign(c.routeDeps, { pictureStore: () => media,
      pictureRequester: (req: express.Request) => req.headers.authorization === bearer().Authorization });
    const key = randomUUID();
    const add = (messageId: string) => {
      const bytes = Buffer.from('invented image ' + messageId);
      const sha256 = sha256Hex(bytes.toString());
      const dir = path.join(c.dir, 'app-media', 'blobs', sha256.slice(0, 2));
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, sha256), bytes);
      const attachmentId = attachmentIdFor(messageId, 0);
      media.store.append({ kind: 'media-message', conversationKey: key, eventId: 'leaf-' + messageId, messageId,
        role: 'operator', machineId: 'grove', at: new Date().toISOString(), text: 'Leaf ' + messageId,
        attachments: [{ attachmentId, index: 0, sha256, size: bytes.length, declaredKind: 'photo', kind: 'photo',
          declaredType: 'image/png', mediaType: 'image/png', filename: 'leaf.png' }] });
      return attachmentId;
    };
    const ids = ['oak', 'elm', 'ivy', 'ash', 'fir'].map(add);
    const proposal = { machines: ['grove'], conversationKeys: [key], attachmentIds: ids.slice(0, 3),
      expiresAt: new Date(Date.now() + 60_000).toISOString() };
    const ask = (extra: Record<string, unknown> = {}) => request(c.app).post('/mobile/media/purge').set(bearer()).send({ ...proposal, ...extra });
    const owner = c.pair();
    const open = async (extra: Record<string, unknown> = {}) => {
      const r = await ask(extra);
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      const id = r.body.cardId;
      const page = await send(c.app, owner, 'GET', `/mobile/work-board/cards/${id}`);
      expect(page.status).toBe(200);
      const { titleHash, question } = page.body.card;
      expect(question.options).toEqual(['Delete them', 'Keep them']);
      const fields = { titleHash, action: 'answer', questionId: question.id, answer: 'Delete them' };
      return { id, question, fields, choose: (answer = fields.answer) => tapFlow(c, owner, id, { ...fields, answer }) };
    };
    const remaining = () => media.store.mediaAttachmentIds(key);
    const close = async () => { media.stop(); media.media.close(); media.store.close(); await registry.close(); };
    return { c, media, key, ids, owner, open, ask, add, remaining, close, requests };
  }

  it('only fresh owner presence removes the three named photos and preserves text and later arrivals', async () => {
    const f = forest(Date.now, req => req.path.startsWith('/work-board/cards/')
      ? { kind: 'device', personKey: 'visitor', isOwner: false, mayRead: () => true } : null);
    try {
      const { c, ids, key, media } = f;
      const a = await f.open();
      expect(a.question.text).toContain('Backups stay.');
      expect(c.svc.edit({ kind: 'agent' }, a.id, { title: 'A different question' }).ok).toBe(false);
      expect(a.question.text).not.toContain('online backup');
      const member = c.pair({ userId: 'visitor', role: 'team' });
      // The phone route is owner-only before card lookup. Exercise visibility separately with a shared reader.
      expect((await send(c.app, member, 'GET', `/mobile/work-board/cards/${a.id}`)).status).toBe(403);
      const readShared = (id: string) => request(c.app).get(`/work-board/cards/${id}`).set(bearer());
      await readShared(agentCard(c.svc).id).expect(200);
      await readShared(a.id).expect(404, { error: 'not-found' });
      expect((await tapFlow(c, member, a.id, a.fields)).status).toBe(403);
      expect((await request(c.app).post(`/mobile/work-board/cards/${a.id}/tap`).set(bearer()).send(a.fields)).status).toBe(403);
      expect((await tapFlow(c, { ...f.owner, presence: makeDevice() }, a.id, a.fields)).status).toBe(401);
      expect((await tapFlow(c, f.owner, a.id, a.fields, { ...a.fields, answer: 'Keep them' })).status).toBe(401);
      expect(f.remaining()).toHaveLength(5);
      const later = f.add('pine');
      const messages = () => media.store.syncEvents(key, null).events.flatMap(e => e.kind === 'media-message' ? [e.text] : []);
      const before = messages();
      expect(before).toHaveLength(6);
      expect((await a.choose()).status).toBe(200);
      expect(f.remaining()).toEqual([...ids.slice(3), later].sort());
      expect(messages()).toEqual(before);
      const removals = media.store.syncEvents(key, null).events.filter(e => e.kind === 'purge');
      expect(removals).toHaveLength(1);
      expect(removals[0]).toMatchObject({ attachmentIds: ids.slice(0, 3).sort() });
      expect((await a.choose()).status).toBe(409);
      expect((await f.ask()).status).toBe(409);
      expect(f.remaining()).toHaveLength(3);
    } finally { await f.close(); }
  });

  it('a changed selection, undisclosed machine, expired request or unknown picture refuses the whole choice', async () => {
    const f = forest();
    try {
      expect((await f.ask({ attachmentIds: [f.ids[0], sha256Hex('missing')] })).status).toBe(409);
      expect((await f.ask({ machines: [] })).status).toBe(409);
      expect((await f.ask({ attachmentIds: [f.ids[0], f.ids[0]] })).status).toBe(409);
      expect((await f.ask({ conversationKeys: [randomUUID()] })).status).toBe(409);
      expect((await f.ask({ conversationKeys: [f.key, randomUUID()] })).status).toBe(400);
      expect((await f.ask({ expiresAt: new Date(0).toISOString() })).status).toBe(400);
      const a = await f.open();
      const q = f.c.svc.view(a.id)!.card.openQuestion!;
      q.decision!.action.params.attachmentIds = f.ids.slice(1, 4);
      expect((await a.choose()).status).toBe(409);
      expect(f.remaining()).toHaveLength(5);
    } finally { await f.close(); }
  });

  it('separate confirmed backup scopes bind the signed choice and Keep prevents any later removal', async () => {
    const f = forest();
    try {
      const inventory = [{ archive: sha256Hex('box'), state: 'confirmed', versions: [sha256Hex('leaf version')] }];
      const drive = { kind: 'external-drive', custodian: 'Archive desk', inventory, digest: sha256Hex(canonicalJson(inventory)) };
      const online = { ...drive, kind: 'online', custodian: 'Vault desk' };
      const pending = [{ ...inventory[0], state: 'pending' }];
      expect((await f.ask({ backupScopes: [{ ...online, inventory: pending, digest: sha256Hex(canonicalJson(pending)) }] })).status).toBe(409);
      for (const bad of [{ ...drive, digest: sha256Hex('other') }, { ...online, inventory: [{ ...inventory[0], state: 'pending' }] }]) {
        expect((await f.ask({ backupScopes: [bad] })).status).toBe(409);
      }
      const a = await f.open({ backupScopes: [drive] });
      const b = await f.open({ backupScopes: [drive, online], laterDriveCopies: true });
      expect(a.question.text).not.toContain('Vault desk');
      expect(b.question.text).toContain('Vault desk');
      expect(b.question.text).toContain('hidden versions');
      expect(b.question.text).toContain('before you approve');
      expect((await tapFlow(f.c, f.owner, b.id, b.fields, a.fields)).status).toBe(401);
      const changed = await f.open({ backupScopes: [online] });
      const params = f.c.svc.view(changed.id)!.card.openQuestion!.decision!.action.params;
      params.archives = [];
      expect((await changed.choose()).status).toBe(409);
      expect((await b.choose('Keep them')).status).toBe(200);
      expect((await b.choose()).status).toBe(409);
      const q = f.c.svc.view(b.id)!.card.questions[0];
      const rec = f.requests.get('decision-' + b.id, String(q.decision!.action.params.requestId));
      const receipt = JSON.parse(rec!.extra!.pictureReceipt);
      expect(receipt.decision.action.params.archives.map((a: { kind: string }) => a.kind)).toEqual(['external-drive', 'online']);
      expect(receipt.tap.answer).toBe('Keep them');
      expect(f.remaining()).toHaveLength(5);
    } finally { await f.close(); }
  });

  it('Keep settles with an aged peer inventory and blocks Delete after refresh', async () => {
    let time = Date.now();
    const f = forest(() => time);
    try {
      const replicator = f.media.replicator;
      replicator.attachTransport({
        peers: () => [{ machineId: 'pine', online: true }],
        send: async () => ({ ok: true, result: { ok: true, version: 'spring', full: true, hashes: [], next: null } }),
      });
      await replicator.inventoryRound();
      const scope = { machines: ['grove', 'pine'] };
      const a = await f.open(scope);
      time += 2 * 60 * 60 * 1000 + 1; // Age only the media inventory. The signed question is still current.
      expect((await a.choose()).status).toBe(409);
      const reserve = vi.spyOn(f.requests, 'reserve');
      try {
        expect((await a.choose('Keep them')).status).toBe(200);
        expect(reserve).toHaveBeenCalledWith('decision-' + a.id, expect.any(String), expect.any(String), 0,
          expect.objectContaining({ op: 'purge', sets: '{}' }));
      } finally { reserve.mockRestore(); }
      const q = f.c.svc.view(a.id)!.card.questions[0];
      const rec = f.requests.get('decision-' + a.id, String(q.decision!.action.params.requestId));
      expect(JSON.parse(rec!.extra!.pictureReceipt).tap.answer).toBe('Keep them');
      await replicator.inventoryRound();
      expect((await f.ask(scope)).status).toBe(201);
      expect((await a.choose()).status).toBe(409);
      expect(f.remaining()).toEqual([...f.ids].sort());
    } finally { await f.close(); }
  });

  it('an offline laptop is conditional and a newly registered computer invalidates the displayed machine list', async () => {
    const f = forest();
    try {
      const peers = [{ machineId: 'notebook', online: false }];
      f.media.replicator.attachTransport({ peers: () => peers, send: async () => ({ ok: false }) });
      expect((await f.ask()).status).toBe(409);
      const a = await f.open({ machines: ['grove', 'notebook'], laptop: { machine: 'notebook', agent: 'Helper', checkFrom: '2030-03-04' } });
      expect(a.question.text).toContain('When your laptop syncs');
      expect(a.question.text).toContain('temporary session copies');
      expect(a.question.text).toContain('From March 4');
      peers.push({ machineId: 'pine', online: false });
      expect((await a.choose()).status).toBe(409);
      expect(f.remaining()).toHaveLength(5);
    } finally { await f.close(); }
  });

  it('a phone that opens the card before the deadline cannot sign it after expiry', async () => {
    const f = forest();
    try {
      const a = await f.open();
      const time = Date.now() + 120_000;
      const now = vi.spyOn(Date, 'now').mockReturnValue(time);
      try { expect((await a.choose()).status).toBe(409); } finally { now.mockRestore(); }
      expect(f.remaining()).toHaveLength(5);
    } finally { await f.close(); }
  });

  it('a crash after the reservation recovers only the approved IDs and blocks the opposite answer', async () => {
    const f = forest();
    try {
      const a = await f.open();
      const interrupted = vi.spyOn(f.media, 'applyPurge').mockImplementationOnce(() => { throw new Error('interrupted after reservation'); });
      try { expect((await a.choose()).status).toBe(500); } finally { interrupted.mockRestore(); }
      expect(f.remaining()).toHaveLength(5);
      expect((await a.choose('Keep them')).status).toBe(409);
      const later = f.add('pine');
      const requests = new MobileChatRequestStore(f.c.dir, () => Date.now() + 360_000);
      const recovered = new AppConversationService({ ...f.media.deps, store: f.media.store, requests });
      try {
        recovered.recoverStranded();
        expect(f.remaining()).toEqual([...f.ids.slice(3), later].sort());
      } finally { recovered.stop(); recovered.media.close(); }
    } finally { await f.close(); }
  });

  it('platform pictures display the source message and cannot remove a shared copy in another conversation', async () => {
    const f = forest();
    try {
      const conversationKey = 'slack:FOREST:LEAVES';
      const messageId = platformMediaMessageId(conversationKey, 'sprout');
      const attachmentId = attachmentIdFor(messageId, 0);
      const original = f.media.store.getMediaAttachments(f.key, 'oak')![0];
      f.media.store.append({ kind: 'platform-media', conversationKey, eventId: messageId, messageId,
        platformMessageId: 'sprout', machineId: 'grove', at: new Date().toISOString(), attachments: [{ ...original, attachmentId }] });
      const a = await f.open({ conversationKeys: [conversationKey], attachmentIds: [attachmentId] });
      expect(a.question.text).toContain('Message sprout');
      expect((await a.choose()).status).toBe(200);
      expect(f.media.store.mediaAttachmentIds(conversationKey)).toEqual([]);
      expect(f.remaining()).toHaveLength(5);
      expect(f.media.media.locateBlob(original.sha256)).toBeTruthy();
    } finally { await f.close(); }
  });

  it('concurrent signed choices settle once even when different phones answer', async () => {
    const f = forest();
    try {
      const a = await f.open();
      const [keep, remove] = await Promise.all([a.choose('Keep them'), tapFlow(f.c, f.c.pair(), a.id, a.fields)]);
      expect([keep.status, remove.status].sort()).toEqual([200, 409]);
      expect(f.remaining()).toHaveLength(keep.status === 200 ? 5 : 2);
    } finally { await f.close(); }
  });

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
  it('saves progress with unreadable main and gates only the program claim while preserving visibility and owner taps', async () => {
    const c = setup();
    try {
      const repo = feedbackRepo(c.dir);
      const made = c.svc.createCard({ kind: 'agent', server: true }, {
        ...CARD, links: [secondLink, feedbackLink], requester: { personKey: 'owner', isOwner: true }, requestTextHash: sha256Hex(CARD.need),
      });
      if (!made.ok) throw new Error(made.error);
      const id = made.cardId;
      const url = `/work-board/cards/${id}`;
      const record = (body: Record<string, unknown>) => request(c.app).post(url + '/records').set(bearer()).send(body);
      const proof = { kind: 'evidence', itemId: 'd1', text: 'Tabs checked.' };
      c.sessions.set('mps_other', { sessionId: 'other', audience: { kind: 'owner' } as never, placeKey: 'app:elsewhere' });
      expect((await request(c.app).get(url).set({ Authorization: 'Bearer mps_other' })).status).toBe(404);
      expect((await record(proof)).body.evidenceId).toEqual(expect.any(String));
      const unavailable = await record({ kind: 'claimed-done' });
      expect(unavailable.status).toBe(409);
      expect(unavailable.body.message).toContain('main');
      repo.publish(report(id), undefined, report(id).replace('tests/tabs.test.ts', 'Review only'));
      expect((await record({ kind: 'claimed-done' })).status).toBe(200);
      const card = c.svc.view(id)!.card;
      expect(card.needsConfirm).toBe(true);
      repo.publish(report(id), undefined, report(id).replace('shipped 9 | shipped 9', 'shipped 9 | shipped 8'));
      const tap = (body: Record<string, unknown>) => request(c.app).post(url + '/tap').set(bearer()).send({
        pin: PIN, titleHash: sha256Hex(card.title), materialHash: card.materialHash, ...body,
      });
      const stale = await record({ kind: 'claimed-done' });
      expect(stale.status).toBe(409);
      expect(stale.body.message).toMatch(/DF-8766.*Mac.*\d{4}-\d\d-\d\dT\d\d:/);
      expect((await tap({ action: 'confirm-done', claimId: card.currentClaim!.id })).status).toBe(200);
      expect((await tap({ action: 'archive', closeAs: 'done', note: 'Checked.' })).status).toBe(200);
      expect(c.svc.view(id)!.card.done).toBe(true);
    } finally { vi.unstubAllEnvs(); }
  }, 30_000);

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

  it('evidence sent before the Approve tap is kept but does not close the card; the result sent after it does', async () => {
    const c = setup(); const card = agentCard(c.svc, { outward: true, doneWhen: [{ id: 'd1', text: 'Booked', certify: 'agent-may-certify' }] });
    const record = (body: Record<string, unknown>) => request(c.app).post(`/work-board/cards/${card.id}/records`).set(bearer()).send(body);
    expect((await record({ kind: 'evidence', itemId: 'd1', text: 'venue B is free on the day' })).status).toBe(200);
    const tap = await request(c.app).post(`/work-board/cards/${card.id}/tap`).set(bearer()).send({ action: 'approve', materialHash: card.materialHash, titleHash: card.titleHash, pin: PIN });
    expect(tap.status).toBe(200);
    const claim = await record({ kind: 'claimed-done' });
    expect(claim.status).toBe(409); expect(claim.body).toMatchObject({ error: 'result-not-recorded', items: ['d1'] });
    expect(claim.body.message).toContain('older than the approval');
    expect((await record({ kind: 'evidence', itemId: 'd1', text: 'booked venue B, confirmation 4471' })).status).toBe(200);
    expect((await record({ kind: 'claimed-done' })).status).toBe(200);
    expect(c.svc.view(card.id)!.status).toBe('done');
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

describe('a card brought to the owner\'s phone', () => {
  /** The three lines name what the yes allows; the phone is offered for a card that spends only with them. */
  const PAYS = { outward: true, need: 'Hold Saturday for the party.\nAction: Pay the deposit\nAmount: USD 40.00\nTo: The example garden hall' };
  const shown = (card: ReturnType<typeof agentCard>) => ({ action: 'approve', materialHash: card.materialHash, titleHash: card.titleHash });
  const post = (c: ReturnType<typeof setup>, id: string, what: 'tap' | 'ask-phone', body: Record<string, unknown>) => request(c.app).post(`/work-board/cards/${id}/${what}`).set(bearer()).send(body);
  const withPhone = (over: Parameters<typeof setup>[0] = {}) => {
    const asked: string[] = []; const phone = { ready: true, answer: 'sent' as CardAskResult };
    return { asked, phone, c: setup({ ...over, phoneAsk: { ready: () => phone.ready, send: async (id) => { asked.push(id); return phone.answer; } } }) };
  };

  it('the refusal says that a phone can decide it only while one can, and never for a wish not to be asked again or another tap', async () => {
    let only = '';
    const { c, phone } = withPhone({ phoneOnlyCard: (id) => id === only });
    const spends = agentCard(c.svc, PAYS); const plain = agentCard(c.svc); only = agentCard(c.svc, { outward: true }).id; // no other way than the phone, so it needs no details
    expect((await post(c, spends.id, 'tap', shown(spends))).body).toMatchObject({ proof: 'pin', phone: true });
    // An everyday question: only the sign-in ran out. A card nobody let start yet is no question of its own on the phone.
    expect((await post(c, plain.id, 'tap', { ...shown(plain), pin: PIN })).status).toBe(200);
    await request(c.app).post(`/work-board/cards/${plain.id}/records`).set(bearer()).send({ kind: 'waiting-on', principal: { personKey: 'justin' }, question: { text: 'Venue A or venue B?' } });
    const answer = { action: 'answer', questionId: c.svc.view(plain.id)!.card.openQuestion!.id, answer: 'A', titleHash: plain.titleHash };
    expect((await post(c, plain.id, 'tap', answer)).body).toMatchObject({ proof: 'sign-in', phone: true });
    expect((await post(c, plain.id, 'ask-phone', answer)).body).toEqual({ asked: 'sent' });
    const idle = agentCard(c.svc);
    expect((await post(c, idle.id, 'tap', shown(idle))).body.phone).toBeUndefined();
    expect((await post(c, only, 'tap', { action: 'approve' })).body).toMatchObject({ error: 'phone-only-card', phone: true });
    for (const body of [{ ...shown(spends), stopAskingAbout: 'venues', askKindShown: 'venues' }, { action: 'archive' }, { action: 'redact' }, { action: 'answer', questionId: 'q1', answer: 'A' }]) {
      const r = await post(c, spends.id, 'tap', body);
      expect(r.status, body.action).toBe(403); expect(r.body.phone, body.action).toBeUndefined();
      expect((await post(c, spends.id, 'ask-phone', body)).status, body.action).toBe(409);
    }
    phone.ready = false;
    expect((await post(c, spends.id, 'tap', shown(spends))).body.phone).toBeUndefined();
    expect((await post(c, spends.id, 'ask-phone', shown(spends))).status).toBe(409);
    expect(c.svc.view(spends.id)!.card.taps).toEqual([]);
    // The page tells the answer it waited for by its question; giving it is no change of the card's content.
    const cardNow = async () => (await request(c.app).get('/work-board/cards/' + plain.id).set(bearer())).body.card;
    const before = await cardNow();
    expect((await post(c, plain.id, 'tap', { ...answer, pin: PIN })).status).toBe(200);
    const now = await cardNow();
    expect(now.taps.at(-1)).toMatchObject({ action: 'answer', questionId: answer.questionId });
    expect(now).toMatchObject({ question: null, materialHash: before.materialHash, questions: [{ id: answer.questionId, state: 'answered' }] });
  });

  it('asking decides nothing; the phone\'s own signed tap does, and afterwards the card cannot be asked for again', async () => {
    const { c, asked } = withPhone(); const owner = c.pair(); const card = agentCard(c.svc, PAYS);
    expect((await post(c, card.id, 'ask-phone', { ...shown(card), materialHash: 'a'.repeat(64) })).body.error).toBe('stale-card');
    expect(asked).toEqual([]);
    expect((await post(c, card.id, 'ask-phone', shown(card))).body).toEqual({ asked: 'sent' });
    expect(c.svc.view(card.id)!.card).toMatchObject({ taps: [], approvalValid: false });
    const fields = shown(card);
    const ch = await send(c.app, owner, 'POST', '/mobile/permissions/challenge', { action: 'work-card-tap', target: card.id, tapAction: 'approve', materialHash: card.materialHash, titleHash: card.titleHash });
    const presenceSig = owner.presence.sign(permissionPresenceMessage(owner.id, HOST, ch.body.challenge, tapActionLine({ cardId: card.id, ...fields } as Parameters<typeof tapActionLine>[0])));
    const r = await send(c.app, owner, 'POST', `/mobile/work-board/cards/${card.id}/tap`, { ...fields, challenge: ch.body.challenge, presenceSig });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const read = await request(c.app).get(`/work-board/cards/${card.id}`).set(bearer());
    expect(read.body.card).toMatchObject({ approved: true, taps: [{ action: 'approve', by: { proof: 'phone' } }] });
    expect((await post(c, card.id, 'ask-phone', shown(card))).body.error).toBe('phone-cannot-take-it');
    expect(asked).toEqual([card.id]);
  });

  /** What the phone sends for this tap: its own challenge, signed with the key behind Face ID or the passcode. */
  const askChallenge = (c: ReturnType<typeof setup>, phone: ReturnType<ReturnType<typeof setup>['pair']>, id: string, f: ReturnType<typeof shown>) => send(c.app, phone, 'POST', '/mobile/permissions/challenge', { action: 'work-card-tap', target: id, tapAction: 'approve', materialHash: f.materialHash, titleHash: f.titleHash });
  const phoneTap = (c: ReturnType<typeof setup>, phone: ReturnType<ReturnType<typeof setup>['pair']>, id: string, f: ReturnType<typeof shown>, challenge: string) =>
    send(c.app, phone, 'POST', `/mobile/work-board/cards/${id}/tap`, { ...f, challenge, presenceSig: phone.presence.sign(permissionPresenceMessage(phone.id, HOST, challenge, tapActionLine({ cardId: id, ...f } as Parameters<typeof tapActionLine>[0]))) });

  it('offers the native handoff only with a definite amount and refuses a changed recipient', async () => {
    const { nativeCardRequest } = await import(path.resolve(__dirname, '../../dashboard/console/work-model.js'));
    const { c, asked } = withPhone();
    const incomplete = agentCard(c.svc, { ...PAYS, need: PAYS.need.replace('USD 40.00', 'later') });
    expect((await post(c, incomplete.id, 'tap', shown(incomplete))).body.phone).toBeUndefined();
    const original = agentCard(c.svc, PAYS);
    expect((await post(c, original.id, 'tap', shown(original))).body.phone).toBe(true);
    const read = (await request(c.app).get('/work-board/cards/' + original.id).set(bearer())).body.card;
    const other = agentCard(c.svc, { ...PAYS, need: PAYS.need.replace('garden hall', 'garden shop') });
    expect(nativeCardRequest(read, read, 'approve', shown(original))).toEqual({ cardId: original.id, action: 'approve', materialHash: original.materialHash });
    expect(nativeCardRequest(read, { ...read, materialHash: other.materialHash }, 'approve', shown(original))).toBeNull();
    expect(asked).toEqual([]);
  });

  it('a card that spends or goes outside is offered to the phone only when it names action, sum and recipient, each once', async () => {
    const { c, asked } = withPhone(); const without = (l: string) => PAYS.need.split('\n').filter((x) => !x.startsWith(l)).join('\n'); const sum = (a: string) => PAYS.need.replace('USD 40.00', a);
    const offered = async (over: Record<string, unknown>) => {
      const card = agentCard(c.svc, over); const seen = (await post(c, card.id, 'tap', shown(card))).body;
      if (!seen.phone) expect((await post(c, card.id, 'ask-phone', shown(card))).status).toBe(409);
      expect(seen).toMatchObject({ error: 'person-required', proof: 'pin' }); // the PIN stays in every case
      return seen.phone === true;
    };
    for (const need of ['Pay the deposit for the example garden hall.', without('Action: '), without('Amount: '), without('To: '), `${PAYS.need}\nAmount: USD 400.00`, ...['', 'later', '40', '$40', '40 dollars', 'USD 0', 'USD 40 or more', 'none'].map(sum)]) {
      expect(await offered({ outward: true, need }), need).toBe(false);
      expect(await offered({ outward: true, act: 'spend-over-budget', need }), need).toBe(false);
    }
    expect(await offered({ outward: true, need: sum('0.65 EUR') }), '0.65 EUR').toBe(true);
    expect(await offered({ outward: true, act: 'spend-over-budget', need: PAYS.need }), 'spend-over-budget').toBe(true);
    // Nothing is paid: known only when the card also names an act, and never for one that spends.
    expect(await offered({ outward: true, act: 'private-info-out', need: sum('none') }), 'private-info-out').toBe(true);
    expect(asked).toEqual([]);
    const made = await request(c.app).post('/work-board/cards').set(bearer()).send({ ...CARD, outward: true, recommendation: 'Yes', whyYou: 'It is your money' });
    expect(made.status, JSON.stringify(made.body)).toBe(201); expect(made.body.missingForPhone).toContain('Amount: USD 40.00');
  });

  it('a sheet that was open before cannot approve spending without its details, nor a card whose recipient changed', async () => {
    const { c } = withPhone(); const phone = c.pair();
    const vague = agentCard(c.svc, { act: 'spend-over-budget', need: PAYS.need.replace('USD 40.00', 'later') });
    const no = await phoneTap(c, phone, vague.id, shown(vague), (await askChallenge(c, phone, vague.id, shown(vague))).body.challenge);
    expect(no.status).toBe(409); expect(no.body.error).toBe('details-missing'); expect(c.svc.view(vague.id)!.card.taps).toEqual([]);
    expect((await post(c, vague.id, 'tap', { ...shown(vague), pin: PIN })).status).toBe(200);
    const card = agentCard(c.svc, { ...PAYS, act: 'spend-over-budget' }); const { challenge } = (await askChallenge(c, phone, card.id, shown(card))).body;
    expect(c.svc.edit({ kind: 'agent' }, card.id, { need: PAYS.need.replace('The example garden hall', 'Another hall') })).toMatchObject({ ok: true });
    const old = await phoneTap(c, phone, card.id, shown(card), challenge);
    expect(old.status).toBe(409); expect(old.body.error).toBe('stale-card'); expect(c.svc.view(card.id)!.card).toMatchObject({ taps: [], approvalValid: false });
  });

  it('two phones with a proof each, both asked before the first yes: the second is refused and nothing is written twice', async () => {
    const { c } = withPhone(); const card = agentCard(c.svc, PAYS); const fields = shown(card);
    const phones = [c.pair(), c.pair()]; const asked = []; const answers = [];
    for (const phone of phones) asked.push((await askChallenge(c, phone, card.id, fields)).body.challenge);
    for (const [k, phone] of phones.entries()) answers.push(await phoneTap(c, phone, card.id, fields, asked[k]));
    expect(answers.map((a) => a.status), JSON.stringify(answers.map((a) => a.body))).toEqual([200, 409]);
    expect(answers[1].body.error).toBe('already-decided');
    expect((await post(c, card.id, 'tap', { ...fields, pin: PIN })).body.error).toBe('already-decided');
    expect(c.svc.view(card.id)!.card.taps).toHaveLength(1);
    // The page reads here what the yes covered; without it, it says nothing was decided for what it showed.
    expect((await request(c.app).get('/work-board/cards/' + card.id).set(bearer())).body.card.taps).toMatchObject([{ action: 'approve', materialHash: card.materialHash }]);
    // Taken back, the card waits again and takes a new yes.
    expect((await post(c, card.id, 'tap', { action: 'withdraw-approval', pin: PIN })).status).toBe(200);
    expect((await post(c, card.id, 'tap', { ...fields, pin: PIN })).status).toBe(200);
  });

  it('says in plain answers what became of the notice', async () => {
    const { c, phone } = withPhone(); const card = agentCard(c.svc, PAYS);
    for (const [answer, status, body] of [['sent', 200, { asked: 'sent' }], ['already', 200, { asked: 'already' }], ['too-often', 429, { error: 'phone-asked-too-often' }], ['no-phone', 503, { error: 'no-phone' }], ['failed', 503, { error: 'phone-not-reached' }]] as const) {
      phone.answer = answer; const r = await post(c, card.id, 'ask-phone', shown(card));
      expect(r.status, answer).toBe(status); expect(r.body, answer).toEqual(body);
    }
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
    only = agentCard(c.svc, { outward: true }).id;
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
  it('returns only the exact card for a currently readable conversation and forgets it on revocation', async () => {
    let shared = false, available = true;
    const c = setup({
      conversationAvailable: () => available,
      testCaller: () => ({ kind: 'device', personKey: 'reader', isOwner: false, mayRead: () => shared }),
    });
    const source = 'ab028fff-e93b-4bde-8ec4-07a0cec130ba';
    const made = c.svc.createCard({ kind: 'agent' }, { ...CARD, outward: true, source: { conversationKey: 'app:' + source, messageId: 'm1' } });
    if (!made.ok) throw new Error('create');
    const lookup = async (key: string) => (await request(c.app).get('/work-board').query({ forConversation: key }).set(bearer()).expect(200)).body;
    expect(await lookup(made.conversationKey)).toEqual({});
    shared = true;
    expect(await lookup(source)).toEqual({});
    expect(await lookup(made.conversationKey)).toEqual({ cardId: made.cardId, conversationKey: made.conversationKey });
    available = false;
    expect(await lookup(made.conversationKey)).toEqual({});
    available = true;
    shared = false;
    expect(await lookup(made.conversationKey)).toEqual({});
  });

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
