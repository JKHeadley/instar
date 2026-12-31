/**
 * SessionId for antigravity-cli — binds Instar SessionHandles to agy
 * conversation ids, and captures a live session's conversation id.
 *
 * What an agy conversation id is (probed agy 1.5.21, 2026-12-01):
 *   - a UUID, created LAZILY at a session's first message;
 *   - stored as `$HOME/.gemini/antigravity-cli/conversations/<uuid>.db`
 *     (SQLite; grows per turn — usable as a transcript-growth signal);
 *   - logged in the run log (`--log-file`) as
 *       `server.go:…] Created conversation <uuid> (backend=…)`  (fresh)
 *       `conversation_manager.go:…] Streaming conversation <uuid>` (fresh + resume)
 *   - printed on exit as `agy --conversation=<uuid>`;
 *   - the headless JSON result's `conversation_id`.
 *
 * Capture order (`captureAgyConversationId`): the per-session log first (it
 * names exactly one session's conversation), then the pane's exit hint. There
 * is NO "newest file in conversations/" fallback: the HOME is shared with
 * headless jobs and review passes, so newest-mtime would bind the wrong
 * conversation — a wrong resume is worse than a disclosed fresh start.
 *
 * Only conversation ids are read from agy's files here; the OAuth token is
 * never opened (Google terms clause 6).
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { CancellationOptions, SessionHandle } from '../../../types.js';
import { sessionHandle } from '../../../types.js';
import type { SessionId } from '../../../primitives/observability/sessionId.js';
import { CapabilityFlag } from '../../../capabilities.js';
import { ANTIGRAVITY_CLI_ID } from '../config.js';
import { AGY_EXIT_RESUME_HINT_RE } from '../control/agyPatterns.js';
import { agyRunLogPath } from '../slotFolder.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** True for a well-formed agy conversation id (lowercase UUID). */
export function isAgyConversationId(id: unknown): id is string {
  return typeof id === 'string' && UUID_RE.test(id);
}

/** The conversation store file for an id inside a signed-in home. */
export function agyConversationDbPath(home: string, conversationId: string): string {
  return path.join(home, '.gemini', 'antigravity-cli', 'conversations', `${conversationId}.db`);
}

/**
 * True only when `id` is a strict lowercase UUID AND every file that belongs to the
 * conversation (`.db`, `-wal`, `-shm`, `annotations/<id>.pbtxt`) resolves directly
 * inside the home's `conversations/` / `annotations/` folders (round-7 precision:
 * no id can name a path outside them).
 */
export function agyConversationPathsContained(home: string, id: unknown): id is string {
  if (!isAgyConversationId(id)) return false;
  const base = path.resolve(home, '.gemini', 'antigravity-cli');
  const conv = path.join(base, 'conversations');
  const ann = path.join(base, 'annotations');
  const db = path.resolve(agyConversationDbPath(home, id));
  const files: Array<[string, string]> = [
    [db, conv], [`${db}-wal`, conv], [`${db}-shm`, conv],
    [path.resolve(ann, `${id}.pbtxt`), ann],
  ];
  return files.every(([f, dir]) => path.dirname(f) === dir);
}

/** Does this home hold the conversation? (Existence only.) */
export function agyConversationExists(home: string, conversationId: string): boolean {
  if (!agyConversationPathsContained(home, conversationId)) return false;
  try {
    return fs.existsSync(agyConversationDbPath(home, conversationId));
  } catch {
    // @silent-fallback-ok — unreadable means not resumable; the caller launches fresh and says so.
    return false;
  }
}

/**
 * A per-session agy log path: `<slot>/run-logs/interactive-<session>-<time>.log`
 * for the home the session runs under (round-6 decision D12 — every agy run log
 * lives in the slot's 0700 run-logs folder, never the agent state dir: a log
 * names the signed-in email). The tmux session name is sanitised to a filename;
 * `createAgyRunLog` (slotFolder.ts) creates the file 0600 and prunes the folder.
 */
