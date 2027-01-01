/**
 * dedup-held-not-delivered — full HTTP send path (/telegram/reply) through the
 * real origin boot and routes.
 *
 * 2026-09-27 (Mac Studio, topic 102965): a reply held with 409
 * `destination-not-authorized` (or `transport-acceptance-unknown`) left its
 * content reservation live, so the resend of the identical text answered
 * "NOT SENT — suppressed duplicate … already delivered" for a message the user
 * never received. Only a platform-accepted send may suppress an identical one.
 * Only the Telegram wire is injected; the lease is a toggle.
 *
 * The same path carries a pairing question: the server adds its button message while the reply that
 * holds the invitation is still being handled, and the duplicate check must not take it for the reply.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { writeFile } from 'node:fs/promises';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { TelegramOriginHoldError } from '../../src/messaging/telegram-origin/types.js';
import { bootTelegramOrigin } from '../../src/messaging/telegram-origin/TelegramOriginBoot.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { createRoutes } from '../../src/server/routes.js';
import type { OriginSessionLifecycle } from '../../src/messaging/telegram-origin/OriginSessionRegistry.js';
import { originLeaseDependencyFixture } from '../helpers/originLeaseDependency.js';
import { compileOriginWorker } from '../helpers/telegramOriginStore.js';
import { waitForOriginDisplayReady } from '../helpers/telegramOriginReady.js';
import { createInvite, inviteMessage } from '../../src/threadline/PairingInvite.js';
import { OWN_AGENT_BUTTON, OWN_AGENT_PROMPT } from '../../src/threadline/PairingInviteTelegram.js';

let worker: URL;
beforeAll(async () => { worker = await compileOriginWorker(); });
const cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  try {
    for (const close of cleanup.splice(0).reverse()) await close();
  } finally {
    vi.unstubAllGlobals();
  }
}, 30_000);

const TEXT = 'Here is the full answer to your question about the release, with the verification results.';

async function replyApp(extra: { config?: object; ctx?: object } = {}) {
  const lease = await originLeaseDependencyFixture();
  cleanup.push(lease.close);
  const gate = { holds: true };
  const telegramConfig = { token: '123:dedup-held-fixture', chatId: '-100123', messageOrigin: { display: { enabled: false } } };
  const config = { projectDir: lease.root, stateDir: lease.stateDir, projectName: 'echo', port: 0, authToken: 'fixture-auth',
    messaging: [{ type: 'telegram', enabled: true, config: telegramConfig }], ...extra.config };
  await writeFile(path.join(lease.stateDir, 'config.json'), JSON.stringify(config));
  let lifecycle: OriginSessionLifecycle | undefined;
  const boot = await bootTelegramOrigin({ config: config as never, token: telegramConfig.token, workerUrl: worker,
    noticeOwner: true, holdsLease: () => gate.holds, isSessionLive: () => true,
    attachSessionLifecycle: value => { lifecycle = value; }, diagnoseUnknown: async () => undefined, onNoticeState: () => undefined });
  cleanup.push(() => boot.close());
  const token = await lifecycle!.issue({ sessionId: 'session', harnessId: 'codex-cli', projectDir: lease.root, configuredModel: 'fixture-model' });
  const telegram = new TelegramAdapter(telegramConfig, lease.stateDir, { suppressLifelineAutoCreate: true });
  const app = express(); app.use(express.json());
  app.use((req, res, next) => { if (req.get('Authorization') !== 'Bearer fixture-auth') { res.sendStatus(401); return; } next(); });
  app.use(createRoutes({ state: { getSession: () => undefined }, config, telegramOrigin: boot.runtime, telegram, sessionManager: { clearInjectionTracker: () => undefined }, ...extra.ctx } as never));
  await waitForOriginDisplayReady(boot.runtime, { chatId: '-100123', topicId: '42' });
  let messageId = 10;
  const wire = vi.fn(async (_url?: unknown, _init?: RequestInit) => new Response(JSON.stringify({ ok: true, result: { message_id: messageId++, chat: { id: -100123 }, message_thread_id: 42 } })));
  vi.stubGlobal('fetch', wire);
  const reply = (text = TEXT) => request(app).post('/telegram/reply/42').set('Authorization', 'Bearer fixture-auth')
    .set('X-Instar-Origin-Session', token).send({ text });
  return { gate, wire, reply, telegram };
}

describe('a held Telegram reply does not count as already delivered', () => {
  it('releases the text and delivery id when the sender has already closed', async () => {
    const { telegram, reply } = await replyApp();
    const send = vi.spyOn(telegram, 'sendToTopic')
      .mockRejectedValueOnce(new TelegramOriginHoldError('unregistered-credential-owner'))
      .mockResolvedValue({ topicId: 42, messageId: 27 });
    const deliveryId = crypto.randomUUID();
    const post = () => reply().set('X-Instar-DeliveryId', deliveryId);
    expect((await post()).status).toBe(503);
    expect((await post()).body).toMatchObject({ ok: true, messageId: 27 });
    expect((await post()).body).toEqual({ ok: true, topicId: 42, idempotent: true });
    expect(send).toHaveBeenCalledTimes(2);
  }, 60_000);

  it('does not retry the whole reply if the owner disappears after one send', async () => {
    const { telegram, reply, wire } = await replyApp();
    const send = telegram.sendToTopic.bind(telegram);
    vi.spyOn(telegram, 'sendToTopic').mockImplementationOnce(async (...args) => {
      await send(...args);
      throw new TelegramOriginHoldError('unregistered-credential-owner');
    });
    const result = await reply();
    expect(wire).toHaveBeenCalledOnce();
    expect(result.status).toBe(409);
    expect(result.body).toMatchObject({ reason: 'unregistered-credential-owner', operationId: null, retryable: false });
  }, 60_000);

  it('keeps existing operations, uncertain outcomes and other holds out of the retry queue', async () => {
    const { telegram, reply } = await replyApp();
    const send = vi.spyOn(telegram, 'sendToTopic');
    const id = crypto.randomUUID();
    for (const hold of [
      new TelegramOriginHoldError('unregistered-credential-owner', id),
      new TelegramOriginHoldError('unregistered-credential-owner', null, 'outcome-unknown'),
      new TelegramOriginHoldError('destination-not-authorized'),
    ]) {
      send.mockRejectedValueOnce(hold);
      const result = await reply();
      expect(result.status).toBe(409);
      expect(result.body).toEqual({ error: 'telegram-origin-held', reason: hold.reason, outcome: hold.outcome,
        operationId: hold.operationId, retryable: false,
        ...(hold.operationId ? { checkOutcome: `/telegram/origins/operations/${id}/outcome` } : {}) });
    }
  }, 60_000);

  it('keeps the careful answer when the message record is not running', async () => {
    const { telegram, reply } = await replyApp({ ctx: { telegramOrigin: undefined } });
    vi.spyOn(telegram, 'sendToTopic').mockRejectedValueOnce(new TelegramOriginHoldError('unregistered-credential-owner'));
    const result = await reply();
    expect(result.status).toBe(409);
    expect(result.body).toMatchObject({ reason: 'unregistered-credential-owner', retryable: false });
  }, 60_000);

  it('held (lease-not-held: the lease gate refused), then the identical resend goes out; a genuine repeat is still suppressed', async () => {
    const { gate, wire, reply } = await replyApp();
    gate.holds = false;
    const held = await reply();
    expect(held.status, JSON.stringify(held.body)).toBe(409);
    expect(held.body).toMatchObject({ error: 'telegram-origin-held', reason: 'lease-not-held' });
    expect(wire).not.toHaveBeenCalled();

    gate.holds = true;
    const resend = await reply();
    expect(resend.status, JSON.stringify(resend.body)).toBe(200);
    expect(resend.body.suppressedDuplicate).toBeUndefined();
    expect(wire).toHaveBeenCalledOnce();

    const repeat = await reply();
    expect(repeat.status).toBe(200);
    expect(repeat.body).toMatchObject({ suppressedDuplicate: true });
    expect(wire).toHaveBeenCalledOnce();
  }, 60_000);

  it('outcome-unknown transport failure, then the identical resend goes out', async () => {
    const { wire, reply } = await replyApp();
    wire.mockRejectedValueOnce(new Error('socket hang up'));
    const unknown = await reply();
    expect(unknown.status, JSON.stringify(unknown.body)).toBe(409);
    expect(unknown.body).toMatchObject({ reason: 'transport-acceptance-unknown', outcome: 'outcome-unknown' });

    const resend = await reply();
    expect(resend.status, JSON.stringify(resend.body)).toBe(200);
    expect(resend.body.suppressedDuplicate).toBeUndefined();
    expect(wire).toHaveBeenCalledTimes(2);
  }, 60_000);
});

describe('a pairing question sent while the reply with its invitation is handled', () => {
  const invite = () => createInvite({ identityPubHex: crypto.randomBytes(32).toString('hex'), owner: 'Robin', agent: 'Heron' });
  async function pairingApp() {
    const invites = [invite(), invite()];
    const flow = { receiveInvite: async () => ({ ok: false, reason: 'not used here' }), listPendingAccepts: () => [], preauthorizeFinish: () => ({ ok: true }) };
    const app = await replyApp({ config: { developmentAgent: true }, ctx: { pairingInvites: { flow, handshake: flow, events: new EventEmitter(),
      store: { list: () => [], getInternal: (iid: string) => invites.find(i => i.iid === iid) && { state: 'open', exp: invites.find(i => i.iid === iid)!.exp } } } } });
    const questions = () => app.wire.mock.calls.map(([, init]) => JSON.parse(String(init?.body)) as { text: string; reply_markup?: { inline_keyboard: Array<Array<{ text: string; callback_data: string }>> } })
      .filter(body => body.text.includes(OWN_AGENT_PROMPT)).map(body => body.reply_markup!.inline_keyboard[0][0]);
    return { ...app, invites, questions };
  }

  it('an invitation posted in a reply is followed by its button', async () => {
    const { invites, reply, questions } = await pairingApp();
    expect((await reply(`Send this to the other agent: ${inviteMessage(invites[0])}`)).status).toBe(200);
    await vi.waitFor(() => expect(questions()).toHaveLength(1), { timeout: 20_000 });
  }, 60_000);

  it('a second, different invitation within minutes gets its own button too', async () => {
    const { invites, reply, questions } = await pairingApp();
    expect((await reply(`Send this to the other agent: ${inviteMessage(invites[0])}`)).status).toBe(200);
    await vi.waitFor(() => expect(questions()).toHaveLength(1), { timeout: 20_000 });
    expect((await reply(`And this one to the next agent: ${inviteMessage(invites[1])}`)).status).toBe(200);
    await vi.waitFor(() => expect(questions()).toHaveLength(2), { timeout: 20_000 });
    expect(questions().map(b => b.text)).toEqual([OWN_AGENT_BUTTON, OWN_AGENT_BUTTON]);
    expect(questions()[0].callback_data).not.toBe(questions()[1].callback_data);
  }, 90_000);

  it('the very same question twice stands in the topic once and counts as sent', async () => {
    const { telegram, questions } = await pairingApp();
    const same = [{ text: OWN_AGENT_BUTTON, data: `pi:${'a1'.repeat(12)}` }];
    expect(await telegram.sendPairingPrompt(42, OWN_AGENT_PROMPT, same)).not.toBeNull();
    expect(await telegram.sendPairingPrompt(42, OWN_AGENT_PROMPT, same)).not.toBeNull();
    expect(questions()).toHaveLength(1);
  }, 60_000);
});
