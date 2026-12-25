/**
 * SubscriptionPool — multi-account subscription registry (P1.1).
 *
 * Part of the Subscription & Auth Standard
 * (docs/specs/_drafts/subscription-auth-standard-master-spec.md).
 *
 * The source of truth for "which subscriptions does this operator have, per
 * provider." Each account is a first-class registry entry keyed to its login
 * LOCATION — its per-account config home (e.g. CLAUDE_CONFIG_DIR) — NOT its
 * tokens. This is the load-bearing invariant behind decision 1A
 * ("re-enroll per machine"): because the registry only ever stores the
 * config-home path, a leaked registry file never leaks a credential.
 *
 * Cross-machine account follow-me (WS5.2, docs/specs/ws52-account-follow-me-security.md):
 * the DEFAULT is RE-MINT PER MACHINE (Mechanism B) — each machine drives its OWN
 * operator-approved login and holds its own grant; an OAuth config-home NEVER crosses
 * machines. Only a NON-credential, redacted metadata projection replicates (the
 * `subscription-account-meta` JournalKind — id/nickname/email/provider/framework/status/
 * quota; configHome STRIPPED). Shipping each account's credential blob over E2E secret-sync
 * is Mechanism A — a SEPARATE, per-provider-allowlist, default-OFF path that is REFUSED for
 * Anthropic (its ToS prohibits relocating Claude OAuth tokens). NOT the default; do not
 * conflate the two.
 *
 * Why never tokens: Anthropic prohibits Claude OAuth tokens in non-Claude-Code
 * tools and enforces it. The pool drives each account through its real
 * framework client pointed at that account's config home; instar never extracts
 * a token. Storing only the location keeps that invariant structural.
 *
 * File-backed JSON at `<stateDir>/subscription-pool.json`, atomic tmp+rename
 * writes, optimistic CAS via a per-record `version` field. Mirrors the
 * CommitmentTracker durable-registry pattern (a simpler single-writer form).
 *
 * Ships DARK: nothing instantiates a pool with accounts unless the operator
 * enrolls one. A pool of zero accounts is a no-op — single-account agents are
 * entirely unaffected.
 */

import {
  SUBSCRIPTION_PROVIDERS,
  SUBSCRIPTION_FRAMEWORKS,
  SUBSCRIPTION_STATUSES,
  type SubscriptionProviderValue,
  type SubscriptionFrameworkValue,
  type SubscriptionStatusValue,
  type SubscriptionQuotaSourceValue,
} from './subscriptionEnums.js';
import fs from 'node:fs';
import path from 'node:path';
import type { ComponentHealth } from './types.js';
import type { SubscriptionAccountMetaReplicationEmitter } from './SubscriptionAccountMetaReplicatedStore.js';
import type { IdentityOracle } from './CredentialLocationLedger.js';
import { CODEX_CLI_FRAMEWORK, frameworkHasNoUsageSurface } from './frameworkFacts.js';
import { compareWeeklyReset, resetGroupAnchor, WEEKLY_WINDOW_MS } from './windowAwareChoice.js';
import {
  SubscriptionPoolAuthorityReadError,
  SubscriptionPoolAuthorityStore,
  parseAccountsAuthority,
  readAuthorityFileBounded,
} from './SubscriptionPoolAuthority.js';

// ── Types ─────────────────────────────────────────────────────────

/** Provider behind a subscription (the account's billing identity). */
/**
 * Provider behind a subscription (the account's billing identity).
 * DERIVED from the shared const (round-12): a hand-written union is covariant
 * with the runtime list — it catches a const value missing from the type, never
 * a type value missing from the const, which is the direction that actually
 * failed in rounds 9, 10 and 11.
 */
export type SubscriptionProvider = SubscriptionProviderValue;

/**
 * Framework client that drives a pool account. Every framework, `antigravity-cli`
 * included (antigravity parity, 2026-12-01): N Antigravity accounts sit in the pool
 * exactly like Claude/Codex accounts. Downgrade safety no longer depends on keeping a
 * framework out of the pool — the authority SKIPS (and preserves) a well-formed row
 * whose framework a release does not know, instead of rejecting the whole file
 * (`forwardCompatibleRowNote` below, `ParseAccountsAuthorityOptions`).
 */
export type SubscriptionFramework = SubscriptionFrameworkValue;

/**
 * Account lifecycle status.
 *   active        — usable, login fresh
 *   warming       — being kept warm / refreshing (headless-refresh guard)
 *   rate-limited  — currently at/over a quota window
 *   needs-reauth  — login genuinely failed (refresh token revoked / pw change)
 *   disabled      — operator-disabled; scheduler never selects it
 */
export type SubscriptionAccountStatus = SubscriptionStatusValue;

/**
 * Live per-account quota reading (decision C: hybrid read). Populated by the
 * QuotaPoller in P1.2 — in P1.1 it is just carried metadata (optional).
 */
/** The three quota windows a snapshot can carry. */
export type QuotaWindowKey = 'fiveHour' | 'sevenDay' | 'fable';

/**
 * quota-pacing step 2: how the poller got a window whose `resetsAt` is empty.
 * `idle-live` = a fresh authenticated read (Claude usage endpoint, or
 * `codex-app-server`) reported no window running; `rolled-history` = the empty
 * reset came from rollout history or a degraded fallback.
 */
export type QuotaWindowBasis = 'idle-live' | 'rolled-history';

export interface AccountQuotaSnapshot {
  fiveHour?: { utilizationPct: number; resetsAt: string };
  sevenDay?: { utilizationPct: number; resetsAt: string };
  /**
   * Fable-5 weekly usage window (scope.model.display_name === 'Fable' in the
   * usage API `limits[]`). Same shape as fiveHour/sevenDay so the dashboard
   * renders it with the identical quota bar.
   */
  fable?: { utilizationPct: number; resetsAt: string };
  perModel?: Record<string, number | null>;
  extraUsage?: {
    isEnabled: boolean;
    usedCredits: number;
    monthlyLimit: number;
  };
  /** Which read path produced this snapshot (decision C provenance). */
  source?: SubscriptionQuotaSourceValue;
  measuredAt?: string;
  /**
   * The account produced a usage reading that reports NO window at all (a
   * codex entitlement/credits-only account). Distinct from an absent snapshot,
   * which means we found nothing to read. Display-only: it lets the dashboard
   * name the condition instead of implying a poll is still pending. It never
   * feeds placement, shedding or swap decisions.
   */
  noQuotaWindow?: boolean;
  /**
   * quota-pacing (additive): a Codex rollout reading carried no captured time, so `measuredAt`
   * is the read time and the reading's real age is unknown. Display/telemetry only; stripped
   * from the replicated account projection.
   */
  measuredAtSynthesized?: boolean;
  /**
   * quota-pacing (additive): the provider sent `percent: null` for the Fable window. The
   * `fable.utilizationPct` value is unchanged (0) for existing readers; the history stores null.
   * Stripped from the replicated account projection.
   */
  fableUnknown?: boolean;
  /**
   * quota-pacing step 2 (additive, local only — stripped from the replicated projection):
   * how each window with an empty `resetsAt` was obtained (docs/specs/quota-pacing-account-choice.md §1).
   */
  windowBasis?: Partial<Record<QuotaWindowKey, QuotaWindowBasis>>;
  /** quota-pacing step 2 (local only): the original reset time the poller blanked to `''`. */
  resetsAtBeforeRewrite?: Partial<Record<QuotaWindowKey, string>>;
  /**
   * quota-pacing step 2 (local only): the windows the provider's own response listed, written
   * only when the poller parsed that list. A window missing from it is not offered.
   */
  windowsListed?: QuotaWindowKey[];
  /**
   * CMT-3221 (additive, local only — stripped from the replicated projection): a Codex account's
   * banked reset credits from its live read: the available count with a known expiry, and the
   * expiries as ascending ISO strings. A credit unused by its expiry is lost, so placement treats
   * the first future expiry as an earlier use-by date. Absent when no credit block was read.
   */
  resetCredits?: { available: number; expiresAt: string[] };
  /**
   * antigravity-ai-pro-lane §6.3 (additive): per-model-group windows for a plan that
   * meters model groups separately (Antigravity: `gemini` and `claude-gpt`). The
   * top-level fiveHour/sevenDay carry the primary group only when known; this field
   * carries the full reading, including windows the page could not be read for.
   */
  groups?: Partial<Record<QuotaGroupKey, QuotaGroupReading>>;
}

/** A model group on a plan that meters groups separately (antigravity-ai-pro-lane §6.3). */
export type QuotaGroupKey = 'gemini' | 'claude-gpt';

