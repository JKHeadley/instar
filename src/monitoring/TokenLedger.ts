/**
 * TokenLedger — read-only token-usage observability.
 *
 * Reads Claude Code's per-session JSONL transcript files at
 * `~/.claude/projects/<encoded-cwd>/<sessionId>.jsonl`, extracts
 * `assistant` lines that include `message.usage`, and rolls them up
 * into a SQLite database. Strictly read-only against the source
 * files (we only track byte offsets). The DB is dedupe-keyed on
 * `requestId`, so re-scanning is idempotent.
 *
 * No behavioral changes: the ledger never gates jobs, throttles
 * sessions, or otherwise reaches back into the runtime. It only
 * observes. Routes expose summaries to the dashboard.
 */
import Database from 'better-sqlite3';
import { timedSync } from './timedSync.js';
import { registerSqliteHandle } from '../core/SqliteRegistry.js';
import type { Database as BetterSqliteDatabase } from 'better-sqlite3';
import fs from 'node:fs';
import type { FileHandle } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { NativeModuleHealer } from '../memory/NativeModuleHealer.js';
import { parseCodexRollout, type ParsedCodexSession } from './CodexRolloutParser.js';
import type { ScanInput, ScanOutput } from './CodexRolloutScan.worker.js';
import { resolveAttribution, PRE_ATTRIBUTION_KEY } from './AttributionResolver.js';
import { SqliteReadOffThread, type SqliteQuery } from './sqliteReadOffThread.js';

/** ledger_meta marker key — set exactly once when the attribution backfill is complete. */
const ATTRIBUTION_BACKFILL_MARKER = 'attribution-backfill-v1';
/** Rows processed per backfill chunk (rowid-addressed UPDATEs). Bounds each write transaction; ~5ms/1000 rows even on a 202MB ledger. */
const ATTRIBUTION_BACKFILL_CHUNK = 2000;
/** Delay between background backfill chunks — yields the event loop so /health + requests aren't blocked. */
const ATTRIBUTION_BACKFILL_TICK_MS = 200;
/** Give up the background backfill after this many consecutive chunk failures (rows stay on the sentinel). */
const ATTRIBUTION_BACKFILL_MAX_FAILURES = 20;
const CODEX_SCAN_TIMEOUT_MS = 120_000;

/**
 * Compute a small content fingerprint for a JSONL file. Used to detect
 * file rotation/replacement even when the OS reuses the same inode number
 * after unlink+recreate (Linux kernel behavior on tmpfs/ext4).
 */
function computeHeadHash(filePath: string, size: number): string {
  const len = Math.min(size, 256);
  if (len <= 0) return 'empty';
  const buf = Buffer.alloc(len);
  let fd: number | null = null;
  try {
    fd = fs.openSync(filePath, 'r');
    fs.readSync(fd, buf, 0, len, 0);
    return fingerprintHead(buf);
  } catch {
    return 'unreadable';
  } finally {
    if (fd != null) try { fs.closeSync(fd); } catch { /* @silent-fallback-ok — closing a read-only fd; nothing to recover */ }
  }
}

function fingerprintHead(bytes: Buffer): string {
  return crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16);
}

const TOOL_HASH_SALT_KEY = 'tool-input-hash-salt';
/** Two compaction entries closer than this are one compaction (a boundary line and its summary line). */
const COMPACTION_COLLAPSE_MS = 60_000;
/** Yield the event loop after this many parsed bytes within one async scan. */
const SCAN_YIELD_BYTES = 4 * 1024 * 1024;
/** A transcript file named for its session (a uuid-shaped id). */
const SESSION_FILE_ID = /^[A-Za-z0-9][A-Za-z0-9-]{7,127}$/;
/** An operator message relayed into a session: `[telegram:<topic> …`. */
const TELEGRAM_PROMPT_TAG = /^\s*\[telegram:(\d{1,15})\b/;

/** The text of a user prompt entry, or null for a tool result / non-text entry. */
function promptText(content: unknown): string | null {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return null;
  let out = '';
  for (const b of content as Array<Record<string, unknown>>) {
    if (!b || typeof b !== 'object') continue;
    if (b.type === 'tool_result') return null;
    if (b.type === 'text' && typeof b.text === 'string') out += b.text;
  }
  return out || null;
}

/**
 * The rework key of a tool call (context budget §11): the same Read path or the
 * same Bash command, normalized. Read: the file path, normalized (offset and
 * limit ignored — a re-read of another range is still a re-read). Bash: the
 * command with surrounding whitespace trimmed and internal runs collapsed.
 * Other tools are not counted. Only a hash leaves this function.
 */
export function reworkKey(name: unknown, input: unknown, salt = ''): { tool: 'Read' | 'Bash'; hash: string } | null {
  if (!input || typeof input !== 'object') return null;
  const i = input as Record<string, unknown>;
  let tool: 'Read' | 'Bash';
  let norm: string;
  if (name === 'Read' && typeof i.file_path === 'string' && i.file_path.trim()) {
    tool = 'Read';
    norm = path.posix.normalize(i.file_path.trim().replace(/\\/g, '/')).replace(/\/+$/, '');
  } else if (name === 'Bash' && typeof i.command === 'string' && i.command.trim()) {
    tool = 'Bash';
    norm = i.command.trim().replace(/\s+/g, ' ');
  } else {
    return null;
  }
  // Salted per ledger DB, so the DB alone cannot confirm a guessed path or command.
  return { tool, hash: crypto.createHash('sha256').update(`${salt}\0${tool}\0${norm}`).digest('hex').slice(0, 32) };
}

/** Clamp a job-session key/label: trimmed, bounded, '' when absent. */
function clampKey(v: string): string {
  const t = String(v ?? '').trim();
  return t.length > 200 ? t.slice(0, 200) : t;
}

// ── Schema ────────────────────────────────────────────────────────────

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS token_events (
     request_id            TEXT PRIMARY KEY,
     uuid                  TEXT,
     session_id            TEXT NOT NULL,
     project_path          TEXT,
     ts                    INTEGER NOT NULL,
     model                 TEXT,
     input_tokens          INTEGER NOT NULL DEFAULT 0,
     output_tokens         INTEGER NOT NULL DEFAULT 0,
     cache_creation_tokens INTEGER NOT NULL DEFAULT 0,
     cache_read_tokens     INTEGER NOT NULL DEFAULT 0,
     service_tier          TEXT,
     -- Default is the PRE_ATTRIBUTION_KEY sentinel ("resolver never ran").
     -- The ingest path now resolves a real key at write time; this default
     -- only applies to rows inserted before Phase 2 was wired, which the
     -- one-shot backfill (backfillAttributionOnce) converts to resolved keys.
     attribution_key       TEXT NOT NULL DEFAULT 'unknown::pre-attribution'
   )`,
  // Migration for installs that pre-date attribution_key. This MUST run BEFORE any
  // index or query that references the column: `CREATE TABLE IF NOT EXISTS` no-ops
  // on an existing pre-attribution table, so on those installs the column only
  // appears via this ALTER. Ordering it AFTER idx_token_events_key_ts (which
  // references attribution_key) threw `no such column: attribution_key` on every
  // pre-attribution DB — and that error is NOT swallowed below — so TokenLedger
  // init failed and `/tokens/*` returned 503 permanently (token-ledger-native-heal
  // amendment, 2026-05-29). Idempotent: duplicate-column errors are swallowed in init.
  `ALTER TABLE token_events ADD COLUMN attribution_key TEXT NOT NULL DEFAULT 'unknown::pre-attribution'`,
  `CREATE INDEX IF NOT EXISTS idx_token_events_session ON token_events(session_id)`,
  `CREATE INDEX IF NOT EXISTS idx_token_events_ts ON token_events(ts)`,
  `CREATE INDEX IF NOT EXISTS idx_token_events_project ON token_events(project_path)`,
  // Attribution-key index (Phase 1 of burn-detection-and-self-heal spec): the
  // BurnDetector polls per-key rates every 60s; this index keeps that polling
  // cheap on agents with millions of historical events.
  `CREATE INDEX IF NOT EXISTS idx_token_events_key_ts ON token_events(attribution_key, ts)`,
  `CREATE TABLE IF NOT EXISTS file_offsets (
     file_path TEXT PRIMARY KEY,
     offset    INTEGER NOT NULL DEFAULT 0,
     inode     INTEGER,
     size      INTEGER,
     head_hash TEXT,
     last_read INTEGER NOT NULL
   )`,
  // Migration for installs that pre-date head_hash (idempotent). No index
  // references head_hash, so this can safely follow the file_offsets table.
  `ALTER TABLE file_offsets ADD COLUMN head_hash TEXT`,
  // (attribution_key migration moved above, before idx_token_events_key_ts.)
  // Codex (OpenAI) sessions live in a SEPARATE table — deliberately NOT
  // token_events. Codex's persisted rollouts report a CUMULATIVE per-session
  // total (one growing number), not Claude's per-request events, so they don't
  // fit the request-keyed token_events model. Keeping them separate also means
  // the BurnDetector (which reads token_events via summary()/byAttributionKey())
  // is provably unaffected by Codex ingest — this table is read-only
  // observability surfaced only through the /tokens Codex routes. Whether burn
  // detection should consume Codex usage is a separate, behavioural decision.
  `CREATE TABLE IF NOT EXISTS codex_token_sessions (
     session_id              TEXT PRIMARY KEY,
     project_path            TEXT,
     model                   TEXT,
     plan_type               TEXT,
     input_tokens            INTEGER NOT NULL DEFAULT 0,
     cached_input_tokens     INTEGER NOT NULL DEFAULT 0,
     output_tokens           INTEGER NOT NULL DEFAULT 0,
     reasoning_output_tokens INTEGER NOT NULL DEFAULT 0,
     total_tokens            INTEGER NOT NULL DEFAULT 0,
     primary_used_percent    REAL,
     secondary_used_percent  REAL,
     token_count_events      INTEGER NOT NULL DEFAULT 0,
     first_ts                INTEGER NOT NULL DEFAULT 0,
     last_ts                 INTEGER NOT NULL DEFAULT 0,
     updated_at              INTEGER NOT NULL DEFAULT 0
   )`,
  `CREATE INDEX IF NOT EXISTS idx_codex_sessions_last_ts ON codex_token_sessions(last_ts)`,
  `CREATE INDEX IF NOT EXISTS idx_codex_sessions_project ON codex_token_sessions(project_path)`,
  // Small key/value table for one-shot maintenance markers (e.g. the
  // attribution backfill). Keeps idempotent migrations from re-running on
  // every boot without needing an external migration framework.
  // Job-cost attribution (docs/specs/job-cost-reduction.md §9.1). token_events rows
  // are keyed by the CLAUDE TRANSCRIPT session id, which a job session only learns
  // after its first hook event. So a job is recorded at spawn under the id the
  // spawner has (its tmux session name — the id JobRunHistory records), and a second
  // row keyed by the transcript id is added when the hook bridge binds it
  // (bindJobSessionTranscript), carrying `alias_of` = the spawn-time key. Only rows
  // whose session_id matches a token_events/codex session ever join; the spawn-time
  // row is the "was this job session ever bound?" evidence (unbound = unmapped).
  `CREATE TABLE IF NOT EXISTS job_sessions (
     session_id TEXT PRIMARY KEY,
     job_slug   TEXT NOT NULL,
     machine_id TEXT,
     started_at INTEGER NOT NULL,
     origin     TEXT NOT NULL DEFAULT 'job',
     alias_of   TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS idx_job_sessions_started ON job_sessions(started_at)`,
  `CREATE INDEX IF NOT EXISTS idx_job_sessions_alias ON job_sessions(alias_of)`,
  // Context budget §11 (Phase 1 S13). The 1-hour share of cache_creation_tokens
  // (usage.cache_creation.ephemeral_1h_input_tokens), so the cost weighting can
  // price 1 h writes (2.0×) apart from 5 min writes (1.25×). NULL on rows
  // ingested before this column existed (the split is then unknown and is
  // reported as such). Additive; nothing else reads it.
  `ALTER TABLE token_events ADD COLUMN cache_write_1h_tokens INTEGER`,
  // Rework (§11): one row per Read / Bash tool call, keyed by the engine's
  // tool_use id so a transcript copied into another config home dedupes. Only a
  // hash of the normalized input is kept (a command can carry a secret; the
  // ledger never stores tool inputs).
  `CREATE TABLE IF NOT EXISTS tool_inputs (
     tool_use_id TEXT PRIMARY KEY,
     session_id  TEXT NOT NULL,
     request_id  TEXT,
     ts          INTEGER NOT NULL,
     tool        TEXT NOT NULL,
     input_hash  TEXT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_tool_inputs_session_ts ON tool_inputs(session_id, ts)`,
  `CREATE INDEX IF NOT EXISTS idx_tool_inputs_ts ON tool_inputs(ts)`,
  // Operator prompts delivered into a session (a user entry tagged
  // `[telegram:N`), keyed by the entry uuid (dedupes across config-home
  // copies). No text: the topic, the time and the session only. This is the
  // session → topic map and the "operator messages verbatim in context" input.
  `CREATE TABLE IF NOT EXISTS session_prompts (
     uuid       TEXT PRIMARY KEY,
     session_id TEXT NOT NULL,
     topic_id   INTEGER,
     ts         INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_session_prompts_session ON session_prompts(session_id, ts)`,
  `CREATE INDEX IF NOT EXISTS idx_session_prompts_topic ON session_prompts(topic_id, ts)`,
  // Compaction boundaries per session (system compact_boundary or a compact
  // summary entry): what came before the latest one is no longer verbatim in context.
  `CREATE TABLE IF NOT EXISTS compact_boundaries (
     uuid       TEXT PRIMARY KEY,
     session_id TEXT NOT NULL,
     ts         INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_compact_boundaries_session ON compact_boundaries(session_id, ts)`,
  // Which transcript files hold a session (one per config home it was copied
  // into), so a reader can tell whether the poller has caught up on it.
  // side_from_offset: the byte offset the side records started from. Non-zero
  // means the file was part-read before this build, so its earlier tool inputs,
  // prompts and compactions were never recorded (the session reads `partial`).
  `CREATE TABLE IF NOT EXISTS session_files (
     file_path        TEXT PRIMARY KEY,
     session_id       TEXT NOT NULL,
     side_from_offset INTEGER NOT NULL DEFAULT 0
   )`,
  `CREATE INDEX IF NOT EXISTS idx_session_files_session ON session_files(session_id)`,
  `CREATE TABLE IF NOT EXISTS ledger_meta (
     key        TEXT PRIMARY KEY,
     value      TEXT,
     updated_at INTEGER NOT NULL DEFAULT 0
   )`,
];

// ── Types ─────────────────────────────────────────────────────────────

/** Origin of a job session (job-cost-reduction §9.1): a normal run, or a triage session. */
export type JobSessionOrigin = 'job' | 'triage' | 'rollback';

/** Per-job token totals from the job_sessions ⋈ token_events (+ codex) join. */
export interface JobTokenTotalsRow {
  jobSlug: string;
  origin: string;
  framework: 'claude-code' | 'codex-cli';
  model: string;
  /** Distinct transcript sessions that carried usage in the window. */
  sessions: number;
  /** Model calls: one per token_events row (one per API request); codex = token_count events. */
  modelCalls: number;
  tokensIn: number;
  tokensOut: number;
  /** Cache-read tokens. Claude: separate from tokensIn. Codex: a subset of its raw input, already removed from tokensIn here. */
  cacheRead: number;
  /** Cache-creation tokens (Claude only; 0 for codex). */
  cacheWrite: number;
}

/** Recorded job sessions per slug/origin in a window, and how many never bound to a transcript. */
export interface JobSessionCountRow {
  jobSlug: string;
  origin: string;
  /** Spawn-time rows recorded in the window (alias_of IS NULL). */
  recorded: number;
  /** Of those, how many have neither a bound transcript row nor any usage under their own id. */
  unbound: number;
}

/** A transcript session's usage in a window, with its transcript path when the ledger read it. */
export interface SessionUsageRow {
  sessionId: string;
  filePath: string | null;
  modelCalls: number;
  tokensIn: number;
  tokensOut: number;
  cacheRead: number;
  cacheWrite: number;
}

/** Per-session request totals for the cost weighting (context budget §11). */
export interface SessionRequestTotalsRow {
  sessionId: string;
  requests: number;
  uncached: number;
  cacheRead: number;
  /** All cache-creation tokens. */
  cacheWrite: number;
  /** The part of cacheWrite known to be 1 h writes (rows with the split). */
  cacheWrite1hKnown: number;
  /** Cache-creation tokens on rows ingested before the 1 h split was recorded. */
  cacheWriteSplitUnknown: number;
  writeSplitUnknownRequests: number;
  output: number;
  firstTs: number;
  lastTs: number;
}

/** Rework counts for one session (context budget §11). */
export interface ReworkRow {
  toolInputs: number;
  repeats: number;
  byTool: { Read: { inputs: number; repeats: number }; Bash: { inputs: number; repeats: number } };
  windowTurns: number;
}

export interface IngestLineResult {
  inserted: boolean;
  reason?: string;
}

export interface IngestFileResult {
  inserted: number;
  skipped: number;
  /** Bytes read by this call. */
  bytesRead?: number;
  /** False when the per-call byte cap stopped the read before the end of the file (the next call resumes). */
  complete?: boolean;
}

export interface ScanAllResult {
  filesScanned: number;
  inserted: number;
}

export interface SummaryRow {
  totalTokens: number;
  totalInput: number;
  totalOutput: number;
  totalCacheRead: number;
  totalCacheCreate: number;
  eventCount: number;
  sessionsActive: number;
  oldestEventTs: number | null;
  newestEventTs: number | null;
}

export interface TopSessionRow {
  sessionId: string;
  projectPath: string | null;
  totalTokens: number;
  eventCount: number;
  firstTs: number;
  lastTs: number;
}

export interface ProjectRow {
  projectPath: string | null;
  totalTokens: number;
  eventCount: number;
  sessionCount: number;
}

export interface AttributionKeyRow {
  attributionKey: string;
  /** Gross usage retained for observability, including cache-read tokens. */
  totalTokens: number;
  /** Cost-weighted burn input: gross usage minus cache-read tokens. */
  freshTokens?: number;
  eventCount: number;
  firstTs: number;
  lastTs: number;
}

export interface OrphanRow {
  sessionId: string;
  projectPath: string | null;
  lastTs: number;
  totalTokens: number;
  idleMs: number;
}

export interface CodexSessionRow {
  sessionId: string;
  projectPath: string | null;
  model: string | null;
  planType: string | null;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  reasoningOutputTokens: number;
  totalTokens: number;
  primaryUsedPercent: number | null;
  secondaryUsedPercent: number | null;
  tokenCountEvents: number;
  firstTs: number;
  lastTs: number;
}

export interface CodexSummaryRow {
  totalTokens: number;
  totalInput: number;
  totalCachedInput: number;
  totalOutput: number;
  totalReasoning: number;
  sessionCount: number;
  oldestTs: number | null;
  newestTs: number | null;
  /** Highest short-window subscription usage % across sessions (latest reading). */
  maxPrimaryUsedPercent: number | null;
  /** Highest long-window subscription usage % across sessions (latest reading). */
  maxSecondaryUsedPercent: number | null;
}

export interface CodexIngestResult {
  ingested: boolean;
  sessionId?: string;
  reason?: string;
}

export interface TokenLedgerOptions {
  /** SQLite DB path. Use `:memory:` for tests. */
  dbPath: string;
  /** Root directory of Claude Code project transcripts (e.g. `~/.claude/projects`). */
  claudeProjectsDir?: string;
  /**
   * Every transcript root to scan (one `<config home>/projects` per Claude
   * login the agent can route a session to). Re-read on every scan when a
   * function, so a login enrolled after boot is picked up. Unioned with
   * `claudeProjectsDir`; roots and project folders are de-duplicated by real
   * path. The same session copied into two homes is one session: every row is
   * keyed by an engine id (request id, tool_use id, entry uuid).
   */
  claudeProjectsDirs?: readonly string[] | (() => readonly string[]);
  /**
   * Skip JSONL files whose mtime is older than this many ms when scanning.
   * Bounds the work the ledger does on agents with deep history (Echo had
   * 119k files / 12GB which blocked the event loop). Pass 0 / undefined to
   * scan everything. Default: scan everything (caller decides).
   */
  maxFileAgeMs?: number;
  /**
   * Per-tick scan cap. After this many files have been processed in a single
   * Claude scanAll call, the scan returns and resumes on the next poll. Prevents a
   * single tick from monopolising the event loop. Default 500.
   */
  maxFilesPerScan?: number;
  /**
   * Per-call read cap for one transcript (default 8 MB). A larger file is read
   * in pieces across calls from its stored offset, so a 40 MB backlog never
   * runs as one synchronous parse (the all-homes backfill, fb-7e0b2088-ae5).
   */
  maxBytesPerFileRead?: number;
  /** Per-scan byte budget across files (default 64 MB); the scan resumes from its cursor next tick. */
  maxBytesPerScan?: number;
  /**
   * Bounded Accumulation retention (Increment 2). When `enabled`, token_events older
   * than `maxAgeMs` are pruned in bounded batches off the hot path (driven by the
   * poller via {@link TokenLedger.pruneToRetention}). Ships dark (default disabled):
   * the 256MB ledger is read-only observability, so retention is opt-in. On a FRESH
   * DB `auto_vacuum=INCREMENTAL` lets the prune reclaim disk; the existing un-converted
   * file only reclaims after the Increment-3 one-time VACUUM (prune still bounds the
   * row count going forward).
   */
  retention?: { enabled?: boolean; maxAgeMs?: number };
  /**
   * Yield to the event loop every N files within a scan. Default 25.
   * Even with maxFilesPerScan, a 500-file batch on slow disks can block for
   * seconds without yielding.
   */
  yieldEveryNFiles?: number;
  /**
   * Test seam for scanAllAsync's event-loop yield. Production uses setImmediate.
   */
  asyncYieldFn?: () => Promise<void>;
  /** Test seam for the Codex rollout worker timeout. Default 120 seconds. */
  codexScanTimeoutMs?: number;
  /**
   * Test seam for constructor-time native open recovery. Production uses
   * better-sqlite3's Database constructor directly.
   */
  databaseFactory?: (dbPath: string) => BetterSqliteDatabase;
  /**
   * How the one-time attribution backfill (legacy PRE_ATTRIBUTION_KEY sentinel
   * rows → resolved keys) runs at construction:
   *  - 'async' (default): scheduled off the boot path in bounded chunks that
   *    yield the event loop between batches, so construction NEVER blocks. This
   *    is the fix for large ledgers bricking server boot — the old synchronous
   *    full-scan-in-one-transaction could exceed the supervisor health-check
   *    timeout, getting the boot killed mid-scan so the completion marker was
   *    never written and the backfill re-ran forever (permanent crash-loop).
   *  - 'sync': drain fully during construction (deterministic; for tests).
   *  - 'off': don't auto-run; the caller drives backfillAttributionOnce()/Chunk().
   * Default: 'async'.
   */
  attributionBackfill?: 'async' | 'sync' | 'off';
}

interface AssistantLine {
  type?: string;
  sessionId?: string;
  cwd?: string;
  timestamp?: string;
  uuid?: string;
  requestId?: string;
  message?: {
    id?: string;
    model?: string;
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      cache_read_input_tokens?: number;
      cache_creation_input_tokens?: number;
      cache_creation?: { ephemeral_1h_input_tokens?: number; ephemeral_5m_input_tokens?: number };
      service_tier?: string;
    };
    content?: unknown;
  };
  isMeta?: boolean;
  isCompactSummary?: boolean;
  subtype?: string;
}

