import express from 'express';
import request from 'supertest';
import { createRoutes } from '../../src/server/routes.js';
import { PendingRelayStore } from '../../src/messaging/pending-relay-store.js';
import { reportSessionDelivery } from '../../src/messaging/telegram-origin/SessionDeliveryReporter.js';
import { answerMarkup } from '../../src/messaging/answerButtons.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { NotificationSelectivityGate, QuietRecordedError, notificationContext, verifiedReplyEnvelope } from '../../src/messaging/NotificationSelectivityGate.js';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import path from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { listenOriginNotices, callOriginNotice } from '../../src/messaging/telegram-origin/OriginNoticeIpc.js';
import { TelegramOriginRuntime } from '../../src/messaging/telegram-origin/TelegramOriginRuntime.js';
import { ORIGIN_CAPACITY_WINDOW_MS } from '../../src/messaging/telegram-origin/OriginEgressCapacity.js';
import type { OriginSessionLifecycle } from '../../src/messaging/telegram-origin/OriginSessionRegistry.js';
import type { OutagePolicyProjection } from '../../src/messaging/telegram-origin/TelegramOriginOutageNotifier.js';
import { RECORDING_OUTAGE_TEXT } from '../../src/messaging/telegram-origin/TelegramOriginOutageNotifier.js';
import { telegramFetch } from '../../src/messaging/telegram-egress.js';
import { hash, compileOriginWorker, temporaryState, allowSlowOriginRecording, SLOW_DISK_STORE_REQUEST_TIMEOUT_MS } from '../helpers/telegramOriginStore.js';
import { captureOriginAttachments } from '../../src/messaging/telegram-origin/OriginMultipart.js';
import { NotificationBatcher } from '../../src/messaging/NotificationBatcher.js';
import { originDeliveryConfirmed } from '../../src/messaging/telegram-origin/OriginDeliveryResolution.js';
import { fixtureOriginContentDedup } from '../helpers/originContentDedup.js';
import { unixSocketPath } from '../../src/core/unixSocketPath.js';
import { readNeverSilentNoticeOutcome } from '../../src/messaging/telegram-origin/OriginDeterministicSend.js';

