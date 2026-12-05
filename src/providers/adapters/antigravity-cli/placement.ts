/**
 * One placement decision for a piece of Antigravity work (job, review pass or
 * interactive session), shared by the job runner (SessionManager headless spawn),
 * the session planner and the reviewer door. Thin glue over the quota-aware
 * placement (quotaFailover.ts):
 *
 *   - an admitted antigravity-cli pool account → run agy with HOME = its configHome;
 *   - every account refused → FAIL OVER to a fallback framework, but ONLY one the
 *     agent EXPLICITLY lists in enabledFrameworks, that is installed and signed in
 *     (round-6 D8). An absent or empty list means NO fallback: an Antigravity-only
 *     agent never runs Claude.
 *   - no fallback exists → the thresholds give way to the wall (D8: admit up to the
 *     wall); only a wall (or an empty known window) refuses. When even that refuses,
 *     the decision is `fallback` with framework null and `earliestRoomAtMs`, so the
 *     caller takes its own path: an interactive conversation → the capacity-wait path
 *     with one plain notice naming that time; a job → its catchUpPolicy. Never an error
 *     the owner sees.
 *   - the pool holds NO antigravity-cli row at all → the agent's default signed-in
 *     home (slot 1). The wall state still applies through the synthetic gate id below.
 */

import type { SubscriptionAccount } from '../../../core/SubscriptionPool.js';
import { isLocallyExecutable } from '../../../core/SubscriptionPool.js';
import { describeFailureSafely } from '../../../core/safeErrorDetail.js';
import type { AntigravityLane, AntigravityQuotaGroup, AgyWorkOrigin, AgyChosenIdentity } from './admission.js';
import { runAgySpawnGates } from './admission.js';
import { AGY_POOL_FRAMEWORK, type AntigravityQuotaGate, placeAntigravityWork } from './quotaFailover.js';

export type AgyFallbackFramework = 'claude-code' | 'codex-cli';

export type AgyPlacementDecision =
  | {
      kind: 'antigravity';
      configHome: string | null;
      accountId: string | null;
      /** How the account was admitted (null for the default home with no pool row). */
      basis: 'reading' | 'unmeasured' | null;
      /** The gate reservation written for this run; end it with `finishAgyPlacement`. */
      reservationId: string | null;
      /** True when no fallback existed and the thresholds gave way to the wall (D8). */
      untilWall?: boolean;
    }
  | {
      kind: 'fallback';
      /** null ⇒ no fallback framework is enabled, installed and signed in (D8). */
      framework: AgyFallbackFramework | null;
      reasons: string;
      /** When the earliest refused account can take work again (wall end / window reset); null = unknown. */
      earliestRoomAtMs: number | null;
    };

/** Gate key used when the pool has no antigravity-cli row (the default home). */
export const AGY_DEFAULT_HOME_GATE_ID = 'antigravity-cli:default-home';

/**
 * The fallback framework for this agent (D8), or null: the first of `order` that the
 * agent EXPLICITLY enables and that `ready` says is installed and signed in. An absent
 * or empty enabledFrameworks list yields null — never an implied Claude.
 */
export function resolveAgyFallback(input: {
  enabledFrameworks?: readonly string[];
  fallbackOrder?: readonly AgyFallbackFramework[];
  /** Installed AND signed in. Absent ⇒ no framework counts as ready (no guessing). */
  fallbackReady?: (framework: AgyFallbackFramework) => boolean;
}): AgyFallbackFramework | null {
  const enabled = input.enabledFrameworks;
  if (!enabled || enabled.length === 0) return null;
  const order = input.fallbackOrder ?? (['claude-code', 'codex-cli'] as const);
  for (const f of order) {
    if ((f as string) === AGY_POOL_FRAMEWORK || !enabled.includes(f)) continue;
    let ready = false;
    try { ready = input.fallbackReady?.(f) === true; } catch { ready = false; /* @silent-fallback-ok — an unreadable check is not ready */ }
    if (ready) return f;
  }
  return null;
}

/**
 * The D8 readiness check: installed (a binary resolves) AND signed in (a usable pool
 * account of that framework on this machine, or the framework's default login present).
 * Cached briefly: placement runs per spawn and the inputs are filesystem reads.
 */