export function agySessionLogPath(home: string, tmuxSession: string, nowMs: number = Date.now()): string {
  return agyRunLogPath(home, 'interactive', tmuxSession, nowMs);
}

// ─── D70: agy's OWN log records only ──────────────────────────────────────────
//
// agy's run log is glog: every record starts `L<MMDD> <hh:mm:ss.micro> <pid> <file>:<line>] `
// (verified in agy 1.5.21 logs). Some records carry text that is NOT agy's own words —
// `HandleUserInput called with text: "<the user's message>"`, tool-call / tool-result
// records (tool output) — and a record's continuation lines are unprefixed. Every
// parser here therefore reads ONLY anchored record lines, and drops content-bearing
// records, so text a user, model or tool produced can never set a wall, close an
// account, or name a conversation.

/** The glog record prefix, anchored at line start (D70). */
export const AGY_LOG_RECORD_RE = /^[IWEF]\d{4} \d{2}:\d{2}:\d{2}\.\d+\s+\d+ \S+:\d+\] /;

/** Records whose message carries user / model / tool text (never parsed as agy's own words). */
const AGY_CONTENT_RECORD_RE =
  /^(?:HandleUserInput called with text\b|.*\b(?:tool[ _-]?(?:call|calls|result|results|output|response|use)|ToolCall|ToolResult|function[ _-]?(?:call|response)|model (?:text|response|output)|step output|command output)\b)/i;

/** One agy record: level letter and its message (the text after the `] ` prefix). */
export interface AgyLogRecord {
  level: 'I' | 'W' | 'E' | 'F';
  message: string;
  /** D91: the writing process id from the glog prefix. */
  pid: number;
}

/** The pid field of a glog record prefix (`I1201 12:00:00.123456  12345 file.go:12] `). */
const AGY_LOG_PID_RE = /^[IWEF]\d{4} \d{2}:\d{2}:\d{2}\.\d+\s+(\d+) /;

/** agy's own records in a log: anchored prefix, content-bearing records dropped (D70). */
export function agyOwnLogRecords(logText: string): AgyLogRecord[] {
  const out: AgyLogRecord[] = [];
  for (const line of (logText ?? '').split(/\r?\n/)) {
    const m = AGY_LOG_RECORD_RE.exec(line);
    if (!m) continue;
    const message = line.slice(m[0].length);
    if (AGY_CONTENT_RECORD_RE.test(message)) continue;
    const pid = Number(AGY_LOG_PID_RE.exec(line)?.[1] ?? NaN);
    out.push({ level: line[0] as AgyLogRecord['level'], message, pid });
  }
  return out;
}

/**
 * The FIRST `applyAuthResult` record's email (D70: the first record only — a later
 * one cannot re-point identity), or null. Shared with admission/policy (Helper C).
 */
export function agyLogFirstAuthEmail(logText: string): string | null {
  for (const r of agyOwnLogRecords(logText)) {
    const m = /^applyAuthResult:\s*email=([^,\s]*)/.exec(r.message);
    if (m) return m[1] || null;
  }
  return null;
}

/**
 * P20 corroboration for the no-AI-credit invariant (D14). agy prints
 * `applyUserSettings: inherited useG1Credits=true from <path>` when it picks the
 * credit-overflow setting up from the account's global settings (string present in
 * the 1.5.21 binary). `inherited-on` = an agy record says so; `not-seen` = none does.
 * agy logs no positive "off" line, so `not-seen` is the expected healthy reading.
 */
export function agyLogCreditOverflowState(logText: string): 'inherited-on' | 'not-seen' {
  return agyOwnLogRecords(logText).some((r) => /^applyUserSettings:\s*inherited useG1Credits=true\b/.test(r.message))
    ? 'inherited-on'
    : 'not-seen';
}

const LOG_CONVERSATION_RE =
  /^(?:Created|Streaming) conversation ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/;

