// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier 1 — one captured instruction is one order (2026-12-08 triage: 363 order rows
 * held ~57 messages, one copy per recipient topic). The capture's retry id is the
 * message content, so copies sent to several sessions share one derived order id and
 * the store's existing same-id dedupe keeps one row.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { OrderStore } from '../../src/orders/OrderStore.js';
import { OrderService } from '../../src/orders/OrderService.js';
import { captureRetryId } from '../../src/orders/orderModel.js';

let tmpDir: string;
let tracker: CommitmentTracker;
const NOW = Date.parse('2026-12-08T15:00:00Z');
const due = '2026-12-08T20:00:00.000Z';
const issuer = { session: 'echo-chief-of-staff', conversationKey: 'telegram:141385', verified: false };
const capture = { unconfirmed: true, localOnly: true } as const;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orders-capture-'));
  tracker = new CommitmentTracker({ stateDir: tmpDir, liveConfig: new LiveConfig(tmpDir), originMachineId: 'm_self' });
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/orders-capture-one-per-instruction.test.ts' });
});

function service() {
  return new OrderService({
    store: new OrderStore(tracker),
    selfMachineId: () => 'm_self',
    leaseHolder: () => 'm_self',
    conversationKnown: (k) => k.startsWith('telegram:'),
    now: () => NOW,
  });
}

const subject = 'Throughput: for the six single-file checks, book the Mini';
const sentence = 'Report the result before 12:00 PT.';

describe('captureRetryId', () => {
  it('is the same for the same instruction, whatever the spacing or case', () => {
    expect(captureRetryId(subject, sentence, due)).toBe(captureRetryId(`  ${subject.toUpperCase()} `, sentence.replace(' ', '  '), due));
  });
  it('ignores seconds, so a relative time read a moment apart is one due time', () => {
    expect(captureRetryId(subject, sentence, '2026-12-08T20:00:00.000Z')).toBe(captureRetryId(subject, sentence, '2026-12-08T20:00:00.900Z'));
  });
  it('differs when the instruction or its due minute differs', () => {
    const a = captureRetryId(subject, sentence, due);
    expect(captureRetryId(`${subject} now`, sentence, due)).not.toBe(a);
    expect(captureRetryId(subject, 'Report before 13:00 PT.', due)).not.toBe(a);
    expect(captureRetryId(subject, sentence, '2026-12-08T20:01:00.000Z')).not.toBe(a);
  });
});

describe('one message sent to several sessions', () => {
  it('records one order, not one per recipient', async () => {
    const svc = service();
    const retryId = captureRetryId(subject, sentence, due);
    const ids = new Set<string>();
    for (const [i, assignee] of ['telegram:150395', 'telegram:144636', 'telegram:144201'].entries()) {
      const out = await svc.create({ assignee, softDeadlineAt: due, expectedResult: subject, kind: 'routine', retryId, body: sentence }, issuer, { ...capture, sourceMessageId: `msg-${i}` });
      ids.add(out.block.orderId);
    }
    expect(ids.size).toBe(1);
    const rows = tracker.getAll().filter((c) => c.order);
    expect(rows).toHaveLength(1);
    expect(rows[0].order!.assignee.conversationKey).toBe('telegram:150395');
  });

  it('two different instructions from the same sender stay two orders', async () => {
    const svc = service();
    const a = await svc.create({ assignee: 'telegram:150395', softDeadlineAt: due, expectedResult: subject, kind: 'routine', retryId: captureRetryId(subject, sentence, due), body: sentence }, issuer, capture);
    const other = 'Studio Turns: screen r2 instead of r1';
    const b = await svc.create({ assignee: 'telegram:150395', softDeadlineAt: due, expectedResult: other, kind: 'routine', retryId: captureRetryId(other, sentence, due), body: sentence }, issuer, capture);
    expect(b.block.orderId).not.toBe(a.block.orderId);
    expect(tracker.getAll().filter((c) => c.order)).toHaveLength(2);
  });
});