/** One window of a group: a known reading, or explicitly unknown (never 0 or 100). */
export type QuotaGroupWindow = { utilizationPct: number; resetsAt?: string } | { unknown: true };

export interface QuotaGroupReading {
  fiveHour?: QuotaGroupWindow;
  sevenDay?: QuotaGroupWindow;
}

export interface SubscriptionAccount {
  /** Stable id, charset-clamped to ^[a-z0-9-]+$. */
  id: string;
  /** Operator-facing handle (editable), like a machine nickname. */
  nickname: string;
  /** Account email — the disambiguator across same-org accounts (e.g.
   *  "SageMind - Justin" vs "SageMind - Adriana"). Auto-populated from the
   *  account's own login (oauthAccount.emailAddress) on poll, so the stored email
   *  always reflects which account actually authenticated. NEVER a secret. */
  email: string;
  /** Billing provider. */
  provider: SubscriptionProvider;
  /** Framework client that drives this account. */
  framework: SubscriptionFramework;
  /**
   * The login LOCATION — the per-account config home (CLAUDE_CONFIG_DIR for
   * claude-code). NEVER tokens. This is the swap mechanism: select an account =
   * spawn the framework pointed at this configHome.
   */
  configHome: string;
  /** Lifecycle status. */
  status: SubscriptionAccountStatus;
  /** Last known quota reading (P1.2 populates; optional in P1.1). */
  lastQuota?: AccountQuotaSnapshot | null;
  /** ISO timestamp the account was enrolled. */
  enrolledAt: string;
  /** ISO timestamp the account was last selected for a session. */
  lastUsedAt?: string;
  /**
   * ISO timestamp the poller last silently refreshed this account's access token
   * from its refresh token (P1.2 hardening). Visibility only — lets the dashboard
   * show "token auto-refreshed" so a routine access-token expiry reads as healthy
   * rather than a re-auth event.
   */
  lastRefreshAt?: string;
  /** Local expiry (epoch ms) for which a 429 renewal was already attempted. */
  last429RefreshExpiry?: number;
  /**
   * The credential currently found in this account's labelled slot proved to
   * belong to another pool account. This is first-class operational state:
   * drifted accounts are never capacity-counted or selected as swap targets.
   * It self-closes on the first identity-confirmed poll of the labelled slot.
   */
  identityDrifted?: boolean;
  /** Public, credential-free identity evidence for the active drift episode. */
  identityDrift?: {
    expectedAccountId: string;
    actualAccountId: string;
    actualEmail?: string;
    slot: string;
    detectedAt: string;
    lastConfirmedAt: string;
    repairState: 'planned' | 'dry-run' | 'repairing' | 'owner-relogin-required';
  };
  /**
   * Codex device-limit tripwire (spec codex-device-limit-tripwire §4/§6). Machine-local
   * bookkeeping; never replicated (projectAccountToMeta allowlists it out) and never accepted from
   * the PATCH route. `statusCause` names WHY the account is `needs-reauth`; see
   * isDeviceLimitBenched. All six are cleared by the store whenever a write moves `status` to
   * anything other than `needs-reauth` without setting them itself.
   */
  statusCause?: 'codex-device-limit';
  /** ISO time the account was benched for a suspected device limit. */
  deviceLimitSince?: string;
  /** ISO time of the first device-limit judgement (suspected, not yet benched). */
  deviceLimitSuspectedAt?: string;
  /** ISO time the next scheduled read for a benched account may run (backoff). */
  deviceLimitNextReadAt?: string;
  /** Consecutive refused scheduled reads at the backoff cap (breaker count). */
  deviceLimitRefusedReads?: number;
  /** The breaker tripped: scheduled reads for this benched account stopped. */
  deviceLimitReadsStopped?: boolean;
  /** Monotonic version for optimistic CAS in update(). */
  version: number;
}

/**
 * Benched for a suspected Codex device limit (spec codex-device-limit-tripwire §4). Every reader
 * uses exactly this predicate on the attributed pool record.
 */
export function isDeviceLimitBenched(account: Pick<SubscriptionAccount, 'status' | 'statusCause'>): boolean {
  return account.status === 'needs-reauth' && account.statusCause === 'codex-device-limit';
}

/** True only for the explicit local-login-loss drift episode. Drift of a
 * different kind remains quarantined but does not authorize a session kill. */
export function requiresOwnerRelogin(account: SubscriptionAccount): boolean {
  const drift = account.identityDrift;
  return account.identityDrifted === true && !!drift && (
    drift.repairState === 'owner-relogin-required' ||
    drift.actualAccountId === 'missing-local-login'
  );
}

/**
 * Which accounts may serve as the SIBLING position in the router's failure tail —
 * the same door on a different login, tried before the tail changes door (whose last
 * position is `claude-code`, the main subscription that door exists to protect).
 *
 * Eligibility lives here rather than in the router because the pool owns account
 * state. Three rules, each protecting a bounded gating deadline:
 *
 *  - SAME framework. A Codex session cannot run on a Claude login; a cross-framework
 *    "sibling" is a guaranteed-failed attempt (and would be the very spend we are
 *    avoiding). This mirrors SwapAntiThrash's existing same-framework restriction.
 *  - `active` ONLY. A rate-limited, warming, disabled or needs-reauth account is a
 *    known-bad attempt. Excluding it is not caution, it is correctness: the tail is
 *    trying to find a working answer quickly.
 *  - NOT the account that just failed. Retrying the failing login under a fresh label
 *    spends the deadline on an attempt already known to fail — and, worse, reports it
 *    as a swap, so the logs claim a move that never happened.
 *
 * IDENTIFYING THE FAILED ACCOUNT is the subtle part. A call that named its account is
 * easy (`failedAccountId`). A call that ran on the AMBIENT login is not: the router
 * cannot see which login the child inherited. For those, the caller supplies the
 * ambient home (`ambientConfigHome`) and the match is made on that instead.
 *
 * When NEITHER identifier is available we return nothing rather than guess. A guess is
 * not merely unhelpful here: on a single-account agent every candidate IS the account
 * that just failed, so guessing would reliably re-run the failure — the exact defect
 * the self-exclusion rule exists to prevent.
 *
 * An ambient home matching NO enrolled account is not a failure: the primary ran on an
 * unenrolled login, so every enrolled account is genuinely a different one.
 *
 * Bounded by `limit` (default 1): the tail exists to find an answer, not to walk an
 * entire pool while a gate waits.
 */
export function eligibleSiblingAccounts(
  accounts: readonly SubscriptionAccount[],
  framework: SubscriptionFramework,
  failedAccountId: string | null,
  opts: { ambientConfigHome?: string | null; limit?: number; nowMs?: number } = {},
): Array<{ accountId: string; configHome: string }> {
  const limit = opts.limit ?? 1;
  const ambient = opts.ambientConfigHome;
  const hasAmbient = typeof ambient === 'string' && ambient.length > 0;
  if (!Array.isArray(accounts) || limit <= 0) return [];
  // Neither identifier ⇒ we cannot tell a sibling from the account that just failed.
  if (failedAccountId === null && !hasAmbient) return [];
  const nowMs = opts.nowMs ?? Date.now();
  // The login that just failed, when it is enrolled. Two rows can hold the SAME login
  // under different slots (seen 2026-11-06: ~/.codex and a follow-me slot both justin@);
  // retrying the twin is retrying the failure, so the email is excluded too.
  // A known id is the account that RAN; the ambient home only identifies it when no id is
  // known. When a call ran on a named account, the ambient login never ran and stays a
  // valid sibling — it may be the one healthy login left.
  const excludeAmbient = failedAccountId === null && hasAmbient;
  const failed = accounts.find(
    (a) => !!a && (failedAccountId !== null ? a.id === failedAccountId : a.configHome === ambient),
  );
  const failedEmail = normalizedEmail(failed?.email);
  const eligible = accounts.filter(
    (a) =>
      !!a &&
      a.framework === framework &&
      a.status === 'active' &&
      typeof a.configHome === 'string' &&
      a.configHome.length > 0 &&
      typeof a.id === 'string' &&
      a.id.length > 0 &&
      a.id !== failedAccountId &&
      !(excludeAmbient && a.configHome === ambient) &&
      !(failedEmail !== null && normalizedEmail(a.email) === failedEmail) &&
      // A sibling whose own fresh reading says it is at a usage wall is a known-bad
      // attempt, even though the pool still calls it `active`.
      !accountRoom(a, nowMs).walled,
  );
  return orderByRoom(eligible, nowMs)
    .slice(0, limit)
    .map((a) => ({ accountId: a.id, configHome: a.configHome }));
}