export function makeAgyFallbackReady(deps: {
  binaryPath: (framework: AgyFallbackFramework) => string | null;
  accounts: () => readonly SubscriptionAccount[];
  defaultLoginPresent: (framework: AgyFallbackFramework) => boolean;
  now?: () => number;
  cacheMs?: number;
}): (framework: AgyFallbackFramework) => boolean {
  const now = deps.now ?? Date.now;
  const ttl = deps.cacheMs ?? 60_000;
  const cache = new Map<AgyFallbackFramework, { at: number; ready: boolean }>();
  return (framework) => {
    const hit = cache.get(framework);
    if (hit && now() - hit.at < ttl) return hit.ready;
    let ready = false;
    try {
      const installed = !!deps.binaryPath(framework);
      const pooled = deps.accounts().some((a) => a.framework === framework && isLocallyExecutable(a));
      ready = installed && (pooled || deps.defaultLoginPresent(framework));
    } catch {
      ready = false; // @silent-fallback-ok — an unreadable check is not ready (no guessed fallback)
    }
    cache.set(framework, { at: now(), ready });
    return ready;
  };
}

export function decideAgyPlacement(input: {
  accounts: readonly SubscriptionAccount[];
  lane: AntigravityLane;
  nowMs: number;
  gate: AntigravityQuotaGate;
  /** The agent's enabledFrameworks — a fallback must be listed here explicitly. */
  enabledFrameworks?: readonly string[];
  /** Preferred fallback order (default Claude, then Codex). */
  fallbackOrder?: readonly AgyFallbackFramework[];
  /** Installed AND signed in, per fallback framework (D8). */
  fallbackReady?: (framework: AgyFallbackFramework) => boolean;
  /** The run's model (picks the quota group) and its time bound in ms (the reservation's lifetime). */
  model?: string | null;
  deadlineMs?: number;
  /** T3: where the work came from (the owner-work spawn gate). */
  work?: AgyWorkOrigin;
  /** Accounts the chosen-candidate identity check refused, with the reason (§2, D33). */
  exclude?: ReadonlyMap<string, string>;
  /** The default home (no pool row) was refused by the identity check, with the reason. */
  excludeDefaultHome?: string | null;
  /** D89: the reviewer lane's next door is metered ⇒ admitted down to the wall. */
  nextReviewerDoorMetered?: boolean;
}): AgyPlacementDecision {
  const fallback = resolveAgyFallback(input);
  const hasAgyRows = input.accounts.some((a) => a.framework === AGY_POOL_FRAMEWORK);
  if (!hasAgyRows) {
    if (input.excludeDefaultHome) {
      return { kind: 'fallback', framework: fallback, reasons: `${AGY_DEFAULT_HOME_GATE_ID}=${input.excludeDefaultHome}`, earliestRoomAtMs: null };
    }
    // §2: the no-pool-row path runs the spawn gates too (home, config, version, owner work).
    const gates = runAgySpawnGates({ account: null, lane: input.lane, nowMs: input.nowMs, ...(input.work ? { work: input.work } : {}) });
    if (!gates.admit) {
      return { kind: 'fallback', framework: fallback, reasons: `${AGY_DEFAULT_HOME_GATE_ID}=${gates.reason}`, earliestRoomAtMs: null };
    }
    const wall = input.gate.wallUntil(AGY_DEFAULT_HOME_GATE_ID, input.nowMs);
    if (wall === null) return { kind: 'antigravity', configHome: null, accountId: null, basis: null, reservationId: null };
    return { kind: 'fallback', framework: fallback, reasons: `${AGY_DEFAULT_HOME_GATE_ID}=walled`, earliestRoomAtMs: wall };
  }
  const placed = placeAntigravityWork(input.accounts, {
    lane: input.lane,
    nowMs: input.nowMs,
    gate: input.gate,
    ...(input.model !== undefined ? { model: input.model } : {}),
    ...(input.deadlineMs !== undefined ? { deadlineMs: input.deadlineMs } : {}),
    ...(input.work ? { work: input.work } : {}),
    ...(input.exclude ? { exclude: input.exclude } : {}),
    ...(input.nextReviewerDoorMetered ? { nextReviewerDoorMetered: true } : {}),
    // D8: with no fallback the thresholds give way to the wall.
    ...(fallback === null ? { untilWall: true } : {}),
  });
  if (placed.kind === 'antigravity') {
    const home = typeof placed.account.configHome === 'string' && placed.account.configHome.length > 0
      ? placed.account.configHome
      : null;
    return {
      kind: 'antigravity',
      configHome: home,
      accountId: placed.account.id,
      basis: placed.admission.basis,
      reservationId: placed.reservationId,
      ...(fallback === null ? { untilWall: true } : {}),
    };
  }
  return {
    kind: 'fallback',
    framework: fallback,
    reasons: placed.reasons.map((r) => `${r.accountId}=${r.reason}`).join(', '),
    earliestRoomAtMs: placed.earliestRoomAtMs,
  };
}

