/**
 * host-wide-spawn-cap D2 — the server-side retrier for a reply held on capacity (Telegram).
 *
 * The hold is a HELD reply, never a verdict on the text: the classifier reads `CAPACITY_UNAVAILABLE`
 * as `retain`, the route answers 409 `telegram-origin-held` with reason `capacity-hold` (so the relay
 * script reports it held and does not resend), the recovery pass replays the admitted operation on its
 * own ladder, and after the third refused replay the person hears once more that the reply is waiting.
 */
import { describe, it, expect, vi } from 'vitest';
import { policyVerdictClass } from '../../src/messaging/telegram-origin/OriginPolicyClassifier.js';
import { OriginSendPolicyRefusal } from '../../src/messaging/telegram-origin/OriginSendPolicy.js';
import { TelegramOriginHoldError } from '../../src/messaging/telegram-origin/types.js';
import { sendOriginHoldResponse } from '../../src/server/telegramOriginRoutes.js';
import { CapacityRetainedLedger, STILL_WAITING_AFTER_ATTEMPTS } from '../../src/messaging/telegram-origin/CapacityRetained.js';
import { CapacityHoldNotices, telegramCapacityStillWaiting } from '../../src/server/capacityHoldCarriers.js';
import { capacityHoldStillWaitingLine } from '../../src/messaging/capacityHoldNotice.js';

const capacityRefusal = { ok: false as const, status: 422, reason: 'tone-gate-blocked', body: { error: 'tone-gate-blocked', rule: 'CAPACITY_UNAVAILABLE', issue: 'waited 5 s …', suggestion: 'retry', capacityUnavailable: true, capacityReason: 'cap-full', held: 14, cap: 14, lane: 'interactive', latencyMs: 5028 } };
const contentRefusal = { ok: false as const, status: 422, reason: 'tone-gate-blocked', body: { error: 'tone-gate-blocked', rule: 'B2_FILE_PATH', issue: 'a path', suggestion: 'describe it', latencyMs: 300 } };

function fakeRes() {
  const out: { status?: number; body?: Record<string, unknown> } = {};
  return { out, res: { status(code: number) { out.status = code; return this; }, json(body: Record<string, unknown>) { out.body = body; return this; } } as never };
}

describe('a capacity refusal is retained, never a verdict', () => {
  it('the classifier reads CAPACITY_UNAVAILABLE as retain (pin), a real rule as refused', () => {
    expect(policyVerdictClass(capacityRefusal)).toBe('retain');
    expect(policyVerdictClass(contentRefusal)).toBe('refused');
  });

  it('the route answers 409 telegram-origin-held, reason capacity-hold, with the operation to check', () => {
    const { out, res } = fakeRes();
    sendOriginHoldResponse(res, new OriginSendPolicyRefusal(capacityRefusal, 'op-1'));
    expect(out.status).toBe(409);
    expect(out.body).toMatchObject({ error: 'telegram-origin-held', reason: 'capacity-hold', outcome: 'held', operationId: 'op-1', retryable: false,
      capacityUnavailable: true, capacityReason: 'cap-full', held: 14, cap: 14, checkOutcome: '/telegram/origins/operations/op-1/outcome' });
  });

  it('a content block through the boundary still answers its own 422 (the text was judged)', () => {
    const { out, res } = fakeRes();
    sendOriginHoldResponse(res, new OriginSendPolicyRefusal(contentRefusal, 'op-2'));
    expect(out.status).toBe(422);
    expect(out.body).toMatchObject({ error: 'tone-gate-blocked', rule: 'B2_FILE_PATH', operationId: 'op-2' });
  });

  it('a capacity refusal with no operation (nothing admitted) is not dressed as held', () => {
    const { out, res } = fakeRes();
    sendOriginHoldResponse(res, new OriginSendPolicyRefusal(capacityRefusal, null));
    expect(out.status).toBe(422);
    expect(out.body).toMatchObject({ capacityUnavailable: true });
  });

  it('an ordinary hold error is unchanged', () => {
    const { out, res } = fakeRes();
    sendOriginHoldResponse(res, new TelegramOriginHoldError('lease-not-held', 'op-3'));
    expect(out.status).toBe(409);
    expect(out.body).toMatchObject({ error: 'telegram-origin-held', reason: 'lease-not-held', operationId: 'op-3' });
  });
});

describe('the retained ledger', () => {
  const input = (id: string) => ({ operationId: id, chatId: '-100123', topicId: '42', deadlineAt: 2_000_000 });

  it('tells "still waiting" exactly once, on the third refused replay; a delivery clears the entry', () => {
    const l = new CapacityRetainedLedger(() => 1_000);
    expect(l.note(input('a'))).toEqual({ attempts: 1, tellStillWaiting: false });
    expect(l.note(input('a'))).toEqual({ attempts: 2, tellStillWaiting: false });
    expect(l.note(input('a'))).toEqual({ attempts: STILL_WAITING_AFTER_ATTEMPTS, tellStillWaiting: true });
    expect(l.note(input('a'))).toEqual({ attempts: 4, tellStillWaiting: false });
    expect(l.view()).toMatchObject({ channels: ['telegram'], retained: 1, oldestDeadline: 2_000_000, operations: [{ operationId: 'a', topicId: '42', attempts: 4 }] });
    l.clear('a');
    expect(l.has('a')).toBe(false);
    expect(l.view().retained).toBe(0);
  });

  it('is bounded to 256 operations, oldest first out', () => {
    const l = new CapacityRetainedLedger(() => 1_000);
    for (let i = 0; i < 300; i++) l.note(input(`op-${i}`));
    expect(l.view().retained).toBe(256);
    expect(l.has('op-0')).toBe(false);
    expect(l.has('op-299')).toBe(true);
    expect(l.view().operations).toHaveLength(16);
  });
});

describe('the still-waiting line', () => {
  it('goes out once per operation, anchored to the newest person-authored inbound, through the deterministic sender', async () => {
    const notices = new CapacityHoldNotices(() => 1_000);
    const sent: Array<[number, string, unknown]> = [];
    const deps = {
      transport: { sendToTopic: async (t: number, text: string, o?: unknown) => { sent.push([t, text, o]); return {}; } },
      history: () => [{ messageId: 7, fromUser: true }, { messageId: 8, fromUser: false }],
      notices,
    };
    expect(await telegramCapacityStillWaiting(deps, 42, 'op-1')).toBe('sent');
    expect(sent[0]).toEqual([42, capacityHoldStillWaitingLine(), { provenance: 'automation' }]);
    expect(await telegramCapacityStillWaiting(deps, 42, 'op-1')).toBe('deduped');
    expect(await telegramCapacityStillWaiting({ ...deps, history: () => [] }, 43, 'op-2')).toBe('no-anchor');
    expect(sent).toHaveLength(1);
    expect(vi.fn()).toBeDefined();
  });
});
