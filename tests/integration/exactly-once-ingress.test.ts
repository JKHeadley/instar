/**
 * Integration: the exactly-once ingress gate on /internal/telegram-forward
 * (spec §8 G3a), through the REAL route handler (createRoutes) + a REAL
 * MessageProcessingLedger, with a fake Telegram adapter for routing.
 *
 * Both sides of every boundary:
 *   - flag dark (no ledger) → every forward routes (byte-for-byte old behavior)
 *   - first forward → routes + claims the event (processing)
 *   - duplicate while in flight → DROPPED (not routed), ok+deduped
 *   - duplicate after the reply committed → DROPPED (already-replied)
 *   - FAIL-OPEN: a ledger that throws never blocks delivery
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRoutes } from '../../src/server/routes.js';
import type { RouteContext } from '../../src/server/routes.js';
import { MessageProcessingLedger } from '../../src/messaging/MessageProcessingLedger.js';
import { dedupeKeyFor, decideIngress, commitInboundReply, HandoverMemory } from '../../src/messaging/ingressDedup.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER } from '../../src/core/LifelineIngressSecret.js';
import { MessageSentinel } from '../../src/core/MessageSentinel.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const AUTH = 'test-auth-token-deadbeef';
const TOPIC = 13481;
const SELF = 'm_self';
const PEER = 'm_peer';

interface Spies { routed: string[]; }
interface OwnershipOpts { self?: string | null; ownerOf?: (topic: string) => string | null; }

function buildContext(
  stateDir: string,
  ledger: MessageProcessingLedger | null,
  spies: Spies,
  ownership: OwnershipOpts = {},
): RouteContext {
  return {
    config: {
      projectName: 'test-project',
      projectDir: path.dirname(stateDir),
      stateDir,
      port: 0,
      authToken: AUTH,
      multiMachine: { maxProcessingMs: 5 * 60_000 },
    } as never,
    sessionManager: {
      listRunningSessions: () => [],
      clearInjectionTracker: () => {},
    } as never,
    sentinel: undefined,
    state: { getJobState: () => null, getSession: () => null, queryEvents: () => [] } as never,
    scheduler: null,
    telegram: {
      onTopicMessage: (m: { content: string }) => { spies.routed.push(m.content); },
      logInboundMessage: () => {},
    } as never,
    coordinator: { getLeaseEpoch: () => 1 } as never,
    sessionOwnershipRegistry: ownership.ownerOf ? { ownerOf: ownership.ownerOf } as never : null,
    meshSelfId: ownership.self ?? null,
    messageLedger: ledger,
    currentInboundByTopic: ledger ? new Map<string, string>() : null,
    relationships: null, feedback: null, dispatches: null, updateChecker: null,
    autoUpdater: null, autoDispatcher: null, quotaTracker: null, publisher: null,
    viewer: null, tunnel: null, evolution: null, watchdog: null, triageNurse: null,
    topicMemory: null, discoveryEvaluator: null,
    startTime: new Date(),
  } as never;
}

function app(ctx: RouteContext): express.Express {
  const a = express();
  a.use(express.json());
  a.use('/', createRoutes(ctx));
  return a;
}

function forward(a: express.Express, messageId: number, text = 'hello'): Promise<request.Response> {
  return request(a)
    .post('/internal/telegram-forward')
    .set('Authorization', `Bearer ${AUTH}`)
    .send({ topicId: TOPIC, text, fromUserId: 1, fromUsername: 't', fromFirstName: 'T', messageId });
}

describe('/internal/telegram-forward — exactly-once ingress gate', () => {
  let tmpDir: string;
  let stateDir: string;
  let spies: Spies;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exactly-once-test-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    ProcessIntegrity.reset();
    ProcessIntegrity.initialize('1.3.19', null);
    spies = { routed: [] };
  });

  afterEach(() => {
    ProcessIntegrity.reset();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'exactly-once-test:cleanup' });
  });

  it('DARK (no ledger): every forward routes — unchanged behavior', async () => {
    const a = app(buildContext(stateDir, null, spies));
    expect((await forward(a, 1)).body).toMatchObject({ ok: true, forwarded: true });
    expect((await forward(a, 1)).body).toMatchObject({ ok: true, forwarded: true });
    expect(spies.routed).toHaveLength(2); // both delivered (no dedup when dark)
  });

  it('first forward routes + claims; a rapid duplicate is DROPPED (in-flight)', async () => {
    const led = MessageProcessingLedger.openMemory();
    const a = app(buildContext(stateDir, led, spies));

    const r1 = await forward(a, 42);
    expect(r1.body).toMatchObject({ ok: true, forwarded: true });
    expect(spies.routed).toEqual(['hello']);
    expect(led.get(dedupeKeyFor('telegram', TOPIC, 42))!.state).toBe('processing');

    const r2 = await forward(a, 42); // same messageId → duplicate while still processing
    expect(r2.body).toMatchObject({ ok: true, deduped: true, reason: 'in-flight' });
    expect(spies.routed).toEqual(['hello']); // NOT routed a second time
  });

  it('a duplicate AFTER the reply committed is DROPPED (already-replied)', async () => {
    const led = MessageProcessingLedger.openMemory();
    // Pre-seed: the event was received + replied (as the outbound path would).
    const key = dedupeKeyFor('telegram', TOPIC, 77);
    decideIngress(led, key, { platform: 'telegram', topic: String(TOPIC), epoch: 1, maxProcessingMs: 300_000 });
    commitInboundReply(led, key, 1);

    const a = app(buildContext(stateDir, led, spies));
    const r = await forward(a, 77);
    expect(r.body).toMatchObject({ ok: true, deduped: true, reason: 'already-replied' });
    expect(spies.routed).toHaveLength(0); // never re-delivered
  });

  it.each([true, false])('preserves stop and ordinary dedup with the sentinel enabled=%s', async (enabled) => {
    const ledger = MessageProcessingLedger.openMemory();
    const ctx = buildContext(stateDir, ledger, spies);
    const killed: string[] = [];
    const judged: string[] = [];
    if (enabled) {
      ctx.sentinel = new MessageSentinel({
        judgeEmergencyStop: async (message) => {
          judged.push(message);
          return false;
        },
      });
    }
    Object.assign(ctx.telegram!, {
      getVerifiedOwner: () => 1,
      matchesStopSource: (chatId: number, topicId: number) => chatId === -1001 && topicId === TOPIC,
      getSessionForTopic: () => 'worker',
      onSentinelKillSession: (sessionName: string) => { killed.push(sessionName); return true; },
      sendToTopic: async () => ({ messageId: 1, topicId: TOPIC }),
    });

    const secret = ensureLifelineIngressSecret(stateDir);
    const a = app(ctx);
    const timestamp = new Date().toISOString();
    const deliver = (messageId: number, text: string) => request(a)
      .post('/internal/telegram-forward')
      .set('Authorization', `Bearer ${AUTH}`)
      .set(LIFELINE_SECRET_HEADER, secret)
      .send({ topicId: TOPIC, text, fromUserId: 1, messageId, sourceChatId: -1001, stopProofVersion: 1, timestamp });

    expect((await deliver(42, 'hello')).body).toMatchObject({ ok: true, forwarded: true });
    expect((await deliver(42, 'hello')).body).toMatchObject({ ok: true, deduped: true, reason: 'in-flight' });
    commitInboundReply(ledger, dedupeKeyFor('telegram', TOPIC, 42), 1);
    expect((await deliver(42, 'hello')).body).toMatchObject({ ok: true, deduped: true, reason: 'already-replied' });
    expect(judged.includes('hello')).toBe(enabled);

    // The ordinary ingress ledger would drop this ID. Stop has its own custody.
    const stopKey = dedupeKeyFor('telegram', TOPIC, 43);
    decideIngress(ledger, stopKey, { platform: 'telegram', topic: String(TOPIC), epoch: 1, maxProcessingMs: 300_000 });
    commitInboundReply(ledger, stopKey, 2);
    expect((await deliver(43, '/stop')).body).toMatchObject({ ok: true, sentinel: 'emergency-stop', killed: true });
    expect((await deliver(43, '/stop')).body).toMatchObject({ ok: true, sentinel: 'emergency-stop', killed: true });
    expect(killed).toEqual(['worker']);
    expect(spies.routed).toEqual(['hello']);
    expect(judged).not.toContain('/stop');
  });

  it('FAIL-OPEN: a throwing ledger never blocks delivery', async () => {
    const throwingLedger = {
      record: () => { throw new Error('ledger boom'); },
      get: () => null,
    } as unknown as MessageProcessingLedger;
    const a = app(buildContext(stateDir, throwingLedger, spies));
    const r = await forward(a, 5);
    expect(r.body).toMatchObject({ ok: true, forwarded: true }); // delivered despite gate error
    expect(spies.routed).toEqual(['hello']);
  });

  describe('ownership claim order (Addendum 2)', () => {
    it('owner path claims and routes when this machine owns the topic', async () => {
      const led = MessageProcessingLedger.openMemory();
      const a = app(buildContext(stateDir, led, spies, { self: SELF, ownerOf: () => SELF }));

      const r = await forward(a, 801, 'owner hello');

      expect(r.body).toMatchObject({ ok: true, forwarded: true });
      expect(spies.routed).toEqual(['owner hello']);
      expect(led.get(dedupeKeyFor('telegram', TOPIC, 801))!.state).toBe('processing');
    });

    it('non-owner does NOT write a local ledger row', async () => {
      const led = MessageProcessingLedger.openMemory();
      const a = app(buildContext(stateDir, led, spies, { self: SELF, ownerOf: () => PEER }));

      const r = await forward(a, 802, 'relay only');

      expect(r.body).toMatchObject({ ok: true, forwarded: true });
      expect(led.get(dedupeKeyFor('telegram', TOPIC, 802))).toBeNull();
    });

    it('non-owner STILL ROUTES after skipping the local claim', async () => {
      const led = MessageProcessingLedger.openMemory();
      const a = app(buildContext(stateDir, led, spies, { self: SELF, ownerOf: () => PEER }));

      const r = await forward(a, 803, 'must relay');

      expect(r.body).toMatchObject({ ok: true, forwarded: true });
      expect(spies.routed).toEqual(['must relay']);
    });

    it('owner duplicate redelivery still dedupes at-most-once', async () => {
      const led = MessageProcessingLedger.openMemory();
      const a = app(buildContext(stateDir, led, spies, { self: SELF, ownerOf: () => SELF }));

      const r1 = await forward(a, 804, 'dedupe me');
      expect(r1.body).toMatchObject({ ok: true, forwarded: true });

      const r2 = await forward(a, 804, 'dedupe me');
      expect(r2.body).toMatchObject({ ok: true, deduped: true, reason: 'in-flight' });
      expect(spies.routed).toEqual(['dedupe me']);
      expect(led.get(dedupeKeyFor('telegram', TOPIC, 804))!.state).toBe('processing');
    });
  });
});

/**
 * One message, sent twice by the lifeline: the first forward carries the update number, the replay
 * from its queue only the message number. Seven messages were handled twice this way
 * between 25 November and 22 December 2026.
 */
