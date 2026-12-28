/**
 * Restart a topic-bound session that stopped on its own while starting up.
 *
 * Studio, 11 Dec 2026: "💽 Disk Steward" exited (code 0) 20 s after an
 * account-swap resume. The death was recorded (reap-log row, start-failure
 * count) but nothing restarted it; the conversation sat dead for 43 minutes
 * until a person noticed. The reaper's revival queue only hears `sessionReaped`,
 * and the dropped-message restart only fires when a person's message was
 * waiting, so a self-exit during startup fell between both.
 *
 * Bounded on purpose: at most two restarts per topic (after 30 s, then 120 s).
 * A third startup death raises ONE attention item and stops. A start counts as
 * a success (and clears the count) only once that session has lived past the
 * startup window, so a session that reaches its prompt and then dies a few
 * seconds later cannot loop through "success, death, retry" forever.
 */

/** Wait before each restart, in order. Its length is the restart budget. */
export const STARTUP_DEATH_RETRY_DELAYS_MS: readonly number[] = [30_000, 120_000];
/** A start is a real success only after the session outlives this window (SessionManager's startup window). */
export const STARTUP_DEATH_SURVIVAL_MS = 120_000;
/** A streak of deaths older than this is forgotten, so a topic is not refused restarts days later. */
export const STARTUP_DEATH_STREAK_RESET_MS = 6 * 60 * 60 * 1000;

export type StartupDeathDecision =
  | { kind: 'retry'; attempt: number; delayMs: number }
  | { kind: 'exhausted'; firstTime: boolean };

interface TopicStreak {
  deaths: number;
  lastDeathAt: number;
  alerted: boolean;
}

/** Pure per-topic restart budget. Time is passed in, so tests need no clock. */
export class StartupDeathRetryBudget {
  private readonly streaks = new Map<number, TopicStreak>();
  private readonly startedAt = new Map<number, number>();

  /** A session for this topic reached its prompt. It counts once it outlives the startup window. */
  recordStartSucceeded(topicId: number, nowMs: number): void {
    this.startedAt.set(topicId, nowMs);
  }

  /** A session for this topic died during startup: restart it, or report once that the budget is spent. */
  recordStartupDeath(topicId: number, nowMs: number): StartupDeathDecision {
    const success = this.startedAt.get(topicId);
    if (success !== undefined && nowMs - success >= STARTUP_DEATH_SURVIVAL_MS) {
      // The session that started survived its startup window: a fresh streak.
      this.streaks.delete(topicId);
    }
    this.startedAt.delete(topicId);
    let streak = this.streaks.get(topicId);
    if (streak && nowMs - streak.lastDeathAt >= STARTUP_DEATH_STREAK_RESET_MS) streak = undefined;
    const next: TopicStreak = streak
      ? { deaths: streak.deaths + 1, lastDeathAt: nowMs, alerted: streak.alerted }
      : { deaths: 1, lastDeathAt: nowMs, alerted: false };
    this.streaks.set(topicId, next);
    if (next.deaths <= STARTUP_DEATH_RETRY_DELAYS_MS.length) {
      return { kind: 'retry', attempt: next.deaths, delayMs: STARTUP_DEATH_RETRY_DELAYS_MS[next.deaths - 1] };
    }
    const firstTime = !next.alerted;
    next.alerted = true;
    return { kind: 'exhausted', firstTime };
  }
}

export const STARTUP_DEATH_REASON = 'process-exited-during-startup';

interface ExitedSession {
  name: string;
  tmuxSession: string;
  startedAt?: string;
  jobSlug?: string;
  telegramTopicId?: number;
}

/** SessionManager is an untyped EventEmitter; the two payload shapes are asserted at the listeners. */
export interface StartupDeathEmitter {
  // Same shape as Node's EventEmitter.on so a SessionManager is accepted (a
  // `(e: never) => void` listener type failed tsc against EventEmitter, run-528).
  on(event: string, listener: (...args: any[]) => void): unknown;
}

export interface StartupDeathRestartDeps {
  /** The Telegram topic this session is bound to, or null. */
  topicForSession(tmuxSession: string): number | null;
  /** True when the topic already has a running session (someone else restarted it). */
  hasLiveSessionForTopic(topicId: number): boolean;
  /** True when the operator stopped this topic (or everything) since the given time. */
  operatorStoppedSince(topicId: number, sinceIso: string): boolean;
  /** True when the topic's conversation now lives on another machine. */
  isStandingDown(topicId: number): boolean;
  /** Restart through the existing topic respawn path. */
  respawn(tmuxSession: string, topicId: number): Promise<void>;
  /** Raise the one attention item after the last restart also died. */
  raiseExhausted(info: { topicId: number; sessionName: string }): void;
  now?: () => number;
  log?: Pick<Console, 'log' | 'warn'>;
}

