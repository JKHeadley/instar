// Shared fixture for the Telegram origin HTTP route tests (telegram-origin-routes and
// telegram-origin-held-recovery-http). Moved unchanged from telegram-origin-routes so the
// slow cases can run in a separate file; each test file calls registerOriginRoutesHooks().
import { afterEach, beforeAll, vi } from 'vitest';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { createRoutes } from '../../src/server/routes.js';
import { TelegramOriginRuntime } from '../../src/messaging/telegram-origin/TelegramOriginRuntime.js';
import type { OriginSessionLifecycle } from '../../src/messaging/telegram-origin/OriginSessionRegistry.js';
import { telegramFetch } from '../../src/messaging/telegram-egress.js';
import { compileOriginWorker, temporaryState } from './telegramOriginStore.js';
import { OriginBrowserExecutor } from '../../src/messaging/telegram-origin/OriginBrowserExecutor.js';
import { generateIdentityKeyPair } from '../../src/threadline/ThreadlineCrypto.js';
import { signMessage } from '../../src/core/agentSignatureProvenance.js';
import { NEEDS_CANARY_FIRST_DELAY_MS } from '../../src/server/needsRoutes.js';

let worker: URL;
const runtimes: TelegramOriginRuntime[] = [];
const privateKey = generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
export function registerOriginRoutesHooks(): void {
  beforeAll(async () => { worker = await compileOriginWorker(); });
  afterEach(async () => { for (const runtime of runtimes.splice(0)) await runtime.close(); vi.unstubAllGlobals(); });
}
export async function appHarness(extra: Record<string, unknown> = {}, configExtra: Record<string, unknown> = {},
  /** More of the messaging adapter, beside the recorded send below. */ telegramExtra: Record<string, unknown> = {}) {
  const stateDir = temporaryState(), botToken = `123:${randomUUID()}`;
  let lifecycle: OriginSessionLifecycle | undefined;
  const network = vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    return new Response(JSON.stringify({ ok: true, result: { message_id: 27, chat: { id: -100123 }, message_thread_id: body.message_thread_id } }));
  });
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    const target = new URL(url);
    if (target.origin === 'https://api.telegram.org') return network(url, init);
    const nonce = target.pathname === '/needs' && target.hostname === '127.0.0.1'
      ? target.searchParams.get('canary') : null;
    if (nonce) return Promise.resolve(Response.json({ items: [{ id: `canary:${nonce}` }], count: 1 }));
    throw new Error(`Unexpected fixture fetch to ${target.origin}${target.pathname}`);
  });
  const runtime = await TelegramOriginRuntime.open({ capacityQuietMs: 0, storage: { stateDir, agentId: 'echo' }, workerUrl: worker,
    identity: { agentId: 'echo', agentName: 'Echo', originMachineId: 'studio', originMachineName: 'Mac Studio' },
    signingKey: { privateKey, keyId: 'studio-1', keyEpoch: 1 }, bot: { token: botToken, accountId: 'bot-1', chatId: '-100123' },
    isSessionLive: () => true, attachSessionLifecycle: l => { lifecycle = l; }, display: () => ({}),
    authorize: () => true, diagnoseUnknown: async () => undefined, alertDestinations: () => [],
    getAlertPolicy: () => null, onNoticeState: () => undefined,
  });
  runtimes.push(runtime);
  const sessionToken = await lifecycle!.issue({ sessionId: 'source-session', harnessId: 'codex-cli',
    projectDir: process.cwd(), configuredModel: 'gpt-6-astra' });
  const app = express(); app.use(express.json());
  app.use((req, res, next) => { if (req.get('Authorization') !== 'Bearer agent-test') { res.sendStatus(401); return; } next(); });
  // Router construction schedules the recurring Needs You check. This Telegram
  // fixture has no listening app port and must not leave that timer behind.
  const timeout = vi.spyOn(globalThis, 'setTimeout');
  try {
    app.use(createRoutes({ state: { getSession: () => undefined }, config: { authToken: 'agent-test', stateDir, port: 0, projectName: 'echo',
      messaging: [{ type: 'telegram', enabled: true, config: { token: botToken, chatId: '-100123', lifelineTopicId: 7848 } }], ...configExtra },
      telegramOrigin: runtime, verifyDashboardOperatorSession: (proof: string) => proof === 'operator-test',
      telegram: { sendToTopic: async (topicId: number, text: string) => {
        const response = await telegramFetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: '-100123', message_thread_id: topicId, text }),
        });
        const json = await response.json() as { result: { message_id: number } };
        return { messageId: json.result.message_id, timestamp: new Date().toISOString() };
      }, ...telegramExtra }, sessionManager: { clearInjectionTracker: () => undefined }, ...extra,
    } as never));
  } finally {
    for (const [index, [, delayMs]] of timeout.mock.calls.entries()) {
      const result = timeout.mock.results[index];
      if (delayMs === NEEDS_CANARY_FIRST_DELAY_MS && result?.type === 'return') clearTimeout(result.value);
    }
    timeout.mockRestore();
  }
  return { app, runtime, sessionToken, network, stateDir, botToken, lifecycle: lifecycle! };
}
export async function browserHarness(extra: Record<string, unknown> = {}) {
  const h = await appHarness(extra), asp = generateIdentityKeyPair();
  const invoke = vi.fn(async () => ({ _: 'updateShortSentMessage', id: 83 }));
  const executor = new OriginBrowserExecutor({ service: h.runtime.service, store: () => h.runtime.store,
    accountId: '7812716706', transport: 'telegram-web', authorize: () => true,
    signBody: (body, topicId, timestamp) => signMessage({ agentId: 'echo', body, topicId, timestamp, privateKey: asp.privateKey }).text,
    driverFactory: async () => ({ canary: async () => ({ transport: 'web-k', accountId: '7812716706', buildId: 'fixture', supported: true }),
      readSnapshot: async () => ({ text: 'fixture', accountId: '7812716706' }), invoke, close: async () => undefined }),
    resolveAgentPublicKey: () => asp.publicKey, clockSkewMs: () => 0, isProfileExclusivelyOwned: () => true });
  h.runtime.browsers.set('operator', { executor, resolvePeer: async () => ({ _: 'inputPeerChannel', channel_id: '123', access_hash: '456' }) });
  const send = (text: string, metadata?: Record<string, unknown>) => request(h.app).post('/telegram/browser/operator/send')
    .set('Authorization', 'Bearer agent-test').set('X-Instar-Origin-Session', h.sessionToken)
    .send({ text, destination: { kind: 'channel', id: '123', topicId: 42 }, ...(metadata ? { metadata } : {}) });
  return { ...h, invoke, executor, send };
}