function normalizedEmail(email: unknown): string | null {
  return typeof email === 'string' && email.trim().length > 0 ? email.trim().toLowerCase() : null;
}

/**
 * What an account's last quota reading says about room right now.
 *
 * A window counts only while its reset is still ahead: once `resetsAt` has passed the
 * reading describes a window that no longer exists, so it says nothing (neither walled
 * nor roomy). `usedPct` is the fullest live window, or null when no live window was read.
 */
export function accountRoom(
  a: SubscriptionAccount,
  nowMs: number = Date.now(),
  opts: { model?: string } = {},
): { walled: boolean; usedPct: number | null } {
  // Model-aware room (frontier-design-review-standard §2): asked for a model, an
  // account that is not active has no room for it, and for a Claude Fable model
  // the per-model Fable window is read alongside the account windows.
  if (opts.model !== undefined && a?.status !== 'active') return { walled: true, usedPct: null };
  const q = a?.lastQuota;
  if (!q) return { walled: false, usedPct: null };
  let used: number | null = null;
  let walled = false;
  const windows = [q.fiveHour, q.sevenDay];
  if (opts.model !== undefined && /^claude-fable-/.test(opts.model)) windows.push(q.fable);
  for (const w of windows) {
    if (!w || typeof w.utilizationPct !== 'number' || !Number.isFinite(w.utilizationPct)) continue;
    const reset = Date.parse(w.resetsAt);
    if (Number.isFinite(reset) && reset <= nowMs) continue;
    used = used === null ? w.utilizationPct : Math.max(used, w.utilizationPct);
    if (w.utilizationPct >= 100) walled = true;
  }
  return { walled, usedPct: used };
}

/** Most room first; accounts with no live reading after every measured one. Stable. */
function orderByRoom(accounts: SubscriptionAccount[], nowMs: number): SubscriptionAccount[] {
  return accounts
    .map((a, i) => ({ a, i, used: accountRoom(a, nowMs).usedPct }))
    .sort((x, y) => {
      if (x.used === null && y.used === null) return x.i - y.i;
      if (x.used === null) return 1;
      if (y.used === null) return -1;
      return x.used - y.used || x.i - y.i;
    })
    .map((r) => r.a);
}

/**
 * Which pool account an INTERNAL call (sentinels, gates, extractors) should run under,
 * or null to keep the ambient login.
 *
 * Internal calls used to run only on the machine's ambient login, so when that one login
 * hit its weekly wall every background check failed until it reset, while other enrolled
 * accounts of the same framework sat with room (Mama PC, 2026-11-06 20:49 PST). This picks
 * an eligible account with room. Codex uses the soonest fresh weekly reset first,
 * preserving room order for tied or unknown deadlines. Other frameworks use most room.
 * For Codex only, an account on pace to reach its weekly wall before its reset
 * (weeklyPaceWouldWall) is passed over while another eligible account is not (Codex Dawn
 * SageMind took every internal call, ~515 an hour, at 70% and rising, 2026-12-07).
 * Claude and every other framework keep the room and reset order unchanged.
 *
 * Deliberately conservative: only `active` accounts with a local login and no identity
 * drift, only a live reading below 100% on every window. No such account ⇒ null ⇒ the
 * ambient login, exactly the previous behavior. The framework (and so the model the
 * provider chooses) never changes; only which login of that framework answers.
 */
export function pickInternalCallAccount(
  accounts: readonly SubscriptionAccount[],
  framework: SubscriptionFramework,
  nowMs: number = Date.now(),
): { accountId: string; configHome: string } | null {
  if (!Array.isArray(accounts)) return null;
  const candidates = accounts.filter((a) => {
    if (!a || a.framework !== framework || a.status !== 'active') return false;
    if (!isLocallyExecutable(a) || typeof a.id !== 'string' || a.id.length === 0) return false;
    const room = accountRoom(a, nowMs);
    return !room.walled && room.usedPct !== null;
  });
  // Apply deadline preference only after eligibility; it cannot revive a full account.
  const ordered = orderByRoom(candidates, nowMs);
  const anchor = resetGroupAnchor(ordered, nowMs);
  ordered.sort((a, b) => compareWeeklyReset(a, b, nowMs, anchor));
  // Reset order spends room that would otherwise expire. It must not drive an account
  // into its wall BEFORE that reset: then the room was never going to expire, and the
  // sessions living on that account lose it. Internal calls skip such an account while
  // another eligible one is not on that pace; if every account is, order is unchanged.
  // Codex only: the pace rule was earned on Codex accounts (2026-12-07). Claude internal
  // calls keep the room and reset order they had before it, unchanged.
  const best = framework === CODEX_CLI_FRAMEWORK
    ? ordered.find((a) => !weeklyPaceWouldWall(a, nowMs)) ?? ordered[0]
    : ordered[0];
  return best ? { accountId: best.id, configHome: best.configHome } : null;
}

/** Projected weekly use at the reset, as a percent, at or above which an account is on pace to wall. */
export const WEEKLY_PACE_WALL_PCT = 95;
/** Below this share of the week elapsed, the pace is too early to read and is never acted on. */
const WEEKLY_PACE_MIN_ELAPSED = 0.1;

/**
 * True when an account's weekly reading, spent at its average pace so far this week, is
 * projected to reach WEEKLY_PACE_WALL_PCT (95%) by the time the window resets. An account
 * already at 95% or more is always flagged, even close to its reset: it is skipped only
 * while another eligible account is not flagged, and costs at most its last ~5%. Projected use = used% / share
 * of the week elapsed. Example (Codex Dawn SageMind, Mon 7 Dec 2026 09:53 PST): 70% used
 * with 62 h of 168 left ⇒ 63% elapsed ⇒ ~110% projected ⇒ on pace to wall well
 * before its reset. An account at 70% resetting in 12 h projects ~75%: not on pace.
 *
 * Unknown, passed or too-early readings answer false, so they never move a call.
 */
export function weeklyPaceWouldWall(a: SubscriptionAccount, nowMs: number = Date.now()): boolean {
  const w = a?.lastQuota?.sevenDay;
  if (!w || typeof w.utilizationPct !== 'number' || !Number.isFinite(w.utilizationPct)) return false;
  const reset = Date.parse(w.resetsAt);
  if (!Number.isFinite(reset) || reset <= nowMs) return false;
  const elapsed = 1 - Math.min(WEEKLY_WINDOW_MS, reset - nowMs) / WEEKLY_WINDOW_MS;
  if (elapsed < WEEKLY_PACE_MIN_ELAPSED) return false;
  return w.utilizationPct / elapsed >= WEEKLY_PACE_WALL_PCT;
}

/**
 * WS5.2 §6.2 — "locally executable" predicate. An account is executable on THIS
 * machine iff this machine holds it with a real local `configHome` AND a valid
 * login (status active/warming, never needs-reauth/disabled/rate-limited). A
 * meta-only account replicated in from a peer (no local credential, empty
 * `configHome`) is NOT locally executable and must be invisible to every
 * account-selection / swap-target / placement path — closing the force-mode
 * "use an account I have metadata for but no credential" hole at SELECTION time.
 *
 * This is a pure tightening: every real pool account today carries a non-empty
 * `configHome` (required by `add()`), so this only ever excludes a credential-less
 * meta projection — it never changes selection among genuinely-held accounts.
 */
export function isLocallyExecutable(a: SubscriptionAccount): boolean {
  return (
    typeof a.configHome === 'string' &&
    a.configHome.trim().length > 0 &&
    (a.status === 'active' || a.status === 'warming') &&
    a.identityDrifted !== true
  );
}

interface SubscriptionPoolStore {
  version: 1;
  accounts: StoredSubscriptionAccount[];
  lastModified: string;
}

type StoredSubscriptionAccount = Omit<SubscriptionAccount, 'email'> & { email?: string };

export interface SubscriptionAccountEmailGap {
  accountId: string;
  nickname: string;
  provider: SubscriptionProvider;
  framework: SubscriptionFramework;
  configHome: string;
  status: SubscriptionAccountStatus;
  identityDrifted: boolean;
}

export interface SubscriptionPoolConfig {
  /** Agent stateDir (e.g. `.instar`). The store lives at <stateDir>/subscription-pool.json. */
  stateDir: string;
  /** Persisted MachineIdentityManager id. Omit only in legacy/test compatibility callers. */
  machineId?: string | null;
}

