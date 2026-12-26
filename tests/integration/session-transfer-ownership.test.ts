/**
 * Integration test (§L3 + §L5): a planned move against the REAL SessionOwnershipRegistry
 * (active(S) → transferring → active(T)). Ownership passes to the target only with its
 * claim; until then the record still names the source, so a move that stops halfway
 * leaves neither a conversation without an owner nor one with two.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { SessionOwnershipRegistry, InMemorySessionOwnershipStore } from '../../src/core/SessionOwnershipRegistry.js';

const SESSION = 'sess-T';

describe('a planned move over the real ownership record (§L3/§L5)', () => {
  let registry: SessionOwnershipRegistry;

  beforeEach(() => {
    const seen = new Set<string>();
    registry = new SessionOwnershipRegistry({ store: new InMemorySessionOwnershipStore(), seenNonce: (k) => seen.has(k), recordNonce: (k) => seen.add(k) });
    // Seed: place(S) → claim(S) → active(S).
    registry.cas({ type: 'place', machineId: 'S' }, { sessionKey: SESSION, sender: 'ROUTER', nonce: 'n1' });
    registry.cas({ type: 'claim', machineId: 'S' }, { sessionKey: SESSION, sender: 'S', nonce: 'n2' });
    expect(registry.cas({ type: 'transfer', to: 'T' }, { sessionKey: SESSION, sender: 'S', nonce: 'n3' }).ok).toBe(true);
  });

  it('completes a clean transfer: ownership moves S → T with the claim of T', () => {
    expect(registry.cas({ type: 'claim', machineId: 'T' }, { sessionKey: SESSION, sender: 'T', nonce: 'n4' }).ok).toBe(true);

    const rec = registry.read(SESSION)!;
    expect(rec.status).toBe('active');
    expect(rec.ownerMachineId).toBe('T');
    expect(rec.ownershipEpoch).toBe(4); // place(1)→claim(2)→transfer(3)→claim(4)
    expect(registry.ownerOf(SESSION)).toBe('T');
  });

  it('a move that stops before the claim stays transferring: S is still named, T is not the owner', () => {
    const rec = registry.read(SESSION)!;
    expect(rec.status).toBe('transferring');
    expect(rec.ownerMachineId).toBe('S');
    expect(rec.transferTo).toBe('T');
    expect(registry.ownerOf(SESSION)).not.toBe('T');
  });
});
