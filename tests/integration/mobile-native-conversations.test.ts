/**
 * HTTP pipeline for native app conversations (docs/specs/mobile-native-conversations.md,
 * increment 1): every route through the PRODUCTION auth middleware with the device
 * authenticator (allowlist + signature), MobileChatRequestStore idempotency (replay,
 * payload-conflict, outcome-unknown), the emergency stop getting through after the device spent
 * its read allowance, a dispatch failure after persist, token removal, the reply route's
 * 409 not-owner vs accepted, 404s and the recording-disabled 503.
 */
import { MessageSentinel } from '../../src/core/MessageSentinel.js';
import { describe, it, expect, afterAll, beforeAll, afterEach, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sendOutcome } from '../../dashboard/console/chats-model.js';
import express from 'express';
import request from 'supertest';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { MessagingToneGate } from '../../src/core/MessagingToneGate.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { MobilePairingService, createMobilePairingRouter, deviceAuthenticator, type MobilePairingDeps } from '../../src/server/mobilePairingRoutes.js';
import { createMobileConversationRouter } from '../../src/server/mobileConversationRoutes.js';
import { AppConversationService } from '../../src/core/AppConversationService.js';
import { ConversationRegistry } from '../../src/core/ConversationRegistry.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import type { AppDispatchInput } from '../../src/core/appInboundDispatch.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MobileChatRequestStore } from '../../src/core/MobileChatRequests.js';
import { originLeaseDependencyFixture } from '../helpers/originLeaseDependency.js';

const HOST = 'echo.example.dev';
const dirs: string[] = [];
const cleanups: Array<() => void> = [];
beforeAll(() => { ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.2.36', null); });
afterAll(() => {
  ProcessIntegrity.reset();
  for (const c of cleanups) c();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/mobile-native-conversations.test.ts' });
});

interface Opts { sentinel?: MessageSentinel; lease?: { held: boolean }; holdsLease?: () => boolean; recording?: { on: boolean }; dispatchThrows?: boolean; nativeOff?: boolean; dispatchDelayMs?: number; catchUp?: { ready: boolean }; gate?: MessagingToneGate }

interface WorkingOpts { peerUrl?: string; working?: () => Promise<{ working: { v: 1; freshForMs: number } }> }

function setup(opts: Opts & WorkingOpts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mnative-'));
  dirs.push(dir);
  const config = {
    projectName: 'echo', projectDir: dir, stateDir: dir, port: 0, authToken: 'tok-1', developmentAgent: true,
    sessions: {}, scheduler: {}, threadline: { ownerName: 'Justin' },
    // Multi-route off: these tests cover the single paired host (mobile-multi-route.md, flag off).
    mobilePairing: { ...(opts.nativeOff ? { native: { enabled: false } } : {}), multiRoute: { enabled: false } },
  };
  const lease = opts.lease ?? { held: true };
  const recording = opts.recording ?? { on: true };
  const registry = new ConversationRegistry({ stateDir: dir, machineId: () => 'm1', isRecordingEnabled: () => recording.on });
  const bindAuth = createConversationBindAuth(dir);
  const holdsLease = opts.holdsLease ?? (() => lease.held);
  const deps: MobilePairingDeps = { config: config as never, stateDir: dir, holdsLease };
  const pairing = new MobilePairingService(deps);
  // Keep the real request-store clock injectable across an expiry/restart fixture.
  pairing.useChatRequests(new MobileChatRequestStore(dir, () => Date.now()));
  pairing.nativeOn = !opts.nativeOff;
  cleanups.push(() => pairing.stop());
  const dispatched: AppDispatchInput[] = [];
  const killed: string[] = [];
  const stopEffects: number[] = [];
  const requests = pairing.chatRequests()!;
  const svc = opts.nativeOff ? null : new AppConversationService({
    stateDir: dir, machineId: () => 'm1', registry, requests, holdsLease, ownerName: () => 'Justin',
    killSession: (n) => { killed.push(n); return true; },
    onEmergencyStop: (alias) => { stopEffects.push(alias); },
    dispatch: () => async (input) => {
      if (opts.dispatchDelayMs) await new Promise((r) => setTimeout(r, opts.dispatchDelayMs));
      if (opts.dispatchThrows) throw new Error('spawn exploded');
      dispatched.push(input);
      svc!.channels.register(String(input.alias), 'sess-app');
      return 'delivered';
    },
  });
  const ctx = {
    config, startTime: new Date(), scheduler: null, meshSelfId: 'm1',
    sessionManager: { listRunningSessions: () => [], killSession: () => true },
    state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], getCoherenceJournal: () => undefined },
    conversationRegistry: registry, conversationBindAuth: bindAuth, appConversations: svc, messagingToneGate: opts.gate,
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { (req as unknown as { rawBody: Buffer }).rawBody = buf; } }));
  app.use(authMiddleware(() => 'tok-1', 'echo', undefined, deviceAuthenticator(pairing)));
  const elsewhere = opts.peerUrl ? { workingPeer: () => 'm_peer', pool: { config: config as never, resolvePeerUrls: () => [{ machineId: 'm_peer', url: opts.peerUrl!, kind: 'lan' as const }] } } : {};
  // Mounted first, so it answers the cases about the working sign instead of the router below.
  if (opts.working) app.use(createMobileConversationRouter({ working: opts.working, ...elsewhere, config: config as never, pairing, service: svc, machineId: () => 'm1', now: () => Date.now() }));
  app.use(createRoutes(ctx));
  app.use(createMobileConversationRouter({ sentinel: opts.sentinel, config: config as never, pairing, service: svc, machineId: () => 'm1', now: () => Date.now(), ...(opts.catchUp ? { catchUp: () => opts.catchUp!.ready } : {}) }));
  app.use(createMobilePairingRouter(pairing, deps, ctx));
  const dev = makeDevice();
  const c = pairing.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: dev.publicKey, host: HOST });
  if (!c.ok) throw new Error('setup');
  pairing.devices.applyConfirm(c.device.id, { ok: true });
  return { ctx, app, dir, svc: svc!, registry, bindAuth, dev, deviceId: c.device.id, dispatched, killed, stopEffects, lease, recording, pairing };
}

