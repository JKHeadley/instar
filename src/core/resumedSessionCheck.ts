/**
 * Resumed-session check (swap-verify-resume).
 *
 * After an account swap restarts a session with `--resume`, the swap used to
 * report success as soon as the new tmux session was spawned. On 11 Dec 2026 a
 * resumed Claude CLI wrote only metadata to its transcript, took no turn and
 * exited (code 0) twenty seconds later; the swap had already answered
 * `swapped-and-resumed` and nothing restarted the session for 43 minutes.
 *
 * This is the bounded proof the swap now waits for before it may say
 * "resumed". It reuses the two pane signals the session manager already trusts:
 *   - liveness: `SessionManager.isSessionAliveNonBlocking` (tmux session exists
 *     AND the Claude process is running in a live pane), and
 *   - activity: `paneShowsClaudeWorking` (the footer hint shown only while a
 *     turn runs, i.e. the session is answering) or `classifyPaneReadiness`
 *     === 'ready' (the input prompt is drawn).
 * The session must have shown one of those AND still be alive once the settle
 * window has passed. The settle window is longer than the observed
 * death-after-startup (20 s), so a session that draws its prompt and then
 * exits is caught.
 *
 * Pure over injected probes and clock so both sides of every boundary are
 * unit-testable. Bounded: at most `maxWaitMs`, no unbounded loop.
 */
import { paneShowsClaudeWorking } from './claudeActivityIndicators.js';
import { classifyPaneReadiness } from './claudeReadinessProbe.js';

export const RESUME_CHECK_SETTLE_MS = 45_000;
export const RESUME_CHECK_MAX_WAIT_MS = 90_000;
export const RESUME_CHECK_POLL_MS = 3_000;
/**
 * Pause before each of the two further looks at a session that read as ended. Both fall well
 * inside the 3 s after which SessionManager may start a fresh session under the same name.
 */
export const RESUME_CHECK_END_LOOK_MS = 500;

export interface ResumedSessionProbes {
  /** Tri-state liveness: true alive, false gone/exited, 'indeterminate' could not tell. */
  alive: () => Promise<boolean | 'indeterminate'>;
  /** Captured pane text, or null when it could not be read. */
  pane: () => string | null;
  /** How a session called ended looks, in words for the log. Decides nothing. */
  ended?: () => Promise<string>;
}

export type ResumedSessionVerdict =
  | { ok: true; evidence: 'answering' | 'ready-prompt' }
  | { ok: false; detail: 'exited' | 'never-ready' | 'liveness-unknown'; reading?: string };

/** Joined last six non-blank lines: the tail the readiness classifier expects. */
function paneTail(pane: string): string {
  return pane.split('\n').filter((l) => l.trim()).slice(-6).join('\n');
}

export async function checkResumedSession(
  probes: ResumedSessionProbes,
  opts: {
    settleMs?: number;
    maxWaitMs?: number;
    pollMs?: number;
    now?: () => number;
    sleep?: (ms: number) => Promise<void>;
  } = {},
): Promise<ResumedSessionVerdict> {
  const settleMs = opts.settleMs ?? RESUME_CHECK_SETTLE_MS;
  const maxWaitMs = Math.max(opts.maxWaitMs ?? RESUME_CHECK_MAX_WAIT_MS, settleMs);
  const pollMs = Math.max(1, opts.pollMs ?? RESUME_CHECK_POLL_MS);
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const look = async (): Promise<boolean | 'indeterminate'> => {
    try { return await probes.alive(); } catch { return 'indeterminate'; } // @silent-fallback-ok: an unreadable probe is not evidence of life or death; the deadline decides
  };
  const start = now();
  let sawAnswering = false;
  let sawReady = false;
  let lastAlive: boolean | 'indeterminate' = 'indeterminate';
  // Bounded by elapsed time AND by a poll count, so a frozen clock cannot spin.
  const maxPolls = Math.ceil(maxWaitMs / pollMs) + 2;
  for (let i = 0; i < maxPolls; i++) {
    let alive = await look();
    // Ended only when three looks in a row say so: a program that was slow to appear keeps running.
    for (let again = 0; alive === false && again < 2; again++) { await sleep(RESUME_CHECK_END_LOOK_MS); alive = await look(); }
    if (alive === false) {
      let reading: string | undefined;
      try { reading = await probes.ended?.(); } catch { reading = 'not readable'; } // @silent-fallback-ok: only words for the log; the verdict stands without them
      return { ok: false, detail: 'exited', ...(reading ? { reading } : {}) };
    }
    lastAlive = alive;
    if (alive === true) {
      let pane: string | null = null;
      try { pane = probes.pane(); } catch { pane = null; } // @silent-fallback-ok: an unreadable pane proves nothing; the next poll reads again
      if (pane) {
        if (paneShowsClaudeWorking(pane)) sawAnswering = true;
        if (classifyPaneReadiness(paneTail(pane)) === 'ready') sawReady = true;
      }
      if ((sawAnswering || sawReady) && now() - start >= settleMs) {
        return { ok: true, evidence: sawAnswering ? 'answering' : 'ready-prompt' };
      }
    }
    if (now() - start >= maxWaitMs) break;
    await sleep(pollMs);
  }
  if (lastAlive !== true) return { ok: false, detail: 'liveness-unknown' };
  return { ok: false, detail: 'never-ready' };
}
