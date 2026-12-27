/**
 * An answer that waited in the queue is still the answer. The real reply script meets a server that is
 * down; the production boot path starts again, sends the queued row, writes the history row, and the
 * real watcher for unanswered messages reads that row. Only Telegram itself is a stand-in.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { execFile } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import path from 'node:path';
import { fixtureOriginContentDedup } from '../helpers/originContentDedup.js';
import { compileOriginWorker } from '../helpers/telegramOriginStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { bootTelegramOrigin } from '../../src/messaging/telegram-origin/TelegramOriginBoot.js';
import type { OriginSessionLifecycle } from '../../src/messaging/telegram-origin/OriginSessionRegistry.js';
import { recordRecoveredSessionDelivery } from '../../src/messaging/telegram-origin/SessionDeliveryReporter.js';
import { buildNeverSilent } from '../../src/monitoring/neverSilent/neverSilentWiring.js';

const TEXT = 'The example report is ready.';
const TOPIC = 42;
let worker: URL;
beforeAll(async () => { worker = await compileOriginWorker(); });
const cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  try { for (const close of cleanup.splice(0).reverse()) await close(); } finally { vi.unstubAllGlobals(); }
}, 30_000);

/** A port that was free a moment ago and has nobody listening. */
async function closedPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function agent() {
  const root = await mkdtemp('/tmp/queued-answer-');
  cleanup.push(async () => { await SafeFsExecutor.safeRm(root, { recursive: true, force: true, operation: 'test:queued-answer-counts:cleanup' }); });
  const stateDir = path.join(root, '.instar');
  await mkdir(path.join(stateDir, 'scripts'), { recursive: true });
  await mkdir(path.join(stateDir, 'state'), { recursive: true });
  const telegramConfig = { token: '123:fixture', chatId: '-100123', lifelineTopicId: 7 };
  const config = { projectDir: root, stateDir, projectName: 'example', port: await closedPort(), authToken: 'fixture-auth',
    messaging: [{ type: 'telegram', enabled: true, config: telegramConfig }] };
  await writeFile(path.join(stateDir, 'config.json'), JSON.stringify(config));
  const script = path.join(stateDir, 'scripts', 'telegram-reply.sh');
  await copyFile(path.resolve('src/templates/scripts/telegram-reply.sh'), script);
  const sent: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    sent.push(body.text);
    return new Response(JSON.stringify({ ok: true, result: { message_id: 100 + sent.length, chat: { id: -100123 }, message_thread_id: body.message_thread_id } }));
  }));

  const start = async () => {
    const telegram = new TelegramAdapter(telegramConfig, stateDir, { suppressLifelineAutoCreate: true });
    let lifecycle: OriginSessionLifecycle | undefined;
    const boot = await bootTelegramOrigin({ config: config as never, token: '123:fixture', noticeOwner: true,
      workerUrl: worker, holdsLease: () => true, isSessionLive: () => true, reviewLegacyRecovery: async () => true,
      attachSessionLifecycle: value => { lifecycle = value; }, diagnoseUnknown: vi.fn(async () => undefined), onNoticeState: vi.fn(),
      onRecoveredMessage: entry => recordRecoveredSessionDelivery(entry, telegram) });
    let closed = false;
    const close = async () => { if (closed) return; closed = true; try { await telegram.stop(); } finally { await boot.close(); } };
    cleanup.push(close);
    boot.runtime.attachSendPolicy({ review: async () => ({ ok: true }), authorizeDispatch: () => ({ ok: true }), ...fixtureOriginContentDedup(stateDir) });
    await vi.waitFor(async () => expect(await boot.runtime.service.options.authorize({ accountId: '123', destination: { chatId: '-100123' } } as never)).toBe(true),
      { timeout: 20_000, interval: 100 });
    return { telegram, runtime: boot.runtime, lifecycle: lifecycle!, close };
  };

  /** The reply script as a session runs it; `credential` is the session's own origin credential. */
  const reply = (credential?: string) => {
    const env: NodeJS.ProcessEnv = {};
    for (const [name, value] of Object.entries(process.env)) if (!/^INSTAR_|proxy$|^CURL_HOME$/i.test(name)) env[name] = value;
    return new Promise<string>((resolve) => {
      execFile('/bin/bash', [script, String(TOPIC), TEXT], { cwd: root,
        env: { ...env, INSTAR_AGENT_HOME: root, ...(credential ? { INSTAR_ORIGIN_TOKEN: credential } : {}) } }, (_error, stdout, stderr) => resolve(stdout + stderr));
    });
  };

  // The watcher, fed from the adapter's history rows as the server feeds it.
  let clock = Date.now();
  const notices: string[] = [];
  const watch = (telegram: TelegramAdapter) => {
    const watcher = buildNeverSilent({ stateDir, logsDir: path.join(root, 'logs'),
      config: () => ({ enabled: true, judge: false, actions: false, frameworkFallback: false, confidenceFloor: 0.8, noticeAfterMs: 120_000 }),
      sessionForTelegramTopic: () => 'example', sessionForSlackChannel: () => null,
      sessionFacts: () => ({ framework: 'claude-code', accountId: null, configHome: null, alive: true, startedAt: 1 }),
      isProtected: () => false, capturePane: () => '> ', poolAccounts: () => [], loginCheck: () => 'ok',
      observeLoginExpired: async () => {}, repairStarted: () => false, swap: async () => ({ swapped: false }),
      profileFor: () => null, writeFramework: async () => false, respawnTopic: async () => false,
      readJevKey: () => null, refereeFor: () => null,
      sendTelegramNotice: async (_topicId, text) => { notices.push(text); return String(notices.length); },
      sendSlackNotice: async () => null, now: () => clock });
    telegram.onMessageLogged = (entry) => watcher.observeLogged('telegram', String(entry.topicId),
      { messageId: String(entry.messageId), text: entry.text, fromUser: entry.fromUser, provenance: entry.provenance });
    return watcher;
  };
  return { start, reply, watch, sent, notices, advance: (ms: number) => { clock += ms; } };
}