describe('/internal/telegram-forward — one key per message', () => {
  let tmpDir: string;
  let stateDir: string;
  let spies: Spies;
  const key = (id: number) => dedupeKeyFor('telegram', TOPIC, id);

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'one-key-test-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    ProcessIntegrity.reset();
    ProcessIntegrity.initialize('1.3.19', null);
    spies = { routed: [] };
  });
  afterEach(() => {
    ProcessIntegrity.reset();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'one-key-test:cleanup' });
  });

  const send = (a: express.Express, body: Record<string, unknown>) => request(a)
    .post('/internal/telegram-forward').set('Authorization', `Bearer ${AUTH}`)
    .send({ topicId: TOPIC, fromUserId: 1, fromFirstName: 'T', ...body });

  it('a replay without the update number is the same message: handled once', async () => {
    const led = MessageProcessingLedger.openMemory();
    const a = app(buildContext(stateDir, led, spies));
    expect((await send(a, { text: 'hi', messageId: 5001, updateId: 900005001 })).body).toMatchObject({ forwarded: true });
    expect((await send(a, { text: 'hi', messageId: 5001 })).body).toMatchObject({ ok: true, deduped: true });
    expect(spies.routed).toEqual(['hi']);
    expect(led.get(key(5001))!.state).toBe('processing');
  });

  it('is handled once also when another machine owns the topic and nothing is booked here', async () => {
    const led = MessageProcessingLedger.openMemory();
    const a = app(buildContext(stateDir, led, spies, { self: SELF, ownerOf: () => PEER }));
    await send(a, { text: 'relay', messageId: 11, updateId: 900000001 });
    expect((await send(a, { text: 'relay', messageId: 11 })).body).toMatchObject({ deduped: true });
    expect(spies.routed).toEqual(['relay']);
    expect(led.get(key(11))).toBeNull();
  });

  it('a hand-over that threw is handled again, also when a reply to another message marked it answered', async () => {
    const led = MessageProcessingLedger.openMemory();
    const ctx = buildContext(stateDir, led, spies);
    let fail = true;
    Object.assign(ctx.telegram!, { onTopicMessage: (m: { content: string }) => {
      if (m.content === 'second' && fail) throw new Error('not attached yet');
      spies.routed.push(m.content);
    } });
    const a = app(ctx);
    await send(a, { text: 'first', messageId: 21, updateId: 900000021 });
    expect((await send(a, { text: 'second', messageId: 22, updateId: 900000022 })).status).toBe(500);
    commitInboundReply(led, key(22), 1); // the reply to the first one marks the newest row
    fail = false;
    expect((await send(a, { text: 'second', messageId: 22 })).body).toMatchObject({ forwarded: true });
    expect(spies.routed).toEqual(['first', 'second']);
    expect((await send(a, { text: 'second', messageId: 22 })).body).toMatchObject({ deduped: true });
  });

  it('a reply does not mark a message that was never handed over: its replay reaches a new server', async () => {
    const led = MessageProcessingLedger.openMemory();
    const ctx = buildContext(stateDir, led, spies);
    Object.assign(ctx.telegram!, {
      onTopicMessage: (m: { content: string }) => {
        if (m.content === 'second') throw new Error('not attached yet');
        spies.routed.push(m.content);
      },
      sendToTopic: async () => ({ messageId: 900, topicId: TOPIC }),
    });
    const a = app(ctx);
    const reply = () => request(a).post(`/telegram/reply/${TOPIC}`).set('Authorization', `Bearer ${AUTH}`).send({ text: 'answer to the first' });
    await send(a, { text: 'first', messageId: 25, updateId: 900000025 });
    await send(a, { text: 'second', messageId: 26, updateId: 900000026 });
    expect((await reply()).status).toBe(200);
    expect(led.get(key(26))!.state).toBe('processing');
    const restarted = app(buildContext(stateDir, led, spies));
    expect((await send(restarted, { text: 'second', messageId: 26 })).body).toMatchObject({ forwarded: true });
    expect(spies.routed).toEqual(['first', 'second']);
  });

  it('a 503 after booking (no routing yet) is handled again', async () => {
    const led = MessageProcessingLedger.openMemory();
    const ctx = buildContext(stateDir, led, spies);
    const telegram = ctx.telegram;
    const sessions = ctx.sessionManager;
    Object.assign(ctx, { telegram: null, sessionManager: null });
    // As on a real server at its start: Telegram is set up, its adapter is not attached yet.
    Object.assign(ctx.config, { messaging: [{ type: 'telegram', enabled: true }] });
    const a = app(ctx);
    expect((await send(a, { text: 'early', messageId: 31, updateId: 900000031 })).status).toBe(503);
    expect(led.get(key(31))!.state).toBe('processing');
    Object.assign(ctx, { telegram, sessionManager: sessions });
    expect((await send(a, { text: 'early', messageId: 31 })).body).toMatchObject({ forwarded: true });
    expect(spies.routed).toEqual(['early']);
  });

  it('a new server handles what the old one booked and never handed over, with a fresh start time', async () => {
    const led = MessageProcessingLedger.openMemory();
    decideIngress(led, key(41), { platform: 'telegram', topic: String(TOPIC), epoch: 1, maxProcessingMs: 300_000 });
    const a = app(buildContext(stateDir, led, spies));
    expect((await send(a, { text: 'after restart', messageId: 41 })).body).toMatchObject({ forwarded: true });
    expect(spies.routed).toEqual(['after restart']);
    expect(led.get(key(41))!.attempts).toBe(2);
  });

  it('the number 0 is never a key: two such messages are both handled', async () => {
    const a = app(buildContext(stateDir, MessageProcessingLedger.openMemory(), spies));
    await send(a, { text: 'one', messageId: 0, timestamp: '2026-12-24T18:00:00.000Z' });
    await send(a, { text: 'two', messageId: 0, timestamp: '2026-12-24T18:00:05.000Z' });
    expect(spies.routed).toEqual(['one', 'two']);
  });

  it('two different messages in one topic are both handled', async () => {
    const a = app(buildContext(stateDir, MessageProcessingLedger.openMemory(), spies));
    await send(a, { text: 'same words', messageId: 51, updateId: 900000051 });
    await send(a, { text: 'same words', messageId: 52, updateId: 900000052 });
    expect(spies.routed).toHaveLength(2);
  });
});

