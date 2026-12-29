import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from './frameworkFacts.js';
/**
 * QuotaAwareScheduler — P1.3 of the Subscription & Auth Standard.
 *
 * Picks the optimal subscription account for a session and guarantees a
 * long-lived session never dies on a quota limit: it swaps proactively before
 * the wall, or resumes on another account reactively after hitting it.
 *
 * ── The hard continuity guarantee (Justin's decision 2) ──
 * A long-lived session that hits its account's quota MUST resume on a DIFFERENT
 * account and continue the SAME conversation — never die. This reuses existing
 * machinery: `claude --resume <uuid>` is AGNOSTIC to CLAUDE_CONFIG_DIR, so
 * resuming under a different account just works. The swap path drives
 * SessionRefresh (kill → respawn-with-resume) pointed at the new account's
 * config home; TopicResumeMap preserves the conversation UUID across the swap.
 *
 * ── Selection policy: reset-date-optimal "use-before-reset" draining ──
 * Among eligible accounts, prefer the one with the most unused headroom whose
 * window resets SOONEST — drain each account maximally before its quota resets
 * (unused quota that resets is wasted), rather than spreading evenly.
 *
 * This file is the PURE selection core + the swap-decision logic. Both are
 * hermetically testable (no session lifecycle, no network). The orchestration
 * that actually restarts a session is injected (`refreshFn`) so tests stay pure.
 */

import type {
  SubscriptionAccount,
  AccountQuotaSnapshot,
  SubscriptionFramework,
} from './SubscriptionPool.js';
import { isLocallyExecutable, requiresOwnerRelogin } from './SubscriptionPool.js';
import { rankAccounts, windowAwareBindingPct, windowNow, isValidState, compareWeeklyReset, singleFramework, firstCreditExpiryMs, classifyLaunchModel, resetGroupAnchor } from './windowAwareChoice.js';
import {
  AGY_POOL_FRAMEWORK,
  placeAntigravityWork,
  type AntigravityQuotaGate,
} from '../providers/adapters/antigravity-cli/quotaFailover.js';
import type { AntigravityLane } from '../providers/adapters/antigravity-cli/admission.js';

/** Where a piece of Antigravity work runs after the quota check (antigravity parity). */
export interface AntigravityPlacementResult {
  /** The framework the work runs on: antigravity-cli, or the Claude/Codex fallback. */
  framework: SubscriptionFramework;
  /** The pool account to run under, or null for that framework's default login. */
  account: SubscriptionAccount | null;
  /** True when the work was moved off Antigravity. */
  failedOver: boolean;
  /** Why each Antigravity account was passed over (empty when one was used). */
  reasons: Array<{ accountId: string; reason: string }>;
  /** The quota reservation written for an Antigravity run; pass to gate.finish() when it ends. */
  reservationId?: string;
}

/** The binding window for swap decisions: the 7-day window is the scarce one. */
export interface SelectionOptions {
  /** Soft threshold (binding-window utilization %) above which an account is
   *  considered "at pressure" and excluded from proactive selection. Default 90. */
  softThresholdPct?: number;
  /** ISO 'now' for deterministic urgency scoring (tests pass a fixed clock). */
  nowMs?: number;
  /** Restrict placement/headroom to accounts usable by this session framework. */
  framework?: SubscriptionFramework;
  /**
   * quota-pacing step 2 (docs/specs/quota-pacing-account-choice.md): read each window as it
   * stands now and rank in two tiers. Absent/false = today's selection, unchanged.
   */
  windowAware?: boolean;
  /** The model the session runs or will launch. A Fable model binds the Fable window on both
   *  paths: window-aware ranks by it; the plain path skips accounts whose Fable window is at or
   *  over the soft threshold while any account with Fable room exists. */
  model?: string | null;
  /** Fire-and-forget request for an out-of-cycle reading (window-aware only). */
  requestRead?: (accountId: string) => void;
  /** Consecutive failed out-of-cycle reads (window-aware only; ends the 5-hour grace). */
  failedReads?: (accountId: string) => number;
  /** The poll cadence the 5-hour grace is measured in (window-aware only). */
  pollIntervalMs?: number;
  /** The account's out-of-cycle re-read breaker is open (window-aware poolHeadroom reports it). */
  breakerOpen?: (accountId: string) => boolean;
  /** The operator's placement exclusion record (accountPlacementExclusions.ts): true = never
   *  choose this account automatically. Absent = no exclusions. */
  placementExcluded?: (accountId: string) => boolean;
}

const DEFAULT_SOFT_THRESHOLD = 90;

/**
 * Most-constrained-window utilization: the MAX across the account's known
 * windows (5-hour AND weekly). Taking the max means EITHER window crossing the
 * threshold counts as pressure — the 5-hour limit blocks you independently of
 * the weekly (you can be locked out for hours with plenty of weekly headroom
 * left), so the binding constraint is whichever window is the most used. 0 when
 * there is no reading yet (unknown = treated as empty / still selectable —
 * deliberate FOR REACTIVE RESCUE; catastrophic as a proactive optimization
 * input, which is why the anti-thrash validity gate exists on top:
 * swap-continuity-antithrash §3.3 bound 0).
 */
export function bindingUtilization(snap: AccountQuotaSnapshot | null | undefined): number;
/**
 * Window-aware form (quota pacing step 2, §2): the highest VALID percent over the binding
 * windows (a rolled, unknown, unread or stale window contributes nothing), or null when none
 * is valid. Display callers keep the one-argument form, unchanged.
 */
export function bindingUtilization(
  snap: AccountQuotaSnapshot | null | undefined,
  at: { nowMs: number; model?: string | null; provider?: string },
): number | null;
export function bindingUtilization(
  snap: AccountQuotaSnapshot | null | undefined,
  at?: { nowMs: number; model?: string | null; provider?: string },
): number | null {
  if (at) return windowAwareBindingPct(snap, at);
  if (!snap) return 0;
  const utils: number[] = [];
  if (snap.sevenDay) utils.push(snap.sevenDay.utilizationPct);
  if (snap.fiveHour) utils.push(snap.fiveHour.utilizationPct);
  return utils.length ? Math.max(...utils) : 0;
}

/** Soonest reset across the account's known windows (ms epoch), or +Infinity. */
function soonestResetMs(snap: AccountQuotaSnapshot | null | undefined): number {
  if (!snap) return Number.POSITIVE_INFINITY;
  const candidates: number[] = [];
  for (const w of [snap.sevenDay, snap.fiveHour]) {
    if (w?.resetsAt) {
      const t = Date.parse(w.resetsAt);
      if (Number.isFinite(t)) candidates.push(t);
    }
  }
  return candidates.length ? Math.min(...candidates) : Number.POSITIVE_INFINITY;
}