let tick = 0;
type Env = ReturnType<typeof setup>;
function signed(e: Env, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', p: string, body?: unknown) {
  const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
  const time = String(Date.now() + (tick++ % 1000));
  const sig = e.dev.sign(canonicalString(e.deviceId, HOST, method, p, time, raw));
  const base = method === 'GET' ? request(e.app).get(p) : method === 'POST' ? request(e.app).post(p) : method === 'PATCH' ? request(e.app).patch(p) : request(e.app).delete(p);
  const q = base.set('X-Instar-Device', e.deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
  return raw ? q.set('Content-Type', 'application/json').send(raw.toString()) : q;
}
const bearer = (e: Env, method: 'get' | 'post', p: string) => request(e.app)[method](p).set('Authorization', 'Bearer tok-1').set('X-Instar-AgentId', 'echo');
const rid = () => `${Date.now()}-${crypto.randomUUID()}`;
async function create(e: Env, title = 'Weekend plans') {
  const r = await signed(e, 'POST', '/mobile/conversations', { title, requestId: rid() });
  expect(r.status).toBe(200);
  return r.body.conversationKey as string;
}

describe('native app conversations — routes', () => {
  it('asks only the computer that holds the chat, only for a device, and still shows the history when it is silent', async () => {
    const asked: string[] = [];
    let silent = false;
    const peer = express().use((req, res) => {
      asked.push(req.originalUrl);
      if (silent) { req.socket.destroy(); return; }
      res.json({ conversationKey: decodeURIComponent(req.path.split('/')[4]), messages: [], working: { v: 1, freshForMs: 7000, extra: 'discard' } });
    }).listen(0, '127.0.0.1');
    cleanups.push(() => { peer.close(); });
    await new Promise<void>((done) => peer.once('listening', () => done()));
    const here = vi.fn(async () => ({ working: { v: 1 as const, freshForMs: 6000 } }));
    const e = setup({ working: here, peerUrl: `http://127.0.0.1:${(peer.address() as { port: number }).port}` });
    const key = await create(e);
    asked.length = 0;
    const url = `/mobile/chat/app/${key}/messages`;
    expect((await signed(e, 'GET', url)).body.working).toEqual({ v: 1, freshForMs: 7000 });
    expect(asked).toEqual([`${url}?limit=1`]);
    const token = await bearer(e, 'get', url);
    expect(token.status).toBe(200);
    expect(token.body.working).toBeUndefined();
    expect(asked).toHaveLength(1);
    silent = true;
    const quiet = await signed(e, 'GET', url);
    expect(quiet.status).toBe(200);
    expect(quiet.body.conversationKey).toBe(key);
    expect(Array.isArray(quiet.body.messages)).toBe(true);
    expect(quiet.body.working).toBeUndefined();
    expect(asked).toHaveLength(2);
    expect(here).not.toHaveBeenCalled();
  });

  it('keeps the working sign behind the same history and event permissions', async () => {
    const working = vi.fn(async () => ({ working: { v: 1 as const, freshForMs: 6000 } }));
    const e = setup({ working });
    const key = await create(e);
    const read = (part: string) => signed(e, 'GET', `/mobile/chat/app/${key}/${part}`);
    expect((await read('messages')).body.working).toEqual({ v: 1, freshForMs: 6000 });
    const first = await read('events');
    const delta = await read('events?cursor=' + encodeURIComponent(first.body.cursor));
    expect(delta.body.events).toEqual([]);
    expect(delta.body.working?.v).toBe(1);
    working.mockClear();
    vi.spyOn(e.pairing, 'mayUse').mockReturnValue(false);
    for (const part of ['messages', 'events']) {
      const denied = await read(part);
      expect(denied.status).toBe(404);
      expect(denied.body.working).toBeUndefined();
    }
    expect(working).not.toHaveBeenCalled();
  });

  it('keeps Telegram setup private on a signed non-owner device', async () => {
    const e = setup();
    e.ctx.telegram = null;
    vi.spyOn(e.pairing, 'personOfDevice').mockReturnValue({
      ok: true, role: 'msp', userId: 'helper', name: 'Helper', telegramUserId: null,
    });
    const r = await signed(e, 'POST', '/mobile/chat/1', { text: 'Hello', requestId: rid() });
    expect(r.status).toBe(503);
    expect(r.body).toEqual({ error: 'chat-unavailable', detail: 'Your message was not sent. Try again later.' });
  });

  it('keeps Telegram setup private on a signed owner device restricted to documents', async () => {
    const e = setup();
    e.ctx.telegram = null;
    const device = e.pairing.devices.get(e.deviceId)!;
    expect(e.pairing.personOfDevice(device)).toMatchObject({ ok: true, role: 'owner' });
    // Model the scope on the signed phone record to exercise the route even after admission.
    vi.spyOn(e.pairing.devices, 'get').mockReturnValue({ ...device, scope: 'documents' });
    const r = await signed(e, 'POST', '/mobile/chat/1', { text: 'Hello', requestId: rid() });
    expect(r.status).toBe(503);
    expect(r.body).toEqual({ error: 'chat-unavailable', detail: 'Your message was not sent. Try again later.' });
  });

  it('shows the missing Telegram step and can send in a new app conversation for each refusal', async () => {
    const e = setup();
    const inbound = e.ctx.mobileInbound;
    expect(inbound?.ingest).toBeTypeOf('function');
    for (const [reason, explanation] of [
      ['telegram-unavailable', 'no connection to Telegram'],
      ['inbound-unavailable', 'cannot process messages'],
      ['operator-unknown', 'which Telegram account'],
    ] as const) {
      e.ctx.telegram = reason === 'telegram-unavailable' ? null : {
        getVerifiedOwner: () => reason === 'operator-unknown' ? undefined : 42,
        getOwnerUserId: () => undefined,
      } as unknown as RouteContext['telegram'];
      e.ctx.mobileInbound = reason === 'inbound-unavailable' ? null : inbound;
      const r = await signed(e, 'POST', '/mobile/chat/1', { text: 'Please check this topic', requestId: rid() });
      expect(r.status).toBe(503);
      expect(r.body).toMatchObject({ error: 'chat-unavailable', reason });
      const view = sendOutcome(r.status, r.body);
      expect(view).toMatchObject({ final: true, state: 'refused' });
      expect(view.label.label).toContain(explanation);
      expect(view.label.label).toContain('New conversation');
      const key = await create(e, 'Help with Telegram');
      const sent = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'Please help with Telegram', requestId: rid() });
      expect(sent.body).toMatchObject({ deliveryState: 'delivered', conversationKey: key });
    }
  });

  it('creates idempotently, refuses a reused id with another payload, lists, renames and deletes', async () => {
    const e = setup();
    const id = rid();
    const a = await signed(e, 'POST', '/mobile/conversations', { title: ' Weekend  "plans" ', requestId: id });
    expect(a.status).toBe(200);
    expect(a.body.title).toBe('Weekend plans');
    const b = await signed(e, 'POST', '/mobile/conversations', { title: 'Weekend "plans"', requestId: id });
    expect(b.body).toEqual(a.body); // same conversation, not a second one
    expect((await signed(e, 'POST', '/mobile/conversations', { title: 'Other', requestId: id })).body.error).toBe('payload-conflict');
    const key = a.body.conversationKey as string;
    expect(e.svc.store.listConversations().conversations).toHaveLength(1);
    const list = await signed(e, 'GET', '/mobile/conversations');
    expect(list.body.conversations[0]).toMatchObject({ id: key, platform: 'app', title: 'Weekend plans' });
    const ren = await signed(e, 'PATCH', `/mobile/conversations/${key}`, { title: 'Trip', requestId: rid() });
    expect(ren.body).toEqual({ conversationKey: key, title: 'Trip' });
    const del = await signed(e, 'DELETE', `/mobile/conversations/${key}`, { requestId: rid() });
    expect(del.body).toEqual({ conversationKey: key, deleted: true });
    expect((await signed(e, 'GET', '/mobile/conversations')).body.conversations).toHaveLength(0);
    expect((await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'hi', requestId: rid() })).status).toBe(404);
  });

  it('says on both lists whether a "Catch me up" tap can be answered now', async () => {
    const catchUp = { ready: true };
    const e = setup({ catchUp });
    const lists = async () => [(await signed(e, 'GET', '/mobile/conversations')).body.catchUp, (await signed(e, 'GET', '/mobile/conversations?scope=pool')).body.catchUp];
    expect(await lists()).toEqual([true, true]);
    catchUp.ready = false;
    expect(await lists()).toEqual([undefined, undefined]);
  });

  it('enforces the device allowlist (strict UUID) and keeps writes device-only', async () => {
    const e = setup();
    const key = await create(e);
    expect((await signed(e, 'PATCH', '/mobile/conversations/not-a-uuid', { title: 'x', requestId: rid() })).status).toBe(403);
    expect((await signed(e, 'POST', '/mobile/chat/app/abc', { text: 'x', requestId: rid() })).status).toBe(403);
    expect((await bearer(e, 'post', '/mobile/conversations').send({ title: 'x', requestId: rid() })).body.error).toBe('operator-device-required');
    expect((await bearer(e, 'post', `/mobile/chat/app/${key}`).send({ text: 'x', requestId: rid() })).body.error).toBe('operator-device-required');
    expect((await bearer(e, 'get', '/mobile/conversations')).status).toBe(200); // the agent may read
    expect((await bearer(e, 'get', `/mobile/chat/app/${key}/messages`)).status).toBe(200);
    expect((await signed(e, 'PATCH', `/mobile/conversations/${crypto.randomUUID()}`, { title: 'x', requestId: rid() })).status).toBe(404);
  });

  it('sends: persists with the signed origin, dispatches the tagged message, replays the recorded answer', async () => {
    const e = setup();
    const key = await create(e);
    const id = rid();
    const r = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'hello from the phone', requestId: id });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, outcome: 'delivered', deliveryState: 'delivered', conversationKey: key });
    expect(e.dispatched).toHaveLength(1);
    expect(e.dispatched[0]).toMatchObject({ conversationKey: key, title: 'Weekend plans', text: 'hello from the phone', ownerName: 'Justin', originVerdict: 'unknown' });
    expect(e.dispatched[0]!.alias).toBe(e.registry.appAliasFor(key));
    const again = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'hello from the phone', requestId: id });
    expect(again.body).toMatchObject({ ok: true, eventId: r.body.eventId, deliveryState: 'delivered' });
    expect(e.dispatched).toHaveLength(1);
    expect((await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'different', requestId: id })).body.error).toBe('payload-conflict');
    const hist = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    expect(hist.body.messages).toEqual([expect.objectContaining({ role: 'operator', text: 'hello from the phone', deliveryState: 'delivered', originVerified: 'unknown' })]);
    // The stored origin carries what increment 2 needs to re-check the signature.
    const ev = e.svc.store.browseMessages(key, null, 10).messages[0]!;
    expect(ev.origin).toMatchObject({ kind: 'device-signed', deviceId: e.deviceId, host: HOST, method: 'POST', pathWithQuery: `/mobile/chat/app/${key}` });
    expect(Buffer.from(ev.origin!.bodyB64!, 'base64').toString()).toContain('hello from the phone');
    expect(ev.origin!.bodySha256).toBe(crypto.createHash('sha256').update(Buffer.from(ev.origin!.bodyB64!, 'base64')).digest('hex'));
    // The sync read is reachable through the production device authentication.
    const sync = await signed(e, 'GET', `/mobile/chat/app/${key}/events`);
    expect(sync.body.events.map((x: { kind: string }) => x.kind)).toEqual(['created', 'message', 'delivery']);
  });

  it('removes invite/desktop tokens (redacted, never stored) and only signals credential-shaped text', async () => {
    const e = setup();
    const key = await create(e);
    const token = 'tlinv1:secretpartABC.signature_XYZ';
    const r = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: `join me ${token}`, requestId: rid() });
    expect(r.body).toMatchObject({ ok: true, redacted: true, removed: ['pairing-invite'] });
    expect(e.dispatched[0]!.text).toBe('join me [pairing invite removed]');
    const onDisk = fs.readdirSync(path.join(e.dir, 'app-conversations')).filter((n) => n.endsWith('.jsonl'))
      .map((n) => fs.readFileSync(path.join(e.dir, 'app-conversations', n), 'utf8')).join('');
    expect(onDisk).not.toContain('secretpartABC');
    expect(onDisk).toContain('"redaction"');
    const cred = 'my key is sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGH';
    const c = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: cred, requestId: rid() });
    expect(c.body).toMatchObject({ ok: true, credentialShaped: true });
    expect(e.dispatched[1]!.text).toBe(cred);
  });

  it('interrupts once using only readable messages in the app conversation and delivers even when the judge is silent', async () => {
    const histories: string[][] = [];
    const sentinel = new MessageSentinel({
      judgeEmergencyStop: async (_text, _topic, _id, history) => {
        const prior = history?.().map(row => row.text) ?? [];
        histories.push(prior);
        return prior.length ? prior.at(-1) === 'Folding the sails now.' : null;
      },
    });
    const e = setup({ sentinel });
    const pause = vi.spyOn(e.svc, 'pause');
    const key = await create(e);
    const other = await create(e, 'Film notes');
    const send = (conversation: string, text: string, requestId = rid()) =>
      signed(e, 'POST', `/mobile/chat/app/${conversation}`, { text, requestId });
    await send(key, 'Folding the sails now.');
    await send(other, 'What should the sailor say?');
    await send(key, 'Withheld note');
    vi.spyOn(e.pairing, 'mayReadStored').mockImplementation((_person, _ref, row) => !('text' in row && row.text === 'Withheld note'));
    pause.mockClear();
    const id = rid();
    const words = 'Break that off right away.';
    await send(key, words, id);
    await send(key, words, id);
    await send(other, words);
    expect(histories).toEqual([[], [], ['Folding the sails now.'], ['Folding the sails now.'], ['What should the sailor say?']]);
    expect(pause.mock.calls).toEqual([[key]]);
    expect(e.dispatched).toHaveLength(5);
    expect(e.killed).toEqual([]);
    expect((await send(key, '/pause')).body.outcome).toBe('sentinel-pause');
    expect(histories).toHaveLength(5);
  });

  it('an exact emergency stop gets through after the device spent its read allowance, and runs once', async () => {
    const e = setup();
    const key = await create(e);
    await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'start', requestId: rid() });
    let limited = false;
    for (let i = 0; i < 130 && !limited; i++) limited = (await signed(e, 'GET', '/mobile/conversations')).status === 429;
    expect(limited).toBe(true);
    const id = rid();
    const [a, b] = await Promise.all([
      signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'stop everything', requestId: id }),
      signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'stop everything', requestId: id }),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses[0]).toBe(200);
    expect([200, 202]).toContain(statuses[1]);
    expect(e.killed).toEqual(['sess-app']);
    expect(e.stopEffects).toEqual([e.registry.appAliasFor(key)]); // resume queue / autonomous run / operator stop
    const again = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'stop everything', requestId: id });
    expect(again.body).toMatchObject({ outcome: 'sentinel-kill', deliveryState: 'intercepted' });
    expect(e.killed).toEqual(['sess-app']);
  });

  it('a failure after persist is outcome-unknown with the message kept; a later delivery event is read back', async () => {
    const e = setup({ dispatchThrows: true });
    const key = await create(e);
    const id = rid();
    const r = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'are you there', requestId: id });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('outcome-unknown');
    const msgs = e.svc.store.browseMessages(key, null, 10).messages;
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatchObject({ text: 'are you there', deliveryState: 'unknown' });
    expect(msgs[0]!.origin?.sig).toBeTruthy();
    expect((await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'are you there', requestId: id })).body.error).toBe('outcome-unknown');
    // A late definite delivery event (e.g. from the owner) makes the lookup stop reading unknown.
    e.svc.appendDelivery(key, msgs[0]!.messageId, 'delivered', 'late');
    const later = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'are you there', requestId: id });
    expect(later.body).toMatchObject({ ok: true, deliveryState: 'delivered' });
  });

  it('a non-owner persists then answers 503 owner-unavailable; recording off refuses create with 503', async () => {
    const e = setup({ lease: { held: false } });
    const key = await create(e);
    const r = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'hello', requestId: rid() });
    expect(r.status).toBe(503);
    expect(r.body.error).toBe('owner-unavailable');
    expect(e.svc.store.browseMessages(key, null, 10).messages).toHaveLength(1);
    expect(e.dispatched).toHaveLength(0);
    e.recording.on = false;
    const c = await signed(e, 'POST', '/mobile/conversations', { title: 'x', requestId: rid() });
    expect(c.status).toBe(503);
    expect(c.body.error).toBe('conversation-recording-disabled');
  });

  it('reply: 409 not-owner without the bind-app binding, accepted on the owner, idempotent by delivery id', async () => {
    const e = setup({ lease: { held: false } });
    const key = await create(e);
    const alias = e.registry.appAliasFor(key)!;
    const token = e.bindAuth.mint('sess-app', [alias]);
    const reply = (deliveryId?: string, text = 'Here is my answer to your question about the weekend.') => {
      const q = bearer(e, 'post', '/app/session-reply').set('X-Instar-Bind-Token', token);
      if (deliveryId) q.set('X-Instar-DeliveryId', deliveryId);
      return q.send({ conversationId: alias, text });
    };
    expect((await reply()).status).toBe(409);
    expect((await bearer(e, 'post', '/app/session-reply').send({ conversationId: alias, text: 'x' })).status).toBe(403); // no bind token
    expect((await bearer(e, 'post', '/app/session-reply').set('X-Instar-Bind-Token', token).send({ conversationId: alias, text: 'x', channelId: 'C1' })).status).toBe(400);
    e.lease.held = true; e.svc.leaseTick(); // acquiring the lease journals bind-app
    const did = crypto.randomUUID();
    const ok = await reply(did);
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ ok: true, conversationKey: key });
    expect((await reply(did)).body).toMatchObject({ ok: true, idempotent: true });
    expect((await reply(crypto.randomUUID())).body).toMatchObject({ suppressed: true }); // exact repeat
    const hist = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    expect(hist.body.messages).toEqual([expect.objectContaining({ role: 'agent', originVerified: 'none' })]);
  });

  it('asks a session in the app about corrections, and sends the message unchanged once its harm is named', async () => {
    const asked: boolean[] = [];
    const provider = { singleSubscription: true, evaluate: vi.fn(async (p: string) => {
      const asks = p.includes('=== CORRECTIONS OF EARLIER MESSAGES ==='); asked.push(asks);
      return JSON.stringify(asks ? { pass: false, rule: 'B29_CORRECTS_EARLIER', issue: 'x', suggestion: 'y' } : { pass: true, rule: '', issue: '', suggestion: '' });
    }) };
    const e = setup({ gate: new MessagingToneGate(provider as never, { advisoryMigration: false, strongCheck: { enabled: true } }) });
    const key = await create(e);
    const alias = e.registry.appAliasFor(key)!;
    e.svc.leaseTick();
    const token = e.bindAuth.mint('sess-app', [alias]);
    const text = 'Leave the mushrooms from my list out of the pan: they are the other kind.';
    const reply = (metadata = {}) => bearer(e, 'post', '/app/session-reply').set('X-Instar-Bind-Token', token).send({ conversationId: alias, text, metadata });
    const written = () => e.svc.store.browseMessages(key, null, 10).messages.map(m => m.text);
    const held = await reply();
    expect(held.status).toBe(422);
    expect(held.body).toMatchObject({ notSent: true, rule: 'B29_CORRECTS_EARLIER' });
    expect(written()).toEqual([]);
    expect((await reply({ toneAdvisoryAck: 'B29_CORRECTS_EARLIER', toneAdvisoryAckReason: 'They cook tonight.' })).status).toBe(200);
    expect(asked).toEqual([true, false]);
    expect(written()).toEqual([text]);
  });

  it('reply notification preview: the reply text for the device, its notification read token and the agent; nothing else', async () => {
    const e = setup();
    const key = await create(e);
    const alias = e.registry.appAliasFor(key)!;
    e.svc.leaseTick();
    const token = e.bindAuth.mint('sess-app', [alias]);
    const text = 'Here is the plan for Saturday: we leave at nine, stop for breakfast, and are at the lake by noon. Bring a jacket.';
    const r = await bearer(e, 'post', '/app/session-reply').set('X-Instar-Bind-Token', token).send({ conversationId: alias, text });
    expect(r.status).toBe(200);
    const path = `/mobile/chat/app/${key}/preview/${r.body.messageId as string}`;
    const dev = await signed(e, 'GET', path);
    expect(dev.status).toBe(200);
    expect(dev.body.title).toBe('Echo');
    expect(dev.body.body).toBe(`${text.slice(0, 99)}…`);
    // The notification extension has only the read token, never the signing key.
    const read = crypto.randomBytes(32).toString('hex');
    expect(e.pairing.devices.setPush(e.deviceId, { token: 'a'.repeat(64), environment: 'sandbox', notifyTokenHash: crypto.createHash('sha256').update(read).digest('hex'), revision: 1 }).ok).toBe(true);
    const viaRead = await request(e.app).get(path).set('X-Instar-Device', e.deviceId).set('X-Instar-Notify-Token', read);
    expect(viaRead.status).toBe(200);
    expect(viaRead.body.body).toBe(dev.body.body);
    expect((await request(e.app).get(path).set('X-Instar-Device', e.deviceId).set('X-Instar-Notify-Token', 'nope')).status).toBe(401);
    // The read token opens no history and no other conversation route.
    expect((await request(e.app).get(`/mobile/chat/app/${key}/messages`).set('X-Instar-Device', e.deviceId).set('X-Instar-Notify-Token', read)).status).toBe(403);
    expect((await bearer(e, 'get', path)).status).toBe(200);
    // An operator message, an unknown id, a bad key: no preview (the phone keeps "New reply").
    expect((await signed(e, 'GET', `/mobile/chat/app/${key}/preview/am-0000`)).status).toBe(404);
    expect((await bearer(e, 'get', `/mobile/chat/app/not-a-key/preview/am-1`)).status).toBe(400);
  });

  it('is 503 everywhere when native conversations are off, and the Telegram chat route is untouched', async () => {
    const e = setup({ nativeOff: true });
    expect((await signed(e, 'GET', '/mobile/conversations')).status).toBe(503);
    expect((await signed(e, 'POST', '/mobile/conversations', { title: 'x', requestId: rid() })).status).toBe(503);
    expect((await bearer(e, 'post', '/app/session-reply').send({ conversationId: -5, text: 'x' })).status).toBe(503);
    expect((await signed(e, 'POST', '/mobile/chat/1', { text: 'x', requestId: rid() })).body.error).toBe('chat-unavailable');
  });
});

