/**
 * ProactiveSwapMonitor — the PRE-LIMIT half of the Subscription & Auth Standard's
 * continuity guarantee (P1.3).
 *
 * The reactive path (`autoSwapOnRateLimit`) only fires AFTER a session hits its
 * account's wall: a RateLimitSentinel escalation on an ACTUAL throttle signal.
 * So a session blips at the wall before recovering — and an UNTAGGED session
 * (one with no `subscriptionAccountId`, e.g. the primary interactive session
 * running on the default config) has nothing for the swap engine to grab, so it
 * just wedges until an operator manually swaps the default login. That is the
 * exact 2026-06-09 failure that motivated this monitor.
 *
 * This monitor moves a session OFF an account BEFORE it walls, at a lag-aware
 * measured threshold below the real limit.
 *
 * ── Anti-thrash brakes (swap-continuity-antithrash §3) ──
 * The 2026-07-02 thrash day (36 executed proactive swaps in 8 waves, repeated
 * kills of six parallel build subagents) proved the bare threshold loop
 * oscillates. When an SwapAntiThrashEngine is wired (`cfg.antiThrash`), every
 * proactive decision runs the brake pipeline at THIS chokepoint:
 * ledger-lost pause → thrash breaker → dwell → validity gate + all-hot →
 * filter→score→verify target selection → reversal refusal. In dryRun the
 * legacy decision path stays byte-identical to v1.3.722 while the engine logs
 * would-refuse rows (the rung-2 soak); live, the engine's verdict binds and
 * UNTAGGED sessions leave the proactive candidate set entirely (Q3 — a
 * background optimizer must never mutate the default-slot binding).
 *
 * ── In-flight work deferral (swap-continuity-antithrash §4) ──
 * When a SwapWorkGate is wired (`cfg.workGate`) and swapContinuity is live, a
 * braked proactive swap whose session is BUSY (mid-turn or carrying live
 * subagents) is DEFERRED — the intent is retried each tick through the FULL
 * brake pipeline (I9), bounded by `deferralCeilingMs`; at the ceiling the
 * intent is DROPPED (the wall wins; the reactive floor exists) and the
 * session enters re-intent backoff. The monitor owns the deferral lifecycle
 * (the gate is a stateless predicate).
 *
 * ── Bounded, non-storming ──
 * Per evaluation: candidates are sorted newest-first and capped per cycle
 * (executed swaps only — deferrals never consume the budget); at most one
 * executed swap per target account per tick (pile-on cap); each swapped
 * session enters dwell (ledger-backed, restart-safe). Near the wall the
 * monitor triggers a fresh poll so a fast burn isn't missed between the
 * low-frequency baseline polls.
 *
 * Gated OFF by default (moving live sessions is real authority — same authority
 * as `autoSwapOnRateLimit`, just an earlier trigger). The decision core is pure
 * (injected deps) so it tests with zero sessions and zero network.
 */

import type { SourceCannotServe, ContinuityState } from './moveContinuity.js';
import { positiveWallReading } from './moveContinuityWiring.js';
import {
  selectAccount,
  accountAtPressure,
  bindingUtilization,
} from './QuotaAwareScheduler.js';
import type { SubscriptionAccount } from './SubscriptionPool.js';
import { isLocallyExecutable, requiresOwnerRelogin } from './SubscriptionPool.js';
import type { SwapAntiThrashEngine, AntiThrashKnobs } from './SwapAntiThrash.js';
import type { WorkProbeResult } from './SwapWorkGate.js';
import { governor, consumeAdmissionToken } from '../monitoring/selfaction/governor.js';
import type { DerivedTarget } from '../monitoring/selfaction/types.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';

/* @self-action-controller: proactive-swap-monitor */
// Unified self-action backpressure (Increment B, OBSERVE-ONLY): every executed
// proactive swap rides the SelfActionGovernor chokepoint ADDITIVELY — none of
// the incident-earned anti-thrash brakes above is removed (retrofit is
// additive at every rung; the tightest bound wins). Observe mode records the
// would-verdict and always allows.
const proactiveSwapGov = governor.for('proactive-swap-monitor');

/** Canonical target derivation for the swap controller: the DESTINATION
 *  account is the anti-ping-pong recurrence identity (A→B→A collapses onto
 *  the per-account ceiling); the legacy path — where the scheduler picks the
 *  destination at execute time — keys on the vacated account (stable, never
 *  a per-incarnation id). */
export function deriveTargetKey(ctx: { targetAccountId?: string; exhaustedAccountId: string }): DerivedTarget {
  return {
    key: `account:${ctx.targetAccountId ?? ctx.exhaustedAccountId}`,
    classId: 'subscription-account',
    keyIsVolatile: false,
  };
}

/** A running, swap-eligible session as the monitor sees it. */
export interface ProactiveSwapSession {
  /** tmux session name (what the swap path keys on). */
  sessionName: string;
  /** The pool account this session is tagged with, or null if untagged
   *  (untagged ⇒ running on the default config ⇒ resolved via the default login). */
  accountId: string | null;
  /** Exact account correlated from the session's real config home when that
   * slot is in an owner-relogin-required episode. */
  loginLossAccountId?: string | null;
  /** False when the existing SessionRefresh funnel cannot route this session
   *  back to a Telegram or Slack conversation. Omitted preserves legacy callers. */
  refreshable?: boolean;
  /** ISO start time — newest-first ordering proxy for "most recently active". */
  startedAt?: string;
}

/** The shape returned by the injected swap (a subset of QuotaAwareScheduler.SwapResult). */
export interface ProactiveSwapOutcome {
  swapped: boolean;
  toAccountId: string | null;
  reason?: string;
  /** Account-move continuity §3: the move waited (nothing stopped). */
  outcome?: 'deferred';
  /** §4: the conversation's continuity on a completed move. */
  continuity?: ContinuityState;
}

/** Account-move continuity §3: a refusal from the pre-stop proof (nothing was stopped). */
function isPlacementRefusal(reason: string | undefined): boolean {
  return !!reason && reason.startsWith('placement-failed:') && reason !== 'placement-failed:busy-at-stop';
}

