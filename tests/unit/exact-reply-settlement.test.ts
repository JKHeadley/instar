import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { A2ADeliveryTracker } from '../../src/threadline/A2ADeliveryTracker.js';
import { InboundIdLedger } from '../../src/threadline/InboundIdLedger.js';
import { recordInboundAck } from '../../src/threadline/recordInboundAck.js';

const PEER = 'a'.repeat(32), OTHER = 'b'.repeat(32);
const ADMITTED = '2030-01-01T12:00:00.000Z';
let tracker: A2ADeliveryTracker, ledger: InboundIdLedger;
beforeEach(() => {
  tracker = A2ADeliveryTracker.openMemory();
  ledger = InboundIdLedger.openMemory({ now: () => Date.parse(ADMITTED), startTimers: false });
});
afterEach(() => { tracker.close(); ledger.close(); });
function sent(id: string, peer = PEER, thread = 'work', minute = 0) {
  tracker.recordSent({ messageId: id, peerFp: peer, threadId: thread,
    sentAt: `2030-01-01T11:${String(minute).padStart(2, '0')}:00.000Z` });
}
function accepted(id: string, thread = 'work', reference?: string, peer = PEER) {
  const admission = ledger.admit({ senderKey: peer, messageId: id, ingress: 'relay', threadId: thread });
  if (admission.kind !== 'admitted') throw new Error('fixture admission was not accepted');
  const message = { threadId: thread, senderFingerprint: peer, authenticatedPeerFingerprint: peer,
    inboundMessageId: id, ...(reference === undefined ? {} : { inReplyTo: reference }) };
  const options = { admission: admission.ticket, notAfter: ADMITTED };
  recordInboundAck({ a2aDeliveryTracker: tracker }, message, options);
  admission.ticket.recordHandoff('listener');
  admission.ticket.finish();
}
describe('an admitted reply selects only its original outgoing message', () => {
  it('settles the referenced newer row while leaving the older row pending', () => {
    sent('older'); sent('newer', PEER, 'work', 1);
    accepted('answer', 'work', 'newer');
    expect(tracker.get('newer')?.state).toBe('acked');
    expect(tracker.get('older')?.state).toBe('awaiting-ack');
  });
  it('settles the same-peer exact row across threads without moving the answer', () => {
    sent('question');
    accepted('answer', 'other-work', 'question');
    expect(tracker.get('question')?.state).toBe('acked');
    expect(ledger.getRow(PEER, 'answer')?.thread_id).toBe('other-work');
  });
  it('does not settle a wrong-peer reference or fall back to the answer thread', () => {
    sent('other-question', OTHER); sent('our-question', PEER, 'work', 1);
    accepted('answer', 'work', 'other-question');
    expect(tracker.get('other-question')?.state).toBe('awaiting-ack');
    expect(tracker.get('our-question')?.state).toBe('awaiting-ack');
  });
  it('reuses the first selection on readmission instead of acknowledging another row', () => {
    sent('first'); sent('second', PEER, 'work', 1);
    accepted('answer');
    expect(tracker.get('first')?.state).toBe('acked');
    accepted('answer');
    expect(tracker.get('second')?.state).toBe('awaiting-ack');
  });
});
