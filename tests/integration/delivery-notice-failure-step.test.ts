/**
 * When the notice about a held reply cannot be given, the log used to say only "TypeError". Now it says at which step
 * it failed and, where one is known, a plain code. Real runtime, real reporter; the platform and the notice are stand-ins.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { reportSessionDelivery } from '../../src/messaging/telegram-origin/SessionDeliveryReporter.js';
import type { OriginSessionLifecycle } from '../../src/messaging/telegram-origin/OriginSessionRegistry.js';
import { TelegramOriginRuntime } from '../../src/messaging/telegram-origin/TelegramOriginRuntime.js';
import { telegramFetch } from '../../src/messaging/telegram-egress.js';
import { compileOriginWorker, temporaryState, allowSlowOriginRecording, SLOW_DISK_STORE_REQUEST_TIMEOUT_MS } from '../helpers/telegramOriginStore.js';
import { fixtureOriginContentDedup } from '../helpers/originContentDedup.js';

type Held = Parameters<typeof reportSessionDelivery>[0];
let worker: URL;
const undo: Array<() => unknown> = [];
beforeAll(async () => { worker = await compileOriginWorker(); });
afterEach(async () => { for (const step of undo.splice(0).reverse()) await step(); });

/** Sends one reply whose answer never comes, so that a notice is due; `notice` is what happens to it. */
async function heldReply(notice: (entry: Held) => Promise<void>) {
  const stateDir = temporaryState(), token = `123:${randomUUID()}`, lines: string[] = [], calls: Held[] = [];
  const privateKey = generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  let lifecycle: OriginSessionLifecycle | undefined;
  const realWarn = console.warn, realFetch = globalThis.fetch;
  undo.push(() => { console.warn = realWarn; globalThis.fetch = realFetch; });
  console.warn = (...parts: unknown[]) => { if (String(parts[0]).includes('session delivery notice')) lines.push(parts.join(' ')); };
  globalThis.fetch = async () => { throw new Error('the connection ended before an answer'); };
  const runtime = await TelegramOriginRuntime.open({ capacityQuietMs: 0, storage: { stateDir, agentId: 'example', requestTimeoutMs: SLOW_DISK_STORE_REQUEST_TIMEOUT_MS }, workerUrl: worker,
    identity: { agentId: 'example', agentName: 'Example', originMachineId: 'machine', originMachineName: 'Machine' },
    signingKey: { privateKey, keyId: 'machine-1', keyEpoch: 1 }, bot: { token, accountId: 'bot-1', chatId: '-100123' },
    isSessionLive: () => true, attachSessionLifecycle: (value) => { lifecycle = value; },
    display: () => ({}), authorize: () => true, diagnoseUnknown: async () => undefined,
    alertDestinations: () => [], getAlertPolicy: () => null, onNoticeState: () => undefined,
    onSessionDeliveryHeld: async (entry) => { calls.push(entry); await notice(entry); } });
  undo.push(() => runtime.close());
  allowSlowOriginRecording(runtime.service);
  runtime.attachSendPolicy({ review: async () => ({ ok: true as const }), authorizeDispatch: () => ({ ok: true }), ...fixtureOriginContentDedup(stateDir) });
  const session = await lifecycle!.issue({ sessionId: 'example-session', harnessId: 'codex-cli', projectDir: stateDir, configuredModel: 'example-model' });
  const until = async (count: number) => { for (let turn = 0; lines.length < count && turn < 400; turn++) await new Promise((resolve) => setTimeout(resolve, 10)); };
  await runtime.service.runWithSessionToken(session, () => telegramFetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST', body: JSON.stringify({ chat_id: '-100123', message_thread_id: 42, text: 'Requested report' }) })).catch(() => undefined);
  await until(1);
  return { runtime, lines, calls, until };
}
const attention = (save: () => Promise<unknown>) => ({ getAttentionItem: () => undefined, clearAttentionCondition: () => undefined, upsertAttentionItem: save }) as unknown as Parameters<typeof reportSessionDelivery>[2]['telegram'];
const failing = (error: Error) => async (): Promise<never> => { throw error; };
/** Node's fetch hides the reason in the cause. */
const refused = () => new TypeError('fetch failed for example-destination', { cause: Object.assign(new Error('example-destination'), { code: 'ECONNREFUSED' }) });

describe('a notice that could not be given names its step in the log', () => {
  it('at once: the connection was refused while sending; later, by the scan: the database was busy while saving', async () => {
    let save: () => Promise<unknown> = async () => undefined;
    const h = await heldReply((entry) => reportSessionDelivery(entry, 42, { telegram: attention(() => save()), sendNotice: failing(refused()) }));
    expect(h.lines).toEqual(['[telegram-origin] session delivery notice unavailable TypeError, step: sending the notice, code: ECONNREFUSED']);
    save = failing(Object.assign(new Error('example-destination'), { code: 'SQLITE_BUSY' }));
    await h.runtime.recoverHeld();
    await h.until(2);
    expect(h.lines.slice(1)).toEqual(['[telegram-origin] session delivery notice retry retained Error, step: saving the attention item, code: SQLITE_BUSY']);
    expect(h.calls.map((entry) => entry.source)).toEqual(['live', 'scan']);
  });

  it('the answer was not a yes: its number is named', async () => {
    const h = await heldReply((entry) => reportSessionDelivery(entry, 42, { telegram: attention(async () => undefined), sendNotice: async () => new Response('example-destination', { status: 503 }) }));
    expect(h.lines).toEqual(['[telegram-origin] session delivery notice unavailable Error, step: confirming the notice, HTTP 503']);
  });

  it('a failure before the first step, an unknown code and the message of the error', async () => {
    const h = await heldReply(failing(Object.assign(new RangeError('example-destination'), { code: 'example-secret' })));
    expect(h.lines).toEqual(['[telegram-origin] session delivery notice unavailable RangeError, step: not named']);
  });
});

describe('what stays', () => {
  it('the reporter gives on the very same error, also one that cannot be written to', async () => {
    const entry = { source: 'live', operationId: 'example', reason: 'delivery-held', chatId: '-100123', threadId: 42, state: 'held' } as Held;
    for (const error of [refused(), Object.freeze(new Error('fixed'))]) {
      const given = await reportSessionDelivery(entry, 42, { telegram: attention(async () => undefined), sendNotice: failing(error) }).catch((caught: unknown) => caught);
      expect(given).toBe(error);
    }
  });
});
