/**
 * CMT-3286 — the delivery-failure sentinel pays one review per retry of
 * identical, already-reviewed text instead of two.
 *
 * Before: every recovery attempt ran the sentinel's own tone check AND the
 * full review inside /telegram/reply, so each retry of the same text paid two
 * model calls on the shared login. Now the sentinel's own check is skipped for
 * text it already passed cleanly for that delivery; /telegram/reply (the
 * postReply stub here) still receives, and so still reviews, every send.
 *
 * Both sides of each boundary: identical text → one sentinel review across
 * retries; changed text, another delivery, or a fail-open first check → a
 * fresh review; a rejection still finalizes tone-gated.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PendingRelayStore, type PendingRelayRow } from '../../src/messaging/pending-relay-store.js';
import { DeliveryFailureSentinel } from '../../src/monitoring/delivery-failure-sentinel.js';
import { WhoamiCache } from '../../src/messaging/whoami-cache.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { MessagingToneGate } from '../../src/core/MessagingToneGate.js';

let stateDir = '';
let store: PendingRelayStore;

beforeEach(() => {
  stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sentinel-review-once-'));
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  store = PendingRelayStore.open('echo', stateDir);
});
afterEach(() => {
  store.close();
  SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/delivery-sentinel-tone-review-once.test.ts:cleanup' });
});

const PASS = { pass: true, latencyMs: 5 };

function enqueue(id: string, text: string): void {
  store.enqueue({
    delivery_id: id,
    topic_id: 42,
    text_hash: 'a'.repeat(64),
    text: Buffer.from(text, 'utf-8'),
    http_code: 503,
    attempted_port: 4042,
  });
}

/** postReply stands in for /telegram/reply: always 503, so every attempt is a retry. */
function build(review: ReturnType<typeof vi.fn>) {
  const postReply = vi.fn(async (
    _port: number, _token: string, _agentId: string, _topicId: number, _text: string, _deliveryId: string, _isSystem?: boolean,
  ) => ({ status: 503, body: '{"error":"unavailable"}' }));
  const sentinel = new DeliveryFailureSentinel({
    store,
    configPath: path.join(stateDir, 'config.json'),
    readConfig: () => ({ port: 4042, authToken: 'tok', agentId: 'echo' }),
    bootId: 'boot-review-once',
    toneGate: { review } as unknown as MessagingToneGate,
    postReply,
    whoamiCache: new WhoamiCache({ fetchFn: async () => ({ agentId: 'echo', port: 4042 }) }),
  });
  const attempt = (row: PendingRelayRow): Promise<string> => (sentinel as any).processRow(row);
  return { sentinel, postReply, attempt };
}

describe('DeliveryFailureSentinel — one review per retry of identical text', () => {
  it('identical text: the sentinel reviews once, and every retry still goes through /telegram/reply', async () => {
    const id = '44444444-4444-4444-8444-444444444441';
    enqueue(id, 'The build finished and all checks passed.');
    const review = vi.fn().mockResolvedValue(PASS);
    const { postReply, attempt } = build(review);

    expect(await attempt(store.findByDeliveryId(id)!)).toBe('retry');
    expect(await attempt(store.findByDeliveryId(id)!)).toBe('retry');
    expect(await attempt(store.findByDeliveryId(id)!)).toBe('retry');

    expect(review).toHaveBeenCalledTimes(1);
    // The route (which runs its own full review) saw every attempt.
    expect(postReply).toHaveBeenCalledTimes(3);
  });

  it('changed text for the same delivery gets a fresh review', async () => {
    const id = '44444444-4444-4444-8444-444444444442';
    enqueue(id, 'First wording of the reply.');
    const review = vi.fn().mockResolvedValue(PASS);
    const { postReply, attempt } = build(review);

    expect(await attempt(store.findByDeliveryId(id)!)).toBe('retry');
    const row = store.findByDeliveryId(id)!;
    expect(await attempt({ ...row, text: Buffer.from('A different wording of the reply.', 'utf-8') })).toBe('retry');

    expect(review).toHaveBeenCalledTimes(2);
    expect(review.mock.calls[1][0]).toContain('different wording');
    expect(postReply).toHaveBeenCalledTimes(2);
  });

  it('the same text on another delivery gets its own review', async () => {
    const a = '44444444-4444-4444-8444-444444444443';
    const b = '44444444-4444-4444-8444-444444444444';
    enqueue(a, 'Same words.');
    enqueue(b, 'Same words.');
    const review = vi.fn().mockResolvedValue(PASS);
    const { attempt } = build(review);

    await attempt(store.findByDeliveryId(a)!);
    await attempt(store.findByDeliveryId(b)!);
    expect(review).toHaveBeenCalledTimes(2);
  });

  it('a fail-open first check is not remembered: the next retry reviews again', async () => {
    const id = '44444444-4444-4444-8444-444444444445';
    enqueue(id, 'Reply text after a flaky gate.');
    const review = vi.fn()
      .mockRejectedValueOnce(new Error('provider down'))
      .mockResolvedValueOnce({ pass: true, failedOpen: true, latencyMs: 5 })
      .mockResolvedValue(PASS);
    const { postReply, attempt } = build(review);

    await attempt(store.findByDeliveryId(id)!); // gate threw → failed open
    await attempt(store.findByDeliveryId(id)!); // gate failed open → not clean
    await attempt(store.findByDeliveryId(id)!); // clean pass → remembered
    await attempt(store.findByDeliveryId(id)!); // replayed
    expect(review).toHaveBeenCalledTimes(3);
    expect(postReply).toHaveBeenCalledTimes(4);
  });

  it('a rejection still finalizes tone-gated and the queued text is never sent', async () => {
    const id = '44444444-4444-4444-8444-444444444446';
    enqueue(id, 'npm install instar # debug');
    const review = vi.fn().mockResolvedValue({ pass: false, rule: 'B7', issue: 'cli', suggestion: 'plain', latencyMs: 5 });
    const { postReply, attempt } = build(review);

    expect(await attempt(store.findByDeliveryId(id)!)).toBe('tone-gated');
    expect(store.findByDeliveryId(id)!.state).toBe('delivered-tone-gated');
    expect(postReply.mock.calls.find((c) => String(c[4]).includes('npm install'))).toBeUndefined();
  });
});