describe('HandoverMemory', () => {
  const answer = () => ({ statusCode: 200, json: (b?: unknown) => b });

  it('is working until the answer is written, even when the caller has hung up', () => {
    const mem = new HandoverMemory();
    const res = answer(); // no socket and no finish event at all
    mem.track('k', res, () => 0);
    expect(mem.ask('k', 300_000, 24_000)).toBe('working');
    res.json({ ok: true, forwarded: true });
    expect(mem.ask('k', 300_000, 25_000)).toBe('handed-over');
  });

  it('an error answer, a refused hand-over and a hung request all count as failed', () => {
    const mem = new HandoverMemory();
    const a = answer(); mem.track('a', a); a.statusCode = 503; a.json({ error: 'x' });
    const b = answer(); mem.track('b', b); b.json({ ok: false, error: 'injection-failed' });
    mem.track('c', answer(), () => 0);
    expect([mem.ask('a', 1), mem.ask('b', 1), mem.ask('c', 300_000, 300_001)]).toEqual(['failed', 'failed', 'failed']);
    expect(mem.ask('unknown', 1)).toBeNull();
  });
});

/**
 * Wiring-integrity: the gate must sit BEFORE routing and AFTER the sentinel
 * intercept on the forward path (a duplicate must be dropped before it reaches
 * the session, but emergency-stop must never be deduped away).
 */
