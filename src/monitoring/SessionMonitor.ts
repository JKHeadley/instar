import { isQuietReceipt, type OutboundEnvelope } from '../messaging/NotificationSelectivityGate.js';
import { notificationStamper, withNotificationEnvelope } from '../messaging/notificationStampers.js';
const stampNotification = notificationStamper('src/monitoring/SessionMonitor.ts');
/**
 * SessionMonitor — Proactive session health monitoring.
 *
 * Unlike StallTriageNurse (reactive — triggers on unanswered messages) or
 * SessionWatchdog (reactive — triggers on stuck bash commands), the
 * SessionMonitor is PROACTIVE: it periodically checks all active sessions
 * and ensures users experience the responsiveness they'd expect.
 *
 * Responsibilities:
 * 1. Detect idle sessions (no tmux output changes for extended periods)
 * 2. Track session responsiveness (time between user message and agent reply)
 * 3. Send proactive health updates to users (not overbearing)
 * 4. Coordinate with StallTriageNurse for recovery when issues are found
 *
 * Design principle: Responsive and informative but not overbearing.
 * One update per issue per session — not a stream of "still checking" messages.
 */

import { EventEmitter } from 'events';
import fs from 'node:fs';
import path from 'node:path';
import type { SessionRecovery, RecoveryResult } from './SessionRecovery.js';
import { detectContextExhaustion } from './QuotaExhaustionDetector.js';
import { mergeDefaults } from '../core/mergeDefaults.js';
import type { SessionOwnershipRecord } from '../core/SessionOwnership.js';
import { QUIET_ASKS, QUIET_ASK_WAIT_MS, QUIET_FOR_MS, recordStill, saysQuiet, stillScreen, type QuietSessionReads } from './quietSession.js';
import { isSystemOrProxyMessage } from '../messaging/shared/isSystemOrProxyMessage.js';

/** A server-written row does not answer the person; recorded provenance beats text matching. */
function isAgentAnswer(row: { fromUser: boolean; text: string; provenance?: string }): boolean {
  if (row.fromUser || row.provenance === 'automation') return false;
  return row.provenance === 'agent' || !isSystemOrProxyMessage(row.text);
}

export function isForeignTopicOwner(
  record: Pick<SessionOwnershipRecord, 'ownerMachineId' | 'status'> | null | undefined,
  selfMachineId: string | null | undefined,
): boolean {
  return !!record && !!selfMachineId && record.status !== 'released' && record.ownerMachineId !== selfMachineId;
}

/** A message older than this gets the failure notice, not another restart after a server boot. */
export const DEAD_RECOVERY_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** The waits before the second, third and fourth fresh restart for one message. After the last one the person is told. */
export const DEAD_RECOVERY_WAITS_MS: readonly number[] = [2, 5, 15].map((minutes) => minutes * 60_000);

/** What was tried for one unanswered message. `ran`: a later poll saw a session, so the start had not failed. */
export interface DeadRecoveryAttempt { userMessageAt: number; starts: number; at: number; ran: boolean }

/**
 * Whether a recent unanswered message gets a fresh restart: the first at once, another one only after a start
 * that failed, each after a longer wait. A session that ran and ended may have begun the work: no second start.
 */
export function deadRecoveryDue(last: DeadRecoveryAttempt | undefined, userMessageAt: number, nowMs: number): 'now' | 'later' | 'over' {
  if (nowMs - userMessageAt >= DEAD_RECOVERY_MAX_AGE_MS) return 'over';
  if (last?.userMessageAt !== userMessageAt) return 'now';
  if (last.ran || last.starts > DEAD_RECOVERY_WAITS_MS.length) return 'over';
  return nowMs - last.at >= DEAD_RECOVERY_WAITS_MS[last.starts - 1] ? 'now' : 'later';
}

export interface SessionMonitorConfig {
  /** Enable the session monitor (default: true) */
  enabled?: boolean;
  /** How often to check sessions, in seconds (default: 60) */
  pollIntervalSec?: number;
  /** Minutes of inactivity before a session is flagged as idle (default: 15) */
  idleThresholdMinutes?: number;
  /** Minimum minutes between user notifications per topic (default: 30) */
  notificationCooldownMinutes?: number;
}

interface SessionSnapshot {
  sessionName: string;
  topicId: number;
  lastOutput: string;
  lastOutputAt: number;
  lastUserMessageAt: number;
  lastAgentMessageAt: number;
  notifiedAt: number | null;
  recordedAt?: number;
  status: 'healthy' | 'idle' | 'unresponsive' | 'dead';
}

export interface SessionMonitorEvents {
  'monitor:idle-detected': { topicId: number; sessionName: string; idleMinutes: number };
  'monitor:unresponsive': { topicId: number; sessionName: string; waitMinutes: number };
  'monitor:recovery-triggered': { topicId: number; sessionName: string; reason: string };
  'monitor:mechanical-recovery': { topicId: number; sessionName: string; result: RecoveryResult };
  'monitor:user-notified': { topicId: number; message: string };
  'monitor:recovery-deferred': { topicId: number; sessionName: string };
  'monitor:quiet-restart': { topicId: number; sessionName: string; restarted: boolean };
  'monitor:liveness-indeterminate': { topicId: number; sessionName: string; polls: number };
}

