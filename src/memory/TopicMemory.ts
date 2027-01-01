/**
 * TopicMemory — SQLite-backed conversational memory per Telegram topic.
 *
 * Topic history is the HIGHEST priority context for any agent. It represents
 * what the user and agent have been working on — the living relationship.
 * All other context (identity, memory, relationships) supports this primary layer.
 *
 * Architecture:
 *   - Messages: Dual-written to JSONL (append log) AND SQLite (query layer)
 *   - Search: FTS5 full-text search over all messages, filterable by topic
 *   - Summaries: Rolling LLM-generated summaries per topic, updated on session end
 *   - Context: Session-start loads topic summary + recent messages as primary context
 *
 * The JSONL log remains the source of truth for disaster recovery.
 * SQLite is a derived query layer that can be rebuilt from JSONL at any time.
 *
 * Born from the insight: "Topic history represents the highest level of information
 * of what the user and the agent have been working on." — Justin, 2026-02-24
 */

import { APP_MESSAGE_BASE } from '../core/topicMessageOrder.js';
import { literalFtsTerms, quoteFtsTerm } from './ftsQueryTerms.js';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { NativeModuleHealer } from './NativeModuleHealer.js';
import { registerSqliteHandle } from '../core/SqliteRegistry.js';
import { formatLocalTimestamp } from '../utils/localTime.js';
import { boundedHead, BOUNDED_INPUT_MIN_CHARS } from '../core/boundedInput.js';
import { deriveRowKey } from './topicRowWriter.js';
import { reapplyImportedHistory, mergeSequence, readPublishedBatches, withTopicHistoryLock } from './topicHistoryImport.js';
import { candidateIdForRoutingKey } from '../core/conversationIdentity.js';

/**
 * Per-message bound when a topic's history is rendered into a session's
 * context (here and in the JSONL fallback in commands/server.ts). A fresh
 * session continues the conversation FROM this text, and the bootstrap's own
 * rule is "inject the FULL context inline — no truncation".
 * Derived: a Telegram message cannot exceed 4096 characters, so every Telegram
 * message (operator instructions included) now arrives whole; the old 2000 cut
 * a long instruction in half with no sign. Disclosure room on top keeps that
 * true when a longer Slack or app message is cut, and the cut says so.
 * Cost: worst case 50 messages x ~4.3k, only when every message is maximal.
 */
export const SESSION_HISTORY_MESSAGE_CHARS = 4096 + BOUNDED_INPUT_MIN_CHARS;

// Dynamic import for better-sqlite3
type Database = import('better-sqlite3').Database;

/** One message a person typed himself, with the row directly before it when that is one of the agent's. */
export interface OwnerReplyRow {
  messageId: number;
  text: string;
  timestamp: string;
  previous: { messageId: number; text: string } | null;
}

export interface TopicMessage {
  messageId: number;
  topicId: number;
  text: string;
  fromUser: boolean;
  timestamp: string;
  sessionName: string | null;
  /** Sender display name (from Telegram first_name) */
  senderName?: string;
  /** Sender @username (optional — not all Telegram users have one) */
  senderUsername?: string;
  /** Telegram numeric user ID — authoritative identity */
  telegramUserId?: number;
  /** User ID from UserManager (resolved identity) */
  userId?: string;
  /** Privacy scope for this message (default: private to the sender) */
  privacyScope?: import('../core/types.js').PrivacyScopeType;
  /** Explicit platform forwarding provenance; undefined means legacy/unknown. */
  forwarded?: boolean;
  /**
   * The channel's own message id, kept verbatim (context-budget §14 key rule):
   * Telegram the native id, Slack the `ts`, an app conversation the event id.
   * Undefined on legacy rows and on writers that predate the row writer.
   */
  channelMessageId?: string;
  /**
   * The message this one was sent as a reply to, as the channel named it. A hint for reading only,
   * never a permission. Undefined when it was no reply or when the row predates this field.
   */
  replyToMessageId?: number;
  /**
   * Set only on rows that did not come from this machine's own live channel
   * path: `relay` (a Threadline relay message mirrored in) or `a2a` (this
   * agent's own agent-to-agent traffic mirrored in), context-budget §8; or
   * `imported` (restored from a recovery file through POST /topic/import,
   * topic-history-import spec). Such rows are kept and labelled, and carry no
   * operator authority. Undefined otherwise.
   */
  origin?: TopicRowOrigin;
}

/** A message number a channel can have named, or undefined for anything else. */
export function messageNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

/** Row origins that mark a TopicMemory row as arriving from another agent (§8). */
export const TOPIC_ROW_ORIGINS = ['relay', 'a2a', 'imported'] as const;
export type TopicRowOrigin = (typeof TOPIC_ROW_ORIGINS)[number];

/** A recorded origin, or undefined for anything else (an unknown value is never guessed). */
export function coerceTopicRowOrigin(value: unknown): TopicRowOrigin | undefined {
  return typeof value === 'string' && (TOPIC_ROW_ORIGINS as readonly string[]).includes(value)
    ? value as TopicRowOrigin
    : undefined;
}

/** What a keyed insert did (context-budget §14). */
export type KeyedInsertResult =
  /** A new row landed. */
  | { outcome: 'inserted' }
  /** The database kept no row (a required field was empty); nothing was stored. */
  | { outcome: 'not-landed' }
  /** The same channel message was already stored (a replay); nothing changed. */
  | { outcome: 'duplicate' }
  /** A legacy row with this integer key and no channel id was adopted: its channel id was filled in. */
  | { outcome: 'adopted' }
  /** The integer key is held by a DIFFERENT channel message: refused, the existing row is untouched. */
  | { outcome: 'collision'; existingChannelMessageId: string }
  /** The channel id is already stored under a DIFFERENT integer key: refused (a key-rule mismatch). */
  | { outcome: 'key-mismatch'; existingMessageId: number }
  /** TopicMemory is not open. */
  | { outcome: 'not-ready' };

export interface TopicSummary {
  topicId: number;
  summary: string;
  /** One-line description of the topic's current focus (soft awareness, not a constraint) */
  purpose: string | null;
  messageCountAtSummary: number;
  lastMessageId: number;
  updatedAt: string;
}

export interface TopicMeta {
  topicId: number;
  topicName: string | null;
  messageCount: number;
  lastActivity: string;
  hasSummary: boolean;
}

export interface TopicSearchResult {
  text: string;
  topicId: number;
  fromUser: boolean;
  timestamp: string;
  messageId: number;
  rank: number;
  highlight?: string;
}

export interface TopicContext {
  /** Rolling summary of the full conversation (null if none generated yet) */
  summary: string | null;
  /** One-line description of the topic's current focus (null if not yet generated) */
  purpose: string | null;
  /** Recent messages (most recent N) */
  recentMessages: TopicMessage[];
  /** Total message count for this topic */
  totalMessages: number;
  /** Topic name if known */
  topicName: string | null;
}

const SCHEMA_VERSION = '7';

/**
 * The Slack message log, a sibling of the Telegram log in the state dir.
 *
 * A rebuild has to replay EVERY log that feeds this store, not only the one it
 * was handed: `rebuild()` deletes every row and then imports, so a log it does
 * not read is a log whose rows it destroys and cannot restore.
 */
const SLACK_LOG_BASENAME = 'slack-messages.jsonl';
/** Where imported history batches live, for log lines (topic-history-import spec). */
const IMPORT_BATCH_DIR_LABEL = 'topic-history-imports/';

/** The fields of a logged message that decide which row it becomes. */
export interface LoggedMessageKeySource {
  messageId?: number | string;
  topicId?: number | null;
  channelId?: number | string | null;
  platform?: string;
}

/** A logged message's row key, or why it has none. */
export type LoggedMessageKey =
  /** A Slack entry keyed by the §14 key rule, with its channel id kept verbatim. */
  | { kind: 'slack'; topicId: number; messageId: number; channelMessageId: string }
  /** An entry that carries its own topic id (Telegram): unchanged, legacy path. */
  | { kind: 'topic'; topicId: number; messageId: number }
  /** No key: not a Slack shape and no topic id. */
  | { kind: 'none' }
  /** A Slack entry the key rule REFUSED, with the rule's own reason. */
  | { kind: 'refused'; detail: string };

/**
 * The row key for one logged message, derived exactly as the LIVE write path
 * derives it — which is the entire requirement here, not merely having some
 * numeric key.
 *
 * `importFromJsonl` admits an entry only when it carries `entry.topicId`.
 * Slack's logger writes `channelId` and never `topicId`
 * (`MessageLogger.LogEntry`: "topic ID for Telegram, chat JID for WhatsApp"),
 * so every line of slack-messages.jsonl failed that test and was counted as
 * missing fields. That is why Slack history is unreplayable: the log is intact,
 * with real `ts` values, and the importer cannot read a line of it.
 *
 * Both halves of the key come from the functions the live path uses, called
 * rather than copied:
 *
 *   - `message_id` and `channel_message_id` from `deriveRowKey` in
 *     topicRowWriter — the §14 key rule. For Slack that is `ts × 1e6` read
 *     exactly, and for an id that is NOT a `ts` (a standalone file share) a
 *     deterministic key in the fallback range above 2^52. Re-deriving "ts times
 *     a million" here instead would agree with the rule on the common case and
 *     disagree on exactly that fallback, which is the divergence a second copy
 *     always produces.
 *   - `topic_id` from `candidateIdForRoutingKey(channelId)`, the governed
 *     32-bit sum-shift mint candidate. The live Slack dual-write passes
 *     `topicIdFor: slackChannelToSyntheticId`, and topicRowCarrier's
 *     `slackSyntheticTopicId` is the same call with a Slack-specific name; it
 *     is not imported here because topicRowCarrier imports a VALUE from this
 *     module (`coerceTopicRowOrigin`) and that would be a runtime cycle.
 *     Measured against a live store: the five negative `topic_id` values in
 *     sagemind's topic-memory.db are exactly this function's output for the
 *     five channels in its slack-messages.jsonl.
 *
 * Two mistakes this shape exists to refuse, both pinned by tests:
 *   - Keying on the raw `channelId` string (the shorthand "topicId ?? channelId")
 *     puts TEXT in an INTEGER column and files every recovered message under a
 *     SECOND topic per channel, beside the rows the live path already wrote.
 *   - The routing key is the channel ALONE. `LogEntry.threadTs` exists and
 *     `routingKeyForTuple` would fold it in, but the live dual-write hashes
 *     `channelId` only, so a thread-aware key here would split a thread's
 *     history away from the rows that path keeps writing.
 *
 * A refusal from the key rule is returned as a refusal, never as a guessed key.
 */
export function topicMemoryKeyForLogEntry(entry: LoggedMessageKeySource): LoggedMessageKey {
  // An entry carrying its own topic id is already keyed — unchanged behaviour,
  // and tested first so no Telegram row can take the Slack branch.
  if (entry.topicId != null) {
    return { kind: 'topic', topicId: entry.topicId as number, messageId: entry.messageId as number };
  }

  const channelId = entry.channelId == null ? '' : String(entry.channelId);
  if (!channelId) return { kind: 'none' };
  if (entry.platform != null && entry.platform !== 'slack') return { kind: 'none' };
  // Slack channel / DM / group ids, the shape conversationIdentity clamps on.
  if (!/^[CDG][A-Z0-9]+$/.test(channelId)) return { kind: 'none' };

  const key = deriveRowKey({ channel: 'slack', ts: String(entry.messageId ?? '') });
  if ('error' in key) return { kind: 'refused', detail: key.error };

  return {
    kind: 'slack',
    topicId: candidateIdForRoutingKey(channelId),
    messageId: key.messageId,
    channelMessageId: key.channelMessageId,
  };
}

