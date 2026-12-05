/**
 * PendingInboundStore — durable custody store for inbound messages the router
 * cannot deliver right now (Durable Inbound Message Queue spec §1).
 *
 * Spec: docs/specs/durable-inbound-message-queue.md (CMT-1118).
 *
 * Path: `<stateDir>/state/pending-inbound.<sanitizedAgentId>.sqlite`, 0600.
 * Pattern: PendingRelayStore, with the spec's named deviations:
 *   - `synchronous=FULL` — a custody-ack must survive power loss; this store
 *     has no sender-side exit-1 backstop, and write volume is
 *     human-message-rate.
 *   - chmod 0600 happens BEFORE the WAL pragma so the -wal/-shm sidecars
 *     inherit the mode.
 *   - The DB handle is a #private field — no raw-handle export, every
 *     mutation is a named method (spec §1 round-8: the single-writer executor
 *     is a CONTRACT, enforced by encapsulation + a unit test, not convention).
 *
 * Sanitization-collision caveat (inherited from PendingRelayStore): two agent
 * ids that sanitize to the same string would share a file. Same blast radius
 * as the relay store — same-machine, same-user; documented, not defended.
 *
 * The store is data + invariants only. Policy (selection, holds, halt, clock
 * discipline) lives in QueueDrainLoop; the store's methods take explicit
 * `nowIso`/`monoMs` so the policy layer owns time.
 */

import Database from 'better-sqlite3';
import { parseAppForward } from './appForwardPayload.js';
import type { Database as BetterSqliteDatabase } from 'better-sqlite3';
import { registerSqliteHandle } from './SqliteRegistry.js';
import fs from 'node:fs';
import path from 'node:path';
import type { SenderEnvelope } from './types.js';
export type { SenderEnvelope } from './types.js';

// ── Types ─────────────────────────────────────────────────────────────

export type InboundEntryState =
  | 'queued'
  | 'claimed'
  | 'delivered'
  | 'expired'
  | 'dropped-overflow'
  | 'scoped-transferred';

const NON_TERMINAL: InboundEntryState[] = ['queued', 'claimed'];
const TERMINAL: InboundEntryState[] = ['delivered', 'expired', 'dropped-overflow', 'scoped-transferred'];

export interface PendingInboundRow {
  enqueue_seq: number;
  session_key: string;
  message_id: string;
  payload: string | null;
  payload_bytes: number;
  sender_envelope: string | null;
  sender_display: string | null;
  topic_metadata: string | null;
  reason: string;
  state: InboundEntryState;
  terminal_reason: string | null;
  enqueued_at: string;
  enqueued_mono: number | null;
  boot_session_id: string | null;
  lease_epoch: string | null;
  first_held_at: string | null;
  first_frozen_at: string | null;
  total_frozen_ms: number;
  frozen_since: string | null;
  attempts: number;
  next_attempt_at: string | null;
  last_error: string | null;
  delivered_unconfirmed: 0 | 1;
  status_history: string;
  /**
   * context-budget-layered-summaries §9.3 "Held inbound": non-null ⇔ the row is
   * held by that fold (`hold: fold`). Its TTL is frozen while the fold record is
   * non-terminal; only the fold's terminal transition releases it.
   */
  fold_id: string | null;
  /** When the current fold hold began (null when not fold-held). */
  fold_since: string | null;
  /** Cumulative fold-held time, credited to the row's TTL (never to the pause cap). */
  fold_frozen_ms: number;
  /**
   * native-conversation-base §3c: the message's files by attachment id (JSON), or null for a row
   * written before the column existed. Added idempotently at open.
   */
  media?: string | null;
}

export interface EnqueueInput {
  sessionKey: string;
  messageId: string;
  payload: string;
  senderEnvelope?: SenderEnvelope | null;
  topicMetadata?: unknown;
  /** Files by attachment id (§3c); never a path. */
  media?: ReadonlyArray<unknown> | null;
  reason: string;
  /** Tenure id at enqueue (§3.5) — opaque string from the drain's tenure source. */
  tenure: string | null;
  nowIso: string;
  monoMs: number | null;
  bootSessionId: string | null;
  /** When a pause is durably in effect, new rows are frozen at enqueue (§3.6 round-10). */
  frozenAtEnqueue?: boolean;
  /** When a fold holds this session, the row is held by that fold from enqueue (§9.3). */
  foldHeldBy?: string | null;
}

export interface InboundQueueBounds {
  maxPerSession: number;
  maxTotal: number;
  hardMaxTotal: number;
  maxPayloadBytes: number;
}

export type EnqueueOutcome =
  | { result: 'queued'; seq: number; evicted: EvictedRowInfo | null }
  | { result: 'already-queued'; existingState: InboundEntryState }
  | { result: 'refused'; reason: string };

/** Loss-report locator for an evicted/expired row — NEVER payload content. */
export interface EvictedRowInfo {
  sessionKey: string;
  messageId: string;
  enqueuedAt: string;
  payloadBytes: number;
  senderDisplay: string | null;
  reason: string;
}

export type ReceiptClass = 'injection' | 'remote' | 'scoped-intent';

export interface ReceiptRow {
  session_key: string;
  message_id: string;
  class: ReceiptClass;
  created_at: string;
  injected: 0 | 1;
  reported: 0 | 1;
}

/**
 * Durable counter keys (meta table) — spec §2.4 dry-run counters, §4.5 hold
 * counters, and the observability counters. Well-known keys:
 * wouldEnqueue, wouldHold, wouldRefuse, dryRunErrors, orderingViolations,
 * mirrorDrift, possiblyNotInjected, holdBypassedByAttemptsCap, holdsStarted,
 * holdsRecoveredInPlace, holdsReleasedToFailover:budget-exhausted,
 * holdsReleasedToFailover:flap-forced, holdsReleasedToFailover:maxHeldTotal-refused,
 * budgetOverrunHolds.
 */
export type CounterKey = string;

export interface DryRunShadowCustodyEvidence {
  verified: number;
  refused: number;
  errors: number;
  recoveredAfterRestart: number;
  firstAttemptAt: string | null;
  lastVerifiedAt: string | null;
  lastErrorAt: string | null;
}

// ── Path resolution ───────────────────────────────────────────────────

export function resolvePendingInboundPath(stateDir: string, agentId: string): string {
  return path.join(stateDir, 'state', `pending-inbound.${sanitizeAgentId(agentId)}.sqlite`);
}

/** Dry-run exercises the real custody schema against this non-authoritative
 * store. It is deliberately a different file from the live queue: rows here
 * are proof artifacts only and are never eligible for dispatch. */
export function resolvePendingInboundShadowPath(stateDir: string, agentId: string): string {
  return path.join(stateDir, 'state', `pending-inbound-shadow.${sanitizeAgentId(agentId)}.sqlite`);
}

function sanitizeAgentId(id: string): string {
  return id.replace(/[^A-Za-z0-9._-]/g, '_');
}

// ── Schema ────────────────────────────────────────────────────────────