/** Consecutive polls without a definite liveness answer before it is reported (once per run). */
const INDETERMINATE_STREAK_REPORT = 5;

export interface SessionMonitorDeps {
  /** Get all active topic-to-session mappings */
  getActiveTopicSessions: () => Map<number, string>;
  /** Capture tmux output for a session */
  captureSessionOutput: (sessionName: string, lines: number) => string | null;
  /** Check if a session is alive */
  isSessionAlive: (sessionName: string) => boolean;
  /**
   * The same two reads without blocking the event loop, for the per-poll check
   * of every session. When both are given the poll uses them; the synchronous
   * pair stays in use for the rare re-checks inside a recovery decision.
   * `'indeterminate'` (tmux too slow to answer, or a pane that ended
   * ambiguously) is read as alive: a slow tmux is not a dead session.
   */
  isSessionAliveAsync?: (sessionName: string) => Promise<boolean | 'indeterminate'>;
  captureSessionOutputAsync?: (sessionName: string, lines: number) => Promise<string | null>;
  /** A replacement is being launched for this conversation. */
  isSessionStarting?: (topicId: number) => boolean;
  /** Get recent messages for a topic */
  getTopicHistory: (topicId: number, limit: number) => Array<{ text: string; fromUser: boolean; timestamp: string; messageId?: string | number; provenance?: string }>;
  /** Durable outbound log check; Slack's inbound ring may omit its bot replies. */
  hasAgentRepliedSince?: (topicId: number, sinceMs: number) => boolean;
  /** The operator stopped this conversation, or everything, at or after this time (ms). What he
   *  stopped stays stopped until a newer message arrives, also after a server restart. */
  operatorStoppedSince?: (topicId: number, sinceMs: number) => boolean;
  /** Send a message to a topic */
  sendToTopic: (topicId: number, text: string) => Promise<any>;
  /** Trigger triage recovery for a session */
  triggerTriage?: (topicId: number, sessionName: string, reason: string) => Promise<{ resolved: boolean }>;
  /** Optional mechanical recovery layer — runs before LLM triage */
  sessionRecovery?: SessionRecovery;
  /** Optional path to the persisted context-exhaustion notify ledger. When set,
   *  the once-per-death-EPISODE dedup map survives server restarts — without it
   *  every boot (update-train churn) forgot which dead sessions were already
   *  announced and re-posted "conversation too long" once per restart (the
   *  bounded residual confirmed twice on 2026-06-06: topics 16566 + 19437). */
  statePath?: string;
  /** Optional: true when another machine in the session pool owns this topic.
   *  A non-owner machine can keep a stale local topic→session mapping after a
   *  topic moves; its local session is "dead" only because the conversation now
   *  runs elsewhere. Such a topic is skipped entirely — no recovery, no triage,
   *  and no "session has stopped, send a new message" notice (2026-10-25: the
   *  Studio told the operator to resend a message the Mama PC was already
   *  answering). A throw is treated as not-owned-elsewhere (today's behavior). */
  isTopicOwnedByPeer?: (topicId: number) => boolean;
  /** Optional path to the persisted "session has stopped" notice ledger. When
   *  set, the dead-session notice is once per death across server restarts:
   *  a topic already told about a death is not told again until a newer user
   *  message arrives. Without it, every boot forgot
   *  the in-memory guards and re-posted the same death (2026-11-02: a Slack
   *  agent re-posted the notice in one channel a dozen times in a morning). */
  deadNoticeStatePath?: string;
  /** Optional: reads and the ordinary restart for a session that took a message and went quiet. With
   *  `quietStatePath`, the file that keeps "restarted for this message" across server restarts. */
  quietSession?: QuietSessionReads;
  quietStatePath?: string;
}

interface DeadNoticeEntry {
  /** The session whose death was announced. */
  sessionName: string;
  /** Timestamp (ms) of the newest user message the notice answered. */
  userMessageAt: number;
  /** When the notice was sent (ms) — used only for age pruning. */
  at: number;
}

const DEFAULT_CONFIG: Required<SessionMonitorConfig> = {
  enabled: true,
  pollIntervalSec: 60,
  idleThresholdMinutes: 15,
  notificationCooldownMinutes: 30,
};

export class SessionMonitor extends EventEmitter {
  private noticeEnvelope(topicId: number, servesInbound: boolean, category: 'message-loss-notice' | 'presence-standby' = 'message-loss-notice'): OutboundEnvelope {
    const inbound = servesInbound ? this.deps.getTopicHistory(topicId, 50).filter(row => row.fromUser).at(-1) : undefined;
    return inbound?.messageId !== undefined ? { origin: 'automated', category, sourceContext: 'session-monitor', inboundMessageId: String(inbound.messageId) } : stampNotification();
  }

