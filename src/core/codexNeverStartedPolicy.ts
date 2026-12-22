/**
 * When a Codex session that never started a conversation may be restarted
 * (CMT-2795). Pure, so the session manager and the self-action convergence
 * model use the same rule.
 *
 * A session name is restarted at most once per re-flag window, and at most
 * CODEX_NEVER_STARTED_MAX_RESTARTS times in all until a session under that name
 * starts a conversation (reports a rollout id), which clears its history. After
 * that the rule stops restarting and says so once, so a session whose hooks
 * never report an id cannot restart forever.
 */

/** How long a Codex session may go without a rollout id before it counts as never started. */
export const CODEX_NEVER_STARTED_GRACE_MS = 120_000;
/** At most one never-started restart per session name in this window. */
export const CODEX_NEVER_STARTED_REFLAG_MS = 6 * 60 * 60 * 1000;
/** Restarts per session name before the rule stops and reports instead. */
export const CODEX_NEVER_STARTED_MAX_RESTARTS = 3;

export type CodexNeverStartedDecision =
  | { kind: 'restart'; history: number[] }
  | { kind: 'wait' }
  | { kind: 'exhausted'; firstTime: boolean };

/** `history`: when restarts were already asked for this name since it last started. */
export function codexNeverStartedDecision(history: readonly number[], nowMs: number, exhaustedReported: boolean): CodexNeverStartedDecision {
  const last = history.length ? history[history.length - 1] : undefined;
  if (last !== undefined && nowMs - last < CODEX_NEVER_STARTED_REFLAG_MS) return { kind: 'wait' };
  if (history.length >= CODEX_NEVER_STARTED_MAX_RESTARTS) return { kind: 'exhausted', firstTime: !exhaustedReported };
  return { kind: 'restart', history: [...history, nowMs] };
}

interface NeverStartedEmitter {
  on(event: 'codexIncarnationNeverStarted', listener: (e: { tmuxSession: string }) => void): unknown;
}
interface Refresher {
  refreshSession(opts: { sessionName: string; reason: string; callerClass: 'codex-never-started' }): Promise<{ ok: boolean; code?: string }>;
}

/**
 * Restart a never-started Codex session once through the shared session-refresh
 * path (the one POST /sessions/refresh and /restart use, which keeps the
 * conversation's context). The session manager decides when; this only acts.
 * `getRefresh` is read at event time, because the server builds the refresher
 * after the session manager.
 */
export function wireCodexNeverStartedRestart(emitter: NeverStartedEmitter, getRefresh: () => Refresher | null, log: Pick<Console, 'log' | 'warn'> = console): void {
  emitter.on('codexIncarnationNeverStarted', (e) => {
    const refresh = getRefresh();
    if (!refresh) {
      log.warn(`[codex-never-started] cannot restart "${e.tmuxSession}": session refresh is not ready`);
      return;
    }
    void refresh.refreshSession({
      sessionName: e.tmuxSession,
      reason: 'codex-never-started: the first message was never submitted, so every later message was refused',
      callerClass: 'codex-never-started',
    }).then((r) => {
      if (r.ok) log.log(`[codex-never-started] restarted "${e.tmuxSession}"`);
      else log.warn(`[codex-never-started] restart of "${e.tmuxSession}" refused: ${r.code ?? 'unknown'}`);
    }).catch((err: unknown) => log.warn(`[codex-never-started] restart of "${e.tmuxSession}" failed: ${err instanceof Error ? err.message : String(err)}`));
  });
}
