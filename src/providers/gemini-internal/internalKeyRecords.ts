/**
 * internalKeyRecords — the two records the internal Gemini door needs before
 * it sends anything (round-6 D16, round-7 D23):
 *
 *  1. FREE-TIER VERIFICATION (D23, replaces D16's metered branch: there is no
 *     paid internal Gemini path). The key runs only while its project is
 *     verified "Free tier" by the agent itself, on the AI Studio API-keys page
 *     in the owner's agent-held browser profile. The record is bound to the
 *     project id and a key FINGERPRINT (sha256 of the key — never the key),
 *     and lapses after 24 h; the agent re-verifies daily. Unverified, lapsed,
 *     fingerprint-mismatched or billed → the deterministic floor, and the agent
 *     re-verifies through its repair queue (never a Needs-you item). A dropped
 *     key is verified the same way before its first use.
 *
 *  2. CONSENT RECEIPT. {principal, wording sha256, timestamp}, stored when the
 *     owner approves (or drops) the key. The provider refuses without one.
 *
 * Round-7 D60: the two are ONE record that replicates WITH the key. The
 * production backing is a vault entry (GEMINI_INTERNAL_RECORD_SECRET_NAME)
 * beside `gemini_api_key_internal`, so cross-machine secret sync carries both
 * together; a machine that receives the key receives its consent and
 * verification. The file backing (`<stateDir>/state/...`, mode 0600, atomic
 * writes) is for tests and agents without a vault. The record never holds the key.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/** D60: the vault entry holding the unified record, replicated with the key. */
export const GEMINI_INTERNAL_RECORD_SECRET_NAME = 'gemini_api_key_internal_record';
/** File backing for tests / no-vault agents. */
export const GEMINI_INTERNAL_RECORD_RELATIVE = 'state/gemini-internal-key-record.json';
/** A Free-tier verification lapses after this long (D23); the agent re-verifies daily. */
export const GEMINI_INTERNAL_VERIFICATION_TTL_MS = 24 * 60 * 60_000;

export type GeminiProjectTier = 'free' | 'paid' | 'unknown';

/** What the agent READ on the AI Studio API-keys page for this key's project. */
export interface GeminiInternalTierVerification {
  projectId: string;
  /**
   * Round-8 P11: the verification is bound to the project id AND the key suffix
   * the page displays (its last four characters), which is what the agent
   * actually read. Never the key itself.
   */
  keySuffix: string;
  /**
   * sha256 (hex) of the key, kept LOCALLY only (P11). The replicated form
   * (toReplicatedVerification) leaves it out; when present it must match.
   */
  keyFingerprint?: string;
  tier: GeminiProjectTier;
  /** ISO time the agent read the page. */
  verifiedAt: string;
  /** The Google account whose profile showed the page (display only). */
  googleAccount: string | null;
}

export type VerificationState = 'verified' | 'missing' | 'lapsed' | 'key-changed' | 'billed';

/** Is this key cleared to run right now? Anything but 'verified' = the deterministic floor. */
export function verificationState(v: GeminiInternalTierVerification | null | undefined, key: string, nowMs: number): VerificationState {
  if (!v) return 'missing';
  if (v.keySuffix !== displayedKeySuffix(key)) return 'key-changed';
  if (v.keyFingerprint !== undefined && v.keyFingerprint !== keyFingerprint(key)) return 'key-changed';
  if (v.tier !== 'free') return 'billed';
  const at = Date.parse(v.verifiedAt);
  if (!Number.isFinite(at) || at > nowMs + 5 * 60_000 || nowMs - at > GEMINI_INTERNAL_VERIFICATION_TTL_MS) return 'lapsed';
  return 'verified';
}

export interface GeminiInternalConsentReceipt {
  /** Who said yes: the owner's person key, or 'owner' for the single-owner agent. */
  principal: string;
  /** sha256 (hex) of the exact ask wording the owner saw. */
  wordingSha256: string;
  /** ISO time of the yes. */
  timestamp: string;
}