/** swapContinuity knobs as the monitor consumes them (resolved by the wiring). */
export interface SwapContinuityKnobs {
  enabled: boolean;
  dryRun: boolean;
  deferralCeilingMs: number;
  reactiveGraceMs: number;
  recheckMs: number;
  /**
   * Busy-deferral escalation threshold (measured binding-window %, default
   * 95). When a session's busy episode has already been deferred for a full
   * `deferralCeilingMs` and its source account is at or over this, the
   * proactive intent is no longer dropped: it executes through the
   * reactive-swap class (bounded grace, then the swap proceeds with the
   * mitigation payload) — the same treatment the session gets at the wall
   * itself, one step before the wall. Above 100 disables escalation.
   */
  wallEscalationPct?: number;
}

/** Default for SwapContinuityKnobs.wallEscalationPct. */
export const DEFAULT_WALL_ESCALATION_PCT = 95;

export interface ProactiveSwapMonitorConfig {
  /** Current pool accounts (e.g. () => pool.list()). */
  listAccounts: () => SubscriptionAccount[];
  /** Currently-running, swap-eligible (claude-code) sessions. */
  listRunningSessions: () => ProactiveSwapSession[];
  /** The pool account the DEFAULT config is logged into right now (or null).
   *  Untagged sessions run here; from InUseAccountResolver in production. */
  resolveDefaultAccountId: () => Promise<string | null>;
  /** Performs the actual swap (wraps QuotaAwareScheduler.onQuotaPressure).
   *  When the brakes are LIVE the monitor passes the authoritative
   *  `targetAccountId` through (§3.3 — the checked target IS the executed
   *  target, I1) plus `callerClass: 'proactive-swap'`. */
  swap: (args: {
    sessionName: string;
    exhaustedAccountId: string;
    nowMs: number;
    targetAccountId?: string;
    /** 'reactive-swap' only for a wall-imminent escalation of a busy
     *  deferral (the explicit target still runs proactive revalidation). */
    callerClass?: 'proactive-swap' | 'reactive-swap';
    sourceWasUntagged?: boolean;
    sourceTrigger?: 'quota-pressure' | 'login-loss' | 'degradation';
    /** Account-move continuity §3: a positive wall reading (escalation) or a lost login. */
    sourceCannotServe?: SourceCannotServe;
  }) => Promise<ProactiveSwapOutcome>;
  /** Optional fresh-poll trigger, awaited when an account is in the watch zone. */
  triggerPoll?: () => Promise<unknown>;
  /** Measured binding-window utilization % that triggers a pre-emptive swap. Default 80. */
  thresholdPct?: number;
  /** When an at-risk account is within this many points of the threshold, the
   *  monitor refreshes the poll before deciding (so a fast burn isn't missed
   *  between baseline polls). Default 15 (i.e. watch zone starts at 65%). */
  watchMarginPct?: number;
  /** Max sessions swapped per evaluation cycle (storm guard). Default 3. */
  maxSwapsPerCycle?: number;
  /** Per-session cooldown after a successful swap before it's eligible again.
   *  Default 600000 (10m) — must exceed the swap+restart time. SUBSUMED by
   *  antiThrash dwell when the brakes are live (§9). */
  cooldownMs?: number;
  /** Monitor tick cadence. Default 180000 (3m). */
  tickMs?: number;
  /** Anti-thrash brakes (Piece 1). Knobs read LIVE per tick (§7.1). */
  antiThrash?: {
    engine: SwapAntiThrashEngine;
    getKnobs: () => AntiThrashKnobs;
  };
  /** Login-loss trigger extension. The master switch is dev-gated in wiring;
   * dryRun defaults true and records the exact would-swap without a kill. */
  loginLoss?: {
    enabled: boolean;
    dryRun: boolean;
  };
  /** Q3-safe rescue for an untagged interactive session. It re-points the
   * DEFAULT credential slot and never mutates the session's account binding. */
  defaultSlotRepoint?: {
    enabled: boolean;
    dryRun: boolean;
    setDefaultAccount: (accountId: string) => Promise<{ ok: boolean; outcome?: string; reason?: string }>;
    audit?: (record: Record<string, unknown>) => void;
  };
  /**
   * Degradation trigger: swap off an account that is SLOW or ERRORING, not just
   * one that is full.
   *
   * Quota was never the problem being solved. The observed failure was latency —
   * a trivial call taking ~13s while several checks sat at the 60s ceiling, with
   * the account at 17% of its window. A quota-only trigger cannot see any of that.
   *
   * `readHealth` returns null when it cannot answer honestly (too few samples).
   * Null means UNKNOWN and is treated as NOT degraded — never as a reason to move
   * a live session. Acting on an unknown is how a trigger starts thrashing.
   *
   * Same shape as `loginLoss` above: dark by default, and dryRun records the
   * would-swap without touching a session.
   */
  degradation?: {
    enabled: boolean;
    dryRun: boolean;
    /** p50 latency at or above which an account counts as degrading. */
    p50ThresholdMs: number;
    /** error rate (0..1) at or above which an account counts as degrading. */
    errorRateThreshold: number;
    /** Per-account health, or null when it cannot responsibly answer. */
    readHealth: (accountId: string) => {
      p50LatencyMs: number;
      errorRate: number;
      samples: number;
    } | null;
  };
  /** In-flight work deferral (Piece 2). Knobs read live per evaluation. */
  workGate?: {
    probe: (sessionName: string) => Promise<WorkProbeResult>;
    getContinuity: () => SwapContinuityKnobs;
  };
  /** Injected for tests. */
  now?: () => number;
  logger?: { log: (m: string) => void; warn: (m: string) => void };
}

export interface ProactiveSwapTickResult {
  /** Session names that were actually swapped this pass. */
  swapped: string[];
  /** How many sessions were eligible (at-pressure, has-alternate, off-cooldown). */
  considered: number;
  /** Whether a fresh poll was triggered before the decision (watch zone). */
  refreshed: boolean;
}

