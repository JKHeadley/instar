import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { A2ADeliveryTracker } from '../../src/threadline/A2ADeliveryTracker.js';
import { InboundIdLedger } from '../../src/threadline/InboundIdLedger.js';
import { recordInboundAck } from '../../src/threadline/recordInboundAck.js';

const PEER = 'a'.repeat(32), OTHER = 'b'.repeat(32);
const ADMITTED = '2030-01-01T12:00:00.000Z';
let tracker: A2ADeliveryTracker, ledger: InboundIdLedger;
let temporary: string | undefined;
beforeEach(() => {
  tracker = A2ADeliveryTracker.openMemory();
  ledger = InboundIdLedger.openMemory({ now: () => Date.parse(ADMITTED), startTimers: false });
});
afterEach(() => { tracker.close(); ledger.close(); if (temporary) SafeFsExecutor.safeRmSync(temporary, { recursive: true, force: true, operation: 'exact-reply-test-cleanup' }); temporary = undefined; });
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
describe('reply selection boundaries', () => {
  it('restart replays the saved list, not an extra question that became eligible later', () => {
    ledger.close(); tracker.close();
    temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'reply-list-'));
    const open = () => {
      ledger = InboundIdLedger.open('fictional', temporary!, { now: () => Date.parse(ADMITTED), startTimers: false });
      tracker = A2ADeliveryTracker.open('fictional', temporary!);
    };
    open(); sent('first'); sent('second', PEER, 'work', 1);
    const a = ledger.admit({ senderKey: PEER, messageId: 'combined', ingress: 'relay', threadId: 'work' });
    if (a.kind !== 'admitted') throw new Error('fixture admission failed');
    const crash = vi.spyOn(tracker, 'recordSelectedReplyAck').mockImplementation(() => { throw new Error('fixture tracker stopped'); });
    recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: 'work', authenticatedPeerFingerprint: PEER,
      inReplyTo: 'first', inReplyToIds: ['first', 'second', 'not-yet'] }, { admission: a.ticket });
    crash.mockRestore();
    // The tracker has not been changed: a crash here must preserve both intended choices.
    a.ticket.recordHandoffFailed(); a.ticket.finish();
    ledger.close(); tracker.close(); open(); sent('not-yet', PEER, 'work', 2);
    const retry = ledger.admit({ senderKey: PEER, messageId: 'combined', ingress: 'relay', threadId: 'work' });
    if (retry.kind !== 'admitted') throw new Error('fixture readmission failed');
    recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: 'work', authenticatedPeerFingerprint: PEER,
      inReplyTo: 'first', inReplyToIds: ['first', 'second', 'not-yet'] }, { admission: retry.ticket });
    expect(tracker.get('first')?.state).toBe('acked');
    expect(tracker.get('second')?.state).toBe('acked');
    expect(tracker.get('not-yet')?.state).toBe('awaiting-ack');
    retry.ticket.recordHandoff('listener'); retry.ticket.finish();
  });
  it.each(['missing-row', '', 'x'.repeat(129), ['first'], null, 7])('a supplied unresolved or malformed reference never selects by thread (%j)', reference => {
    sent('first'); sent('second', PEER, 'work', 1);
    const a = ledger.admit({ senderKey: PEER, messageId: 'answer', ingress: 'relay', threadId: 'work' });
    if (a.kind !== 'admitted') throw new Error('fixture admission failed');
    recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: 'work', authenticatedPeerFingerprint: PEER, inReplyTo: reference }, { admission: a.ticket });
    expect(tracker.pending(PEER)).toHaveLength(2);
    a.ticket.recordNoReply(); a.ticket.finish();
  });
  it('an unresolved local identity cannot use the thread owner as peer proof', () => {
    sent('first');
    const a = ledger.admit({ senderKey: `registry:${PEER}`, messageId: 'answer', ingress: 'relay-agent', threadId: 'work' });
    if (a.kind !== 'admitted') throw new Error('fixture admission failed');
    recordInboundAck({ a2aDeliveryTracker: tracker, threadResumeMap: { get: () => ({ remoteAgent: PEER }) } },
      { threadId: 'work', senderFingerprint: PEER, inReplyTo: 'first' }, { admission: a.ticket });
    expect(tracker.get('first')?.state).toBe('awaiting-ack');
    a.ticket.recordNoReply(); a.ticket.finish();
  });
  it('an unknown fresh retry ID leaves the original and unrelated rows pending', () => {
    sent('original'); sent('unrelated', PEER, 'work', 1);
    accepted('answer', 'work', 'fresh-retry');
    expect(tracker.pending(PEER)).toHaveLength(2);
  });
  it('a terminal or future exact row does not select another row', () => {
    sent('terminal'); tracker.recordAck('terminal'); sent('pending', PEER, 'work', 1);
    tracker.recordSent({ messageId: 'future', peerFp: PEER, threadId: 'work', sentAt: '2030-01-02T00:00:00.000Z' });
    accepted('a1', 'work', 'terminal'); accepted('a2', 'work', 'future');
    expect(tracker.get('pending')?.state).toBe('awaiting-ack');
    expect(tracker.get('future')?.state).toBe('awaiting-ack');
  });
  it('a local-to-relay unreferenced copy never invents a selection', () => {
    sent('first'); sent('second', PEER, 'work', 1);
    const a = ledger.admit({ senderKey: `registry:${PEER}`, messageId: 'answer', ingress: 'relay-agent', threadId: 'work' });
    if (a.kind !== 'admitted') throw new Error('fixture admission failed');
    recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: 'work', authenticatedPeerFingerprint: PEER }, { admission: a.ticket });
    a.ticket.recordHandoff('listener'); a.ticket.finish();
    accepted('answer');
    expect(tracker.get('first')?.state).toBe('awaiting-ack');
    expect(tracker.get('second')?.state).toBe('awaiting-ack');
  });
  it('a changed reference on readmission cannot replace the committed choice', () => {
    sent('first'); sent('second', PEER, 'work', 1);
    accepted('answer', 'work', 'first'); accepted('answer', 'work', 'second');
    expect(tracker.get('second')?.state).toBe('awaiting-ack');
  });
  it('a tracker crash after the choice is saved permits only that same update', () => {
    sent('first'); sent('second', PEER, 'work', 1);
    const a = ledger.admit({ senderKey: PEER, messageId: 'answer', ingress: 'relay', threadId: 'work' });
    if (a.kind !== 'admitted') throw new Error('fixture admission failed');
    const choice = a.ticket.selectReplyAcknowledgement(PEER, cutoff => tracker.selectReplyAck(PEER, 'work', 'first', true, cutoff));
    expect(choice?.messageId).toBe('first');
    a.ticket.recordHandoffFailed(); a.ticket.finish();
    accepted('answer', 'work', 'second');
    expect(tracker.get('first')?.state).toBe('acked');
    expect(tracker.get('second')?.state).toBe('awaiting-ack');
  });
  it('a closed admission store cannot change delivery or throw into dispatch', () => {
    sent('first');
    const a = ledger.admit({ senderKey: PEER, messageId: 'answer', ingress: 'relay', threadId: 'work' });
    if (a.kind !== 'admitted') throw new Error('fixture admission failed');
    ledger.close();
    expect(() => recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: 'work', authenticatedPeerFingerprint: PEER }, { admission: a.ticket })).not.toThrow();
    expect(tracker.get('first')?.state).toBe('awaiting-ack');
  });
  it('reopens the saved choice after restart and a changed cross-namespace reference', () => {
    ledger.close(); tracker.close();
    temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'exact-reply-'));
    const open = () => {
      ledger = InboundIdLedger.open('fictional', temporary!, { now: () => Date.parse(ADMITTED), startTimers: false });
      tracker = A2ADeliveryTracker.open('fictional', temporary!);
    };
    open(); sent('first'); sent('second', PEER, 'work', 1);
    const a = ledger.admit({ senderKey: `registry:${PEER}`, messageId: 'answer', ingress: 'relay-agent', threadId: 'work' });
    if (a.kind !== 'admitted') throw new Error('fixture admission failed');
    expect(a.ticket.selectReplyAcknowledgement(PEER, cutoff => tracker.selectReplyAck(PEER, 'work', 'first', true, cutoff))?.messageId).toBe('first');
    a.ticket.recordHandoffFailed(); a.ticket.finish();
    ledger.close(); tracker.close(); open();
    accepted('answer', 'changed-thread', 'second');
    expect(tracker.get('first')?.state).toBe('acked');
    expect(tracker.get('second')?.state).toBe('awaiting-ack');
  });
  it('an older equivalent row without a known choice freezes none', () => {
    sent('first'); sent('second', PEER, 'work', 1);
    const a = ledger.admit({ senderKey: `registry:${PEER}`, messageId: 'answer', ingress: 'relay-agent', threadId: 'work' });
    if (a.kind !== 'admitted') throw new Error('fixture admission failed');
    a.ticket.recordHandoff('listener'); a.ticket.finish();
    accepted('answer', 'work', 'second');
    expect(tracker.pending(PEER)).toHaveLength(2);
  });
  it('a re-admitted or cross-namespace copy does not bump liveness again', () => {
    sent('first');
    const bump = vi.spyOn(tracker, 'recordInboundFrom');
    accepted('answer', 'work', 'first'); accepted('answer', 'work', 'first');
    expect(bump).toHaveBeenCalledTimes(1);
  });
  it('ordinary exact settlement preserves held history and never invents read', () => {
    sent('first');
    tracker.recordHeld('first', 'waiting', null);
    const before = tracker.get('first');
    accepted('answer', 'work', 'first');
    const after = tracker.get('first');
    expect(after?.state).toBe('acked');
    expect(after?.heldState).toBe(before?.heldState);
    expect(after?.readAt).toBe(before?.readAt);
  });

  function acceptedLocal(id: string) {
    const a = ledger.admit({ senderKey: `registry:${PEER}`, messageId: id, ingress: 'relay-agent', threadId: 'work' });
    if (a.kind !== 'admitted') throw new Error('fixture admission failed');
    recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: 'work', senderName: 'Fictional Local Peer' },
      { admission: a.ticket, localVerificationOff: true });
    a.ticket.recordHandoff('listener'); a.ticket.finish();
  }
  it('checking off with a recorded local admission selects once across a same-ID retry', () => {
    sent('first'); sent('second', PEER, 'work', 1);
    acceptedLocal('local-answer'); acceptedLocal('local-answer');
    expect(tracker.get('first')?.state).toBe('acked');
    expect(tracker.get('second')?.state).toBe('awaiting-ack');
  });
  it('a recorded local choice of none cannot acknowledge a later send', () => {
    acceptedLocal('local-empty');
    tracker.recordSent({ messageId: 'later', peerFp: PEER, threadId: 'work', sentAt: '2030-01-01T12:01:00.000Z' });
    acceptedLocal('local-empty');
    expect(tracker.get('later')?.state).toBe('awaiting-ack');
  });
  it('switching checking off reuses an earlier signed choice without selecting again', () => {
    sent('first'); sent('second', PEER, 'work', 1);
    accepted('mode-answer', 'work', 'first'); acceptedLocal('mode-answer');
    expect(tracker.get('second')?.state).toBe('awaiting-ack');
    expect(ledger.getRow(`registry:${PEER}`, 'mode-answer')?.reply_ack_message_id).toBe('first');
  });
  it('a legacy local thread choice cannot become proof for a different peer', () => {
    sent('legacy-other', OTHER); sent('our-row', PEER, 'work', 1);
    acceptedLocal('legacy-answer');
    expect(tracker.get('legacy-other')?.state).toBe('acked');
    accepted('legacy-answer', 'work', 'our-row');
    expect(tracker.get('our-row')?.state).toBe('awaiting-ack');
  });

});