/**
 * "Use-before-reset" score: more unused headroom AND a sooner reset → higher.
 * unusedHeadroom = 100 - bindingUtilization (0..100).
 * urgency = 1 / hoursUntilReset (sooner reset = more urgent to drain), clamped.
 * An account with no quota data yet (unknown) scores on headroom alone (treated
 * as empty / far reset) so a freshly-enrolled account is still selectable.
 */
export function scoreAccount(a: SubscriptionAccount, nowMs: number): number {
  const util = bindingUtilization(a.lastQuota);
  const unusedHeadroom = Math.max(0, 100 - util);
  // CMT-3221: a banked reset credit expiring first is the earlier use-by date.
  const resetMs = Math.min(soonestResetMs(a.lastQuota), firstCreditExpiryMs(a.lastQuota, nowMs));
  let urgency = 0.0001; // far/unknown reset → low urgency, headroom dominates
  if (Number.isFinite(resetMs)) {
    const hours = Math.max(0.25, (resetMs - nowMs) / 3_600_000);
    urgency = 1 / hours;
  }
  return unusedHeadroom * urgency;
}

/**
 * Select the optimal account for a (new or swapped) session. Returns null when
 * no eligible account exists. `excludeId` lets a reactive swap avoid re-picking
 * the account that just hit its limit.
 */
/** A known Fable window reading at or over the threshold (an unknown or absent reading is not full). */
function fableWindowFull(a: SubscriptionAccount, threshold: number): boolean {
  const q = a.lastQuota;
  const pct = q?.fable?.utilizationPct;
  return !!q?.fable && q.fableUnknown !== true && typeof pct === 'number' && Number.isFinite(pct) && pct >= threshold;
}

export function selectAccount(
  accounts: SubscriptionAccount[],
  opts: SelectionOptions = {},
  excludeId?: string,
): SubscriptionAccount | null {
  const soft = opts.softThresholdPct ?? DEFAULT_SOFT_THRESHOLD;
  const nowMs = opts.nowMs ?? Date.parse('2026-01-01T00:00:00Z'); // tests pass nowMs; prod callers always set it
  if (opts.windowAware === true) {
    return rankAccounts(accounts, {
      nowMs,
      softThresholdPct: soft,
      framework: opts.framework,
      model: opts.model,
      excludeId,
      ...(opts.placementExcluded ? { filter: (a: SubscriptionAccount) => !opts.placementExcluded!(a.id) } : {}),
      failedReads: opts.failedReads,
      pollIntervalMs: opts.pollIntervalMs,
      onNeedsRead: opts.requestRead,
    }).ranked[0]?.account ?? null;
  }
  const eligible = accounts.filter(
    (a) =>
      isLocallyExecutable(a) &&
      (opts.framework === undefined || a.framework === opts.framework) &&
      a.id !== excludeId &&
      !opts.placementExcluded?.(a.id) &&
      bindingUtilization(a.lastQuota) < soft,
  );
  if (eligible.length === 0) return null;
  // A Fable session placed on an account whose Fable window is full walls on its first call
  // (2026-12-12: an exhausted-account swap put a Fable session on an account at Fable 100%,
  // weekly 83%). Skip those while any account with Fable room exists; when none has room, the
  // pick stays as before, the same fallback the window-aware ranking uses.
  let pool = eligible;
  if (classifyLaunchModel(opts.model) === 'fable') {
    const withRoom = eligible.filter((a) => !fableWindowFull(a, soft));
    if (withRoom.length > 0) pool = withRoom;
  }
  const sameFramework = singleFramework(pool);
  const anchor = sameFramework ? resetGroupAnchor(pool, nowMs) : Number.POSITIVE_INFINITY;
  return pool
    .map((a) => ({ a, s: scoreAccount(a, nowMs) }))
    .sort((x, y) => (sameFramework ? compareWeeklyReset(x.a, y.a, nowMs, anchor) : 0) || y.s - x.s)[0].a;
}

/** A kept preference needs a real binding reading (weekly or five-hour) under the line; no snapshot or window = unmeasurable. */
export function measuredUnderLine(a: SubscriptionAccount, linePct: number): boolean {
  const u = [a.lastQuota?.sevenDay?.utilizationPct, a.lastQuota?.fiveHour?.utilizationPct].filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  return u.length > 0 && Math.max(...u) < linePct;
}

/**
 * selectAccount, but a resumed conversation's previous account is kept when the running proactive swap would move
 * the normal pick off (at its line), the kept account is under that line, and it alone passes selectAccount.
 * No line (the proactive swap is off) = never keep.
 */
export function selectAccountKeeping(accounts: SubscriptionAccount[], opts: SelectionOptions, preferId: string | null | undefined, proactivePct: number | undefined): SubscriptionAccount | null {
  const top = selectAccount(accounts, opts);
  if (!preferId || !top || proactivePct === undefined || !accountAtPressure(top, proactivePct)) return top;
  const kept = selectAccount(accounts.filter((a) => a.id === preferId), opts);
  return kept && measuredUnderLine(kept, proactivePct) ? kept : top;
}

/**
 * Pool-headroom summary for the QUOTA THROTTLE (`QuotaTracker` provider). This is
 * DISTINCT from `selectAccount`, which picks WHERE to place a session for
 * use-it-or-lose-it (it favors the soonest-to-reset account, which may be highly
 * used). The throttle asks a different question — "is there capacity for this work
 * ANYWHERE in the pool?" — so it must gate on the MOST-HEADROOM eligible account,
 * not the drain-first winner. (Live proof against the real pool, 2026-06-16: with a
 * fresh 0% reserve alongside an 85% drain-first account, gating on the drain-first
 * account wrongly shed all non-critical work — overriding codex round-2 minor #2's
 * "accepted as marginal" with real evidence that it materially under-delivered.)
 *
 * Crucially it shares the EXACT eligibility predicate `selectAccount` uses
 * (`isLocallyExecutable` + binding utilization below the soft threshold), so
 * `placeable` here ⟺ `selectAccount(...) !== null` — the never-loop invariant
 * holds (the throttle never allows when placement can place nothing). A
 * credential-less meta account (WS5.2 §6.2) is excluded from BOTH by the shared
 * predicate, so the invariant is preserved. Percentages
 * are clamped to [0,100]; `degraded:true` when the best account has no trustworthy
 * live reading, so the throttle applies its bounded degraded cap instead of a
 * phantom "0% fresh".
 */
export function poolHeadroom(
  accounts: SubscriptionAccount[],
  opts: SelectionOptions = {},
): ReturnType<typeof poolHeadroomRaw> & { excludedOnly?: true } {
  const r = poolHeadroomRaw(accounts, opts);
  // Say why when the operator's placement exclusion record is the only reason nothing is placeable.
  if (!r.placeable && opts.placementExcluded && poolHeadroomRaw(accounts, { ...opts, placementExcluded: undefined }).placeable) {
    return { ...r, excludedOnly: true };
  }
  return r;
}