describe('an answer that waited in the queue', () => {
  it('server down, answer queued, server up: it arrives once, closes the waiting message and no notice follows', async () => {
    const a = await agent();
    const before = await a.start();
    const credential = await before.lifecycle.issue({ sessionId: 'example', harnessId: 'claude-code', projectDir: '/tmp', configuredModel: 'example-model' });
    a.watch(before.telegram).observeLogged('telegram', String(TOPIC), { messageId: '11', text: 'Is the example report ready?', fromUser: true });
    await before.close();
    const said = await a.reply(credential);

    const after = await a.start();
    const watcher = a.watch(after.telegram);
    expect(watcher.store.openFor('telegram', String(TOPIC))).toHaveLength(1);
    await after.runtime.recoverHeld();
    await after.runtime.recoverHeld();

    expect(a.sent, said).toEqual([expect.stringContaining(TEXT)]);
    expect(after.telegram.getTopicHistory(TOPIC, 10).filter(row => !row.fromUser)).toEqual([expect.objectContaining({ messageId: 101, provenance: 'agent' })]);
    expect(watcher.store.openFor('telegram', String(TOPIC))).toHaveLength(0);
    a.advance(300_000);
    await watcher.watcher.tick();
    expect(a.notices).toEqual([]);
  }, 90_000);

  it.each([['without a session', undefined], ['with a session nobody knows', 'ior1_example-unknown']])('a queued message %s is sent but does not answer', async (_name, credential) => {
    const a = await agent();
    const said = await a.reply(credential);
    const running = await a.start();
    const watcher = a.watch(running.telegram);
    watcher.observeLogged('telegram', String(TOPIC), { messageId: '11', text: 'Is the example report ready?', fromUser: true });
    await running.runtime.recoverHeld();

    expect(a.sent, said).toEqual([expect.stringContaining(TEXT)]);
    expect(running.telegram.getTopicHistory(TOPIC, 10).filter(row => !row.fromUser)).toEqual([expect.objectContaining({ provenance: 'automation' })]);
    expect(watcher.store.openFor('telegram', String(TOPIC))).toHaveLength(1);
  }, 90_000);
});
