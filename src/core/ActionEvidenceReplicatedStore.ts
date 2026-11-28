/**
 * ActionEvidenceReplicatedStore — the `action-evidence` replicated kind (access-evidence slice 1).
 *
 * Spec: docs/specs/access-evidence-observe.md §2 ("Replication"). Built like the WS2 `*-record`
 * stores (ClassReviewReplicatedStore, SubscriptionAccountMetaReplicatedStore): a StoreFieldSchema
 * layered on the generic envelope, a KIND_REGISTRATION for the ReplicatedKindRegistry, the
 * build-record-data and tombstone builders the ReplicatedRecordEmitter calls, and the receive side.
 *
 * THE RECEIVE SIDE IS NOT THE WRITER'S VALIDATION. A replica entry:
 *  - must come from its origin: `entry.machine`, `data.origin`, `provenance.machineId` and the
 *    version's HLC node must all equal the authenticated sender (the `failure-callout-chunk`
 *    rule in JournalSyncApplier.validateEntry);
 *  - is re-checked for schema, field bounds, the credential-shape and high-entropy checks and
 *    the audience (`owner-private` only), through the same field validator the writer uses;
 *  - keeps the origin's `verification`, `observedAt`, `provenance` and `version` as sent, because
 *    the receiver cannot see the origin's operation log;
 *  - is stored with its free-text notes wrapped in `<replicated-untrusted-data>`, and is read
 *    back as `authority: remote-advisory`. It guides discovery; it never authorizes.
 *
 * Ships dark behind `multiMachine.stateSync.actionEvidence.enabled` (§6, dev-gated).
 *
 * WIRING (done in a separate step, not by this module):
 *  - src/core/CoherenceJournal.ts: add 'action-evidence' to the `JournalKind` union (line 47) and
 *    to `JOURNAL_KINDS` (line 65), plus its per-kind maps (DEFAULT_RETENTION near line 321 with
 *    ACTION_EVIDENCE_RECORD_BOUNDS.retention, `nextSeq` near line 634, and the other per-kind
 *    records the constructor seeds: the 0-counters near line 655, the dedupe sets near line 699,
 *    retention near line 773, rate buckets near line 831).
 *  - src/commands/server.ts: beside the other registrations (lines 6240-6448), register
 *    `ACTION_EVIDENCE_KIND_REGISTRATION` with `replicatedKindRegistry.register(...)`, build the
 *    store's emitter with `actionEvidenceEmitPort(replicatedRecordEmitter)` and its durable await
 *    with `(seq) => coherenceJournal.awaitDurableSeq('action-evidence', seq)`.
 *  - src/core/JournalSyncApplier.ts validateEntry (near line 588): optionally add the same
 *    first-hop inner-origin binding `kind === 'action-evidence' && entry.data?.origin !== sender`
 *    at the transport layer; `validateActionEvidenceReplicaEntry` below enforces it regardless.
 */

import type { HlcTimestamp } from './HybridLogicalClock.js';
import {
  validateReplicatedEnvelope,
  RESERVED_ENVELOPE_FIELDS,
  type ReplicatedOp,
  type StoreFieldSchema,
  type StoreValidateContext,
  type EnvelopeValidationCounters,
} from './ReplicatedRecordEnvelope.js';
import type { ReplicatedKindBounds } from './ReplicationBudget.js';
import type { EmitResult } from './ReplicatedRecordEmitter.js';
import type { ImpactTier } from './UnionReader.js';
import {
  ACTION_EVIDENCE_RECORD_FIELDS,
  defaultActionEvidenceCredentialCheck,
  validateActionEvidenceRecord,
  type ActionEvidenceCredentialCheck,
  type ActionEvidenceEmitPort,
  type ActionEvidenceRecord,
  type ActionEvidenceStore,
} from './ActionEvidenceStore.js';

export const ACTION_EVIDENCE_STORE_KEY = 'actionEvidence';
export const ACTION_EVIDENCE_KIND = 'action-evidence';
/** The §6 replication setting. */
export const ACTION_EVIDENCE_STATE_SYNC_PATH = 'multiMachine.stateSync.actionEvidence.enabled';
/** Evidence is advisory reference, never authority → LOW impact. */
export const ACTION_EVIDENCE_IMPACT_TIER: ImpactTier = 'low';
export const ACTION_EVIDENCE_RECORD_BOUNDS: ReplicatedKindBounds = {
  retention: { maxFileBytes: 8 * 1024 * 1024, rotateKeep: 8 },
  rateCap: { capacity: 50, refillPerSec: 5 },
};

export const UNTRUSTED_OPEN = '<replicated-untrusted-data>';
export const UNTRUSTED_CLOSE = '</replicated-untrusted-data>';
/** The free-text notes a replica copy carries wrapped as untrusted data. */
const NOTE_FIELDS = ['ownerAction', 'expiryReason', 'revocationReason'] as const;

/** Escape and wrap peer-authored text so it can never close its own wrapper. */
export function wrapUntrusted(text: string): string {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `${UNTRUSTED_OPEN}${escaped}${UNTRUSTED_CLOSE}`;
}

