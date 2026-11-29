/**
 * ActionEvidenceStore — the durable action-evidence record (access-evidence slice 1).
 *
 * Spec: docs/specs/access-evidence-observe.md §1 (the record), §2 (storage, index and
 * replication), §3 (the data layer behind the four routes) and §6 (settings).
 *
 * WHAT IT HOLDS: one live record per key (account reference, service, operation, resource
 * scope) saying what this agent has PROVED it can (or cannot) do on that account. References
 * only: there is no field a password, token, recovery code, screenshot or inbox content can go
 * in, and the three short free-text notes (owner action, expiry reason, revocation reason) are
 * capped and credential-checked. Every record is self-attested in slice 1 and labelled so
 * (`claimed` with a transcript reference, `unverified` without).
 *
 * SIGNAL, NEVER AUTHORITY: nothing here authorizes an action. Replicas are `remote-advisory`.
 *
 * DURABILITY (§2): the live file `state/action-evidence.json` (0600) is the commit point. Every
 * mutation runs through ONE in-process serialized queue and is written with fsync + atomic
 * rename. A displaced version rides `pendingArchive` inside that same atomic write, and is then
 * appended to `state/action-evidence-archive/YYYY-MM.jsonl` (0600, append-only, deduped by id +
 * version); a crash between the two replays the pending list at the next load. Head entries
 * (the watermark: id, highest version, tombstone flag) are never dropped, so an older write can
 * never revive a revoked key across archiving, a restart or a peer catching up. Each replica
 * origin's last applied stream position is stored in the same atomic write as the entry it
 * applied.
 *
 * REPLICATION STATUS (§2): a local write starts `emit-pending`; the outcome of
 * ReplicatedRecordEmitter.emit maps to `queued` (after awaitDurableSeq), `emit-retry:<x>`,
 * `emit-failed` or `local-only`. `reconcile()` re-emits every local record whose status is
 * pending, retrying or missing (a crash after the commit but before the status was saved).
 *
 * Every dependency is injected: the wall clock, the HLC clock, the state root, the emit port,
 * the durable-await function, the account resolver and the credential check.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { coerceHlc, serializeHlcKey, type HlcTimestamp } from './HybridLogicalClock.js';
import type { EmitResult } from './ReplicatedRecordEmitter.js';
import { detectOutboundCredential } from '../messaging/outbound-credential-guard.js';
import { SecretRedactor } from './SecretRedactor.js';

// ───────────────────────────────────────────────────────────────────────────
// Constants (§1, §2, §6)
// ───────────────────────────────────────────────────────────────────────────

export const ACTION_EVIDENCE_FILE = 'action-evidence.json';
export const ACTION_EVIDENCE_ARCHIVE_DIR = 'action-evidence-archive';
/** The §6 setting for the store, routes, surfacing, observer and classifier. */
export const ACCESS_EVIDENCE_ENABLED_PATH = 'accessEvidence.enabled';

export const DAY_MS = 24 * 60 * 60 * 1000;
/** Default lifetime for capability checks and permission results (computed on read). */
export const DEFAULT_CHECK_TTL_MS = 7 * DAY_MS;
/** Default lifetime for completion readbacks (computed on read). */
export const DEFAULT_READBACK_TTL_MS = 30 * DAY_MS;
/** The hard ceiling on any record's lifetime, explicit or not. */
export const MAX_EXPIRY_MS = 90 * DAY_MS;

export const MAX_OPERATION_LENGTH = 128;
export const MAX_RESOURCE_SCOPE_LENGTH = 512;
export const MAX_NOTE_LENGTH = 280;
export const MAX_SERVICE_LENGTH = 64;
export const MAX_ID_FIELD_LENGTH = 128;
export const MAX_IDENTITY_LENGTH = 320;
export const MAX_TOOL_RESULT_REF_LENGTH = 512;
export const MAX_SESSION_NAME_LENGTH = 256;
export const MAX_MACHINE_ID_LENGTH = 256;

/** Live records per account (§2). */
export const MAX_LIVE_PER_ACCOUNT = 500;
/** Head entries (keys ever written) per account (§1). */
export const MAX_HEADS_PER_ACCOUNT = 5_000;
/** The shared byte bound of the live file (§2). */
export const MAX_LIVE_STORE_BYTES = 32 * 1024 * 1024;

export const EVIDENCE_KINDS = ['capability-check', 'permission-result', 'completion-readback'] as const;
export const EVIDENCE_OUTCOMES = ['available', 'denied', 'completed', 'limited'] as const;
export const LIMITATIONS = ['account', 'permission', 'scope', 'policy', 'rate-limit'] as const;
export const VERIFICATIONS = ['unverified', 'claimed'] as const;
export const AUDIENCES = ['owner-private'] as const;
/** Limitations whose record must name the smallest owner action. */
const OWNER_ACTION_LIMITATIONS = new Set<string>(['account', 'permission', 'scope', 'policy']);

export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];
export type EvidenceOutcome = (typeof EVIDENCE_OUTCOMES)[number];
export type Limitation = (typeof LIMITATIONS)[number];
export type Verification = (typeof VERIFICATIONS)[number];
export type Audience = (typeof AUDIENCES)[number];
export type Freshness = 'fresh' | 'stale' | 'revoked';

/** The refusal codes, exactly as the spec names them plus the validator's own. */
export type ActionEvidenceRefusalCode =
  | 'invalid-body'
  | 'missing-field'
  | 'invalid-field'
  | 'field-too-long'
  | 'field-not-applicable'
  | 'credential-shaped'
  | 'audience-not-supported'
  | 'limitation-required'
  | 'owner-action-required'
  | 'retry-after-required'
  | 'expiry-reason-required'
  | 'expiry-beyond-ceiling'
  | 'unknown-account'
  | 'stale-version'
  | 'store-full'
  | 'not-found'
  | 'already-revoked'
  | 'persist-failed';

// ───────────────────────────────────────────────────────────────────────────
// Record shapes
// ───────────────────────────────────────────────────────────────────────────

/** A browser-profile account (Playwright Profile Registry) or a subscription-pool account. */
export type AccountRef =
  | { profileId: string; service: string; identity: string }
  | { poolAccountId: string };

/** The canonical action key; its hash is the record id. */
export interface ActionKey {
  accountRef: AccountRef;
  service: string;
  operation: string;
  resourceScope: string;
}

export interface ActionEvidenceProvenance {
  /** Set by the server: the machine that wrote this version. */
  machineId: string;
  /** From the request's session header; claimed, because every session shares one token. */
  sessionName?: string;
}

/** One stored version: a live record (`deleted: false`) or a tombstone (`deleted: true`). */
export interface ActionEvidenceRecord extends ActionKey {
  id: string;
  /** The HLC stamp that orders writes and tombstones on every machine. */
  version: HlcTimestamp;
  deleted: boolean;
  evidenceKind?: EvidenceKind;
  outcome?: EvidenceOutcome;
  limitation?: Limitation;
  ownerAction?: string;
  retryAfter?: string;
  toolResultRef?: string;
  verification?: Verification;
  /** Server write time (for a tombstone: the revocation time). */
  observedAt: string;
  expiresAt?: string;
  expiryReason?: string;
  revocationReason?: string;
  provenance: ActionEvidenceProvenance;
  ownerPrincipal: string;
  audience: Audience;
}

/** The watermark kept for every key ever written (§1). */
export interface ActionEvidenceHead {
  id: string;
  version: HlcTimestamp;
  deleted: boolean;
  /** Short hash of the account, for the per-account head cap. */
  account: string;
}

export type ReplicationStatus = 'emit-pending' | 'queued' | `emit-retry:${string}` | 'emit-failed' | 'local-only';

export type ArchiveReason = 'replaced' | 'revoked' | 'tombstone' | 'lost-race' | 'quota';

export interface ArchiveEntry {
  /** YYYY-MM of the archive file this entry belongs to (fixed at creation, so replay is idempotent). */
  month: string;
  archivedAt: string;
  reason: ArchiveReason;
  record: ActionEvidenceRecord;
}