/** What one line of a message log turned out to be. */
type ParsedLogLine =
  /** A Slack row: inserted under the key rule, so a clash is counted not dropped. */
  | { kind: 'keyed'; msg: TopicMessage & { channelMessageId: string } }
  /** A row carrying its own topic id: the legacy batched insert, unchanged. */
  | { kind: 'message'; msg: TopicMessage }
  /** Not JSON at all. */
  | { kind: 'malformed' }
  /** Valid JSON with no text, no key this store can use, or a value the store cannot hold. */
  | { kind: 'missing-fields' }
  /** A Slack entry the key rule refused. */
  | { kind: 'unkeyed'; detail: string };

/**
 * Parse one JSONL line into the row it should become.
 *
 * ONE predicate, shared by `importFromJsonl` and by the pre-flight scan
 * `rebuild()` runs BEFORE it deletes anything. Two copies of this decision
 * would let the scan promise a restore the import does not perform — the same
 * class of bug being fixed here, one layer up.
 */
function parseLogLine(line: string): ParsedLogLine {
  let entry: any;
  try {
    entry = JSON.parse(line);
  } catch {
    // @silent-fallback-ok — JSONL parse error; counted and surfaced by the caller.
    return { kind: 'malformed' };
  }

  if (!entry || !entry.text) return { kind: 'missing-fields' };
  // The admission test models the TABLE, not only the parser. `text` and
  // `timestamp` are the two columns the writers bind from the entry that the
  // schema declares NOT NULL: `messages.text`, `messages.timestamp`, and
  // `topic_meta.last_activity`, which `insertMessage` fills from that same
  // `timestamp`. A line without one cannot become a row, so counting it as
  // restorable made `rebuild()`'s pre-flight promise a restore the import
  // could not perform — and `rebuild()` deletes on the strength of that count.
  // Measured 2026-11-16: a Slack-keyed line with no `timestamp` was counted
  // restorable, the delete ran, and the keyed insert then threw
  // `NOT NULL constraint failed: topic_meta.last_activity` with the store
  // already empty. Nothing is lost by refusing it here: no row of this shape
  // has ever been storable. Only NULL/absent is refused, because NULL is what
  // the constraint refuses — `timestamp: ''` stores, and always has.
  if (entry.timestamp == null) return { kind: 'missing-fields' };

  const key = topicMemoryKeyForLogEntry(entry);
  if (key.kind === 'none') return { kind: 'missing-fields' };
  if (key.kind === 'refused') return { kind: 'unkeyed', detail: key.detail };

  const body: TopicMessage = {
    messageId: key.messageId,
    topicId: key.topicId,
    text: entry.text,
    fromUser: entry.fromUser ?? false,
    timestamp: entry.timestamp,
    sessionName: entry.sessionName ?? null,
    senderName: entry.senderName ?? undefined,
    senderUsername: entry.senderUsername ?? undefined,
    telegramUserId: entry.telegramUserId ?? undefined,
    userId: entry.userId ?? undefined,
    privacyScope: entry.privacyScope ?? undefined,
    forwarded: entry.forwarded == null ? undefined : entry.forwarded === true,
    origin: coerceTopicRowOrigin(entry.rowOrigin),
    replyToMessageId: messageNumber(entry.replyToMessageId),
  };

  // The store takes only text and numbers. True/false or an object in one of these fields makes the insert throw, and a list is
  // spread over the columns after it. One throwing line ended the whole import, so the server ran without its conversation memory.
  const bound: unknown[] = [body.messageId, body.topicId, body.text, body.timestamp, body.sessionName, body.senderName,
    body.senderUsername, body.telegramUserId, body.userId, body.privacyScope];
  if (bound.some((v) => v != null && typeof v !== 'string' && typeof v !== 'number')) return { kind: 'missing-fields' };

  if (key.kind === 'slack') {
    return { kind: 'keyed', msg: { ...body, channelMessageId: key.channelMessageId } };
  }
  return { kind: 'message', msg: body };
}

/**
 * Counters from one import, or summed across a rebuild's sources.
 *
 * The keyed outcomes exist because the §14 rule is that a key already held by a
 * DIFFERENT channel message is a COUNTED refusal and never a silent drop. A
 * Slack row goes through `insertKeyedMessage` for exactly that reason: the
 * batched `INSERT OR IGNORE` the Telegram path uses would swallow a collision.
 */
export interface TopicImportStats {
  /** New rows that landed. */
  imported: number;
  malformed: number;
  missingFields: number;
  /** Slack entries the key rule refused (no key was guessed for them). */
  unkeyed: number;
  /** The same channel message was already stored — a replay, nothing changed. */
  duplicate: number;
  /** A legacy row under this key had no channel id; this import filled it in. */
  adopted: number;
  /** Refused: the integer key is held by a different channel message. */
  collision: number;
  /** Refused: this channel message is stored under a different integer key. */
  keyMismatch: number;
}

/** A zeroed counter set. */
function emptyImportStats(): TopicImportStats {
  return { imported: 0, malformed: 0, missingFields: 0, unkeyed: 0, duplicate: 0, adopted: 0, collision: 0, keyMismatch: 0 };
}

/** What the most recent `rebuild()` call did, including a refusal to do anything. */
export interface TopicRebuildReport {
  /** True when the rebuild declined to delete: nothing could have restored it. */
  refused: boolean;
  reason: 'no-source-log' | 'sources-hold-no-restorable-message' | 'import-batch-unreadable'
    /** The restore threw and the delete was rolled back: the store holds what it held. */
    | 'restore-failed-rolled-back' | null;
  /** The logs the rebuild read, in order. */
  sources: string[];
  /** Rows in the store before the rebuild. */
  existingMessages: number;
  /** Rows the pre-flight scan found across every source. */
  restorable: number;
  deleted: number;
  restored: number;
}

/**
 * Map a raw SQLite row to a TopicMessage with proper type coercion.
 */
function mapRow(row: any): TopicMessage {
  return {
    ...row,
    fromUser: !!row.fromUser,
    senderName: row.senderName ?? undefined,
    senderUsername: row.senderUsername ?? undefined,
    telegramUserId: row.telegramUserId ?? undefined,
    userId: row.userId ?? undefined,
    privacyScope: row.privacyScope ?? undefined,
    forwarded: row.forwarded == null ? undefined : !!row.forwarded,
    channelMessageId: row.channelMessageId ?? undefined,
    origin: coerceTopicRowOrigin(row.origin),
    replyToMessageId: row.replyToMessageId ?? undefined,
  };
}

export class TopicMemory {
  private db: Database | null = null;
  private dbPath: string;
  private stateDir: string;
  /** Set after corruption auto-recovery — caller should reimport from JSONL */
  private _needsRebuild = false;
  /** Stats from the most recent importFromJsonl() / rebuild() call */
  private _lastImportStats: TopicImportStats | null = null;
  /** What the most recent rebuild() call did — including a refusal. */
  private _lastRebuild: TopicRebuildReport | null = null;
  /** insertKeyedMessage's statements, prepared once per open handle. */
  private keyedStmts: { db: Database; byKey: import('better-sqlite3').Statement; byChannel: import('better-sqlite3').Statement; adopt: import('better-sqlite3').Statement; fillOrigin: import('better-sqlite3').Statement } | null = null;

  constructor(stateDir: string) {
    this.stateDir = stateDir;
    this.dbPath = path.join(stateDir, 'topic-memory.db');
  }

  /**
   * Check if the database is open and ready for queries.
   * Use this to verify TopicMemory is functional before relying on it.
   */
  isReady(): boolean {
    return this.db !== null;
  }

  /**
   * Open the database and create schema if needed.
   */
  async open(): Promise<void> {
    if (this.db) return;

    const dir = path.dirname(this.dbPath);
    fs.mkdirSync(dir, { recursive: true });

    // Wrap import + construct in NativeModuleHealer so a NODE_MODULE_VERSION
    // mismatch is auto-rebuilt and retried once. See PROP-399.
    const opened = await NativeModuleHealer.openWithHeal('TopicMemory', async () => {
      const mod = await import('better-sqlite3');
      const Ctor = mod.default;
      return { Ctor, db: new Ctor(this.dbPath) };
    });
    const BetterSqlite3: any = opened.Ctor;
    this.db = opened.db;

    // Integrity check — auto-recover from corruption (JSONL is source of truth)
    if (fs.existsSync(this.dbPath) && fs.statSync(this.dbPath).size > 0) {
      try {
        const result = this.db.pragma('integrity_check') as Array<{ integrity_check: string }>;
        if (result[0]?.integrity_check !== 'ok') {
          console.warn(`[TopicMemory] Database corrupt (${result[0]?.integrity_check}) — deleting and rebuilding`);
          this.db.close();
          this.db = null;
          SafeFsExecutor.safeUnlinkSync(this.dbPath, { operation: 'src/memory/TopicMemory.ts:159' });
          for (const ext of ['-wal', '-shm']) {
            try { SafeFsExecutor.safeUnlinkSync(this.dbPath + ext, { operation: 'src/memory/TopicMemory.ts:162' }); } catch { /* may not exist */ }
          }
          this.db = new BetterSqlite3(this.dbPath);
          this._needsRebuild = true;
        }
      } catch (err) {
        // If even the integrity check fails, the db is severely corrupted
        console.warn(`[TopicMemory] Database unreadable — deleting and rebuilding:`, err);
        try { this.db?.close(); } catch { /* ignore */ }
        this.db = null;
        try { SafeFsExecutor.safeUnlinkSync(this.dbPath, { operation: 'src/memory/TopicMemory.ts:173' }); } catch { /* ignore */ }
        for (const ext of ['-wal', '-shm']) {
          try { SafeFsExecutor.safeUnlinkSync(this.dbPath + ext, { operation: 'src/memory/TopicMemory.ts:176' }); } catch { /* may not exist */ }
        }
        this.db = new BetterSqlite3(this.dbPath);
        this._needsRebuild = true;
      }
    }

    // WAL mode for concurrent reads during writes
    this.db!.pragma('journal_mode = WAL');
    this.db!.pragma('busy_timeout = 5000');

    this.createSchema();
    // Close-on-exit registry (SqliteRegistry.ts) — closed once at shutdown; the
    // closeFn reads this.db live so a corruption-rebuild reopen is still covered.
    registerSqliteHandle(() => { try { this.db?.close(); } catch { /* already closed */ } });

    // Auto-rebuild from JSONL after corruption recovery
    if (this._needsRebuild) {
      const jsonlPath = path.join(this.stateDir, 'telegram-messages.jsonl');
      if (fs.existsSync(jsonlPath)) {
        const imported = await this.importFromJsonl(jsonlPath);
        console.log(`[TopicMemory] Auto-rebuilt from JSONL: ${imported} messages reimported`);
      } else {
        console.warn('[TopicMemory] No JSONL log found for rebuild — starting fresh');
      }
      this._needsRebuild = false;
    }
  }

  /**
   * Close the database cleanly.
   */
  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  /**
   * Checkpoint the WAL file. Call after sleep/wake to flush stale WAL locks.
   * Uses PASSIVE mode (non-blocking) — safe to call at any time.
   */
  checkpoint(): void {
    if (this.db) {
      try { this.db.pragma('wal_checkpoint(PASSIVE)'); } catch { /* non-critical */ }
    }
  }

