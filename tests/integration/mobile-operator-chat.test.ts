import { NotificationSelectivityGate } from '../../src/messaging/NotificationSelectivityGate.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
/**
 * HTTP pipeline for native operator chat (docs/specs/mobile-operator-chat.md): a device-signed
 * message goes through the REAL shared inbound core (createRoutes' telegram-forward handler)
 * with the owner's identity, is recorded once per requestId, and never binds the topic operator.
 */
import { describe, it, expect, afterAll, beforeAll, vi } from 'vitest';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { MobilePairingService, createMobilePairingRouter, deviceAuthenticator, type MobilePairingDeps } from '../../src/server/mobilePairingRoutes.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { MobileChatRequestStore } from '../../src/core/MobileChatRequests.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { InjectionSequencer } from '../../src/core/InjectionSequencer.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { wireTelegramRouting } from '../../src/commands/server.js';

// A real start would render identity files into the checkout the tests run in.
vi.mock('../../src/core/IdentityRenderer.js', async (original) => ({
  ...await original<typeof import('../../src/core/IdentityRenderer.js')>(), ensureFrameworkIdentityFile: () => null,
}));
const inbound = vi.hoisted(() => ({ dir: '' }));
vi.mock('../../src/messaging/shared/telegramInboundFiles.js', async (original) => ({
  ...await original<typeof import('../../src/messaging/shared/telegramInboundFiles.js')>(), getTelegramInboundDir: () => inbound.dir,
}));

const HOST = 'echo.example.dev';
const TOPIC = 4242;
const OWNER = 7812716706;
const dirs: string[] = [];
const services: MobilePairingService[] = [];
beforeAll(() => { ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.2.36', null); });
afterAll(() => {
  ProcessIntegrity.reset();
  for (const s of services) s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/mobile-operator-chat.test.ts' });
});

interface Spies { routed: Array<{ content: string; metadata: Record<string, unknown>; userId: string }>; logged: Array<Record<string, unknown>>; mirrors: Array<{ text: string; opts: Record<string, unknown> }>; killed: string[]; bound: unknown[] }

function setup(opts: { waitMs?: number; anotherChatHolder?: () => boolean; leaseFreshness?: () => unknown; peerUrl?: string; history?: Array<Record<string, unknown>>; chatEnabled?: boolean; lease?: { held: boolean }; mirrorFails?: boolean; deliverDelayMs?: number; deliverThrows?: boolean; noRouting?: boolean; answerMs?: number; sentinel?: 'kill'; owner?: 'configured' | 'verified-only' | 'none' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mchat-'));
  dirs.push(dir);
  const spies: Spies = { routed: [], logged: [], mirrors: [], killed: [], bound: [] };
  fs.writeFileSync(path.join(dir, 'topic-session-registry.json'), JSON.stringify({ topicToSession: { [String(TOPIC)]: 'sess-a' } }));
  const config = {
    projectName: 'echo', projectDir: dir, stateDir: dir, port: 0, authToken: 'tok-1', developmentAgent: true,
    sessions: {}, scheduler: {}, threadline: { ownerName: 'Justin' },
    mobilePairing: { ...(opts.chatEnabled === false ? { chat: { enabled: false } } : {}), multiRoute: { enabled: false } },
  };
  const ctx = {
    config, startTime: new Date(), scheduler: null, meshSelfId: 'm_self',
    resolvePeerUrls: () => (opts.peerUrl ? [{ machineId: 'm_peer', url: opts.peerUrl, kind: 'lan' }] : []),
    sessionManager: { listRunningSessions: () => [], killSession: () => true },
    sentinel: { decideInboundDisposition: async (m: string) => (opts.sentinel === 'kill' && /stop everything/i.test(m) ? { disposition: 'kill', category: 'emergency-stop' } : { disposition: 'route-through', category: 'normal' }) },
    state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], getCoherenceJournal: () => undefined },
    topicOperatorStore: { setAuthenticatedOperator: (...a: unknown[]) => { spies.bound.push(a); } },
    telegram: {
      getOwnerUserId: () => ((opts.owner ?? 'configured') === 'configured' ? OWNER : undefined),
      getVerifiedOwner: () => ((opts.owner ?? 'configured') === 'none' ? undefined : OWNER),
      getTopicHistory: () => opts.history ?? [],
      getAllTopicMappings: () => [{ topicId: TOPIC, topicName: 'Instar App', sessionName: 'sess-a' }],
      isAuthorizedSender: () => true,
      logInboundMessage: (e: Record<string, unknown>) => { spies.logged.push(e); },
      getSessionForTopic: () => 'sess-a',
      onSentinelKillSession: (n: string) => { spies.killed.push(n); return true; },
      onSentinelPauseSession: () => undefined,
      onTopicMessage: async (m: { content: string; metadata: Record<string, unknown>; userId: string }) => {
        if (opts.deliverDelayMs) await new Promise((r) => setTimeout(r, opts.deliverDelayMs));
        if (opts.deliverThrows) throw new Error('session refused');
        spies.routed.push(m);
      },
      sendToTopic: async (_t: number, text: string, o: Record<string, unknown> = {}) => {
        if (o.operatorMirror && opts.mirrorFails) throw new Error('telegram down');
        if (o.operatorMirror) spies.mirrors.push({ text, opts: o });
        return { messageId: 1, topicId: TOPIC };
      },
    },
  } as unknown as RouteContext;
  if (opts.noRouting) {
    delete (ctx.telegram as unknown as Record<string, unknown>).onTopicMessage;
    (ctx as unknown as Record<string, unknown>).sessionManager = null;
  }
  const lease = opts.lease ?? { held: true };
  const deps: MobilePairingDeps = { config: config as never, stateDir: dir, holdsLease: () => lease.held, anotherChatHolder: opts.anotherChatHolder, leaseFreshness: opts.leaseFreshness, chatAnswerMs: opts.answerMs };
  const svc = new MobilePairingService(deps);
  if (opts.waitMs !== undefined) svc.useChatRequests(new MobileChatRequestStore(dir, Date.now, opts.waitMs));
  services.push(svc);
  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { (req as unknown as { rawBody: Buffer }).rawBody = buf; } }));
  app.use(authMiddleware(() => 'tok-1', 'echo', undefined, deviceAuthenticator(svc)));
  app.use(createRoutes(ctx));
  app.use(createMobilePairingRouter(svc, deps, ctx));
  const dev = makeDevice();
  const created = svc.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: dev.publicKey, host: HOST });
  if (!created.ok) throw new Error('setup');
  svc.devices.applyConfirm(created.device.id, { ok: true });
  return { app, svc, dev, deviceId: created.device.id, spies, dir, lease, ctx };
}

