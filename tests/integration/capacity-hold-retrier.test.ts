/**
 * host-wide-spawn-cap D2 — a reply to a person held on capacity rides the origin boundary (Tier 2).
 *
 * Production Boot, the real adapter and the real reply route. The outbound check sheds on capacity:
 * the route answers 409 `telegram-origin-held` with reason `capacity-hold` (never a 422 the relay
 * script would read as "revise and retry"), the operation is ADMITTED durably, the network is never
 * called, and the recovery pass replays it; a replay refused again on capacity leaves it admitted and
 * counted. A content block through the same path keeps its 422 and is never admitted.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { allowSlowOriginRecording, compileOriginWorker } from '../helpers/telegramOriginStore.js';
import { bootTelegramOrigin } from '../../src/messaging/telegram-origin/TelegramOriginBoot.js';
import type { OriginSessionLifecycle } from '../../src/messaging/telegram-origin/OriginSessionRegistry.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { createRoutes } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { waitForOriginDisplayReady } from '../helpers/telegramOriginReady.js';
import { _resetCapacityHoldNoticesForTest } from '../../src/server/capacityHoldCarriers.js';

let worker: URL;
const closes: Array<() => Promise<void>> = [];
beforeAll(async () => { worker = await compileOriginWorker(); });
afterEach(async () => {
  try { for (const close of closes.splice(0).reverse()) await close(); }
  finally { vi.restoreAllMocks(); vi.unstubAllGlobals(); _resetCapacityHoldNoticesForTest(); }
}, 30_000);

type GateMode = 'shed' | 'pass' | 'block';
const SHED = { pass: false, rule: 'CAPACITY_UNAVAILABLE', issue: 'waited 5 s for a spawn slot: cap-full; 14 of 14 slots held, 12 by background work', suggestion: 'Held (fail-closed) under load; retry shortly.',
  latencyMs: 5028, capacityUnavailable: true, capacityReason: 'cap-full', capacityDetail: { lane: 'interactive', liveBackground: 12, liveInteractive: 2, effectiveCap: 14, effectiveCapSource: 'declarations' } };
const BLOCK = { pass: false, rule: 'B2_FILE_PATH', issue: 'a file path', suggestion: 'describe it in words', latencyMs: 300 };

async function harness() {
  const root = await mkdtemp('/tmp/caphold-'), stateDir = path.join(root, '.instar');
  await mkdir(path.join(stateDir, 'state'), { recursive: true });
  const token = '123:capacity-hold-fixture';
  const config = { projectDir: root, stateDir, projectName: 'echo', port: 0, authToken: 'agent-test',
    messaging: [{ type: 'telegram', enabled: true, config: { token, chatId: '-100123', lifelineTopicId: 7848 } }] };
  await writeFile(path.join(stateDir, 'config.json'), JSON.stringify(config));
  let messageId = 120;
  const nativeFetch = globalThis.fetch;
  const network = vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    return new Response(JSON.stringify({ ok: true, result: { message_id: ++messageId, chat: { id: -100123 }, message_thread_id: body.message_thread_id } }));
  });
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => String(url).startsWith('https://api.telegram.org/') ? network(url, init) : nativeFetch(url, init));
  const gate = { mode: 'shed' as GateMode, reviews: 0 };
  let lifecycle: OriginSessionLifecycle | undefined;
  const boot = await bootTelegramOrigin({ config: config as never, token, noticeOwner: true, workerUrl: worker, holdsLease: () => true, isSessionLive: () => true,
    attachSessionLifecycle: value => { lifecycle = value; }, diagnoseUnknown: async () => undefined, onNoticeState: () => undefined });
  allowSlowOriginRecording(boot.runtime.service);
  const adapter = new TelegramAdapter({ token, chatId: '-100123' }, stateDir, { suppressLifelineAutoCreate: true });
  const app = express(); app.use(express.json());
  app.use((req, res, next) => { if (req.get('Authorization') !== 'Bearer agent-test') { res.sendStatus(401); return; } next(); });
  app.use(createRoutes({
    state: { getSession: () => undefined }, config, telegramOrigin: boot.runtime, telegram: adapter,
    messagingToneGate: { review: async () => { gate.reviews++; return gate.mode === 'pass' ? { pass: true, latencyMs: 1 } : gate.mode === 'shed' ? SHED : BLOCK; } },
    // The topic's verified operator: a PERSON is waiting (D2's second lane input).
    topicOperatorStore: { asVerifiedOperator: () => ({ uid: 'uid-operator', displayName: 'Justin' }), all: () => ({ 42: { uid: 'uid-operator', displayName: 'Justin' } }) },
    sessionManager: { clearInjectionTracker: () => undefined },
  } as never));
  await waitForOriginDisplayReady(boot.runtime, { chatId: '-100123', topicId: '42' });
  const sessionToken = await lifecycle!.issue({ sessionId: 'http-capacity-hold-1', harnessId: 'codex-cli', projectDir: root, configuredModel: 'fixture-model' });
  const close = async () => {
    await adapter.stop(); await boot.close();
    await SafeFsExecutor.safeRm(root, { recursive: true, force: true, operation: 'test:capacity-hold-retrier:cleanup' });
  };
  closes.push(close);
  const reply = (text: string) => request(app).post('/telegram/reply/42').set('Authorization', 'Bearer agent-test').set('X-Instar-Origin-Session', sessionToken).send({ text });
  const read = (p: string) => request(app).get(p).set('Authorization', 'Bearer agent-test');
  return { runtime: boot.runtime, network, gate, reply, read };
}

describe('a reply held on capacity rides the origin boundary', () => {
  it('409 held with reason capacity-hold; admitted, never sent; replayed and retained while the gate keeps shedding', async () => {
    const h = await harness();
    const first = await h.reply('The report you asked for is ready and attached below.');
    expect(first.status, first.text).toBe(409);
    expect(first.body).toMatchObject({ error: 'telegram-origin-held', reason: 'capacity-hold', outcome: 'held', retryable: false, capacityUnavailable: true, capacityReason: 'cap-full', held: 14, cap: 14 });
    const operationId = first.body.operationId as string;
    expect(typeof operationId).toBe('string');
    expect(first.body.checkOutcome).toBe(`/telegram/origins/operations/${operationId}/outcome`);
    expect(h.network).not.toHaveBeenCalled();
    expect(h.gate.reviews).toBe(1); // the route's review; the boundary carried the refusal, no second gate call
    const row = (await h.runtime.store.listOrigins()).records.find(r => r.operation?.operationId === operationId);
    expect(row?.operation?.state).toBe('admitted'); // retained for the recovery pass, never a terminal failure

    // The recovery pass replays it: still shedding → refused again → still admitted, counted, no network.
    const replay = await h.runtime.recoverHeld();
    expect(replay.processed).toBeGreaterThanOrEqual(1);
    expect(h.network).not.toHaveBeenCalled();
    expect(h.gate.reviews).toBe(2);
    const after = (await h.runtime.store.listOrigins()).records.find(r => r.operation?.operationId === operationId);
    expect(after?.operation?.state).toBe('admitted');
    expect(h.runtime.capacityRetained.view()).toMatchObject({ channels: ['telegram'], retained: 1, operations: [{ operationId, topicId: '42', attempts: 1 }] });

    // The outcome route the relay script queries still holds the reply, and /spawn-limiter shows the hold.
    const outcome = await h.read(`/telegram/origins/operations/${operationId}/outcome`);
    expect(outcome.status, outcome.text).toBe(200);
    expect(outcome.body).toMatchObject({ outcome: 'pending', safeToResend: false }); // what makes the relay script say HELD, do not resend
    const limiter = await h.read('/spawn-limiter');
    expect(limiter.body.capacityHolds).toMatchObject({ channels: ['telegram'], retained: 1 });
  }, 60_000);

  it('CONTROL: a content block through the same path keeps its 422 and is never admitted', async () => {
    const h = await harness();
    h.gate.mode = 'block';
    const r = await h.reply('see /Users/justin/.instar/config.json for the value');
    expect(r.status, r.text).toBe(422);
    expect(r.body).toMatchObject({ error: 'tone-gate-blocked', rule: 'B2_FILE_PATH' });
    expect(r.body.operationId).toBeUndefined();
    expect((await h.runtime.store.listOrigins()).records.filter(row => row.operation?.state === 'admitted')).toHaveLength(0);
    expect(h.network).not.toHaveBeenCalled();
  }, 60_000);

  it('CONTROL: a passing review sends as before', async () => {
    const h = await harness();
    h.gate.mode = 'pass';
    const r = await h.reply('All done: the change is merged and deployed.');
    expect(r.status, r.text).toBe(200);
    expect(h.network).toHaveBeenCalledTimes(1);
    expect(h.runtime.capacityRetained.view().retained).toBe(0);
  }, 60_000);
});
