/**
 * S2251 — a resting update and the machine that serves Telegram: written on a machine that does not
 * serve (the forward ladder sends it), or on one that stops serving while the update waits. Two real
 * runtimes with their own store workers on one clock; the signed call between them is a direct call.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { TelegramOriginRuntime } from '../../src/messaging/telegram-origin/TelegramOriginRuntime.js';
import { handleOriginMesh } from '../../src/messaging/telegram-origin/OriginMesh.js';
import { classifyHolderReceipt, forwardReplyToHolder, recoverForwardedHold, submitOriginToHolder, HOLD_REASON_LEASE_NOT_HELD } from '../../src/messaging/telegram-origin/OriginForwardToHolder.js';
import type { ForwardDeps, ForwardLeaseView, ForwardRecoveryDeps, HeldForwardDetail } from '../../src/messaging/telegram-origin/OriginForwardToHolder.js';
import type { OriginSendPolicyDecision } from '../../src/messaging/telegram-origin/OriginSendPolicy.js';
import type { TelegramOriginRecord } from '../../src/messaging/telegram-origin/types.js';
import { allowSlowOriginRecording, compileOriginWorker, SLOW_DISK_STORE_REQUEST_TIMEOUT_MS, temporaryState } from '../helpers/telegramOriginStore.js';
import { fixtureOriginContentDedup } from '../helpers/originContentDedup.js';
import { MIN, movableClock } from '../helpers/unaskedUpdate.js';

let worker: URL;
const open: Array<() => Promise<void>> = [];
beforeAll(async () => { worker = await compileOriginWorker('retry-clock'); });
afterEach(async () => { for (const close of open.splice(0)) await close(); vi.unstubAllGlobals(); });

const HINT: OriginSendPolicyDecision = { ok: false, status: 422, reason: 'tone-gate-advisory',
  body: { error: 'tone-gate-advisory', notSent: true, rule: 'B11_STYLE_MISMATCH', issue: 'internal', suggestion: 'Say it shorter.', decisionRef: 'dq-7' } };
const REFUSAL: OriginSendPolicyDecision = { ok: false, status: 422, reason: 'credential-exposure-guard', body: { error: 'Message blocked', blockedBy: 'credential-exposure-guard', overridable: false } };

async function boot() {
  const clock = movableClock(), keys = generateKeyPairSync('ed25519');
  const privateKey = keys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), publicKey = keys.publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const sent: string[] = [], reviews: OriginSendPolicyDecision[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string) as { text: string; chat_id: string; message_thread_id: number };
    sent.push(body.text);
    return new Response(JSON.stringify({ ok: true, result: { message_id: 900 + sent.length, chat: { id: body.chat_id }, message_thread_id: body.message_thread_id } }));
  });
  const serving = { machine: 'tower' };
  const machine = async (id: 'tower' | 'laptop') => {
    const stateDir = temporaryState();
    const runtime = await TelegramOriginRuntime.open({ capacityQuietMs: 0, workerUrl: worker,
      storage: { stateDir, agentId: 'echo', requestTimeoutMs: SLOW_DISK_STORE_REQUEST_TIMEOUT_MS, retryClock: clock.shared } as never,
      identity: { agentId: 'echo', agentName: 'Echo', originMachineId: id, originMachineName: id }, signingKey: { privateKey, keyId: `${id}:1`, keyEpoch: 1 },
      // The egress register is one per process and keyed by the token; in use the two machines are two processes.
      bot: { accountId: '123', token: `123:${randomUUID()}` }, display: () => ({ agent: { enabled: false } }), authorize: request => request.destination.chatId === '-100123',
      holdsLease: () => serving.machine === id, authorizeOrigin: () => true, isSessionLive: () => true,
      diagnoseUnknown: async () => undefined, alertDestinations: () => [], getAlertPolicy: () => null, onNoticeState: () => undefined });
    allowSlowOriginRecording(runtime.service);
    runtime.attachSendPolicy({ review: async () => (id === 'tower' ? reviews.shift() : undefined) ?? { ok: true }, authorizeDispatch: () => ({ ok: true }), ...fixtureOriginContentDedup(stateDir) });
    open.push(() => runtime.close());
    return runtime;
  };
  open.push(async () => clock.restore());
  const tower = await machine('tower'), laptop = await machine('laptop');
  const resolveKey = (machineId: string) => ({ machineId, agentId: 'echo', keyId: `${machineId}:1`, keyEpoch: 1, publicKey, validFrom: 0, validUntil: null, revokedAt: null });
  const ask = async (command: Parameters<typeof handleOriginMesh>[0]['command']) => ({ ok: true, result: await handleOriginMesh({ runtime: tower, command, authenticatedSender: 'laptop', resolveKey }) });
  const lease: ForwardLeaseView = { selfMachineId: 'laptop', leaseHolder: () => serving.machine, holdsLease: () => serving.machine === 'laptop', isHolderHealthy: () => true };
  const { store, service } = laptop;
  const rehold = (operationId: string, detail: HeldForwardDetail) => store.recordOperationState({ operationId, state: 'held', holdReason: HOLD_REASON_LEASE_NOT_HELD, holdDetail: detail as unknown as Record<string, unknown> });
  const deps: ForwardDeps = { lease, sleep: async () => undefined, now: Date.now, settleTimeoutMs: 200,
    prepare: async (owner, input, operationId) => {
      const run = () => service.prepareBot({ method: 'sendMessage', accountId: '123', params: { chat_id: input.chatId, text: input.text, message_thread_id: input.topicId }, executionOwnerMachineId: owner,
        ...(operationId === undefined ? {} : { operationId }), policyInput: service.currentSendPolicyInput(input.text) });
      const operation = service.hasProducerContext() ? run() : service.runAsRecordedProducer(input.replacement?.record ?? session, run);
      service.authorizeSendPolicyDispatch(operation.record); await service.recordIntent(operation);
      return operation;
    },
    submit: async (owner, operation) => submitOriginToHolder({ operation, send: ask, expectedOwner: owner }),
    hold: async (operation, detail) => { await service.admit(operation); return rehold(operation.record.operationId, detail); },
    rest: async (operation, detail, until) => { await service.admit(operation); return store.restAdmission({ operationId: operation.record.operationId, until, detail: detail as unknown as Record<string, unknown> }); },
    advisory: { rehold,
      supersede: async (originalId, next, detail) => {
        const answer = service.currentAdvisoryAnswer();
        const ok = await store.supersedeWithAdmission({ operationId: originalId, admission: next.admission, holdReason: HOLD_REASON_LEASE_NOT_HELD, holdDetail: detail as unknown as Record<string, unknown>,
          ...(answer ? { firstPreparedAt: answer.firstPreparedAt } : {}) });
        service.settleAdvisoryAnswer(ok ? 'superseded' : 'closed');
        return ok;
      },
      resolve: (operationId, deliveryMachineId, receiptJson) => store.recordForwardedAcceptance({ operationId, deliveryMachineId, receiptJson }),
      markAdvisory: (operationId, verdict) => store.markForwardAdvisory({ operationId, verdict: verdict as unknown as Record<string, unknown> }),
      markRefused: (operationId, verdict) => store.mergeHoldDetail({ operationId, patch: { ownerVerdict: verdict } }) } };
  const recovery: ForwardRecoveryDeps = { lease, prepare: deps.prepare, submit: deps.submit, now: Date.now, rehold,
    receipt: async (owner, operationId) => classifyHolderReceipt(await ask({ type: 'telegram-origin', protocol: 'instar-telegram-origin-v1', action: 'receipt', operationId }), operationId, owner),
    resolve: deps.advisory!.resolve, settleUnknown: (operationId, deliveryMachineId) => store.recordForwardedOutcomeUnknown({ operationId, deliveryMachineId }),
    supersede: (operationId, next, detail, carrier) => store.supersedeWithAdmission({ operationId, admission: next.admission, holdReason: HOLD_REASON_LEASE_NOT_HELD, holdDetail: detail as unknown as Record<string, unknown>,
      ...(carrier ? { firstPreparedAt: carrier.firstPreparedAt, lateMarkedAt: carrier.lateMarkedAt } : {}) }),
    mergeDetail: (operationId, patch) => store.mergeHoldDetail({ operationId, patch: patch as Record<string, unknown> }),
    markAdvisory: deps.advisory!.markAdvisory, onAdvisory: row => laptop.handAdvisory(row), onOwnerVerdict: (row, verdict) => laptop.handOwnerVerdict(row, verdict),
    sendLocal: async () => { throw new Error('this machine sends nothing itself here'); } };
  // Its author has ended: no line can reach a session.
  Object.assign(laptop.options, { forwardRecovery: (operation: Parameters<typeof recoverForwardedHold>[2], row: Parameters<typeof recoverForwardedHold>[1]) => recoverForwardedHold(recovery, row, operation),
    isSessionLive: () => false, injectSessionLine: () => false, raiseHandBackItem: () => undefined,
    sendForEndedAuthor: async ({ topicId, text, detail }: { topicId: number; text: string; detail: Partial<HeldForwardDetail> }) =>
      forwardReplyToHolder(deps, { topicId, chatId: '-100123', text, kindMetadata: detail.kindMetadata, advisoryReplacementOf: service.currentAdvisoryAnswer()?.originalId }) });
  const seed = service.runAsAutomation('telegram-server', () => service.prepareBot({ method: 'sendMessage', accountId: '123', params: { chat_id: '-100123', message_thread_id: 42, text: 'seed' } }));
  const session = { ...seed.record, producerKind: 'session', producerId: 'session', sessionId: 'session-1', sessionIncarnation: 'incarnation-1', harnessId: 'claude-code', harnessName: 'Claude Code' } as TelegramOriginRecord;
  const rest = (text: string) => ({ until: Date.now() + 10 * MIN, topicId: 42, text, replacements: 0 });
  return { tower, laptop, sent, reviews, serving, clock,
    /** Written while another machine serves Telegram. */
    forwarded: async (text: string, kindMetadata?: Record<string, unknown>) => service.runAsRecordedProducer(session, () => forwardReplyToHolder(deps, { topicId: 42, chatId: '-100123', text, rest: rest(text), ...(kindMetadata ? { kindMetadata } : {}) })),
    /** Written on the machine that serves Telegram itself at this moment. */
    own: async (text: string) => service.runAsRecordedProducer(session, async () => {
      service.setRest(rest(text));
      return service.sendBot({ method: 'sendMessage', accountId: '123', params: { chat_id: '-100123', message_thread_id: 42, text } }, async () => { throw new Error('sent before its time'); }).catch((error: unknown) => error);
    }) as Promise<{ operationId: string; goesOutAt?: number }>,
    tick: async () => { await laptop.runForwardLadder(); await laptop.tendResting(); } };
}

