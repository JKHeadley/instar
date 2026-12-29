/**
 * CorrectionLedger — distilled, scrubbed correction/preference records (spec §3.4).
 *
 * The conversational twin of FailureLedger. Where that ledger stores dev-process
 * failures, this stores the LESSON distilled from a moment the user had to
 * correct the agent. Ordinary corrections retain scrubbed learnings and metadata;
 * failure callouts additionally retain bounded, scrubbed forensic evidence.
 *
 * Mirrors FailureLedger's discipline (spec §3.4):
 *  - dedupe-upsert keyed on `kind:normalizedLearningHash` so a recurring lesson
 *    collapses to ONE record (occurrenceCount increments) — message volume can
 *    never manufacture support.
 *  - `correction_occurrences` is a bounded forensic log (DEFAULT_MAX_OCCURRENCES_
 *    PER_KEY = 200, prune-in-transaction with the insert). The analyzer's
 *    distinct-day / distinct-session counts are computed from this bounded table.
 *  - `route_cluster_id` durably binds exact keys that were routed together so
 *    lifecycle verification can observe sibling recurrence without rewriting
 *    record identity.
 *  - indexes idx_corr_dedupe + idx_corr_detected (explicitly required).
 *  - toApiView() strips everything but scrubbed_summary + metadata — the
 *    /corrections API never serves raw `learning` text.
 *  - countRecords() health metric so distinct-key growth (an unstable-hash LLM)
 *    is observable.
 *  - fail-open: a write error logs + drops; it never throws back into the
 *    capture/distill seam (which must keep its fire-and-forget contract).
 *
 * dayBucket is UTC, CODE-derived (never LLM-set). deterministicWeight is the
 * Layer-0 total weight, CODE-set — it is the provenance field the analyzer's
 * gate keys on (spec §3.5). llm_confidence is LLM-set + advisory only.
 */
import Database from 'better-sqlite3';
import type { FailureReplicationEmitter, FailureReplicaReader, FailureReplica } from '../core/FailureCalloutReplicatedStore.js';
import { newFailureCase, advanceFailureCase, archiveFailureEpisode, type CorrectionSeverity, type FailureCase, type FailureEpisode } from './FailureCallout.js';
import { initFailureInvestigationAdmission, readFailureInvestigationAdmission, claimFailureInvestigationAdmission, resumeFailureInvestigationAdmission, failureInvestigationAdmissionSummary, FAILURE_INVESTIGATION_MAX_ATTEMPTS, type FailureInvestigationAdmission, type FailureInvestigationClaim, type FailureInvestigationStep } from './FailureInvestigationAdmission.js';
import { registerSqliteHandle } from '../core/SqliteRegistry.js';
import type { Database as BetterSqliteDatabase } from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NativeModuleHealer } from '../memory/NativeModuleHealer.js';

// ── Types ─────────────────────────────────────────────────────────────

/** The distilled kind. Validated against this allow-list — the LLM cannot widen it. */
export type CorrectionKind = 'infra-gap' | 'user-preference' | 'noise';

// Advisory only. This never changes the deterministic weight or recurrence gate.
export type CorrectionProvenance = 'denied-credit' | 'known-already' | 'false-history' | 'none' | 'unknown';

export function correctionProvenance(value: unknown): CorrectionProvenance {
  switch (value) {
    case 'denied-credit':
    case 'known-already':
    case 'false-history':
    case 'none':
      return value;
    default:
      return 'unknown';
  }
}

export type CorrectionStatus =
  | 'open'         // recorded, not yet crossed the recurrence gate
  | 'acted-on'     // routed (feedback proposal / recordPreference / attention) + verify window open
  | 'verified'     // no routed cluster member recurred AND application persisted
  | 'inconclusive' // recurred past maxReopens, or silence-only (never marked effective)
  | 'reopened';    // a routed cluster member recurred; re-watching (bounded by maxReopens)

