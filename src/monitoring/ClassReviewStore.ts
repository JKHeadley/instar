/**
 * Durable outcome ledger for correction class reviews.
 *
 * A row is keyed by the correction's machine-independent dedupeKey. It is
 * deliberately separate from CorrectionLedger.status: recurrence distillation
 * and class review are independent consumers of the same correction.
 */
import Database from 'better-sqlite3';
import type { Database as BetterSqliteDatabase } from 'better-sqlite3';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { registerSqliteHandle } from '../core/SqliteRegistry.js';
import { NativeModuleHealer } from '../memory/NativeModuleHealer.js';
import { scrubSecrets } from './scrubSecrets.js';
import { featureEvidence } from './FeatureEvidenceLog.js';

export type CorrectionOrigin = 'operator-attributed' | 'agent-self';
export type ClassReviewFillState = 'pending' | 'filled' | 'dead-lettered';
export type StandardVerdict = 'covered' | 'needs-upgrade' | 'new-standard-needed' | 'not-applicable';
export type ProcessVerdict = 'covered' | 'process-gap' | 'not-applicable';
export type ReviewConfidence = 'low' | 'medium' | 'high';
export type OutcomeLifecycle = 'proposed' | 'ratified' | 'shipped' | 'rejected' | 'deferred' | 'expired-unreviewed' | 'no-action';
export type ReviewLifecycle = 'open' | 'parked' | 'resolved' | 'superseded' | 'reopened';
export type LifecycleAuthority = 'local-authoritative' | 'remote-advisory';

export interface ClassReviewObservation {
  correctionId: string;
  correctionOrigin: CorrectionOrigin;
  machineId: string;
  recordedAt: string;
}

export interface StandardReviewResult {
  verdict: StandardVerdict;
  standardRef?: string;
  proposedDelta?: string;
  isPolicyRelaxation: boolean;
}

export interface ProcessReviewResult {
  verdict: ProcessVerdict;
  proposedDelta?: string;
}

/** What a named reader decided. The name is the caller's own statement: every session shares one access token. */
export interface ReaderDecision {
  reader: string;
  selfReported: true;
  standard: StandardVerdict;
  process: ProcessVerdict;
  reason: string;
  /** The change would relax a rule: marked and passed on, never decided here. */
  relaxation: boolean;
  at: string;
}

