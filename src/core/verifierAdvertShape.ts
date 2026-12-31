/**
 * Governed by: Verify the State, Not Its Symbol; Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions.
 *
 * The SHAPE of the lead's signed `verifier` block on the machine-coherence advert
 * (spec docs/specs/test-machine-version-self-heal.md, "Advert extension"): field list, alphabets,
 * byte cap, canonical payload and the receive-side shape clamp. Pure: no I/O, no signing, no
 * Local Verify imports, so the advert clamp in core can use it without pulling the verifier's
 * policy tree into the Stage-B certified closure. Building and verifying the block (which need
 * the machine signer and key lookup) live in src/localVerify/lineSteward/verifierAdvert.ts.
 */

/** The six components the lead compares. Every value fits the advert field alphabet. */
export interface VerifierComponents {
  /** The RUNNING instar version (ProcessIntegrity.runningVersion), never the disk version. */
  instarVersion: string;
  /** `process.version` of the server, which is the Node the run child is spawned with. */
  nodeVersion: string;
  /** The `vh3:` content hash the admission test compares (verifierVersion.ts). */
  verifierVersion: string;
  /** The lane/inventory/harness policy hash (policy.ts). */
  policyHash: string;
  /** sha256 over the protected-path VALUE the server passes the child. */
  protectedHash: string;
  /** sha256 over the verifier import-graph file list and per-file hashes (files only). */
  verifierManifestHash: string;
}

export const VERIFIER_COMPONENT_KEYS = Object.freeze([
  'instarVersion', 'nodeVersion', 'verifierVersion', 'policyHash', 'protectedHash', 'verifierManifestHash',
] as const satisfies readonly (keyof VerifierComponents)[]);

/** One alphabet for every component and advert value field (spec: `[A-Za-z0-9:._-]{1,64}`). */
export const COMPONENT_VALUE_RE = /^[A-Za-z0-9:._-]{1,64}$/;

export const VERIFIER_ADVERT_SIG_DOMAIN = 'instar-lv-verifier-advert-v1';

/** 128 hex characters: the 64-byte Ed25519 signature. */
export const VERIFIER_SIG_HEX_RE = /^[0-9a-f]{128}$/;
export const VERIFIER_KEY_HASH_RE = /^[0-9a-f]{64}$/;
/** A full commit id, as the package names the source it was built from. */
export const SOURCE_SHA_RE = /^[0-9a-f]{40}$/;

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
  /** Hex Ed25519 signature over the canonical bytes of every other field except `sourceSha`. */
  sig: string;
  /**
   * The commit the running version was built from: a hint where to fetch the released package, NOT signed.
   * It cannot join the signed fields: a peer one release behind rebuilds the signed bytes from its own
   * field list, so a new signed field would read there as a bad signature and that peer would stop
   * following. A wrong value lets nothing in: the package itself is checked for version, source and signer.
   */
  sourceSha?: string;
}

/** The fields the signature covers, in canonical order (everything but `sig` and `sourceSha`). */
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
    if (k === 'signerKeyHash' ? !VERIFIER_KEY_HASH_RE.test(v) : !COMPONENT_VALUE_RE.test(v)) return { ok: false, reason: `verifier-field-format-${k}` };
    out[k] = v;
  }
  if (!/^\d{1,20}$/.test(out.leaseEpoch) || !/^\d{1,20}$/.test(out.beatSeq)) return { ok: false, reason: 'verifier-counter-format' };
  if (!Number.isFinite(Date.parse(out.issuedAt))) return { ok: false, reason: 'verifier-issued-at-format' };
  const sig = r.sig;
  if (typeof sig !== 'string' || !VERIFIER_SIG_HEX_RE.test(sig)) return { ok: false, reason: 'verifier-sig-format' };
  // A malformed hint is left out; the block stands, and the peer installs from the registry.
  const hint = typeof r.sourceSha === 'string' && SOURCE_SHA_RE.test(r.sourceSha) ? { sourceSha: r.sourceSha } : {};
  const block = { ...out, sig, ...hint } as unknown as VerifierAdvertBlock;
  if (Buffer.byteLength(JSON.stringify(block), 'utf8') > VERIFIER_ADVERT_BYTES_MAX) return { ok: false, reason: 'verifier-oversize' };
  return { ok: true, block };
}

/** Every component is a string in the advert alphabet; a foreign shape reads as absent. */
export function parseVerifierComponents(raw: unknown): VerifierComponents | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const out: Partial<VerifierComponents> = {};
  for (const k of VERIFIER_COMPONENT_KEYS) {
    const v = r[k];
    if (typeof v !== 'string' || !COMPONENT_VALUE_RE.test(v)) return null;
    out[k] = v;
  }
  return out as VerifierComponents;
}
