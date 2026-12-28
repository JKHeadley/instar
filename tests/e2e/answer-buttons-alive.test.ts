/**
 * A question goes out through the real reply route and the real adapter with its answers as buttons, and the owner's tap,
 * forwarded by the lifeline, reaches the conversation as a typed message. Only Telegram's network is replaced.
 * Named faults: a tap that reaches nobody but reads as answered, one that counts twice or after a restart, one that counts for
 * another person, a dead button on an open question, a message held back because of its buttons, and buttons reported on a
 * message another machine sent without them.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER, LIFELINE_INGRESS_CALLER_HEADER, LIFELINE_INGRESS_CALLER_SERVER_SELF } from '../../src/core/LifelineIngressSecret.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import type { Message } from '../../src/core/types.js';

const OWNER = 555001, GROUP = -1001234567890, TOPIC = 42, AUTH = 'answers-token';
let tmp: string; let stateDir: string; let app: express.Express; let n: number;
let calls: Array<{ m: string; p: Record<string, any> }>; let heard: Message[]; let broken: boolean; let refused: string[]; let tg: TelegramAdapter;

function boot(): void {
  tg = new TelegramAdapter({ token: '99:test', chatId: String(GROUP), ownerUserId: OWNER, authorizedUserIds: [OWNER] } as never, stateDir);
  (tg as unknown as { apiCall: unknown }).apiCall = async (m: string, p: Record<string, unknown>) => { calls.push({ m, p }); if (refused.includes(m)) throw new Error('(400) refused'); return { message_id: m === 'sendMessage' ? 700 + n++ : 1 }; };
  tg.onTopicMessage = (m) => { if (broken) throw new Error('no way through'); heard.push(m); };
  app = express(); app.use(express.json());
  app.use('/', createRoutes({
    config: { projectName: 'answers', projectDir: tmp, stateDir, port: 0, authToken: AUTH, messaging: [{ type: 'telegram', config: { chatId: String(GROUP) } }], sessions: {}, scheduler: {} },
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
afterEach(() => { ProcessIntegrity.reset(); SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/e2e/answer-buttons-alive.test.ts' }); });

async function ask(text: string, metadata?: Record<string, unknown>) {
  const r = await request(app).post(`/telegram/reply/${TOPIC}`).set('Authorization', `Bearer ${AUTH}`).send({ text, ...(metadata ? { metadata } : {}) });
  const sent = calls.filter((c) => c.m === 'sendMessage').at(-1)?.p;
  return { r, id: r.body.messageId as number, text, rows: sent?.reply_markup?.inline_keyboard as Array<Array<{ text: string; callback_data: string }>> | undefined };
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

describe('answers as buttons', () => {
  it('the tap arrives as the typed answer to that question, and the message shows it', async () => {
    const q = await ask(LAMP);
    expect(q.rows).toEqual([[{ text: 'yes, buy it', callback_data: 'qa:0' }], [{ text: 'no', callback_data: 'qa:1' }]]);
    expect(q.r.body.answers).toEqual(['yes, buy it', 'no']);
    expect((await tap(q, 'yes, buy it')).body).toEqual({ ok: true, answerTap: 'delivered' });
    expect(heard.map((m) => [m.content, m.metadata?.telegramUserId, m.metadata?.replyToMessageId, m.metadata?.forwarded])).toEqual([['yes, buy it', OWNER, q.id, false]]);
    expect(toast()).toBe('You answered: yes, buy it');
    expect(calls.at(-1)).toMatchObject({ m: 'editMessageText', p: { message_id: q.id, text: `${LAMP}\n\nYou answered: yes, buy it`, reply_markup: { inline_keyboard: [] } } });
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
    expect(toast()).toBe('Your answer did not get through. Please type it, or tap again.');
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
    expect(heard.map((m) => m.content)).toEqual(['The boat is late today', 'Done!', 'no']);
  });

  it('a typed answer after a newer question leaves the older one its buttons', async () => {
    const one = await ask(LAMP);
    await ask('Shall I paint the door too?');
    await typed('no');
    expect(calls.filter((c) => c.m.startsWith('editMessage'))).toEqual([]);
    expect((await tap(one, 'yes, buy it')).body.answerTap).toBe('delivered');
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

  it('answers that do not fit on buttons never hold the message', async () => {
    const q = await ask(LAMP, { answers: ['/new', 'no'] });
    expect(q.r.status).toBe(200);
    expect(q.rows).toBeUndefined();
    expect(q.r.body).toMatchObject({ answers: [], answersNote: expect.stringContaining('do not fit on buttons') });
  });
});