/**
 * The conversation id a run log names: the LAST agy `Created/Streaming conversation`
 * record (a log reused across a resume ends on the resumed conversation). Null when
 * no record names one — e.g. no message sent yet, or a bad `--conversation` that agy
 * ignored and nothing has been typed since.
 */
export function parseAgyConversationIdFromLog(logText: string): string | null {
  let last: string | null = null;
  for (const r of agyOwnLogRecords(logText)) {
    const m = LOG_CONVERSATION_RE.exec(r.message);
    if (m) last = m[1];
  }
  return last;
}

/** True when an agy record shows it ignored a `--conversation` id it could not find. */
export function agyLogShowsIgnoredResume(logText: string): boolean {
  return agyOwnLogRecords(logText).some((r) => /not found, ignoring --conversation flag/.test(r.message));
}

/**
 * D43/D70: a quota wall read from a session's OWN run log, never from pane text.
 * Counted only on agy's own records (any level — the level of a wall was never
 * provoked live) carrying the structured `RESOURCE_EXHAUSTED` status or a recorded
 * wall text (D9). Returns the matching record's message, or null.
 */
const LOG_WALL_RE = /\bRESOURCE_EXHAUSTED\b|You have exhausted your quota on this model\.|Usage limit reached|\bmodel \S+ is out of quota until \S+/;

export function agyLogQuotaWallLine(logText: string): string | null {
  let hit: string | null = null;
  for (const r of agyOwnLogRecords(logText)) if (LOG_WALL_RE.test(r.message)) hit = r.message;
  return hit;
}

/**
 * D91: the LAST wall record with its writing pid, or null. The caller compares the pid with
 * the run's own pid (`agyLogRunPid`): a record another process wrote, or tool output that
 * forged a full prefix with a different pid, does not corroborate a published wall.
 */
export function agyLogQuotaWallRecord(logText: string): { message: string; pid: number } | null {
  let hit: { message: string; pid: number } | null = null;
  for (const r of agyOwnLogRecords(logText)) if (LOG_WALL_RE.test(r.message)) hit = { message: r.message, pid: r.pid };
  return hit;
}

/** When a log record was written: its prefix carries local time without a year. Null when unreadable. */
function agyRecordAtMs(line: string, nowMs: number): number | null {
  const m = /^[IWEF](\d{2})(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(line);
  if (!m) return null;
  const at = (year: number): number => new Date(year, Number(m[1]) - 1, Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])).getTime();
  const year = new Date(nowMs).getFullYear();
  return at(year) > nowMs + 86_400_000 ? at(year - 1) : at(year);
}

/** A turn that really ran or was given. An idle session writes only its periodic polls. */
const LOG_TURN_RE = /^(?:Forwarding user message to conversation\b|URL: \S+:streamGenerateContent\b)/;

/** Did a turn really run in this part of a log? A refused one writes no request. */
export function agyLogRanTurn(logText: string): boolean {
  return agyOwnLogRecords(logText).some((r) => /^URL: \S+:streamGenerateContent\b/.test(r.message));
}

/**
 * What the last quota wall in a session's own run log says: the record itself (its identity),
 * when it was written, and whether the session has stood still since (no turn after it).
 * Null when the log shows no wall.
 */
export function agyLogLastWall(logText: string, nowMs: number): { record: string; atMs: number | null; stoodStill: boolean } | null {
  let last: { record: string; atMs: number | null; stoodStill: boolean } | null = null;
  for (const line of (logText ?? '').split(/\r?\n/)) {
    const m = AGY_LOG_RECORD_RE.exec(line);
    if (!m) continue;
    const message = line.slice(m[0].length);
    if (AGY_CONTENT_RECORD_RE.test(message)) continue;
    if (LOG_WALL_RE.test(message)) last = { record: line, atMs: agyRecordAtMs(line, nowMs), stoodStill: true };
    else if (last && LOG_TURN_RE.test(message)) last.stoodStill = false;
  }
  return last;
}