function poolHeadroomRaw(
  accounts: SubscriptionAccount[],
  opts: SelectionOptions = {},
): {
  placeable: boolean;
  weeklyPercent: number | null;
  fiveHourPercent: number | null;
  degraded: boolean;
  /**
   * The framework of the account the percentages describe (round-13 lessons).
   * Carried so a consumer can tell "this account HAS a usage surface and the
   * reading is merely absent" from "this framework has no usage surface at
   * all" — the two cases warrant different shed behaviour, and conflating them
   * changed job scheduling for agents that never opted into grok.
   */
  bestFramework?: SubscriptionFramework;
  /** quota-pacing step 2: the best account's out-of-cycle re-read breaker is open. */
  rereadBreaker?: 'open';
} {
  const soft = opts.softThresholdPct ?? DEFAULT_SOFT_THRESHOLD;
  if (opts.windowAware === true) return windowAwarePoolHeadroom(accounts, opts, soft);
  const eligible = accounts.filter(
    (a) =>
      isLocallyExecutable(a) &&
      (opts.framework === undefined || a.framework === opts.framework) &&
      !opts.placementExcluded?.(a.id) &&
      bindingUtilization(a.lastQuota) < soft,
  );
  if (eligible.length === 0) {
    return { placeable: false, weeklyPercent: null, fiveHourPercent: null, degraded: false };
  }
  let best = eligible[0];
  for (const a of eligible) {
    if (bindingUtilization(a.lastQuota) < bindingUtilization(best.lastQuota)) best = a;
  }
  const clamp = (v: number | undefined): number | null =>
    typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(100, v)) : null;
  const weeklyPercent = clamp(best.lastQuota?.sevenDay?.utilizationPct);
  const fiveHourPercent = clamp(best.lastQuota?.fiveHour?.utilizationPct);
  const degraded = weeklyPercent === null && fiveHourPercent === null;
  return { placeable: true, weeklyPercent, fiveHourPercent, degraded, bestFramework: best.framework };
}

/**
 * Window-aware pool headroom (quota pacing step 2, §3). Model-blind by design, and it
 * counts unmeasured-tier accounts as placeable exactly as `selectAccount` falls back to that
 * tier, so `placeable ⟺ selectAccount(...) !== null` holds for every model (a Fable window
 * can only reorder or fall back, never empty the pick). The best account comes from the
 * measured tier first (most headroom); only a best account from the unmeasured tier sets
 * `degraded`. A rolled, unknown or unread window reports null, never last cycle's number.
 */
function windowAwarePoolHeadroom(
  accounts: SubscriptionAccount[],
  opts: SelectionOptions,
  soft: number,
): ReturnType<typeof poolHeadroom> {
  const nowMs = opts.nowMs ?? Date.now();
  const ranked = rankAccounts(accounts, {
    nowMs,
    softThresholdPct: soft,
    framework: opts.framework,
    model: null,
    ...(opts.placementExcluded ? { filter: (a: SubscriptionAccount) => !opts.placementExcluded!(a.id) } : {}),
    failedReads: opts.failedReads,
    pollIntervalMs: opts.pollIntervalMs,
  }).ranked;
  if (ranked.length === 0) {
    return { placeable: false, weeklyPercent: null, fiveHourPercent: null, degraded: false };
  }
  const measured = ranked.filter((x) => x.tier === 'measured');
  const pool = measured.length > 0 ? measured : ranked;
  let best = pool[0];
  for (const x of pool) {
    const bx = x.bindingPct ?? 101;
    const bb = best.bindingPct ?? 101;
    if (bx < bb || (bx === bb && x.account.id < best.account.id)) best = x;
  }
  const clamp = (v: number | null): number | null =>
    typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(100, v)) : null;
  const pctOf = (key: 'sevenDay' | 'fiveHour'): number | null => {
    const r = windowNow(best.account.lastQuota, key, nowMs, { provider: best.account.provider });
    return isValidState(r.state) ? clamp(r.pct) : null;
  };
  const weeklyPercent = pctOf('sevenDay');
  const fiveHourPercent = pctOf('fiveHour');
  const degraded = best.tier === 'unmeasured' || (weeklyPercent === null && fiveHourPercent === null);
  let breakerOpen = false;
  try { breakerOpen = opts.breakerOpen?.(best.account.id) === true; } catch { breakerOpen = false; } // @silent-fallback-ok: display-only field
  return {
    placeable: true, weeklyPercent, fiveHourPercent, degraded, bestFramework: best.account.framework,
    ...(breakerOpen ? { rereadBreaker: 'open' as const } : {}),
  };
}

/** Is this account at/over the soft pressure threshold on its binding window? */
export function accountAtPressure(
  a: SubscriptionAccount,
  softThresholdPct = DEFAULT_SOFT_THRESHOLD,
): boolean {
  return bindingUtilization(a.lastQuota) >= softThresholdPct;
}

// ── Swap orchestration ────────────────────────────────────────────

/** Injected session-restart-with-resume (wraps SessionRefresh in prod).
 *  Returning a bare boolean is back-compat; the object form additionally
 *  surfaces the structured refusal code (rate_limited / session-busy / …) so
 *  the anti-thrash observation layer can classify failures (§3.1 trigger 2). */
export type RefreshFn = (opts: {
  sessionName: string;
  reason: string;
  /** The config home of the account to resume under (CLAUDE_CONFIG_DIR). */
  configHome: string;
  /** The account id to record on the resumed session. */
  accountId: string;
  /** Work-gate caller class (swap-continuity-antithrash §4.2) — server-internal only (I11). */
  callerClass?: 'proactive-swap' | 'reactive-swap' | 'interactive-refresh' | 'recovery';
  /** Final synchronous consistency check after refresh work gates and before any kill. */
  beforeKill?: () => boolean;
  /** Operator force on an interactive-refresh (repair) swap: a busy session is restarted with the
   *  mitigation payload instead of refused session-busy. Never set for automatic swaps. */
  force?: true;
  /** swap-verify-resume: this call restarts a session whose resume just failed
   *  (it may already have exited); routed to SessionRefresh.restoreAfterFailedResume. */
  restore?: true;
  /** swap-verify-resume: with `restore`, start without `--resume`. */
  fresh?: boolean;
}) => Promise<boolean | {
  ok: boolean;
  code?: string;
  /** Round 2: the account the respawn actually runs on (a gated re-place may differ). */
  accountId?: string;
  /** swap-verify-resume: the tmux name the respawn runs under (checked before success is reported). */
  newSessionName?: string;
  /** false = the session came back without its conversation. */
  conversationCarried?: boolean;
}>;

/**
 * swap-verify-resume: bounded proof that a restarted session is alive and
 * answering (or at its ready prompt) after a settle window. Wraps
 * `checkResumedSession` (resumedSessionCheck.ts) in production.
 */