export interface CorrectionRecord {
  investigationAdmission?: FailureInvestigationAdmission;
  severity?: CorrectionSeverity;
  failureCase?: FailureCase;
  id: string;
  dedupeKey: string;
  kind: CorrectionKind;
  provenance?: CorrectionProvenance;
  occurrenceCount: number;
  detectedAt: string;
  /** Post-scrubbed distilled lesson. INTERNAL-ONLY — never crosses HTTP. */
  learning: string;
  /** Post-scrubbed one-line summary. The ONLY text the API serves. */
  scrubbedSummary: string;
  /** UTC date bucket (YYYY-MM-DD), code-derived from detectedAt. */
  dayBucket: string;
  /** Layer-0 total weight at record time — the code-determined provenance. */
  deterministicWeight: number;
  /** LLM-assigned confidence [0,1] — ADVISORY, never alone admits a record. */
  llmConfidence: number;
  topicId: number | null;
  sessionId: string | null;
  /** Lifecycle */
  status: CorrectionStatus;
  routedVia?: string;          // 'feedback' | 'recordPreference' | 'attention'
  verifyWindowStart?: string;
  verifyWindowEnd?: string;
  /** Durable identity shared by every record routed as one analyzer cluster. */
  routeClusterId?: string;
  reopenCount: number;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** HTTP shape: internal learning/session stripped; forensic context is detail-only. */
export interface CorrectionRecordApiView {
  investigationAdmission?: FailureInvestigationAdmission;
  failureState?: FailureCase['state'];
  severity?: CorrectionSeverity;
  failureCase?: FailureCase;
  id: string;
  dedupeKey: string;
  kind: CorrectionKind;
  provenance?: CorrectionProvenance;
  occurrenceCount: number;
  detectedAt: string;
  scrubbedSummary: string;
  dayBucket: string;
  deterministicWeight: number;
  llmConfidence: number;
  topicId: number | null;
  status: CorrectionStatus;
  routedVia?: string;
  verifyWindowStart?: string;
  verifyWindowEnd?: string;
  reopenCount: number;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface RecordCorrectionInput {
  severity?: CorrectionSeverity;
  failureContext?: unknown;
  kind: CorrectionKind;
  provenance?: CorrectionProvenance;
  learning: string;
  scrubbedSummary: string;
  deterministicWeight: number;
  llmConfidence?: number;
  topicId?: number | null;
  /** Number of the correcting message in its conversation; null when unknown, never guessed. */
  messageId?: number | null;
  sessionId?: string | null;
  detectedAt?: string;
}

export interface ListCorrectionFilter {
  kind?: CorrectionKind;
  severity?: CorrectionSeverity;
  unresolvedFailures?: boolean;
  /** Admission-eligible failures only; applied before limit to avoid starvation. */
  investigableFailures?: boolean;
  status?: CorrectionStatus;
  sinceMs?: number;
  /** Upper-bound (exclusive): detected_at < beforeMs (keyset pagination). */
  beforeMs?: number;
  limit?: number;
}

/** Immutable full chronology; FailureCase.history is only a bounded display. */
export interface FailureEpisodeArchiveEntry {
  version: number;
  archivedAt: string;
  episode: FailureEpisode;
}

export type CorrectionUpdateResult =
  | { ok: true; record: CorrectionRecord }
  | { ok: false; conflict: true; current?: CorrectionRecord }
  | { ok: false; conflict: false; reason: string };

export type CorrectionClusterUpdateResult =
  | { ok: true; records: CorrectionRecord[] }
  | { ok: false; conflict: true; current: CorrectionRecord[] }
  | { ok: false; conflict: false; reason: string };

export interface CorrectionLedgerOptions {
  dbPath: string;
  machineId?: string;
  onError?: (where: string, err: unknown) => void;
  /** Cap on forensic occurrence rows per dedupeKey (default 200). */
  maxOccurrencesPerKey?: number;
}

/** Default forensic-log retention per dedupeKey (mirrors FailureLedger §5). */
export const DEFAULT_MAX_OCCURRENCES_PER_KEY = 200;

/**
 * Stop-words stripped before hashing so semantically-identical learnings phrased
 * differently collapse to ONE dedupeKey. Conservative + deterministic — the hash
 * stability is a unit-tested invariant.
 */
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'to', 'of', 'in', 'on', 'for', 'with', 'and', 'or', 'but', 'i', 'you',
  'me', 'my', 'your', 'it', 'this', 'that', 'please', 'just', 'always',
  'when', 'do', "don't", 'dont', "i'd", 'id', 'would', 'should', 'so',
  'at', 'by', 'as', 'from', 'into', 'about', 'prefer', 'rather',
]);