export type SubscriptionPoolAvailabilityReason =
  | 'not-initialized'
  | 'io-read'
  | 'io-stat'
  | 'size-limit'
  | 'row-limit'
  | 'parse'
  | 'root-version'
  | 'root-shape'
  | 'invalid-row'
  | 'duplicate-id'
  | 'machine-identity-unavailable'
  | 'foreign-authority'
  | 'initialization-incomplete'
  | 'missing-after-initialization'
  | 'recovery-conflict';

export interface SubscriptionPoolAvailability {
  state: 'unconfigured' | 'ready' | 'invalid' | 'unavailable';
  reason: SubscriptionPoolAvailabilityReason | null;
  maintenance: 'rollback-cleanup-pending' | null;
}

export interface BoundedSubscriptionAccountScan {
  accounts: SubscriptionAccount[];
  truncated: boolean;
  examined: number;
}

export class SubscriptionPoolUnavailableError extends Error {
  readonly code = 'subscription-pool-unavailable';
  constructor(readonly availability: SubscriptionPoolAvailability) {
    super(`subscription pool authority is ${availability.state}`);
    this.name = 'SubscriptionPoolUnavailableError';
  }
}

export interface SubscriptionPoolMutationResult {
  committed: true;
  cleanupPending: boolean;
}

export class SubscriptionPoolCleanupPendingError extends Error {
  readonly code = 'subscription-pool-cleanup-pending';
  readonly priorCommitMayHaveSucceeded = true;
  readonly recovery = 're-read-and-restart';
  constructor() {
    super('subscription pool rollback cleanup is pending; re-read state and restart before mutating');
    this.name = 'SubscriptionPoolCleanupPendingError';
  }
}

export interface SubscriptionEmailBindingAuthority {
  tenantOf(slot: string): string | null;
  readonly version: number;
}

export class SubscriptionEmailReconciliationBarrier {
  private phase: 'running' | 'complete' | 'degraded' = 'running';
  private unresolved = 0;
  private readonly timedOut = new Set<string>();
  status(): 'running' | 'complete' | 'degraded' { return this.phase; }
  finish(unresolved: number | Array<{ accountId: string; reason: string }>): void {
    const rows = typeof unresolved === 'number' ? null : unresolved;
    this.unresolved = rows?.length ?? unresolved as number;
    this.timedOut.clear();
    for (const row of rows ?? []) {
      if (row.reason === 'reconciliation-timeout') this.timedOut.add(row.accountId);
    }
    this.phase = this.unresolved > 0 ? 'degraded' : 'complete';
  }
  isBlocking(): boolean { return this.phase === 'running'; }
  timedOutAccount(accountId: string): boolean { return this.timedOut.has(accountId); }
  snapshot(): {
    state: 'running' | 'complete' | 'degraded';
    unresolvedCount: number;
    repairRunsFreshProbe: true;
  } {
    return {
      state: this.phase,
      unresolvedCount: this.unresolved,
      repairRunsFreshProbe: true,
    };
  }
}

export interface AddAccountInput {
  id: string;
  nickname: string;
  provider: SubscriptionProvider;
  framework: SubscriptionFramework;
  configHome: string;
  status?: SubscriptionAccountStatus;
  /** Provider-attested identity. Registration callers cannot omit it. */
  email: string;
}

/** Fields an operator may patch. id/provider/enrolledAt/version are immutable here. */
export interface UpdateAccountInput {
  nickname?: string;
  framework?: SubscriptionFramework;
  configHome?: string;
  status?: SubscriptionAccountStatus;
  lastQuota?: AccountQuotaSnapshot | null;
  lastUsedAt?: string;
  lastRefreshAt?: string;
  /** Local expiry (epoch ms) for which a 429 renewal was already attempted. */
  last429RefreshExpiry?: number;
  identityDrifted?: boolean;
  identityDrift?: SubscriptionAccount['identityDrift'] | null;
  /** Device-limit tripwire fields (internal writers only; the PATCH route never forwards them).
   *  `null` removes the field. */
  statusCause?: 'codex-device-limit' | null;
  deviceLimitSince?: string | null;
  deviceLimitSuspectedAt?: string | null;
  deviceLimitNextReadAt?: string | null;
  deviceLimitRefusedReads?: number | null;
  deviceLimitReadsStopped?: boolean | null;
}

const DEVICE_LIMIT_FIELDS = [
  'statusCause',
  'deviceLimitSince',
  'deviceLimitSuspectedAt',
  'deviceLimitNextReadAt',
  'deviceLimitRefusedReads',
  'deviceLimitReadsStopped',
] as const;
type DeviceLimitField = typeof DEVICE_LIMIT_FIELDS[number];
const ISO_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && ISO_TIMESTAMP_RE.test(value) && Number.isFinite(Date.parse(value));
}

const ID_RE = /^[a-z0-9-]+$/;
const PROVIDERS: readonly SubscriptionProvider[] = SUBSCRIPTION_PROVIDERS;
const FRAMEWORKS: readonly SubscriptionFramework[] = SUBSCRIPTION_FRAMEWORKS;
const FORWARD_FRAMEWORK_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/**
 * The forward-compatible row test (Echo's decision 2026-12-01, antigravity parity):
 * a row that is well-formed in every field EXCEPT that its framework (and possibly
 * its provider, which a new framework may bring) is unknown to this release. Such a
 * row is skipped with a logged note and preserved on disk; anything else malformed
 * still rejects the whole file. Returns the note, or null when the row is not a
 * forward-compatible row.
 */
export function forwardCompatibleRowNote(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const a = value as Record<string, unknown>;
  if (typeof a.framework !== 'string' || !FORWARD_FRAMEWORK_RE.test(a.framework)) return null;
  if ((FRAMEWORKS as readonly string[]).includes(a.framework)) return null; // known framework: a real fault
  if (typeof a.id !== 'string' || !ID_RE.test(a.id)) return null;
  if (typeof a.nickname !== 'string' || a.nickname.trim().length === 0) return null;
  if (typeof a.provider !== 'string' || !FORWARD_FRAMEWORK_RE.test(a.provider)) return null;
  if (typeof a.configHome !== 'string' || a.configHome.trim().length === 0) return null;
  if (!STATUSES.includes(a.status as SubscriptionAccountStatus)) return null;
  if (typeof a.enrolledAt !== 'string') return null;
  return `framework '${a.framework}' is not known to this release; row kept on disk, not used`;
}
const STATUSES: readonly SubscriptionAccountStatus[] = SUBSCRIPTION_STATUSES;
const VERIFIED_EMAIL_COMMIT = Symbol('verified-email-commit');
const VERIFIED_ACCOUNT_ADD = Symbol('verified-account-add');
export const MAX_BOUNDED_POOL_SCAN = 4_096;

/** Provider-scoped identity comparison; intentionally does not rewrite aliases. */
export function normalizeSubscriptionEmail(value: unknown): { display: string; key: string } {
  if (typeof value !== 'string') throw new ValidationError('email is required');
  const display = value.trim();
  if (
    !display ||
    display.length > 254 ||
    /[\x00-\x1f\x7f]/.test(display) ||
    display.startsWith('@') ||
    display.endsWith('@') ||
    display.split('@').length !== 2
  ) {
    throw new ValidationError('email must be a valid non-blank provider account email');
  }
  return { display, key: display.toLowerCase() };
}

/**
 * Field names that would smuggle a credential into the registry. Rejected at
 * add()/update() — the registry stores LOCATION, never secrets. This makes the
 * "never store tokens" invariant a structural guard, not a convention.
 */
const FORBIDDEN_CREDENTIAL_FIELDS = [
  'accesstoken',
  'refreshtoken',
  'token',
  'apikey',
  'api_key',
  'credential',
  'credentials',
  'secret',
  'password',
  'oauth',
];

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

/**
 * An add refused by the injected new-framework admission check (e.g. the first
 * antigravity-cli row while a live pool machine runs a release that would reject the
 * whole pool file). A ValidationError, so every enrolment route answers it as a plain
 * 4xx; `code` names the check and `message` is the plain sentence shown to the owner.
 */
export class SubscriptionPoolAdmissionError extends ValidationError {
  constructor(readonly code: string, message: string, readonly detail: Record<string, unknown> = {}) {
    super(message);
  }
}

/**
 * Asked before an account of `framework` is added; `existingOfFramework` counts the rows
 * of that framework already in the pool. Returns null to allow, or a refusal.
 */
export type NewFrameworkAdmission = (
  framework: SubscriptionFramework,
  existingOfFramework: number,
) => { code: string; message: string; detail?: Record<string, unknown> } | null;

