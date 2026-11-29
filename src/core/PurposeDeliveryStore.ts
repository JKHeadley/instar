/**
 * Project Momentum S11: the brief delivery rows and the brief custody (docs/specs/project-momentum-s11-purpose-review.md
 * §6 "S11 tracks its own deliveries", §8 "Durable custody and deduplication at the receiving intake").
 *
 * Two SQLite files, both S11's own, both in the state directory of the RECEIVING machine:
 *  - `purpose-delivery.db`: one delivery row per brief id (accepted, not-accepted, consumed, responded, refused). Read
 *    by nothing but S11. It is never the shared inbound delivery store (src/core/InboundDeliveryStore.ts), whose
 *    non-terminal rows set the Codex lifecycle downgrade floor that blocks version rollback (§6, case 108).
 *  - `purpose-custody.db`: the custody entry (held → handoff-started → handed-off, or closed superseded / unknown).
 *
 * Resolved ambiguity: the spec places custody in PendingInboundStore. That store's drain loop treats every queued row
 * as an inbound message to type into its session, so a brief row there would be delivered by a path that runs neither
 * the stuck-terminal check nor the revalidation. Custody therefore lives in a second S11-owned file. The two-write order
 * is unchanged: the delivery row first (keyed by brief id, idempotent), custody second, and boot reconciliation marks a
 * delivery row with no custody entry `not-accepted` (§8 "Custody, in two writes").
 */
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import type { Database as BetterSqliteDatabase } from 'better-sqlite3';
import { registerSqliteHandle } from './SqliteRegistry.js';

export type DeliveryRowState = 'accepted' | 'not-accepted' | 'consumed' | 'responded' | 'refused';
export type CustodyState = 'held' | 'handoff-started' | 'handed-off' | 'superseded' | 'unknown';

