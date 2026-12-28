import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fixtureOriginContentDedup } from '../helpers/originContentDedup.js';
import { bootTelegramOrigin } from '../../src/messaging/telegram-origin/TelegramOriginBoot.js';
import { telegramFetch } from '../../src/messaging/telegram-egress.js';
import { automationReplyOutcome, postOriginAutomationReply } from '../../src/messaging/telegram-origin/OriginAutomationReply.js';
import { NotificationSelectivityGate } from '../../src/messaging/NotificationSelectivityGate.js';
import { RUN_STOPPED_NOTICE } from '../../src/messaging/userNotices.js';
import { deterministicAutomationAuthor, OriginAuthorCall } from '../../src/messaging/telegram-origin/OriginAutomationAuthor.js';
import { createRoutes } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { admission, compileOriginWorker } from '../helpers/telegramOriginStore.js';
import { waitForOriginDisplayReady } from '../helpers/telegramOriginReady.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';
import type { OriginSessionLifecycle } from '../../src/messaging/telegram-origin/OriginSessionRegistry.js';
import express from 'express';
import { PendingRelayStore } from '../../src/messaging/pending-relay-store.js';
import type { AddressInfo } from 'node:net';

let worker: URL;
beforeAll(async () => { worker = await compileOriginWorker(); });
const cleanup: Array<() => Promise<void>> = [];
// Real Boot teardown awaits native watcher closure on macOS.
afterEach(async () => {
  try {
    for (const close of cleanup.splice(0).reverse()) await close();
  } finally {
    vi.unstubAllGlobals();
  }
}, 30_000);
describe('Telegram origin production bootstrap', () => {
  it('gives recovery after production restart a fresh network deadline after durable preparation', async () => {
    const root = await mkdtemp('/tmp/origin-deadline-boot-');
    cleanup.push(async () => { await SafeFsExecutor.safeRm(root, { recursive: true, force: true, operation: 'test:origin-deadline-boot:cleanup' }); });
    const stateDir = path.join(root, '.instar'); await mkdir(path.join(stateDir, 'state'), { recursive: true });
    const config = { projectDir: root, stateDir, projectName: 'echo', port: 0, authToken: 'fixture-auth',
      messaging: [{ type: 'telegram', enabled: true, config: { token: '123:deadline-fixture', chatId: '-100123', lifelineTopicId: 7848 } }] };
    await writeFile(path.join(stateDir, 'config.json'), JSON.stringify(config));
    let lifecycle: OriginSessionLifecycle | undefined;
    const start = async () => {
      const boot = await bootTelegramOrigin({ config: config as never, token: '123:deadline-fixture', noticeOwner: true,
        workerUrl: worker, holdsLease: () => true, isSessionLive: () => true,
        attachSessionLifecycle: value => { lifecycle = value; }, diagnoseUnknown: vi.fn(async () => undefined), onNoticeState: vi.fn() });
      cleanup.push(() => boot.close());
      boot.runtime.attachSendPolicy({ review: async () => ({ ok: true }), authorizeDispatch: () => ({ ok: true }),
        ...fixtureOriginContentDedup(stateDir) });
      // A config revision can invalidate boot's initial snapshot. Wait for
      // real authority readiness before testing transport recovery.
      await vi.waitFor(async () => expect(await boot.runtime.service.options.authorize({
        accountId: '123', destination: { chatId: '-100123' },
      } as never)).toBe(true), { timeout: 20_000, interval: 100 });
      return boot;
    };
    let boot = await start();
    const token = await lifecycle!.issue({ sessionId: 'queued-deadline-session', harnessId: 'codex-cli', projectDir: root, configuredModel: 'selected-model' });
    const operation = await boot.runtime.service.runWithSessionToken(token, async () => {
      // Session observation is asynchronous; observe display readiness after it,
      // immediately before the first preparation (never retry the send).
      await waitForOriginDisplayReady(boot.runtime, { chatId: '-100123', topicId: '42' });
      return boot.runtime.service.prepareBot({ method: 'sendMessage', accountId: '123',
        params: { chat_id: '-100123', message_thread_id: 42, text: 'The report prepared before restart.' } });
    });
    await boot.runtime.service.admit(operation);
    await boot.close(); boot = await start();
    const deadline = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal);
    const network = vi.fn(async (_url: string, init: RequestInit) => {
      expect(init.signal).toBe(deadline.signal); init.signal!.throwIfAborted();
      return new Response(JSON.stringify({ ok: true, result: { message_id: 81, chat: { id: -100123 }, message_thread_id: 42 } }));
    });
    vi.stubGlobal('fetch', network);
    const claim = boot.runtime.store.claim.bind(boot.runtime.store);
    vi.spyOn(boot.runtime.store, 'claim').mockImplementation(async input => { expect(timeout).not.toHaveBeenCalled(); return claim(input); });
    const failures: string[] = [];
    const execute = boot.runtime.service.executePreparedBot.bind(boot.runtime.service);
    vi.spyOn(boot.runtime.service, 'executePreparedBot').mockImplementation(async (...args) => {
      try { return await execute(...args); }
      catch (error) { failures.push(error instanceof Error ? error.message : String(error)); throw error; }
    });
    try {
      const result = await boot.runtime.recoverHeld();
      expect(failures).toEqual([]);
      expect(result).toEqual({ processed: 1, recovered: 1 });
      expect(timeout).toHaveBeenCalledOnce(); expect(timeout).toHaveBeenCalledWith(10_000);
      const audit = await boot.runtime.store.getOperation(operation.record.operationId);
      expect(audit?.record.originId).toBe(operation.record.originId);
      expect(audit?.operation).toMatchObject({ state: 'accepted', deadlineAt: operation.admission.deadlineAt });
      expect(audit?.recovery).toMatchObject({ attempts: 1 });
      expect(network).toHaveBeenCalledOnce();
    } finally { timeout.mockRestore(); }
  });

  it('retains the recovery review brake through a real production shutdown and restart', async () => {
    const root = await mkdtemp('/tmp/origin-review-boot-');
    cleanup.push(async () => { await SafeFsExecutor.safeRm(root, { recursive: true, force: true, operation: 'test:origin-review-boot:cleanup' }); });
    const stateDir = path.join(root, '.instar'); await mkdir(path.join(stateDir, 'state'), { recursive: true });
    const config = { projectDir: root, stateDir, projectName: 'echo', port: 0, authToken: 'fixture-auth',
      messaging: [{ type: 'telegram', enabled: true, config: { token: '123:review-fixture', chatId: '-100123', lifelineTopicId: 7848 } }] };
    await writeFile(path.join(stateDir, 'config.json'), JSON.stringify(config));
    let lifecycle: OriginSessionLifecycle | undefined;
    const review = vi.fn(async () => { throw new Error('review service temporarily unavailable'); });
    const start = async () => {
      const boot = await bootTelegramOrigin({ config: config as never, token: '123:review-fixture', noticeOwner: true,
        workerUrl: worker, holdsLease: () => true, isSessionLive: () => true,
        attachSessionLifecycle: value => { lifecycle = value; }, diagnoseUnknown: vi.fn(async () => undefined), onNoticeState: vi.fn() });
      cleanup.push(() => boot.close());
      boot.runtime.attachSendPolicy({ review, authorizeDispatch: () => ({ ok: true }) });
      // Review-budget assertions begin only after the real configuration
      // observer permits preparation; boot's initial snapshot may be invalidated.
      await vi.waitFor(async () => expect(await boot.runtime.service.options.authorize({
        accountId: '123', destination: { chatId: '-100123' },
      } as never)).toBe(true), { timeout: 20_000, interval: 100 });
      return boot;
    };
    let boot = await start();
    const token = await lifecycle!.issue({ sessionId: 'queued-session', harnessId: 'codex-cli', projectDir: root, configuredModel: 'selected-model' });
    const operation = await boot.runtime.service.runWithSessionToken(token, async () => {
      await waitForOriginDisplayReady(boot.runtime, { chatId: '-100123', topicId: '42' });
      return boot.runtime.service.prepareBot({ method: 'sendMessage', accountId: '123',
        params: { chat_id: '-100123', message_thread_id: 42, text: 'Here is the requested client report.' } });
    });
    await boot.runtime.service.admit(operation);
    expect(await boot.runtime.recoverHeld()).toEqual({ processed: 1, recovered: 0 });
    expect(review).toHaveBeenCalledOnce();
    await boot.close();
    boot = await start();
    for (let n = 0; n < 12; n++) expect(await boot.runtime.recoverHeld()).toEqual({ processed: 0, recovered: 0 });
    expect(review).toHaveBeenCalledOnce();
    const audit = await boot.runtime.store.getOperation(operation.record.operationId);
    expect(audit?.recovery).toMatchObject({ attempts: 1 });
    expect(audit?.operation).toMatchObject({ deadlineAt: operation.admission.deadlineAt, state: 'admitted' });
    expect(audit?.attempts).toEqual([]);
  });

  it('a reply queued while the server was booting recovers with its real session label through the production boot', async () => {
    const root = await mkdtemp('/tmp/origin-boot-');
    cleanup.push(async () => { await SafeFsExecutor.safeRm(root, { recursive: true, force: true, operation: 'test:origin-production-boot:cleanup' }); });
    const stateDir = path.join(root, '.instar'); await mkdir(path.join(stateDir, 'state'), { recursive: true });
    const config = { projectDir: root, stateDir, projectName: 'echo', port: 0, authToken: 'fixture-auth',
      messaging: [{ type: 'telegram', enabled: true, config: { token: '123:fixture', chatId: '-100123', lifelineTopicId: 7848 } }] };
    await writeFile(path.join(stateDir, 'config.json'), JSON.stringify(config));
    let lifecycle: OriginSessionLifecycle | undefined;
    const boot = await bootTelegramOrigin({ config: config as never, token: '123:fixture', noticeOwner: true,
      workerUrl: worker, holdsLease: () => true, isSessionLive: () => true,
      attachSessionLifecycle: value => { lifecycle = value; },
      diagnoseUnknown: vi.fn(async () => undefined), onNoticeState: vi.fn() });
    cleanup.push(() => boot.close());
    const launch = { sessionId: 'instar-app', harnessId: 'claude-code' as const, projectDir: root, configuredModel: 'claude-opus-5-5' };
    const beforeRestart = await lifecycle!.issue(launch);
    await lifecycle!.issue(launch); // boot re-enrollment hands the live session a fresh credential
    // HTTP 0 keeps the row uncertain, so the recovery tick never sends it in this test.
    const queue = PendingRelayStore.open('echo', stateDir);
    queue.enqueue({ delivery_id: 'queued-while-booting', topic_id: 42, text: 'Sent while the server was starting', text_hash: 'boot-fixture',
      http_code: 0, origin_session_digest: createHash('sha256').update(beforeRestart).digest('hex') });
    queue.enqueue({ delivery_id: 'queued-by-old-script', topic_id: 42, text: 'Queued by an older script', text_hash: 'old-fixture', http_code: 0 });
    queue.close();
    expect(await boot.runtime.importLegacyQueue()).toBe(2);
    const attributed = await boot.runtime.store.getOperation('legacy:queued-while-booting');
    expect(JSON.parse(attributed!.record.envelopeJson)).toMatchObject({ producerKind: 'imported-legacy', sessionId: 'instar-app',
      machine: { status: 'observed' }, harness: { status: 'observed', value: 'claude-code' },
      model: { status: 'configured', value: 'claude-opus-5-5' } });
    const machineOnly = await boot.runtime.store.getOperation('legacy:queued-by-old-script');
    expect(JSON.parse(machineOnly!.record.envelopeJson)).toMatchObject({ sessionId: null, machine: { status: 'observed' },
      harness: { status: 'unknown' }, model: { status: 'unknown' } });
    expect(boot.runtime.auditVerification(attributed!).currentVerification).toMatchObject({ signatureValid: true });
  });

  it('loads real config/identity authorities, attaches session lifecycle, and records a hidden internal reply through HTTP', async () => {
    const root = await mkdtemp('/tmp/origin-boot-');
    cleanup.push(async () => { await SafeFsExecutor.safeRm(root, { recursive: true, force: true, operation: 'test:origin-production-boot:cleanup' }); });
    const stateDir = path.join(root, '.instar'); await mkdir(path.join(stateDir, 'state'), { recursive: true });
    const config = { projectDir: root, stateDir, projectName: 'echo', port: 0, authToken: 'fixture-auth',
      liveTest: { demo: { telegramBotToken: '456:demo-fixture', telegramChatId: '-100456' } },
      messaging: [{ type: 'telegram', enabled: true, config: { token: '123:fixture', chatId: '-100123', lifelineTopicId: 7848,
        messageOrigin: { display: { enabled: false } } } }] };
    await writeFile(path.join(stateDir, 'config.json'), JSON.stringify(config));
    const legacyQueue = PendingRelayStore.open('echo', stateDir);
    const legacyPreparedAt = Date.now() - 7 * 60 * 60_000;
    legacyQueue.enqueue({ delivery_id: 'before-upgrade', topic_id: 42, text: 'Expired earlier answer', text_hash: 'fixture',
      attempted_at: new Date(legacyPreparedAt).toISOString(), http_code: 0 });
    legacyQueue.close();
    let lifecycle: OriginSessionLifecycle | undefined;
    const boot = await bootTelegramOrigin({ config: config as never, token: '123:fixture', noticeOwner: true,
      workerUrl: worker, holdsLease: () => true, isSessionLive: () => true,
      attachSessionLifecycle: value => { lifecycle = value; },
      diagnoseUnknown: vi.fn(async () => undefined), onNoticeState: vi.fn() });
    cleanup.push(() => boot.close());
    expect(lifecycle).toBeDefined();
    const initialStatus = await boot.runtime.status();
    expect(initialStatus.activation.complete).toBe(false);
    expect(initialStatus.activation.observations).toEqual(expect.arrayContaining([
      expect.objectContaining({ obligation: 'storage-readers', state: 'ready' }),
      expect.objectContaining({ obligation: 'bot-writers', state: 'ready' }),
      expect.objectContaining({ obligation: 'installed-scripts', state: 'held' }),
      expect.objectContaining({ obligation: 'sender-census', state: 'unknown' }),
      expect.objectContaining({ obligation: 'send-policy', state: 'held' }),
    ]));
    const imported = await boot.runtime.store.getOperation('legacy:before-upgrade');
    expect(imported?.operation).toMatchObject({ state: 'expired', preparedAt: legacyPreparedAt,
      deadlineAt: legacyPreparedAt + 6 * 60 * 60_000 });
    expect(JSON.parse(imported!.record.envelopeJson)).toMatchObject({ producerKind: 'imported-legacy', sessionId: null,
      machine: { status: 'observed' }, harness: { status: 'unknown' }, model: { status: 'unknown' } });
    const sessionToken = await lifecycle!.issue({ sessionId: 'native-session', harnessId: 'codex-cli', projectDir: root, configuredModel: 'selected-model' });
    expect(boot.runtime.sessions.verify(sessionToken).ok).toBe(true);
    const app = express(); app.use(express.json());
    app.use((req, res, next) => { if (req.get('Authorization') !== 'Bearer fixture-auth') { res.sendStatus(401); return; } next(); });
    app.use(createRoutes({ state: { getSession: () => undefined }, config, telegramOrigin: boot.runtime, sessionManager: { clearInjectionTracker: () => undefined },
      telegram: { sendToTopic: async (topicId: number, text: string) => {
        if (text === 'Garden notice kept quiet') return { delivered: false, recorded: true, quietId: 'garden', topicId };
        const response = await telegramFetch('https://api.telegram.org/bot123:fixture/sendMessage', { method: 'POST',
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: '-100123', message_thread_id: topicId, text }) });
        return { messageId: ((await response.json()) as any).result.message_id, timestamp: new Date().toISOString() };
      } } } as never));
    // The actual route factory attaches the shared production policy; the
    // independent boot refresh must observe that attachment before readiness.
    await vi.waitFor(async () => expect((await boot.runtime.status()).activation.observations).toEqual(expect.arrayContaining([
      expect.objectContaining({ obligation: 'send-policy', state: 'ready', reason: 'send-policy-authority-attached' }),
    ])), { timeout: waitDeadlineMs(7_000), interval: 100 });
    await waitForOriginDisplayReady(boot.runtime, { chatId: '-100123', topicId: '77' });
    const server = await new Promise<import('node:http').Server>(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    cleanup.push(() => new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
      // Native fetch keeps HTTP/1.1 sockets pooled. Waiting for that unrelated
      // keep-alive during teardown can consume the whole hook budget.
      server.closeAllConnections();
    }));
    const updateText = 'The generated update includes the completed work and the detailed verification results.';
    const nativeFetch = globalThis.fetch, wire = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      expect(body.text).toBe(updateText);
      const rows = (await boot.runtime.store.listOrigins()).records.filter(item => item.operation?.operationId !== 'legacy:before-upgrade');
      expect(rows).toHaveLength(1); expect(rows[0].attempts[0].phase).toBe('dispatched');
      expect(rows[0].acceptanceVerification).toMatchObject({ verifierMachineId: boot.runtime.options.identity.originMachineId,
        keyStatusAtAcceptance: 'active', envelopeDigest: rows[0].record.envelopeDigest });
      return new Response(JSON.stringify({ ok: true, result: { message_id: 42, chat: { id: -100123 }, message_thread_id: 77 } }));
    });
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => String(url).startsWith('https://api.telegram.org/') ? wire(url, init) : nativeFetch(url, init));
    const authorCall = new OriginAuthorCall(); authorCall.options({}).onModel!({ model: 'author-model', framework: 'codex-cli' });
    const response = await postOriginAutomationReply({ service: boot.runtime.service, port: (server.address() as AddressInfo).port,
      authToken: 'fixture-auth', producerId: 'presence-proxy', topicId: 77,
      body: { text: updateText }, author: authorCall.snapshot(), logicalSendId: 'presence:0' });
    expect(response.status).toBe(200); expect(wire).toHaveBeenCalledOnce();
    const replay = await postOriginAutomationReply({ service: boot.runtime.service, port: (server.address() as AddressInfo).port,
      authToken: 'fixture-auth', producerId: 'presence-proxy', topicId: 77,
      body: { text: updateText }, author: authorCall.snapshot(), logicalSendId: 'presence:0' });
    expect(replay.status).toBe(200); expect(wire).toHaveBeenCalledOnce();
    const row = (await boot.runtime.store.listOrigins()).records.find(item => item.operation?.operationId !== 'legacy:before-upgrade')!;
    expect(JSON.parse(row.record.envelopeJson)).toMatchObject({ model: { value: 'author-model', status: 'configured' }, display: { enabled: false } });
    expect(row.operation?.state).toBe('accepted');
    const duplicate = await postOriginAutomationReply({ service: boot.runtime.service, port: (server.address() as AddressInfo).port,
      authToken: 'fixture-auth', producerId: 'presence-proxy', topicId: 77,
      body: { text: updateText }, author: authorCall.snapshot(), logicalSendId: 'presence:1' });
    expect(duplicate.status).toBe(200); expect(await duplicate.json()).toMatchObject({ suppressedDuplicate: true });
    expect(wire).toHaveBeenCalledOnce();
    expect(boot.runtime.auditVerification(row).currentVerification).toMatchObject({ signatureValid: true,
      keyStatus: 'active', signedDuringKnownValidity: 'valid', verificationBeforeRevocation: 'not-revoked' });
    wire.mockImplementation(async (url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      if (url.endsWith('/pinChatMessage')) {
        expect(body.message_id).toBe(43);
        return new Response(JSON.stringify({ ok: true, result: true }));
      }
      expect(body.text).toContain('Hey Justin, echo here');
      const records = (await boot.runtime.store.listOrigins()).records;
      const greeting = records.find(item => JSON.parse(item.record.envelopeJson).producerId === 'setup-wizard');
      expect(greeting?.attempts[0].phase).toBe('dispatched');
      expect(JSON.parse(greeting!.record.envelopeJson)).toMatchObject({
        producerKind: 'server-automation', model: { status: 'not-applicable' },
        destination: { chatId: '-100123', topicId: '7848' },
      });
      return new Response(JSON.stringify({ ok: true, result: { message_id: 43, chat: { id: -100123 }, message_thread_id: 7848 } }));
    });
    const greetingResponse = await nativeFetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/telegram/setup/greeting`, {
      method: 'POST', headers: { Authorization: 'Bearer fixture-auth', 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentName: 'echo', userName: 'Justin', autonomy: 'proactive' }),
    });
    expect(greetingResponse.status).toBe(200);
    expect(await greetingResponse.json()).toMatchObject({ messageId: 43 });
    expect(wire).toHaveBeenCalledTimes(3);
    const normalAuthorize = boot.runtime.service.options.authorize;
    boot.runtime.service.options.authorize = () => false;
    await expect(telegramFetch('https://api.telegram.org/bot456:demo-fixture/sendMessage', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: '-100456', message_thread_id: 44, text: 'Demo probe' }) }))
      .rejects.toMatchObject({ reason: 'destination-not-authorized' });
    expect(wire).toHaveBeenCalledTimes(3);
    boot.runtime.service.options.authorize = normalAuthorize;
    wire.mockImplementation(async (url: string, init: RequestInit) => {
      expect(url).toBe('https://api.telegram.org/bot456:demo-fixture/sendMessage');
      expect(JSON.parse(init.body as string).text).toBe('Demo probe');
      return new Response(JSON.stringify({ ok: true, result: { message_id: 44, chat: { id: -100456 }, message_thread_id: 44 } }));
    });
    expect((await boot.runtime.recoverHeld()).recovered).toBe(1);
    const demoRow = (await boot.runtime.store.listOrigins({ accountId: '456', chatId: '-100456', messageId: '44' })).records[0];
    expect(JSON.parse(demoRow.record.envelopeJson)).toMatchObject({ producerId: 'telegram-demo', model: { status: 'unknown' } });
    expect(demoRow.operation?.state).toBe('accepted');
    // That an autonomous run stopped is heard: past the real quiet rule, out to the chat, and back with a message number.
    const quiet = new NotificationSelectivityGate(root, 'fixture-machine', () => ({ enabled: true, dryRun: false }));
    boot.runtime.service.notificationGate = quiet; // the runtime closes it with itself
    wire.mockImplementation(async (_url: string, init: RequestInit) => {
      expect(JSON.parse(init.body as string)).toMatchObject({ message_thread_id: 77, text: RUN_STOPPED_NOTICE });
      return new Response(JSON.stringify({ ok: true, result: { message_id: 45, chat: { id: -100123 }, message_thread_id: 77 } }));
    });
    const stopped = await postOriginAutomationReply({ service: boot.runtime.service, port: (server.address() as AddressInfo).port,
      authToken: 'fixture-auth', producerId: 'autonomous-heartbeat', topicId: 77, author: deterministicAutomationAuthor(),
      body: { text: RUN_STOPPED_NOTICE, metadata: { source: 'autonomous-heartbeat', isProxy: true, tier: 1 } } });
    expect(await stopped.json()).toMatchObject({ ok: true, messageId: 45 });
    // The fixture adapter returns a quiet receipt through the production route.
    const beforeQuiet = wire.mock.calls.length;
    const filed = await postOriginAutomationReply({ service: boot.runtime.service, port: (server.address() as AddressInfo).port,
      authToken: 'fixture-auth', producerId: 'silence-sentinel', topicId: 77, author: deterministicAutomationAuthor(),
      body: { text: 'Garden notice kept quiet', metadata: { provenance: 'automation' } } });
    expect(wire.mock.calls).toHaveLength(beforeQuiet);
    expect(typeof automationReplyOutcome).toBe('function');
    expect(await automationReplyOutcome(filed, 'silence-sentinel')).toEqual({ outcome: 'recorded', reason: 'other' });
    await lifecycle!.revoke('native-session'); expect(boot.runtime.sessions.verify(sessionToken).ok).toBe(false);
    // The real five-second enrollment tick already ran retention. Advance the
    // explicit maintenance clock beyond its minute brake for this new fixture.
    const now = Date.now() + 60_001, old = admission('retained-past-hot-window', now - 31 * 24 * 60 * 60_000);
    await boot.runtime.store.admit(old);
    await boot.runtime.maintainRetention(now);
    expect((await boot.runtime.status()).retention).toMatchObject({ succeededAt: now, unavailable: false });
    const retained = await boot.runtime.store.getOrigin(old.record.originId);
    expect(retained?.record).toEqual(old.record); expect(retained?.operation?.state).toBe('expired');
    expect((await boot.runtime.store.getChild(old.children[0].childId))?.materializations).toEqual([]);
    expect((await boot.runtime.store.getOrigin(row.record.originId))?.attempts[0].receiptJson).toBe(row.attempts[0].receiptJson);
    expect((await boot.runtime.store.archive({ before: Date.now() + 1000 })).archived).toBeGreaterThan(0);
    // Past the hot window full detail leaves the hot tables; the audit read does not change.
    expect(await boot.runtime.store.purgeArchived({ before: Date.now() + 1000 })).toBeGreaterThan(0);
    expect(await boot.runtime.store.getChild(old.children[0].childId)).toBeNull();
    expect((await boot.runtime.store.getOrigin(old.record.originId))?.operation?.state).toBe('expired');
    const historical = JSON.parse(row.record.envelopeJson);
    new MachineIdentityManager(stateDir).removeLocalIdentity();
    expect(await boot.runtime.options.authorizeOrigin!(historical)).toBe(false);
    const afterLeave = (await boot.runtime.store.getOrigin(row.record.originId))!;
    expect(afterLeave.record.envelopeJson).toBe(row.record.envelopeJson);
    expect(afterLeave.acceptanceVerification).toEqual(row.acceptanceVerification);
    expect(boot.runtime.auditVerification(afterLeave).currentVerification).toMatchObject({ signatureValid: true,
      acceptedVerifiedAt: row.acceptanceVerification!.verifiedAt });
  });
});