/** A record as a reader sees it. */
export interface ActionEvidenceView extends ActionEvidenceRecord {
  freshness: Freshness;
  /** The effective expiry: explicit (clamped to the 90-day ceiling) or the read-time default. */
  effectiveExpiresAt: string;
  /** `local`, or the peer machine id this version came from. */
  origin: string;
  authority: 'local' | 'remote-advisory';
  /** Present on local-origin rows only. */
  replication?: ReplicationStatus;
  /** Always `claimed` when a session name is present (§1 provenance). */
  sessionNameStatus?: 'claimed';
}

export interface ActionEvidenceRefusal {
  ok: false;
  code: ActionEvidenceRefusalCode;
  field?: string;
  droppedFields: string[];
}

export type ActionEvidenceWriteResult =
  | { ok: true; record: ActionEvidenceView; droppedFields: string[] }
  | ActionEvidenceRefusal;

export type ReplicaApplyResult =
  | { status: 'applied' }
  | { status: 'duplicate' }
  | { status: 'lost-race' }
  | { status: 'stale-version' }
  /** Not stored and the stream position NOT advanced: retried on the next pull. */
  | { status: 'retry'; code: 'store-full' | 'persist-failed' };

export type ActionRefResolution =
  | { status: 'resolved'; record: ActionEvidenceView }
  | { status: 'unresolved'; reason: 'no-record' | 'revoked' | 'invalid-ref' };

// ───────────────────────────────────────────────────────────────────────────
// Injected seams
// ───────────────────────────────────────────────────────────────────────────

/** The HLC clock (the same instance the replicated emitter ticks). */
export interface ActionEvidenceClock {
  tick(): HlcTimestamp;
  /** Merge a remote stamp so later local ticks order after it (optional; HybridLogicalClock has it). */
  receive?(remote: HlcTimestamp): unknown;
}

/** The emit port: ActionEvidenceReplicatedStore.actionEvidenceEmitPort adapts the real emitter. */
export interface ActionEvidenceEmitPort {
  emit(record: ActionEvidenceRecord): EmitResult;
}

/** Resolves an account reference against the profile registry or the subscription pool. */
export type ActionEvidenceAccountResolver = (ref: AccountRef) => { ownerPrincipal: string } | null;

/** Credential check over one string value. `freeText` adds the high-entropy check. */
export type ActionEvidenceCredentialCheck = (value: string, opts: { freeText: boolean }) => boolean;

export interface ActionEvidenceStoreDeps {
  /** The agent's state directory (`.instar/state`). */
  stateDir: string;
  /** This machine's id (stamped on every local write). */
  machineId: string;
  /** Wall clock in ms. */
  now: () => number;
  /** The HLC clock. */
  clock: ActionEvidenceClock;
  /** Account resolver (registry or pool). */
  resolveAccount: ActionEvidenceAccountResolver;
  /** Credential check; defaults to the outbound guard's detector plus the high-entropy scan. */
  credentialCheck?: ActionEvidenceCredentialCheck;
  /** The journal emit port; absent means replication is not wired (records stay local-only). */
  emitter?: ActionEvidenceEmitPort | null;
  /** CoherenceJournal.awaitDurableSeq bound to the `action-evidence` kind. */
  awaitDurableSeq?: ((seq: number) => Promise<void>) | null;
  /** Bound overrides (tests). */
  limits?: Partial<{ maxLiveBytes: number; maxLivePerAccount: number; maxHeadsPerAccount: number }>;
  /** Optional structured logger. */
  log?: (event: string, detail: Record<string, unknown>) => void;
}

export interface ActionEvidenceStats {
  liveBytes: number;
  maxLiveBytes: number;
  liveRecords: number;
  tombstones: number;
  heads: number;
  refusals: Record<string, number>;
  replicaRefusals: Record<string, number>;
  emitFailed: number;
  archiveAppendFailures: number;
  pendingArchive: number;
}

// ───────────────────────────────────────────────────────────────────────────
// Credential check (reuses the existing detectors; no new detector)
// ───────────────────────────────────────────────────────────────────────────

let sharedRedactor: SecretRedactor | null = null;

/**
 * The default credential check: the outbound credential guard's hard-wall detector
 * (`detectOutboundCredential`) on every value, plus the SecretRedactor's high-entropy scan on
 * free-text notes. Identifier fields (tool-use ids, resource ids) are legitimately high-entropy,
 * so only notes get the entropy scan.
 */
export function defaultActionEvidenceCredentialCheck(value: string, opts: { freeText: boolean }): boolean {
  if (detectOutboundCredential(value).detected) return true;
  if (!opts.freeText) return false;
  sharedRedactor ??= new SecretRedactor();
  const result = sharedRedactor.redact(value);
  return (result.typeCounts['high-entropy'] ?? 0) > 0 || (result.typeCounts['private-key'] ?? 0) > 0;
}

// ───────────────────────────────────────────────────────────────────────────
// Keys, ids and comparison
// ───────────────────────────────────────────────────────────────────────────

export function compareVersion(a: HlcTimestamp, b: HlcTimestamp): number {
  if (a.physical !== b.physical) return a.physical - b.physical;
  if (a.logical !== b.logical) return a.logical - b.logical;
  return a.node < b.node ? -1 : a.node > b.node ? 1 : 0;
}

export function canonicalAccount(ref: AccountRef): string {
  return 'poolAccountId' in ref
    ? JSON.stringify(['pool', ref.poolAccountId])
    : JSON.stringify(['profile', ref.profileId, ref.service, ref.identity]);
}

export function accountHash(ref: AccountRef): string {
  return createHash('sha256').update(canonicalAccount(ref)).digest('hex').slice(0, 16);
}

/** The record id: the first 24 hex of sha256 over the four normalised key fields. */
export function actionEvidenceId(key: ActionKey): string {
  const canonical = JSON.stringify([canonicalAccount(key.accountRef), key.service, key.operation, key.resourceScope]);
  return createHash('sha256').update(canonical).digest('hex').slice(0, 24);
}

const ID_RE = /^[0-9a-f]{24}$/;
export function isActionEvidenceId(value: unknown): value is string {
  return typeof value === 'string' && ID_RE.test(value);
}

function versionKey(id: string, version: HlcTimestamp): string {
  return `${id}@${serializeHlcKey(version)}`;
}

function monthOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 7);
}

// ───────────────────────────────────────────────────────────────────────────
// Field validation (shared by the writer and the replica-envelope validator)
// ───────────────────────────────────────────────────────────────────────────

const SERVICE_RE = /^[a-z0-9][a-z0-9._-]*$/;
const OPERATION_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESOURCE_SCOPE_RE = /^[a-z][a-z0-9-]{0,31}:[^\u0000-\u001f\u007f]+$/;
const PLAIN_ID_RE = /^[A-Za-z0-9._:@+-]+$/;
const IDENTITY_RE = /^[^\s\u0000-\u001f\u007f]+$/;
const TOOL_RESULT_REF_RE = /^transcript:[^\s/\u0000-\u001f\u007f]{1,256}\/[A-Za-z0-9_-]{1,128}$/;
const NOTE_CONTROL_RE = /[\u0000-\u0008\u000b-\u001f\u007f]/;

class FieldRefusal extends Error {
  constructor(readonly code: ActionEvidenceRefusalCode, readonly field: string) {
    super(`${code}:${field}`);
  }
}

interface FieldRules {
  max: number;
  required?: boolean;
  pattern?: RegExp;
  lower?: boolean;
  /** A free-text note: control characters refused, high-entropy check applied. */
  note?: boolean;
}

/** Validate one string field. Over-long values are refused, never truncated. */
function stringField(
  value: unknown,
  field: string,
  rules: FieldRules,
  credentialCheck: ActionEvidenceCredentialCheck,
): string | undefined {
  if (value === undefined || value === null) {
    if (rules.required) throw new FieldRefusal('missing-field', field);
    return undefined;
  }
  if (typeof value !== 'string') throw new FieldRefusal('invalid-field', field);
  let v = value.normalize('NFC').trim();
  if (rules.lower) v = v.toLowerCase();
  if (v.length === 0) {
    if (rules.required) throw new FieldRefusal('missing-field', field);
    return undefined;
  }
  if (v.length > rules.max) throw new FieldRefusal('field-too-long', field);
  if (rules.pattern && !rules.pattern.test(v)) throw new FieldRefusal('invalid-field', field);
  if (rules.note && NOTE_CONTROL_RE.test(v)) throw new FieldRefusal('invalid-field', field);
  if (credentialCheck(v, { freeText: rules.note === true })) throw new FieldRefusal('credential-shaped', field);
  return v;
}

