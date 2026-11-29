/**
 * Governed by: Verify the State, Not Its Symbol; Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions.
 *
 * The lead's signed `verifier` block on the machine-coherence advert (spec
 * docs/specs/test-machine-version-self-heal.md, "Advert extension (PR 1)").
 *
 * A MeshRpc ANSWER is not signed (poolSignedReads.ts): only the request envelope is. A peer
 * that decides to install the lead's version from an advert must therefore not trust the
 * transport; the block carries its own Ed25519 machine-key signature over every other field,
 * domain `instar-lv-verifier-advert-v1`, verified against the registered key of the machine
 * the peer's OWN lease read names as holder. This module builds, canonicalises, signs,
 * shape-clamps and verifies the block; acceptance rules (holder, epoch, freshness, 3-beat
 * agreement) live with the peer half (PR 2) and read the fields exposed here.
 */

import type { MachineKeyLookup, MachineSigner } from '../../core/AppRecordSignatures.js';
import { verifyMachineSignature } from '../../core/AppRecordSignatures.js';
import { COMPONENT_VALUE_RE, VERIFIER_COMPONENT_KEYS, type VerifierComponents } from './verifierComponents.js';

export const VERIFIER_ADVERT_SIG_DOMAIN = 'instar-lv-verifier-advert-v1';

/** 128 hex characters: the 64-byte Ed25519 signature. */
const SIG_HEX_RE = /^[0-9a-f]{128}$/;
const KEY_HASH_RE = /^[0-9a-f]{64}$/;

/**
 * The block as advertised. Every value field is a string in the one alphabet
 * (`[A-Za-z0-9:._-]{1,64}`), numbers included, so one clamp rule covers them all.
 */
export interface VerifierAdvertBlock extends VerifierComponents {
  /** The version on disk when it differs from the running one (a pending update); absent otherwise. */
  installedVersion?: string;
  /** The emitting machine's id; a peer counts the block only when it equals its own lease read's holder. */
  holderMachineId: string;
  /** The lease epoch the emitter read when it signed, as a decimal string. */
  leaseEpoch: string;
  /** The emitting PROCESS's boot id: a restart inside the same epoch starts a new run. */
  bootId: string;
  /** Sender-side advert generation, decimal string; monotonic within one (holder, epoch, bootId). */
  beatSeq: string;
  /** ISO time the block was signed; a replayed older block is rejected on this. */
  issuedAt: string;
  /** The hash of the signing key, so the verifier picks the right registered key after a rotation. */
  signerKeyHash: string;
  /** Hex Ed25519 signature over the canonical bytes of every other field. */
  sig: string;
}

/** The fields the signature covers, in canonical order (everything but `sig`). */
export const VERIFIER_ADVERT_SIGNED_FIELDS = Object.freeze([
  ...VERIFIER_COMPONENT_KEYS,
  'installedVersion', 'holderMachineId', 'leaseEpoch', 'bootId', 'beatSeq', 'issuedAt', 'signerKeyHash',
] as const);

/**
 * The block's own byte cap: 13 value fields of at most 64 bytes, a 128-byte signature and
 * JSON framing (spec: "about 1 KiB"). The advert block cap is raised by this amount.
 */
export const VERIFIER_ADVERT_BYTES_MAX = 1536;

/** The canonical bytes the signature covers: the domain, then the signed fields sorted by key. */
export function verifierAdvertPayload(block: Omit<VerifierAdvertBlock, 'sig'>): string {
  const obj: Record<string, string> = {};
  for (const k of [...VERIFIER_ADVERT_SIGNED_FIELDS].sort()) {
    const v = (block as Record<string, string | undefined>)[k];
    if (v !== undefined) obj[k] = v;
  }
  return `${VERIFIER_ADVERT_SIG_DOMAIN}\n${JSON.stringify(obj)}`;
}

export interface BuildVerifierAdvertInput {
  components: VerifierComponents;
  installedVersion?: string | null;
  leaseEpoch: number;
  bootId: string;
  beatSeq: number;
  issuedAt: string;
  signer: MachineSigner;
}

/**
 * Build and sign this machine's block. Returns null when any value falls outside the alphabet
 * (a block that would fail the receive clamp is not worth sending) or the signer is absent.
 */