interface Candidate {
  sessionName: string;
  /** The effective (resolved) account the session is running under. */
  accountId: string;
  /** Start time in ms (0 when unknown) — recency ordering. */
  startedMs: number;
  /** True when the session carries no tag (resolved via the default slot). */
  untagged: boolean;
  sourceTrigger: 'quota-pressure' | 'login-loss' | 'degradation';
}

interface DeferralEntry {
  firstAtMs: number;
  count: number;
  from: string;
  to: string;
}

/**
 * A session's busy episode on one source account. Unlike a DeferralEntry it
 * SURVIVES the ceiling drop: a session whose turn reads busy for hours (a
 * long-running background shell keeps the turn leg "working") used to cycle
 * defer → 30 min → drop → re-intent backoff → defer at age 0, all night, and
 * walled without ever moving (2026-11-10, fb-f8b946ae-597). The episode keeps
 * the accumulated age so the escalation can see it.
 */
interface BusyEpisode {
  from: string;
  startMs: number;
  /** Escalations already attempted in this episode (bounded to one). */
  escalations: number;
}

export class ProactiveSwapMonitor {
  private readonly cfg: ProactiveSwapMonitorConfig;
  private readonly thresholdPct: number;
  private readonly watchMarginPct: number;
  private readonly maxSwapsPerCycle: number;
  private readonly cooldownMs: number;
  private readonly tickMs: number;
  private readonly now: () => number;
  private readonly logger: { log: (m: string) => void; warn: (m: string) => void };
  /** Last successful-swap timestamp per session (legacy cooldown bookkeeping). */
  private readonly lastSwapAt = new Map<string, number>();
  /** Pending deferred proactive intents (Piece 2 — monitor-owned lifecycle). */
  private readonly deferrals = new Map<string, DeferralEntry>();
  /** Busy episodes per session (accumulate across ceiling drops). */
  private readonly busyEpisodes = new Map<string, BusyEpisode>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private ticking = false;
  private lastResult: ProactiveSwapTickResult | null = null;

  constructor(cfg: ProactiveSwapMonitorConfig) {
    this.cfg = cfg;
    this.thresholdPct = cfg.thresholdPct ?? 80;
    this.watchMarginPct = cfg.watchMarginPct ?? 15;
    this.maxSwapsPerCycle = cfg.maxSwapsPerCycle ?? 3;
    this.cooldownMs = cfg.cooldownMs ?? 600_000;
    this.tickMs = cfg.tickMs ?? 180_000;
    this.now = cfg.now ?? (() => Date.now());
    this.logger = cfg.logger ?? { log: () => {}, warn: () => {} };
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (this.ticking) return; // never overlap ticks
      void this.tick();
    }, this.tickMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** Status for the read route (never throws). Additive `brakes`/`deferrals`
   *  blocks per swap-continuity-antithrash §6.3 (all fields LOCAL-SCOPE). */
  status(): {
    thresholdPct: number;
    watchPct: number;
    maxSwapsPerCycle: number;
    cooldownMs: number;
    tickMs: number;
    running: boolean;
    lastResult: ProactiveSwapTickResult | null;
    antiThrash?: { enabled: boolean; dryRun: boolean };
    loginLoss?: { enabled: boolean; dryRun: boolean };
    defaultSlotRepoint?: { enabled: boolean; dryRun: boolean };
    brakes?: Record<string, unknown>;
    deferrals?: { active: number; sessions: string[] };
  } {
    const base = {
      thresholdPct: this.thresholdPct,
      watchPct: Math.max(0, this.thresholdPct - this.watchMarginPct),
      maxSwapsPerCycle: this.maxSwapsPerCycle,
      cooldownMs: this.cooldownMs,
      tickMs: this.tickMs,
      running: this.timer !== null,
      lastResult: this.lastResult,
    };
    const defaultSlotRepoint = this.cfg.defaultSlotRepoint
      ? { enabled: this.cfg.defaultSlotRepoint.enabled, dryRun: this.cfg.defaultSlotRepoint.dryRun }
      : undefined;
    if (!this.cfg.antiThrash) return { ...base, ...(defaultSlotRepoint ? { defaultSlotRepoint } : {}) };
    const knobs = this.safeKnobs();
    return {
      ...base,
      ...(knobs ? { antiThrash: { enabled: knobs.enabled, dryRun: knobs.dryRun } } : {}),
      ...(this.cfg.loginLoss
        ? { loginLoss: { enabled: this.cfg.loginLoss.enabled, dryRun: this.cfg.loginLoss.dryRun } }
        : {}),
      ...(defaultSlotRepoint ? { defaultSlotRepoint } : {}),
      brakes: this.cfg.antiThrash.engine.status(this.now()),
      deferrals: { active: this.deferrals.size, sessions: [...this.deferrals.keys()] },
    };
  }

  /**
   * One monitor pass: if any at-risk account is in the watch zone, refresh the
   * quota poll first (fresh data near the wall), then evaluate + swap.
   */
  async tick(): Promise<ProactiveSwapTickResult> {
    if (this.ticking) {
      return this.lastResult ?? { swapped: [], considered: 0, refreshed: false };
    }
    this.ticking = true;
    try {
      let refreshed = false;
      if (this.cfg.triggerPoll) {
        const watchPct = Math.max(0, this.thresholdPct - this.watchMarginPct);
        const near = (await this.mapCandidates(watchPct)).length > 0;
        if (near) {
          try {
            await this.cfg.triggerPoll();
            refreshed = true;
          } catch {
            // @silent-fallback-ok: a poll blip just means we decide on prior data
          }
        }
      }
      const evaluated = await this.evaluate();
      const result: ProactiveSwapTickResult = { ...evaluated, refreshed };
      this.lastResult = result;
      return result;
    } finally {
      this.ticking = false;
    }
  }