export type ResumeCheckFn = (sessionName: string) => Promise<{ ok: true; evidence: string } | { ok: false; detail: string; reading?: string }>;

/** The move happened, but the conversation could not be carried to the new account. */
export const SWAPPED_WITHOUT_CONVERSATION = 'swapped-without-conversation';
/** swap-verify-resume: the honest outcomes when a resumed session did not come up. */
export const RESUME_FAILED_RESTORED_OLD_ACCOUNT = 'resume-failed-restored-old-account';
export const RESUME_FAILED_STARTED_FRESH = 'resume-failed-started-fresh';
/** The first resume did not come up, a second one on the same account did: moved, conversation kept. */
export const RESUME_SECOND_TRY_KEPT = 'resume-second-try-kept';
export const RESUME_FAILED_NOT_RESTORED = 'resume-failed-not-restored';
/** A live session took over the name or conversation before the restore; it was left alone. */
export const RESUME_FAILED_SUPERSEDED = 'resume-failed-superseded';

export interface SwapResult {
  swapped: boolean;
  /** The account swapped TO (null when no eligible alternate existed). */
  toAccountId: string | null;
  reason: string;
  /** Round 2: the respawn was placed on another account than requested (toAccountId is the one used). */
  replaced?: true;
  /** Round 2: with `replaced`, the account the swap asked for. */
  requestedAccountId?: string;
  /** swap-verify-resume: what the post-restart check saw, e.g. `answering`, `exited`,
   *  or for a restore `exited; restore: ready-prompt`. */
  resumeCheck?: string;
}

/**
 * Anti-thrash hooks (swap-continuity-antithrash): observation of the REACTIVE
 * path (I6 — never gates it) + the execute-time revalidation inputs for the
 * PROACTIVE explicit-target funnel (§3.3). All optional — absent = today's
 * behavior byte-for-byte.
 */
export interface QuotaSwapAntiThrashHooks {
  /** Bound-0 validity check (reading PRESENT + FRESH) — §3.3. */
  readingValid: (acct: SubscriptionAccount, nowMs: number) => boolean;
  /** Live knobs for the revalidation arithmetic. */
  getKnobs: () => { thresholdPct: number; targetHeadroomPct: number; minImprovementPct: number };
  /** The session's CURRENT account id (source-identity check, R3-m3). */
  resolveEffectiveAccountId: (
    sessionName: string,
    sourceWasUntagged: boolean,
    sourceTrigger?: 'quota-pressure' | 'login-loss' | 'degradation',
  ) => Promise<string | null>;
  /** Observe an executed REACTIVE swap (dwell clock-start, hop alerts). */
  onReactiveExecuted?: (args: { session: string; from: string; to: string; nowMs: number }) => void;
  /** Observe a reactive execution failure (§3.6 `failed` rows, kind 'reactive'). */
  onReactiveFailed?: (args: { session: string; from: string; to?: string; errorClass: string; nowMs: number }) => void;
  /** Observe a rate-cap refusal of a REACTIVE swap — the stranded state (§3.1 trigger 2). */
  onReactiveRateCapRefusal?: (session: string, nowMs: number) => void;
}

export interface QuotaAwareSchedulerConfig {
  /** Returns the current pool accounts (e.g. () => pool.list()). */
  listAccounts: () => SubscriptionAccount[];
  /** Restarts a session resumed under a given account (wraps SessionRefresh). */
  refreshFn: RefreshFn;
  /**
   * swap-verify-resume: when set, a Claude Code swap reports `swapped-and-resumed`
   * only after this check proves the restarted session alive and answering. On a
   * failed check the session is restarted on the old account (resume) when that
   * account is still eligible, else fresh on an eligible account, and the swap
   * reports that outcome with `swapped: false`. Absent = today's behavior.
   */
  checkResumed?: ResumeCheckFn;
  /** Raised (deduped) when a session is at a wall with NO eligible alternate. */
  onNoAlternate?: (sessionName: string, exhaustedAccountId: string) => void;
  softThresholdPct?: number;
  /** Anti-thrash observation + revalidation hooks (optional, additive). */
  antiThrash?: QuotaSwapAntiThrashHooks;
  /**
   * quota-pacing step 2: window-aware selection inputs, read live per decision. Absent, or
   * `enabled()` false = today's selection, unchanged.
   */
  windowAware?: {
    enabled: () => boolean;
    requestRead?: (accountId: string) => void;
    failedReads?: (accountId: string) => number;
    pollIntervalMs?: () => number;
  };
  /** The model a running session uses (its session record), so a swap picks an account with room
   *  on that model's own window. Absent or throwing = no model is known, today's pick. */
  sessionModel?: (sessionName: string) => string | null | undefined;
  /** The operator's placement exclusion gate (accountPlacementExclusions.ts). Every automatic
   *  choice here skips an excluded account; a proactive target that became excluded is refused. */
  placementExcluded?: (accountId: string) => boolean;
  logger?: { log: (m: string) => void; warn: (m: string) => void };
  /**
   * Round 2: would the Antigravity gates admit a session on this account right now (spawn
   * gates + a dry-run quota-gate peek, no reservation)? An Antigravity swap target the gate
   * would not admit (never read, closed, under the floor, walled) is skipped; absent, no
   * Antigravity swap happens at all (the gates are not wired yet — never an ungated pick).
   */
  agyTargetAdmitted?: (account: SubscriptionAccount, nowMs: number) => boolean;
}

/* @self-action-controller: agy-swap-target-screening */
/**
 * Pure (self-action brake): the accounts an Antigravity swap may select — non-Antigravity rows,
 * the exhausted source row (ranked out by the selector), and Antigravity rows the gates admit.
 * An admission check that throws is a refusal.
 */
export function agySwapSelectable<A extends { id: string; framework?: string }>(accounts: readonly A[], exhaustedAccountId: string, admitted: (a: A) => boolean): A[] {
  return accounts.filter((a) => {
    if (a.framework !== AGY_POOL_FRAMEWORK || a.id === exhaustedAccountId) return true;
    try { return admitted(a) === true; } catch { return false; } // @silent-fallback-ok — an unanswerable admission check is a refusal
  });
}
/** Round 2: an Antigravity swap is refused while no admission check is wired. */
export const AGY_SWAP_GATES_NOT_READY = 'antigravity-gates-not-ready';
/** Round 2: the chosen Antigravity target is one the gates would not admit. */
export const AGY_SWAP_TARGET_NOT_ADMITTED = 'agy-target-not-admitted';

export class QuotaAwareScheduler {
  private readonly cfg: QuotaAwareSchedulerConfig;
  constructor(cfg: QuotaAwareSchedulerConfig) {
    this.cfg = cfg;
  }

