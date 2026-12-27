import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { A2ADeliveryTracker } from '../../src/threadline/A2ADeliveryTracker.js';
import { InboundIdLedger } from '../../src/threadline/InboundIdLedger.js';
import { recordInboundAck } from '../../src/threadline/recordInboundAck.js';
import { createOutboxRedeliver } from '../../src/monitoring/A2ARedeliverySentinel.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const PEER = 'a'.repeat(32), OTHER = 'b'.repeat(32);
const NOW = '2030-01-01T12:00:00.000Z';
let tracker: A2ADeliveryTracker, ledger: InboundIdLedger;
beforeEach(() => {
  tracker = A2ADeliveryTracker.openMemory();
  ledger = InboundIdLedger.openMemory({ now: () => Date.parse(NOW), startTimers: false });
  tracker.recordSent({ messageId: 'older', peerFp: PEER, threadId: 'work', sentAt: '2020-01-01T00:00:00.000Z' });
  tracker.recordSent({ messageId: 'newer', peerFp: PEER, threadId: 'work', sentAt: '2020-01-01T00:01:00.000Z' });
});
afterEach(() => { tracker.close(); ledger.close(); });

function accept(id: string, reference: unknown, local = false, thread = 'work', peer = PEER) {
  const admission = ledger.admit({ senderKey: local ? 'local:relay-agent:fictional' : peer,
    messageId: id, ingress: local ? 'relay-agent' : 'relay', threadId: thread });
  if (admission.kind !== 'admitted') throw new Error('fixture admission failed');
  recordInboundAck({ a2aDeliveryTracker: tracker }, {
    threadId: thread, inReplyTo: reference,
    ...(local ? {} : { authenticatedPeerFingerprint: peer }),
  }, { admission: admission.ticket, localVerificationOff: local });
  admission.ticket.recordHandoff('listener'); admission.ticket.finish();
}

function resend(original = 'newer', copy = 'resent-copy') {
  const deps = {
    readOutboxEntry: () => ({ text: 'fictional question', threadId: 'work' }),
    sendAuto: () => copy,
    recordRedelivery: (entry: { messageId: string; peerFp: string; threadId: string | null }, id: string) =>
      tracker.recordRedeliveryCopy(entry.messageId, id, entry.peerFp, entry.threadId, '2029-01-01T00:00:00.000Z'),
  };
  return createOutboxRedeliver(deps)(tracker.get(original)!);
}

describe('accepted local exact replies with verification explicitly off', () => {
  it('records the exact choice and cannot clear a second row on readmission', () => {
    accept('local-answer', 'newer', true);
    expect(tracker.get('newer')?.state).toBe('acked');
    accept('local-answer', 'older', true);
    expect(tracker.get('older')?.state).toBe('awaiting-ack');
  });
  it('records none for a wrong thread and does not choose retroactively', () => {
    accept('local-answer', 'newer', true, 'other-work');
    accept('local-answer', 'newer', true);
    expect(tracker.pending(PEER)).toHaveLength(2);
  });
  it('excludes rows sent after the first admission cutoff', () => {
    tracker.recordSent({ messageId: 'future', peerFp: PEER, threadId: 'work', sentAt: '2031-01-01T00:00:00.000Z' });
    accept('local-answer', 'future', true);
    expect(tracker.get('future')?.state).toBe('awaiting-ack');
  });
});

describe('a server-recorded redelivery copy retains its original accounting row', () => {
  it('settles the original newer row when the reply names its resent copy', () => {
    expect(resend()).toBe(true);
    accept('answer', 'resent-copy');
    expect(tracker.get('newer')?.state).toBe('acked');
    expect(tracker.get('older')?.state).toBe('awaiting-ack');
    expect(tracker.get('resent-copy')).toBeNull();
  });
  it('cannot use a copy belonging to another peer', () => {
    resend(); accept('answer', 'resent-copy', false, 'work', OTHER);
    expect(tracker.pending(PEER)).toHaveLength(2);
  });
  it('requires the original thread for a reply naming a copy', () => {
    resend(); accept('answer', 'resent-copy', false, 'other-work');
    expect(tracker.pending(PEER)).toHaveLength(2);
  });
  it('cannot overwrite an existing copy association', () => {
    resend(); resend('older'); accept('answer', 'resent-copy');
    expect(tracker.get('newer')?.state).toBe('acked');
    expect(tracker.get('older')?.state).toBe('awaiting-ack');
  });
  it('cannot shadow the ID of an unrelated tracked message', () => {
    resend('newer', 'older'); accept('answer', 'older');
    expect(tracker.get('older')?.state).toBe('acked');
    expect(tracker.get('newer')?.state).toBe('awaiting-ack');
  });
  it('does not use an unknown copy ID as thread evidence', () => {
    accept('answer', 'unrecorded-copy');
    expect(tracker.pending(PEER)).toHaveLength(2);
  });
  it('preserves a copy association across a tracker restart', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reply-copy-restart-'));
    tracker.close(); tracker = A2ADeliveryTracker.open('fictional', dir);
    try {
      tracker.recordSent({ messageId: 'newer', peerFp: PEER, threadId: 'work', sentAt: '2020-01-01T00:00:00.000Z' });
      resend(); tracker.close(); tracker = A2ADeliveryTracker.open('fictional', dir);
      accept('answer', 'resent-copy');
      expect(tracker.get('newer')?.state).toBe('acked');
    } finally {
      tracker.close(); tracker = A2ADeliveryTracker.openMemory();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'reply-copy-restart-cleanup' });
    }
  });
  it('does not use a copy recorded after the original admission cutoff', () => {
    tracker.recordRedeliveryCopy('newer', 'future-copy', PEER, 'work', '2031-01-01T00:00:00.000Z');
    accept('answer', 'future-copy');
    expect(tracker.pending(PEER)).toHaveLength(2);
  });
  it('keeps an already settled original from clearing another row', () => {
    resend(); tracker.recordAck('newer'); accept('answer', 'resent-copy');
    expect(tracker.get('older')?.state).toBe('awaiting-ack');
  });
  it('allows a checking-off local copy reply only on the same thread', () => {
    resend(); accept('answer', 'resent-copy', true);
    expect(tracker.get('newer')?.state).toBe('acked');
    expect(tracker.get('older')?.state).toBe('awaiting-ack');
  });
});
