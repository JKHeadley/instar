/**
 * What happens when EVERY Antigravity account is refused and the agent has no
 * explicitly enabled, usable fallback framework (round-6 decision D8, session side):
 *
 *   - an interactive conversation goes to the EXISTING capacity-wait path: the
 *     spawn throws `AgyCapacityWaitError`, a `SessionCapacityRefusedError`
 *     (code `session-capacity-refused`), which every caller already treats as
 *     "wait and retry when room opens" — never as a failure shown to the owner.
 *     The person gets ONE plain notice naming the earliest reset time
 *     (`agyCapacityWaitNotice`), deduped per conversation and wall episode;
 *   - a scheduled job throws `AgyJobWalledError` (code
 *     `antigravity-accounts-walled`, NOT a capacity refusal): the scheduler books
 *     the run as missed and its own `catchUpPolicy` decides what happens when the
 *     wall lifts — no failure alert, no retry loop against the wall.
 *
 * The messages carry the `antigravity-accounts-walled` prefix so logs and the
 * spawn-refusal classifier read them by name.
 */

import fs from 'node:fs';
import path from 'node:path';
import { atomicWriteFileSync } from './hostSemaphoreCore.js';
import { SessionCapacityRefusedError } from './sessionCapacityRefusedError.js';
import { isEngineGuardHooksRefusedError } from './engineGuardHooks.js';
import { AGY_WORK_HOME_NOT_SIGNED_IN } from '../providers/adapters/antigravity-cli/config.js';
import type { AgyConversationTarget } from './AgyTopicSessions.js';

/** Interactive: all Antigravity accounts refused, no fallback — hold in the capacity wait. */
export class AgyCapacityWaitError extends SessionCapacityRefusedError {
  readonly agyAccountsWalled = true as const;

  constructor(
    readonly reasons: string,
    /** Earliest wall lift (ms since epoch), or null when unknown. */
    readonly retryAtMs: number | null,
    /** The one plain notice for the person (agyCapacityWaitNotice). */
    readonly notice: string,
  ) {
    super(0, 0);
    this.name = 'AgyCapacityWaitError';
    this.message =
      `antigravity-accounts-walled: no Antigravity account can take this conversation (${reasons}) ` +
      'and no other engine is enabled to take it instead; it waits until an account resets.';
  }
}

/** Job: all Antigravity accounts refused, no fallback — the scheduler applies the job's catchUpPolicy. */
/**
 * B3: the Antigravity placement/spawn gates are not wired yet (the server's boot window, or a
 * wiring throw). An agy spawn then never launches ungated: a job is deferred, a conversation
 * waits (held, replayed when the wiring lands).
 */
export const AGY_GATES_NOT_READY = 'antigravity-gates-not-ready';

export class AgyJobWalledError extends Error {
  readonly code = 'antigravity-accounts-walled' as const;

  constructor(readonly reasons: string, readonly retryAtMs: number | null) {
    super(
      `antigravity-accounts-walled: no Antigravity account can take this job (${reasons}) ` +
        'and no other engine is enabled to take it instead; the job is booked as missed and its catch-up policy applies when an account resets.',
    );
    this.name = 'AgyJobWalledError';
  }
}

/**
 * Why an Antigravity job was refused BEFORE any process started, or null for every other error.
 * Only these are safe to answer with a start on another engine: nothing has run yet.
 */
export function agyRefusalBeforeStart(err: unknown): string | null {
  if (!(err instanceof Error)) return null;
  const code = (err as Error & { code?: string }).code;
  if (err instanceof AgyJobWalledError) return `${err.code}: ${err.reasons}`.slice(0, 200);
  if (code === AGY_WORK_HOME_NOT_SIGNED_IN) return code;
  if (isEngineGuardHooksRefusedError(err)) return 'antigravity-guard-hook-refused';
  if (err.message.startsWith('No binary path available')) return 'antigravity-binary-missing';
  return null;
}

/** "3:40 PM", or "Tue 3:40 PM" when the reset is not today (machine local time). */
export function formatAgyResetTime(resetMs: number, nowMs: number, timeZone?: string): string {
  const opts: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', ...(timeZone ? { timeZone } : {}) };
  const dayKey = (ms: number) => new Date(ms).toLocaleDateString('en-US', timeZone ? { timeZone } : {});
  const time = new Date(resetMs).toLocaleTimeString('en-US', opts);
  if (dayKey(resetMs) === dayKey(nowMs)) return time;
  const day = new Date(resetMs).toLocaleDateString('en-US', { weekday: 'short', ...(timeZone ? { timeZone } : {}) });
  return `${day} ${time}`;
}