  private config: Required<SessionMonitorConfig>;
  private deps: SessionMonitorDeps;
  private snapshots = new Map<number, SessionSnapshot>();
  private interval: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private pollStartedAt = 0;
  private skippedPolls = 0;
  /** Consecutive polls in which tmux gave no definite liveness answer, per topic. */
  private readonly indeterminateStreaks = new Map<number, { sessionName: string; polls: number }>();
  /** Topic-level cooldown for context exhaustion — survives snapshot cleanup */
  private contextExhaustionCooldowns = new Map<number, number>();
  /** Topic-level notification cooldown — survives snapshot cleanup.
   *  When snapshots are deleted (session dies between polls) and recreated,
   *  snap.notifiedAt resets to null. Without this, the dead-session notification
   *  fires every poll (60s) creating spam. */
  private notificationCooldowns = new Map<number, number>();
  /** topicId -> {sessionName, at} already notified for context exhaustion.
   *  Makes the user notification once-per-failure-EPISODE (per session
   *  instance), not once-per-cooldown-window — the prior behavior re-posted
   *  the same death every cycle while the condition persisted (the 2026-06-06
   *  flood). A successful recovery clears the flag so a future genuine death
   *  notifies. Persisted via deps.statePath so a server restart does not
   *  forget the episode and re-announce the same death once per boot. */
  private ctxNotifiedSessions = new Map<number, { sessionName: string; at: number }>();
  private ctxPersistWarned = false;
  /** Entries older than this are pruned at load — a week-old dead-session
   *  episode is over by any reasonable measure, and pruning bounds the file. */
  private static readonly CTX_NOTIFIED_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
  /** topicId -> the last "session has stopped" notice. Persisted via
   *  deps.deadNoticeStatePath so one death is announced once, not once per boot. */
  private deadNotified = new Map<number, DeadNoticeEntry>();
  private deadPersistWarned = false;
  private deadRecoveryAttempts = new Map<number, DeadRecoveryAttempt>();
  /** One question to the model in one pass: a slow or absent model must not hold up the look at the other conversations. */
  private quietAskedThisPass = false;
  private quietAsked = new Map<number, { userMessageAt: number; asks: number; at: number }>();

  constructor(deps: SessionMonitorDeps, config?: Partial<SessionMonitorConfig>) {
    super();
    this.deps = deps;
    this.config = mergeDefaults(DEFAULT_CONFIG, config);
    this.loadCtxNotified();
    this.loadDeadNotified();
  }

  /** Load the persisted dead-notice ledger (tolerant: missing/corrupt → empty). */
  private loadDeadNotified(): void {
    const file = this.deps.deadNoticeStatePath;
    if (!file) return;
    try {
      if (!fs.existsSync(file)) return;
      const raw = JSON.parse(fs.readFileSync(file, 'utf-8')) as Record<string, Partial<DeadNoticeEntry>>;
      const cutoff = Date.now() - SessionMonitor.CTX_NOTIFIED_MAX_AGE_MS;
      for (const [topic, entry] of Object.entries(raw)) {
        const topicId = Number(topic);
        if (!Number.isFinite(topicId) || !entry || typeof entry.sessionName !== 'string') continue;
        if (typeof entry.at !== 'number' || entry.at < cutoff) continue; // pruned
        if (typeof entry.userMessageAt !== 'number') continue;
        this.deadNotified.set(topicId, { sessionName: entry.sessionName, userMessageAt: entry.userMessageAt, at: entry.at });
      }
    } catch (err) {
      // A corrupt ledger must never break monitoring — start empty (worst case:
      // one repeat notice per dead session, the pre-ledger behavior).
      console.warn('[SessionMonitor] Could not load dead-notice ledger — starting empty:', err);
    }
  }

  /** Persist the dead-notice ledger (atomic tmp+rename; failure-tolerant). */
  private persistDeadNotified(): void {
    const file = this.deps.deadNoticeStatePath;
    if (!file) return;
    try {
      const obj: Record<string, DeadNoticeEntry> = {};
      for (const [topicId, entry] of this.deadNotified) obj[String(topicId)] = entry;
      const tmp = `${file}.tmp`;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
      fs.renameSync(tmp, file);
    } catch (err) {
      // @silent-fallback-ok — not silent: warns once. A failed save degrades
      // to the pre-ledger in-memory guard (the old behaviour), never to extra
      // notices within this process.
      if (!this.deadPersistWarned) {
        this.deadPersistWarned = true;
        console.warn('[SessionMonitor] Could not persist dead-notice ledger (will not warn again):', err);
      }
    }
  }

  /** True when the topic was already told about a death and no user message
   *  has arrived since the one that notice answered — re-announcing would be
   *  a repeat, not news. Keyed on the user message, not the session name:
   *  Telegram reuses a topic's session name across respawns, so a later,
   *  genuinely new death in the same topic must still be announced. */
  private deadAlreadyAnnounced(topicId: number, lastUserMessageAt: number): boolean {
    const prior = this.deadNotified.get(topicId);
    if (!prior) return false;
    return lastUserMessageAt <= prior.userMessageAt;
  }

