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

import fs from 'node:fs';
import type { MachineKeyLookup, MachineSigner } from '../../core/AppRecordSignatures.js';
import { verifyMachineSignature } from '../../core/AppRecordSignatures.js';
import {
  COMPONENT_VALUE_RE, SOURCE_SHA_RE, VERIFIER_ADVERT_SIGNED_FIELDS, VERIFIER_COMPONENT_KEYS, VERIFIER_KEY_HASH_RE, VERIFIER_SIG_HEX_RE,
  verifierAdvertPayload, type VerifierAdvertBlock, type VerifierComponents,
} from '../../core/verifierAdvertShape.js';

export {
  VERIFIER_ADVERT_SIG_DOMAIN, VERIFIER_ADVERT_SIGNED_FIELDS, VERIFIER_ADVERT_BYTES_MAX, clampVerifierAdvert, verifierAdvertPayload,
  type ClampVerifierAdvertResult, type VerifierAdvertBlock,
} from '../../core/verifierAdvertShape.js';

/** This install's package.json, read at every beat: an update replaces the file before the server restarts. */
export function readOwnPackage(): { version?: unknown; gitHead?: unknown } | null {
  try {
    return JSON.parse(fs.readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version?: unknown; gitHead?: unknown };
  } catch {
    return null; // @silent-fallback-ok — without the commit the peer installs from the registry
  }
}

export interface BuildVerifierAdvertInput {
  components: VerifierComponents;
  installedVersion?: string | null;
  leaseEpoch: number;
  bootId: string;
  beatSeq: number;
  issuedAt: string;
  signer: MachineSigner;
  /** This install's own package.json: its commit is sent only while it still describes the RUNNING version. */
  ownPackage?: { version?: unknown; gitHead?: unknown } | null;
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
    if (k === 'signerKeyHash' ? !VERIFIER_KEY_HASH_RE.test(v) : !COMPONENT_VALUE_RE.test(v)) return null;
  }
  const signed = input.signer.sign(verifierAdvertPayload(unsigned));
  const sigHex = Buffer.from(signed.sig, 'base64').toString('hex');
  if (!VERIFIER_SIG_HEX_RE.test(sigHex)) return null;
  const own = input.ownPackage;
  const sourceSha = own?.version === input.components.instarVersion && typeof own.gitHead === 'string' && SOURCE_SHA_RE.test(own.gitHead) ? own.gitHead : null;
  return { ...unsigned, sig: sigHex, ...(sourceSha ? { sourceSha } : {}) };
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