  /**
   * Pure-ish decision + swap on the CURRENT snapshots (no poll refresh). Exposed
   * for tests and the on-demand check route.
   *
   * With the anti-thrash brakes LIVE the braked pipeline binds; in dryRun (or
   * with no engine wired) the legacy v1.3.722 decision path is byte-identical
   * while the engine (when present) logs would-decisions for the soak.
   */
  async evaluate(): Promise<{ swapped: string[]; considered: number }> {
    const nowMs = this.now();
    const accounts = this.cfg.listAccounts();
    const knobs = this.safeKnobs();
    const engine = this.cfg.antiThrash?.engine ?? null;
    const engineActive = !!(engine && knobs?.enabled);
    const live = !!(engineActive && knobs && !knobs.dryRun);

    if (engine && knobs?.enabled) engine.beginTick(accounts, nowMs, true);
    try {
      await this.evaluateDefaultSlotRepoint(accounts, nowMs);
      if (live && engine && knobs) {
        return await this.evaluateBraked(engine, accounts, nowMs);
      }
      return await this.evaluateLegacy(accounts, nowMs, engineActive ? engine : null);
    } finally {
      if (engine && knobs?.enabled) engine.endTick(nowMs);
    }
  }

  /**
   * Untagged sessions intentionally stay outside normal session swapping (Q3).
   * When one is riding a pressured default login, move the login served by the
   * default slot instead. The target is the eligible same-framework account
   * with the lowest binding utilization — literally the most remaining quota.
   */
  private async evaluateDefaultSlotRepoint(accounts: SubscriptionAccount[], nowMs: number): Promise<void> {
    const feature = this.cfg.defaultSlotRepoint;
    if (!feature?.enabled || !this.cfg.listRunningSessions().some((s) => s.accountId === null)) return;
    let fromId: string | null = null;
    try {
      fromId = await this.cfg.resolveDefaultAccountId();
    } catch {
      return;
    }
    if (!fromId) return;
    const source = accounts.find((a) => a.id === fromId);
    if (!source || !accountAtPressure(source, this.thresholdPct)) return;
    const target = accounts
      .filter((a) =>
        a.id !== source.id &&
        a.framework === source.framework &&
        isLocallyExecutable(a) &&
        a.lastQuota !== null &&
        a.lastQuota !== undefined &&
        bindingUtilization(a.lastQuota) < this.thresholdPct,
      )
      .sort((a, b) => bindingUtilization(a.lastQuota) - bindingUtilization(b.lastQuota) || a.id.localeCompare(b.id))[0];
    if (!target) return;
    const record = {
      event: feature.dryRun ? 'proactive-default-slot-would-repoint' : 'proactive-default-slot-repoint-invoked',
      fromAccountId: source.id,
      toAccountId: target.id,
      fromUtilPct: bindingUtilization(source.lastQuota),
      toUtilPct: bindingUtilization(target.lastQuota),
      nowMs,
      dryRun: feature.dryRun,
    };
    feature.audit?.(record);
    const repointEvidence = { fromAccountId: source.id, toAccountId: target.id, fromUtilPct: record.fromUtilPct, toUtilPct: record.toUtilPct, thresholdPct: this.thresholdPct, dryRun: feature.dryRun };
    // This runs every tick while the pressure lasts: one row per distinct intended flip.
    if (feature.dryRun) featureEvidence.recordAtMostEvery('subscriptionPool.proactiveSwap.defaultSlotRepoint', `would|${source.id}|${target.id}`, 6 * 60 * 60 * 1000, { kind: 'fired', reason: 'would-repoint', context: repointEvidence });
    if (feature.dryRun) {
      this.logger.log(`[ProactiveSwap] default slot would repoint ${source.id} → ${target.id} (${record.fromUtilPct}% → ${record.toUtilPct}%; dry-run; session binding untouched)`);
      return;
    }
    try {
      const result = await feature.setDefaultAccount(target.id);
      feature.audit?.({ event: 'proactive-default-slot-repoint-result', fromAccountId: source.id, toAccountId: target.id, ...result });
      featureEvidence.record('subscriptionPool.proactiveSwap.defaultSlotRepoint', { kind: result.ok ? 'fired' : 'error', reason: result.ok ? 'repointed' : `repoint-refused: ${result.reason ?? result.outcome ?? 'unknown'}`, context: repointEvidence });
      if (result.ok) {
        this.logger.log(`[ProactiveSwap] default slot repointed ${source.id} → ${target.id} (${record.fromUtilPct}% → ${record.toUtilPct}%; session binding untouched)`);
      } else {
        this.logger.warn(`[ProactiveSwap] default slot repoint ${source.id} → ${target.id} refused: ${result.reason ?? result.outcome ?? 'unknown'}`);
      }
    } catch (error) {
      const errorClass = error instanceof Error ? error.constructor.name : 'Error';
      feature.audit?.({ event: 'proactive-default-slot-repoint-error', fromAccountId: source.id, toAccountId: target.id, errorClass });
      featureEvidence.record('subscriptionPool.proactiveSwap.defaultSlotRepoint', { kind: 'error', reason: `repoint-failed: ${errorClass}`, context: repointEvidence });
      this.logger.warn(`[ProactiveSwap] default slot repoint ${source.id} → ${target.id} failed (${errorClass})`);
    }
  }

  /**
   * Is this account measurably degrading right now?
   *
   * False whenever we cannot tell. An unreadable account, a missing reading, or a
   * throwing health source all mean UNKNOWN — and unknown must never move a live
   * session, because the cost of a wrong swap (thrash, a conversation restarted
   * for nothing) exceeds the cost of a late one.
   */
  private isDegraded(accountId: string): boolean {
    const d = this.cfg.degradation;
    if (!d || d.enabled !== true) return false;
    let reading: { p50LatencyMs: number; errorRate: number; samples: number } | null;
    try {
      reading = d.readHealth(accountId);
    } catch {
      /* @silent-fallback-ok: an unreadable gauge is UNKNOWN, never "degraded".
         Swapping on a broken measurement is worse than not swapping. */
      return false;
    }
    if (!reading) return false;
    return (
      reading.p50LatencyMs >= d.p50ThresholdMs || reading.errorRate >= d.errorRateThreshold
    );
  }

