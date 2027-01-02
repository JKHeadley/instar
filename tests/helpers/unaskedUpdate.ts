// S2251 — one machine with the real origin runtime, its store worker and the real reply route.
// The worker and this process read ONE clock that the test moves, so ten minutes pass at once.
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import express from 'express';
import { vi } from 'vitest';
import { createRoutes } from '../../src/server/routes.js';
import { telegramFetch } from '../../src/messaging/telegram-egress.js';
import type { OriginSessionLifecycle } from '../../src/messaging/telegram-origin/OriginSessionRegistry.js';
import { TelegramOriginRuntime } from '../../src/messaging/telegram-origin/TelegramOriginRuntime.js';
import { fixtureOriginContentDedup } from './originContentDedup.js';
import { allowSlowOriginRecording, SLOW_DISK_STORE_REQUEST_TIMEOUT_MS, temporaryState } from './telegramOriginStore.js';

export const MIN = 60_000;
/** One clock for this process and every store worker started with `shared`. */
export function movableClock() {
  const shared = new SharedArrayBuffer(BigInt64Array.BYTES_PER_ELEMENT), cell = new BigInt64Array(shared), wall = Date.now;
  let at = wall();
  Atomics.store(cell, 0, BigInt(at));
  const spy = vi.spyOn(Date, 'now').mockImplementation(() => at);
  return { shared, advance: (ms: number) => { at += ms; Atomics.store(cell, 0, BigInt(at)); }, restore: () => { spy.mockRestore(); Atomics.store(cell, 0, 0n); } };
}

export interface UnaskedRow { fromUser: boolean; agent: boolean; at: number }
export async function unaskedHarness(worker: URL, minutes = 10) {
  const stateDir = temporaryState(), botToken = `123:${randomUUID()}`, clock = movableClock();
  const privateKey = generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const sent: string[] = [], lines: string[] = [];
  // A person wrote a day ago and got a full answer of five messages.
  const history: UnaskedRow[] = [{ fromUser: true, agent: false, at: Date.now() - 1440 * MIN },
    ...[1, 2, 3, 4, 5].map(n => ({ fromUser: false, agent: true, at: Date.now() - (1440 - n) * MIN }))];
  const serving = { held: true };
  let checks = 0;
  const realFetch = globalThis.fetch;
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (!String(url).startsWith('https://api.telegram.org/')) return realFetch(url, init);
    const body = JSON.parse(init.body as string) as { text: string; message_thread_id: number };
    sent.push(body.text);
    return new Response(JSON.stringify({ ok: true, result: { message_id: 40 + sent.length, chat: { id: -100123 }, message_thread_id: body.message_thread_id } }));
  });
  const start = async () => {
    let lifecycle: OriginSessionLifecycle | undefined;
    const runtime = await TelegramOriginRuntime.open({ capacityQuietMs: 0, workerUrl: worker,
      storage: { stateDir, agentId: 'echo', requestTimeoutMs: SLOW_DISK_STORE_REQUEST_TIMEOUT_MS, retryClock: clock.shared } as never,
      identity: { agentId: 'echo', agentName: 'Echo', originMachineId: 'studio', originMachineName: 'Mac Studio' },
      signingKey: { privateKey, keyId: 'studio-1', keyEpoch: 1 }, bot: { token: botToken, accountId: '123', chatId: '-100123' },
      isSessionLive: () => true, attachSessionLifecycle: value => { lifecycle = value; }, display: () => ({ agent: { enabled: false } }), authorize: () => true,
      holdsLease: () => serving.held, diagnoseUnknown: async () => undefined, alertDestinations: () => [], getAlertPolicy: () => null, onNoticeState: () => undefined });
    allowSlowOriginRecording(runtime.service);
    // Absent on a version without this change, which then sends every message at once.
    Object.assign(runtime.options, { rest: { minutes: () => minutes, history: () => ({ rows: history, complete: true }), openRequest: () => false },
      injectSessionLine: (_binding: unknown, text: string) => { lines.push(text); return true; } });
    const sessionToken = await lifecycle!.issue({ sessionId: 'source-session', harnessId: 'claude-code', projectDir: process.cwd(), configuredModel: 'model-x' });
    const app = express(); app.use(express.json());
    app.use((req, res, next) => { if (req.get('Authorization') !== 'Bearer agent-test') { res.sendStatus(401); return; } next(); });
    app.use(createRoutes({ state: { getSession: () => undefined }, telegramOrigin: runtime, sessionManager: { clearInjectionTracker: () => undefined },
      config: { authToken: 'agent-test', stateDir, port: 0, projectName: 'echo', messaging: [{ type: 'telegram', enabled: true, config: { token: botToken, chatId: '-100123', lifelineTopicId: 7848 } }] },
      telegram: { sendToTopic: async (topicId: number, text: string) => {
        const response = await telegramFetch(`https://api.telegram.org/bot${botToken}/sendMessage`, { method: 'POST',
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: '-100123', message_thread_id: topicId, text }) });
        const json = await response.json() as { result: { message_id: number } };
        return { messageId: json.result.message_id, timestamp: new Date().toISOString() };
      } } } as never));
    // After the routes, which attach the real policy: count the checks at the moment of sending.
    runtime.attachSendPolicy({ review: async () => { checks++; return { ok: true }; }, authorizeDispatch: () => ({ ok: true }), ...fixtureOriginContentDedup(stateDir) });
    return { runtime, app, sessionToken };
  };
  let now = await start();
  /** What the five-second tick of a running server does with a resting update. */
  const tick = async () => { await (now.runtime as unknown as { tendResting?: () => Promise<void> }).tendResting?.(); };
  return { sent, lines, history, serving, clock, tick, checks: () => checks, current: () => now,
    restart: async () => { await now.runtime.close(); now = await start(); },
    close: async () => { clock.restore(); await now.runtime.close(); } };
}