/**
 * Wall the account a run used after `classifyAgyFailure` said
 * `quota-exhausted`. `untilMs` defaults to five hours (the window length) when
 * the account's reset is unknown.
 */
export function wallAgyAccount(
  gate: AntigravityQuotaGate,
  accountId: string | null,
  nowMs: number,
  untilMs?: number,
  group: AntigravityQuotaGroup = 'gemini',
): void {
  gate.markWalled(accountId ?? AGY_DEFAULT_HOME_GATE_ID, untilMs ?? nowMs + 5 * 3_600_000, nowMs, group);
}

/**
 * The run ended (any outcome): mark its reservation finished, so a reading measured
 * at least 10 minutes after now releases it (D10).
 */
export function finishAgyPlacement(gate: AntigravityQuotaGate, accountId: string | null, reservationId: string | null, nowMs: number): void {
  if (!accountId || !reservationId) return;
  try {
    gate.finish(accountId, reservationId, nowMs);
  } catch {
    // @silent-fallback-ok — an unfinished reservation expires at its deadline anyway.
  }
}

/**
 * D10: a live session's hourly renewal (helper for the session side). Returns false when
 * the reservation is gone (the caller may re-place the session).
 */
export function renewAgyPlacement(gate: AntigravityQuotaGate, accountId: string | null, reservationId: string | null, nowMs: number, account?: SubscriptionAccount): boolean {
  if (!accountId || !reservationId) return false;
  try {
    // With the account, the renewal re-admits the session (P9/D47): a refusal keeps the
    // pane running and is booked over-reserve; the next owner message re-admits.
    return gate.renewAgyReservation(accountId, reservationId, nowMs, account);
  } catch {
    // @silent-fallback-ok — an unrenewed session reservation lapses 75 minutes after its last renewal.
    return false;
  }
}

/**
 * §2 (D33): the chosen-candidate identity check, right before launch. `place` makes a
 * placement decision given the accounts already refused; the chosen account (or the
 * default home) is confirmed with `confirm` (admission.confirmAgyChosenIdentity: the
 * cached line serves, else one 15 s probe). A refusal releases that reservation and
 * places again without it — so the loop ends at an admitted, confirmed account or at a
 * fallback decision. Only the chosen candidate is ever probed.
 */
export async function confirmAgyChosenPlacement<D extends { kind: string }>(input: {
  place: (exclude: ReadonlyMap<string, string>, excludeDefaultHome: string | null) => D;
  /** The chosen candidate of an Antigravity decision; null for a fallback decision. */
  chosen: (d: D) => { accountId: string | null; reservationId: string | null; configHome: string | null } | null;
  confirm: (c: { accountId: string | null; configHome: string | null }) => Promise<AgyChosenIdentity>;
  gate: AntigravityQuotaGate;
  now?: () => number;
  log?: (line: string) => void;
}): Promise<D> {
  const now = input.now ?? Date.now;
  const exclude = new Map<string, string>();
  let excludeDefault: string | null = null;
  for (let i = 0; i < 64; i++) {
    const d = input.place(exclude, excludeDefault);
    const c = input.chosen(d);
    if (!c) return d;
    let r: AgyChosenIdentity;
    try { r = await input.confirm({ accountId: c.accountId, configHome: c.configHome }); } catch (err) {
      r = { ok: false, reason: 'antigravity-identity-unverified', detail: describeFailureSafely(err) };
    }
    if (r.ok) return d;
    if (c.accountId && c.reservationId) {
      try { input.gate.release(c.accountId, c.reservationId, now()); } catch { /* @silent-fallback-ok — the reservation expires at its deadline */ }
    }
    try { input.log?.(`[antigravity] ${c.accountId ?? 'default home'}: not used for this run (${r.reason}: ${r.detail})`); } catch { /* @silent-fallback-ok — log only */ }
    if (c.accountId) exclude.set(c.accountId, r.reason);
    else excludeDefault = r.reason;
  }
  // Unreachable in practice (each pass excludes one more candidate): never launch unconfirmed.
  throw new Error('antigravity: no Antigravity account passed the identity check after 64 tries');
}