export class SubscriptionPool {
  private storePath: string;
  private store: SubscriptionPoolStore;
  private accountIndex = new Map<string, StoredSubscriptionAccount>();
  private authorityStore: SubscriptionPoolAuthorityStore<StoredSubscriptionAccount> | null = null;
  private authorityGeneration: string | null = null;
  private pendingMaintenance: 'rollback-cleanup-pending' | null = null;
  private lastMutationResult: SubscriptionPoolMutationResult = { committed: true, cleanupPending: false };
  private machineIdentityUnavailable = false;
  private availability: SubscriptionPoolAvailability = {
    state: 'unconfigured',
    reason: 'not-initialized',
    maintenance: null,
  };
  /**
   * WS5.2 §6.1a — optional emit seam for cross-machine registry follow-me (metadata only).
   * Wired in server.ts ONLY when `multiMachine.accountFollowMe` resolves enabled; null = no
   * replication (single-machine / dark default). The pool emits a REDACTED projection
   * (projectAccountToMeta strips configHome + every credential field by allowlist) — never the
   * login location, never a token.
   */
  private metaReplication: SubscriptionAccountMetaReplicationEmitter | null = null;
  /**
   * Rows a NEWER release wrote whose framework this release does not know. Never used
   * for anything here; written back unchanged on every persist so an upgrade finds them.
   */
  private skippedRows: unknown[] = [];
  /** The injected admission check for a framework's rows (server wiring; none in tests by default). */
  private newFrameworkAdmission: NewFrameworkAdmission | null = null;
  private readonly loggedSkips = new Set<string>();

  constructor(config: SubscriptionPoolConfig) {
    this.storePath = path.join(config.stateDir, 'subscription-pool.json');
    this.machineIdentityUnavailable = config.machineId === null;
    if (config.machineId) {
      this.authorityStore = new SubscriptionPoolAuthorityStore(
        config.stateDir,
        config.machineId,
        (value): value is StoredSubscriptionAccount => this.isStoredAccount(value),
        forwardCompatibleRowNote,
      );
    }
    this.store = this.load();
    this.rebuildIndex();
  }

  static getContractCapability(): { version: 1 } {
    return { version: 1 };
  }

  getContractCapability(): { version: 1 } {
    return SubscriptionPool.getContractCapability();
  }

  getAvailability(): SubscriptionPoolAvailability {
    return { ...this.availability };
  }

  getLastMutationResult(): SubscriptionPoolMutationResult {
    return { ...this.lastMutationResult };
  }

  /**
   * Install (or clear) the check asked before a row of a framework is added. Injected so
   * this file gains no import (it is a Stage-B closure member).
   */
  setNewFrameworkAdmission(check: NewFrameworkAdmission | null): void {
    this.newFrameworkAdmission = check;
  }

  /** The admission check's answer for adding one more row of `framework` (null = allowed). */
  newFrameworkRefusal(framework: SubscriptionFramework): ReturnType<NewFrameworkAdmission> {
    if (!this.newFrameworkAdmission) return null;
    const existing = this.store.accounts.filter((a) => a.framework === framework).length;
    return this.newFrameworkAdmission(framework, existing);
  }

