/**
 * Signed records over the real HTTP pipeline (docs/specs/mobile-native-conversations.md §4.6,
 * §4.9, increment 2): a phone paired through the device confirm route (ledger row first), a
 * native message whose history and sync reads return `originVerified: "verified"` and whose
 * session tag carries "📱 signed"; a tampered stored text that reads "failed"; a redacted message
 * that reads "redacted" with no copy of the removed token anywhere on disk; a Telegram send from
 * the app whose Telegram history row, read by the device, joins to the store and reads "verified"
 * (and is still returned from the store after the Telegram row rotates away); and a revocation
 * written ledger-first that leaves earlier messages verified.
 */
import { describe, it, expect, afterAll, beforeAll, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { MobilePairingService, createMobilePairingRouter, deviceAuthenticator, type MobilePairingDeps } from '../../src/server/mobilePairingRoutes.js';
import { createMobileConversationRouter } from '../../src/server/mobileConversationRoutes.js';
import { AppConversationService } from '../../src/core/AppConversationService.js';
import { ConversationRegistry } from '../../src/core/ConversationRegistry.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import type { AppDispatchInput } from '../../src/core/appInboundDispatch.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { identityKeyLookup, loadMachineSigner } from '../../src/core/AppRecordSignatures.js';
import { MobileDeviceKeyLedger } from '../../src/core/MobileDeviceKeyLedger.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const HOST = 'echo.example.dev';
const TOPIC = 77;
const dirs: string[] = [];
const cleanups: Array<() => void> = [];
beforeAll(() => { ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.2.36', null); });
afterAll(() => {
  ProcessIntegrity.reset();
  for (const c of cleanups) c();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/mobile-native-signed-records.test.ts' });
});

async function setup(over: { quotedReplies?: (parts: boolean) => boolean } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'msigned-'));
  dirs.push(dir);
  await new MachineIdentityManager(dir).generateIdentity({ name: 'test machine' });
  const config = { projectName: 'echo', projectDir: dir, stateDir: dir, port: 0, authToken: 'tok-1', developmentAgent: true, mobilePairing: { multiRoute: { enabled: false } }, sessions: {}, scheduler: {}, threadline: { ownerName: 'Justin' } };
  const registry = new ConversationRegistry({ stateDir: dir, machineId: () => 'm1', isRecordingEnabled: () => true });
  const deps: MobilePairingDeps = { config: config as never, stateDir: dir, holdsLease: () => true };
  const pairing = new MobilePairingService(deps);
  pairing.nativeOn = true;
  cleanups.push(() => pairing.stop());
  const signer = loadMachineSigner(dir)!;
  const keyLookup = identityKeyLookup(dir);
  const keyLedger = new MobileDeviceKeyLedger({ stateDir: dir, signer, keyLookup });
  pairing.keyLedger = keyLedger;
  const dispatched: AppDispatchInput[] = [];
  const svc: AppConversationService = new AppConversationService({
    stateDir: dir, machineId: () => 'm1', registry, requests: pairing.chatRequests()!, holdsLease: () => true, ownerName: () => 'Justin',
    signer, keyLookup, keyLedger,
    dispatch: () => async (input) => { dispatched.push(input); svc.channels.register(String(input.alias), 'sess-app'); return 'delivered'; },
  });
  // Telegram stand-in: topic history rows the inbound core writes, read back by the history route.
  const tgRows: Array<Record<string, unknown>> = [];
  const mirror: { before?: () => void | Promise<void> } = {};
  const queued = new Set<string>(); // texts the conversation keeps for later
  const ingestRefusals: number[] = []; // push a status to make the next inbound-core call an early refusal
  const telegram = {
    getOwnerUserId: () => 4242,
    getAllTopicMappings: () => [{ topicId: TOPIC, topicName: 'Lifeline' }],
    getTopicHistory: (id: number, limit: number) => tgRows.filter((r) => r.topicId === id).slice(-limit),
    sendToTopic: async () => { await mirror.before?.(); },
  };
  const ctx = {
    config, startTime: new Date(), scheduler: null, meshSelfId: 'm1',
    sessionManager: { listRunningSessions: () => [], killSession: () => true },
    state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], getCoherenceJournal: () => undefined },
    conversationRegistry: registry, conversationBindAuth: createConversationBindAuth(dir), appConversations: svc, telegram,
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { (req as unknown as { rawBody: Buffer }).rawBody = buf; } }));
  app.use(authMiddleware(() => 'tok-1', 'echo', undefined, deviceAuthenticator(pairing)));
  app.use(createRoutes(ctx));
  app.use(createMobileConversationRouter({ config: config as never, pairing, service: svc, machineId: () => 'm1', credentialNotice: (i) => ctx.appCredentialNotice?.(i), ...over }));
  app.use(createMobilePairingRouter(pairing, deps, ctx));
  // The inbound core stand-in (installed after createRoutes, which installs the real one): it
  // writes the Telegram history row with the eventId the route hands it, as logInboundMessage does.
  ctx.mobileInbound = {
    ingest: async (req: { body: Record<string, unknown> }, res: { status(c: number): { json(b: unknown): unknown } }, trust: { deviceId: string; eventId: string }) => {
      const refuse = ingestRefusals.shift();
      if (refuse) { res.status(refuse).json({ ok: false, reason: 'server-boot-incomplete' }); return; }
      tgRows.push({ messageId: req.body.messageId, topicId: req.body.topicId, text: req.body.text, fromUser: true, timestamp: req.body.timestamp, sessionName: null, via: 'mobile-device', deviceId: trust.deviceId, eventId: trust.eventId });
      res.status(200).json({ ok: true, ...(queued.has(String(req.body.text)) ? { outcome: 'queued' } : {}) });
    },
  };

  // Pair through the device confirm route, so the activation is written ledger-first.
  const dev = makeDevice();
  const c = pairing.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: dev.publicKey, host: HOST });
  if (!c.ok) throw new Error('setup');
  const code = pairing.confirm.issue(c.device.id, Date.now() + 60_000);
  const e = { app, dir, svc, dev, deviceId: c.device.id, dispatched, tgRows, queued, mirror, ingestRefusals, pairing, keyLedger };
  const confirmed = await signed(e, 'POST', '/mobile/device/confirm', { code });
  expect(confirmed.body.status).toBe('active');
  return e;
}