// ── Schema ────────────────────────────────────────────────────────────

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS correction_records (
     id                   TEXT PRIMARY KEY,
     dedupe_key           TEXT NOT NULL UNIQUE,
     kind                 TEXT NOT NULL,
     occurrence_count     INTEGER NOT NULL DEFAULT 1,
     detected_at          TEXT NOT NULL,
     learning             TEXT NOT NULL DEFAULT '',
     scrubbed_summary     TEXT NOT NULL DEFAULT '',
     day_bucket           TEXT NOT NULL,
     deterministic_weight INTEGER NOT NULL DEFAULT 0,
     llm_confidence       REAL NOT NULL DEFAULT 0,
     topic_id             INTEGER,
     session_id           TEXT,
     status               TEXT NOT NULL DEFAULT 'open',
     routed_via           TEXT,
     verify_window_start  TEXT,
     verify_window_end    TEXT,
     route_cluster_id     TEXT,
     reopen_count         INTEGER NOT NULL DEFAULT 0,
     created_at           TEXT NOT NULL,
     updated_at           TEXT NOT NULL,
     version              INTEGER NOT NULL DEFAULT 1
   )`,
  // Detected-at index for the analyzer's windowed scan + keyset pagination.
  `CREATE INDEX IF NOT EXISTS idx_corr_detected ON correction_records(detected_at)`,
  // Bounded forensic log — feeds COUNT(DISTINCT day_bucket / session_id) for the
  // analyzer's diversity prongs without growing an unbounded set on the record.
  `CREATE TABLE IF NOT EXISTS correction_occurrences (
     id            INTEGER PRIMARY KEY AUTOINCREMENT,
     dedupe_key    TEXT NOT NULL,
     day_bucket    TEXT NOT NULL,
     topic_id      INTEGER,
     message_id    INTEGER,
     session_id    TEXT,
     deterministic_weight INTEGER NOT NULL DEFAULT 0,
     detected_at   TEXT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_corr_dedupe ON correction_occurrences(dedupe_key)`,
  // Composite index backing the distinctCounts() COUNT(DISTINCT day_bucket)
  // query (spec §10 Slice-2 NEW-4). The analyzer's restart-proof distinct-day
  // prong runs `WHERE dedupe_key = ? AND deterministic_weight >= ?` then groups
  // by day_bucket; (dedupe_key, day_bucket) lets SQLite satisfy the distinct-day
  // count from the index without scanning the per-key occurrence rows.
  `CREATE INDEX IF NOT EXISTS idx_corr_dedupe_day ON correction_occurrences(dedupe_key, day_bucket)`,
  // Per-machine monotonic sequence for machine-scoped IDs.
  `CREATE TABLE IF NOT EXISTS correction_seq (
     machine_id TEXT PRIMARY KEY,
     next_seq   INTEGER NOT NULL DEFAULT 1
   )`,
  `CREATE TABLE IF NOT EXISTS correction_failure_episodes (
     correction_id TEXT NOT NULL,
     version INTEGER NOT NULL,
     archived_at TEXT NOT NULL,
     episode_json TEXT NOT NULL,
     PRIMARY KEY (correction_id, version)
   )`,
  `CREATE TABLE IF NOT EXISTS correction_not_lasting (
     messages TEXT PRIMARY KEY,
     at       TEXT NOT NULL
   )`,
];

// ── CorrectionLedger ──────────────────────────────────────────────────

export const FAILURE_NOTICE_LEAD = 'The criticism: ';

/**
 * A stalled-investigation notice closes once the repair of its case is proven, and does not age out before that.
 * Only the notice of the newest occurrence is held, and only if it names its criticism; every other one ages out.
 */
export function resolveFailureInvestigationNotice(item: { id: string; summary: string }, get: (id: string) => CorrectionRecord | null): 'cleared' | 'active' | 'unknown' {
  const [, caseId, occurrence] = /^failure-investigation:([^:]+):(\d+):/.exec(item.id) ?? [];
  const record = caseId ? get(caseId) : null;
  if (!record?.failureCase) return 'unknown';
  if (record.failureCase.state === 'verified') return 'cleared';
  return Number(occurrence) === record.occurrenceCount && item.summary.startsWith(FAILURE_NOTICE_LEAD) ? 'active' : 'unknown';
}

export class CorrectionLedger {
  private db: BetterSqliteDatabase;
  private failureReplication: FailureReplicationEmitter | null = null;
  private failureReplicas: FailureReplicaReader | null = null;
  setFailureReplicationEmitter(emitter: FailureReplicationEmitter | null): void { this.failureReplication = emitter; }
  setFailureReplicaReader(reader: FailureReplicaReader | null): void { this.failureReplicas = reader; }
  replicatedFailures(): FailureReplica[] { return this.failureReplicas?.all() ?? []; }
  replicatedFailureEpisodes(id: string, machineId: string) { return this.failureReplicas?.episodes(id, machineId) ?? []; }
  /** For the existing writer-agnostic reconciler: no limit/starvation and no replica re-emission. */
  ownFailureSnapshots(): CorrectionRecord[] {
    return (this.db.prepare('SELECT * FROM correction_records WHERE failure_case_json IS NOT NULL').all() as Record<string, unknown>[]).map(row => this.rowToRecord(row));
  }
  private emitFailure(record: CorrectionRecord | null): void {
    if (!record?.failureCase) return;
    try { this.failureReplication?.emitPut(record); } catch (error) { this.onError('failure-replication', error); }
  }
  private readonly machineId: string;
  private readonly onError: (where: string, err: unknown) => void;
  private readonly maxOccurrencesPerKey: number;

  constructor(opts: CorrectionLedgerOptions) {
    this.machineId = (opts.machineId || os.hostname() || 'local')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'local';
    this.maxOccurrencesPerKey =
      opts.maxOccurrencesPerKey && opts.maxOccurrencesPerKey > 0
        ? opts.maxOccurrencesPerKey
        : DEFAULT_MAX_OCCURRENCES_PER_KEY;
    this.onError =
      opts.onError ?? ((where, err) => console.error(`[CorrectionLedger] ${where}:`, err));

    if (opts.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(opts.dbPath), { recursive: true });
    }
    this.db = NativeModuleHealer.openWithHealSync(
      'CorrectionLedger',
      () => new Database(opts.dbPath),
    );
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    for (const ddl of SCHEMA) this.db.exec(ddl);
    // Existing ledgers predate session-diversity and therefore have no
    // occurrence-level session_id. Add it in place without re-identifying any
    // correction record or changing dedupeKey. Historical NULLs deliberately
    // fall back to correction_records.session_id in distinctCounts(); where
    // even that provenance is absent, the row does not manufacture diversity.
    const occurrenceColumns = this.db
      .prepare(`PRAGMA table_info(correction_occurrences)`)
      .all() as Array<{ name: string }>;
    if (!occurrenceColumns.some(column => column.name === 'provenance')) {
      this.db.exec(`ALTER TABLE correction_occurrences ADD COLUMN provenance TEXT`);
    }
    if (!occurrenceColumns.some((column) => column.name === 'session_id')) {
      this.db.exec(`ALTER TABLE correction_occurrences ADD COLUMN session_id TEXT`);
    }
    if (!occurrenceColumns.some((column) => column.name === 'message_id')) {
      this.db.exec(`ALTER TABLE correction_occurrences ADD COLUMN message_id INTEGER`);
    }
    const recordColumns = this.db
      .prepare(`PRAGMA table_info(correction_records)`)
      .all() as Array<{ name: string }>;
    if (!recordColumns.some(column => column.name === 'provenance')) {
      this.db.exec(`ALTER TABLE correction_records ADD COLUMN provenance TEXT`);
    }
    if (!recordColumns.some((column) => column.name === 'route_cluster_id')) {
      this.db.exec(`ALTER TABLE correction_records ADD COLUMN route_cluster_id TEXT`);
    }
    if (!recordColumns.some(column => column.name === 'failure_case_json')) {
      this.db.exec(`ALTER TABLE correction_records ADD COLUMN failure_case_json TEXT`);
    }
    initFailureInvestigationAdmission(this.db);
    this.db.exec(
      `CREATE INDEX IF NOT EXISTS idx_corr_dedupe_session
         ON correction_occurrences(dedupe_key, session_id)`,
    );
    this.db.exec(
      `CREATE INDEX IF NOT EXISTS idx_corr_route_cluster
         ON correction_records(route_cluster_id)`,
    );
    // Close-on-exit registry (SqliteRegistry.ts) — closed once at shutdown.
    registerSqliteHandle(() => {
      try {
        this.db?.close();
      } catch {
        // @silent-fallback-ok: shutdown cleanup is idempotent; an already-closed
        // SQLite handle needs no recovery and must not mask the original exit.
      }
    });
  }

  /**
   * Canonical normalization of a distilled learning before hashing: lowercase,
   * strip punctuation, collapse whitespace, drop stop-words, sort the remaining
   * tokens. Two semantically-identical learnings phrased differently collapse to
   * the SAME hash. Stability is a unit-tested invariant (spec §3.4).
   */
  static normalizeLearning(learning: string): string {
    const tokens = String(learning)
      .toLowerCase()
      .replace(/[^a-z0-9\s']/g, ' ')
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0 && !STOP_WORDS.has(t));
    return tokens.sort().join(' ');
  }

  /** SHA-256 over the canonical normalized form. */
  static normalizedLearningHash(learning: string): string {
    return crypto.createHash('sha256').update(CorrectionLedger.normalizeLearning(learning)).digest('hex');
  }

  /** Deterministic dedupe key: `kind:normalizedLearningHash` (spec §3.4). */
  static dedupeKey(kind: CorrectionKind, learning: string): string {
    return `${kind}:${CorrectionLedger.normalizedLearningHash(learning)}`;
  }

  /** UTC day bucket (YYYY-MM-DD), code-derived from an ISO timestamp. */
  static dayBucketOf(isoOrMs: string | number): string {
    const d = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(isoOrMs);
    return d.toISOString().slice(0, 10);
  }

  private nextId(): string {
    const row = this.db
      .prepare(`SELECT next_seq FROM correction_seq WHERE machine_id = ?`)
      .get(this.machineId) as { next_seq: number } | undefined;
    const seq = row?.next_seq ?? 1;
    this.db
      .prepare(
        `INSERT INTO correction_seq (machine_id, next_seq) VALUES (?, ?)
         ON CONFLICT(machine_id) DO UPDATE SET next_seq = ?`,
      )
      .run(this.machineId, seq + 1, seq + 1);
    return `CORR-${this.machineId}-${String(seq).padStart(3, '0')}`;
  }

  /**
   * Record (or upsert) a distilled correction. A repeat on the same dedupeKey
   * increments occurrenceCount + logs a distinct occurrence (feeds the
   * distinct-day / distinct-session gates) rather than duplicating. Fail-open:
   * returns null on any storage error.
   */
  record(input: RecordCorrectionInput): CorrectionRecord | null {
    try {
      const provenance = correctionProvenance(input.provenance);
      const dedupeKey = CorrectionLedger.dedupeKey(input.kind, input.learning);
      const now = new Date().toISOString();
      const detectedAt = input.detectedAt ?? now;
      const dayBucket = CorrectionLedger.dayBucketOf(detectedAt);
      const llmConfidence = clamp01(input.llmConfidence);

      const txn = this.db.transaction(() => {
        // Always log the occurrence (feeds COUNT(DISTINCT) diversity prongs).
        this.db
          .prepare(
            `INSERT INTO correction_occurrences
               (dedupe_key, day_bucket, topic_id, message_id, session_id, deterministic_weight, detected_at, provenance)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            dedupeKey,
            dayBucket,
            input.topicId ?? null,
            Number.isSafeInteger(input.messageId) ? input.messageId : null,
            input.sessionId ?? null,
            input.deterministicWeight,
            detectedAt,
            provenance,
          );

        // Bounded forensic log — prune occurrence rows for this key beyond the
        // most-recent N. Safe: the analyzer's distinct counts are also bounded
        // by N, so pruning cannot change a decision (worst case it UNDERcounts,
        // the safe direction — biases toward NOT firing).
        this.db
          .prepare(
            `DELETE FROM correction_occurrences
              WHERE dedupe_key = @dedupeKey
                AND id NOT IN (
                  SELECT id FROM correction_occurrences
                   WHERE dedupe_key = @dedupeKey
                   ORDER BY id DESC LIMIT @keep)`,
          )
          .run({ dedupeKey, keep: this.maxOccurrencesPerKey });

        const id = this.nextId();
        const row = this.db
          .prepare(
            `INSERT INTO correction_records
               (id, dedupe_key, kind, occurrence_count, detected_at, learning, scrubbed_summary, provenance,
                day_bucket, deterministic_weight, llm_confidence, topic_id, session_id,
                status, reopen_count, created_at, updated_at, version)
             VALUES
               (@id, @dedupeKey, @kind, 1, @detectedAt, @learning, @scrubbedSummary, @provenance,
                @dayBucket, @deterministicWeight, @llmConfidence, @topicId, @sessionId,
                'open', 0, @createdAt, @updatedAt, 1)
             ON CONFLICT(dedupe_key) DO UPDATE SET
               occurrence_count = occurrence_count + 1,
               detected_at = excluded.detected_at,
               provenance = excluded.provenance,
               day_bucket = excluded.day_bucket,
               -- keep the strongest deterministic weight seen for this key
               deterministic_weight = MAX(deterministic_weight, excluded.deterministic_weight),
               -- advisory: take the max confidence seen
               llm_confidence = MAX(llm_confidence, excluded.llm_confidence),
               updated_at = excluded.updated_at,
               version = version + 1
             RETURNING id`,
          )
          .get({
            id,
            dedupeKey,
            kind: input.kind,
            provenance,
            detectedAt,
            learning: input.learning,
            scrubbedSummary: input.scrubbedSummary,
            dayBucket,
            deterministicWeight: input.deterministicWeight,
            llmConfidence,
            topicId: input.topicId ?? null,
            sessionId: input.sessionId ?? null,
            createdAt: now,
            updatedAt: now,
          }) as { id: string };
        return row.id;
      });

      // Include context and lifecycle in the same transaction as the occurrence.
      const recordTxn = this.db.transaction(() => {
        const id = txn();
        const existing = this.get(id)!;
        if (input.severity === 'failure-callout' || existing.failureCase) {
          const failure = existing.failureCase ?? newFailureCase(input.failureContext);
          if (existing.occurrenceCount > 1) {
            failure.history = archiveFailureEpisode(failure);
            failure.state = 'reopened';
            delete failure.verification;
            if (input.failureContext) failure.context = newFailureCase(input.failureContext).context;
          }
          failure.updatedAt = now;
          this.db.prepare('UPDATE correction_records SET failure_case_json=? WHERE id=?').run(JSON.stringify(failure), id);
          this.appendFailureEpisode(id, existing.version, failure);
        }
        return id;
      });
      const saved = this.get(recordTxn());
      this.emitFailure(saved);
      return saved;
    } catch (err) {
      this.onError('record', err);
      return null;
    }
  }

  /** Where each kept occurrence of a correction was said, newest first. Numbers only; the words stay in the message store. */
  messagesOf(dedupeKey: string): Array<{ topicId: number; messageId: number; detectedAt: string }> {
    try {
      return this.db.prepare(
        `SELECT topic_id AS topicId, message_id AS messageId, detected_at AS detectedAt FROM correction_occurrences
          WHERE dedupe_key = ? AND topic_id IS NOT NULL AND message_id IS NOT NULL ORDER BY id DESC`,
      ).all(dedupeKey) as Array<{ topicId: number; messageId: number; detectedAt: string }>;
    } catch (err) {
      this.onError('messagesOf', err);
      return []; // @silent-fallback-ok: reported above; the record is then shown without the words
    }
  }

  /** Was a wish that rests on exactly these messages already judged not lasting? A new message asks again. */
  judgedNotLasting(messages: string): boolean {
    return this.db.prepare('SELECT 1 FROM correction_not_lasting WHERE messages = ?').get(messages) !== undefined;
  }

  noteNotLasting(messages: string): void {
    this.db.prepare('INSERT OR IGNORE INTO correction_not_lasting (messages, at) VALUES (?, ?)').run(messages, new Date().toISOString());
  }

  updateFailureCase(id: string, input: unknown, ifMatch: number): CorrectionUpdateResult {
    const current = this.get(id);
    if (!current) return { ok: false, conflict: false, reason: 'not-found' };
    if (current.version !== ifMatch) return { ok: false, conflict: true, current };
    const failure = advanceFailureCase(current.failureCase ?? newFailureCase({}), input);
    const saved = this.db.transaction((): CorrectionUpdateResult => {
      // While a case is exclusively reserved, require opening it before
      // writing a diagnosis. Evidence reads and context updates remain free.
      if (input && typeof input === 'object' && ('investigation' in input || 'verification' in input)
          && this.db.prepare(`SELECT 1 FROM correction_failure_investigation_admission a
            WHERE a.correction_id=? AND a.occurrence_count=? AND a.claim_token LIKE 'reserved:%'
            AND (SELECT expires_at FROM correction_failure_launch l WHERE l.correction_id=a.correction_id
              AND l.occurrence_count=a.occurrence_count ORDER BY version DESC LIMIT 1)>?`)
            .get(id, current.occurrenceCount, Date.now())) {
        return { ok: false, conflict: true, current };
      }
      const result = this.db.prepare(`UPDATE correction_records SET failure_case_json=?, updated_at=?, version=version+1 WHERE id=? AND version=?`)
        .run(JSON.stringify(failure), failure.updatedAt, id, ifMatch);
      if (!result.changes) return { ok: false, conflict: true, current: this.get(id) ?? undefined };
      this.appendFailureEpisode(id, ifMatch + 1, failure);
      return { ok: true, record: this.get(id)! };
    })();
    if (saved.ok) this.emitFailure(saved.record);
    return saved;
  }

  getFailureInvestigationAdmission(id: string): FailureInvestigationAdmission | undefined {
    return readFailureInvestigationAdmission(this.db, id);
  }

  /** Check a pending launch receipt without exposing or rotating its token. */
  validateFailureInvestigationClaim(id: string, token: unknown): boolean {
    if (typeof token !== 'string' || !token || token.length > 128) return false;
    return !!this.db.prepare(`SELECT 1 FROM correction_failure_investigation_admission admission
      JOIN correction_records record ON record.id=admission.correction_id AND record.occurrence_count=admission.occurrence_count
      WHERE record.id=? AND ((admission.claim_token=? AND admission.claim_token NOT LIKE 'reserved:%')
        OR (admission.claim_token=? AND (SELECT expires_at FROM correction_failure_launch launch
          WHERE launch.correction_id=record.id AND launch.occurrence_count=record.occurrence_count
          ORDER BY version DESC LIMIT 1)>?)) AND record.failure_case_json IS NOT NULL
      AND json_extract(record.failure_case_json, '$.state')!='verified'`).get(id, token, 'reserved:' + token, Date.now());
  }

  claimFailureInvestigation(id: string, now = Date.now(), step: FailureInvestigationStep = 'immediate'): FailureInvestigationClaim {
    const result = this.db.transaction(() => {
      const claimed = claimFailureInvestigationAdmission(this.db, id, now, step);
      if (claimed.admitted) {
        const record = this.get(id)!;
        this.appendFailureEpisode(id, record.version, record.failureCase!);
      }
      return claimed;
    })();
    if (result.admitted) this.emitFailure(this.get(id));
    return result;
  }

  resumeFailureInvestigation(id: string, evidenceRef: string): FailureInvestigationAdmission {
    const resumed = this.db.transaction(() => {
      const admission = resumeFailureInvestigationAdmission(this.db, id, evidenceRef);
      const record = this.get(id)!;
      this.appendFailureEpisode(id, record.version, record.failureCase!);
      return admission;
    })();
    this.emitFailure(this.get(id));
    return resumed;
  }

  private appendFailureEpisode(id: string, version: number, failure: FailureCase): void {
    const { history: _displayOnly, ...episode } = failure;
    void _displayOnly;
    this.db.prepare(`INSERT OR IGNORE INTO correction_failure_episodes (correction_id, version, archived_at, episode_json) VALUES (?, ?, ?, ?)`)
      .run(id, version, failure.updatedAt, JSON.stringify(episode));
  }

  /** Latest first, exclusive version cursor. Earlier evidence is never pruned. */
  listFailureEpisodes(id: string, beforeVersion?: number, limit = 100): FailureEpisodeArchiveEntry[] {
    const boundedLimit = Number.isSafeInteger(limit) ? Math.max(1, Math.min(limit, 1000)) : 100;
    const rows = this.db.prepare(`SELECT version, archived_at, episode_json FROM correction_failure_episodes
      WHERE correction_id = ?${beforeVersion === undefined ? '' : ' AND version < ?'} ORDER BY version DESC LIMIT ?`)
      .all(...(beforeVersion === undefined ? [id, boundedLimit] : [id, beforeVersion, boundedLimit])) as Array<{ version: number; archived_at: string; episode_json: string }>;
    return rows.map(row => ({ version: row.version, archivedAt: row.archived_at, episode: JSON.parse(row.episode_json) as FailureEpisode }));
  }

  get(id: string): CorrectionRecord | null {
    const row = this.db.prepare(`SELECT * FROM correction_records WHERE id = ?`).get(id);
    return row ? this.rowToRecord(row as Record<string, unknown>) : null;
  }

  getByDedupeKey(dedupeKey: string): CorrectionRecord | null {
    const row = this.db.prepare(`SELECT * FROM correction_records WHERE dedupe_key = ?`).get(dedupeKey);
    return row ? this.rowToRecord(row as Record<string, unknown>) : null;
  }

  list(filter: ListCorrectionFilter = {}): CorrectionRecord[] {
    const where: string[] = [];
    const params: Record<string, unknown> = {};
    if (filter.kind) { where.push('kind = @kind'); params.kind = filter.kind; }
    if (filter.severity) where.push(filter.severity === 'failure-callout' ? 'failure_case_json IS NOT NULL' : 'failure_case_json IS NULL');
    if (filter.unresolvedFailures) where.push("failure_case_json IS NOT NULL AND json_extract(failure_case_json, '$.state') != 'verified'");
    if (filter.investigableFailures) {
      where.push("failure_case_json IS NOT NULL AND json_extract(failure_case_json, '$.state') != 'verified'");
      where.push(`NOT EXISTS (SELECT 1 FROM correction_failure_investigation_admission admission
        WHERE admission.correction_id=correction_records.id AND admission.occurrence_count=correction_records.occurrence_count
        AND (admission.attempts>=@maxInvestigationAttempts OR admission.next_attempt_at>@admissionNow))`);
      params.admissionNow = Date.now();
      params.maxInvestigationAttempts = FAILURE_INVESTIGATION_MAX_ATTEMPTS;
    }
    if (filter.status) { where.push('status = @status'); params.status = filter.status; }
    if (filter.sinceMs) { where.push('detected_at >= @since'); params.since = new Date(filter.sinceMs).toISOString(); }
    if (filter.beforeMs) { where.push('detected_at < @before'); params.before = new Date(filter.beforeMs).toISOString(); }
    const limit = filter.limit && filter.limit > 0 ? Math.min(filter.limit, 1000) : 100;
    const sql =
      `SELECT * FROM correction_records` +
      (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
      ` ORDER BY ${filter.unresolvedFailures || filter.investigableFailures ? 'updated_at ASC' : 'detected_at DESC'} LIMIT ${limit}`;
    return (this.db.prepare(sql).all(params) as Record<string, unknown>[]).map((r) => this.rowToRecord(r));
  }

  /**
   * Mutate a record's lifecycle. `ifMatch` is mandatory (OCC) — a stale version
   * loses with {ok:false, conflict:true}.
   */
  update(
    id: string,
    patch: Partial<Pick<CorrectionRecord, 'status' | 'routedVia' | 'verifyWindowStart' | 'verifyWindowEnd' | 'routeClusterId' | 'reopenCount'>>,
    ifMatch: number,
  ): CorrectionUpdateResult {
    try {
      const current = this.get(id);
      if (!current) return { ok: false, conflict: false, reason: 'not-found' };
      if (current.version !== ifMatch) return { ok: false, conflict: true, current };
      const map: Record<string, string> = {
        status: 'status', routedVia: 'routed_via', verifyWindowStart: 'verify_window_start',
        verifyWindowEnd: 'verify_window_end', routeClusterId: 'route_cluster_id',
        reopenCount: 'reopen_count',
      };
      const cols: string[] = [];
      const params: Record<string, unknown> = { id, ifMatch };
      for (const [k, v] of Object.entries(patch)) {
        const col = map[k]; if (!col) continue;
        cols.push(`${col} = @${k}`);
        params[k] = v ?? null;
      }
      if (cols.length === 0) return { ok: true, record: current };
      const now = new Date().toISOString();
      const res = this.db
        .prepare(`UPDATE correction_records SET ${cols.join(', ')}, updated_at = @now, version = version + 1 WHERE id = @id AND version = @ifMatch`)
        .run({ ...params, now });
      if (res.changes === 0) return { ok: false, conflict: true, current: this.get(id) ?? undefined };
      return { ok: true, record: this.get(id)! };
    } catch (err) {
      this.onError('update', err);
      return { ok: false, conflict: false, reason: 'storage-error' };
    }
  }

  /**
   * Atomically transition every member of one analyzer-time cluster.
   *
   * All expected versions are checked before any row changes. A stale member
   * therefore prevents the whole transition, which lets the driver durably
   * retire the cluster before invoking an external side effect without leaving
   * half the paraphrases open to route again.
   */
  updateCluster(
    members: readonly { id: string; version: number }[],
    patch: Partial<Pick<CorrectionRecord, 'status' | 'routedVia' | 'verifyWindowStart' | 'verifyWindowEnd' | 'routeClusterId' | 'reopenCount'>>,
  ): CorrectionClusterUpdateResult {
    const unique = [...new Map(members.map((member) => [member.id, member])).values()];
    if (unique.length === 0) return { ok: false, conflict: false, reason: 'empty-cluster' };
    try {
      const txn = this.db.transaction((): CorrectionClusterUpdateResult => {
        const current = unique
          .map((member) => this.get(member.id))
          .filter((record): record is CorrectionRecord => record !== null);
        if (
          current.length !== unique.length
          || unique.some((member) => current.find((record) => record.id === member.id)?.version !== member.version)
        ) {
          return { ok: false, conflict: true, current };
        }

        const updated: CorrectionRecord[] = [];
        for (const member of unique) {
          const result = this.update(member.id, patch, member.version);
          if (!result.ok) {
            // This is unreachable on one synchronous SQLite connection after
            // the preflight, but throwing preserves all-or-none semantics if
            // the implementation changes.
            throw new Error(`cluster transition lost OCC for ${member.id}`);
          }
          updated.push(result.record);
        }
        return { ok: true, records: updated };
      });
      return txn();
    } catch (err) {
      // @silent-fallback-ok: onError is the ledger's injected degradation
      // reporter; the typed storage-error result keeps the cluster fail-closed.
      this.onError('updateCluster', err);
      return { ok: false, conflict: false, reason: 'storage-error' };
    }
  }

  /**
   * Distinct calendar days + sessions for one key or an analyzer-time cluster.
   * Computed from the bounded occurrences table. The days prong remains
   * restart-proof; the orthogonal preference prong counts genuine context-reset
   * session ids instead of assuming the operator works across multiple topics.
   *
   * Historical occurrence rows created before session_id was added use the
   * owning record's session_id as a conservative fallback. If neither is known,
   * SQLite COUNT(DISTINCT ...) ignores NULL, biasing toward non-promotion.
   * `qualifying` only counts occurrences whose deterministic_weight ≥ threshold
   * (the code-determined provenance filter — an LLM-only-confident occurrence
   * never alone admits a record to the gate).
   */
  distinctCounts(dedupeKeyOrKeys: string | readonly string[], weightThreshold = 0): {
    distinctDays: number;
    distinctTopics: number;
    distinctSessions: number;
    qualifyingOccurrences: number;
  } {
    const dedupeKeys = typeof dedupeKeyOrKeys === 'string'
      ? [dedupeKeyOrKeys]
      : [...new Set(dedupeKeyOrKeys)];
    if (dedupeKeys.length === 0) {
      return {
        distinctDays: 0,
        distinctTopics: 0,
        distinctSessions: 0,
        qualifyingOccurrences: 0,
      };
    }
    const keyPlaceholders = dedupeKeys.map(() => '?').join(', ');
    const row = this.db
      .prepare(
        `SELECT COUNT(DISTINCT o.day_bucket) AS days,
                COUNT(DISTINCT o.topic_id) AS topics,
                COUNT(DISTINCT COALESCE(o.session_id, r.session_id)) AS sessions,
                COUNT(*) AS occ
           FROM correction_occurrences o
           LEFT JOIN correction_records r ON r.dedupe_key = o.dedupe_key
          WHERE o.dedupe_key IN (${keyPlaceholders})
            AND o.deterministic_weight >= ?`,
      )
      .get(...dedupeKeys, weightThreshold) as {
        days: number;
        topics: number;
        sessions: number;
        occ: number;
      } | undefined;
    return {
      distinctDays: row?.days ?? 0,
      distinctTopics: row?.topics ?? 0,
      distinctSessions: row?.sessions ?? 0,
      qualifyingOccurrences: row?.occ ?? 0,
    };
  }

  /** Total deduped record count — health metric for distinct-key growth (spec §3.4). */
  countRecords(): number {
    const row = this.db.prepare(`SELECT COUNT(*) c FROM correction_records`).get() as { c: number } | undefined;
    return row?.c ?? 0;
  }

  /** Raw forensic-log row count (observability + retention-cap test hook). */
  countOccurrences(dedupeKey?: string): number {
    const row = dedupeKey
      ? this.db.prepare(`SELECT COUNT(*) c FROM correction_occurrences WHERE dedupe_key = ?`).get(dedupeKey)
      : this.db.prepare(`SELECT COUNT(*) c FROM correction_occurrences`).get();
    return ((row as { c: number } | undefined)?.c) ?? 0;
  }

  /**
   * Names of the indexes present on the occurrences table — observability + a
   * test hook pinning that the distinct-days composite index (spec §10 Slice-2
   * NEW-4) is actually created. Read-only.
   */
  listOccurrenceIndexes(): string[] {
    const rows = this.db
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'correction_occurrences'`)
      .all() as { name: string }[];
    return rows.map((r) => r.name).filter((n) => !n.startsWith('sqlite_'));
  }

  /** Strip `learning` (raw distilled text) — the ONLY shape allowed over HTTP (spec §3.4). */
  static toApiView(record: CorrectionRecord, includeFailureContext = true): CorrectionRecordApiView {
    const {
      learning: _internalLearning,
      sessionId: _internalSession,
      routeClusterId: _internalRouteCluster,
      ...rest
    } = record;
    void _internalLearning; void _internalSession; void _internalRouteCluster;
    if (!includeFailureContext) {
      const { failureCase, investigationAdmission, ...summary } = rest;
      const admission = failureInvestigationAdmissionSummary(investigationAdmission);
      return { ...summary, ...(failureCase ? { failureState: failureCase.state } : {}),
        ...(admission ? { investigationAdmission: admission } : {}) };
    }
    return { ...rest };
  }

  close(): void {
    try { this.db.close(); } catch { /* ignore */ }
  }

  private rowToRecord(r: Record<string, unknown>): CorrectionRecord {
    return {
      ...(r.failure_case_json ? { investigationAdmission: this.getFailureInvestigationAdmission(r.id as string) } : {}),
      severity: r.failure_case_json ? 'failure-callout' : 'correction',
      ...(r.failure_case_json ? { failureCase: JSON.parse(String(r.failure_case_json)) as FailureCase } : {}),
      id: r.id as string,
      dedupeKey: r.dedupe_key as string,
      kind: r.kind as CorrectionKind,
      provenance: correctionProvenance(r.provenance),
      occurrenceCount: r.occurrence_count as number,
      detectedAt: r.detected_at as string,
      learning: (r.learning as string) ?? '',
      scrubbedSummary: (r.scrubbed_summary as string) ?? '',
      dayBucket: r.day_bucket as string,
      deterministicWeight: r.deterministic_weight as number,
      llmConfidence: r.llm_confidence as number,
      topicId: (r.topic_id as number) ?? null,
      sessionId: (r.session_id as string) ?? null,
      status: r.status as CorrectionStatus,
      routedVia: (r.routed_via as string) ?? undefined,
      verifyWindowStart: (r.verify_window_start as string) ?? undefined,
      verifyWindowEnd: (r.verify_window_end as string) ?? undefined,
      routeClusterId: (r.route_cluster_id as string) ?? undefined,
      reopenCount: r.reopen_count as number,
      createdAt: r.created_at as string,
      updatedAt: r.updated_at as string,
      version: r.version as number,
    };
  }
}

function clamp01(v: number | undefined): number {
  if (typeof v !== 'number' || Number.isNaN(v)) return 0;
  if (v < 0) return 0;
  if (v > 1) return 1;
  return v;
}
