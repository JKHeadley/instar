/**
 * A question goes out through the real reply route and the real adapter with its answers as buttons, and the owner's tap,
 * forwarded by the lifeline, reaches the conversation as a typed message. Only Telegram's network is replaced.
 * Named faults: a tap that reaches nobody but reads as answered, one that counts twice or after a restart, one that counts for
 * another person, a dead button on an open question, a message held back because of its buttons, and buttons reported on a
 * message another machine sent without them.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import { execFile } from 'node:child_process';
import { relayOutbound, isRelayRefusal } from '../../src/core/TelegramRelay.js';
import { planBotOrigin } from '../../src/messaging/telegram-origin/OriginBotPlanner.js';
import { resolveOriginDisplay } from '../../src/messaging/telegram-origin/OriginPresentation.js';
import { relayedMessageParams } from '../../src/messaging/telegram-origin/OriginMeshRelay.js';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER, LIFELINE_INGRESS_CALLER_HEADER, LIFELINE_INGRESS_CALLER_SERVER_SELF } from '../../src/core/LifelineIngressSecret.js';
import { NotificationSelectivityGate } from '../../src/messaging/NotificationSelectivityGate.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import * as agyWiring from '../../src/commands/antigravityWiring.js';
import { wireTelegramRouting } from '../../src/commands/server.js';
import type { Message } from '../../src/core/types.js';

vi.mock('../../src/core/IdentityRenderer.js', async (original) => ({
  ...await original<typeof import('../../src/core/IdentityRenderer.js')>(),
  ensureFrameworkIdentityFile: () => null,
}));
vi.mock('../../src/messaging/shared/telegramInboundFiles.js', async (original) => ({
  ...await original<typeof import('../../src/messaging/shared/telegramInboundFiles.js')>(),
  getTelegramInboundDir: () => stateDir,
}));

const OWNER = 555001, GROUP = -1001234567890, TOPIC = 42, AUTH = 'answers-token';
let tmp: string; let stateDir: string; let app: express.Express; let n: number;
let calls: Array<{ m: string; p: Record<string, any> }>; let heard: Message[]; let broken: boolean; let refused: string[]; let tg: TelegramAdapter;

const teamReply = vi.fn();
function boot(checkPush = false): void {
  teamReply.mockClear();
  tg = new TelegramAdapter({ token: '99:test', chatId: String(GROUP), answerTimeZone: 'UTC', ownerUserId: OWNER, authorizedUserIds: [OWNER] } as never, stateDir);
  (tg as unknown as { apiCall: unknown }).apiCall = async (m: string, p: Record<string, unknown>) => { calls.push({ m, p }); if (refused.includes(m)) throw new Error('(400) refused'); return { message_id: m === 'sendMessage' ? 700 + n++ : 1 }; };
  tg.onTopicMessage = async (m) => { if (broken) return 'failed' as const; heard.push(m); return 'delivered' as const; };
  app = express(); app.use(express.json());
  app.use('/', createRoutes({
    config: { projectName: 'answers', projectDir: tmp, stateDir, port: 0, authToken: AUTH, messaging: [{ type: 'telegram', config: { chatId: String(GROUP) } }], sessions: {}, scheduler: {} },
    ...(checkPush ? { mobilePairingService: { teamTopicReply: teamReply, teamLog: () => null, teamOn: () => false } } : {}),
    sessionManager: { listRunningSessions: () => [], clearInjectionTracker: () => {}, isSessionAlive: () => false },
    state: { getJobState: () => null, getSession: () => null, queryEvents: () => [] }, telegram: tg, startTime: new Date(),
  } as unknown as RouteContext));
}
beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'answer-buttons-'))); stateDir = path.join(tmp, '.instar'); fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.3.500', null);
  n = 0; calls = []; heard = []; broken = false; refused = []; boot();
});
afterEach(() => { vi.restoreAllMocks(); ProcessIntegrity.reset(); SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/e2e/answer-buttons-alive.test.ts' }); });

async function ask(text: string, metadata?: Record<string, unknown>) {
  const r = await request(app).post(`/telegram/reply/${TOPIC}`).set('Authorization', `Bearer ${AUTH}`).send({ text, ...(metadata ? { metadata } : {}) });
  const sent = calls.filter((c) => c.m === 'sendMessage').at(-1)?.p;
  return { r, id: r.body.messageId as number, text: String(sent?.text ?? text), rows: sent?.reply_markup?.inline_keyboard as Array<Array<{ text: string; callback_data: string }>> | undefined };
}
type Asked = Awaited<ReturnType<typeof ask>>;
function tap(q: Asked, word: string, over: Record<string, unknown> = {}, self = false) {
  let r = request(app).post('/internal/telegram-callback').set('Authorization', `Bearer ${AUTH}`).set(LIFELINE_SECRET_HEADER, ensureLifelineIngressSecret(stateDir));
  if (self) r = r.set(LIFELINE_INGRESS_CALLER_HEADER, LIFELINE_INGRESS_CALLER_SERVER_SELF);
  return r.send({ callbackQueryId: `q${n++}`, data: q.rows!.flat().find((b) => b.text === word)!.callback_data, fromUserId: OWNER, fromIsBot: false, chatId: GROUP, chatType: 'supergroup',
    topicId: TOPIC, messageId: q.id, card: { text: q.text, entities: [], rows: q.rows }, ...over });
}
const typed = (text: string, over: Record<string, unknown> = {}) => request(app).post('/internal/telegram-forward').set('Authorization', `Bearer ${AUTH}`).set(LIFELINE_SECRET_HEADER, ensureLifelineIngressSecret(stateDir))
  .send({ topicId: TOPIC, text, fromUserId: OWNER, fromFirstName: 'Robin', messageId: 900 + n++, sourceChatId: GROUP, sourceChatType: 'supergroup', ...over });
const toast = () => calls.filter((c) => c.m === 'answerCallbackQuery').at(-1)?.p.text;
const CLOSED = 'This question was already answered, so nothing changed. You can still type.';
const LAMP = 'The old lamp broke.\n\nWhat I need from you\nBuy a new lamp? Reply "yes, buy it" or "no".';

function routeToSession(live: boolean, injectTelegramMessage = vi.fn(() => true)) {
  vi.spyOn(tg, 'getSessionForTopic').mockReturnValue(live ? 'test-session' : null);
  vi.spyOn(tg, 'getTopicName').mockReturnValue('Garden');
  vi.spyOn(tg, 'trackMessageInjection').mockImplementation(() => {});
  const spawnInteractiveSession = vi.fn(async (_input: string, _name: string, _options: unknown) => { throw new Error('Session limit (3) reached'); });
  wireTelegramRouting(tg, {
    isSessionAlive: () => live, requiresCodexGenerationRespawn: () => false,
    registerMemoryInboundFile: (key: string, file: string) => {
      expect(key).toBe(`telegram:${TOPIC}`);
      expect(path.dirname(file)).toBe(stateDir);
      expect(fs.statSync(file).size).toBeGreaterThan(500);
    },
    injectTelegramMessage, spawnInteractiveSession,
  } as never);
  return { injectTelegramMessage, spawnInteractiveSession };
}

describe('quiet progress notes', () => {
  const sent = () => calls.filter(c => c.m === 'sendMessage').map(c => c.p);
  beforeEach(async () => { await tg.buildLatestEntryIndex(); });

  // Use the real script with this suite's route and adapter. The older endpoint
  // understands only text, so it drops all new metadata before delivery.
  async function runScript(note: string, quiet: boolean, older = false) {
    boot(true);
    await tg.buildLatestEntryIndex();
    const entry = express();
    let raw = '';
    entry.post('/telegram/reply/:id', express.json({ verify: (_req, _res, buf) => { raw = buf.toString(); } }),
      (req, _res, next) => { if (older) req.body = { text: req.body.text }; next(); });
    entry.use(app);
    const server = await new Promise<import('node:http').Server>((resolve, reject) => {
      const s = entry.listen(0, '127.0.0.1', () => resolve(s));
      s.once('error', reject);
    });
    try {
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw new Error('Missing fixture port');
      const args = [path.resolve('src/templates/scripts/telegram-reply.sh'), ...(quiet ? ['--quiet'] : []), String(TOPIC), note];
      const result = await new Promise<{ ok: boolean; stdout: string }>(resolve => {
        execFile('bash', args, { cwd: tmp, timeout: 25_000, env: { PATH: process.env.PATH, HOME: tmp,
          INSTAR_PORT: String(addr.port), INSTAR_AUTH_TOKEN: AUTH, INSTAR_AGENT_HOME: tmp } },
        (err, stdout) => resolve({ ok: !err, stdout }));
      });
      return { raw, ...result };
    } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
  }

  it('leaves the ordinary request bytes and Telegram sound unchanged', async () => {
    const result = await runScript('The path is clear.', false);
    expect(result.ok).toBe(true);
    expect(result.raw).toBe('{"text": "The path is clear."}');
    expect(sent()).toHaveLength(1);
    expect(sent()[0]).not.toHaveProperty('disable_notification');
    expect(teamReply).toHaveBeenCalledWith(TOPIC);
    await ask('The shed is open.', { quiet: 'true' });
    expect(sent()).toHaveLength(2);
    expect(sent()[1]).not.toHaveProperty('disable_notification');
  }, 35_000);

  it('delivers a quiet script note once and keeps it in topic history', async () => {
    const note = 'The maple has new leaves.';
    expect((await runScript(note, true)).ok).toBe(true);
    expect(sent()).toMatchObject([{ text: note, disable_notification: true }]);
    expect(teamReply).not.toHaveBeenCalled();
    expect(tg.getTopicHistory(TOPIC, 5).map(row => row.text)).toEqual([note]);
  }, 35_000);

  it('delivers once with sound when the older endpoint ignores quiet', async () => {
    const result = await runScript('The cherry tree is growing.', true, true);
    expect(result.ok).toBe(true);
    expect(JSON.parse(result.raw).metadata).toEqual({ quiet: true });
    expect(sent()).toHaveLength(1);
    expect(sent()[0]).not.toHaveProperty('disable_notification');
  }, 35_000);

  it('prints one reason when a question needs sound', async () => {
    const result = await runScript('What I need from you\nPlease pick a fruit.', true);
    expect(result.stdout.split('\n').filter(line => line.includes('sound stayed on'))).toEqual([
      'Telegram sound stayed on because this message asks for an answer.',
    ]);
    expect(sent()).toHaveLength(1);
    expect(sent()[0]).not.toHaveProperty('disable_notification');
  }, 35_000);

  it('keeps every part quiet after a plain retry and a footer split', async () => {
    const network = (tg as unknown as { apiCall: (m: string, p: Record<string, unknown>) => Promise<unknown> });
    vi.spyOn(network, 'apiCall').mockImplementationOnce(async (m, p) => {
      calls.push({ m, p });
      throw new Error('(400) invalid markup');
    });
    const note = 'x'.repeat(4096);
    expect((await ask(note, { quiet: true })).r.status).toBe(200);
    expect(sent()).toHaveLength(2);
    expect(sent()[1]).not.toHaveProperty('parse_mode');
    const evidence = { status: 'configured' as const, value: 'Orchard', reason: null, observedAt: null, sourceEventRef: null };
    const plan = planBotOrigin({ accountId: 'orchard', method: 'sendMessage', params: sent()[1],
      producer: { agentId: 'sprout', agentName: 'Sprout', originMachineId: 'tree', originMachineName: 'Tree',
        producerKind: 'session', producerId: 'garden', sessionId: 'garden', sessionIncarnation: null, turnId: null,
        machine: evidence, harness: evidence, model: evidence, harnessId: null, harnessName: null },
      display: resolveOriginDisplay() });
    expect(plan.children.map(child => JSON.parse(child.request.body).disable_notification)).toEqual([true, true]);
    expect(sent()[0].disable_notification).toBe(true);
  });

  it('keeps a note quiet through the holder route and the origin formatter', async () => {
    const source = tg;
    const sourceApp = app;
    stateDir = path.join(tmp, 'holder', '.instar');
    fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    boot();
    await tg.buildLatestEntryIndex();
    source.holderForwardPolicy = { decide: () => 'forward' };
    let sealed: unknown;
    source.outboundRelay = async (topicId, text, options) => {
      sealed = relayedMessageParams({ topicId, chatId: String(GROUP), text, ...options }).disable_notification;
      const result = await relayOutbound(topicId, text, options, {
        selfMachineId: 'shed', leaseHolder: () => 'garden', peerUrl: () => 'http://garden.invalid',
        timeoutMs: 20_000, authToken: AUTH, fetchImpl: async (_url, init) => {
          const reply = await request(app).post('/telegram/reply/' + topicId).set('Authorization', 'Bearer ' + AUTH)
            .send(JSON.parse(String(init?.body)));
          return new Response(JSON.stringify(reply.body), { status: reply.status });
        },
      });
      if (isRelayRefusal(result)) throw new Error('Holder refused the fixture');
      return result;
    };
    const send = (text: string) => request(sourceApp).post('/telegram/reply/' + TOPIC)
      .set('Authorization', 'Bearer ' + AUTH).send({ text, metadata: { quiet: true } });
    expect((await send('The trays are full.')).status).toBe(200);
    expect(sent()).toMatchObject([{ disable_notification: true }]);
    expect(sealed).toBe(true);
    tg.selectivity = new NotificationSelectivityGate(stateDir, 'garden', () => ({ enabled: false }), () => Date.now());
    tg.selectivity.observeInbound(TOPIC, 91, true);
    expect((await send('The trays are on the shelf.')).body.quietIgnored).toBe('reply');
    expect(sent()).toHaveLength(2);
    expect(sent()[1]).not.toHaveProperty('disable_notification');
  });

  it('keeps questions and health alarms audible and gives the reason', async () => {
    const check = async (note: string, reason: string, extra = {}) => {
      const { r } = await ask(note, { quiet: true, ...extra });
      expect(r.body.quietIgnored).toBe(reason);
      expect(sent().at(-1)).not.toHaveProperty('disable_notification');
    };
    await check('Pick a colour.', 'question', { answers: ['Blue', 'Green'] });
    await check('What I need from you\nPlease pick a tree.', 'question');
    await check('The water tank is leaking.', 'alarm', { messageKind: 'health-alert' });
    expect(sent()).toHaveLength(3);
  });

  it('keeps an unanswered message audible across restart until the person gets a reply', async () => {
    tg.logInboundMessage({ topicId: TOPIC, messageId: 72, text: 'How tall is the fence?',
      timestamp: new Date(Date.now() - 3 * 3_600_000).toISOString(), telegramUserId: OWNER });
    boot();
    await tg.buildLatestEntryIndex();
    expect((await ask('It is two metres tall.', { quiet: true })).r.body.quietIgnored).toBe('reply');
    expect(sent()[0]).not.toHaveProperty('disable_notification');
    await ask('The paint has dried.', { quiet: true });
    expect(sent()[1].disable_notification).toBe(true);
  });

  it('keeps the full answer audible after a short first line', async () => {
    tg.logInboundMessage({ topicId: TOPIC, messageId: 73, text: 'Which gate is open?',
      timestamp: new Date(Date.now() - 60_000).toISOString(), telegramUserId: OWNER });
    await ask('I am looking into it.');
    const log = tg as unknown as { appendToLog: (row: object) => void };
    for (let i = 0; i < 60; i++) {
      log.appendToLog({ messageId: 2000 + i, topicId: TOPIC, text: `Bench ${i} is dry.`, fromUser: false, provenance: 'agent',
        timestamp: new Date().toISOString(), sessionName: null });
    }
    expect((await ask('The north gate is open.', { quiet: true })).r.body.quietIgnored).toBe('reply');
    expect(sent()).toHaveLength(2);
    expect(sent()[1]).not.toHaveProperty('disable_notification');
  });

  it('sends with sound when the server cannot read the topic history', async () => {
    vi.spyOn(tg, 'topicHistoryScan').mockReturnValue(null);
    expect((await ask('The tools are back.', { quiet: true })).r.body.quietIgnored).toBe('unknown');
    expect(sent()).toHaveLength(1);
    expect(sent()[0]).not.toHaveProperty('disable_notification');
  });
});

describe('answers as buttons', () => {
  it('a refused paste keeps the question open across restart and another tap reaches the session once', async () => {
    const q = await ask(LAMP);
    const failed = routeToSession(true, vi.fn(() => false));
    expect((await tap(q, 'no')).body.answerTap).toBe('failed');
    expect(failed.injectTelegramMessage).toHaveBeenCalledOnce();
    expect(failed.injectTelegramMessage.mock.calls[0].at(-1)).toMatchObject({ answerTap: true });
    expect(toast()).toBe("Your tap didn't arrive. Please write your answer.");
    expect(calls.filter(c => c.m === 'sendMessage')).toHaveLength(1);
    expect(calls.some(c => c.m.startsWith('editMessage'))).toBe(false);
    boot();
    const next = routeToSession(true);
    const same = { callbackQueryId: 'one-tap' };
    expect((await tap(q, 'no', same)).body.answerTap).toBe('delivered');
    expect((await tap(q, 'no', same)).body.deduped).toBe(true);
    expect(next.injectTelegramMessage).toHaveBeenCalledOnce();
    expect(toast()).toBe('You answered: no');
  });

  it('a typed message through polling still reaches the live session once', async () => {
    const { injectTelegramMessage } = routeToSession(true);
    const poll = tg as unknown as { processUpdate(update: unknown): Promise<void> };
    await poll.processUpdate({ update_id: 23, message: { message_id: 120, from: { id: OWNER, is_bot: false, first_name: 'Robin' },
      chat: { id: GROUP, type: 'supergroup' }, message_thread_id: TOPIC, date: Math.floor(Date.now() / 1000), text: 'The gate is open' } });
    expect(injectTelegramMessage).toHaveBeenCalledOnce();
  });

  it('a held start is queued for the account reset', async () => {
    const q = await ask(LAMP);
    const held = vi.spyOn(agyWiring, 'agyHeldInCapacityWait').mockResolvedValue(true);
    const { spawnInteractiveSession } = routeToSession(false);
    expect((await tap(q, 'no')).body.answerTap).toBe('queued');
    expect(spawnInteractiveSession).toHaveBeenCalledOnce();
    expect(held).toHaveBeenCalledOnce();
    expect(toast()).toBe("Got your answer. I'll read it soon.");
  });

  it('a remote receipt says only that the answer is on its way', async () => {
    const q = await ask(LAMP);
    tg.onTopicMessage = async () => 'forwarded' as const;
    expect((await tap(q, 'no')).body.answerTap).toBe('forwarded');
    expect(toast()).toBe('Your answer is on its way.');
    expect(calls.at(-1)?.p.text).toBe(LAMP + '\n\nYour answer is on its way.');
    const source = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8');
    const remote = source.split('if (isRemotelyHandled(outcome, _meshSelfId)) {')[1].split('\n        }')[0];
    expect(remote).toContain("return tap ? 'forwarded' : undefined;");
  });

  it('a command already handled before injection is complete', async () => {
    const { injectTelegramMessage } = routeToSession(true);
    vi.spyOn(tg, 'handleCommand').mockResolvedValue(true);
    const handle = tg.onTopicMessage as unknown as (m: Message, tap: boolean) => Promise<unknown>;
    const result = await handle({ id: 'tg-11', userId: String(OWNER), content: '/status',
      channel: { type: 'telegram', identifier: String(TOPIC) }, receivedAt: new Date().toISOString(),
      metadata: { messageThreadId: TOPIC, telegramUserId: OWNER, firstName: 'Robin' } } as Message, true);
    expect(result).toBe('handled');
    expect(injectTelegramMessage).not.toHaveBeenCalled();
  });

  it('a polled tap also waits for the real paste result', async () => {
    const q = await ask(LAMP);
    const { injectTelegramMessage } = routeToSession(true, vi.fn(() => false));
    const poll = tg as unknown as { processUpdate(update: unknown): Promise<void> };
    await poll.processUpdate({ update_id: 22, callback_query: {
      id: 'polled', data: 'qa:1', from: { id: OWNER, is_bot: false, first_name: 'Robin' },
      message: { message_id: q.id, message_thread_id: TOPIC, chat: { id: GROUP, type: 'supergroup' },
        text: q.text, entities: [], reply_markup: { inline_keyboard: q.rows } },
    } });
    expect(injectTelegramMessage).toHaveBeenCalledOnce();
    expect(toast()).toBe("Your tap didn't arrive. Please write your answer.");
    expect(calls.some(c => c.m.startsWith('editMessage'))).toBe(false);
  });

  it('a failed session start returns one failure and leaves both buttons', async () => {
    const q = await ask(LAMP);
    const { spawnInteractiveSession } = routeToSession(false);
    expect((await tap(q, 'no')).body.answerTap).toBe('failed');
    expect(spawnInteractiveSession).toHaveBeenCalledOnce();
    expect(spawnInteractiveSession.mock.calls[0][2]).toMatchObject({ awaitInitialInjection: true, answerTap: true });
    expect(toast()).toBe("Your tap didn't arrive. Please write your answer.");
    expect(calls.some(c => c.m.startsWith('editMessage'))).toBe(false);
  });

  it('a second tap while the first is in flight cannot deliver again and custody is not an answer', async () => {
    const q = await ask(LAMP);
    let finish!: () => void;
    const pending = new Promise<void>(resolve => { finish = resolve; });
    const accept = vi.fn(async () => { await pending; return 'queued' as const; });
    tg.onTopicMessage = accept;
    const first = tap(q, 'no').then(r => r.body.answerTap);
    await vi.waitFor(() => expect(accept).toHaveBeenCalledOnce());
    const second = await tap(q, 'yes, buy it');
    finish();
    expect(await first).toBe('queued');
    expect(second.body.answerTap).toBe('refused');
    expect(accept).toHaveBeenCalledOnce();
    expect(toast()).toBe("Got your answer. I'll read it soon.");
    expect(calls.at(-1)?.p.text).toContain("Got your answer. I'll read it as soon as I'm back.");
    expect(calls.some(c => c.p.text?.includes('You answered:'))).toBe(false);
  });

  function enforcingGate() {
    const gate = new NotificationSelectivityGate(stateDir, 'test', () => ({ enabled: true, dryRun: false }), () => Date.now());
    gate.observeInbound(TOPIC, 111, true);
    tg.selectivity = gate;
    return gate;
  }

  function delayed(q: Asked, callbackQueryId = 'slow') {
    let fail!: () => void;
    const delivery = new Promise<'failed'>(resolve => { fail = () => resolve('failed'); });
    const start = tg.handleAnswerTap({ callbackQueryId, data: 'qa:1', fromUserId: OWNER, fromIsBot: false,
      chatId: GROUP, topicId: TOPIC, messageId: q.id, verified: true,
      message: { text: q.text, reply_markup: { inline_keyboard: q.rows! } } },
      () => delivery);
    return { start, fail };
  }

  it('a refusal at 150 seconds gives one audible failure and leaves the retry open', async () => {
    const q = await ask(LAMP);
    const gate = enforcingGate();
    calls.length = 0;
    vi.useFakeTimers({ now: Date.parse('2026-12-28T05:44:12Z') });
    try {
      const { start, fail } = delayed(q);
      await vi.advanceTimersByTimeAsync(60_000);
      const { now, end } = await start;
      expect(now).toBe('pending');
      expect(calls.filter(c => c.m === 'sendMessage')).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(90_000);
      fail();
      await end;
      const sent = calls.filter(c => c.m === 'sendMessage');
      expect(sent).toHaveLength(1);
      expect(sent[0].p.text).toBe(`Your tap on "no" at 5:44:12 AM didn't arrive. Please tap again or write your answer.`);
      expect(sent[0].p.disable_notification).not.toBe(true);
      expect(gate.store.list()).toHaveLength(0);
      expect(calls.some(c => c.m.startsWith('editMessage'))).toBe(false);
    } finally { vi.useRealTimers(); }
    expect((await tap(q, 'no')).body.answerTap).toBe('delivered');
    expect(heard.map(m => m.content)).toEqual(['no']);
  });

  it('distinct failed taps on the same question each send one notice', async () => {
    const q = await ask(LAMP);
    enforcingGate();
    calls.length = 0;
    vi.useFakeTimers();
    try {
      for (const attempt of [1, 2, 3]) {
        const { start, fail } = delayed(q, 'distinct-' + attempt);
        await vi.advanceTimersByTimeAsync(6000);
        fail();
        await (await start).end;
        expect(calls.filter(c => c.m === 'sendMessage')).toHaveLength(attempt);
      }
    } finally { vi.useRealTimers(); }
  });

  it.each([true, false])('a typed answer during the wait suppresses the late notice (as a reply: %s)', async (reply) => {
    const q = await ask(LAMP);
    if (!reply) await ask('The paint is on its way.');
    const gate = enforcingGate();
    calls.length = 0;
    vi.useFakeTimers();
    try {
      const { start, fail } = delayed(q);
      await vi.advanceTimersByTimeAsync(6000);
      tg.logInboundMessage({ messageId: 113, topicId: TOPIC, text: 'no', telegramUserId: OWNER,
        timestamp: new Date().toISOString(), ...(reply ? { replyToMessageId: q.id } : {}) });
      await vi.advanceTimersByTimeAsync(6000);
      fail();
      await (await start).end;
      expect(calls.some(c => c.m === 'sendMessage')).toBe(false);
      expect(gate.store.list()).toHaveLength(0);
    } finally { vi.useRealTimers(); }
  });

  it.each(['poll', 'forward'])('a late throw before logging a tap gives one notice through %s', async way => {
    const q = await ask(LAMP);
    const gate = enforcingGate();
    calls.length = 0;
    const handle = tg.handleAnswerTap.bind(tg);
    let reject!: (err: Error) => void;
    let entered!: () => void;
    const ready = new Promise<void>(resolve => { entered = resolve; });
    let done!: Promise<unknown>;
    vi.spyOn(tg, 'handleAnswerTap').mockImplementationOnce(async input => {
      const result = await handle(input, () => new Promise((_resolve, fail) => { reject = fail; entered(); }));
      done = result.end;
      return result;
    });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const poll = tg as unknown as { processUpdate(update: unknown): Promise<void> };
      const run = way === 'forward' ? tap(q, 'no', { callbackQueryId: 'forward99' }).then(r => r.body.answerTap) :
        poll.processUpdate({ update_id: 99, callback_query: { id: 'poll99', data: 'qa:1',
          from: { id: OWNER, is_bot: false, first_name: 'Robin' },
          message: { message_id: q.id, message_thread_id: TOPIC, chat: { id: GROUP, type: 'supergroup' },
            text: q.text, entities: [], reply_markup: { inline_keyboard: q.rows } } } });
      await ready;
      await vi.advanceTimersByTimeAsync(5500);
      await run;
      reject(new Error('fixture: failed before logging'));
      await done;
      if (way === 'forward') {
        vi.useRealTimers();
        const retry = await tap(q, 'no', { callbackQueryId: 'forward99' });
        expect(retry.body).toMatchObject({ deduped: true, error: 'callback-previously-failed' });
        expect(tg.handleAnswerTap).toHaveBeenCalledOnce();
      }
      expect(calls.filter(c => c.m === 'sendMessage')).toHaveLength(1);
      expect(gate.store.list()).toHaveLength(0);
    } finally { vi.useRealTimers(); }
  });

  it('five minutes without a result warn once and late success closes the question across restart', async () => {
    const q = await ask(LAMP);
    const gate = enforcingGate();
    const notice = vi.spyOn(tg, 'sendToTopic');
    let release!: () => void;
    const wait = new Promise<void>(resolve => { release = resolve; });
    const deliver = vi.fn(async (a: { messageId: number; text: string }) => {
      tg.logInboundMessage({ messageId: a.messageId, topicId: TOPIC, text: a.text, telegramUserId: OWNER,
        timestamp: new Date().toISOString(), replyToMessageId: q.id });
      await wait;
      return 'delivered' as const;
    });
    vi.useFakeTimers({ now: Date.parse('2026-12-28T05:44:12Z') });
    try {
      const start = tg.handleAnswerTap({ callbackQueryId: 'minute', data: 'qa:1', fromUserId: OWNER,
        fromIsBot: false, chatId: GROUP, topicId: TOPIC, messageId: q.id, verified: true,
        message: { text: q.text, reply_markup: { inline_keyboard: q.rows! } } }, deliver);
      await vi.advanceTimersByTimeAsync(299_999);
      const { end } = await start;
      expect(notice).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(calls.some(c => c.m.startsWith('editMessage'))).toBe(false);
      // The gate reads its evidence asynchronously. Wait for the notice while delivery is still pending.
      expect(await end).toBe('failed');
      expect(notice).toHaveBeenCalledOnce();
      expect(gate.store.list()).toHaveLength(0);
      expect(calls.filter(c => c.m === 'sendMessage' && c.p.text === notice.mock.calls[0][1] && !c.p.disable_notification)).toHaveLength(1);
      expect(notice.mock.calls[0][1]).toBe(`I'm not sure yet that your tap on "no" at 5:44:12 AM arrived. If I don't reply in a few minutes, please write your answer.`);
      release();
      await vi.advanceTimersByTimeAsync(0);
      expect(deliver).toHaveBeenCalledOnce();
      expect(calls.at(-1)?.p.text).toBe(LAMP + '\n\nYou answered: no');
      expect(calls.at(-1)?.p.reply_markup).toEqual({ inline_keyboard: [] });
    } finally { vi.useRealTimers(); }
    expect((await tap(q, 'no')).body.answerTap).toBe('refused');
    boot();
    expect((await tap(q, 'no')).body.answerTap).toBe('refused');
    expect(heard).toEqual([]);
  });

  it('the tap arrives as the typed answer to that question, and the message shows it', async () => {
    const q = await ask(LAMP);
    expect(q.rows).toEqual([[{ text: 'yes, buy it', callback_data: 'qa:0' }], [{ text: 'no', callback_data: 'qa:1' }]]);
    expect(q.text).toBe(LAMP + '\n\nTap an answer, or just write it.');
    expect(q.r.body.answers).toEqual(['yes, buy it', 'no']);
    expect((await tap(q, 'yes, buy it')).body).toEqual({ ok: true, answerTap: 'delivered' });
    expect(heard.map((m) => [m.content, m.metadata?.telegramUserId, m.metadata?.replyToMessageId, m.metadata?.forwarded])).toEqual([['yes, buy it', OWNER, q.id, false]]);
    expect(toast()).toBe('You answered: yes, buy it');
    expect(calls.at(-1)).toMatchObject({ m: 'editMessageText', p: { message_id: q.id, text: `${LAMP}\n\nYou answered: yes, buy it`, reply_markup: { inline_keyboard: [] } } });
  });

  it('one named word gets "Not now" beside it, and its tap arrives like the typed word', async () => {
    const word = 'pay for the seeds';
    const q = await ask(`The garden is quiet.\n\nWhat I need from you\nReply "${word}" once the shop is open.`);
    expect(q.rows?.flat().map((b) => b.text)).toEqual([word, 'Not now']);
    await tap(q, word); await typed(word, { replyToMessageId: q.id });
    const [tapped, written] = heard.map((m) => [m.content, m.userId, m.channel, m.metadata?.telegramUserId, m.metadata?.replyToMessageId, m.metadata?.forwarded]);
    expect(tapped).toEqual(written); expect(tapped[0]).toBe(word);
  });

  it.each<[string, string[]]>([['Paid', ['Paid', 'Not now']], ['yes, do it', ['yes, do it', 'no']], ['Not now', ['Not now']]])('the sender names only "%s": the owner has a clear no to tap', async (word, answers) => {
    const q = await ask('The invoice is open.', { answers: [word] });
    expect(q.rows?.flat().map((b) => b.text)).toEqual(answers);
    expect(q.r.body.answers).toEqual(answers);
    expect((await tap(q, answers.at(-1)!)).body.answerTap).toBe('delivered');
    expect(heard.map((m) => m.content)).toEqual([answers.at(-1)]);
  });

  it('a second tap changes nothing, also after a restart', async () => {
    const q = await ask(LAMP);
    await tap(q, 'no'); await tap(q, 'yes, buy it');
    expect(toast()).toBe(CLOSED);
    boot();
    await tap(q, 'yes, buy it');
    expect(toast()).toBe(CLOSED);
    expect(heard.map((m) => m.content)).toEqual(['no']);
  });

  it.each([
    ['our notice about a failed tap', "Your tap didn't arrive. Please write your answer."],
    ['an ordinary message', 'The paint is on its way.'],
    ['a question without buttons', 'Shall I paint the door too?'],
    ['our notice, as a reply under it', "Your tap didn't arrive. Please write your answer.", true],
  ])('a typed answer after %s: a later tap changes nothing, also after a restart', async (_what, between, reply = false) => {
    const q = await ask(LAMP);
    broken = true;
    expect((await tap(q, 'yes, buy it')).body.answerTap).toBe('failed');
    broken = false;
    const { id } = await ask(between);
    await typed('No.', reply ? { replyToMessageId: id } : {});
    for (const word of ['yes, buy it', 'no']) {
      expect((await tap(q, word)).body.answerTap).toBe('refused');
      expect(toast()).toBe('You already wrote "no", so this tap changed nothing. You can still type.');
      boot();
    }
    expect(heard.map((m) => m.content)).toEqual(['No.']);
    expect(calls.some((c) => c.m.startsWith('editMessage'))).toBe(false);
  });

  it.each([false, true])('a tap after other words arrives together with them, never alone (as a reply under a notice: %s)', async (reply) => {
    const q = await ask(LAMP);
    const { id } = await ask("Your tap didn't arrive. Please write your answer.");
    await typed('no, leave it', reply ? { replyToMessageId: id } : {});
    expect((await tap(q, 'yes, buy it')).body.answerTap).toBe('delivered');
    expect(heard).toHaveLength(2);
    expect(heard[1].content).toMatch(/^\(Button tapped at .+ under that question: "yes, buy it"\. After the question, at .+, the same person wrote: "no, leave it"\. .+ Do not act on the tap alone\.\)$/);
    expect(heard[1].metadata?.replyToMessageId).toBe(q.id);
    expect(toast()).toBe('You answered: yes, buy it');
  });

  it('an answer written under another question leaves the tap on the older one as it is', async () => {
    const one = await ask(LAMP);
    const two = await ask('Move the shelf?', { answers: ['yes', 'no'] });
    await typed('no', { replyToMessageId: two.id });
    expect((await tap(one, 'yes, buy it')).body.answerTap).toBe('delivered');
    expect(heard.map((m) => m.content)).toEqual(['no', 'yes, buy it']);
  });

  it('words typed in another conversation do not count here, and a change of mind after a tap arrives as typed', async () => {
    const q = await ask(LAMP);
    await typed('no', { topicId: TOPIC + 1 });
    expect((await tap(q, 'yes, buy it')).body.answerTap).toBe('delivered');
    await typed('no');
    expect(heard.map((m) => m.content)).toEqual(['no', 'yes, buy it', 'no']);
  });

  it('nobody else answers for the owner, and an unproven tap does not count', async () => {
    const q = await ask(LAMP);
    await tap(q, 'no', { fromUserId: 42 }); expect(toast()).toBe('Only the owner can answer this. Nothing changed.');
    await tap(q, 'no', { fromIsBot: true }); expect(toast()).toBe('Only the owner can answer this. Nothing changed.');
    await tap(q, 'no', {}, true); expect(toast()).toBe('This tap could not be confirmed as coming from Telegram, so nothing changed.');
    expect((await tap(q, 'no', { fromUserId: 42 })).body).toEqual({ ok: false, answerTap: 'refused' });
    expect(heard).toEqual([]);
  });

  it('an answer that does not arrive is not shown as given, and the buttons still work', async () => {
    const q = await ask(LAMP);
    broken = true;
    expect((await tap(q, 'no')).body).toEqual({ ok: false, answerTap: 'failed' });
    expect(toast()).toBe("Your tap didn't arrive. Please write your answer.");
    expect(calls.filter((c) => c.m.startsWith('editMessage'))).toEqual([]);
    broken = false;
    expect((await tap(q, 'no')).body).toEqual({ ok: true, answerTap: 'delivered' });
  });

  it('a question this machine has never seen is open while its buttons stand, and closed once they are gone', async () => {
    const q = await ask(LAMP);
    expect((await tap({ ...q, id: 4242 }, 'no')).body.answerTap).toBe('delivered');
    expect((await tap(q, 'no', { card: { text: q.text, entities: [] } })).body.answerTap).toBe('refused');
    expect(toast()).toBe(CLOSED);
    expect(heard).toHaveLength(1);
  });

  it('other talk leaves the buttons, a typed answer takes them from the newest question only', async () => {
    const one = await ask(LAMP);
    const two = await ask('Take the box out, please.', { answers: ['Done', 'Not now'] });
    const cleared = () => calls.filter((c) => c.m === 'editMessageReplyMarkup').map((c) => c.p.message_id);
    await typed('The boat is late today');
    expect(cleared()).toEqual([]);
    await typed('Done!');
    expect(cleared()).toEqual([two.id]);
    await tap(two, 'Not now');
    expect(toast()).toBe(CLOSED);
    await tap(one, 'no');
    expect(heard.map((m) => m.content)).toEqual(['The boat is late today', 'Done!', expect.stringMatching(/"no".+wrote: "The boat is late today"/)]);
  });

  it('a typed answer takes the buttons away through the real check on outgoing calls', async () => {
    delete (tg as unknown as { apiCall?: unknown }).apiCall; // the adapter's own sending step, down to the network call
    vi.stubGlobal('fetch', vi.fn(async (url: string | URL, init?: RequestInit) => {
      const m = String(url).split('/').at(-1)!;
      calls.push({ m, p: JSON.parse(String(init?.body ?? '{}')) });
      return new Response(JSON.stringify({ ok: true, result: { message_id: m === 'sendMessage' ? 700 + n++ : 1 } }), { status: 200 });
    }));
    try {
      const q = await ask(LAMP);
      expect(q.rows).toBeDefined();
      await typed('no');
      expect(heard.map((m) => m.content)).toEqual(['no']);
      await vi.waitFor(() => expect(calls.filter((c) => c.m === 'editMessageReplyMarkup').map((c) => c.p))
        .toEqual([{ chat_id: String(GROUP), message_id: q.id, reply_markup: { inline_keyboard: [] } }]));
    } finally { vi.unstubAllGlobals(); }
  });

  it('a typed answer after a newer question leaves the older one its buttons', async () => {
    const one = await ask(LAMP);
    await ask('Shall I paint the door too?');
    await typed('no');
    expect(calls.filter((c) => c.m.startsWith('editMessage'))).toEqual([]);
    expect((await tap(one, 'yes, buy it')).body.answerTap).toBe('refused');
    expect(heard.map((m) => m.content)).toEqual(['no']);
  });

  it('a message with no room for the line still loses its buttons', async () => {
    const q = await ask(LAMP);
    refused = ['editMessageText'];
    expect((await tap(q, 'no')).body.answerTap).toBe('delivered');
    expect(calls.at(-1)).toMatchObject({ m: 'editMessageReplyMarkup', p: { message_id: q.id, reply_markup: { inline_keyboard: [] } } });
  });

  it('a late answer that fails, with the message about it failing too, ends quietly as failed', async () => {
    const q = await ask(LAMP);
    let finish: (o: 'failed') => void = () => {};
    vi.useFakeTimers();
    const tapped = await (async () => {
      const started = tg.handleAnswerTap({ callbackQueryId: 'late', data: 'qa:1', fromUserId: OWNER, fromIsBot: false, chatId: GROUP, topicId: TOPIC, messageId: q.id, verified: true,
        message: { text: q.text, reply_markup: { inline_keyboard: q.rows! } } }, () => new Promise((r) => { finish = r; }));
      await vi.advanceTimersByTimeAsync(5_000);
      return started;
    })().finally(() => vi.useRealTimers());
    expect(tapped.now).toBe('pending');
    refused = ['sendMessage'];
    finish('failed');
    await expect(tapped.end).resolves.toBe('failed');
    refused = [];
    expect((await tap(q, 'no')).body.answerTap).toBe('delivered');
  });

  it.each([[true, ['yes, buy it', 'no']], [false, []]] as const)('sent by another machine: the answers go along, and only buttons it put on count (%s)', async (puts, told) => {
    let took: unknown;
    tg.holderForwardPolicy = { decide: () => 'forward' };
    tg.outboundRelay = async (topicId, _text, o) => { took = o?.kindMetadata?.answers; return { messageId: 801, topicId, ...(puts ? { answers: took as string[] } : {}) }; };
    const q = await ask(LAMP);
    expect(took).toEqual(['yes, buy it', 'no']);
    expect(q.r.body).toMatchObject({ messageId: 801, answers: told, ...(puts ? {} : { answersNote: expect.stringContaining('put no answer buttons on it') }) });
    expect(tg.getTopicHistory(TOPIC, 5).at(-1)?.answers).toEqual(puts ? told : undefined);
  });

  it('one named answer leaves for another machine with its clear no, and that machine adds nothing', async () => {
    let took: string[] | undefined;
    tg.holderForwardPolicy = { decide: () => 'forward' };
    tg.outboundRelay = async (topicId, _text, o) => { took = o?.kindMetadata?.answers as string[]; return { messageId: 801, topicId, answers: took }; };
    await ask('The invoice is open.', { answers: ['Paid'] });
    expect(took).toEqual(['Paid', 'Not now']);
    boot();
    expect((await ask('The invoice is open.', { answers: took })).rows?.flat().map((b) => b.text)).toEqual(['Paid', 'Not now']);
  });

  it('answers that do not fit on buttons never hold the message', async () => {
    const q = await ask(LAMP, { answers: ['/new', 'no'] });
    expect(q.r.status).toBe(200);
    expect(q.rows).toBeUndefined();
    expect(q.r.body).toMatchObject({ answers: [], answersNote: expect.stringContaining('do not fit on buttons') });
  });
});