  /**
   * Pick the best account for a NEW session (proactive placement).
   *
   * `framework` is REQUIRED (grok-build spec §6.1, round-9 lessons). An account
   * whose framework cannot report quota at all — grok-build, where no usage
   * command exists — has `lastQuota === null` FOREVER, so `bindingUtilization`
   * scores it as maximum headroom and it would win every cross-framework draw
   * permanently. Every live selection path already passes a framework; making
   * the parameter required closes the one entry point where a caller could
   * omit it, so an unobservable-quota account only ever competes against other
   * accounts of the SAME framework rather than out-ranking a Claude account
   * that has a real reading.
   */
  placeNewSession(nowMs: number, framework: SubscriptionFramework): SubscriptionAccount | null {
    return selectAccount(this.cfg.listAccounts(), {
      softThresholdPct: this.cfg.softThresholdPct,
      nowMs,
      framework,
      ...this.windowAwareOpts(),
    });
  }

  /**
   * Place Antigravity work quota-aware (antigravity parity): an admitted
   * `antigravity-cli` account when one has room (admission.ts: Gemini group at or
   * above 20 % five-hour and 25 % weekly remaining, no local wall), else fail over to
   * the first fallback framework with a placeable account, else that framework's
   * default login. Framework-safe: an Antigravity account is never returned for a
   * fallback framework, and the fallback uses the same framework-filtered
   * placement as every other session.
   */
  placeAntigravityOrFallback(args: {
    nowMs: number;
    lane: AntigravityLane;
    gate: AntigravityQuotaGate;
    fallbackOrder?: readonly SubscriptionFramework[];
    /** The run's model (a Claude/GPT model draws on the claude-gpt group). */
    model?: string | null;
    /** The run's deadline (job/review timeout); a session defaults to five hours. */
    deadlineMs?: number;
  }): AntigravityPlacementResult {
    const accounts = this.cfg.listAccounts().filter((a) => !this.isPlacementExcluded(a.id));
    const agy = placeAntigravityWork(accounts, { lane: args.lane, nowMs: args.nowMs, gate: args.gate, model: args.model, deadlineMs: args.deadlineMs });
    if (agy.kind === 'antigravity') {
      return { framework: AGY_POOL_FRAMEWORK, account: agy.account, failedOver: false, reasons: [], reservationId: agy.reservationId };
    }
    const fallback: readonly SubscriptionFramework[] = args.fallbackOrder ?? [CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK];
    const order: SubscriptionFramework[] = fallback.filter((f) => f !== AGY_POOL_FRAMEWORK);
    const summary = agy.reasons.map((r) => `${r.accountId}=${r.reason}`).join(', ');
    for (const framework of order) {
      const account = this.placeNewSession(args.nowMs, framework);
      if (account) {
        this.cfg.logger?.log(`[QuotaAwareScheduler] antigravity ${args.lane} work failed over to ${framework} (${account.id}): ${summary}`);
        return { framework, account, failedOver: true, reasons: agy.reasons };
      }
    }
    const framework = order[0] ?? CLAUDE_CODE_FRAMEWORK;
    this.cfg.logger?.log(`[QuotaAwareScheduler] antigravity ${args.lane} work failed over to ${framework} (default login): ${summary}`);
    return { framework, account: null, failedOver: true, reasons: agy.reasons };
  }

  /** True when the operator's record excludes this account from automatic choice (a throw excludes). */
  isPlacementExcluded(accountId: string): boolean {
    if (!this.cfg.placementExcluded) return false;
    try { return this.cfg.placementExcluded(accountId) === true; } catch { return true; } // @silent-fallback-ok: fail closed, the account is not chosen
  }

  /** The window-aware selection options when the switch is on (else today's rule), plus the
   *  placement exclusion gate when wired: every selection here carries both. */
  private windowAwareOpts(): Partial<SelectionOptions> {
    const wa = this.cfg.windowAware;
    let on = false;
    try { on = wa?.enabled() === true; } catch { on = false; } // @silent-fallback-ok: an unreadable switch is off
    const ex: Partial<SelectionOptions> = this.cfg.placementExcluded ? { placementExcluded: (id: string) => this.isPlacementExcluded(id) } : {};
    if (!wa || !on) return ex;
    return {
      ...ex,
      windowAware: true,
      requestRead: wa.requestRead,
      failedReads: wa.failedReads,
      pollIntervalMs: wa.pollIntervalMs?.(),
    };
  }

