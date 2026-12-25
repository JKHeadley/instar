/**
 * Stop-check time budget (CMT-2817) — ONE configured number
 * (`monitoring.unjustifiedStopGate.timeBudgetMs`) from which every stop-gate
 * wait is derived. Dependency-free on purpose: the Stop hook generator
 * (PostUpdateMigrator.getStopGateRouterHook) bakes the default from here
 * without importing the authority's module graph.
 *
 * Governed by: No Unbounded Loops — Every Repeating Behavior Carries Its Own Brakes.
 */

/** Default stop-check time budget. Measured on 24 Dec 2026: 8s cut off half of one
 *  agent's 14,897 verdicts in 48 hours (codex-cli); the slowest 5 percent took 11.4s
 *  to 13.5s on three agents. Only a verdict that is late makes a turn end wait longer. */
export const DEFAULT_STOP_GATE_TIME_BUDGET_MS = 14_000;
/** Lowest accepted budget; a smaller positive value is raised to this. */
export const MIN_STOP_GATE_TIME_BUDGET_MS = 1_000;
/** Highest accepted budget; it delays a turn end by at most this (+ margin). */
export const MAX_STOP_GATE_TIME_BUDGET_MS = 20_000;
/** Share of the budget reserved for server-side evidence post-verification. */
export const STOP_GATE_POST_VERIFICATION_MARGIN_MS = 400;
/** Extra wait the Stop hook allows over the budget for HTTP transport. */
export const STOP_GATE_HOOK_TRANSPORT_MARGIN_MS = 500;
/** Default open time after which the long-open breaker alarm fires. */
export const DEFAULT_BREAKER_ALARM_AFTER_MS = 60 * 60_000;

export interface StopGateTimeBudget {
  /** The configured (validated) budget. */
  timeBudgetMs: number;
  /** In-gate AbortController: equal to the budget. */
  clientTimeoutMs: number;
  /** LLM share: budget minus the post-verification margin. */
  llmTimeoutMs: number;
  /** How long the Stop hook waits on /internal/stop-gate/evaluate. */
  hookTimeoutMs: number;
}

/**
 * Derive every stop-check time number from the one configured budget. Pure.
 * A missing, non-numeric, non-finite, zero or negative value uses the default;
 * a positive value outside [MIN, MAX] is clamped into range.
 */
export function deriveStopGateTimeBudget(raw: unknown): StopGateTimeBudget {
  const n = typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_STOP_GATE_TIME_BUDGET_MS;
  const timeBudgetMs = Math.min(MAX_STOP_GATE_TIME_BUDGET_MS, Math.max(MIN_STOP_GATE_TIME_BUDGET_MS, n));
  return {
    timeBudgetMs,
    clientTimeoutMs: timeBudgetMs,
    llmTimeoutMs: timeBudgetMs - STOP_GATE_POST_VERIFICATION_MARGIN_MS,
    hookTimeoutMs: timeBudgetMs + STOP_GATE_HOOK_TRANSPORT_MARGIN_MS,
  };
}

/**
 * The ONE resolution of `monitoring.unjustifiedStopGate.timeBudgetMs`. The
 * server's construction site, the hot-path read and the lifecycle test all call
 * this, so the test proves the production wiring rather than a copy of it.
 */
export function resolveStopGateTimeBudget(config: { monitoring?: unknown }): StopGateTimeBudget {
  const block = (config.monitoring as { unjustifiedStopGate?: { timeBudgetMs?: unknown } } | undefined)?.unjustifiedStopGate;
  return deriveStopGateTimeBudget(block?.timeBudgetMs);
}
