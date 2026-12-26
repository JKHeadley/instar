/**
 * Fault-injection (spec §10) — a message is handled once across simulated crashes and
 * failovers, on the real MessageProcessingLedger:
 *   - crash after the reply was recorded (redelivery is recognized)
 *   - crash mid-processing (the new holder re-runs once from the stored input)
 *   - duplicate provider delivery (recognized + dropped)
 *   - a reply recorded by the other machine (recognized after failover)
 */

import { describe, it, expect, afterEach } from 'vitest';
import { MessageProcessingLedger, computeReplyIdempotencyKey } from '../../src/messaging/MessageProcessingLedger.js';

let ledger: MessageProcessingLedger;
afterEach(() => ledger?.close());

describe('seamlessness fault-injection — a message is handled once', () => {
  it('crash AFTER reply-commit, then a redelivery: the message counts as answered', () => {
    ledger = MessageProcessingLedger.openMemory();
    ledger.record('u1', { platform: 'telegram' });
    ledger.beginProcessing('u1', 1);
    expect(ledger.isActedOn('u1')).toBe(false);
    ledger.commitReply('u1', computeReplyIdempotencyKey('u1', 0), 1);

    // CRASH before cursor_advanced (reply committed, cursor not advanced).
    // The channel redelivers u1 on restart.
    const redeliver = ledger.record('u1', { platform: 'telegram' });
    expect(redeliver.firstSeen).toBe(false);
    expect(ledger.isActedOn('u1')).toBe(true);
  });

  it('crash MID-processing: the new holder re-runs once, and the old one finds the reply recorded', () => {
    ledger = MessageProcessingLedger.openMemory();
    // Old holder begins processing under epoch 1, then dies (no reply).
    ledger.record('u2', { platform: 'telegram', input: '{"text":"do the thing"}' });
    ledger.beginProcessing('u2', 1);

    // Lease moves to a new holder at epoch 2 (failover). The stuck entry is
    // reclaimable past maxProcessingMs.
    const started = Date.parse(ledger.get('u2')!.processingStartedAt!);
    const stuck = ledger.reclaimStuck(60_000, started + 61_000);
    expect(stuck.map((e) => e.dedupeKey)).toContain('u2');
    expect(stuck[0].inputSnapshot).toBe('{"text":"do the thing"}'); // re-run from stored input

    // New holder re-claims + replies under epoch 2.
    expect(ledger.beginProcessing('u2', 2)).toBe(true);
    expect(ledger.isActedOn('u2')).toBe(false);
    ledger.commitReply('u2', computeReplyIdempotencyKey('u2', 0), 2);
    expect(ledger.isActedOn('u2')).toBe(true);
  });

  it('duplicate provider delivery during a transfer window is dropped', () => {
    ledger = MessageProcessingLedger.openMemory();
    const r1 = ledger.record('u3', { platform: 'telegram' });
    const r2 = ledger.record('u3', { platform: 'telegram' }); // overlap redelivery
    expect(r1.firstSeen).toBe(true);
    expect(r2.firstSeen).toBe(false);
  });

  it('a reply marker from the other machine counts as answered after failover', () => {
    ledger = MessageProcessingLedger.openMemory();
    ledger.record('u5', { platform: 'telegram' });
    expect(ledger.isActedOn('u5')).toBe(false);
    // The other machine replied + propagated the marker over the surviving medium.
    ledger.applyRemoteReplyMarker('u5', { platform: 'telegram', replyIdempotencyKey: 'k', epoch: 2 });
    expect(ledger.isActedOn('u5')).toBe(true);
  });
});
