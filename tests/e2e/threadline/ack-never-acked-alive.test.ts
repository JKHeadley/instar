/**
 * An ack is never acked — E2E "feature is alive" tier
 * (docs/specs/a2a-ack-never-acked.md).
 *
 * Production path, nothing mocked on the wire:
 *  - a real in-repo RelayServer;
 *  - two agents booted with the real `bootstrapThreadline` (real identities,
 *    real relay clients, the real unknown-sender decode that turns a plaintext
 *    envelope into a `gate-passed` decision);
 *  - each agent's `gate-passed` consumer is the production composition
 *    (`runRelayInboundWithLedger` → `runRelayAckStage` → warrants gate → router),
 *    answering through the real `ThreadlineClient.sendAck`.
 *
 * ONE message is sent from A to B. Then: B sends exactly one ack, A sends none,
 * exactly one session is spawned in total, and A's record of the ack is a
 * terminal `no-reply` row plus a recorded delivery.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RelayServer } from '../../../src/threadline/relay/RelayServer.js';
import { generateIdentityKeyPair } from '../../../src/threadline/ThreadlineCrypto.js';
import { deriveX25519PublicKey } from '../../../src/threadline/client/MessageEncryptor.js';
import { bootstrapThreadline } from '../../../src/threadline/ThreadlineBootstrap.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { expectNoReceiptRetryOrSilence } from '../../helpers/replyRecoveryAssertions.js';
import { createRelayAckNode, type RelayAckNode } from '../../helpers/relayAckNode.js';
import { useHermeticHome } from '../../setup/hermetic-home.js';

// HOME → temp for every test here: bootstrapThreadline() writes the user-scope
// ~/.claude.json, and this file must never touch the operator's real one.
useHermeticHome();

const waitFor = async (cond: () => boolean, ms = 10_000): Promise<void> => {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error('timed out waiting for condition');
    await new Promise((r) => setTimeout(r, 50));
  }
};
const settle = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Boot = Awaited<ReturnType<typeof bootstrapThreadline>>;

describe('an ack is never acked — production relay path', () => {
  let relay: RelayServer;
  let tmp: string;
  let bootA: Boot;
  let bootB: Boot;
  let nodeA: RelayAckNode;
  let nodeB: RelayAckNode;
  let fpA = '';
  let fpB = '';
  /** Every plaintext frame each agent received, with its wire type. */
  const seen: Record<'A' | 'B', Array<{ type: unknown; text: string; inReplyTo?: unknown }>> = { A: [], B: [] };
  /** ACT-091: does B's router hand the message to a live session? */
  let bDelivers = true;

  async function boot(name: string): Promise<{ boot: Boot; stateDir: string }> {
    const stateDir = path.join(tmp, name, 'state');
    const projectDir = path.join(tmp, name, 'project');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.mkdirSync(projectDir, { recursive: true });
    const kp = generateIdentityKeyPair();
    fs.writeFileSync(path.join(stateDir, 'identity.json'), JSON.stringify({
      publicKey: kp.publicKey.toString('base64'), privateKey: kp.privateKey.toString('base64'),
      privateKeyEncryption: 'none', createdAt: new Date().toISOString(),
    }));
    const relayUrl = `ws://127.0.0.1:${relay.address!.port}/v1/connect`;
    const b = await bootstrapThreadline({ agentName: name, stateDir, projectDir, port: 4040, relayEnabled: true, relayUrl });
    expect(b.relayClient?.connectionState).toBe('connected');
    return { boot: b, stateDir };
  }

  function attach(which: 'A' | 'B', b: Boot, stateDir: string): RelayAckNode {
    const client = b.relayClient!;
    const node = createRelayAckNode({
      stateDir,
      wire: {
        sendAck: (to, text, threadId, inReplyTo) => client.sendAck(to, text, threadId, inReplyTo),
        sendPlaintext: (to, text, threadId) => client.sendPlaintext(to, text, threadId),
      },
      ...(which === 'B' ? { routerDelivers: () => bDelivers } : {}),
    });
    client.on('gate-passed', (decision) => {
      const c = decision?.message?.content as { content?: string; type?: unknown; inReplyTo?: unknown } | undefined;
      seen[which].push({ type: c?.type, text: String(c?.content ?? ''), ...(c?.inReplyTo !== undefined ? { inReplyTo: c.inReplyTo } : {}) });
      void node.handle(decision);
    });
    return node;
  }

  beforeAll(async () => {
    relay = new RelayServer({
      port: 0,
      rateLimitConfig: { perAgentPerMinute: 1000, perAgentPerHour: 10000, perIPPerMinute: 10000, globalPerMinute: 50000, discoveryPerMinute: 100, authAttemptsPerMinute: 100 },
      abuseDetectorConfig: { sybilFirstHourLimit: 10000, sybilSecondHourLimit: 10000, spamUniqueRecipientsPerMinute: 10000 },
    });
    await relay.start();
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ack-alive-'));
    const a = await boot(`ack-agent-a-${process.pid}`);
    const b = await boot(`ack-agent-b-${process.pid}`);
    bootA = a.boot;
    bootB = b.boot;
    fpA = bootA.relayClient!.fingerprint!;
    fpB = bootB.relayClient!.fingerprint!;
    nodeA = attach('A', bootA, a.stateDir);
    nodeB = attach('B', bootB, b.stateDir);
  }, 30_000);

  afterAll(async () => {
    nodeA?.close();
    nodeB?.close();
    await bootA?.shutdown();
    await bootB?.shutdown();
    await relay.stop();
    SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/e2e/threadline/ack-never-acked-alive.test.ts' });
  });

  it('ONE message over a real relay: one ack back, no ack of the ack, one session in total', async () => {
    const threadId = `thread-ack-${Date.now()}`;
    const text = 'Please review the relay reconnect patch and tell me what you find';
    // A starts the thread and tracks its own send, as the relay-send route does.
    const sentId = bootA.relayClient!.sendPlaintext(fpB, text, threadId);
    nodeA.tracker.recordSent({ messageId: sentId, peerFp: fpB, threadId });

    // B receives the message, answers it (one session) and acks it; A receives the ack.
    await waitFor(() => nodeB.routed.length === 1);
    await waitFor(() => seen.A.length === 1);
    await waitFor(() => Boolean(nodeA.tracker.get(sentId)?.handedOffAt));
    // Give a loop every chance to show itself (the pre-fix handlers needed well
    // under a second to trade ten acks on a local relay).
    await settle(1500);

    // The wire: A saw exactly one frame — B's ack, typed `ack`. B saw exactly one — the message.
    expect(seen.B).toEqual([{ type: 'chat', text }]);
    expect(seen.A).toHaveLength(1);
    expect(seen.A[0].type).toBe('ack');
    expect(seen.A[0].inReplyTo).toBe(sentId);

    // Each side sends at most one ack.
    expect(nodeB.acksSent).toEqual([{ to: fpA, threadId }]);
    expect(nodeA.acksSent).toHaveLength(0);

    // At most one session in total; the ack never reached a gate or a router.
    expect(nodeB.routed).toHaveLength(1);
    expect(nodeA.routed).toHaveLength(0);
    expect(nodeA.gated).toHaveLength(0);
    expect(nodeA.routed.length + nodeB.routed.length).toBe(1);

    // The ack only recorded delivery: tracker acked, ledger row terminal no-reply.
    expect(nodeA.tracker.get(sentId)?.state).toBe('awaiting-ack');
    await expectNoReceiptRetryOrSilence(nodeA.tracker, nodeA.ledger, [sentId], 'received');
    const db = (nodeA.ledger as unknown as { db: { prepare(q: string): { all(): Array<{ disposition: string; thread_id: string; ingress: string }> } } }).db;
    expect(db.prepare('SELECT disposition, thread_id, ingress FROM inbound_message_ids').all()).toEqual([
      { disposition: 'no-reply', thread_id: threadId, ingress: 'relay-unknown-sender' },
    ]);
  });

  it('ACT-091: a first message on a NEW thread that reaches no live session gets no ack; the next one, delivered, gets one', async () => {
    const framesAtA = seen.A.length;
    const acksFromB = nodeB.acksSent.length;
    const routedAtB = nodeB.routed.length;

    // B's router accepts the message but no session receives it (a refused or queued spawn).
    bDelivers = false;
    const lostThread = `thread-undelivered-${Date.now()}`;
    const lostId = bootA.relayClient!.sendPlaintext(fpB, 'Can you look at the scheduler backlog and report what is stuck?', lostThread);
    nodeA.tracker.recordSent({ messageId: lostId, peerFp: fpB, threadId: lostThread });
    await waitFor(() => nodeB.routed.length === routedAtB + 1);
    await settle(1000);
    // Nothing was promised: no frame reached A, and A's own record says so.
    expect(nodeB.acksSent).toHaveLength(acksFromB);
    expect(seen.A).toHaveLength(framesAtA);
    expect(nodeA.tracker.get(lostId)?.state).toBe('awaiting-ack');

    // The same node, a live hand-off: the ack arrives, and only after routing.
    bDelivers = true;
    const liveThread = `thread-delivered-${Date.now()}`;
    const liveId = bootA.relayClient!.sendPlaintext(fpB, 'Please check the deploy log for the failed migration and summarise it', liveThread);
    nodeA.tracker.recordSent({ messageId: liveId, peerFp: fpB, threadId: liveThread });
    await waitFor(() => nodeB.routed.length === routedAtB + 2);
    await waitFor(() => Boolean(nodeA.tracker.get(liveId)?.handedOffAt));
    expect(nodeB.acksSent.slice(acksFromB)).toEqual([{ to: fpA, threadId: liveThread }]);
    expect(nodeB.ackTexts.at(-1)).toBe('Message received. Composing response...');
    expect(seen.A).toHaveLength(framesAtA + 1);
    expect(seen.A.at(-1)?.type).toBe('ack');
    // The undelivered message is still unacknowledged — the later ack was matched to its own thread.
    expect(nodeA.tracker.get(lostId)?.state).toBe('awaiting-ack');
  });

  /** Runs `fn` while A holds B's keys in memory, and puts A's memory back afterwards. */
  async function whileAHoldsKeysOfB(fn: () => Promise<void>): Promise<void> {
    const known = (bootA.relayClient as unknown as { knownAgents: Map<string, unknown> }).knownAgents;
    const keysOfB = (bootB.relayClient as unknown as { identity: { publicKey: Buffer; privateKey: Buffer } }).identity;
    const before = known.get(fpB);
    known.set(fpB, { agentId: fpB, name: 'b', publicKey: keysOfB.publicKey, x25519PublicKey: deriveX25519PublicKey(keysOfB.privateKey) });
    try { await fn(); } finally { if (before === undefined) known.delete(fpB); else known.set(fpB, before); }
  }

  it('a sender that holds the peer\'s keys still gets its receipt: exactly that message is confirmed, and nothing else happens', () => whileAHoldsKeysOfB(async () => {
    const trust = bootA.trustManager!;
    trust.setTrustLevelByFingerprint(fpB, 'verified', 'user-granted', 'the operator of the test agent');
    const held = () => { const p = trust.getProfileByFingerprint(fpB); return [p?.level, p?.source, p?.pairingState, p?.allowedOperations]; };
    const before = { trust: held(), gated: nodeA.gated.length, routed: nodeA.routed.length, sent: nodeA.acksSent.length, acksFromB: nodeB.acksSent.length };

    const otherThread = `thread-other-${Date.now()}`;
    nodeA.tracker.recordSent({ messageId: 'other-thread-message', peerFp: fpB, threadId: otherThread, transport: 'relay' });
    const threadId = `thread-keys-held-${Date.now()}`;
    const sentId = bootA.relayClient!.sendPlaintext(fpB, 'Please compare the two backup reports and tell me which one is newer', threadId);
    nodeA.tracker.recordSent({ messageId: sentId, peerFp: fpB, threadId, transport: 'relay' });

    await expect.poll(() => nodeB.acksSent.slice(before.acksFromB), { timeout: 10_000 }).toEqual([{ to: fpA, threadId }]);
    await expect.poll(() => Boolean(nodeA.tracker.get(sentId)?.handedOffAt), { timeout: 5_000 }).toBe(true);
    expect(seen.A.at(-1)?.type).toBe('ack');
    expect(nodeA.tracker.get('other-thread-message')?.state).toBe('awaiting-ack');
    expect({ trust: held(), gated: nodeA.gated.length, routed: nodeA.routed.length, sent: nodeA.acksSent.length })
      .toEqual({ trust: before.trust, gated: before.gated, routed: before.routed, sent: before.sent });
  }), 30_000);

  it('while it holds the peer\'s keys, plaintext chat and detailed or malformed receipts confirm nothing; the simple receipt after them does', () => whileAHoldsKeysOfB(async () => {
    const raw = bootB.relayClient as unknown as { sendPlaintextRaw(type: string, to: string, text: string, threadId: string, id?: string, resend?: boolean, ack?: unknown): string };
    const inbound = { seen: seen.A.length, gated: nodeA.gated.length, routed: nodeA.routed.length };
    const open = (name: string): string => {
      const threadId = `thread-${name}-${Date.now()}`;
      nodeA.tracker.recordSent({ messageId: name, peerFp: fpB, threadId, transport: 'relay' });
      return threadId;
    };
    raw.sendPlaintextRaw('chat', fpA, 'Message received. Composing response...', open('chat'));
    raw.sendPlaintextRaw('ack', fpA, 'x', open('detailed'), undefined, false, { kind: 'receipt', state: 'read', refMessageIds: ['detailed'] });
    raw.sendPlaintextRaw('ack', fpA, 'x', open('malformed'), undefined, false, 'broken');
    bootB.relayClient!.sendAck(fpA, 'Message received.', open('simple'), 'simple'); // sent last: once it counts, the others have been handled
    await expect.poll(() => Boolean(nodeA.tracker.get('simple')?.handedOffAt), { timeout: 5_000 }).toBe(true);
    expect(['chat', 'detailed', 'malformed'].map((id) => nodeA.tracker.get(id)?.state)).toEqual(['awaiting-ack', 'awaiting-ack', 'awaiting-ack']);
    expect({ seen: seen.A.length, gated: nodeA.gated.length, routed: nodeA.routed.length }).toEqual({ seen: inbound.seen + 1, gated: inbound.gated, routed: inbound.routed });
  }), 20_000);
});