/** The one plain notice: what happened, what it means, that nothing is needed from them. */
export function agyCapacityWaitNotice(retryAtMs: number | null, nowMs: number, timeZone?: string, opts: { offerOtherEngine?: boolean; offerLine?: string | null } = {}): string {
  const when = retryAtMs !== null && Number.isFinite(retryAtMs) && retryAtMs > nowMs
    ? `when the first one resets, at about ${formatAgyResetTime(retryAtMs, nowMs, timeZone)}`
    : 'as soon as the first one resets';
  const base = `All of your Antigravity accounts have reached their usage limit, so I can't answer here right now. Your message is kept, and I'll pick this conversation up ${when}. You don't need to do anything.`;
  // D83: an Antigravity-only agent gets ONE plain line offering another engine (no list).
  // D111: the caller's one-tap offer line replaces the default (null = no offer line).
  if (opts.offerLine !== undefined) return opts.offerLine ? `${base}\n\n${opts.offerLine}` : base;
  return opts.offerOtherEngine ? `${base}\n\n${AGY_OTHER_ENGINE_OFFER}` : base;
}

/** D83: the one-line offer to set up another engine (no engine list, no steps). */
export const AGY_OTHER_ENGINE_OFFER =
  "If you'd like, I can set up a second AI engine so conversations keep going when this happens. Just say so.";

/** D90: the one notice when a session is answered on the other model family because its usual one is at its limit. */
export function agyGroupSwitchNotice(label: string): string {
  return `Your usual Antigravity model has reached its usage limit on every account, so I'm answering with ${label} until it resets. You don't need to do anything.`;
}

/** The one plain notice when an earlier conversation could not be reopened (D13). */
export const AGY_RESUME_LOST_NOTICE =
  "I couldn't reopen our earlier conversation in this topic, so I'm continuing from the recent messages here. You don't need to do anything.";

/** Key for the withdrawn-model notice: once per pin + model id (D15/D48, round 7). */
export function agyWithdrawnNoticeKey(pinKey: string, model: string): string {
  return `agy-model-withdrawn:${pinKey}:${model}`;
}

/**
 * Persistent once-only gate (survives restarts): true the FIRST time `key` is seen
 * in `file`, false ever after. Keys only, bounded to the newest 500. An unwritable
 * file still answers true once per process (the notice may repeat after a restart).
 */
export function agyNoticeOnce(file: string, key: string): boolean {
  let keys: string[] = [];
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(parsed)) keys = parsed.filter((k): k is string => typeof k === 'string');
  } catch {
    // @silent-fallback-ok — no file yet means nothing was sent before.
  }
  if (keys.includes(key)) return false;
  keys.push(key);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    atomicWriteFileSync(file, JSON.stringify(keys.slice(-500)), { operation: 'agy-notices-once' });
  } catch {
    // @silent-fallback-ok — see the doc comment: at worst one repeat after a restart.
  }
  return true;
}

// ── D92: conversations held through a wall, replayed when it lifts ────────────

/** Held messages live long enough to cover a weekly wall (D92). */
export const AGY_HELD_MESSAGE_TTL_MS = 7 * 24 * 3_600_000;
/** P23: the gap between two replays on one lease holder after a wall lifts. */
export const AGY_REPLAY_STAGGER_MS = 3_000;

/** Self-action brake: the first gap between two replays of ONE held conversation; doubles per attempt. */
export const AGY_REPLAY_RETRY_BASE_MS = 60_000;
/** ...up to this gap (a conversation whose replays keep re-walling or ending unanswered). */
export const AGY_REPLAY_RETRY_MAX_MS = 30 * 60_000;

/**
 * Pure (self-action brake): may this held conversation be replayed now? The first replay
 * always may; after `replayAttempts` tries the next waits 1, 2, 4 … 30 minutes from the last
 * try. Without it, a row whose reset time passed (a stale reading, or a replay session that
 * ended without an answer) would be replayed every monitor minute until its 7-day TTL.
 *
 * A GENUINE lift skips the wait: `freshRoomAtMs` is the measuredAt of the newest fresh
 * Antigravity reading that shows room for the conversation's model group; one later than the
 * last try replays at once (an owner's held message never waits out the backoff after a real
 * lift). The skip is used at most once per AGY_FRESH_ROOM_SKIP_MIN_GAP_MS per conversation
 * (`lastFreshSkipAtMs`), however many accounts report room — so it adds at most one replay
 * per reader check.
 */
export function agyHeldReplayDue(row: { replayAttempts?: number; lastReplayAttemptAtMs?: number; lastFreshSkipAtMs?: number }, nowMs: number, freshRoomAtMs: number | null = null): boolean {
  return agyHeldReplayDecision(row, nowMs, freshRoomAtMs) !== 'wait';
}

