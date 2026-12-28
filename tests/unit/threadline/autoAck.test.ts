/**
 * Unit tests — the automatic acknowledgement (docs/specs/a2a-ack-never-acked.md).
 *
 * INVARIANT under test: an ack is never acked, never routed, never spawns; it
 * only records delivery. Both sides of every boundary, with real dependencies
 * (a real InboundIdLedger ticket, a real A2ADeliveryTracker, a real
 * ThreadlineClient encoding the wire payload).
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  AUTO_ACK_TYPE,
  DEFAULT_AUTO_ACK_MESSAGE,
  createAckRateLimiter,
  decodePlaintextPayload,
  encodePlaintextPayload,
  isAutoAckBody,
  isAutoAckInbound,
  autoAckRecognition,
  autoAckBodyRecognition,
  looksLikeAutoAckText,
  runRelayAckStage,
  settleDeferredRelayAck,
  createRelayAckSettler,
  relayOutcomeDelivered,
  describeUndeliveredRouterResult,
  type RelayRoutingOutcome,
  NO_REPLY_ACK_MESSAGE,
  type RelayAckStageDeps,
} from '../../../src/threadline/autoAck.js';
import { InboundIdLedger } from '../../../src/threadline/InboundIdLedger.js';
import { A2ADeliveryTracker } from '../../../src/threadline/A2ADeliveryTracker.js';
import { expectNoReceiptRetryOrSilence } from '../../helpers/replyRecoveryAssertions.js';
import { recordInboundAck } from '../../../src/threadline/recordInboundAck.js';
import { ThreadlineClient } from '../../../src/threadline/client/ThreadlineClient.js';

const PEER = 'a'.repeat(32);

describe('isAutoAckInbound — structural marker first, legacy text second', () => {
  it('recognises the typed ack whatever its text (a custom autoAckMessage included)', () => {
    expect(isAutoAckInbound({ type: AUTO_ACK_TYPE, text: DEFAULT_AUTO_ACK_MESSAGE })).toBe(true);
    expect(isAutoAckInbound({ type: 'ack', text: 'Got your note — thinking.' })).toBe(true);
    expect(isAutoAckInbound({ type: 'ack', text: '' })).toBe(true);
  });

  it('recognises an older peer\'s ack: the whole message is exactly the fixed sentence (type chat, or none)', () => {
    expect(isAutoAckInbound({ type: 'chat', text: DEFAULT_AUTO_ACK_MESSAGE })).toBe(true);
    expect(isAutoAckInbound({ text: 'Message received. Composing response...' })).toBe(true);
    expect(isAutoAckInbound({ type: undefined, text: '  Message received. Composing response...  ' })).toBe(true);
  });

  it('does NOT treat ordinary content as an ack', () => {
    expect(isAutoAckInbound({ type: 'chat', text: 'Can you review the relay patch?' })).toBe(false);
    expect(isAutoAckInbound({ type: 'chat', text: 'thanks' })).toBe(false); // the gate's job, not the ack stage's
    expect(isAutoAckInbound({ type: 'status', text: 'still building' })).toBe(false);
    expect(isAutoAckInbound({ text: null })).toBe(false);
    expect(isAutoAckInbound({})).toBe(false);
  });

  it('never a prefix, never a vocabulary: anything beyond the exact sentence is content', () => {
    for (const text of [
      'Message received. Did you also want the logs?',
      'Message received. Deploy the fix now.',
      'Message received, thanks.',
      'Message received.',
      'Message received. Composing response... and here is the analysis',
      'message received. composing response...',
    ]) {
      expect(isAutoAckInbound({ type: 'chat', text }), text).toBe(false);
      // …but the structural marker is never second-guessed by its words.
      expect(isAutoAckInbound({ type: 'ack', text }), text).toBe(true);
    }
  });

  it('names WHY a message was recognised, for the audit log', () => {
    expect(autoAckRecognition({ type: 'ack', text: 'On it.' })).toBe('type');
    expect(autoAckRecognition({ type: 'chat', text: DEFAULT_AUTO_ACK_MESSAGE })).toBe('exact-text');
    expect(autoAckRecognition({ type: 'chat', text: 'Message received. Deploy the fix now.' })).toBeNull();
    expect(autoAckBodyRecognition({ content: 'On it.', type: 'ack' })).toBe('type');
    expect(autoAckBodyRecognition(DEFAULT_AUTO_ACK_MESSAGE)).toBe('exact-text');
    expect(autoAckBodyRecognition({ text: 'hello' })).toBeNull();
  });

  it('looksLikeAutoAckText keeps the old prefix test for the reply waiter only', () => {
    expect(looksLikeAutoAckText('Message received. Composing response...')).toBe(true);
    expect(looksLikeAutoAckText('Message received, working on it.')).toBe(true);
    expect(looksLikeAutoAckText('The message was received.')).toBe(false);
    expect(looksLikeAutoAckText(null)).toBe(false);
  });

  it('isAutoAckBody reads HTTP bodies: a string, or an object with content/text + type', () => {
    expect(isAutoAckBody('Message received. Composing response...')).toBe(true);
    expect(isAutoAckBody({ content: 'anything', type: 'ack' })).toBe(true);
    expect(isAutoAckBody({ text: 'Message received. Composing response...' })).toBe(true);
    expect(isAutoAckBody('Message received. Deploy the fix now.')).toBe(false);
    expect(isAutoAckBody('hello there')).toBe(false);
    expect(isAutoAckBody({ content: 'hello there', type: 'chat' })).toBe(false);
    expect(isAutoAckBody(undefined)).toBe(false);
    expect(isAutoAckBody(42)).toBe(false);
  });
});

describe('runRelayAckStage', () => {
  let ledger: InboundIdLedger | null = null;
  let tracker: A2ADeliveryTracker | null = null;
  afterEach(() => { ledger?.close(); tracker?.close(); ledger = null; tracker = null; });

  function deps(over: Partial<RelayAckStageDeps> = {}): RelayAckStageDeps & { sendAck: ReturnType<typeof vi.fn>; recordDelivery: ReturnType<typeof vi.fn> } {
    return {
      autoAckEnabled: true,
      isAckRateLimited: () => false,
      sendAck: vi.fn(),
      recordDelivery: vi.fn(),
      ...over,
    } as never;
  }
  const input = (over: Record<string, unknown> = {}) => ({
    isAutoAck: false, trustLevel: 'verified', msgType: 'chat', senderFingerprint: PEER, threadId: 'thread-1', ticket: null, ...over,
  });

  it('an ack on a thread WE started: nothing is sent, delivery is recorded, the ledger row is no-reply', async () => {
    ledger = InboundIdLedger.openMemory();
    tracker = A2ADeliveryTracker.openMemory();
    // We started the thread: our message is awaiting the peer's ack.
    tracker.recordSent({ messageId: 'ours-1', peerFp: PEER, threadId: 'thread-ours' });
    expect(tracker.pending(PEER)).toHaveLength(1);

    const adm = ledger.admit({ senderKey: `unverified:${PEER}`, messageId: 'ack-1', ingress: 'relay-unknown-sender', threadId: 'thread-ours' });
    if (adm.kind !== 'admitted') throw new Error('expected admission');
    const d = deps({
      recordDelivery: vi.fn(() => recordInboundAck({ a2aDeliveryTracker: tracker }, { threadId: 'thread-ours', senderFingerprint: PEER, authenticatedPeerFingerprint: PEER }, { admission: adm.ticket, receiptOnly: true })),
    });

    const out = runRelayAckStage(d, input({ isAutoAck: true, msgType: 'ack', threadId: 'thread-ours', ticket: adm.ticket }));
    adm.ticket.finish();

    expect(out).toBe('ack-consumed');
    expect(d.sendAck).not.toHaveBeenCalled();
    expect(d.recordDelivery).toHaveBeenCalledTimes(1);
    expect(tracker.pending(PEER)).toHaveLength(1); // legacy receipt identifies no question
    expect(tracker.get('ours-1')?.state).toBe('awaiting-ack');
    expect(tracker.get('ours-1')?.receiptUncertainAt).toBeTruthy();
    await expectNoReceiptRetryOrSilence(tracker, ledger, ['ours-1']);
    expect(ledger.getRow(`unverified:${PEER}`, 'ack-1')?.disposition).toBe('no-reply');
  });

  it('two unreferenced receipts leave both earlier questions uncertain without selecting the oldest', async () => {
    tracker = A2ADeliveryTracker.openMemory();
    ledger = InboundIdLedger.openMemory();
    tracker.recordSent({ messageId: 'first', peerFp: PEER, threadId: 'thread-two', sentAt: '2026-10-08T10:00:00.000Z' });
    tracker.recordSent({ messageId: 'second', peerFp: PEER, threadId: 'thread-two', sentAt: '2026-10-08T10:00:05.000Z' });
    const d = deps({ recordDelivery: vi.fn(() => recordInboundAck({ a2aDeliveryTracker: tracker },
      { threadId: 'thread-two', senderFingerprint: PEER, authenticatedPeerFingerprint: PEER }, { receiptOnly: true })) });
    for (let count = 0; count < 3; count++) expect(runRelayAckStage(d, input({ isAutoAck: true, threadId: 'thread-two' }))).toBe('ack-consumed');
    for (const id of ['first', 'second']) {
      expect(tracker.get(id)?.state).toBe('awaiting-ack');
      expect(tracker.get(id)?.receiptUncertainAt).toBeTruthy();
    }
    expect(d.sendAck).not.toHaveBeenCalled();
    await expectNoReceiptRetryOrSilence(tracker, ledger, ['first', 'second']);
  });

  it('an ack is consumed even when our own acks are switched off, rate-limited, or the sender is untrusted', () => {
    for (const over of [{ autoAckEnabled: false }, { isAckRateLimited: () => true }]) {
      const d = deps(over);
      expect(runRelayAckStage(d, input({ isAutoAck: true }))).toBe('ack-consumed');
      expect(d.sendAck).not.toHaveBeenCalled();
    }
    const d = deps();
    expect(runRelayAckStage(d, input({ isAutoAck: true, trustLevel: 'untrusted' }))).toBe('ack-consumed');
    expect(d.sendAck).not.toHaveBeenCalled();
  });

  it('a real message gets exactly one ack with the default text, and handling continues', () => {
    const d = deps();
    expect(runRelayAckStage(d, input())).toBe('continue');
    expect(d.sendAck).toHaveBeenCalledTimes(1);
    expect(d.sendAck).toHaveBeenCalledWith(PEER, DEFAULT_AUTO_ACK_MESSAGE, 'thread-1');
    expect(d.recordDelivery).not.toHaveBeenCalled(); // the caller records it on the normal path
  });

  it('the automatic receipt names only the admitted message, never its reply references', () => {
    const d = deps();
    runRelayAckStage(d, input({ messageId: 'admitted-own-id', inReplyTo: 'unrelated-earlier-question', inReplyToIds: ['unrelated-earlier-question'] }));
    expect(d.sendAck).toHaveBeenCalledWith(PEER, DEFAULT_AUTO_ACK_MESSAGE, 'thread-1', 'admitted-own-id');
    const receipt = deps();
    runRelayAckStage(receipt, input({ messageId: 'receipt-id', isAutoAck: true }));
    expect(receipt.sendAck).not.toHaveBeenCalled();
  });

  it('uses the configured ack text', () => {
    const d = deps({ autoAckMessage: 'On it.' });
    runRelayAckStage(d, input());
    expect(d.sendAck).toHaveBeenCalledWith(PEER, 'On it.', 'thread-1');
  });

  it('sends no ack for a status message, an untrusted sender, autoAck off, or a rate-limited sender', () => {
    const cases: Array<[Partial<RelayAckStageDeps>, Record<string, unknown>]> = [
      [{}, { msgType: 'status' }],
      [{}, { trustLevel: 'untrusted' }],
      [{ autoAckEnabled: false }, {}],
      [{ isAckRateLimited: () => true }, {}],
    ];
    for (const [dOver, iOver] of cases) {
      const d = deps(dOver);
      expect(runRelayAckStage(d, input(iOver))).toBe('continue');
      expect(d.sendAck).not.toHaveBeenCalled();
    }
  });

  it('a failing ack send never breaks inbound handling', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const d = deps({ sendAck: vi.fn(() => { throw new Error('Not connected'); }) });
    expect(runRelayAckStage(d, input())).toBe('continue');
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
});

describe('createAckRateLimiter — flood protection stays in place', () => {
  it('allows `limit` acks per sender per window, per sender, and recovers after the window', () => {
    let now = 1_000;
    const limited = createAckRateLimiter(5, 60_000, () => now);
    for (let i = 0; i < 5; i++) expect(limited(PEER)).toBe(false);
    expect(limited(PEER)).toBe(true);
    expect(limited('b'.repeat(32))).toBe(false); // another sender is unaffected
    now += 60_001;
    expect(limited(PEER)).toBe(false);
  });
});

describe('the wire format', () => {
  it('encode/decode round-trips text, type and the resend mark', () => {
    expect(decodePlaintextPayload(encodePlaintextPayload('hi', 'chat'))).toEqual({ text: 'hi', type: 'chat', resend: false });
    expect(decodePlaintextPayload(encodePlaintextPayload('hi', 'ack', true))).toEqual({ text: 'hi', type: 'ack', resend: true });
  });

  it('decodes a bare string, a foreign object, and refuses garbage', () => {
    expect(decodePlaintextPayload(Buffer.from(JSON.stringify('plain')).toString('base64'))).toEqual({ text: 'plain', resend: false });
    expect(decodePlaintextPayload(Buffer.from(JSON.stringify({ a: 1 })).toString('base64'))).toEqual({ text: '{"a":1}', resend: false });
    expect(decodePlaintextPayload(Buffer.from('not json').toString('base64'))).toBeNull();
    expect(decodePlaintextPayload(undefined)).toBeNull();
  });

  function connectedClient() {
    const sent: Array<Record<string, unknown>> = [];
    const client = new ThreadlineClient({ acquireAllowed: () => true, name: 'unit', stateDir: '.' } as never);
    Object.assign(client as unknown as Record<string, unknown>, {
      relayClient: { sendMessage: (e: Record<string, unknown>) => sent.push(e) },
      identity: { fingerprint: 'f'.repeat(32) },
    });
    return { client, sent };
  }

  it('ThreadlineClient.sendAck puts type "ack" on the wire, on the caller\'s thread', () => {
    const { client, sent } = connectedClient();
    const id = client.sendAck(PEER, DEFAULT_AUTO_ACK_MESSAGE, 'thread-9', 'admitted-second');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: PEER, threadId: 'thread-9', messageId: id, from: 'f'.repeat(32) });
    expect(decodePlaintextPayload(sent[0].payload)).toEqual({ text: DEFAULT_AUTO_ACK_MESSAGE, type: 'ack', resend: false, inReplyTo: 'admitted-second' });
  });

  it('ThreadlineClient.sendPlaintext keeps type "chat", the caller id and the resend mark, and now advertises kinded acks', () => {
    const { client, sent } = connectedClient();
    expect(client.sendPlaintext(PEER, 'hello', 'thread-9', 'my-id', true)).toBe('my-id');
    expect(decodePlaintextPayload(sent[0].payload)).toEqual({ text: 'hello', type: 'chat', resend: true, ackKinds: 1, refusalNotices: 1 });
  });

  it('sendAck refuses when not connected (the stage swallows it)', () => {
    const client = new ThreadlineClient({ acquireAllowed: () => true, name: 'unit', stateDir: '.' } as never);
    expect(() => client.sendAck(PEER, 'x')).toThrow('Not connected');
  });
});

describe('deferred relay ack (ACT-091 — no reply promised for an undelivered message)', () => {
  function deps(over: Partial<RelayAckStageDeps> = {}) {
    return { autoAckEnabled: true, isAckRateLimited: () => false, sendAck: vi.fn(), recordDelivery: vi.fn(), ...over } as RelayAckStageDeps & { sendAck: ReturnType<typeof vi.fn> };
  }
  const input = (over: Record<string, unknown> = {}) => ({
    isAutoAck: false, trustLevel: 'verified', msgType: 'chat', senderFingerprint: PEER, threadId: 'thread-1', ticket: null, deferSend: true, ...over,
  });

  it('deferSend: the stage continues but sends nothing yet', () => {
    const d = deps();
    expect(runRelayAckStage(d, input())).toBe('continue');
    expect(d.sendAck).not.toHaveBeenCalled();
  });

  it('settled as delivered → the ack goes out once', () => {
    const d = deps();
    runRelayAckStage(d, input());
    expect(settleDeferredRelayAck(d, input(), { delivered: true })).toBe('sent');
    expect(d.sendAck).toHaveBeenCalledTimes(1);
    expect(d.sendAck).toHaveBeenCalledWith(PEER, DEFAULT_AUTO_ACK_MESSAGE, 'thread-1');
  });

  it('settled as NOT delivered → no ack (the peer is not told a reply is coming)', () => {
    const d = deps();
    runRelayAckStage(d, input());
    expect(settleDeferredRelayAck(d, input(), { delivered: false })).toBe('skipped-undelivered');
    expect(d.sendAck).not.toHaveBeenCalled();
  });

  it('a warrants-gate no-reply exit → the non-promising "Message received." ack, once (Dawn\'s point 2: no stuck channel)', () => {
    const d = deps();
    runRelayAckStage(d, input());
    expect(settleDeferredRelayAck(d, input(), { delivered: false, noReply: true })).toBe('sent-no-reply');
    expect(d.sendAck).toHaveBeenCalledTimes(1);
    expect(d.sendAck).toHaveBeenCalledWith(PEER, NO_REPLY_ACK_MESSAGE, 'thread-1');
    expect(NO_REPLY_ACK_MESSAGE).not.toMatch(/compos|respon/i); // promises nothing
    expect(looksLikeAutoAckText(NO_REPLY_ACK_MESSAGE)).toBe(true); // never handed to a reply waiter as "the reply"
  });

  it('a delivered message still obeys ack policy (untrusted, status, disabled, rate-limited, an inbound ack)', () => {
    for (const [over, i] of [
      [{}, { trustLevel: 'untrusted' }],
      [{}, { msgType: 'status' }],
      [{ autoAckEnabled: false }, {}],
      [{ isAckRateLimited: () => true }, {}],
      [{}, { isAutoAck: true }],
    ] as const) {
      const d = deps(over as Partial<RelayAckStageDeps>);
      expect(settleDeferredRelayAck(d, input(i as Record<string, unknown>), { delivered: true })).toBe('skipped-policy');
      expect(d.sendAck).not.toHaveBeenCalled();
    }
  });
});

describe('relay ack settler (ACT-091 — the ack waits for the routing outcome on every path)', () => {
  function deps(over: Partial<RelayAckStageDeps> = {}) {
    return { autoAckEnabled: true, isAckRateLimited: () => false, sendAck: vi.fn(), recordDelivery: vi.fn(), ...over } as RelayAckStageDeps & { sendAck: ReturnType<typeof vi.fn> };
  }
  // A first message on a brand-new thread: no topic binding, deferred like every other inbound.
  const input = (over: Record<string, unknown> = {}) => ({
    isAutoAck: false, trustLevel: 'trusted', msgType: 'chat', senderFingerprint: PEER, threadId: 'new-thread', ticket: null, deferSend: true, ...over,
  });
  function run(outcome: RelayRoutingOutcome, d = deps(), i = input()) {
    expect(runRelayAckStage(d, i)).toBe('continue');
    expect(d.sendAck).not.toHaveBeenCalled(); // nothing is promised before routing
    const settler = createRelayAckSettler(d, i);
    return { d, settler, result: settler.settle(outcome) };
  }

  it('pipe session spawned → the promising ack goes out once', () => {
    const { d, result } = run('pipe-spawned');
    expect(result).toBe('sent');
    expect(d.sendAck).toHaveBeenCalledTimes(1);
    expect(d.sendAck).toHaveBeenCalledWith(PEER, DEFAULT_AUTO_ACK_MESSAGE, 'new-thread');
  });

  it('router delivered to a live session → the promising ack goes out once', () => {
    const { d, result } = run('router-delivered');
    expect(result).toBe('sent');
    expect(d.sendAck).toHaveBeenCalledWith(PEER, DEFAULT_AUTO_ACK_MESSAGE, 'new-thread');
  });

  it('router did NOT deliver (refused, queued, failed) → no ack at all', () => {
    const { d, result } = run('router-undelivered');
    expect(result).toBe('skipped-undelivered');
    expect(d.sendAck).not.toHaveBeenCalled();
  });

  it('listener inbox with a proven live reader → the promising ack goes out once', () => {
    const { d, result } = run('listener-delivered');
    expect(result).toBe('sent');
    expect(d.sendAck).toHaveBeenCalledTimes(1);
    expect(d.sendAck).toHaveBeenCalledWith(PEER, DEFAULT_AUTO_ACK_MESSAGE, 'new-thread');
  });

  it('queued in the listener inbox with no live reader → no ack: a file write is not a live consumer', () => {
    const { d, result } = run('listener-queued');
    expect(result).toBe('skipped-undelivered');
    expect(d.sendAck).not.toHaveBeenCalled();
  });

  it('warrants-gate no-reply / loop-budget exit → the non-promising "Message received.", once', () => {
    const { d, result } = run('no-reply');
    expect(result).toBe('sent-no-reply');
    expect(d.sendAck).toHaveBeenCalledTimes(1);
    expect(d.sendAck).toHaveBeenCalledWith(PEER, NO_REPLY_ACK_MESSAGE, 'new-thread');
  });

  it('only a live hand-off counts as delivered', () => {
    expect(relayOutcomeDelivered('pipe-spawned')).toBe(true);
    expect(relayOutcomeDelivered('router-delivered')).toBe(true);
    expect(relayOutcomeDelivered('listener-delivered')).toBe(true);
    expect(relayOutcomeDelivered('listener-queued')).toBe(false);
    expect(relayOutcomeDelivered('router-undelivered')).toBe(false);
    expect(relayOutcomeDelivered('no-reply')).toBe(false);
  });

  it('is one-shot: a later settle (a path that fell through) never sends a second ack', () => {
    const { d, settler } = run('pipe-spawned');
    expect(settler.outcome).toBe('pipe-spawned');
    expect(settler.settle('router-delivered')).toBe('already-settled');
    expect(settler.settle('no-reply')).toBe('already-settled');
    expect(d.sendAck).toHaveBeenCalledTimes(1);
    expect(settler.outcome).toBe('pipe-spawned');
  });

  it('an exit that never settles sends nothing (outcome stays null)', () => {
    const d = deps();
    runRelayAckStage(d, input());
    const settler = createRelayAckSettler(d, input());
    expect(settler.outcome).toBeNull();
    expect(d.sendAck).not.toHaveBeenCalled();
  });

  it('a non-deferred input is never acked twice: the stage sent it, settle sends nothing', () => {
    const d = deps();
    const i = input({ deferSend: false });
    runRelayAckStage(d, i);
    expect(d.sendAck).toHaveBeenCalledTimes(1);
    expect(createRelayAckSettler(d, i).settle('router-delivered')).toBe('not-deferred');
    expect(d.sendAck).toHaveBeenCalledTimes(1);
  });

  it('ack policy is unchanged on a delivered message (untrusted, status, disabled, rate-limited)', () => {
    for (const [over, i] of [
      [{}, { trustLevel: 'untrusted' }],
      [{}, { msgType: 'status' }],
      [{ autoAckEnabled: false }, {}],
      [{ isAckRateLimited: () => true }, {}],
    ] as const) {
      for (const outcome of ['pipe-spawned', 'listener-delivered', 'router-delivered', 'no-reply'] as const) {
        const d = deps(over as Partial<RelayAckStageDeps>);
        const inp = input(i as Record<string, unknown>);
        runRelayAckStage(d, inp);
        expect(createRelayAckSettler(d, inp).settle(outcome)).toBe('skipped-policy');
        expect(d.sendAck).not.toHaveBeenCalled();
      }
    }
  });

  it('an inbound ack is still consumed by the stage and never acked by a settle', () => {
    const d = deps();
    const i = input({ isAutoAck: true, msgType: 'ack' });
    expect(runRelayAckStage(d, i)).toBe('ack-consumed');
    expect(d.recordDelivery).toHaveBeenCalledTimes(1);
    expect(createRelayAckSettler(d, i).settle('router-delivered')).toBe('skipped-policy');
    expect(d.sendAck).not.toHaveBeenCalled();
  });

  it('the rate limiter is charged only for an ack that is actually due', () => {
    const limiter = vi.fn(() => false);
    const d = deps({ isAckRateLimited: limiter });
    runRelayAckStage(d, input());
    createRelayAckSettler(d, input()).settle('router-undelivered');
    createRelayAckSettler(d, input()).settle('listener-queued');
    expect(limiter).not.toHaveBeenCalled();
    createRelayAckSettler(d, input()).settle('router-delivered');
    expect(limiter).toHaveBeenCalledTimes(1);
  });

  it('a failing send is swallowed and reported as policy-skipped, never thrown into the handler', () => {
    const d = deps({ sendAck: vi.fn(() => { throw new Error('Not connected'); }) });
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(createRelayAckSettler(d, input()).settle('router-delivered')).toBe('skipped-policy');
    err.mockRestore();
  });
});

describe('queued capacity refusal (ACT-091) — no ack, logged as queued', () => {
  it('names a queued spawn as queued, with the refusal reason, never as lost', () => {
    expect(describeUndeliveredRouterResult({ queued: true, error: 'Spawn denied: Session limit reached (5/5). Priority medium insufficient to override.' }))
      .toBe('queued for a later session spawn: Session limit reached (5/5). Priority medium insufficient to override. — no live session has it yet');
    expect(describeUndeliveredRouterResult({ queued: true })).toBe('queued for a later session spawn — no live session has it yet');
  });

  it('a refusal that was NOT queued says no live session received it', () => {
    expect(describeUndeliveredRouterResult({ queued: false, error: 'Spawn denied: Session limit reached (5/5).' })).toBe('no live session received the message');
    expect(describeUndeliveredRouterResult({})).toBe('no live session received the message');
  });

  it('why there is no "queued" receipt: an untyped new ack text would not be recognised as an ack', () => {
    const queuedText = 'Message received; queued until a session is available.';
    // Recognised only with the wire type; as plain text it is content to any peer.
    expect(isAutoAckInbound({ type: 'ack', text: queuedText })).toBe(true);
    expect(isAutoAckInbound({ type: 'chat', text: queuedText })).toBe(false);
    expect(isAutoAckInbound({ text: queuedText })).toBe(false);
    expect(looksLikeAutoAckText(queuedText)).toBe(false);
  });
});
