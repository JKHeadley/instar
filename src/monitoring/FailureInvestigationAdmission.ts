/** Durable attempt budget for scheduled failure investigation. No timer re-arms it. */
import { randomUUID } from 'node:crypto';
import type { Database } from 'better-sqlite3';
import { scrubSecrets } from './scrubSecrets.js';

export const FAILURE_INVESTIGATION_MAX_ATTEMPTS = 3;
export const FAILURE_INVESTIGATION_RETRY_DELAYS_MS = [30 * 60_000, 60 * 60_000] as const;

/** Production brake reused by the registered sustained-pressure model. */
export function decideFailureInvestigationAttempt(attempts: number, nextAt: number | null, now: number):
  | { admitted: false; reason: 'paused' | 'not-due' }
  | { admitted: true; attempts: number; nextAt: number | null } {
  if (!Number.isFinite(now)) throw new Error('finite investigation admission timestamp required');
  if (!Number.isSafeInteger(attempts) || attempts < 0 || attempts >= FAILURE_INVESTIGATION_MAX_ATTEMPTS) return { admitted: false, reason: 'paused' };
  if (nextAt !== null && now < nextAt) return { admitted: false, reason: 'not-due' };
  const nextAttempts = attempts + 1;
  const delay = FAILURE_INVESTIGATION_RETRY_DELAYS_MS[nextAttempts - 1];
  return { admitted: true, attempts: nextAttempts, nextAt: delay === undefined ? null : now + delay };
}

export interface FailureInvestigationAdmission {
  occurrenceCount: number;
  attempts: number;
  maxAttempts: typeof FAILURE_INVESTIGATION_MAX_ATTEMPTS;
  nextAttemptAt: string | null;
  paused: boolean;
  resumeEvidenceRef?: string;
}
// Legacy clients claim immediately. New schedulers reserve before launch and
// the investigator exchanges that single-use receipt at the start of each case.
export type FailureInvestigationStep = 'reserve' | 'immediate' | { begin: string };
export type FailureInvestigationClaim =
  | { admitted: true; token: string; admission: FailureInvestigationAdmission }
  | { admitted: false; reason: 'invalid-reservation' | 'not-found' | 'not-failure' | 'verified' | 'paused' | 'not-due'; admission?: FailureInvestigationAdmission };

/** Broad reads expose scheduling state, never claim tokens or evidence refs. */
export function failureInvestigationAdmissionSummary(value: unknown): Omit<FailureInvestigationAdmission, 'resumeEvidenceRef'> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const v = value as Record<string, unknown>;
  const { occurrenceCount, attempts, maxAttempts, nextAttemptAt, paused } = v;
  if (typeof occurrenceCount !== 'number' || !Number.isSafeInteger(occurrenceCount) || occurrenceCount < 1
    || typeof attempts !== 'number' || !Number.isSafeInteger(attempts) || attempts < 0 || attempts > FAILURE_INVESTIGATION_MAX_ATTEMPTS
    || maxAttempts !== FAILURE_INVESTIGATION_MAX_ATTEMPTS || typeof paused !== 'boolean'
    || paused !== (attempts >= FAILURE_INVESTIGATION_MAX_ATTEMPTS)) return undefined;
  if (nextAttemptAt !== null && (typeof nextAttemptAt !== 'string' || !Number.isFinite(Date.parse(nextAttemptAt))
    || new Date(nextAttemptAt).toISOString() !== nextAttemptAt)) return undefined;
  return { occurrenceCount, attempts, maxAttempts: FAILURE_INVESTIGATION_MAX_ATTEMPTS, nextAttemptAt, paused };
}

export function initFailureInvestigationAdmission(db: Database): void {
  db.exec(`CREATE TABLE IF NOT EXISTS correction_failure_investigation_admission (
    correction_id TEXT NOT NULL,
    occurrence_count INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at INTEGER,
    claim_token TEXT,
    resume_evidence_ref TEXT,
    PRIMARY KEY (correction_id, occurrence_count)
  )`);
  // Append-only launch evidence. A start has an expiry of zero. No receipt
  // secrets are retained here. The admission row owns the active token.
  db.exec(`CREATE TABLE IF NOT EXISTS correction_failure_launch (
    correction_id TEXT NOT NULL, occurrence_count INTEGER NOT NULL,
    version INTEGER NOT NULL, streak INTEGER NOT NULL, expires_at INTEGER NOT NULL,
    PRIMARY KEY(correction_id, occurrence_count, version)
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS correction_failure_investigation_resume_refs (
    correction_id TEXT NOT NULL,
    occurrence_count INTEGER NOT NULL,
    evidence_ref TEXT NOT NULL,
    PRIMARY KEY (correction_id, occurrence_count, evidence_ref)
  )`);
}

/** Does not read CorrectionRecord, avoiding recursion in row conversion. */
export function readFailureInvestigationAdmission(db: Database, id: string): FailureInvestigationAdmission | undefined {
  const row = db.prepare(`SELECT c.occurrence_count, a.attempts, a.next_attempt_at, a.resume_evidence_ref
    FROM correction_records c LEFT JOIN correction_failure_investigation_admission a
    ON a.correction_id=c.id AND a.occurrence_count=c.occurrence_count
    WHERE c.id=? AND c.failure_case_json IS NOT NULL`).get(id) as {
      occurrence_count: number; attempts: number | null; next_attempt_at: number | null; resume_evidence_ref: string | null;
    } | undefined;
  if (!row) return undefined;
  const attempts = row.attempts ?? 0;
  return { occurrenceCount: row.occurrence_count, attempts, maxAttempts: FAILURE_INVESTIGATION_MAX_ATTEMPTS,
    nextAttemptAt: row.next_attempt_at == null ? null : new Date(row.next_attempt_at).toISOString(), paused: attempts >= FAILURE_INVESTIGATION_MAX_ATTEMPTS,
    ...(row.resume_evidence_ref ? { resumeEvidenceRef: row.resume_evidence_ref } : {}) };
}

