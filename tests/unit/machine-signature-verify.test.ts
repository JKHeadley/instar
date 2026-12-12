/**
 * core/machineSignatureVerify.ts: the single machine-signature check, moved out of
 * AppRecordSignatures.ts so Local Verify can import it without the identity and app-record
 * code. Real Ed25519 keys made here. Both sides of each verdict: ok / bad / unknown. The move
 * changed no behaviour: the AppRecordSignatures re-export and MachineIdentity.verify agree with
 * the new file on every input, and the new file imports nothing but node:crypto.
 */
import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyMachineSignature, type MachineKeyLookup, type MachineSignature } from '../../src/core/machineSignatureVerify.js';
import { verifyMachineSignature as viaAppRecordSignatures } from '../../src/core/AppRecordSignatures.js';
import { verify as machineIdentityVerify } from '../../src/core/MachineIdentity.js';

const MACHINE = 'm_alpha';
const KEY_HASH = 'a'.repeat(64);
const PAYLOAD = 'instar-lv-peer-result-v1\nrequest-digest\nresult-digest';
const AT_MS = Date.parse('2026-12-12T09:00:00Z');

function keyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  return {
    publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  };
}

function signed(privateKeyPem: string, payload = PAYLOAD): MachineSignature {
  return { machineId: MACHINE, signerKeyHash: KEY_HASH, sig: crypto.sign(null, Buffer.from(payload), privateKeyPem).toString('base64') };
}

const kp = keyPair();
const knownKey: MachineKeyLookup = (machineId, signerKeyHash) =>
  machineId === MACHINE && signerKeyHash === KEY_HASH ? { status: 'ok', publicKeyPem: kp.publicKeyPem } : { status: 'unknown' };

describe('verifyMachineSignature (core/machineSignatureVerify)', () => {
  it('returns ok for a valid signature under the looked-up key', () => {
    expect(verifyMachineSignature(knownKey, signed(kp.privateKeyPem), PAYLOAD, AT_MS)).toBe('ok');
  });

  it('returns bad when the payload was changed after signing', () => {
    expect(verifyMachineSignature(knownKey, signed(kp.privateKeyPem), PAYLOAD + 'x', AT_MS)).toBe('bad');
  });

  it('returns bad when the signature was made by a different key', () => {
    expect(verifyMachineSignature(knownKey, signed(keyPair().privateKeyPem), PAYLOAD, AT_MS)).toBe('bad');
  });

  it('returns bad for a malformed signature under a known key', () => {
    for (const sig of ['', 'not base64 at all !!', 'AAAA', Buffer.alloc(63, 1).toString('base64')]) {
      expect(verifyMachineSignature(knownKey, { machineId: MACHINE, signerKeyHash: KEY_HASH, sig }, PAYLOAD, AT_MS)).toBe('bad');
    }
  });

  it('returns bad when the looked-up key is not a usable public key (verify throws)', () => {
    const brokenKey: MachineKeyLookup = () => ({ status: 'ok', publicKeyPem: 'not a pem' });
    expect(verifyMachineSignature(brokenKey, signed(kp.privateKeyPem), PAYLOAD, AT_MS)).toBe('bad');
  });

  it('returns unknown when the lookup throws, even for a valid signature', () => {
    const throwing: MachineKeyLookup = () => { throw new Error('history unreadable'); };
    expect(verifyMachineSignature(throwing, signed(kp.privateKeyPem), PAYLOAD, AT_MS)).toBe('unknown');
  });

  it('returns unknown when the lookup does not know the key, even for a valid signature', () => {
    const unknownKey: MachineKeyLookup = () => ({ status: 'unknown' });
    expect(verifyMachineSignature(unknownKey, signed(kp.privateKeyPem), PAYLOAD, AT_MS)).toBe('unknown');
    const other = { ...signed(kp.privateKeyPem), signerKeyHash: 'b'.repeat(64) };
    expect(verifyMachineSignature(knownKey, other, PAYLOAD, AT_MS)).toBe('unknown');
  });

  it('passes the machine, the key hash and the time to the lookup unchanged', () => {
    const seen: unknown[][] = [];
    const recording: MachineKeyLookup = (...args) => { seen.push(args); return { status: 'unknown' }; };
    verifyMachineSignature(recording, signed(kp.privateKeyPem), PAYLOAD, AT_MS);
    expect(seen).toEqual([[MACHINE, KEY_HASH, AT_MS]]);
  });
});

