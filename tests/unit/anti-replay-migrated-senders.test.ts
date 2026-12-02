/**
 * anti-replay-sender-retry §3 "Every migrated sender, unit": for each sender, a signed
 * sequence refusal from the expected peer is retried once and succeeds, and a plain
 * (unsigned) 403 still takes that sender's old failure path with a single attempt.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import crypto from 'node:crypto';
import { generateSigningKeyPair, sign } from '../../src/core/MachineIdentity.js';
import {
  sequenceRefusalMessage, MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER, MACHINE_AUTH_LAST_SEEN_HEADER, __resetPeerFloors,
} from '../../src/server/machineAuth.js';
import { HandoffWireTransport } from '../../src/core/HandoffWireTransport.js';
import { ReplyMarkerTransport } from '../../src/core/ReplyMarkerTransport.js';
import { HttpLiveTailTransport } from '../../src/core/HttpLiveTailTransport.js';
import { sendIdentityAckPropagation } from '../../src/core/IdentityPropagationTransport.js';
import { HttpLeaseTransport } from '../../src/core/HttpLeaseTransport.js';
import { readPeerMessageGeneration, generationProofId } from '../../src/messaging/peerMessageTarget.js';
import { signRelayAnswer } from '../../src/server/machineAuth.js';

const SELF = `m_${'a'.repeat(32)}`;
const PEER = `m_${'b'.repeat(32)}`;
const self = generateSigningKeyPair();
const peer = generateSigningKeyPair();

/** A signed sequence refusal from PEER for exactly this attempt. */
function fakePeerRefusal(init: RequestInit): Response {
  const headers = init.headers as Record<string, string>;
  const lastSeen = Number(headers['X-Sequence']) + 5_000;
  const msg = sequenceRefusalMessage({ receiverMachineId: PEER, senderMachineId: SELF, refusedNonce: headers['X-Nonce'],
    bodyHash: crypto.createHash('sha256').update(String(init.body)).digest('hex'), refusedSequence: Number(headers['X-Sequence']), lastSeen });
  return new Response('{}', { status: 403, headers: {
    [MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER]: `${PEER}.${sign(msg, peer.privateKey)}`, [MACHINE_AUTH_LAST_SEEN_HEADER]: String(lastSeen) } });
}