  /**
   * THE GUARANTEE. A session running under `exhaustedAccountId` has hit (or is
   * about to hit) its quota. Pick another eligible account and resume the
   * session under it — never leave it dead. If no alternate exists, signal
   * onNoAlternate (the caller raises one deduped Attention item) and leave the
   * existing rate-limit back-off as the floor.
   */
  async onQuotaPressure(args: {
    sessionName: string;
    exhaustedAccountId: string;
    nowMs: number;
    /**
     * The funnel contract (swap-continuity-antithrash §3.3): an explicit
     * `targetAccountId` means "the caller already ran the brake pipeline;
     * REVALIDATE, never re-select". NO target means "reactive semantics:
     * today's 90-threshold re-selection, drain-first scoring" — a future
     * proactive-class caller that omits the target gets reactive semantics,
     * never a silent brake bypass.
     */
    targetAccountId?: string;
    callerClass?: 'proactive-swap' | 'reactive-swap';
    /** Framework of the session being moved. Falls back to the exhausted account. */
    framework?: SubscriptionFramework;
    /** True when the evaluated source came from the default-login resolver. */
    sourceWasUntagged?: boolean;
    /** Level-triggered source condition. Login loss is revalidated at the same
     * kill boundary as the untagged default-account identity. */
    sourceTrigger?: 'quota-pressure' | 'login-loss' | 'degradation';
    /** Server-owned explicit manual balance intent; never read directly from a request. */
    manualBalanceTarget?: string;
    /**
     * Operator repair onto one exact account (POST /subscription-pool/swap targetAccountId).
     * Unlike `targetAccountId` it does not require the source to be under quota pressure: it
     * exists to move a session off a stale or invalid source, such as an account of another
     * framework (2026-11-28, Mama topic 144319). The target must be of the session's framework,
     * active, locally executable, freshly read and below the soft threshold.
     */
    repairTargetAccountId?: string;
    /**
     * Operator force, honoured only with repairTargetAccountId (POST /subscription-pool/swap
     * force:true): the work gate restarts a busy session with the mitigation payload instead of
     * refusing it. Exists because a stale or walled subagent can keep a walled session "busy"
     * with no way out (2026-12-12: a session walled at 100% refused every minute for 33 minutes).
     */
    force?: boolean;
    manualBalanceSourceCurrent?: () => boolean;
  }): Promise<SwapResult> {
    const { sessionName, exhaustedAccountId, nowMs, targetAccountId } = args;
    const isManual = args.manualBalanceTarget !== undefined;
    const isProactive = targetAccountId !== undefined;
    const isRepair = args.repairTargetAccountId !== undefined;
    if ((isManual ? 1 : 0) + (isProactive ? 1 : 0) + (isRepair ? 1 : 0) > 1) return { swapped: false, toAccountId: null, reason: 'conflicting-swap-intent' };
    const callerClass = isManual || isRepair ? 'interactive-refresh' : args.callerClass ?? (isProactive ? 'proactive-swap' : 'reactive-swap');
    const accounts = this.cfg.listAccounts();
    const sourceAccount = accounts.find((a) => a.id === exhaustedAccountId);
    const framework = args.framework ?? sourceAccount?.framework;
    if (framework === undefined) {
      this.cfg.logger?.warn(
        `[QuotaAwareScheduler] ${sessionName}: source framework unknown for ${exhaustedAccountId} — refusing account selection`,
      );
      return { swapped: false, toAccountId: null, reason: 'source-framework-unknown' };
    }
    // Round 2: an Antigravity swap only ever lands on an account the gates would admit.
    const isAgy = framework === AGY_POOL_FRAMEWORK;
    if (isAgy && !this.cfg.agyTargetAdmitted) {
      return { swapped: false, toAccountId: null, reason: AGY_SWAP_GATES_NOT_READY };
    }
    // Reactive selection ranks by quota only: hide the Antigravity rows the gates would refuse.
    const agyAdmits = (a: SubscriptionAccount): boolean => agySwapSelectable([a], '', (x) => this.cfg.agyTargetAdmitted!(x, nowMs)).length === 1;
    const selectable = isAgy ? agySwapSelectable(accounts, exhaustedAccountId, (a) => this.cfg.agyTargetAdmitted!(a, nowMs)) : accounts;

    let next: SubscriptionAccount | null;
    if (isRepair) {
      next = accounts.find((a) => a.id === args.repairTargetAccountId) ?? null;
      if (!next) return { swapped: false, toAccountId: args.repairTargetAccountId!, reason: 'repair-target-not-found' };
      if (next.framework !== framework) return { swapped: false, toAccountId: next.id, reason: 'target-framework-mismatch' };
      if (next.id === exhaustedAccountId) return { swapped: false, toAccountId: next.id, reason: 'repair-target-is-source' };
      const eligible = rankAccounts(accounts, { nowMs, framework, excludeId: exhaustedAccountId, softThresholdPct: Math.min(this.cfg.softThresholdPct ?? 90, 100) }).ranked;
      if (!eligible.some((x) => x.account.id === next!.id && x.tier === 'measured')) {
        return { swapped: false, toAccountId: next.id, reason: 'repair-target-ineligible' };
      }
    } else if (isManual) {
      if (!args.manualBalanceSourceCurrent?.()) return { swapped: false, toAccountId: null, reason: 'manual-balance-source-changed' };
      // Manual authority is the authenticated, explicit opt-in; this is not a quota-wall intent.
      // The route revalidates source identity and supplies only fresh measured eligible targets.
      next = accounts.find((a) => a.id === args.manualBalanceTarget) ?? null;
      const eligible = rankAccounts(accounts, { nowMs, framework: CODEX_CLI_FRAMEWORK, excludeId: exhaustedAccountId, softThresholdPct: Math.min(this.cfg.softThresholdPct ?? 90, 100) }).ranked;
      if (framework !== CODEX_CLI_FRAMEWORK || !next || !eligible.some((x) => x.account.id === next!.id && x.tier === 'measured')) {
        return { swapped: false, toAccountId: next?.id ?? null, reason: 'manual-target-ineligible' };
      }
      // Manual balance picks its target from forecasts, not by the operator naming an account.
      if (this.isPlacementExcluded(next.id)) return { swapped: false, toAccountId: next.id, reason: 'target-placement-excluded' };
    } else if (isProactive) {
      // ── Execute-time revalidation (§3.3, R4-m4) — refuse, never re-select ──
      const at = this.cfg.antiThrash;
      next = accounts.find((a) => a.id === targetAccountId) ?? null;
      if (!next) {
        return { swapped: false, toAccountId: targetAccountId!, reason: 'target-revalidation-failed' };
      }
      if (framework !== undefined && next.framework !== framework) {
        return { swapped: false, toAccountId: next.id, reason: 'target-framework-mismatch' };
      }
      if (this.isPlacementExcluded(next.id)) {
        return { swapped: false, toAccountId: next.id, reason: 'target-placement-excluded' };
      }
      if (at) {
        const k = at.getKnobs();
        const ceiling = k.thresholdPct - k.targetHeadroomPct;
        // 1. Target validity + ceiling (bound 0 + bound 1) on a fresh snapshot.
        if (!at.readingValid(next, nowMs) || bindingUtilization(next.lastQuota) >= ceiling) {
          return { swapped: false, toAccountId: next.id, reason: 'target-revalidation-failed' };
        }
        // 2. Source identity (R3-m3): a reactive swap that completed in the
        // sub-tick window invalidates the intent — never a second kill.
        const current = await at.resolveEffectiveAccountId(
          sessionName,
          args.sourceWasUntagged === true,
          args.sourceTrigger,
        );
        if ((args.sourceWasUntagged === true && current !== exhaustedAccountId) ||
            (args.sourceWasUntagged !== true && current !== null && current !== exhaustedAccountId)) {
          return { swapped: false, toAccountId: next.id, reason: 'intent-stale' };
        }
        // 3. Source condition, fresh: either quota pressure still exists, or
        // the exact owner-relogin-required episode still exists. A repaired
        // login makes the intent stale before the session is killed.
        const source = accounts.find((a) => a.id === exhaustedAccountId);
        if (args.sourceTrigger === 'login-loss') {
          if (!source || !requiresOwnerRelogin(source)) {
            return { swapped: false, toAccountId: next.id, reason: 'intent-stale' };
          }
        } else {
          if (!source || !isLocallyExecutable(source) || !at.readingValid(source, nowMs) || bindingUtilization(source.lastQuota) < k.thresholdPct) {
            return { swapped: false, toAccountId: next.id, reason: 'intent-stale' };
          }
          // 4. Improvement delta, fresh (bound 2 at the actual kill point).
          if (bindingUtilization(source.lastQuota) - bindingUtilization(next.lastQuota) < k.minImprovementPct) {
            return { swapped: false, toAccountId: next.id, reason: 'target-revalidation-failed' };
          }
        }
      }
    } else {
      // ── Reactive semantics (I6), plus the session's model so a Fable session is never moved
      // onto an account whose Fable window is full (2026-12-12) ──
      let sessionModel: string | null = null;
      try { sessionModel = this.cfg.sessionModel?.(sessionName) ?? null; } catch { sessionModel = null; } // @silent-fallback-ok: no model known = today's pick
      next = selectAccount(
        selectable,
        { softThresholdPct: this.cfg.softThresholdPct, nowMs, framework, model: sessionModel, ...this.windowAwareOpts() },
        exhaustedAccountId,
      );
      if (!next) {
        this.cfg.onNoAlternate?.(sessionName, exhaustedAccountId);
        this.cfg.logger?.warn(
          `[QuotaAwareScheduler] ${sessionName}: account ${exhaustedAccountId} at limit, NO eligible alternate — left to existing back-off`,
        );
        return { swapped: false, toAccountId: null, reason: 'no-eligible-alternate' };
      }
    }

    if (isAgy && next.framework === AGY_POOL_FRAMEWORK && !agyAdmits(next)) {
      return { swapped: false, toAccountId: next.id, reason: AGY_SWAP_TARGET_NOT_ADMITTED };
    }
    if (isManual && !args.manualBalanceSourceCurrent?.()) return { swapped: false, toAccountId: next.id, reason: 'manual-balance-source-changed' };
    // Typed from RefreshFn so newSessionName is visible (a narrower local type failed tsc, run-528).
    let refreshOutcome: Awaited<ReturnType<RefreshFn>>;
    try {
      refreshOutcome = await this.cfg.refreshFn({
        sessionName,
        reason: `${isRepair ? 'operator-repair-swap' : isManual ? 'manual-balance-swap' : args.sourceTrigger === 'login-loss' ? 'login-loss-swap' : 'quota-swap'}: ${exhaustedAccountId} → ${next.id}`,
        configHome: next.configHome,
        accountId: next.id,
        callerClass,
        ...(isManual ? { beforeKill: args.manualBalanceSourceCurrent } : {}),
        ...(isRepair && args.force === true ? { force: true as const } : {}),
      });
    } catch (err) {
      // §3.1/§3.6 fix-alongside: reactive execution failures were previously a
      // silent discarded promise — now observed (failed rows, kind 'reactive')
      // before the error propagates exactly as before.
      if (!isProactive && !isManual && !isRepair) {
        this.cfg.antiThrash?.onReactiveFailed?.({
          session: sessionName,
          from: exhaustedAccountId,
          to: next.id,
          errorClass: err instanceof Error ? err.constructor.name : 'Error',
          nowMs,
        });
      }
      throw err;
    }
    const ok = typeof refreshOutcome === 'boolean' ? refreshOutcome : refreshOutcome.ok;
    const code = typeof refreshOutcome === 'boolean' ? undefined : refreshOutcome.code;
    if (!ok) {
      this.cfg.logger?.warn(
        `[QuotaAwareScheduler] ${sessionName}: swap to ${next.id} — refresh reported failure${code ? ` (${code})` : ''}`,
      );
      if (!isProactive && !isManual && !isRepair) {
        if (code === 'rate_limited') {
          // The one state where a session is stranded on a walled account with
          // no further mechanical rescue this window (§3.1 trigger 2).
          this.cfg.antiThrash?.onReactiveRateCapRefusal?.(sessionName, nowMs);
        }
        this.cfg.antiThrash?.onReactiveFailed?.({
          session: sessionName,
          from: exhaustedAccountId,
          to: next.id,
          errorClass: code ?? 'refresh-failed',
          nowMs,
        });
      }
      return { swapped: false, toAccountId: next.id, reason: code ?? 'refresh-failed' };
    }
    // Round 2: report the account the respawn actually runs on (a gated re-place may differ).
    const actualId = typeof refreshOutcome === 'object' && refreshOutcome.accountId ? refreshOutcome.accountId : next.id;
    const replaced = actualId !== next.id;
    const lostConversation = typeof refreshOutcome === 'object' && refreshOutcome.conversationCarried === false;
    const codex = framework === CODEX_CLI_FRAMEWORK;
    const unverified = codex && !lostConversation
      && (replaced || typeof refreshOutcome !== 'object' || refreshOutcome.conversationCarried !== true);
    if (unverified) this.cfg.logger?.warn(`[QuotaAwareScheduler] ${sessionName}: moved to ${actualId}. The Codex thread was not verified.`);
    else if (codex && !lostConversation) this.cfg.logger?.log(`[QuotaAwareScheduler] ${sessionName}: the new session on ${actualId} reported the same Codex thread.`);
    else if (lostConversation) this.cfg.logger?.warn(`[QuotaAwareScheduler] ${sessionName}: restarted on ${actualId} (was ${exhaustedAccountId}) WITHOUT its earlier conversation, which could not be opened there`);
    else this.cfg.logger?.log(
      // Unchecked frameworks keep the old wording; a checked Claude resume says
      // "respawned" until the check proves it came up.
      `[QuotaAwareScheduler] ${sessionName}: ${this.cfg.checkResumed && framework === CLAUDE_CODE_FRAMEWORK ? 'respawned' : 'resumed'} on ${actualId}${replaced ? ` (asked for ${next.id}; the gates placed it on ${actualId})` : ''} (was ${exhaustedAccountId}) ${this.cfg.checkResumed && framework === CLAUDE_CODE_FRAMEWORK ? 'with --resume, checking it comes up' : '— conversation preserved via --resume'}`,
    );
    // swap-verify-resume: a spawned tmux session is not a resumed conversation. On
    // 11 Dec 2026 a resumed CLI exited 20 s after start and the swap had already
    // said "resumed"; nothing restarted it for 43 minutes. Claude Code only: the
    // check reads Claude's pane signals, other frameworks keep today's behavior.
    let resumeCheck: string | undefined;
    if (this.cfg.checkResumed && framework === CLAUDE_CODE_FRAMEWORK) {
      const newName = (typeof refreshOutcome === 'object' && refreshOutcome.newSessionName) || sessionName;
      const verdict = await this.runResumeCheck(newName);
      if (!verdict.ok) {
        this.cfg.logger?.warn(
          `[QuotaAwareScheduler] ${sessionName}: resumed on ${actualId} but the session did not come up (${verdict.detail}${verdict.reading ? `; read again at once: ${verdict.reading}` : ''}) — restoring it`,
        );
        const restored = await this.restoreAfterFailedResume({
          sessionName: newName, exhaustedAccountId, failedAccountId: actualId, framework, detail: verdict.detail, nowMs,
          conversationThere: typeof refreshOutcome === 'object' && refreshOutcome.conversationCarried === true,
        });
        if (!isProactive && !isManual && !isRepair) {
          if (restored.swapped) this.cfg.antiThrash?.onReactiveExecuted?.({ session: sessionName, from: exhaustedAccountId, to: restored.toAccountId ?? actualId, nowMs });
          else this.cfg.antiThrash?.onReactiveFailed?.({ session: sessionName, from: exhaustedAccountId, to: actualId, errorClass: restored.reason, nowMs });
        }
        return restored;
      }
      resumeCheck = verdict.evidence;
      this.cfg.logger?.log(`[QuotaAwareScheduler] ${sessionName}: ${lostConversation ? 'started' : 'resumed'} on ${actualId} — came up (${verdict.evidence})`);
    }
    if (!isProactive && !isManual && !isRepair) {
      this.cfg.antiThrash?.onReactiveExecuted?.({
        session: sessionName,
        from: exhaustedAccountId,
        to: actualId,
        nowMs,
      });
    }
    return {
      swapped: true, toAccountId: actualId, reason: unverified ? 'swapped-resume-unverified' : lostConversation ? SWAPPED_WITHOUT_CONVERSATION : 'swapped-and-resumed',
      ...(replaced ? { replaced: true as const, requestedAccountId: next.id } : {}),
      ...(resumeCheck ? { resumeCheck } : {}),
    };
  }