describe('/internal/telegram-forward — exactly-once wiring integrity', () => {
  it('the dedup gate is between the sentinel intercept and the routing call', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'server', 'routes.ts'), 'utf-8');
    // The forward route's body is the shared inbound handler (mobile-operator-chat §2.2).
    const fwdIdx = src.indexOf('const telegramForwardHandler = async');
    // operator-channel-sacred (topic 28130): the forward path now decides the
    // inbound disposition via decideInboundDisposition (which consults the
    // sentinel) instead of the old raw `sentinel.classify` — the dedup gate
    // must still sit AFTER that decision so an emergency-stop is never deduped.
    expect(fwdIdx).toBeGreaterThan(-1);
    const handler = src.slice(fwdIdx);
    const sentinelIdx = handler.search(/ctx\.sentinel(?:\?\.|\.)decideInboundDisposition\s*\(/);
    const gateIdx = handler.indexOf('decideIngress(ctx.messageLedger');
    const routeIdx = handler.indexOf('ctx.telegram.onTopicMessage(message)');
    expect(sentinelIdx).toBeGreaterThan(-1);       // sentinel disposition is on the forward path
    expect(gateIdx).toBeGreaterThan(-1);
    expect(gateIdx).toBeGreaterThan(sentinelIdx);  // gate AFTER sentinel (stop never deduped)
    expect(gateIdx).toBeLessThan(routeIdx);        // gate BEFORE routing (dup never reaches session)
  });
});