/** Caller holds the ledger transaction, including its snapshot and replication hook. */
export function claimFailureInvestigationAdmission(db: Database, id: string, now: number,
  step: FailureInvestigationStep = 'immediate'): FailureInvestigationClaim {
  if (!Number.isFinite(now)) throw new Error('finite investigation admission timestamp required');
  const record = db.prepare('SELECT failure_case_json FROM correction_records WHERE id=?').get(id) as { failure_case_json: string | null } | undefined;
  if (!record) return { admitted: false, reason: 'not-found' };
  if (!record.failure_case_json) return { admitted: false, reason: 'not-failure' };
  if (JSON.parse(record.failure_case_json).state === 'verified') return { admitted: false, reason: 'verified' };
  const current = readFailureInvestigationAdmission(db, id)!;
  const launch = db.prepare(`SELECT streak, expires_at FROM correction_failure_launch
    WHERE correction_id=? AND occurrence_count=? ORDER BY version DESC LIMIT 1`)
    .get(id, current.occurrenceCount) as { streak: number; expires_at: number } | undefined;
  const starting = typeof step === 'object';
  if (starting) {
    const reserved = db.prepare(`SELECT 1 FROM correction_failure_investigation_admission
      WHERE correction_id=? AND occurrence_count=? AND claim_token=? AND next_attempt_at>?`)
      .get(id, current.occurrenceCount, 'reserved:' + step.begin, now);
    if (!reserved || !launch || launch.expires_at <= now) return { admitted: false, reason: 'invalid-reservation' };
  }
  // Only this reservation's holder may cross the temporary queue hold.
  const blockedUntil = current.nextAttemptAt ? Date.parse(current.nextAttemptAt) : null;
  const decision = decideFailureInvestigationAttempt(current.attempts, starting ? null : blockedUntil, now);
  if (!decision.admitted) return { admitted: false, reason: decision.reason, admission: current };
  const token = randomUUID();
  const reserving = step === 'reserve';
  // Use the existing durable eligibility deadline so older readers and peer
  // summaries also exclude outstanding work. The launch journal grants no access.
  const attempts = reserving ? current.attempts : decision.attempts;
  // After three consecutive unstarted holds, leave room for other work for
  // a day. This never resets a spent attempt or extends the receipt lifetime.
  const streak = reserving ? ((launch?.streak ?? 0) % 3) + 1 : 0;
  const expires = reserving ? now + 30 * 60_000 : 0;
  const next = reserving ? (streak === 3 ? now + 86_400_000 : expires) : decision.nextAt;
  db.prepare(`INSERT INTO correction_failure_launch (correction_id,occurrence_count,version,streak,expires_at)
    SELECT id,occurrence_count,version+1,?,? FROM correction_records WHERE id=?`).run(streak, expires, id);
  db.prepare(`INSERT INTO correction_failure_investigation_admission (correction_id,occurrence_count,attempts,next_attempt_at,claim_token)
    VALUES (?,?,?,?,?) ON CONFLICT(correction_id,occurrence_count) DO UPDATE SET
    attempts=excluded.attempts,next_attempt_at=excluded.next_attempt_at,claim_token=excluded.claim_token`)
    .run(id, current.occurrenceCount, attempts, next, reserving ? `reserved:${token}` : token);
  db.prepare('UPDATE correction_records SET version=version+1, updated_at=? WHERE id=?').run(new Date(now).toISOString(), id);
  return { admitted: true, token, admission: readFailureInvestigationAdmission(db, id)! };
}

/** An explicit new evidence event, never a cron/progress-update side effect. */
export function resumeFailureInvestigationAdmission(db: Database, id: string, evidenceRef: string): FailureInvestigationAdmission {
  const reference = typeof evidenceRef === 'string' ? scrubSecrets(evidenceRef).trim() : '';
  if (!reference || reference.length > 4000) throw new Error('bounded resume evidence reference required');
  const current = readFailureInvestigationAdmission(db, id);
  if (!current) throw new Error('failure case not found');
  const row = db.prepare('SELECT failure_case_json FROM correction_records WHERE id=?').get(id) as { failure_case_json: string };
  const failure = JSON.parse(row.failure_case_json);
  const refs = [...(failure.context?.sourceRefs ?? []), ...(failure.investigation?.fixRefs ?? [])];
  if (!refs.includes(reference)) throw new Error('resume evidence must already be recorded in context.sourceRefs or investigation.fixRefs');
  const used = db.prepare(`SELECT 1 FROM correction_failure_investigation_resume_refs WHERE correction_id=? AND occurrence_count=? AND evidence_ref=?`)
    .get(id, current.occurrenceCount, reference);
  if (used || current.resumeEvidenceRef === reference) throw new Error('new evidence reference required to resume investigation');
  db.prepare('INSERT INTO correction_failure_investigation_resume_refs (correction_id,occurrence_count,evidence_ref) VALUES (?,?,?)')
    .run(id, current.occurrenceCount, reference);
  db.prepare(`INSERT INTO correction_failure_investigation_admission (correction_id,occurrence_count,attempts,next_attempt_at,resume_evidence_ref)
    VALUES (?,?,0,NULL,?) ON CONFLICT(correction_id,occurrence_count) DO UPDATE SET
    attempts=0,next_attempt_at=NULL,claim_token=NULL,resume_evidence_ref=excluded.resume_evidence_ref`)
    .run(id, current.occurrenceCount, reference);
  db.prepare('UPDATE correction_records SET version=version+1 WHERE id=?').run(id);
  return readFailureInvestigationAdmission(db, id)!;
}