/** D91: the run's pid = the pid of the log's FIRST own record (agy writes it at start), or null. */
export function agyLogRunPid(logHead: string): number | null {
  for (const r of agyOwnLogRecords(logHead)) if (Number.isInteger(r.pid) && r.pid > 0) return r.pid;
  return null;
}

/** The conversation id from agy's exit hint in a pane capture, or null. */
export function parseAgyExitHint(paneText: string): string | null {
  const m = AGY_EXIT_RESUME_HINT_RE.exec(paneText);
  return m ? m[1] : null;
}

/** Upper bound on how much of a run log is read (the id lines are early). */
const MAX_LOG_READ_BYTES = 4 * 1024 * 1024;

/**
 * Capture a session's conversation id: the per-session log, then the pane's
 * exit hint. Never guesses from the conversations directory (see header).
 */
export function captureAgyConversationId(input: {
  logFile?: string;
  paneText?: string;
  readFile?: (p: string) => string;
}): { conversationId: string | null; source: 'log' | 'exit-hint' | 'none' } {
  if (input.logFile) {
    let text = '';
    try {
      if (input.readFile) {
        text = input.readFile(input.logFile);
      } else {
        const fd = fs.openSync(input.logFile, 'r');
        try {
          const buf = Buffer.alloc(Math.min(MAX_LOG_READ_BYTES, fs.fstatSync(fd).size));
          fs.readSync(fd, buf, 0, buf.length, 0);
          text = buf.toString('utf8');
        } finally {
          fs.closeSync(fd);
        }
      }
    } catch {
      // @silent-fallback-ok — no log yet (no message sent) is a normal state; the exit hint is tried next.
      text = '';
    }
    const fromLog = parseAgyConversationIdFromLog(text);
    if (fromLog) return { conversationId: fromLog, source: 'log' };
  }
  if (input.paneText) {
    const fromPane = parseAgyExitHint(input.paneText);
    if (fromPane) return { conversationId: fromPane, source: 'exit-hint' };
  }
  return { conversationId: null, source: 'none' };
}

// ─── SessionId primitive ─────────────────────────────────────────────────────

const handleToConversation = new Map<SessionHandle, string>();
const conversationToHandle = new Map<string, SessionHandle>();

class AntigravityCliSessionId implements SessionId {
  readonly capability = CapabilityFlag.SessionId;

  async providerIdFor(session: SessionHandle, _options?: CancellationOptions): Promise<string | null> {
    return handleToConversation.get(session) ?? null;
  }

  async handleFor(providerSessionId: string, _options?: CancellationOptions): Promise<SessionHandle | null> {
    return conversationToHandle.get(providerSessionId) ?? null;
  }
}

/** Bind an agy conversation id to a SessionHandle (ignores a malformed id). */
export function bindAgyConversationId(handle: SessionHandle, conversationId: string): void {
  if (!isAgyConversationId(conversationId)) return;
  const prior = handleToConversation.get(handle);
  if (prior && prior !== conversationId) conversationToHandle.delete(prior);
  handleToConversation.set(handle, conversationId);
  conversationToHandle.set(conversationId, handle);
}

/** A handle for a known conversation without a live process. */
export function syntheticHandleForAgyConversation(conversationId: string): SessionHandle {
  return sessionHandle(`${ANTIGRAVITY_CLI_ID}/conversation-${conversationId}`);
}

/** A process-pid handle for a live agy process (used by HardKill). */
export function pidHandle(pid: number): SessionHandle {
  return sessionHandle(`${ANTIGRAVITY_CLI_ID}/pid-${pid}`);
}

export function createSessionId(): SessionId {
  return new AntigravityCliSessionId();
}

/** Test-only: clear the in-memory binding maps. */
export function _resetAgySessionIdMaps(): void {
  handleToConversation.clear();
  conversationToHandle.clear();
}
