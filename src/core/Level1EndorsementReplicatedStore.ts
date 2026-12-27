/**
 * The `level1-endorsement` replicated kind (docs/specs/level1-everyday-answers.md §1, "The signing key must be the
 * one the owner confirmed with Face ID", and Multi-machine posture).
 *
 * One record per device id: the owner's Face ID evidence that a phone's current pairing key is the one they
 * confirmed. It lives in its own coherence-journal stream, never in the device-key ledger (whose rows are immutable
 * and fully signed) and never in the Work Board stream, so an older machine that does not know the kind skips it
 * without marking anything suspect (JournalSyncApplier skips unknown kinds).
 *
 * The one writer is the phone routes (src/server/everydayPhoneTap.ts), after a proven Face ID tap. The schema checks shape
 * only (a shape failure would stop this one stream; a bad signature must not), and every reader re-verifies the
 * evidence itself (src/server/level1EndorsementReader.ts), so no machine's assertion alone endorses a key.
 *
 * Impact tier 'low': two machines endorsing at once resolve to the latest whole record with a divergence flag.
 */
import type { StoreFieldSchema, StoreValidateContext, ReplicatedOp } from './ReplicatedRecordEnvelope.js';
import type { HlcTimestamp } from './HybridLogicalClock.js';
import type { ImpactTier } from './UnionReader.js';

export const LEVEL1_ENDORSEMENT_RECORD_KIND = 'level1-endorsement';
export const LEVEL1_ENDORSEMENT_STORE_KEY = 'level1Endorsement';
export const LEVEL1_ENDORSEMENT_TIER: ImpactTier = 'low';
/** The first line of the signed bytes: the endorsement domain, version 1. */
export const LEVEL1_ENDORSE_DOMAIN = 'instar-level1-endorse-v1';

export interface Level1Endorsement {
  /** The agent's canonical id (sha256 hex of its identity key, AgentLinks / identity types). */
  agentId: string;
  /** The device id; also the record key. */
  deviceId: string;
  /** The pairing-key fingerprint the app derived locally (MobileDeviceKeys.deviceFingerprint form). */
  keyFingerprint: string;
  /** The device-key ledger row that activated the pairing key (MobileDeviceKeyLedger.ledgerRowId form). */
  activationRowId: string;
  /** sha256 hex of the presence key's raw bytes (MobileDeviceKeys.keyHashOf). */
  presenceKeyHash: string;
  /** When the owner endorsed, ISO-8601, exactly as signed. */
  endorsedAt: string;
  /** The presence (Face ID) public key, base64url raw P-256 point, as the device record holds it. */
  presenceKey: string;
  /** The presence key's low-S DER ECDSA signature over `endorsementMessage`, base64url. */
  endorsementSignature: string;
}

export const LEVEL1_ENDORSEMENT_FIELDS = [
  'agentId', 'deviceId', 'keyFingerprint', 'activationRowId', 'presenceKeyHash', 'endorsedAt', 'presenceKey', 'endorsementSignature',
] as const;

const AGENT_ID_RE = /^[0-9a-f]{64}$/;
const DEVICE_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const FINGERPRINT_RE = /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/;
const ACTIVATION_ROW_ID_RE = /^activation:[0-9a-f]{64}:[A-Za-z0-9_-]{1,128}:[^\s:]{1,128}$/;
const HASH_RE = /^[0-9a-f]{64}$/;
const B64URL_RE = /^[A-Za-z0-9_-]+$/;

/** The record (shape-checked, every field required, nothing else kept) from replicated data, or null. */
export function parseLevel1Endorsement(data: Readonly<Record<string, unknown>>): Level1Endorsement | null {
  const v = (k: typeof LEVEL1_ENDORSEMENT_FIELDS[number]): string | null => (typeof data[k] === 'string' ? data[k] as string : null);
  const agentId = v('agentId'); const deviceId = v('deviceId'); const keyFingerprint = v('keyFingerprint');
  const activationRowId = v('activationRowId'); const presenceKeyHash = v('presenceKeyHash'); const endorsedAt = v('endorsedAt');
  const presenceKey = v('presenceKey'); const endorsementSignature = v('endorsementSignature');
  if (!agentId || !AGENT_ID_RE.test(agentId)) return null;
  if (!deviceId || !DEVICE_ID_RE.test(deviceId)) return null;
  if (!keyFingerprint || !FINGERPRINT_RE.test(keyFingerprint)) return null;
  if (!activationRowId || !ACTIVATION_ROW_ID_RE.test(activationRowId) || activationRowId.split(':')[2] !== deviceId) return null;
  if (!presenceKeyHash || !HASH_RE.test(presenceKeyHash)) return null;
  if (!endorsedAt || endorsedAt.length > 40 || /\s/.test(endorsedAt) || !Number.isFinite(Date.parse(endorsedAt))) return null;
  if (!presenceKey || presenceKey.length > 256 || !B64URL_RE.test(presenceKey)) return null;
  if (!endorsementSignature || endorsementSignature.length > 128 || !B64URL_RE.test(endorsementSignature)) return null;
  return { agentId, deviceId, keyFingerprint, activationRowId, presenceKeyHash, endorsedAt, presenceKey, endorsementSignature };
}

/**
 * The exact signed text (encoded as UTF-8 by the signer and the verifier):
 * `instar-level1-endorse-v1\n<agent canonical id>\n<device id>\n<pairing-key fingerprint>\n<activation row id>\n<endorsedAt>`.
 * Pinned for the server and the app by tests/fixtures/level1-endorsement-vectors.json.
 */
export function endorsementMessage(e: Pick<Level1Endorsement, 'agentId' | 'deviceId' | 'keyFingerprint' | 'activationRowId' | 'endorsedAt'>): string {
  return `${LEVEL1_ENDORSE_DOMAIN}\n${e.agentId}\n${e.deviceId}\n${e.keyFingerprint}\n${e.activationRowId}\n${e.endorsedAt}`;
}

export const level1EndorsementStoreSchema: StoreFieldSchema = {
  knownFields: LEVEL1_ENDORSEMENT_FIELDS as unknown as ReadonlyArray<string>,
  validate(raw: Readonly<Record<string, unknown>>, _ctx: StoreValidateContext): Record<string, unknown> | null {
    const e = parseLevel1Endorsement(raw);
    return e ? { ...e } : null;
  },
};

/**
 * A put record's data for one endorsement, keyed by its device id (the emitter supplies hlc/origin/observed).
 * `createEndorsementPort` (src/server/level1EndorsementReader.ts) is the one caller in production.
 */
export function buildLevel1EndorsementRecordData(e: Level1Endorsement) {
  return (hlc: HlcTimestamp, origin: string, observed?: HlcTimestamp): Record<string, unknown> | null => ({
    ...e,
    recordKey: e.deviceId,
    hlc, op: 'put' as ReplicatedOp, origin,
    ...(observed !== undefined ? { observed } : {}),
  });
}

export const LEVEL1_ENDORSEMENT_KIND_REGISTRATION = {
  kind: LEVEL1_ENDORSEMENT_RECORD_KIND,
  store: LEVEL1_ENDORSEMENT_STORE_KEY,
  schema: level1EndorsementStoreSchema,
} as const;