  /**
   * Move every row of `framework` out of the pool into `file` (a JSON file kept beside
   * the pool, never deleted), so an OLDER release that cannot read such a row can load
   * the pool. The file is written FIRST (merged with anything already held, by id), and
   * only then are the rows removed. No replication delete is emitted: the rows still
   * exist, they are only set aside on this machine. Used before a downgrade
   * (antigravity-ai-pro-lane §6.3); restoreHeldRows puts them back.
   */
  holdRowsOfFramework(framework: string, file: string): { held: number } {
    this.assertAvailable();
    const rows = this.store.accounts.filter((a) => a.framework === framework);
    if (rows.length === 0) return { held: 0 };
    let prior: StoredSubscriptionAccount[] = [];
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as { rows?: unknown; restoredAt?: unknown };
      if (Array.isArray(raw.rows) && raw.restoredAt == null) prior = raw.rows.filter((r) => this.isStoredAccount(r)) as StoredSubscriptionAccount[];
    } catch { /* @silent-fallback-ok — no held file yet (or an unreadable one, replaced below by a complete one) */ }
    const ids = new Set(rows.map((r) => r.id));
    const held = { version: 1, framework, heldAt: new Date().toISOString(), restoredAt: null, rows: [...prior.filter((r) => !ids.has(r.id)), ...rows] };
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(held, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, file);
    const next = this.cloneStore();
    next.accounts = next.accounts.filter((a) => a.framework !== framework);
    this.persist(next);
    this.publish(next);
    return { held: rows.length };
  }

  /**
   * Put back the rows a downgrade set aside (holdRowsOfFramework). A row whose id is
   * already in the pool is left as the pool has it. The file is kept and marked
   * restored (never deleted), so a later boot does not re-add an account removed since.
   */
  restoreHeldRows(file: string): { restored: number } {
    let raw: { rows?: unknown; restoredAt?: unknown } & Record<string, unknown>;
    try {
      raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return { restored: 0 }; // @silent-fallback-ok — nothing held
    }
    if (raw.restoredAt != null || !Array.isArray(raw.rows)) return { restored: 0 };
    this.assertAvailable(true);
    const present = new Set(this.store.accounts.map((a) => a.id));
    const rows = (raw.rows as unknown[]).filter((r): r is StoredSubscriptionAccount =>
      this.isStoredAccount(r) && !present.has((r as StoredSubscriptionAccount).id));
    if (rows.length > 0) {
      const next = this.cloneStore();
      next.accounts.push(...rows.map((r) => structuredClone(r)));
      this.persist(next);
      this.publish(next);
    }
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ ...raw, restoredAt: new Date().toISOString() }, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, file);
    return { restored: rows.length };
  }

  /** The forward-compatible rows this release skipped (id + framework), for diagnostics. */
  getSkippedRows(): Array<{ id: string; framework: string }> {
    return this.skippedRows.map((row) => {
      const r = row as { id?: unknown; framework?: unknown };
      return { id: String(r.id), framework: String(r.framework) };
    });
  }

  private logSkip = (id: string, note: string): void => {
    if (this.loggedSkips.has(id)) return;
    this.loggedSkips.add(id);
    console.warn(`[SubscriptionPool] skipped account ${id}: ${note}`);
  };

  /** Inject the follow-me meta emitter (server.ts, gated behind accountFollowMe). */
  setMetaReplicationEmitter(emitter: SubscriptionAccountMetaReplicationEmitter | null): void {
    this.metaReplication = emitter;
  }

  // ── Reads ────────────────────────────────────────────────────────

  /** All accounts (a shallow copy — callers can't mutate the store). */
  /**
   * One-time migration of the legacy single file `<stateDir>/subscription-pool.json`
   * into this machine's authority store (spec subscription-pool-authority-foundation,
   * `legacy-migrate`). Rows whose configHome does not exist on THIS machine are
   * dropped and reported: the legacy file was shared between machines through the
   * agent home's git repo, so a joined machine inherited another machine's login
   * locations (instar#2122). The witness binds the untouched source bytes.
   *
   * `removeLegacy:false` keeps the source on disk (the caller passes it when the
   * file is git-tracked, since a deletion would propagate to peers that have not
   * migrated). Idempotent: an existing authority or a missing legacy is a no-op.
   */
  migrateLegacyToMachineLocal(opts: { removeLegacy: boolean; homeExists?: (configHome: string) => boolean }):
    | { status: 'already-machine-local' }
    | { status: 'no-legacy' }
    | { status: 'machine-identity-unavailable' }
    | { status: 'migrated'; kept: string[]; dropped: Array<{ id: string; configHome: string }>; legacyRemoved: boolean } {
    if (!this.authorityStore) return { status: 'machine-identity-unavailable' };
    const homeExists = opts.homeExists ?? ((configHome: string) => fs.existsSync(configHome));
    if (this.authorityGeneration !== null) {
      // A crash-recovery rebuild republishes the WHOLE legacy source (the
      // store cannot know the caller's row filter). While the authority still
      // carries the legacy-migrate witness, re-apply the filter here so another
      // machine's homes never stay published under this machine's id.
      if (this.authorityStore.witnessOperation() === 'legacy-migrate') {
        const foreign = this.store.accounts.filter((a) => !homeExists(a.configHome));
        if (foreign.length > 0) {
          const next = this.cloneStore();
          next.accounts = next.accounts.filter((a) => homeExists(a.configHome));
          this.persist(next);
          this.publish(next);
          return { status: 'migrated', kept: next.accounts.map((a) => a.id), dropped: foreign.map((a) => ({ id: a.id, configHome: a.configHome })), legacyRemoved: false };
        }
      }
      return { status: 'already-machine-local' };
    }
    if (!fs.existsSync(this.storePath)) return { status: 'no-legacy' };
    const captured = readAuthorityFileBounded(this.storePath);
    const legacySkipped: unknown[] = [];
    const accounts = parseAccountsAuthority<StoredSubscriptionAccount>(captured, (value): value is StoredSubscriptionAccount => this.isStoredAccount(value), {
      skipRow: forwardCompatibleRowNote, skipped: legacySkipped, onSkip: this.logSkip,
    });
    const kept = accounts.filter((a) => homeExists(a.configHome));
    const dropped = accounts.filter((a) => !homeExists(a.configHome)).map((a) => ({ id: a.id, configHome: a.configHome }));
    // A forward-compatible row follows the same this-machine rule and stays on disk.
    const keptSkipped = legacySkipped.filter((row) => homeExists(String((row as { configHome: string }).configHome)));
    const root = { version: 1, accounts: [...kept, ...keptSkipped], lastModified: new Date().toISOString() };
    const snapshot = this.authorityStore.migrateLegacy(root, { removeLegacy: opts.removeLegacy });
    this.skippedRows = keptSkipped;
    this.authorityGeneration = snapshot.generation;
    this.pendingMaintenance = null;
    this.publish({ version: 1, accounts: snapshot.accounts, lastModified: root.lastModified });
    return { status: 'migrated', kept: kept.map((a) => a.id), dropped, legacyRemoved: opts.removeLegacy && !fs.existsSync(this.storePath) };
  }

  list(): SubscriptionAccount[] {
    this.assertReadable();
    return this.store.accounts
      .filter((a): a is SubscriptionAccount => typeof a.email === 'string' && a.email.trim().length > 0)
      .map((a) => ({ ...a }));
  }

  /** This machine's transcript directories, including disabled or legacy slots with usage history. */
  transcriptHomes(): Array<{ framework: SubscriptionFramework; configHome: string }> {
    this.assertReadable();
    return this.store.accounts
      .filter(a => typeof a.configHome === 'string' && a.configHome.length > 0)
      .map(({ framework, configHome }) => ({ framework, configHome }));
  }

  /** Legacy rows are visible for repair, but never enter normal selectors. */
  listEmailGaps(): SubscriptionAccountEmailGap[] {
    this.assertReadable();
    return this.store.accounts
      .filter((a) => !a.email?.trim())
      .map((a) => ({
        accountId: a.id,
        nickname: a.nickname,
        provider: a.provider,
        framework: a.framework,
        configHome: a.configHome,
        status: a.status,
        identityDrifted: a.identityDrifted === true,
      }));
  }

  /** One account by id, or null. */
  get(id: string): SubscriptionAccount | null {
    this.assertReadable();
    const found = this.accountIndex.get(id);
    return found?.email?.trim() ? { ...found, email: found.email } : null;
  }

  scanAccountsBounded(limit: number = MAX_BOUNDED_POOL_SCAN): BoundedSubscriptionAccountScan {
    this.assertReadable();
    const boundedLimit = Math.max(0, Math.min(Math.floor(limit), MAX_BOUNDED_POOL_SCAN));
    const prefix = this.store.accounts.slice(0, boundedLimit);
    return {
      accounts: prefix
        .filter((account): account is SubscriptionAccount => !!account.email?.trim())
        .map((account) => ({ ...account })),
      truncated: this.store.accounts.length > prefix.length,
      examined: prefix.length,
    };
  }

  /**
   * WS5.2 §6.2 — accounts THIS machine can actually execute against (real local
   * `configHome` + a valid login). The canonical selectable set for the router and
   * every swap/placement path; a credential-less meta projection is excluded.
   */
  locallyExecutable(): SubscriptionAccount[] {
    return this.list().filter(isLocallyExecutable);
  }

  /** Count of accounts. A pool of 0 is the dark/no-op default. */
  size(): number {
    return this.list().length;
  }

  // ── Writes ───────────────────────────────────────────────────────

  /**
   * Add a new account. Throws ValidationError on bad input or duplicate id.
   * `rawExtra` (if provided) is scanned for credential-bearing field names and
   * rejected — the registry never stores tokens.
   */
  [VERIFIED_ACCOUNT_ADD](input: AddAccountInput, rawExtra?: Record<string, unknown>): SubscriptionAccount {
    this.assertAvailable(true);
    this.assertNoCredentialFields(input as unknown as Record<string, unknown>);
    if (rawExtra) this.assertNoCredentialFields(rawExtra);

    const id = (input.id ?? '').trim();
    if (!id) throw new ValidationError('id is required');
    if (!ID_RE.test(id)) {
      throw new ValidationError('id must match ^[a-z0-9-]+$');
    }
    if (this.store.accounts.some((a) => a.id === id) || this.getSkippedRows().some((r) => r.id === id)) {
      throw new ValidationError(`account ${id} already exists`);
    }
    const nickname = (input.nickname ?? '').trim();
    if (!nickname) throw new ValidationError('nickname is required');
    if (!PROVIDERS.includes(input.provider)) {
      throw new ValidationError(`provider must be one of: ${PROVIDERS.join(', ')}`);
    }
    if (!FRAMEWORKS.includes(input.framework)) {
      throw new ValidationError(`framework must be one of: ${FRAMEWORKS.join(', ')}`);
    }
    const admissionRefusal = this.newFrameworkRefusal(input.framework);
    if (admissionRefusal) {
      throw new SubscriptionPoolAdmissionError(admissionRefusal.code, admissionRefusal.message, admissionRefusal.detail ?? {});
    }
    const configHome = (input.configHome ?? '').trim();
    if (!configHome) throw new ValidationError('configHome is required');
    const status = input.status ?? 'active';
    if (!STATUSES.includes(status)) {
      throw new ValidationError(`status must be one of: ${STATUSES.join(', ')}`);
    }

    const email = normalizeSubscriptionEmail(input.email).display;
    const account: SubscriptionAccount = {
      id,
      nickname,
      email,
      provider: input.provider,
      framework: input.framework,
      configHome,
      status,
      lastQuota: null,
      enrolledAt: new Date().toISOString(),
      version: 1,
    };
    const next = this.cloneStore();
    next.accounts.push(account);
    this.persist(next);
    this.publish(next);
    this.metaReplication?.emitPut(account);
    return { ...account };
  }

  /** Test-only fixture seam. Production identity admission is symbol-gated. */
  addFixture(input: AddAccountInput, rawExtra?: Record<string, unknown>): SubscriptionAccount {
    if (process.env.NODE_ENV !== 'test') {
      throw new ValidationError('addFixture is available only in the test environment');
    }
    return this[VERIFIED_ACCOUNT_ADD](input, rawExtra);
  }

  /**
   * Identity-authority commit seam. Only SubscriptionAccountEmailRegistrar,
   * defined in this module, possesses the symbol needed to call it.
   */
  [VERIFIED_EMAIL_COMMIT](
    id: string,
    email: string,
    patch?: Pick<UpdateAccountInput, 'nickname' | 'configHome' | 'status'>,
  ): SubscriptionAccount | null {
    this.assertAvailable();
    const next = this.cloneStore();
    const acct = next.accounts.find((candidate) => candidate.id === id);
    if (!acct) return null;
    acct.email = normalizeSubscriptionEmail(email).display;
    if (patch?.nickname !== undefined) {
      const nickname = patch.nickname.trim();
      if (!nickname) throw new ValidationError('nickname cannot be empty');
      acct.nickname = nickname;
    }
    if (patch?.configHome !== undefined) {
      const configHome = patch.configHome.trim();
      if (!configHome) throw new ValidationError('configHome cannot be empty');
      acct.configHome = configHome;
    }
    if (patch?.status !== undefined) {
      if (!STATUSES.includes(patch.status)) {
        throw new ValidationError(`status must be one of: ${STATUSES.join(', ')}`);
      }
      const priorStatus = acct.status;
      acct.status = patch.status;
      // Enrollment never sets the device-limit fields, so a move off needs-reauth ends any bench.
      this.clearDeviceLimitOnStatusMove(acct, priorStatus, {});
    }
    acct.version += 1;
    this.persist(next);
    this.publish(next);
    this.metaReplication?.emitPut(acct as SubscriptionAccount);
    return { ...acct } as SubscriptionAccount;
  }

  /**
   * Patch a mutable account. Returns the updated account, or null if not found.
   * id/provider/enrolledAt are immutable here; version auto-increments (CAS).
   * Throws ValidationError on bad field values or credential-bearing input.
   */
  update(id: string, patch: UpdateAccountInput, rawExtra?: Record<string, unknown>): SubscriptionAccount | null {
    this.assertAvailable();
    this.assertNoCredentialFields(patch as unknown as Record<string, unknown>);
    if (rawExtra) this.assertNoCredentialFields(rawExtra);

    const existing = this.store.accounts.find((a) => a.id === id);
    if (!existing?.email?.trim()) return null;
    const next = this.cloneStore();
    const acct = next.accounts.find((a) => a.id === id)!;
    if (!acct) return null;
    const priorStatus = acct.status;

    if (patch.nickname !== undefined) {
      const nn = patch.nickname.trim();
      if (!nn) throw new ValidationError('nickname cannot be empty');
      acct.nickname = nn;
    }
    if (patch.framework !== undefined) {
      if (!FRAMEWORKS.includes(patch.framework)) {
        throw new ValidationError(`framework must be one of: ${FRAMEWORKS.join(', ')}`);
      }
      acct.framework = patch.framework;
    }
    if (patch.configHome !== undefined) {
      const ch = patch.configHome.trim();
      if (!ch) throw new ValidationError('configHome cannot be empty');
      acct.configHome = ch;
    }
    if (patch.status !== undefined) {
      if (!STATUSES.includes(patch.status)) {
        throw new ValidationError(`status must be one of: ${STATUSES.join(', ')}`);
      }
      acct.status = patch.status;
    }
    this.applyDeviceLimitPatch(acct, patch);
    if (patch.status !== undefined) this.clearDeviceLimitOnStatusMove(acct, priorStatus, patch);
    if (patch.lastQuota !== undefined) {
      // ROUND-21: a quota snapshot for a framework that exposes NO usage
      // surface is not a reading — there is nothing that could have produced
      // it. This mattered because "grok quota is always unknown, never
      // healthy" was a stated guarantee, and it rested entirely on
      // `lastQuota` staying null: the downstream headroom calculation reads
      // whatever is here and emits a numeric percentage with `degraded:false`,
      // skipping the unknown branch entirely. Since this field was accepted
      // verbatim from an ordinary authenticated write, one PATCH was enough
      // to make an unmeasurable account report full headroom.
      //
      // Refused at the store, not at the route: the route is one caller, and
      // the guarantee has to hold for all of them.
      if (frameworkHasNoUsageSurface(acct.framework)) {
        throw new ValidationError(
          `lastQuota cannot be set for framework '${acct.framework}': it exposes no usage `
            + 'surface, so any quota reading for it is fabricated. Quota stays unknown.',
        );
      }
      acct.lastQuota = patch.lastQuota;
    }
    if (patch.lastUsedAt !== undefined) {
      acct.lastUsedAt = patch.lastUsedAt;
    }
    if (patch.lastRefreshAt !== undefined) {
      acct.lastRefreshAt = patch.lastRefreshAt;
    }
    if (patch.last429RefreshExpiry !== undefined) {
      acct.last429RefreshExpiry = patch.last429RefreshExpiry;
    }
    if (patch.identityDrifted !== undefined) {
      acct.identityDrifted = patch.identityDrifted;
    }
    if (patch.identityDrift !== undefined) {
      if (patch.identityDrift === null) delete acct.identityDrift;
      else acct.identityDrift = { ...patch.identityDrift };
    }

    acct.version += 1;
    this.persist(next);
    this.publish(next);
    // Re-emit on any mutation — a peer must SEE a status/quota change (§6.1a holder stream).
    this.metaReplication?.emitPut(acct as SubscriptionAccount);
    return { ...acct } as SubscriptionAccount;
  }

  /** Remove an account. Returns true if one was removed. */
  remove(id: string): boolean {
    this.assertAvailable();
    const next = this.cloneStore();
    const before = next.accounts.length;
    next.accounts = next.accounts.filter((a) => a.id !== id);
    const removed = next.accounts.length < before;
    if (removed) {
      this.persist(next);
      this.publish(next);
      this.metaReplication?.emitDelete(id, new Date().toISOString());
    }
    return removed;
  }

  // ── Health ───────────────────────────────────────────────────────

  getHealth(): ComponentHealth {
    const total = this.store.accounts.length;
    const usable = this.store.accounts.filter(
      (a) => (a.status === 'active' || a.status === 'warming') && !a.identityDrifted,
    ).length;
    return {
      status: 'healthy',
      message: `${total} account(s), ${usable} usable`,
      lastCheck: new Date().toISOString(),
    };
  }

  // ── Persistence ──────────────────────────────────────────────────

  private assertNoCredentialFields(obj: Record<string, unknown>): void {
    if (!obj || typeof obj !== 'object') return;
    for (const key of Object.keys(obj)) {
      if (FORBIDDEN_CREDENTIAL_FIELDS.includes(key.toLowerCase())) {
        throw new ValidationError(
          `the registry stores login LOCATION, never credentials — field "${key}" is not allowed`,
        );
      }
    }
  }

  private load(): SubscriptionPoolStore {
    if (this.machineIdentityUnavailable) {
      this.availability = {
        state: 'unavailable', reason: 'machine-identity-unavailable', maintenance: null,
      };
      return { version: 1, accounts: [], lastModified: new Date().toISOString() };
    }
    if (this.authorityStore) {
      try {
        const snapshot = this.authorityStore.loadSteadyState();
        if (snapshot) {
          this.skippedRows = this.authorityStore.readSkippedRows(this.logSkip);
          this.authorityGeneration = snapshot.generation;
          this.pendingMaintenance = snapshot.cleanupPending ? 'rollback-cleanup-pending' : null;
          this.availability = {
            state: 'ready', reason: null, maintenance: this.pendingMaintenance,
          };
          return {
            version: 1,
            accounts: snapshot.accounts,
            lastModified: new Date().toISOString(),
          };
        }
      } catch (error) {
        const reason = error instanceof SubscriptionPoolAuthorityReadError ? error.reason : 'io-read';
        this.availability = {
          state: reason === 'io-read' || reason === 'io-stat' ? 'unavailable' : 'invalid',
          reason,
          maintenance: null,
        };
        return { version: 1, accounts: [], lastModified: new Date().toISOString() };
      }
    }
    if (!fs.existsSync(this.storePath)) {
      this.availability = { state: 'unconfigured', reason: 'not-initialized', maintenance: null };
      return { version: 1, accounts: [], lastModified: new Date().toISOString() };
    }
    try {
      const captured = readAuthorityFileBounded(this.storePath);
      const skipped: unknown[] = [];
      const accounts = parseAccountsAuthority<StoredSubscriptionAccount>(captured, (value): value is StoredSubscriptionAccount => this.isStoredAccount(value), {
        skipRow: forwardCompatibleRowNote, skipped, onSkip: this.logSkip,
      });
      this.skippedRows = skipped;
      for (const account of accounts) {
        if (typeof account.version !== 'number') account.version = 1;
      }
      const root = JSON.parse(captured.bytes.toString('utf8')) as SubscriptionPoolStore;
      this.availability = { state: 'ready', reason: null, maintenance: null };
      return { ...root, accounts };
    } catch (error) {
      const reason = error instanceof SubscriptionPoolAuthorityReadError ? error.reason : 'io-read';
      const unavailable = reason === 'io-read' || reason === 'io-stat';
      this.availability = {
        state: unavailable ? 'unavailable' : 'invalid',
        reason,
        maintenance: null,
      };
      return { version: 1, accounts: [], lastModified: new Date().toISOString() };
    }
  }

  private assertAvailable(firstCreate = false): void {
    if (this.pendingMaintenance) throw new SubscriptionPoolCleanupPendingError();
    if (this.availability.state === 'ready') return;
    if (firstCreate && this.availability.state === 'unconfigured') return;
    throw new SubscriptionPoolUnavailableError(this.getAvailability());
  }

  private assertReadable(): void {
    if (this.availability.state === 'ready' || this.availability.state === 'unconfigured') return;
    throw new SubscriptionPoolUnavailableError(this.getAvailability());
  }

  private rebuildIndex(): void {
    this.accountIndex = new Map(this.store.accounts.map((account) => [account.id, account]));
  }

  private publish(next: SubscriptionPoolStore): void {
    this.store = next;
    this.availability = { state: 'ready', reason: null, maintenance: this.pendingMaintenance };
    this.rebuildIndex();
  }

  private cloneStore(): SubscriptionPoolStore {
    return structuredClone(this.store);
  }

  private persist(next: SubscriptionPoolStore): void {
    next.lastModified = new Date().toISOString();
    // Forward-compatible rows ride along unchanged (never in `next`, never in memory).
    const onDisk = this.skippedRows.length
      ? { ...next, accounts: [...next.accounts, ...this.skippedRows] }
      : next;
    // The per-machine authority is the store once it exists (a published
    // generation was loaded), even while a legacy file is still on disk — a
    // legacy copy shared through the agent home's git repo is left in place by
    // the migration, and writing to it again would re-share this machine's
    // homes and diverge from what load() reads (instar#2122).
    if (this.authorityStore && (this.authorityGeneration !== null || !fs.existsSync(this.storePath))) {
      const snapshot = this.authorityGeneration
        ? this.authorityStore.update(this.authorityGeneration, onDisk)
        : this.authorityStore.create(onDisk);
      this.authorityGeneration = snapshot.generation;
      this.pendingMaintenance = snapshot.cleanupPending ? 'rollback-cleanup-pending' : null;
      this.lastMutationResult = { committed: true, cleanupPending: snapshot.cleanupPending };
      return;
    }
    const dir = path.dirname(this.storePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.storePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(onDisk, null, 2) + '\n');
    fs.renameSync(tmpPath, this.storePath);
    this.lastMutationResult = { committed: true, cleanupPending: false };
  }

  /** Validate + apply the device-limit fields of a patch (`null` removes a field). */
  private applyDeviceLimitPatch(acct: StoredSubscriptionAccount, patch: UpdateAccountInput): void {
    if (patch.statusCause !== undefined) {
      if (patch.statusCause !== null && patch.statusCause !== 'codex-device-limit') {
        throw new ValidationError("statusCause must be 'codex-device-limit' or null");
      }
    }
    for (const field of ['deviceLimitSince', 'deviceLimitSuspectedAt', 'deviceLimitNextReadAt'] as const) {
      const value = patch[field];
      if (value !== undefined && value !== null && !isIsoTimestamp(value)) {
        throw new ValidationError(`${field} must be an ISO-8601 timestamp or null`);
      }
    }
    const refused = patch.deviceLimitRefusedReads;
    if (refused !== undefined && refused !== null && !(Number.isSafeInteger(refused) && refused >= 0)) {
      throw new ValidationError('deviceLimitRefusedReads must be a non-negative integer or null');
    }
    const stopped = patch.deviceLimitReadsStopped;
    if (stopped !== undefined && stopped !== null && typeof stopped !== 'boolean') {
      throw new ValidationError('deviceLimitReadsStopped must be a boolean or null');
    }
    const target = acct as unknown as Record<DeviceLimitField, unknown>;
    for (const field of DEVICE_LIMIT_FIELDS) {
      const value = patch[field];
      if (value === undefined) continue;
      if (value === null) delete target[field];
      else target[field] = value;
    }
  }

  /**
   * The one release rule (spec codex-device-limit-tripwire §6): a write that MOVES `status` to
   * anything other than `needs-reauth` clears every device-limit field the same write did not set
   * itself. Both status writers (update() and the enrollment commit) call it, so every writer of
   * `active` ends a bench consistently.
   */
  private clearDeviceLimitOnStatusMove(
    acct: StoredSubscriptionAccount,
    priorStatus: SubscriptionAccountStatus,
    patch: Partial<Record<DeviceLimitField, unknown>>,
  ): void {
    if (acct.status === 'needs-reauth' || acct.status === priorStatus) return;
    const target = acct as unknown as Record<DeviceLimitField, unknown>;
    for (const field of DEVICE_LIMIT_FIELDS) {
      if (patch[field] === undefined) delete target[field];
    }
  }

  private isStoredAccount(value: unknown): value is StoredSubscriptionAccount {
    if (!value || typeof value !== 'object') return false;
    const account = value as Partial<StoredSubscriptionAccount>;
    return typeof account.id === 'string' && ID_RE.test(account.id)
      && typeof account.nickname === 'string' && account.nickname.trim().length > 0
      && PROVIDERS.includes(account.provider as SubscriptionProvider)
      && FRAMEWORKS.includes(account.framework as SubscriptionFramework)
      && typeof account.configHome === 'string' && account.configHome.trim().length > 0
      && STATUSES.includes(account.status as SubscriptionAccountStatus)
      && typeof account.enrolledAt === 'string';
  }
}

