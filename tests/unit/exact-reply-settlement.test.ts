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
function accepted(id: string, thread = 'work', reference?: string, peer = PEER, references?: unknown) {
  const admission = ledger.admit({ senderKey: peer, messageId: id, ingress: 'relay', threadId: thread });
  if (admission.kind !== 'admitted') throw new Error('fixture admission was not accepted');
  const message = { threadId: thread, senderFingerprint: peer, authenticatedPeerFingerprint: peer,
    inboundMessageId: id, ...(reference === undefined ? {} : { inReplyTo: reference }),
    ...(references === undefined ? {} : { inReplyToIds: references }) };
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
    accepted('answer', 'work', 'first');
    expect(tracker.get('first')?.state).toBe('acked');
    accepted('answer', 'work', 'first');
    expect(tracker.get('second')?.state).toBe('awaiting-ack');
  });
  it('settles two explicitly named questions without settling their unrelated neighbour', () => {
    sent('first'); sent('second', PEER, 'work', 1); sent('unrelated', PEER, 'work', 2);
    accepted('combined', 'work', 'first', PEER, ['second', 'first', 'second']);
    expect(tracker.get('first')?.state).toBe('acked');
    expect(tracker.get('second')?.state).toBe('acked');
    expect(tracker.get('unrelated')?.state).toBe('awaiting-ack');
  });
  it('an absent or already settled extra does not block the other exact matches', () => {
    sent('anchor'); sent('done'); tracker.recordAck('done'); sent('pending', PEER, 'work', 1);
    accepted('mixed', 'work', 'anchor', PEER, ['anchor', 'missing', 'done', 'pending']);
    expect(tracker.get('pending')?.state).toBe('acked');
    expect(ledger.getRow(PEER, 'mixed')?.reply_ack_selections).toBe(JSON.stringify(['anchor', 'pending']));
  });
  it.each(['foreign-thread', 'foreign-peer', 'missing-anchor', 'malformed'])('an invalid list settles none (%s)', kind => {
    sent('anchor'); sent('extra', kind === 'foreign-peer' ? OTHER : PEER, kind === 'foreign-thread' ? 'private-work' : 'work', 1);
    const refs = kind === 'missing-anchor' ? ['extra'] : kind === 'malformed' ? ['anchor', null] : ['anchor', 'extra'];
    accepted('invalid', 'work', 'anchor', PEER, refs);
    expect(tracker.get('anchor')?.state).toBe('awaiting-ack');
    expect(tracker.get('extra')?.state).toBe('awaiting-ack');
  });
  it('a supplied list cannot use local checking-off compatibility as peer proof', () => {
    sent('first'); sent('second', PEER, 'work', 1);
    const a = ledger.admit({ senderKey: `registry:${PEER}`, messageId: 'local-list', ingress: 'relay-agent', threadId: 'work' });
    if (a.kind !== 'admitted') throw new Error('fixture admission failed');
    recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: 'work', inReplyTo: 'first', inReplyToIds: ['first', 'second'] },
      { admission: a.ticket, localVerificationOff: true });
    expect(tracker.pending(PEER)).toHaveLength(2);
    a.ticket.recordHandoff('listener'); a.ticket.finish();
  });
});