  /**
   * Create the schema if it doesn't exist, and run migrations.
   */
  private createSchema(): void {
    if (!this.db) throw new Error('Database not open');

    this.db.exec(`
      -- Schema version tracking
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT
      );

      -- All messages, indexed by topic
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        message_id INTEGER NOT NULL,
        topic_id INTEGER NOT NULL,
        text TEXT NOT NULL,
        from_user INTEGER NOT NULL DEFAULT 0,
        timestamp TEXT NOT NULL,
        session_name TEXT,
        sender_name TEXT,
        sender_username TEXT,
        telegram_user_id INTEGER,
        user_id TEXT,
        privacy_scope TEXT DEFAULT 'private',
        forwarded INTEGER,
        channel_message_id TEXT,
        origin TEXT,
        reply_to_message_id INTEGER,
        UNIQUE(message_id, topic_id)
      );

      -- Indexes for efficient topic queries
      CREATE INDEX IF NOT EXISTS idx_messages_topic ON messages(topic_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_messages_topic_id ON messages(topic_id, message_id);

      -- FTS5 full-text search over messages
      CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
        text,
        content='messages',
        content_rowid='id',
        tokenize='porter unicode61'
      );

      -- Triggers to keep FTS5 in sync with messages table
      CREATE TRIGGER IF NOT EXISTS messages_ai AFTER INSERT ON messages BEGIN
        INSERT INTO messages_fts(rowid, text) VALUES (new.id, new.text);
      END;
      CREATE TRIGGER IF NOT EXISTS messages_ad AFTER DELETE ON messages BEGIN
        INSERT INTO messages_fts(messages_fts, rowid, text) VALUES ('delete', old.id, old.text);
      END;
      CREATE TRIGGER IF NOT EXISTS messages_au AFTER UPDATE ON messages BEGIN
        INSERT INTO messages_fts(messages_fts, rowid, text) VALUES ('delete', old.id, old.text);
        INSERT INTO messages_fts(rowid, text) VALUES (new.id, new.text);
      END;

      -- Rolling summaries per topic
      CREATE TABLE IF NOT EXISTS topic_summaries (
        topic_id INTEGER PRIMARY KEY,
        summary TEXT NOT NULL,
        purpose TEXT,
        message_count_at_summary INTEGER NOT NULL DEFAULT 0,
        last_message_id INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      -- Topic metadata
      CREATE TABLE IF NOT EXISTS topic_meta (
        topic_id INTEGER PRIMARY KEY,
        topic_name TEXT,
        message_count INTEGER NOT NULL DEFAULT 0,
        last_activity TEXT NOT NULL
      );
    `);

    // Run migrations for existing databases
    this.migrateSchema();

    // Ensure indexes exist (safe for both new and migrated databases)
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(telegram_user_id)');
    // getOwnerMessagesBetween reads a span of days; by sender alone it fetches every message that person ever wrote.
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_messages_owner_time ON messages(telegram_user_id, timestamp) WHERE from_user = 1');
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_messages_user ON messages(user_id)');
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_messages_privacy ON messages(privacy_scope)');
    // Context-budget §14: one row per channel message. Partial, so legacy rows
    // (NULL channel id) never conflict with each other.
    this.db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_channel_msg ON messages(topic_id, channel_message_id) WHERE channel_message_id IS NOT NULL');

    // Set schema version
    this.db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run('schema_version', SCHEMA_VERSION);
  }

  /**
   * Run schema migrations for existing databases.
   * SQLite ALTER TABLE ADD COLUMN is safe — new columns default to NULL
   * for existing rows.
   */
  private migrateSchema(): void {
    if (!this.db) return;

    const versionRow = this.db.prepare('SELECT value FROM meta WHERE key = ?').get('schema_version') as { value: string } | undefined;
    const currentVersion = versionRow?.value ?? '0';

    if (currentVersion < '2') {
      // Migration v1 → v2: Add sender identity columns
      // (User-Agent Topology Spec, Phase 1C)
      const columns = this.db.prepare("PRAGMA table_info(messages)").all() as Array<{ name: string }>;
      const columnNames = new Set(columns.map(c => c.name));

      if (!columnNames.has('sender_name')) {
        this.db.exec('ALTER TABLE messages ADD COLUMN sender_name TEXT');
      }
      if (!columnNames.has('sender_username')) {
        this.db.exec('ALTER TABLE messages ADD COLUMN sender_username TEXT');
      }
      if (!columnNames.has('telegram_user_id')) {
        this.db.exec('ALTER TABLE messages ADD COLUMN telegram_user_id INTEGER');
      }

      // Add sender index if missing
      try {
        this.db.exec('CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(telegram_user_id)');
      } catch { /* index may already exist */ }
    }

    if (currentVersion < '3') {
      // Migration v2 → v3: Add privacy scoping columns
      // (User-Agent Topology Spec, Phase 2B)
      const columns = this.db.prepare("PRAGMA table_info(messages)").all() as Array<{ name: string }>;
      const columnNames = new Set(columns.map(c => c.name));

      if (!columnNames.has('user_id')) {
        this.db.exec("ALTER TABLE messages ADD COLUMN user_id TEXT");
      }
      if (!columnNames.has('privacy_scope')) {
        this.db.exec("ALTER TABLE messages ADD COLUMN privacy_scope TEXT DEFAULT 'private'");
      }

      // Add user_id index for privacy-filtered queries
      try {
        this.db.exec('CREATE INDEX IF NOT EXISTS idx_messages_user ON messages(user_id)');
      } catch { /* index may already exist */ }
      try {
        this.db.exec('CREATE INDEX IF NOT EXISTS idx_messages_privacy ON messages(privacy_scope)');
      } catch { /* index may already exist */ }
    }

    if (currentVersion < '4') {
      // Migration v3 → v4: Add purpose column to topic_summaries
      // Purpose tracks the topic's current focus for soft session awareness.
      const columns = this.db.prepare("PRAGMA table_info(topic_summaries)").all() as Array<{ name: string }>;
      const columnNames = new Set(columns.map(c => c.name));

      if (!columnNames.has('purpose')) {
        this.db.exec('ALTER TABLE topic_summaries ADD COLUMN purpose TEXT');
      }
    }

    if (currentVersion < '5') {
      // Migration v4 → v5: retain explicit forwarded provenance. Existing rows
      // remain NULL/unknown and therefore cannot establish operator authority.
      const columns = this.db.prepare("PRAGMA table_info(messages)").all() as Array<{ name: string }>;
      const columnNames = new Set(columns.map(c => c.name));
      if (!columnNames.has('forwarded')) {
        this.db.exec('ALTER TABLE messages ADD COLUMN forwarded INTEGER');
      }
    }

    if (currentVersion < '6') {
      // Migration v5 → v6 (context-budget-layered-summaries §14, §8): the
      // channel's own message id and the relay/A2A row origin. Both nullable
      // and inert on existing rows (unknown, never guessed). The unique index
      // on (topic_id, channel_message_id) is created after this pass.
      const columns = this.db.prepare("PRAGMA table_info(messages)").all() as Array<{ name: string }>;
      const columnNames = new Set(columns.map(c => c.name));
      if (!columnNames.has('channel_message_id')) {
        this.db.exec('ALTER TABLE messages ADD COLUMN channel_message_id TEXT');
      }
      if (!columnNames.has('origin')) {
        this.db.exec('ALTER TABLE messages ADD COLUMN origin TEXT');
      }
    }

    if (currentVersion < '7') {
      // Migration v6 → v7: the message a reply answers. Existing rows stay NULL (unknown, never guessed).
      const columns = this.db.prepare("PRAGMA table_info(messages)").all() as Array<{ name: string }>;
      if (!columns.some((c) => c.name === 'reply_to_message_id')) {
        this.db.exec('ALTER TABLE messages ADD COLUMN reply_to_message_id INTEGER');
      }
    }
  }

  // ── Message Operations ──────────────────────────────────────