/** A fake peer: answers the first request with `first`, then 200 with `okBody`. */
function fakePeer(first: 'signed' | 'unsigned', okBody: unknown = { ok: true }) {
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    calls.push({ url, headers });
    if (calls.length > 1) return new Response(JSON.stringify(okBody), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (first === 'unsigned') return new Response('{"error":"Anti-replay check failed"}', { status: 403 });
    const lastSeen = Number(headers['X-Sequence']) + 5_000;
    const msg = sequenceRefusalMessage({ receiverMachineId: PEER, senderMachineId: SELF, refusedNonce: headers['X-Nonce'],
      bodyHash: crypto.createHash('sha256').update(String(init.body)).digest('hex'), refusedSequence: Number(headers['X-Sequence']), lastSeen });
    return new Response('{}', { status: 403, headers: {
      [MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER]: `${PEER}.${sign(msg, peer.privateKey)}`, [MACHINE_AUTH_LAST_SEEN_HEADER]: String(lastSeen) } });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

const senders: Array<{ name: string; run: (fetchImpl: typeof fetch) => Promise<boolean> }> = [
  {
    name: 'HandoffWireTransport.sendYield',
    run: (fetchImpl) => new HandoffWireTransport({ selfMachineId: SELF, signingKeyPem: self.privateKey,
      peer: () => ({ machineId: PEER, url: 'http://peer', publicKeyPem: peer.publicKey }), fetchImpl }).sendYield(),
  },
  {
    name: 'ReplyMarkerTransport.broadcast',
    run: (fetchImpl) => new ReplyMarkerTransport({ selfMachineId: SELF, signingKeyPem: self.privateKey,
      peers: () => [{ machineId: PEER, url: 'http://peer', publicKeyPem: peer.publicKey }], fetchImpl })
      .broadcast({ dedupeKey: 'k', platform: 'telegram', replyIdempotencyKey: 'r', epoch: 1 }),
  },
  {
    name: 'HttpLiveTailTransport.broadcast',
    run: (fetchImpl) => new HttpLiveTailTransport({ selfMachineId: SELF, signingKeyPem: self.privateKey,
      peers: () => [{ machineId: PEER, url: 'http://peer', encryptionPublicKey: 'x', publicKeyPem: peer.publicKey }],
      encryptFor: () => ({ v: 1 } as never), fetchImpl }).broadcast({ topic: 't', seq: 1, content: 'hello' }),
  },
  {
    name: 'HttpLeaseTransport.broadcast (legacy dial)',
    run: (fetchImpl) => new HttpLeaseTransport({ selfMachineId: SELF, signingKeyPem: self.privateKey,
      peers: () => [{ machineId: PEER, url: 'http://peer', publicKeyPem: peer.publicKey }], fetchImpl, reachabilityWindowMs: 60_000 })
      .broadcast({ holder: SELF, epoch: 1, acquiredAt: '2026-01-01T00:00:00Z', expiresAt: '2026-01-01T00:01:00Z', signature: 'sig', nonce: 1 }),
  },
];

describe('every migrated sender retries a signed sequence refusal once', () => {
  beforeEach(() => __resetPeerFloors());

  for (const s of senders) {
    it(`${s.name}: signed refusal → one retry, success`, async () => {
      const p = fakePeer('signed');
      expect(await s.run(p.fetchImpl)).toBe(true);
      expect(p.calls).toHaveLength(2);
      expect(p.calls[1].headers['X-Nonce']).not.toBe(p.calls[0].headers['X-Nonce']);
      expect(Number(p.calls[1].headers['X-Sequence'])).toBeGreaterThan(Number(p.calls[0].headers['X-Sequence']) + 5_000);
    });
    it(`${s.name}: unsigned 403 → old failure path, one attempt`, async () => {
      const p = fakePeer('unsigned');
      expect(await s.run(p.fetchImpl)).toBe(false);
      expect(p.calls).toHaveLength(1);
    });
  }

  it('sendIdentityAckPropagation: signed refusal is retried; an unsigned 403 stays pending', async () => {
    const common = { peerUrl: 'http://peer', peerMachineId: PEER, selfMachineId: SELF, selfSigningPrivateKeyPem: self.privateKey,
      peerSigningPublicKeyPem: peer.publicKey, operatorDelegation: {} as never, machineId: SELF, keyEpoch: 1, requestNonce: 'n'.repeat(64) };
    const signed = fakePeer('signed', { not: 'a receipt' });
    await sendIdentityAckPropagation({ ...common, fetchImpl: signed.fetchImpl });
    expect(signed.calls).toHaveLength(2);
    const unsigned = fakePeer('unsigned');
    expect(await sendIdentityAckPropagation({ ...common, fetchImpl: unsigned.fetchImpl })).toBe('pending');
    expect(unsigned.calls).toHaveLength(1);
  });
  it('readPeerMessageGeneration: one rope, a signed refusal, then a proof bound to the RETRY nonce', async () => {
    let n = 0; const nonces: string[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      const h = init.headers as Record<string, string>; nonces.push(h['X-Nonce']);
      if (++n === 1) return fakePeerRefusal(init);
      const observation = { target: 'echo-x', sessionId: 'sess-1', observedAt: Date.now() };
      const ack = { machineId: PEER, messageId: generationProofId(observation), reqNonce: h['X-Nonce'] };
      return new Response(JSON.stringify({ observation, ack, sig: signRelayAnswer(ack, peer.privateKey) }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await readPeerMessageGeneration({ peer: { machineId: PEER, url: 'http://peer', kind: 'tailscale' } as never, target: 'echo-x',
      selfMachine: SELF, signingKeyPem: self.privateKey, peerPublicKeyPem: peer.publicKey, fetchImpl });
    expect(r).toEqual({ sessionId: 'sess-1' });
    expect(nonces).toHaveLength(2); expect(nonces[1]).not.toBe(nonces[0]);
  });

  it('readPeerMessageGeneration: an unsigned 403 on the only rope fails as before', async () => {
    const p = fakePeer('unsigned');
    const r = await readPeerMessageGeneration({ peer: { machineId: PEER, url: 'http://peer', kind: 'tailscale' } as never, target: 'echo-x',
      selfMachine: SELF, signingKeyPem: self.privateKey, peerPublicKeyPem: peer.publicKey, fetchImpl: p.fetchImpl });
    expect(r).toMatchObject({ reason: expect.stringContaining('HTTP 403') });
    expect(p.calls).toHaveLength(1);
  });
});
