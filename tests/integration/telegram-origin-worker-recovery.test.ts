import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { createRoutes } from '../../src/server/routes.js';
import { TelegramOriginRuntime } from '../../src/messaging/telegram-origin/TelegramOriginRuntime.js';
import type { OriginSessionLifecycle } from '../../src/messaging/telegram-origin/OriginSessionRegistry.js';
import { telegramFetch } from '../../src/messaging/telegram-egress.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { compileStallableOriginWorker, temporaryState } from '../helpers/telegramOriginStore.js';
import { testLoadScale } from '../helpers/loadScale.js';

// Incident 2026-09-26: after a reboot one slow origin-store request latched the
// worker dead and every reply held with execution-admission-unavailable until a
// manual server restart. The reply path must hold during the stall and deliver
// again once the worker recovers — same process, same runtime, same store.
let worker: URL;
const runtimes: TelegramOriginRuntime[] = [];
const privateKey = generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
beforeAll(async () => { worker = await compileStallableOriginWorker(); });
afterEach(async () => { for (const runtime of runtimes.splice(0)) await runtime.close(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function harness(storageTimeouts: { requestTimeoutMs?: number; stallTimeoutMs?: number } = {}) {
  const stateDir = temporaryState(), botToken = `123:${randomUUID()}`;
  let lifecycle: OriginSessionLifecycle | undefined;
  const network = vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    return new Response(JSON.stringify({ ok: true, result: { message_id: 27, chat: { id: -100123 }, message_thread_id: body.message_thread_id } }));
  });
  vi.stubGlobal('fetch', network);
  const runtime = await TelegramOriginRuntime.open({
    capacityQuietMs: 0, storage: { stateDir, agentId: 'echo', requestTimeoutMs: storageTimeouts.requestTimeoutMs ?? 200,
      stallTimeoutMs: storageTimeouts.stallTimeoutMs ?? 800,
      restart: { baseDelayMs: 50, maxDelayMs: 200, maxAttempts: 3, healthyWindowMs: 1 } },
    workerUrl: worker,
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
  app.use(createRoutes({ state: { getSession: () => undefined }, config: { authToken: 'agent-test', stateDir, port: 0, projectName: 'echo',
    messaging: [{ type: 'telegram', enabled: true, config: { token: botToken, chatId: '-100123', lifelineTopicId: 7848 } }] },
    telegramOrigin: runtime, verifyDashboardOperatorSession: (proof: string) => proof === 'operator-test',
    telegram: { sendToTopic: async (topicId: number, text: string) => {
      const response = await telegramFetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: '-100123', message_thread_id: topicId, text }),
      });
      const json = await response.json() as { result: { message_id: number } };
      return { messageId: json.result.message_id, timestamp: new Date().toISOString() };
    } }, sessionManager: { clearInjectionTracker: () => undefined },
  } as never));
  const reply = (text: string) => request(app).post('/telegram/reply/42')
    .set('Authorization', 'Bearer agent-test').set('X-Instar-Origin-Session', sessionToken).send({ text });
  return { app, runtime, network, stateDir, reply };
}

/** The stall case's own per-test limit, the same under every config (the push config's 10 s default is
 *  shorter than this case's real bounds). At the cap of 5: up to 51 s of ready wait, then up to 15 s of held
 *  retries and the requests, so 120 s keeps every stretched window and helper bound inside the test, and
 *  the store's deadline can never fire after the test ends. */
const STALL_TEST_TIMEOUT_MS = 120_000;

