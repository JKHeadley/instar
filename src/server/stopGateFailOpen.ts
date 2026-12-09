/**
 * Stop-gate time budget wiring + fail-open trace (CMT-2817).
 *
 * Three small, pure-ish pieces the server construction site, the evaluate route
 * and the tests share, so the tests prove the production wiring rather than a
 * copy of it:
 *
 *   1. stopGateTimeOptionsFromConfig — the ONE place server.ts turns
 *      `monitoring.unjustifiedStopGate.timeBudgetMs` into the authority's
 *      clientTimeoutMs / llmTimeoutMs, plus the long-open breaker alarm.
 *   2. StopGateShortCircuitCoalescer — bounds log rows while the breaker is
 *      open: at most ONE row per cooldown window for fail-opens the breaker
 *      answered without a provider call; the rest are only counted (they also
 *      flow into the breaker's own suppressedCount).
 *   3. reportLongOpenBreaker — the single deduped
 *      `unjustifiedStopGate.breakerOpen` degradation (signal only).
 *
 * Nothing here can block a Stop: every path is a fail-open allow.
 *
 * Governed by: No Unbounded Loops — Every Repeating Behavior Carries Its Own Brakes; No Silent Degradation to Brittle Fallback.
 */

import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import {
  resolveStopGateTimeBudget,
  type StopGateLongOpenBreaker,
  type StopGateTimeBudget,
} from '../core/UnjustifiedStopGate.js';

/** Degradation feature name for a breaker open longer than the alarm threshold. */
export const STOP_GATE_LONG_OPEN_FEATURE = 'unjustifiedStopGate.breakerOpen';

/** Report a long-open breaker ONCE (the gate dedupes per episode). Never throws. */
export function reportLongOpenBreaker(info: StopGateLongOpenBreaker): void {
  try {
    const hours = Math.round((info.openForMs / 3_600_000) * 10) / 10;
    DegradationReporter.getInstance().report({
      feature: STOP_GATE_LONG_OPEN_FEATURE,
      primary: 'LLM authority for unjustified Stop-event detection',
      fallback: 'fail-open → allow (breaker open, no provider call)',
      reason: `breaker ${info.breakerKey} open since ${new Date(info.openSince).toISOString()} (${hours} h, `
        + `${info.consecutiveFailures} consecutive failures, last failure: ${info.lastFailureKind})`,
      impact: 'Stops are not being reviewed on this machine until the stop-check provider answers within its time budget.',
    });
  } catch { /* @silent-fallback-ok — an alarm must never affect the Stop path */ }
}

/**
 * The authority options server.ts derives from config. Spread into
 * `new UnjustifiedStopGate({...})`.
 */
export function stopGateTimeOptionsFromConfig(config: { monitoring?: unknown }): {
  clientTimeoutMs: number;
  llmTimeoutMs: number;
  onBreakerLongOpen: (info: StopGateLongOpenBreaker) => void;
  budget: StopGateTimeBudget;
} {
  const budget = resolveStopGateTimeBudget(config);
  return {
    clientTimeoutMs: budget.clientTimeoutMs,
    llmTimeoutMs: budget.llmTimeoutMs,
    onBreakerLongOpen: reportLongOpenBreaker,
    budget,
  };
}

/**
 * Bounded logging for breaker short-circuits (no provider call). The first
 * short-circuit in a window writes a row carrying how many were coalesced since
 * the previous row; the rest in that window are counted only. A window is the
 * breaker cooldown, so an open breaker writes at most one such row per cooldown.
 */
export class StopGateShortCircuitCoalescer {
  private lastRowAt = Number.NEGATIVE_INFINITY;
  private coalesced = 0;
  private episode: number | undefined = undefined;

  constructor(private readonly windowMs: () => number) {}

  /**
   * Decide whether this short-circuit writes a row. `episode` is the breaker
   * episode's firstOpenedAt: a new episode (the breaker closed and reopened)
   * starts fresh, so its first short-circuit always writes a row and its count
   * never spans two episodes.
   */
  admit(now: number, episode?: number): { record: boolean; coalesced: number } {
    if (episode !== this.episode) {
      this.episode = episode;
      this.lastRowAt = Number.NEGATIVE_INFINITY;
      this.coalesced = 0;
    }
    const window = Math.max(1, this.windowMs());
    if (now - this.lastRowAt >= window) {
      const coalesced = this.coalesced;
      this.coalesced = 0;
      this.lastRowAt = now;
      return { record: true, coalesced };
    }
    this.coalesced += 1;
    return { record: false, coalesced: this.coalesced };
  }

  /** Short-circuits counted (not written) since the last row. */
  pending(): number {
    return this.coalesced;
  }
}