  // ── The LIVE braked pipeline (§3 + §4 proactive arm) ─────────────────────
  private async evaluateBraked(
    engine: SwapAntiThrashEngine,
    accounts: SubscriptionAccount[],
    nowMs: number,
  ): Promise<{ swapped: string[]; considered: number }> {
    const byId = new Map(accounts.map((a) => [a.id, a]));
    // Candidate set: refreshable sessions whose effective source (explicit tag
    // or the current default login) carries a valid fresh pressure reading.
    const candidates: Candidate[] = [];
    const currentAccountBySession = new Map<string, string | null>();
    let defaultAccountId: string | null = null;
    try {
      defaultAccountId = await this.cfg.resolveDefaultAccountId();
    } catch {
      defaultAccountId = null; // unknown default source holds safely
    }
    for (const s of this.cfg.listRunningSessions()) {
      if (s.accountId === null) continue; // Q3: never mutate an untagged live session binding
      const effectiveAccountId = s.accountId ?? s.loginLossAccountId ?? defaultAccountId;
      currentAccountBySession.set(s.sessionName, effectiveAccountId);
      if (s.refreshable === false || !effectiveAccountId) continue;
      const acct = byId.get(effectiveAccountId);
      if (!acct) continue;
      const loginLoss = this.cfg.loginLoss?.enabled === true && requiresOwnerRelogin(acct);
      // A degrading account is a reason to move REGARDLESS of how full it is —
      // that is the entire point, since quota was never the problem. It bypasses
      // only SOURCE pressure; target freshness, ceilings and execution-time
      // revalidation all still apply.
      const degraded = !loginLoss && this.isDegraded(effectiveAccountId);
      if (!loginLoss && !degraded && !engine.sourceEligible(acct, nowMs)) continue;
      const startedMs = s.startedAt ? Date.parse(s.startedAt) : NaN;
      candidates.push({
        sessionName: s.sessionName,
        accountId: effectiveAccountId,
        startedMs: Number.isFinite(startedMs) ? startedMs : 0,
        untagged: s.accountId === null,
        sourceTrigger: loginLoss ? 'login-loss' : degraded ? 'degradation' : 'quota-pressure',
      });
    }
    candidates.sort((a, b) => b.startedMs - a.startedMs);

    // Deferral invalidation sweep (I9): an intent whose session's account
    // changed underneath it (a reactive swap moved it), or whose session left
    // candidacy (wave subsided / session gone), is INVALIDATED — never
    // executed as a second kill inside the dwell window.
    for (const [session, d] of [...this.deferrals]) {
      const stillCandidate = candidates.some((c) => c.sessionName === session);
      const currentAcct = currentAccountBySession.get(session);
      if (!stillCandidate || currentAcct !== d.from) {
        engine.recordInvalidated({
          session,
          from: d.from,
          to: d.to,
          nowMs,
          deferralAgeMs: nowMs - d.firstAtMs,
          deferCount: d.count,
        });
        this.deferrals.delete(session);
      }
    }

    // Busy-episode sweep: an episode ends when its session is gone, moved to
    // another account, or its source pressure measurably subsided. Leaving
    // candidacy alone (a stale reading flickering eligibility) does NOT end
    // it — that flicker is exactly how the age used to reset.
    for (const [session, ep] of [...this.busyEpisodes]) {
      const currentAcct = currentAccountBySession.get(session);
      const acct = byId.get(ep.from);
      const subsided = acct?.lastQuota != null && bindingUtilization(acct.lastQuota) < this.thresholdPct;
      if (currentAcct === undefined || currentAcct !== ep.from || subsided) this.busyEpisodes.delete(session);
    }

    const targetsUsedThisTick = new Set<string>();
    const swapped: string[] = [];
    let considered = 0;
    const continuity = this.safeContinuity();

    for (const c of candidates) {
      if (swapped.length >= this.maxSwapsPerCycle) break;
      considered += 1;
      const deferral = this.deferrals.get(c.sessionName);
      const deferralAgeMs = deferral ? nowMs - deferral.firstAtMs : undefined;

      // Full brake pipeline — re-run on every deferred retry too (I9: the
      // intent that finally fires is one that would have been approved fresh).
      const verdict = engine.evaluateIntent({
        session: c.sessionName,
        fromAccountId: c.accountId,
        accounts,
        nowMs,
        targetsUsedThisTick,
        ...(deferralAgeMs !== undefined ? { deferralAgeMs } : {}),
        ...(deferral ? { deferCount: deferral.count } : {}),
        sourceTrigger: c.sourceTrigger,
      });
      if (verdict.action !== 'execute') continue; // refusal rows already written by the engine

      // Set when a busy deferral escalates (wall imminent): the swap runs
      // through the reactive-swap class instead of being dropped.
      let wallEscalation: { episodeAgeMs: number; sourcePct: number; episode: BusyEpisode } | null = null;

      // Piece 2: the work gate (proactive arm — defer, ceiling-drop).
      if (this.cfg.workGate && continuity?.enabled) {
        let probe: WorkProbeResult | null = null;
        try {
          probe = await this.cfg.workGate.probe(c.sessionName);
        } catch {
          // @silent-fallback-ok: probe machinery itself failed → indeterminate,
          // which resolves BUSY (I7) — the swap is DEFERRED, the safe direction;
          // the deferral is recorded on the anti-thrash engine below.
          probe = null;
        }
        const busy = probe ? probe.busy : true;
        // An affirmatively idle probe ends the busy episode: the age that
        // escalation reads is busy-at-every-probe time, never idle time.
        if (!busy) this.busyEpisodes.delete(c.sessionName);
        if (busy) {
          const reason = probe?.reason ?? 'busy-indeterminate';
          const inFlight = { turn: probe?.turnInFlight ?? false, subagents: probe?.subagents?.length ?? 0 };
          const subagentLeg = probe?.subagentLeg ?? 'indeterminate';
          if (continuity.dryRun) {
            // Would-defer (rung-2 soak): log the row, change nothing.
            engine.recordDeferred({
              session: c.sessionName,
              from: c.accountId,
              to: verdict.targetAccountId,
              nowMs,
              reason,
              inFlight,
              subagentLeg,
              deferralAgeMs: 0,
              deferCount: 1,
              dryRun: true,
              rowKind: 'first',
            });
            // fall through to execute (dryRun changes nothing)
          } else {
            const d: DeferralEntry = deferral ?? {
              firstAtMs: nowMs,
              count: 0,
              from: c.accountId,
              to: verdict.targetAccountId,
            };
            d.count += 1;
            d.to = verdict.targetAccountId; // ceiling clock carries across target re-selection (§4.2)
            this.deferrals.set(c.sessionName, d);
            const age = nowMs - d.firstAtMs;
            let ep = this.busyEpisodes.get(c.sessionName);
            if (!ep || ep.from !== c.accountId) {
              // A brand-new deferral starts the episode at its own first
              // sighting; an older deferral that outlived an idle probe (which
              // ended the previous episode) starts a fresh one now.
              ep = { from: c.accountId, startMs: d.count === 1 ? d.firstAtMs : nowMs, escalations: 0 };
              this.busyEpisodes.set(c.sessionName, ep);
            }
            const episodeAgeMs = nowMs - ep.startMs;
            const sourcePct = bindingUtilization(byId.get(c.accountId)?.lastQuota);
            const escalationPct = continuity.wallEscalationPct ?? DEFAULT_WALL_ESCALATION_PCT;
            if (
              c.sourceTrigger === 'quota-pressure' &&
              ep.escalations === 0 &&
              episodeAgeMs >= continuity.deferralCeilingMs &&
              sourcePct >= escalationPct
            ) {
              // Bounded escalation: the session has been busy for a full
              // ceiling and its account is about to wall. Dropping again only
              // hands it to the wall; instead execute now through the
              // reactive-swap class — bounded grace for the work to land,
              // then the swap proceeds with the mitigation payload. Once per
              // episode (counted when the swap is attempted): a failed
              // escalation falls back to the drop path.
              wallEscalation = { episodeAgeMs, sourcePct, episode: ep };
              this.logger.log(
                `[ProactiveSwap] ${c.sessionName}: busy for ${Math.round(episodeAgeMs / 60_000)} min on ${c.accountId} ` +
                  `at ${sourcePct}% (≥${escalationPct}%) — escalating the deferred swap (bounded grace, then mitigations)`,
              );
            } else if (age >= continuity.deferralCeilingMs) {
              // At the ceiling: the wall wins — DROP the intent; the session
              // keeps working and the reactive floor absorbs a genuine wall.
              engine.recordDropped({
                session: c.sessionName,
                from: d.from,
                to: d.to,
                nowMs,
                deferralAgeMs: age,
                deferCount: d.count,
                inFlight,
                subagentLeg,
              });
              this.deferrals.delete(c.sessionName);
            } else if (d.count === 1) {
              // Dedup (§4.2): FIRST row only; the final row is the eventual
              // swapped/dropped/invalidated row carrying deferCount.
              engine.recordDeferred({
                session: c.sessionName,
                from: d.from,
                to: d.to,
                nowMs,
                reason,
                inFlight,
                subagentLeg,
                deferralAgeMs: age,
                deferCount: d.count,
                rowKind: 'first',
              });
            }
            if (!wallEscalation) continue;
          }
        }
      }

      // Execute — the checked target IS the executed target (I1); the
      // scheduler revalidates the WHOLE decision at execute time (§3.3).
      // The trigger stays explicit so login loss bypasses only source pressure,
      // never target freshness, target ceilings, or execution-time safeguards.
      try {
        // Rehearsal for the two extension triggers. Each records the EXACT
        // would-swap — same target the live path would have used — without
        // touching the session, so the decision can be reviewed before any
        // conversation is moved.
        const dryRunTrigger =
          (c.sourceTrigger === 'login-loss' && this.cfg.loginLoss?.dryRun !== false) ||
          (c.sourceTrigger === 'degradation' && this.cfg.degradation?.dryRun !== false);
        if (dryRunTrigger) {
          engine.recordProactiveExecuted({
            session: c.sessionName,
            from: c.accountId,
            to: verdict.targetAccountId,
            nowMs,
            fromUtilPct: verdict.fromUtilPct,
            toUtilPct: verdict.toUtilPct,
            sourceTrigger: c.sourceTrigger,
            dryRun: true,
            ...(c.untagged ? { sourceWasUntagged: true } : {}),
          });
          targetsUsedThisTick.add(verdict.targetAccountId);
          this.logger.log(
            c.sourceTrigger === 'degradation'
              ? `[ProactiveSwap] ${c.sessionName}: would swap off DEGRADING ${c.accountId} → ${verdict.targetAccountId} (dry-run; conversation untouched)`
              : `[ProactiveSwap] ${c.sessionName}: would swap off missing login ${c.accountId} → ${verdict.targetAccountId} (dry-run; conversation untouched)`,
          );
          continue;
        }
        // Self-action backpressure admission (observe-only: always allows).
        // An enforce-mode non-allow stands down this candidate — the pressure
        // condition re-fires on the next tick (level-triggered).
        const swapTarget = deriveTargetKey({ targetAccountId: verdict.targetAccountId, exhaustedAccountId: c.accountId });
        const swapAdmission = await proactiveSwapGov.admit(swapTarget, { incarnation: c.sessionName, lane: 'job' });
        if (swapAdmission.outcome !== 'allow') continue;
        const swapSink = consumeAdmissionToken(swapAdmission.token, 'proactive-swap-monitor', { targetKey: swapTarget.key });
        if (!swapSink.proceed) continue;
        if (wallEscalation) wallEscalation.episode.escalations += 1;
        // Account-move continuity §3: evidence the source cannot serve — a lost login, or for a
        // wall escalation a positive provider reading under 30 minutes old. Degradation and plain
        // quota pressure carry none (the move must be proved).
        const sourceAcct = accounts.find((a) => a.id === c.accountId);
        // observedAt is when the problem was seen (the drift's detection, the wall reading's
        // time), so a session that answered after it no longer counts as unable to serve.
        const isoOrNow = (iso: string | null | undefined): string => {
          const t = iso ? Date.parse(iso) : NaN;
          return Number.isFinite(t) && t <= nowMs ? new Date(t).toISOString() : new Date(nowMs).toISOString();
        };
        const wallReading = wallEscalation ? positiveWallReading(sourceAcct, nowMs) : null;
        const evidence: SourceCannotServe | undefined = c.sourceTrigger === 'login-loss'
          ? { kind: 'login-loss', observedAt: isoOrNow(sourceAcct?.identityDrift?.detectedAt) }
          : wallReading?.holds
            ? { kind: 'usage-wall', observedAt: isoOrNow(wallReading.fetchedAt) }
            : undefined;
        const outcome = await this.cfg.swap({
          sessionName: c.sessionName,
          exhaustedAccountId: c.accountId,
          nowMs,
          targetAccountId: verdict.targetAccountId,
          callerClass: wallEscalation ? 'reactive-swap' : 'proactive-swap',
          ...(c.untagged ? { sourceWasUntagged: true } : {}),
          sourceTrigger: c.sourceTrigger,
          ...(evidence ? { sourceCannotServe: evidence } : {}),
        });
        if (outcome.swapped) {
          engine.recordProactiveExecuted({
            session: c.sessionName,
            from: c.accountId,
            to: outcome.toAccountId ?? verdict.targetAccountId,
            nowMs,
            fromUtilPct: verdict.fromUtilPct,
            toUtilPct: verdict.toUtilPct,
            ...(c.untagged ? { sourceWasUntagged: true } : {}),
            sourceTrigger: c.sourceTrigger,
            ...(wallEscalation
              ? { deferralAgeMs: wallEscalation.episodeAgeMs, deferCount: this.deferrals.get(c.sessionName)?.count ?? 1, wallEscalated: true }
              : deferral ? { deferralAgeMs: nowMs - deferral.firstAtMs, deferCount: deferral.count } : {}),
          });
          this.lastSwapAt.set(c.sessionName, nowMs);
          this.deferrals.delete(c.sessionName);
          this.busyEpisodes.delete(c.sessionName);
          targetsUsedThisTick.add(verdict.targetAccountId);
          swapped.push(c.sessionName);
          this.logger.log(
            `[ProactiveSwap] ${c.sessionName}: proactively swapped off ${c.accountId} → ${outcome.toAccountId ?? verdict.targetAccountId} ` +
              `(${
                c.sourceTrigger === 'login-loss'
                  ? 'local login missing'
                  : c.sourceTrigger === 'degradation'
                    ? 'account measurably degrading'
                    : `account ≥${this.thresholdPct}% measured`
              } — continuity: ${outcome.continuity ?? 'unknown'})`,
          );
        } else if (isPlacementRefusal(outcome.reason)) {
          // Account-move continuity §3: refused before stopping — backoff only, no ledger row.
          engine.noteContinuityRefusal(c.sessionName, nowMs);
          this.logger.warn(`[ProactiveSwap] ${c.sessionName}: move off ${c.accountId} refused before stopping (${outcome.reason}); nothing was stopped`);
        } else if (outcome.outcome === 'deferred' && outcome.reason !== 'placement-failed:busy-at-stop') {
          // A wall escalation without live wall evidence waits; the deferral bookkeeping keeps running.
          this.logger.log(`[ProactiveSwap] ${c.sessionName}: move off ${c.accountId} is waiting (${outcome.reason}); nothing was stopped`);
        } else if (outcome.reason === 'target-revalidation-failed') {
          engine.recordRevalidationRefusal({
            session: c.sessionName,
            from: c.accountId,
            to: verdict.targetAccountId,
            nowMs,
            reason: 'target-revalidation-failed',
          });
        } else if (outcome.reason === 'intent-stale') {
          engine.recordRevalidationRefusal({
            session: c.sessionName,
            from: c.accountId,
            to: verdict.targetAccountId,
            nowMs,
            reason: 'intent-stale',
          });
          this.deferrals.delete(c.sessionName);
        } else if (outcome.reason === 'session-busy' || outcome.reason === 'placement-failed:busy-at-stop') {
          // Funnel-gate race: the SessionRefresh work gate saw busy after our
          // probe. Treat exactly like a busy probe (deferral bookkeeping).
          const d: DeferralEntry = deferral ?? { firstAtMs: nowMs, count: 0, from: c.accountId, to: verdict.targetAccountId };
          d.count += 1;
          this.deferrals.set(c.sessionName, d);
        } else {
          engine.recordExecFailure({
            session: c.sessionName,
            from: c.accountId,
            to: verdict.targetAccountId,
            kind: 'proactive',
            errorClass: outcome.reason ?? 'refresh-failed',
            nowMs,
          });
        }
      } catch (err) {
        // §3.6: a swap execution that THROWS is a failed row + backoff — never
        // a silent every-tick retry.
        engine.recordExecFailure({
          session: c.sessionName,
          from: c.accountId,
          to: verdict.targetAccountId,
          kind: 'proactive',
          errorClass: err instanceof Error ? err.constructor.name : 'Error',
          nowMs,
        });
      }
    }
    return { swapped, considered };
  }