// Schema legality (spec §1 round-3): AUTOINCREMENT only on INTEGER PRIMARY KEY,
// so enqueue_seq is the PK and UNIQUE(session_key, message_id) is the dedupe
// key — never-reused seqs guaranteed (plain rowid reuses after deletes).
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS entries (
     enqueue_seq     INTEGER PRIMARY KEY AUTOINCREMENT,
     session_key     TEXT NOT NULL,
     message_id      TEXT NOT NULL,
     payload         TEXT,
     payload_bytes   INTEGER NOT NULL DEFAULT 0,
     sender_envelope TEXT,
     sender_display  TEXT,
     topic_metadata  TEXT,
     reason          TEXT NOT NULL,
     state           TEXT NOT NULL,
     terminal_reason TEXT,
     enqueued_at     TEXT NOT NULL,
     enqueued_mono   REAL,
     boot_session_id TEXT,
     lease_epoch     TEXT,
     first_held_at   TEXT,
     first_frozen_at TEXT,
     total_frozen_ms INTEGER NOT NULL DEFAULT 0,
     frozen_since    TEXT,
     attempts        INTEGER NOT NULL DEFAULT 0,
     next_attempt_at TEXT,
     last_error      TEXT,
     delivered_unconfirmed INTEGER NOT NULL DEFAULT 0,
     status_history  TEXT NOT NULL DEFAULT '[]',
     UNIQUE (session_key, message_id)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_pi_state_next ON entries(state, next_attempt_at)`,
  `CREATE INDEX IF NOT EXISTS idx_pi_session_seq ON entries(session_key, enqueue_seq)`,
  // Receipts — class-tagged, canonical-id-keyed (§3.4). The class column makes
  // "never confused with ingress rows" mechanical: this table holds ONLY
  // injection/remote receipts, in the queue DB (same durability, same 0600).
  `CREATE TABLE IF NOT EXISTS receipts (
     session_key TEXT NOT NULL,
     message_id  TEXT NOT NULL,
     class       TEXT NOT NULL,
     created_at  TEXT NOT NULL,
     injected    INTEGER NOT NULL DEFAULT 0,
     reported    INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (session_key, message_id, class)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_pi_receipt_created ON receipts(created_at)`,
  // Meta — tenure acquisition generation (§3.5), durable counters (§2.4),
  // pause state. Key/value, integers stored as text.
  `CREATE TABLE IF NOT EXISTS meta (
     key   TEXT PRIMARY KEY,
     value TEXT NOT NULL
   )`,
];

const STATUS_HISTORY_CAP = 10;
const LAST_ERROR_CAP = 300;

// ── Store ─────────────────────────────────────────────────────────────

/** Adapter-known original ingress IDs only; never parse rendered prompt text.
 * Older Never-Silent logs kept raw platform IDs before the adapter prefix. */
export function canonicalScopedInboundMessageId(platform: string, messageId: string): string {
  if (platform === 'telegram' && /^[1-9][0-9]*$/.test(messageId)) return `tg-${messageId}`;
  if (platform === 'slack' && /^[0-9]{10,}\.[0-9]{6}$/.test(messageId)) return `slack-${messageId}`;
  return messageId;
}

export type ScopedRuntimeStatus = 'waiting' | 'ambiguous' | 'answered' | 'permission-revoked' | 'lost';
export interface ScopedRuntimeBinding {
  inputId: string; sessionId: string; runtimeId: string; audienceKey: string;
  ownerMachineId: string; ownerEpoch: number;
}
export interface ScopedRuntimeClaim { owner: string; generation: number; until: number }
export interface ScopedRuntimeEvent {
  id: string; kind: 'submitted' | 'accepted' | 'completed' | 'failed' | 'reply-sent' | 'reply-refused' | 'reply-unknown';
  inputId: string; runtimeId: string; sessionId: string; audienceKey: string; turnId?: string; at: number;
}
export interface ScopedRuntimeData {
  v: 1; platform: string; conversationKey: string; audienceKey: string;
  /** Authority captured at canonical intake; never inferred from a later seal. */
  custodyGeneration?: string;
  submissionText: string; status: ScopedRuntimeStatus; reason: string; nextReviewAt: number;
  binding: ScopedRuntimeBinding | null; claim: ScopedRuntimeClaim | null;
  /** Durable one-use budget, committed before automatic empty-runtime creation. */
  preparationStarted?: true;
  events: ScopedRuntimeEvent[]; noticeReceipt: string | null; noticeStatus?: ScopedRuntimeStatus;
}
/** Legacy rows have no flag. Unknown flag values never authorize another creation. */
export function scopedRuntimePreparationMayCreate(data: Pick<ScopedRuntimeData, 'binding' | 'preparationStarted'>): boolean {
  return data.binding === null && data.preparationStarted === undefined;
}
export interface ScopedRuntimeRow {
  kind: 'scoped-input' | 'handoff-intent';
  seq: number; sessionKey: string; messageId: string; body: string;
  senderEnvelope: SenderEnvelope | null; acceptedAt: number; data: ScopedRuntimeData;
}
export interface AcceptScopedRuntimeInput {
  platform: string; conversationKey: string; messageId: string; body: string;
  submissionText: string; senderEnvelope?: SenderEnvelope | null; audienceKey: string; now: number;
  custodyGeneration?: string;
}

export class PendingInboundStore {
  /** Inspect existing custody without creating, migrating or opening a writable queue. */
  static inspectScopedCustodyHistory(stateDir: string): { stateDir: string; scopedInputs: number; handoffIntents: number } | null {
    try {
      if (!path.isAbsolute(stateDir) || fs.realpathSync(stateDir) !== stateDir) return null;
      const directory = path.join(stateDir, 'state');
      let names: string[];
      try {
        const stat = fs.lstatSync(directory);
        if (!stat.isDirectory() || stat.isSymbolicLink()) return null;
        names = fs.readdirSync(directory);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { stateDir, scopedInputs: 0, handoffIntents: 0 };
        throw error;
      }
      const databaseName = /^pending-inbound(?:-shadow)?\.[A-Za-z0-9_-]+\.sqlite$/;
      const databases = names.filter(name => databaseName.test(name));
      for (const name of names.filter(name => name.startsWith('pending-inbound'))) {
        if (!databaseName.test(name) && (!/-(?:wal|shm)$/.test(name) || !databases.includes(name.replace(/-(?:wal|shm)$/, '')))) return null;
        const stat = fs.lstatSync(path.join(directory, name));
        if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) return null;
      }
      let scopedInputs = 0, handoffIntents = 0;
      for (const name of databases) {
        const file = path.join(directory, name), before = fs.lstatSync(file);
        const db: BetterSqliteDatabase = new Database(file, { readonly: true, fileMustExist: true });
        try {
          db.pragma('query_only = ON');
          const read = db.transaction(() => {
            const columns = db.prepare('PRAGMA table_info(entries)').all() as Array<{ name: string }>;
            const columnNames = new Set(columns.map(column => column.name));
            if (!['enqueue_seq', 'session_key', 'message_id', 'payload', 'state'].every(column => columnNames.has(column))) throw new Error('scoped-inventory-unknown-schema');
            if (columnNames.has('entry_kind') !== columnNames.has('scoped_custody')) throw new Error('scoped-inventory-unknown-schema');
            if (columnNames.has('entry_kind')) {
              const invalid = db.prepare("SELECT COUNT(*) AS n FROM entries WHERE entry_kind IS NULL OR entry_kind NOT IN ('legacy','scoped-runtime')").get() as { n: number };
              if (invalid.n !== 0) throw new Error('scoped-inventory-unknown-kind');
              const result = db.prepare("SELECT COUNT(*) AS n FROM entries WHERE entry_kind='scoped-runtime' OR scoped_custody IS NOT NULL").get() as { n: number };
              scopedInputs += result.n;
            }
            const receiptColumns = db.prepare('PRAGMA table_info(receipts)').all() as Array<{ name: string }>;
            if (!['session_key', 'message_id', 'class'].every(column => receiptColumns.some(item => item.name === column))) throw new Error('scoped-inventory-unknown-receipts');
            const result = db.prepare("SELECT COUNT(*) AS n FROM receipts WHERE class='scoped-intent'").get() as { n: number };
            handoffIntents += result.n;
          });
          read();
          const after = fs.lstatSync(file);
          if (before.dev !== after.dev || before.ino !== after.ino || before.size !== after.size || before.mtimeMs !== after.mtimeMs) return null;
        } finally { db.close(); }
      }
      return Number.isSafeInteger(scopedInputs) && Number.isSafeInteger(handoffIntents)
        ? { stateDir, scopedInputs, handoffIntents } : null;
    } catch { /* @silent-fallback-ok: fixed warning and explicit refusal. */ console.warn('[memory-privacy] Could not verify durable inbound custody history'); return null; }
  }
  // ES #private — the encapsulation contract (spec §1 round-8): no raw-handle
  // export. A unit test pins that `'db' in store === false` and no method
  // returns the handle.
  #db: BetterSqliteDatabase;
  #path: string;

  private constructor(db: BetterSqliteDatabase, dbPath: string) {
    this.#db = db;
    this.#path = dbPath;
    registerSqliteHandle(() => {
      try { this.#db?.close(); } catch { /* already closed */ }
    });
  }

  /**
   * Open (or create) the store. Throws on an unopenable file — the caller
   * (QueueDrainLoop boot sweep) owns the §5.3 quarantine path; the store
   * never quarantines itself.
   */
  static open(agentId: string, stateDir: string): PendingInboundStore {
    return PendingInboundStore.openPath(resolvePendingInboundPath(stateDir, agentId));
  }

  /** Open the non-authoritative dry-run custody store. It uses the identical
   * schema and FULL-sync posture, but its distinct path prevents a shadow row
   * from ever becoming live queue custody. */
  static openShadow(agentId: string, stateDir: string): PendingInboundStore {
    return PendingInboundStore.openPath(resolvePendingInboundShadowPath(stateDir, agentId), true);
  }

  private static openPath(dbPath: string, secureDelete = false): PendingInboundStore {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });

    const db: BetterSqliteDatabase = new Database(dbPath);

    // 0600 BEFORE the WAL pragma so -wal/-shm sidecars inherit the mode
    // (spec §1). Best-effort on filesystems without mode bits.
    try { fs.chmodSync(dbPath, 0o600); } catch { /* best-effort */ }

    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = FULL');
    db.pragma('busy_timeout = 5000');
    if (secureDelete) db.pragma('secure_delete = ON');

    for (const ddl of SCHEMA) db.exec(ddl);
    // Additive columns (context-budget-layered-summaries §9.3 "Held inbound"):
    // added once to an existing queue, idempotent on every open.
    const cols = new Set((db.prepare(`PRAGMA table_info(entries)`).all() as Array<{ name: string }>).map((c) => c.name));
    const addColumn = (name: string, ddl: string) => {
      if (cols.has(name)) return;
      try { db.exec(`ALTER TABLE entries ADD COLUMN ${name} ${ddl}`); } catch (err) {
        // A concurrent opener (a duplicate server at first boot after update) may
        // have added it between our check and our ALTER; anything else is real.
        if (!/duplicate column name/i.test(err instanceof Error ? err.message : String(err))) throw err;
      }
    };
    addColumn('fold_id', 'TEXT');
    addColumn('fold_since', 'TEXT');
    addColumn('fold_frozen_ms', 'INTEGER NOT NULL DEFAULT 0');
    // native-conversation-base §3c: a message's files by attachment id. Nullable: a row from before
    // this column (or written by older code after a downgrade) still has the sentence in `payload`.
    addColumn('media', 'TEXT');
    addColumn('entry_kind', "TEXT NOT NULL DEFAULT 'legacy'");
    addColumn('scoped_custody', 'TEXT');
    addColumn('scoped_intent_recovery', 'TEXT');
    db.exec(`CREATE INDEX IF NOT EXISTS idx_pi_scoped ON entries(entry_kind, json_extract(scoped_custody,'$.nextReviewAt'), enqueue_seq)`);
    // The session-level hold (a fold usually begins with nothing queued, so a
    // row-level mark alone would miss the next arrival).
    db.exec(`CREATE TABLE IF NOT EXISTS fold_holds (session_key TEXT PRIMARY KEY, fold_id TEXT NOT NULL, since TEXT NOT NULL)`);

    return new PendingInboundStore(db, dbPath);
  }

  /** Scoped RPC custody is canonical intake in this same FULL-sync DB. Its
   * disjoint state never enters legacy TTL, eviction, physical dispatch or GC. */
  acceptScopedRuntime(input: AcceptScopedRuntimeInput, bounds: InboundQueueBounds): ScopedRuntimeRow {
    if (input.custodyGeneration !== undefined && !/^[a-f0-9]{64}$/.test(input.custodyGeneration)) throw new Error('scoped-custody-invalid-generation');
    if (!input.platform || !input.conversationKey || !input.messageId || !input.audienceKey
      || [input.platform, input.conversationKey, input.messageId, input.audienceKey].some((s) => s.length > 1024 || s.includes('\0'))
      || !Number.isFinite(input.now) || typeof input.body!=='string' || !input.submissionText
      || Buffer.byteLength(input.body) > bounds.maxPayloadBytes || Buffer.byteLength(input.submissionText) > bounds.maxPayloadBytes) throw new Error('scoped-custody-invalid-input');
    const sessionKey = JSON.stringify(['scoped-runtime', input.platform, input.conversationKey]);
    return this.#db.transaction(() => {
      const prior = this.#db.prepare(`SELECT enqueue_seq FROM entries WHERE session_key=? AND message_id=?`).get(sessionKey, input.messageId) as { enqueue_seq: number } | undefined;
      if (prior) {
        const row = this.getScopedRuntime(prior.enqueue_seq);
        if (!row || row.body !== input.body || row.data.audienceKey !== input.audienceKey
          || row.data.custodyGeneration !== input.custodyGeneration
          || JSON.stringify(row.senderEnvelope) !== JSON.stringify(input.senderEnvelope ?? null)) throw new Error('scoped-custody-identity-conflict');
        return row;
      }
      const live = this.#db.prepare(`SELECT session_key FROM entries WHERE entry_kind='scoped-runtime' AND json_extract(scoped_custody,'$.status') NOT IN ('answered','permission-revoked','lost')`).all() as Array<{session_key:string}>;
      const unresolved = live; // Retained custody counts against bounded admission; never evict it.
      if (unresolved.length >= Math.min(bounds.maxTotal, bounds.hardMaxTotal)
        || unresolved.filter((r) => r.session_key === sessionKey).length >= bounds.maxPerSession) throw new Error('scoped-custody-backpressure');
      const data: ScopedRuntimeData = { v: 1, platform: input.platform, conversationKey: input.conversationKey,
        audienceKey: input.audienceKey, submissionText: input.submissionText, status: 'waiting', reason: 'accepted-local',
        nextReviewAt: input.now, binding: null, claim: null, events: [], noticeReceipt: null,
        ...(input.custodyGeneration ? { custodyGeneration: input.custodyGeneration } : {}) };
      const result = this.#db.prepare(`INSERT INTO entries(session_key,message_id,payload,payload_bytes,sender_envelope,reason,state,enqueued_at,status_history,entry_kind,scoped_custody)
        VALUES(?,?,?,?,?,'scoped-runtime','scoped-runtime',?,'[]','scoped-runtime',?)`).run(sessionKey,input.messageId,input.body,Buffer.byteLength(input.body),JSON.stringify(input.senderEnvelope ?? null),new Date(input.now).toISOString(),JSON.stringify(data));
      return this.getScopedRuntime(Number(result.lastInsertRowid))!;
    })() as ScopedRuntimeRow;
  }

  /** Atomic local handoff, not a delivered/native-consumed receipt. The
   * canonical child already committed in this FULL-sync database must cover
   * this exact app message before parent payload can be cleared. */
  transferLegacyToScoped(parentSeq: number, childSeq: number, machineId: string, nowIso: string): boolean {
    if (!Number.isSafeInteger(parentSeq) || !Number.isSafeInteger(childSeq) || !machineId || !Number.isFinite(Date.parse(nowIso))) return false;
    return this.#db.transaction(() => {
      const parent=this.getRow(parentSeq), child=this.getScopedRuntime(childSeq);
      if (!parent || !child || child.data.platform!=='app' || parent.session_key!==`app:${child.data.conversationKey}`
        || parent.message_id!==child.messageId || !child.data.binding
        || child.data.binding.ownerMachineId!==machineId || child.data.binding.audienceKey!==child.data.audienceKey
        || ['lost','permission-revoked'].includes(child.data.status)) return false;
      const reason=`scoped-custody:${childSeq}`;
      if (parent.state==='scoped-transferred') return parent.terminal_reason===reason;
      const forwarded=parseAppForward(parent.payload);
      if (parent.state!=='claimed' || !forwarded || forwarded.event.conversationKey!==child.data.conversationKey
        || forwarded.event.messageId!==child.messageId || typeof forwarded.event.text!=='string' || forwarded.event.text!==child.body) return false;
      return this.#terminalizeInTx(parentSeq,'claimed','scoped-transferred',reason,nowIso);
    })() as boolean;
  }

  /** A pre-effect app handoff intent. This is NOT an injection/delivery receipt.
   * Its presence forbids legacy restart shortcuts and blind redispatch. */
  writeScopedHandoffIntentIfClaimed(seq: number, sessionKey: string, messageId: string, nowIso: string): boolean {
    if (!Number.isFinite(Date.parse(nowIso))) return false;
    return this.#db.transaction(() => {
      const parent=this.getRow(seq), forwarded=parent ? parseAppForward(parent.payload) : null;
      if (!parent || parent.state!=='claimed' || parent.session_key!==sessionKey || parent.message_id!==messageId
        || !forwarded || sessionKey!==`app:${forwarded.event.conversationKey}` || messageId!==forwarded.event.messageId) return false;
      return this.#db.prepare(`INSERT OR IGNORE INTO receipts(session_key,message_id,class,created_at) VALUES(?,?,'scoped-intent',?)`)
        .run(sessionKey,messageId,nowIso).changes===1;
    })() as boolean;
  }

  confirmNonScopedHandoffIfClaimed(seq: number, sessionKey: string, messageId: string, nowIso: string): boolean {
    if (!Number.isFinite(Date.parse(nowIso))) return false;
    return this.#db.transaction(() => {
      const parent=this.getRow(seq), forwarded=parent ? parseAppForward(parent.payload) : null;
      if (!parent || parent.state!=='claimed' || parent.session_key!==sessionKey || parent.message_id!==messageId
        || !forwarded || sessionKey!==`app:${forwarded.event.conversationKey}` || messageId!==forwarded.event.messageId
        || !this.hasReceipt(sessionKey,messageId,'scoped-intent') || this.findScopedRuntime('app',forwarded.event.conversationKey,messageId)) return false;
      this.#db.prepare(`INSERT INTO receipts(session_key,message_id,class,created_at,injected) VALUES (?,?,'injection',?,1) ON CONFLICT(session_key,message_id,class) DO UPDATE SET injected=1`).run(sessionKey,messageId,nowIso);
      this.#db.prepare(`DELETE FROM receipts WHERE session_key=? AND message_id=? AND class='scoped-intent'`).run(sessionKey,messageId);
      this.#db.prepare(`UPDATE entries SET scoped_intent_recovery=NULL WHERE entry_kind='legacy' AND enqueue_seq=?`).run(seq);
      return true;
    })() as boolean;
  }

  getScopedRuntime(seq: number): ScopedRuntimeRow | null {
    const row = this.#db.prepare(`SELECT * FROM entries WHERE entry_kind='scoped-runtime' AND enqueue_seq=?`).get(seq) as Record<string,unknown> | undefined;
    if (!row) return null;
    const data = JSON.parse(String(row.scoped_custody)) as ScopedRuntimeData;
    if (data.v !== 1 || !Array.isArray(data.events)) throw new Error('scoped-custody-corrupt');
    return { kind:'scoped-input', seq: Number(row.enqueue_seq), sessionKey: String(row.session_key), messageId: String(row.message_id), body: String(row.payload),
      senderEnvelope: JSON.parse(String(row.sender_envelope)) as SenderEnvelope | null, acceptedAt: Date.parse(String(row.enqueued_at)), data };
  }
  /** Intent-only cases expose locators, never source body/sender/bootstrap. */
  getScopedHandoffIntent(seq: number): ScopedRuntimeRow | null {
    const row=this.#db.prepare(`SELECT e.* FROM entries e WHERE e.entry_kind='legacy' AND e.enqueue_seq=?
      AND e.state != 'scoped-transferred' AND EXISTS(SELECT 1 FROM receipts r WHERE r.session_key=e.session_key AND r.message_id=e.message_id AND r.class='scoped-intent')`).get(seq) as Record<string,unknown> | undefined;
    if(!row) return null;
    // A terminal parent has no payload: derive only the conversation locator
    // from the persisted session key; never invent missing content.
    let conversationKey:string;
    if(row.payload==null){
      const sk=String(row.session_key), key=sk.startsWith('app:')?sk.slice(4):'';
      if(!key || key.length>1024 || sk!==`app:${key}`) throw new Error('scoped-intent-identity-corrupt');
      conversationKey=key;
    } else {
      const forwarded=parseAppForward(row.payload);
      if(!forwarded || row.session_key!==`app:${forwarded.event.conversationKey}` || row.message_id!==forwarded.event.messageId) throw new Error('scoped-intent-identity-corrupt');
      conversationKey=forwarded.event.conversationKey;
    }
    const acceptedAt=Date.parse(String(row.enqueued_at));
    const data:ScopedRuntimeData=row.scoped_intent_recovery ? JSON.parse(String(row.scoped_intent_recovery)) as ScopedRuntimeData : {
      v:1,platform:'app',conversationKey,audienceKey:'unknown-scoped-intent',
      submissionText:'',status:'ambiguous',reason:'scoped-handoff-outcome-unknown',nextReviewAt:acceptedAt,
      binding:null,claim:null,events:[],noticeReceipt:null,
    };
    if(data.v!==1 || data.binding || data.submissionText || data.platform!=='app' || data.conversationKey!==conversationKey) throw new Error('scoped-intent-recovery-corrupt');
    return {kind:'handoff-intent',seq:Number(row.enqueue_seq),sessionKey:String(row.session_key),messageId:String(row.message_id),
      body:'',senderEnvelope:null,acceptedAt,data};
  }
  getScopedCustodyCase(seq: number): ScopedRuntimeRow | null { return this.getScopedRuntime(seq) ?? this.getScopedHandoffIntent(seq); }
  scopedCustodySummary(limit=20): {
    pending:number; scopedInputs:number; handoffIntents:number; oldestAt:number|null;
    cases:Array<{caseId:string;kind:ScopedRuntimeRow['kind'];status:ScopedRuntimeStatus;reason:string;acceptedAt:number}>;
  } {
    if(!Number.isSafeInteger(limit) || limit<1 || limit>100) throw new Error('scoped-custody-invalid-summary');
    const rows=this.#db.prepare(`SELECT enqueue_seq FROM entries e WHERE
      (entry_kind='scoped-runtime' AND json_extract(scoped_custody,'$.status') NOT IN ('answered','permission-revoked','lost'))
      OR (entry_kind='legacy' AND state != 'scoped-transferred' AND EXISTS(SELECT 1 FROM receipts r WHERE r.session_key=e.session_key AND r.message_id=e.message_id AND r.class='scoped-intent'))
      ORDER BY enqueue_seq`).all() as Array<{enqueue_seq:number}>;
    // Counts and locators only. Return at most the requested oldest cases.
    const cases=rows.slice(0,limit).map((r)=>this.getScopedCustodyCase(r.enqueue_seq)!).filter(Boolean);
    const kinds=this.#db.prepare(`SELECT COUNT(*) AS n FROM entries WHERE entry_kind='scoped-runtime' AND json_extract(scoped_custody,'$.status') NOT IN ('answered','permission-revoked','lost')`).get() as {n:number};
    const first=rows.length?this.getScopedCustodyCase(rows[0].enqueue_seq):null;
    return {pending:rows.length,scopedInputs:Number(kinds.n),handoffIntents:rows.length-Number(kinds.n),oldestAt:first?.acceptedAt??null,
      cases:cases.map((r)=>({caseId:String(r.seq),kind:r.kind,status:r.data.status,reason:r.data.reason,acceptedAt:r.acceptedAt}))};
  }

  findScopedRuntime(platform: string, conversationKey: string, messageId: string): ScopedRuntimeRow | null {
    const key=JSON.stringify(['scoped-runtime',platform,conversationKey]);
    const row=this.#db.prepare(`SELECT enqueue_seq FROM entries WHERE entry_kind='scoped-runtime' AND session_key=? AND message_id=?`).get(key,messageId) as {enqueue_seq:number} | undefined;
    return row ? this.getScopedRuntime(row.enqueue_seq) : null;
  }
  hasScopedConversation(platform: string, conversationKey: string): boolean {
    const key=JSON.stringify(['scoped-runtime',platform,conversationKey]);
    return !!this.#db.prepare(`SELECT 1 FROM entries e WHERE (entry_kind='scoped-runtime' AND session_key=?
      AND json_extract(scoped_custody,'$.status') NOT IN ('answered','permission-revoked','lost'))
      OR (?='app' AND entry_kind='legacy' AND session_key=? AND state != 'scoped-transferred'
      AND EXISTS(SELECT 1 FROM receipts r WHERE r.session_key=e.session_key AND r.message_id=e.message_id AND r.class='scoped-intent')) LIMIT 1`).get(key,platform,`app:${conversationKey}`);
  }
  /** Permanent original-message replay fence, including terminal custody. A
   * completed scoped message must never return to the legacy recovery writer. */
  hasScopedMessage(platform: string, conversationKey: string, messageId: string): boolean {
    const key = JSON.stringify(['scoped-runtime', platform, conversationKey]);
    const canonicalId = canonicalScopedInboundMessageId(platform, messageId);
    return !!this.#db.prepare(`SELECT 1 FROM entries WHERE entry_kind='scoped-runtime' AND session_key=? AND message_id IN (?,?)
      UNION ALL SELECT 1 FROM receipts WHERE ?='app' AND session_key=? AND message_id=? AND class='scoped-intent' LIMIT 1`)
      .get(key, messageId, canonicalId, platform, `app:${conversationKey}`, messageId);
  }
  listScopedRecoveryDue(now: number, limit = 20, kind?: 'scoped-input' | 'handoff-intent', afterSeq = 0): ScopedRuntimeRow[] {
    if (!Number.isFinite(now) || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new Error('scoped-custody-invalid-scan');
    if (kind !== undefined && kind !== 'scoped-input' && kind !== 'handoff-intent') throw new Error('scoped-custody-invalid-scan');
    if (!Number.isSafeInteger(afterSeq) || afterSeq < 0) throw new Error('scoped-custody-invalid-scan');
    const rows = this.#db.prepare(`SELECT e.enqueue_seq FROM entries e WHERE
      ((entry_kind='scoped-runtime' AND json_extract(scoped_custody,'$.status') NOT IN ('answered','permission-revoked','lost')
      AND json_extract(scoped_custody,'$.nextReviewAt') <= @now
      AND (json_extract(scoped_custody,'$.claim.until') IS NULL OR json_extract(scoped_custody,'$.claim.until') <= @now))
      OR (entry_kind='legacy' AND state != 'scoped-transferred'
      AND EXISTS(SELECT 1 FROM receipts r WHERE r.session_key=e.session_key AND r.message_id=e.message_id AND r.class='scoped-intent')
      AND COALESCE(json_extract(scoped_intent_recovery,'$.nextReviewAt'),0) <= @now
      AND COALESCE(json_extract(scoped_intent_recovery,'$.claim.until'),0) <= @now))
      AND (@kind IS NULL OR (@kind='scoped-input' AND entry_kind='scoped-runtime') OR (@kind='handoff-intent' AND entry_kind='legacy'))
      AND e.enqueue_seq > @afterSeq
      ORDER BY enqueue_seq LIMIT @limit`).all({now,limit,kind:kind??null,afterSeq}) as Array<{enqueue_seq:number}>;
    return rows.map((r) => this.getScopedCustodyCase(r.enqueue_seq)!);
  }

  private mutateScoped(seq: number, mutate: (row: ScopedRuntimeRow) => boolean): ScopedRuntimeRow | null {
    return this.#db.transaction(() => {
      const row = this.getScopedCustodyCase(seq);
      if (!row || !mutate(row)) return null;
      if(row.kind==='scoped-input') this.#db.prepare(`UPDATE entries SET scoped_custody=? WHERE entry_kind='scoped-runtime' AND enqueue_seq=?`).run(JSON.stringify(row.data),seq);
      else this.#db.prepare(`UPDATE entries SET scoped_intent_recovery=? WHERE entry_kind='legacy' AND enqueue_seq=?`).run(JSON.stringify(row.data),seq);
      return row;
    })() as ScopedRuntimeRow | null;
  }
  claimScopedRecovery(seq: number, owner: string, now: number, until: number): ScopedRuntimeClaim | null {
    if (!owner || !Number.isFinite(now) || !Number.isFinite(until) || until <= now) return null;
    const row = this.mutateScoped(seq,(r) => {
      if (['answered','permission-revoked','lost'].includes(r.data.status) || r.data.nextReviewAt > now || r.data.claim && r.data.claim.until > now) return false;
      r.data.claim = {owner,generation:(r.data.claim?.generation ?? 0)+1,until};
      if(r.kind==='handoff-intent') this.#db.prepare(`UPDATE entries SET state='claimed' WHERE entry_kind='legacy' AND enqueue_seq=? AND state='queued'`).run(seq);
      return true;
    });
    return row?.data.claim ?? null;
  }
  beginScopedRuntimePreparation(seq: number, claim: ScopedRuntimeClaim, now: number): ScopedRuntimeRow | null {
    return this.mutateScoped(seq, row => {
      if (row.kind !== 'scoped-input' || !this.scopedClaimMatches(row, claim, now)
        || !scopedRuntimePreparationMayCreate(row.data)) return false;
      row.data.preparationStarted = true;
      row.data.reason = 'runtime-preparation-started';
      return true;
    });
  }
  beginScopedSubmission(seq: number, claim: ScopedRuntimeClaim, binding: ScopedRuntimeBinding, now: number): ScopedRuntimeRow | null {
    if (!binding.inputId || !binding.runtimeId || !binding.sessionId || !binding.ownerMachineId
      || !Number.isSafeInteger(binding.ownerEpoch) || binding.ownerEpoch < 0) return null;
    return this.mutateScoped(seq,(r) => {
      if (r.kind!=='scoped-input' || !this.scopedClaimMatches(r,claim,now) || r.data.binding || binding.audienceKey !== r.data.audienceKey) return false;
      r.data.binding = binding; r.data.reason = 'submission-started'; return true;
    });
  }
  recordScopedRuntimeEvent(seq: number, event: ScopedRuntimeEvent): boolean {
    return !!this.mutateScoped(seq,(r) => {
      const b=r.data.binding;
      if (!['submitted','accepted','completed','failed','reply-sent','reply-refused','reply-unknown'].includes(event.kind)) return false;
      const nativeTurn=r.data.events.find((e)=>e.turnId)?.turnId;
      if (['accepted','completed','reply-sent'].includes(event.kind) && !event.turnId) return false;
      if (nativeTurn && event.turnId && nativeTurn!==event.turnId) return false;
      if (!b || event.inputId!==b.inputId || event.runtimeId!==b.runtimeId || event.sessionId!==b.sessionId
        || event.audienceKey!==b.audienceKey || !Number.isFinite(event.at) || !event.id) return false;
      const prior=r.data.events.find((e)=>e.id===event.id);
      if (prior) return JSON.stringify(prior)===JSON.stringify(event);
      if (r.data.events.length>=64) return false;
      r.data.events.push(event); return true;
    });
  }
  settleScopedRecovery(seq: number, claim: ScopedRuntimeClaim, now: number, outcome: {
    status: ScopedRuntimeStatus; reason: string; nextReviewAt: number; noticeReceipt?: string | null;
  }): boolean {
    return !!this.mutateScoped(seq,(r) => {
      if (!this.scopedClaimMatches(r,claim,now) || !Number.isFinite(outcome.nextReviewAt) || !outcome.reason) return false;
      r.data.status=outcome.status; r.data.reason=outcome.reason; r.data.nextReviewAt=outcome.nextReviewAt;
      if(outcome.noticeReceipt) { r.data.noticeReceipt=outcome.noticeReceipt; r.data.noticeStatus=outcome.status; }
      // Retain generation so a stale prior claim cannot regain ownership.
      r.data.claim={...claim,until:now}; return true;
    });
  }
  ownsScopedRecoveryClaim(seq: number, claim: ScopedRuntimeClaim, now: number): boolean {
    const row=this.getScopedCustodyCase(seq);
    return !!row && this.scopedClaimMatches(row,claim,now);
  }
  private scopedClaimMatches(row: ScopedRuntimeRow, claim: ScopedRuntimeClaim, now: number): boolean {
    const held=row.data.claim;
    return !!held && held.owner===claim.owner && held.generation===claim.generation && held.until===claim.until && held.until>now;
  }

  pathOnDisk(): string {
    return this.#path;
  }

  close(): void {
    try { this.#db.close(); } catch { /* best-effort */ }
  }

  // ── Enqueue (tri-state, one transaction) ────────────────────────────

  /**
   * Take custody of a message. One transaction: existence check + bounds +
   * (possible per-session eviction) + insert (spec §1 Transactions/Bounds).
   *
   * Tri-state semantics (spec §1):
   *  - existing row non-terminal or `delivered` → `already-queued` (custody
   *    re-affirmed — correct dedupe);
   *  - existing row `expired`/`dropped-overflow` → `refused` (the prior
   *    instance was loss-reported; re-affirming custody against a row that
   *    will never dispatch would be silent loss);
   *  - oversize payload → `refused`;
   *  - `hardMaxTotal` reached → `refused` (even carve-out appends);
   *  - `maxTotal` reached and the session has nothing queued → `refused`
   *    (FIRST entries refused; sessions already queued may append);
   *  - `maxPerSession` reached → evict that session's oldest `queued` row
   *    (never `claimed`) as `dropped-overflow`, returned for loss-reporting.
   *
   * Storage failures (ENOSPC etc.) THROW — the caller maps a throw to
   * `refused` → fall-through (the fail-safe direction, spec §1 round-5).
   * Enqueue must be the caller's last fallible step before returning its
   * outcome (no-throw-after-commit invariant, §2.2).
   */
  enqueue(input: EnqueueInput, bounds: InboundQueueBounds): EnqueueOutcome {
    const payloadBytes = Buffer.byteLength(input.payload, 'utf-8');
    if (payloadBytes > bounds.maxPayloadBytes) {
      return { result: 'refused', reason: 'payload-oversize' };
    }

    const tx = this.#db.transaction((): EnqueueOutcome => {
      const existing = this.#db
        .prepare(`SELECT state FROM entries WHERE entry_kind = 'legacy' AND session_key = ? AND message_id = ?`)
        .get(input.sessionKey, input.messageId) as { state: InboundEntryState } | undefined;
      if (existing) {
        if (existing.state === 'expired' || existing.state === 'dropped-overflow') {
          return { result: 'refused', reason: `prior-instance-terminal:${existing.state}` };
        }
        return { result: 'already-queued', existingState: existing.state };
      }

      const totalRow = this.#db
        .prepare(`SELECT COUNT(*) AS n FROM entries WHERE entry_kind = 'legacy' AND state IN ('queued','claimed')`)
        .get() as { n: number };
      const sessRow = this.#db
        .prepare(`SELECT COUNT(*) AS n FROM entries WHERE entry_kind = 'legacy' AND session_key = ? AND state IN ('queued','claimed')`)
        .get(input.sessionKey) as { n: number };

      if (totalRow.n >= bounds.hardMaxTotal) {
        return { result: 'refused', reason: 'hard-max-total' };
      }
      if (totalRow.n >= bounds.maxTotal && sessRow.n === 0) {
        return { result: 'refused', reason: 'max-total-first-entry' };
      }

      let evicted: EvictedRowInfo | null = null;
      if (sessRow.n >= bounds.maxPerSession) {
        // Evict this session's oldest QUEUED row (never claimed, never fold-held:
        // a held session at its cap refuses the arrival, reported, instead).
        const victim = this.#db
          .prepare(
            `SELECT enqueue_seq, session_key, message_id, enqueued_at, payload_bytes, sender_display
               FROM entries WHERE entry_kind = 'legacy' AND session_key = ? AND state = 'queued' AND fold_id IS NULL
                 AND NOT EXISTS(SELECT 1 FROM receipts r WHERE r.session_key=entries.session_key AND r.message_id=entries.message_id AND r.class='scoped-intent')
               ORDER BY enqueue_seq ASC LIMIT 1`,
          )
          .get(input.sessionKey) as
          | { enqueue_seq: number; session_key: string; message_id: string; enqueued_at: string; payload_bytes: number; sender_display: string | null }
          | undefined;
        if (!victim) {
          // Every row claimed (all in flight), or every queued row is held by a
          // fold (§9.3: a held row is never an eviction victim) — nothing evictable.
          const held = this.#db.prepare(`SELECT 1 FROM fold_holds WHERE session_key = ?`).get(input.sessionKey);
          return { result: 'refused', reason: held ? 'max-per-session-fold-held' : 'max-per-session-all-claimed' };
        }
        this.#terminalizeInTx(victim.enqueue_seq, 'queued', 'dropped-overflow', 'overflow-evicted', input.nowIso);
        evicted = {
          sessionKey: victim.session_key,
          messageId: victim.message_id,
          enqueuedAt: victim.enqueued_at,
          payloadBytes: victim.payload_bytes,
          senderDisplay: victim.sender_display,
          reason: 'overflow-evicted',
        };
      }

      // §9.3: a message arriving while a fold holds its session is held by that fold.
      const heldBy = input.foldHeldBy ?? ((this.#db.prepare(`SELECT fold_id FROM fold_holds WHERE session_key = ?`).get(input.sessionKey) as { fold_id: string } | undefined)?.fold_id ?? null);
      const senderDisplay = input.senderEnvelope
        ? (input.senderEnvelope.firstName || input.senderEnvelope.username || (input.senderEnvelope.userId != null ? String(input.senderEnvelope.userId) : null))
        : null;
      const initialHistory = JSON.stringify([
        { state: 'queued', reason: input.reason, at: input.nowIso },
      ]);
      const res = this.#db
        .prepare(
          `INSERT INTO entries (
             session_key, message_id, payload, payload_bytes, sender_envelope,
             sender_display, topic_metadata, reason, state, enqueued_at,
             enqueued_mono, boot_session_id, lease_epoch, status_history,
             first_frozen_at, frozen_since, fold_id, fold_since, media
           ) VALUES (
             @session_key, @message_id, @payload, @payload_bytes, @sender_envelope,
             @sender_display, @topic_metadata, @reason, 'queued', @enqueued_at,
             @enqueued_mono, @boot_session_id, @lease_epoch, @status_history,
             @first_frozen_at, @frozen_since, @fold_id, @fold_since, @media
           )`,
        )
        .run({
          session_key: input.sessionKey,
          message_id: input.messageId,
          payload: input.payload,
          payload_bytes: payloadBytes,
          sender_envelope: input.senderEnvelope ? JSON.stringify(input.senderEnvelope) : null,
          sender_display: senderDisplay,
          topic_metadata: input.topicMetadata != null ? JSON.stringify(input.topicMetadata) : null,
          media: input.media != null ? JSON.stringify(input.media) : null,
          reason: input.reason,
          enqueued_at: input.nowIso,
          enqueued_mono: input.monoMs,
          boot_session_id: input.bootSessionId,
          lease_epoch: input.tenure,
          status_history: initialHistory,
          // Rows enqueued while a pause is durably in effect are frozen at
          // enqueue — same rule as freeze-at-release (§3.6 round-10).
          first_frozen_at: input.frozenAtEnqueue || heldBy ? input.nowIso : null,
          frozen_since: input.frozenAtEnqueue || heldBy ? input.nowIso : null,
          fold_id: heldBy,
          fold_since: heldBy ? input.nowIso : null,
        });
      return { result: 'queued', seq: Number(res.lastInsertRowid), evicted };
    });

    return tx() as EnqueueOutcome;
  }

  // ── Reads ────────────────────────────────────────────────────────────

  /** Point read for the custody-aware route-throw catch (§2.2): does a
   *  committed NON-TERMINAL row exist for THIS message? Indexed PK lookup.
   *  Throws propagate — the caller fails OPEN to fall-through on a read
   *  error (a bounded duplicate window, §5-enumerated). */
  hasNonTerminalRow(sessionKey: string, messageId: string): boolean {
    const row = this.#db
      .prepare(`SELECT state FROM entries WHERE entry_kind = 'legacy' AND session_key = ? AND message_id = ? AND state IN ('queued','claimed')`)
      .get(sessionKey, messageId);
    return row !== undefined;
  }

  getRow(seq: number): PendingInboundRow | null {
    const row = this.#db.prepare(`SELECT * FROM entries WHERE entry_kind = 'legacy' AND enqueue_seq = ?`).get(seq) as PendingInboundRow | undefined;
    return row ?? null;
  }

  getRowByCanonicalId(sessionKey: string, messageId: string): PendingInboundRow | null {
    const row = this.#db
      .prepare(`SELECT * FROM entries WHERE entry_kind = 'legacy' AND session_key = ? AND message_id = ?`)
      .get(sessionKey, messageId) as PendingInboundRow | undefined;
    return row ?? null;
  }

  /**
   * Head-only per-session selection (§3.2): for each session whose LOWEST
   * non-terminal seq is `queued`, due (`next_attempt_at` null or <= now), and
   * not frozen, return that head row. Successors inherit the head's schedule
   * by construction (they are simply never selected while the head exists).
   * A session whose lowest non-terminal row is `claimed` is in flight → skip.
   */
  selectEligibleHeads(nowIso: string, limit: number): PendingInboundRow[] {
    return this.#db
      .prepare(
        `SELECT e.* FROM entries e
          JOIN (
            SELECT session_key, MIN(enqueue_seq) AS head_seq
              FROM entries WHERE entry_kind = 'legacy' AND state IN ('queued','claimed')
              GROUP BY session_key
          ) h ON e.session_key = h.session_key AND e.enqueue_seq = h.head_seq
          WHERE e.state = 'queued'
            AND e.frozen_since IS NULL
            AND (e.next_attempt_at IS NULL OR e.next_attempt_at <= @now)
          ORDER BY e.enqueue_seq ASC
          LIMIT @limit`,
      )
      .all({ now: nowIso, limit }) as PendingInboundRow[];
  }

  /** Queued rows with a hold clock running — the boot-rebuild source for the
   *  in-memory held-set cache (§3.2: the first_held_at column is AUTHORITATIVE). */
  listHeldRows(): PendingInboundRow[] {
    return this.#db
      .prepare(`SELECT * FROM entries WHERE entry_kind = 'legacy' AND state = 'queued' AND first_held_at IS NOT NULL ORDER BY enqueue_seq ASC`)
      .all() as PendingInboundRow[];
  }

  /** Targeted deadline write for the §6 sleep-shift (queued rows only). */
  setNextAttempt(seq: number, nextAttemptAtIso: string | null): void {
    this.#db
      .prepare(`UPDATE entries SET next_attempt_at = ? WHERE entry_kind = 'legacy' AND enqueue_seq = ? AND state = 'queued'`)
      .run(nextAttemptAtIso, seq);
  }

  /** Scoped event-trigger reset (§3.2): make a session's queued rows due now. */
  resetNextAttempt(sessionKey: string): number {
    const res = this.#db
      .prepare(`UPDATE entries SET next_attempt_at = NULL WHERE session_key = ? AND state = 'queued'`)
      .run(sessionKey);
    return res.changes ?? 0;
  }

  /** All non-terminal rows (boot sweep, §5.3). */
  listNonTerminal(): PendingInboundRow[] {
    return this.#db
      .prepare(`SELECT * FROM entries WHERE entry_kind = 'legacy' AND state IN ('queued','claimed') ORDER BY enqueue_seq ASC`)
      .all() as PendingInboundRow[];
  }

  /** Sessions with operator-stop terminal rows still in retention — the boot
   *  sweep's PIS-veto scan (§3.4, STOP-scoped only). */
  listOperatorStopSessions(): string[] {
    return (
      this.#db
        .prepare(`SELECT DISTINCT session_key AS sk FROM entries WHERE entry_kind = 'legacy' AND terminal_reason = 'operator-stop'`)
        .all() as Array<{ sk: string }>
    ).map((r) => r.sk);
  }

  /** Per-session non-terminal counts + min seq — the mirror rebuild/reconcile
   *  source (§2.3). GROUP BY over ≤hardMaxTotal rows. */
  sessionCounts(): Array<{ session_key: string; count: number; min_seq: number }> {
    return this.#db
      .prepare(
        `SELECT session_key, COUNT(*) AS count, MIN(enqueue_seq) AS min_seq
           FROM entries WHERE entry_kind = 'legacy' AND state IN ('queued','claimed') GROUP BY session_key`,
      )
      .all() as Array<{ session_key: string; count: number; min_seq: number }>;
  }

  counts(): { queued: number; claimed: number; held: number; frozen: number; delivered24h: number; deliveredUnconfirmed24h: number; expired24h: number; droppedOverflow24h: number; oldestQueuedAt: string | null } {
    const one = (sql: string, params: Record<string, unknown> = {}): number =>
      (this.#db.prepare(sql).get(params) as { n: number }).n;
    const dayAgo = new Date(Date.now() - 24 * 3600_000).toISOString();
    const oldest = this.#db
      .prepare(`SELECT MIN(enqueued_at) AS m FROM entries WHERE entry_kind = 'legacy' AND state IN ('queued','claimed')`)
      .get() as { m: string | null };
    return {
      queued: one(`SELECT COUNT(*) AS n FROM entries WHERE entry_kind = 'legacy' AND state='queued'`),
      claimed: one(`SELECT COUNT(*) AS n FROM entries WHERE entry_kind = 'legacy' AND state='claimed'`),
      held: one(`SELECT COUNT(*) AS n FROM entries WHERE entry_kind = 'legacy' AND state='queued' AND first_held_at IS NOT NULL`),
      frozen: one(`SELECT COUNT(*) AS n FROM entries WHERE entry_kind = 'legacy' AND frozen_since IS NOT NULL AND state IN ('queued','claimed')`),
      // delivered24h EXCLUDES possibly-not-injected rows (spec round-8/9:
      // success totals never overstate; the two are summed separately).
      delivered24h: one(`SELECT COUNT(*) AS n FROM entries WHERE entry_kind = 'legacy' AND state='delivered' AND delivered_unconfirmed=0 AND enqueued_at >= @c`, { c: dayAgo }),
      deliveredUnconfirmed24h: one(`SELECT COUNT(*) AS n FROM entries WHERE entry_kind = 'legacy' AND state='delivered' AND delivered_unconfirmed=1 AND enqueued_at >= @c`, { c: dayAgo }),
      expired24h: one(`SELECT COUNT(*) AS n FROM entries WHERE entry_kind = 'legacy' AND state='expired' AND enqueued_at >= @c`, { c: dayAgo }),
      droppedOverflow24h: one(`SELECT COUNT(*) AS n FROM entries WHERE entry_kind = 'legacy' AND state='dropped-overflow' AND enqueued_at >= @c`, { c: dayAgo }),
      oldestQueuedAt: oldest.m,
    };
  }

  // ── Transitions (expected-prior-state asserted) ─────────────────────

  /** Atomic claim: queued → claimed iff still queued. Returns the claimed row
   *  or null (lost race / no longer queued). */
  claim(seq: number, nowIso: string): PendingInboundRow | null {
    const tx = this.#db.transaction((): PendingInboundRow | null => {
      const res = this.#db
        .prepare(`UPDATE entries SET state='claimed' WHERE entry_kind = 'legacy' AND enqueue_seq = ? AND state = 'queued'`)
        .run(seq);
      if (res.changes !== 1) return null;
      this.#appendHistoryInTx(seq, 'claimed', null, nowIso);
      return this.getRow(seq);
    });
    return tx() as PendingInboundRow | null;
  }

  /**
   * Generic transition with expected-prior-state assert (spec §1): mismatch is
   * a LOGGED NO-OP (returns false), never a throw. Terminal transitions null
   * payload/envelope/metadata in the same transaction (payload hygiene) while
   * the locator (timestamps, ids, sender_display, payload_bytes) survives
   * (MUST 11).
   */
  transition(
    seq: number,
    expectedPrior: InboundEntryState,
    to: InboundEntryState,
    opts: {
      nowIso: string;
      terminalReason?: string;
      deliveredUnconfirmed?: boolean;
      lastError?: string | null;
      attempts?: number;
      nextAttemptAt?: string | null;
    },
  ): boolean {
    // Only transferLegacyToScoped can establish a child-backed handoff.
    if (to === 'scoped-transferred') return false;
    const tx = this.#db.transaction((): boolean => {
      if (TERMINAL.includes(to)) {
        const ok = this.#terminalizeInTx(seq, expectedPrior, to, opts.terminalReason ?? to, opts.nowIso, opts.deliveredUnconfirmed === true);
        return ok;
      }
      const fields: string[] = ['state = @state'];
      const params: Record<string, unknown> = { seq, state: to, expected: expectedPrior };
      if (opts.lastError !== undefined) { fields.push('last_error = @last_error'); params.last_error = sanitizeError(opts.lastError); }
      if (opts.attempts !== undefined) { fields.push('attempts = @attempts'); params.attempts = opts.attempts; }
      if (opts.nextAttemptAt !== undefined) { fields.push('next_attempt_at = @next_attempt_at'); params.next_attempt_at = opts.nextAttemptAt; }
      const res = this.#db
        .prepare(`UPDATE entries SET ${fields.join(', ')} WHERE entry_kind = 'legacy' AND enqueue_seq = @seq AND state = @expected`)
        .run(params);
      if (res.changes !== 1) return false;
      this.#appendHistoryInTx(seq, to, opts.terminalReason ?? null, opts.nowIso);
      return true;
    });
    return tx() as boolean;
  }

  /** Release a claimed row back to queued with backoff (failed attempt, §3.3).
   *  When a pause is in effect the caller passes `freeze:true` — the row is
   *  frozen at release (§3.6 round-9). */
  release(seq: number, opts: { nowIso: string; attempts: number; nextAttemptAt: string | null; lastError?: string | null; freeze?: boolean }): boolean {
    const tx = this.#db.transaction((): boolean => {
      const fields = ['state = \'queued\'', 'attempts = @attempts', 'next_attempt_at = @next'];
      const params: Record<string, unknown> = { seq, attempts: opts.attempts, next: opts.nextAttemptAt };
      if (opts.lastError !== undefined) { fields.push('last_error = @err'); params.err = sanitizeError(opts.lastError); }
      // §9.3: a claimed row that returns to the queue while a fold holds its
      // session is held by that fold (the record, not dispatch timing, gates it).
      const row = this.#db.prepare(`SELECT session_key FROM entries WHERE entry_kind = 'legacy' AND enqueue_seq = ?`).get(seq) as { session_key: string } | undefined;
      const heldBy = row ? ((this.#db.prepare(`SELECT fold_id FROM fold_holds WHERE session_key = ?`).get(row.session_key) as { fold_id: string } | undefined)?.fold_id ?? null) : null;
      if (opts.freeze || heldBy) {
        fields.push('frozen_since = COALESCE(frozen_since, @now)', 'first_frozen_at = COALESCE(first_frozen_at, @now)');
        params.now = opts.nowIso;
      }
      if (heldBy) {
        fields.push('fold_id = @fold', 'fold_since = @now');
        params.fold = heldBy;
      }
      const res = this.#db
        .prepare(`UPDATE entries SET ${fields.join(', ')} WHERE entry_kind = 'legacy' AND enqueue_seq = @seq AND state = 'claimed'`)
        .run(params);
      if (res.changes !== 1) return false;
      this.#appendHistoryInTx(seq, 'queued', opts.freeze ? 'released-frozen' : 'released', opts.nowIso);
      return true;
    });
    return tx() as boolean;
  }

  /** Mark a queued head held (first_held_at set once; §4.3 cumulative clock). */
  markHeld(seq: number, nowIso: string): void {
    this.#db
      .prepare(`UPDATE entries SET first_held_at = COALESCE(first_held_at, ?) WHERE entry_kind = 'legacy' AND enqueue_seq = ? AND state = 'queued'`)
      .run(nowIso, seq);
  }

  #terminalizeInTx(
    seq: number,
    expectedPrior: InboundEntryState,
    to: InboundEntryState,
    terminalReason: string,
    nowIso: string,
    deliveredUnconfirmed = false,
  ): boolean {
    const res = this.#db
      .prepare(
        `UPDATE entries SET
           state = @to, terminal_reason = @reason,
           payload = NULL, sender_envelope = NULL, topic_metadata = NULL, media = NULL,
           frozen_since = NULL,
           delivered_unconfirmed = @unconfirmed
         WHERE entry_kind = 'legacy' AND enqueue_seq = @seq AND state = @expected
           AND (@to='scoped-transferred' OR NOT EXISTS(SELECT 1 FROM receipts r WHERE r.session_key=entries.session_key AND r.message_id=entries.message_id AND r.class='scoped-intent'))`,
      )
      .run({ seq, to, reason: terminalReason, expected: expectedPrior, unconfirmed: deliveredUnconfirmed ? 1 : 0 });
    if (res.changes !== 1) return false;
    this.#appendHistoryInTx(seq, to, terminalReason, nowIso);
    return true;
  }

  #appendHistoryInTx(seq: number, state: string, reason: string | null, atIso: string): void {
    const cur = this.#db.prepare(`SELECT status_history FROM entries WHERE entry_kind = 'legacy' AND enqueue_seq = ?`).get(seq) as
      | { status_history: string }
      | undefined;
    if (!cur) return;
    let history: unknown[];
    try {
      const parsed = JSON.parse(cur.status_history);
      history = Array.isArray(parsed) ? parsed : [];
    } catch {
      history = [];
    }
    // States/reasons/timestamps only — never content (spec §1).
    history.push(reason ? { state, reason, at: atIso } : { state, at: atIso });
    while (history.length > STATUS_HISTORY_CAP) history.shift();
    this.#db.prepare(`UPDATE entries SET status_history = ? WHERE entry_kind = 'legacy' AND enqueue_seq = ?`).run(JSON.stringify(history), seq);
  }

  // ── Receipts (§3.4) ──────────────────────────────────────────────────

  /**
   * The CONDITIONAL receipt commit (§3.6): writes the injection-class receipt
   * iff the queue row is still `claimed` — one transaction, so a stop's
   * claimed→expired transition makes a late receipt write fail atomically
   * (which aborts the inject). Returns true when the receipt committed.
   */
  writeReceiptIfClaimed(seq: number, sessionKey: string, messageId: string, nowIso: string): boolean {
    const tx = this.#db.transaction((): boolean => {
      const row = this.#db
        .prepare(`SELECT state FROM entries WHERE entry_kind = 'legacy' AND enqueue_seq = ?`)
        .get(seq) as { state: InboundEntryState } | undefined;
      if (!row || row.state !== 'claimed') return false;
      this.#db
        .prepare(
          `INSERT OR IGNORE INTO receipts (session_key, message_id, class, created_at)
           VALUES (?, ?, 'injection', ?)`,
        )
        .run(sessionKey, messageId, nowIso);
      return true;
    });
    return tx() as boolean;
  }

  getReceipt(sessionKey: string, messageId: string, cls: ReceiptClass = 'injection'): ReceiptRow | null {
    return this.#db.prepare(`SELECT * FROM receipts WHERE session_key=? AND message_id=? AND class=?`).get(sessionKey,messageId,cls) as ReceiptRow | undefined ?? null;
  }

  hasReceipt(sessionKey: string, messageId: string, cls: ReceiptClass = 'injection'): boolean {
    return (
      this.#db
        .prepare('SELECT 1 AS x FROM receipts WHERE session_key = ? AND message_id = ? AND class = ?')
        .get(sessionKey, messageId, cls) !== undefined
    );
  }

  /** Remote path (§3.4): receive-side receipt, keyed on the canonical id. */
  recordRemoteReceipt(sessionKey: string, messageId: string, nowIso: string): boolean {
    const res = this.#db
      .prepare(`INSERT OR IGNORE INTO receipts (session_key, message_id, class, created_at) VALUES (?, ?, 'remote', ?)`)
      .run(sessionKey, messageId, nowIso);
    return res.changes === 1;
  }

  /** Read-only: has this remote message already been received here? */
  hasRemoteReceipt(sessionKey: string, messageId: string): boolean {
    return !!this.#db
      .prepare(`SELECT 1 FROM receipts WHERE session_key = ? AND message_id = ? AND class = 'remote'`)
      .get(sessionKey, messageId);
  }

  /** Flip the `injected` marker after the local inject completes (§3.4 remote
   *  path round-8 — makes peer-crash-between-receipt-and-inject boot-detectable). */
  markReceiptInjected(sessionKey: string, messageId: string, cls: ReceiptClass): void {
    this.#db
      .prepare('UPDATE receipts SET injected = 1 WHERE session_key = ? AND message_id = ? AND class = ?')
      .run(sessionKey, messageId, cls);
  }

  markReceiptReported(sessionKey: string, messageId: string, cls: ReceiptClass): void {
    this.#db
      .prepare('UPDATE receipts SET reported = 1 WHERE session_key = ? AND message_id = ? AND class = ?')
      .run(sessionKey, messageId, cls);
  }

  /** Unflipped (never-injected), unreported REMOTE receipts — the boot sweep's
   *  window-6 detection surface (§3.4 remote path). REMOTE-class only: local
   *  injection-class receipts never flip a marker — their loss variant is
   *  carried by the row's `delivered_unconfirmed` flag instead. */
  findUnflippedUnreportedReceipts(): ReceiptRow[] {
    return this.#db
      .prepare(`SELECT * FROM receipts WHERE class = 'remote' AND injected = 0 AND reported = 0`)
      .all() as ReceiptRow[];
  }

  /**
   * Receipt pruning (§3.4, §3.2 backstop duty): receipts older than the cutoff
   * are pruned — but an UNFLIPPED receipt is never silently pruned: the rows
   * about to be dropped while injected=0 AND reported=0 are RETURNED so the
   * caller reports them first (report once, then prune — retention is never
   * extended; spec round-10). The prune itself runs after the caller's report
   * via `confirmPruneReceipts`.
   */
  listPrunableReceipts(cutoffIso: string): { silent: number; needsReport: ReceiptRow[] } {
    const needsReport = this.#db
      .prepare(`SELECT * FROM receipts WHERE class = 'remote' AND created_at < ? AND injected = 0 AND reported = 0`)
      .all(cutoffIso) as ReceiptRow[];
    const total = (this.#db
      .prepare(`SELECT COUNT(*) AS n FROM receipts WHERE class != 'scoped-intent' AND created_at < ?`)
      .get(cutoffIso) as { n: number }).n;
    return { silent: total - needsReport.length, needsReport };
  }

  confirmPruneReceipts(cutoffIso: string): number {
    const res = this.#db.prepare(`DELETE FROM receipts WHERE class != 'scoped-intent' AND created_at < ?`).run(cutoffIso);
    return res.changes ?? 0;
  }

  /** Delete a just-committed receipt (deliberate in-process un-commit — only
   *  legal while the caller KNOWS no inject ran; used by halt skip paths). */
  deleteReceipt(sessionKey: string, messageId: string, cls: ReceiptClass): void {
    if (cls === 'scoped-intent') return;
    this.#db
      .prepare('DELETE FROM receipts WHERE session_key = ? AND message_id = ? AND class = ?')
      .run(sessionKey, messageId, cls);
  }

  // ── Tenure (§3.5 meta) ───────────────────────────────────────────────

  /**
   * Tenure source of truth (§3.5): the queue maintains its OWN
   * acquisition-generation counter, persisted here, bumped iff the lease ref
   * tip observed at this machine's claim names a holder ≠ self. Unchanged on
   * renewals and same-holder re-acquire.
   *
   * Returns the current tenure id (`<selfMachineId>#<generation>`).
   */
  observeLeaseClaim(selfMachineId: string, tipHolderAtClaim: string | null, nowIso = new Date().toISOString()): string {
    const tx = this.#db.transaction((): string => {
      const genRow = this.#db.prepare(`SELECT value FROM meta WHERE key = 'acquisition_generation'`).get() as { value: string } | undefined;
      let gen = genRow ? Number(genRow.value) : 0;
      const startsNewTenure = !genRow || (tipHolderAtClaim !== null && tipHolderAtClaim !== selfMachineId);
      if (tipHolderAtClaim !== null && tipHolderAtClaim !== selfMachineId) {
        gen += 1;
      } else if (!genRow) {
        gen = 1; // first ever claim on this store
      }
      this.#db
        .prepare(`INSERT INTO meta (key, value) VALUES ('acquisition_generation', @v)
                  ON CONFLICT(key) DO UPDATE SET value = @v`)
        .run({ v: String(gen) });
      if (startsNewTenure) {
        this.#db
          .prepare(`INSERT INTO meta (key, value) VALUES ('tenure_started_at', @v)
                    ON CONFLICT(key) DO UPDATE SET value = @v`)
          .run({ v: nowIso });
      }
      return `${selfMachineId}#${gen}`;
    });
    return tx() as string;
  }

  currentTenure(selfMachineId: string): string | null {
    const genRow = this.#db.prepare(`SELECT value FROM meta WHERE key = 'acquisition_generation'`).get() as { value: string } | undefined;
    return genRow ? `${selfMachineId}#${genRow.value}` : null;
  }

  /** Null is intentional for stores created before this evidence existed:
   * inventing a boot-time timestamp would mislabel an older tenure as new. */
  currentTenureStartedAt(): string | null {
    const row = this.#db.prepare(`SELECT value FROM meta WHERE key = 'tenure_started_at'`).get() as { value: string } | undefined;
    return row?.value ?? null;
  }

  /** The bare generation number (capacity-heartbeat field, §5.1). */
  acquisitionGeneration(): number | null {
    const genRow = this.#db.prepare(`SELECT value FROM meta WHERE key = 'acquisition_generation'`).get() as { value: string } | undefined;
    return genRow ? Number(genRow.value) : null;
  }

  // ── Pause / freeze (§3.6) ────────────────────────────────────────────

  /** Durable pause flag — restart mid-pause stays paused. */
  setPaused(paused: boolean, nowIso: string): void {
    this.#db
      .prepare(`INSERT INTO meta (key, value) VALUES ('paused_at', @v)
                ON CONFLICT(key) DO UPDATE SET value = @v`)
      .run({ v: paused ? nowIso : '' });
  }

  isPaused(): boolean {
    const row = this.#db.prepare(`SELECT value FROM meta WHERE key = 'paused_at'`).get() as { value: string } | undefined;
    return !!row && row.value !== '';
  }

  /** Freeze all QUEUED rows (pause scope pin, §3.6 round-9 — claimed rows
   *  complete normally and freeze at release if they fail). */
  freezeQueuedRows(nowIso: string): number {
    const res = this.#db
      .prepare(
        `UPDATE entries SET
           frozen_since = @now,
           first_frozen_at = COALESCE(first_frozen_at, @now)
         WHERE state = 'queued' AND frozen_since IS NULL`,
      )
      .run({ now: nowIso });
    return res.changes ?? 0;
  }

  /**
   * Resume: fold each live frozen span into `total_frozen_ms`, clear
   * `frozen_since`, shift `next_attempt_at` deadlines by the frozen span
   * (the §6 sleep-shift pattern), and return rows whose CUMULATIVE frozen
   * time now exceeds `pauseMaxMs` — the caller terminals those as
   * `pause-expired` (the cumulative cap, §3.6 round-7/8).
   */
  resumeFrozenRows(nowIso: string, pauseMaxMs: number): { resumed: number; overCap: PendingInboundRow[] } {
    const tx = this.#db.transaction((): { resumed: number; overCap: PendingInboundRow[] } => {
      const frozen = this.#db
        // A fold-held row is the fold's (§9.3): an operator resume never releases it.
        .prepare(`SELECT * FROM entries WHERE entry_kind = 'legacy' AND frozen_since IS NOT NULL AND fold_id IS NULL AND state IN ('queued','claimed')`)
        .all() as PendingInboundRow[];
      const nowMs = Date.parse(nowIso);
      const overCap: PendingInboundRow[] = [];
      let resumed = 0;
      for (const row of frozen) {
        const sinceMs = Date.parse(row.frozen_since as string);
        const span = Number.isFinite(sinceMs) ? Math.max(0, nowMs - sinceMs) : 0;
        const total = row.total_frozen_ms + span;
        let nextAttempt = row.next_attempt_at;
        if (nextAttempt) {
          const t = Date.parse(nextAttempt);
          if (Number.isFinite(t)) nextAttempt = new Date(t + span).toISOString();
        }
        this.#db
          .prepare(
            `UPDATE entries SET total_frozen_ms = @total, frozen_since = NULL, next_attempt_at = @next
             WHERE entry_kind = 'legacy' AND enqueue_seq = @seq`,
          )
          .run({ total, next: nextAttempt, seq: row.enqueue_seq });
        resumed += 1;
        if (total > pauseMaxMs) {
          const updated = this.getRow(row.enqueue_seq);
          if (updated) overCap.push(updated);
        }
      }
      return { resumed, overCap };
    });
    return tx() as { resumed: number; overCap: PendingInboundRow[] };
  }

  /** Live cumulative frozen span for the cap check while still paused
   *  (`total_frozen_ms + (now − frozen_since)`, §1 columns round-8). */
  liveFrozenMs(row: PendingInboundRow, nowIso: string): number {
    let live = row.total_frozen_ms;
    if (row.frozen_since) {
      const since = Date.parse(row.frozen_since);
      const now = Date.parse(nowIso);
      if (Number.isFinite(since) && Number.isFinite(now)) live += Math.max(0, now - since);
    }
    return live;
  }

  // ── TTL / pruning (§3.2 backstop duties) ─────────────────────────────

  /** Rows whose TTL has expired (frozen rows excluded — TTL accounting pauses
   *  while frozen, §3.6). Caller terminals + loss-reports them. */
  listTtlExpired(nowIso: string, entryTtlMs: number): PendingInboundRow[] {
    const nowMs = Date.parse(nowIso);
    const cutoff = new Date(nowMs - entryTtlMs).toISOString();
    const rows = this.#db
      .prepare(
        `SELECT * FROM entries
          WHERE state = 'queued' AND frozen_since IS NULL AND fold_id IS NULL AND enqueued_at < @cutoff
            AND NOT EXISTS(SELECT 1 FROM receipts r WHERE r.session_key=entries.session_key AND r.message_id=entries.message_id AND r.class='scoped-intent')`,
      )
      .all({ cutoff }) as PendingInboundRow[];
    // Time a fold held the row is credited back to its TTL (§9.3: the clock is
    // frozen while the fold record is non-terminal).
    return rows.filter((r) => Date.parse(r.enqueued_at) + (r.fold_frozen_ms ?? 0) < nowMs - entryTtlMs);
  }

  // ── Fold hold (context-budget-layered-summaries §9.3 "Held inbound") ──

  /** Hold a session's queued rows for a fold. Returns how many rows it now holds. */
  holdForFold(sessionKey: string, foldId: string, nowIso: string): number {
    return this.#db.transaction((): number => this.holdForFoldTx(sessionKey, foldId, nowIso))() as number;
  }

  private holdForFoldTx(sessionKey: string, foldId: string, nowIso: string): number {
    this.#db
      .prepare(`INSERT INTO fold_holds (session_key, fold_id, since) VALUES (@k, @f, @now)
                ON CONFLICT(session_key) DO UPDATE SET fold_id = @f, since = @now`)
      .run({ k: sessionKey, f: foldId, now: nowIso });
    const res = this.#db
      .prepare(
        `UPDATE entries SET fold_id = @f, fold_since = @now,
           frozen_since = COALESCE(frozen_since, @now),
           first_frozen_at = COALESCE(first_frozen_at, @now)
         WHERE session_key = @k AND state = 'queued' AND fold_id IS NULL`,
      )
      .run({ f: foldId, now: nowIso, k: sessionKey });
    return res.changes ?? 0;
  }

  /** Sessions currently held by a fold (for hold-at-enqueue and the carrier listing). */
  foldHeldSessions(): Array<{ sessionKey: string; foldId: string }> {
    return (this.#db
      .prepare(`SELECT session_key AS sessionKey, fold_id AS foldId FROM fold_holds
                UNION
                SELECT DISTINCT session_key, fold_id FROM entries WHERE entry_kind = 'legacy' AND fold_id IS NOT NULL AND state IN ('queued','claimed')`)
      .all() as Array<{ sessionKey: string; foldId: string }>);
  }

  /**
   * Release a fold's rows (its terminal transition). The fold-held span is
   * credited to each row's TTL and next-attempt time, never to the pause cap;
   * a row that is still under an operator pause stays frozen (its pause span
   * restarts now). Returns how many rows were released.
   */
  releaseFold(foldId: string, nowIso: string): number {
    const paused = this.isPaused();
    const tx = this.#db.transaction((): number => {
      this.#db.prepare(`DELETE FROM fold_holds WHERE fold_id = @f`).run({ f: foldId });
      const rows = this.#db.prepare(`SELECT * FROM entries WHERE entry_kind = 'legacy' AND fold_id = @f`).all({ f: foldId }) as PendingInboundRow[];
      const nowMs = Date.parse(nowIso);
      for (const row of rows) {
        const since = row.fold_since ? Date.parse(row.fold_since) : NaN;
        const span = Number.isFinite(since) ? Math.max(0, nowMs - since) : 0;
        let next = row.next_attempt_at;
        if (next) {
          const t = Date.parse(next);
          if (Number.isFinite(t)) next = new Date(t + span).toISOString();
        }
        this.#db
          .prepare(
            `UPDATE entries SET fold_id = NULL, fold_since = NULL,
               fold_frozen_ms = fold_frozen_ms + @span,
               frozen_since = @frozen, next_attempt_at = @next
             WHERE entry_kind = 'legacy' AND enqueue_seq = @seq`,
          )
          .run({ span, frozen: paused ? nowIso : null, next, seq: row.enqueue_seq });
      }
      return rows.length;
    });
    return tx() as number;
  }

  /** Prune terminal rows past retention (payload already nulled at terminal). */
  pruneTerminal(cutoffIso: string): number {
    const res = this.#db
      .prepare(`DELETE FROM entries WHERE entry_kind = 'legacy' AND state IN ('delivered','expired','dropped-overflow') AND enqueued_at < ?
        AND NOT EXISTS(SELECT 1 FROM receipts r WHERE r.session_key=entries.session_key AND r.message_id=entries.message_id AND r.class='scoped-intent')`)
      .run(cutoffIso);
    return res.changes ?? 0;
  }

  /** Shadow-only cleanup: secure_delete overwrites freed content and the
   * truncate checkpoint removes stale WAL frames after each proof. */
  pruneShadowTerminal(cutoffIso: string): number {
    const pruned = this.pruneTerminal(cutoffIso);
    this.#db.pragma('wal_checkpoint(TRUNCATE)');
    return pruned;
  }

  // ── Durable counters (§2.4 + observability) ──────────────────────────

  incrementCounter(key: CounterKey, by = 1): void {
    this.#db
      .prepare(
        `INSERT INTO meta (key, value) VALUES (@k, @by)
         ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + @by AS TEXT)`,
      )
      .run({ k: `counter:${key}`, by: String(by) });
  }

  getCounter(key: CounterKey): number {
    const row = this.#db.prepare('SELECT value FROM meta WHERE key = ?').get(`counter:${key}`) as { value: string } | undefined;
    return row ? Number(row.value) : 0;
  }

  /** Persist the result only after the shadow store has committed and the row
   * has been read back. Cross-store atomicity is intentionally unnecessary:
   * a crash before this record leaves a shadow row which boot recovery counts
   * as recoveredAfterRestart instead of silently losing the evidence. */
  recordDryRunShadowCustodyResult(
    result: 'verified' | 'refused' | 'error' | 'recovered-after-restart',
    nowIso: string,
  ): void {
    const counter = result === 'recovered-after-restart'
      ? 'shadowCustodyRecoveredAfterRestart'
      : `shadowCustody${result[0].toUpperCase()}${result.slice(1)}`;
    const tx = this.#db.transaction(() => {
      this.incrementCounter(counter);
      this.#db
        .prepare(`INSERT OR IGNORE INTO meta (key, value) VALUES ('shadow_custody_first_attempt_at', @v)`)
        .run({ v: nowIso });
      if (result === 'verified' || result === 'recovered-after-restart') {
        this.#db
          .prepare(`INSERT INTO meta (key, value) VALUES ('shadow_custody_last_verified_at', @v)
                    ON CONFLICT(key) DO UPDATE SET value = @v`)
          .run({ v: nowIso });
      } else if (result === 'error') {
        this.#db
          .prepare(`INSERT INTO meta (key, value) VALUES ('shadow_custody_last_error_at', @v)
                    ON CONFLICT(key) DO UPDATE SET value = @v`)
          .run({ v: nowIso });
      }
    });
    tx();
  }

  dryRunShadowCustodyEvidence(): DryRunShadowCustodyEvidence {
    const meta = (key: string): string | null => {
      const row = this.#db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined;
      return row?.value ?? null;
    };
    return {
      verified: this.getCounter('shadowCustodyVerified'),
      refused: this.getCounter('shadowCustodyRefused'),
      errors: this.getCounter('shadowCustodyError'),
      recoveredAfterRestart: this.getCounter('shadowCustodyRecoveredAfterRestart'),
      firstAttemptAt: meta('shadow_custody_first_attempt_at'),
      lastVerifiedAt: meta('shadow_custody_last_verified_at'),
      lastErrorAt: meta('shadow_custody_last_error_at'),
    };
  }

  // ── Test-only diagnostics (no handle export) ─────────────────────────

  /** File mode check support — path only; the test stats the file itself. */
  countAll(): number {
    return (this.#db.prepare('SELECT COUNT(*) AS n FROM entries').get() as { n: number }).n;
  }
}

// ── Helpers ───────────────────────────────────────────────────────────

/** Sanitized last_error (spec §1): error class + length-capped message; the
 *  caller must never pass payload-bearing text — this cap is the backstop. */
export function sanitizeError(err: unknown): string | null {
  if (err == null) return null;
  const name = err instanceof Error ? err.constructor.name : typeof err;
  const msg = err instanceof Error ? err.message : String(err);
  return `${name}: ${msg}`.slice(0, LAST_ERROR_CAP);
}

export const PENDING_INBOUND_TERMINAL_STATES = TERMINAL;
export const PENDING_INBOUND_NON_TERMINAL_STATES = NON_TERMINAL;