describe('a resting update when another machine serves Telegram', () => {
  it('written on a machine that does not serve: the other one gets nothing before the time, then sends it once', async () => {
    const h = await boot();
    expect(await h.forwarded('The green door is open.')).toMatchObject({ kind: 'held', lastAttempt: 'resting', goesOutAt: Date.now() + 10 * MIN });
    h.clock.advance(10 * MIN - 1000); await h.tick(); await h.laptop.recoverHeld();
    expect(h.sent).toEqual([]);
    expect((await h.tower.store.listOrigins()).records).toEqual([]);
    h.clock.advance(2000); await h.tick(); await h.tick();
    expect(h.sent).toEqual(['The green door is open.']);
  });

  it('keeps the sender\'s answer to a hint while it waits', async () => {
    const h = await boot(), answered = { toneAdvisoryAck: 'B11_STYLE_MISMATCH', toneAdvisoryAckReason: 'the long form is wanted' };
    const { operationId } = await h.forwarded('The green door is open.', answered) as { operationId: string };
    expect((await h.laptop.store.getOperation(operationId))?.operation?.holdDetail).toMatchObject({ lastAttempt: 'resting', kindMetadata: answered });
  });

  it('withdrawn before its time or at that moment: never a message after "withdrawn"', async () => {
    const h = await boot();
    const first = await h.forwarded('Door one.') as { operationId: string };
    expect(await h.laptop.store.withdrawResting({ operationId: first.operationId })).toBe(true);
    const second = await h.forwarded('Door two.') as { operationId: string };
    h.clock.advance(11 * MIN);
    const [, withdrawn] = await Promise.all([h.tick(), h.laptop.store.withdrawResting({ operationId: second.operationId })]);
    await h.tick();
    expect(h.sent).toEqual(withdrawn ? [] : ['Door two.']);
  });

  it('the serving moves away while it waits and does not come back: the new machine sends it once', async () => {
    const h = await boot();
    h.serving.machine = 'laptop';
    expect(await h.own('The green door is open.')).toMatchObject({ reason: 'lease-not-held', goesOutAt: Date.now() + 10 * MIN });
    h.serving.machine = 'tower';
    h.clock.advance(10 * MIN + 1000); await h.tick(); await h.tick();
    expect(h.sent).toEqual(['The green door is open.']);
  });

  it('its author has ended and the check has only a hint: sent once; a real refusal is not sent', async () => {
    const h = await boot();
    h.reviews.push(HINT);
    await h.forwarded('The green door is open.');
    h.clock.advance(11 * MIN); await h.tick(); await h.tick();
    expect(h.sent).toEqual(['The green door is open.']);
    h.reviews.push(REFUSAL);
    await h.forwarded('The key is under the stone.');
    h.clock.advance(11 * MIN); await h.tick(); await h.tick();
    expect(h.sent).toHaveLength(1);
  });
});