function withoutEnvelope(raw: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const reserved = new Set<string>(RESERVED_ENVELOPE_FIELDS);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) if (!reserved.has(k)) out[k] = v;
  return out;
}

/** The record's own fields, with absent optionals omitted (deterministic on-disk shape). */
function recordFields(record: ActionEvidenceRecord): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of ACTION_EVIDENCE_RECORD_FIELDS) {
    const v = (record as unknown as Record<string, unknown>)[field];
    if (v !== undefined) out[field] = v;
  }
  return out;
}

/**
 * Build the store schema. The credential check is injectable for tests; production uses the
 * default (the outbound guard's detector plus the high-entropy scan on notes).
 */
export function createActionEvidenceStoreSchema(
  credentialCheck: ActionEvidenceCredentialCheck = defaultActionEvidenceCredentialCheck,
): StoreFieldSchema {
  return {
    knownFields: ACTION_EVIDENCE_RECORD_FIELDS,
    validate(raw: Readonly<Record<string, unknown>>, ctx: StoreValidateContext): Record<string, unknown> | null {
      const v = validateActionEvidenceRecord(withoutEnvelope(raw), credentialCheck);
      if (!v.ok) return null;
      // Nested unknown fields (accountRef.x); top-level unknowns are counted by the envelope.
      for (const f of v.droppedFields) if (f.includes('.')) ctx.countDroppedField();
      const record = v.record;
      if (raw.recordKey !== record.id) return null;
      if ((raw.op === 'delete') !== record.deleted) return null;
      // Single-origin: the envelope origin wrote this version.
      if (typeof raw.origin !== 'string' || raw.origin !== record.provenance.machineId) return null;
      if (record.version.node !== raw.origin) return null;
      return recordFields(record);
    },
  };
}

export const actionEvidenceStoreSchema: StoreFieldSchema = createActionEvidenceStoreSchema();

export const ACTION_EVIDENCE_KIND_REGISTRATION = {
  kind: ACTION_EVIDENCE_KIND,
  store: ACTION_EVIDENCE_STORE_KEY,
  schema: actionEvidenceStoreSchema,
} as const;

export function actionEvidenceTierOf(_store: string): ImpactTier { return ACTION_EVIDENCE_IMPACT_TIER; }

export interface BuildActionEvidenceDataInput {
  record: ActionEvidenceRecord;
  hlc: HlcTimestamp;
  origin: string;
  observed?: HlcTimestamp;
}

function buildData(input: BuildActionEvidenceDataInput, op: ReplicatedOp): Record<string, unknown> {
  return {
    ...recordFields(input.record),
    recordKey: input.record.id,
    hlc: input.hlc,
    op,
    origin: input.origin,
    ...(input.observed ? { observed: input.observed } : {}),
  };
}

/** The envelope `data` for a live record (`put`). */
export function buildActionEvidenceRecordData(input: BuildActionEvidenceDataInput): Record<string, unknown> {
  if (input.record.deleted) throw new Error('buildActionEvidenceRecordData: a tombstone must use buildActionEvidenceTombstoneData');
  return buildData(input, 'put');
}

/** The envelope `data` for a tombstone (`delete`). */
export function buildActionEvidenceTombstoneData(input: BuildActionEvidenceDataInput): Record<string, unknown> {
  if (!input.record.deleted) throw new Error('buildActionEvidenceTombstoneData: the record is not a tombstone');
  return buildData(input, 'delete');
}

/** The minimal emitter seam (ReplicatedRecordEmitter satisfies it). */
export interface ActionEvidenceEmitterLike {
  emit(
    store: string,
    recordKey: string | null | undefined,
    build: (hlc: HlcTimestamp, origin: string, observed: HlcTimestamp | undefined) => Record<string, unknown> | null,
  ): EmitResult;
}

/** Adapt the generic emitter to the store's emit port (puts and tombstones). */
export function actionEvidenceEmitPort(emitter: ActionEvidenceEmitterLike): ActionEvidenceEmitPort {
  return {
    emit(record: ActionEvidenceRecord): EmitResult {
      return emitter.emit(ACTION_EVIDENCE_STORE_KEY, record.id, (hlc, origin, observed) => {
        const input: BuildActionEvidenceDataInput = { record, hlc, origin, ...(observed ? { observed } : {}) };
        return record.deleted ? buildActionEvidenceTombstoneData(input) : buildActionEvidenceRecordData(input);
      });
    },
  };
}

// ───────────────────────────────────────────────────────────────────────────
// Receive side
// ───────────────────────────────────────────────────────────────────────────

export type ReplicaRejectReason =
  | 'not-an-entry'
  | 'bad-seq'
  | 'wrong-kind'
  | 'forged'
  | `schema-rejected:${string}`;

export type ReplicaEntryValidation =
  | { ok: true; seq: number; record: ActionEvidenceRecord }
  | { ok: false; seq?: number; reason: ReplicaRejectReason };