let tick = 0;
function chat(c: ReturnType<typeof setup>, body: Record<string, unknown>, topic = TOPIC) {
  const p = `/mobile/chat/${topic}`;
  const raw = Buffer.from(JSON.stringify(body));
  const time = String(Date.now() + (tick++ % 1000)); // distinct signatures for simultaneous retries
  const sig = c.dev.sign(canonicalString(c.deviceId, HOST, 'POST', p, time, raw));
  return request(c.app).post(p).set('Content-Type', 'application/json')
    .set('X-Instar-Device', c.deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig).send(raw.toString());
}
/** The conversation's real hand-over behind the route; only the session itself is a stand-in. */
function realHandOver(c: ReturnType<typeof setup>, session: Record<string, unknown>) {
  inbound.dir = c.dir;
  const notices: string[] = [];
  let alive = session.alive === true;
  const tg = Object.assign(c.ctx.telegram as unknown as Record<string, unknown>, {
    handleCommand: async (text: string) => text === '/status', getTopicName: () => 'Garden', resolveTopicName: async () => 'Garden',
    getSessionForTopic: () => (alive ? 'sess-a' : null), getLifelineTopicId: () => null, isPolling: false,
    registerTopicSession: vi.fn(), trackMessageInjection: () => {},
    sendToTopic: async (_t: number, text: string, o: Record<string, unknown> = {}) => { if (o.operatorMirror) c.spies.mirrors.push({ text, opts: o }); else notices.push(text); return { messageId: 1 }; },
  });
  const spawn = vi.fn(session.spawn as () => Promise<string>);
  // The real line behind a pane: `session.pane` is what typing and submitting does when a message's turn comes.
  const line = new InjectionSequencer();
  const paste = vi.fn((...a: unknown[]) => {
    if (session.paste === false) return false;
    const { onSubmitted } = a.at(-1) as { onSubmitted?: () => void };
    const type = session.pane as ((text: string) => Promise<void>) | undefined;
    return line.run('sess-a', () => ({ value: true, tail: (type ? type(String(a[2])) : Promise.resolve()).then(() => onSubmitted?.()) }), () => {}).mode !== 'refused';
  });
  wireTelegramRouting(tg as never, {
    isSessionAlive: () => alive, requiresCodexGenerationRespawn: () => false, clearSessionFrameworkCache: () => {}, registerMemoryInboundFile: () => {},
    injectTelegramMessage: paste, queuedNotTyped: new Map(), heldTickets: new WeakMap(), injectionSequencer: () => line,
    followAcceptedMessage: SessionManager.prototype.followAcceptedMessage, consumeRefusedBeforeTyping: () => session.nothingTyped === true, spawnInteractiveSession: spawn,
  } as never);
  return { notices, spawn, paste, tg, started: () => { alive = true; } };
}
const rid = (t = Date.now()) => `${t}-${crypto.randomUUID()}`;