type Env = Awaited<ReturnType<typeof setup>>;
let tick = 0;
function signed(e: Pick<Env, 'app' | 'dev' | 'deviceId'>, method: 'GET' | 'POST', p: string, body?: unknown) {
  const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
  const time = String(Date.now() + (tick++ % 1000));
  const sig = e.dev.sign(canonicalString(e.deviceId, HOST, method, p, time, raw));
  const base = method === 'GET' ? request(e.app).get(p) : request(e.app).post(p);
  const q = base.set('X-Instar-Device', e.deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
  return raw ? q.set('Content-Type', 'application/json').send(raw.toString()) : q;
}
const rid = () => `${Date.now()}-${crypto.randomUUID()}`;

function allFiles(dir: string): string[] {
  const out: string[] = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...allFiles(p)); else out.push(p);
  }
  return out;
}

describe('signed records — native conversations', () => {
  it('the activation was written ledger-first, with the approval method and time the registry records', async () => {
    const e = await setup();
    const rows = e.keyLedger.rows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ type: 'activation', deviceId: e.deviceId, approvedVia: 'telegram-dm', activatedAt: e.pairing.devices.get(e.deviceId)!.approvedAt });
  });

  it('a native message reads "verified" in history and sync, and the session tag is signed', async () => {
    const e = await setup();
    const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Plans', requestId: rid() })).body.conversationKey as string;
    const sent = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'What is on for Saturday?', requestId: rid() });
    expect(sent.status).toBe(200);
    expect(e.dispatched[0]!.originVerdict).toBe('verified');
    const hist = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    expect(hist.body.messages[0]).toMatchObject({ role: 'operator', text: 'What is on for Saturday?', originVerified: 'verified' });
    const sync = await signed(e, 'GET', `/mobile/chat/app/${key}/events`);
    const msg = sync.body.events.find((x: { kind: string }) => x.kind === 'message');
    expect(msg.originVerified).toBe('verified');
    expect(msg.origin).toBeUndefined(); // the raw signature material is not echoed to the phone
    // The stored record carries this machine's receipt.
    const stored = e.svc.store.getEvent(key, sent.body.eventId as string) as { receipt?: { machineId: string } };
    expect(stored.receipt?.machineId).toBe(loadMachineSigner(e.dir)!.machineId());
  });

  it('a message kept for later reads waiting until the queue is done with it, and is sent once', async () => {
    const e = await setup();
    const texts = ['feed the cat', 'close the gate', 'lock the shed'];
    for (const t of texts) e.queued.add(t);
    const ids = texts.map(() => rid());
    const sent = [];
    for (const [i, text] of texts.entries()) sent.push(await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text, requestId: ids[i] }));
    expect(sent.map((r) => [r.status, r.body.outcome, r.body.deliveryState])).toEqual(texts.map(() => [202, 'waiting', 'pending']));
    expect(sent[0]!.body.detail).toContain('will arrive');
    const number = (i: number) => `tg-${String(e.tgRows[i]!.messageId)}`;
    e.svc.settleQueuedChat(number(0), 'delivered');
    e.svc.settleQueuedChat(number(1), 'refused', 'It could not be delivered.');
    e.svc.settleQueuedChat(number(2), 'unknown');
    e.svc.settleQueuedChat(number(0), 'unknown'); // settled once
    e.svc.settleQueuedChat('tg-1', 'delivered'); // a Telegram message is nobody's app request
    const again = [];
    for (const [i, text] of texts.entries()) again.push(await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text, requestId: ids[i] }));
    expect(again.map((r) => [r.status, r.body.error ?? r.body.outcome])).toEqual([[200, 'delivered'], [409, 'not-delivered'], [409, 'outcome-unknown']]);
    const states = sent.map((r) => (e.svc.store.getEvent(`telegram:${TOPIC}`, r.body.eventId as string) as { messageId: string }).messageId).map((id) => e.svc.store.deliveryState(id));
    expect(states).toEqual(['delivered', 'refused', 'unknown']);
    expect(e.tgRows).toHaveLength(3);
  });

  it('a queue that ends while the copy to Telegram is on its way gives the first caller that end', async () => {
    const e = await setup();
    e.queued.add('feed the cat');
    e.mirror.before = () => e.svc.settleQueuedChat(`tg-${String(e.tgRows[0]!.messageId)}`, 'refused', 'It could not be delivered.');
    const requestId = rid();
    const first = await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text: 'feed the cat', requestId });
    expect([first.status, first.body.error]).toEqual([409, 'not-delivered']);
    expect((await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text: 'feed the cat', requestId })).body).toEqual(first.body);
  });

  it('a tampered stored text reads "failed"', async () => {
    const e = await setup();
    const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Plans', requestId: rid() })).body.conversationKey as string;
    await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'Transfer the files on Monday', requestId: rid() });
    const file = allFiles(path.join(e.dir, 'app-conversations')).find((f) => f.endsWith('.jsonl') && fs.readFileSync(f, 'utf8').includes('Transfer the files'))!;
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('Transfer the files on Monday', 'Delete the files on Monday'));
    e.svc.store.rebuildIndex();
    const hist = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    expect(hist.body.messages[0]).toMatchObject({ text: 'Delete the files on Monday', originVerified: 'failed' });
  });

  it('a removed token reads "redacted" and the token is stored nowhere on disk', async () => {
    const e = await setup();
    const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Plans', requestId: rid() })).body.conversationKey as string;
    const token = `tlinv1:${crypto.randomBytes(12).toString('base64url')}.${crypto.randomBytes(12).toString('base64url')}`;
    const sent = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: `please pair with ${token} today`, requestId: rid() });
    expect(sent.body.redacted).toBe(true);
    const hist = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    expect(hist.body.messages[0]).toMatchObject({ text: 'please pair with [pairing invite removed] today', originVerified: 'redacted' });
    for (const f of allFiles(e.dir)) expect(fs.readFileSync(f).includes(Buffer.from(token)), f).toBe(false);
  });

  it('SEC-164: a signed app message with a live key is stored masked, verifies through its attestation, and the key is nowhere on disk', async () => {
    const e = await setup();
    // The switch is read from the settings file; a development agent has it on by default.
    fs.mkdirSync(path.join(e.dir, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(e.dir, '.instar', 'config.json'), JSON.stringify({ developmentAgent: true }));
    const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Plans', requestId: rid() })).body.conversationKey as string;
    const ghToken = 'ghp_' + 'x'.repeat(36); // built at run time: no key-shaped literal in the source
    const sent = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: `use ${ghToken} for the build`, requestId: rid() });
    expect(sent.status).toBe(200);
    expect(sent.body.redacted).toBe(true);
    const hist = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    expect(hist.body.messages[0]).toMatchObject({ text: 'use [credential removed] for the build', originVerified: 'redacted' });
    expect(JSON.stringify(e.dispatched)).not.toContain(ghToken);
    for (const f of allFiles(e.dir)) expect(fs.readFileSync(f).includes(Buffer.from(ghToken)), f).toBe(false);
    // The owner is told once, in the same conversation, and the session sees the one-line note.
    const after = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    const notices = (after.body.messages as Array<{ role: string; text: string }>).filter((m) => m.role === 'agent' && m.text.startsWith('I removed a key from your message'));
    expect(notices).toHaveLength(1);
    expect(JSON.stringify(e.dispatched)).toContain('A key was removed from this message for safety');
  });

  it('a revocation is written ledger-first and earlier messages stay verified', async () => {
    const e = await setup();
    const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Plans', requestId: rid() })).body.conversationKey as string;
    await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'before the revocation', requestId: rid() });
    await new Promise((r) => setTimeout(r, 5));
    const rev = await request(e.app).post(`/mobile/devices/${e.deviceId}/revoke`).set('Authorization', 'Bearer tok-1').set('X-Instar-AgentId', 'echo').send({});
    expect(rev.body.revoked).toBe(true);
    const revRow = e.keyLedger.rows().find((r) => r.type === 'revocation')!;
    expect(revRow.revokedAt).toBe(e.pairing.devices.get(e.deviceId)!.revokedAt);
    const hist = await request(e.app).get(`/mobile/chat/app/${key}/messages`).set('Authorization', 'Bearer tok-1').set('X-Instar-AgentId', 'echo');
    expect(hist.body.messages[0].originVerified).toBe('verified');
  });
});

