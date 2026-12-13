/**
 * Verifying one machine signature, and the types that check needs.
 *
 * This is a leaf: it imports only `node:crypto`. Local Verify hashes every file its verifier
 * reaches through value imports (localVerify/verifierVersion.ts), so the check lives here rather
 * than in AppRecordSignatures.ts, which also pulls in the machine identity, the identity store,
 * the device keys and the app-record code. Keep this file free of other imports: one added here
 * joins the verifier version.
 *
 * AppRecordSignatures.ts re-exports everything below, so its callers are unchanged.
 */
import crypto from 'node:crypto';

/** A machine signature as stored on a record. */
export interface MachineSignature { machineId: string; signerKeyHash: string; sig: string }

export interface SignedMachinePayload extends MachineSignature {}

/** This machine's identity signer. `sign` reads the identity fresh, so a key rotation is picked up. */
export interface MachineSigner {
  machineId(): string;
  /** The hash of the key `sign` would use right now. */
  signerKeyHash(): string;
  sign(payload: string): SignedMachinePayload;
}

/** Resolve the public key a machine signed with: by machine and key hash, at a signing time. */
export type MachineKeyLookup = (machineId: string, signerKeyHash: string, atMs: number) =>
  | { status: 'ok'; publicKeyPem: string }
  | { status: 'unknown' };

/** Verify one machine signature: `ok`, `bad` (the key is known and the signature is wrong), or `unknown`. */
export function verifyMachineSignature(lookup: MachineKeyLookup, sig: MachineSignature, payload: string, atMs: number): 'ok' | 'bad' | 'unknown' {
  let key: ReturnType<MachineKeyLookup>;
  try { key = lookup(sig.machineId, sig.signerKeyHash, atMs); } catch { return 'unknown'; } // @silent-fallback-ok — unreadable history is "couldn't check", never a failure
  if (key.status !== 'ok') return 'unknown';
  // The same Ed25519 check as MachineIdentity.verify, written inline to keep this file a leaf.
  try { return crypto.verify(null, Buffer.from(payload), key.publicKeyPem, Buffer.from(sig.sig, 'base64')) ? 'ok' : 'bad'; } catch { return 'bad'; } // @silent-fallback-ok — a malformed signature under a known key is a failed check
}