export function sha256Hex(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/** The key's fingerprint (sha256 hex). The only form of the key ever recorded. */
export function keyFingerprint(key: string): string {
  return sha256Hex(key);
}

/** The part of the key AI Studio displays (its last four characters). */
export function displayedKeySuffix(key: string): string {
  return key.slice(-4);
}

/** P11: the form that replicates to peers (no fingerprint; project id + displayed suffix). */
export function toReplicatedVerification(v: GeminiInternalTierVerification): GeminiInternalTierVerification {
  const { keyFingerprint: _local, ...rest } = v;
  void _local;
  return rest;
}

/** Build a receipt for the exact wording shown. */
export function consentReceiptFor(principal: string, wording: string, at: Date = new Date()): GeminiInternalConsentReceipt {
  return { principal, wordingSha256: sha256Hex(wording), timestamp: at.toISOString() };
}

/** Shape check: a receipt the provider accepts. */
export function isValidConsentReceipt(v: unknown): v is GeminiInternalConsentReceipt {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return typeof r.principal === 'string' && r.principal.trim().length > 0 && r.principal.length <= 200
    && typeof r.wordingSha256 === 'string' && /^[0-9a-f]{64}$/.test(r.wordingSha256)
    && typeof r.timestamp === 'string' && Number.isFinite(Date.parse(r.timestamp));
}

function isVerification(v: unknown): v is GeminiInternalTierVerification {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return typeof r.projectId === 'string' && r.projectId.length > 0 && r.projectId.length <= 200
    && typeof r.keySuffix === 'string' && /^[A-Za-z0-9_-]{4}$/.test(r.keySuffix)
    && (r.keyFingerprint === undefined || (typeof r.keyFingerprint === 'string' && /^[0-9a-f]{64}$/.test(r.keyFingerprint)))
    && ['free', 'paid', 'unknown'].includes(r.tier as string)
    && typeof r.verifiedAt === 'string' && Number.isFinite(Date.parse(r.verifiedAt))
    && (r.googleAccount === null || typeof r.googleAccount === 'string');
}

function writeAtomic(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, file);
}

/**
 * Round-11 P24 — the consent is TWO-PHASE. Phase 1 (setup): the owner's yes,
 * the consent receipt above. Phase 2 (first server boot, when the agent
 * creates the key): the key's PROVENANCE — which project the agent created it
 * in, the key suffix that page displayed (and a local fingerprint), and the
 * consent it was created under. The provider requires BOTH, and the free-tier
 * verification must be for the same project. A key the agent did not create
 * under this consent (a key dropped by hand, a key from an older consent) has
 * no matching provenance and never runs.
 */
export interface GeminiInternalKeyProvenance {
  projectId: string;
  keySuffix: string;
  /** sha256 of the key, LOCAL only (stripped from the replicated form). */
  keyFingerprint?: string;
  /** The consent receipt's timestamp this key was created under. */
  consentTimestamp: string;
  /** The consent receipt's wording hash (the yes it rests on). */
  consentWordingSha256: string;
  createdAt: string;
  googleAccount: string | null;
}

export type ProvenanceState = 'ok' | 'missing' | 'key-changed' | 'consent-changed' | 'project-mismatch';

/** Does this provenance bind THIS key to THIS consent and THIS verified project? */
export function provenanceState(
  p: GeminiInternalKeyProvenance | null | undefined,
  key: string,
  consent: GeminiInternalConsentReceipt | null | undefined,
  verification: GeminiInternalTierVerification | null | undefined,
): ProvenanceState {
  if (!p) return 'missing';
  if (p.keySuffix !== displayedKeySuffix(key)) return 'key-changed';
  if (p.keyFingerprint !== undefined && p.keyFingerprint !== keyFingerprint(key)) return 'key-changed';
  if (!consent || p.consentTimestamp !== consent.timestamp || p.consentWordingSha256 !== consent.wordingSha256) return 'consent-changed';
  if (Date.parse(p.createdAt) < Date.parse(consent.timestamp)) return 'consent-changed';
  if (verification && verification.projectId !== p.projectId) return 'project-mismatch';
  return 'ok';
}

export function provenanceFor(input: { key: string; projectId: string; consent: GeminiInternalConsentReceipt; googleAccount: string | null; createdAt?: string }): GeminiInternalKeyProvenance {
  return {
    projectId: input.projectId,
    keySuffix: displayedKeySuffix(input.key),
    keyFingerprint: keyFingerprint(input.key),
    consentTimestamp: input.consent.timestamp,
    consentWordingSha256: input.consent.wordingSha256,
    createdAt: input.createdAt ?? new Date().toISOString(),
    googleAccount: input.googleAccount,
  };
}

function isProvenance(v: unknown): v is GeminiInternalKeyProvenance {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return typeof r.projectId === 'string' && r.projectId.length > 0 && r.projectId.length <= 200
    && typeof r.keySuffix === 'string' && /^[A-Za-z0-9_-]{4}$/.test(r.keySuffix)
    && (r.keyFingerprint === undefined || (typeof r.keyFingerprint === 'string' && /^[0-9a-f]{64}$/.test(r.keyFingerprint)))
    && typeof r.consentTimestamp === 'string' && Number.isFinite(Date.parse(r.consentTimestamp))
    && typeof r.consentWordingSha256 === 'string' && /^[0-9a-f]{64}$/.test(r.consentWordingSha256)
    && typeof r.createdAt === 'string' && Number.isFinite(Date.parse(r.createdAt))
    && (r.googleAccount === null || typeof r.googleAccount === 'string');
}