describe('mobile operator chat', () => {
  it('waits through a local lapse, joins a repeat, rejects a conflict and delivers once', async () => {
    const c = setup({ lease: { held: false } });
    const body = { text: 'Can we discuss this tomorrow?', requestId: rid() };
    let checks = 0;
    let entered!: () => void;
    const firstCheck = new Promise<void>(resolve => { entered = resolve; });
    vi.spyOn(c.svc, 'holdsLease').mockImplementation(() => { checks++; entered(); return c.lease.held; });
    const pending = chat(c, body).then(r => r);
    try {
      await Promise.race([firstCheck, pending]);
      expect(checks).toBeGreaterThan(1);
      const repeat = await chat(c, body);
      expect(repeat.status).toBe(202);
      expect(repeat.body).toEqual({ state: 'in-progress' });
      expect((await chat(c, { ...body, text: 'changed' })).body.error).toBe('request-id-reused');
      expect(c.spies.routed).toHaveLength(0);
    } finally { c.lease.held = true; }
    const settled = await pending;
    expect(settled.status).toBe(200);
    c.lease.held = false;
    expect((await chat(c, body)).body).toEqual(settled.body);
    expect(c.spies.routed).toHaveLength(1);
  });

  it('does not deliver after the phone was revoked during the wait', async () => {
    const c = setup({ lease: { held: false } });
    let entered!: () => void;
    const firstCheck = new Promise<void>(resolve => { entered = resolve; });
    const probe = vi.spyOn(c.svc, 'holdsLease').mockImplementation(() => { entered(); return c.lease.held; });
    const pending = chat(c, { text: 'yes', requestId: rid() }).then(r => r);
    try {
      await Promise.race([firstCheck, pending]);
      expect(probe.mock.calls.length).toBeGreaterThan(1);
      c.svc.devices.revoke(c.deviceId);
    } finally { c.lease.held = true; }
    expect((await pending).status).toBe(401);
    expect(c.spies.routed).toHaveLength(0);
    expect(c.spies.logged).toHaveLength(0);
  });

  it('a refused stop cancels an older wait before the lead returns', async () => {
    const c = setup({ lease: { held: false }, sentinel: 'kill' });
    let entered!: () => void;
    const waiting = new Promise<void>(resolve => { entered = resolve; });
    vi.spyOn(c.svc, 'holdsLease').mockImplementation(() => { entered(); return c.lease.held; });
    const body = { text: 'Please start the report', requestId: rid() };
    const pending = chat(c, body).then(r => r);
    await Promise.race([waiting, pending]);
    // A refusal of both requests would otherwise look like a successful cancellation.
    const repeat = await chat(c, body);
    const stop = await chat(c, { text: 'stop everything', requestId: rid() });
    c.lease.held = true;
    const older = await pending;
    expect(repeat.status).toBe(202);
    expect(repeat.body).toEqual({ state: 'in-progress' });
    expect(stop.status).toBe(409);
    expect(stop.body.error).toBe('not-serving');
    expect(older.status).toBe(409);
    expect(older.body.error).toBe('not-serving');
    expect(c.spies.routed).toHaveLength(0);
  }, 3_000);

  it('does not hold an exact emergency stop on a non-serving machine', async () => {
    const c = setup({ lease: { held: false }, sentinel: 'kill' });
    const result = await chat(c, { text: 'stop everything', requestId: rid() });
    expect(result.status).toBe(409);
    expect(result.body.detail).toContain('could not confirm the stop');
    expect(c.spies.routed).toHaveLength(0);
  }, 3_000);

  it('does not act when the lead changes again before dispatch', async () => {
    const c = setup({ lease: { held: false } });
    const probe = vi.spyOn(c.svc, 'holdsLease').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const result = await chat(c, { text: 'please check this', requestId: rid() });
    expect(probe.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(result.status).toBe(409);
    expect(result.body.error).toBe('not-serving');
    expect(c.spies.logged).toHaveLength(0);
    expect(c.spies.routed).toHaveLength(0);
  });

  it('the wait does not extend signature freshness', async () => {
    const c = setup({ lease: { held: false } });
    const savedNow = Date.now.bind(Date);
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => savedNow());
    let calls = 0;
    vi.spyOn(c.svc, 'holdsLease').mockImplementation(() => {
      if (++calls === 1) return false;
      clock.mockImplementation(() => savedNow() + 5_000);
      return true;
    });
    try {
      const path = '/mobile/chat/' + TOPIC;
      const bytes = Buffer.from(JSON.stringify({ text: 'timed message', requestId: rid() }));
      const stamp = String(savedNow() - 57_000);
      const signature = c.dev.sign(canonicalString(c.deviceId, HOST, 'POST', path, stamp, bytes));
      const result = await request(c.app).post(path).set('Content-Type', 'application/json')
        .set('X-Instar-Device', c.deviceId).set('X-Instar-Device-Time', stamp)
        .set('X-Instar-Device-Sig', signature).send(bytes.toString());
      expect(calls).toBeGreaterThan(1);
      expect(result.status).toBe(409);
      expect(result.body.error).toBe('not-serving');
      expect(c.spies.logged).toHaveLength(0);
      expect(c.spies.routed).toHaveLength(0);
    } finally { clock.mockRestore(); }
  });

  it('refuses immediately when another machine already holds a live lease', async () => {
    const other = vi.fn(() => true);
    const c = setup({ lease: { held: false }, anotherChatHolder: other });
    const r = await chat(c, { requestId: rid(), text: 'use the other machine' });
    expect(other).toHaveBeenCalled();
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('not-serving');
    expect(c.spies.routed).toHaveLength(0);
  }, 3_000);

  it('ends an open wait when another machine takes the lead', async () => {
    const other = vi.fn(() => true).mockReturnValueOnce(false);
    const c = setup({ lease: { held: false }, anotherChatHolder: other });
    const r = await chat(c, { requestId: rid(), text: 'who leads now?' });
    expect(other.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('not-serving');
    expect(c.spies.routed).toHaveLength(0);
  }, 3_000);

  it('mirrors only authenticated admitted human text through the enforcing gate, once, without answering it', async () => {
    const c = setup();
    const gate = new NotificationSelectivityGate(c.dir, 'test-machine', () => ({ enabled: true, dryRun: false }));
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001', ownerUserId: OWNER }, c.dir, { suppressLifelineAutoCreate: true });
    adapter.selectivity = gate;
    c.ctx.telegram!.sendToTopic = adapter.sendToTopic.bind(adapter);
    const wire = vi.fn(async () => new Response(JSON.stringify({ ok: true, result: { message_id: 22 } })));
    vi.stubGlobal('fetch', wire); gate.observeInbound(TOPIC, 'waiting-human');
    try {
      const body = { text: 'Hello from my authenticated phone', requestId: rid() };
      const rejected = await request(c.app).post(`/mobile/chat/${TOPIC}`).set('Authorization', 'Bearer tok-1').send(body);
      expect(rejected.status).toBe(403); expect(wire).not.toHaveBeenCalled();
      const result = await chat(c, body);
      expect(result.status, JSON.stringify(result.body)).toBe(200);
      expect(result.body).toMatchObject({ outcome: 'delivered', mirrored: true });
      expect(wire).toHaveBeenCalledOnce();
      expect((await chat(c, body)).body).toEqual(result.body); expect(wire).toHaveBeenCalledOnce();
      expect(gate.decide(TOPIC, { origin: 'automated', category: 'presence-standby', sourceContext: 'presence', inboundMessageId: 'waiting-human' }).decision).toBe('deliver');
      expect(await adapter.sendToTopic(TOPIC, 'Unrelated automation')).toMatchObject({ recorded: true });
      expect(wire).toHaveBeenCalledOnce();
    } finally { vi.unstubAllGlobals(); await gate.close(); }
  });

  it('accepts a topic this machine holds history for but never named (a job topic named on another machine)', async () => {
    // Justin, 2026-11-12: a job topic named only on the laptop showed its whole history on the
    // serving machine, but every send into it came back "This conversation no longer exists".
    const c = setup();
    const JOB_TOPIC = 534;
    (c.ctx.telegram as unknown as { getTopicHistory: (t: number) => unknown[] }).getTopicHistory = (t: number) =>
      (t === JOB_TOPIC ? [{ messageId: 1, topicId: JOB_TOPIC, text: 'Scheduled job notice', fromUser: false, timestamp: new Date().toISOString() }] : []);
    const ok = await chat(c, { text: 'please fix email checking', requestId: rid() }, JOB_TOPIC);
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(c.spies.routed.at(-1)?.content).toBe('please fix email checking');
    // A topic with no name, no session and no history here is still refused.
    const unknown = await chat(c, { text: 'into nowhere', requestId: rid() }, 9999);
    expect(unknown.status).toBe(404);
    expect(unknown.body.error).toBe('unknown-topic');
  });

  it('delivers an app message through the inbound core as the owner, labelled, with one history row and a mirror', async () => {
    const c = setup();
    const r = await chat(c, { text: 'hello from the phone', requestId: rid() });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, outcome: 'delivered', mirrored: true });
    expect(r.body.eventId).toMatch(/^mobile:/);
    expect(c.spies.routed).toHaveLength(1);
    const m = c.spies.routed[0]!;
    expect(m.content).toBe('hello from the phone');
    expect(m.userId).toBe(String(OWNER));
    expect(m.metadata).toMatchObject({ viaMobileDevice: true, deviceId: c.deviceId, viaLifeline: false, telegramMessageId: '', firstName: 'Justin' });
    expect(c.spies.logged).toHaveLength(1);
    expect(c.spies.logged[0]).toMatchObject({ via: 'mobile-device', forwarded: undefined, telegramUserId: OWNER });
    expect(Number(c.spies.logged[0]!.messageId)).toBeGreaterThan(2 ** 52);
    expect(c.spies.mirrors[0]!.text).toBe('📱 Justin (from the app): hello from the phone');
    expect(c.spies.mirrors[0]!.opts).toMatchObject({ operatorMirror: true, skipStallClear: true });
    expect(c.spies.bound).toHaveLength(0); // never binds the topic operator
    expect(fs.existsSync(path.join(c.dir, 'serve-progress.json'))).toBe(false);
  });

  it('speaks as the one verified operator when no owner is configured (an agent set up without ownerUserId)', async () => {
    const c = setup({ owner: 'verified-only' });
    const r = await chat(c, { text: 'what does this warning mean?', requestId: rid() });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, outcome: 'delivered' });
    expect(c.spies.routed[0]!.userId).toBe(String(OWNER));
    const none = setup({ owner: 'none' });
    expect((await chat(none, { text: 'x', requestId: rid() })).body.error).toBe('chat-unavailable');
  });

  it('a retried requestId gets the stored answer and is delivered once; a different payload is refused', async () => {
    const c = setup();
    const id = rid();
    const a = await chat(c, { text: 'once', requestId: id });
    const b = await chat(c, { text: 'once', requestId: id });
    expect(b.status).toBe(200);
    expect(b.body).toEqual(a.body);
    expect(c.spies.routed).toHaveLength(1);
    expect((await chat(c, { text: 'other', requestId: id })).body.error).toBe('request-id-reused');
  });

  it('two simultaneous identical requests: one delivery, one 202', async () => {
    const c = setup({ deliverDelayMs: 150 });
    const id = rid();
    const [a, b] = await Promise.all([chat(c, { text: 'race', requestId: id }), chat(c, { text: 'race', requestId: id })]);
    expect([a.status, b.status].sort()).toEqual([200, 202]);
    expect(c.spies.routed).toHaveLength(1);
  });

  it('an emergency stop from the app reaches the sentinel intercept once', async () => {
    const c = setup({ sentinel: 'kill' });
    const id = rid();
    const [a, b] = await Promise.all([chat(c, { text: 'stop everything', requestId: id }), chat(c, { text: 'stop everything', requestId: id })]);
    expect([a.status, b.status]).toContain(200);
    const ok = a.status === 200 ? a : b;
    expect(ok.body.outcome).toBe('sentinel-kill');
    expect(c.spies.killed).toEqual(['sess-a']);
    expect(c.spies.routed).toHaveLength(0);
  });

  it('a delivery failure after the core started is outcome-unknown and never re-run', async () => {
    const c = setup({ deliverThrows: true });
    const id = rid();
    const a = await chat(c, { text: 'maybe', requestId: id });
    expect(a.status).toBe(409);
    expect(a.body.error).toBe('outcome-unknown');
    const b = await chat(c, { text: 'maybe', requestId: id });
    expect(b.body.error).toBe('outcome-unknown');
    expect(c.spies.logged).toHaveLength(1); // the core ran once
  });

  it('a paste that typed nothing is told to the app as not delivered, once, and nothing is mirrored', async () => {
    const c = setup();
    const { paste, notices } = realHandOver(c, { alive: true, paste: false, nothingTyped: true });
    const id = rid();
    const a = await chat(c, { text: 'water the roses', requestId: id });
    expect(a.status, JSON.stringify(a.body)).toBe(409);
    expect(a.body).toMatchObject({ error: 'not-delivered', deliveryState: 'refused' });
    expect(a.body.detail).toContain('did not reach the agent');
    expect((await chat(c, { text: 'water the roses', requestId: id })).body).toEqual(a.body);
    expect(paste).toHaveBeenCalledTimes(2); // one more try because nothing was typed; the repeated request adds none
    expect(c.spies.mirrors).toHaveLength(0);
    expect(notices).toHaveLength(1); // the notice in the conversation stays as it was
  });

  it('a session that cannot start is told to the app as not delivered', async () => {
    const c = setup();
    const { spawn } = realHandOver(c, { spawn: async () => { throw new Error('Session limit (3) reached'); } });
    const a = await chat(c, { text: 'water the roses', requestId: rid() });
    expect(a.status, JSON.stringify(a.body)).toBe(409);
    expect(a.body.error).toBe('not-delivered');
    expect(spawn).toHaveBeenCalledOnce();
  });

  it('a paste or a first message that may have landed stays unclear and is never typed again', async () => {
    const c = setup();
    const { paste } = realHandOver(c, { alive: true, paste: false });
    const id = rid();
    expect((await chat(c, { text: 'maybe', requestId: id })).body.error).toBe('outcome-unknown');
    expect((await chat(c, { text: 'maybe', requestId: id })).body.error).toBe('outcome-unknown');
    expect(paste).toHaveBeenCalledOnce();
    const first = setup();
    realHandOver(first, { spawn: async (...a: unknown[]) => {
      (a[2] as { onFirstMessage(p: Promise<void>): void }).onFirstMessage(Promise.reject(Object.assign(new Error('unsettled'), { code: 'initial-message-unsettled' })));
      return 'sess-new';
    } });
    expect((await chat(first, { text: 'maybe', requestId: rid() })).body.error).toBe('outcome-unknown');
  });

  it('a message in line behind another reads its own end: submitted, or unclear when the session was replaced', async () => {
    const c = setup({ answerMs: 40 });
    const ends: Array<(ok: boolean) => void> = [];
    const { paste, started } = realHandOver(c, { alive: true, pane: () => new Promise<void>((done, fail) => { ends.push((ok) => (ok ? done() : fail(new Error('replaced')))); }) });
    started();
    const ids = [rid(), rid(), rid()];
    const said = ['first', 'second', 'third'];
    // The first one is still being submitted; the two behind it are accepted, but nothing of them was typed yet.
    for (const [i, text] of said.entries()) expect((await chat(c, { text, requestId: ids[i] })).status, text).toBe(202);
    const now = async (i: number) => { const r = await chat(c, { text: said[i], requestId: ids[i] }); return r.body.error ?? r.body.outcome ?? r.body.state; };
    ends[0]!(true);
    await vi.waitFor(async () => expect([await now(0), await now(1)]).toEqual(['delivered', 'in-progress']));
    ends[1]!(true);
    await vi.waitFor(async () => expect([await now(1), await now(2)]).toEqual(['delivered', 'in-progress']));
    ends[2]!(false);
    await vi.waitFor(async () => expect(await now(2)).toBe('outcome-unknown'));
    expect(paste).toHaveBeenCalledTimes(3); // never typed again
  });

  it('kept for later without the app\'s own store is unclear, never delivered', async () => {
    const c = setup();
    c.ctx.telegram!.onTopicMessage = async () => 'queued';
    const id = rid();
    expect((await chat(c, { text: 'water the roses', requestId: id })).body.error).toBe('outcome-unknown');
    expect((await chat(c, { text: 'water the roses', requestId: id })).body.error).toBe('outcome-unknown');
  });

  it('a copy to Telegram that hangs does not hide a delivery that is known', async () => {
    const c = setup({ answerMs: 40 });
    realHandOver(c, { alive: true });
    let sent!: () => void;
    c.ctx.telegram!.sendToTopic = (() => new Promise((r) => { sent = () => r({ messageId: 1 }); })) as never;
    const a = await Promise.race([chat(c, { text: 'water the roses', requestId: rid() }), new Promise<null>((r) => { setTimeout(() => r(null), 2_000); })]); // fixed-wait-ok: an upper bound for the red case, never waited out when it passes
    sent();
    expect([a?.status, a?.body.outcome]).toEqual([200, 'delivered']);
  });

  it('a delivered message and a command that was carried out read delivered, as before', async () => {
    const c = setup();
    const { paste } = realHandOver(c, { alive: true });
    expect((await chat(c, { text: 'water the roses', requestId: rid() })).body).toMatchObject({ ok: true, outcome: 'delivered', mirrored: true });
    expect((await chat(c, { text: '/status', requestId: rid() })).body).toMatchObject({ ok: true, outcome: 'delivered' });
    expect(paste).toHaveBeenCalledOnce();
  });

  it('a slow start answers in time, leaves the conversation free, and the same request then reads the result', async () => {
    const c = setup({ answerMs: 40, sentinel: 'kill' });
    let typed!: () => void;
    const { spawn, tg, paste, started } = realHandOver(c, { spawn: async (...a: unknown[]) => {
      (a[2] as { onFirstMessage(p: Promise<void>): void }).onFirstMessage(new Promise((r) => { typed = r; }));
      return 'sess-new';
    } });
    const id = rid();
    expect((await chat(c, { text: 'water the roses', requestId: id })).status).toBe(202);
    // The start itself is over: the session is known, so the next message goes to it and is not turned away.
    expect(tg.registerTopicSession).toHaveBeenCalledOnce();
    started();
    tg.getSessionForTopic = () => 'sess-new';
    expect((await chat(c, { text: 'and the lawn', requestId: rid() })).body.outcome).toBe('delivered');
    expect(paste).toHaveBeenCalledOnce();
    // A stop does not wait behind it.
    expect((await chat(c, { text: 'stop everything', requestId: rid() })).body.outcome).toBe('sentinel-kill');
    typed();
    await vi.waitFor(async () => expect((await chat(c, { text: 'water the roses', requestId: id })).body).toMatchObject({ ok: true, outcome: 'delivered' }));
    expect(spawn).toHaveBeenCalledOnce();
  });

  it('a core failure after the history row is outcome-unknown, never released for a resend', async () => {
    const c = setup({ noRouting: true });
    const id = rid();
    const a = await chat(c, { text: 'nowhere to go', requestId: id });
    expect(a.status).toBe(409);
    expect(a.body.error).toBe('outcome-unknown');
    expect((await chat(c, { text: 'nowhere to go', requestId: id })).body.error).toBe('outcome-unknown');
    expect(c.spies.logged).toHaveLength(1);
  });

  it('refuses invites, /desktop codes and credential-shaped text with nothing logged, and the id stays usable', async () => {
    const c = setup();
    const id = rid();
    expect((await chat(c, { text: 'tlinv1:abcDEF123.ghiJKL456', requestId: id })).body.error).toBe('not-from-the-app');
    expect((await chat(c, { text: '/desktop abc 123456', requestId: rid() })).body.error).toBe('not-from-the-app');
    const cred = await chat(c, { text: `key ghp_${'a'.repeat(36)}`, requestId: rid() });
    expect(cred.status).toBe(422);
    expect(cred.body.error).toBe('credential-refused');
    expect(c.spies.logged).toHaveLength(0);
    expect(c.spies.routed).toHaveLength(0);
    expect((await chat(c, { text: 'fine now', requestId: id })).status).toBe(200);
  });

  it('bearer → 403; unknown topic → 404; bad request id → 400; old id → 400; gate off → 503; not serving → 409', async () => {
    const c = setup();
    expect((await request(c.app).post(`/mobile/chat/${TOPIC}`).set('Authorization', 'Bearer tok-1').send({ text: 'x', requestId: rid() })).body.error).toBe('operator-device-required');
    expect((await chat(c, { text: 'x', requestId: rid() }, 999)).status).toBe(404);
    expect((await chat(c, { text: 'x', requestId: 'nope' })).status).toBe(400);
    expect((await chat(c, { text: 'x', requestId: rid(Date.now() - 25 * 3600_000) })).body.error).toBe('request-id-too-old');
    expect((await chat(setup({ chatEnabled: false }), { text: 'x', requestId: rid() })).status).toBe(503);
    const off = setup({ lease: { held: false }, waitMs: 35 });
    const r = await chat(off, { text: 'x', requestId: rid() });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('not-serving');
    expect(off.spies.logged).toHaveLength(0);
  });

  it('audits the observed lease reason on a new signed refusal without recording private input', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const c = setup({ lease: { held: false }, waitMs: 35, leaseFreshness: () => ({ verdict: 'renewal-lapsed', ttlMs: 60_000, msSinceConfirmedRenewal: 60_100, secret: 'private-extra' }) });
      const r = await chat(c, { text: 'private-input', requestId: rid() });
      expect(r.status).toBe(409);
      expect(r.body.error).toBe('not-serving');
      const lines = log.mock.calls.map(([line]) => String(line)).filter((line) => line.includes('mobile-chat-not-serving'));
      expect(lines).toHaveLength(1);
      const row = JSON.parse(lines[0]);
      expect(row).toMatchObject({ kind: 'mobile-chat-not-serving', sample: 'after-refusal', observedLeaseVerdict: 'renewal-lapsed', ttlMs: 60_000, msSinceConfirmedRenewal: 60_100 });
      expect(Number.isFinite(Date.parse(row.at))).toBe(true);
      expect(lines[0]).not.toContain('private');
      expect(lines[0]).not.toContain(c.deviceId);
      expect(c.spies.logged).toHaveLength(0);
      expect(c.spies.routed).toHaveLength(0);
    } finally { log.mockRestore(); }
  });

  it('preserves the refusal when diagnostics fail and emits no refusal audit for successful replays', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const off = setup({ lease: { held: false }, waitMs: 35, leaseFreshness: () => { throw new Error('private-diagnostic-error'); } });
      expect((await chat(off, { text: 'private-input', requestId: rid() })).status).toBe(409);
      const lines = () => log.mock.calls.map(([line]) => String(line)).filter((line) => line.includes('mobile-chat-not-serving'));
      expect(JSON.parse(lines()[0]).observedLeaseVerdict).toBe('unavailable');
      const c = setup();
      const id = rid();
      expect((await chat(c, { text: 'kept', requestId: id })).status).toBe(200);
      c.lease.held = false;
      expect((await chat(c, { text: 'kept', requestId: id })).status).toBe(200);
      expect(lines()).toHaveLength(1);
    } finally { log.mockRestore(); }
  });

  it('a recorded request answers its stored result even after the lease moved', async () => {
    const c = setup();
    const id = rid();
    expect((await chat(c, { text: 'kept', requestId: id })).status).toBe(200);
    c.lease.held = false;
    expect((await chat(c, { text: 'kept', requestId: id })).status).toBe(200);
  });

  it('a mirror failure still delivers, with mirrored: false', async () => {
    const c = setup({ mirrorFails: true });
    const r = await chat(c, { text: 'no mirror', requestId: rid() });
    expect(r.body).toMatchObject({ outcome: 'delivered', mirrored: false });
    expect(c.spies.routed).toHaveLength(1);
  });

  it('20 messages per minute per device, then 429', async () => {
    const c = setup();
    for (let i = 0; i < 20; i++) expect((await chat(c, { text: `m${i}`, requestId: rid() })).status).toBe(200);
    expect((await chat(c, { text: 'one more', requestId: rid() })).status).toBe(429);
  });

  it('the lifeline path is unchanged: still binds the operator and stamps viaLifeline', async () => {
    const c = setup();
    const r = await request(c.app).post('/internal/telegram-forward').set('Authorization', 'Bearer tok-1')
      .send({ topicId: TOPIC, text: 'from telegram', fromUserId: OWNER, fromFirstName: 'Justin', messageId: 77 });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true, forwarded: true });
    expect(c.spies.routed[0]!.metadata).toMatchObject({ viaLifeline: true, telegramMessageId: '77' });
    expect(c.spies.routed[0]!.metadata.viaMobileDevice).toBeUndefined();
    expect(c.spies.logged[0]).toMatchObject({ forwarded: false });
    expect(c.spies.logged[0]!.via).toBeUndefined();
  });

  it('history ?scope=pool merges machines, one row per event, and lists an unreachable machine', async () => {
    const peer = express();
    peer.get('/telegram/topics/:id/messages', (_req, res) => {
      res.json({ messages: [
        { messageId: 5, text: 'from the app', fromUser: true, timestamp: '2026-10-31T10:00:00.000Z', eventId: 'mobile:d:1', via: 'mobile-device' },
        { messageId: 9, text: 'reply on the peer', fromUser: false, timestamp: '2026-10-31T10:01:00.000Z' },
      ] });
    });
    const server = await new Promise<import('node:http').Server>((r) => { const sv = peer.listen(0, '127.0.0.1', () => r(sv)); });
    try {
      const port = (server.address() as { port: number }).port;
      const c = setup({ peerUrl: `http://127.0.0.1:${port}`, history: [
        { messageId: 2 ** 52 + 1, text: 'from the app', fromUser: true, timestamp: '2026-10-31T10:00:00.000Z', eventId: 'mobile:d:1', via: 'mobile-device' },
      ] });
      const r = await request(c.app).get(`/telegram/topics/${TOPIC}/messages?scope=pool`).set('Authorization', 'Bearer tok-1');
      expect(r.status).toBe(200);
      expect(r.body.messages.map((m: { text: string; machine: string }) => `${m.machine}:${m.text}`)).toEqual(['m_self:from the app', 'm_peer:reply on the peer']);
      expect(r.body.pool.failed).toEqual([]);
      const dead = setup({ peerUrl: 'http://127.0.0.1:1' });
      const d = await request(dead.app).get(`/telegram/topics/${TOPIC}/messages?scope=pool`).set('Authorization', 'Bearer tok-1');
      expect(d.body.pool.failed[0].machineId).toBe('m_peer');
    } finally { server.close(); }
  });
});