function enumField<T extends string>(value: unknown, field: string, values: readonly T[], required: boolean): T | undefined {
  if (value === undefined || value === null) {
    if (required) throw new FieldRefusal('missing-field', field);
    return undefined;
  }
  if (typeof value !== 'string' || !(values as readonly string[]).includes(value)) throw new FieldRefusal('invalid-field', field);
  return value as T;
}

function isoField(value: unknown, field: string, required: boolean): string | undefined {
  if (value === undefined || value === null) {
    if (required) throw new FieldRefusal('missing-field', field);
    return undefined;
  }
  if (typeof value !== 'string' || value.length > 64) throw new FieldRefusal('invalid-field', field);
  const t = Date.parse(value);
  if (!Number.isFinite(t)) throw new FieldRefusal('invalid-field', field);
  return new Date(t).toISOString();
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Validate and normalise an account reference. Unknown sub-fields are dropped and named. */
function accountRefField(value: unknown, dropped: string[], credentialCheck: ActionEvidenceCredentialCheck): AccountRef {
  if (value === undefined || value === null) throw new FieldRefusal('missing-field', 'accountRef');
  if (!isPlainObject(value)) throw new FieldRefusal('invalid-field', 'accountRef');
  if (value.poolAccountId !== undefined) {
    for (const k of Object.keys(value)) if (k !== 'poolAccountId') dropped.push(`accountRef.${k}`);
    const poolAccountId = stringField(value.poolAccountId, 'accountRef.poolAccountId', { max: MAX_ID_FIELD_LENGTH, required: true, pattern: PLAIN_ID_RE }, credentialCheck)!;
    return { poolAccountId };
  }
  for (const k of Object.keys(value)) if (k !== 'profileId' && k !== 'service' && k !== 'identity') dropped.push(`accountRef.${k}`);
  const profileId = stringField(value.profileId, 'accountRef.profileId', { max: MAX_ID_FIELD_LENGTH, required: true, pattern: PLAIN_ID_RE }, credentialCheck)!;
  const service = stringField(value.service, 'accountRef.service', { max: MAX_SERVICE_LENGTH, required: true, pattern: SERVICE_RE, lower: true }, credentialCheck)!;
  const identity = stringField(value.identity, 'accountRef.identity', { max: MAX_IDENTITY_LENGTH, required: true, pattern: IDENTITY_RE, lower: true }, credentialCheck)!;
  return { profileId, service, identity };
}

/** Validate the four key fields (shared by writes, actionRef resolution and replicas). */
function keyFields(raw: Record<string, unknown>, dropped: string[], credentialCheck: ActionEvidenceCredentialCheck): ActionKey {
  const accountRef = accountRefField(raw.accountRef, dropped, credentialCheck);
  const service = stringField(raw.service, 'service', { max: MAX_SERVICE_LENGTH, required: true, pattern: SERVICE_RE, lower: true }, credentialCheck)!;
  const operation = stringField(raw.operation, 'operation', { max: MAX_OPERATION_LENGTH, required: true, pattern: OPERATION_RE, lower: true }, credentialCheck)!;
  const resourceScope = stringField(raw.resourceScope, 'resourceScope', { max: MAX_RESOURCE_SCOPE_LENGTH, required: true, pattern: RESOURCE_SCOPE_RE }, credentialCheck)!;
  return { accountRef, service, operation, resourceScope };
}

/** The outcome-dependent fields shared by writes and replicas. */
interface EvidenceBody {
  evidenceKind: EvidenceKind;
  outcome: EvidenceOutcome;
  limitation?: Limitation;
  ownerAction?: string;
  retryAfter?: string;
  toolResultRef?: string;
  expiresAt?: string;
  expiryReason?: string;
}

function evidenceBody(raw: Record<string, unknown>, observedAtMs: number, credentialCheck: ActionEvidenceCredentialCheck): EvidenceBody {
  const evidenceKind = enumField(raw.evidenceKind, 'evidenceKind', EVIDENCE_KINDS, true)!;
  const outcome = enumField(raw.outcome, 'outcome', EVIDENCE_OUTCOMES, true)!;
  const limitation = enumField(raw.limitation, 'limitation', LIMITATIONS, false);
  const ownerAction = stringField(raw.ownerAction, 'ownerAction', { max: MAX_NOTE_LENGTH, note: true }, credentialCheck);
  const retryAfter = isoField(raw.retryAfter, 'retryAfter', false);
  if (outcome === 'limited') {
    if (!limitation) throw new FieldRefusal('limitation-required', 'limitation');
    if (OWNER_ACTION_LIMITATIONS.has(limitation)) {
      if (!ownerAction) throw new FieldRefusal('owner-action-required', 'ownerAction');
      if (retryAfter) throw new FieldRefusal('field-not-applicable', 'retryAfter');
    } else if (!retryAfter) {
      throw new FieldRefusal('retry-after-required', 'retryAfter');
    }
  } else {
    if (limitation) throw new FieldRefusal('field-not-applicable', 'limitation');
    if (ownerAction) throw new FieldRefusal('field-not-applicable', 'ownerAction');
    if (retryAfter) throw new FieldRefusal('field-not-applicable', 'retryAfter');
  }
  const toolResultRef = stringField(raw.toolResultRef, 'toolResultRef', { max: MAX_TOOL_RESULT_REF_LENGTH, pattern: TOOL_RESULT_REF_RE }, credentialCheck);
  const expiresAt = isoField(raw.expiresAt, 'expiresAt', false);
  const expiryReason = stringField(raw.expiryReason, 'expiryReason', { max: MAX_NOTE_LENGTH, note: true }, credentialCheck);
  if (expiresAt) {
    const t = Date.parse(expiresAt);
    if (t <= observedAtMs) throw new FieldRefusal('invalid-field', 'expiresAt');
    if (t - observedAtMs > MAX_EXPIRY_MS) throw new FieldRefusal('expiry-beyond-ceiling', 'expiresAt');
    if (!expiryReason) throw new FieldRefusal('expiry-reason-required', 'expiryReason');
  } else if (expiryReason) {
    throw new FieldRefusal('field-not-applicable', 'expiryReason');
  }
  return {
    evidenceKind, outcome,
    ...(limitation ? { limitation } : {}),
    ...(ownerAction ? { ownerAction } : {}),
    ...(retryAfter ? { retryAfter } : {}),
    ...(toolResultRef ? { toolResultRef } : {}),
    ...(expiresAt ? { expiresAt } : {}),
    ...(expiryReason ? { expiryReason } : {}),
  };
}

function audienceField(value: unknown): Audience {
  if (value === undefined || value === null || value === 'owner-private') return 'owner-private';
  throw new FieldRefusal('audience-not-supported', 'audience');
}

/** The fields a caller may send on a write. Server-set fields (`observedAt`, `provenance`,
 *  `verification`, `id`, `version`, `ownerPrincipal`) are dropped and named like any unknown. */
export const ACTION_EVIDENCE_WRITE_FIELDS: ReadonlyArray<string> = Object.freeze([
  'accountRef', 'service', 'operation', 'resourceScope', 'evidenceKind', 'outcome', 'limitation',
  'ownerAction', 'retryAfter', 'toolResultRef', 'expiresAt', 'expiryReason', 'audience',
]);

/** A validated write, before the server stamps it. */
export interface ValidatedActionEvidenceWrite extends ActionKey, EvidenceBody {
  id: string;
  verification: Verification;
  audience: Audience;
}

export type ActionEvidenceValidation =
  | { ok: true; value: ValidatedActionEvidenceWrite; droppedFields: string[] }
  | ActionEvidenceRefusal;

/**
 * The writer's validator (§1). Refuses (never truncates) over-long fields, drops and names
 * unknown fields, refuses credential-shaped values and any audience but `owner-private`, and
 * enforces the outcome rules (`limited` needs a limitation; four limitations need an owner
 * action; `rate-limit` needs `retryAfter`) and the 90-day ceiling with its `expiryReason`.
 */
export function validateActionEvidenceWrite(
  raw: unknown,
  nowMs: number,
  credentialCheck: ActionEvidenceCredentialCheck = defaultActionEvidenceCredentialCheck,
): ActionEvidenceValidation {
  const dropped: string[] = [];
  if (!isPlainObject(raw)) return { ok: false, code: 'invalid-body', droppedFields: dropped };
  for (const k of Object.keys(raw)) if (!ACTION_EVIDENCE_WRITE_FIELDS.includes(k)) dropped.push(k);
  try {
    const key = keyFields(raw, dropped, credentialCheck);
    const body = evidenceBody(raw, nowMs, credentialCheck);
    const audience = audienceField(raw.audience);
    return {
      ok: true,
      value: { ...key, ...body, id: actionEvidenceId(key), verification: body.toolResultRef ? 'claimed' : 'unverified', audience },
      droppedFields: dropped,
    };
  } catch (e) {
    if (e instanceof FieldRefusal) return { ok: false, code: e.code, field: e.field, droppedFields: dropped };
    throw e;
  }
}

/** Validate a complete action key (an `actionRef` given as a key). */
export function validateActionKey(
  raw: unknown,
  credentialCheck: ActionEvidenceCredentialCheck = defaultActionEvidenceCredentialCheck,
): { ok: true; key: ActionKey; id: string } | { ok: false; code: ActionEvidenceRefusalCode; field?: string } {
  if (!isPlainObject(raw)) return { ok: false, code: 'invalid-body' };
  try {
    const key = keyFields(raw, [], credentialCheck);
    return { ok: true, key, id: actionEvidenceId(key) };
  } catch (e) {
    if (e instanceof FieldRefusal) return { ok: false, code: e.code, field: e.field };
    throw e;
  }
}

/** The stored-record fields (the replica schema's known fields). */
export const ACTION_EVIDENCE_RECORD_FIELDS: ReadonlyArray<string> = Object.freeze([
  'id', 'version', 'accountRef', 'service', 'operation', 'resourceScope', 'deleted', 'evidenceKind',
  'outcome', 'limitation', 'ownerAction', 'retryAfter', 'toolResultRef', 'verification', 'observedAt',
  'expiresAt', 'expiryReason', 'revocationReason', 'provenance', 'ownerPrincipal', 'audience',
]);

export type ActionEvidenceRecordValidation =
  | { ok: true; record: ActionEvidenceRecord; droppedFields: string[] }
  | { ok: false; code: ActionEvidenceRefusalCode; field?: string };

/**
 * Validate a complete stored record (a replica, or a record read back from disk). It re-checks
 * the schema, the bounds, the credential checks and the audience, verifies the id is the hash of
 * the key, and PRESERVES the origin's `verification`, `observedAt`, `provenance` and `version`.
 */
export function validateActionEvidenceRecord(
  raw: unknown,
  credentialCheck: ActionEvidenceCredentialCheck = defaultActionEvidenceCredentialCheck,
): ActionEvidenceRecordValidation {
  const dropped: string[] = [];
  if (!isPlainObject(raw)) return { ok: false, code: 'invalid-body' };
  for (const k of Object.keys(raw)) if (!ACTION_EVIDENCE_RECORD_FIELDS.includes(k)) dropped.push(k);
  try {
    const key = keyFields(raw, dropped, credentialCheck);
    const id = actionEvidenceId(key);
    if (raw.id !== id) throw new FieldRefusal('invalid-field', 'id');
    let version: HlcTimestamp;
    try {
      version = coerceHlc(raw.version);
    } catch { // @silent-fallback-ok — a malformed version is converted into a typed refusal, never a default
      throw new FieldRefusal('invalid-field', 'version');
    }
    const observedAt = isoField(raw.observedAt, 'observedAt', true)!;
    if (!isPlainObject(raw.provenance)) throw new FieldRefusal('missing-field', 'provenance');
    const machineId = stringField(raw.provenance.machineId, 'provenance.machineId', { max: MAX_MACHINE_ID_LENGTH, required: true, pattern: PLAIN_ID_RE }, credentialCheck)!;
    const sessionName = stringField(raw.provenance.sessionName, 'provenance.sessionName', { max: MAX_SESSION_NAME_LENGTH, pattern: IDENTITY_RE }, credentialCheck);
    const ownerPrincipal = stringField(raw.ownerPrincipal, 'ownerPrincipal', { max: MAX_IDENTITY_LENGTH, required: true, pattern: IDENTITY_RE }, credentialCheck)!;
    const audience = audienceField(raw.audience);
    if (raw.deleted !== undefined && typeof raw.deleted !== 'boolean') throw new FieldRefusal('invalid-field', 'deleted');
    const deleted = raw.deleted === true;
    const provenance: ActionEvidenceProvenance = { machineId, ...(sessionName ? { sessionName } : {}) };
    if (deleted) {
      const revocationReason = stringField(raw.revocationReason, 'revocationReason', { max: MAX_NOTE_LENGTH, note: true }, credentialCheck);
      return {
        ok: true,
        record: { ...key, id, version, deleted: true, observedAt, provenance, ownerPrincipal, audience, ...(revocationReason ? { revocationReason } : {}) },
        droppedFields: dropped,
      };
    }
    const body = evidenceBody(raw, Date.parse(observedAt), credentialCheck);
    const verification = enumField(raw.verification, 'verification', VERIFICATIONS, true)!;
    // The label must match what the writer computes: `claimed` exactly when a reference exists.
    if ((verification === 'claimed') !== Boolean(body.toolResultRef)) throw new FieldRefusal('invalid-field', 'verification');
    if (raw.revocationReason !== undefined) throw new FieldRefusal('field-not-applicable', 'revocationReason');
    return {
      ok: true,
      record: { ...key, ...body, id, version, deleted: false, verification, observedAt, provenance, ownerPrincipal, audience },
      droppedFields: dropped,
    };
  } catch (e) {
    if (e instanceof FieldRefusal) return { ok: false, code: e.code, field: e.field };
    throw e;
  }
}

// ───────────────────────────────────────────────────────────────────────────
// Freshness and replication-status mapping
// ───────────────────────────────────────────────────────────────────────────

/** The effective expiry in ms: explicit (clamped to the ceiling) or the read-time default. */
export function effectiveExpiryMs(record: Pick<ActionEvidenceRecord, 'observedAt' | 'expiresAt' | 'evidenceKind'>): number {
  const observed = Date.parse(record.observedAt);
  const ceiling = observed + MAX_EXPIRY_MS;
  if (record.expiresAt) return Math.min(Date.parse(record.expiresAt), ceiling);
  return observed + (record.evidenceKind === 'completion-readback' ? DEFAULT_READBACK_TTL_MS : DEFAULT_CHECK_TTL_MS);
}

/** Freshness on read (§1): fresh until the effective expiry, stale after, revoked for a tombstone. */
export function freshnessOf(record: ActionEvidenceRecord, nowMs: number): Freshness {
  if (record.deleted) return 'revoked';
  return nowMs < effectiveExpiryMs(record) ? 'fresh' : 'stale';
}

/** Journal outcomes that will not get better on a retry. */
const PERMANENT_DROPS = new Set(['schema-rejected', 'not-replicated-kind', 'oversize']);

/**
 * Map an EmitResult to the record's replication status (§2). `emitted` with a seq stays
 * `emit-pending` until awaitDurableSeq resolves; an accepted emit without a seq cannot be
 * confirmed durable, so it is retried (a repeat is a no-op on every receiver, by id + version).
 */
export function replicationStatusFor(result: EmitResult): ReplicationStatus {
  const outcome = result.outcome;
  if (outcome === 'emitted') return result.seq !== undefined ? 'emit-pending' : 'emit-retry:unconfirmed';
  if (outcome === 'unconfirmed') return 'emit-retry:unconfirmed';
  if (outcome === 'error') return 'emit-retry:error';
  if (outcome === 'disabled' || outcome === 'skipped') return 'local-only';
  const reason = outcome.slice('dropped:'.length);
  // Every emit ticks a fresh clock, so a dedupe can only follow an earlier accepted emit.
  if (reason === 'deduped') return 'queued';
  if (PERMANENT_DROPS.has(reason)) return 'emit-failed';
  return `emit-retry:${reason}`;
}

function needsEmit(status: ReplicationStatus | undefined, includeLocalOnly: boolean): boolean {
  if (status === undefined || status === 'emit-pending') return true;
  if (status.startsWith('emit-retry:')) return true;
  return includeLocalOnly && status === 'local-only';
}

// ───────────────────────────────────────────────────────────────────────────
// The store
// ───────────────────────────────────────────────────────────────────────────

interface LiveStateFile {
  v: 1;
  records: ActionEvidenceRecord[];
  heads: ActionEvidenceHead[];
  replication: Record<string, ReplicationStatus>;
  pendingArchive: ArchiveEntry[];
  streamPositions: Record<string, number>;
}

interface Draft {
  records: Map<string, ActionEvidenceRecord>;
  heads: Map<string, ActionEvidenceHead>;
  replication: Map<string, ReplicationStatus>;
  pendingArchive: ArchiveEntry[];
  streamPositions: Map<string, number>;
}

export class ActionEvidenceStore {
  private readonly deps: ActionEvidenceStoreDeps;
  private readonly file: string;
  private readonly archiveDir: string;
  private readonly credentialCheck: ActionEvidenceCredentialCheck;
  private readonly maxLiveBytes: number;
  private readonly maxLivePerAccount: number;
  private readonly maxHeadsPerAccount: number;

  private records = new Map<string, ActionEvidenceRecord>();
  private heads = new Map<string, ActionEvidenceHead>();
  private replication = new Map<string, ReplicationStatus>();
  private pendingArchive: ArchiveEntry[] = [];
  private streamPositions = new Map<string, number>();
  private readonly byService = new Map<string, Set<string>>();
  /** Pending-archive entries already appended; dropped from the next live write. */
  private readonly appended = new Set<string>();
  /** Per-month archive dedupe sets, loaded lazily. */
  private readonly archiveIndex = new Map<string, Set<string>>();
  /** Ids with a durable-await in flight (the periodic reconcile does not re-emit them). */
  private readonly inFlight = new Set<string>();
  private queue: Promise<unknown> = Promise.resolve();
  private liveBytes = 0;
  private loaded = false;
  /** Set by persist() when it refused a draft for the byte bound. */
  private lastPersistOverBound = false;
  private readonly refusals: Record<string, number> = {};
  private readonly replicaRefusals: Record<string, number> = {};
  private emitFailed = 0;
  private archiveAppendFailures = 0;

  constructor(deps: ActionEvidenceStoreDeps) {
    if (!deps || typeof deps.stateDir !== 'string' || deps.stateDir.length === 0) throw new Error('ActionEvidenceStore: stateDir is required');
    if (typeof deps.machineId !== 'string' || deps.machineId.length === 0) throw new Error('ActionEvidenceStore: machineId is required');
    if (typeof deps.now !== 'function') throw new Error('ActionEvidenceStore: now must be a function');
    if (!deps.clock || typeof deps.clock.tick !== 'function') throw new Error('ActionEvidenceStore: clock.tick must be a function');
    if (typeof deps.resolveAccount !== 'function') throw new Error('ActionEvidenceStore: resolveAccount must be a function');
    this.deps = deps;
    this.file = path.join(deps.stateDir, ACTION_EVIDENCE_FILE);
    this.archiveDir = path.join(deps.stateDir, ACTION_EVIDENCE_ARCHIVE_DIR);
    this.credentialCheck = deps.credentialCheck ?? defaultActionEvidenceCredentialCheck;
    this.maxLiveBytes = deps.limits?.maxLiveBytes ?? MAX_LIVE_STORE_BYTES;
    this.maxLivePerAccount = deps.limits?.maxLivePerAccount ?? MAX_LIVE_PER_ACCOUNT;
    this.maxHeadsPerAccount = deps.limits?.maxHeadsPerAccount ?? MAX_HEADS_PER_ACCOUNT;
  }

  get filePath(): string { return this.file; }
  get archivePath(): string { return this.archiveDir; }

  /**
   * Load the live file, rebuild the index from it, and append any archive entries a crash left
   * pending. A missing file is an empty store. A corrupt file is moved aside (never deleted)
   * and the store starts empty, logged loudly.
   */
  load(): void {
    let state: LiveStateFile | null = null;
    try {
      const text = fs.readFileSync(this.file, 'utf-8');
      state = JSON.parse(text) as LiveStateFile;
      this.liveBytes = Buffer.byteLength(text, 'utf-8');
    } catch (e) {
      const code = (e as NodeJS.ErrnoException)?.code;
      if (code !== 'ENOENT') {
        // @silent-fallback-ok — an unreadable live file is preserved beside itself and reported; the store starts empty rather than refusing to boot
        const aside = `${this.file}.corrupt-${this.deps.now()}`;
        try { fs.renameSync(this.file, aside); } catch { /* @silent-fallback-ok — the original stays in place; the next write replaces it */ }
        this.log('live-file-unreadable', { error: (e as Error)?.message, movedTo: aside });
      }
      state = null;
    }
    this.records = new Map();
    this.heads = new Map();
    this.replication = new Map();
    this.streamPositions = new Map();
    this.pendingArchive = [];
    if (state && state.v === 1) {
      for (const h of state.heads ?? []) {
        if (isActionEvidenceId(h?.id)) this.heads.set(h.id, h);
      }
      for (const r of state.records ?? []) {
        if (isActionEvidenceId(r?.id)) this.records.set(r.id, r);
      }
      for (const [id, s] of Object.entries(state.replication ?? {})) this.replication.set(id, s);
      for (const [origin, seq] of Object.entries(state.streamPositions ?? {})) {
        if (typeof seq === 'number' && Number.isFinite(seq)) this.streamPositions.set(origin, seq);
      }
      this.pendingArchive = Array.isArray(state.pendingArchive) ? state.pendingArchive : [];
    }
    this.rebuildIndex();
    this.loaded = true;
    this.flushArchive();
  }

  // ── Writes ───────────────────────────────────────────────────────────

  /**
   * Write one record (POST /access-evidence). Resolves after the record is durable in the live
   * store and the emit has been attempted; `record.replication` says where the peer copy stands.
   */
  write(input: unknown, ctx: { sessionName?: string } = {}): Promise<ActionEvidenceWriteResult> {
    return this.enqueue(() => this.writeNow(input, ctx));
  }

  /** Revoke a record (POST /access-evidence/:id/revoke): a tombstone at a new version. */
  revoke(id: string, reason: unknown, ctx: { sessionName?: string } = {}): Promise<ActionEvidenceWriteResult> {
    return this.enqueue(() => this.revokeNow(id, reason, ctx));
  }

  private writeNow(input: unknown, ctx: { sessionName?: string }): ActionEvidenceWriteResult {
    this.assertLoaded();
    const nowMs = this.deps.now();
    const v = validateActionEvidenceWrite(input, nowMs, this.credentialCheck);
    if (!v.ok) return this.refuse(v);
    const dropped = v.droppedFields;
    const owner = this.resolveOwner(v.value.accountRef);
    if (!owner) return this.refuse({ ok: false, code: 'unknown-account', field: 'accountRef', droppedFields: dropped });
    const sessionName = this.sessionNameOf(ctx);
    const version = this.deps.clock.tick();
    const { id: _id, ...fields } = v.value;
    const record: ActionEvidenceRecord = {
      ...fields,
      id: v.value.id,
      version,
      deleted: false,
      observedAt: new Date(nowMs).toISOString(),
      provenance: { machineId: this.deps.machineId, ...(sessionName ? { sessionName } : {}) },
      ownerPrincipal: owner.ownerPrincipal,
    };
    const outcome = this.commitVersion(record, 'replaced', null);
    if (outcome !== 'ok') return this.refuse({ ok: false, code: outcome === 'lost-race' ? 'stale-version' : outcome, droppedFields: dropped });
    this.emitAndTrack(record);
    return { ok: true, record: this.view(this.records.get(record.id) ?? record), droppedFields: dropped };
  }

  private revokeNow(id: string, reason: unknown, ctx: { sessionName?: string }): ActionEvidenceWriteResult {
    this.assertLoaded();
    const dropped: string[] = [];
    if (!isActionEvidenceId(id)) return this.refuse({ ok: false, code: 'invalid-field', field: 'id', droppedFields: dropped });
    const current = this.records.get(id);
    const head = this.heads.get(id);
    if (head?.deleted) return this.refuse({ ok: false, code: 'already-revoked', droppedFields: dropped });
    if (!current || current.deleted) return this.refuse({ ok: false, code: 'not-found', droppedFields: dropped });
    let revocationReason: string | undefined;
    try {
      revocationReason = stringField(reason, 'reason', { max: MAX_NOTE_LENGTH, note: true, required: true }, this.credentialCheck);
    } catch (e) {
      if (e instanceof FieldRefusal) return this.refuse({ ok: false, code: e.code, field: e.field, droppedFields: dropped });
      throw e;
    }
    const nowMs = this.deps.now();
    const sessionName = this.sessionNameOf(ctx);
    const tombstone: ActionEvidenceRecord = {
      id,
      accountRef: current.accountRef,
      service: current.service,
      operation: current.operation,
      resourceScope: current.resourceScope,
      version: this.deps.clock.tick(),
      deleted: true,
      observedAt: new Date(nowMs).toISOString(),
      provenance: { machineId: this.deps.machineId, ...(sessionName ? { sessionName } : {}) },
      ownerPrincipal: current.ownerPrincipal,
      audience: 'owner-private',
      ...(revocationReason ? { revocationReason } : {}),
    };
    const outcome = this.commitVersion(tombstone, 'revoked', null);
    if (outcome !== 'ok') return this.refuse({ ok: false, code: outcome === 'lost-race' ? 'stale-version' : outcome, droppedFields: dropped });
    this.emitAndTrack(tombstone);
    return { ok: true, record: this.view(tombstone), droppedFields: dropped };
  }

  // ── Replica apply ────────────────────────────────────────────────────

  /** The last applied stream position for a peer origin (0 when none). */
  streamPosition(origin: string): number {
    return this.streamPositions.get(origin) ?? 0;
  }

  /**
   * Apply one replica entry, in stream order for its origin. The record must already have
   * passed the replica-envelope validation (ActionEvidenceReplicatedStore). Idempotent by
   * (`id`, `version`); the origin's position is stored in the same atomic write as the entry.
   */
  applyReplica(origin: string, seq: number, record: ActionEvidenceRecord): Promise<ReplicaApplyResult> {
    return this.enqueue(() => this.applyReplicaNow(origin, seq, record));
  }

  /**
   * Advance an origin's position past an entry that will never apply (it failed replica
   * validation), counting the reason. Without this a malformed entry would stall the stream.
   */
  skipReplica(origin: string, seq: number, reason: string): Promise<void> {
    return this.enqueue(() => {
      this.assertLoaded();
      this.replicaRefusals[reason] = (this.replicaRefusals[reason] ?? 0) + 1;
      if (seq <= this.streamPosition(origin)) return;
      const draft = this.draft();
      draft.streamPositions.set(origin, seq);
      this.persist(draft, false);
    });
  }

  private applyReplicaNow(origin: string, seq: number, record: ActionEvidenceRecord): ReplicaApplyResult {
    this.assertLoaded();
    if (!Number.isInteger(seq) || seq <= this.streamPosition(origin)) return { status: 'duplicate' };
    // Merge the remote stamp so a later local re-check orders after it.
    try { this.deps.clock.receive?.(record.version); } catch { /* @silent-fallback-ok — a skew rejection only means a local re-check may order before this version; the write path then reports stale-version honestly */ }
    const head = this.heads.get(record.id);
    if (head && compareVersion(record.version, head.version) === 0) {
      const draft = this.draft();
      draft.streamPositions.set(origin, seq);
      return this.persist(draft, false) ? { status: 'duplicate' } : { status: 'retry', code: 'persist-failed' };
    }
    const outcome = this.commitVersion(record, record.deleted ? 'revoked' : 'replaced', { origin, seq });
    if (outcome === 'ok') return { status: 'applied' };
    if (outcome === 'lost-race') return { status: 'lost-race' };
    if (outcome === 'stale-version') {
      this.replicaRefusals['stale-version'] = (this.replicaRefusals['stale-version'] ?? 0) + 1;
      return { status: 'stale-version' };
    }
    this.replicaRefusals[outcome] = (this.replicaRefusals[outcome] ?? 0) + 1;
    return { status: 'retry', code: outcome === 'store-full' ? 'store-full' : 'persist-failed' };
  }

  // ── The single commit path ───────────────────────────────────────────

  /**
   * Order one version against the key's head and commit it atomically.
   *  - older than a tombstone head → `stale-version` (replica: position advances);
   *  - older than a live head      → the loser goes to the archive (`lost-race`);
   *  - newer                       → replaces; the prior version goes to the archive.
   * A new key is subject to the per-account head cap, the per-account live quota (evicting the
   * oldest stale record first) and the shared byte bound. A re-check always replaces in place.
   */
  private commitVersion(
    record: ActionEvidenceRecord,
    displacedReason: ArchiveReason,
    replica: { origin: string; seq: number } | null,
  ): 'ok' | 'lost-race' | 'stale-version' | 'store-full' | 'persist-failed' {
    const nowMs = this.deps.now();
    const head = this.heads.get(record.id);
    const draft = this.draft();
    const month = monthOf(nowMs);
    const archivedAt = new Date(nowMs).toISOString();
    if (replica) draft.streamPositions.set(replica.origin, replica.seq);

    if (head && compareVersion(record.version, head.version) <= 0) {
      // A local write never loses silently: an older-or-equal local version is refused.
      if (!replica) return 'stale-version';
      if (head.deleted) {
        return this.persist(draft, false) ? 'stale-version' : 'persist-failed';
      }
      // A losing version stays visible in the archive.
      draft.pendingArchive.push({ month, archivedAt, reason: 'lost-race', record });
      return this.persist(draft, false) ? 'lost-race' : 'persist-failed';
    }

    const isNewKey = !head;
    const account = accountHash(record.accountRef);
    if (isNewKey) {
      let headsForAccount = 0;
      for (const h of draft.heads.values()) if (h.account === account) headsForAccount++;
      if (headsForAccount >= this.maxHeadsPerAccount) return 'store-full';
    }
    const prior = draft.records.get(record.id);
    // The live quota applies whenever this write adds a live record for the account (a new key,
    // a revival, or a key whose body was archived); replacing a live record never needs room.
    if (!record.deleted && !(prior && !prior.deleted)) {
      const live = [...draft.records.values()].filter((r) => !r.deleted && accountHash(r.accountRef) === account);
      if (live.length >= this.maxLivePerAccount) {
        const evictable = live
          .filter((r) => freshnessOf(r, nowMs) === 'stale')
          .sort((x, y) => Date.parse(x.observedAt) - Date.parse(y.observedAt));
        const victim = evictable[0];
        if (!victim) return 'store-full';
        draft.records.delete(victim.id);
        draft.replication.delete(victim.id);
        draft.pendingArchive.push({ month, archivedAt, reason: 'quota', record: victim });
      }
    }

    if (prior) draft.pendingArchive.push({ month, archivedAt, reason: displacedReason, record: prior });
    if (record.deleted) draft.pendingArchive.push({ month, archivedAt, reason: 'tombstone', record });
    draft.records.set(record.id, record);
    draft.heads.set(record.id, { id: record.id, version: record.version, deleted: record.deleted, account });
    if (record.provenance.machineId === this.deps.machineId && !replica) draft.replication.set(record.id, 'emit-pending');
    else draft.replication.delete(record.id);

    return this.persist(draft, isNewKey) ? 'ok' : (isNewKey && this.lastPersistOverBound ? 'store-full' : 'persist-failed');
  }

  private draft(): Draft {
    return {
      records: new Map(this.records),
      heads: new Map(this.heads),
      replication: new Map(this.replication),
      pendingArchive: this.pendingArchive.filter((e) => !this.appended.has(versionKey(e.record.id, e.record.version))),
      streamPositions: new Map(this.streamPositions),
    };
  }

  /**
   * Write the draft with fsync + atomic rename, then swap it in and append the pending archive.
   * With `enforceBound`, a draft over the byte bound is refused (a new key past the shared bound).
   */
  private persist(draft: Draft, enforceBound: boolean): boolean {
    this.lastPersistOverBound = false;
    const state: LiveStateFile = {
      v: 1,
      records: [...draft.records.values()],
      heads: [...draft.heads.values()],
      replication: Object.fromEntries(draft.replication),
      pendingArchive: draft.pendingArchive,
      streamPositions: Object.fromEntries(draft.streamPositions),
    };
    const text = JSON.stringify(state);
    const bytes = Buffer.byteLength(text, 'utf-8');
    if (enforceBound && bytes > this.maxLiveBytes) {
      this.lastPersistOverBound = true;
      return false;
    }
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.${process.pid}.tmp`;
      const fd = fs.openSync(tmp, 'w', 0o600);
      try {
        fs.writeFileSync(fd, text);
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
      fs.renameSync(tmp, this.file);
      fs.chmodSync(this.file, 0o600);
    } catch (e) {
      // @silent-fallback-ok — reported to the caller as persist-failed; memory keeps the last committed state
      this.log('persist-failed', { error: (e as Error)?.message });
      return false;
    }
    const changed = new Set<string>([...draft.records.keys(), ...this.records.keys()]);
    this.records = draft.records;
    this.heads = draft.heads;
    this.replication = draft.replication;
    this.pendingArchive = draft.pendingArchive;
    this.streamPositions = draft.streamPositions;
    this.appended.clear();
    this.liveBytes = bytes;
    this.updateIndex(changed);
    this.flushArchive();
    return true;
  }

  // ── Archive ──────────────────────────────────────────────────────────

  /** Append every pending archive entry, idempotent by (id, version). */
  private flushArchive(): void {
    if (this.pendingArchive.length === 0) return;
    try {
      fs.mkdirSync(this.archiveDir, { recursive: true });
    } catch (e) {
      // @silent-fallback-ok — counted; the entries stay pending in the live file and are retried after the next write or load
      this.archiveAppendFailures++;
      this.log('archive-dir-failed', { error: (e as Error)?.message });
      return;
    }
    for (const entry of this.pendingArchive) {
      const key = versionKey(entry.record.id, entry.record.version);
      if (this.appended.has(key)) continue;
      const seen = this.archiveSet(entry.month);
      if (!seen.has(key)) {
        try {
          const file = path.join(this.archiveDir, `${entry.month}.jsonl`);
          const fd = fs.openSync(file, 'a', 0o600);
          try {
            fs.writeSync(fd, `${JSON.stringify(entry)}\n`);
            fs.fsyncSync(fd);
          } finally {
            fs.closeSync(fd);
          }
          seen.add(key);
        } catch (e) {
          // @silent-fallback-ok — counted; the entry stays pending in the live file and is retried
          this.archiveAppendFailures++;
          this.log('archive-append-failed', { error: (e as Error)?.message });
          continue;
        }
      }
      this.appended.add(key);
    }
  }

  private archiveSet(month: string): Set<string> {
    let set = this.archiveIndex.get(month);
    if (set) return set;
    set = new Set();
    try {
      const text = fs.readFileSync(path.join(this.archiveDir, `${month}.jsonl`), 'utf-8');
      for (const line of text.split('\n')) {
        if (!line.trim()) continue;
        try {
          const e = JSON.parse(line) as ArchiveEntry;
          set.add(versionKey(e.record.id, e.record.version));
        } catch { /* @silent-fallback-ok — a torn final line is skipped; its entry is still pending and is appended again */ }
      }
    } catch { /* @silent-fallback-ok — no archive file for this month yet */ }
    this.archiveIndex.set(month, set);
    return set;
  }

  /** Read archive entries (oldest first) for one month, or every month. */
  readArchive(month?: string): ArchiveEntry[] {
    let months: string[];
    try {
      months = month ? [month] : fs.readdirSync(this.archiveDir).filter((f) => f.endsWith('.jsonl')).map((f) => f.slice(0, -6)).sort();
    } catch { // @silent-fallback-ok — no archive directory means no archived versions
      return [];
    }
    const out: ArchiveEntry[] = [];
    for (const m of months) {
      try {
        const text = fs.readFileSync(path.join(this.archiveDir, `${m}.jsonl`), 'utf-8');
        for (const line of text.split('\n')) {
          if (!line.trim()) continue;
          try { out.push(JSON.parse(line) as ArchiveEntry); } catch { /* @silent-fallback-ok — torn line skipped */ }
        }
      } catch { /* @silent-fallback-ok — a missing month file has no entries */ }
    }
    return out;
  }

  // ── Emission and reconcile ───────────────────────────────────────────

  private emitAndTrack(record: ActionEvidenceRecord): void {
    const emitter = this.deps.emitter;
    if (!emitter) {
      this.saveStatus(record, 'local-only');
      return;
    }
    let result: EmitResult;
    try {
      result = emitter.emit(record);
    } catch (e) {
      // @silent-fallback-ok — the commit already happened; a thrown emit is a retryable status
      this.log('emit-threw', { error: (e as Error)?.message });
      result = { outcome: 'error' };
    }
    const status = replicationStatusFor(result);
    if (status === 'emit-failed') this.emitFailed++;
    this.saveStatus(record, status);
    if (status === 'emit-pending' && result.seq !== undefined) {
      const wait = this.deps.awaitDurableSeq;
      if (!wait) {
        this.saveStatus(record, 'emit-retry:no-durable-await');
        return;
      }
      this.inFlight.add(record.id);
      const seq = result.seq;
      Promise.resolve()
        .then(() => wait(seq))
        .then(
          () => this.enqueue(() => { this.inFlight.delete(record.id); this.saveStatus(record, 'queued'); }),
          (e) => this.enqueue(() => {
            this.inFlight.delete(record.id);
            this.log('durable-await-failed', { error: (e as Error)?.message });
            this.saveStatus(record, 'emit-retry:durable-timeout');
          }),
        )
        .catch((e) => this.log('status-save-failed', { error: (e as Error)?.message }));
    }
  }

  /** Persist a status for the CURRENT version of a key only (a newer write resets it). */
  private saveStatus(record: ActionEvidenceRecord, status: ReplicationStatus): void {
    const current = this.records.get(record.id);
    if (!current || compareVersion(current.version, record.version) !== 0) return;
    if (current.provenance.machineId !== this.deps.machineId) return;
    if (this.replication.get(record.id) === status) return;
    const draft = this.draft();
    draft.replication.set(record.id, status);
    // A status that cannot be saved is recovered by reconcile (it re-emits a pending or missing status).
    this.persist(draft, false);
  }

  /**
   * Re-emit every local record whose status is `emit-pending`, `emit-retry:*` or missing (a
   * crash after the commit but before the status was saved). With `includeLocalOnly`, also
   * re-check `local-only` records (after the setting or the peer set changes). Runs at boot and
   * every 10 minutes; a record with a durable-await in flight is left alone.
   */
  reconcile(opts: { includeLocalOnly?: boolean } = {}): Promise<{ reemitted: number }> {
    return this.enqueue(() => {
      this.assertLoaded();
      let reemitted = 0;
      for (const record of [...this.records.values()]) {
        if (record.provenance.machineId !== this.deps.machineId) continue;
        if (this.inFlight.has(record.id)) continue;
        if (!needsEmit(this.replication.get(record.id), opts.includeLocalOnly === true)) continue;
        this.emitAndTrack(record);
        reemitted++;
      }
      return { reemitted };
    });
  }

  // ── Reads (in-memory, no disk access) ────────────────────────────────

  /** The current version of a key (live or tombstone), as a view. */
  get(id: string): ActionEvidenceView | undefined {
    const r = this.records.get(id);
    return r ? this.view(r) : undefined;
  }

  /** The head (watermark) for a key, kept even after its body moved to the archive. */
  head(id: string): ActionEvidenceHead | undefined {
    return this.heads.get(id);
  }

  /** The merged read behind GET /access-evidence. Revoked keys are returned with `revoked`. */
  query(filter: { service?: string; account?: string; operation?: string; resource?: string; id?: string; ownerPrincipal?: string } = {}): ActionEvidenceView[] {
    let candidates: Iterable<ActionEvidenceRecord>;
    if (filter.id) {
      const r = this.records.get(filter.id);
      candidates = r ? [r] : [];
    } else if (filter.service) {
      const ids = this.byService.get(filter.service.toLowerCase()) ?? new Set<string>();
      candidates = [...ids].map((id) => this.records.get(id)!).filter(Boolean);
    } else {
      candidates = this.records.values();
    }
    const out: ActionEvidenceView[] = [];
    for (const r of candidates) {
      if (filter.service && r.service !== filter.service.toLowerCase()) continue;
      if (filter.operation && r.operation !== filter.operation.toLowerCase()) continue;
      if (filter.resource && r.resourceScope !== filter.resource.trim()) continue;
      if (filter.account && !accountMatches(r.accountRef, filter.account)) continue;
      if (filter.ownerPrincipal && r.ownerPrincipal !== filter.ownerPrincipal) continue;
      out.push(this.view(r));
    }
    return out.sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt));
  }

  /** Fresh live records for one service (the checkpoint lookup), optionally for one owner. */
  freshForService(service: string, ownerPrincipal?: string): ActionEvidenceView[] {
    return this.query({ service, ...(ownerPrincipal ? { ownerPrincipal } : {}) }).filter((v) => v.freshness === 'fresh');
  }

  /** Every service that has at least one live record (for the classifier's service list). */
  services(ownerPrincipal?: string): string[] {
    const out: string[] = [];
    for (const [service, ids] of this.byService) {
      for (const id of ids) {
        const r = this.records.get(id);
        if (r && !r.deleted && (!ownerPrincipal || r.ownerPrincipal === ownerPrincipal)) { out.push(service); break; }
      }
    }
    return out.sort();
  }

  /**
   * Resolve an `actionRef`: a complete action key or a record id. A revoked record does not
   * resolve (revoked is not stale); an id or key with no record does not resolve.
   */
  resolveActionRef(ref: unknown): ActionRefResolution {
    let id: string;
    if (typeof ref === 'string') {
      if (!isActionEvidenceId(ref)) return { status: 'unresolved', reason: 'invalid-ref' };
      id = ref;
    } else {
      const k = validateActionKey(ref, this.credentialCheck);
      if (!k.ok) return { status: 'unresolved', reason: 'invalid-ref' };
      id = k.id;
    }
    const head = this.heads.get(id);
    if (head?.deleted) return { status: 'unresolved', reason: 'revoked' };
    const r = this.records.get(id);
    if (!r || r.deleted) return { status: 'unresolved', reason: 'no-record' };
    return { status: 'resolved', record: this.view(r) };
  }

  replicationStatus(id: string): ReplicationStatus | undefined {
    return this.replication.get(id);
  }

  getStats(): ActionEvidenceStats {
    let live = 0;
    let tombstones = 0;
    for (const r of this.records.values()) {
      if (r.deleted) tombstones++;
      else live++;
    }
    return {
      liveBytes: this.liveBytes,
      maxLiveBytes: this.maxLiveBytes,
      liveRecords: live,
      tombstones,
      heads: this.heads.size,
      refusals: { ...this.refusals },
      replicaRefusals: { ...this.replicaRefusals },
      emitFailed: this.emitFailed,
      archiveAppendFailures: this.archiveAppendFailures,
      pendingArchive: this.pendingArchive.length,
    };
  }

  /** Resolves when every queued mutation (including status saves) has run. */
  idle(): Promise<void> {
    return this.queue.then(() => undefined, () => undefined);
  }

  // ── Internals ────────────────────────────────────────────────────────

  private view(r: ActionEvidenceRecord): ActionEvidenceView {
    const nowMs = this.deps.now();
    const local = r.provenance.machineId === this.deps.machineId;
    const status = local ? this.replication.get(r.id) : undefined;
    return {
      ...r,
      freshness: freshnessOf(r, nowMs),
      effectiveExpiresAt: new Date(r.deleted ? Date.parse(r.observedAt) : effectiveExpiryMs(r)).toISOString(),
      origin: local ? 'local' : r.provenance.machineId,
      authority: local ? 'local' : 'remote-advisory',
      ...(status ? { replication: status } : {}),
      ...(r.provenance.sessionName ? { sessionNameStatus: 'claimed' as const } : {}),
    };
  }

  private rebuildIndex(): void {
    this.byService.clear();
    for (const r of this.records.values()) this.indexAdd(r);
  }

  private updateIndex(changed: Set<string>): void {
    for (const ids of this.byService.values()) for (const id of changed) ids.delete(id);
    for (const id of changed) {
      const r = this.records.get(id);
      if (r) this.indexAdd(r);
    }
    for (const [service, ids] of this.byService) if (ids.size === 0) this.byService.delete(service);
  }

  private indexAdd(r: ActionEvidenceRecord): void {
    let set = this.byService.get(r.service);
    if (!set) { set = new Set(); this.byService.set(r.service, set); }
    set.add(r.id);
  }

  private resolveOwner(ref: AccountRef): { ownerPrincipal: string } | null {
    try {
      const owner = this.deps.resolveAccount(ref);
      return owner && typeof owner.ownerPrincipal === 'string' && owner.ownerPrincipal.length > 0 ? owner : null;
    } catch (e) {
      // @silent-fallback-ok — an account that cannot be resolved is refused as unknown-account, never accepted
      this.log('account-resolve-failed', { error: (e as Error)?.message });
      return null;
    }
  }

  private sessionNameOf(ctx: { sessionName?: string }): string | undefined {
    const s = ctx.sessionName;
    if (typeof s !== 'string') return undefined;
    const trimmed = s.trim();
    if (!trimmed || trimmed.length > MAX_SESSION_NAME_LENGTH || !IDENTITY_RE.test(trimmed)) return undefined;
    return this.credentialCheck(trimmed, { freeText: false }) ? undefined : trimmed;
  }

  private refuse(r: ActionEvidenceRefusal): ActionEvidenceRefusal {
    this.refusals[r.code] = (this.refusals[r.code] ?? 0) + 1;
    return r;
  }

  private enqueue<T>(fn: () => T): Promise<T> {
    const next = this.queue.then(() => fn());
    this.queue = next.catch(() => undefined);
    return next;
  }

  private assertLoaded(): void {
    if (!this.loaded) throw new Error('ActionEvidenceStore: load() must run before use');
  }

  private log(event: string, detail: Record<string, unknown>): void {
    this.deps.log?.(event, detail);
  }
}

/** Does an account filter string name this account (pool id, profile id, identity or hash)? */
function accountMatches(ref: AccountRef, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  if (accountHash(ref) === needle) return true;
  if ('poolAccountId' in ref) return ref.poolAccountId.toLowerCase() === needle;
  return ref.profileId.toLowerCase() === needle || ref.identity === needle;
}

/**
 * §6: `accessEvidence.enabled` and `multiMachine.stateSync.actionEvidence.enabled` are dev-gated.
 * An explicit boolean wins; omitted resolves to on for a development agent and off on the fleet.
 */
export function resolveDevGatedEnabled(explicit: unknown, developmentAgent: boolean): boolean {
  return typeof explicit === 'boolean' ? explicit : developmentAgent === true;
}