/** The skip of the backoff on a fresh room reading: at most once per reader check (10 min). */
export const AGY_FRESH_ROOM_SKIP_MIN_GAP_MS = 10 * 60_000;

/** As agyHeldReplayDue, saying WHY a replay may run ('fresh-room' = the backoff was skipped). */
export function agyHeldReplayDecision(row: { replayAttempts?: number; lastReplayAttemptAtMs?: number; lastFreshSkipAtMs?: number }, nowMs: number, freshRoomAtMs: number | null = null): 'first' | 'backoff-passed' | 'fresh-room' | 'wait' {
  const n = row.replayAttempts ?? 0;
  if (n <= 0 || typeof row.lastReplayAttemptAtMs !== 'number') return 'first';
  if (nowMs - row.lastReplayAttemptAtMs >= Math.min(AGY_REPLAY_RETRY_MAX_MS, AGY_REPLAY_RETRY_BASE_MS * 2 ** (n - 1))) return 'backoff-passed';
  const skipAllowed = typeof row.lastFreshSkipAtMs !== 'number' || nowMs - row.lastFreshSkipAtMs >= AGY_FRESH_ROOM_SKIP_MIN_GAP_MS;
  if (freshRoomAtMs !== null && freshRoomAtMs > row.lastReplayAttemptAtMs && skipAllowed) return 'fresh-room';
  return 'wait';
}

/**
 * The minute tick's due rule (blocker 3): a row is waiting for a replay when its reset time
 * passed OR a wall lift was seen after its last try — and the backoff then decides WHEN. The
 * backoff delays a replay; it never drops one.
 */
export function agyHeldReplayPending(
  row: { retryAtMs: number | null; lastLiftAtMs?: number; lastReplayAttemptAtMs?: number; lastLiftSeq?: number; lastAttemptSeq?: number },
  nowMs: number,
  opts: { replaySessionDead?: boolean } = {},
): boolean {
  if (row.retryAtMs !== null && nowMs >= row.retryAtMs) return true;
  // Round 7: a replay that started and whose session ended WITHOUT an answer (crash, reaper,
  // kill) is still owed a replay; the backoff decides when.
  if (opts.replaySessionDead) return true;
  // Ordered by the row's own sequence (a lift in the same millisecond AFTER a try still counts);
  // rows written before the sequence fall back to the times.
  if (typeof row.lastLiftSeq === 'number') return row.lastLiftSeq > (row.lastAttemptSeq ?? 0);
  return typeof row.lastLiftAtMs === 'number' && row.lastLiftAtMs > (row.lastReplayAttemptAtMs ?? -Infinity);
}

export interface AgyHeldConversation {
  /** Conversation key (agyTopicKey) — one held entry per conversation. */
  key: string;
  target: AgyConversationTarget;
  /** The session name the spawn asked for ('' = none: the replay gets a fresh name). */
  name: string;
  /** Kept inbound messages, oldest first (de-duplicated by exact text). */
  messages: string[];
  heldAtMs: number;
  /** When the wall is expected to lift (null = unknown). */
  retryAtMs: number | null;
  /** The held spawn was a server-confirmed owner inbound (D47 lane) — kept on replay. */
  ownerInbound?: boolean;
  /** The conversation's model pin at hold time (kept on replay). */
  defaultModel?: string;
  /** The lifeline topic (D106: replayed first, with owner conversations). */
  lifeline?: boolean;
  /** D106: the session a replay started (the entry stays until the conversation is answered). */
  replaySession?: string;
  replayedAtMs?: number;
  /** Self-action brake: replay tries so far and the last one (agyHeldReplayDue). */
  replayAttempts?: number;
  lastReplayAttemptAtMs?: number;
  /** The last time the backoff was skipped on a fresh room reading (at most every 10 min). */
  lastFreshSkipAtMs?: number;
  /** The last wall lift seen while this conversation was held (blocker 3: never dropped). */
  lastLiftAtMs?: number;
  /** The row's own event order (lift vs try), so two events in one millisecond still order. */
  seq?: number;
  lastLiftSeq?: number;
  lastAttemptSeq?: number;
  /** Wave 3: the spawn's memory place (an app conversation's `app:<key>`), kept for the replay. */
  memoryPlaceKey?: string;
  /** Wave 3: the bind-token conversation ids (an app conversation's alias), kept for the replay. */
  bootstrapConversationIds?: number[];
}

/**
 * A durable (0600 JSON) list of conversations whose inbound messages arrived while every
 * Antigravity account was walled. Survives restarts; entries older than 7 days drop.
 */
export class AgyHeldMessageStore {
  constructor(private readonly file: string) {}