describe('native app conversations — a Telegram-free agent keeps its own lease', () => {
  // A real fenced lease on a single-machine, non-development agent with no Telegram config:
  // only the app-conversations dependency (or nothing) keeps it renewed.
  async function leased(dependency: string | undefined) {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const clock = { value: Date.now() };
    const h = await originLeaseDependencyFixture({ clock, ...(dependency ? { dependency } : { enroll: false, sharedStore: true }) });
    const advance = async (ms: number) => { clock.value += ms; await vi.advanceTimersByTimeAsync(ms); };
    return { h, advance };
  }

  it('accepts an app message after the lease TTL has passed', async () => {
    const { h, advance } = await leased('app-conversations');
    try {
      const e = setup({ holdsLease: () => h.coordinator.holdsLease() });
      const key = await create(e);
      await advance(30_000); await advance(30_000); await advance(10_000); // past the 60 s TTL
      const r = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'hello without telegram', requestId: rid() });
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ ok: true, outcome: 'delivered' });
      expect(h.lc.currentEpoch()).toBe(1);
    } finally { await h.close(); vi.useRealTimers(); }
  });

  it('REPRODUCTION: on a shared store with no renewal dependency the same message gets 503 owner-unavailable', async () => {
    const { h, advance } = await leased(undefined);
    try {
      const e = setup({ holdsLease: () => h.coordinator.holdsLease() });
      const key = await create(e);
      await advance(30_000); await advance(30_000); await advance(10_000);
      const r = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'hello without telegram', requestId: rid() });
      expect(r.status).toBe(503);
      expect(r.body.error).toBe('owner-unavailable');
    } finally { await h.close(); vi.useRealTimers(); }
  });
});


describe('durable browser outbox — original stop age', () => {
  afterEach(() => vi.restoreAllMocks());
  it('a pruned old App stop cannot affect a later session, while a fresh stop still bypasses chat-off', async () => {
    const e = setup();
    const key = await create(e);
    expect((await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'begin', requestId: rid() })).status).toBe(200);
    const requestId = rid();
    const accepted = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'stop everything', requestId });
    expect(accepted.status).toBe(200);
    expect(e.killed).toEqual(['sess-app']);
    const alias = e.registry.appAliasFor(key)!;
    e.svc.channels.register(String(alias), 'sess-later');
    const later = Date.now() + 25 * 60 * 60_000;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    const old = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'stop everything', requestId });
    expect(old.status).toBe(400);
    expect(old.body.error).toBe('request-id-too-old');
    expect(e.svc.deps.requests.get(e.deviceId, requestId)).toBeNull();
    expect(e.killed).toEqual(['sess-app']);
    (e.pairing.deps.config.mobilePairing as any).chat = { enabled: false };
    const fresh = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'stop everything', requestId: rid() });
    expect(fresh.status).toBe(200);
    expect(fresh.body.outcome).toBe('sentinel-kill');
    expect(e.killed).toEqual(['sess-app', 'sess-later']);
  });
});