// ── TokenLedger ───────────────────────────────────────────────────────

export class TokenLedger {
  private db: BetterSqliteDatabase;
  private readonly dbPath: string;
  private claudeProjectsDir: string | null;
  /** Per-DB random salt for tool-input hashes (ledger_meta `tool-input-hash-salt`). */
  private hashSalt = '';
  private claudeProjectsDirsOpt: TokenLedgerOptions['claudeProjectsDirs'];
  private maxFileAgeMs: number;
  private maxFilesPerScan: number;
  private maxBytesPerFileRead: number;
  private maxBytesPerScan: number;
  private retentionEnabled: boolean;
  private retentionMaxAgeMs: number;
  private yieldEveryNFiles: number;
  private asyncYieldFn: () => Promise<void>;
  private claudeScanInFlight: Promise<ScanAllResult> | null = null;
  private codexScanTimeoutMs: number;
  /** Background attribution-backfill timer (async strategy); cleared on close(). */
  private attributionBackfillTimer: ReturnType<typeof setTimeout> | null = null;
  /** Consecutive failed backfill chunks; bounded by ATTRIBUTION_BACKFILL_MAX_FAILURES. */
  private attributionBackfillFailures = 0;
  /** Set in close() so a pending background chunk doesn't touch a closed DB. */
  private closed = false;
  // Cursor between scan calls — when a tick stops at the per-scan cap,
  // the next tick resumes from here instead of restarting the whole tree.
  private scanCursor: { dirIdx: number; fileIdx: number } = { dirIdx: 0, fileIdx: 0 };
  private codexScanRunning = false;
  private codexWorker: Worker | null = null;
  private readonly reads: SqliteReadOffThread;
  private stmts!: {
    insertEvent: ReturnType<BetterSqliteDatabase['prepare']>;
    getOffset: ReturnType<BetterSqliteDatabase['prepare']>;
    upsertOffset: ReturnType<BetterSqliteDatabase['prepare']>;
    upsertCodexSession: ReturnType<BetterSqliteDatabase['prepare']>;
    insertToolInput: ReturnType<BetterSqliteDatabase['prepare']>;
    insertPrompt: ReturnType<BetterSqliteDatabase['prepare']>;
    insertBoundary: ReturnType<BetterSqliteDatabase['prepare']>;
    insertSessionFile: ReturnType<BetterSqliteDatabase['prepare']>;
  };