let worker: URL;
const runtimes: TelegramOriginRuntime[] = [];
const privateKey = generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
function allowFixtureSends(runtime: TelegramOriginRuntime): void {
  allowSlowOriginRecording(runtime.service);
  runtime.attachSendPolicy({ review: async () => ({ ok: true }), authorizeDispatch: () => ({ ok: true }), ...fixtureOriginContentDedup(runtime.options.storage.stateDir, runtime.options.bot.chatId) });
}
beforeAll(async () => { worker = await compileOriginWorker(); });
afterEach(async () => {
  for (const runtime of runtimes.splice(0)) await runtime.close();
  vi.unstubAllGlobals();
});
async function boot(onSessionDeliveryHeld?: import('../../src/messaging/telegram-origin/TelegramOriginRuntime.js').TelegramOriginRuntimeOptions['onSessionDeliveryHeld']) {
  const token = `123:${randomUUID()}`;
  let lifecycle: OriginSessionLifecycle | undefined;
  const policy: OutagePolicyProjection = { alertDestinationId: 'operator-hub', destination: { accountId: 'bot-1', chatId: '-100123', topicId: '7848' }, authorized: true,
    ownershipValid: true, clientPreferences: 'telegram-managed', optedOut: false,
    observerHealthy: true, observedAt: Date.now(), validUntil: Date.now() + 30_000, version: 'authority-1',
    display: { enabled: true, machine: true, harness: true, model: true } };
  const network = vi.fn(async (_url: string, init: RequestInit) => {
    const params = JSON.parse(init.body as string);
    return new Response(JSON.stringify({ ok: true, result: { message_id: 100,
      chat: { id: Number(params.chat_id) }, message_thread_id: Number(params.message_thread_id) } }));
  });
  vi.stubGlobal('fetch', network);
  const runtime = await TelegramOriginRuntime.open({ capacityQuietMs: 0, storage: { stateDir: temporaryState(), agentId: 'echo', requestTimeoutMs: SLOW_DISK_STORE_REQUEST_TIMEOUT_MS },
    identity: { agentId: 'echo', agentName: 'Echo', originMachineId: 'studio', originMachineName: 'Mac Studio' },
    signingKey: { privateKey, keyId: 'studio-1', keyEpoch: 1 }, bot: { token, accountId: 'bot-1' },
    isSessionLive: () => true, attachSessionLifecycle: value => { lifecycle = value; },
    display: () => ({ agent: policy.display }), authorize: () => policy.authorized && policy.ownershipValid,
    diagnoseUnknown: async () => undefined,
    alertDestinations: () => [{ id: 'operator-hub', chatId: '-100123', topicId: '7848' }],
    getAlertPolicy: () => policy, onNoticeState: vi.fn(), workerUrl: worker, onSessionDeliveryHeld,
  });
  allowFixtureSends(runtime); runtimes.push(runtime);
  const send = (topic = 42, capability?: object) => telegramFetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: '-100123', message_thread_id: topic, text: 'Answer being held' }),
  }, capability);
  return { runtime, policy, network, send, lifecycle: lifecycle! };
}
describe('Telegram origin initialization and outage lifecycle', () => {
  it('recovers a reply exactly once when the runtime closes before its first send', async () => {
    const h = await boot();
    h.policy.display.enabled = false;
    const { storage, bot } = h.runtime.options;
    const stateDir = storage.stateDir;
    const session = await h.lifecycle.issue({ sessionId: 'closing', harnessId: 'codex-cli', projectDir: stateDir });
    const config = { token: bot.token!, chatId: h.policy.destination.chatId };
    const telegram = new TelegramAdapter(config, stateDir, { suppressLifelineAutoCreate: true });
    const app = express();
    app.use(express.json());
    app.use(createRoutes({ state: { getSession: () => undefined }, telegramOrigin: h.runtime, telegram,
      config: { projectName: storage.agentId, stateDir, port: 0, messaging: [{ type: 'telegram', enabled: true, config }] },
      sessionManager: { clearInjectionTracker: () => undefined } } as never));
    // Let the route authenticate the request before the shutdown removes the sender.
    const send = telegram.sendToTopic.bind(telegram);
    vi.spyOn(telegram, 'sendToTopic').mockImplementationOnce(async (...args) => {
      await h.runtime.close();
      return send(...args);
    });
    const deliveryId = randomUUID();
    const text = 'The blue sample is ready for inspection.';
    const refusal = await request(app).post('/telegram/reply/42')
      .set('X-Instar-Origin-Session', session).set('X-Instar-DeliveryId', deliveryId).send({ text });
    expect(refusal.status).toBe(503);
    expect(refusal.body).toEqual({ error: 'unregistered-credential-owner', retryable: true,
      message: 'The sender is unavailable. Nothing was sent. The reply can be retried.' });
    expect(h.network).not.toHaveBeenCalled();

    const queue = PendingRelayStore.open(storage.agentId, stateDir);
    try {
      expect(queue.enqueue({ delivery_id: deliveryId, topic_id: 42, text, text_hash: hash(text),
        http_code: refusal.status, error_body: refusal.text, origin_session_digest: hash(session) })).toBe(true);
    } finally { queue.close(); }
    const restarted = await TelegramOriginRuntime.open({ ...h.runtime.options, bot: { ...bot, chatId: config.chatId },
      reviewLegacyRecovery: async () => true });
    runtimes.push(restarted);
    allowFixtureSends(restarted);
    expect((await restarted.recoverHeld()).recovered).toBe(1);
    const audit = await restarted.store.getOperation(`legacy:${deliveryId}`);
    expect(audit?.children[0]).toMatchObject({ deliveryId, state: 'accepted' });
    expect((await restarted.recoverHeld()).processed).toBe(0);
    expect(h.network).toHaveBeenCalledOnce();
    expect(JSON.parse(h.network.mock.calls[0][1].body as string).text).toContain(text);
  }, 90_000);

  it.each(['unknown-outcome', 'admission-unavailable'] as const)('reconciles historical %s without another notice, while preserving live reporting', async failure => {
    const events: Array<'live' | 'scan'> = [];
    let telegram!: TelegramAdapter;
    const sendNotice = vi.fn(async () => new Response('{}'));
    const h = await boot(async entry => {
      await reportSessionDelivery(entry, entry.threadId, { telegram, sendNotice });
      events.push(entry.source);
    });
    telegram = new TelegramAdapter({ token: 'fixture-token', chatId: '-100123' }, temporaryState());
    const hubSend = vi.spyOn(telegram, 'sendToTopic').mockResolvedValue({ messageId: 1, topicId: 7848 });
    const token = await h.lifecycle.issue({ sessionId: 'failed-live-session', harnessId: 'codex-cli', projectDir: temporaryState() });
    h.network.mockRejectedValue(new Error('connection lost after dispatch'));
    if (failure === 'admission-unavailable') vi.spyOn(h.runtime.store, 'admit').mockRejectedValue(new Error('fixture admission unavailable'));
    try {
      await expect(h.runtime.service.runWithSessionToken(token, () => h.send())).rejects.toMatchObject(failure === 'unknown-outcome'
        ? { outcome: 'outcome-unknown' } : { reason: 'execution-admission-unavailable' });
      await vi.waitFor(() => expect(sendNotice).toHaveBeenCalledOnce());
      expect(events).toEqual(['live']);
      // The first hold raises exactly one alert at the operator hub. Asserted here, before any
      // recovery pass, where the count is fixed.
      if (failure === 'admission-unavailable') await vi.waitFor(() => expect(h.network).toHaveBeenCalledOnce());
      hubSend.mockClear(); sendNotice.mockClear();
      await h.runtime.recoverHeld();
      await vi.waitFor(() => expect(events).toContain('scan'));
      expect(sendNotice).not.toHaveBeenCalled(); expect(hubSend).not.toHaveBeenCalled();
      const attempts = h.network.mock.calls.map(call => JSON.parse(call[1].body as string));
      if (failure === 'unknown-outcome') {
        expect(attempts).toHaveLength(1);
        expect(Number(attempts[0].message_thread_id)).toBe(42);
      } else {
        // Admission failure raises the recording alert at the operator hub; it must not become
        // a topic reply. Every attempt is checked for WHERE it went and WHAT it said.
        //
        // After the recovery pass the count is one or two, and both are what the code does
        // today. Recording is healthy here and only `store.admit` fails, so `recoverHeld`
        // confirms recording; if the first alert has finished by then the notifier re-arms a
        // fresh one, and the re-admission that fails again requests it (a second hub alert for
        // the same outage, spaced 100 ms after the first). If the first alert is still in flight
        // the re-arm is skipped and there is one. `toHaveBeenCalledOnce` here therefore passed
        // or failed on timing, and failed unrelated PRs on a loaded machine (3124, 3106).
        // Whether a second alert per recovery pass is wanted is an open product question
        // (feedback fb-de7ee113-bc8). One recovery pass can add at most one, so more than two is
        // a regression either way.
        expect(attempts.length).toBeGreaterThanOrEqual(1);
        expect(attempts.length).toBeLessThanOrEqual(2);
        for (const attempted of attempts) {
          expect(Number(attempted.message_thread_id)).toBe(7848);
          expect(attempted.text).toContain(RECORDING_OUTAGE_TEXT);
        }
      }
    } finally { await telegram.stop(); }
  });

  it.each(['disabled', 'observing', 'classifier-unavailable'] as const)('keeps a job or unknown session failure record-only (%s)', async mode => {
    const events: string[] = [];
    let telegram!: TelegramAdapter;
    const sendNotice = vi.fn(async () => new Response('{}'));
    const h = await boot(async entry => {
      await reportSessionDelivery(entry, entry.threadId, { telegram, sendNotice }); events.push(entry.source);
    });
    telegram = new TelegramAdapter({ token: 'fixture-token', chatId: '-100123' }, temporaryState());
    const hub = vi.spyOn(telegram, 'sendToTopic').mockResolvedValue({ messageId: 1, topicId: 7848 });
    const gate = new NotificationSelectivityGate(h.runtime.options.storage.stateDir, 'studio', () => ({ enabled: mode === 'observing', dryRun: true }));
    h.runtime.service.notificationGate = gate;
    let transportFailed = false;
    h.runtime.service.notificationJobSession = id => {
      if (mode === 'classifier-unavailable' && transportFailed) throw new Error('fixture session registry unavailable');
      return mode !== 'classifier-unavailable' && id === 'background-job';
    };
    const token = await h.lifecycle.issue({ sessionId: 'background-job', harnessId: 'codex-cli', projectDir: temporaryState() });
    h.network.mockImplementation(async () => { transportFailed = true; throw new Error('job reply connection lost after dispatch'); });
    try {
      await expect(h.runtime.service.runWithSessionToken(token, () => h.send())).rejects.toMatchObject({ outcome: 'outcome-unknown' });
      await vi.waitFor(() => expect(events).toEqual(['scan']));
      expect(sendNotice).not.toHaveBeenCalled(); expect(hub).not.toHaveBeenCalled();
      expect(telegram.getAttentionItems('OPEN')).toHaveLength(1);
      expect(h.network).toHaveBeenCalledOnce();
    } finally { await telegram.stop(); await gate.close(); }
  });

  it.each([false, true])('retires old queued delivery notices while recovering the original reply (restart=%s)', async restart => {
    const h = await boot();
    h.runtime.service.registerAutomationProducer('reply-delivery-notice');
    const notice = h.runtime.service.runAsAutomation('reply-delivery-notice', () => h.runtime.service.prepareBot({
      method: 'sendMessage', accountId: 'bot-1', params: { chat_id: '-100123', message_thread_id: 42,
        text: 'A reply I wrote is delayed by a delivery interruption.' } }));
    const token = await h.lifecycle.issue({ sessionId: 'reply-delivery-notice', harnessId: 'codex-cli', projectDir: temporaryState() });
    const original = await h.runtime.service.runWithSessionToken(token, () => h.runtime.service.prepareBot({
      method: 'sendMessage', accountId: 'bot-1', params: { chat_id: '-100123', message_thread_id: 42,
        text: 'The actual requested answer still recovers.' } }));
    await h.runtime.service.admit(notice); await h.runtime.service.admit(original);
    let runtime = h.runtime;
    if (restart) {
      await runtime.close();
      runtime = await TelegramOriginRuntime.open(h.runtime.options);
      allowFixtureSends(runtime); runtimes.push(runtime);
    }
    const result = await runtime.recoverHeld();
    expect(result.recovered).toBe(1);
    expect(h.network).toHaveBeenCalledOnce();
    expect(JSON.parse(h.network.mock.calls[0][1].body as string).text).toContain('The actual requested answer still recovers.');
    expect((await runtime.store.getOperation(notice.record.operationId))?.operation?.state).toBe('suppressed');
    expect((await runtime.store.getOperation(original.record.operationId))?.operation?.state).toBe('accepted');
    await runtime.recoverHeld();
    expect(h.network).toHaveBeenCalledOnce();
  });
  it('leaves the next try of a never-silent notice to its author, who can read what became of the last one', async () => {
    const h = await boot();
    const { runtime } = h, service = runtime.service;
    service.registerAutomationProducer('never-silent-notice');
    const outcome = (sendId: string) => readNeverSilentNoticeOutcome(runtime, 42, sendId);
    const request = { method: 'sendMessage', accountId: 'bot-1', params: { chat_id: '-100123', message_thread_id: 42, text: 'Not answered yet.' } };
    expect(await outcome('n:1')).toEqual({ state: 'not-sent' }); // never recorded: it never left
    const held = service.runAsNumberedAutomation('never-silent-notice', 42, 'n:1', () => service.prepareBot(request));
    await service.admit(held);
    expect(await outcome('n:1')).toEqual({ state: 'pending' });
    expect((await runtime.recoverHeld()).recovered).toBe(0);
    expect(h.network).not.toHaveBeenCalled();
    expect(await outcome('n:1')).toEqual({ state: 'not-sent' });
    await service.runAsNumberedAutomation('never-silent-notice', 42, 'n:2', () => h.send());
    expect(await outcome('n:2')).toEqual({ state: 'delivered', id: '100' });
  });

  it.each(['refused', 'outcome-unknown', 'local-sent'])('withholds an old notice on the forward ladder (%s)', async lastAttempt => {
    const h = await boot();
    h.runtime.service.registerAutomationProducer('reply-delivery-notice');
    const notice = h.runtime.service.runAsAutomation('reply-delivery-notice', () => h.runtime.service.prepareBot({
      method: 'sendMessage', accountId: 'bot-1', executionOwnerMachineId: 'mini',
      params: { chat_id: '-100123', message_thread_id: 42, text: 'Obsolete delivery notice' } }));
    await h.runtime.service.admit(notice);
    const detail = { kind: 'forward-to-holder', text: 'Obsolete delivery notice', chatId: '-100123', topicId: 42,
      lastAttempt, machineId: 'mini', ladder: { attempts: 1, nextAt: Date.now() - 1 } };
    await h.runtime.store.recordOperationState({ operationId: notice.record.operationId, state: 'held',
      holdReason: 'lease-not-held', holdDetail: detail });
    const forward = vi.fn(async () => 'sent' as const);
    h.runtime.options.forwardRecovery = forward;
    expect(await h.runtime.runForwardLadder()).toEqual({ processed: 1, recovered: 0 });
    expect(forward).not.toHaveBeenCalled(); expect(h.network).not.toHaveBeenCalled();
    const audit = await h.runtime.store.getOperation(notice.record.operationId);
    expect(audit?.operation?.state).toBe('held');
    expect(audit?.operation?.holdDetail).toEqual(detail);
  });

  it('leaves a first delivery notice alone while its current admission is still pending', async () => {
    const h = await boot();
    h.runtime.service.registerAutomationProducer('reply-delivery-notice');
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const admit = h.runtime.store.admit.bind(h.runtime.store);
    let admitted = false;
    const held = vi.spyOn(h.runtime.store, 'admit').mockImplementation(async input => {
      const result = await admit(input); admitted = true; await pending; return result;
    });
    const sending = h.runtime.service.runAsAutomation('reply-delivery-notice', () => h.send());
    try {
      await vi.waitFor(() => expect(admitted).toBe(true));
      await h.runtime.recoverHeld();
      expect(h.network).not.toHaveBeenCalled();
      const notice = (await h.runtime.store.listOrigins()).records.find(row => JSON.parse(row.record.envelopeJson).producerId === 'reply-delivery-notice');
      expect(notice?.operation?.state).toBe('admitted');
    } finally { release(); await sending; held.mockRestore(); }
    expect(h.network).toHaveBeenCalledOnce();
  });

  it('preserves an uncertain notice receipt when a stale recovery snapshot races with it', async () => {
    const h = await boot();
    h.runtime.service.registerAutomationProducer('reply-delivery-notice');
    const prepared = vi.spyOn(h.runtime.service, 'prepareBot');
    h.network.mockRejectedValue(new Error('connection lost after notice dispatch'));
    await expect(h.runtime.service.runAsAutomation('reply-delivery-notice', () => h.send()))
      .rejects.toMatchObject({ outcome: 'outcome-unknown' });
    const operation = prepared.mock.results[0].value;
    const stale = vi.spyOn(h.runtime.store, 'takeRecoverableAdmissions').mockResolvedValue([operation.admission]);
    const forget = vi.spyOn(h.runtime.service, 'forgetTerminalHold');
    try {
      await h.runtime.recoverHeld();
      expect((await h.runtime.store.getOperation(operation.record.operationId))?.operation?.state).toBe('outcome-unknown');
      expect(forget).not.toHaveBeenCalled();
      expect(h.network).toHaveBeenCalledOnce();
    } finally { stale.mockRestore(); forget.mockRestore(); prepared.mockRestore(); }
  });

  it.each([71, 72])('the origin sends both late failures when the next tap is on question %i', async second => {
    const h = await boot();
    const dir = h.runtime.options.storage.stateDir;
    const gate = new NotificationSelectivityGate(dir, 'studio', () => ({ enabled: true, dryRun: false }));
    gate.observeInbound(42, 123, true);
    h.runtime.service.notificationGate = gate;
    const telegram = new TelegramAdapter({ token: h.runtime.options.bot.token, chatId: '-100123',
      answerTimeZone: 'UTC', ownerUserId: 555001, authorizedUserIds: [555001] } as never, dir);
    telegram.selectivity = gate;
    telegram.selectivityDelegated = true;
    const pop = vi.spyOn(telegram, 'answerCallback').mockResolvedValue(undefined);
    const route = vi.spyOn(gate, 'route');
    const label = second === 71 ? 'No' : 'No < & * _ 🌱';
    const first = Date.now() - 22_000;
    const times = [first, first + 22_000];
    try {
      for (const [i, at] of times.entries()) {
        let fail!: () => void;
        let tapId!: number;
        const delivery = new Promise<'failed'>(resolve => { fail = () => resolve('failed'); });
        vi.useFakeTimers({ now: at, toFake: ['Date', 'setTimeout', 'clearTimeout'] });
        const question = i === 0 ? 71 : second;
        const started = telegram.handleAnswerTap({ callbackQueryId: 'tap-lost-' + i, data: 'qa:1', fromUserId: 555001,
          fromIsBot: false, chatId: -100123, topicId: 42, messageId: question, verified: true,
          message: { text: question === 71 ? 'Water the fern?' : 'Water the palm?', reply_markup: answerMarkup(['Yes', label]) } },
          answer => { tapId = answer.messageId; return delivery; });
        await vi.advanceTimersByTimeAsync(5100);
        const tap = await started;
        vi.useRealTimers();
        expect(tap.now).toBe('pending');
        expect(pop).toHaveBeenCalledTimes(i + 1);
        gate.observeInbound(42, 124 + i, true);
        fail();
        expect(await tap.end).toBe('failed');
        expect(route.mock.calls.some(call => call[2]?.category === 'message-loss-notice' &&
          call[2]?.sourceContext === 'answer-tap' && call[2]?.inboundMessageId === String(tapId))).toBe(true);
      }
      expect(h.network).toHaveBeenCalledTimes(2);
      for (const [i, [url, init]] of h.network.mock.calls.entries()) {
        expect(url).toContain('/sendMessage');
        const payload = JSON.parse(String(init.body));
        expect(Number(payload.message_thread_id)).toBe(42);
        const time = new Date(times[i]).toLocaleTimeString('en-US', { timeZone: 'UTC' });
        const rendered = second === 71 ? 'No' : 'No &lt; &amp; * _ 🌱';
        expect(payload.parse_mode).toBe('HTML');
        expect(payload.text).toBe(`Your tap on "${rendered}" at ${time} didn't arrive. Please write your answer.\n\nEcho · Mac Studio · automation`);
        expect(payload.disable_notification).not.toBe(true);
      }
      expect(gate.store.list()).toHaveLength(0);
    } finally {
      vi.useRealTimers();
      pop.mockRestore();
      route.mockRestore();
      await telegram.stop();
    }
  });

  it('keeps routine origin egress quiet while a verified late reply reaches the real egress boundary', async () => {
    const h = await boot();
    const gate = new NotificationSelectivityGate(h.runtime.options.storage.stateDir, 'studio', () => ({ enabled: true, dryRun: false }));
    h.runtime.service.notificationGate = gate;
    await expect(h.send()).rejects.toBeInstanceOf(QuietRecordedError);
    expect(h.network).not.toHaveBeenCalled();
    expect(gate.store.list()).toHaveLength(1);
    await notificationContext.run(verifiedReplyEnvelope('fixture-reply-route'), () => h.send());
    expect(h.network).toHaveBeenCalledOnce();
    expect(gate.store.counters().unread).toBe(1);
  });

  it('delivers an unbound automation without unknown footer labels while retaining unknown audit evidence', async () => {
    const h = await boot();
    await h.send();
    const sent = JSON.parse(h.network.mock.calls[0][1].body as string);
    expect(sent.text).toBe('Answer being held\n\nEcho · Mac Studio · automation');
    const rows = (await h.runtime.store.listOrigins()).records;
    const row = rows.find(entry => JSON.parse(entry.record.envelopeJson).destination.topicId === '42')!;
    expect(row.operation?.state).toBe('accepted');
    expect(JSON.parse(row.record.envelopeJson)).toMatchObject({ producerKind: 'server-automation',
      harness: { status: 'unknown', value: null }, model: { status: 'unknown', value: null } });
  });

  it('never recreates a batch operation after ambiguous network acceptance and batcher restart', async () => {
    const h = await boot();
    h.network.mockRejectedValue(new Error('response connection lost after dispatch'));
    const stateDir = h.runtime.options.storage.stateDir;
    const sendFailures: unknown[] = [];
    const create = () => {
      const batcher = new NotificationBatcher();
      batcher.configureBounds({ stateDir });
      batcher.setSendFunction(async () => {
        try { await h.send(); return { messageId: 0 }; }
        catch (error) {
          sendFailures.push(error instanceof Error ? { name: error.name, message: error.message,
            ...error } : error);
          throw error;
        }
      });
      batcher.setOriginDeliveryResolver(id => originDeliveryConfirmed(h.runtime.store, id));
      return batcher;
    };
    let batcher = create();
    await batcher.enqueue({ tier: 'SUMMARY', category: 'system', message: 'Answer being held', topicId: 42, timestamp: new Date() });
    expect(await batcher.flush('SUMMARY')).toBe(0);
    batcher = create();
    expect(await batcher.flush('SUMMARY')).toBe(0);
    expect(await batcher.flush('SUMMARY')).toBe(0);
    expect(h.network, JSON.stringify(sendFailures)).toHaveBeenCalledOnce();
    const page = await h.runtime.store.listOrigins({ topicId: '42' });
    expect(page.records).toHaveLength(1);
    expect(page.records[0].operation?.state).toBe('outcome-unknown');
    expect(batcher.getStats()).toMatchObject({ totalFlushed: 0, originHeldCount: 1 });
  });
  it('reopens a failed spool without replacing healthy canonical custody', async () => {
    const h = await boot(), originalStore = h.runtime.store, originalSpool = h.runtime.spool;
    await originalSpool.close();
    expect(originalSpool.isUnavailable()).toBe(true);
    expect(await h.runtime.recoverHeld()).toEqual({ processed: 0, recovered: 0 });
    expect(h.runtime.store).toBe(originalStore);
    expect(h.runtime.spool).not.toBe(originalSpool);
    expect(h.runtime.spool.isUnavailable()).toBe(false);
    await originalStore.healthTransaction();
  });

  it('keeps a healthy worker alive while a send awaits its receipt during recovery', async () => {
    const h = await boot();
    const originalStore = h.runtime.store, originalSpool = h.runtime.spool;
    let release!: () => void, entered!: () => void;
    const waiting = new Promise<void>(resolve => { entered = resolve; });
    const responseReady = new Promise<void>(resolve => { release = resolve; });
    h.network.mockImplementation(async () => {
      entered(); await responseReady;
      // Browser executors retain their original store through network awaits.
      // This equivalent retained-store access must still work after the drain.
      await originalStore.healthTransaction();
      return new Response(JSON.stringify({ ok: true, result: { message_id: 222,
        chat: { id: -100123 }, message_thread_id: 42 } }));
    });
    const sending = h.send();
    try {
      await waiting;
      expect(await h.runtime.recoverHeld()).toEqual({ processed: 0, recovered: 0 });
      expect(h.runtime.store).toBe(originalStore); expect(h.runtime.spool).toBe(originalSpool);
    } finally { release(); }
    const response = await sending;
    expect((await originalStore.getOrigin(response.headers.get('X-Instar-Origin-Id')!))?.operation?.state).toBe('accepted');
    expect(h.network).toHaveBeenCalledOnce();
  });

  it('reaches a deliverable queued operation behind ten unenrolled credential owners', async () => {
    const h = await boot();
    for (let i = 0; i < 11; i++) {
      const operation = h.runtime.service.runAsAutomation('telegram-server', () => h.runtime.service.prepareBot({
        method: 'sendMessage', accountId: i < 10 ? 'unavailable-owner' : 'bot-1',
        params: { chat_id: '-100123', message_thread_id: 42, text: `Fair recovery ${i}` },
      }));
      await h.runtime.service.admit(operation);
    }
    expect(await h.runtime.recoverHeld()).toEqual({ processed: 0, recovered: 0 });
    expect(await h.runtime.recoverHeld()).toEqual({ processed: 1, recovered: 1 });
    expect(h.network).toHaveBeenCalledOnce();
    expect(JSON.parse(h.network.mock.calls[0][1].body as string).text).toContain('Fair recovery 10');
  });

  it('uploads a real file only after durable admission and links the companion to its receipt', async () => {
    const h = await boot();
    const file = path.join(h.runtime.options.storage.stateDir, 'report.txt');
    await writeFile(file, 'actual file payload for custody trial');
    const original = await readFile(file);
    const form = new FormData(); form.set('chat_id', '-100123'); form.set('message_thread_id', '42');
    form.set('document', new Blob([original], { type: 'text/plain' }), 'report.txt');
    let observedFile: Buffer | undefined, observedChat: FormDataEntryValue | null = null;
    let observedAudit: Awaited<ReturnType<typeof h.runtime.store.getOperation>>;
    const wireErrors: unknown[] = [];
    h.network.mockImplementation(async (url, init) => {
      try {
      if (url.endsWith('/sendDocument')) {
        const decoded = await new Response(init.body, { headers: init.headers }).formData();
        observedFile = Buffer.from(await (decoded.get('document') as Blob).arrayBuffer());
        observedChat = decoded.get('chat_id');
        observedAudit = await h.runtime.store.getOperation(h.runtime.service.currentOperationIds().at(-1)!);
      }
      return new Response(JSON.stringify({ ok: true, result: { message_id: url.endsWith('/sendDocument') ? 80 : 81,
        chat: { id: -100123 }, message_thread_id: 42 } }));
      } catch (error) { wireErrors.push(error); throw error; }
    });
    const result = await h.runtime.service.runAsAutomation('telegram-server', () => telegramFetch(
      `https://api.telegram.org/bot${h.runtime.options.bot.token}/sendDocument`, { method: 'POST', body: form }))
      .catch(error => { throw wireErrors[0] ?? error; });
    expect((await result.json() as any).result.message_id).toBe(80);
    expect(observedFile).toEqual(original); expect(observedChat).toBe('-100123');
    expect(observedAudit!.attempts[0].phase).toBe('dispatched');
    expect(JSON.stringify(observedAudit)).not.toContain(original.toString());
    expect(h.network).toHaveBeenCalledTimes(2);
    expect(JSON.parse(h.network.mock.calls[1][1].body as string).reply_parameters.message_id).toBe(80);
  });
  it('recovers the exact sealed upload after process restart without needing its source file or caller Blob', async () => {
    const h = await boot(); h.policy.display.enabled = false;
    const body = new FormData(); body.set('document', new Blob(['retained upload']), 'retained.txt');
    const attachments = await captureOriginAttachments(body);
    const operation = h.runtime.service.runAsAutomation('telegram-server', () => h.runtime.service.prepareBot({
      method: 'sendDocument', accountId: 'bot-1', params: { chat_id: '-100123', message_thread_id: 42, document: 'attach://document' }, attachments }));
    await h.runtime.service.admit(operation);
    const sealed = JSON.parse(operation.admission.children[0].materializations[0].requestJson);
    await h.runtime.close();
    const restarted = await TelegramOriginRuntime.open(h.runtime.options); allowFixtureSends(restarted); runtimes.push(restarted);
    h.network.mockImplementation(async (_url, init) => {
      expect(new Headers(init.headers).get('Content-Type')).toBe(`multipart/form-data; boundary=${sealed.multipart.boundary}`);
      const decoded = await new Response(init.body, { headers: init.headers }).formData();
      expect(await (decoded.get('document') as Blob).text()).toBe('retained upload');
      return new Response(JSON.stringify({ ok: true, result: { message_id: 82, chat: { id: -100123 }, message_thread_id: 42 } }));
    });
    expect(await restarted.recoverHeld()).toEqual({ processed: 1, recovered: 1 });
    expect(h.network).toHaveBeenCalledOnce();
    expect((await restarted.store.getOrigin(operation.record.originId))?.operation?.state).toBe('accepted');
  });
  it('executes an attachment and its prepared companion through the same credential boundary', async () => {
    const h = await boot();
    h.network.mockImplementation(async (url, init) => {
      const body = JSON.parse(init.body as string);
      return new Response(JSON.stringify({ ok: true, result: { message_id: url.endsWith('/sendDocument') ? 80 : 81,
        chat: { id: Number(body.chat_id) }, message_thread_id: body.message_thread_id } }));
    });
    const result = await h.runtime.service.runAsAutomation('telegram-server', () => telegramFetch(
      `https://api.telegram.org/bot${h.runtime.options.bot.token}/sendDocument`, { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: '-100123',
          message_thread_id: 42, document: 'a-preexisting-telegram-file-id' }) }));
    expect((await result.json() as any).result.message_id).toBe(80);
    expect(h.network.mock.calls.map(([url]) => new URL(url).pathname.split('/').at(-1))).toEqual(['sendDocument', 'sendMessage']);
    expect(JSON.parse(h.network.mock.calls[1][1].body as string).reply_parameters.message_id).toBe(80);
  });
  it('restarts through a real corrupt-store outage with unavailable notice state and no old permit', async () => {
    const h = await boot();
    const oldGeneration = h.runtime.notifier.getState('operator-hub').generation;
    const database = (await h.runtime.store.diagnostics()).path;
    const options = h.runtime.options;
    await h.runtime.close();
    const intact = await readFile(database);
    await writeFile(database, 'not a SQLite database');
    const restarted = await TelegramOriginRuntime.open(options);
    allowFixtureSends(restarted);
    runtimes.push(restarted);
    const status = await restarted.status();
    expect(status.metrics).toMatchObject({ coverage: 'unknown', stale: true, counts: null });
    expect(status.notices[0]).toMatchObject({ notificationOutcome: 'unavailable', generation: null, notificationAttempted: false });
    await expect(h.send()).rejects.toMatchObject({ reason: 'execution-admission-unavailable' });
    await new Promise(resolve => setTimeout(resolve, 30));
    expect(h.network).not.toHaveBeenCalled();
    await writeFile(database, intact);
    expect(await restarted.recoverHeld()).toEqual({ processed: 1, recovered: 1 });
    expect(restarted.notifier.getState('operator-hub').generation).not.toBe(oldGeneration);
    expect(h.network).toHaveBeenCalledOnce();
  });
  it('recovers durable queued work after restart with its original identity, while fencing an uncertain attempt', async () => {
    const h = await boot();
    const prepare = (text: string) => h.runtime.service.runAsAutomation('telegram-server', () =>
      h.runtime.service.prepareBot({ method: 'sendMessage', accountId: 'bot-1',
        params: { chat_id: '-100123', message_thread_id: 42, text } }));
    const queued = prepare('Still queued'), uncertain = prepare('Acceptance unknown');
    await h.runtime.service.admit(queued); await h.runtime.service.admit(uncertain);
    const child = uncertain.admission.children[0];
    const claim = await h.runtime.store.claim({ childId: child.childId,
      materializationId: child.materializations[0].materializationId, ownerBootId: h.runtime.ownerBootId,
      leaseMs: 60_000, now: Date.now() - 30_000 });
    expect(claim.status).toBe('claimed');
    if (claim.status !== 'claimed') throw new Error('test claim unavailable');
    await h.runtime.store.markDispatched(claim.child);
    await h.runtime.store.reapAbandoned(Date.now() + 31_000);
    const options = h.runtime.options;
    await h.runtime.close();
    h.policy.display.enabled = false;
    // This restart waits out the real quiet interval: a replacement owner must not overlap old credits.
    const reopenedAt = performance.now();
    const restarted = await TelegramOriginRuntime.open({ ...options, capacityQuietMs: undefined,
      identity: { ...options.identity, originMachineName: 'Renamed machine' } });
    expect(performance.now() - reopenedAt).toBeGreaterThan(ORIGIN_CAPACITY_WINDOW_MS - 50);
    allowFixtureSends(restarted);
    runtimes.push(restarted);
    expect(restarted.service.heldStatus()).toEqual([]);
    expect(await restarted.recoverHeld()).toEqual({ processed: 1, recovered: 1 });
    expect(h.network).toHaveBeenCalledOnce();
    expect(JSON.parse(h.network.mock.calls[0][1].body as string).text).toContain('Mac Studio');
    expect((await restarted.store.getOrigin(queued.record.originId))?.operation?.state).toBe('accepted');
    expect((await restarted.store.getOrigin(uncertain.record.originId))?.operation?.state).toBe('outcome-unknown');
    expect(await restarted.recoverHeld()).toEqual({ processed: 0, recovered: 0 });
  });
  it('constructs real worker storage, preclaims a fixed notice, and records ordinary egress', async () => {
    const h = await boot();
    expect(h.lifecycle).toBeDefined();
    expect((await h.runtime.status()).notices[0].notificationOutcome).toBe('reserved');
    expect(h.network).not.toHaveBeenCalled();
    const response = await h.send();
    expect(response.status).toBe(200);
    const origin = await h.runtime.store.getOrigin(response.headers.get('X-Instar-Origin-Id')!);
    expect(origin?.children[0].state).toBe('accepted');
    expect(JSON.parse(origin!.record.envelopeJson).originMachineName).toBe('Mac Studio');
  });
  it('enrolls a live session through the actual launch lifecycle, then revokes preparation', async () => {
    const h = await boot();
    const token = await h.lifecycle.issue({ sessionId: 'live', harnessId: 'codex-cli', projectDir: process.cwd(), configuredModel: 'gpt-6-astra' });
    const response = await h.runtime.service.runWithSessionToken(token, () => h.send());
    const origin = await h.runtime.store.getOrigin(response.headers.get('X-Instar-Origin-Id')!);
    expect(JSON.parse(origin!.record.envelopeJson)).toMatchObject({ sessionId: 'live', harnessName: 'Codex', model: { status: 'configured' } });
    await h.lifecycle.revoke('live');
    await expect(h.runtime.service.runWithSessionToken(token, () => h.send())).rejects.toMatchObject({ reason: 'invalid-origin-token' });
    expect(h.network).toHaveBeenCalledOnce();
  });
  it('holds ordinary messages and sends exactly one pre-recorded hub notice while both recording workers fail', async () => {
    const h = await boot();
    vi.spyOn(h.runtime.store, 'putEvidence').mockRejectedValue(new Error('origin worker unavailable'));
    vi.spyOn(h.runtime.spool, 'putEvidence').mockRejectedValue(new Error('spool worker unavailable'));
    for (const topic of [42, 43, 44]) await expect(h.send(topic)).rejects.toMatchObject({ outcome: 'held' });
    await vi.waitFor(() => expect(h.runtime.notifier.getState('operator-hub').notificationOutcome).toBe('accepted'));
    expect(h.network).toHaveBeenCalledOnce();
    const sent = JSON.parse(h.network.mock.calls[0][1].body as string);
    expect(sent.message_thread_id).toBe('7848');
    expect(sent.text).toBe(`${RECORDING_OUTAGE_TEXT}\n\nEcho · Mac Studio · automation`);
    expect(h.runtime.notifier.getState('operator-hub')).toMatchObject({ notificationAttempted: true, materializationId: expect.any(String) });
    await h.runtime.confirmRecordingHealthy();
    const counts = (await h.runtime.store.getMetrics()).counts;
    expect(counts['notification:accepted']).toBe(1);
  });
  it('suppresses the old reservation when authority moves to a different operator hub', async () => {
    const h = await boot();
    h.policy.destination.topicId = '9000';
    h.policy.observedAt = Date.now(); h.policy.version = 'authority-2';
    h.runtime.notifier.requestHoldNotice('operator-hub');
    await vi.waitFor(() => expect(h.runtime.notifier.getState('operator-hub')).toMatchObject({
      notificationOutcome: 'suppressed', reason: 'destination-authority-changed', notificationAttempted: false,
    }));
    expect(h.network).not.toHaveBeenCalled();
  });
  it('uses the presealed hidden variant after a display change without re-recording during outage', async () => {
    const h = await boot(); h.policy.display.enabled = false;
    vi.spyOn(h.runtime.store, 'putEvidence').mockRejectedValue(new Error('unavailable'));
    vi.spyOn(h.runtime.spool, 'putEvidence').mockRejectedValue(new Error('unavailable'));
    await expect(h.send()).rejects.toMatchObject({ outcome: 'held' });
    await vi.waitFor(() => expect(h.network).toHaveBeenCalledOnce());
    expect(JSON.parse(h.network.mock.calls[0][1].body as string).text).toBe(RECORDING_OUTAGE_TEXT);
  });
  it('can notify after both real worker processes have stopped, without querying either for permission', async () => {
    const h = await boot();
    await h.runtime.store.close(); await h.runtime.spool.close();
    await expect(h.send()).rejects.toMatchObject({ reason: 'all-durable-recording-sinks-unavailable' });
    await vi.waitFor(() => expect(h.runtime.notifier.getState('operator-hub').notificationOutcome).toBe('accepted'));
    expect(h.network).toHaveBeenCalledOnce();
    expect((await h.runtime.status()).metrics).toMatchObject({ coverage: 'unknown', stale: true });
    runtimes.splice(runtimes.indexOf(h.runtime), 1);
    await expect(h.runtime.close()).rejects.toMatchObject({ code: 'origin-store-unavailable' });
  });
  it.each(['optedOut', 'expired', 'revoked', 'unhealthy', 'unknown', 'invalid-time', 'throwing'])('suppresses an outage notice when current policy is %s', async kind => {
    const h = await boot();
    if (['optedOut'].includes(kind)) h.policy[kind as 'optedOut'] = true;
    if (kind === 'unhealthy') h.policy.observerHealthy = false;
    if (kind === 'unknown') (h.policy as any).optedOut = undefined;
    if (kind === 'invalid-time') h.policy.observedAt = Number.NaN;
    if (kind === 'throwing') Object.defineProperty(h.policy, 'optedOut', { get: () => { throw new Error('observer unavailable'); } });
    if (kind === 'expired') h.policy.validUntil = Date.now() - 1;
    if (kind === 'revoked') h.policy.authorized = false;
    h.runtime.notifier.requestHoldNotice('operator-hub');
    await vi.waitFor(() => expect(h.runtime.notifier.getState('operator-hub').notificationOutcome).toBe('suppressed'));
    expect(h.network).not.toHaveBeenCalled();
    await h.runtime.confirmRecordingHealthy();
    expect((await h.runtime.store.getMetrics()).counts['notification:suppressed']).toBe(1);
  });
  it('rejects counterfeit notice capabilities without allowing ordinary text onto the outage path', async () => {
    const h = await boot();
    await expect(h.send(42, {})).rejects.toMatchObject({ reason: 'invalid-outage-notice-capability' });
    expect(h.network).not.toHaveBeenCalled();
  });
  it('lets a second process request the sole owner notice through bounded local IPC', async () => {
    const h = await boot();
    const socket = unixSocketPath(temporaryState(), 'notice.sock'); // deep TMPDIR (Local Verify) must not exceed the 104-byte socket limit
    const close = await listenOriginNotices(socket, h.runtime.notifier, () => ['operator-hub']);
    try {
      expect((await callOriginNotice(socket, 'operator-hub', 'status')).notificationOutcome).toBe('reserved');
      await expect(callOriginNotice(socket, 'unrelated-recipient', 'request')).rejects.toThrow('invalid IPC response');
      await callOriginNotice(socket, 'operator-hub', 'request');
      await callOriginNotice(socket, 'operator-hub', 'request');
      await vi.waitFor(() => expect(h.network).toHaveBeenCalledOnce());
      await expect(listenOriginNotices(socket, h.runtime.notifier, () => ['operator-hub'])).rejects.toThrow('another owner');
    } finally { await close(); }
  });
  it('retains held bytes and recovers the original identity and display without a new send plan', async () => {
    const h = await boot();
    vi.spyOn(h.runtime.store, 'putEvidence').mockRejectedValue(new Error('recording unavailable'));
    vi.spyOn(h.runtime.spool, 'putEvidence').mockRejectedValue(new Error('recording unavailable'));
    await expect(h.send()).rejects.toMatchObject({ outcome: 'held' });
    const original = h.runtime.service.heldOperations()[0];
    expect(original).toBeDefined();
    expect(h.runtime.service.heldStatus()[0].payloadRetainedInMemory).toBe(true);
    await vi.waitFor(() => expect(h.runtime.notifier.getState('operator-hub').notificationOutcome).toBe('accepted'));
    h.policy.display.enabled = false;
    // Restore the injected failure: healthy workers are deliberately not
    // replaced simply to make a mocked failed write disappear.
    vi.mocked(h.runtime.store.putEvidence).mockRestore();
    vi.mocked(h.runtime.spool.putEvidence).mockRestore();
    expect(await h.runtime.recoverHeld()).toEqual({ processed: 1, recovered: 1 });
    const audit = await h.runtime.store.getOrigin(original.record.originId);
    expect(audit?.operation?.operationId).toBe(original.record.operationId);
    expect(audit?.children[0].state).toBe('accepted');
    expect(JSON.parse(h.network.mock.calls[1][1].body as string).text).toContain('Echo · Mac Studio · automation');
    expect(h.runtime.service.heldStatus()).toEqual([]);
    expect(await h.runtime.recoverHeld()).toEqual({ processed: 0, recovered: 0 });
    expect(h.network).toHaveBeenCalledTimes(2);
  });
});