  // ── The legacy v1.3.722 decision path (dark / dryRun — byte-identical) ───
  private async evaluateLegacy(
    accounts: SubscriptionAccount[],
    nowMs: number,
    shadowEngine: SwapAntiThrashEngine | null,
  ): Promise<{ swapped: string[]; considered: number }> {
    const atPressure = await this.mapCandidates(this.thresholdPct);

    const eligible = atPressure.filter((c) => {
      const last = this.lastSwapAt.get(c.sessionName);
      if (last !== undefined && nowMs - last < this.cooldownMs) return false;
      // Only swap when there's an alternate BELOW the proactive threshold — never
      // move a session onto an account that is itself nearly full (anti-thrash).
      const alt = selectAccount(
        accounts,
        {
          softThresholdPct: this.thresholdPct,
          nowMs,
          framework: accounts.find((a) => a.id === c.accountId)?.framework,
        },
        c.accountId,
      );
      return alt !== null;
    });

    // Newest-(re)started first: the interactive session a user is actively in
    // (it just restarted on compaction/recovery) ranks ahead of idle background
    // sessions, so under the per-cycle cap it is rescued first.
    eligible.sort((a, b) => b.startedMs - a.startedMs);

    // Rung-2 dry-run shadow (§10): the engine evaluates the LIVE rule's
    // candidate set (tagged only) and writes would-refuse/would-defer rows —
    // observability with ZERO decision change.
    if (shadowEngine) {
      const shadowTargets = new Set<string>();
      for (const c of atPressure) {
        if (c.untagged) continue; // Q3 — untagged is outside the live candidate set
        try {
          shadowEngine.evaluateIntent({
            session: c.sessionName,
            fromAccountId: c.accountId,
            accounts,
            nowMs,
            targetsUsedThisTick: shadowTargets,
          });
        } catch {
          // @silent-fallback-ok: the shadow must never affect the legacy path
        }
      }
    }

    const toSwap = eligible.slice(0, this.maxSwapsPerCycle);
    const swapped: string[] = [];
    for (const c of toSwap) {
      let outcome: ProactiveSwapOutcome;
      // REHEARSAL, and the safety-critical half of it. The braked pipeline has a
      // dry-run short-circuit; this legacy pipeline is the one that actually runs
      // wherever the anti-thrash brakes are dark or dry-run — i.e. where the
      // degradation trigger ships. Without this guard a "dry-run" trigger would
      // move a live conversation on its very first firing, which is the opposite
      // of what dry-run means.
      if (c.sourceTrigger === 'degradation' && this.cfg.degradation?.dryRun !== false) {
        this.logger.log(
          `[ProactiveSwap] ${c.sessionName}: would swap off DEGRADING ${c.accountId} (dry-run; conversation untouched)`,
        );
        continue;
      }
      try {
        // Self-action backpressure admission (observe-only; legacy path keys
        // on the vacated account — the scheduler picks the destination).
        const legacySwapTarget = deriveTargetKey({ exhaustedAccountId: c.accountId });
        const legacySwapAdmission = await proactiveSwapGov.admit(legacySwapTarget, { incarnation: c.sessionName, lane: 'job' });
        if (legacySwapAdmission.outcome !== 'allow') continue;
        const legacySwapSink = consumeAdmissionToken(legacySwapAdmission.token, 'proactive-swap-monitor', { targetKey: legacySwapTarget.key });
        if (!legacySwapSink.proceed) continue;
        outcome = await this.cfg.swap({
          sessionName: c.sessionName,
          exhaustedAccountId: c.accountId,
          nowMs,
          callerClass: 'proactive-swap',
        });
      } catch (err) {
        // Legacy behavior: retried next cycle (no cooldown set). With the
        // engine present the failure is at least RECORDED (§3.6 observability;
        // decision behavior unchanged in dryRun — no backoff binds here).
        shadowEngine?.recordExecFailure({
          session: c.sessionName,
          from: c.accountId,
          kind: 'proactive',
          errorClass: err instanceof Error ? err.constructor.name : 'Error',
          nowMs,
        });
        continue;
      }
      if (!outcome.swapped && outcome.reason?.startsWith('placement-failed:')) {
        // Account-move continuity §3: refused before stopping — the legacy cooldown, so the
        // monitor does not re-prove every cycle. No ledger row.
        this.lastSwapAt.set(c.sessionName, nowMs);
        this.logger.warn(`[ProactiveSwap] ${c.sessionName}: move off ${c.accountId} refused before stopping (${outcome.reason}); nothing was stopped`);
      }
      if (outcome.swapped) {
        this.lastSwapAt.set(c.sessionName, nowMs);
        swapped.push(c.sessionName);
        shadowEngine?.recordProactiveExecuted({
          session: c.sessionName,
          from: c.accountId,
          to: outcome.toAccountId ?? '',
          nowMs,
          ...(c.untagged ? { defaultAccountChanged: true } : {}),
        });
        this.logger.log(
          `[ProactiveSwap] ${c.sessionName}: pre-emptively swapped off ${c.accountId} → ${outcome.toAccountId} ` +
            `(account ≥${this.thresholdPct}% measured — moved before the wall, continuity: ${outcome.continuity ?? 'unknown'})`,
        );
      }
    }
    return { swapped, considered: eligible.length };
  }

