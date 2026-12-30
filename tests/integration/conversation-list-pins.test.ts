/**
 * HTTP pipeline for conversation-list pins (docs/specs/conversation-list-pins.md): the production auth
 * middleware with the device authenticator, the real conversation routes and the real pin store. A
 * phone pins; its first list page carries pinnedRefs and full pinnedRows, including a conversation
 * older than the page; a repeat is idempotent; a later page carries no pin fields; an MSP phone cannot
 * pin the owner's conversation (the same 404 as a missing one) and has pins of its own; a Bearer call
 * must name `reader=` and then acts for that person; the cap answers 409; the off switch answers 503
 * and removes the fields.
 */
import { describe, it, expect, afterAll, beforeAll, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import http from 'node:http';
import request from 'supertest';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { MobilePairingService, createMobilePairingRouter, deviceAuthenticator, type MobilePairingDeps } from '../../src/server/mobilePairingRoutes.js';
import { createMobileConversationRouter } from '../../src/server/mobileConversationRoutes.js';
import { ConversationReadMarkerStore } from '../../src/core/ConversationReadMarkers.js';
import { ConversationUnreadService } from '../../src/core/ConversationUnreadService.js';
import { AppConversationService } from '../../src/core/AppConversationService.js';
import { ConversationRegistry } from '../../src/core/ConversationRegistry.js';
import { ConversationListPinStore } from '../../src/core/ConversationListPins.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';
import { installPoolRouteGet } from '../../src/server/poolPeerFetch.js';
import { PAGE_WAIT_MS } from '../../src/server/conversationPeerPages.js';

const HOST = 'echo.example.dev';
const TOPIC = 4242;
const dirs: string[] = [];
const cleanups: Array<() => void> = [];
beforeAll(() => { ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.2.36', null); });
afterAll(() => {
  ProcessIntegrity.reset();
  for (const c of cleanups) c();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/conversation-list-pins.test.ts' });
});

const USERS = [{ id: 'justin', name: 'Justin', channels: [], permissions: ['user'], telegramUserId: 555 }];

function setup(opts: { maxPerReader?: number; telegramUnavailable?: boolean; unreachableComputer?: boolean; peerUrl?: string; unread?: boolean } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'listpins-int-'));
  dirs.push(dir);
  fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify(USERS));
  const config: Record<string, unknown> = {
    projectName: 'echo', projectDir: dir, stateDir: dir, port: 0, authToken: 'tok-1', developmentAgent: true,
    sessions: {}, scheduler: {}, threadline: { ownerName: 'Ann' },
    mobilePairing: { multiRoute: { enabled: false }, native: {} },
  };
  const registry = new ConversationRegistry({ stateDir: dir, machineId: () => 'm1', isRecordingEnabled: () => true });
  const deps: MobilePairingDeps = { config: config as never, stateDir: dir, holdsLease: () => true, selfMachineId: 'm1', telegramOwnerId: () => 42 } as MobilePairingDeps;
  const pairing = new MobilePairingService(deps);
  pairing.nativeOn = true;
  cleanups.push(() => pairing.stop());
  const svc = new AppConversationService({
    stateDir: dir, machineId: () => 'm1', registry, requests: pairing.chatRequests()!, holdsLease: () => true, ownerName: () => 'Ann',
    killSession: () => true, onEmergencyStop: () => undefined,
    dispatch: () => async (input) => { svc.channels.register(String(input.alias), 'sess-app'); return 'delivered'; },
  });
  cleanups.push(() => svc.stop());
  pairing.useAppConversationStore(svc.store);
  const pins = new ConversationListPinStore({ stateDir: dir, maxPerReader: opts.maxPerReader });
  const ctx = {
    config, startTime: new Date(), scheduler: null, meshSelfId: 'm1',
    sessionManager: { listRunningSessions: () => [], killSession: () => true },
    state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], getCoherenceJournal: () => undefined },
    conversationRegistry: registry, appConversations: svc, mobilePairingService: pairing,
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { (req as unknown as { rawBody: Buffer }).rawBody = buf; } }));
  app.use(authMiddleware(() => 'tok-1', 'echo', undefined, deviceAuthenticator(pairing)));
  app.use(createRoutes(ctx));
  const unread = opts.unread ? new ConversationUnreadService({
    store: new ConversationReadMarkerStore({ stateDir: dir }), enabled: () => true, machineId: () => 'm1', app: svc.store,
    ownerIdentity: () => ({ ownerName: 'Ann', telegramOwnerId: 42, slackOwnerUserId: null }),
    personOfReaderKey: () => ({ ok: true, role: 'owner', userId: null, name: 'Ann', telegramUserId: 42 }),
    mayUse: () => true, authToken: () => 'tok-1',
  }) : null;
  if (unread) cleanups.push(() => unread.stop());
  app.use(createMobileConversationRouter({
    config: config as never, pairing, service: svc, machineId: () => 'm1', listPins: pins, unread,
    pool: {
      config: config as never,
      resolvePeerUrls: () => opts.peerUrl ? [{ machineId: 'm2', url: opts.peerUrl, kind: 'lan' as const }] : [],
      listPoolMachines: () => [{ machineId: 'm1' }, ...((opts.unreachableComputer || opts.peerUrl) ? [{ machineId: 'm2' }] : [])],
    },
    telegramTopics: () => {
      if (opts.telegramUnavailable) throw new Error('Telegram inventory unavailable');
      return [{ topicId: TOPIC, topicName: 'Ops', lastActivity: '2020-01-01T00:00:00.000Z', lastPreview: 'old topic' }];
    },
  }));
  app.use(createMobilePairingRouter(pairing, deps, ctx));
  return { app, pairing, svc, pins, config };
}
type Env = ReturnType<typeof setup>;