/** Counters for the receive-side validator (fed into the same journal counters by the wiring). */
export type ReplicaValidationCounters = EnvelopeValidationCounters;

const NOOP_COUNTERS: ReplicaValidationCounters = {
  bumpSchemaReject: () => undefined,
  bumpDroppedField: () => undefined,
  bumpJailReject: () => undefined,
};

/**
 * Validate one pulled journal entry for the `action-evidence` kind against its authenticated
 * sender. Returns the record to store (free-text notes wrapped as untrusted data, origin fields
 * preserved) or a typed rejection.
 */
export function validateActionEvidenceReplicaEntry(
  senderMachineId: string,
  entry: unknown,
  opts: { counters?: ReplicaValidationCounters; credentialCheck?: ActionEvidenceCredentialCheck } = {},
): ReplicaEntryValidation {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return { ok: false, reason: 'not-an-entry' };
  const e = entry as { seq?: unknown; kind?: unknown; machine?: unknown; data?: unknown };
  const seq = e.seq;
  if (typeof seq !== 'number' || !Number.isInteger(seq) || seq <= 0) return { ok: false, reason: 'bad-seq' };
  if (e.kind !== ACTION_EVIDENCE_KIND) return { ok: false, seq, reason: 'wrong-kind' };
  // First-hop sender binding, then the inner origin (the failure-callout-chunk rule).
  if (typeof e.machine !== 'string' || e.machine !== senderMachineId) return { ok: false, seq, reason: 'forged' };
  if (!e.data || typeof e.data !== 'object' || Array.isArray(e.data)) return { ok: false, seq, reason: 'schema-rejected:not-an-object' };
  const data = e.data as Record<string, unknown>;
  if (data.origin !== senderMachineId) return { ok: false, seq, reason: 'forged' };
  const provenance = data.provenance as { machineId?: unknown } | undefined;
  if (!provenance || provenance.machineId !== senderMachineId) return { ok: false, seq, reason: 'forged' };

  const schema = opts.credentialCheck ? createActionEvidenceStoreSchema(opts.credentialCheck) : actionEvidenceStoreSchema;
  const result = validateReplicatedEnvelope(data, schema, opts.counters ?? NOOP_COUNTERS);
  if (!result.ok) return { ok: false, seq, reason: `schema-rejected:${result.reason}` };
  const v = validateActionEvidenceRecord(result.storeFields, opts.credentialCheck ?? defaultActionEvidenceCredentialCheck);
  if (!v.ok) return { ok: false, seq, reason: `schema-rejected:${v.code}` };
  const record: ActionEvidenceRecord = { ...v.record };
  for (const field of NOTE_FIELDS) {
    const value = record[field];
    if (typeof value === 'string') record[field] = wrapUntrusted(value);
  }
  return { ok: true, seq, record };
}

export interface ReplicaBatchResult {
  applied: number;
  duplicate: number;
  lostRace: number;
  staleVersion: number;
  rejected: number;
  /** Set when an entry could not be stored (store full); the batch stops there and is retried. */
  stoppedAtSeq?: number;
}

/**
 * Apply a sender's pulled `action-evidence` entries to the store, in stream order. Entries at
 * or below the stored position are skipped. A rejected entry is counted and the position moves
 * past it (it will never become valid). An entry the store cannot hold stops the batch without
 * advancing, so it is retried on the next pull.
 */
export async function applyActionEvidenceReplicaEntries(
  store: Pick<ActionEvidenceStore, 'applyReplica' | 'skipReplica' | 'streamPosition'>,
  senderMachineId: string,
  entries: ReadonlyArray<unknown>,
  opts: { counters?: ReplicaValidationCounters; credentialCheck?: ActionEvidenceCredentialCheck } = {},
): Promise<ReplicaBatchResult> {
  const out: ReplicaBatchResult = { applied: 0, duplicate: 0, lostRace: 0, staleVersion: 0, rejected: 0 };
  const ordered = [...entries]
    .map((entry) => ({ entry, seq: (entry as { seq?: unknown })?.seq }))
    .filter((x): x is { entry: unknown; seq: number } => typeof x.seq === 'number' && Number.isInteger(x.seq) && x.seq > 0)
    .sort((a, b) => a.seq - b.seq);
  out.rejected += entries.length - ordered.length;
  for (const { entry, seq } of ordered) {
    if (seq <= store.streamPosition(senderMachineId)) { out.duplicate++; continue; }
    const v = validateActionEvidenceReplicaEntry(senderMachineId, entry, opts);
    if (!v.ok) {
      out.rejected++;
      await store.skipReplica(senderMachineId, seq, v.reason);
      continue;
    }
    const r = await store.applyReplica(senderMachineId, v.seq, v.record);
    if (r.status === 'applied') out.applied++;
    else if (r.status === 'duplicate') out.duplicate++;
    else if (r.status === 'lost-race') out.lostRace++;
    else if (r.status === 'stale-version') out.staleVersion++;
    else { out.stoppedAtSeq = seq; break; }
  }
  return out;
}