describe('Telegram reply path across an origin worker stall', () => {
  it('delivers a queued reply even when a newer message exists in its topic (native-conversation-base §3a, causal rule)', async () => {
    // This tests causal replay policy, not storage deadlines. Use the same bounded
    // loaded-machine worker budget as the replacement-policy case below.
    const h = await harness({ requestTimeoutMs: 2000, stallTimeoutMs: 5000 });
    h.runtime.service.options.authorize = async () => false;
    const held = await h.reply('Status written before the conversation moved on.');
    expect(held.status).toBe(409);
    expect(h.network).not.toHaveBeenCalled();
    // The session's own acknowledgment and a newer user message exist; neither ends the reply.
    h.runtime.service.options.authorize = async () => true;
    expect((await h.reply('A newer acknowledgment from the same session.')).status).toBe(200);
    expect(h.network).toHaveBeenCalledTimes(1);

    await h.runtime.recoverHeld();

    expect(h.network).toHaveBeenCalledTimes(2);
    expect(JSON.parse(h.network.mock.calls[1][1].body as string).text).toContain('Status written before the conversation moved on.');
    const records = (await h.runtime.store.listOrigins()).records;
    expect(records.map(r => r.operation?.state).sort()).toEqual(['accepted', 'accepted']);
    expect(records.some(r => r.operation?.state === 'suppressed')).toBe(false);
  });

  it('holds during the stall and delivers again after automatic recovery, with no server restart', async () => {
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => undefined);
    // The stall below is 60 s, so a held reply and the stall-driven restart do not depend on short deadlines.
    // With the 200 ms default, the first request to the freshly started generation could miss its deadline on a
    // loaded machine and be held (409) right after the store read ready (Local Verify, PR 4103, 2026-11-29).
    // Both deadlines stretch with the load scale together, so the stall deadline stays twice the request
    // deadline (the store refuses a stall deadline below the request deadline).
    // The factor is capped at 5 so the whole test (ready wait up to 31 s + 4 s x factor, then up to 15 s of held
    // retries and the requests) stays well inside the 120 s test timeout at any INSTAR_TEST_LOAD_SCALE.
    const factor = Math.min(testLoadScale(), 5);
    const h = await harness({ requestTimeoutMs: 2000 * factor, stallTimeoutMs: 4000 * factor });
    const store = h.runtime.store;
    expect((await h.reply('Before the stall.')).status).toBe(200);
    expect(h.network).toHaveBeenCalledTimes(1);

    fs.writeFileSync(path.join(h.stateDir, 'origin-worker-stall-ms'), '60000');
    const held = await h.reply('During the stall.');
    expect(held.status).toBe(409);
    expect(held.body).toMatchObject({ error: 'telegram-origin-held', retryable: false });
    // Fail-closed: nothing reached Telegram while the worker was stuck.
    expect(h.network).toHaveBeenCalledTimes(1);

    await vi.waitFor(() => expect(store.health()).toMatchObject({ state: 'ready', generation: 2 }), { timeout: 31_000 + 4000 * factor }); // the worker itself allows 30 s to start, after the stall deadline (4 s x factor) fires
    // The same store object recovered in place — no runtime reopen, no process restart.
    expect(h.runtime.store).toBe(store);

    // Health can read ready a moment before the reply path accepts again; under load one call landed
    // in that gap and was held (409, Studio main check 2026-12-12). Retry ONLY that expected held answer
    // (409 telegram-origin-held), for up to 15 s. A bounded loop, not vi.waitFor: a transport error (a
    // rejected reply) propagates at once as the direct await did, and any other status fails the 200
    // check below. Each attempt carries its own text, and the send must carry the accepted attempt's
    // exact text, so a replay of an earlier held attempt cannot stand in for it.
    let attempt = 0;
    let acceptedText = '';
    let after = await h.reply(acceptedText = `After recovery. (attempt ${++attempt})`);
    const holdDeadline = Date.now() + 15_000; // inside the 120 s test timeout after the ready wait (35 s at scale 1, 43 s at the default 3, 51 s at most)
    while (after.status === 409 && after.body?.error === 'telegram-origin-held' && Date.now() < holdDeadline) {
      await new Promise((r) => setTimeout(r, 500));
      after = await h.reply(acceptedText = `After recovery. (attempt ${++attempt})`);
    }
    expect(after.status).toBe(200);
    expect(h.network).toHaveBeenCalledTimes(2);
    expect(JSON.parse(h.network.mock.calls[1][1].body as string).text).toContain(acceptedText);

    const status = await request(h.app).get('/telegram/origins/status')
      .set('Authorization', 'Bearer agent-test').set('X-Instar-Operator-Session', 'operator-test');
    expect(status.status).toBe(200);
    expect(status.body.storage.store).toMatchObject({ state: 'ready', restarts: 1, downSince: null });
    expect(status.body.storage.store.lastFailure.reason).toMatch(/^request-stalled/);
    expect(report.mock.calls.filter(([event]) => event.feature === 'telegram-origin.store-worker')).toHaveLength(1);
  }, STALL_TEST_TIMEOUT_MS);

  it('the recovery tick replaces only a store that has given up, never one mid-restart', async () => {
    vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => undefined);
    // This case tests replacement policy, not deadline behavior. Give its real
    // worker enough time under CI contention so scheduling delay is not a failure.
    const h = await harness({ requestTimeoutMs: 2000, stallTimeoutMs: 5000 });
    const store = h.runtime.store;
    vi.spyOn(store, 'health').mockReturnValue({ ...store.health(), state: 'restarting' });
    vi.spyOn(store, 'needsReplacement').mockReturnValue(false);
    await h.runtime.recoverHeld();
    expect(h.runtime.store).toBe(store);
    vi.spyOn(store, 'needsReplacement').mockReturnValue(true);
    await h.runtime.recoverHeld();
    expect(h.runtime.store).not.toBe(store);
    expect(h.runtime.store.isUnavailable()).toBe(false);
    await store.close();
  });
});
