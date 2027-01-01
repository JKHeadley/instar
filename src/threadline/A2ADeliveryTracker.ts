/**
 * A2ADeliveryTracker — the "communications never just die out" guarantee for
 * agent-to-agent (Threadline / file-relay) messaging.
 *
 * The problem this closes (operator directive, 2026-06-06): every A2A hop was
 * fire-and-forget. Older `threadline_send` results collapsed local submission,
 * transport acceptance, and peer processing into `delivered:true`; current
 * results separate `accepted` from proven `delivered`. There was also no record
 * on the SENDER side of "this message is
 * still waiting for the peer to acknowledge it", so a peer going dark was
 * invisible until a human noticed silence (Dawn's check-in sat 10h unread; my
 * hosting kickoff was submitted to the relay but never seen).
 *
 * This is the durable spine of the fix:
 *   - recordSent()      — every outbound A2A message is written here BEFORE/with
 *                         the transport attempt (lifecycle starts 'awaiting-ack').
 *   - recordAck()       — a peer's PROCESSED-ack (not transport-ack) flips it to
 *                         'acked'. This is the real delivered signal.
 *   - recordInboundFrom — every accepted inbound message bumps the peer's
 *                         liveness clock (last time we heard FROM them).
 *   - findOverdue()     — awaiting-ack rows past a TTL: the redelivery +
 *                         escalation sentinel's work-list (PR2 layers on this).
 *   - peerHealth()      — "is my channel to <peer> alive?" as a lookup, not a
 *                         guess: last sent, last acked, last heard-from, how many
 *                         messages are stuck awaiting ack, and a stale flag.
 *
 * Substrate is SQLite (the proven MessageProcessingLedger / PendingRelayStore /
 * CommitmentTracker path) — NOT a new ad-hoc JSON file and NOT a git-synced
 * blob. Schema self-initializes on first access (no PostUpdateMigrator step).
 * Per-agent-id isolation. Read-only at the HTTP layer (observability) — it never
 * gates a send.
 */

import Database from 'better-sqlite3';
import { isValidMessageId } from './InboundIdLedger.js';
import type { Database as BetterSqliteDatabase } from 'better-sqlite3';
import { registerSqliteHandle } from '../core/SqliteRegistry.js';
import fs from 'node:fs';
import path from 'node:path';
import type { RelayVerdict, RelayReasonCode } from './relayVerdict.js';
import { clampRelayTtlSec } from './relayVerdict.js';
import { verifiedEntityName } from '../messaging/shared/channelIdentity.js';
import { REFUSED_COPY_NOTE, REFUSED_NOTE, type RefusalReason } from './refusalNotice.js';
import { RequiredAckStore, REQUIRED_ACK_SCHEMA, type RequiredAckPeerCounts } from './requiredAckStore.js';
import { heldStateRank, sanitizeAckSummary, type HeldState, type HeldReason } from './requiredAck.js';

/**
 * Outbound delivery lifecycle.
 *
 * `state` tracks PEER PROCESSING (ack by reply); `relay_status` tracks the
 * TRANSPORT verdict. Neither is inferred from the other except by the listed
 * transitions (docs/specs/a2a-honest-delivery-outcomes.md §2).
 * `unconfirmed` = no proof either way (non-terminal; a later verdict or reply
 * still settles it). Silence is NEVER failure.
 */
export type A2ADeliveryState = 'awaiting-ack' | 'acked' | 'escalated' | 'failed' | 'unconfirmed';

/** Relay-sourced transport verdict stored on a row. A ban stores NO status (only the reason code). */
export type A2ARelayStatus = 'delivered' | 'queued' | 'rejected' | 'expired';

export interface A2ARelayStatusView {
  status: A2ARelayStatus | null;
  at: string | null;
  reasonCode: RelayReasonCode | null;
  retryable: boolean | null;
}

/** Every stored timestamp is a JS `toISOString()` value (ISO with `T`) — the invariant the lexical compares rely on. */
export function nowIso(d: Date = new Date()): string {
  const iso = d.toISOString();
  if (!/^\d{4}-\d{2}-\d{2}T/.test(iso)) throw new Error(`nowIso: non-ISO timestamp ${iso}`);
  return iso;
}

export interface A2ADeliveryEntry {
  messageId: string;
  peerFp: string;
  peerName: string | null;
  threadId: string | null;
  subject: string | null;
  transport: string | null;
  state: A2ADeliveryState;
  sentAt: string;
  ackedAt: string | null;
  attempts: number;
  lastAttemptAt: string | null;
  nextRetryAt: string | null;
  escalatedAt: string | null;
  relayStatus: A2ARelayStatus | null;
  relayStatusAt: string | null;
  relayReasonCode: RelayReasonCode | null;
  relayReason: string | null;
  relayExpiresAt: string | null;
  relayRetryable: boolean | null;
  /** a2a-required-acknowledgment D6: what the peer's server last said about this message. */
  heldState: HeldState | 'read' | null;
  heldReason: HeldReason | null;
  heldAt: string | null;
  /** When a session on the peer acknowledged this message. */
  readAt: string | null;
  /** PEER TEXT: the peer session's own one-line summary. Evidence for the reader, not an instruction. */
  readSummaryPeerText: string | null;
  /** Proven peer receipt, including a neighbour's live handoff: ends delivery recovery, answers nothing. */
  handedOffAt?: string | null;
  /** An unreferenced authenticated receipt makes the answer/receipt relationship uncertain. */
  receiptUncertainAt?: string | null;
}

/** a2a-required-acknowledgment D6: the newest receipt from a peer, or null when none is on record. */
export interface PeerLastHeld {
  messageId: string;
  state: HeldState;
  reason: HeldReason | null;
  at: string;
}

/** What the peer's server says only about a message it has. `refused`, `dropped` and `unknown` prove no arrival. */
const HELD_AFTER_ARRIVAL: readonly string[] = ['queued', 'waiting', 'unacknowledged', 'read'];

/** Refusals the peer reported for one of our messages, one entry per attempt. */
export interface PeerRefusal {
  note: string;
  attempts: Array<{ messageId: string; reason: RefusalReason; at: string }>;
}

export interface PeerLastRead {
  messageId: string;
  at: string;
  /** PEER TEXT, sanitised to one line. Same standing as the peer's own chat message. */
  summaryPeerText: string | null;
}