export interface DeliveryRow {
  briefId: string;
  slotId: string;
  destinationSession: string;
  conversationKey: string;
  framework: string;
  envelopeHash: string;
  state: DeliveryRowState;
  reason: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface CustodyEntry {
  briefId: string;
  slotId: string;
  destinationSession: string;
  conversationKey: string;
  envelope: string;
  envelopeHash: string;
  epoch: number;
  recordRevision: number;
  builtFrom: string; // JSON of the brief's builtFrom
  state: CustodyState;
  reason: string | null;
  heldAt: number;
  handoffStartedAt: number | null;
  closedAt: number | null;
}

export function purposeDeliveryDbPath(stateDir: string): string { return path.join(stateDir, 'purpose-delivery.db'); }
export function purposeCustodyDbPath(stateDir: string): string { return path.join(stateDir, 'purpose-custody.db'); }

function openDb(file: string, ddl: string[]): BetterSqliteDatabase {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db: BetterSqliteDatabase = new Database(file);
  try { fs.chmodSync(file, 0o600); } catch { /* @silent-fallback-ok: best effort on a filesystem without mode bits; the file still opens */ }
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = FULL');
  db.pragma('busy_timeout = 5000');
  for (const d of ddl) db.exec(d);
  registerSqliteHandle(() => { try { db.close(); } catch { /* @silent-fallback-ok: already closed at shutdown */ } });
  return db;
}

const DELIVERY_DDL = [
  `CREATE TABLE IF NOT EXISTS deliveries (
     brief_id TEXT PRIMARY KEY, slot_id TEXT NOT NULL, destination_session TEXT NOT NULL, conversation_key TEXT NOT NULL,
     framework TEXT NOT NULL, envelope_hash TEXT NOT NULL, state TEXT NOT NULL, reason TEXT,
     created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
];
const CUSTODY_DDL = [
  `CREATE TABLE IF NOT EXISTS custody (
     brief_id TEXT PRIMARY KEY, slot_id TEXT NOT NULL, destination_session TEXT NOT NULL, conversation_key TEXT NOT NULL,
     envelope TEXT NOT NULL, envelope_hash TEXT NOT NULL, epoch INTEGER NOT NULL, record_revision INTEGER NOT NULL,
     built_from TEXT NOT NULL, state TEXT NOT NULL, reason TEXT, held_at INTEGER NOT NULL,
     handoff_started_at INTEGER, closed_at INTEGER)`,
];

function rowOf(r: Record<string, unknown>): DeliveryRow {
  return { briefId: String(r.brief_id), slotId: String(r.slot_id), destinationSession: String(r.destination_session), conversationKey: String(r.conversation_key), framework: String(r.framework), envelopeHash: String(r.envelope_hash), state: r.state as DeliveryRowState, reason: (r.reason as string | null) ?? null, createdAt: Number(r.created_at), updatedAt: Number(r.updated_at) };
}
function custodyOf(r: Record<string, unknown>): CustodyEntry {
  return { briefId: String(r.brief_id), slotId: String(r.slot_id), destinationSession: String(r.destination_session), conversationKey: String(r.conversation_key), envelope: String(r.envelope), envelopeHash: String(r.envelope_hash), epoch: Number(r.epoch), recordRevision: Number(r.record_revision), builtFrom: String(r.built_from), state: r.state as CustodyState, reason: (r.reason as string | null) ?? null, heldAt: Number(r.held_at), handoffStartedAt: r.handoff_started_at == null ? null : Number(r.handoff_started_at), closedAt: r.closed_at == null ? null : Number(r.closed_at) };
}

/** S11's own delivery rows (`purpose-delivery.db`). */
export class PurposeDeliveryRows {
  #db: BetterSqliteDatabase;
  #path: string;
  constructor(stateDir: string) { this.#path = purposeDeliveryDbPath(stateDir); this.#db = openDb(this.#path, DELIVERY_DDL); }
  pathOnDisk(): string { return this.#path; }
  /** Write 1 of 2: keyed by brief id, so writing it again (a retry) reuses the row (§8, case 97). */
  upsertAccepted(r: Omit<DeliveryRow, 'state' | 'reason' | 'createdAt' | 'updatedAt'>, now: number): DeliveryRow {
    const existing = this.get(r.briefId);
    if (existing) {
      if (existing.state === 'not-accepted') this.setState(r.briefId, 'accepted', null, now);
      return this.get(r.briefId)!;
    }
    this.#db.prepare(`INSERT INTO deliveries (brief_id, slot_id, destination_session, conversation_key, framework, envelope_hash, state, reason, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'accepted', NULL, ?, ?)`)
      .run(r.briefId, r.slotId, r.destinationSession, r.conversationKey, r.framework, r.envelopeHash, now, now);
    return this.get(r.briefId)!;
  }
  get(briefId: string): DeliveryRow | null {
    const r = this.#db.prepare(`SELECT * FROM deliveries WHERE brief_id = ?`).get(briefId) as Record<string, unknown> | undefined;
    return r ? rowOf(r) : null;
  }
  setState(briefId: string, state: DeliveryRowState, reason: string | null, now: number): void {
    this.#db.prepare(`UPDATE deliveries SET state = ?, reason = ?, updated_at = ? WHERE brief_id = ?`).run(state, reason, now, briefId);
  }
  list(): DeliveryRow[] { return (this.#db.prepare(`SELECT * FROM deliveries ORDER BY created_at`).all() as Array<Record<string, unknown>>).map(rowOf); }
  /** Rows whose receipt is still pending (accepted, not yet consumed or responded). */
  pendingReceipt(): DeliveryRow[] { return this.list().filter((r) => r.state === 'accepted' || r.state === 'consumed'); }
  close(): void { try { this.#db.close(); } catch { /* @silent-fallback-ok: already closed */ } }
}

/** S11's own brief custody (`purpose-custody.db`). */
export class PurposeCustody {
  #db: BetterSqliteDatabase;
  #path: string;
  constructor(stateDir: string) { this.#path = purposeCustodyDbPath(stateDir); this.#db = openDb(this.#path, CUSTODY_DDL); }
  pathOnDisk(): string { return this.#path; }
  /** Write 2 of 2: commit the pending entry. Returns false when one already exists for the brief id. */
  commitHeld(e: Omit<CustodyEntry, 'state' | 'reason' | 'handoffStartedAt' | 'closedAt'>): boolean {
    const r = this.#db.prepare(`INSERT OR IGNORE INTO custody (brief_id, slot_id, destination_session, conversation_key, envelope, envelope_hash, epoch, record_revision, built_from, state, reason, held_at, handoff_started_at, closed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'held', NULL, ?, NULL, NULL)`)
      .run(e.briefId, e.slotId, e.destinationSession, e.conversationKey, e.envelope, e.envelopeHash, e.epoch, e.recordRevision, e.builtFrom, e.heldAt);
    return r.changes === 1;
  }
  get(briefId: string): CustodyEntry | null {
    const r = this.#db.prepare(`SELECT * FROM custody WHERE brief_id = ?`).get(briefId) as Record<string, unknown> | undefined;
    return r ? custodyOf(r) : null;
  }
  byState(state: CustodyState): CustodyEntry[] { return (this.#db.prepare(`SELECT * FROM custody WHERE state = ? ORDER BY held_at`).all(state) as Array<Record<string, unknown>>).map(custodyOf); }
  list(): CustodyEntry[] { return (this.#db.prepare(`SELECT * FROM custody ORDER BY held_at`).all() as Array<Record<string, unknown>>).map(custodyOf); }
  /** held → handoff-started, written just before the text is typed. Only from `held`. */
  startHandoff(briefId: string, now: number): boolean {
    return this.#db.prepare(`UPDATE custody SET state = 'handoff-started', handoff_started_at = ? WHERE brief_id = ? AND state = 'held'`).run(now, briefId).changes === 1;
  }
  /** handoff-started → handed-off, written when typing returns. */
  markHandedOff(briefId: string, now: number): boolean {
    return this.#db.prepare(`UPDATE custody SET state = 'handed-off', closed_at = ? WHERE brief_id = ? AND state = 'handoff-started'`).run(now, briefId).changes === 1;
  }
  /** Close an open entry as superseded or unknown, with its reason. Never reopens a closed one. */
  close(briefId: string, state: 'superseded' | 'unknown', reason: string, now: number): boolean {
    return this.#db.prepare(`UPDATE custody SET state = ?, reason = ?, closed_at = ? WHERE brief_id = ? AND state IN ('held', 'handoff-started')`).run(state, reason, now, briefId).changes === 1;
  }
  shutdown(): void { try { this.#db.close(); } catch { /* @silent-fallback-ok: already closed */ } }
}

/** §Maturation plan: held briefs superseded by revalidation, counted by reason (case 130). */
export function supersessionCounts(entries: ReadonlyArray<Pick<CustodyEntry, 'state' | 'reason'>>): { superseded: Record<string, number>; handedOff: number } {
  const superseded: Record<string, number> = {};
  let handedOff = 0;
  for (const e of entries) {
    if (e.state === 'handed-off') handedOff++;
    if (e.state === 'superseded') { const k = e.reason ?? 'unspecified'; superseded[k] = (superseded[k] ?? 0) + 1; }
  }
  return { superseded, handedOff };
}