describe('signed records — an answer to one message', () => {
  async function answered(text = 'Yes, that one', over: Parameters<typeof setup>[0] = {}) {
    const e = await setup(over);
    const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Garden', requestId: rid() })).body.conversationKey as string;
    const first = (await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'Which tree do we plant?', requestId: rid() })).body as { eventId: string; messageId: string };
    const second = (await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'And where?', requestId: rid() })).body as { eventId: string; messageId: string };
    const body = { text, requestId: rid(), replyTo: { eventId: first.eventId } };
    const reply = () => signed(e, 'POST', `/mobile/chat/app/${key}/reply`, body);
    const history = async () => (await signed(e, 'GET', `/mobile/chat/app/${key}/messages`)).body.messages as Array<Record<string, unknown>>;
    return { e, key, first, second, body, reply, history };
  }
  const rewrite = (e: Env, change: (line: string) => string): void => {
    const file = allFiles(path.join(e.dir, 'app-conversations')).find((f) => f.endsWith('.jsonl') && fs.readFileSync(f, 'utf8').includes('Which tree do we plant?'))!;
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').split('\n').map(change).join('\n'));
    e.svc.store.rebuildIndex();
  };

  it('keeps the link, shows the answered message everywhere, and a repeat is sent once and bound to it', async () => {
    const { e, key, first, second, body, reply, history } = await answered();
    const sent = await reply();
    expect(sent.status).toBe(200);
    // The session is told which message; the person's own words stay exactly what they typed.
    expect(e.dispatched.at(-1)).toMatchObject({ text: 'Yes, that one', originVerdict: 'verified', replyTo: { eventId: first.eventId, messageId: first.messageId } });
    const shown = { state: 'available', eventId: first.eventId, messageId: first.messageId, preview: 'Which tree do we plant?', senderName: e.svc.ownerName() };
    const row = (await history()).at(-1)!;
    expect(row).toMatchObject({ text: 'Yes, that one', originVerified: 'verified', reply: shown });
    const sync = (await signed(e, 'GET', `/mobile/chat/app/${key}/events`)).body.events.find((x: { eventId: string }) => x.eventId === sent.body.eventId);
    expect(sync.reply).toEqual(row.reply);
    expect(sync.replyTo).toBeUndefined();
    const fresh = await signed(e, 'GET', `/mobile/chat/app/${key}/reply-previews?eventId=${sent.body.eventId}&eventId=${second.eventId}`);
    expect(fresh.body).toEqual({ conversationKey: key, messages: [{ eventId: sent.body.eventId, reply: row.reply }] });
    const before = e.dispatched.length;
    expect((await reply()).body).toMatchObject({ eventId: sent.body.eventId, deliveryState: 'delivered' });
    const other = await signed(e, 'POST', `/mobile/chat/app/${key}/reply`, { ...body, replyTo: { eventId: second.eventId } });
    expect(other.status).toBe(409);
    expect(e.dispatched).toHaveLength(before);
  });

  it('refuses a link it cannot keep and never sends the text without it', async () => {
    const { e, key, body, history } = await answered();
    const before = e.dispatched.length;
    const send = async (where: string, change: Record<string, unknown>) => (await signed(e, 'POST', `/mobile/chat/app/${key}${where}`, { ...body, requestId: rid(), ...change }));
    expect(await send('', {})).toMatchObject({ status: 400, body: { error: 'invalid-reply-reference' } });
    for (const replyTo of [undefined, null, 'x', {}, { eventId: 7 }, { ...body.replyTo, text: 'made up' }]) expect((await send('/reply', { replyTo })).status).toBe(400);
    expect(await send('/reply', { replyTo: { eventId: 'evt-nowhere' } })).toMatchObject({ status: 409, body: { error: 'reply-source-unavailable' } });
    expect(e.dispatched).toHaveLength(before);
    expect(await history()).toHaveLength(2);
  });

  it('is offered only while every machine that answers keeps the link', async () => {
    let known = false, parts = false;
    const { e, key, body, reply } = await answered(undefined, { quotedReplies: (part) => known && (parts || !part) });
    const offered = async () => (await signed(e, 'GET', '/mobile/conversations')).body.conversations.find((c: { platform: string }) => c.platform === 'app').messageActions;
    expect(await offered()).toBeUndefined();
    expect((await reply()).status).toBe(503);
    known = true;
    expect(await offered()).toEqual({ reply: true });
    expect((await reply()).status).toBe(200);
    // One of them would drop which part is meant: the whole message can be answered, a part cannot.
    const part = () => signed(e, 'POST', `/mobile/chat/app/${key}/reply`, { ...body, requestId: rid(), replyTo: { ...body.replyTo, range: { start: 6, length: 4 } } });
    expect((await part()).status).toBe(503);
    parts = true;
    expect(await offered()).toEqual({ reply: true, replyPart: true });
    expect((await part()).status).toBe(200);
  });

  it('a changed, dropped or added link reads "failed" and shows no other message', async () => {
    for (const change of ['changed', 'dropped', 'added'] as const) {
      const { e, first, second, reply, history } = await answered();
      const sent = await reply();
      expect(sent.status, change).toBe(200);
      rewrite(e, (line) => {
        if (!line.trim()) return line;
        const ev = JSON.parse(line) as Record<string, unknown> & { replyTo?: { eventId: string; messageId: string } };
        if (ev.eventId === sent.body.eventId && change === 'changed') ev.replyTo = { ...ev.replyTo!, eventId: second.eventId, messageId: second.messageId };
        else if (ev.eventId === sent.body.eventId && change === 'dropped') delete ev.replyTo; // what a machine from before this change stores
        else if (ev.eventId === second.eventId && change === 'added') ev.replyTo = { conversationKey: String(ev.conversationKey), eventId: first.eventId, messageId: first.messageId };
        return JSON.stringify(ev);
      });
      const row = (await history()).find((m) => m.eventId === (change === 'added' ? second.eventId : sent.body.eventId))!;
      expect(row.originVerified, change).toBe('failed');
      expect(row.reply, change).toEqual(change === 'dropped' ? undefined : { state: 'unavailable' });
    }
  });

  it('an answer to a part shows only those words, cut from the stored message; a place that does not fit shows all of it', async () => {
    const { e, key, first, body, history } = await answered();
    const send = async (range: unknown) => signed(e, 'POST', `/mobile/chat/app/${key}/reply`, { ...body, requestId: rid(), replyTo: { eventId: first.eventId, range } });
    const range = { start: 6, length: 4 }; // "Which tree do we plant?"
    const sent = await send(range);
    expect(e.dispatched.at(-1)).toMatchObject({ text: 'Yes, that one', replyTo: { eventId: first.eventId, range } });
    expect((await history()).at(-1)).toMatchObject({ originVerified: 'verified', reply: { state: 'available', preview: 'tree', range } });
    for (const tooFar of [{ start: 6, length: 400 }, { start: 90, length: 1 }]) {
      expect((await send(tooFar)).status).toBe(200);
      const row = (await history()).at(-1)!;
      expect(row).toMatchObject({ originVerified: 'verified', reply: { preview: 'Which tree do we plant?' } });
      expect(row.reply).not.toHaveProperty('range');
    }
    const before = e.dispatched.length;
    for (const bad of [null, 'tree', {}, { start: -1, length: 2 }, { start: 0, length: 0 }, { start: 1.5, length: 2 }, { ...range, text: 'tree' }]) expect((await send(bad)).status, JSON.stringify(bad)).toBe(400);
    expect(e.dispatched).toHaveLength(before);
    // Another place, or none, is not what was signed.
    for (const change of ['moved', 'dropped'] as const) {
      rewrite(e, (line) => {
        if (!line.trim()) return line;
        const ev = JSON.parse(line) as { eventId?: string; replyTo?: { range?: unknown } };
        if (ev.eventId === sent.body.eventId) { if (change === 'moved') ev.replyTo!.range = { start: 0, length: 5 }; else delete ev.replyTo!.range; }
        return JSON.stringify(ev);
      });
      expect((await history()).find((m) => m.eventId === sent.body.eventId), change).toMatchObject({ originVerified: 'failed', reply: { state: 'unavailable' } });
    }
  });

  it('a masked answer shows the link as not proven', async () => {
    const token = `tlinv1:${crypto.randomBytes(12).toString('base64url')}.${crypto.randomBytes(12).toString('base64url')}`;
    const { reply, history } = await answered(`that one, with ${token}`);
    expect((await reply()).body.redacted).toBe(true);
    expect((await history()).at(-1)).toMatchObject({ originVerified: 'redacted', reply: { state: 'available', verified: false } });
  });

  it('an exact stop sent as an answer stops, whatever it points at', async () => {
    const { e, key, history } = await answered();
    const before = e.dispatched.length;
    const stop = await signed(e, 'POST', `/mobile/chat/app/${key}/reply`, { text: 'stop', requestId: rid(), replyTo: { eventId: 'evt-nowhere' } });
    expect(stop).toMatchObject({ status: 200, body: { outcome: 'sentinel-kill', deliveryState: 'intercepted' } });
    expect(e.dispatched).toHaveLength(before);
    const row = (await history()).at(-1)!;
    expect(row).toMatchObject({ text: 'stop', originVerified: 'verified' });
    expect(row.reply).toBeUndefined();
  });
});