export interface StartupDeathRestartHandle {
  /** A restart of this topic is waiting for its time or running right now. */
  isUnderWay(topicId: number): boolean;
  /** Server shutdown: cancel pending restarts and start none. */
  dispose(): void;
}

export function wireStartupDeathRestart(emitter: StartupDeathEmitter, deps: StartupDeathRestartDeps): StartupDeathRestartHandle {
  const budget = new StartupDeathRetryBudget();
  const pending = new Map<number, ReturnType<typeof setTimeout>>();
  const restarting = new Set<number>();
  const now = deps.now ?? Date.now;
  const log = deps.log ?? console;
  let disposed = false;

  const topicOf = (tmuxSession: string, fallback?: number): number | null => {
    try {
      const t = deps.topicForSession(tmuxSession);
      if (t != null && Number.isFinite(Number(t))) return Number(t);
    } catch { /* @silent-fallback-ok — fall back to the session's own topic field */ }
    return typeof fallback === 'number' && Number.isFinite(fallback) ? fallback : null;
  };

  emitter.on('sessionStartSucceeded', (e: { tmuxSession: string }) => {
    try {
      const topicId = topicOf(e.tmuxSession);
      if (topicId != null) budget.recordStartSucceeded(topicId, now());
    } catch { /* never disturb a launch */ }
  });

  emitter.on('sessionExited', (e: { session: ExitedSession; reason: string }) => {
    try {
      if (disposed || e.reason !== STARTUP_DEATH_REASON || e.session.jobSlug) return;
      const topicId = topicOf(e.session.tmuxSession, e.session.telegramTopicId);
      if (topicId == null || pending.has(topicId)) return;
      const decision = budget.recordStartupDeath(topicId, now());
      if (decision.kind === 'exhausted') {
        if (decision.firstTime) {
          log.warn(`[startup-death-restart] "${e.session.name}" (topic ${topicId}) stopped while starting after ${STARTUP_DEATH_RETRY_DELAYS_MS.length} restarts — raising one attention item, no more restarts`);
          deps.raiseExhausted({ topicId, sessionName: e.session.name });
        }
        return;
      }
      const sinceIso = e.session.startedAt ?? new Date(now()).toISOString();
      log.log(`[startup-death-restart] "${e.session.name}" (topic ${topicId}) stopped while starting — restart ${decision.attempt} of ${STARTUP_DEATH_RETRY_DELAYS_MS.length} in ${Math.round(decision.delayMs / 1000)}s`);
      const timer = setTimeout(() => {
        pending.delete(topicId);
        if (disposed) return;
        try {
          if (deps.operatorStoppedSince(topicId, sinceIso)) { log.log(`[startup-death-restart] topic ${topicId}: the operator stopped it — not restarting`); return; }
          if (deps.isStandingDown(topicId)) { log.log(`[startup-death-restart] topic ${topicId}: standing down to another machine — not restarting`); return; }
          if (deps.hasLiveSessionForTopic(topicId)) { log.log(`[startup-death-restart] topic ${topicId}: already has a running session — not restarting`); return; }
        } catch (err) {
          log.warn(`[startup-death-restart] topic ${topicId}: pre-restart check failed, not restarting: ${err instanceof Error ? err.message : String(err)}`);
          return;
        }
        restarting.add(topicId);
        void deps.respawn(e.session.tmuxSession, topicId)
          .then(() => log.log(`[startup-death-restart] restarted topic ${topicId} (attempt ${decision.attempt})`))
          .catch((err: unknown) => log.warn(`[startup-death-restart] restart of topic ${topicId} failed: ${err instanceof Error ? err.message : String(err)}`))
          .finally(() => restarting.delete(topicId));
      }, decision.delayMs);
      (timer as { unref?: () => void }).unref?.();
      pending.set(topicId, timer);
    } catch (err) {
      // A restart fault must never disturb the monitor loop or other listeners.
      log.warn(`[startup-death-restart] listener failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  return {
    isUnderWay: (topicId) => pending.has(topicId) || restarting.has(topicId),
    dispose(): void {
      disposed = true;
      for (const t of pending.values()) clearTimeout(t);
      pending.clear();
    },
  };
}