/** The replicated form leaves the local fingerprint out. */
export function toReplicatedProvenance(p: GeminiInternalKeyProvenance): GeminiInternalKeyProvenance {
  const { keyFingerprint: _f, ...rest } = p;
  void _f;
  return rest;
}

/** The unified record (D60; P24 adds provenance). */
export interface GeminiInternalKeyRecord {
  version: 1;
  consent: GeminiInternalConsentReceipt | null;
  verification: GeminiInternalTierVerification | null;
  provenance: GeminiInternalKeyProvenance | null;
}

/** Where the record is kept: a vault entry in production (replicates with the key), a file otherwise. */
export interface KeyRecordBacking {
  read(): string | null;
  write(json: string): void;
}

export function fileRecordBacking(stateDir: string): KeyRecordBacking {
  const file = path.join(stateDir, ...GEMINI_INTERNAL_RECORD_RELATIVE.split('/'));
  return {
    read: () => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } }, // @silent-fallback-ok — absent = no record
    write: (json) => writeAtomic(file, JSON.parse(json)),
  };
}

/** Store for the unified record. Pass a stateDir (file) or a backing (vault). */
export class GeminiInternalKeyRecords {
  private readonly backing: KeyRecordBacking;
  constructor(stateDirOrBacking: string | KeyRecordBacking) {
    this.backing = typeof stateDirOrBacking === 'string' ? fileRecordBacking(stateDirOrBacking) : stateDirOrBacking;
  }

  read(): GeminiInternalKeyRecord {
    let raw: unknown = null;
    try { const t = this.backing.read(); raw = t ? JSON.parse(t) : null; } catch { raw = null; } // @silent-fallback-ok — unreadable = empty (refuses)
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    return {
      version: 1,
      consent: isValidConsentReceipt(r.consent) ? r.consent : null,
      verification: isVerification(r.verification) ? r.verification : null,
      provenance: isProvenance(r.provenance) ? r.provenance : null,
    };
  }

  private write(rec: GeminiInternalKeyRecord): void {
    this.backing.write(JSON.stringify(rec));
  }

  readVerification(): GeminiInternalTierVerification | null { return this.read().verification; }
  readConsent(): GeminiInternalConsentReceipt | null { return this.read().consent; }
  readProvenance(): GeminiInternalKeyProvenance | null { return this.read().provenance; }

  /**
   * P24 phase 2, at the first boot when the agent creates the key: bind the
   * key to the project it was created in and to the consent on record. Refuses
   * when there is no consent (phase 1 must come first).
   */
  recordProvenance(input: { key: string; projectId: string; googleAccount: string | null; createdAt?: string }): GeminiInternalKeyProvenance {
    const rec = this.read();
    if (!rec.consent) throw new Error('no consent is recorded, so the key cannot be bound to one');
    const p = provenanceFor({ ...input, consent: rec.consent });
    if (!isProvenance(p)) throw new Error('gemini-internal provenance record is malformed');
    this.write({ ...rec, provenance: p });
    return p;
  }

  /** Record what the agent read on the AI Studio page. Takes the KEY to fingerprint it; stores only the hash. */
  recordVerification(input: { key: string; projectId: string; tier: GeminiProjectTier; googleAccount: string | null; verifiedAt?: string }): GeminiInternalTierVerification {
    const v: GeminiInternalTierVerification = {
      projectId: input.projectId,
      keySuffix: displayedKeySuffix(input.key),
      keyFingerprint: keyFingerprint(input.key),
      tier: input.tier,
      verifiedAt: input.verifiedAt ?? new Date().toISOString(),
      googleAccount: input.googleAccount,
    };
    if (!isVerification(v)) throw new Error('gemini-internal verification record is malformed');
    this.write({ ...this.read(), verification: v });
    return v;
  }

  writeConsent(r: GeminiInternalConsentReceipt): GeminiInternalConsentReceipt {
    if (!isValidConsentReceipt(r)) throw new Error('gemini-internal consent receipt is malformed');
    // P24: a new consent is phase 1 again — any earlier key's provenance no longer matches it (consent-changed).
    this.write({ ...this.read(), consent: r });
    return r;
  }
}
