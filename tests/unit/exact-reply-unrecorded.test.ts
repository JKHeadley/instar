import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { A2ADeliveryTracker } from '../../src/threadline/A2ADeliveryTracker.js';
import { AdmissionTicket } from '../../src/threadline/InboundIdLedger.js';
import { recordInboundAck } from '../../src/threadline/recordInboundAck.js';
const PEER = 'a'.repeat(32), OTHER = 'b'.repeat(32);
let tracker: A2ADeliveryTracker;
beforeEach(() => {
  tracker = A2ADeliveryTracker.openMemory();
  tracker.recordSent({ messageId: 'older', peerFp: PEER, threadId: 'work', sentAt: '2020-01-01T00:00:00.000Z' });
  tracker.recordSent({ messageId: 'newer', peerFp: PEER, threadId: 'work', sentAt: '2020-01-01T00:01:00.000Z' });
});
afterEach(() => tracker.close());
const message = { threadId: 'work', senderFingerprint: PEER, authenticatedPeerFingerprint: PEER };

describe('default installation and unrecorded admission compatibility', () => {
  it('ledger off: an unreferenced authenticated arrival never guesses the oldest row', () => {
    recordInboundAck({ a2aDeliveryTracker: tracker }, message, { admission: null });
    expect(tracker.get('older')?.state).toBe('awaiting-ack');
    expect(tracker.get('newer')?.state).toBe('awaiting-ack');
  });
  it('a receipt without a reference from another peer on the same thread settles nothing', () => {
    recordInboundAck({ a2aDeliveryTracker: tracker }, { ...message, senderFingerprint: OTHER, authenticatedPeerFingerprint: OTHER });
    expect(tracker.pending(PEER)).toHaveLength(2);
  });
  it('ledger off: an explicit answer settles exactly the newer row', () => {
    recordInboundAck({ a2aDeliveryTracker: tracker }, { ...message, inReplyTo: 'newer' }, { admission: null });
    expect(tracker.get('newer')?.state).toBe('acked');
    expect(tracker.get('older')?.state).toBe('awaiting-ack');
  });
  it('an unrecorded ticket leaves an unreferenced authenticated arrival unknown', () => {
    const ticket = new AdmissionTicket(null, null, null, null, 0, false);
    recordInboundAck({ a2aDeliveryTracker: tracker }, message, { admission: ticket });
    expect(tracker.get('older')?.state).toBe('awaiting-ack');
    expect(tracker.get('newer')?.state).toBe('awaiting-ack');
  });
  it.each([null, new AdmissionTicket(null, null, null, null, 0, false)])('a duplicate exact answer does not clear another row without a recorded ticket (%#)', admission => {
    recordInboundAck({ a2aDeliveryTracker: tracker }, { ...message, inReplyTo: 'newer' }, { admission });
    recordInboundAck({ a2aDeliveryTracker: tracker }, { ...message, inReplyTo: 'newer' }, { admission });
    expect(tracker.get('older')?.state).toBe('awaiting-ack');
    expect(tracker.get('newer')?.state).toBe('acked');
  });
  it('an unrecorded wrong-peer reference never falls back to the thread', () => {
    tracker.recordSent({ messageId: 'foreign', peerFp: OTHER, threadId: 'work' });
    recordInboundAck({ a2aDeliveryTracker: tracker }, { ...message, inReplyTo: 'foreign' });
    expect(tracker.pending(PEER)).toHaveLength(2);
    expect(tracker.get('foreign')?.state).toBe('awaiting-ack');
  });
  it.each([{}, { inReplyTo: 'newer' }])('unsigned local identity cannot settle without a recorded ticket (%j)', reference => {
    recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: 'work', senderFingerprint: PEER, ...reference });
    expect(tracker.pending(PEER)).toHaveLength(2);
  });
});

describe('server-derived local checking-off compatibility', () => {
  it('both gates off: a local reference-absent arrival retains the oldest-row rule', () => {
    recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: 'work', senderFingerprint: 'local-label' },
      { admission: null, localVerificationOff: true });
    expect(tracker.get('older')?.state).toBe('acked');
    expect(tracker.get('newer')?.state).toBe('awaiting-ack');
  });
  it('failed verification is never treated as checking off', () => {
    recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: 'work', senderFingerprint: 'local-label' },
      { admission: null, localVerificationOff: false });
    expect(tracker.pending(PEER)).toHaveLength(2);
  });
  it('checking off permits only the exact same-thread local row, without proving its peer', () => {
    recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: 'work', senderFingerprint: 'local-label', inReplyTo: 'newer' },
      { admission: null, localVerificationOff: true });
    expect(tracker.get('newer')?.state).toBe('acked');
    expect(tracker.get('older')?.state).toBe('awaiting-ack');
  });

  it.each(['unknown', '', null, 7, 'x'.repeat(129)])('checking off never falls back for a supplied miss (%j)', inReplyTo => {
    recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: 'work', inReplyTo }, { localVerificationOff: true });
    expect(tracker.pending(PEER)).toHaveLength(2);
  });

  it('checking off cannot settle an exact row on another thread', () => {
    recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: 'other-work', inReplyTo: 'newer' }, { localVerificationOff: true });
    expect(tracker.pending(PEER)).toHaveLength(2);
  });

  it('failed proof cannot settle an exact row', () => {
    recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: 'work', inReplyTo: 'newer' }, { localVerificationOff: false });
    expect(tracker.pending(PEER)).toHaveLength(2);
  });
});