export interface ClassReviewRecord {
  dedupeKey: string;
  semanticClassId: string;
  observations: ClassReviewObservation[];
  effectiveOrigin: CorrectionOrigin;
  fillState: ClassReviewFillState;
  standardReview?: StandardReviewResult;
  processReview?: ProcessReviewResult;
  rationale?: string;
  confidence?: ReviewConfidence;
  standardOutcome: OutcomeLifecycle;
  processOutcome: OutcomeLifecycle;
  reviewLifecycle: ReviewLifecycle;
  lifecycleAuthority: LifecycleAuthority;
  authorityMachineId: string;
  recurrenceCount: number;
  deferredTrackingId?: string;
  supersededBy?: string;
  supersessionAudit?: { actor: string; reason: string; at: string };
  initiativeId?: string;
  actionId?: string;
  attemptCount: number;
  nextAttemptAt?: string;
  deadLetteredAt?: string;
  readerDecision?: ReaderDecision;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface ClassReviewStoreOptions {
  dbPath: string;
  machineId: string;
}
export interface ClassReviewReplicationEmitter { emitPut(record: ClassReviewRecord): void; }
export interface ClassReviewRemoteReader {
  get(dedupeKey: string): ClassReviewRecord[];
  keys(): string[];
  /** Every key's records from one scan; a list reads this rather than scanning once per key. */
  all?(): Map<string, ClassReviewRecord[]>;
}

export interface CollapseCandidate {
  semanticClassId: string;
  standardRef?: string;
  descriptor: string;
  score: number;
  createdAt: string;
}
export interface ClassReviewHealth {
  total: number; open: number; parked: number; reopened: number; resolved: number; superseded: number;
  expiredUnreviewed: number; deferred: number; deadLettered: number;
  duplicateFragmentationGroups: number; duplicateFragmentationRecords: number;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS class_reviews (
  dedupe_key TEXT PRIMARY KEY,
  semantic_class_id TEXT NOT NULL,
  observations_json TEXT NOT NULL,
  effective_origin TEXT NOT NULL,
  fill_state TEXT NOT NULL,
  standard_review_json TEXT,
  process_review_json TEXT,
  rationale TEXT,
  confidence TEXT,
  standard_outcome TEXT NOT NULL,
  process_outcome TEXT NOT NULL,
  review_lifecycle TEXT NOT NULL,
  authority_machine_id TEXT NOT NULL DEFAULT '',
  recurrence_count INTEGER NOT NULL DEFAULT 0,
  deferred_tracking_id TEXT,
  superseded_by TEXT,
  supersession_audit_json TEXT,
  initiative_id TEXT,
  action_id TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT,
  dead_lettered_at TEXT,
  awaiting_reader INTEGER NOT NULL DEFAULT 0,
  handed_over_at TEXT,
  reader_decision_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_class_reviews_lifecycle ON class_reviews(review_lifecycle, updated_at);
CREATE INDEX IF NOT EXISTS idx_class_reviews_semantic ON class_reviews(semantic_class_id);
`;

const TRUE_TERMINALS = new Set<OutcomeLifecycle>(['ratified', 'shipped', 'rejected', 'no-action']);
/** The ladder id the review's evidence is filed under (src/data/feature-ladders.json). */
export const CLASS_REVIEW_FEATURE_ID = 'monitoring.correctionClassReview';
/**
 * Who set an outcome that grades a proposal: only the operator's PIN-gated choice.
 * Never the reviewer, and never an action completion (the agent's own session can
 * complete actions without a PIN, so that is not an independent decision).
 */
export type ClassReviewGrader = 'operator-outcome';
/** Did the review PROPOSE work on this arm when it filled (its own call, the thing graded)? */
export function armWasProposed(record: Pick<ClassReviewRecord, 'standardReview' | 'processReview'>, arm: 'standard' | 'process'): boolean {
  return arm === 'standard'
    ? ['needs-upgrade', 'new-standard-needed'].includes(String(record.standardReview?.verdict))
    : record.processReview?.verdict === 'process-gap';
}
/**
 * The grade's identity: one per proposal (review and arm). A fixed-length digest of
 * the whole key, so the evidence log's 64-character field never cuts it and two
 * proposals can never share an id.
 */
export function proposalGradeId(dedupeKey: string, arm: 'standard' | 'process'): string {
  return `class-review:${createHash('sha256').update(`${dedupeKey}\u0000${arm}`).digest('hex').slice(0, 40)}`;
}
/**
 * A proposal's grade from the operator's decision on it (the caller passes a grader
 * only from the PIN-gated route). Deferral and expiry decide nothing, so they grade
 * nothing. Every other operator decision grades, whatever the prior outcome (a
 * repeat included), so an agent shipping its own action first cannot
 * keep the operator's rejection out of the count. The latest decision stands (the
 * ladder keeps the last row per gradesEventId).
 * The grade is acceptance, a proxy for correctness: see the spec's limits.
 */
export function gradeForOutcome(next: OutcomeLifecycle): 'right' | 'wrong' | null {
  // Every operator decision grades, a repeat included: the agent may have set the
  // same outcome first (shipping its own action), and the ladder keeps one row per
  // proposal (the latest), so a repeated grade never counts twice.
  // Whatever came before (proposed, put off, or shipped by the agent's own action
  // completion), the operator's decision grades the proposal; the latest stands.
  if (next === 'ratified' || next === 'shipped') return 'right';
  if (next === 'rejected') return 'wrong';
  return null;
}

export class ClassReviewStore {
  private readonly db: BetterSqliteDatabase;
  private readonly machineId: string;
  private replicationEmitter: ClassReviewReplicationEmitter | null = null;
  private remoteReader: ClassReviewRemoteReader | null = null;

  constructor(opts: ClassReviewStoreOptions) {
    this.machineId = opts.machineId;
    if (opts.dbPath !== ':memory:') fs.mkdirSync(path.dirname(opts.dbPath), { recursive: true });
    this.db = NativeModuleHealer.openWithHealSync('ClassReviewStore', () => new Database(opts.dbPath));
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    this.db.exec(SCHEMA);
    this.migrateColumns();
    registerSqliteHandle(() => { try { this.db.close(); } catch { /* already closed */ } });
  }

  setReplicationEmitter(emitter: ClassReviewReplicationEmitter | null): void { this.replicationEmitter = emitter; }
  setRemoteReader(reader: ClassReviewRemoteReader | null): void { this.remoteReader = reader; }

  ensureShell(input: { dedupeKey: string; correctionId: string; origin: CorrectionOrigin; recordedAt?: string }): ClassReviewRecord {
    const now = input.recordedAt ?? new Date().toISOString();
    const observation: ClassReviewObservation = {
      correctionId: input.correctionId,
      correctionOrigin: input.origin,
      machineId: this.machineId,
      recordedAt: now,
    };
    const existing = this.getLocal(input.dedupeKey);
    if (existing) {
      // The ledger keeps one id per correction and only moves its time, so a repeat is the same id with a later time.
      const seen = existing.observations.find((o) => o.correctionId === input.correctionId && o.machineId === this.machineId);
      if (!seen || (input.recordedAt !== undefined && Date.parse(input.recordedAt) > Date.parse(seen.recordedAt))) {
        // Once the owner's, it stays the owner's, also when the agent notes the same thing again itself.
        const observations = [...existing.observations.filter((o) => o !== seen),
          seen?.correctionOrigin === 'operator-attributed' ? { ...observation, correctionOrigin: seen.correctionOrigin } : observation];
        const effectiveOrigin = observations.some((o) => o.correctionOrigin === 'operator-attributed')
          ? 'operator-attributed' : 'agent-self';
        const recurring = existing.fillState === 'filled'
          && [existing.standardOutcome, existing.processOutcome].some(outcome => ['rejected', 'deferred', 'expired-unreviewed'].includes(outcome));
        // Closed without the owner (by a reader, or earlier by the model alone), and the correction came back: it is read again.
        const reopen = recurring || (existing.reviewLifecycle === 'resolved'
          && [existing.standardOutcome, existing.processOutcome].every(outcome => outcome === 'no-action' || outcome === 'proposed'));
        this.db.prepare(`UPDATE class_reviews SET observations_json=?, effective_origin=?, awaiting_reader=1,
          review_lifecycle=CASE WHEN ? THEN 'reopened' ELSE review_lifecycle END,
          standard_outcome=CASE WHEN ? AND standard_outcome IN ('rejected','deferred','expired-unreviewed') THEN 'proposed' ELSE standard_outcome END,
          process_outcome=CASE WHEN ? AND process_outcome IN ('rejected','deferred','expired-unreviewed') THEN 'proposed' ELSE process_outcome END,
          recurrence_count=recurrence_count+?, deferred_tracking_id=CASE WHEN ? THEN NULL ELSE deferred_tracking_id END,
          updated_at=?, version=version+1 WHERE dedupe_key=?`)
          .run(JSON.stringify(observations), effectiveOrigin, reopen ? 1 : 0, recurring ? 1 : 0,
            recurring ? 1 : 0, reopen ? 1 : 0, recurring ? 1 : 0, now, input.dedupeKey);
      }
      const updated = this.getLocal(input.dedupeKey)!;
      if (updated.version !== existing.version) this.emit(updated);
      return updated;
    }
    this.db.prepare(`INSERT INTO class_reviews
      (dedupe_key, semantic_class_id, observations_json, effective_origin, fill_state,
       standard_outcome, process_outcome, review_lifecycle, authority_machine_id, awaiting_reader, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'pending', 'proposed', 'proposed', 'open', ?, 1, ?, ?)`)
      .run(input.dedupeKey, input.dedupeKey, JSON.stringify([observation]), input.origin, this.machineId, now, now);
    const created = this.getLocal(input.dedupeKey)!;
    this.emit(created);
    return created;
  }

  recordAttempt(dedupeKey: string, opts: { nextAttemptAt?: string; deadLetter?: boolean } = {}): ClassReviewRecord | null {
    const now = new Date().toISOString();
    this.db.prepare(`UPDATE class_reviews SET attempt_count=attempt_count+1, next_attempt_at=?,
      fill_state=CASE WHEN ? THEN 'dead-lettered' ELSE fill_state END,
      dead_lettered_at=CASE WHEN ? THEN ? ELSE dead_lettered_at END,
      updated_at=?, version=version+1 WHERE dedupe_key=?`)
      .run(opts.nextAttemptAt ?? null, opts.deadLetter ? 1 : 0, opts.deadLetter ? 1 : 0, now, now, dedupeKey);
    const updated = this.getLocal(dedupeKey);
    if (updated) this.emit(updated);
    return updated;
  }

  fill(dedupeKey: string, input: {
    standardReview: StandardReviewResult;
    processReview: ProcessReviewResult;
    rationale: string;
    confidence: ReviewConfidence;
    semanticClassId?: string;
  }): ClassReviewRecord | null {
    const standardReview = scrubStandard(input.standardReview);
    const processReview = scrubProcess(input.processReview);
    const standardOutcome: OutcomeLifecycle = ['covered', 'not-applicable'].includes(standardReview.verdict) ? 'no-action' : 'proposed';
    const processOutcome: OutcomeLifecycle = ['covered', 'not-applicable'].includes(processReview.verdict) ? 'no-action' : 'proposed';
    // The model proposes; the review stays open whatever it answers, until a named reader or the owner has decided.
    const now = new Date().toISOString();
    this.db.prepare(`UPDATE class_reviews SET semantic_class_id=CASE WHEN fill_state='pending' THEN COALESCE(?, semantic_class_id) ELSE semantic_class_id END, fill_state='filled',
      standard_review_json=?, process_review_json=?, rationale=?, confidence=?, standard_outcome=?, process_outcome=?,
      next_attempt_at=NULL, updated_at=?, version=version+1
      WHERE dedupe_key=? AND fill_state='pending' AND reader_decision_json IS NULL`)
      .run(input.semanticClassId ?? null, JSON.stringify(standardReview), JSON.stringify(processReview),
        scrubSecrets(input.rationale), input.confidence, standardOutcome, processOutcome, now, dedupeKey);
    const updated = this.getLocal(dedupeKey);
    if (updated) this.emit(updated);
    return updated;
  }

  get(dedupeKey: string): ClassReviewRecord | null {
    return this.mergeWithRemote(dedupeKey, this.remoteReader?.get(dedupeKey) ?? []);
  }

  private mergeWithRemote(dedupeKey: string, remote: ClassReviewRecord[]): ClassReviewRecord | null {
    const records = [this.getLocal(dedupeKey), ...remote]
      .filter((record): record is ClassReviewRecord => record !== null);
    if (!records.length) return null;
    // The revision is this machine's own: a decision names it, and only a change here can make it stale.
    const merged = mergeClassReviewRecords(records);
    return { ...merged, version: this.getLocal(dedupeKey)?.version ?? merged.version };
  }

  /** Local single-writer view for authorization/admission decisions. */
  getAuthoritative(dedupeKey: string): ClassReviewRecord | null { return this.getLocal(dedupeKey); }

  private getLocal(dedupeKey: string): ClassReviewRecord | null {
    const row = this.db.prepare('SELECT * FROM class_reviews WHERE dedupe_key=?').get(dedupeKey) as Record<string, unknown> | undefined;
    return row ? this.fromRow(row) : null;
  }

  list(opts: { lifecycle?: ReviewLifecycle; limit?: number } = {}): ClassReviewRecord[] {
    const limit = Math.max(1, Math.min(opts.limit ?? 100, 1000));
    const rows = opts.lifecycle
      ? this.db.prepare(`SELECT * FROM class_reviews WHERE review_lifecycle=? ORDER BY updated_at DESC LIMIT ?`).all(opts.lifecycle, limit)
      : this.db.prepare(`SELECT * FROM class_reviews ORDER BY updated_at DESC LIMIT ?`).all(limit);
    const local = (rows as Record<string, unknown>[]).map((r) => this.fromRow(r));
    const remote = this.remoteReader?.all?.();
    const keys = new Set([...local.map((record) => record.dedupeKey), ...(remote ? remote.keys() : this.remoteReader?.keys() ?? [])]);
    return [...keys].flatMap((key) => {
      const merged = remote ? this.mergeWithRemote(key, remote.get(key) ?? []) : this.get(key);
      return merged && (!opts.lifecycle || merged.reviewLifecycle === opts.lifecycle) ? [merged] : [];
    }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, limit);
  }

  countOpen(): number {
    return this.list({ limit: 1000 }).filter((record) => ['open', 'parked', 'reopened'].includes(record.reviewLifecycle)).length;
  }

  /** This machine's open reviews that a named reader still has to decide, oldest first. */
  awaitingReader(): ClassReviewRecord[] {
    return (this.db.prepare(`SELECT * FROM class_reviews WHERE awaiting_reader=1 AND review_lifecycle IN ('open','reopened')
      ORDER BY created_at ASC LIMIT 1000`).all() as Record<string, unknown>[]).map((row) => this.fromRow(row));
  }

  lastHandoverAt(): string | null {
    return (this.db.prepare('SELECT MAX(handed_over_at) AS at FROM class_reviews').get() as { at: string | null }).at;
  }

  markHandedOver(dedupeKeys: string[], at: string): void {
    const mark = this.db.prepare('UPDATE class_reviews SET handed_over_at=? WHERE dedupe_key=?');
    for (const key of dedupeKeys) mark.run(at, key);
  }

  /** The reader's answers, written only against the exact revision that was read and only while the review is open.
   * Never an outcome or a grade: those stay the owner's. A relaxation is passed on (parked), not decided. */
  decideAsReader(dedupeKey: string, version: number, answer: Omit<ReaderDecision, 'selfReported' | 'at'>): 'decided' | 'not-found' | 'not-open' | 'stale-version' {
    const local = this.getLocal(dedupeKey);
    if (!local) return 'not-found';
    const at = new Date().toISOString();
    // The mark counts wherever the model set it: another machine's copy may hold the only proposal.
    const decision: ReaderDecision = { ...answer, selfReported: true, at, relaxation: answer.relaxation || this.get(dedupeKey)?.standardReview?.isPolicyRelaxation === true };
    const written = this.db.prepare(`UPDATE class_reviews SET reader_decision_json=?, awaiting_reader=0, review_lifecycle=?, updated_at=?, version=version+1
      WHERE dedupe_key=? AND version=? AND awaiting_reader=1 AND review_lifecycle IN ('open','reopened')`)
      .run(JSON.stringify(decision), decision.relaxation ? 'parked' : 'resolved', at, dedupeKey, version);
    if (written.changes !== 1) return local.version !== version && ['open', 'reopened'].includes(local.reviewLifecycle) ? 'stale-version' : 'not-open';
    this.emit(this.getLocal(dedupeKey)!);
    return 'decided';
  }

  health(): ClassReviewHealth {
    const records = this.list({ limit: 1000 });
    const standardGroups = new Map<string, Set<string>>();
    for (const record of records) {
      const ref = canonicalStandardRef(record.standardReview?.standardRef);
      if (!ref || record.reviewLifecycle === 'superseded') continue;
      const ids = standardGroups.get(ref) ?? new Set<string>(); ids.add(record.semanticClassId); standardGroups.set(ref, ids);
    }
    const fragmented = [...standardGroups.values()].filter(ids => ids.size > 1);
    const byKey = new Map(records.map(record => [record.dedupeKey, record]));
    const laterMerged = records.filter(record => record.reviewLifecycle === 'superseded' && record.supersededBy
      && byKey.get(record.supersededBy)?.semanticClassId !== record.semanticClassId);
    return {
      total: records.length,
      open: records.filter(r => r.reviewLifecycle === 'open').length,
      parked: records.filter(r => r.reviewLifecycle === 'parked').length,
      reopened: records.filter(r => r.reviewLifecycle === 'reopened').length,
      resolved: records.filter(r => r.reviewLifecycle === 'resolved').length,
      superseded: records.filter(r => r.reviewLifecycle === 'superseded').length,
      expiredUnreviewed: records.filter(r => r.standardOutcome === 'expired-unreviewed' || r.processOutcome === 'expired-unreviewed').length,
      deferred: records.filter(r => r.standardOutcome === 'deferred' || r.processOutcome === 'deferred').length,
      deadLettered: records.filter(r => r.fillState === 'dead-lettered').length,
      duplicateFragmentationGroups: fragmented.length + laterMerged.length,
      duplicateFragmentationRecords: fragmented.reduce((sum, ids) => sum + ids.size, 0) + laterMerged.length,
    };
  }

  hasFilled(dedupeKey: string): boolean { return this.getLocal(dedupeKey)?.fillState === 'filled'; }

  findBySemanticClass(semanticClassId: string): ClassReviewRecord[] {
    return this.list({ limit: 1000 }).filter((record) => record.semanticClassId === semanticClassId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  /** Deterministic top-K preselection. Meaning adjudication remains with the
   * bounded structured LLM call; uncertainty yields no collapse. */
  collapseCandidates(summary: string, limit = 5): CollapseCandidate[] {
    const query = tokens(summary);
    if (query.size === 0) return [];
    return this.list({ limit: 1000 })
      .filter((record) => record.fillState === 'filled' && ['open', 'reopened'].includes(record.reviewLifecycle)
        && (record.standardOutcome === 'proposed' || record.processOutcome === 'proposed'))
      .map((record) => {
        const descriptor = [record.standardReview?.standardRef, record.standardReview?.proposedDelta,
          record.processReview?.proposedDelta, record.rationale].filter(Boolean).join(' ').slice(0, 500);
        return { semanticClassId: record.semanticClassId, standardRef: record.standardReview?.standardRef,
          descriptor, score: jaccard(query, tokens(descriptor)), createdAt: record.createdAt };
      })
      .filter((candidate) => candidate.score > 0)
      .sort((a, b) => b.score - a.score || a.createdAt.localeCompare(b.createdAt) || a.semanticClassId.localeCompare(b.semanticClassId))
      .filter((candidate, index, all) => all.findIndex((other) => other.semanticClassId === candidate.semanticClassId) === index)
      .slice(0, Math.max(1, Math.min(limit, 5)));
  }

  /**
   * `gradedBy` is required: the PIN-gated outcome route passes 'operator-outcome'
   * after its PIN check; every other caller passes null and grades nothing.
   */
  transitionOutcome(dedupeKey: string, arm: 'standard' | 'process', outcome: OutcomeLifecycle, gradedBy: ClassReviewGrader | null): ClassReviewRecord | null {
    const current = this.getLocal(dedupeKey);
    // A reader may have passed a relaxation on without any proposal from the model; the owner's answer counts all the same.
    if (!current || (current.fillState !== 'filled' && !current.readerDecision)) return current;
    const standardOutcome = arm === 'standard' ? outcome : current.standardOutcome;
    const processOutcome = arm === 'process' ? outcome : current.processOutcome;
    const row = this.db.prepare('SELECT awaiting_reader AS waits FROM class_reviews WHERE dedupe_key=?').get(dedupeKey) as { waits: number };
    // A finished action is the agent's own word: it never closes a review that a reader or the owner still has to decide.
    const byAction = outcome === 'shipped' && gradedBy === null && (row.waits === 1 || !!current.readerDecision);
    // A relaxation stays parked until the owner has answered the question about the standard itself.
    const relaxationWaits = arm === 'process' && current.reviewLifecycle === 'parked' && row.waits === 0
      && current.readerDecision?.relaxation === true && !['ratified', 'rejected'].includes(standardOutcome);
    const reviewLifecycle: ReviewLifecycle = byAction || relaxationWaits ? current.reviewLifecycle : TRUE_TERMINALS.has(standardOutcome) && TRUE_TERMINALS.has(processOutcome)
      ? 'resolved' : (standardOutcome === 'deferred' || standardOutcome === 'expired-unreviewed'
        || processOutcome === 'deferred' || processOutcome === 'expired-unreviewed') ? 'parked'
        // The owner decides one question after a reader answered both: nothing is left to ask, unless the correction came back since.
        : current.readerDecision && row.waits === 0 ? 'resolved' : 'open';
    const now = new Date().toISOString();
    this.db.prepare(`UPDATE class_reviews SET standard_outcome=?, process_outcome=?, review_lifecycle=?, updated_at=?, version=version+1 WHERE dedupe_key=?`)
      .run(standardOutcome, processOutcome, reviewLifecycle, now, dedupeKey);
    const updated = this.getLocal(dedupeKey);
    if (updated) {
      // Graded evidence for the review's ladder, written only after the update
      // landed. One grade per proposal: the ladder dedupes on gradesEventId.
      const grade = gradedBy && armWasProposed(updated, arm) ? gradeForOutcome(outcome) : null;
      // A later decision on a reopened proposal writes another row under the same
      // id; the ladder keeps the latest row per id, so the latest decision stands.
      if (grade) {
        featureEvidence.record(CLASS_REVIEW_FEATURE_ID, {
          kind: 'outcome', outcome: grade, gradedBy: gradedBy!,
          gradesEventId: proposalGradeId(dedupeKey, arm),
          reason: `${arm} proposal ${outcome}`,
          subject: updated.semanticClassId,
          context: { arm, outcome, dedupeKey },
        });
      }
      // After the evidence row, so a throwing listener cannot drop the grade.
      this.emit(updated);
    }
    return updated;
  }

  reopen(dedupeKey: string): ClassReviewRecord | null {
    const now = new Date().toISOString();
    this.db.prepare(`UPDATE class_reviews SET review_lifecycle='reopened',
      awaiting_reader=CASE WHEN reader_decision_json IS NOT NULL THEN 1 ELSE awaiting_reader END,
      standard_outcome=CASE WHEN standard_outcome IN ('rejected','deferred','expired-unreviewed') THEN 'proposed' ELSE standard_outcome END,
      process_outcome=CASE WHEN process_outcome IN ('rejected','deferred','expired-unreviewed') THEN 'proposed' ELSE process_outcome END,
      updated_at=?, version=version+1 WHERE dedupe_key=?`).run(now, dedupeKey);
    const updated = this.getLocal(dedupeKey);
    if (updated) this.emit(updated);
    return updated;
  }

  defer(dedupeKey: string, arm: 'standard' | 'process', trackingId: string): ClassReviewRecord | null {
    const safe = scrubSecrets(trackingId).trim().slice(0, 256);
    if (!safe) return this.getLocal(dedupeKey);
    const updated = this.transitionOutcome(dedupeKey, arm, 'deferred', null);
    if (!updated) return null;
    this.db.prepare(`UPDATE class_reviews SET deferred_tracking_id=?, updated_at=?, version=version+1 WHERE dedupe_key=?`)
      .run(safe, new Date().toISOString(), dedupeKey);
    const result = this.getLocal(dedupeKey); if (result) this.emit(result); return result;
  }

  supersede(dedupeKey: string, supersededBy: string, audit: { actor: string; reason: string }): ClassReviewRecord | null {
    const current = this.getLocal(dedupeKey);
    const successor = this.getLocal(supersededBy);
    if (!current || !successor || dedupeKey === supersededBy) return current;
    const at = new Date().toISOString();
    const entry = { actor: scrubSecrets(audit.actor).slice(0, 128), reason: scrubSecrets(audit.reason).slice(0, 1000), at };
    if (!entry.actor || !entry.reason) return current;
    this.db.prepare(`UPDATE class_reviews SET review_lifecycle='superseded', superseded_by=?, supersession_audit_json=?,
      updated_at=?, version=version+1 WHERE dedupe_key=? AND review_lifecycle!='superseded'`)
      .run(supersededBy, JSON.stringify(entry), at, dedupeKey);
    const result = this.getLocal(dedupeKey); if (result && result.version !== current.version) this.emit(result); return result;
  }

  static toApiView(record: ClassReviewRecord): ClassReviewRecord { return structuredClone(record); }

  private emit(record: ClassReviewRecord): void {
    try { this.replicationEmitter?.emitPut(record); } catch { /* replication never breaks local outcome */ }
  }

  private fromRow(r: Record<string, unknown>): ClassReviewRecord {
    return {
      dedupeKey: String(r.dedupe_key), semanticClassId: String(r.semantic_class_id),
      observations: JSON.parse(String(r.observations_json)) as ClassReviewObservation[],
      effectiveOrigin: r.effective_origin as CorrectionOrigin, fillState: r.fill_state as ClassReviewFillState,
      ...(r.standard_review_json ? { standardReview: JSON.parse(String(r.standard_review_json)) as StandardReviewResult } : {}),
      ...(r.process_review_json ? { processReview: JSON.parse(String(r.process_review_json)) as ProcessReviewResult } : {}),
      ...(r.rationale ? { rationale: String(r.rationale) } : {}),
      ...(r.confidence ? { confidence: r.confidence as ReviewConfidence } : {}),
      standardOutcome: r.standard_outcome as OutcomeLifecycle, processOutcome: r.process_outcome as OutcomeLifecycle,
      reviewLifecycle: r.review_lifecycle as ReviewLifecycle,
      lifecycleAuthority: 'local-authoritative', authorityMachineId: String(r.authority_machine_id || this.machineId),
      recurrenceCount: Number(r.recurrence_count ?? 0),
      ...(r.deferred_tracking_id ? { deferredTrackingId: String(r.deferred_tracking_id) } : {}),
      ...(r.superseded_by ? { supersededBy: String(r.superseded_by) } : {}),
      ...(r.supersession_audit_json ? { supersessionAudit: JSON.parse(String(r.supersession_audit_json)) as ClassReviewRecord['supersessionAudit'] } : {}),
      ...(r.initiative_id ? { initiativeId: String(r.initiative_id) } : {}),
      ...(r.action_id ? { actionId: String(r.action_id) } : {}),
      attemptCount: Number(r.attempt_count), ...(r.next_attempt_at ? { nextAttemptAt: String(r.next_attempt_at) } : {}),
      ...(r.dead_lettered_at ? { deadLetteredAt: String(r.dead_lettered_at) } : {}),
      ...(r.reader_decision_json ? { readerDecision: JSON.parse(String(r.reader_decision_json)) as ReaderDecision } : {}),
      createdAt: String(r.created_at), updatedAt: String(r.updated_at), version: Number(r.version),
    };
  }

  private migrateColumns(): void {
    const columns = new Set((this.db.prepare('PRAGMA table_info(class_reviews)').all() as Array<{ name: string }>).map(c => c.name));
    const additions: Array<[string, string]> = [
      ['authority_machine_id', `TEXT NOT NULL DEFAULT ''`], ['recurrence_count', 'INTEGER NOT NULL DEFAULT 0'],
      ['deferred_tracking_id', 'TEXT'], ['superseded_by', 'TEXT'], ['supersession_audit_json', 'TEXT'],
      // Rows from before this column stay 0: they are never handed over and never decided by a reader.
      ['awaiting_reader', 'INTEGER NOT NULL DEFAULT 0'], ['handed_over_at', 'TEXT'], ['reader_decision_json', 'TEXT'],
    ];
    for (const [name, sql] of additions) if (!columns.has(name)) this.db.exec(`ALTER TABLE class_reviews ADD COLUMN ${name} ${sql}`);
    this.db.prepare(`UPDATE class_reviews SET authority_machine_id=? WHERE authority_machine_id=''`).run(this.machineId);
  }
}

function scrubStandard(value: StandardReviewResult): StandardReviewResult {
  return {
    verdict: value.verdict,
    ...(value.standardRef ? { standardRef: scrubSecrets(value.standardRef) } : {}),
    ...(value.proposedDelta ? { proposedDelta: scrubSecrets(value.proposedDelta) } : {}),
    isPolicyRelaxation: value.isPolicyRelaxation === true,
  };
}

function scrubProcess(value: ProcessReviewResult): ProcessReviewResult {
  return {
    verdict: value.verdict,
    ...(value.proposedDelta ? { proposedDelta: scrubSecrets(value.proposedDelta) } : {}),
  };
}

function tokens(value: string): Set<string> {
  return new Set(value.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((token) => token.length >= 3).slice(0, 200));
}
function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) if (b.has(token)) intersection++;
  return intersection / (a.size + b.size - intersection);
}
export function canonicalStandardRef(value: string | undefined): string {
  return (value ?? '').replace(/<\/?replicated-untrusted-data>/g, '').trim().toLowerCase();
}

/** Lifecycle-monotonic fold: observations commute/add; filled beats pending or
 * dead-lettered; true terminal outcomes never regress to proposed. The newest
 * authoritative transition supplies text/ids after these monotonic clamps. */
export function mergeClassReviewRecords(records: ClassReviewRecord[]): ClassReviewRecord {
  const ordered = [...records].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt) || a.version - b.version);
  let merged = structuredClone(ordered[0]);
  for (const next of ordered.slice(1)) {
    const observations = [...merged.observations, ...next.observations].filter((observation, index, all) =>
      all.findIndex((candidate) => candidate.correctionId === observation.correctionId && candidate.machineId === observation.machineId) === index);
    const fillState: ClassReviewFillState = merged.fillState === 'filled' || next.fillState === 'filled' ? 'filled'
      : merged.fillState === 'dead-lettered' || next.fillState === 'dead-lettered' ? 'dead-lettered' : 'pending';
    // Lifecycle dispositions are single-writer state. A peer can contribute
    // observations and filled judgment text, but never ratify/reject/close the
    // local operator's row through a replicated value.
    const authority = records.find(record => record.lifecycleAuthority === 'local-authoritative') ?? merged;
    const standardOutcome = authority.standardOutcome;
    const processOutcome = authority.processOutcome;
    const reviewLifecycle: ReviewLifecycle = authority.reviewLifecycle;
    const advanced = next.version >= merged.version ? next : merged;
    merged = {
      ...advanced, observations,
      ...(authority.fillState === 'filled' ? {
        semanticClassId: authority.semanticClassId,
        standardReview: authority.standardReview,
        processReview: authority.processReview,
        rationale: authority.rationale,
        confidence: authority.confidence,
        initiativeId: authority.initiativeId,
        actionId: authority.actionId,
      } : {}),
      ...(authority.readerDecision ? { readerDecision: authority.readerDecision } : {}),
      effectiveOrigin: observations.some((observation) => observation.correctionOrigin === 'operator-attributed') ? 'operator-attributed' : 'agent-self',
      fillState, standardOutcome, processOutcome, reviewLifecycle,
      lifecycleAuthority: authority.lifecycleAuthority,
      authorityMachineId: authority.authorityMachineId,
      attemptCount: merged.attemptCount,
      version: Math.max(merged.version, next.version),
      createdAt: merged.createdAt < next.createdAt ? merged.createdAt : next.createdAt,
      updatedAt: merged.updatedAt > next.updatedAt ? merged.updatedAt : next.updatedAt,
    };
  }
  return merged;
}