  /**
   * Insert a message into the database.
   * Idempotent — duplicate messageId+topicId pairs are ignored.
   * Returns whether a new row landed: `OR IGNORE` also drops a row with an empty
   * required field, without an error.
   */
  insertMessage(msg: TopicMessage): boolean {
    if (!this.db) return false;

    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO messages (message_id, topic_id, text, from_user, timestamp, session_name, sender_name, sender_username, telegram_user_id, user_id, privacy_scope, forwarded, channel_message_id, origin, reply_to_message_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const { changes } = stmt.run(
      msg.messageId, msg.topicId, msg.text, msg.fromUser ? 1 : 0,
      msg.timestamp, msg.sessionName,
      msg.senderName ?? null, msg.senderUsername ?? null, msg.telegramUserId ?? null,
      msg.userId ?? null, msg.privacyScope ?? 'private',
      msg.forwarded == null ? null : (msg.forwarded ? 1 : 0),
      msg.channelMessageId ?? null, msg.origin ?? null, msg.replyToMessageId ?? null,
    );
    if (changes === 0) return false; // no new row: the conversation's count stays as it is

    // Update topic metadata
    this.db.prepare(`
      INSERT INTO topic_meta (topic_id, message_count, last_activity)
      VALUES (?, 1, ?)
      ON CONFLICT(topic_id) DO UPDATE SET
        message_count = message_count + 1,
        last_activity = excluded.last_activity
    `).run(msg.topicId, msg.timestamp);
    return true;
  }

  /**
   * Insert a row keyed by the channel-neutral key rule (context-budget §14):
   * the integer `messageId` derived deterministically per channel, and the
   * channel's own id in `channelMessageId` (required here). Unlike
   * `insertMessage`, this never ignores silently: a replay of the same channel
   * message is `duplicate`, and an integer key already held by a DIFFERENT
   * channel message is `collision` (refused, the stored row untouched), so the
   * caller can count it. A legacy row with this key and no channel id is
   * adopted (its channel id filled in), so rows written before the column
   * existed do not read as collisions.
   */
  insertKeyedMessage(msg: TopicMessage & { channelMessageId: string }): KeyedInsertResult {
    const db = this.db;
    if (!db) return { outcome: 'not-ready' };
    if (typeof msg.channelMessageId !== 'string' || msg.channelMessageId.length === 0) {
      throw new Error('insertKeyedMessage requires a channelMessageId');
    }
    if (!Number.isSafeInteger(msg.messageId)) {
      throw new Error(`insertKeyedMessage requires a safe-integer messageId (got ${String(msg.messageId)})`);
    }
    // Prepared once per open database (a corruption rebuild opens a new handle).
    if (!this.keyedStmts || this.keyedStmts.db !== db) {
      this.keyedStmts = {
        db,
        byKey: db.prepare('SELECT id, channel_message_id AS cmid FROM messages WHERE topic_id = ? AND message_id = ?'),
        byChannel: db.prepare('SELECT id, message_id AS mid FROM messages WHERE topic_id = ? AND channel_message_id = ?'),
        adopt: db.prepare('UPDATE messages SET channel_message_id = ?, origin = COALESCE(origin, ?) WHERE id = ?'),
        fillOrigin: db.prepare('UPDATE messages SET origin = ? WHERE id = ? AND origin IS NULL'),
      };
    }
    const st = this.keyedStmts;
    return db.transaction((): KeyedInsertResult => {
      const byKey = st.byKey.get(msg.topicId, msg.messageId) as { id: number; cmid: string | null } | undefined;
      const byChannel = st.byChannel.get(msg.topicId, msg.channelMessageId) as { id: number; mid: number } | undefined;
      if (byKey) {
        if (byKey.cmid === msg.channelMessageId) {
          // A replay that knows the row came from another agent (§8) labels an unlabelled copy:
          // the relay-path carrier brings the label from the machine that sent it. A label only
          // narrows authority, and an existing label is never changed.
          if (msg.origin) st.fillOrigin.run(msg.origin, byKey.id);
          return { outcome: 'duplicate' };
        }
        if (byKey.cmid !== null) return { outcome: 'collision', existingChannelMessageId: byKey.cmid };
        if (byChannel) return { outcome: 'key-mismatch', existingMessageId: byChannel.mid };
        st.adopt.run(msg.channelMessageId, msg.origin ?? null, byKey.id);
        return { outcome: 'adopted' };
      }
      if (byChannel) return { outcome: 'key-mismatch', existingMessageId: byChannel.mid };
      return { outcome: this.insertMessage(msg) ? 'inserted' : 'not-landed' };
    })();
  }

  /**
   * Batch-insert messages (for JSONL import).
   */
  insertMessages(messages: TopicMessage[]): number {
    if (!this.db) return 0;

    const insert = this.db.prepare(`
      INSERT OR IGNORE INTO messages (message_id, topic_id, text, from_user, timestamp, session_name, sender_name, sender_username, telegram_user_id, user_id, privacy_scope, forwarded, channel_message_id, origin, reply_to_message_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    let count = 0;
    const tx = this.db.transaction(() => {
      for (const msg of messages) {
        const result = insert.run(
          msg.messageId, msg.topicId, msg.text, msg.fromUser ? 1 : 0,
          msg.timestamp, msg.sessionName,
          msg.senderName ?? null, msg.senderUsername ?? null, msg.telegramUserId ?? null,
          msg.userId ?? null, msg.privacyScope ?? 'private',
          msg.forwarded == null ? null : (msg.forwarded ? 1 : 0),
          msg.channelMessageId ?? null, msg.origin ?? null, msg.replyToMessageId ?? null,
        );
        if (result.changes > 0) count++;
      }
    });
    tx();

    // Rebuild topic_meta from messages after bulk import
    this.rebuildTopicMeta();

    return count;
  }

  /**
   * Get recent messages for a topic.
   */
  getRecentMessages(topicId: number, limit: number = 20): TopicMessage[] {
    if (!this.db) return [];

    return this.db.prepare(`
      SELECT message_id AS messageId, topic_id AS topicId, text, from_user AS fromUser,
             timestamp, session_name AS sessionName,
             sender_name AS senderName, sender_username AS senderUsername, telegram_user_id AS telegramUserId,
             user_id AS userId, privacy_scope AS privacyScope, forwarded,
             channel_message_id AS channelMessageId, origin, reply_to_message_id AS replyToMessageId
      FROM messages
      WHERE topic_id = ?
      ORDER BY timestamp DESC, id DESC
      LIMIT ?
    `).all(topicId, limit).reverse().map(mapRow) as TopicMessage[];
  }

  /**
   * One row by the channel's own message id (context-budget §14 row carrier):
   * the sender reads the exact row it stored before carrying it to the owner.
   * Null when TopicMemory is closed or the row is absent.
   */
  getMessageByChannelId(topicId: number, channelMessageId: string): TopicMessage | null {
    if (!this.db) return null;
    const row = this.db.prepare(`
      SELECT message_id AS messageId, topic_id AS topicId, text, from_user AS fromUser,
             timestamp, session_name AS sessionName,
             sender_name AS senderName, sender_username AS senderUsername, telegram_user_id AS telegramUserId,
             user_id AS userId, privacy_scope AS privacyScope, forwarded,
             channel_message_id AS channelMessageId, origin, reply_to_message_id AS replyToMessageId
      FROM messages
      WHERE topic_id = ? AND channel_message_id = ?
      LIMIT 1
    `).get(topicId, channelMessageId);
    return row ? mapRow(row) : null;
  }

  /** Stream eligible import candidates without a recent-first limit. Identity is checked by the reader. */
  *importedMessages(): IterableIterator<TopicMessage> {
    if (!this.db) return;
    const rows = this.db.prepare(`
      SELECT message_id AS messageId, topic_id AS topicId, text, from_user AS fromUser,
             timestamp, telegram_user_id AS telegramUserId, forwarded, origin, NULL AS sessionName
      FROM messages WHERE origin = 'imported' AND from_user = 1 AND telegram_user_id IS NOT NULL
        AND (forwarded IS NULL OR forwarded = 0) AND (privacy_scope IS NULL OR privacy_scope = 'private') AND user_id IS NULL
    `).iterate();
    for (const row of rows) yield mapRow(row);
  }

  /** One row by its message number in the conversation (the unique index answers; also for rows from before the channel id was kept). */
  getMessageByNumber(topicId: number, messageId: number): TopicMessage | null {
    if (!this.db) return null;
    const row = this.db.prepare(`
      SELECT message_id AS messageId, topic_id AS topicId, text, from_user AS fromUser,
             timestamp, session_name AS sessionName,
             sender_name AS senderName, sender_username AS senderUsername, telegram_user_id AS telegramUserId,
             user_id AS userId, privacy_scope AS privacyScope, forwarded,
             channel_message_id AS channelMessageId, origin, reply_to_message_id AS replyToMessageId
      FROM messages
      WHERE topic_id = ? AND message_id = ?
      LIMIT 1
    `).get(topicId, messageId);
    return row ? mapRow(row) : null;
  }

  /**
   * Which of these integer keys does the topic hold (context-budget §14)? The
   * fold precondition reads it to confirm the carried rows are really present,
   * not only acknowledged.
   */
  presentMessageKeys(topicId: number, messageIds: number[]): Set<number> {
    return this.presentBy('message_id', topicId, messageIds) as Set<number>;
  }

  /** Which of these channel message ids does the topic hold (context-budget §14)? */
  presentChannelIds(topicId: number, channelMessageIds: string[]): Set<string> {
    return this.presentBy('channel_message_id', topicId, channelMessageIds) as Set<string>;
  }

  /** One IN query per chunk of 200 (bounded parameter count), not one read per id. */
  private presentBy(column: 'message_id' | 'channel_message_id', topicId: number, values: Array<number | string>): Set<number | string> {
    const out = new Set<number | string>();
    if (!this.db || values.length === 0) return out;
    const unique = [...new Set(values)];
    for (let i = 0; i < unique.length; i += 200) {
      const chunk = unique.slice(i, i + 200);
      const rows = this.db.prepare(`SELECT ${column} AS v FROM messages WHERE topic_id = ? AND ${column} IN (${chunk.map(() => '?').join(',')})`)
        .all(topicId, ...chunk) as Array<{ v: number | string }>;
      for (const r of rows) out.add(r.v);
    }
    return out;
  }

  /** Local messages by a verified sender, oldest first. Imported rows carry no owner authority. */
  getOwnerMessagesBetween(owner: number, since: string, before: string): TopicMessage[] {
    if (!this.db) return [];
    return this.db.prepare(`
      SELECT message_id AS messageId, topic_id AS topicId, text, from_user AS fromUser,
             timestamp, session_name AS sessionName, telegram_user_id AS telegramUserId, forwarded
      FROM messages WHERE telegram_user_id = ? AND from_user = 1 AND forwarded = 0 AND origin IS NULL
        AND timestamp >= ? AND timestamp < ?
      ORDER BY timestamp, id
    `).all(owner, since, before).map(mapRow);
  }

  /**
   * Chronological, bounded source read used by goal-realignment reconciliation.
   * `complete:false` means the caller hit the hard bound and must not claim full
   * coverage. Forwarded provenance is returned exactly: false is eligible,
   * true/undefined remain ineligible at the authority layer.
   */
  getMessagesSince(
    topicId: number,
    sinceIso: string,
    limit: number = 500,
  ): { messages: TopicMessage[]; complete: boolean } {
    if (!this.db) return { messages: [], complete: false };
    const bounded = Math.max(1, Math.min(Math.floor(limit), 2_000));
    const rows = this.db.prepare(`
      SELECT message_id AS messageId, topic_id AS topicId, text, from_user AS fromUser,
             timestamp, session_name AS sessionName,
             sender_name AS senderName, sender_username AS senderUsername,
             telegram_user_id AS telegramUserId, user_id AS userId,
             privacy_scope AS privacyScope, forwarded,
             channel_message_id AS channelMessageId, origin, reply_to_message_id AS replyToMessageId
      FROM messages
      WHERE topic_id = ? AND timestamp >= ?
      ORDER BY timestamp ASC, id ASC
      LIMIT ?
    `).all(topicId, sinceIso, bounded + 1).map(mapRow) as TopicMessage[];
    return { messages: rows.slice(0, bounded), complete: rows.length <= bounded };
  }

  /**
   * Get recent messages for a topic, filtered by user visibility.
   * Returns only messages the specified user is allowed to see.
   *
   * Visibility rules:
   *   - Messages with scope 'shared-project' or NULL are visible to everyone
   *   - Messages with scope 'private' are visible only to the owner
   *   - Messages with scope 'shared-topic' are visible to all users in that topic
   *
   * Phase 2B — User-Agent Topology Spec, Gap 9
   */
  getRecentMessagesForUser(topicId: number, userId: string, limit: number = 20): TopicMessage[] {
    if (!this.db) return [];

    return this.db.prepare(`
      SELECT message_id AS messageId, topic_id AS topicId, text, from_user AS fromUser,
             timestamp, session_name AS sessionName,
             sender_name AS senderName, sender_username AS senderUsername, telegram_user_id AS telegramUserId,
             user_id AS userId, privacy_scope AS privacyScope, forwarded,
             channel_message_id AS channelMessageId, origin, reply_to_message_id AS replyToMessageId
      FROM messages
      WHERE topic_id = ?
        AND (
          privacy_scope IS NULL
          OR privacy_scope = 'shared-project'
          OR privacy_scope = 'shared-topic'
          OR (privacy_scope = 'private' AND user_id = ?)
          OR user_id IS NULL
        )
      ORDER BY timestamp DESC, id DESC
      LIMIT ?
    `).all(topicId, userId, limit).reverse().map(mapRow) as TopicMessage[];
  }

  /**
   * Get the full context for a topic: summary + recent messages.
   * This is the primary context loader for session spawning.
   */
  getTopicContext(topicId: number, recentLimit: number = 20): TopicContext {
    if (!this.db) return { summary: null, purpose: null, recentMessages: [], totalMessages: 0, topicName: null };

    const summary = this.getTopicSummary(topicId);
    const recentMessages = this.getRecentMessages(topicId, recentLimit);
    const meta = this.getTopicMeta(topicId);

    return {
      summary: summary?.summary ?? null,
      purpose: summary?.purpose ?? null,
      recentMessages,
      totalMessages: meta?.messageCount ?? 0,
      topicName: meta?.topicName ?? null,
    };
  }

  /**
   * Get message count for a topic.
   */
  getMessageCount(topicId: number): number {
    if (!this.db) return 0;
    const row = this.db.prepare('SELECT COUNT(*) AS count FROM messages WHERE topic_id = ?').get(topicId) as any;
    return row?.count ?? 0;
  }

  /**
   * How far a layer stamped at `messageId` is behind the topic: the messages
   * (and the operator-typed ones among them) stored after that row, in
   * storage order. `null` when the stamp's row is not in this database (the
   * freshness is then unknown, never "fresh").
   * context-budget-layered-summaries §6: "as of <time>, <n> messages behind".
   */
  countMessagesAfter(topicId: number, messageId: number): { total: number; fromUser: number } | null {
    if (!this.db) return null;
    const at = this.db.prepare('SELECT MAX(id) AS id FROM messages WHERE topic_id = ? AND message_id = ?').get(topicId, messageId) as { id: number | null } | undefined;
    if (!at || at.id === null || at.id === undefined) return null;
    const row = this.db.prepare('SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN from_user = 1 THEN 1 ELSE 0 END), 0) AS fromUser FROM messages WHERE topic_id = ? AND id > ?').get(topicId, at.id) as { total: number; fromUser: number };
    return { total: row?.total ?? 0, fromUser: row?.fromUser ?? 0 };
  }

  /**
   * The sender rows the protected user corpus is built from
   * (context-budget-layered-summaries §8: U is sourced by SENDER ROW, never by
   * transcript role). Every `from_user=1` row plus every row that arrived
   * through another agent (`origin` set), in insertion order, after the
   * given SQLite row id. `complete:false` means the hard bound was hit and
   * the caller must read again from the last `rowId` it got. `messageId`
   * reads only that message's row (the current turn's, listed ahead of a
   * backfill). `maxRowId` is the topic's highest row id, so a caller can tell
   * a rebuilt database (its watermark above every row).
   */
  /**
   * The message id of the topic's LAST row in insertion order (the order
   * `messagePrecedes` uses), or null. Context-budget S7: the backfill's history bound.
   */
  lastMessageIdByRow(topicId: number): number | null {
    if (!this.db) return null;
    const r = this.db.prepare('SELECT message_id AS messageId FROM messages WHERE topic_id = ? ORDER BY id DESC LIMIT 1').get(topicId) as { messageId: number } | undefined;
    return r && Number.isSafeInteger(r.messageId) ? r.messageId : null;
  }

  getUserCorpusRows(topicId: number, opts: { afterRowId?: number; limit?: number; messageId?: number; newest?: boolean } = {}): { rows: Array<{ rowId: number; message: TopicMessage }>; complete: boolean; maxRowId: number } {
    if (!this.db) return { rows: [], complete: false, maxRowId: 0 };
    const bounded = Math.max(1, Math.min(Math.floor(opts.limit ?? 2_000), 10_000));
    const maxRowId = Number((this.db.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM messages WHERE topic_id = ?').get(topicId) as { id: number } | undefined)?.id ?? 0);
    const byMessage = opts.messageId !== undefined && Number.isSafeInteger(opts.messageId);
    const raw = this.db.prepare(`
      SELECT id AS rowId, message_id AS messageId, topic_id AS topicId, text, from_user AS fromUser,
             timestamp, session_name AS sessionName,
             sender_name AS senderName, sender_username AS senderUsername, telegram_user_id AS telegramUserId,
             user_id AS userId, privacy_scope AS privacyScope, forwarded,
             channel_message_id AS channelMessageId, origin, reply_to_message_id AS replyToMessageId
      FROM messages
      WHERE topic_id = ? AND id > ? AND (from_user = 1 OR origin IN ('relay', 'a2a'))${byMessage ? ' AND message_id = ?' : ''}
      ORDER BY id ${opts.newest ? 'DESC' : 'ASC'}
      LIMIT ?
    `).all(...[topicId, byMessage ? 0 : (opts.afterRowId ?? 0), ...(byMessage ? [opts.messageId] : []), bounded + 1]) as Array<Record<string, unknown>>;
    const rows = raw.slice(0, bounded).map((r) => {
      const { rowId, ...rest } = r;
      return { rowId: Number(rowId), message: mapRow(rest) };
    });
    return { rows, complete: raw.length <= bounded, maxRowId };
  }

  /**
   * True when `earlierMessageId` names a row of this topic inserted before the
   * row `laterMessageId` names; null when either row is not in TopicMemory
   * (the referent-stub validator reads null as "does not name a preceding message").
   */
  messagePrecedes(topicId: number, earlierMessageId: number, laterMessageId: number): boolean | null {
    if (!this.db) return null;
    const q = this.db.prepare('SELECT MAX(id) AS id FROM messages WHERE topic_id = ? AND message_id = ?');
    const a = (q.get(topicId, earlierMessageId) as { id: number | null } | undefined)?.id;
    const b = (q.get(topicId, laterMessageId) as { id: number | null } | undefined)?.id;
    if (a === null || a === undefined || b === null || b === undefined) return null;
    return a < b;
  }

  /**
   * The agent's own messages immediately preceding a row, oldest first
   * (the referent candidates a stub may name). Empty when the row is unknown.
   */
  getAgentMessagesBefore(topicId: number, messageId: number, limit: number = 3): TopicMessage[] {
    if (!this.db) return [];
    const at = this.db.prepare('SELECT MAX(id) AS id FROM messages WHERE topic_id = ? AND message_id = ?').get(topicId, messageId) as { id: number | null } | undefined;
    if (!at || at.id === null || at.id === undefined) return [];
    const bounded = Math.max(1, Math.min(Math.floor(limit), 20));
    return (this.db.prepare(`
      SELECT message_id AS messageId, topic_id AS topicId, text, from_user AS fromUser,
             timestamp, session_name AS sessionName,
             sender_name AS senderName, sender_username AS senderUsername, telegram_user_id AS telegramUserId,
             user_id AS userId, privacy_scope AS privacyScope, forwarded,
             channel_message_id AS channelMessageId, origin, reply_to_message_id AS replyToMessageId
      FROM messages
      WHERE topic_id = ? AND id < ? AND from_user = 0 AND origin IS NULL
      ORDER BY id DESC
      LIMIT ?
    `).all(topicId, at.id, bounded) as unknown[]).reverse().map(mapRow);
  }

  /**
   * What one person typed in a topic in a span of time, oldest first, each with the message directly
   * before it. Forwarded, imported and mirrored rows are not his own words and are left out.
   * The `+` keeps this read on the topic's index: by person it would pass their messages of all topics.
   */
  ownerReplies(topicId: number, ownerUid: string, sinceIso: string, beforeIso: string): OwnerReplyRow[] {
    if (!this.db) return [];
    const rows = this.db.prepare(`
      SELECT h.message_id AS messageId, h.text, h.timestamp, q.message_id AS previousId, q.text AS previousText, q.from_user AS previousFromUser
      FROM messages h
      LEFT JOIN messages q ON q.id = (
        SELECT p.id FROM messages p WHERE p.topic_id = h.topic_id AND p.timestamp <= h.timestamp AND p.id <> h.id
        ORDER BY p.timestamp DESC, p.id DESC LIMIT 1)
      WHERE h.topic_id = ? AND h.timestamp >= ? AND h.timestamp < ? AND h.from_user = 1
        AND +h.telegram_user_id = ? AND h.forwarded IS NOT 1 AND h.origin IS NULL
      ORDER BY h.timestamp, h.id
    `).all(topicId, sinceIso, beforeIso, Number(ownerUid)) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      messageId: Number(r.messageId), text: String(r.text ?? ''), timestamp: String(r.timestamp),
      previous: r.previousId !== null && r.previousFromUser === 0 ? { messageId: Number(r.previousId), text: String(r.previousText ?? '') } : null,
    }));
  }

  /**
   * The size of a topic's operator corpus (context budget §8/§11 "U size"):
   * the operator-typed rows (`from_user = 1`), their total characters, and how
   * many of them are forwarded (kept and labelled, no authority). `null` when
   * the database is not open.
   */
  operatorCorpusSize(topicId: number): { messages: number; chars: number; forwarded: number } | null {
    if (!this.db) return null;
    const row = this.db.prepare(
      'SELECT COUNT(*) AS messages, COALESCE(SUM(LENGTH(text)), 0) AS chars, COALESCE(SUM(CASE WHEN forwarded = 1 THEN 1 ELSE 0 END), 0) AS forwarded FROM messages WHERE topic_id = ? AND from_user = 1',
    ).get(topicId) as { messages: number; chars: number; forwarded: number } | undefined;
    return { messages: Number(row?.messages) || 0, chars: Number(row?.chars) || 0, forwarded: Number(row?.forwarded) || 0 };
  }

  /**
   * Get all messages by a specific user across all topics.
   * Used by /mydata export (GDPR Article 15).
   */
  getMessagesByUser(userId: string): TopicMessage[] {
    if (!this.db) return [];

    return this.db.prepare(`
      SELECT message_id AS messageId, topic_id AS topicId, text, from_user AS fromUser,
             timestamp, session_name AS sessionName,
             sender_name AS senderName, sender_username AS senderUsername, telegram_user_id AS telegramUserId,
             user_id AS userId, privacy_scope AS privacyScope, forwarded,
             channel_message_id AS channelMessageId, origin, reply_to_message_id AS replyToMessageId
      FROM messages
      WHERE user_id = ?
      ORDER BY timestamp ASC
    `).all(userId).map(mapRow) as TopicMessage[];
  }

  /**
   * Delete all messages by a specific user.
   * Used by /forget erasure (GDPR Article 17).
   * Returns the number of messages deleted.
   */
  deleteMessagesByUser(userId: string): number {
    if (!this.db) return 0;

    const result = this.db.prepare('DELETE FROM messages WHERE user_id = ?').run(userId);
    this.rebuildTopicMeta();
    return result.changes;
  }

  // ── Search ──────────────────────────────────────────────────

  /**
   * Full-text search across topic messages.
   * Optionally scoped to a single topic.
   */
  search(query: string, opts?: { topicId?: number; limit?: number }): TopicSearchResult[] {
    if (!this.db) return [];

    const sanitized = literalFtsTerms(query).map(quoteFtsTerm).join(' ');
    if (!sanitized) return [];

    const limit = Math.min(opts?.limit ?? 20, 100);

    let sql: string;
    let params: any[];

    if (opts?.topicId !== undefined) {
      sql = `
        SELECT m.message_id AS messageId, m.topic_id AS topicId, m.text, m.from_user AS fromUser,
               m.timestamp, rank,
               highlight(messages_fts, 0, '<b>', '</b>') AS highlight
        FROM messages_fts
        JOIN messages m ON m.id = messages_fts.rowid
        WHERE messages_fts MATCH ?
          AND m.topic_id = ?
        ORDER BY rank
        LIMIT ?
      `;
      params = [sanitized, opts.topicId, limit];
    } else {
      sql = `
        SELECT m.message_id AS messageId, m.topic_id AS topicId, m.text, m.from_user AS fromUser,
               m.timestamp, rank,
               highlight(messages_fts, 0, '<b>', '</b>') AS highlight
        FROM messages_fts
        JOIN messages m ON m.id = messages_fts.rowid
        WHERE messages_fts MATCH ?
        ORDER BY rank
        LIMIT ?
      `;
      params = [sanitized, limit];
    }

    return this.db.prepare(sql).all(...params).map((row: any) => ({
      ...row,
      fromUser: !!row.fromUser,
    })) as TopicSearchResult[];
  }

  /**
   * Keyword search for the conversation search route (docs/specs/conversation-search.md §2):
   * an already-built FTS5 MATCH expression, restricted IN SQL to the given topics (an empty list
   * finds nothing), best `bm25` first, newest first on a tie, at most `limit` rows. `marked` is
   * the full text with each matched token wrapped in `open` / `close`. Null when the database is
   * not open (the caller reports the index as unavailable, never as "no hits").
   */
  searchKeyword(match: string, topicIds: ReadonlyArray<number>, limit: number, open: string, close: string, filters?: { sender?: string; startAt?: string; before?: string }): Array<{
    messageId: number; topicId: number; text: string; fromUser: boolean; timestamp: string; rank: number; marked: string; replyToMessageId?: number;
  }> | null {
    if (!this.db) return null;
    if (!match || topicIds.length === 0) return [];
    const rows = this.db.prepare(`
      SELECT m.message_id AS messageId, m.topic_id AS topicId, m.text, m.from_user AS fromUser,
             m.timestamp, m.reply_to_message_id AS replyToMessageId, bm25(messages_fts) AS rank,
             highlight(messages_fts, 0, ?, ?) AS marked
      FROM messages_fts
      JOIN messages m ON m.id = messages_fts.rowid
      WHERE messages_fts MATCH ?
        AND m.topic_id IN (SELECT value FROM json_each(?))
        AND (? IS NULL OR m.from_user = ?)
        AND (? IS NULL OR julianday(m.timestamp) >= julianday(?))
        AND (? IS NULL OR julianday(m.timestamp) < julianday(?))
      ORDER BY rank, m.timestamp DESC
      LIMIT ?
    `).all(open, close, match, JSON.stringify(topicIds),
      filters?.sender ?? null, filters?.sender === 'user' ? 1 : 0,
      filters?.startAt ?? null, filters?.startAt ?? null, filters?.before ?? null, filters?.before ?? null,
      Math.max(1, Math.min(500, Math.floor(limit)))) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      messageId: Number(r.messageId), topicId: Number(r.topicId), text: String(r.text ?? ''), fromUser: !!r.fromUser,
      timestamp: String(r.timestamp ?? ''), rank: Number(r.rank), marked: String(r.marked ?? ''),
      ...(r.replyToMessageId == null ? {} : { replyToMessageId: Number(r.replyToMessageId) }),
    }));
  }

  /**
   * Meaning search (docs/specs/conversation-search.md §4): one page of rows for the embedding
   * index, newest first by row id, older than `beforeId` (null ⇒ the newest). Null when the
   * database is not open.
   */
  indexPage(beforeId: number | null, limit: number): Array<{ id: number; messageId: number; topicId: number; text: string; fromUser: boolean; timestamp: string }> | null {
    if (!this.db) return null;
    const n = Math.max(1, Math.min(1000, Math.floor(limit)));
    const rows = (beforeId === null
      ? this.db.prepare('SELECT id, message_id AS messageId, topic_id AS topicId, text, from_user AS fromUser, timestamp FROM messages ORDER BY id DESC LIMIT ?').all(n)
      : this.db.prepare('SELECT id, message_id AS messageId, topic_id AS topicId, text, from_user AS fromUser, timestamp FROM messages WHERE id < ? ORDER BY id DESC LIMIT ?').all(beforeId, n)) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: Number(r.id), messageId: Number(r.messageId), topicId: Number(r.topicId), text: String(r.text ?? ''),
      fromUser: !!r.fromUser, timestamp: String(r.timestamp ?? ''),
    }));
  }

  /** One row by topic and Telegram message id (meaning search re-reads each candidate), or null. */
  messageByKey(topicId: number, messageId: number): { text: string; fromUser: boolean; timestamp: string } | null {
    if (!this.db) return null;
    const r = this.db.prepare('SELECT text, from_user AS fromUser, timestamp FROM messages WHERE topic_id = ? AND message_id = ?').get(topicId, messageId) as Record<string, unknown> | undefined;
    return r ? { text: String(r.text ?? ''), fromUser: !!r.fromUser, timestamp: String(r.timestamp ?? '') } : null;
  }

  /** How many rows the index holds (meaning search coverage), or null when not open. */
  totalMessages(): number | null {
    if (!this.db) return null;
    return (this.db.prepare('SELECT COUNT(*) AS n FROM messages').get() as { n: number }).n;
  }

  // ── Summaries ───────────────────────────────────────────────

  /**
   * Get the rolling summary for a topic.
   */
  getTopicSummary(topicId: number): TopicSummary | null {
    if (!this.db) return null;

    const row = this.db.prepare(`
      SELECT topic_id AS topicId, summary, purpose,
             message_count_at_summary AS messageCountAtSummary,
             last_message_id AS lastMessageId, updated_at AS updatedAt
      FROM topic_summaries
      WHERE topic_id = ?
    `).get(topicId) as TopicSummary | undefined;

    return row ?? null;
  }

  /**
   * Save or update a rolling summary for a topic.
   */
  saveTopicSummary(topicId: number, summary: string, messageCount: number, lastMessageId: number, purpose?: string | null): void {
    if (!this.db) return;

    this.db.prepare(`
      INSERT INTO topic_summaries (topic_id, summary, purpose, message_count_at_summary, last_message_id, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(topic_id) DO UPDATE SET
        summary = excluded.summary,
        purpose = excluded.purpose,
        message_count_at_summary = excluded.message_count_at_summary,
        last_message_id = excluded.last_message_id,
        updated_at = excluded.updated_at
    `).run(topicId, summary, purpose ?? null, messageCount, lastMessageId, new Date().toISOString());
  }

  /**
   * Get messages since the last summary for a topic.
   * Used to generate incremental summary updates.
   */
  getMessagesSinceSummary(topicId: number): TopicMessage[] {
    if (!this.db) return [];

    const summary = this.getTopicSummary(topicId);
    const lastMessageId = summary?.lastMessageId ?? -1;
    // Compare mixed histories at the summary row. Keep the old numeric fallback for a missing
    // boundary or unreadable time, and break same-time ties by SQLite insertion order.
    const boundary = summary ? this.db.prepare(
      'SELECT id, julianday(timestamp) AS at FROM messages WHERE topic_id = ? AND message_id = ?',
    ).get(topicId, lastMessageId) as { id: number; at: number | null } | undefined : undefined;

    return this.db.prepare(`
      SELECT message_id AS messageId, topic_id AS topicId, text, from_user AS fromUser,
             timestamp, session_name AS sessionName,
             sender_name AS senderName, sender_username AS senderUsername, telegram_user_id AS telegramUserId,
             user_id AS userId, privacy_scope AS privacyScope, forwarded,
             channel_message_id AS channelMessageId, origin, reply_to_message_id AS replyToMessageId
      FROM messages
      WHERE topic_id = @topic AND CASE
        WHEN @at IS NULL OR (message_id < @app AND @last < @app) OR julianday(timestamp) IS NULL
          THEN message_id > @last
        ELSE (julianday(timestamp), id) > (@at, @row)
      END
      ORDER BY timestamp ASC, id ASC
    `).all({ topic: topicId, last: lastMessageId, app: APP_MESSAGE_BASE, at: boundary?.at ?? null, row: boundary?.id ?? null }).map(mapRow) as TopicMessage[];
  }

  /**
   * Check if a topic needs its summary updated.
   * Returns true if there are more than `threshold` new messages since the last summary.
   */
  needsSummaryUpdate(topicId: number, threshold: number = 20): boolean {
    if (!this.db) return false;

    const summary = this.getTopicSummary(topicId);
    const totalMessages = this.getMessageCount(topicId);

    if (!summary) {
      // No summary yet — need one if there are enough messages
      return totalMessages >= threshold;
    }

    return (totalMessages - summary.messageCountAtSummary) >= threshold;
  }

  // ── Topic Metadata ──────────────────────────────────────────

  /**
   * Get metadata for a topic.
   */
  getTopicMeta(topicId: number): TopicMeta | null {
    if (!this.db) return null;

    const row = this.db.prepare(`
      SELECT topic_id AS topicId, topic_name AS topicName, message_count AS messageCount,
             last_activity AS lastActivity
      FROM topic_meta
      WHERE topic_id = ?
    `).get(topicId) as any;

    if (!row) return null;

    const hasSummary = !!this.db.prepare('SELECT 1 FROM topic_summaries WHERE topic_id = ?').get(topicId);
    return { ...row, hasSummary };
  }

  /**
   * Update topic name in metadata.
   */
  setTopicName(topicId: number, name: string): void {
    if (!this.db) return;

    this.db.prepare(`
      INSERT INTO topic_meta (topic_id, topic_name, message_count, last_activity)
      VALUES (?, ?, 0, ?)
      ON CONFLICT(topic_id) DO UPDATE SET topic_name = excluded.topic_name
    `).run(topicId, name, new Date().toISOString());
  }

  /**
   * List all topics with metadata.
   */
  listTopics(): TopicMeta[] {
    if (!this.db) return [];

    const rows = this.db.prepare(`
      SELECT tm.topic_id AS topicId, tm.topic_name AS topicName,
             tm.message_count AS messageCount, tm.last_activity AS lastActivity,
             CASE WHEN ts.topic_id IS NOT NULL THEN 1 ELSE 0 END AS hasSummary
      FROM topic_meta tm
      LEFT JOIN topic_summaries ts ON ts.topic_id = tm.topic_id
      ORDER BY tm.last_activity DESC
    `).all() as any[];

    return rows.map(r => ({ ...r, hasSummary: !!r.hasSummary }));
  }

  // ── Import / Rebuild ────────────────────────────────────────

  /**
   * Import messages from the JSONL log file using streaming reads.
   * Idempotent — only inserts messages not already in the database.
   * Returns the number of new messages imported.
   *
   * Uses readline.createInterface on a read stream instead of
   * fs.readFileSync to avoid OOM on large JSONL files (100K+ messages).
   */
  async importFromJsonl(jsonlPath: string): Promise<number> {
    if (!this.db) return 0;
    if (!fs.existsSync(jsonlPath)) return 0;

    const db = this.db;
    const insert = db.prepare(`
      INSERT OR IGNORE INTO messages (message_id, topic_id, text, from_user, timestamp, session_name, sender_name, sender_username, telegram_user_id, user_id, privacy_scope, forwarded, channel_message_id, origin, reply_to_message_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const tally = emptyImportStats();
    const BATCH_SIZE = 500;
    let batch: TopicMessage[] = [];

    const flushBatch = () => {
      if (batch.length === 0) return;
      const tx = db.transaction(() => {
        for (const msg of batch) {
          const result = insert.run(
            msg.messageId, msg.topicId, msg.text, msg.fromUser ? 1 : 0,
            msg.timestamp, msg.sessionName,
            msg.senderName ?? null, msg.senderUsername ?? null, msg.telegramUserId ?? null,
            msg.userId ?? null, msg.privacyScope ?? 'private',
            msg.forwarded == null ? null : (msg.forwarded ? 1 : 0),
            msg.channelMessageId ?? null, msg.origin ?? null, msg.replyToMessageId ?? null,
          );
          if (result.changes > 0) tally.imported++;
        }
      });
      tx();
      batch = [];
    };

    const rl = readline.createInterface({
      input: fs.createReadStream(jsonlPath, { encoding: 'utf-8' }),
      crlfDelay: Infinity,
    });

    for await (const line of rl) {
      if (!line) continue;
      // parseLogLine is the single admission decision, shared with the
      // pre-flight scan in rebuild(). A Slack entry reaches a key here through
      // topicMemoryKeyForLogEntry; before that it fell into `missing-fields`.
      const parsed = parseLogLine(line);
      switch (parsed.kind) {
        case 'message':
          batch.push(parsed.msg);
          if (batch.length >= BATCH_SIZE) flushBatch();
          break;
        case 'keyed': {
          // A Slack row goes through the keyed insert, not the batch: the §14
          // rule is that a key held by a DIFFERENT channel message is a counted
          // refusal, and `INSERT OR IGNORE` cannot tell that from a replay.
          // Ordering: flush first, so a batched row and a keyed row written in
          // log order stay in log order if they ever share a topic.
          flushBatch();
          const r = this.insertKeyedMessage(parsed.msg);
          switch (r.outcome) {
            case 'inserted': tally.imported++; break;
            case 'duplicate': tally.duplicate++; break;
            case 'adopted': tally.adopted++; break;
            case 'collision': tally.collision++; break;
            case 'key-mismatch': tally.keyMismatch++; break;
            case 'not-landed': tally.missingFields++; break;
            case 'not-ready': return tally.imported;
          }
          break;
        }
        case 'malformed':
          tally.malformed++;
          break;
        case 'unkeyed':
          tally.unkeyed++;
          break;
        default:
          // Valid JSON but missing the fields we need — counted separately from
          // malformed JSON.
          tally.missingFields++;
      }
    }

    // Flush remaining
    flushBatch();

    // Rebuild topic_meta from messages after import
    this.rebuildTopicMeta();

    // Surface parse / schema problems at end of import so operators can
    // diagnose corrupted JSONL without tailing logs during the hot path.
    if (tally.malformed > 0 || tally.missingFields > 0 || tally.unkeyed > 0
        || tally.collision > 0 || tally.keyMismatch > 0) {
      console.warn(
        `[TopicMemory] importFromJsonl(${jsonlPath}): imported=${tally.imported} ` +
        `malformed_json=${tally.malformed} missing_fields=${tally.missingFields} unkeyed=${tally.unkeyed} ` +
        `duplicate=${tally.duplicate} adopted=${tally.adopted} collision=${tally.collision} key_mismatch=${tally.keyMismatch}`,
      );
    }

    this._lastImportStats = tally;
    return tally.imported;
  }

  /**
   * Returns stats from the most recent importFromJsonl() / rebuild() call.
   * Useful for tests and /topic/rebuild endpoints that want to surface
   * parse-error counts in the API response.
   */
  getLastImportStats(): TopicImportStats | null {
    return this._lastImportStats;
  }

  /** What the most recent rebuild() call did, or null if none has run. */
  getLastRebuildReport(): TopicRebuildReport | null {
    return this._lastRebuild;
  }

  /** Rows currently in the messages table. */
  private countMessages(): number {
    if (!this.db) return 0;
    const row = this.db.prepare('SELECT COUNT(*) as c FROM messages').get() as { c: number };
    return row?.c ?? 0;
  }

  /**
   * The message logs a rebuild or a full import should replay, in read order:
   * the log the caller named, plus the Slack log beside it.
   *
   * Resolved from the named log's own directory rather than from `stateDir`, so
   * a caller handing over a log somewhere else still gets that log's siblings
   * and never this store's. Non-existent paths are dropped.
   */
  private replayableLogs(primaryJsonlPath: string): string[] {
    const candidates = [
      primaryJsonlPath,
      path.join(path.dirname(primaryJsonlPath), SLACK_LOG_BASENAME),
    ];
    const seen = new Set<string>();
    return candidates.filter((p) => {
      if (seen.has(p)) return false;
      seen.add(p);
      return fs.existsSync(p);
    });
  }

  /**
   * Count the rows a set of logs could restore, WITHOUT writing anything.
   *
   * Streams every line through the same `parseLogLine` the importer uses, so
   * the number it returns is the number the import would land in an empty
   * store. This is `rebuild()`'s pre-flight: the decision to delete has to be
   * made from what the sources actually hold, and the only way to know that
   * before deleting is to read them first. One extra streaming pass on a rare,
   * manual, destructive operation is the price of not guessing.
   */
  private async countRestorable(sources: string[]): Promise<number> {
    let restorable = 0;
    for (const src of sources) {
      const rl = readline.createInterface({
        input: fs.createReadStream(src, { encoding: 'utf-8' }),
        crlfDelay: Infinity,
      });
      for await (const line of rl) {
        if (!line) continue;
        const kind = parseLogLine(line).kind;
        if (kind === 'message' || kind === 'keyed') restorable++;
      }
    }
    return restorable;
  }

  /**
   * Import every replayable log beside `primaryJsonlPath` — non-destructive and
   * idempotent (a Slack row already stored is a keyed `duplicate`, a Telegram
   * row an ignored insert).
   *
   * This is the recovery path for Slack history that was logged but never
   * importable: `importFromJsonl` could not read a Slack entry at all, so
   * slack-messages.jsonl holds rows this store has never contained. Running
   * this once replays them; running it again lands nothing.
   *
   * Defaults to the Telegram log in this store's own state dir, which is what
   * every current caller passes.
   */
  async importAllLogs(primaryJsonlPath?: string): Promise<{ total: number; perSource: Record<string, number> }> {
    const primary = primaryJsonlPath ?? path.join(this.stateDir, 'telegram-messages.jsonl');
    const perSource: Record<string, number> = {};
    let total = 0;
    if (!this.db) return { total, perSource };

    const totals = emptyImportStats();
    for (const src of this.replayableLogs(primary)) {
      const imported = await this.importFromJsonl(src);
      perSource[path.basename(src)] = imported;
      total += imported;
      const st = this._lastImportStats;
      if (st) {
        totals.malformed += st.malformed;
        totals.missingFields += st.missingFields;
        totals.unkeyed += st.unkeyed;
        totals.duplicate += st.duplicate;
        totals.adopted += st.adopted;
        totals.collision += st.collision;
        totals.keyMismatch += st.keyMismatch;
      }
    }
    // Recovered history (topic-history-import spec): published import batches
    // beside the logs are re-applied through the time-ordered merge, never
    // appended, so a rebuild restores them in message-time order. On a normal
    // boot every imported row is already present and this only reads.
    try {
      const re = await reapplyImportedHistory(this, path.dirname(primary));
      if (re.restored > 0) {
        perSource['topic-history-imports'] = re.restored;
        total += re.restored;
      }
    } catch (err) {
      // @silent-fallback-ok — logged loudly; the live logs are already replayed and the batches stay on disk for the next pass
      console.warn(`[TopicMemory] re-applying imported topic history failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    totals.imported = total;
    // Stats for the whole run, not just the last source read: a caller that
    // reports parse errors from one file of several reports a smaller number
    // than actually occurred.
    this._lastImportStats = totals;
    return { total, perSource };
  }

  /**
   * Replace an IMPORTED row's body with a live copy of the same message
   * (topic-history-import spec, "live precedence"): the live path's text,
   * sender and provenance win, and `origin` takes the live copy's own value.
   * Touches only a row whose origin is `imported`; position (row id) is kept.
   * Returns true when replaced.
   */
  supersedeImportedRow(msg: TopicMessage): boolean {
    if (!this.db) return false;
    const r = this.db.prepare(`
      UPDATE messages SET text = ?, from_user = ?, timestamp = ?, session_name = ?, sender_name = ?, sender_username = ?,
        telegram_user_id = ?, user_id = ?, forwarded = ?, origin = ?, reply_to_message_id = ?
      WHERE topic_id = ? AND message_id = ? AND origin = 'imported'
    `).run(
      msg.text, msg.fromUser ? 1 : 0, msg.timestamp, msg.sessionName ?? null, msg.senderName ?? null, msg.senderUsername ?? null,
      msg.telegramUserId ?? null, msg.userId ?? null, msg.forwarded == null ? null : (msg.forwarded ? 1 : 0), msg.origin ?? null, msg.replyToMessageId ?? null,
      msg.topicId, msg.messageId,
    );
    return r.changes > 0;
  }

  /**
   * Re-sequence ONE topic so recovered rows sit at their message time
   * (topic-history-import spec, "Timestamp-ordered merge").
   *
   * `imported` is every published imported row of the topic, present in the
   * store or not. The store's other rows are the topic's live rows; they keep
   * their exact relative order, and each imported row goes before the first
   * live row whose time is strictly later (`mergeSequence`). An imported row
   * already in the store keeps its stored copy (the store wins); one missing
   * is inserted from the batch. When nothing is missing the topic is left
   * untouched. Otherwise the topic's rows are removed and re-inserted in merged
   * order inside ONE transaction, so row ids ascend in message-time order and
   * the FTS triggers keep the search index in step. Synchronous: no live
   * write can interleave with it.
   */
  mergeTopicHistory(topicId: number, imported: TopicMessage[]): { inserted: number; total: number } {
    const db = this.db;
    if (!db || imported.length === 0) return { inserted: 0, total: 0 };
    const cols = 'message_id, topic_id, text, from_user, timestamp, session_name, sender_name, sender_username, telegram_user_id, user_id, privacy_scope, forwarded, channel_message_id, origin, reply_to_message_id';
    type Raw = { message_id: number; timestamp: string; [k: string]: unknown };
    return db.transaction(() => {
      const existing = db.prepare(`SELECT ${cols} FROM messages WHERE topic_id = ? ORDER BY id ASC`).all(topicId) as Raw[];
      const importedKeys = new Set(imported.map((m) => m.messageId));
      const storedByKey = new Map<number, Raw>();
      const live: Raw[] = [];
      for (const r of existing) {
        if (importedKeys.has(r.message_id)) storedByKey.set(r.message_id, r);
        else live.push(r);
      }
      const missing = imported.filter((m) => !storedByKey.has(m.messageId));
      if (missing.length === 0) return { inserted: 0, total: existing.length };
      const importedRows: Raw[] = imported.map((m) => storedByKey.get(m.messageId) ?? {
        message_id: m.messageId, topic_id: topicId, text: m.text, from_user: m.fromUser ? 1 : 0,
        timestamp: m.timestamp, session_name: m.sessionName ?? null,
        sender_name: m.senderName ?? null, sender_username: m.senderUsername ?? null,
        telegram_user_id: m.telegramUserId ?? null, user_id: m.userId ?? null,
        privacy_scope: m.privacyScope ?? 'private',
        forwarded: m.forwarded == null ? null : (m.forwarded ? 1 : 0),
        channel_message_id: m.channelMessageId ?? null, origin: m.origin ?? null, reply_to_message_id: m.replyToMessageId ?? null,
      });
      const merged = mergeSequence(live, importedRows.map((r) => ({ ...r, messageId: r.message_id })));
      db.prepare('DELETE FROM messages WHERE topic_id = ?').run(topicId);
      const insert = db.prepare(`INSERT INTO messages (${cols}) VALUES (@message_id, @topic_id, @text, @from_user, @timestamp, @session_name, @sender_name, @sender_username, @telegram_user_id, @user_id, @privacy_scope, @forwarded, @channel_message_id, @origin, @reply_to_message_id)`);
      for (const m of merged) {
        const r = m.row as Raw;
        insert.run({
          message_id: r.message_id, topic_id: topicId, text: r.text, from_user: r.from_user, timestamp: r.timestamp,
          session_name: r.session_name ?? null, sender_name: r.sender_name ?? null, sender_username: r.sender_username ?? null,
          telegram_user_id: r.telegram_user_id ?? null, user_id: r.user_id ?? null, privacy_scope: r.privacy_scope ?? 'private',
          forwarded: r.forwarded ?? null, channel_message_id: r.channel_message_id ?? null, origin: r.origin ?? null, reply_to_message_id: r.reply_to_message_id ?? null,
        });
      }
      db.prepare(`
        INSERT OR REPLACE INTO topic_meta (topic_id, topic_name, message_count, last_activity)
        SELECT ?, (SELECT topic_name FROM topic_meta WHERE topic_id = ?), COUNT(*), MAX(timestamp) FROM messages WHERE topic_id = ?
      `).run(topicId, topicId, topicId);
      return { inserted: missing.length, total: merged.length };
    })();
  }

  /**
   * Full rebuild — drop every message and reimport from the logs.
   *
   * Two properties this did not have, both measured against live stores:
   *
   *  1. It replays EVERY log beside the one it is given, not just that one.
   *     Before this, a rebuild deleted all rows and then read
   *     telegram-messages.jsonl alone, so every Slack row was destroyed and
   *     none restored.
   *  2. It REFUSES to delete when nothing it can read could restore what is
   *     there. On an agent with no Telegram log, the old order (delete, then
   *     import from a file that does not exist) emptied the store and returned
   *     success. A rebuild with no source is not a rebuild; it is a wipe.
   *
   * What it still does NOT promise, stated rather than implied: a message older
   * than its log's retention window is in no source, so a rebuild still loses
   * it. That has always been true for Telegram and is now equally true for
   * Slack. The counts are reported (`getLastRebuildReport()`) and a shortfall is
   * logged, so the loss is visible instead of silent — the destructive contract
   * itself is unchanged and remains the caller's to invoke.
   *
   * Summaries are kept either way: they are LLM-generated and expensive.
   */
  async rebuild(jsonlPath: string): Promise<number> {
    // One lock with POST /topic/import (topic-history-import spec): an import's
    // merge landing between the delete and the live replay below would place its
    // rows among a partial live set, and the re-apply would then see them present.
    return withTopicHistoryLock(() => this.rebuildUnlocked(jsonlPath));
  }

  private async rebuildUnlocked(jsonlPath: string): Promise<number> {
    if (!this.db) return 0;

    const sources = this.replayableLogs(jsonlPath);
    const existingMessages = this.countMessages();
    // Imported history batches (topic-history-import spec). A damaged batch line is
    // a row the rebuild could delete and never restore, so it refuses outright.
    // Batch rows count as restorable ONLY when the store holds nothing but
    // imported rows: with live rows present and no log to replay them, the
    // no-source refusal below must still hold (a batch never licenses a wipe).
    const batches = await readPublishedBatches(path.dirname(jsonlPath));
    if (batches.unreadable > 0 && existingMessages > 0) {
      console.warn(`[TopicMemory] rebuild REFUSED (import-batch-unreadable): ${batches.unreadable} damaged line(s) in ${IMPORT_BATCH_DIR_LABEL}. Nothing deleted.`);
      this._lastRebuild = {
        refused: true, reason: 'import-batch-unreadable', sources, existingMessages, restorable: 0, deleted: 0, restored: 0,
      };
      this._lastImportStats = emptyImportStats();
      return 0;
    }
    let batchRows = 0;
    for (const t of batches.byTopic.values()) batchRows += t.size;
    const liveRows = (this.db.prepare("SELECT COUNT(*) AS c FROM messages WHERE origin IS NULL OR origin != 'imported'").get() as { c: number }).c;
    const restorable = await this.countRestorable(sources) + (liveRows === 0 ? batchRows : 0);

    if (existingMessages > 0 && restorable === 0) {
      const reason = sources.length === 0 ? 'no-source-log' : 'sources-hold-no-restorable-message';
      console.warn(
        `[TopicMemory] rebuild REFUSED (${reason}): ${existingMessages} message(s) in the store and ` +
        `0 restorable from ${sources.length} source(s) [${sources.map((p) => path.basename(p)).join(', ') || 'none'}]. ` +
        `Nothing deleted. Check that the log you expect is where this store is looking.`,
      );
      this._lastRebuild = {
        refused: true, reason, sources, existingMessages, restorable, deleted: 0, restored: 0,
      };
      this._lastImportStats = emptyImportStats();
      return 0;
    }

    // The pre-flight above establishes that the sources HOLD rows. It cannot
    // establish that every one of them will LAND, and a restore that throws
    // part-way used to leave the store empty with the exception on its way to
    // the caller — the same outcome the pre-flight exists to prevent, reached
    // through a different door. So the delete is reversible for the length of
    // the restore: one copy of rows that are about to be deleted anyway,
    // dropped on the way out either way.
    //
    // NOT covered, stated rather than implied: the copy lives for this
    // connection, so a hard CRASH mid-restore (not an exception) still leaves
    // the store as the import left it. Covering that needs a durable copy and
    // a rule for a second process opening the store mid-rebuild, which is a
    // decision this change does not make.
    this.snapshotForRebuild();
    this.db.exec('DELETE FROM messages');
    this.db.exec('DELETE FROM topic_meta');
    // Keep summaries — they're LLM-generated and expensive to recreate
    this.db.exec(`INSERT INTO messages_fts(messages_fts) VALUES ('rebuild')`);

    let restored: number;
    try {
      ({ total: restored } = await this.importAllLogs(jsonlPath));
    } catch (err) {
      this.restoreRebuildSnapshot();
      this._lastRebuild = {
        refused: true, reason: 'restore-failed-rolled-back', sources, existingMessages,
        restorable, deleted: 0, restored: 0,
      };
      this._lastImportStats = emptyImportStats();
      console.error(
        `[TopicMemory] rebuild FAILED and was ROLLED BACK: the restore threw after the delete, and the `
        + `${existingMessages} message(s) that were in the store are in it again. Nothing was lost. `
        + `Cause: ${err instanceof Error ? err.message : String(err)}`,
      );
      throw err;
    } finally {
      this.dropRebuildSnapshot();
    }

    this._lastRebuild = {
      refused: false, reason: null, sources, existingMessages, restorable,
      deleted: existingMessages, restored,
    };
    if (restored < existingMessages) {
      console.warn(
        `[TopicMemory] rebuild restored ${restored} of ${existingMessages} message(s) — ` +
        `${existingMessages - restored} were in the store and are in no source log ` +
        `(older than its retention window, or written by a path that never logged them).`,
      );
    }
    return restored;
  }

  /**
   * Hold a copy of every row a rebuild's destructive step is about to delete.
   *
   * TEMP, so it belongs to this connection and cannot outlive it or be read as
   * live data: its only reader is `restoreRebuildSnapshot`, microseconds-to-
   * seconds later in the same call. `CREATE TABLE AS SELECT *` copies the
   * columns in declaration order, including `id` — which the restore's
   * `INSERT INTO ... SELECT *` depends on, and which `insertKeyedMessage`'s
   * adopt path keys on, so a restored row is the same row.
   */
  private snapshotForRebuild(): void {
    if (!this.db) return;
    this.dropRebuildSnapshot();
    this.db.exec('CREATE TEMP TABLE rebuild_snapshot_messages AS SELECT * FROM main.messages');
    this.db.exec('CREATE TEMP TABLE rebuild_snapshot_topic_meta AS SELECT * FROM main.topic_meta');
  }

  /** Put the store back as `snapshotForRebuild` found it. */
  private restoreRebuildSnapshot(): void {
    if (!this.db) return;
    const db = this.db;
    db.transaction(() => {
      db.exec('DELETE FROM main.messages');
      db.exec('DELETE FROM main.topic_meta');
      db.exec('INSERT INTO main.messages SELECT * FROM temp.rebuild_snapshot_messages');
      db.exec('INSERT INTO main.topic_meta SELECT * FROM temp.rebuild_snapshot_topic_meta');
    })();
    // messages_fts is external-content over messages: re-derive it so a
    // restored row is searchable again, as the delete path does.
    db.exec(`INSERT INTO messages_fts(messages_fts) VALUES ('rebuild')`);
  }

  private dropRebuildSnapshot(): void {
    if (!this.db) return;
    this.db.exec('DROP TABLE IF EXISTS temp.rebuild_snapshot_messages');
    this.db.exec('DROP TABLE IF EXISTS temp.rebuild_snapshot_topic_meta');
  }

  /**
   * Rebuild topic_meta counts from messages table.
   */
  private rebuildTopicMeta(): void {
    if (!this.db) return;

    this.db.exec(`
      INSERT OR REPLACE INTO topic_meta (topic_id, topic_name, message_count, last_activity)
      SELECT
        topic_id,
        (SELECT topic_name FROM topic_meta WHERE topic_id = m.topic_id),
        COUNT(*),
        MAX(timestamp)
      FROM messages m
      GROUP BY topic_id
    `);
  }

  // ── Stats ───────────────────────────────────────────────────

  /**
   * Get database statistics.
   */
  stats(): {
    totalMessages: number;
    totalTopics: number;
    topicsWithSummaries: number;
    dbSizeBytes: number;
  } {
    if (!this.db) return { totalMessages: 0, totalTopics: 0, topicsWithSummaries: 0, dbSizeBytes: 0 };

    const msgCount = (this.db.prepare('SELECT COUNT(*) AS c FROM messages').get() as any)?.c ?? 0;
    const topicCount = (this.db.prepare('SELECT COUNT(*) AS c FROM topic_meta').get() as any)?.c ?? 0;
    const summaryCount = (this.db.prepare('SELECT COUNT(*) AS c FROM topic_summaries').get() as any)?.c ?? 0;

    let dbSize = 0;
    try {
      dbSize = fs.statSync(this.dbPath).size;
    } catch { /* @silent-fallback-ok — stat returns 0, non-critical */ }

    return {
      totalMessages: msgCount,
      totalTopics: topicCount,
      topicsWithSummaries: summaryCount,
      dbSizeBytes: dbSize,
    };
  }

  /**
   * Format topic context as readable text for session injection, filtered by user.
   * Returns only messages the specified user is allowed to see.
   *
   * Phase 2B — User-Agent Topology Spec, Gap 9
   */
  formatContextForUser(topicId: number, userId: string, recentLimit: number = 30): string {
    if (!this.db) return '';

    const recentMessages = this.getRecentMessagesForUser(topicId, userId, recentLimit);
    const summary = this.getTopicSummary(topicId);
    const meta = this.getTopicMeta(topicId);

    if (recentMessages.length === 0 && !summary) return '';

    const totalMessages = meta?.messageCount ?? 0;
    const topicName = meta?.topicName ?? null;

    const lines: string[] = [];
    lines.push(`--- TOPIC CONTEXT (${totalMessages} total messages) ---`);

    if (topicName) {
      lines.push(`Topic: ${topicName}`);
    }

    if (summary?.purpose) {
      lines.push(`Current focus: ${summary.purpose}`);
    }

    if (summary) {
      lines.push('');
      lines.push('CONVERSATION SUMMARY:');
      lines.push(summary.summary);
    }

    if (recentMessages.length > 0) {
      lines.push('');
      lines.push(`RECENT MESSAGES (last ${recentMessages.length}${summary ? ', since last summary' : ''}):`);
      lines.push('');
      for (const m of recentMessages) {
        const sender = m.fromUser
          ? (m.senderName || 'User')
          : 'Agent';
        const ts = formatLocalTimestamp(m.timestamp); // local + tz label (see src/utils/localTime.ts)
        const text = boundedHead(m.text || '', SESSION_HISTORY_MESSAGE_CHARS);
        lines.push(`[${ts}] ${sender}: ${text}`);
      }
    }

    lines.push('');
    lines.push('--- END TOPIC CONTEXT ---');
    return lines.join('\n');
  }

  /**
   * Format topic context as readable text for session injection.
   * This is the primary interface for loading topic context into a session.
   */
  formatContextForSession(topicId: number, recentLimit: number = 50, opts: { standingPacket?: string | null } = {}): string {
    // Return empty string when db is not open — callers use this as a falsy check
    // to trigger JSONL fallback. A non-empty string from a broken db would
    // prevent the fallback and leave the session without conversation history.
    if (!this.db) return '';

    const ctx = this.getTopicContext(topicId, recentLimit);
    // Context budget §6 (Phase 1 S10): with the layers on, the caller passes the
    // topic's VERIFIED standing packet, which takes the summary's place (the
    // Anchor, the live ledger and the operator's recent words verbatim, then
    // H1/H2/H3 with freshness stamps). Without it: exactly today's block.
    const packet = typeof opts.standingPacket === 'string' && opts.standingPacket.length > 0 ? opts.standingPacket : null;
    if (packet) ctx.summary = null;

    // Also return empty if the db is open but has no data for this topic —
    // the JSONL might have messages that weren't imported yet.
    if (ctx.recentMessages.length === 0 && !ctx.summary && !packet) return '';

    const lines: string[] = [];

    lines.push(`--- TOPIC CONTEXT (${ctx.totalMessages} total messages) ---`);

    if (ctx.topicName) {
      lines.push(`Topic: ${ctx.topicName}`);
    }

    if (ctx.purpose) {
      lines.push(`Current focus: ${ctx.purpose}`);
    }

    if (packet) {
      lines.push('');
      lines.push(packet);
    } else if (ctx.summary) {
      lines.push('');
      lines.push('CONVERSATION SUMMARY:');
      lines.push(ctx.summary);
    }

    if (ctx.recentMessages.length > 0) {
      lines.push('');
      lines.push(`RECENT MESSAGES (last ${ctx.recentMessages.length}${ctx.summary ? ', since last summary' : ''}):`);
      lines.push('');
      for (const m of ctx.recentMessages) {
        // Use sender name when available, fall back to generic "User"
        const sender = m.fromUser
          ? (m.senderName || 'User')
          : 'Agent';
        const ts = formatLocalTimestamp(m.timestamp); // local + tz label (see src/utils/localTime.ts)
        const text = boundedHead(m.text || '', SESSION_HISTORY_MESSAGE_CHARS);
        lines.push(`[${ts}] ${sender}: ${text}`);
      }
    }

    lines.push('');
    lines.push('To search conversation history: curl http://localhost:PORT/topic/search?topic=TOPIC_ID&q=QUERY');
    lines.push('--- END TOPIC CONTEXT ---');

    return lines.join('\n');
  }
}