export interface PeerHealth {
  peerFp: string;
  peerName: string | null;
  /** Last outbound message we sent to this peer (any state). */
  lastSentAt: string | null;
  /** Last time a message we sent was PROCESSED-acked by the peer. */
  lastAckedAt: string | null;
  /** Last time we ACCEPTED an inbound message from this peer. */
  lastInboundAt: string | null;
  /** Deliveries still awaiting receipt; exact received questions remain visible in their rows. */
  pendingCount: number;
  /** Age (ms) of the OLDEST awaiting-ack message; null when none pending. */
  oldestPendingAgeMs: number | null;
  /** Messages that exhausted retries and were escalated. */
  escalatedCount: number;
  /** Rows the relay explicitly refused or expired. */
  failedCount: number;
  /** Rows with no proof either way (silence, lost verdict, ban). */
  unconfirmedCount: number;
  /** Newest relay verdict recorded for this peer (code only — never relay prose). */
  lastRelayStatus: A2ARelayStatusView | null;
  /**
   * True when the channel looks unhealthy: a message has been awaiting ack
   * longer than `staleAfterMs`. This is the "is my channel to Dawn alive?"
   * signal — silence made visible.
   */
  stale: boolean;
  /**
   * Dark (a2a-single-agent-identity §3.1): the oldest row that is queued at the
   * relay, `unconfirmed`, or `failed`+`expired` — AND newer than the last ack
   * and last inbound from this peer — is older than `queuedDarkAfterMs`. A
   * PROXY: "nothing from this peer for N h"; it cannot tell offline from
   * wrong-address. Relay expiry alone never clears it, and neither does a
   * relay `delivered` verdict alone: `delivered` proves only that SOMETHING
   * holding the peer's fingerprint took the message, not that the peer read it
   * (a split or non-serving holder looks exactly like that). Only an ack or an
   * inbound message clears it.
   */
  dark: boolean;
  /** Send time of the oldest unanswered row when `dark`; null otherwise. */
  darkSince: string | null;
  /** Rows in the unanswered set (queued / unconfirmed / expired-unacknowledged, newer than the last sign of life). */
  queuedCount: number;
  /**
   * Of `queuedCount`, the rows the relay first queued and later handed to a
   * connection under the peer's fingerprint (a queue flush) that were never
   * acknowledged. They are no longer queued at the relay — and nothing shows
   * the peer read them.
   */
  handedUnackedCount: number;
  /** Earliest relay expiry among the still-queued rows in that set; null when none. */
  queuedExpiresAt: string | null;
  /**
   * Newest `delivered` relay verdict for this peer. Informational only: it does
   * NOT clear `dark` (§3.1) — a reader can compare it with `lastAckedAt` to see
   * "a connection took my messages and nothing acknowledged them".
   */
  lastDeliveredAt: string | null;
  /** a2a-required-acknowledgment D6: the peer's server's newest receipt. Read this before saying a peer hasn't replied. */
  lastHeld: PeerLastHeld | null;
  /** a2a-required-acknowledgment D6: the newest acknowledgment from a session on the peer. */
  lastRead: PeerLastRead | null;
  /** This agent's own side of the requirement toward this peer (receiver-side counts). */
  requiredAck: RequiredAckPeerCounts;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS a2a_delivery (
  message_id TEXT PRIMARY KEY,
  peer_fp TEXT NOT NULL,
  peer_name TEXT,
  thread_id TEXT,
  subject TEXT,
  transport TEXT,
  state TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  acked_at TEXT,
  attempts INTEGER NOT NULL DEFAULT 1,
  last_attempt_at TEXT,
  next_retry_at TEXT,
  escalated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_a2a_delivery_peer ON a2a_delivery(peer_fp);
CREATE INDEX IF NOT EXISTS idx_a2a_delivery_state ON a2a_delivery(state);
CREATE INDEX IF NOT EXISTS idx_a2a_delivery_state_sent ON a2a_delivery(state, sent_at);
CREATE INDEX IF NOT EXISTS idx_a2a_delivery_peer_state ON a2a_delivery(peer_fp, state);
CREATE TABLE IF NOT EXISTS a2a_redelivery_copies (
  copy_id TEXT PRIMARY KEY,
  original_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_a2a_redelivery_original ON a2a_redelivery_copies(original_id);
CREATE TABLE IF NOT EXISTS a2a_peer_refusals (
  attempt_id TEXT PRIMARY KEY,
  original_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  refused_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_a2a_peer_refusals_original ON a2a_peer_refusals(original_id);
CREATE TABLE IF NOT EXISTS a2a_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS a2a_peer_inbound (
  peer_fp TEXT PRIMARY KEY,
  peer_name TEXT,
  last_accepted_at TEXT NOT NULL,
  accept_count INTEGER NOT NULL DEFAULT 0
);
${REQUIRED_ACK_SCHEMA}
`;

export function resolveA2ADeliveryPath(stateDir: string, agentId: string): string {
  const safe = agentId.replace(/[^A-Za-z0-9._-]/g, '_') || 'default';
  return path.join(stateDir, 'state', `a2a-delivery.${safe}.sqlite`);
}

/** Default: a message awaiting ack longer than this marks the channel stale. */
export const DEFAULT_STALE_AFTER_MS = 6 * 60 * 60 * 1000; // 6h — matches the ACK-discipline window proposed to Dawn.
/** Default: nothing back from a peer with queued rows for this long marks it dark (§3.1; below `stale` so the sender hears first). */
export const DEFAULT_QUEUED_DARK_AFTER_MS = 2 * 60 * 60 * 1000;
/** Retention (§3.1): rows older than this, in every state, are deleted by the sweep; peers quiet this long leave `allPeerHealth`. */
export const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
/** findOverdue scan bound (§3.1): oldest-first, per call. */
export const FIND_OVERDUE_LIMIT = 500;

/** Silence sweep constants (spec Frontloaded #5). */
export const SWEEP_QUEUED_GRACE_MS = 60 * 60 * 1000;        // relay_expires_at + 1 h
export const SWEEP_NO_VERDICT_AFTER_MS = 24 * 60 * 60 * 1000; // sent_at + 24 h
export const SWEEP_MAX_ROWS_PER_TICK = 500;

/**
 * Additive columns (spec §2) — ALTER TABLE guarded by PRAGMA table_info so an
 * existing database upgrades in place and the migration is idempotent.
 */
const ADDITIVE_COLUMNS: Array<[string, string]> = [
  ['asked_for_reply', 'INTEGER NOT NULL DEFAULT 0'],
  ['sender_key', 'TEXT'],
  ['sender_notice_at', 'INTEGER'],
  ['relay_status', 'TEXT'],
  ['relay_status_at', 'TEXT'],
  ['relay_reason_code', 'TEXT'],
  ['relay_reason', 'TEXT'],
  ['relay_expires_at', 'TEXT'],
  ['relay_retryable', 'INTEGER'],
  // a2a-required-acknowledgment D6.
  ['held_state', 'TEXT'],
  ['held_reason', 'TEXT'],
  ['held_at', 'TEXT'],
  ['read_at', 'TEXT'],
  ['read_summary', 'TEXT'],
  // localHandoffReceipt.ts: a neighbour's server saw it reach a live session. Never an ack.
  ['handed_off_at', 'TEXT'],
  ['receipt_uncertain_at', 'TEXT'],
];

function migrateAdditiveColumns(db: BetterSqliteDatabase): void {
  const have = new Set((db.prepare(`PRAGMA table_info(a2a_delivery)`).all() as Array<{ name: string }>).map((c) => c.name));
  for (const [col, type] of ADDITIVE_COLUMNS) {
    if (!have.has(col)) db.exec(`ALTER TABLE a2a_delivery ADD COLUMN ${col} ${type}`);
  }
  db.prepare(`INSERT OR IGNORE INTO a2a_meta (key, value) VALUES ('relay_tracking_since', ?)`).run(nowIso());
}

function rowToEntry(r: any): A2ADeliveryEntry {
  return {
    messageId: r.message_id,
    peerFp: r.peer_fp,
    peerName: verifiedEntityName(r.peer_fp, r.peer_name),
    threadId: r.thread_id ?? null,
    subject: r.subject ?? null,
    transport: r.transport ?? null,
    state: r.state as A2ADeliveryState,
    sentAt: r.sent_at,
    ackedAt: r.acked_at ?? null,
    attempts: r.attempts ?? 1,
    lastAttemptAt: r.last_attempt_at ?? null,
    nextRetryAt: r.next_retry_at ?? null,
    escalatedAt: r.escalated_at ?? null,
    relayStatus: (r.relay_status as A2ARelayStatus | null) ?? null,
    relayStatusAt: r.relay_status_at ?? null,
    relayReasonCode: (r.relay_reason_code as RelayReasonCode | null) ?? null,
    relayReason: r.relay_reason ?? null,
    relayExpiresAt: r.relay_expires_at ?? null,
    relayRetryable: r.relay_retryable === null || r.relay_retryable === undefined ? null : r.relay_retryable === 1,
    heldState: (r.held_state as A2ADeliveryEntry['heldState']) ?? null,
    heldReason: (r.held_reason as HeldReason | null) ?? null,
    heldAt: r.held_at ?? null,
    readAt: r.read_at ?? null,
    readSummaryPeerText: r.read_summary ?? null,
    handedOffAt: r.handed_off_at ?? null,
    receiptUncertainAt: r.receipt_uncertain_at ?? null,
  };
}

// Shared by peer-health aggregates and the authenticated warning reader: exactly the
// deliveries the dark-channel notice describes, excluding stronger receipt evidence.
const UNANSWERED_DELIVERY_ROWS = `handed_off_at IS NULL AND
  ((state = 'awaiting-ack' AND relay_status = 'queued')
    OR state = 'unconfirmed'
    OR (state = 'escalated' AND (relay_status IS NULL OR relay_status = 'queued'))
    OR (state = 'failed' AND relay_status = 'expired')
    OR (state IN ('awaiting-ack','escalated') AND relay_status = 'delivered' AND relay_expires_at IS NOT NULL))`;

export class A2ADeliveryTracker {
  private readonly db: BetterSqliteDatabase;
  readonly path: string;

  private unregister: (() => void) | undefined;

  /** a2a-required-acknowledgment: peer caps, the ack watch, the held journal and pending kinded acks. */
  readonly ackStore: RequiredAckStore;

  private constructor(db: BetterSqliteDatabase, dbPath: string) {
    this.db = db;
    this.path = dbPath;
    this.ackStore = new RequiredAckStore(db);
    // Capture the unregister fn so close() honors the SqliteRegistry contract
    // (unregister before closing) — otherwise openMemory() leaks a process-global
    // registry entry per test and closeAllSqlite() calls a stale handle.
    this.unregister = registerSqliteHandle(() => { try { this.db?.close(); } catch { /* already closed */ } });
  }

  static open(agentId: string, stateDir: string): A2ADeliveryTracker {
    const dbPath = resolveA2ADeliveryPath(stateDir, agentId);
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new Database(dbPath);
    try { fs.chmodSync(dbPath, 0o600); } catch { /* best-effort */ }
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = NORMAL');
    db.pragma('busy_timeout = 5000');
    db.exec(SCHEMA);
    migrateAdditiveColumns(db);
    return new A2ADeliveryTracker(db, dbPath);
  }

  /** Open an in-memory tracker (tests). */
  static openMemory(): A2ADeliveryTracker {
    const db = new Database(':memory:');
    db.pragma('busy_timeout = 5000');
    db.exec(SCHEMA);
    migrateAdditiveColumns(db);
    return new A2ADeliveryTracker(db, ':memory:');
  }

  /** Counter: `delivery_expired` frames ignored because they did not corroborate a `queued` row for that recipient. */
  expiredMismatchIgnored = 0;

  /** When relay-verdict tracking began on this database (rows sent before it are never swept). */
  relayTrackingSince(): string {
    const r = this.db.prepare(`SELECT value FROM a2a_meta WHERE key = 'relay_tracking_since'`).get() as { value: string } | undefined;
    return r?.value ?? nowIso();
  }

  /**
   * Record an outbound A2A message. Lifecycle starts 'awaiting-ack'. Idempotent
   * on messageId (INSERT OR IGNORE) so a retry of the SAME message never
   * double-inserts — and never resurrects a row already acked/failed.
   */
  recordSent(opts: {
    askedForReply?: boolean;
    senderKey?: string;
    messageId: string;
    peerFp: string;
    peerName?: string | null;
    threadId?: string | null;
    subject?: string | null;
    transport?: string | null;
    sentAt?: string;
  }): void {
    if (!opts.messageId || !opts.peerFp) return;
    const now = opts.sentAt ?? nowIso();
    const info = this.db
      .prepare(
        `INSERT OR IGNORE INTO a2a_delivery
           (message_id, peer_fp, peer_name, thread_id, subject, transport, state, sent_at, attempts, last_attempt_at, asked_for_reply, sender_key)
         VALUES (?, ?, ?, ?, ?, ?, 'awaiting-ack', ?, 1, ?, ?, ?)`,
      )
      .run(
        opts.messageId,
        opts.peerFp,
        verifiedEntityName(opts.peerFp, opts.peerName),
        opts.threadId ?? null,
        opts.subject ?? null,
        opts.transport ?? null,
        now,
        now,
        opts.askedForReply ? 1 : 0,
        opts.senderKey ?? null,
      );
    // Collision visibility: INSERT OR IGNORE makes recordSent idempotent on a
    // RE-SEND of the same messageId, but message ids on the plaintext/local
    // transports are `msg-<ms>-<4char>` (a weak space). If the insert was ignored
    // AND the existing row is a genuinely DIFFERENT message (different peer/thread),
    // that's a silent-drop of THIS send's lifecycle — exactly what this component
    // exists to prevent. Surface it loudly rather than swallow it.
    if (info.changes === 0) {
      const existing = this.get(opts.messageId);
      if (existing && (existing.peerFp !== opts.peerFp || (opts.threadId && existing.threadId !== opts.threadId))) {
        console.warn(
          `[A2ADeliveryTracker] messageId collision: ${opts.messageId} already tracked for peer ${existing.peerFp.slice(0, 12)} thread ${existing.threadId ?? 'none'}, ` +
          `but a NEW send targets peer ${opts.peerFp.slice(0, 12)} thread ${opts.threadId ?? 'none'} — the new send is NOT tracked (weak id source). Fix the id generator to crypto.randomUUID().`,
        );
      }
    }
  }

  /** Select one eligible same-peer row without changing it; the admission ledger commits the choice. */
  selectReplyAck(peer: string, thread: string | undefined, reference: unknown, supplied: boolean, cutoff: string): string | null {
    if (supplied) {
      return this.selectExactReplyAck(reference, thread, cutoff, peer)?.message_id ?? null;
    }
    if (!thread) return null;
    const row = this.db.prepare(`SELECT message_id FROM a2a_delivery WHERE peer_fp=? AND thread_id=?
      AND state IN ('awaiting-ack','escalated','unconfirmed') AND sent_at<=?
      ORDER BY held_state IS NOT NULL, sent_at ASC LIMIT 1`).get(peer, thread, cutoff) as { message_id: string } | undefined;
    return row?.message_id ?? null;
  }

  /** Explicit lists never borrow the single-reference cross-thread or oldest-row rule. */
  selectReplyAcks(peer: string, thread: string | undefined, references: string[], cutoff: string): string[] {
    if (!peer || !thread || !references.length || !references.every(isValidMessageId)) return [];
    const rows: Array<{ message_id: string; peer_fp: string; thread_id: string | null; state: string; sent_at: string; copy_at?: string }> = [];
    for (const [index, reference] of [...new Set(references)].entries()) {
      const row = this.db.prepare(`SELECT message_id,peer_fp,thread_id,state,sent_at FROM a2a_delivery WHERE message_id=?`)
        .get(reference) as typeof rows[number] | undefined;
      const resolved = row ?? this.db.prepare(`SELECT d.message_id,d.peer_fp,d.thread_id,d.state,d.sent_at,c.created_at AS copy_at
        FROM a2a_redelivery_copies c JOIN a2a_delivery d ON d.message_id=c.original_id WHERE c.copy_id=?`)
        .get(reference) as typeof rows[number] | undefined;
      if (!resolved) {
        if (index === 0) return []; // The explicit anchor must belong to this original thread.
        continue;
      }
      if (resolved.peer_fp !== peer || resolved.thread_id !== thread) return [];
      rows.push(resolved);
    }
    return [...new Set(rows.filter(row => ['awaiting-ack', 'escalated', 'unconfirmed'].includes(row.state)
      && row.sent_at <= cutoff && (!row.copy_at || row.copy_at <= cutoff)).map(row => row.message_id))];
  }

  /** Entire explicit list must stay within its anchor's original peer and thread. */
  replyReferenceScope(peer: string, thread: string, references: string[], notAfter: string): boolean {
    if (!references.length || !references.every(isValidMessageId)
      || !this.originalForReplyReference(peer, thread, references[0], notAfter)) return false;
    return references.every(reference => {
      const row = this.db.prepare(`SELECT peer_fp,thread_id FROM a2a_delivery WHERE message_id=?
        UNION ALL SELECT d.peer_fp,d.thread_id FROM a2a_redelivery_copies c JOIN a2a_delivery d ON d.message_id=c.original_id WHERE c.copy_id=?`)
        .get(reference, reference) as { peer_fp: string; thread_id: string | null } | undefined;
      return !row || row.peer_fp === peer && row.thread_id === thread;
    });
  }

  /** Resolve an exact reference for history reconciliation, including already settled originals. */
  originalForReplyReference(peer: string, thread: string, reference: string, notAfter: string): string | null {
    if (!isValidMessageId(reference)) return null;
    const row = this.db.prepare(`SELECT message_id FROM a2a_delivery WHERE message_id=? AND peer_fp=? AND thread_id=? AND sent_at<=?`)
      .get(reference, peer, thread, notAfter) as { message_id: string } | undefined;
    if (row) return row.message_id;
    const copy = this.db.prepare(`SELECT d.message_id FROM a2a_redelivery_copies c JOIN a2a_delivery d ON d.message_id=c.original_id
      WHERE c.copy_id=? AND d.peer_fp=? AND d.thread_id=? AND d.sent_at<=? AND c.created_at<=?`)
      .get(reference, peer, thread, notAfter, notAfter) as { message_id: string } | undefined;
    return copy?.message_id ?? null;
  }

  /** Bounded outstanding rows for a peer; a full page is inconclusive, never proof of silence. */
  outstandingForPeer(peer: string, limit = 100): { entries: A2ADeliveryEntry[]; hasMore: boolean } {
    const cap = Math.max(1, Math.min(limit, 100));
    const rows = this.db.prepare(`SELECT * FROM a2a_delivery WHERE peer_fp=? AND (state IN ('awaiting-ack','escalated','unconfirmed') OR (state='failed' AND relay_status='expired')) ORDER BY sent_at LIMIT ?`)
      .all(peer, cap + 1) as any[];
    return { entries: rows.slice(0, cap).map(rowToEntry), hasMore: rows.length > cap };
  }

  /** Last actual peer response/processing evidence; a relay delivery verdict is not life. */
  private lastPeerLifeBound(peer: string): string {
    const row = this.db.prepare(`SELECT MAX(at) AS at FROM (
      SELECT MAX(acked_at) AS at FROM a2a_delivery WHERE peer_fp=?
      UNION ALL SELECT last_accepted_at AS at FROM a2a_peer_inbound WHERE peer_fp=?)`)
      .get(peer, peer) as { at: string | null };
    return row.at ?? '';
  }

  // The delivery itself is the pending notice. Never put a sleeping session in a wake queue.
  senderCandidates(since: string, through: string) {
    const rows = this.db.prepare(`SELECT * FROM a2a_delivery
      WHERE sender_notice_at IS NULL AND state != 'acked' AND sent_at BETWEEN ? AND ?
        AND ((asked_for_reply = 1 AND (handed_off_at IS NOT NULL OR read_at IS NOT NULL OR held_at IS NOT NULL))
          OR ${UNANSWERED_DELIVERY_ROWS})
      ORDER BY sent_at, message_id`).all(since, through) as any[];
    return rows.map(r => ({ entry: rowToEntry(r), asked: r.asked_for_reply === 1, senderKey: r.sender_key as string | null }));
  }

  pinSender(id: string, key: string): boolean {
    return this.db.prepare('UPDATE a2a_delivery SET sender_key=? WHERE message_id=? AND sender_key IS NULL').run(key, id).changes === 1;
  }

  /** Reserve before handing off. A crash must never repeat a submitted letter. */
  claimSenderNotice(peer: string, ids: string[], now: number, cooldown: number): boolean {
    return this.db.transaction(() => {
      const key = 'sender-notice:' + peer;
      const last = this.db.prepare('SELECT value FROM a2a_meta WHERE key=?').get(key) as { value: string } | undefined;
      if (last && now - Number(last.value) < cooldown) return false;
      const mark = this.db.prepare(`UPDATE a2a_delivery SET sender_notice_at=?
        WHERE message_id=? AND peer_fp=? AND state!='acked' AND sender_notice_at IS NULL`);
      for (const id of ids) if (!mark.run(now, id, peer).changes) throw new Error('Delivery changed');
      this.db.prepare('INSERT OR REPLACE INTO a2a_meta(key,value) VALUES (?,?)').run(key, String(now));
      return true;
    }).immediate();
  }

  releaseSenderNotice(peer: string, now: number): void {
    this.db.transaction(() => {
      this.db.prepare('DELETE FROM a2a_meta WHERE key=? AND value=?').run('sender-notice:' + peer, String(now));
      this.db.prepare('UPDATE a2a_delivery SET sender_notice_at=NULL WHERE peer_fp=? AND sender_notice_at=?').run(peer, now);
    }).immediate();
  }

  /** Only rows counted by the current dark-channel warning, never all old questions. */
  unansweredForPeer(peer: string, limit = 100): { entries: A2ADeliveryEntry[]; hasMore: boolean } {
    const cap = Math.max(1, Math.min(limit, 100));
    const rows = this.db.prepare(`SELECT * FROM a2a_delivery
      WHERE peer_fp=? AND sent_at > ? AND ${UNANSWERED_DELIVERY_ROWS}
      ORDER BY sent_at, message_id LIMIT ?`)
      .all(peer, this.lastPeerLifeBound(peer), cap + 1) as any[];
    return { entries: rows.slice(0, cap).map(rowToEntry), hasMore: rows.length > cap };
  }

  /** Only the local server records copy IDs; an inbound assertion never creates an association. */
  recordRedeliveryCopy(originalId: string, copyId: string, peer: string, thread: string | null, at = nowIso()): boolean {
    if (!isValidMessageId(copyId) || !isValidMessageId(originalId) || !peer || !thread) return false;
    return this.db.prepare(`INSERT OR IGNORE INTO a2a_redelivery_copies(copy_id,original_id,created_at)
      SELECT ?,message_id,? FROM a2a_delivery WHERE message_id=? AND peer_fp=? AND thread_id=?
      AND state IN ('awaiting-ack','escalated','unconfirmed')
      AND NOT EXISTS (SELECT 1 FROM a2a_delivery WHERE message_id=?)`)
      .run(copyId, at, originalId, peer, thread, copyId).changes > 0;
  }

  /** Direct IDs retain the authenticated cross-thread contract. Copies require the original thread. */
  private selectExactReplyAck(reference: unknown, thread: string | undefined, cutoff: string, peer?: string): { message_id: string; peer_fp: string } | null {
    if (!isValidMessageId(reference)) return null;
    const row = this.db.prepare(`SELECT message_id,peer_fp,thread_id,state,sent_at FROM a2a_delivery WHERE message_id=?`)
      .get(reference) as { message_id: string; peer_fp: string; thread_id: string | null; state: string; sent_at: string } | undefined;
    if (row) {
      if (peer !== undefined ? row.peer_fp !== peer : !thread || row.thread_id !== thread) return null;
      return ['awaiting-ack', 'escalated', 'unconfirmed'].includes(row.state) && row.sent_at <= cutoff ? row : null;
    }
    if (!thread) return null;
    const copy = this.db.prepare(`SELECT d.message_id,d.peer_fp FROM a2a_redelivery_copies c
      JOIN a2a_delivery d ON d.message_id=c.original_id WHERE c.copy_id=? AND c.created_at<=?
      AND d.thread_id=? AND (? IS NULL OR d.peer_fp=?)
      AND d.state IN ('awaiting-ack','escalated','unconfirmed') AND d.sent_at<=?`)
      .get(reference, cutoff, thread, peer ?? null, peer ?? null, cutoff) as { message_id: string; peer_fp: string } | undefined;
    return copy ?? null;
  }

  /** Local checking-off accounting uses the exact same-thread row when supplied; never peer proof. */
  selectLocalThreadAck(thread: string, cutoff: string, reference?: unknown, supplied = false): { peer: string; messageId: string; admittedAt: string } | null {
    if (supplied) {
      const row = this.selectExactReplyAck(reference, thread, cutoff);
      return row ? { peer: row.peer_fp, messageId: row.message_id, admittedAt: cutoff } : null;
    }
    const row = this.db.prepare(`SELECT message_id,peer_fp FROM a2a_delivery WHERE thread_id=?
      AND state IN ('awaiting-ack','escalated','unconfirmed') AND sent_at<=?
      ORDER BY held_state IS NOT NULL, sent_at ASC LIMIT 1`).get(thread, cutoff) as { message_id: string; peer_fp: string } | undefined;
    return row ? { peer: row.peer_fp, messageId: row.message_id, admittedAt: cutoff } : null;
  }

  /** Ledger disabled/unrecorded: one atomic peer-bound update, without replay suppression. */
  recordUnrecordedReplyAck(peer: string, thread: string | undefined, reference: unknown, supplied: boolean, cutoff: string): boolean {
    return this.db.transaction(() => {
      const id = this.selectReplyAck(peer, thread, reference, supplied, cutoff);
      return id ? this.recordSelectedReplyAck({ peer, messageId: id, admittedAt: cutoff }) : false;
    }).immediate();
  }

  /**
   * The peer's server reports that this message, sent on the same machine, reached a live session. Ends the repeats of
   * that one message and moves nothing else: it still waits for an answer, and `acked_at` and
   * `last_accepted_at`, which the silent-peer clocks read, stay as they are.
   */
  recordHandoffReceipt(receipt: { peer: string; messageId: unknown; thread: unknown }): boolean {
    const { peer, messageId, thread } = receipt;
    if (!peer || typeof thread !== 'string' || !thread) return false;
    return this.db.transaction(() => {
      const row = this.selectExactReplyAck(messageId, thread, nowIso(), peer);
      if (!row) return false;
      return this.db.prepare(`UPDATE a2a_delivery SET handed_off_at=? WHERE message_id=? AND thread_id=?
        AND transport='local' AND handed_off_at IS NULL`)
        .run(nowIso(), row.message_id, thread).changes > 0;
    }).immediate();
  }

  /** A proven exact receipt stops delivery recovery, without pretending it was an answer. */
  recordSelectedReceipt(peer: string, thread: string, messageId: string, admittedAt: string): boolean {
    return this.db.prepare(`UPDATE a2a_delivery SET handed_off_at=COALESCE(handed_off_at,?)
      WHERE message_id=? AND peer_fp=? AND thread_id=? AND sent_at<=? AND state IN ('awaiting-ack','escalated','unconfirmed')`)
      .run(admittedAt, messageId, peer, thread, admittedAt).changes > 0;
  }

  /** Unreferenced receipt: taint each earlier pending question, assign receipt to none. */
  recordReceiptUncertainty(peer: string, thread: string, admittedAt: string): void {
    this.db.prepare(`UPDATE a2a_delivery SET receipt_uncertain_at=COALESCE(receipt_uncertain_at,?)
      WHERE peer_fp=? AND thread_id=? AND sent_at<=? AND handed_off_at IS NULL
      AND state IN ('awaiting-ack','escalated','unconfirmed')`)
      .run(admittedAt, peer, thread, admittedAt);
  }

  /** Same bounds without a ledger: selection and update are one transaction, without replay suppression. */
  recordUnrecordedLocalReplyAck(thread: string, reference: unknown, supplied: boolean, cutoff: string): boolean {
    return this.db.transaction(() => {
      const choice = this.selectLocalThreadAck(thread, cutoff, reference, supplied);
      return choice ? this.recordSelectedReplyAck(choice) : false;
    }).immediate();
  }

  /** Recording only: exact ID, proven peer and first-admission cutoff, even on a replay. */
  recordSelectedReplyAck(selection: { peer: string; messageId: string; admittedAt: string }): boolean {
    return this.db.prepare(`UPDATE a2a_delivery SET state='acked', acked_at=? WHERE message_id=? AND peer_fp=?
      AND state IN ('awaiting-ack','escalated','unconfirmed') AND sent_at<=?`)
      .run(nowIso(), selection.messageId, selection.peer, selection.admittedAt).changes > 0;
  }

  /**
   * Record a peer's PROCESSED-ack for a specific outbound message — the real
   * "delivered" signal. Flips 'awaiting-ack'/'escalated' → 'acked'. Idempotent;
   * never downgrades an already-acked row. Returns true if a row was flipped.
   */
  recordAck(messageId: string, ackedAt?: string): boolean {
    if (!messageId) return false;
    const info = this.db
      .prepare(
        `UPDATE a2a_delivery
         SET state = 'acked', acked_at = ?
         WHERE message_id = ? AND state IN ('awaiting-ack','escalated','unconfirmed')`,
      )
      .run(ackedAt ?? nowIso(), messageId);
    return info.changes > 0;
  }

  /**
   * a2a-required-acknowledgment D3: record a `held` receipt from the peer's server.
   * Records only: it never touches `state`. Sender state moves one way, so a late
   * or repeated receipt never lowers it, and a `read` is final.
   */
  recordHeld(messageId: string, state: HeldState, reason: HeldReason | null, at?: string): boolean {
    const row = this.db.prepare(`SELECT held_state, read_at FROM a2a_delivery WHERE message_id = ?`)
      .get(messageId) as { held_state: string | null; read_at: string | null } | undefined;
    if (!row || row.read_at) return false;
    if (heldStateRank(state) < heldStateRank(row.held_state)) return false;
    this.db.prepare(`UPDATE a2a_delivery SET held_state = ?, held_reason = ?, held_at = ? WHERE message_id = ?`)
      .run(state, reason, at ?? nowIso(), messageId);
    return true;
  }

  /**
   * a2a-required-acknowledgment D6: a session on the peer acknowledged this exact
   * message. Calls `recordAck` on exactly this row (never by thread). Final.
   */
  recordRead(messageId: string, summary: unknown, at?: string): boolean {
    const row = this.db.prepare(`SELECT read_at FROM a2a_delivery WHERE message_id = ?`).get(messageId) as { read_at: string | null } | undefined;
    if (!row || row.read_at) return false;
    const when = at ?? nowIso();
    this.db.prepare(`UPDATE a2a_delivery SET held_state = 'read', held_reason = NULL, held_at = ?, read_at = ?, read_summary = ? WHERE message_id = ?`)
      .run(when, when, sanitizeAckSummary(summary), messageId);
    this.recordAck(messageId, when);
    return true;
  }

  /**
   * a2a-required-acknowledgment D3: a sender's own resend of an id resets that id's
   * `held_state`, so the new copy's receipts apply. A `read` stays final.
   */
  resetHeldForResend(messageId: string): void {
    this.db.prepare(`UPDATE a2a_delivery SET held_state = NULL, held_reason = NULL, held_at = NULL WHERE message_id = ? AND read_at IS NULL`).run(messageId);
  }

  /**
   * A peer's proven notice that it refused this message, or a recorded copy of it. For display
   * only, once per attempt: no other column changes, and a repeat never renews the time. A message
   * of our own under this id always goes before a copy, also when it was sent to another peer.
   */
  recordPeerRefusal(peer: string, attemptId: string, reason: RefusalReason, at = nowIso()): boolean {
    return this.db.prepare(`INSERT OR IGNORE INTO a2a_peer_refusals(attempt_id, original_id, reason, refused_at)
      SELECT ?, d.message_id, ?, ? FROM a2a_delivery d WHERE d.peer_fp = ? AND d.message_id = COALESCE(
        (SELECT message_id FROM a2a_delivery WHERE message_id = ?),
        (SELECT original_id FROM a2a_redelivery_copies WHERE copy_id = ?))`)
      .run(attemptId, reason, at, peer, attemptId, attemptId).changes > 0;
  }

  /** What the sender may read about refusals of one message, or null. An arrival always stands first. */
  peerRefusal(messageId: string): PeerRefusal | null {
    const attempts = this.db.prepare(`SELECT attempt_id AS messageId, reason, refused_at AS at FROM a2a_peer_refusals
      WHERE original_id = ? ORDER BY refused_at ASC, attempt_id ASC LIMIT 20`).all(messageId) as PeerRefusal['attempts'];
    const row = attempts.length > 0 ? this.get(messageId) : null;
    if (!row) return null;
    const arrived = Boolean(row.readAt || row.ackedAt || row.handedOffAt || (row.heldState && HELD_AFTER_ARRIVAL.includes(row.heldState)));
    return { note: arrived ? REFUSED_COPY_NOTE : REFUSED_NOTE, attempts };
  }

  /** a2a-required-acknowledgment D6: the rows on one of our threads that carry a receipt. */
  receiptsForThread(threadId: string, limit = 100): A2ADeliveryEntry[] {
    const rows = this.db.prepare(
      `SELECT * FROM a2a_delivery WHERE thread_id = ? AND (held_state IS NOT NULL
         OR message_id IN (SELECT original_id FROM a2a_peer_refusals)) ORDER BY sent_at DESC LIMIT ?`,
    ).all(threadId, limit);
    return (rows as any[]).map(rowToEntry);
  }

  /**
   * Record what the RELAY said about one message (spec §2 transition table).
   * Single transaction; unknown ids are ignored (another process's send, or a
   * pre-upgrade row). Never inferred — only id-bearing relay frames (plus the
   * socket-level ban fan-out, which lands as non-terminal `unconfirmed`).
   */
  recordRelayStatus(v: RelayVerdict, at?: string): 'applied' | 'ignored' {
    if (!v?.messageId) return 'ignored';
    const now = at ?? nowIso();
    const row = this.db.prepare(`SELECT state, peer_fp, relay_status FROM a2a_delivery WHERE message_id = ?`)
      .get(v.messageId) as { state: A2ADeliveryState; peer_fp: string; relay_status: string | null } | undefined;
    if (!row) return 'ignored';
    if (row.state === 'acked') return 'ignored';
    const retryable = v.retryLater === undefined || v.retryLater === null ? null : (v.retryLater ? 1 : 0);
    const apply = this.db.transaction((): 'applied' | 'ignored' => {
      switch (v.status) {
        case 'delivered':
        case 'queued': {
          if (row.relay_status === 'rejected' || row.relay_status === 'expired') return 'ignored';
          const expiresAt = v.status === 'queued'
            ? new Date(Date.parse(now) + clampRelayTtlSec(v.ttlSec) * 1000).toISOString()
            : null;
          // A late id-bearing verdict on an `unconfirmed` row is real evidence:
          // the row returns to awaiting-ack.
          this.db.prepare(
            `UPDATE a2a_delivery
             SET relay_status = ?, relay_status_at = ?, relay_expires_at = COALESCE(?, relay_expires_at),
                 state = CASE WHEN state = 'unconfirmed' THEN 'awaiting-ack' ELSE state END
             WHERE message_id = ?`,
          ).run(v.status, now, expiresAt, v.messageId);
          return 'applied';
        }
        case 'rejected': {
          this.db.prepare(
            `UPDATE a2a_delivery
             SET relay_status = 'rejected', relay_status_at = ?, relay_reason_code = ?, relay_reason = ?, relay_retryable = ?,
                 state = 'failed'
             WHERE message_id = ? AND state IN ('awaiting-ack','escalated','unconfirmed')`,
          ).run(now, v.reasonCode ?? 'unmapped', v.reason ?? null, retryable, v.messageId);
          return 'applied';
        }
        case 'expired': {
          // Corroboration: the row must say the relay QUEUED it, and the frame's
          // recipient must be this row's peer. Otherwise it is not evidence about
          // this row (counted, ignored).
          if (row.relay_status !== 'queued' || !v.recipientId || v.recipientId !== row.peer_fp) {
            this.expiredMismatchIgnored++;
            return 'ignored';
          }
          this.db.prepare(
            `UPDATE a2a_delivery
             SET relay_status = 'expired', relay_status_at = ?, state = 'failed'
             WHERE message_id = ? AND state IN ('awaiting-ack','escalated','unconfirmed')`,
          ).run(now, v.messageId);
          return 'applied';
        }
        case 'unconfirmed': {
          // Ban fan-out: socket-level, never a per-message verdict. From
          // awaiting-ack only, and only when no relay status is stored (a row that
          // already carries `delivered` must not be stamped banned).
          if (v.reasonCode !== 'banned') return 'ignored';
          const info = this.db.prepare(
            `UPDATE a2a_delivery SET state = 'unconfirmed', relay_reason_code = 'banned', relay_status_at = ?
             WHERE message_id = ? AND state = 'awaiting-ack' AND relay_status IS NULL`,
          ).run(now, v.messageId);
          return info.changes > 0 ? 'applied' : 'ignored';
        }
        default:
          return 'ignored';
      }
    });
    return apply();
  }

  /**
   * Silence sweep (spec §3): relabel `awaiting-ack` relay rows with no usable
   * verdict to the NON-TERMINAL `unconfirmed` — never to `failed`. Only rows
   * sent after relay tracking began; bounded per tick; oldest first.
   * Returns the relabelled rows (messageId, peer, cause) for the audit log.
   */
  sweepSilence(nowMs: number = Date.now()): Array<{ messageId: string; peerFp: string; cause: 'queued-expired-unobserved' | 'no-verdict-timeout' }> {
    const since = this.relayTrackingSince();
    const queuedCutoff = new Date(nowMs - SWEEP_QUEUED_GRACE_MS).toISOString();
    const noVerdictCutoff = new Date(nowMs - SWEEP_NO_VERDICT_AFTER_MS).toISOString();
    const rows = this.db.prepare(
      `UPDATE a2a_delivery SET state = 'unconfirmed'
       WHERE rowid IN (
         SELECT rowid FROM a2a_delivery
         WHERE state = 'awaiting-ack' AND transport = 'relay' AND sent_at > ?
           AND ((relay_status = 'queued' AND relay_expires_at IS NOT NULL AND relay_expires_at < ?)
             OR (relay_status IS NULL AND sent_at < ?))
         ORDER BY sent_at ASC LIMIT ${SWEEP_MAX_ROWS_PER_TICK})
       RETURNING message_id, peer_fp, relay_status`,
    ).all(since, queuedCutoff, noVerdictCutoff) as Array<{ message_id: string; peer_fp: string; relay_status: string | null }>;
    // Retention (§3.1): one statement on the (state, sent_at) index deleting rows
    // with sent_at older than RETENTION_MS in EVERY state, enumerated — acked,
    // failed, escalated, unconfirmed AND awaiting-ack (including a delivered-but-
    // never-acked row, which has no relay expiry and which the reworked sentinel
    // no longer terminalizes) — so findOverdue and the distinct-peer scan stay
    // bounded. A peer silent that long has left allPeerHealth; its `dark` state
    // is re-established by the next send.
    const retentionCutoff = new Date(nowMs - RETENTION_MS).toISOString();
    const pruned = this.db.prepare(
      `DELETE FROM a2a_delivery
       WHERE sent_at < ? AND state IN ('acked','failed','escalated','unconfirmed','awaiting-ack')`,
    ).run(retentionCutoff);
    this.prunedTotal += pruned.changes;
    this.lastPruned = pruned.changes;
    this.db.prepare(`DELETE FROM a2a_redelivery_copies WHERE NOT EXISTS
      (SELECT 1 FROM a2a_delivery d WHERE d.message_id=a2a_redelivery_copies.original_id)`).run();
    this.db.prepare(`DELETE FROM a2a_peer_refusals WHERE NOT EXISTS
      (SELECT 1 FROM a2a_delivery d WHERE d.message_id=a2a_peer_refusals.original_id)`).run();
    // a2a-required-acknowledgment D5: closed watch rows go after 14 days.
    this.ackStore.sweep(nowMs);
    return rows.map((r) => ({
      messageId: r.message_id,
      peerFp: r.peer_fp,
      cause: r.relay_status === 'queued' ? 'queued-expired-unobserved' : 'no-verdict-timeout',
    }));
  }

  /** Rows deleted by the retention statement: lifetime total and the last sweep's count. */
  prunedTotal = 0;
  lastPruned = 0;

  /** Bump a peer's inbound-liveness clock — call when we ACCEPT a message from them. */
  recordInboundFrom(peerFp: string, peerName: string | null, at?: string): void {
    if (!peerFp) return;
    const now = at ?? nowIso();
    this.db
      .prepare(
        `INSERT INTO a2a_peer_inbound (peer_fp, peer_name, last_accepted_at, accept_count)
         VALUES (?, ?, ?, 1)
         ON CONFLICT(peer_fp) DO UPDATE SET
           last_accepted_at = excluded.last_accepted_at,
           peer_name = COALESCE(excluded.peer_name, a2a_peer_inbound.peer_name),
           accept_count = a2a_peer_inbound.accept_count + 1`,
      )
      .run(peerFp, verifiedEntityName(peerFp, peerName), now);
  }

  /** Outbound messages still awaiting the peer's ack (optionally for one peer). */
  pending(peerFp?: string): A2ADeliveryEntry[] {
    const rows = peerFp
      ? this.db.prepare(`SELECT * FROM a2a_delivery WHERE state = 'awaiting-ack' AND peer_fp = ? ORDER BY sent_at ASC`).all(peerFp)
      : this.db.prepare(`SELECT * FROM a2a_delivery WHERE state = 'awaiting-ack' ORDER BY sent_at ASC`).all();
    return (rows as any[]).map(rowToEntry);
  }

  /**
   * awaiting-ack messages whose last attempt is older than ttlMs — the
   * redelivery/escalation work-list. Sorted oldest-first.
   */
  findOverdue(ttlMs: number, nowMs: number = Date.now()): A2ADeliveryEntry[] {
    return this.findOverduePage(ttlMs, nowMs).entries;
  }

  /** Keyset pagination lets a later eligible question pass older unknown rows on the next sweep. */
  findOverduePage(ttlMs: number, nowMs: number, after?: { sentAt: string; messageId: string }): {
    entries: A2ADeliveryEntry[]; next?: { sentAt: string; messageId: string };
  } {
    const rows = this.db.prepare(`SELECT * FROM a2a_delivery WHERE state IN ('awaiting-ack','unconfirmed')
      AND (? IS NULL OR sent_at>? OR (sent_at=? AND message_id>?))
      ORDER BY sent_at,message_id LIMIT ${FIND_OVERDUE_LIMIT}`)
      .all(after?.sentAt ?? null, after?.sentAt ?? null, after?.sentAt ?? null, after?.messageId ?? null) as any[];
    const last = rows.at(-1);
    return { entries: rows.map(rowToEntry).filter(entry => {
      const at = Date.parse(entry.lastAttemptAt || entry.sentAt);
      return Number.isFinite(at) && nowMs - at > ttlMs;
    }), ...(rows.length === FIND_OVERDUE_LIMIT && last ? { next: { sentAt: last.sent_at, messageId: last.message_id } } : {}) };
  }

  /** Record a redelivery attempt: bump attempts, stamp lastAttempt + nextRetry. */
  markAttempt(messageId: string, nextRetryAt?: string, at?: string): void {
    this.db
      .prepare(
        `UPDATE a2a_delivery
         SET attempts = attempts + 1, last_attempt_at = ?, next_retry_at = ?
         WHERE message_id = ? AND state IN ('awaiting-ack','unconfirmed')`,
      )
      .run(at ?? nowIso(), nextRetryAt ?? null, messageId);
    // A redelivery is a resend of this id: the new copy's receipts apply.
    this.resetHeldForResend(messageId);
  }

  /** Mark a message escalated (retries exhausted, peer dark — operator notified). */
  markEscalated(messageId: string, at?: string): void {
    this.db
      .prepare(
        `UPDATE a2a_delivery SET state = 'escalated', escalated_at = ?
         WHERE message_id = ? AND state IN ('awaiting-ack','unconfirmed')`,
      )
      .run(at ?? nowIso(), messageId);
  }

  /** Mark a message permanently failed (no further retries/escalation). */
  markFailed(messageId: string): void {
    this.db
      .prepare(`UPDATE a2a_delivery SET state = 'failed' WHERE message_id = ? AND state IN ('awaiting-ack','escalated','unconfirmed')`)
      .run(messageId);
  }

  /** Single entry by messageId. */
  get(messageId: string): A2ADeliveryEntry | null {
    const r = this.db.prepare(`SELECT * FROM a2a_delivery WHERE message_id = ?`).get(messageId);
    return r ? rowToEntry(r) : null;
  }

  /** "Is my channel to <peer> alive?" — composed from outbound + inbound records. */
  peerHealth(peerFp: string, opts: { nowMs?: number; staleAfterMs?: number; queuedDarkAfterMs?: number } = {}): PeerHealth {
    const nowMs = opts.nowMs ?? Date.now();
    const staleAfterMs = opts.staleAfterMs ?? DEFAULT_STALE_AFTER_MS;
    const queuedDarkAfterMs = opts.queuedDarkAfterMs ?? DEFAULT_QUEUED_DARK_AFTER_MS;

    const lastSent = this.db
      .prepare(`SELECT sent_at, peer_name FROM a2a_delivery WHERE peer_fp = ? ORDER BY sent_at DESC LIMIT 1`)
      .get(peerFp) as { sent_at: string; peer_name: string | null } | undefined;
    const lastAcked = this.db
      .prepare(`SELECT acked_at FROM a2a_delivery WHERE peer_fp = ? AND acked_at IS NOT NULL ORDER BY acked_at DESC LIMIT 1`)
      .get(peerFp) as { acked_at: string } | undefined;
    const inbound = this.db
      .prepare(`SELECT last_accepted_at, peer_name FROM a2a_peer_inbound WHERE peer_fp = ?`)
      .get(peerFp) as { last_accepted_at: string; peer_name: string | null } | undefined;
    // Aggregates, never materialized rows: `unconfirmed` accumulates by design.
    const pendingAgg = this.db
      .prepare(`SELECT COUNT(*) AS n, MIN(sent_at) AS oldest FROM a2a_delivery WHERE peer_fp = ? AND state IN ('awaiting-ack','unconfirmed') AND handed_off_at IS NULL`)
      .get(peerFp) as { n: number; oldest: string | null };
    const counts = this.db
      .prepare(`SELECT state, COUNT(*) AS n FROM a2a_delivery WHERE peer_fp = ? AND state IN ('escalated','failed','unconfirmed') GROUP BY state`)
      .all(peerFp) as Array<{ state: string; n: number }>;
    const countOf = (st: string): number => counts.find((c) => c.state === st)?.n ?? 0;
    const lastRelay = this.db
      .prepare(`SELECT relay_status, relay_status_at, relay_reason_code, relay_retryable FROM a2a_delivery
                WHERE peer_fp = ? AND relay_status_at IS NOT NULL ORDER BY relay_status_at DESC LIMIT 1`)
      .get(peerFp) as { relay_status: string | null; relay_status_at: string; relay_reason_code: string | null; relay_retryable: number | null } | undefined;

    const lastHeldRow = this.db
      .prepare(`SELECT message_id, held_state, held_reason, held_at FROM a2a_delivery
                WHERE peer_fp = ? AND held_at IS NOT NULL AND held_state IS NOT NULL AND held_state != 'read' ORDER BY held_at DESC LIMIT 1`)
      .get(peerFp) as { message_id: string; held_state: HeldState; held_reason: HeldReason | null; held_at: string } | undefined;
    const lastReadRow = this.db
      .prepare(`SELECT message_id, read_at, read_summary FROM a2a_delivery WHERE peer_fp = ? AND read_at IS NOT NULL ORDER BY read_at DESC LIMIT 1`)
      .get(peerFp) as { message_id: string; read_at: string; read_summary: string | null } | undefined;

    let oldestPendingAgeMs: number | null = null;
    if (pendingAgg.n > 0 && pendingAgg.oldest) {
      const oldestMs = Date.parse(pendingAgg.oldest);
      if (!Number.isNaN(oldestMs)) oldestPendingAgeMs = Math.max(0, nowMs - oldestMs);
    }
    // Spec §2 stale rule, as one expression: the time-windowed pending clause OR a
    // row the peer provably never received (relay `expired`) newer than its last
    // ack and last inbound (clears only on a later ack/inbound — a dead channel
    // must not read healthy by age).
    const expiredNewer = (this.db
      .prepare(`SELECT 1 AS hit FROM a2a_delivery d
                WHERE d.peer_fp = ? AND d.state = 'failed' AND d.relay_status = 'expired' AND d.handed_off_at IS NULL
                  AND d.relay_status_at > COALESCE(?, '') AND d.relay_status_at > COALESCE(?, '') LIMIT 1`)
      .get(peerFp, lastAcked?.acked_at ?? null, inbound?.last_accepted_at ?? null) as { hit: number } | undefined) !== undefined;
    const stale = (oldestPendingAgeMs !== null && oldestPendingAgeMs > staleAfterMs) || expiredNewer;

    // §3.1 dark: the unanswered set = rows queued at the relay (awaiting-ack +
    // relay `queued`), `unconfirmed`, `escalated` (not delivered), or
    // `failed`+`expired`, sent AFTER the last sign of life from this peer — an
    // ack or an inbound. A relay `delivered` verdict is deliberately NOT a
    // sign of life: it shows a connection under the peer's fingerprint took a
    // message, which a split or a non-serving holder also produces. The set
    // survives relay expiry (an expired row stays in it) — so a persistently
    // dark peer is ONE episode, not one per day. It also survives a relay queue
    // FLUSH: a row the relay queued and later handed to a connection
    // (`delivered` with `relay_expires_at` still set — only a queued verdict
    // writes that column) stays in the set until an ack or an inbound, or the
    // flush itself would clear dark with nothing from the peer. A row delivered
    // at send time (never queued) is silence, not darkness, and stays out.
    const lastDelivered = this.db
      .prepare(`SELECT relay_status_at FROM a2a_delivery WHERE peer_fp = ? AND relay_status = 'delivered' AND relay_status_at IS NOT NULL ORDER BY relay_status_at DESC LIMIT 1`)
      .get(peerFp) as { relay_status_at: string } | undefined;
    const lifeBound = this.lastPeerLifeBound(peerFp);
    const unanswered = this.db
      .prepare(
        `SELECT COUNT(*) AS n, MIN(sent_at) AS oldest,
                MIN(CASE WHEN state = 'awaiting-ack' AND relay_status = 'queued' THEN relay_expires_at END) AS expires,
                SUM(CASE WHEN relay_status = 'delivered' THEN 1 ELSE 0 END) AS handed
         FROM a2a_delivery
         WHERE peer_fp = ? AND sent_at > ?
           AND ${UNANSWERED_DELIVERY_ROWS}`,
      )
      .get(peerFp, lifeBound) as { n: number; oldest: string | null; expires: string | null; handed: number | null };
    let dark = false;
    let darkSince: string | null = null;
    if (unanswered.n > 0 && unanswered.oldest) {
      const oldestMs = Date.parse(unanswered.oldest);
      if (!Number.isNaN(oldestMs) && nowMs - oldestMs >= queuedDarkAfterMs) {
        dark = true;
        darkSince = unanswered.oldest;
      }
    }

    return {
      peerFp,
      peerName: verifiedEntityName(peerFp, lastSent?.peer_name) ?? verifiedEntityName(peerFp, inbound?.peer_name),
      lastSentAt: lastSent?.sent_at ?? null,
      lastAckedAt: lastAcked?.acked_at ?? null,
      lastInboundAt: inbound?.last_accepted_at ?? null,
      pendingCount: pendingAgg.n,
      oldestPendingAgeMs,
      escalatedCount: countOf('escalated'),
      failedCount: countOf('failed'),
      unconfirmedCount: countOf('unconfirmed'),
      lastRelayStatus: lastRelay
        ? {
            status: (lastRelay.relay_status as A2ARelayStatus | null) ?? null,
            at: lastRelay.relay_status_at,
            reasonCode: (lastRelay.relay_reason_code as RelayReasonCode | null) ?? null,
            retryable: lastRelay.relay_retryable === null ? null : lastRelay.relay_retryable === 1,
          }
        : null,
      stale,
      dark,
      darkSince,
      queuedCount: unanswered.n,
      queuedExpiresAt: unanswered.expires ?? null,
      handedUnackedCount: unanswered.handed ?? 0,
      lastDeliveredAt: lastDelivered?.relay_status_at ?? null,
      lastHeld: lastHeldRow
        ? { messageId: lastHeldRow.message_id, state: lastHeldRow.held_state, reason: lastHeldRow.held_reason ?? null, at: lastHeldRow.held_at }
        : null,
      lastRead: lastReadRow
        ? { messageId: lastReadRow.message_id, at: lastReadRow.read_at, summaryPeerText: sanitizeAckSummary(lastReadRow.read_summary) }
        : null,
      requiredAck: this.ackStore.peerCounts(peerFp),
    };
  }

  /**
   * Rows to this peer sent at/after `sinceIso` that the relay provably expired
   * unacknowledged (§3.2 iv — the count a dark item's resolve line names).
   */
  expiredUnacknowledgedSince(peerFp: string, sinceIso: string): number {
    const r = this.db
      .prepare(`SELECT COUNT(*) AS n FROM a2a_delivery WHERE peer_fp = ? AND sent_at >= ? AND state = 'failed' AND relay_status = 'expired'`)
      .get(peerFp, sinceIso) as { n: number };
    return r?.n ?? 0;
  }

  /**
   * Health for every peer we've sent to or heard from within `activeWithinMs`
   * (default 30 days — §3.1 bounds this published read; a peer quiet that long
   * is re-listed by its next send or inbound).
   */
  allPeerHealth(opts: {
    nowMs?: number; staleAfterMs?: number; queuedDarkAfterMs?: number; activeWithinMs?: number;
    /** Per-peer dark threshold (§3.1); wins over `queuedDarkAfterMs` when it answers a number. */
    queuedDarkAfterMsFor?: (peerFp: string) => number | undefined;
  } = {}): PeerHealth[] {
    const nowMs = opts.nowMs ?? Date.now();
    const cutoff = new Date(nowMs - (opts.activeWithinMs ?? RETENTION_MS)).toISOString();
    const fps = new Set<string>();
    for (const r of this.db.prepare(`SELECT DISTINCT peer_fp FROM a2a_delivery WHERE sent_at > ?`).all(cutoff) as Array<{ peer_fp: string }>) fps.add(r.peer_fp);
    for (const r of this.db.prepare(`SELECT DISTINCT peer_fp FROM a2a_peer_inbound WHERE last_accepted_at > ?`).all(cutoff) as Array<{ peer_fp: string }>) fps.add(r.peer_fp);
    return [...fps].map((fp) => this.peerHealth(fp, {
      nowMs,
      staleAfterMs: opts.staleAfterMs,
      queuedDarkAfterMs: opts.queuedDarkAfterMsFor?.(fp) ?? opts.queuedDarkAfterMs,
    }));
  }

  close(): void {
    try { this.unregister?.(); } catch { /* best-effort */ }
    try { this.db.close(); } catch { /* already closed */ }
  }
}