export function buildVerifierAdvert(input: BuildVerifierAdvertInput): VerifierAdvertBlock | null {
  const unsigned: Omit<VerifierAdvertBlock, 'sig'> = {
    ...input.components,
    ...(input.installedVersion && input.installedVersion !== input.components.instarVersion ? { installedVersion: input.installedVersion } : {}),
    holderMachineId: input.signer.machineId(),
    leaseEpoch: String(input.leaseEpoch),
    bootId: input.bootId,
    beatSeq: String(input.beatSeq),
    issuedAt: input.issuedAt,
    signerKeyHash: input.signer.signerKeyHash(),
  };
  for (const k of VERIFIER_ADVERT_SIGNED_FIELDS) {
    const v = (unsigned as Record<string, string | undefined>)[k];
    if (v === undefined) continue;
    if (k === 'signerKeyHash' ? !KEY_HASH_RE.test(v) : !COMPONENT_VALUE_RE.test(v)) return null;
  }
  const signed = input.signer.sign(verifierAdvertPayload(unsigned));
  const sigHex = Buffer.from(signed.sig, 'base64').toString('hex');
  if (!SIG_HEX_RE.test(sigHex)) return null;
  return { ...unsigned, sig: sigHex };
}

export type ClampVerifierAdvertResult =
  | { ok: true; block: VerifierAdvertBlock }
  | { ok: false; reason: string };

/**
 * Shape clamp at the receive point (no key lookup here): every signed field present where
 * required and in its alphabet, the signature 128 hex, the rebuilt block inside its byte cap.
 * A block that fails is DROPPED from the advert (the advert's other fields stand); the peer
 * then reads `components-unavailable`, never a skew.
 */
export function clampVerifierAdvert(raw: unknown): ClampVerifierAdvertResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, reason: 'verifier-not-an-object' };
  const r = raw as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const k of VERIFIER_ADVERT_SIGNED_FIELDS) {
    const v = r[k];
    if (v === undefined) {
      if (k === 'installedVersion') continue;
      return { ok: false, reason: `verifier-missing-${k}` };
    }
    if (typeof v !== 'string') return { ok: false, reason: `verifier-field-type-${k}` };
    if (k === 'signerKeyHash' ? !KEY_HASH_RE.test(v) : !COMPONENT_VALUE_RE.test(v)) return { ok: false, reason: `verifier-field-format-${k}` };
    out[k] = v;
  }
  if (!/^\d{1,20}$/.test(out.leaseEpoch) || !/^\d{1,20}$/.test(out.beatSeq)) return { ok: false, reason: 'verifier-counter-format' };
  if (!Number.isFinite(Date.parse(out.issuedAt))) return { ok: false, reason: 'verifier-issued-at-format' };
  const sig = r.sig;
  if (typeof sig !== 'string' || !SIG_HEX_RE.test(sig)) return { ok: false, reason: 'verifier-sig-format' };
  const block = { ...out, sig } as unknown as VerifierAdvertBlock;
  if (Buffer.byteLength(JSON.stringify(block), 'utf8') > VERIFIER_ADVERT_BYTES_MAX) return { ok: false, reason: 'verifier-oversize' };
  return { ok: true, block };
}

/**
 * Verify the block's signature against the registered key of `holderMachineId` at
 * `issuedAt`. `unknown` means the key could not be found (the peer treats it as
 * `components-unavailable`); `bad` is a forged or tampered block.
 */
export function verifyVerifierAdvert(lookup: MachineKeyLookup, block: VerifierAdvertBlock): 'ok' | 'bad' | 'unknown' {
  const { sig, ...rest } = block;
  const atMs = Date.parse(block.issuedAt);
  return verifyMachineSignature(
    lookup,
    { machineId: block.holderMachineId, signerKeyHash: block.signerKeyHash, sig: Buffer.from(sig, 'hex').toString('base64') },
    verifierAdvertPayload(rest),
    Number.isFinite(atMs) ? atMs : Date.now(),
  );
}

/** The components a block carries, as the lead's view of itself. */
export function componentsOfAdvert(block: VerifierAdvertBlock): VerifierComponents {
  const out: Partial<VerifierComponents> = {};
  for (const k of VERIFIER_COMPONENT_KEYS) out[k] = block[k];
  return out as VerifierComponents;
}

/** A process-wide boot id: the process start time in ms, fixed at first use. */
let bootIdValue: string | null = null;
export function processBootId(): string {
  if (bootIdValue === null) bootIdValue = String(Math.round(Date.now() - process.uptime() * 1000));
  return bootIdValue;
}