/**
 * The sole authority that turns credential identity evidence into a pool email.
 * Generic pool mutation deliberately cannot create, replace, or repair identity.
 */
export class SubscriptionAccountEmailRegistrar {
  constructor(
    private readonly pool: SubscriptionPool,
    private readonly oracle: IdentityOracle,
    private readonly binding?: SubscriptionEmailBindingAuthority,
  ) {}

  async register(
    input: Omit<AddAccountInput, 'email'> & { email?: string },
    rawExtra?: Record<string, unknown>,
  ): Promise<SubscriptionAccount> {
    const identity = await this.oracle.resolveSlotTenant(input.configHome);
    if (identity.unavailable || !identity.email) {
      throw new SubscriptionIdentityError(
        'subscription-account-email-unresolved',
        'The credential slot identity could not be verified. Sign in to that slot, then try again.',
      );
    }
    const attested = normalizeSubscriptionEmail(identity.email);
    if (input.email !== undefined && normalizeSubscriptionEmail(input.email).key !== attested.key) {
      throw new SubscriptionIdentityError(
        'subscription-account-email-mismatch',
        'The supplied email does not match the account signed in at this credential slot.',
      );
    }
    return this.pool[VERIFIED_ACCOUNT_ADD]({ ...input, email: attested.display }, rawExtra);
  }

