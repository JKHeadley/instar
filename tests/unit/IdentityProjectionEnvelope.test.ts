import { describe, expect, it } from 'vitest';
import { generateSigningKeyPair, sign } from '../../src/core/MachineIdentity.js';
import {
  acceptIdentityProjectionBatch, identityProjectionBatchMessage,
} from '../../src/core/IdentityProjectionEnvelope.js';

describe('signed identity projection batch', () => {
  it('excludes tampered, wrong-responder, stale-nonce, and invalid-signature views', () => {
    const root = generateSigningKeyPair();
    const nonce = 'a'.repeat(64);
    const projections = [{
      machineId: 'm-subject', keyEpoch: 2, signingFingerprint: 'b'.repeat(32),
      recoveryEpoch: 1, recoveryFingerprint: 'c'.repeat(32), registryStatus: 'active' as const,
    }];
    const wire = {
      projections, responderMachineId: 'm-peer', nonce,
      signature: sign(identityProjectionBatchMessage(nonce, 'm-peer', projections), root.privateKey),
    };
    const accept = (candidate: typeof wire, expectedNonce = nonce) => acceptIdentityProjectionBatch({
      wire: candidate, expectedResponderMachineId: 'm-peer', expectedNonce,
      responderSigningPublicKeyPem: root.publicKey,
    });
    expect(accept(wire)).toEqual(projections);
    expect(accept({ ...wire, projections: [{ ...projections[0], signingFingerprint: 'd'.repeat(32) }] })).toBeNull();
    expect(accept({ ...wire, responderMachineId: 'm-other' })).toBeNull();
    expect(accept(wire, 'e'.repeat(64))).toBeNull();
    expect(accept({ ...wire, signature: 'invalid' })).toBeNull();
  });
});

it('never falls back to a bearer and never sends to an unapproved address or a peer without a key', async () => {
  const { readIdentityPeer } = await import('../../src/server/identityProjectionRead.js');
  const caller = generateSigningKeyPair(), peer = generateSigningKeyPair();
  const calls: RequestInit[] = [];
  const input = {
    peer: { machineId: 'm-peer', url: 'https://comparison.invalid', kind: 'last-known-url' as const },
    extra: ['comparison.invalid'], self: 'm-local', peerKey: () => peer.publicKey, signingKey: () => caller.privateKey,
    fetchImpl: async (_url: string, init: RequestInit) => {
      calls.push(init);
      return new Response('{}', { status: 404 });
    },
  };
  expect((await readIdentityPeer({ ...input, extra: [] })).status).toBe('url-rejected');
  expect((await readIdentityPeer({ ...input, peerKey: () => null })).status).toBe('no-key');
  expect(calls).toHaveLength(0);
  expect((await readIdentityPeer(input)).status).toBe('http-404');
  expect(calls).toHaveLength(1);
  expect(calls[0].method).toBe('POST');
  expect(new Headers(calls[0].headers).has('authorization')).toBe(false);
  const good = async (_url: string, init: RequestInit) => {
    const { nonce } = JSON.parse(String(init.body));
    const projections = [{ machineId: 'm-peer', keyEpoch: 1, recoveryEpoch: 0, signingFingerprint: 'a'.repeat(32) }];
    return Response.json({ nonce, responderMachineId: 'm-peer', projections,
      signature: sign(identityProjectionBatchMessage(nonce, 'm-peer', projections), peer.privateKey) });
  };
  expect((await readIdentityPeer({ ...input, fetchImpl: good })).status).toBe('ok');
  expect((await readIdentityPeer({ ...input, fetchImpl: good, peerKey: () => caller.publicKey })).status).toBe('signature-invalid');
});