describe('the move changed no behaviour', () => {
  const good = signed(kp.privateKeyPem);
  const cases: Array<{ name: string; lookup: MachineKeyLookup; sig: MachineSignature; payload: string }> = [
    { name: 'valid', lookup: knownKey, sig: good, payload: PAYLOAD },
    { name: 'tampered payload', lookup: knownKey, sig: good, payload: PAYLOAD + 'x' },
    { name: 'wrong key', lookup: knownKey, sig: signed(keyPair().privateKeyPem), payload: PAYLOAD },
    { name: 'malformed signature', lookup: knownKey, sig: { ...good, sig: '!!' }, payload: PAYLOAD },
    { name: 'empty signature', lookup: knownKey, sig: { ...good, sig: '' }, payload: PAYLOAD },
    { name: 'unusable key', lookup: () => ({ status: 'ok', publicKeyPem: 'not a pem' }), sig: good, payload: PAYLOAD },
    { name: 'lookup throws', lookup: () => { throw new Error('unreadable'); }, sig: good, payload: PAYLOAD },
    { name: 'lookup unknown', lookup: () => ({ status: 'unknown' }), sig: good, payload: PAYLOAD },
  ];

  it('AppRecordSignatures re-exports the same function', () => {
    expect(viaAppRecordSignatures).toBe(verifyMachineSignature);
  });

  it.each(cases)('the re-export and the new file give the same verdict: $name', ({ lookup, sig, payload }) => {
    expect(viaAppRecordSignatures(lookup, sig, payload, AT_MS)).toBe(verifyMachineSignature(lookup, sig, payload, AT_MS));
  });

  /** The body before the move: the same two guards around MachineIdentity.verify. */
  function beforeTheMove(lookup: MachineKeyLookup, sig: MachineSignature, payload: string, atMs: number): 'ok' | 'bad' | 'unknown' {
    let key: ReturnType<MachineKeyLookup>;
    try { key = lookup(sig.machineId, sig.signerKeyHash, atMs); } catch { return 'unknown'; }
    if (key.status !== 'ok') return 'unknown';
    try { return machineIdentityVerify(payload, sig.sig, key.publicKeyPem) ? 'ok' : 'bad'; } catch { return 'bad'; }
  }

  it.each(cases)('the inline check matches MachineIdentity.verify: $name', ({ lookup, sig, payload }) => {
    expect(verifyMachineSignature(lookup, sig, payload, AT_MS)).toBe(beforeTheMove(lookup, sig, payload, AT_MS));
  });

  it('covers all three verdicts in the comparison', () => {
    const verdicts = new Set(cases.map((c) => verifyMachineSignature(c.lookup, c.sig, c.payload, AT_MS)));
    expect([...verdicts].sort()).toEqual(['bad', 'ok', 'unknown']);
  });
});

describe('machineSignatureVerify.ts stays a leaf', () => {
  const src = (rel: string): string => fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src', rel), 'utf-8');

  it('imports only node:crypto', () => {
    const specifiers = [...src('core/machineSignatureVerify.ts').matchAll(/\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1] ?? m[2]);
    expect(specifiers).toEqual(['node:crypto']);
  });

  it.each(['localVerify/peerResultSignature.ts', 'localVerify/smallPeerReceipts.ts'])('%s no longer imports AppRecordSignatures', (file) => {
    const text = src(file);
    expect(text).not.toContain('AppRecordSignatures');
    expect(text).toContain("import { verifyMachineSignature } from '../core/machineSignatureVerify.js';");
  });
});