function phone(e: Env, person?: { userId: string; role: 'msp' }) {
  const dev = makeDevice();
  const c = e.pairing.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: dev.publicKey, host: HOST, ...(person ?? {}) });
  if (!c.ok) throw new Error('setup');
  e.pairing.devices.applyConfirm(c.device.id, { ok: true });
  return { dev, deviceId: c.device.id };
}
let tick = 0;
function signed(e: Env, p: ReturnType<typeof phone>, method: 'GET' | 'POST', url: string, body?: unknown) {
  const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
  const time = String(Date.now() + (tick++ % 1000));
  const sig = p.dev.sign(canonicalString(p.deviceId, HOST, method, url, time, raw));
  const q = (method === 'GET' ? request(e.app).get(url) : request(e.app).post(url)).set('X-Instar-Device', p.deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
  return raw ? q.set('Content-Type', 'application/json').send(raw.toString()) : q;
}
/**
 * The page as the app gets it. A stop of the computer can outlast the short wait: the read then took at least that long
 * and says "answering", and the app asks again. A quick "answering" stays the answer, so a machine that failed must be named at once.
 */
async function settledPage(e: Env, p: ReturnType<typeof phone>, url: string) {
  const from = performance.now();
  let r = await signed(e, p, 'GET', url);
  if (performance.now() - from < PAGE_WAIT_MS) return r;
  const until = Date.now() + waitDeadlineMs(4_000);
  while (Date.now() < until && r.body.pool?.waiting?.some((w: { state: string }) => w.state === 'answering')) {
    await new Promise((res) => setTimeout(res, 25));
    r = await signed(e, p, 'GET', url);
  }
  return r;
}
const bearer = (e: Env, method: 'get' | 'post', url: string) => request(e.app)[method](url).set('Authorization', 'Bearer tok-1').set('X-Instar-AgentId', 'echo');
const rid = () => `${Date.now()}-${crypto.randomUUID()}`;
async function create(e: Env, p: ReturnType<typeof phone>, title: string) {
  const r = await signed(e, p, 'POST', '/mobile/conversations', { title, requestId: rid() });
  expect(r.status).toBe(200);
  await new Promise((res) => setTimeout(res, 5)); // distinct activity times, so the list order is fixed
  return r.body.conversationKey as string;
}

describe('conversation-list pins — HTTP', () => {
  it('reports whether the signed pooled list had complete inventory coverage', async () => {
    for (const telegramUnavailable of [false, true]) {
      const e = setup({ telegramUnavailable });
      const response = await signed(e, phone(e), 'GET', '/mobile/conversations?scope=pool&limit=100');
      expect(response.status).toBe(200);
      expect(response.body.pool.failed).toEqual([]);
      expect(response.body.listCoverageComplete).toBe(!telegramUnavailable);
      expect(response.body.conversations.some((row: { id: number }) => row.id === TOPIC)).toBe(!telegramUnavailable);
    }
  });
  it('treats a registered computer with no usable endpoint as incomplete', async () => {
    const e = setup({ unreachableComputer: true });
    const response = await signed(e, phone(e), 'GET', '/mobile/conversations?scope=pool&limit=100');
    expect(response.status).toBe(200);
    expect(response.body.pool.failed).toEqual([]);
    expect(response.body.listCoverageComplete).toBe(false);
  });
  it('a phone pins; the first page carries pinnedRefs and pinnedRows, even for a conversation older than the page', async () => {
    const e = setup();
    const owner = phone(e);
    const oldest = await create(e, owner, 'Oldest');
    await create(e, owner, 'Middle');
    const newest = await create(e, owner, 'Newest');

    const pin = await signed(e, owner, 'POST', '/mobile/conversations/pins', { ref: `app:${oldest}`, pinned: true });
    expect(pin.status).toBe(200);
    expect(pin.body).toMatchObject({ ok: true, changed: true, pinned: [{ ref: `app:${oldest}`, atMs: expect.any(Number) }] });
    // Idempotent: a repeat writes nothing.
    const again = await signed(e, owner, 'POST', '/mobile/conversations/pins', { ref: `app:${oldest}`, pinned: true });
    expect(again.body).toMatchObject({ ok: true, changed: false });
    expect(e.pins.rows()).toHaveLength(1);
    // A Telegram topic too, pinned later: it leads.
    expect((await signed(e, owner, 'POST', '/mobile/conversations/pins', { ref: `telegram:${TOPIC}`, pinned: true })).status).toBe(200);

    const list = await signed(e, owner, 'GET', '/mobile/conversations?limit=1');
    expect(list.status).toBe(200);
    expect(list.body.conversations.map((r: { id: string }) => r.id)).toEqual([newest]);
    expect(list.body.pinnedRefs.map((p: { ref: string }) => p.ref)).toEqual([`telegram:${TOPIC}`, `app:${oldest}`]);
    expect(list.body.pinnedRows).toMatchObject([
      { id: TOPIC, platform: 'telegram', title: 'Ops', lastPreview: 'old topic' },
      { id: oldest, platform: 'app', title: 'Oldest' },
    ]);
    // A later page carries no pin fields.
    const next = await signed(e, owner, 'GET', `/mobile/conversations?limit=1&cursor=${encodeURIComponent(list.body.nextCursor)}`);
    expect(next.body.pinnedRefs).toBeUndefined();
    expect(next.body.pinnedRows).toBeUndefined();

    // Unpin; a deleted conversation stays in pinnedRefs but has no row.
    expect((await signed(e, owner, 'POST', '/mobile/conversations/pins', { ref: `telegram:${TOPIC}`, pinned: false })).body.pinned).toHaveLength(1);
    e.svc.applyDelete(owner.deviceId, rid(), oldest);
    const after = await signed(e, owner, 'GET', '/mobile/conversations');
    expect(after.body.pinnedRefs.map((p: { ref: string }) => p.ref)).toEqual([`app:${oldest}`]);
    expect(after.body.pinnedRows).toEqual([]);
  });

  it('a person mutes an app conversation for themselves; one of Telegram is refused with the reason', async () => {
    const e = setup();
    const owner = phone(e);
    const key = await create(e, owner, 'Quiet');
    const choose = (body: object) => signed(e, owner, 'POST', '/mobile/conversations/pins', { ref: `app:${key}`, ...body });
    expect((await choose({ muted: true })).body).toMatchObject({ ok: true, changed: true, muted: true, pinned: [] });
    expect((await choose({ pinned: true })).body).toMatchObject({ muted: true });
    const list = await signed(e, owner, 'GET', '/mobile/conversations');
    expect(list.body.mutedRefs).toEqual([`app:${key}`]);
    expect(list.body.pinnedRows.map((r: { id: string }) => r.id)).toEqual([key]);
    // It is this person's choice alone: a guest neither has it nor may mute a conversation they cannot see.
    expect((await bearer(e, 'post', '/mobile/conversations/pins?reader=msp:m1:visitor').send({ ref: `app:${key}`, muted: true })).status).toBe(404);
    expect(e.pins.mutedFor('msp:m1:visitor')).toEqual([]);
    expect((await choose({ ref: `telegram:${TOPIC}`, muted: true })).body.error).toBe('mute-app-only');
    expect((await choose({ pinned: true, muted: true })).body.error).toBe('bad-pin');
    expect((await choose({ muted: false })).body).toMatchObject({ changed: true, muted: false });
    expect((await signed(e, owner, 'GET', '/mobile/conversations')).body.mutedRefs).toEqual([]);
  });

  it('bad bodies are refused; a missing app conversation is 404', async () => {
    const e = setup();
    const owner = phone(e);
    expect((await signed(e, owner, 'POST', '/mobile/conversations/pins', { ref: 'nonsense', pinned: true })).body.error).toBe('bad-pin');
    expect((await signed(e, owner, 'POST', '/mobile/conversations/pins', { ref: `telegram:${TOPIC}`, pinned: 'yes' })).body.error).toBe('bad-pin');
    const missing = await signed(e, owner, 'POST', '/mobile/conversations/pins', { ref: `app:${crypto.randomUUID()}`, pinned: true });
    expect(missing.status).toBe(404);
    expect(missing.body.error).toBe('unknown-conversation');
  });

  it('a shared person cannot pin a conversation that is not shared with them, and their pins are their own', async () => {
    const e = setup();
    const owner = phone(e);
    const msp = phone(e, { userId: 'justin', role: 'msp' });
    const ownerKey = await create(e, owner, 'Owner only');
    const mspKey = await create(e, msp, 'Justin own');
    const refused = await signed(e, msp, 'POST', '/mobile/conversations/pins', { ref: `app:${ownerKey}`, pinned: true });
    expect(refused.status).toBe(404);
    expect(refused.body.error).toBe('unknown-conversation');
    expect((await signed(e, msp, 'POST', '/mobile/conversations/pins', { ref: `app:${mspKey}`, pinned: true })).status).toBe(200);
    const mine = await signed(e, msp, 'GET', '/mobile/conversations');
    expect(mine.body.pinnedRows.map((r: { id: string }) => r.id)).toEqual([mspKey]);
    // The owner's list is not affected by Justin's pin.
    expect((await signed(e, owner, 'GET', '/mobile/conversations')).body.pinnedRefs).toEqual([]);
    expect(e.pins.pinnedFor('msp:m1:justin')).toHaveLength(1);
  });

  it('a Bearer call must name the reader; then it acts for that person and its list carries their pins', async () => {
    const e = setup();
    const owner = phone(e);
    const key = await create(e, owner, 'Agent pins');
    const noReader = await bearer(e, 'post', '/mobile/conversations/pins').send({ ref: `app:${key}`, pinned: true });
    expect(noReader.status).toBe(400);
    expect(noReader.body.error).toBe('reader-required');
    const ok = await bearer(e, 'post', '/mobile/conversations/pins?reader=owner').send({ ref: `app:${key}`, pinned: true });
    expect(ok.status).toBe(200);
    expect((await signed(e, owner, 'GET', '/mobile/conversations')).body.pinnedRefs.map((p: { ref: string }) => p.ref)).toEqual([`app:${key}`]);
    // The agent's own list read: pin fields only for a named reader.
    expect((await bearer(e, 'get', '/mobile/conversations')).body.pinnedRefs).toBeUndefined();
    expect((await bearer(e, 'get', '/mobile/conversations?reader=owner')).body.pinnedRows.map((r: { id: string }) => r.id)).toEqual([key]);
    // A named person who may not see the conversation gets nothing for it.
    expect((await bearer(e, 'post', '/mobile/conversations/pins?reader=msp:m1:justin').send({ ref: `app:${key}`, pinned: true })).status).toBe(404);
  });

  it('the cap answers 409 pin-limit', async () => {
    const e = setup({ maxPerReader: 1 });
    const owner = phone(e);
    const a = await create(e, owner, 'A');
    const b = await create(e, owner, 'B');
    expect((await signed(e, owner, 'POST', '/mobile/conversations/pins', { ref: `app:${a}`, pinned: true })).status).toBe(200);
    const full = await signed(e, owner, 'POST', '/mobile/conversations/pins', { ref: `app:${b}`, pinned: true });
    expect(full.status).toBe(409);
    expect(full.body).toMatchObject({ error: 'pin-limit', pinned: [{ ref: `app:${a}` }] });
  });

  it('the off switch: the pin route answers 503 list-pins-off and the list carries no pin fields', async () => {
    const e = setup();
    const owner = phone(e);
    const key = await create(e, owner, 'Switch');
    expect((await signed(e, owner, 'POST', '/mobile/conversations/pins', { ref: `app:${key}`, pinned: true })).status).toBe(200);
    (e.config.mobilePairing as { native: Record<string, unknown> }).native.listPins = { enabled: false };
    const offPin = await signed(e, owner, 'POST', '/mobile/conversations/pins', { ref: `app:${key}`, pinned: false });
    expect(offPin.status).toBe(503);
    expect(offPin.body.error).toBe('list-pins-off');
    const list = await signed(e, owner, 'GET', '/mobile/conversations');
    expect(list.status).toBe(200);
    expect(list.body.pinnedRefs).toBeUndefined();
    expect(list.body.pinnedRows).toBeUndefined();
  });
});

describe('internal work is not owner conversation discovery', () => {
  it('keeps an existing empty internal chat out of local pages and old pinned refs without deleting it', async () => {
    const e=setup(),p=phone(e);
    const internal=await create(e,p,'Keep the model registry current');
    const ordinary=await create(e,p,'My requested conversation');
    e.pins.setPinned('owner','app:'+internal,true);
    e.svc.store.hiddenConversationKeys=()=>new Set([internal]);
    const result=await signed(e,p,'GET','/mobile/conversations?limit=1');
    expect(result.status).toBe(200);
    expect(result.body.ownerProjectionVersion).toBe(1);

    expect(result.body.conversations.map((r:any)=>r.id)).toEqual([ordinary]);
    expect(result.body.pinnedRefs).toEqual([]);
    expect(result.body.pinnedRows).toEqual([]);
    expect(e.svc.store.getConversation(internal)?.tombstoned).toBe(false);
    expect(e.pins.isPinned('owner','app:'+internal)).toBe(true);
  });
  it('a real person-facing transition restores discovery and the old pin without changing history', async () => {
    const e=setup(),p=phone(e),key=await create(e,p,'A card that now asks a real question');
    const hidden=new Set([key]);e.svc.store.hiddenConversationKeys=()=>hidden;e.pins.setPinned('owner','app:'+key,true);
    expect((await signed(e,p,'GET','/mobile/conversations')).body.conversations.some((r:any)=>r.id===key)).toBe(false);
    hidden.clear();
    const result=await signed(e,p,'GET','/mobile/conversations');
    expect(result.body.conversations.some((r:any)=>r.id===key)).toBe(true);
    expect(result.body.pinnedRows.map((r:any)=>r.id)).toContain(key);
  });
});

describe('Internal work from an older peer', () => {
  it('returns an explicit unavailable response when visibility evidence cannot be read', async () => {
    const e = setup(); const owner = phone(e);
    await create(e, owner, 'Existing conversation');
    e.svc.store.hiddenConversationKeys = () => { throw Error('work-card-visibility-unavailable'); };
    const result = await signed(e, owner, 'GET', '/mobile/conversations');
    expect(result.status).toBe(503);
    expect(result.body.error).toBe('work-card-visibility-unavailable');
    expect(result.body.conversations).toBeUndefined();
  });
  it('does not reintroduce a hidden row and retains a cursor when the filtered page is empty', async () => {
    let key = ''; let requestedKey = ''; let compatible = false;
    const peer = http.createServer((req, res) => {
      res.setHeader('Content-Type', 'application/json');
      if (new URL(req.url!, 'http://localhost').searchParams.has('cursor')) {
        res.end(JSON.stringify({conversations:[{platform:'app',id:requestedKey,title:'My request',lastActivity:'2020-01-01T00:00:00.000Z',lastPreview:''}],nextCursor:null})); return;
      }
      res.end(JSON.stringify({ conversations: [{ platform: 'app', id: key, title: 'Registry work', lastActivity: '2099-01-01T00:00:00.000Z', lastPreview: '' }], nextCursor: 'older-page', unreadBeyondPage: true, listCoverageComplete: true, ...(compatible ? { ownerProjectionVersion: 1 } : {}) }));
    });
    await new Promise<void>(resolve => peer.listen(0, '127.0.0.1', resolve));
    try {
      const address = peer.address();
      if (!address || typeof address === 'string') throw Error('peer address missing');
      const e = setup({ peerUrl: 'http://127.0.0.1:' + address.port, unread: true });
      const owner = phone(e);
      requestedKey = await create(e, owner, 'My genuine request');
      key = await create(e, owner, 'Internal registry work');
      e.svc.store.hiddenConversationKeys = () => new Set([key]);
      const result = await signed(e, owner, 'GET', '/mobile/conversations?scope=pool&limit=1');
      expect(result.status).toBe(200);
      expect(result.body.pool.failed).toEqual([]);
      expect(result.body.conversations).toEqual([]);
      expect(result.body.nextCursor).toBeTruthy();
      expect(result.body.ownerProjectionVersion).toBe(1);
      expect(result.body.unreadProjectionIncomplete).toBe(true);
      expect(result.body.listCoverageComplete).toBe(false);
      expect(result.body.unreadBeyondPage).toBe(false);
      compatible = true;
      const modern = await signed(e, owner, 'GET', '/mobile/conversations?scope=pool&limit=1');
      expect(modern.body.unreadBeyondPage).toBe(true);
      expect(modern.body.unreadProjectionIncomplete).toBeUndefined();
      expect(modern.body.listCoverageComplete).toBe(true);
      const next = await signed(e, owner, 'GET', '/mobile/conversations?scope=pool&limit=1&cursor='+encodeURIComponent(result.body.nextCursor));
      expect(next.status).toBe(200);
      expect(next.body.conversations.map((c:{id:string})=>c.id)).toEqual([requestedKey]);
      expect(e.svc.store.getConversation(key)).not.toBeNull();
    } finally { await new Promise<void>((resolve, reject) => peer.close(error => error ? reject(error) : resolve())); }
  });
});

describe('a silent machine does not hold up the first page', () => {
  type Row = { id: string | number; platform: 'app' | 'telegram'; title: string; lastActivity: string; hasUnread?: boolean; unreadCount?: number; readUpTo?: { atMs: number; id: string }; newestUnread?: { atMs: number; id: string } };
  const at = (n: number) => new Date(Date.UTC(2031, 0, 1, 0, n)).toISOString();
  const topic = (id: number, n: number, more: Partial<Row> = {}): Row => ({ id, platform: 'telegram', title: `Topic ${id}`, lastActivity: at(n), ...more });

  /** Another machine with rows of its own: it answers, answers late, refuses, or drops the connection. */
  async function otherMachine(rows: Row[]) {
    const m = { rows, mode: 'ok' as 'ok' | 'drop' | 'hang' | 403, delayMs: 0, asked: 0, urls: [] as string[], url: '', rowsFor: null as ((reader: string | null) => Row[]) | null, close: () => { server.closeAllConnections(); server.close(); } };
    const server = http.createServer((req, res) => {
      m.asked += 1; m.urls.push(String(req.url));
      if (m.mode === 'drop') { req.socket.destroy(); return; }
      if (m.mode === 'hang') return;
      if (m.mode === 403) { res.statusCode = 403; res.end('{}'); return; }
      const q = new URL(req.url!, 'http://localhost').searchParams;
      const limit = Number(q.get('limit')); const cursor = q.get('cursor');
      const all = [...(m.rowsFor?.(q.get('reader')) ?? m.rows)].sort((a, b) => (a.lastActivity < b.lastActivity ? 1 : -1))
        .filter((x) => !cursor || x.lastActivity < cursor.split('|')[0]!);
      const page = all.slice(0, limit); const last = page[page.length - 1];
      setTimeout(() => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ownerProjectionVersion: 1, listCoverageComplete: true, conversations: page.map((x) => ({ lastPreview: null, ...x })), nextCursor: all.length > limit && last ? `${last.lastActivity}|${last.platform}:${last.id}` : null }));
      }, m.delayMs);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    m.url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    cleanups.push(m.close);
    return m;
  }
  const LIST = '/mobile/conversations?scope=pool&limit=50';
  const ids = (body: { conversations: Array<{ id: string | number }> }) => body.conversations.map((c) => c.id);

  it('keeps its rows and pins from its last page, and says which machine is not fresh', async () => {
    const other = await otherMachine([topic(900, 5)]);
    const e = setup({ peerUrl: other.url });
    const owner = phone(e);
    const mine = await create(e, owner, 'Mine');
    expect((await signed(e, owner, 'POST', '/mobile/conversations/pins', { ref: 'telegram:900', pinned: true })).status).toBe(200);
    const fresh = await signed(e, owner, 'GET', `${LIST}&waiting=1`);
    expect(fresh.body).toMatchObject({ listCoverageComplete: true, pool: { failed: [] } });
    expect(Object.keys(fresh.body.pool)).toEqual(['failed']); // every machine fresh: no new field
    const freshIds = ids(fresh.body);
    expect(freshIds).toEqual(expect.arrayContaining([900, mine]));

    // It does not answer: its rows stand in, and only an app that asks for it is told that they are older.
    other.mode = 'hang';
    const late = await signed(e, owner, 'GET', `${LIST}&waiting=1`);
    expect(ids(late.body)).toEqual(freshIds);
    expect(late.body.pinnedRows).toEqual(fresh.body.pinnedRows);
    expect(late.body.pinnedRows.map((r: { id: number }) => r.id)).toEqual([900]);
    expect(late.body).toMatchObject({ listCoverageComplete: false, pool: { failed: [], waiting: [{ machineId: 'm2', state: 'answering', rowsAt: expect.stringMatching(/^\d{4}-/) }], readAgainMs: expect.any(Number) } });
    const asked = other.asked;
    const plain = await Promise.all(Array.from({ length: 20 }, () => signed(e, owner, 'GET', LIST)));
    for (const r of plain) {
      expect(ids(r.body)).toEqual(freshIds);
      expect(r.body.pool).toEqual({ failed: [] });
      expect(r.body.listCoverageComplete).toBe(false);
    }
    expect(other.asked).toBe(asked); // twenty reads, no second request beside the running one

    // A machine that fails is named, also while its rows are shown.
    const down = await otherMachine([topic(901, 6)]);
    const e2 = setup({ peerUrl: down.url });
    const owner2 = phone(e2);
    await signed(e2, owner2, 'GET', LIST);
    down.mode = 'drop';
    const failed = await settledPage(e2, owner2, `${LIST}&waiting=1`);
    expect(ids(failed.body)).toContain(901);
    expect(failed.body.pool).toEqual({ failed: [{ machineId: 'm2', reason: 'unreachable' }], waiting: [{ machineId: 'm2', state: 'failed', rowsAt: expect.any(String) }] });
  });

  it('keeps its rows when its signed answer is broken, and drops them when it refuses', async () => {
    const other = await otherMachine([topic(900, 5)]);
    const e = setup({ peerUrl: other.url });
    const owner = phone(e);
    const page = { ownerProjectionVersion: 1, listCoverageComplete: true, conversations: [{ lastPreview: null, ...topic(900, 5) }], nextCursor: null };
    let result: unknown = { ok: true, status: 200, body: JSON.stringify(page) };
    installPoolRouteGet(async () => ({ ok: true, status: 200, result }));
    try {
      expect(ids((await signed(e, owner, 'GET', LIST)).body)).toContain(900);
      for (const broken of [null, { ok: false, reason: 'local-read-failed' }]) {
        result = broken;
        const { body } = await settledPage(e, owner, `${LIST}&waiting=1`);
        expect(ids(body)).toContain(900);
        expect(body.pool).toMatchObject({ failed: [{ machineId: 'm2', reason: 'signed-read-failed' }], waiting: [{ machineId: 'm2', state: 'failed', rowsAt: expect.any(String) }] });
        result = { ok: true, status: 200, body: JSON.stringify(page) };
        await vi.waitFor(async () => { expect((await signed(e, owner, 'GET', LIST)).body.pool.failed).toEqual([]); }, { timeout: 4_000, interval: 25 });
      }
      result = { ok: false, reason: 'claim-unauthorized' };
      const refused = (await settledPage(e, owner, `${LIST}&waiting=1`)).body;
      expect(ids(refused)).not.toContain(900);
      expect(refused.pool.waiting).toEqual([{ machineId: 'm2', state: 'failed', rowsAt: null }]);
    } finally { installPoolRouteGet(null); }
  }, 15_000);

  it('an answer that comes after the read was served is in the next one', async () => {
    const other = await otherMachine([topic(900, 5)]);
    const e = setup({ peerUrl: other.url });
    const owner = phone(e);
    await signed(e, owner, 'GET', LIST);
    other.rows = [topic(900, 5), topic(902, 9)]; other.delayMs = 900;
    expect(ids((await signed(e, owner, 'GET', LIST)).body)).not.toContain(902);
    await vi.waitFor(async () => { expect(ids((await signed(e, owner, 'GET', LIST)).body)).toContain(902); }, { timeout: 8_000, interval: 25 });
  }, 15_000);

  it('a machine that is back after two silences is missing in one read only, with its pins', async () => {
    const other = await otherMachine([topic(900, 5)]);
    const e = setup({ peerUrl: other.url });
    const owner = phone(e);
    await signed(e, owner, 'POST', '/mobile/conversations/pins', { ref: 'telegram:900', pinned: true });
    other.mode = 'drop';
    for (let i = 0; i < 2; i++) expect((await signed(e, owner, 'GET', LIST)).body.pool.failed).toEqual([{ machineId: 'm2', reason: 'unreachable' }]);
    other.mode = 'ok'; other.delayMs = 650;
    const asking: Array<{ conversations: Array<{ id: string | number }>; pool: unknown }> = [];
    await vi.waitFor(async () => { const r = await signed(e, owner, 'GET', LIST); expect(other.asked).toBe(3); asking.push(r.body); }, { timeout: 8_000, interval: 25 });
    expect(ids(asking[0]!)).not.toContain(900);
    expect(asking[0]!.pool).toEqual({ failed: [{ machineId: 'm2', reason: 'unreachable' }] }); // missing rows always have a name
    const next = (await signed(e, owner, 'GET', LIST)).body;
    expect(ids(next)).toContain(900);
    expect(next.pinnedRows.map((r: { id: number }) => r.id)).toEqual([900]);
    expect(next.pool.failed).toEqual([]);
  }, 15_000);

  it('checks remembered rows as of now: read, renamed here, deleted, hidden or no longer allowed', async () => {
    const other = await otherMachine([]);
    const e = setup({ peerUrl: other.url, unread: true });
    const owner = phone(e);
    const renamed = await create(e, owner, 'Title of now');
    const deleted = await create(e, owner, 'To delete');
    const onlyThere = crypto.randomUUID();
    const app = (id: string, n: number): Row => ({ id, platform: 'app', title: 'Older title', lastActivity: at(n) });
    const unread = { hasUnread: true, unreadCount: 2, readUpTo: { atMs: 1, id: 'out:1' } };
    other.rows = [app(renamed, 1), app(deleted, 2), app(onlyThere, 3), topic(900, 5, unread), topic(901, 6, unread), topic(902, 7)];
    const fresh = (await signed(e, owner, 'GET', LIST)).body;
    expect(ids(fresh)).toEqual(expect.arrayContaining([renamed, deleted, onlyThere, 900, 901, 902]));
    expect(fresh.unreadTotal).toBe(4);

    other.mode = 'drop';
    e.svc.applyDelete(owner.deviceId, rid(), deleted);
    // Read on this phone while the machine that holds the topic cannot be told.
    const mark = await signed(e, owner, 'POST', '/mobile/conversations/read', { marks: [{ ref: 'telegram:900', id: 'out:9', atMs: Date.now(), machine: 'm2' }] });
    expect(mark.body.results[0]).toMatchObject({ ok: false, error: 'pending' });
    other.rows = [];
    const later = (await signed(e, owner, 'GET', LIST)).body;
    expect(ids(later)).not.toContain(deleted);
    expect(ids(later)).toEqual(expect.arrayContaining([renamed, onlyThere, 900, 901, 902]));
    expect(later.conversations.find((c: Row) => c.id === renamed).title).toBe('Title of now');

    const may = e.pairing.mayUse.bind(e.pairing);
    vi.spyOn(e.pairing, 'mayUse').mockImplementation((person, ref, op) => ref !== 'telegram:902' && may(person, ref, op));
    e.svc.store.hiddenConversationKeys = () => new Set([onlyThere]);
    const after = ids((await signed(e, owner, 'GET', LIST)).body);
    expect(after).not.toContain(902);
    expect(after).not.toContain(onlyThere);
    expect(after).toContain(901);
  });

  it('takes a remembered unread count off once the topic was read here', async () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    const unread = { hasUnread: true, unreadCount: 2, readUpTo: { atMs: 1, id: 'out:1' } };
    const other = await otherMachine([topic(900, 5, { ...unread, lastActivity: past }), topic(901, 6, unread)]);
    const e = setup({ peerUrl: other.url, unread: true });
    const owner = phone(e);
    expect((await signed(e, owner, 'GET', LIST)).body.unreadTotal).toBe(4);
    other.mode = 'drop';
    await signed(e, owner, 'POST', '/mobile/conversations/read', { marks: [{ ref: 'telegram:900', id: 'out:9', atMs: Date.now(), machine: 'm2' }] });
    const list = (await signed(e, owner, 'GET', LIST)).body;
    expect(list.conversations.find((c: Row) => c.id === 900)).toMatchObject({ hasUnread: false, unreadCount: 0 });
    expect(list.conversations.find((c: Row) => c.id === 901)).toMatchObject({ hasUnread: true, unreadCount: 2 });
    expect(list.unreadTotal).toBe(2);
  });

  it('a remembered row stays unread while its newest message lies behind the last one read, also at the same time', async () => {
    const atMs = Date.now() - 60_000;
    const row = (id: number, later = 0) => topic(id, 5, { lastActivity: new Date(atMs + later).toISOString(), hasUnread: true, unreadCount: 2, readUpTo: { atMs: 1, id: 'out:1' }, newestUnread: { atMs, id: 'out:42' } });
    const other = await otherMachine([row(900), row(901), row(902), row(903, 30_000)]);
    const e = setup({ peerUrl: other.url, unread: true });
    const owner = phone(e);
    const read = async () => (await signed(e, owner, 'GET', LIST)).body.conversations.filter((c: Row) => c.id !== TOPIC).map((c: Row) => [c.id, c.hasUnread, c.newestUnread]).sort();
    expect(await read()).toEqual([900, 901, 902, 903].map((id) => [id, true, { atMs, id: 'out:42' }]));
    const unnamed = (await bearer(e, 'get', LIST)).body.conversations.find((c: Row) => c.id === 900);
    expect([unnamed.hasUnread, unnamed.newestUnread]).toEqual([undefined, undefined]); // no reader, no unread fields
    other.mode = 'drop';
    await signed(e, owner, 'POST', '/mobile/conversations/read', { marks: [[900, 41], [901, 42], [902, 43], [903, 42]].map(([id, m]) => ({ ref: `telegram:${id}`, id: `out:${m}`, atMs, machine: 'm2' })) });
    expect(await read()).toEqual([[900, true, { atMs, id: 'out:42' }], [901, false, undefined], [902, false, undefined],
      [903, true, undefined]]); // the message it names is read, but something newer happened there
  });

  it('a refusal drops the last page at once', async () => {
    const other = await otherMachine([topic(900, 5)]);
    const e = setup({ peerUrl: other.url });
    const owner = phone(e);
    expect(ids((await signed(e, owner, 'GET', LIST)).body)).toContain(900);
    other.mode = 403;
    const refused = (await signed(e, owner, 'GET', LIST)).body;
    expect(ids(refused)).not.toContain(900);
    expect(refused.pool.failed).toEqual([{ machineId: 'm2', reason: 'http-403' }]);
    other.mode = 'drop';
    expect(ids((await signed(e, owner, 'GET', LIST)).body)).not.toContain(900);
  });

  it('two people never share a remembered page', async () => {
    const other = await otherMachine([]);
    other.rowsFor = (reader) => [topic(900, 5, { title: `for ${reader}` })];
    const e = setup({ peerUrl: other.url, unread: true });
    const owner = phone(e);
    const msp = phone(e, { userId: 'justin', role: 'msp' });
    const title = async (p: ReturnType<typeof phone>) => (await signed(e, p, 'GET', LIST)).body.conversations.find((c: Row) => c.id === 900)?.title;
    const first = [await title(owner), await title(msp)];
    expect(first[0]).toBe('for owner');
    expect(first[1]).toMatch(/^for msp:/);
    other.mode = 'drop';
    expect([await title(owner), await title(msp)]).toEqual(first);
  });

  it('scrolling past a remembered first page loses and doubles no row', async () => {
    const other = await otherMachine([1, 2, 3, 4, 5].map((n) => topic(900 + n, n)));
    const e = setup({ peerUrl: other.url });
    const owner = phone(e);
    await signed(e, owner, 'GET', '/mobile/conversations?scope=pool&limit=2');
    other.delayMs = 800; // late for the first page, in time for the next ones
    const seen: Array<string | number> = [];
    let cursor: string | null = null;
    do {
      const r = (await signed(e, owner, 'GET', `/mobile/conversations?scope=pool&limit=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)).body;
      seen.push(...ids(r));
      cursor = r.nextCursor;
    } while (cursor);
    expect(seen).toEqual([905, 904, 903, 902, 901, TOPIC]);
  }, 15_000);

  /** Every page of one read, as an app scrolls through it; `between` runs after the first page. */
  async function scroll(e: ReturnType<typeof setup>, who: ReturnType<typeof phone>, limit: number, between?: () => unknown) {
    const seen: Array<string | number> = []; const pages: Array<{ listCoverageComplete: boolean; pool: { failed: Array<{ machineId: string }> } }> = [];
    let cursor: string | null = null;
    do {
      const r: { listCoverageComplete: boolean; pool: { failed: Array<{ machineId: string }> }; conversations: Array<{ id: string | number }>; nextCursor: string | null } = (await signed(e, who, 'GET', `/mobile/conversations?scope=pool&limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)).body;
      if (pages.length === 0) await between?.();
      seen.push(...ids(r)); pages.push(r); cursor = r.nextCursor;
    } while (cursor && pages.length < 20);
    return { seen, pages };
  }
  const five = () => [1, 2, 3, 4, 5].map((n) => topic(900 + n, n));

  it('a later page keeps the last known rows of a machine that gives no answer, and stays incomplete', async () => {
    const other = await otherMachine(five());
    const e = setup({ peerUrl: other.url }); const owner = phone(e);
    const whole = (await scroll(e, owner, 2)).seen;
    expect(whole).toEqual([905, 904, 903, 902, 901, TOPIC]);
    // Silent in the middle of a read, and silent through a whole read: no row is missing and none comes twice.
    const middle = await scroll(e, owner, 2, () => { other.mode = 'drop'; });
    expect(middle.seen).toEqual(whole);
    for (const p of middle.pages.slice(1)) {
      expect(p.listCoverageComplete).toBe(false);
      expect(p.pool.failed.map((f) => f.machineId)).toEqual(['m2']);
    }
    expect((await scroll(e, owner, 2)).seen).toEqual(whole);
  }, 15_000);

  it('a long read asks every machine, and shows the last known rows of a silent one as older', async () => {
    const other = await otherMachine([topic(900, 5)]);
    const e = setup({ peerUrl: other.url });
    const owner = phone(e);
    const long = `${LIST.replace('50', '500')}&waiting=1`;
    expect(ids((await signed(e, owner, 'GET', long)).body)).toContain(900);
    other.mode = 'drop';
    const r = (await settledPage(e, owner, long)).body;
    expect(ids(r)).toContain(900);
    expect(r.listCoverageComplete).toBe(false);
    expect(r.pool).toEqual({ failed: [{ machineId: 'm2', reason: 'unreachable' }], waiting: [{ machineId: 'm2', state: 'failed', rowsAt: expect.stringMatching(/^\d{4}-/) }] });
    // A refusal is an answer: the rows go, and a later silence does not bring them back.
    other.mode = 403;
    expect(ids((await signed(e, owner, 'GET', long)).body)).not.toContain(900);
    other.mode = 'drop';
    expect(ids((await signed(e, owner, 'GET', long)).body)).not.toContain(900);
  });

  it('a chat that moved up, or is gone, since an older page stands in one place at most', async () => {
    const other = await otherMachine(five());
    const e = setup({ peerUrl: other.url }); const owner = phone(e);
    await scroll(e, owner, 2);
    other.rows = [topic(901, 9), ...five().filter((r) => r.id !== 901 && r.id !== 902)];
    await signed(e, owner, 'GET', LIST.replace('50', '500')); // the newest rows, while the short first page is remembered from before
    other.mode = 'drop';
    expect((await scroll(e, owner, 2)).seen).toEqual([901, 905, 904, 903, TOPIC]);
  }, 15_000);

  it('a chat this machine also holds, with an older date, comes once when the other machine falls silent while scrolling', async () => {
    for (const afterwards of ['ok', 'drop'] as const) {
      const other = await otherMachine([topic(905, 9), topic(904, 8), topic(903, 7), topic(TOPIC, 6), topic(902, 2)]);
      const e = setup({ peerUrl: other.url }); const owner = phone(e);
      // Read once in full: rows that the other machine never gave cannot be known.
      const whole = [905, 904, 903, TOPIC, 902];
      expect((await scroll(e, owner, 2)).seen).toEqual(whole);
      expect((await scroll(e, owner, 2, () => { other.mode = 'drop'; })).seen).toEqual(whole);
      // Its message comes while a list is read that began without it. That list has the chat at the older date, also
      // when another list of the same person, which has it at the top, ended at the same chat meanwhile.
      const late = await scroll(e, owner, 2, async () => {
        other.mode = 'ok'; other.rows = [topic(TOPIC, 10), ...other.rows.filter((r) => r.id !== TOPIC)];
        await signed(e, owner, 'GET', LIST.replace('50', '500'));
        expect(ids((await signed(e, owner, 'GET', LIST.replace('50', '3'))).body)).toEqual([TOPIC, 905, 904]);
        other.mode = afterwards;
      });
      expect(late.seen).toEqual([905, 904, 903, 902, TOPIC]);
      expect((await scroll(e, owner, 2)).seen).toEqual([TOPIC, 905, 904, 903, 902]);
    }
  }, 15_000);

  it('a chat that was hidden from the reader on one page is still listed on a later one', async () => {
    const key = crypto.randomUUID();
    const chat = (n: number): Row => ({ ...topic(0, n), id: key, platform: 'app' });
    const other = await otherMachine([chat(9), topic(905, 8), topic(904, 7), topic(903, 6)]);
    const e = setup({ peerUrl: other.url }); const owner = phone(e);
    const hidden = vi.spyOn(e.svc.store, 'isHiddenConversation').mockImplementation((id) => id === key);
    const { seen } = await scroll(e, owner, 2, () => { hidden.mockRestore(); other.rows = [...other.rows.slice(1), chat(5)]; });
    expect(seen).toEqual([905, 904, 903, key, TOPIC]);
  });

  it('a refusal on one kind of read voids what the other kind remembers, both ways', async () => {
    const other = await otherMachine([topic(900, 5)]);
    const e = setup({ peerUrl: other.url }); const owner = phone(e);
    const long = LIST.replace('50', '500');
    const has = async (url: string) => ids((await signed(e, owner, 'GET', url)).body).includes(900);
    for (const [refusedOn, thenOn] of [[long, LIST], [LIST, long]] as const) {
      other.mode = 'ok';
      // After two silences the short read rests for two seconds before it asks the machine again.
      await vi.waitFor(async () => expect(await has(LIST)).toBe(true), { timeout: 10_000 });
      expect(await has(long)).toBe(true);
      other.mode = 'drop';
      expect([await has(LIST), await has(long)]).toEqual([true, true]); // both stand in before the refusal
      other.mode = 403;
      // A machine that was silent just now is asked behind the answer, so the refusal may count one read later.
      await vi.waitFor(async () => expect(await has(refusedOn)).toBe(false), { timeout: 10_000 });
      other.mode = 'drop';
      expect([await has(thenOn), await has(refusedOn)]).toEqual([false, false]);
    }
  }, 15_000);

  it('a first page of another length keeps the newest chats of a silent machine', async () => {
    const other = await otherMachine(five());
    const e = setup({ peerUrl: other.url }); const owner = phone(e);
    await signed(e, owner, 'GET', LIST.replace('50', '500'));
    other.mode = 'drop';
    const first = (await settledPage(e, owner, `${LIST.replace('50', '2')}&waiting=1`)).body;
    expect(ids(first)).toEqual([905, 904]);
    expect(first.pool).toEqual({ failed: [{ machineId: 'm2', reason: 'unreachable' }], waiting: [{ machineId: 'm2', state: 'failed', rowsAt: expect.stringMatching(/^\d{4}-/) }] });
    expect((await scroll(e, owner, 2)).seen).toEqual([905, 904, 903, 902, 901, TOPIC]);
  }, 15_000);

  it.each([[true, 500], [true, 2], [false, 500], [false, 2]])('two people never share the known rows of a page (unread counts on: %s, %s rows)', async (unread, limit) => {
    const other = await otherMachine(five());
    const e = setup({ peerUrl: other.url, unread });
    const owner = phone(e); const msp = phone(e, { userId: 'justin', role: 'msp' });
    const peerRows = (body: { conversations: Array<{ id: string | number }> }) => ids(body).filter((id) => id !== TOPIC);
    const of = async (p: ReturnType<typeof phone>, n = limit) => peerRows((await signed(e, p, 'GET', LIST.replace('50', String(n)))).body);
    const token = async (reader = '', n = limit) => peerRows((await bearer(e, 'get', `${LIST.replace('50', String(n))}${reader}`)).body);
    const own = await of(owner);
    expect(own).toEqual([905, 904, 903, 902, 901].slice(0, limit));
    other.mode = 'drop';
    // Nothing was ever read for the second person, for a service that names nobody, or for somebody unknown.
    expect(await of(msp)).toEqual([]);
    expect(await token()).toEqual([]);
    expect(await token('&reader=msp:m1:nobody')).toEqual([]);
    expect(await of(owner)).toEqual(own);
    // Each has rows of their own after a read of their own; somebody who cannot be told never has.
    other.mode = 'ok';
    const live = [await of(msp, 500), await token('', 500)];
    await token('&reader=msp:m1:nobody', 500);
    other.mode = 'drop';
    expect([await of(msp), await token()]).toEqual(live.map((r) => r.slice(0, limit)));
    expect(await token('&reader=msp:m1:nobody')).toEqual([]);
  }, 15_000);

  it('a chat that is gone in a longer read does not come back on the first page', async () => {
    const other = await otherMachine([topic(900, 5)]);
    const e = setup({ peerUrl: other.url }); const owner = phone(e);
    expect(ids((await signed(e, owner, 'GET', LIST)).body)).toContain(900);
    other.rows = [];
    await signed(e, owner, 'GET', LIST.replace('50', '500'));
    other.mode = 'drop';
    const r = (await signed(e, owner, 'GET', LIST)).body;
    expect(ids(r)).not.toContain(900);
    expect(r.pool.failed).toEqual([{ machineId: 'm2', reason: 'unreachable' }]);
  });
});