describe('signed records — a ledger revocation takes effect at once', () => {
  function remove(e: Env) {
    return request(e.app).post(`/mobile/devices/${e.deviceId}/revoke`).set('Authorization', 'Bearer tok-1').set('X-Instar-AgentId', 'echo').send({});
  }

  it('denies the phone immediately and reports a missing revocation after a failed write', async () => {
    const e = await setup();
    vi.spyOn(e.keyLedger, 'recordRevocation').mockImplementationOnce(() => { throw new Error('disk full'); });
    const response = await remove(e);
    expect(e.pairing.devices.get(e.deviceId)?.status).toBe('revoked');
    expect((await signed(e, 'POST', '/mobile/conversations', { title: 'Plans', requestId: rid() })).status).toBe(401);
    expect(response.status).toBe(202);
    expect(response.body).toMatchObject({ revoked: false, pending: 'pending-revocation-record',
      detail: 'Removed here. The record was not saved yet; Instar tries again.' });
  });

  it('repairs a failed write on repeat with the original removal time', async () => {
    const e = await setup();
    vi.spyOn(e.keyLedger, 'recordRevocation').mockImplementationOnce(() => { throw new Error('disk full'); });
    await remove(e);
    const at = e.pairing.devices.get(e.deviceId)!.revokedAt;
    expect((await remove(e)).body.revoked).toBe(true);
    expect(e.keyLedger.rows().filter(r => r.type === 'revocation')).toEqual([
      expect.objectContaining({ deviceId: e.deviceId, revokedAt: at }),
    ]);
  });

  it('removes a legacy entry without a key without waiting for an impossible ledger row', async () => {
    const e = await setup();
    const file = path.join(e.dir, 'state', 'mobile-devices.json');
    const registry = JSON.parse(fs.readFileSync(file, 'utf8'));
    registry.devices.push({ id: 'legacy-phone-01', pairedAt: new Date().toISOString() });
    fs.writeFileSync(file, JSON.stringify(registry));
    const response = await remove({ ...e, deviceId: 'legacy-phone-01' });
    expect(response.status).toBe(200);
    expect(response.body.revoked).toBe(true);
    expect(e.pairing.devices.get('legacy-phone-01')?.status).toBe('revoked');
  });

  it('keeps an already recorded removal idempotent', async () => {
    const e = await setup();
    expect((await remove(e)).body.revoked).toBe(true);
    const before = e.keyLedger.rows();
    expect((await remove(e)).body.revoked).toBe(true);
    expect(e.keyLedger.rows()).toEqual(before);
  });

  it('keeps a registry-only removal pending when another pairing has the same key', async () => {
    const e = await setup();
    e.pairing.devices.revoke(e.deviceId);
    e.keyLedger.recordRevocation({ id: 'another-pairing-01', publicKey: e.dev.publicKey }, new Date().toISOString());
    vi.spyOn(e.keyLedger, 'recordRevocation').mockReturnValueOnce(null);
    expect((await remove(e)).status).toBe(202);
  });

  it('refuses the device through the production auth middleware when only the ledger row landed', async () => {
    const e = await setup();
    const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Plans', requestId: rid() })).body.conversationKey as string;
    expect((await signed(e, 'GET', `/mobile/chat/app/${key}/messages`)).status).toBe(200);
    // The revoke path wrote the ledger row, then the registry write failed: the registry still says active.
    e.keyLedger.recordRevocation(e.pairing.devices.get(e.deviceId)!, new Date().toISOString());
    expect(e.pairing.devices.get(e.deviceId)!.status).toBe('active');
    const read = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    expect(read.status).toBe(401);
    expect(read.body.error).toBe('device-unauthorized');
    const send = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'after the revocation', requestId: rid() });
    expect(send.status).toBe(401);
    // Nothing from the refused send was stored.
    const hist = await request(e.app).get(`/mobile/chat/app/${key}/messages`).set('Authorization', 'Bearer tok-1').set('X-Instar-AgentId', 'echo');
    expect(hist.body.messages).toHaveLength(0);
  });
});