  list(nowMs: number = Date.now()): AgyHeldConversation[] {
    let rows: AgyHeldConversation[] = [];
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (Array.isArray(parsed)) rows = parsed.filter((r): r is AgyHeldConversation =>
        !!r && typeof r === 'object' && typeof (r as AgyHeldConversation).key === 'string' && Array.isArray((r as AgyHeldConversation).messages));
    } catch {
      // @silent-fallback-ok — nothing held yet.
    }
    return rows.filter((r) => nowMs - r.heldAtMs <= AGY_HELD_MESSAGE_TTL_MS);
  }

  hold(entry: Omit<AgyHeldConversation, 'messages' | 'heldAtMs' | 'replaySession' | 'replayedAtMs'> & { message: string }, nowMs: number = Date.now()): void {
    const rows = this.list(nowMs);
    const cur = rows.find((r) => r.key === entry.key);
    if (cur) {
      if (entry.message && !cur.messages.includes(entry.message)) cur.messages.push(entry.message);
      cur.retryAtMs = entry.retryAtMs;
      // heldAtMs stays the FIRST hold (D106 orders by the oldest kept message).
    } else {
      rows.push({ key: entry.key, target: entry.target, name: entry.name, messages: entry.message ? [entry.message] : [], heldAtMs: nowMs, retryAtMs: entry.retryAtMs, ...(entry.ownerInbound ? { ownerInbound: true } : {}), ...(entry.defaultModel ? { defaultModel: entry.defaultModel } : {}), ...(entry.lifeline ? { lifeline: true } : {}), ...(entry.memoryPlaceKey ? { memoryPlaceKey: entry.memoryPlaceKey } : {}), ...(entry.bootstrapConversationIds?.length ? { bootstrapConversationIds: entry.bootstrapConversationIds } : {}) });
    }
    this.write(rows);
  }

  /** D106: record that a replay session took this conversation's messages (they stay held). */
  markReplaying(key: string, session: string, nowMs: number = Date.now()): void {
    const rows = this.list(nowMs);
    const cur = rows.find((r) => r.key === key);
    if (!cur) return;
    cur.replaySession = session;
    cur.replayedAtMs = nowMs;
    this.write(rows);
  }

  /**
   * Self-action brake: record a replay try BEFORE the spawn (a re-hold by that spawn keeps it).
   * Returns false when the row is gone; THROWS when the write fails. The caller spawns only
   * after a true return (persist-then-emit: an unrecorded try is never made).
   */
  noteReplayAttempt(key: string, nowMs: number = Date.now(), opts: { freshSkip?: boolean } = {}): boolean {
    const rows = this.list(nowMs);
    const cur = rows.find((r) => r.key === key);
    if (!cur) return false;
    cur.replayAttempts = (cur.replayAttempts ?? 0) + 1;
    cur.lastReplayAttemptAtMs = nowMs;
    cur.seq = (cur.seq ?? 0) + 1;
    cur.lastAttemptSeq = cur.seq;
    if (opts.freshSkip) cur.lastFreshSkipAtMs = nowMs;
    this.write(rows);
    return true;
  }

  /** Blocker 3: record a wall lift on every held row, so a lift inside a backoff is replayed later, not lost. */
  noteLift(nowMs: number = Date.now()): void {
    const rows = this.list(nowMs);
    if (rows.length === 0) return;
    for (const r of rows) { r.lastLiftAtMs = nowMs; r.seq = (r.seq ?? 0) + 1; r.lastLiftSeq = r.seq; }
    this.write(rows);
  }

  /** D106: the conversation was answered — its held messages are deleted now (and only now). */
  answered(key: string, nowMs: number = Date.now()): boolean {
    return this.take(key, nowMs) !== null;
  }

  /**
   * D106 replay order: lifeline and owner conversations first, then the rest; oldest first
   * within each.
   */
  replayOrder(nowMs: number = Date.now()): AgyHeldConversation[] {
    const first = (r: AgyHeldConversation) => (r.lifeline || r.ownerInbound ? 0 : 1);
    return this.list(nowMs).sort((a, b) => first(a) - first(b) || a.heldAtMs - b.heldAtMs);
  }

  /** Remove and return one conversation's held entry. */
  take(key: string, nowMs: number = Date.now()): AgyHeldConversation | null {
    const rows = this.list(nowMs);
    const i = rows.findIndex((r) => r.key === key);
    if (i < 0) return null;
    const [row] = rows.splice(i, 1);
    this.write(rows);
    return row ?? null;
  }

  private write(rows: AgyHeldConversation[]): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
    atomicWriteFileSync(this.file, JSON.stringify(rows), { operation: 'agy-held-messages' });
    try { fs.chmodSync(this.file, 0o600); } catch { /* @silent-fallback-ok — permissions best-effort; content has no credentials */ }
  }
}