  /** Load the persisted notify ledger (tolerant: missing/corrupt → empty). */
  private loadCtxNotified(): void {
    if (!this.deps.statePath) return;
    try {
      if (!fs.existsSync(this.deps.statePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.deps.statePath, 'utf-8')) as
        Record<string, { sessionName: string; at: number }>;
      const cutoff = Date.now() - SessionMonitor.CTX_NOTIFIED_MAX_AGE_MS;
      for (const [topic, entry] of Object.entries(raw)) {
        const topicId = Number(topic);
        if (!Number.isFinite(topicId) || !entry || typeof entry.sessionName !== 'string') continue;
        if (typeof entry.at !== 'number' || entry.at < cutoff) continue; // pruned
        this.ctxNotifiedSessions.set(topicId, { sessionName: entry.sessionName, at: entry.at });
      }
    } catch (err) {
      // A corrupt ledger must never break monitoring — start empty (worst
      // case: one repeat notice per dead session, the pre-persistence status quo).
      console.warn('[SessionMonitor] Could not load ctx-notified ledger — starting empty:', err);
    }
  }

  /** Persist the notify ledger (atomic tmp+rename; failure-tolerant). */
  private persistCtxNotified(): void {
    if (!this.deps.statePath) return;
    try {
      const obj: Record<string, { sessionName: string; at: number }> = {};
      for (const [topicId, entry] of this.ctxNotifiedSessions) obj[String(topicId)] = entry;
      const tmp = `${this.deps.statePath}.tmp`;
      fs.mkdirSync(path.dirname(this.deps.statePath), { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
      fs.renameSync(tmp, this.deps.statePath);
    } catch (err) {
      // Persistence is best-effort: losing it degrades to the pre-persistence
      // behavior (one repeat notice per boot), never to broken monitoring.
      if (!this.ctxPersistWarned) {
        this.ctxPersistWarned = true;
        console.warn('[SessionMonitor] Could not persist ctx-notified ledger (will not warn again):', err);
      }
    }
  }

  // ── Typed Events ────────────────────────────────────────
  override emit<K extends keyof SessionMonitorEvents>(event: K, data: SessionMonitorEvents[K]): boolean {
    return super.emit(event, data);
  }
  override on<K extends keyof SessionMonitorEvents>(event: K, listener: (data: SessionMonitorEvents[K]) => void): this {
    return super.on(event, listener);
  }

  // ── Public API ──────────────────────────────────────────
  start(): void {
    if (!this.config.enabled || this.interval) return;
    console.log(`[SessionMonitor] Starting (poll: ${this.config.pollIntervalSec}s, idle: ${this.config.idleThresholdMinutes}m)`);
    this.interval = setInterval(() => this.poll(), this.config.pollIntervalSec * 1000);
    // Initial poll after 10 seconds (let other systems initialize)
    setTimeout(() => this.poll(), 10_000);
  }

  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  getStatus(): {
    enabled: boolean;
    trackedSessions: number;
    sessionHealth: Array<{ topicId: number; sessionName: string; status: string; idleMinutes: number }>;
  } {
    const health = [];
    for (const [topicId, snap] of this.snapshots) {
      health.push({
        topicId,
        sessionName: snap.sessionName,
        status: snap.status,
        idleMinutes: Math.round((Date.now() - snap.lastOutputAt) / 60000),
      });
    }
    return {
      enabled: this.config.enabled,
      trackedSessions: this.snapshots.size,
      sessionHealth: health,
    };
  }

  // ── Core Polling ────────────────────────────────────────
  async poll(): Promise<void> {
    if (!this.config.enabled) return;
    if (this.running) {
      // The reads await, so a poll can outlast its interval when tmux is slow.
      // The skipped tick is said out loud: a monitor that has gone quiet for
      // minutes must not look the same as one with nothing to report.
      this.skippedPolls++;
      console.warn(`[SessionMonitor] previous poll still running after ${Math.round((Date.now() - this.pollStartedAt) / 1000)} s; skipping this tick (${this.skippedPolls} skipped in a row)`);
      return;
    }
    this.running = true;
    this.pollStartedAt = Date.now();
    this.skippedPolls = 0;
    this.quietAskedThisPass = false;

    try {
      const activeTopics = this.deps.getActiveTopicSessions();

      // Clean up snapshots for topics that no longer have sessions
      for (const topicId of this.snapshots.keys()) {
        if (!activeTopics.has(topicId)) {
          this.snapshots.delete(topicId);
        }
      }
      for (const topicId of this.indeterminateStreaks.keys()) {
        if (!activeTopics.has(topicId)) this.indeterminateStreaks.delete(topicId);
      }

      // Check each active session
      for (const [topicId, sessionName] of activeTopics) {
        if (this.ownedByPeer(topicId)) {
          this.snapshots.delete(topicId);
          this.indeterminateStreaks.delete(topicId);
          continue;
        }
        try {
          await this.checkSession(topicId, sessionName);
        } catch (err) {
          console.error(`[SessionMonitor] Error checking topic ${topicId}:`, err);
        }
      }
    } finally {
      this.running = false;
    }
  }

  private ownedByPeer(topicId: number): boolean {
    if (!this.deps.isTopicOwnedByPeer) return false;
    try {
      return this.deps.isTopicOwnedByPeer(topicId) === true;
    } catch {
      // @silent-fallback-ok — ownership unknown (unreadable registry, or a read
      // before the late-bound registry exists) → monitor as today.
      return false;
    }
  }

  private stopIfOwnedByPeer(topicId: number): boolean {
    if (!this.ownedByPeer(topicId)) return false;
    this.snapshots.delete(topicId);
    return true;
  }

  /**
   * A session that took the message and then stopped without a word: the ordinary restart, once for one message.
   * Before the restart it is written down; what cannot be written down is not done, so a server restart starts no series.
   */
  private async restartIfQuiet(topicId: number, sessionName: string, snap: SessionSnapshot, now: number): Promise<boolean> {
    const reads = this.deps.quietSession;
    const file = this.deps.quietStatePath;
    const message = snap.lastUserMessageAt;
    if (!reads || !file || this.quietAskedThisPass || now - message >= DEAD_RECOVERY_MAX_AGE_MS || now - snap.lastOutputAt < QUIET_FOR_MS) return false;
    const last = this.quietAsked.get(topicId);
    const same = last?.userMessageAt === message ? last : undefined;
    const asks = same?.asks ?? 0;
    if (asks >= QUIET_ASKS || (same && now - same.at < QUIET_ASK_WAIT_MS)) return false;
    // Also asked after the model has answered and right before the session is ended.
    const stillWanted = (): boolean => !this.ownedByPeer(topicId) && !this.deps.isSessionStarting?.(topicId)
      && this.deps.getActiveTopicSessions().get(topicId) === sessionName
      && !this.deps.operatorStoppedSince?.(topicId, message) && !this.deps.hasAgentRepliedSince?.(topicId, message);
    try {
      const done = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf-8')) as Record<string, number> : {};
      if (done[topicId] >= message || !stillWanted()) return false;
      const screen = await stillScreen(reads, sessionName, now);
      if (screen === null) return false;
      this.quietAskedThisPass = true;
      this.quietAsked.set(topicId, { userMessageAt: message, asks, at: now });
      const minutes = (at: number) => Math.floor((now - at) / 60_000);
      const verdict = await reads.judge(sessionName, message, screen, [
        `measured: the screen has not changed for ${minutes(snap.lastOutputAt)} minutes`,
        `measured: the session last wrote to its own record ${minutes(reads.recordChangedAt(sessionName) ?? now)} minutes ago; right now it runs no program`,
        'only the last lines of the screen are shown below',
      ]);
      if (verdict && verdict.silenceClass !== 'undetermined') this.quietAsked.set(topicId, { userMessageAt: message, asks: asks + 1, at: now });
      if (!saysQuiet(verdict) || await stillScreen(reads, sessionName, Date.now()) !== screen || !stillWanted()) return false;
      const kept = Object.entries(done).filter(([, at]) => now - at < DEAD_RECOVERY_MAX_AGE_MS);
      const note = (restartedFor: Record<string, number>): void => {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(`${file}.tmp`, JSON.stringify(restartedFor));
        fs.renameSync(`${file}.tmp`, file);
      };
      note({ ...Object.fromEntries(kept), [topicId]: message });
      const restarted = await reads.restart(sessionName, () => stillWanted() && recordStill(reads, sessionName, Date.now()));
      if (!restarted) note(Object.fromEntries(kept)); // refused: the message keeps its restart, the number of answers is the limit
      console.log(`[SessionMonitor] Topic ${topicId} went quiet with a message waiting: ${restarted ? 'restarted once' : 'the restart was refused'}`);
      this.emit('monitor:quiet-restart', { topicId, sessionName, restarted });
      return restarted;
    } catch (err) {
      // @silent-fallback-ok: said in the log; leaving the session alone is the safe side, a wrong restart ends its work.
      console.error(`[SessionMonitor] The quiet check failed for topic ${topicId}; it is not known to have restarted anything:`, err);
      return false;
    }
  }

  private async checkSession(topicId: number, sessionName: string): Promise<void> {
    const now = Date.now();
    // Once a minute, for every session: with the synchronous pair this is three
    // tmux subprocesses per session on the main thread, and on a saturated
    // machine each can take seconds. The asynchronous pair asks the same
    // questions without holding the loop.
    const nonBlocking = !!this.deps.isSessionAliveAsync && !!this.deps.captureSessionOutputAsync;
    const liveness = nonBlocking ? await this.deps.isSessionAliveAsync!(sessionName) : this.deps.isSessionAlive(sessionName);
    // 'indeterminate' (tmux did not answer in time, or a pane that ended with
    // no exit status to judge by) is not a dead session: it is read as alive and
    // looked at again next poll. A run of them is reported once, so a tmux that
    // has stopped answering does not go unnoticed.
    const alive = liveness !== false;
    if (liveness === 'indeterminate') {
      const previous = this.indeterminateStreaks.get(topicId);
      const streak = previous && previous.sessionName === sessionName ? previous.polls + 1 : 1;
      this.indeterminateStreaks.set(topicId, { sessionName, polls: streak });
      if (streak === INDETERMINATE_STREAK_REPORT) {
        console.warn(`[SessionMonitor] the liveness of "${sessionName}" (topic ${topicId}) could not be determined for ${streak} polls in a row; it is being treated as alive`);
        this.emit('monitor:liveness-indeterminate', { topicId, sessionName, polls: streak });
      }
    } else {
      this.indeterminateStreaks.delete(topicId);
    }
    const attempt = this.deadRecoveryAttempts.get(topicId);
    if (attempt && liveness === true && !this.deps.isSessionStarting?.(topicId)) attempt.ran = true;
    // A registry entry can still name the failed resume while its replacement
    // is launching. Do not recover or announce the old name in that window.
    if (!alive && this.deps.isSessionStarting?.(topicId)) return;

    // Get or create snapshot
    let snap = this.snapshots.get(topicId);
    if (!snap) {
      snap = {
        sessionName,
        topicId,
        lastOutput: '',
        lastOutputAt: now,
        lastUserMessageAt: 0,
        lastAgentMessageAt: 0,
        notifiedAt: null,
        status: 'healthy',
      };
      this.snapshots.set(topicId, snap);
    }

    // Update session name if it changed (respawn)
    snap.sessionName = sessionName;

    // Capture current output
    // No screen read when the liveness read came back indeterminate: when the
    // cause is a tmux that did not answer, the read would wait out a second
    // timeout for nothing. (The other cause, a pane that ended with no exit
    // status, is also skipped for that poll; the synchronous path read it.)
    const currentOutput = !alive || liveness === 'indeterminate' ? ''
      : ((nonBlocking ? await this.deps.captureSessionOutputAsync!(sessionName, 30) : this.deps.captureSessionOutput(sessionName, 30)) || '');

    // Check if output changed
    if (currentOutput !== snap.lastOutput && currentOutput.length > 0) {
      snap.lastOutput = currentOutput;
      snap.lastOutputAt = now;
    }

    // Get recent message timestamps
    const history = this.deps.getTopicHistory(topicId, 5);
    for (const msg of history) {
      const ts = new Date(msg.timestamp).getTime();
      if (msg.fromUser && ts > snap.lastUserMessageAt) {
        snap.lastUserMessageAt = ts;
      } else if (isAgentAnswer(msg) && ts > snap.lastAgentMessageAt) {
        snap.lastAgentMessageAt = ts;
      }
    }

    // ── Proactive context exhaustion check ────────────────────
    // Run BEFORE health classification because a context-exhausted session
    // appears "alive" with recent output (the error message itself), so it
    // would be classified as 'healthy' and skip all recovery logic.
    if (alive && this.deps.sessionRecovery) {
      // Topic-level cooldown survives snapshot cleanup (which happens when sessions die between polls)
      const lastCtxAction = this.contextExhaustionCooldowns.get(topicId);
      const ctxCooldownMs = this.config.notificationCooldownMinutes * 60 * 1000;
      const inCtxCooldown = lastCtxAction && (now - lastCtxAction) < ctxCooldownMs;
      const ctxCheck = detectContextExhaustion(currentOutput);

      // Persist the existing detector's positive result even when the monitor's
      // existing presentation cooldown is active. The latch stores no metadata
      // and owns no recovery decision.
      if (ctxCheck.matched) {
        this.deps.sessionRecovery.markContextWedgedSeen?.(topicId);
      }

      if (!inCtxCooldown) {
        if (ctxCheck.matched || this.deps.sessionRecovery.hasContextWedgedSeen?.(topicId)) {
          if (ctxCheck.matched) {
            console.log(`[SessionMonitor] Context exhaustion detected in topic ${topicId} (pattern: ${ctxCheck.pattern})`);
          } else {
            console.log(`[SessionMonitor] Previously seen context exhaustion remains latched for topic ${topicId}`);
          }
          this.contextExhaustionCooldowns.set(topicId, now);
          let recoveryResult: RecoveryResult | null = null;
          try {
            recoveryResult = await this.deps.sessionRecovery.checkAndRecover(topicId, sessionName);
            this.emit('monitor:mechanical-recovery', { topicId, sessionName, result: recoveryResult });
            if (recoveryResult.recovered) {
              console.log(`[SessionMonitor] Context exhaustion recovery succeeded for topic ${topicId}: ${recoveryResult.message}`);
              snap.status = 'healthy';
              snap.notifiedAt = now;
              if (this.ctxNotifiedSessions.delete(topicId)) this.persistCtxNotified(); // episode over — a future genuine death may notify again
              return;
            }
          } catch (err) {
            console.error(`[SessionMonitor] Context exhaustion recovery error for topic ${topicId}:`, err);
          }
          if (this.stopIfOwnedByPeer(topicId)) return;
          // DEFERRED ≠ dead. The work-check found the session alive and actively
          // producing work, so the kill was deferred — the session is FINE.
          // Telling the user it "hit conversation too long and can't continue"
          // here is a FALSE death report on a live session (2026-06-06 flood:
          // 68 detections / 29+ deferrals / 0 real recoveries in one day).
          // Housekeeping → log + event only, NEVER the user.
          if (recoveryResult?.deferred) {
            console.log(`[SessionMonitor] Context-exhaustion recovery deferred for topic ${topicId} (session alive + producing work) — suppressing user notification`);
            this.emit('monitor:recovery-deferred', { topicId, sessionName });
            return;
          }
          // Genuine failure: notify once per session INSTANCE (failure episode),
          // not once per cooldown window — the same dead session must not
          // re-announce its death every cycle.
          if (this.ctxNotifiedSessions.get(topicId)?.sessionName === sessionName) {
            console.log(`[SessionMonitor] Context-exhaustion already notified for topic ${topicId} session "${sessionName}" — suppressing duplicate`);
            return;
          }
          const recent = this.deps.getTopicHistory(topicId, 5);
          const latestUser = Math.max(0, ...recent.filter(m => m.fromUser).map(m => new Date(m.timestamp).getTime()));
          const latestAgent = Math.max(0, ...recent.filter(isAgentAnswer).map(m => new Date(m.timestamp).getTime()));
          const current = this.deps.getActiveTopicSessions().get(topicId);
          if (latestUser === 0 || latestAgent > latestUser ||
              this.deps.hasAgentRepliedSince?.(topicId, latestUser) ||
              this.deps.isSessionStarting?.(topicId) ||
              (current && this.deps.isSessionAlive(current))) return;
          snap.status = 'dead';
          const receipt = await withNotificationEnvelope(this.noticeEnvelope(topicId, snap.lastUserMessageAt > snap.lastAgentMessageAt), async () => (this.deps)!.sendToTopic(topicId,
            `I couldn't restore this conversation after it reached its context limit. Your message is saved.`
          )).catch(() => false);
          if (receipt !== false && !isQuietReceipt(receipt)) {
          this.emit('monitor:user-notified', { topicId, message: 'context_exhausted' });
          this.ctxNotifiedSessions.set(topicId, { sessionName, at: now });
          this.persistCtxNotified();
          snap.notifiedAt = now;
          } else if (isQuietReceipt(receipt)) snap.recordedAt = now;
          this.notificationCooldowns.set(topicId, now);
          return;
        }
      }
    }

    // Determine session health
    const idleMinutes = Math.round((now - snap.lastOutputAt) / 60000);
    const prevStatus = snap.status;

    if (!alive) {
      snap.status = 'dead';
    } else if (snap.lastUserMessageAt > snap.lastAgentMessageAt &&
               now - snap.lastUserMessageAt > 10 * 60 * 1000) {
      // User sent a message > 10 min ago and agent hasn't replied
      snap.status = 'unresponsive';
    } else if (idleMinutes >= this.config.idleThresholdMinutes) {
      snap.status = 'idle';
    } else {
      snap.status = 'healthy';
    }

    // Take action based on health status
    if (snap.status === 'healthy') return;
    if (snap.status === 'unresponsive' && await this.restartIfQuiet(topicId, sessionName, snap, now)) return;
    if (snap.status === prevStatus && snap.notifiedAt) return; // Already handled

    // Check notification cooldown — use BOTH snapshot-level and persistent topic-level cooldown.
    // Snapshots get deleted when sessions die between polls, resetting snap.notifiedAt to null.
    // The persistent cooldown survives snapshot cleanup and prevents notification spam.
    const cooldownMs = this.config.notificationCooldownMinutes * 60 * 1000;
    if (snap.notifiedAt && now - snap.notifiedAt < cooldownMs) {
      return;
    }
    const lastNotification = this.notificationCooldowns.get(topicId);
    if (lastNotification && now - lastNotification < cooldownMs) {
      return;
    }

    // Only act if the user has sent a message that's gone unanswered.
    // A session sitting idle after the agent responded is NORMAL — the user
    // just hasn't sent a new message yet. "Recently active" is not a reason
    // to escalate; only an unanswered user message is.
    const userExpectsResponse = snap.lastUserMessageAt > snap.lastAgentMessageAt &&
      !this.deps.hasAgentRepliedSince?.(topicId, snap.lastUserMessageAt);

    if (!userExpectsResponse) return; // Session idle but no unanswered message — normal state
    // A stop is the answer to everything written before it, the stop message included:
    // nothing is recovered, restarted or announced. Asked before every recovery step below.
    if (this.deps.operatorStoppedSince?.(topicId, snap.lastUserMessageAt)) return;
    // The last fresh restart failed and the next one is not due yet.
    if (snap.status === 'dead' && deadRecoveryDue(attempt, snap.lastUserMessageAt, now) === 'later') return;

    // Try mechanical recovery first (fast, no LLM) before escalating to triage.
    // Run for ALL unhealthy statuses — context exhaustion can occur in alive sessions
    // that appear "unresponsive" or even "idle" (the session is alive at a prompt
    // but can't process input because the conversation is too long).
    if (this.deps.sessionRecovery) {
      try {
        const recoveryResult = await this.deps.sessionRecovery.checkAndRecover(topicId, sessionName);
        this.emit('monitor:mechanical-recovery', { topicId, sessionName, result: recoveryResult });
        if (recoveryResult.recovered) {
          console.log(`[SessionMonitor] Mechanical recovery succeeded for topic ${topicId}: ${recoveryResult.message}`);
          snap.status = 'healthy';
          snap.notifiedAt = now;
          return;
        }
      } catch (err) {
        console.error(`[SessionMonitor] Mechanical recovery error for topic ${topicId}:`, err);
      }
      if (this.stopIfOwnedByPeer(topicId)) return;
    }

    switch (snap.status) {
      case 'dead': {
        this.emit('monitor:recovery-triggered', { topicId, sessionName, reason: 'session_dead' });
        // Triage can itself publish a stopped-session notice and ask the user
        // to act. For a dead process, use the quiet mechanical fresh restart
        // directly, then report only its failure.
        if (this.stopIfOwnedByPeer(topicId)) return;
        const beforeRestart = this.deps.getActiveTopicSessions().get(topicId);
        if (this.deps.isSessionStarting?.(topicId) ||
            (beforeRestart && this.deps.isSessionAlive(beforeRestart)) ||
            this.deps.operatorStoppedSince?.(topicId, snap.lastUserMessageAt) || // stopped while the step above ran
            this.deps.hasAgentRepliedSince?.(topicId, snap.lastUserMessageAt)) {
          snap.status = 'healthy';
          return;
        }
        if (this.deps.sessionRecovery?.restartStoppedConversation && deadRecoveryDue(attempt, snap.lastUserMessageAt, now) === 'now') {
          const starts = attempt?.userMessageAt === snap.lastUserMessageAt ? attempt.starts + 1
            : this.deadAlreadyAnnounced(topicId, snap.lastUserMessageAt) ? DEAD_RECOVERY_WAITS_MS.length + 1 // told before a server restart: one more start, no new series
              : 1;
          this.deadRecoveryAttempts.set(topicId, { userMessageAt: snap.lastUserMessageAt, starts, at: now, ran: false });
          try {
            await this.deps.sessionRecovery.restartStoppedConversation(topicId, sessionName);
          } catch (err) {
            console.error(`[SessionMonitor] Fresh restart failed for topic ${topicId}:`, err);
          }
        }
        if (this.stopIfOwnedByPeer(topicId)) return;
        const currentName = this.deps.getActiveTopicSessions().get(topicId);
        const historyNow = this.deps.getTopicHistory(topicId, 5);
        const latestUser = Math.max(0, ...historyNow.filter(m => m.fromUser).map(m => new Date(m.timestamp).getTime()));
        const latestAgent = Math.max(0, ...historyNow.filter(isAgentAnswer).map(m => new Date(m.timestamp).getTime()));
        if (this.deps.isSessionStarting?.(topicId) ||
            (currentName && this.deps.isSessionAlive(currentName)) ||
            latestAgent > latestUser ||
            this.deps.hasAgentRepliedSince?.(topicId, latestUser) ||
            this.ownedByPeer(topicId)) {
          snap.status = 'healthy';
          return;
        }
        if (deadRecoveryDue(this.deadRecoveryAttempts.get(topicId), snap.lastUserMessageAt, now) === 'later') return;
        // Only a failed self-recovery with an unanswered user message merits one notice.
        if (userExpectsResponse && !this.deadAlreadyAnnounced(topicId, snap.lastUserMessageAt)) {
          const receipt = await withNotificationEnvelope(this.noticeEnvelope(topicId, true), async () => (this.deps)!.sendToTopic(topicId,
            `I couldn't restore this conversation. Your message is saved.`
          )).catch(() => false);
          const delivered = receipt !== false && !isQuietReceipt(receipt);
          if (isQuietReceipt(receipt)) snap.recordedAt = now;
          if (delivered) this.emit('monitor:user-notified', { topicId, message: 'session_dead' });
          // Record only a notice that went out: a failed send must stay
          // retryable (after the cooldown or a restart), never marked as told.
          if (delivered) {
            this.deadNotified.set(topicId, { sessionName, userMessageAt: snap.lastUserMessageAt, at: now });
            this.persistDeadNotified();
            snap.notifiedAt = now;
          }
        }
        this.notificationCooldowns.set(topicId, now);
        break;
      }

      case 'unresponsive': {
        const waitMinutes = Math.round((now - snap.lastUserMessageAt) / 60000);
        this.emit('monitor:unresponsive', { topicId, sessionName, waitMinutes });

        if (this.deps.triggerTriage) {
          const result = await this.deps.triggerTriage(topicId, sessionName,
            `Session unresponsive for ${waitMinutes} minutes after user message`);
          if (result.resolved) {
            snap.status = 'healthy';
            snap.notifiedAt = now;
            return;
          }
        }
        snap.notifiedAt = now;
        this.notificationCooldowns.set(topicId, now);
        break;
      }

      case 'idle': {
        this.emit('monitor:idle-detected', { topicId, sessionName, idleMinutes });
        // For idle sessions, only notify if user is actively waiting
        if (userExpectsResponse) {
          const msg = `Session has been idle for ${idleMinutes} minutes. Checking if it needs attention...`;
          const receipt = await withNotificationEnvelope(this.noticeEnvelope(topicId, true, 'presence-standby'), async () => (this.deps)!.sendToTopic(topicId, msg)).catch(() => false);
          if (receipt !== false && !isQuietReceipt(receipt)) { this.emit('monitor:user-notified', { topicId, message: 'session_idle' }); snap.notifiedAt = now; }
          else if (isQuietReceipt(receipt)) snap.recordedAt = now;

          if (this.deps.triggerTriage) {
            await this.deps.triggerTriage(topicId, sessionName, `Session idle for ${idleMinutes} minutes, user waiting`);
          }
        }
        this.notificationCooldowns.set(topicId, now);
        break;
      }
    }
  }
}