describe('signed records — the Telegram history join', () => {
  it('a Telegram history read by the device returns originVerified for an app-sent message', async () => {
    const e = await setup();
    e.tgRows.push({ messageId: 1, topicId: TOPIC, text: 'typed in Telegram', fromUser: true, timestamp: new Date(Date.now() - 1000).toISOString(), sessionName: null });
    const sent = await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text: 'from the app into Telegram', requestId: rid() });
    expect(sent.status).toBe(200);
    expect(sent.body.outcome).toBe('delivered');
    // The Telegram row carries the store's eventId; the store holds the signed copy and its delivery.
    const appRow = e.tgRows.find((r) => r.text === 'from the app into Telegram')!;
    expect(e.svc.store.getEvent(`telegram:${TOPIC}`, appRow.eventId as string)).toMatchObject({ kind: 'message', role: 'operator' });
    const hist = await signed(e, 'GET', `/telegram/topics/${TOPIC}/messages`);
    expect(hist.status).toBe(200);
    const byText = Object.fromEntries(hist.body.messages.map((m: { text: string; originVerified: string }) => [m.text, m.originVerified]));
    expect(byText).toEqual({ 'typed in Telegram': 'none', 'from the app into Telegram': 'verified' });
    // Only native conversations are listed as app rows.
    expect((await signed(e, 'GET', '/mobile/conversations')).body.conversations.filter((c: { platform: string }) => c.platform === 'app')).toHaveLength(0);

    // A row whose store event is missing reads unknown.
    e.tgRows.push({ messageId: 3, topicId: TOPIC, text: 'old app row', fromUser: true, timestamp: new Date().toISOString(), sessionName: null, via: 'mobile-device', eventId: 'mobile:x:y' });
    const hist2 = await signed(e, 'GET', `/telegram/topics/${TOPIC}/messages`);
    expect(hist2.body.messages.find((m: { text: string }) => m.text === 'old app row').originVerified).toBe('unknown');

    // After the Telegram rows rotate away, the app-sent message is still returned from the store.
    e.tgRows.length = 0;
    const hist3 = await signed(e, 'GET', `/telegram/topics/${TOPIC}/messages`);
    expect(hist3.body.messages).toHaveLength(1);
    expect(hist3.body.messages[0]).toMatchObject({ text: 'from the app into Telegram', fromStore: true, originVerified: 'verified' });

    // A Bearer read (the agent) is unchanged: no join.
    e.tgRows.push({ messageId: 4, topicId: TOPIC, text: 'x', fromUser: true, timestamp: new Date().toISOString(), sessionName: null });
    const b = await request(e.app).get(`/telegram/topics/${TOPIC}/messages`).set('Authorization', 'Bearer tok-1').set('X-Instar-AgentId', 'echo');
    expect(b.body.messages[0].originVerified).toBeUndefined();
  });

  it('a refused send is not shown as history, and a retry with the same request id but other text is its own record', async () => {
    const e = await setup();
    const requestId = rid();
    e.ingestRefusals.push(503);
    const first = await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text: 'the first wording', requestId });
    expect(first.status).toBe(503);
    // Refused before reaching the agent: kept in the store, but not shown as Telegram history.
    expect((await signed(e, 'GET', `/telegram/topics/${TOPIC}/messages`)).body.messages).toHaveLength(0);
    // The request id was released; a retry with different text is stored as a different message.
    const second = await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text: 'the second wording', requestId });
    expect(second.status).toBe(200);
    const hist = await signed(e, 'GET', `/telegram/topics/${TOPIC}/messages`);
    expect(hist.body.messages.map((m: { text: string; originVerified: string }) => [m.text, m.originVerified])).toEqual([['the second wording', 'verified']]);
    // A Telegram row whose text differs from the stored copy gets no verdict.
    const row = e.tgRows[0]!;
    e.tgRows[0] = { ...row, text: 'edited elsewhere' };
    const hist2 = await signed(e, 'GET', `/telegram/topics/${TOPIC}/messages`);
    expect(hist2.body.messages.find((m: { text: string }) => m.text === 'edited elsewhere').originVerified).toBe('unknown');
  });

  it('refuses a non-canonical topic id in the signed path when the signed copy is kept', async () => {
    const e = await setup();
    expect((await signed(e, 'POST', `/mobile/chat/0${TOPIC}`, { text: 'hi', requestId: rid() })).status).toBe(400);
  });
});