  constructor(opts: TokenLedgerOptions) {
    this.dbPath = opts.dbPath;
    this.reads = new SqliteReadOffThread(opts.dbPath, 'Token ledger');
    this.claudeProjectsDir = opts.claudeProjectsDir ?? null;
    this.claudeProjectsDirsOpt = opts.claudeProjectsDirs;
    this.maxFileAgeMs = opts.maxFileAgeMs && opts.maxFileAgeMs > 0 ? opts.maxFileAgeMs : 0;
    this.maxFilesPerScan = opts.maxFilesPerScan && opts.maxFilesPerScan > 0 ? opts.maxFilesPerScan : 500;
    this.maxBytesPerFileRead = opts.maxBytesPerFileRead && opts.maxBytesPerFileRead > 0 ? opts.maxBytesPerFileRead : 8 * 1024 * 1024;
    this.maxBytesPerScan = opts.maxBytesPerScan && opts.maxBytesPerScan > 0 ? opts.maxBytesPerScan : 64 * 1024 * 1024;
    this.retentionEnabled = opts.retention?.enabled === true;
    this.retentionMaxAgeMs =
      opts.retention?.maxAgeMs && opts.retention.maxAgeMs > 0
        ? opts.retention.maxAgeMs
        : 30 * 24 * 60 * 60 * 1000; // 30d default (registry derived-token-ledger maxAgeMs)
    this.yieldEveryNFiles = opts.yieldEveryNFiles && opts.yieldEveryNFiles > 0 ? opts.yieldEveryNFiles : 25;
    this.asyncYieldFn = opts.asyncYieldFn ?? (() => new Promise<void>(resolve => setImmediate(resolve)));
    this.codexScanTimeoutMs = opts.codexScanTimeoutMs && opts.codexScanTimeoutMs > 0
      ? opts.codexScanTimeoutMs
      : CODEX_SCAN_TIMEOUT_MS;
    if (opts.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(opts.dbPath), { recursive: true });
    }
    // Open the SQLite handle through the native-module healer. On the
    // first NODE_MODULE_VERSION error from better-sqlite3 (Node was
    // upgraded after instar installed), the healer runs
    // `npm rebuild better-sqlite3` synchronously and retries the open
    // once. Without this, an ABI mismatch would surface here as
    // "token ledger unavailable" forever, and the /tokens/* endpoints
    // would silently return errors on every agent until the user
    // manually rebuilt. Heal events are persisted to
    // <stateDir>/native-module-heals.jsonl for observability.
    this.db = NativeModuleHealer.openWithHealSync(
      'TokenLedger',
      () => opts.databaseFactory?.(opts.dbPath) ?? new Database(opts.dbPath),
    );
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    // Bounded Accumulation (Increment 2): enable INCREMENTAL auto-vacuum so a
    // retention prune can reclaim disk via incremental_vacuum without a full
    // (locking, whole-file-rewriting) VACUUM. This takes effect ONLY on a FRESH DB
    // (set before any table is created, below); on an existing file it is a safe
    // no-op (auto_vacuum is fixed until a one-time VACUUM converts it — that
    // conversion is the operator-gated Increment-3 cleanup). The prune still bounds
    // the row count on the existing file; only disk reclaim waits for the VACUUM.
    try { this.db.pragma('auto_vacuum = INCREMENTAL'); } catch { /* @silent-fallback-ok: a pragma failure must never break ledger init (observability path); retention just won't auto-reclaim. */ }
    // Close-on-exit registry (SqliteRegistry.ts) — closed once at shutdown via
    // closeAllSqlite(). The registry's at-most-once closed-set + this idempotent
    // closeFn make an explicit unregister unnecessary for this lifetime singleton.
    registerSqliteHandle(() => { try { this.db?.close(); } catch { /* already closed */ } });
    for (const ddl of SCHEMA) {
      try {
        this.db.exec(ddl);
      } catch (err) {
        // ALTER TABLE … ADD COLUMN is idempotent at the column level but
        // SQLite throws if the column already exists. Swallow that one
        // case; rethrow anything else.
        const msg = (err as Error).message || '';
        if (!/duplicate column name/i.test(msg)) throw err;
      }
    }
    this.prepareStatements();
    // Context budget §11: the per-DB salt for tool-input hashes, created once.
    try {
      this.hashSalt = this.getMeta(TOOL_HASH_SALT_KEY) ?? '';
      if (!this.hashSalt) { this.hashSalt = crypto.randomBytes(16).toString('hex'); this.setMeta(TOOL_HASH_SALT_KEY, this.hashSalt); }
    } catch { this.hashSalt = ''; /* @silent-fallback-ok — an unsalted hash still stores no text; rework counting is unaffected */ }
    // One-time: convert legacy rows written before Phase 2 attribution was
    // wired (all under the PRE_ATTRIBUTION_KEY sentinel) into resolved keys.
    // Marker-guarded so it runs exactly once per DB, even across restarts.
    // Self-healing on boot — existing agents get this on their next server
    // start with no PostUpdateMigrator change required.
    //
    // Runs ASYNC + chunked by default so a large ledger NEVER blocks
    // construction (and therefore never blocks server boot). The old
    // synchronous full-scan-in-one-transaction bricked agents with big
    // ledgers: the scan outran the supervisor health-check timeout, the boot
    // was killed mid-scan, the completion marker was never written, and the
    // backfill re-ran on every restart — a permanent crash-loop.
    const backfillStrategy = opts.attributionBackfill ?? 'async';
    if (backfillStrategy === 'sync') {
      try {
        this.backfillAttributionOnce();
      } catch (err) {
        // Never let a backfill failure take down ledger init — the worst case
        // is the sentinel rows stay unattributed (and exempt from burn alerts).
        console.warn(`[token-ledger] attribution backfill skipped (non-fatal): ${(err as Error).message}`);
      }
    } else if (backfillStrategy === 'async') {
      this.scheduleAttributionBackfill();
    }
    // 'off' → caller drives backfillAttributionOnce()/backfillAttributionChunk().
  }

  /** Read a value from the ledger_meta key/value table (null if absent). */
  private getMeta(key: string): string | null {
    try {
      const row = this.db
        .prepare(`SELECT value FROM ledger_meta WHERE key = ?`)
        .get(key) as { value: string | null } | undefined;
      return row ? row.value : null;
    } catch {
      return null;
    }
  }

  /** Upsert a value into the ledger_meta key/value table. */
  private setMeta(key: string, value: string): void {
    this.db
      .prepare(
        `INSERT INTO ledger_meta (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .run(key, value, Date.now());
  }

  /**
   * Idempotent backfill of the attribution_key column for legacy rows that
   * still carry the PRE_ATTRIBUTION_KEY sentinel (ingested before Phase 2
   * attribution was wired into ingestLine).
   *
   * Why it's needed: before this fix, every JSONL-sourced event was hardcoded
   * to `unknown::pre-attribution`, so 100% of spend sat in one bucket and the
   * BurnDetector's absolute-share trigger fired forever. Backfilling re-resolves
   * those rows from the signals we DO have on each row (session_id, project_path,
   * model).
   *
   * This is the FULL-DRAIN form (loops bounded chunks until done) — used by the
   * 'sync' boot strategy, explicit callers, and tests. Production boot uses the
   * async scheduler (scheduleAttributionBackfill) so a large ledger can't block
   * construction. Marker-guarded via ledger_meta so it runs at most once per DB.
   *
   * Termination: each chunk either makes progress (rows leave the sentinel) or
   * sets the completion marker (no further progress possible), so this always
   * terminates even if some triples resolve back to the sentinel.
   */
  backfillAttributionOnce(): { backfilled: number; alreadyDone: boolean } {
    if (this.getMeta(ATTRIBUTION_BACKFILL_MARKER)) {
      return { backfilled: 0, alreadyDone: true };
    }
    let backfilled = 0;
    for (;;) {
      const { backfilled: n, done } = this.backfillAttributionChunk(ATTRIBUTION_BACKFILL_CHUNK);
      backfilled += n;
      if (done) break;
    }
    return { backfilled, alreadyDone: false };
  }

  /**
   * Process up to `limit` still-sentinel ROWS, resolving each to its attribution
   * key and updating it by rowid (an O(1) integer-primary-key update). Committed
   * per chunk so progress survives a restart. Returns done=true once the
   * completion marker is set — either no sentinel rows remain, or this batch
   * could move none off the sentinel (the documented acceptable worst case;
   * remaining rows stay unattributed and are exempt from burn alerts).
   *
   * Row-scoped (not distinct-triple-scoped) on purpose. The prior design ran one
   * `UPDATE ... WHERE attribution_key = sentinel AND session/project/model = ...`
   * per distinct triple, and EACH such UPDATE re-scanned the whole sentinel
   * partition — O(triples × sentinel_size). On a 202MB / ~390k-sentinel-row
   * ledger that was ~23s of synchronous work per 100-triple chunk, blocking the
   * event loop in bursts even though it ran off the boot path. Selecting N rows
   * and updating each by rowid is O(N) per chunk regardless of ledger size
   * (~5ms for 1000 rows on that same DB), so no chunk blocks the event loop.
   * Two rows of the same (session, project, model) triple resolve to the same
   * key, so the end state is identical to the old triple-batched approach.
   */
  backfillAttributionChunk(
    limit: number = ATTRIBUTION_BACKFILL_CHUNK
  ): { backfilled: number; done: boolean } {
    if (this.getMeta(ATTRIBUTION_BACKFILL_MARKER)) {
      return { backfilled: 0, done: true };
    }

    // Up to `limit` individual rows still on the sentinel, addressed by rowid.
    const rows = this.db
      .prepare(
        `SELECT rowid AS rid, session_id AS sessionId, project_path AS projectPath, model AS model
           FROM token_events
          WHERE attribution_key = ?
          LIMIT ?`
      )
      .all(PRE_ATTRIBUTION_KEY, limit) as Array<{
        rid: number | bigint;
        sessionId: string;
        projectPath: string | null;
        model: string | null;
      }>;

    if (rows.length === 0) {
      this.setMeta(ATTRIBUTION_BACKFILL_MARKER, new Date().toISOString());
      return { backfilled: 0, done: true };
    }

    const update = this.db.prepare(
      `UPDATE token_events SET attribution_key = @newKey WHERE rowid = @rid`
    );

    let backfilled = 0;
    const run = this.db.transaction(() => {
      for (const r of rows) {
        const newKey = resolveAttribution({
          sessionId: r.sessionId,
          projectPath: r.projectPath,
          prompt: null,
          model: r.model,
        });
        // resolveAttribution never returns the sentinel, but guard anyway so an
        // unconvertible row can't be rewritten to the same sentinel (which would
        // let it be re-selected forever).
        if (newKey === PRE_ATTRIBUTION_KEY) continue;
        const res = update.run({ newKey, rid: r.rid });
        backfilled += res.changes;
      }
    });
    run();

    // No row could be moved off the sentinel this batch (every row resolved back
    // to the sentinel). Re-selecting them would loop forever, so finalize.
    if (backfilled === 0) {
      this.setMeta(ATTRIBUTION_BACKFILL_MARKER, new Date().toISOString());
      return { backfilled: 0, done: true };
    }
    return { backfilled, done: false };
  }

  /**
   * Drive the attribution backfill in bounded chunks off the event loop so a
   * large ledger never blocks construction or server boot. Each tick processes
   * one chunk then yields (setTimeout); reschedules until the marker is set.
   * Unref'd so it never keeps the process alive on its own. Cancelled by close().
   */
  private scheduleAttributionBackfill(delayMs = 0): void {
    if (this.closed) return;
    if (this.getMeta(ATTRIBUTION_BACKFILL_MARKER)) return;
    const timer = setTimeout(() => {
      this.attributionBackfillTimer = null;
      if (this.closed) return;
      let more = false;
      try {
        const { done } = this.backfillAttributionChunk(ATTRIBUTION_BACKFILL_CHUNK);
        this.attributionBackfillFailures = 0;
        more = !done;
      } catch (err) {
        this.attributionBackfillFailures += 1;
        if (this.attributionBackfillFailures >= ATTRIBUTION_BACKFILL_MAX_FAILURES) {
          console.warn(
            `[token-ledger] attribution backfill giving up after ${this.attributionBackfillFailures} failures (rows stay unattributed): ${(err as Error).message}`
          );
          more = false;
        } else {
          // Non-fatal: leave the rows on the sentinel and retry on the next tick.
          more = true;
        }
      }
      if (more) this.scheduleAttributionBackfill(ATTRIBUTION_BACKFILL_TICK_MS);
    }, delayMs);
    (timer as { unref?: () => void }).unref?.();
    this.attributionBackfillTimer = timer;
  }

  private prepareStatements(): void {
    this.stmts = {
      insertEvent: this.db.prepare(`
        INSERT OR IGNORE INTO token_events
          (request_id, uuid, session_id, project_path, ts, model,
           input_tokens, output_tokens, cache_creation_tokens, cache_read_tokens,
           service_tier, attribution_key, cache_write_1h_tokens)
        VALUES
          (@requestId, @uuid, @sessionId, @projectPath, @ts, @model,
           @inputTokens, @outputTokens, @cacheCreationTokens, @cacheReadTokens,
           @serviceTier, @attributionKey, @cacheWrite1h)
      `),
      insertToolInput: this.db.prepare(
        `INSERT OR IGNORE INTO tool_inputs (tool_use_id, session_id, request_id, ts, tool, input_hash) VALUES (@id, @sessionId, @requestId, @ts, @tool, @hash)`,
      ),
      insertPrompt: this.db.prepare(
        `INSERT OR IGNORE INTO session_prompts (uuid, session_id, topic_id, ts) VALUES (@uuid, @sessionId, @topicId, @ts)`,
      ),
      insertBoundary: this.db.prepare(
        `INSERT OR IGNORE INTO compact_boundaries (uuid, session_id, ts) VALUES (@uuid, @sessionId, @ts)`,
      ),
      insertSessionFile: this.db.prepare(
        `INSERT OR IGNORE INTO session_files (file_path, session_id, side_from_offset) VALUES (@filePath, @sessionId, @sideFromOffset)`,
      ),
      getOffset: this.db.prepare(
        `SELECT offset, inode, size, head_hash FROM file_offsets WHERE file_path = ?`
      ),
      upsertOffset: this.db.prepare(`
        INSERT INTO file_offsets (file_path, offset, inode, size, head_hash, last_read)
        VALUES (@filePath, @offset, @inode, @size, @headHash, @lastRead)
        ON CONFLICT(file_path) DO UPDATE SET
          offset = excluded.offset,
          inode = excluded.inode,
          size = excluded.size,
          head_hash = excluded.head_hash,
          last_read = excluded.last_read
      `),
      // Codex sessions report a CUMULATIVE total per session, so re-ingesting a
      // grown rollout must REPLACE the prior totals (latest wins), not sum.
      // first_ts is preserved (earliest known); everything else takes the
      // newest reading. This makes re-scans idempotent without a byte cursor.
      upsertCodexSession: this.db.prepare(`
        INSERT INTO codex_token_sessions
          (session_id, project_path, model, plan_type,
           input_tokens, cached_input_tokens, output_tokens, reasoning_output_tokens, total_tokens,
           primary_used_percent, secondary_used_percent, token_count_events,
           first_ts, last_ts, updated_at)
        VALUES
          (@sessionId, @projectPath, @model, @planType,
           @inputTokens, @cachedInputTokens, @outputTokens, @reasoningOutputTokens, @totalTokens,
           @primaryUsedPercent, @secondaryUsedPercent, @tokenCountEvents,
           @firstTs, @lastTs, @updatedAt)
        ON CONFLICT(session_id) DO UPDATE SET
          project_path = excluded.project_path,
          model = excluded.model,
          plan_type = excluded.plan_type,
          input_tokens = excluded.input_tokens,
          cached_input_tokens = excluded.cached_input_tokens,
          output_tokens = excluded.output_tokens,
          reasoning_output_tokens = excluded.reasoning_output_tokens,
          total_tokens = excluded.total_tokens,
          primary_used_percent = excluded.primary_used_percent,
          secondary_used_percent = excluded.secondary_used_percent,
          token_count_events = excluded.token_count_events,
          first_ts = MIN(codex_token_sessions.first_ts, excluded.first_ts),
          last_ts = excluded.last_ts,
          updated_at = excluded.updated_at
      `),
    };
  }

  /**
   * Parse a single JSONL line and INSERT OR IGNORE into token_events.
   * Returns inserted=true only when a new row was added.
   */
  ingestLine(line: string): IngestLineResult {
    if (!line || !line.trim()) return { inserted: false, reason: 'empty' };
    let obj: AssistantLine;
    try {
      obj = JSON.parse(line) as AssistantLine;
    } catch {
      return { inserted: false, reason: 'malformed' };
    }
    // Context budget §11 side records (rework, operator prompts, compactions).
    // Additive and keyed by engine ids; a failure here never affects the event row.
    this.ingestSideRecords(obj);
    if (obj.type !== 'assistant') return { inserted: false, reason: 'not-assistant' };
    const usage = obj.message?.usage;
    if (!usage) return { inserted: false, reason: 'no-usage' };
    if (!obj.requestId) return { inserted: false, reason: 'no-request-id' };
    if (!obj.sessionId) return { inserted: false, reason: 'no-session-id' };
    if (!obj.timestamp) return { inserted: false, reason: 'no-timestamp' };

    const ts = Date.parse(obj.timestamp);
    if (Number.isNaN(ts)) return { inserted: false, reason: 'bad-timestamp' };

    try {
      const result = this.stmts.insertEvent.run({
        requestId: obj.requestId,
        uuid: obj.uuid ?? null,
        sessionId: obj.sessionId,
        projectPath: obj.cwd ?? null,
        ts,
        model: obj.message?.model ?? null,
        inputTokens: usage.input_tokens ?? 0,
        outputTokens: usage.output_tokens ?? 0,
        cacheCreationTokens: usage.cache_creation_input_tokens ?? 0,
        cacheReadTokens: usage.cache_read_input_tokens ?? 0,
        serviceTier: usage.service_tier ?? null,
        cacheWrite1h: typeof usage.cache_creation?.ephemeral_1h_input_tokens === 'number' ? usage.cache_creation.ephemeral_1h_input_tokens : null,
        // Phase 2 (now wired): resolve the attribution key at ingest from the
        // signals the JSONL line carries — sessionId, cwd, and model. The
        // Claude-CLI JSONL trail has no user prompt on the assistant line, so
        // prompt-shape matching is unavailable here; the resolver falls through
        // to cwd-based job/hook inference or a stable per-session key. This is
        // what splits the old single `unknown::pre-attribution` bucket (which
        // was always 100% of spend → a permanent false BurnDetector alarm)
        // into per-origin keys. Prompt-shape attribution is a separate
        // follow-up that needs user+assistant line correlation at ingest.
        attributionKey: resolveAttribution({
          sessionId: obj.sessionId,
          projectPath: obj.cwd ?? null,
          prompt: null,
          model: obj.message?.model ?? null,
        }),
      });
      return { inserted: result.changes > 0, reason: result.changes > 0 ? undefined : 'duplicate' };
    } catch {
      return { inserted: false, reason: 'insert-error' };
    }
  }

  /**
   * Record a token event from a direct-API provider (Phase 1 of the
   * burn-detection-and-self-heal spec). The Claude CLI path already writes
   * JSONL that the ledger ingests; direct-API providers (e.g. the
   * AnthropicIntelligenceProvider) have no JSONL trail and must call this
   * method explicitly when an LLM call completes.
   *
   * Attribution-key shape (per spec): `<componentName>::<promptFingerprint>`.
   * The caller is the chokepoint that knows both pieces. Events with an
   * empty/missing attribution_key fall back to 'unknown::direct-api'.
   *
   * Idempotent on request_id (INSERT OR IGNORE).
   */
  recordEvent(event: {
    requestId: string;
    sessionId: string;
    projectPath?: string | null;
    ts: number;
    model?: string | null;
    inputTokens: number;
    outputTokens: number;
    cacheCreationTokens?: number;
    cacheReadTokens?: number;
    serviceTier?: string | null;
    attributionKey?: string;
  }): IngestLineResult {
    if (!event.requestId) return { inserted: false, reason: 'no-request-id' };
    if (!event.sessionId) return { inserted: false, reason: 'no-session-id' };
    try {
      const result = this.stmts.insertEvent.run({
        requestId: event.requestId,
        uuid: null,
        sessionId: event.sessionId,
        projectPath: event.projectPath ?? null,
        ts: event.ts,
        model: event.model ?? null,
        inputTokens: event.inputTokens,
        outputTokens: event.outputTokens,
        cacheCreationTokens: event.cacheCreationTokens ?? 0,
        cacheReadTokens: event.cacheReadTokens ?? 0,
        serviceTier: event.serviceTier ?? null,
        attributionKey: event.attributionKey && event.attributionKey.length > 0
          ? event.attributionKey
          : 'unknown::direct-api',
        cacheWrite1h: null,
      });
      return { inserted: result.changes > 0, reason: result.changes > 0 ? undefined : 'duplicate' };
    } catch {
      return { inserted: false, reason: 'insert-error' };
    }
  }

  /**
   * Read a JSONL file from its persisted offset and ingest each new line.
   * If the inode changed (rotation/replacement), starts from offset 0.
   */
  ingestFile(filePath: string): IngestFileResult {
    return timedSync('TokenLedger.ingestFile', () => this.ingestFileUntimed(filePath));
  }

  private ingestFileUntimed(filePath: string): IngestFileResult {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(filePath);
    } catch {
      return { inserted: 0, skipped: 0 };
    }
    if (!stat.isFile()) return { inserted: 0, skipped: 0 };

    return this.ingestFileSnapshot(filePath, stat, computeHeadHash(filePath, stat.size));
  }

  private ingestFileSnapshot(filePath: string, stat: fs.Stats, headHash: string, borrowedFd?: number): IngestFileResult {
    const prev = this.stmts.getOffset.get(filePath) as
      | { offset: number; inode: number | null; size: number | null; head_hash: string | null }
      | undefined;
    let startOffset = 0;
    const sameFile = prev
      && prev.inode === stat.ino
      && prev.offset <= stat.size
      && (prev.head_hash == null || prev.head_hash === headHash);
    if (sameFile) {
      startOffset = prev!.offset;
    }

    if (startOffset >= stat.size) {
      // Nothing new to read; still update the offset record (size/last_read).
      this.stmts.upsertOffset.run({
        filePath,
        offset: startOffset,
        inode: stat.ino,
        size: stat.size,
        headHash,
        lastRead: Date.now(),
      });
      return { inserted: 0, skipped: 0 };
    }

    const base = path.basename(filePath, '.jsonl');
    if (SESSION_FILE_ID.test(base)) {
      try { this.stmts.insertSessionFile.run({ filePath, sessionId: base, sideFromOffset: startOffset }); } catch { /* @silent-fallback-ok — the session→file map only feeds the "pending" read; the scan proceeds */ }
    }

    let inserted = 0;
    let skipped = 0;
    let buffer = '';
    let bytesRead = 0;
    let consumedLine = false;
    let pos = startOffset;
    const fd = borrowedFd ?? fs.openSync(filePath, 'r');
    try {
      const chunkSize = 64 * 1024;
      const buf = Buffer.alloc(chunkSize);
      // Use a transaction for batch insert speed
      const txn = this.db.transaction(() => {
        // no-op: filled by closure below
      });
      // We can't easily push individual ingestLine calls into a single
      // prepared transaction without restructuring; instead wrap the
      // whole loop in BEGIN/COMMIT manually for performance.
      this.db.exec('BEGIN');
      try {
        // Stop at the per-call byte cap once at least one whole line was consumed
        // (a single line longer than the cap is still read through, never stuck).
        while (pos < stat.size && (bytesRead < this.maxBytesPerFileRead || !consumedLine)) {
          // Never read past the per-call cap in one chunk (a long line still reads through in full chunks).
          const room = this.maxBytesPerFileRead - bytesRead;
          const want = Math.min(chunkSize, stat.size - pos, room > 0 ? room : chunkSize);
          const n = fs.readSync(fd, buf, 0, want, pos);
          if (n <= 0) break;
          bytesRead += n;
          pos += n;
          buffer += buf.slice(0, n).toString('utf8');
          let nl = buffer.indexOf('\n');
          while (nl !== -1) {
            const line = buffer.slice(0, nl);
            buffer = buffer.slice(nl + 1);
            consumedLine = true;
            const r = this.ingestLine(line);
            if (r.inserted) inserted++;
            else skipped++;
            nl = buffer.indexOf('\n');
          }
        }
        // Trailing partial line (no newline yet) — leave for next pass
        // by NOT advancing offset past it. We compute the new offset as
        // startOffset + bytesRead - buffer.length so the unread tail is
        // re-read next time.
        const newOffset = startOffset + bytesRead - Buffer.byteLength(buffer, 'utf8');
        this.db.exec('COMMIT');
        this.stmts.upsertOffset.run({
          filePath,
          offset: newOffset,
          inode: stat.ino,
          size: stat.size,
          headHash,
          lastRead: Date.now(),
        });
      } catch (err) {
        try { this.db.exec('ROLLBACK'); } catch { /* ignore */ }
        throw err;
      }
      void txn;
    } finally {
      if (borrowedFd === undefined) try { fs.closeSync(fd); } catch { /* ignore */ }
    }

    return { inserted, skipped, bytesRead, complete: pos >= stat.size };
  }

  /**
   * Walk every `*.jsonl` under `claudeProjectsDir/<encoded-dir>/` and
   * incrementally ingest each one.
   *
   * Sync version retained for callers (and tests) that don't care about
   * event-loop yielding. Honors per-scan and age caps but does NOT yield.
   * Production callers should use {@link scanAllAsync} to keep the server
   * responsive on agents with large JSONL histories.
   */
  scanAll(): ScanAllResult {
    if (this.claudeScanInFlight) return { filesScanned: 0, inserted: 0 };
    return this.scanInternal({ yieldFn: null });
  }

  /**
   * Async variant that yields to the event loop every N files. Use this
   * from the poller so a multi-thousand-file backfill cannot monopolise
   * the event loop and stall HTTP / health-check traffic.
   */
  async scanAllAsync(): Promise<ScanAllResult> {
    if (this.claudeScanInFlight) return this.claudeScanInFlight;
    const scan = this.scanInternal({ yieldFn: this.asyncYieldFn });
    this.claudeScanInFlight = scan;
    try {
      return await scan;
    } finally {
      this.claudeScanInFlight = null;
    }
  }

  /** Scheduled scans fingerprint the same descriptor they use to ingest a changed file. */
  private async ingestFileAsync(filePath: string, ageCutoff: number): Promise<IngestFileResult | null> {
    let handle: FileHandle;
    try {
      handle = await fs.promises.open(filePath, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
    } catch {
      // @silent-fallback-ok: a discovered transcript may disappear before open; leave its cursor for the next scan.
      return ageCutoff > 0 ? null : { inserted: 0, skipped: 0 };
    }
    try {
      let stat: fs.Stats;
      let headHash = 'empty';
      try {
        stat = await handle.stat();
        if (this.closed || (ageCutoff > 0 && stat.mtimeMs < ageCutoff)) return null;
        if (!stat.isFile()) return { inserted: 0, skipped: 0 };
        const head = Buffer.alloc(Math.min(stat.size, 256));
        if (head.length > 0) {
          const { bytesRead } = await handle.read(head, 0, head.length, 0);
          // The file changed during the read. Retain the previous checkpoint.
          if (bytesRead !== head.length) return { inserted: 0, skipped: 0 };
          headHash = fingerprintHead(head);
        }
      } catch {
        // @silent-fallback-ok: an unavailable fingerprint leaves the existing cursor intact for a later scan.
        return ageCutoff > 0 ? null : { inserted: 0, skipped: 0 };
      }
      if (this.closed) return null;
      return this.ingestFileSnapshot(filePath, stat, headHash, handle.fd);
    } finally {
      await handle.close().catch(() => undefined);
    }
  }

  /**
   * Scan Codex (OpenAI) rollout files under `$CODEX_HOME/sessions` and upsert
   * the sessions belonging to this agent into codex_token_sessions. Read-only.
   *
   * Codex's session store is per-machine and GLOBAL (every Codex agent on the
   * box writes there), so we attribute by cwd: only rollouts whose working
   * directory is `projectDir` (or a subdirectory) are counted as ours. Without
   * a projectDir filter, all rollouts are ingested (project_path preserved for
   * downstream filtering). Cumulative-total semantics make this idempotent.
   *
   * Reading and parsing run on a worker thread (instar#2121): a large Codex
   * store took 8-12 s per scan on the event loop. Only the SQLite upserts run
   * here, in the worker's discovery order.
   */
  async scanCodexRolloutsAsync(opts: {
    projectDir?: string;
    codexHome?: string;
    limit?: number;
    maxFileAgeMs?: number;
  } = {}): Promise<{ filesScanned: number; ingested: number }> {
    if (this.closed || this.codexScanRunning) return { filesScanned: 0, ingested: 0 };
    this.codexScanRunning = true;
    try {
      const input: ScanInput = {
        projectDir: opts.projectDir,
        codexHome: opts.codexHome,
        limit: opts.limit && opts.limit > 0 ? opts.limit : 500,
        maxFileAgeMs: opts.maxFileAgeMs,
      };
      const result = await this.runCodexScanWorker(input);
      if (this.closed) return { filesScanned: 0, ingested: 0 };
      let ingested = 0;
      // Preserve the legacy per-file upserts and their discovery order exactly.
      for (const update of result.updates) {
        if (this.ingestCodexSession(update.parsed, update.lastTs).ingested) ingested++;
      }
      return { filesScanned: result.filesScanned, ingested };
    } finally {
      this.codexScanRunning = false;
    }
  }

  private runCodexScanWorker(input: ScanInput): Promise<ScanOutput> {
    return new Promise((resolve, reject) => {
      let worker: Worker;
      try {
        const compiled = new URL('./CodexRolloutScan.worker.js', import.meta.url);
        const workerUrl = fs.existsSync(compiled)
          ? compiled
          : new URL('../../dist/monitoring/CodexRolloutScan.worker.js', import.meta.url);
        worker = new Worker(workerUrl, {
          workerData: input,
          // No heap cap: the in-process scan had the main heap, and one large
          // rollout must not fail every file in the scan.
          execArgv: [],
        });
      } catch (error) {
        // @silent-fallback-ok — not silent: the launch failure rejects the scan,
        // which the poller logs through its onError path.
        reject(error); return;
      }
      this.codexWorker = worker;
      let settled = false;
      const finish = (error?: Error, output?: ScanOutput) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (this.codexWorker === worker) this.codexWorker = null;
        void worker.terminate();
        if (error) reject(error);
        else resolve(output!);
      };
      const timer = setTimeout(() => finish(new Error('Codex rollout scan worker timed out')), this.codexScanTimeoutMs);
      timer.unref();
      worker.once('message', (message: { ok: boolean; result?: ScanOutput; error?: string }) => {
        if (message.ok && message.result) finish(undefined, message.result);
        else finish(new Error(message.error ?? 'Codex rollout scan worker failed'));
      });
      worker.once('error', (error) => finish(error));
      worker.once('exit', (code) => finish(new Error(`Codex rollout scan worker exited (${code})`)));
    });
  }

  private scanInternal(opts: { yieldFn: null }): ScanAllResult;
  private scanInternal(opts: { yieldFn: () => Promise<void> }): Promise<ScanAllResult>;
  private scanInternal(opts: { yieldFn: (() => Promise<void>) | null }): ScanAllResult | Promise<ScanAllResult> {
    const projectDirs = this.listProjectDirs();
    if (projectDirs.length === 0) {
      this.scanCursor = { dirIdx: 0, fileIdx: 0 };
      return opts.yieldFn ? Promise.resolve({ filesScanned: 0, inserted: 0 }) : { filesScanned: 0, inserted: 0 };
    }

    if (this.scanCursor.dirIdx >= projectDirs.length) {
      // The dir tree shrank or we previously finished a full pass; reset.
      this.scanCursor = { dirIdx: 0, fileIdx: 0 };
    }

    const ageCutoff = this.maxFileAgeMs > 0 ? Date.now() - this.maxFileAgeMs : 0;

    if (opts.yieldFn) {
      return this.scanLoopAsync(projectDirs, ageCutoff, opts.yieldFn);
    }
    return this.scanLoopSync(projectDirs, ageCutoff);
  }

  private scanLoopSync(projectDirs: string[], ageCutoff: number): ScanAllResult {
    let filesScanned = 0;
    let inserted = 0;
    let bytes = 0;
    while (this.scanCursor.dirIdx < projectDirs.length && filesScanned < this.maxFilesPerScan && bytes < this.maxBytesPerScan) {
      const dir = projectDirs[this.scanCursor.dirIdx];
      const files = this.listJsonlFiles(dir);
      while (this.scanCursor.fileIdx < files.length && filesScanned < this.maxFilesPerScan && bytes < this.maxBytesPerScan) {
        const fp = files[this.scanCursor.fileIdx];
        if (!this.shouldScanFile(fp, ageCutoff)) { this.scanCursor.fileIdx++; continue; }
        const r = this.ingestFile(fp);
        // A file cut by the per-call cap keeps the cursor: the next call resumes it.
        if (r.complete !== false) this.scanCursor.fileIdx++;
        filesScanned++;
        inserted += r.inserted;
        bytes += r.bytesRead ?? 0;
      }
      if (this.scanCursor.fileIdx >= files.length) {
        this.scanCursor.dirIdx++;
        this.scanCursor.fileIdx = 0;
      }
    }
    if (this.scanCursor.dirIdx >= projectDirs.length) {
      // Reached end of tree — restart on next call so new files get picked up.
      this.scanCursor = { dirIdx: 0, fileIdx: 0 };
    }
    return { filesScanned, inserted };
  }

  private async scanLoopAsync(
    projectDirs: string[],
    ageCutoff: number,
    yieldFn: () => Promise<void>,
  ): Promise<ScanAllResult> {
    let filesScanned = 0;
    let inserted = 0;
    let bytes = 0;
    let bytesSinceYield = 0;
    while (this.scanCursor.dirIdx < projectDirs.length && filesScanned < this.maxFilesPerScan && bytes < this.maxBytesPerScan) {
      // close() may have run while we were suspended at an `await yieldFn()`
      // below. Bail before any further DB/fs work so a resumed scan never
      // touches a closed connection ("database connection is not open").
      if (this.closed) return { filesScanned, inserted };
      const dir = projectDirs[this.scanCursor.dirIdx];
      const files = this.listJsonlFiles(dir);
      while (this.scanCursor.fileIdx < files.length && filesScanned < this.maxFilesPerScan && bytes < this.maxBytesPerScan) {
        if (this.closed) return { filesScanned, inserted };
        const fp = files[this.scanCursor.fileIdx];
        const r = await this.ingestFileAsync(fp, ageCutoff);
        if (r === null) {
          if (this.closed) return { filesScanned, inserted };
          this.scanCursor.fileIdx++;
          continue;
        }
        // A file cut by the per-call cap keeps the cursor: the next call resumes it.
        if (r.complete !== false) this.scanCursor.fileIdx++;
        filesScanned++;
        inserted += r.inserted;
        bytes += r.bytesRead ?? 0;
        bytesSinceYield += r.bytesRead ?? 0;
        // Yield by file count AND by bytes parsed (one large backlog file must not starve the loop).
        if (filesScanned % this.yieldEveryNFiles === 0 || bytesSinceYield >= SCAN_YIELD_BYTES) {
          bytesSinceYield = 0;
          await yieldFn();
        }
      }
      if (this.scanCursor.fileIdx >= files.length) {
        this.scanCursor.dirIdx++;
        this.scanCursor.fileIdx = 0;
        await yieldFn();
      }
    }
    if (this.scanCursor.dirIdx >= projectDirs.length) {
      this.scanCursor = { dirIdx: 0, fileIdx: 0 };
    }
    return { filesScanned, inserted };
  }

  /**
   * The transcript roots this ledger scans: `claudeProjectsDir` plus every
   * `claudeProjectsDirs` entry, de-duplicated by real path, in a stable order.
   * A root that does not exist is skipped (a login with no sessions yet).
   */
  projectRoots(): string[] {
    const raw: string[] = [];
    if (this.claudeProjectsDir) raw.push(this.claudeProjectsDir);
    let extra: readonly string[] = [];
    try {
      const o = this.claudeProjectsDirsOpt;
      extra = typeof o === 'function' ? o() : (o ?? []);
    } catch (err) {
      // Not silent: a resolver failure narrows the scan to the fixed root and says so.
      console.warn(`[token-ledger] transcript-root resolver failed; scanning the fixed root only: ${(err as Error).message}`);
    }
    for (const r of extra) if (typeof r === 'string' && r) raw.push(r);
    const seen = new Set<string>();
    const out: string[] = [];
    for (const r of raw) {
      let real: string;
      try { real = fs.realpathSync(r); } catch { continue; /* @silent-fallback-ok — a root that does not exist has nothing to scan */ }
      if (seen.has(real)) continue;
      seen.add(real);
      out.push(r);
    }
    return out.sort();
  }

  /** Every project folder under every root (roots de-duplicated by real path). */
  private listProjectDirs(): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const root of this.projectRoots()) {
      let entries: fs.Dirent[];
      try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { continue; /* @silent-fallback-ok — an unreadable root is skipped this pass */ }
      // Roots are already de-duplicated by real path; a symlinked project
      // folder is not a directory Dirent and is not followed.
      for (const e of entries) {
        if (!e.isDirectory()) continue;
        const p = path.join(root, e.name);
        if (seen.has(p)) continue;
        seen.add(p);
        out.push(p);
      }
    }
    return out.sort();
  }

  /**
   * Context budget §11 side records from one transcript entry: Read/Bash tool
   * inputs (rework), `[telegram:N` operator prompts (session → topic, verbatim
   * share) and compaction boundaries. Never throws; never stores text.
   */
  private ingestSideRecords(obj: AssistantLine): void {
    try {
      const sessionId = obj.sessionId;
      const ts = obj.timestamp ? Date.parse(obj.timestamp) : NaN;
      if (!sessionId || !Number.isFinite(ts)) return;
      if (obj.type === 'assistant') {
        const content = obj.message?.content;
        if (!Array.isArray(content)) return;
        for (const c of content as Array<Record<string, unknown>>) {
          if (!c || c.type !== 'tool_use' || typeof c.id !== 'string') continue;
          const key = reworkKey(c.name, c.input, this.hashSalt);
          if (!key) continue;
          this.stmts.insertToolInput.run({ id: c.id, sessionId, requestId: obj.requestId ?? null, ts, tool: key.tool, hash: key.hash });
        }
        return;
      }
      if (obj.type === 'system' && obj.subtype === 'compact_boundary' && obj.uuid) {
        this.stmts.insertBoundary.run({ uuid: obj.uuid, sessionId, ts });
        return;
      }
      if (obj.type !== 'user' || obj.isMeta || !obj.uuid) return;
      if (obj.isCompactSummary) { this.stmts.insertBoundary.run({ uuid: obj.uuid, sessionId, ts }); return; }
      const text = promptText(obj.message?.content);
      if (text === null) return;
      const m = TELEGRAM_PROMPT_TAG.exec(text);
      if (m) this.stmts.insertPrompt.run({ uuid: obj.uuid, sessionId, topicId: Number(m[1]), ts });
    } catch {
      // @silent-fallback-ok — side records are eventually-consistent observability;
      // the token event row and the scan never depend on them.
    }
  }

  private listJsonlFiles(dir: string): string[] {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return [];
    }
    return entries
      .filter(e => e.isFile() && e.name.endsWith('.jsonl'))
      .map(e => path.join(dir, e.name))
      .sort();
  }

  private shouldScanFile(fp: string, ageCutoff: number): boolean {
    if (ageCutoff <= 0) return true;
    try {
      const st = fs.statSync(fp);
      return st.mtimeMs >= ageCutoff;
    } catch {
      return false;
    }
  }

  // ── Context budget measurement (§11, Phase 1 S13) ──────────────────

  /**
   * Per-session request totals in a window, split the way the cost weighting
   * needs them: uncached input, cache read, cache write (with its known 1 h
   * share), output. `writeSplitUnknown` counts requests ingested before the
   * 1 h column existed. Highest raw volume first, bounded.
   */
  sessionRequestTotals(opts: { sinceMs: number; untilMs?: number; limit?: number; sessionIds?: readonly string[] }): SessionRequestTotalsRow[] {
    if (this.closed) return [];
    const until = opts.untilMs ?? Number.MAX_SAFE_INTEGER;
    const limit = Math.min(Math.max(1, Math.floor(opts.limit ?? 50)), 500);
    const ids = (opts.sessionIds ?? []).slice(0, 500); // bounded-input-reviewed: SQL bind-parameter list for an IN (...) filter, never a prompt; bounds the statement's parameter count
    const filter = ids.length ? `AND session_id IN (${ids.map(() => '?').join(',')})` : '';
    try {
      const rows = this.db.prepare(
        `SELECT session_id AS sessionId, COUNT(*) AS requests,
           COALESCE(SUM(input_tokens), 0) AS uncached,
           COALESCE(SUM(cache_read_tokens), 0) AS cacheRead,
           COALESCE(SUM(cache_creation_tokens), 0) AS cacheWrite,
           COALESCE(SUM(CASE WHEN cache_write_1h_tokens IS NULL THEN 0 ELSE cache_write_1h_tokens END), 0) AS cacheWrite1hKnown,
           COALESCE(SUM(CASE WHEN cache_write_1h_tokens IS NULL THEN cache_creation_tokens ELSE 0 END), 0) AS cacheWriteSplitUnknown,
           COALESCE(SUM(CASE WHEN cache_write_1h_tokens IS NULL AND cache_creation_tokens > 0 THEN 1 ELSE 0 END), 0) AS writeSplitUnknownRequests,
           COALESCE(SUM(output_tokens), 0) AS output,
           MIN(ts) AS firstTs, MAX(ts) AS lastTs
         FROM token_events WHERE ts >= ? AND ts < ? ${filter}
         GROUP BY session_id
         ORDER BY SUM(input_tokens + cache_read_tokens + cache_creation_tokens + output_tokens) DESC
         LIMIT ?`,
      ).all(opts.sinceMs, until, ...ids, limit) as Array<Record<string, number | string>>;
      return rows.map((r) => ({
        sessionId: String(r.sessionId),
        requests: Number(r.requests) || 0,
        uncached: Number(r.uncached) || 0,
        cacheRead: Number(r.cacheRead) || 0,
        cacheWrite: Number(r.cacheWrite) || 0,
        cacheWrite1hKnown: Number(r.cacheWrite1hKnown) || 0,
        cacheWriteSplitUnknown: Number(r.cacheWriteSplitUnknown) || 0,
        writeSplitUnknownRequests: Number(r.writeSplitUnknownRequests) || 0,
        output: Number(r.output) || 0,
        firstTs: Number(r.firstTs) || 0,
        lastTs: Number(r.lastTs) || 0,
      }));
    } catch {
      // @silent-fallback-ok — read path of an observability surface; the caller reports an empty window.
      return [];
    }
  }

  /**
   * Live context size over time for one session: each request's full input
   * (uncached + cache read + cache write), downsampled to at most `maxPoints`
   * time buckets (the largest request in each bucket). Reads at most the
   * newest 20,000 requests in the window.
   */
  contextSizeSeries(sessionId: string, opts: { sinceMs: number; maxPoints?: number }): { points: Array<{ ts: number; tokens: number }>; latest: number | null; max: number | null; requests: number } {
    const empty = { points: [], latest: null, max: null, requests: 0 };
    if (this.closed) return empty;
    const maxPoints = Math.min(Math.max(1, Math.floor(opts.maxPoints ?? 48)), 500);
    let rows: Array<{ ts: number; tokens: number }>;
    try {
      rows = (this.db.prepare(
        `SELECT ts, (input_tokens + cache_read_tokens + cache_creation_tokens) AS tokens
           FROM token_events WHERE session_id = ? AND ts >= ? ORDER BY ts DESC LIMIT 20000`,
      ).all(sessionId, opts.sinceMs) as Array<{ ts: number; tokens: number }>).reverse();
    } catch {
      return empty; // @silent-fallback-ok — read path of an observability surface
    }
    if (rows.length === 0) return empty;
    const first = rows[0].ts;
    const span = Math.max(1, rows[rows.length - 1].ts - first + 1);
    const buckets = new Map<number, { ts: number; tokens: number }>();
    for (const r of rows) {
      const b = Math.min(maxPoints - 1, Math.floor(((r.ts - first) / span) * maxPoints));
      const cur = buckets.get(b);
      if (!cur || Number(r.tokens) >= cur.tokens) buckets.set(b, { ts: Number(r.ts), tokens: Number(r.tokens) || 0 });
    }
    const points = [...buckets.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
    return {
      points,
      latest: Number(rows[rows.length - 1].tokens) || 0,
      max: rows.reduce((m, r) => Math.max(m, Number(r.tokens) || 0), 0),
      requests: rows.length,
    };
  }

  /**
   * Rework for one session (§11): a Read of a path or a Bash command that
   * already ran in one of the previous `windowTurns` requests of the same
   * session. A turn is one request (the Phase 0 baseline's unit). Repeats
   * inside one request (parallel calls) are not rework. Reads at most the
   * newest 20,000 tool inputs in the window.
   */
  reworkForSession(sessionId: string, opts: { sinceMs: number; windowTurns?: number }): ReworkRow {
    const windowTurns = Math.min(Math.max(1, Math.floor(opts.windowTurns ?? 30)), 1000);
    const out: ReworkRow = { toolInputs: 0, repeats: 0, byTool: { Read: { inputs: 0, repeats: 0 }, Bash: { inputs: 0, repeats: 0 } }, windowTurns };
    if (this.closed) return out;
    let rows: Array<{ requestId: string | null; ts: number; tool: string; inputHash: string; toolUseId: string }>;
    try {
      rows = (this.db.prepare(
        `SELECT tool_use_id AS toolUseId, request_id AS requestId, ts, tool, input_hash AS inputHash
           FROM tool_inputs WHERE session_id = ? AND ts >= ? ORDER BY ts DESC, tool_use_id DESC LIMIT 20000`,
      ).all(sessionId, opts.sinceMs) as typeof rows).reverse();
    } catch {
      return out; // @silent-fallback-ok — read path of an observability surface
    }
    // Turn ordinals: one per request of the session (token_events), in time
    // order — a request with no tool call is still a turn. A tool input whose
    // request row is missing takes the ordinal of the last request at or
    // before it.
    let reqs: Array<{ requestId: string; ts: number }> = [];
    try {
      reqs = (this.db.prepare(
        `SELECT request_id AS requestId, ts FROM token_events WHERE session_id = ? AND ts >= ? ORDER BY ts DESC, request_id DESC LIMIT 50000`,
      ).all(sessionId, opts.sinceMs) as typeof reqs).reverse();
    } catch { reqs = []; /* @silent-fallback-ok — ordinals then fall back to the tool rows' own requests */ }
    const ordinal = new Map<string, number>();
    reqs.forEach((q, i) => { if (!ordinal.has(q.requestId)) ordinal.set(q.requestId, i); });
    const ordinalAt = (ts: number): number => {
      let lo = 0; let hi = reqs.length - 1; let ans = -1;
      while (lo <= hi) { const mid = (lo + hi) >> 1; if (reqs[mid].ts <= ts) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
      return ans;
    };
    const synthetic = new Map<string, number>();
    const lastSeen = new Map<string, number>();
    for (const r of rows) {
      let turn: number;
      if (r.requestId && ordinal.has(r.requestId)) turn = ordinal.get(r.requestId)!;
      else if (reqs.length > 0) turn = ordinalAt(r.ts);
      else {
        const rk = r.requestId ?? `tool:${r.toolUseId}`;
        if (!synthetic.has(rk)) synthetic.set(rk, synthetic.size);
        turn = synthetic.get(rk)!;
      }
      const key = `${r.tool}:${r.inputHash}`;
      const tool = r.tool === 'Read' ? 'Read' : 'Bash';
      out.toolInputs++;
      out.byTool[tool].inputs++;
      const prev = lastSeen.get(key);
      if (prev !== undefined && turn - prev >= 1 && turn - prev <= windowTurns) {
        out.repeats++;
        out.byTool[tool].repeats++;
      }
      lastSeen.set(key, turn);
    }
    return out;
  }

  /**
   * How far the scan is behind on a session: for each transcript file that
   * holds it (one per config home), the bytes on disk the ledger has not read
   * and when it last read the file. At most 20 files.
   */
  sessionScanLag(sessionId: string, opts: { now?: number; toleranceMs?: number } = {}): { files: number; unreadBytes: number; laggingFiles: number; oldestReadAt: number | null; partialSideRecords: boolean } {
    const out = { files: 0, unreadBytes: 0, laggingFiles: 0, oldestReadAt: null as number | null, partialSideRecords: false };
    if (this.closed) return out;
    const now = opts.now ?? Date.now();
    const tol = opts.toleranceMs ?? 6 * 60_000;
    let rows: Array<{ filePath: string; offset: number | null; lastRead: number | null; sideFrom: number | null }>;
    try {
      rows = this.db.prepare(
        `SELECT sf.file_path AS filePath, fo.offset AS offset, fo.last_read AS lastRead, sf.side_from_offset AS sideFrom
           FROM session_files sf LEFT JOIN file_offsets fo ON fo.file_path = sf.file_path
          WHERE sf.session_id = ? LIMIT 20`,
      ).all(sessionId) as typeof rows;
    } catch {
      return out; // @silent-fallback-ok — read path of an observability surface
    }
    for (const r of rows) {
      if ((r.sideFrom ?? 0) > 0) out.partialSideRecords = true;
      let size: number;
      try { size = fs.statSync(r.filePath).size; } catch { continue; /* @silent-fallback-ok — a removed copy has nothing left to read */ }
      out.files++;
      const unread = Math.max(0, size - (r.offset ?? 0));
      out.unreadBytes += unread;
      // Lag is judged per file: a copy with unread bytes that the poller has not read recently.
      if (unread > 0 && (r.lastRead === null || now - r.lastRead > tol)) out.laggingFiles++;
      if (r.lastRead !== null && (out.oldestReadAt === null || r.lastRead < out.oldestReadAt)) out.oldestReadAt = r.lastRead;
    }
    return out;
  }

  /**
   * Window totals across EVERY session (uncapped aggregate), optionally for a
   * set of sessions: the "overall" numbers never depend on the per-session list's bound.
   */
  windowTotals(opts: { sinceMs: number; sessionIds?: readonly string[] }): Omit<SessionRequestTotalsRow, 'sessionId' | 'firstTs' | 'lastTs'> & { sessions: number } {
    const zero = { sessions: 0, requests: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, cacheWrite1hKnown: 0, cacheWriteSplitUnknown: 0, writeSplitUnknownRequests: 0, output: 0 };
    if (this.closed) return zero;
    const ids = (opts.sessionIds ?? []).slice(0, 2000); // bounded-input-reviewed: SQL bind-parameter list for an IN (...) filter, never a prompt; bounds the statement's parameter count
    if (opts.sessionIds && ids.length === 0) return zero;
    const filter = ids.length ? `AND session_id IN (${ids.map(() => '?').join(',')})` : '';
    try {
      const r = this.db.prepare(
        `SELECT COUNT(DISTINCT session_id) AS sessions, COUNT(*) AS requests,
           COALESCE(SUM(input_tokens), 0) AS uncached,
           COALESCE(SUM(cache_read_tokens), 0) AS cacheRead,
           COALESCE(SUM(cache_creation_tokens), 0) AS cacheWrite,
           COALESCE(SUM(CASE WHEN cache_write_1h_tokens IS NULL THEN 0 ELSE cache_write_1h_tokens END), 0) AS cacheWrite1hKnown,
           COALESCE(SUM(CASE WHEN cache_write_1h_tokens IS NULL THEN cache_creation_tokens ELSE 0 END), 0) AS cacheWriteSplitUnknown,
           COALESCE(SUM(CASE WHEN cache_write_1h_tokens IS NULL AND cache_creation_tokens > 0 THEN 1 ELSE 0 END), 0) AS writeSplitUnknownRequests,
           COALESCE(SUM(output_tokens), 0) AS output
         FROM token_events WHERE ts >= ? ${filter}`,
      ).get(opts.sinceMs, ...ids) as Record<string, number>;
      return Object.fromEntries(Object.keys(zero).map((k) => [k, Number(r?.[k]) || 0])) as typeof zero;
    } catch {
      return zero; // @silent-fallback-ok — read path of an observability surface
    }
  }

  /**
   * Sessions that received operator prompts, by topic, in a window (the
   * session → topic map; a session is placed on the topic most of its prompts
   * came from). Bounded.
   */
  sessionTopics(opts: { sinceMs: number; topicId?: number; limit?: number }): Array<{ sessionId: string; topicId: number; prompts: number; firstTs: number; lastTs: number }> {
    if (this.closed) return [];
    const limit = Math.min(Math.max(1, Math.floor(opts.limit ?? 200)), 5000);
    try {
      const rows = this.db.prepare(
        `SELECT session_id AS sessionId, topic_id AS topicId, COUNT(*) AS prompts, MIN(ts) AS firstTs, MAX(ts) AS lastTs
           FROM session_prompts WHERE ts >= ? AND topic_id IS NOT NULL ${opts.topicId !== undefined ? 'AND topic_id = ?' : ''}
          GROUP BY session_id, topic_id ORDER BY MAX(ts) DESC LIMIT ?`,
      ).all(...[opts.sinceMs, ...(opts.topicId !== undefined ? [opts.topicId] : []), limit]) as Array<Record<string, number | string>>;
      return rows.map((r) => ({ sessionId: String(r.sessionId), topicId: Number(r.topicId), prompts: Number(r.prompts) || 0, firstTs: Number(r.firstTs) || 0, lastTs: Number(r.lastTs) || 0 }));
    } catch {
      return []; // @silent-fallback-ok — read path of an observability surface
    }
  }

  /**
   * Operator prompts delivered to a session and how many of them came after its
   * latest compaction boundary (still verbatim in its context; §11
   * user-content retention).
   */
  promptsInContext(sessionId: string): { prompts: number; inContext: number; lastCompactionAt: number | null; compactions: number } {
    const out = { prompts: 0, inContext: 0, lastCompactionAt: null as number | null, compactions: 0 };
    if (this.closed) return out;
    try {
      // A compaction writes a boundary line AND a summary line; entries within a
      // minute of each other are one compaction.
      const ts = (this.db.prepare(`SELECT ts FROM compact_boundaries WHERE session_id = ? ORDER BY ts LIMIT 10000`).all(sessionId) as Array<{ ts: number }>).map((r) => Number(r.ts));
      let prev = -Infinity;
      for (const t of ts) { if (t - prev > COMPACTION_COLLAPSE_MS) out.compactions++; prev = t; }
      out.lastCompactionAt = ts.length ? ts[ts.length - 1] : null;
      const p = this.db.prepare(
        `SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN ts > ? THEN 1 ELSE 0 END), 0) AS after FROM session_prompts WHERE session_id = ?`,
      ).get(out.lastCompactionAt ?? -1, sessionId) as { total: number; after: number };
      out.prompts = Number(p?.total) || 0;
      out.inContext = Number(p?.after) || 0;
    } catch {
      // @silent-fallback-ok — read path of an observability surface; zero prompts reads as "no share" upstream
    }
    return out;
  }

  /** Aggregate totals (optionally restricted to events ≥ sinceMs). */
  summary({ sinceMs }: { sinceMs?: number } = {}): SummaryRow {
    const since = sinceMs ?? 0;
    const row = this.db
      .prepare(
        `SELECT
           COALESCE(SUM(input_tokens + output_tokens + cache_creation_tokens + cache_read_tokens), 0) AS totalTokens,
           COALESCE(SUM(input_tokens), 0) AS totalInput,
           COALESCE(SUM(output_tokens), 0) AS totalOutput,
           COALESCE(SUM(cache_read_tokens), 0) AS totalCacheRead,
           COALESCE(SUM(cache_creation_tokens), 0) AS totalCacheCreate,
           COUNT(*) AS eventCount,
           COUNT(DISTINCT session_id) AS sessionsActive,
           MIN(ts) AS oldestEventTs,
           MAX(ts) AS newestEventTs
         FROM token_events
         WHERE ts >= ?`
      )
      .get(since) as SummaryRow;
    return {
      totalTokens: Number(row.totalTokens) || 0,
      totalInput: Number(row.totalInput) || 0,
      totalOutput: Number(row.totalOutput) || 0,
      totalCacheRead: Number(row.totalCacheRead) || 0,
      totalCacheCreate: Number(row.totalCacheCreate) || 0,
      eventCount: Number(row.eventCount) || 0,
      sessionsActive: Number(row.sessionsActive) || 0,
      oldestEventTs: row.oldestEventTs ?? null,
      newestEventTs: row.newestEventTs ?? null,
    };
  }

  /**
   * Top sessions by total tokens, descending, counting events with
   * sinceMs <= ts <= untilMs. `untilMs` (optional, default: no upper bound)
   * lets a caller read an older window: without it the largest recent
   * sessions fill the limit and older small sessions can never be reached.
   */
  topSessions({ limit = 20, sinceMs, untilMs }: { limit?: number; sinceMs?: number; untilMs?: number } = {}): TopSessionRow[] {
    const since = sinceMs ?? 0;
    const until = untilMs ?? Number.MAX_SAFE_INTEGER;
    const rows = this.db
      .prepare(
        `SELECT
           session_id AS sessionId,
           project_path AS projectPath,
           SUM(input_tokens + output_tokens + cache_creation_tokens + cache_read_tokens) AS totalTokens,
           COUNT(*) AS eventCount,
           MIN(ts) AS firstTs,
           MAX(ts) AS lastTs
         FROM token_events
         WHERE ts >= ? AND ts <= ?
         GROUP BY session_id
         ORDER BY totalTokens DESC
         LIMIT ?`
      )
      .all(since, until, limit) as TopSessionRow[];
    return rows.map(r => ({
      sessionId: r.sessionId,
      projectPath: r.projectPath ?? null,
      totalTokens: Number(r.totalTokens) || 0,
      eventCount: Number(r.eventCount) || 0,
      firstTs: Number(r.firstTs) || 0,
      lastTs: Number(r.lastTs) || 0,
    }));
  }

  /**
   * Token activity for ONE session since a timestamp — gate F of the
   * SessionReaper (SESSION-REAPER-SPEC §3.1(3)). A lagging corroborator only:
   * the poller scans flushed JSONL on a ~60s cadence, so a positive result is
   * reliable but absence does NOT prove idleness. Keyed on the Claude Code
   * session_id; callers pass `claudeSessionId` (absent ⇒ they must KEEP).
   */
  sessionActivitySince(sessionId: string, sinceMs: number): { eventCount: number; tokens: number; lastTs: number } {
    const row = this.db
      .prepare(
        `SELECT
           COUNT(*) AS eventCount,
           COALESCE(SUM(input_tokens + output_tokens + cache_creation_tokens + cache_read_tokens), 0) AS tokens,
           COALESCE(MAX(ts), 0) AS lastTs
         FROM token_events
         WHERE session_id = ? AND ts >= ?`,
      )
      .get(sessionId, sinceMs) as { eventCount: number; tokens: number; lastTs: number };
    return {
      eventCount: Number(row?.eventCount) || 0,
      tokens: Number(row?.tokens) || 0,
      lastTs: Number(row?.lastTs) || 0,
    };
  }

  /**
   * Total tokens since `sinceMs` across events whose model is in `models`.
   * Model-Tier Escalation §8 (FABLE-MODEL-ESCALATION-SPEC): backs the
   * `dailyUltraTokenCap` admission check — "how much ultra-model spend has
   * landed today (UTC)?". Read-only, like every TokenLedger surface.
   */
  tokensByModelSince(models: readonly string[], sinceMs: number): number {
    if (models.length === 0) return 0;
    const placeholders = models.map(() => '?').join(',');
    const row = this.db
      .prepare(
        `SELECT COALESCE(SUM(input_tokens + output_tokens + cache_creation_tokens + cache_read_tokens), 0) AS tokens
         FROM token_events
         WHERE model IN (${placeholders}) AND ts >= ?`,
      )
      .get(...models, sinceMs) as { tokens: number };
    return Number(row?.tokens) || 0;
  }

  private byProjectQuery(sinceMs: number): SqliteQuery {
    return { sql: `SELECT project_path AS projectPath, SUM(input_tokens + output_tokens + cache_creation_tokens + cache_read_tokens) AS totalTokens, COUNT(*) AS eventCount, COUNT(DISTINCT session_id) AS sessionCount FROM token_events WHERE ts >= @since GROUP BY project_path ORDER BY totalTokens DESC`, params: { since: sinceMs } };
  }

  private mapProjectRows(rows: Array<Record<string, unknown>>): ProjectRow[] {
    return rows.map(r => ({ projectPath: (r.projectPath as string) ?? null, totalTokens: Number(r.totalTokens) || 0, eventCount: Number(r.eventCount) || 0, sessionCount: Number(r.sessionCount) || 0 }));
  }

  /** Aggregate by project away from the server thread. */
  async byProjectAsync({ sinceMs }: { sinceMs?: number } = {}): Promise<ProjectRow[]> {
    if (this.dbPath === ':memory:') return this.byProject({ sinceMs });
    const [rows] = await this.reads.read([this.byProjectQuery(sinceMs ?? 0)]);
    return this.mapProjectRows(rows as Array<Record<string, unknown>>);
  }

  /** Aggregate by project (cwd). */
  byProject({ sinceMs }: { sinceMs?: number } = {}): ProjectRow[] {
    const since = sinceMs ?? 0;
    const query = this.byProjectQuery(since);
    const rows = this.db.prepare(query.sql).all(query.params) as Array<Record<string, unknown>>;
    return this.mapProjectRows(rows);
  }

  /**
   * Aggregate by attribution key (Phase 3 of burn-detection-and-self-heal
   * spec). Returns one row per key with totals, event count, and the time
   * window the key has been seen across the requested period.
   */
  byAttributionKey({ sinceMs, limit = 100 }: { sinceMs?: number; limit?: number } = {}): AttributionKeyRow[] {
    const since = sinceMs ?? 0;
    const rows = this.db
      .prepare(
        `SELECT
           attribution_key AS attributionKey,
           SUM(input_tokens + output_tokens + cache_creation_tokens + cache_read_tokens) AS totalTokens,
           SUM(input_tokens + output_tokens + cache_creation_tokens) AS freshTokens,
           COUNT(*) AS eventCount,
           MIN(ts) AS firstTs,
           MAX(ts) AS lastTs
         FROM token_events
         WHERE ts >= ?
         GROUP BY attribution_key
         ORDER BY totalTokens DESC
         LIMIT ?`
      )
      .all(since, limit) as AttributionKeyRow[];
    return rows.map(r => ({
      attributionKey: r.attributionKey,
      totalTokens: Number(r.totalTokens) || 0,
      freshTokens: Number(r.freshTokens) || 0,
      eventCount: Number(r.eventCount) || 0,
      firstTs: Number(r.firstTs) || 0,
      lastTs: Number(r.lastTs) || 0,
    }));
  }

  /** Sessions whose newest event is older than `idleMs` ago. */
  orphans({ idleMs }: { idleMs: number }): OrphanRow[] {
    const now = Date.now();
    const cutoff = now - idleMs;
    const rows = this.db
      .prepare(
        `SELECT
           session_id AS sessionId,
           project_path AS projectPath,
           MAX(ts) AS lastTs,
           SUM(input_tokens + output_tokens + cache_creation_tokens + cache_read_tokens) AS totalTokens
         FROM token_events
         GROUP BY session_id
         HAVING lastTs < ?
         ORDER BY lastTs DESC`
      )
      .all(cutoff) as Array<{
        sessionId: string;
        projectPath: string | null;
        lastTs: number;
        totalTokens: number;
      }>;
    return rows.map(r => ({
      sessionId: r.sessionId,
      projectPath: r.projectPath ?? null,
      lastTs: Number(r.lastTs) || 0,
      totalTokens: Number(r.totalTokens) || 0,
      idleMs: now - Number(r.lastTs),
    }));
  }

  // ── Codex (OpenAI) sessions ─────────────────────────────────────────
  // Read-only observability for Codex's persisted rollouts. Stored in the
  // separate codex_token_sessions table; the BurnDetector never sees these.

  /**
   * Ingest one Codex rollout file. Reads the whole file (rollouts are small
   * relative to Claude transcripts), parses the cumulative session total, and
   * upserts a single row keyed on the Codex session UUID. Idempotent: re-ingest
   * of a grown rollout replaces the totals with the latest reading.
   *
   * `last_ts` is taken from the file mtime because Codex's token_count events
   * carry no per-event timestamp. Returns ingested=false (with a reason) for
   * unreadable/empty/usage-less rollouts — never throws.
   */
  ingestCodexRollout(filePath: string): CodexIngestResult {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(filePath);
    } catch {
      return { ingested: false, reason: 'stat-failed' };
    }
    if (!stat.isFile()) return { ingested: false, reason: 'not-a-file' };
    let content: string;
    try {
      content = fs.readFileSync(filePath, 'utf-8');
    } catch {
      return { ingested: false, reason: 'read-failed' };
    }
    const parsed = parseCodexRollout(content);
    if (!parsed) return { ingested: false, reason: 'no-usage' };
    return this.ingestCodexSession(parsed, stat.mtimeMs);
  }

  /**
   * Upsert an already-parsed Codex session. Exposed separately so callers (and
   * tests) can ingest without touching the filesystem. `lastTs` is the
   * last-activity time (file mtime); `firstTs` falls back to it when the
   * rollout lacked a session_meta timestamp, so first_ts is never 0.
   */
  ingestCodexSession(parsed: ParsedCodexSession, lastTs: number): CodexIngestResult {
    if (!parsed.sessionId) return { ingested: false, reason: 'no-session-id' };
    const now = Date.now();
    const firstTs = parsed.firstTs > 0 ? parsed.firstTs : lastTs;
    try {
      const result = this.stmts.upsertCodexSession.run({
        sessionId: parsed.sessionId,
        projectPath: parsed.cwd ?? null,
        model: parsed.model ?? null,
        planType: parsed.planType ?? null,
        inputTokens: parsed.inputTokens,
        cachedInputTokens: parsed.cachedInputTokens,
        outputTokens: parsed.outputTokens,
        reasoningOutputTokens: parsed.reasoningOutputTokens,
        totalTokens: parsed.totalTokens,
        primaryUsedPercent: parsed.primaryUsedPercent,
        secondaryUsedPercent: parsed.secondaryUsedPercent,
        tokenCountEvents: parsed.tokenCountEvents,
        firstTs,
        lastTs,
        updatedAt: now,
      });
      return { ingested: result.changes > 0, sessionId: parsed.sessionId, reason: result.changes > 0 ? undefined : 'no-change' };
    } catch {
      return { ingested: false, reason: 'upsert-error' };
    }
  }

  /** Aggregate Codex usage. Optionally filter to sessions active since `sinceMs`. */
  codexSummary({ sinceMs }: { sinceMs?: number } = {}): CodexSummaryRow {
    const since = sinceMs ?? 0;
    const row = this.db
      .prepare(
        `SELECT
           COALESCE(SUM(total_tokens), 0) AS totalTokens,
           COALESCE(SUM(input_tokens), 0) AS totalInput,
           COALESCE(SUM(cached_input_tokens), 0) AS totalCachedInput,
           COALESCE(SUM(output_tokens), 0) AS totalOutput,
           COALESCE(SUM(reasoning_output_tokens), 0) AS totalReasoning,
           COUNT(*) AS sessionCount,
           MIN(first_ts) AS oldestTs,
           MAX(last_ts) AS newestTs,
           MAX(primary_used_percent) AS maxPrimaryUsedPercent,
           MAX(secondary_used_percent) AS maxSecondaryUsedPercent
         FROM codex_token_sessions
         WHERE last_ts >= ?`
      )
      .get(since) as Record<string, number | null>;
    return {
      totalTokens: Number(row.totalTokens) || 0,
      totalInput: Number(row.totalInput) || 0,
      totalCachedInput: Number(row.totalCachedInput) || 0,
      totalOutput: Number(row.totalOutput) || 0,
      totalReasoning: Number(row.totalReasoning) || 0,
      sessionCount: Number(row.sessionCount) || 0,
      oldestTs: row.oldestTs ?? null,
      newestTs: row.newestTs ?? null,
      maxPrimaryUsedPercent: row.maxPrimaryUsedPercent ?? null,
      maxSecondaryUsedPercent: row.maxSecondaryUsedPercent ?? null,
    };
  }

  /** Per-session Codex rows, biggest first. Optionally filter by recency. */
  codexSessions({ limit = 50, sinceMs }: { limit?: number; sinceMs?: number } = {}): CodexSessionRow[] {
    const since = sinceMs ?? 0;
    const rows = this.db
      .prepare(
        `SELECT
           session_id AS sessionId, project_path AS projectPath, model, plan_type AS planType,
           input_tokens AS inputTokens, cached_input_tokens AS cachedInputTokens,
           output_tokens AS outputTokens, reasoning_output_tokens AS reasoningOutputTokens,
           total_tokens AS totalTokens, primary_used_percent AS primaryUsedPercent,
           secondary_used_percent AS secondaryUsedPercent, token_count_events AS tokenCountEvents,
           first_ts AS firstTs, last_ts AS lastTs
         FROM codex_token_sessions
         WHERE last_ts >= ?
         ORDER BY total_tokens DESC
         LIMIT ?`
      )
      .all(since, limit) as Array<Record<string, unknown>>;
    return rows.map(r => ({
      sessionId: String(r.sessionId),
      projectPath: (r.projectPath as string) ?? null,
      model: (r.model as string) ?? null,
      planType: (r.planType as string) ?? null,
      inputTokens: Number(r.inputTokens) || 0,
      cachedInputTokens: Number(r.cachedInputTokens) || 0,
      outputTokens: Number(r.outputTokens) || 0,
      reasoningOutputTokens: Number(r.reasoningOutputTokens) || 0,
      totalTokens: Number(r.totalTokens) || 0,
      primaryUsedPercent: r.primaryUsedPercent != null ? Number(r.primaryUsedPercent) : null,
      secondaryUsedPercent: r.secondaryUsedPercent != null ? Number(r.secondaryUsedPercent) : null,
      tokenCountEvents: Number(r.tokenCountEvents) || 0,
      firstTs: Number(r.firstTs) || 0,
      lastTs: Number(r.lastTs) || 0,
    }));
  }

  /**
   * Bounded Accumulation §4 — prune token_events older than `cutoffMs` in BOUNDED
   * batches, so a large backlog is spread across calls instead of blocking the event
   * loop in one synchronous DELETE. Returns { deleted, more } — `more` is true if the
   * per-call batch cap was hit and another call would prune further. Fail-open
   * (housekeeping must never throw into the poller).
   */
  pruneOlderThan(cutoffMs: number, opts?: { batchSize?: number; maxBatches?: number }): { deleted: number; more: boolean } {
    if (this.closed) return { deleted: 0, more: false };
    const batchSize = opts?.batchSize && opts.batchSize > 0 ? opts.batchSize : 5000;
    const maxBatches = opts?.maxBatches && opts.maxBatches > 0 ? opts.maxBatches : 20;
    let deleted = 0;
    let more = false;
    try {
      const del = this.db.prepare(
        `DELETE FROM token_events WHERE request_id IN (SELECT request_id FROM token_events WHERE ts < ? LIMIT ?)`,
      );
      for (let b = 0; b < maxBatches; b++) {
        const n = Number(del.run(cutoffMs, batchSize).changes ?? 0);
        deleted += n;
        if (n < batchSize) { more = false; break; }
        more = true; // hit a full batch — more may remain for the next call
      }
      this.pruneJobSessionsOlderThan(cutoffMs, { batchSize, maxBatches });
      // session_files rows for transcripts the scan has not read since the cutoff
      // (aged out). Never by "no events": a file read before its first request
      // would be re-inserted at a non-zero offset and read partial forever.
      try {
        this.db.prepare(`DELETE FROM session_files WHERE file_path IN (SELECT sf.file_path FROM session_files sf LEFT JOIN file_offsets fo ON fo.file_path = sf.file_path WHERE fo.file_path IS NULL OR fo.last_read < ? LIMIT ?)`).run(cutoffMs, batchSize);
      } catch { /* @silent-fallback-ok: retention prune is best-effort, as above */ }
      // Context budget §11 side tables age out on the same schedule.
      for (const [table, key] of [['tool_inputs', 'tool_use_id'], ['session_prompts', 'uuid'], ['compact_boundaries', 'uuid']] as const) {
        try {
          const d = this.db.prepare(`DELETE FROM ${table} WHERE ${key} IN (SELECT ${key} FROM ${table} WHERE ts < ? LIMIT ?)`);
          for (let b = 0; b < maxBatches; b++) if (Number(d.run(cutoffMs, batchSize).changes ?? 0) < batchSize) break;
        } catch { /* @silent-fallback-ok: retention prune is best-effort, as above */ }
      }
      return { deleted, more };
    } catch {
      // @silent-fallback-ok: retention prune is best-effort. A failed prune leaves
      // older rows for the next tick; it must never throw into the poller's cadence.
      return { deleted, more };
    }
  }

  // ── Job-cost attribution (docs/specs/job-cost-reduction.md §9.1) ─────

  /**
   * Record that `sessionId` is a job session for `slug`. Idempotent (INSERT OR
   * IGNORE on the session id — the first record wins). `sessionId` is whatever id the
   * spawner has: the Claude transcript id when known, otherwise the spawn-time key
   * (the tmux session name) to be bound later via {@link bindJobSessionTranscript}.
   * Returns true when a new row was written. Fail-open (observability).
   */
  recordJobSession(
    sessionId: string,
    slug: string,
    machineId: string | null,
    startedAt: string | number,
    origin: JobSessionOrigin | string = 'job',
  ): boolean {
    if (this.closed) return false;
    const id = clampKey(sessionId);
    const jobSlug = clampKey(slug);
    if (!id || !jobSlug) return false;
    const ts = typeof startedAt === 'number' ? startedAt : Date.parse(startedAt);
    const started = Number.isFinite(ts) ? ts : Date.now();
    try {
      const r = this.db
        .prepare(
          `INSERT OR IGNORE INTO job_sessions (session_id, job_slug, machine_id, started_at, origin, alias_of)
           VALUES (?, ?, ?, ?, ?, NULL)`,
        )
        .run(id, jobSlug, clampKey(machineId ?? '') || null, started, clampKey(String(origin)) || 'job');
      return Number(r.changes ?? 0) > 0;
    } catch {
      // @silent-fallback-ok: attribution is observability; a failed write leaves the
      // session unmapped (reported as such), it must never break a job spawn.
      return false;
    }
  }

  /**
   * Bind a spawn-time job-session key to the Claude transcript session id the hook
   * bridge learned (SessionManager.setClaudeSessionId). Adds a row keyed by the
   * transcript id that copies the slug/machine/origin/started_at of the spawn-time row
   * and points back at it (`alias_of`). A respawn/--resume that rotates the transcript
   * id binds again, so every transcript a job run produced joins. No-op (false) when
   * the alias is unknown — the session was not a job — or already bound to that id.
   */
  bindJobSessionTranscript(aliasId: string, transcriptSessionId: string): boolean {
    if (this.closed) return false;
    const alias = clampKey(aliasId);
    const tid = clampKey(transcriptSessionId);
    if (!alias || !tid || alias === tid) return false;
    try {
      const r = this.db
        .prepare(
          `INSERT OR IGNORE INTO job_sessions (session_id, job_slug, machine_id, started_at, origin, alias_of)
           SELECT ?, job_slug, machine_id, started_at, origin, session_id
             FROM job_sessions WHERE session_id = ?`,
        )
        .run(tid, alias);
      return Number(r.changes ?? 0) > 0;
    } catch {
      // @silent-fallback-ok: same envelope as recordJobSession.
      return false;
    }
  }

  /**
   * Per-job token totals in [sinceMs, untilMs): job_sessions joined to token_events
   * (Claude, per request) and to codex_token_sessions (Codex, cumulative per session,
   * attributed by its last_ts). Rows with `machineId` given keep only that machine's
   * job sessions (and rows recorded without a machine). Degrades to [] on failure.
   */
  jobTokenTotals(opts: { sinceMs: number; untilMs?: number; machineId?: string | null; nativeSessionId?: string }): JobTokenTotalsRow[] {
    if (this.closed) return [];
    const until = opts.untilMs ?? Number.MAX_SAFE_INTEGER;
    const machine = opts.machineId ?? null;
    const exactSession = opts.nativeSessionId;
    const sessionFilter = exactSession === undefined ? '' : `AND js.session_id IN (
      SELECT session_id FROM job_sessions WHERE session_id = ?
      UNION ALL SELECT session_id FROM job_sessions WHERE alias_of = ?
    )`;
    const bindings = exactSession === undefined ? [] : [exactSession, exactSession];
    try {
      const claude = this.db
        .prepare(
          `SELECT js.job_slug AS jobSlug, js.origin AS origin, COALESCE(te.model, 'unknown') AS model,
             COUNT(DISTINCT te.session_id) AS sessions,
             COUNT(*) AS modelCalls,
             COALESCE(SUM(te.input_tokens), 0) AS tokensIn,
             COALESCE(SUM(te.output_tokens), 0) AS tokensOut,
             COALESCE(SUM(te.cache_read_tokens), 0) AS cacheRead,
             COALESCE(SUM(te.cache_creation_tokens), 0) AS cacheWrite
           FROM token_events te JOIN job_sessions js ON js.session_id = te.session_id
           WHERE te.ts >= ? AND te.ts < ?
             AND (? IS NULL OR js.machine_id IS NULL OR js.machine_id = ?)
             ${sessionFilter}
           GROUP BY js.job_slug, js.origin, COALESCE(te.model, 'unknown')`,
        )
        .all(opts.sinceMs, until, machine, machine, ...bindings) as Array<Record<string, number | string>>;
      const codex = this.db
        .prepare(
          `SELECT js.job_slug AS jobSlug, js.origin AS origin, COALESCE(cs.model, 'unknown') AS model,
             COUNT(*) AS sessions,
             COALESCE(SUM(cs.token_count_events), 0) AS modelCalls,
             COALESCE(SUM(cs.input_tokens - cs.cached_input_tokens), 0) AS tokensIn,
             COALESCE(SUM(cs.output_tokens), 0) AS tokensOut,
             COALESCE(SUM(cs.cached_input_tokens), 0) AS cacheRead
           FROM codex_token_sessions cs JOIN job_sessions js ON js.session_id = cs.session_id
           WHERE cs.last_ts >= ? AND cs.last_ts < ?
             AND (? IS NULL OR js.machine_id IS NULL OR js.machine_id = ?)
             ${sessionFilter}
           GROUP BY js.job_slug, js.origin, COALESCE(cs.model, 'unknown')`,
        )
        .all(opts.sinceMs, until, machine, machine, ...bindings) as Array<Record<string, number | string>>;
      const toRow = (r: Record<string, number | string>, framework: JobTokenTotalsRow['framework']): JobTokenTotalsRow => ({
        jobSlug: String(r.jobSlug),
        origin: String(r.origin),
        framework,
        model: String(r.model),
        sessions: Number(r.sessions) || 0,
        modelCalls: Number(r.modelCalls) || 0,
        tokensIn: Math.max(0, Number(r.tokensIn) || 0),
        tokensOut: Number(r.tokensOut) || 0,
        cacheRead: Number(r.cacheRead) || 0,
        cacheWrite: Number(r.cacheWrite ?? 0) || 0,
      });
      return [...claude.map((r) => toRow(r, 'claude-code')), ...codex.map((r) => toRow(r, 'codex-cli'))];
    } catch {
      // @silent-fallback-ok: the cost report states "no attributed usage", never throws.
      return [];
    }
  }

  /**
   * Spawn-time job sessions recorded in [sinceMs, untilMs) per slug/origin, and how
   * many are UNBOUND: no transcript row was ever bound to them and no usage sits under
   * their own id. An unbound session is reported, never dropped (§9.2 `unmapped`).
   */
  jobSessionCounts(opts: { sinceMs: number; untilMs?: number; machineId?: string | null }): JobSessionCountRow[] {
    if (this.closed) return [];
    const until = opts.untilMs ?? Number.MAX_SAFE_INTEGER;
    const machine = opts.machineId ?? null;
    try {
      const rows = this.db
        .prepare(
          `SELECT js.job_slug AS jobSlug, js.origin AS origin, COUNT(*) AS recorded,
             SUM(CASE WHEN NOT EXISTS (SELECT 1 FROM job_sessions b WHERE b.alias_of = js.session_id)
                       AND NOT EXISTS (SELECT 1 FROM token_events te WHERE te.session_id = js.session_id)
                       AND NOT EXISTS (SELECT 1 FROM codex_token_sessions cs WHERE cs.session_id = js.session_id)
                  THEN 1 ELSE 0 END) AS unbound
           FROM job_sessions js
           WHERE js.alias_of IS NULL AND js.started_at >= ? AND js.started_at < ?
             AND (? IS NULL OR js.machine_id IS NULL OR js.machine_id = ?)
           GROUP BY js.job_slug, js.origin`,
        )
        .all(opts.sinceMs, until, machine, machine) as Array<Record<string, number | string>>;
      return rows.map((r) => ({
        jobSlug: String(r.jobSlug),
        origin: String(r.origin),
        recorded: Number(r.recorded) || 0,
        unbound: Number(r.unbound) || 0,
      }));
    } catch {
      // @silent-fallback-ok: same envelope as jobTokenTotals.
      return [];
    }
  }

  /**
   * Usage per Claude transcript session with events in [sinceMs, untilMs), with the
   * transcript path the ledger read it from (file_offsets, matched by basename) — the
   * input to the §9.2 best-effort backfill, which reads only each file's head to map
   * its first prompt to a job. Bounded by `limit`. Degrades to [] on failure.
   */
  sessionUsageInWindow(opts: { sinceMs: number; untilMs?: number; limit?: number }): SessionUsageRow[] {
    if (this.closed) return [];
    const until = opts.untilMs ?? Number.MAX_SAFE_INTEGER;
    const limit = opts.limit && opts.limit > 0 ? Math.floor(opts.limit) : 20_000;
    try {
      const rows = this.db
        .prepare(
          `SELECT session_id AS sessionId, COUNT(*) AS modelCalls,
             COALESCE(SUM(input_tokens), 0) AS tokensIn,
             COALESCE(SUM(output_tokens), 0) AS tokensOut,
             COALESCE(SUM(cache_read_tokens), 0) AS cacheRead,
             COALESCE(SUM(cache_creation_tokens), 0) AS cacheWrite
           FROM token_events WHERE ts >= ? AND ts < ?
           GROUP BY session_id LIMIT ?`,
        )
        .all(opts.sinceMs, until, limit) as Array<Record<string, number | string>>;
      if (rows.length === 0) return [];
      // Transcript paths: file_offsets rows read since the window opened (a file with
      // events in the window was read at or after its first event).
      const files = this.db
        .prepare(`SELECT file_path AS filePath FROM file_offsets WHERE last_read >= ?`)
        .all(opts.sinceMs) as Array<{ filePath: string }>;
      const byId = new Map<string, string>();
      for (const f of files) {
        const base = path.basename(f.filePath);
        if (base.endsWith('.jsonl')) byId.set(base.slice(0, -'.jsonl'.length), f.filePath);
      }
      return rows.map((r) => ({
        sessionId: String(r.sessionId),
        filePath: byId.get(String(r.sessionId)) ?? null,
        modelCalls: Number(r.modelCalls) || 0,
        tokensIn: Number(r.tokensIn) || 0,
        tokensOut: Number(r.tokensOut) || 0,
        cacheRead: Number(r.cacheRead) || 0,
        cacheWrite: Number(r.cacheWrite) || 0,
      }));
    } catch {
      // @silent-fallback-ok: the backfill is comparison-only; [] reads as "nothing to backfill".
      return [];
    }
  }

  /**
   * Prune job_sessions on the token_events schedule: rows that started before
   * `cutoffMs` AND carry no remaining token_events under their id (a long session
   * that still has in-retention events keeps its attribution until they age out).
   * Spawn-time rows have no events of their own and so age out at the cutoff.
   * Bounded batches; fail-open.
   */
  pruneJobSessionsOlderThan(cutoffMs: number, opts?: { batchSize?: number; maxBatches?: number }): number {
    if (this.closed) return 0;
    const batchSize = opts?.batchSize && opts.batchSize > 0 ? opts.batchSize : 5000;
    const maxBatches = opts?.maxBatches && opts.maxBatches > 0 ? opts.maxBatches : 20;
    let deleted = 0;
    try {
      const del = this.db.prepare(
        `DELETE FROM job_sessions WHERE session_id IN (
           SELECT js.session_id FROM job_sessions js
            WHERE js.started_at < ?
              AND NOT EXISTS (SELECT 1 FROM token_events te WHERE te.session_id = js.session_id)
            LIMIT ?)`,
      );
      for (let b = 0; b < maxBatches; b++) {
        const n = Number(del.run(cutoffMs, batchSize).changes ?? 0);
        deleted += n;
        if (n < batchSize) break;
      }
    } catch {
      // @silent-fallback-ok: retention prune is best-effort (same envelope as pruneOlderThan).
    }
    return deleted;
  }

  /** Reclaim up to `pages` freed pages (no-op unless auto_vacuum=INCREMENTAL is active). Fail-open. */
  incrementalVacuum(pages = 1000): void {
    if (this.closed) return;
    try {
      this.db.pragma(`incremental_vacuum(${Math.max(1, Math.floor(pages))})`);
    } catch {
      // @silent-fallback-ok: disk reclaim is best-effort; a no-op on a non-auto_vacuum DB is expected.
    }
  }

  /**
   * Driven by the poller each tick when retention is enabled: prune events older than
   * the configured maxAgeMs (bounded per call) and, if anything was deleted, reclaim a
   * bounded number of pages. No-op when retention is disabled (ships dark). `nowMs` is
   * injectable for tests.
   */
  pruneToRetention(nowMs: number, opts?: { batchSize?: number; maxBatches?: number }): { deleted: number; more: boolean } {
    if (!this.retentionEnabled) return { deleted: 0, more: false };
    const res = this.pruneOlderThan(nowMs - this.retentionMaxAgeMs, opts);
    if (res.deleted > 0) this.incrementalVacuum();
    return res;
  }

  close(): void {
    this.closed = true;
    void this.codexWorker?.terminate();
    this.codexWorker = null;
    this.reads.close();
    if (this.attributionBackfillTimer) {
      clearTimeout(this.attributionBackfillTimer);
      this.attributionBackfillTimer = null;
    }
    try {
      this.db.close();
    } catch {
      // best-effort
    }
  }
}