  private safeKnobs(): AntiThrashKnobs | null {
    try {
      return this.cfg.antiThrash?.getKnobs() ?? null;
    } catch {
      // @silent-fallback-ok: a broken knob getter reads as feature-dark (null)
      // — the brakes simply stay out of the path; legacy swap behavior holds.
      return null;
    }
  }

  private safeContinuity(): SwapContinuityKnobs | null {
    try {
      return this.cfg.workGate?.getContinuity() ?? null;
    } catch {
      // @silent-fallback-ok: same feature-dark degrade as safeKnobs above.
      return null;
    }
  }

  /**
   * Map running sessions to candidates whose EFFECTIVE account is at/over minPct.
   * Effective account = the session's tag, else the default-config login (so the
   * untagged interactive session is visible). Resolves the default login once.
   */
  private async mapCandidates(minPct: number): Promise<Candidate[]> {
    const accounts = this.cfg.listAccounts();
    const byId = new Map(accounts.map((a) => [a.id, a]));
    let defaultAcctId: string | null = null;
    try {
      defaultAcctId = await this.cfg.resolveDefaultAccountId();
    } catch {
      defaultAcctId = null; // @silent-fallback-ok: unknown default login → tagged-only
    }
    const out: Candidate[] = [];
    for (const s of this.cfg.listRunningSessions()) {
      if (s.accountId === null) continue; // Q3: default-slot rescue is the only proactive path
      const eff = s.accountId ?? defaultAcctId;
      if (!eff) continue;
      const acct = byId.get(eff);
      if (!acct) continue;
      // The degradation trigger must reach BOTH pipelines. The braked path only
      // runs when the anti-thrash brakes are live; on every install where they
      // are dark or dry-run this legacy path is the one that executes, so wiring
      // only the braked path would have left the trigger silently inert exactly
      // where it ships today.
      const degraded = this.isDegraded(eff);
      if (!degraded && !accountAtPressure(acct, minPct)) continue;
      const startedMs = s.startedAt ? Date.parse(s.startedAt) : NaN;
      out.push({
        sessionName: s.sessionName,
        accountId: eff,
        startedMs: Number.isFinite(startedMs) ? startedMs : 0,
        untagged: s.accountId === null,
        sourceTrigger: degraded ? 'degradation' : 'quota-pressure',
      });
    }
    return out;
  }
}