  completeNewValidated(input: AddAccountInput): SubscriptionAccount {
    return this.pool[VERIFIED_ACCOUNT_ADD](input);
  }

  async repairLegacy(
    accountId: string,
    options: { canCommit?: () => boolean } = {},
  ): Promise<SubscriptionAccount> {
    const gap = this.pool.listEmailGaps().find((candidate) => candidate.accountId === accountId);
    if (!gap) {
      throw new SubscriptionIdentityError(
        'subscription-account-not-found',
        `Subscription account "${accountId}" has no repairable email gap.`,
      );
    }
    if (gap.identityDrifted) {
      throw new SubscriptionIdentityError(
        'identity-drifted',
        `Subscription account "${accountId}" is identity-drifted and cannot be repaired automatically.`,
      );
    }
    if (gap.provider !== 'anthropic' || gap.framework !== 'claude-code') {
      throw new SubscriptionIdentityError(
        'subscription-account-identity-provider-unsupported',
        `Provider identity verification is not supported for ${gap.provider}/${gap.framework}.`,
      );
    }
    const epoch = this.binding?.version;
    if (!this.binding || this.binding.tenantOf(gap.configHome) !== accountId) {
      throw new SubscriptionIdentityError(
        'account-binding-unproven',
        `Subscription account "${accountId}" is not bound to its credential slot.`,
      );
    }
    const identity = await this.oracle.resolveSlotTenant(gap.configHome);
    if (identity.unavailable || !identity.email) {
      throw new SubscriptionIdentityError(
        'identity-oracle-unavailable',
        'The credential slot identity could not be verified.',
      );
    }
    if (this.binding.version !== epoch || this.binding.tenantOf(gap.configHome) !== accountId) {
      throw new SubscriptionIdentityError(
        'account-binding-changed',
        `Subscription account "${accountId}" changed credential binding during repair.`,
      );
    }
    if (options.canCommit && !options.canCommit()) {
      throw new SubscriptionIdentityError(
        'reconciliation-timeout',
        `Subscription account "${accountId}" was not repaired before the reconciliation deadline.`,
      );
    }
    return this.pool[VERIFIED_EMAIL_COMMIT](accountId, identity.email)!;
  }

  /**
   * A completed enrollment has already passed EnrollmentWizard's expected-email
   * validation, so its provider-returned email is credential-attested evidence.
   */
  completeValidated(
    accountId: string,
    email: string,
    patch: Pick<UpdateAccountInput, 'nickname' | 'configHome' | 'status'>,
  ): SubscriptionAccount | null {
    return this.pool[VERIFIED_EMAIL_COMMIT](accountId, email, patch);
  }
}

export class SubscriptionIdentityError extends Error {
  constructor(
    readonly code: 'subscription-account-email-unresolved' | 'subscription-account-email-mismatch' |
      'identity-oracle-unavailable' | 'subscription-account-not-found' | 'identity-drifted' |
      'account-binding-unproven' | 'account-binding-changed' |
      'subscription-account-identity-provider-unsupported' | 'reconciliation-timeout',
    message: string,
  ) {
    super(message);
    this.name = 'SubscriptionIdentityError';
  }
}