  private async runResumeCheck(sessionName: string): Promise<{ ok: true; evidence: string } | { ok: false; detail: string; reading?: string }> {
    try {
      return await this.cfg.checkResumed!(sessionName);
    } catch (err) {
      // An unanswerable check is not proof of life: never report success on it.
      return { ok: false, detail: `check-failed: ${err instanceof Error ? err.message : String(err)}` };
    }
  }

  /**
   * swap-verify-resume: the resumed session did not come up. Restart it on the
   * old account with `--resume` when that account is still eligible (locally
   * usable, no owner re-login, below the soft threshold). Else, when the
   * conversation lies in the account that just failed, resume it there ONE more
   * time; only when that fails too, start fresh (no `--resume`) on the best
   * eligible account. Every restart is checked the same way. Only a kept second
   * try is `swapped: true`: the session then runs where the move wanted it.
   */
  private async restoreAfterFailedResume(a: {
    sessionName: string;
    exhaustedAccountId: string;
    failedAccountId: string;
    framework: SubscriptionFramework;
    detail: string;
    nowMs: number;
    /** The conversation file was seen in the failed account. */
    conversationThere: boolean;
  }): Promise<SwapResult> {
    const nowMs = a.nowMs;
    const accounts = this.cfg.listAccounts();
    const opts = { softThresholdPct: this.cfg.softThresholdPct, nowMs, framework: a.framework, ...this.windowAwareOpts() };
    const source = accounts.find((x) => x.id === a.exhaustedAccountId);
    // Resuming on the account the session was already running on puts it back where it was;
    // it is not a new placement, so the exclusion gate applies only to a fresh target.
    const { placementExcluded: _gate, ...sourceOpts } = opts;
    const oldEligible = !!source && !requiresOwnerRelogin(source) && selectAccount([source], sourceOpts) !== null;
    const superseded = (detail: string): SwapResult => {
      this.cfg.logger?.warn(`[QuotaAwareScheduler] ${a.sessionName}: resume failed (${detail}); a live session already took over, left running, nothing restarted`);
      return { swapped: false, toAccountId: null, reason: RESUME_FAILED_SUPERSEDED, resumeCheck: `${detail}; restore: superseded` };
    };
    const failed = !oldEligible && a.conversationThere ? accounts.find((x) => x.id === a.failedAccountId) : undefined;
    if (failed && !requiresOwnerRelogin(failed)) {
      const again = await this.resumeSecondTry(a.sessionName, failed);
      if ('evidence' in again) {
        this.cfg.logger?.log(`[QuotaAwareScheduler] ${a.sessionName}: resumed on ${again.accountId} at the second try, conversation kept (first: ${a.detail})`);
        return { swapped: true, toAccountId: again.accountId, reason: RESUME_SECOND_TRY_KEPT, resumeCheck: `${a.detail}; second try: ${again.evidence}` };
      }
      if (again.why === 'superseded') return superseded(a.detail);
      a = { ...a, sessionName: again.sessionName, detail: `${a.detail}; second try: ${again.why}` };
    }
    const target = oldEligible ? source! : selectAccount(accounts, opts, a.exhaustedAccountId);
    const notRestored = (why: string): SwapResult => {
      this.cfg.logger?.warn(`[QuotaAwareScheduler] ${a.sessionName}: resume failed and the session was NOT restarted (${why})`);
      return { swapped: false, toAccountId: null, reason: RESUME_FAILED_NOT_RESTORED, resumeCheck: `${a.detail}; restore: ${why}` };
    };
    if (!target) return notRestored('no-eligible-account');
    const fresh = !oldEligible;
    let out: Awaited<ReturnType<RefreshFn>>;
    try {
      out = await this.cfg.refreshFn({
        sessionName: a.sessionName,
        reason: `resume-failed-restore: ${a.failedAccountId} → ${target.id}${fresh ? ' (fresh)' : ''}`,
        configHome: target.configHome,
        accountId: target.id,
        // The session is dead or wedged, not working: the work gate's recovery class.
        callerClass: 'recovery',
        restore: true,
        ...(fresh ? { fresh: true } : {}),
      });
    } catch (err) {
      return notRestored(`restart-threw: ${err instanceof Error ? err.message : String(err)}`);
    }
    const ok = typeof out === 'boolean' ? out : out.ok;
    if (!ok && typeof out === 'object' && out.code === 'superseded') return superseded(a.detail);
    if (!ok) return notRestored(typeof out === 'object' && out.code ? out.code : 'restart-failed');
    const name = (typeof out === 'object' && out.newSessionName) || a.sessionName;
    const usedId = (typeof out === 'object' && out.accountId) || target.id;
    const check = await this.runResumeCheck(name);
    if (!check.ok) return notRestored(`restart-did-not-come-up: ${check.detail}`);
    const reason = fresh ? RESUME_FAILED_STARTED_FRESH : RESUME_FAILED_RESTORED_OLD_ACCOUNT;
    this.cfg.logger?.log(`[QuotaAwareScheduler] ${a.sessionName}: resume failed (${a.detail}); ${fresh ? `started fresh on ${usedId}` : `restored on ${usedId}`}`);
    return { swapped: false, toAccountId: usedId, reason, resumeCheck: `${a.detail}; restore: ${check.evidence}` };
  }

  /** Resume the conversation once more on the account whose first resume did not come up. Called once per move. */
  private async resumeSecondTry(sessionName: string, account: SubscriptionAccount): Promise<
    { accountId: string; evidence: string } | { sessionName: string; why: string }
  > {
    try {
      const out = await this.cfg.refreshFn({
        sessionName, reason: `resume-second-try: ${account.id}`, configHome: account.configHome, accountId: account.id,
        callerClass: 'recovery', restore: true,
      });
      const said: Exclude<typeof out, boolean> = typeof out === 'boolean' ? { ok: out } : out;
      if (!said.ok) return { sessionName, why: said.code ?? 'restart-failed' };
      const name = said.newSessionName || sessionName;
      const check = await this.runResumeCheck(name);
      return check.ok ? { accountId: said.accountId || account.id, evidence: check.evidence } : { sessionName: name, why: check.detail };
    } catch (err) {
      // @silent-fallback-ok: a second try that could not start is named in the result, and the fresh start follows as before
      return { sessionName, why: `restart-threw: ${err instanceof Error ? err.message : String(err)}` };
    }
  }
}
