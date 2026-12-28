import { expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ThreadLog } from '../../src/threadline/ThreadLog.js';
import { A2ARedeliverySentinel } from '../../src/monitoring/A2ARedeliverySentinel.js';
import type { A2ADeliveryTracker } from '../../src/threadline/A2ADeliveryTracker.js';
import type { InboundIdLedger } from '../../src/threadline/InboundIdLedger.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

/** Real retry and silence consumers over the fixture's recorded receipt evidence. */
export async function expectNoReceiptRetryOrSilence(tracker: A2ADeliveryTracker, ledger: InboundIdLedger,
  ids: string[], expected: 'unknown' | 'received' = 'unknown', existingLog?: ThreadLog): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'receipt-recovery-'));
  try {
    const log = existingLog ?? new ThreadLog(dir);
    if (!existingLog) {
      for (const id of ids) {
        const row = tracker.get(id)!;
        // A local display name is not a verified fingerprint or a proven history anchor.
        if (!/^[a-f0-9]{32}$/i.test(row.peerFp)) continue;
        log.append({ threadId: row.threadId!, messageId: id, direction: 'outbound', peerFingerprint: row.peerFp,
          contentDigest: id, textRef: { kind: 'inline', text: 'Invented question.' }, createdAt: row.sentAt });
      }
    }
    const readerModule = '../../src/threadline/' + 'ThreadReplyReconciler.js';
    const { ThreadReplyReconciler } = await import(readerModule);
    const reader = new ThreadReplyReconciler({ tracker, inboundLedger: ledger, threadLog: log });
    for (const id of ids) {
      const result = reader.read(tracker.get(id)!);
      expect(result.kind).toBe(expected);
      if (expected === 'unknown' && tracker.get(id)?.receiptUncertainAt) expect(result).toMatchObject({ reason: 'reference-uncertain' });
    }
    let retries = 0, notices = 0;
    const sentinel = new A2ARedeliverySentinel({ tracker,
      reconcileReply: entry => reader.read(entry), peerMayBeReportedSilent: peer => reader.peerMayBeReportedSilent(peer),
      now: () => Date.now() + 12 * 3600_000,
      redeliver: entry => { if (ids.includes(entry.messageId)) retries++; return true; },
      raiseAttention: () => { notices++; } }, { enabled: true, ttlMs: 1, maxAttempts: 2 });
    for (let sweep = 0; sweep < 8; sweep++) await sentinel.tick();
    expect(retries).toBe(0);
    expect(notices).toBe(0);
  } finally {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'receipt-recovery-fixture' });
  }
}
