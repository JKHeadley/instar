import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { A2ADeliveryTracker } from '../../src/threadline/A2ADeliveryTracker.js';
import { InboundIdLedger } from '../../src/threadline/InboundIdLedger.js';
import { recordInboundAck } from '../../src/threadline/recordInboundAck.js';
import { ThreadLog } from '../../src/threadline/ThreadLog.js';
import { A2ARedeliverySentinel, createOutboxRedeliver } from '../../src/monitoring/A2ARedeliverySentinel.js';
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


describe('authenticated history before retry or silence', () => {
  let dir: string, log: ThreadLog, reader: import('../../src/threadline/ThreadReplyReconciler.js').ThreadReplyReconciler, clock: number;
  let ReaderClass: typeof import('../../src/threadline/ThreadReplyReconciler.js').ThreadReplyReconciler;
  const thread = 'thread-invented';
  const iso = () => new Date(clock).toISOString();
  function open() {
    tracker = A2ADeliveryTracker.open('fixture', dir);
    ledger = InboundIdLedger.open('fixture', dir, { now: () => clock, startTimers: false });
    log = new ThreadLog(dir, { now: () => clock });
    reader = new ReaderClass({ threadLog: log, inboundLedger: ledger, tracker });
  }
  beforeEach(async () => {
    const readerModule = '../../src/threadline/' + 'ThreadReplyReconciler.js';
    ReaderClass = (await import(readerModule)).ThreadReplyReconciler;
    tracker.close(); ledger.close();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reply-history-'));
    clock = Date.parse(NOW) - 3600_000;
    open();
  });
  afterEach(() => {
    tracker.close(); ledger.close();
    if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'reply-history-cleanup' });
  });
  function question(id: string, peer = PEER, room = thread) {
    clock += 1000;
    tracker.recordSent({ messageId: id, peerFp: peer, threadId: room, sentAt: iso() });
    log.append({ threadId: room, messageId: id, direction: 'outbound', peerFingerprint: peer,
      contentDigest: id, textRef: { kind: 'inline', text: 'Invented question.' }, createdAt: iso() });
  }
  function reply(id: string, refs: Record<string, unknown> = {}, peer = PEER, room = thread, receiptOnly = false) {
    clock += 1000;
    const admitted = ledger.admit({ senderKey: peer, messageId: id, threadId: room, ingress: 'relay' });
    if (admitted.kind !== 'admitted') throw new Error('fixture admission failed');
    recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: room, authenticatedPeerFingerprint: peer, ...refs },
      { admission: admitted.ticket, receiptOnly });
    if (!receiptOnly) log.append({ threadId: room, messageId: id, direction: 'inbound', peerFingerprint: peer,
      contentDigest: id, textRef: { kind: 'inline', text: 'Invented combined response.' }, createdAt: iso() });
    admitted.ticket.recordHandoff('listener'); admitted.ticket.finish();
  }
  it('keeps two questions independently unknown after a combined unreferenced answer', () => {
    question('question-a'); question('question-b'); reply('combined');
    for (const id of ['question-a', 'question-b']) {
      expect(tracker.get(id)?.state).toBe('awaiting-ack');
      expect(reader.read(tracker.get(id)!)).toMatchObject({ kind: 'unknown' });
    }
    expect(reader.peerMayBeReportedSilent(PEER)).toBe(false);
  });
  it('does not let an earlier unreferenced message cover a question sent later', () => {
    question('question-a'); reply('combined'); question('question-b');
    expect(reader.read(tracker.get('question-a')!).kind).toBe('unknown');
    expect(reader.read(tracker.get('question-b')!).kind).toBe('pending');
  });
  it('settles A alone through a recorded resend copy while B stays unknown across restart', () => {
    question('question-a'); question('question-b'); reply('combined');
    tracker.recordRedeliveryCopy('question-a', 'copy-a', PEER, thread, iso());
    reply('answer-a', { inReplyTo: 'copy-a' });
    expect(tracker.get('question-a')?.state).toBe('acked');
    tracker.close(); ledger.close(); open();
    expect(reader.read(tracker.get('question-a')!).kind).toBe('answered');
    expect(reader.read(tracker.get('question-b')!).kind).toBe('unknown');
  });
  it('leaves B pending after an exact answer to already settled A without prior ambiguity', () => {
    question('question-a'); question('question-b');
    reply('answer-a', { inReplyTo: 'question-a' });
    reply('answer-a-again', { inReplyTo: 'question-a' });
    expect(reader.read(tracker.get('question-b')!).kind).toBe('pending');
    expect(reader.read(tracker.get('question-a')!).kind).toBe('answered');
  });
  it('keeps exact receipt distinct from an answer and stops delivery recovery', () => {
    question('question-a'); reply('receipt', { inReplyTo: 'question-a' }, PEER, thread, true);
    expect(tracker.get('question-a')?.state).toBe('awaiting-ack');
    expect(tracker.get('question-a')?.ackedAt).toBeNull();
    expect(reader.read(tracker.get('question-a')!).kind).toBe('received');
  });
  it('keeps other peers and threads separate', () => {
    question('question-a'); reply('foreign-peer', {}, OTHER); reply('foreign-thread', {}, PEER, 'thread-other');
    expect(reader.read(tracker.get('question-a')!).kind).toBe('pending');
  });
  it('refuses the whole list as proof when one known reference belongs to another thread', () => {
    question('question-a'); question('foreign', PEER, 'thread-other');
    reply('mixed', { inReplyTo: 'question-a', inReplyToIds: ['question-a', 'foreign'] });
    expect(tracker.get('question-a')?.state).toBe('awaiting-ack');
    expect(reader.read(tracker.get('question-a')!).kind).toBe('unknown');
  });
  it('treats missing admission history and a missing outbound anchor as unknown', () => {
    question('question-a');
    log.append({ threadId: thread, messageId: 'unrecorded', direction: 'inbound', peerFingerprint: PEER,
      contentDigest: 'unrecorded', textRef: { kind: 'inline', text: 'Invented response.' }, createdAt: iso() });
    expect(reader.read(tracker.get('question-a')!).kind).toBe('unknown');
    log.deleteThread(thread);
    expect(reader.read(tracker.get('question-a')!).kind).toBe('unknown');
  });
  async function noticeWithRealReader() {
    const raised: Array<{ title: string; body: string }> = [];
    const sentinel = new A2ARedeliverySentinel({ tracker,
      reconcileReply: entry => reader.read(entry), peerMayBeReportedSilent: peer => reader.peerMayBeReportedSilent(peer),
      beginReplySweep: () => reader.beginSweep(), endReplySweep: () => reader.endSweep(),
      now: () => clock, relayState: () => 'connected', sleep: async () => {},
      raiseAttention: item => { raised.push(item); } },
      { enabled: false, peerDark: { enabled: true, dryRun: false } });
    return { raised, result: await sentinel.tick() };
  }
  async function expectNewQueuedNoticeAfterReceipt(exact: boolean) {
    question('old-question');
    reply('old-receipt', exact ? { inReplyTo: 'old-question' } : {}, PEER, thread, true);
    tracker.recordInboundFrom(PEER, 'Invented peer', iso());
    question('new-queued-question');
    tracker.recordRelayStatus({ messageId: 'new-queued-question', status: 'queued', ttlSec: 7 * 86400 }, iso());
    clock += 48 * 3600_000;
    expect(tracker.peerHealth(PEER, { nowMs: clock })).toMatchObject({ dark: true, queuedCount: 1 });
    expect(reader.read(tracker.get('new-queued-question')!)).toMatchObject({ kind: 'pending' });
    const notice = await noticeWithRealReader();
    expect(notice.raised).toHaveLength(1);
    expect(notice.result.darkRaised).toEqual([PEER]);
    expect(tracker.get('old-question')?.state).toBe('awaiting-ack');
    expect(tracker.get('new-queued-question')?.state).toBe('awaiting-ack');
    if (exact) expect(tracker.peerHealth(PEER, { nowMs: clock }).pendingCount).toBe(1);
  }
  it('an old exact receipt cannot hide the notice for a newer queued delivery', async () => {
    await expectNewQueuedNoticeAfterReceipt(true);
  });
  it('an old unreferenced receipt cannot hide the notice for a newer queued delivery', async () => {
    await expectNewQueuedNoticeAfterReceipt(false);
  });
  it('uncertain evidence inside the current queued warning set still suppresses the notice', async () => {
    // The delivery exists, but its outbound history is unavailable: no invented anchor.
    clock += 1000;
    tracker.recordSent({ messageId: 'uncertain-current', peerFp: PEER, threadId: thread, sentAt: iso() });
    tracker.recordRelayStatus({ messageId: 'uncertain-current', status: 'queued', ttlSec: 7 * 86400 }, iso());
    clock += 48 * 3600_000;
    expect(tracker.peerHealth(PEER, { nowMs: clock })).toMatchObject({ dark: true, queuedCount: 1 });
    expect(reader.read(tracker.get('uncertain-current')!)).toMatchObject({ kind: 'unknown' });
    const notice = await noticeWithRealReader();
    expect(notice.raised).toEqual([]);
    expect(notice.result.darkRaised).toEqual([]);
  });
  it('an exact received question stays unanswered without inflating pending delivery health or stale', () => {
    question('received-only'); reply('receipt-only', { inReplyTo: 'received-only' }, PEER, thread, true);
    tracker.recordInboundFrom(PEER, 'Invented peer', iso());
    clock += 48 * 3600_000;
    expect(tracker.get('received-only')?.state).toBe('awaiting-ack');
    expect(tracker.get('received-only')?.handedOffAt).toBeTruthy();
    expect(tracker.pending(PEER).map(row => row.messageId)).toContain('received-only');
    expect(tracker.peerHealth(PEER, { nowMs: clock })).toMatchObject({ pendingCount: 0, oldestPendingAgeMs: null, stale: false, dark: false });
  });
  it('over one hundred old received questions cannot exhaust the current warning set page', async () => {
    for (let index = 0; index < 105; index++) {
      const id = `old-received-${index}`;
      question(id); reply(`receipt-${index}`, { inReplyTo: id }, PEER, thread, true);
    }
    tracker.recordInboundFrom(PEER, 'Invented peer', iso());
    question('new-current');
    tracker.recordRelayStatus({ messageId: 'new-current', status: 'queued', ttlSec: 7 * 86400 }, iso());
    clock += 48 * 3600_000;
    expect(tracker.outstandingForPeer(PEER).hasMore).toBe(true);
    expect(tracker.unansweredForPeer(PEER)).toMatchObject({ hasMore: false });
    expect(tracker.unansweredForPeer(PEER).entries.map(row => row.messageId)).toEqual(['new-current']);
    const notice = await noticeWithRealReader();
    expect(notice.raised).toHaveLength(1);
    expect(notice.result.darkRaised).toEqual([PEER]);
  });

  it('suppresses automatic retry and escalation for unknown questions without changing their states', async () => {
    question('question-a'); question('question-b'); reply('combined');
    tracker.markAttempt('question-b', undefined, iso());
    let sent = 0, warned = 0;
    const sentinel = new A2ARedeliverySentinel({ tracker, reconcileReply: entry => reader.read(entry),
      peerMayBeReportedSilent: peer => reader.peerMayBeReportedSilent(peer), now: () => clock + 12 * 3600_000,
      redeliver: () => { sent++; return true; }, raiseAttention: () => { warned++; } },
      { enabled: true, ttlMs: 1000, maxAttempts: 2 });
    const beforeA = tracker.get('question-a')!, beforeB = tracker.get('question-b')!;
    const result = await sentinel.tick();
    expect(result).toMatchObject({ redelivered: 0, escalated: 0 });
    expect([sent, warned]).toEqual([0, 0]);
    expect(tracker.get('question-a')).toEqual(beforeA); expect(tracker.get('question-b')).toEqual(beforeB);
  });
  it('never selects a newly eligible row from a saved reference list during history reconciliation', () => {
    question('question-a');
    const old = tracker.get('question-a')!;
    log.append({ threadId: thread, messageId: 'not-present', direction: 'outbound', peerFingerprint: PEER,
      contentDigest: 'later', textRef: { kind: 'inline', text: 'Invented question.' }, createdAt: old.sentAt });
    reply('named', { inReplyTo: 'question-a', inReplyToIds: ['question-a', 'not-present'] });
    // Even backdated rows created later cannot enter the first admission's durable selection.
    tracker.recordSent({ messageId: 'not-present', peerFp: PEER, threadId: thread, sentAt: old.sentAt });
    expect(reader.read(tracker.get('not-present')!).kind).toBe('pending');
    expect(tracker.get('not-present')?.state).toBe('awaiting-ack');
  });
  it('reads a live ledger getter on each sweep and returns unknown when it closes', () => {
    question('question-a');
    let available = true;
    const live = new ReaderClass({ threadLog: log, tracker, inboundLedger: () => available ? ledger : null });
    expect(live.read(tracker.get('question-a')!).kind).toBe('pending');
    available = false;
    expect(live.read(tracker.get('question-a')!).kind).toBe('unknown');
    available = true;
    expect(live.read(tracker.get('question-a')!).kind).toBe('pending');
  });
  it('does not raise a peer-dark silence notice when the authenticated history is unknown', async () => {
    question('question-a');
    tracker.recordRelayStatus({ messageId: 'question-a', status: 'queued', ttlSec: 86400 }, iso());
    reply('combined');
    let warned = 0;
    const sentinel = new A2ARedeliverySentinel({ tracker, reconcileReply: entry => reader.read(entry),
      peerMayBeReportedSilent: peer => reader.peerMayBeReportedSilent(peer), now: () => clock + 12 * 3600_000,
      raiseAttention: () => { warned++; }, relayState: () => 'connected', sleep: async () => {} },
      { enabled: false, peerDark: { enabled: true, dryRun: false, queuedDarkAfterMs: 1000 } });
    const result = await sentinel.tick();
    expect(result.darkRaised).toEqual([]); expect(warned).toBe(0);
  });
  it('keeps two earlier questions unknown after an unreferenced receipt and a later question pending', () => {
    question('question-a'); question('question-b'); reply('receipt', {}, PEER, thread, true);
    question('question-c');
    expect(reader.read(tracker.get('question-a')!).kind).toBe('unknown');
    expect(reader.read(tracker.get('question-b')!).kind).toBe('unknown');
    expect(reader.read(tracker.get('question-c')!).kind).toBe('pending');
    tracker.recordRedeliveryCopy('question-a', 'copy-a', PEER, thread, iso());
    reply('exact-receipt', { inReplyTo: 'copy-a' }, PEER, thread, true);
    expect(reader.read(tracker.get('question-a')!).kind).toBe('received');
    expect(reader.read(tracker.get('question-b')!).kind).toBe('unknown');
    expect(reader.read(tracker.get('question-c')!).kind).toBe('pending');
    expect(tracker.get('question-a')?.state).toBe('awaiting-ack');
    tracker.close(); ledger.close(); open();
    expect(reader.read(tracker.get('question-a')!).kind).toBe('received');
    expect(reader.read(tracker.get('question-b')!).kind).toBe('unknown');
  });
  it('never resends or calls an exact receipted question undelivered over eight sweeps', async () => {
    question('question-a'); reply('receipt', { inReplyTo: 'question-a' }, PEER, thread, true);
    const before = tracker.get('question-a')!;
    let sent = 0, warned = 0, now = clock;
    const sentinel = new A2ARedeliverySentinel({ tracker, reconcileReply: entry => reader.read(entry), now: () => now,
      redeliver: () => { sent++; return true; }, raiseAttention: () => { warned++; } }, { enabled: true, ttlMs: 1000, maxAttempts: 3 });
    for (let i = 0; i < 8; i++) { now += 12 * 3600_000; await sentinel.tick(); }
    expect([sent, warned]).toEqual([0, 0]); expect(tracker.get('question-a')).toEqual(before);
  });
  it('never replays a saved receipt selection as a substantive answer', () => {
    question('question-a'); reply('receipt', { inReplyTo: 'question-a' }, PEER, thread, true);
    reply('receipt', { inReplyTo: 'question-a' });
    expect(tracker.get('question-a')?.state).toBe('awaiting-ack');
    expect(reader.read(tracker.get('question-a')!).kind).toBe('received');
  });
  it('reads a thread once per sweep and invalidates the metadata cache on a new message', () => {
    question('question-a'); question('question-b');
    const reads = vi.spyOn(log, 'read');
    reader.beginSweep();
    expect(reader.read(tracker.get('question-a')!).kind).toBe('pending');
    expect(reader.read(tracker.get('question-b')!).kind).toBe('pending');
    expect(reads).toHaveBeenCalledTimes(1);
    reply('combined');
    expect(reader.read(tracker.get('question-b')!).kind).toBe('unknown');
    expect(reads).toHaveBeenCalledTimes(2);
    reader.endSweep(); reads.mockRestore();
  });
  it('reaches a newer clean question after a bounded page of five hundred unknown questions', async () => {
    const stamp = clock;
    for (let i = 0; i < 500; i++) tracker.recordSent({ messageId: 'unknown-' + i, peerFp: PEER,
      threadId: 'thread-unknown', sentAt: new Date(stamp + i).toISOString() });
    clock += 1000; question('clean-question');
    const sent: string[] = [];
    const sentinel = new A2ARedeliverySentinel({ tracker, reconcileReply: entry => reader.read(entry),
      beginReplySweep: () => reader.beginSweep(), endReplySweep: () => reader.endSweep(), now: () => clock + 12 * 3600_000,
      redeliver: entry => { sent.push(entry.messageId); return true; } }, { enabled: true, ttlMs: 1000 });
    await sentinel.tick(); expect(sent).toEqual([]);
    await sentinel.tick(); expect(sent).toEqual(['clean-question']);
  });
  it('honors current waiting receipt without making it permanent after a dropped update', async () => {
    question('question-a'); tracker.recordHeld('question-a', 'waiting', 'busy', iso());
    expect(reader.read(tracker.get('question-a')!).kind).toBe('received');
    expect(tracker.get('question-a')?.handedOffAt).toBeNull();
    let sent = 0, warned = 0, now = clock;
    const sentinel = new A2ARedeliverySentinel({ tracker, reconcileReply: entry => reader.read(entry), now: () => now,
      redeliver: () => { sent++; return true; }, raiseAttention: () => { warned++; } }, { enabled: true, ttlMs: 1000 });
    for (let i = 0; i < 8; i++) { now += 12 * 3600_000; await sentinel.tick(); }
    expect([sent, warned]).toEqual([0, 0]);
    tracker.recordHeld('question-a', 'dropped', 'expired', iso());
    expect(reader.read(tracker.get('question-a')!).kind).toBe('pending');
    await sentinel.tick(); expect(sent).toBe(1);
  });
  it('treats queued and unacknowledged held receipts as received without inventing an answer', () => {
    for (const state of ['queued', 'unacknowledged'] as const) {
      const id = 'question-' + state; question(id); tracker.recordHeld(id, state, 'other', iso());
      expect(reader.read(tracker.get(id)!).kind).toBe('received');
      expect(tracker.get(id)?.state).toBe('awaiting-ack');
      expect(tracker.get(id)?.ackedAt).toBeNull();
      expect(tracker.get(id)?.handedOffAt).toBeNull();
    }
  });
  it('does not interpret an existing kinded read processing acknowledgment as a substantive answer', () => {
    question('question-a'); tracker.recordRead('question-a', 'Invented read receipt.', iso());
    expect(tracker.get('question-a')?.state).toBe('acked'); // Existing processed-ack accounting is preserved.
    expect(reader.read(tracker.get('question-a')!).kind).toBe('received');
  });
  it('allows recovery only with complete pending history and fails closed without the reader', async () => {
    question('question-a');
    let sent = 0;
    const deps = { tracker, now: () => clock + 12 * 3600_000, redeliver: () => { sent++; return true; } };
    await new A2ARedeliverySentinel(deps, { enabled: true, ttlMs: 1000 }).tick();
    expect(sent).toBe(0);
    await new A2ARedeliverySentinel({ ...deps, reconcileReply: entry => reader.read(entry) }, { enabled: true, ttlMs: 1000 }).tick();
    expect(sent).toBe(1);
  });
});
