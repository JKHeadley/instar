/**
 * GreenPrAutoMerger — the background watcher that merges a green, mergeable,
 * non-held PR this agent authored, surviving session death (Phase 7 becomes
 * machinery, not memory). green-pr-automerge-enforcement R1–R11.
 *
 * Layer 1 (the guarantee). Ticks run ONLY on the multi-machine lease holder;
 * the first tick after acquiring the lease is OBSERVE-ONLY (warm-up: seed hold
 * memory, build the snapshot, read peer latches). At most one merge attempt per
 * tick, single-flight with a liveness guarantee that survives a server restart
 * (the MergeRunner owns the durable in-flight record + orphan reap). Everything
 * that decides "is this change good" already happened upstream; safe-merge
 * re-verifies at act time. Tier-0 supervision — the only discretionary call is
 * hold/candidate status and its failure direction is fail-toward-skip.
 *
 * All I/O is injected (deps) so every decision path is unit-testable without gh,
 * real processes, or a real lease.
 */

import { EventEmitter } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

import {
  type PrSummary,
  type Episode,
  type BreakerState,
  type HoldMemoryEntry,
  classifyCandidate,
  holdReasonOf,
  agentOwnership,
  stuckRedChecks,
  isStackedPr,
  debounceHoldRelease,
  applyOutcome,
  isTransientReadDetail,
  maybeRearm,
  episodeEligible,
  freshBreaker,
  feedBreaker,
  breakerBlocking,
  validateTimeoutInvariant,
} from './greenPrLogic.js';
import type { GuardLatchStore } from './GuardLatchStore.js';
import { mergeDefaults } from '../core/mergeDefaults.js';
import { selectMergeFloor, reviewPrecheckPasses, reviewRequired, type RulesetReviewPolicy } from '../../scripts/local-verify-floor.mjs';
import { OPEN_PR_LIST_MAX_PAGES, OPEN_PR_LIST_PAGE_SIZE } from './greenPrOpenPrList.js';

/** A namespace candidate's head must be unchanged this long before a verify is requested (§2). */
export const VERIFY_HEAD_STABLE_MS = 5 * 60_000;
/** The one required check, as its status is named on GitHub. */
const LOCAL_VERIFY_CHECK = 'instar/local-verify';
/**
 * Automatic verify requests made in one pass, at most. Before its own dedupe and queue check,
 * each ordinary request costs Local Verify three GitHub reads (LocalVerifyService.request:
 * `gh pr view` for the PR, `gh pr view` for its state, then the base branch head through
 * `gh api repos/.../branches/main`), so an unbounded pass cost three reads for every stable
 * ready head without a record, even with the queue full (2026-12-13: 55 extra heads meant
 * 165 reads a pass). Discovery and merge selection are not bounded by this: only the requests.
 */
export const AUTO_VERIFY_REQUESTS_PER_PASS = 3;
/**
 * Most heads one verify-request cycle holds: the listing's own page cap (40 pages of 15), so a
 * complete listing always fits in one cycle and nothing is cut. Stored state never exceeds it.
 */
export const VERIFY_CYCLE_MAX = OPEN_PR_LIST_PAGE_SIZE * OPEN_PR_LIST_MAX_PAGES;

/** One stored cycle slot: a PR and the head that was stable and ready when the cycle began. */
export interface VerifyCycleSlot { pr: number; head: string }

/**
 * The stored cycle, or an empty one: anything malformed (including the r1 cursor's state, or a
 * hand-edited file) starts a fresh cycle instead of throwing. Duplicates are dropped and the
 * result never exceeds VERIFY_CYCLE_MAX.
 */
export function parseVerifyCycle(raw: unknown): VerifyCycleSlot[] {
  if (!Array.isArray(raw)) return [];
  const out: VerifyCycleSlot[] = [];
  const seen = new Set<number>();
  for (const e of raw) {
    if (out.length >= VERIFY_CYCLE_MAX) break;
    if (!e || typeof e !== 'object') continue;
    const { pr, head } = e as { pr?: unknown; head?: unknown };
    if (typeof pr !== 'number' || !Number.isSafeInteger(pr) || pr < 1 || typeof head !== 'string' || !head || seen.has(pr)) continue;
    seen.add(pr);
    out.push({ pr, head });
  }
  return out;
}

/**
 * Which stable ready heads get this pass's automatic verify requests (at most
 * AUTO_VERIFY_REQUESTS_PER_PASS), from a finite cycle rather than a moving cursor.
 *
 * - A cycle is a snapshot of the ready heads, in readiness order, taken when the previous cycle
 *   is used up (mid-pass too, so the budget is not wasted). Heads that become ready during a
 *   cycle, wherever they sort, wait for the next snapshot: later arrivals can never keep an
 *   earlier head from its turn, and every cycle ends.
 * - Each slot is consumed once, before its request, whatever the answer.
 * - `ready` is this pass's freshly computed eligibility: a slot whose PR is no longer ready, or
 *   whose head moved, is skipped and dropped without spending the budget (the new head joins
 *   the next cycle once it is stable again).
 * - A head is never requested twice in one pass: when a new cycle starts mid-pass, heads served
 *   earlier in the same pass go to its end, and the pass stops on reaching one.
 * - At most one new cycle starts a pass, and its size is capped at VERIFY_CYCLE_MAX.
 *
 * So a head that is ready and stays ready is requested within the rest of the current cycle
 * plus its place in the next one: at most ceil(C1 / 3) + ceil(C2 / 3) passes for cycle sizes
 * C1, C2 (each at most VERIFY_CYCLE_MAX), however the other heads churn.
 */
export function nextVerifySlots<T extends { number: number; headRefOid: string }>(
  ready: readonly T[],
  stored: unknown,
): { picks: T[]; cycle: VerifyCycleSlot[]; startedCycle: boolean } {
  const byPr = new Map(ready.map((p) => [p.number, p] as const));
  let cycle = parseVerifyCycle(stored);
  const picks: T[] = [];
  const served = new Set<number>();
  let startedCycle = false;
  while (picks.length < AUTO_VERIFY_REQUESTS_PER_PASS) {
    if (cycle.length === 0) {
      if (startedCycle) break;
      startedCycle = true;
      const order = [...ready.filter((p) => !served.has(p.number)), ...ready.filter((p) => served.has(p.number))];
      cycle = order.slice(0, VERIFY_CYCLE_MAX).map((p) => ({ pr: p.number, head: p.headRefOid }));
      continue;
    }
    const slot = cycle[0];
    const pr = byPr.get(slot.pr);
    if (!pr || pr.headRefOid !== slot.head) { cycle.shift(); continue; }
    if (served.has(pr.number)) break;
    cycle.shift();
    served.add(pr.number);
    picks.push(pr);
  }
  return { picks, cycle, startedCycle };
}

/** The one attention line while an unresolved merge-attempt orphan blocks new merges. */
export const ORPHAN_UNRESOLVED_LINE = 'Auto-merge is paused: an earlier merge attempt\'s process is still running and I could not confirm it is mine, so I will not start another or kill it. It resumes by itself once that process exits.';

/** Why a hold marker did not land: the gh step that failed, its exit code and a locally written status label (never gh output). */
export interface HoldMarkerFailure {
  applied: false;
  step: 'read-title' | 'parse-title' | 'edit-title';
  detail: string;
}

/**
 * The local-verify view the watcher reads (local-verify-merge-authority §2/§3),
 * late-bound because the service is built after the watcher. Every read that
 * throws or answers null is treated as unmeasurable: the floor reads as
 * `actions` for candidacy, and no verify is requested.
 */
export interface LocalVerifyHook {
  effectiveFloor(): 'local' | 'actions' | null;
  mainHealth(): 'healthy' | 'main-suspect' | 'main-red' | null;
  hasRecord(pr: number, headSha: string, baseRefName: string): boolean;
  observeGithubHead?(pr: number, head: string): void;
  /** `onUnknownMain`: asked although `main` is not healthy, because nothing red is known of it (mainOnlyUnknown). */
  requestVerify(pr: number, onUnknownMain?: { head: string; base: string }): Promise<unknown>;
  /** What stands behind `mainHealth` (see mainOnlyUnknown). Absent ⇒ a suspect `main` requests nothing. */
  mainState?(): { state: string; redHead: string | null; reason: string | null };
  /** The one rule for a suspect or red `main` (statusProjection.admittedOnUnhealthyMain). */
  admittedOnUnhealthyMain(pr: number, headSha: string, baseRefName: string): boolean;
  /** A hold in the verify queue. It stops both landing routes, like the title marker. */
  isHeldByOperator(pr: number): boolean;
  /**
   * `monitoring.localVerify.postStatuses`, read live. When it reads false the
   * local-verify side is in dry-run, so the actions→local disarm is only logged
   * (`would-disarm`) and the floor transition is not recorded — the real disarm
   * happens once posting is live. Absent ⇒ live (today's behaviour).
   */
  postStatuses?(): boolean;
}

/**
 * An exact merge hand-off target. `proof` names the base proof the caller carries
 * (`current-base`: the record was verified on live main; `stacked`: a stacked-tree proof),
 * so a failed read is labeled for the proof actually held. Absent ⇒ stacked labels (legacy).
 */
export interface HandoffTarget { pr: number; head: string; expectedBaseSha?: string; proof?: 'current-base' | 'stacked' }

/**
 * Pure: why a current-main hand-off is refused after its exact reads, or null. A thrown PR
 * read never reaches here (`handoff-read-failed`). `null` target = GitHub answered the PR is
 * absent or not an eligible open PR to main (verified, not transient). A row for another PR or
 * without a valid head is malformed (transient). An unreadable main is not a moved main.
 */
export function currentBaseHandoffRefusal(target: PrSummary | null, pr: number, expectedBaseSha: string,
  actualMainSha: string | null | undefined): string | null {
  if (!target) return 'current-base-pr-absent';
  if (target.number !== pr || typeof target.headRefOid !== 'string' || !/^[0-9a-f]{40}$/i.test(target.headRefOid)) return 'current-base-pr-unreadable';
  if (target.baseRefName !== 'main') return 'current-base-pr-not-main';
  if (!actualMainSha || !/^[0-9a-f]{40}$/i.test(actualMainSha)) return 'current-base-main-unreadable';
  if (actualMainSha !== expectedBaseSha) return 'current-base-moved';
  return null;
}

/** The arguments a merge attempt is launched with. */
export interface MergeAttempt {
  pr: number;
  headRefOid: string;
  repo: string;
  /** Base pinned by the stacked-tree proof; safe-merge re-reads it at act time. */
  expectedBaseSha?: string;
  /**
   * Per-attempt strategy override (local-verify-merge-authority §2): the local
   * floor always merges with `sync` (neither --auto nor --admin), whatever the
   * configured mergeStrategy.
   */
  strategy?: 'sync';
}

/** The classified result of a merge attempt (from the MergeRunner). */
export interface MergeRunResult {
  /**
   * safe-merge's classified result slug, e.g. merged / armed / refused:* /
   * error:* / already-merged / closed. `armed` (mergerunner-auto-arm-handoff)
   * is terminal-success-PENDING: GitHub native auto-merge is armed and now
   * owns the merge — confirmed later by the reconciliation tick, NOT here.
   */
  outcome: string;
  /**
   * safe-merge's reasons for a refusal as FIXED codes (MergeRunner
   * classifyResultProblem), never its free text, which can carry error or
   * configuration text. Absent when the line carried none. Recorded on the
   * audit row with the head they were judged on, so a refusal such as
   * `refused:verify-record-unmeasurable` names which check could not be read.
   */
  reasons?: string[];
  /** Fixed, scrubbed category for an unreadable CI-context check, never free text. */
  detail?: string;
  /** How long the merge step ran (record only). */
  elapsedMs?: number;
  /** A fixed category when the attempt did not merge or arm (MergeRunner mergeFailureCategory), never free text. */
  failureCategory?: string;
  /**
   * How a surviving in-flight record from an EARLIER attempt was resolved at
   * the start of this run (e.g. reaped-open, merged-by-other,
   * orphan-presumed-foreign, orphan-reap-incomplete). Absent when there was none.
   */
  priorRecord?: string;
  /**
   * True only when an INDEPENDENT gh pr view confirmed MERGED (B10). ALWAYS
   * false for `armed` BY DESIGN — the merge has not landed at arm time, so an
   * independent confirm at arm time is meaningless. `confirmedMerged:false` is
   * CORRECT and EXPECTED for `armed`, NOT a B10 violation (the B10 rewrite line
   * in act() is gated on outcome === 'merged' and MUST NOT touch `armed`).
   */
  confirmedMerged: boolean;
  /**
   * For an `armed` outcome: the head sha GitHub auto-merge was armed against
   * (the `--match-head-commit` we passed). Carried so the episode stamps
   * `armedHead` and reconciliation can compare it to the PR's final head.
   */
  armedHead?: string;
  /** fix-classification §2: for `deferred:rate-limited`, GitHub's reported reset time (ms), when known. */
  retryAt?: number;
  /** Set when the watcher hard-killed the child at the deadline. */
  deadlineKilled?: boolean;
}

/**
 * What one act() answered: a real terminal action or not, the classified outcome / skip
 * reason, and — only when THIS call spawned an attempt — the owned `settle` that releases a
 * waiting hand-off. Owned, never a shared field: an overlapping tick that did not spawn
 * has nothing to release, so it can neither free a waiter early nor drop the real release.
 */
interface ActResult { acted: boolean; outcome: string | null; detail?: string; settle?: () => void }

/**
 * The act-path engine (Step 4): probes the safe-merge contract, records a
 * durable in-flight attempt, spawns safe-merge in its own process group, hard-
 * kills at the deadline, and independently confirms the merge. Injected so the
 * orchestrator is testable; the real one lives in MergeRunner.ts.
 */
export interface MergeRunner {
  /** Probe `safe-merge --capabilities`; false → refuse to drive a legacy script. */
  probeContract(): Promise<{ ok: boolean; version?: number }>;
  /** Run one merge attempt to completion (or deadline-kill). */
  run(attempt: MergeAttempt): Promise<MergeRunResult>;
  /** Reap any surviving orphan from a prior crash; re-verify PR state. Boot/warm-up only. */
  reapOrphan(): Promise<{ reaped: boolean; outcome?: string }>;
}

/**
 * Which changed files a CODEOWNERS rule owns (read at runtime from the base branch).
 * Those PRs wait for GitHub's code-owner review: the operator's approval surface is
 * the constitution, and only CODEOWNERS names it (directive 2026-10-22).
 */
/** safe-merge's local-floor refusal for a flagged record with no independent review. */
export const NEEDS_INDEPENDENT_REVIEW = 'refused:needs-independent-review';

export interface CodeOwnedPathsVerdict {
  touches: boolean;
  /** The code-owned files the PR changes (empty when none). */
  files: string[];
  /**
   * GitHub gave no review decision and a named code owner of every owned file approved
   * this head (a ruleset leaves reviewDecision empty). Absent = not established.
   */
  ownerApproved?: boolean;
  /**
   * The changed files on the verifier's protected list (absent = not computed).
   * On the actions floor there is no local-verify record to carry the independent
   * review, so the watcher checks it itself for these (same judge, same rule).
   */
  protectedFiles?: string[];
  unverifiable: boolean;
}

/** An independent second-pass review of a PR head, read from the head on GitHub. */
export interface IndependentReviewVerdict {
  ok: boolean;
  unverifiable: boolean;
  /** Why not (the shared judge's reason), when !ok. */
  problem?: string;
}

export interface GreenPrAutoMergerDeps {
  holdsLease(): boolean;
  leaseEpoch(): number;
  /** The single oldest-first GraphQL list call. Throws → tick-failed canary. */
  listOpenPrs(): Promise<PrSummary[]>;
  /** One current authenticated-author open/main candidate; exact handoffs never depend on discovery limits. */
  refetchHandoffPr?(pr: number): Promise<PrSummary | null>;
  /** Authenticated live refs/heads/main read for proof-bearing handoffs. */
  readMainHead?(): Promise<string | null>;
  /** Which code-owned files this PR's diff touches (enumerated to exhaustion). */
  codeOwnedPaths(pr: PrSummary): Promise<CodeOwnedPathsVerdict>;
  /**
   * Actions floor only: does the PR head carry a concurring instar-dev trace covering
   * `flaggedPaths` (scripts/lib/instar-dev-trace.mjs, the judge the verifier uses)?
   * Absent ⇒ a protected-path PR on the actions floor waits (never merges unreviewed).
   */
  independentReviewAtHead?(pr: PrSummary, flaggedPaths: string[]): Promise<IndependentReviewVerdict>;
  /**
   * Re-fetch hold-relevant + state fields immediately before acting AND for the
   * armed-episode reconciliation read. null → vanished. Widened
   * (mergerunner-auto-arm-handoff Blocker 4): also returns `mergeCommitOid` (the
   * squashed base commit on a MERGED read — informational for the audit line,
   * NOT the head-pin comparison operand) and `autoMergeRequest` (present ⇔
   * GitHub auto-merge armed; `expectedHeadOid` is the PR's FINAL head GitHub
   * will merge — the head-pin comparison operand when present).
   */
  refetchPr(pr: number): Promise<
    | (Pick<PrSummary, 'title' | 'labels' | 'isDraft' | 'headRefOid'> & {
        state: string;
        baseRefName?: string;
        baseRefOid?: string;
        mergeCommitOid?: string | null;
        autoMergeRequest?: { enabledAt?: string | null; expectedHeadOid?: string | null } | null;
      })
    | null
  >;
  /**
   * Disarm GitHub native auto-merge on a PR (`gh pr merge <pr> --disable-auto`).
   * Returns a per-PR CONFIRMED-disabled boolean. The operator-authorized reach
   * of the documented kill switch (rollback / pause / pool-disarm / per-PR HOLD
   * on an armed episode — mergerunner-auto-arm-handoff Blocker 3). Idempotent.
   */
  disarmArmedEpisodes(pr: number): Promise<boolean>;
  /** gh api user login (async, never blocks boot). null → unresolved. */
  resolveGhLogin(): Promise<string | null>;
  /**
   * Apply a `[HOLD: …]` title prefix to a PR via gh (the conversational-hold
   * assist, R3). Returns whether it landed; the caller validated namespace + open.
   * A string is the exact prefix this call added; `true` means the title was already held
   * (nothing added). A failure is `false`, or a HoldMarkerFailure naming the step, the exit code
   * and a locally written status label.
   */
  applyHoldMarker(pr: number, reason: string): Promise<boolean | string | HoldMarkerFailure>;
  /**
   * Remove exactly `marker` (a prefix `applyHoldMarker` returned) from the front of a PR's
   * title. `absent`: the title no longer starts with it, so nothing is changed. Optional:
   * absent ⇒ the removal is unavailable.
   */
  removeHoldMarker?(pr: number, marker: string): Promise<'removed' | 'absent' | 'failed'>;
  /** Re-fetch a PR's head namespace + open state for the /hold route's guard. */
  holdEligible(pr: number): Promise<{ ok: boolean; status?: number; detail?: string }>;
  /**
   * The base branch's ruleset review policy (the read safe-merge's review
   * precheck uses). Optional: absent or throwing ⇒ no verify is requested.
   */
  rulesetReviewPolicy?(): Promise<RulesetReviewPolicy>;
  /**
   * Did the newest finished Local Verify answer on GitHub for this head report a failed test run? Null: it could
   * not be read. Absent, null or throwing ⇒ the test is requested as before.
   */
  verifyFailedBefore?(headSha: string): Promise<boolean | null>;
  runner: MergeRunner;
  latches: Pick<GuardLatchStore, 'isMergeAllowed'>;
  /**
   * Set a rollback stop (the same absorbing latch POST /green-pr-automerge/rollback
   * sets; re-enabling is the operator's PIN). Called once when a PR merged at a head
   * this watcher did not arm: the fleet rollback signal halts merging by itself.
   * Optional: absent => the event is still audited and surfaced, but nothing halts.
   * Returns the new latch id.
   */
  haltMerging?(reason: string): string;
  /** Raise/refresh the ONE aggregated attention item (machine-stable id). */
  postAttentionAggregate(lines: string[]): Promise<void>;
  /** Append one transition audit line. */
  audit(event: Record<string, unknown>): void;
  loadState(): GreenPrState;
  saveState(state: GreenPrState): void;
  now(): number;
}

export interface GreenPrSnapshotEntry {
  pr: number;
  headRefName: string;
  headRefOid: string;
  /** 'mergeable' | 'code-owner-review' — a code-owned PR waits for GitHub's code-owner review. */
  kind: 'mergeable' | 'code-owner-review';
  /** code-owner-review only: the PR title, so the owner sees what they are asked to approve (github-approval-from-the-app). */
  title?: string;
  /** code-owner-review only: every code-owned path the PR changes. */
  ownerFiles?: string[];
}

export interface GreenPrState {
  lastTickAt?: number;
  lastSuccessfulListAt?: number;
  /** Lease epoch observed at the last acting tick — warm-up detection. */
  lastActingEpoch?: number;
  consecutiveWarmupOnlyTenures: number;
  breaker: BreakerState;
  /** Per-PR ladder episodes, keyed by PR number. */
  episodes: Record<number, Episode>;
  /** Hold-release debounce memory, keyed by PR number. */
  holdMemory: Record<number, HoldMemoryEntry>;
  /** Last-tick snapshot for Layer 2 (the stop-gate belt). */
  snapshot: { at: number; entries: GreenPrSnapshotEntry[] };
  /** Cached gh identity resolution. */
  identity?: { login: string | null; resolvedAt: number };
  /** Episodes that gave up (surfaced via attention), for the aggregate. */
  attentionLines?: string[];
  /** fix-classification §2: GitHub rate-limited the account; no attempt before this time (ms). */
  rateLimitedUntil?: number;
  /**
   * merge-line-author-eligibility: listed PRs the ownership filter refused on the
   * last fresh list (fork / author-mismatch / ownership-unknown). Rebuilt each tick.
   */
  notAgentOwned?: Array<{
    pr: number;
    headRefName: string;
    headRefOid: string;
    reason: string;
    hasVerifyRecord: boolean;
    firstSeenAt: number;
  }>;
  /** Current episode where authored PRs exist but none use this watcher namespace. */
  namespaceMismatch?: {
    firstSeenAt: number;
    lastSeenAt: number;
    namespace: string;
    openPrCount: number;
    sampleBranches: string[];
    fingerprint: string;
  };
  /**
   * red-pr-watchdog per-PR "already-raised" memory. Keyed by PR number. Present
   * ⇔ we have surfaced this stuck-red PR; re-raised only when the elapsed-hours
   * bucket grows OR the failing-check set changes (dedup discipline — ONE item
   * per stuck PR). Cleared when the PR recovers (goes green) or leaves the open
   * list (merged/closed).
   */
  redPrRaised?: Record<number, { at: number; firstFailAt: number; hours: number; checks: string[] }>;
  /** The merge floor seen on the last acting tick (local-verify; absent ⇒ never observed ⇒ treated as 'actions'). */
  lastFloor?: 'local' | 'actions';
  /** First time each PR's current head was seen (local-verify "head unchanged for 5 minutes"). */
  headSeen?: Record<number, { head: string; firstSeenAt: number }>;
  /** When each PR's review precheck started passing (cleared when it stops). */
  reviewReadySince?: Record<number, number>;
  /**
   * The automatic verify-request cycle still to serve: a finite snapshot of the stable ready
   * (PR, head) slots, in readiness order, taken when the previous cycle ran out. Each pass
   * consumes up to AUTO_VERIFY_REQUESTS_PER_PASS slots, whatever the request answers; heads that
   * become ready meanwhile join the next snapshot. At most VERIFY_CYCLE_MAX entries.
   */
  verifyCycle?: Array<{ pr: number; head: string }>;
  /** Legacy (watcher paging r1, never shipped): a moving cursor. Read as "no cycle" and dropped. */
  verifyRotation?: unknown;
}

export interface GreenPrAutoMergerConfig {
  enabled?: boolean;
  dryRun?: boolean;
  tickIntervalMs?: number;
  maxAttempts?: number;
  maxRearmEpisodes?: number;
  breakerThreshold?: number;
  deadlineKillBreakerThreshold?: number;
  busySkipBreakerThreshold?: number;
  breakerCooldownMin?: number;
  mergeTimeoutMs?: number;
  mergeKillGraceMs?: number;
  expectedGhLogin?: string;
  identityRecheckTicks?: number;
  holdReleaseTicks?: number;
  staleHoldDays?: number;
  /** The agent's branch namespace, e.g. "echo". */
  agentNamespace: string;
  repo: string;
  backoffBaseMs?: number;
  /**
   * mergerunner-auto-arm-handoff. `auto` (default) arms GitHub native
   * auto-merge and confirms on a later reconciliation tick; `admin` is the
   * legacy synchronous poll+merge. The rollback lever + the escape hatch for a
   * repo without native auto-merge.
   */
  mergeStrategy?: 'auto' | 'admin';
  /**
   * local-verify-merge-authority: the configured merge floor
   * (`monitoring.greenPrAutoMerge.floor`). Read at boot for the timeout
   * invariant only; the live floor comes from the attached local-verify view.
   */
  floor?: 'local' | 'actions';
  /** ms an armed episode may stay OPEN before transitioning to armed-overdue (24h). */
  armedConfirmCeilingMs?: number;
  /** deduped re-raise cadence for an armed-overdue episode (24h). */
  armedOverdueReraiseMs?: number;
  /** the `--auto` spawn deadline (60s) — threaded into MergeRunnerConfig. */
  armTimeoutMs?: number;
  /** K-consecutive-unconfirmed-arms-on-same-head threshold before the Blocker-D line. */
  unconfirmedArmCeiling?: number;
  /**
   * red-pr-watchdog. Signal-only backstop: when a self-authored open PR has a
   * required check stuck RED past `redThresholdMs`, raise ONE deduped,
   * age-escalating attention line. Default on (a red PR sitting silent is the
   * incident this closes — the 2026-07-08 operator-found escape). Runs on the
   * same repo/lease gate as the merge path; NEVER blocks/merges/closes.
   */
  redPrWatchdog?: { enabled?: boolean; redThresholdMs?: number };
}

type ResolvedConfig = Required<Omit<GreenPrAutoMergerConfig, 'expectedGhLogin'>> & { expectedGhLogin: string };

const DEFAULTS = {
  enabled: false,
  dryRun: false,
  tickIntervalMs: 600_000,
  maxAttempts: 3,
  maxRearmEpisodes: 3,
  breakerThreshold: 3,
  deadlineKillBreakerThreshold: 3,
  busySkipBreakerThreshold: 3,
  breakerCooldownMin: 60,
  mergeTimeoutMs: 1_500_000,
  mergeKillGraceMs: 60_000,
  expectedGhLogin: '',
  identityRecheckTicks: 6,
  holdReleaseTicks: 2,
  staleHoldDays: 7,
  backoffBaseMs: 30_000,
  mergeStrategy: 'auto' as 'auto' | 'admin',
  floor: 'actions' as 'local' | 'actions',
  armedConfirmCeilingMs: 86_400_000,
  armedOverdueReraiseMs: 86_400_000,
  armTimeoutMs: 60_000,
  unconfirmedArmCeiling: 3,
  redPrWatchdog: { enabled: true, redThresholdMs: 7_200_000 },
};

export function freshState(): GreenPrState {
  return {
    consecutiveWarmupOnlyTenures: 0,
    breaker: freshBreaker(),
    episodes: {},
    holdMemory: {},
    snapshot: { at: 0, entries: [] },
    redPrRaised: {},
  };
}

/** Outcomes that rule out only THIS PR this tick, so the next-oldest gets a turn. */
// 'refused:main-red' is here too: that refusal is about main, and a newer PR verified against the
// current main head (often the one fixing main) can still merge, so the oldest refused PR must not
// end the tick (independent review of #2981, 2026-11-08).
const PASS_ON = new Set(['episode-not-eligible', 'gave-up-rearm-exhausted', 'deferred:checks-pending', 'refused:main-red',
  // fix-classification §2: a change-class refusal is this PR's own, so the next-oldest PR gets its turn.
  // deferred:rate-limited is deliberately absent: it is about the account, so it ends the tick.
  'refused:change-class-policy', 'refused:change-class-transient',
  // This PR's own answer (2026-12-26, #5344): a held one, or one not tested on the live unhealthy main.
  'skipped:operator-held', 'main-not-healthy']);

/** fix-classification §2: a change-class refusal's re-read key (head and labels). */
function changeClassKey(target: PrSummary): string {
  return `${target.headRefOid}|${[...(target.labels ?? [])].sort().join(',')}`;
}
const CHANGE_CLASS_POLICY_REREAD_MS = 15 * 60_000;
const CHANGE_CLASS_BACKOFF_FLOOR_MS = 5 * 60_000;
const CHANGE_CLASS_BACKOFF_CEILING_MS = 60 * 60_000;
const RATE_LIMIT_FALLBACK_MS = 15 * 60_000;
const RATE_LIMIT_CEILING_MS = 60 * 60_000;

/** Oldest (lowest number) first, as `selectOldest` picks. */
export function orderOldestFirst<T extends { number: number }>(prs: T[]): T[] {
  return [...prs].sort((a, b) => a.number - b.number);
}

/** The rounds after a start: a look, then the acting one, then one when a waiting head is old enough. */
const FIRST_LOOK_MS = 30_000;
const NEXT_LOOK_MS = 60_000;

/**
 * Pure: `main` is suspect and no red head is named, so nothing speaks against a test. A new leader reads so
 * until it has a green check of its own, which can be its whole tenure (28 Dec 2026: the Mini never asked).
 * `not-loaded` is not this: a red head may stand in the file still to be read. A damaged file reads as a
 * missing one, and asks. This only starts a test; what may land on such a main is decided where it was.
 */
export function mainOnlyUnknown(h: { state: string; redHead: string | null; reason: string | null }): boolean {
  return h.state === 'main-suspect' && h.redHead === null && h.reason !== 'not-loaded';
}

export class GreenPrAutoMerger extends EventEmitter {
  private observeWrite?: import('../localVerify/mergeStartObserver.js').ObserveWrite;
  setWriteObserver(observer: import('../localVerify/mergeStartObserver.js').ObserveWrite): void {
    this.observeWrite = observer;
  }

  private readonly cfg: ResolvedConfig;
  private tickHandle: ReturnType<typeof setInterval> | null = null;
  private soonHandle: ReturnType<typeof setTimeout> | null = null;
  /** Set during a round of the start chain only; every other round counts a head's age as before. */
  private startRound = false;
  /** How long the youngest-waiting head of the last round still has to stay unchanged; null = none waits. */
  private headWaitMs: number | null = null;
  /** What GitHub said about each head this leader wanted to ask for (verifyFailedBefore); a new lead starts empty. */
  private failedBefore: { epoch: number; heads: Map<string, boolean> } = { epoch: -1, heads: new Map() };
  private inFlight = false;
  /**
   * Resolves once the tick that owns the attempt in flight has SAVED its state (a merge
   * hand-off waits on it instead of feeding the busy-skip breaker). Released from tick(),
   * after saveState, never from act(): a waiter that reloaded state before the owner's save
   * would overwrite the owner's episode, ladder and breaker records on its own save.
   */
  private inFlightDone: Promise<void> | null = null;
  /** The last merge this process confirmed; a new object for each one. */
  private lastLanded: { pr: number; head: string } | null = null;
  /** The longest a hand-off waits on an attempt in flight (its deadline + kill grace + margin). */
  private handoffWaitMaxMs(): number { return this.cfg.mergeTimeoutMs + this.cfg.mergeKillGraceMs + 60_000; }
  private tickCount = 0;
  /** Epoch-ms the last tick began (in memory; feeds guardStatus). 0 = no tick yet. */
  private lastTickStartedAt = 0;
  private lastTerminalEpisodeProbe = 0;
  private localVerify: LocalVerifyHook | null = null;
  /** Resolved at boot: does the timeout invariant hold? */
  readonly invariantOk: boolean;
  readonly invariantReason?: string;
  readonly configurationOk: boolean;
  readonly configurationIssues: string[];

  constructor(
    private readonly deps: GreenPrAutoMergerDeps,
    cfg: GreenPrAutoMergerConfig,
  ) {
    super();
    this.cfg = {
      ...mergeDefaults(DEFAULTS, cfg as Partial<typeof DEFAULTS>),
      agentNamespace: cfg.agentNamespace,
      repo: cfg.repo,
      expectedGhLogin: cfg.expectedGhLogin ?? '',
      // Deep-merge the nested watchdog block so a partial override (e.g. just
      // `enabled:false`) keeps the other default instead of dropping it.
      redPrWatchdog: {
        enabled: cfg.redPrWatchdog?.enabled ?? DEFAULTS.redPrWatchdog.enabled,
        redThresholdMs: cfg.redPrWatchdog?.redThresholdMs ?? DEFAULTS.redPrWatchdog.redThresholdMs,
      },
    } as ResolvedConfig;
    // B24 invariant scope (mergerunner-auto-arm-handoff §armTimeoutMs): on the
    // auto path the busy-skip budget is checked against the SHORT armTimeoutMs
    // (a hung arm trips in minutes, not ~26 min); the admin path keeps the
    // 25-min mergeTimeoutMs invariant verbatim.
    // local-verify: under a configured `local` floor every watcher merge runs
    // `sync` with the 25-min mergeTimeoutMs deadline, whatever mergeStrategy
    // says, so the busy-skip budget must outlast that, not the 60s arm.
    const syncPossible = this.cfg.mergeStrategy === 'admin' || this.cfg.floor === 'local';
    const invTimeoutMs = syncPossible ? Math.max(this.cfg.mergeTimeoutMs, this.cfg.armTimeoutMs) : this.cfg.armTimeoutMs;
    const inv = validateTimeoutInvariant(
      this.cfg.busySkipBreakerThreshold,
      this.cfg.tickIntervalMs,
      invTimeoutMs,
      this.cfg.mergeKillGraceMs,
    );
    this.invariantOk = inv.ok;
    this.invariantReason = inv.reason;
    this.configurationIssues = [];
    if (!this.cfg.agentNamespace.trim()) this.configurationIssues.push('agentNamespace is empty');
    if (!this.cfg.expectedGhLogin.trim()) this.configurationIssues.push('expectedGhLogin is empty');
    this.configurationOk = this.configurationIssues.length === 0;
  }

  /** Late-bind the local-verify view (the service is constructed after the watcher). */
  private wouldDisarmLogged = false;

  attachLocalVerify(lv: LocalVerifyHook | null): void {
    this.localVerify = lv;
    if (lv && this.tickHandle && !this.soonHandle) this.lookSoon(FIRST_LOOK_MS, this.cfg.tickIntervalMs);
  }

  /**
   * A machine that takes the lead restarts its server, so a start is also the takeover. The interval alone
   * acts only in its second round, about 20 minutes later. `left` ends the chain where the interval begins.
   */
  private lookSoon(ms: number, left: number): void {
    if (ms >= left) return;
    this.soonHandle = setTimeout(async () => {
      this.soonHandle = null;
      let next: number | null = NEXT_LOOK_MS;
      // An unread floor would count as `actions`, and a round during a landing would feed the busy-skip breaker,
      // which is set for one round per interval: look again instead.
      if (!this.inFlight && !this.inFlightDone && safeBool(() => this.localVerify?.effectiveFloor() != null)) {
        this.startRound = true;
        this.headWaitMs = null;
        try {
          const { reason } = await this.tick();
          if (reason !== 'warm-up' && reason !== 'not-lease-holder') next = this.headWaitMs;
        } finally { this.startRound = false; }
      }
      if (next !== null && this.tickHandle) this.lookSoon(next, left - ms);
    }, ms);
    this.soonHandle.unref?.();
  }

  /** The one floor function (scripts/local-verify-floor.mjs); any unreadable input ⇒ 'actions'. */
  currentFloor(): 'local' | 'actions' {
    let effective: string | null = null;
    try { effective = this.localVerify?.effectiveFloor() ?? null; } catch { /* @silent-fallback-ok: local-verify fail-safe — an unreadable floor is the actions floor, never permission */ effective = null; }
    // The list is `--author @me` (the agent's own login), same-repo namespace branches.
    return selectMergeFloor({ effectiveFloor: effective, configRepo: this.cfg.repo, repo: this.cfg.repo, eligible: true });
  }

  /** The one ownership read (merge-line-author-eligibility) every pass shares. */
  private ownership(pr: PrSummary): ReturnType<typeof agentOwnership> {
    return agentOwnership(pr, this.cfg.agentNamespace, this.cfg.expectedGhLogin);
  }

  /**
   * Visibility for a listed PR the ownership filter still refuses (a fork, another
   * author, unknown ownership): rebuilt from each fresh list into
   * `state.notAgentOwned` (exposed as a count on GET /green-pr-automerge), plus ONE
   * audit line per (pr, head) — never silent, never one line per tick.
   */
  private observeNotAgentOwned(prs: PrSummary[], state: GreenPrState): void {
    const prior = new Map((state.notAgentOwned ?? []).map((e) => [e.pr, e]));
    const next: NonNullable<GreenPrState['notAgentOwned']> = [];
    for (const pr of prs) {
      const o = this.ownership(pr);
      if (o.owned) continue;
      const entry = {
        pr: pr.number,
        headRefName: pr.headRefName,
        headRefOid: pr.headRefOid,
        reason: o.reason,
        hasVerifyRecord: this.recordFor(pr),
        firstSeenAt: prior.get(pr.number)?.headRefOid === pr.headRefOid ? prior.get(pr.number)!.firstSeenAt : this.deps.now(),
      };
      next.push(entry);
      if (prior.get(pr.number)?.headRefOid !== pr.headRefOid) {
        this.deps.audit({
          kind: 'green-pr-automerge', event: 'skipped:not-agent-owned',
          pr: pr.number, head: pr.headRefOid, headRefName: pr.headRefName,
          reason: o.reason, hasVerifyRecord: entry.hasVerifyRecord,
        });
      }
    }
    state.notAgentOwned = next;
  }

  private recordFor(pr: PrSummary): boolean {
    if (!this.localVerify || !pr.baseRefName) return false;
    try { return this.localVerify.hasRecord(pr.number, pr.headRefOid, pr.baseRefName) === true; } catch { /* @silent-fallback-ok: local-verify fail-safe — an unreadable index is "no record", so nothing merges on it */ return false; }
  }

  /** Set when a rollback-latch write failed: this process stays stopped until restart. */
  private haltedInProcess = false;

  start(): void {
    if (!this.cfg.enabled || this.tickHandle || this.haltedInProcess) return;
    if (!this.invariantOk) {
      // Boot refusal must be LOUD (B24) — never start with an inverted invariant.
      this.deps.audit({ kind: 'green-pr-automerge', event: 'boot-refused-invariant', reason: this.invariantReason });
      return;
    }
    if (!this.configurationOk) {
      this.deps.audit({
        kind: 'green-pr-automerge',
        event: 'boot-refused-configuration',
        issues: this.configurationIssues,
      });
      return;
    }
    // Warm-up + orphan reap happens on the first acting tick.
    this.tickHandle = setInterval(() => { void this.tick(); }, this.cfg.tickIntervalMs);
    if (typeof this.tickHandle.unref === 'function') this.tickHandle.unref();
  }

  stop(): void {
    if (this.tickHandle) { clearInterval(this.tickHandle); this.tickHandle = null; }
    if (this.soonHandle) { clearTimeout(this.soonHandle); this.soonHandle = null; }
  }

  snapshot(): GreenPrState { return this.deps.loadState(); }

  /**
   * Guard-posture runtime (GuardRegistry). Registered whenever the watcher is
   * built, so `enabled` is whether its tick loop is running (a built watcher that
   * did not start, or stopped itself, reads off-runtime-divergent). lastTickAt is the
   * in-memory start of the last tick; before the first tick it falls back to the
   * persisted state so a restart does not read as stale.
   */
  guardStatus(): { enabled: boolean; dryRun: boolean; lastTickAt?: number } {
    let lastTickAt = this.lastTickStartedAt;
    if (!lastTickAt) {
      try { lastTickAt = this.deps.loadState().lastTickAt ?? 0; } catch { /* @silent-fallback-ok: guard-status read only; no tick time reads as not-yet-ticked */ lastTickAt = 0; }
    }
    return { enabled: this.tickHandle != null, dryRun: this.cfg.dryRun === true, ...(lastTickAt ? { lastTickAt } : {}) };
  }

  /** The configured repository (`owner/name`): the one every GitHub link and owner approval uses. */
  get repo(): string { return this.cfg.repo; }

  /** The ownership read `applyHold` uses (author, namespace, not a fork): is this the agent's own PR? */
  async isOwnPr(pr: number): Promise<boolean> {
    return (await this.deps.holdEligible(pr)).ok === true;
  }

  configurationView(): {
    ok: boolean;
    issues: string[];
    agentNamespace: string;
    identityConfigured: boolean;
  } {
    return {
      ok: this.configurationOk,
      issues: [...this.configurationIssues],
      agentNamespace: this.cfg.agentNamespace,
      identityConfigured: this.cfg.expectedGhLogin.length > 0,
    };
  }

  /**
   * The /hold route's handler (R3): validate the PR is open + in this agent's
   * namespace, then apply the marker via gh. Lease-INDEPENDENT — a hold
   * originates wherever the session lives. Honest non-2xx on failure (a hold
   * that silently failed to apply would be merged ~10 minutes later).
   */
  async applyHold(pr: number, reason: string): Promise<{ ok: boolean; status?: number; detail?: string; pr: number; marker?: string }> {
    const elig = await this.deps.holdEligible(pr);
    if (!elig.ok) return { ok: false, status: elig.status ?? 404, detail: elig.detail ?? 'PR not eligible for hold', pr };
    try {
      const applied = await this.deps.applyHoldMarker(pr, reason);
      const failure = typeof applied === 'object' ? applied : null;
      if (!applied || failure) {
        // Fail closed as before, but say why: a bare "gh failed" hid the cause of every Studio
        // failure on 7 Dec 2026 (#3956 reproduced it). A failure object is truthy, so it is checked by type.
        const why = failure ? ` (${failure.step}: ${failure.detail})` : '';
        return { ok: false, status: 502, detail: `gh failed to apply the hold marker${why}`, pr };
      }
      // The prefix this call added (absent when the title was already held), for a caller that must remove exactly it later.
      const added = typeof applied === 'string' ? { marker: applied } : {};
      this.deps.audit({ kind: 'green-pr-automerge', event: 'hold-applied', pr });

      // The HOLD-label/title path does NOT stop GitHub native auto-merge (GitHub
      // gates on checks/mergeability, not title/labels — mergerunner-auto-arm-
      // handoff Blocker 3). If this PR is armed, ALSO --disable-auto it; the
      // marker only blocks a LATER re-arm. Honest non-2xx on a disable failure.
      const state = this.deps.loadState();
      const ep = state.episodes[pr];
      if (ep && ep.armedAt != null) {
        let disabled = false;
        try { disabled = await this.deps.disarmArmedEpisodes(pr); }
        catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — a disable error is honest; never claim the hold stopped the merge */ disabled = false; }
        if (disabled) {
          delete ep.armedAt; delete ep.armedHead; delete ep.overdue; delete ep.overdueSurfacedAt;
          this.deps.audit({ kind: 'green-pr-automerge', event: 'disarmed', pr, reason: 'hold' });
          this.deps.saveState(state);
        } else {
          this.deps.audit({ kind: 'green-pr-automerge', event: 'disarm-failed', pr, reason: 'hold' });
          this.deps.saveState(state);
          return { ok: false, status: 502, detail: 'hold marker applied but could not disable the in-flight auto-merge — PR may still merge; disable it on GitHub directly', pr, ...added };
        }
      }
      return { ok: true, pr, ...added };
    } catch (e) { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */
      // A fixed label: an exception message can carry gh's raw output (#4405 carrier review).
      return { ok: false, status: 502, detail: 'unexpected error while applying the hold', pr };
    }
  }

  /**
   * Remove exactly the `[HOLD: …] ` prefix a hold added (the `marker` `applyHold` returned), and
   * nothing else: a title that no longer starts with it is left alone (`absent`).
   */
  async removeHold(pr: number, marker: string): Promise<{ ok: boolean; result: 'removed' | 'absent' | 'failed' | 'unavailable'; detail?: string }> {
    if (!this.deps.removeHoldMarker) return { ok: false, result: 'unavailable', detail: 'the merge watcher cannot remove a marker on this machine' };
    try {
      const r = await this.deps.removeHoldMarker(pr, marker);
      if (r === 'removed') this.deps.audit({ kind: 'green-pr-automerge', event: 'hold-removed', pr });
      return r === 'failed' ? { ok: false, result: 'failed', detail: 'gh failed to remove the hold marker' } : { ok: true, result: r };
    } catch (e) { /* @silent-fallback-ok: a failed removal is reported in the answer, never claimed done */
      return { ok: false, result: 'failed', detail: String((e as Error)?.message).slice(0, 200) };
    }
  }

  /** The cron / manual-trigger entry point. Lease-gated; single-flight; warm-up. */
  /**
   * One watcher pass. `handoff` (local-verify merge line, CMT-980): the verifier just
   * recorded a green run for exactly this (pr, head); merge THAT PR now through every
   * gate a normal tick applies (lease, latches, breaker, warm-up, floor, holds, code
   * owners, independent review, safe-merge), instead of the oldest candidate at the
   * next interval. A hand-off waits for an attempt in flight rather than feeding the
   * busy-skip breaker and requests no verifies. It retries only an unknown
   * mergeability read for the same head before candidate evaluation.
   */
  async tick(opts: { manual?: boolean; handoff?: HandoffTarget } = {}): Promise<{ acted: boolean; reason: string; detail?: string }> {
    // A failed rollback-latch write fences EVERY entry (interval and manual /tick) until restart.
    if (this.haltedInProcess) return { acted: false, reason: 'disabled:halt-failed' };
    const discovery: { candidates?: PrSummary[]; leaseCurrent?: () => boolean } = {};
    const noted = (candidates: PrSummary[], leaseCurrent: () => boolean) => {
      discovery.candidates = candidates;
      discovery.leaseCurrent = leaseCurrent;
    };
    const landedBefore = this.lastLanded;
    let result = await this.runTick(opts, noted);
    // An attempt began after this hand-off had passed the busy check (its reads take seconds). Its caller holds the
    // next test run back only until this answer, so go once more: that waits for the attempt and then reads afresh.
    if (opts.handoff && result.reason === 'skipped:busy-in-act') result = await this.runTick(opts, noted);
    // Landed by this watcher's own round during this hand-off: say so, or the caller starts the next run on the main before it.
    const landed = this.lastLanded !== landedBefore ? this.lastLanded : null;
    if (opts.handoff && !result.acted && landed?.pr === opts.handoff.pr && landed.head === opts.handoff.head) result = { acted: true, reason: 'merged' };
    if (discovery.candidates && discovery.leaseCurrent) {
      await this.reconcileGaveUpEpisodes(discovery.candidates, discovery.leaseCurrent);
    }
    return result;
  }

  private async runTick(
    opts: { manual?: boolean; handoff?: HandoffTarget },
    onDiscovery: (candidates: PrSummary[], leaseCurrent: () => boolean) => void,
  ): Promise<{ acted: boolean; reason: string; detail?: string }> {
    this.tickCount += 1;
    this.lastTickStartedAt = this.deps.now();
    let state = this.deps.loadState();
    state.lastTickAt = this.deps.now();

    // Lease gate (R10): ticks run only on the holder.
    if (!safeBool(() => this.deps.holdsLease())) {
      this.deps.saveState(state);
      return { acted: false, reason: 'not-lease-holder' };
    }

    // Single-flight (R5): never overlap an in-flight attempt. An attempt is not over until
    // its owning tick has SAVED its state (`inFlightDone` is nulled by that tick's settle).
    if (this.inFlight || this.inFlightDone) {
      if (opts.handoff) {
        // A hand-off is not a missed interval: wait for the attempt in flight (bounded by its
        // own deadline + kill grace), then proceed on fresh state.
        this.deps.audit({ kind: 'green-pr-automerge', event: 'handoff-waited-in-flight', pr: opts.handoff.pr });
        const waitStart = this.deps.now();
        while (this.inFlight || this.inFlightDone) {
          if (this.deps.now() - waitStart > this.handoffWaitMaxMs()) {
            // Nothing of this tick's was changed (only lastTickAt in memory): no save, left to the next tick.
            this.deps.audit({ kind: 'green-pr-automerge', event: 'handoff-wait-timeout', pr: opts.handoff.pr });
            return { acted: false, reason: 'handoff-wait-timeout' };
          }
          if (this.inFlightDone) await this.inFlightDone;
          else await new Promise<void>((r) => setTimeout(r, 250));
        }
        state = this.deps.loadState();
        state.lastTickAt = this.deps.now();
        // A halt during the wait (latch write failed) fences this tick too.
        if (this.haltedInProcess) return { acted: false, reason: 'disabled:halt-failed' };
      } else {
        state.breaker = feedBreaker(state.breaker, 'busy-skip', this.deps.now(), this.breakerCfg());
        this.deps.audit({ kind: 'green-pr-automerge', event: 'tick-skipped-busy' });
        this.deps.saveState(state);
        return { acted: false, reason: 'busy' };
      }
    }

    // Dual-latch gate (R9): rollback / emergency-pause / unreadable → no merge.
    const gate = this.deps.latches.isMergeAllowed();
    if (!gate.allowed) {
      this.deps.audit({ kind: 'green-pr-automerge', event: 'tick-skipped-disabled', reason: gate.reason, ...(gate.detail ? { detail: gate.detail } : {}) });
      this.deps.saveState(state);
      return { acted: false, reason: `disabled:${gate.reason}` };
    }

    // Breaker open within cooldown → skip.
    if (breakerBlocking(state.breaker, this.deps.now(), this.cfg.breakerCooldownMin * 60_000)) {
      this.deps.audit({ kind: 'green-pr-automerge', event: 'tick-skipped-breaker-open' });
      this.deps.saveState(state);
      return { acted: false, reason: 'breaker-open' };
    }

    // Armed-episode reconciliation (mergerunner-auto-arm-handoff): the top-of-
    // acting-tick step. READ-ONLY accounting — confirms an eventual GitHub merge
    // one tick later (the B10 truth, just moved off the synchronous arm). Below
    // the disabled: early-return (so it never runs under a live disarm latch —
    // which is exactly why the disarm reach lives in the route, not here), above
    // gather(). Fail-open on any read error; never feeds the breaker.
    // Floor transition (local-verify-merge-authority Rollback): the `local` floor
    // arms nothing, so on actions → local every PR armed under the old floor is
    // disarmed ONCE, so none waits on GitHub. disarmAllArmed loads and saves its
    // own state, so persist the new floor first and reload afterwards.
    const floor = this.currentFloor();
    const prevFloor = state.lastFloor ?? 'actions';
    let lvDryRun = false;
    try { lvDryRun = this.localVerify?.postStatuses ? this.localVerify.postStatuses() === false : false; } catch { /* @silent-fallback-ok: unreadable ⇒ dry-run (the write is suppressed, the safe side) */ lvDryRun = true; }
    if (prevFloor === 'actions' && floor === 'local' && lvDryRun) {
      if (!this.wouldDisarmLogged) {
        this.wouldDisarmLogged = true;
        this.deps.audit({ kind: 'green-pr-automerge', event: 'would-disarm', reason: 'floor-local', from: prevFloor, note: 'monitoring.localVerify.postStatuses is false' });
      }
    } else if (state.lastFloor !== floor) {
      this.wouldDisarmLogged = false;
      state.lastFloor = floor;
      this.deps.saveState(state);
      if (prevFloor === 'actions' && floor === 'local') {
        this.deps.audit({ kind: 'green-pr-automerge', event: 'floor-local', from: prevFloor });
        await this.disarmAllArmed('floor-local');
        state = this.deps.loadState();
      } else {
        this.deps.audit({ kind: 'green-pr-automerge', event: `floor-${floor}`, from: prevFloor });
      }
    }

    // A hand-off means something only on the local floor (the record IS the authorization
    // there); on the actions floor GitHub's checks decide, at the regular cadence.
    if (opts.handoff && floor !== 'local') {
      this.deps.audit({ kind: 'green-pr-automerge', event: 'handoff-skipped', pr: opts.handoff.pr, reason: 'floor-actions' });
      this.deps.saveState(state);
      return { acted: false, reason: 'floor-actions' };
    }

    // A halt set inside reconciliation (merged-at-unexpected-head) ends THIS tick:
    // the gate check above already passed, so nothing below may arm or merge.
    if (await this.reconcileArmed(state)) {
      this.deps.saveState(state);
      return { acted: false, reason: this.haltedInProcess ? 'disabled:halt-failed' : 'disabled:rollback' };
    }

    // Warm-up (R10): the first tick of a new lease tenure is OBSERVE-ONLY.
    const exactHandoffRead = !!opts.handoff && !!this.deps.refetchHandoffPr;
    const epoch = safeNum(() => this.deps.leaseEpoch(), exactHandoffRead ? NaN : 0);
    const isWarmup = state.lastActingEpoch !== epoch;
    const leaseCurrent = () => safeBool(() => this.deps.holdsLease())
      && safeNum(() => this.deps.leaseEpoch(), NaN) === epoch;
    let candidates: PrSummary[];
    try {
      if (opts.handoff && this.deps.refetchHandoffPr) {
        const { pr, head, expectedBaseSha } = opts.handoff;
        const currentBase = !!expectedBaseSha && opts.handoff.proof === 'current-base';
        if (!leaseCurrent()) return { acted: false, reason: 'not-lease-holder' };
        let target = await this.deps.refetchHandoffPr(pr);
        for (const backoffMs of [250, 750]) {
          if (isWarmup || target?.number !== pr || target.headRefOid !== head || target.mergeable !== 'UNKNOWN' || !leaseCurrent()) break;
          await delay(backoffMs);
          if (!leaseCurrent()) break;
          target = await this.deps.refetchHandoffPr(pr);
        }
        if (!leaseCurrent()) return { acted: false, reason: 'not-lease-holder' };
        let actualMainSha: string | null | undefined;
        if (currentBase) {
          // A current-main proof names each failed read on its own (never "stacked"), and a
          // thrown main read is an unreadable main, not a failed PR read.
          try { actualMainSha = (await this.deps.readMainHead?.()) ?? null; } catch { actualMainSha = null; } // @silent-fallback-ok: an unreadable live main refuses this hand-off as current-base-main-unreadable
          if (!leaseCurrent()) return { acted: false, reason: 'not-lease-holder' };
          const refusal = currentBaseHandoffRefusal(target, pr, expectedBaseSha!, actualMainSha);
          if (refusal) {
            this.deps.audit({ kind: 'green-pr-automerge', event: 'current-base-handoff-refused', pr, reason: refusal,
              expectedBaseSha, actualMainSha, prBaseRefOid: target?.baseRefOid ?? null });
            this.deps.saveState(state);
            return { acted: false, reason: refusal };
          }
          // The floor can change while the reads are awaited (a settings read failed meanwhile).
          if (this.currentFloor() !== 'local') {
            this.deps.audit({ kind: 'green-pr-automerge', event: 'handoff-skipped', pr, reason: 'floor-actions', during: 'handoff-read' });
            this.deps.saveState(state);
            return { acted: false, reason: 'floor-actions' };
          }
        } else if (expectedBaseSha) {
          actualMainSha = await this.deps.readMainHead?.();
        }
        if (expectedBaseSha && !currentBase && (!target || target.baseRefName !== 'main' || !actualMainSha || actualMainSha !== expectedBaseSha)) {
          const reason = target && actualMainSha ? 'stacked-base-moved' : 'stacked-base-unreadable';
          this.deps.audit({ kind: 'green-pr-automerge', event: 'stacked-handoff-refused', pr, reason,
            expectedBaseSha, actualMainSha: actualMainSha ?? null, prBaseRefOid: target?.baseRefOid ?? null });
          this.deps.saveState(state);
          return { acted: false, reason };
        }
        candidates = target && target.number === pr ? [target] : [];
        this.deps.audit({ kind: 'green-pr-automerge', event: 'handoff-read', pr, found: candidates.length === 1, mergeable: target?.mergeable,
          ...(expectedBaseSha ? { expectedBaseSha, actualMainSha: actualMainSha ?? null, prBaseRefOid: target?.baseRefOid ?? null } : {}) });
      } else {
        candidates = await this.deps.listOpenPrs();
        state.lastSuccessfulListAt = this.deps.now();
      }
      state.breaker = feedBreaker(state.breaker, 'reset', this.deps.now(), this.breakerCfg());
    } catch (e) { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */
      if (exactHandoffRead && !leaseCurrent()) return { acted: false, reason: 'not-lease-holder' };
      // Tick-failed canary (L5(b)): a failed/unparseable list call feeds the breaker.
      state.breaker = feedBreaker(state.breaker, 'tick-failed', this.deps.now(), this.breakerCfg());
      this.deps.audit({ kind: 'green-pr-automerge', event: 'tick-failed', class: opts.handoff && this.deps.refetchHandoffPr ? 'handoff-read' : 'list', detail: String((e as Error)?.message).slice(0, 200) });
      this.deps.saveState(state);
      return { acted: false, reason: opts.handoff && this.deps.refetchHandoffPr ? 'handoff-read-failed' : 'list-failed' };
    }

    for (const pr of candidates) this.localVerify?.observeGithubHead?.(pr.number, pr.headRefOid);

    // Build the candidate set (cheap fields) + the Layer-2 snapshot.
    const { eligible, snapshotEntries, handoffWait } = await this.gather(candidates, state, floor, opts.handoff?.pr);
    // A direct target is not a discovery snapshot: its absent neighbors were not
    // re-read, so it cannot clear their ownership/red alerts or refresh list state.
    let namespaceMismatch = false;
    if (!exactHandoffRead) {
      state.snapshot = { at: this.deps.now(), entries: snapshotEntries };
      namespaceMismatch = await this.observeNamespaceMismatch(candidates, state);
      this.observeNotAgentOwned(candidates, state);
    }

    // Red-PR watchdog (red-pr-watchdog): surface my own PRs stuck RED past the
    // threshold. Runs on every acting/warm-up tick that got a fresh PR list —
    // same repo/lease gate as the merge path. SIGNAL-ONLY: it only raises
    // attention (mutations here are persisted by the saveState below, whichever
    // branch returns). Placed AFTER the merge-candidate gather so a stuck-red PR
    // is surfaced even on a lease-flap warm-up tenure.
    if (!exactHandoffRead) {
      this.redPrWatchdogPass(candidates, state);
      onDiscovery(candidates, leaseCurrent);
    }

    if (isWarmup) {
      // Seed hold memory + snapshot + reap any orphan; begin merges next tick.
      await this.warmupReap(state);
      state.lastActingEpoch = epoch;
      state.consecutiveWarmupOnlyTenures += 1;
      if (state.consecutiveWarmupOnlyTenures >= 3) {
        await this.refreshAggregate(state, [`waiting:lease-flap — ${state.consecutiveWarmupOnlyTenures} consecutive warm-up-only tenures (running, seeing PRs, never permitted to act)`]);
      }
      this.deps.audit({ kind: 'green-pr-automerge', event: 'tick-warm-up', candidates: eligible.length });
      this.deps.saveState(state);
      return { acted: false, reason: 'warm-up' };
    }

    state.lastActingEpoch = epoch;
    state.consecutiveWarmupOnlyTenures = 0;

    // Merge hand-off: the target is exactly the verified (pr, head), or nothing.
    if (opts.handoff) {
      const h = opts.handoff;
      const target = eligible.find((p) => p.number === h.pr && p.headRefOid === h.head) ?? null;
      if (!target) {
        const row = candidates.find((p) => p.number === h.pr);
        const why = !row ? 'not-listed'
          : row.headRefOid !== h.head ? 'head-moved'
            : handoffWait ?? 'waiting';
        this.deps.audit({ kind: 'green-pr-automerge', event: 'handoff-not-eligible', pr: h.pr, head: h.head, reason: why });
        this.deps.saveState(state);
        return { acted: false, reason: `handoff-not-eligible:${why}` };
      }
      if (this.cfg.dryRun) {
        this.deps.audit({ kind: 'green-pr-automerge', event: 'would-merge', pr: target.number, head: target.headRefOid, handoff: true });
        this.deps.saveState(state);
        return { acted: false, reason: 'dry-run' };
      }
      this.deps.audit({ kind: 'green-pr-automerge', event: 'handoff', pr: target.number, head: target.headRefOid });
      let r: ActResult = { acted: false, outcome: null };
      try {
        r = await this.act(target, state, floor, leaseCurrent, h.expectedBaseSha, h.proof, 'hand-off');
        this.deps.saveState(state);
      } finally {
        r.settle?.(); // only an attempt THIS call spawned has a settle: released after the save
      }
      return { acted: r.acted, reason: r.outcome ?? (r.acted ? 'merged' : 'skipped'), ...(r.detail ? { detail: r.detail } : {}) };
    }

    // Verify requests (local-verify §2 "Who starts a verify"): under either floor,
    // so records accumulate before the flip. They authorize nothing, so they run
    // in dryRun too.
    await this.requestVerifies(candidates, state, leaseCurrent);

    // Oldest first, but a PR this tick cannot act on (its episode gave up, or is
    // backing off) must not block the ones behind it: on 2026-11-02 a PR in
    // 'gave-up' from Oct 26 was the oldest eligible, every tick picked it and
    // skipped, and no later green PR that missed its hand-off ever merged.
    const ordered = orderOldestFirst(eligible);
    if (ordered.length === 0) {
      this.deps.saveState(state);
      return { acted: false, reason: namespaceMismatch ? 'namespace-mismatch' : 'no-candidate' };
    }

    // Act (Step 4 engine). dryRun observes only.
    if (this.cfg.dryRun) {
      const target = ordered[0];
      this.deps.audit({ kind: 'green-pr-automerge', event: 'would-merge', pr: target.number, head: target.headRefOid });
      this.deps.saveState(state);
      return { acted: false, reason: 'dry-run' };
    }

    let r: ActResult = { acted: false, outcome: null };
    for (const target of ordered) {
      try {
        r = await this.act(target, state, floor, leaseCurrent);
        this.deps.saveState(state);
      } finally {
        r.settle?.(); // only an attempt THIS call spawned has a settle: released after the save
      }
      // Only a PR whose own episode rules it out this tick passes the turn on;
      // any real attempt (or a reason that applies to every PR) ends the tick.
      if (!PASS_ON.has(r.outcome ?? '')) break;
      this.deps.audit({ kind: 'green-pr-automerge', event: 'skipped:episode', pr: target.number, outcome: r.outcome });
    }
    return { acted: r.acted, reason: r.acted ? 'acted' : 'skipped' };
  }

  // ---- candidate gathering -----------------------------------------------

  private async gather(prs: PrSummary[], state: GreenPrState, floor: 'local' | 'actions' = 'actions', handoffPr?: number):
    Promise<{ eligible: PrSummary[]; snapshotEntries: GreenPrSnapshotEntry[]; handoffWait?: string }> {
    const eligible: PrSummary[] = [];
    const snapshotEntries: GreenPrSnapshotEntry[] = [];
    const nowMs = this.deps.now();
    let handoffWait: string | undefined;

    for (const pr of prs) {
      // Skip an already-armed PR (mergerunner-auto-arm-handoff Blocker 2 — re-arm
      // thrash). An armed PR is GitHub's and never re-enters the act path; it
      // re-enters ONLY after reconciliation clears armedAt. The GitHub-side
      // autoMergeArmed flag (cheap-pass, from the widened PrSummary) is the belt
      // that catches a lease move where the local episode is stale/absent
      // (Blocker 4). It is still surfaced in the Layer-2 snapshot so status sees it.
      const localArmed = state.episodes[pr.number]?.armedAt != null;
      const githubArmed = pr.autoMergeArmed === true;
      if (localArmed || githubArmed) {
        if (pr.number === handoffPr) handoffWait = 'already-armed';
        this.deps.audit({ kind: 'green-pr-automerge', event: 'skipped:already-armed', pr: pr.number, source: localArmed ? 'local-episode' : 'github' });
        snapshotEntries.push({ pr: pr.number, headRefName: pr.headRefName, headRefOid: pr.headRefOid, kind: 'mergeable' });
        continue;
      }
      const verdict = classifyCandidate(pr, this.cfg.agentNamespace,
        floor === 'local'
          ? { floor, hasRecord: this.recordFor(pr), expectedGhLogin: this.cfg.expectedGhLogin }
          : { floor, expectedGhLogin: this.cfg.expectedGhLogin });
      // Hold-release debounce (R3): a PR that WAS held resumes only after the
      // marker is absent for holdReleaseTicks AND tickIntervalMs elapsed.
      const heldNow = holdReasonOf(pr) !== null;
      const deb = debounceHoldRelease(state.holdMemory[pr.number], heldNow, nowMs, this.cfg.holdReleaseTicks, this.cfg.tickIntervalMs);
      if (deb.mem) state.holdMemory[pr.number] = deb.mem; else delete state.holdMemory[pr.number];

      if (!verdict.eligible) {
        if (pr.number === handoffPr) handoffWait = verdict.skip;
        if (verdict.skip === 'held' && deb.transition === 'released') {
          this.deps.audit({ kind: 'green-pr-automerge', event: 'hold-released', pr: pr.number });
        }
        if (verdict.skip === 'no-checks-ran') {
          // Say so: zero GitHub Actions checks on this head is NOT green.
          this.deps.audit({ kind: 'green-pr-automerge', event: 'waiting', class: 'no-checks-ran', pr: pr.number, head: pr.headRefOid });
        }
        // GitHub answers UNKNOWN mergeability in list results until something reads the PR
        // itself, and every merge resets it for the others: a verified PR could sit unseen
        // tick after tick (2026-11-02). One direct read makes GitHub compute it, so the next
        // tick sees MERGEABLE. Only for verified heads (a passing local record, or green checks
        // under the actions floor), so this costs one read per ready PR. The read also asks for
        // `mergeable` (REFETCH_PR_JSON_FIELDS), belt-and-braces: a direct read alone was seen to do it.
        if (verdict.skip === 'not-mergeable' && pr.mergeable === 'UNKNOWN' && (floor === 'local' ? this.recordFor(pr) : pr.statusRollup === 'SUCCESS')) {
          this.deps.audit({ kind: 'green-pr-automerge', event: 'waiting', class: 'mergeability-unknown', pr: pr.number, head: pr.headRefOid });
          try { await this.deps.refetchPr(pr.number); } catch { /* @silent-fallback-ok: the read only nudges GitHub to compute mergeability; the next tick lists the result either way */ }
        }
        continue;
      }
      // verdict.eligible but the hold debounce may still hold it back this tick.
      if (heldNow || !deb.resumeEligible) {
        if (pr.number === handoffPr) handoffWait = heldNow ? 'held' : 'hold-release-debounce';
        continue;
      }
      // This head was refused for want of an independent review: nothing changes until a
      // new head (the committed trace) arrives, so do not spawn safe-merge again for it.
      const prior = state.episodes[pr.number];
      if (prior?.lastOutcome === NEEDS_INDEPENDENT_REVIEW && prior.headRefOid === pr.headRefOid) {
        if (pr.number === handoffPr) handoffWait = 'needs-independent-review';
        snapshotEntries.push({ pr: pr.number, headRefName: pr.headRefName, headRefOid: pr.headRefOid, kind: 'mergeable' });
        continue;
      }

      // Code-owner gate (enumerated to exhaustion). The ONLY PRs the watcher routes to the
      // operator are those touching a CODEOWNERS-owned file (the constitution): they wait
      // for GitHub's code-owner review. Protected-path and harness-changing PRs are no longer
      // routed to the operator; the local floor admits them only with an independent second
      // pass recorded by the verifier (directive 2026-10-22; spec local-verify-merge-authority).
      let co: CodeOwnedPathsVerdict;
      try {
        co = await this.deps.codeOwnedPaths(pr);
      } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */
        co = { touches: false, files: [], unverifiable: true };
      }
      if (co.unverifiable) {
        if (pr.number === handoffPr) handoffWait = 'code-owners-unverifiable';
        this.deps.audit({ kind: 'green-pr-automerge', event: 'waiting', class: 'code-owners-unverifiable', pr: pr.number });
        continue;
      }
      if (co.touches && pr.reviewDecision !== 'APPROVED' && co.ownerApproved !== true) {
        if (pr.number === handoffPr) handoffWait = 'code-owner-review';
        // Waits for the code owner's review on GitHub (GitHub enforces it; this only avoids a refused merge).
        snapshotEntries.push({ pr: pr.number, headRefName: pr.headRefName, headRefOid: pr.headRefOid, kind: 'code-owner-review', title: String(pr.title ?? '').slice(0, 256), ownerFiles: co.files.slice(0, 50) });
        this.deps.audit({ kind: 'green-pr-automerge', event: 'waiting', class: 'code-owner-review', pr: pr.number, files: co.files.slice(0, 10) });
        await this.refreshAggregate(state, [`PR #${pr.number} changes ${co.files.slice(0, 3).join(', ')} — it waits for your code-owner review on GitHub`]);
        continue;
      }
      // The watcher's own-source protection, kept only as the SAME independent-review
      // requirement: on the local floor the verifier's record carries it (safe-merge
      // refuses without it); on the actions floor there is no record, so the watcher
      // checks the head itself. Never routed to the operator.
      if (floor === 'actions' && (co.protectedFiles?.length ?? 0) > 0) {
        let rv: IndependentReviewVerdict;
        try {
          rv = this.deps.independentReviewAtHead
            ? await this.deps.independentReviewAtHead(pr, co.protectedFiles!)
            : { ok: false, unverifiable: true, problem: 'review-reader-unwired' };
        } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge */
          rv = { ok: false, unverifiable: true, problem: 'review-read-failed' };
        }
        if (!rv.ok) {
          if (pr.number === handoffPr) handoffWait = 'needs-independent-review';
          this.deps.audit({ kind: 'green-pr-automerge', event: 'waiting', class: 'needs-independent-review', pr: pr.number, head: pr.headRefOid, problem: rv.problem ?? null });
          continue;
        }
      }
      eligible.push(pr);
      snapshotEntries.push({ pr: pr.number, headRefName: pr.headRefName, headRefOid: pr.headRefOid, kind: 'mergeable' });
    }
    return { eligible, snapshotEntries, handoffWait };
  }

  /**
   * Make an authored-but-out-of-namespace list distinguishable from an idle
   * repository. One audit/attention line is emitted per distinct mismatch
   * episode; the live state clears as soon as the configured prefix matches.
   */
  private async observeNamespaceMismatch(
    prs: PrSummary[],
    state: GreenPrState,
  ): Promise<boolean> {
    const outside = prs.filter((pr) => !this.ownership(pr).owned);
    const mismatched = prs.length > 0 && outside.length === prs.length;
    if (!mismatched) {
      if (state.namespaceMismatch) {
        this.deps.audit({
          kind: 'green-pr-automerge',
          event: 'namespace-mismatch-recovered',
          namespace: state.namespaceMismatch.namespace,
        });
        delete state.namespaceMismatch;
      }
      return false;
    }

    const sampleBranches = outside.map((pr) => pr.headRefName).sort().slice(0, 5);
    const fingerprint = `${this.cfg.agentNamespace}\u0000${sampleBranches.join('\u0000')}`;
    const prior = state.namespaceMismatch;
    state.namespaceMismatch = {
      firstSeenAt: prior?.firstSeenAt ?? this.deps.now(),
      lastSeenAt: this.deps.now(),
      namespace: this.cfg.agentNamespace,
      openPrCount: prs.length,
      sampleBranches,
      fingerprint,
    };
    if (prior?.fingerprint !== fingerprint) {
      this.deps.audit({
        kind: 'green-pr-automerge',
        event: 'namespace-mismatch',
        namespace: this.cfg.agentNamespace,
        openPrCount: prs.length,
        sampleBranches,
      });
      await this.refreshAggregate(state, [
        `configuration:branch-namespace-mismatch — saw ${prs.length} authored open PR(s), ` +
        `but none starts with ${this.cfg.agentNamespace}/ or is a same-repo PR by ${this.cfg.expectedGhLogin || 'the configured login'} (examples: ${sampleBranches.join(', ')})`,
      ]);
    }
    return true;
  }

  // ---- act ----------------------------------------------------------------

  /**
   * Since when the head of a PR new to this machine is unchanged. Right after a start GitHub's own time of the PR's last
   * change counts (a push moves it), so a new leader does not begin at zero; missing or in the future ⇒ now.
   */
  private unchangedSince(pr: PrSummary, nowMs: number): number {
    const at = this.startRound && pr.updatedAt ? Date.parse(pr.updatedAt) : NaN;
    return at <= nowMs ? at : nowMs;
  }

  /**
   * Request a verify for each namespace candidate (not held, not draft,
   * mergeable) with no record for its current (pr, head, base) whose head has
   * been unchanged for VERIFY_HEAD_STABLE_MS — oldest-ready first, at most
   * AUTO_VERIFY_REQUESTS_PER_PASS a pass from a finite cycle (nextVerifySlots). None while
   * `main` is not healthy (an unreadable health is not healthy), unless it is only unknown (mainOnlyUnknown). The service
   * dedupes and caps the queue.
   */
  private async requestVerifies(prs: PrSummary[], state: GreenPrState, leaseCurrent: () => boolean): Promise<void> {
    const lv = this.localVerify;
    if (!lv) return;
    const nowMs = this.deps.now();
    const seen = state.headSeen ?? {};
    const next: Record<number, { head: string; firstSeenAt: number }> = {};
    for (const pr of prs) {
      const prior = seen[pr.number];
      next[pr.number] = prior && prior.head === pr.headRefOid ? prior : { head: pr.headRefOid, firstSeenAt: prior ? nowMs : this.unchangedSince(pr, nowMs) };
    }
    state.headSeen = next;
    let health: string | null = null;
    try { health = lv.mainHealth(); } catch { /* @silent-fallback-ok: local-verify fail-safe — unreadable main health requests nothing */ health = null; }
    const unknownMain = health === 'main-suspect' && safeBool(() => { const m = lv.mainState?.(); return !!m && mainOnlyUnknown(m); });
    if (health !== 'healthy' && !unknownMain) return;
    // Review precheck (the one safe-merge runs): a verify is requested only for a
    // PR that could merge once verified. Unreadable policy ⇒ request nothing.
    let policy: RulesetReviewPolicy | null = null;
    try { policy = this.deps.rulesetReviewPolicy ? await this.deps.rulesetReviewPolicy() : null; } catch { /* @silent-fallback-ok: local-verify fail-safe — an unreadable review policy requests nothing */ policy = null; }
    if (!policy) return;
    const epoch = safeNum(() => this.deps.leaseEpoch(), 0);
    if (this.failedBefore.epoch !== epoch) this.failedBefore = { epoch, heads: new Map() };
    const failedBefore = this.failedBefore.heads;
    const needsReview = reviewRequired({ policy });
    const readySince = state.reviewReadySince ?? {};
    const nextReady: Record<number, number> = {};
    for (const pr of prs) {
      if (!reviewPrecheckPasses({ policy, reviewDecision: pr.reviewDecision ?? null })) continue;
      nextReady[pr.number] = readySince[pr.number] ?? nowMs;
    }
    state.reviewReadySince = nextReady;
    // Ready = when the precheck started passing, or the PR's open time when no review is required.
    const readyAt = (pr: PrSummary): number => {
      if (!needsReview) {
        const opened = pr.createdAt ? Date.parse(pr.createdAt) : NaN;
        if (Number.isFinite(opened)) return opened;
      }
      return nextReady[pr.number];
    };
    let ready = prs
      .filter((pr) => nextReady[pr.number] !== undefined)
      .filter((pr) => classifyCandidate(pr, this.cfg.agentNamespace, { floor: 'local', hasRecord: false, expectedGhLogin: this.cfg.expectedGhLogin }).skip === 'no-verify-record')
      .filter((pr) => !this.recordFor(pr))
      // Red under the leader before: this machine has no record of it, and must not test it again. Its own status
      // loop may already have written "awaiting-verify" over the red, so GitHub's list is asked too (anyFailedBefore below).
      .filter((pr) => !(unknownMain && pr.failingChecks?.some((c) => c.name === LOCAL_VERIFY_CHECK)) && !failedBefore.get(pr.headRefOid))
      .filter((pr) => {
        const wait = next[pr.number].firstSeenAt + VERIFY_HEAD_STABLE_MS - nowMs;
        if (wait > 0) this.headWaitMs = Math.min(wait, this.headWaitMs ?? wait);
        return wait <= 0;
      })
      .sort((a, b) => (readyAt(a) - readyAt(b)) || (a.number - b.number));
    let slots = nextVerifySlots(ready, state.verifyCycle);
    // One read per head and lead, only for a head about to be asked for. A failed one gives its place to the next.
    while (unknownMain && await this.anyFailedBefore(slots.picks, failedBefore)) {
      ready = ready.filter((pr) => !failedBefore.get(pr.headRefOid));
      slots = nextVerifySlots(ready, state.verifyCycle);
    }
    const { picks, cycle, startedCycle } = slots;
    // Every chosen slot is consumed before its request: a refusal, a queue-full answer or a
    // throw never puts it back, so the cycle always ends after at most ceil(size / budget) passes.
    state.verifyCycle = cycle;
    delete state.verifyRotation;
    for (const pr of picks) {
      try {
        if (!leaseCurrent()) return;
        const r = await (unknownMain ? lv.requestVerify(pr.number, { head: pr.headRefOid, base: pr.baseRefName ?? '' }) : lv.requestVerify(pr.number));
        this.deps.audit({ kind: 'green-pr-automerge', event: 'verify-requested', pr: pr.number, head: pr.headRefOid, result: summarize(r) });
      } catch (e) { /* @silent-fallback-ok: local-verify fail-safe — a failed request is retried next cycle */
        this.deps.audit({ kind: 'green-pr-automerge', event: 'verify-request-failed', pr: pr.number, detail: String((e as Error)?.message).slice(0, 200) });
      }
    }
    if (ready.length > picks.length) {
      // Ready heads not requested this pass: still in this cycle, or deferred to the next one.
      const inCycle = new Set(cycle.map((c) => c.pr));
      const picked = new Set(picks.map((p) => p.number));
      this.deps.audit({
        kind: 'green-pr-automerge', event: 'verify-requests-bounded', ready: ready.length, requested: picks.length,
        cycleRemaining: cycle.length, nextCycle: ready.filter((p) => !inCycle.has(p.number) && !picked.has(p.number)).length,
        cycleStarted: startedCycle, budget: AUTO_VERIFY_REQUESTS_PER_PASS,
      });
    }
  }

  /** Reads what is not known yet of these heads into `known`; true when one of them failed under the leader before. */
  private async anyFailedBefore(picks: PrSummary[], known: Map<string, boolean>): Promise<boolean> {
    let any = false;
    for (const pr of picks) {
      if (known.has(pr.headRefOid)) continue;
      let failed: boolean | null = null;
      try { failed = await this.deps.verifyFailedBefore?.(pr.headRefOid) ?? null; } catch { /* @silent-fallback-ok: an unreadable answer asks for the test, as before */ failed = null; }
      known.set(pr.headRefOid, failed === true);
      if (!failed) continue;
      any = true;
      this.deps.audit({ kind: 'green-pr-automerge', event: 'verify-not-requested', reason: 'failed-under-the-leader-before', pr: pr.number, head: pr.headRefOid });
    }
    return any;
  }

  private admittedOnUnhealthyMain(target: PrSummary): boolean {
    return !!target.baseRefName && this.localVerify?.admittedOnUnhealthyMain?.(target.number, target.headRefOid, target.baseRefName) === true;
  }

  /**
   * One merge attempt for `target`. `acted` = a real, intended terminal action (merged or
   * armed), `outcome` = the classified result or the skip reason (the hand-off's answer).
   */
  private async act(target: PrSummary, state: GreenPrState, floor: 'local' | 'actions', leaseCurrent: () => boolean, expectedBaseSha?: string,
    proof?: HandoffTarget['proof'], via: 'tick' | 'hand-off' = 'tick'): Promise<ActResult> {
    const skip = (outcome: string): ActResult => ({ acted: false, outcome });
    // fix-classification §2: a rate limit is the account's, so no PR is attempted until the reset.
    if (state.rateLimitedUntil && this.deps.now() < state.rateLimitedUntil) return skip('deferred:rate-limited');
    // Identity contract (R4): verify gh login matches expectedGhLogin (TTL cached).
    const idOk = await this.identityOk(state);
    if (idOk !== 'ok') {
      this.deps.audit({ kind: 'green-pr-automerge', event: `skipped:${idOk}` });
      return skip(`skipped:${idOk}`);
    }

    // Episode ladder eligibility.
    let ep = state.episodes[target.number];
    if (ep && ep.headRefOid !== target.headRefOid) {
      const re = maybeRearm(ep, target.headRefOid, this.ladderCfg());
      if (re === null) {
        this.deps.audit({ kind: 'green-pr-automerge', event: 'gave-up-rearm-exhausted', pr: target.number });
        return skip('gave-up-rearm-exhausted');
      }
      ep = re;
      state.episodes[target.number] = ep;
    }
    // fix-classification §2: a change-class refusal is re-read sooner when the PR's head or labels change.
    if (ep?.lastOutcome?.startsWith('refused:change-class-') && ep.changeClassKey !== undefined && ep.changeClassKey !== changeClassKey(target)) {
      ep.nextEligibleAt = undefined;
    }
    if (!episodeEligible(ep, this.deps.now())) return skip('episode-not-eligible');

    // Contract probe BEFORE every attempt (round-3: mid-run checkout swap).
    const probe = await this.deps.runner.probeContract();
    if (!probe.ok) {
      this.deps.audit({ kind: 'green-pr-automerge', event: 'skipped:safe-merge-contract' });
      return skip('skipped:safe-merge-contract');
    }

    // Re-fetch hold/state immediately before acting (R3 residual window bound).
    let live: Awaited<ReturnType<GreenPrAutoMergerDeps['refetchPr']>>;
    try {
      live = await this.deps.refetchPr(target.number);
    } catch (e) {
      // A thrown pre-attempt PR read is a failed read, never a vanished PR (B38), on every proof. It must not
      // escape: the routine tick calls act() with no catch, and an unhandled rejection is fatal to the server.
      // A current-main hand-off keeps its exact old audit; every other proof gets its own event name.
      this.deps.audit({ kind: 'green-pr-automerge', event: proof === 'current-base' ? 'current-base-handoff-refused' : 'pre-act-read-failed',
        pr: target.number, reason: 'handoff-read-failed', stage: 'pre-act', detail: String((e as Error)?.message).slice(0, 200) });
      return skip('handoff-read-failed');
    }
    if (!live) { this.deps.audit({ kind: 'green-pr-automerge', event: 'skipped:vanished', pr: target.number }); return skip('skipped:vanished'); }
    if (live.state !== 'OPEN') { const o = live.state === 'MERGED' ? 'merged-by-other' : 'closed-by-other'; this.recordOutcome(state, target, o); return skip(o); }
    if (live.isDraft || holdReasonOf({ isDraft: live.isDraft, title: live.title, labels: live.labels })) {
      this.deps.audit({ kind: 'green-pr-automerge', event: 'skipped:held-on-refetch', pr: target.number });
      return skip('skipped:held-on-refetch');
    }
    // Authoritative pre-arm gate (mergerunner-auto-arm-handoff Blocker 4 — defense
    // in depth): if the cheap-pass autoMergeArmed was stale-false but the live
    // refetchPr shows auto-merge already armed, REFUSE to re-arm right before
    // spawning. Synthesize the local episode so reconciliation tracks the merge.
    if (live.autoMergeRequest) {
      this.deps.audit({ kind: 'green-pr-automerge', event: 'skipped:already-armed-on-refetch', pr: target.number });
      const ep = state.episodes[target.number] ?? { pr: target.number, headRefOid: target.headRefOid, attempts: 0, rearmEpisodes: 0, state: 'active' as const };
      ep.armedAt = ep.armedAt ?? this.deps.now();
      ep.armedHead = ep.armedHead ?? (live.autoMergeRequest.expectedHeadOid ?? live.headRefOid);
      ep.lastOutcome = 'armed';
      state.episodes[target.number] = ep;
      return skip('skipped:already-armed-on-refetch');
    }
    if (live.headRefOid !== target.headRefOid) {
      this.deps.audit({ kind: 'green-pr-automerge', event: 'skipped:head-moved', pr: target.number });
      return skip('skipped:head-moved');
    }
    if (expectedBaseSha) {
      let actualMainSha: string | null = null;
      try { actualMainSha = await this.deps.readMainHead?.() ?? null; } catch { /* @silent-fallback-ok: unreadable live main refuses a proof-bearing handoff */ }
      const baseMatches = live.baseRefName === 'main' && actualMainSha === expectedBaseSha;
      // A hand-off that names no current-main proof (a stacked tree) needs a healthy main.
      const mainHealthy = this.localVerify?.mainHealth() === 'healthy'
        || (proof === 'current-base' && this.admittedOnUnhealthyMain(target));
      if (proof === 'current-base' && !baseMatches) {
        // Still before any merge attempt: an unreadable main stays distinct from a moved one.
        const reason = live.baseRefName !== 'main' ? 'current-base-pr-not-main'
          : actualMainSha === null || !/^[0-9a-f]{40}$/i.test(actualMainSha) ? 'current-base-main-unreadable' : 'current-base-moved';
        this.deps.audit({ kind: 'green-pr-automerge', event: 'current-base-handoff-refused', pr: target.number,
          reason, expectedBaseSha, actualMainSha, prBaseRefOid: live.baseRefOid ?? null, stage: 'pre-act' });
        return skip(reason);
      }
      if (!baseMatches || !mainHealthy) {
        this.deps.audit({ kind: 'green-pr-automerge', event: 'stacked-handoff-refused', pr: target.number,
          reason: !baseMatches ? 'stacked-base-moved' : 'main-not-healthy', expectedBaseSha, actualMainSha, prBaseRefOid: live.baseRefOid ?? null });
        return skip(!baseMatches ? 'stacked-base-moved' : 'main-not-healthy');
      }
    }

    // In-process single flight, re-checked HERE (the top-of-tick check happened several awaits
    // ago; two ticks can both pass it): an attempt already running means this call spawns
    // nothing and owns nothing to release.
    if (this.inFlight || this.inFlightDone) {
      this.deps.audit({ kind: 'green-pr-automerge', event: 'skipped:busy-in-act', pr: target.number });
      return skip('skipped:busy-in-act');
    }
    // The same answers for both routes, read after the last await: a hold in the queue, an unhealthy
    // main this change was not tested on, and a lease lost since the round began stop the merge.
    if (floor === 'local' && this.localVerify) {
      if (this.localVerify.isHeldByOperator?.(target.number)) {
        this.deps.audit({ kind: 'green-pr-automerge', event: 'skipped:operator-held', pr: target.number, via });
        return skip('skipped:operator-held');
      }
      if (this.localVerify.mainHealth() !== 'healthy' && !this.admittedOnUnhealthyMain(target)) {
        this.deps.audit({ kind: 'green-pr-automerge', event: 'skipped:main-not-healthy', pr: target.number, via });
        return skip('main-not-healthy');
      }
    }
    if (!leaseCurrent()) {
      this.deps.audit({ kind: 'green-pr-automerge', event: 'skipped:lease-lost-before-merge', pr: target.number, via });
      return skip('not-lease-holder');
    }
    // Spawn (the MergeRunner owns the durable in-flight record). The release is a local,
    // handed back on the result: the owning tick settles it after its saveState, never here.
    // Last check before the irreversible step: a halt set by a concurrent tick (latch or
    // in-process fence) after this tick passed its gate stops this merge too.
    if (this.haltedInProcess) return skip('disabled:halt-failed');
    const lateGate = this.deps.latches.isMergeAllowed();
    if (!lateGate.allowed) {
      this.deps.audit({ kind: 'green-pr-automerge', event: 'skipped:halted-before-merge', pr: target.number, reason: lateGate.reason, ...(lateGate.detail ? { detail: lateGate.detail } : {}) });
      return skip(`disabled:${lateGate.reason}`);
    }
    this.inFlight = true;
    let release: () => void = () => {};
    const done = new Promise<void>((r) => { release = r; });
    this.inFlightDone = done;
    const settle = () => {
      if (this.inFlightDone === done) this.inFlightDone = null;
      release();
    };
    let result: MergeRunResult;
    let close: ReturnType<NonNullable<typeof this.observeWrite>>;
    let observation: 'confirmed' | 'declined' | 'unknown' = 'unknown';
    try {
      // Which path merged, on which floor, with the head's check rollup (Chief 130942a7, 2026-12-19: #4809's path had to be
      // inferred from the absence of a hand-off line).
      this.deps.audit({ kind: 'green-pr-automerge', event: 'merge-attempted', pr: target.number, head: target.headRefOid,
        via, floor, rollup: target.statusRollup ?? null, ...(proof ? { proof } : {}), ...(expectedBaseSha ? { expectedBaseSha } : {}) });
      try {
        if (floor === 'local') {
          // Only a proof-bearing handoff read protected main above. A PR field can lag.
          const advisoryMain = live.baseRefName === 'main' && /^[a-f0-9]{40}$/i.test(live.baseRefOid ?? '')
            ? live.baseRefOid! : null;
          close = this.observeWrite?.({ repo: this.cfg.repo, writer: via === 'hand-off' ? 'handoff' : 'periodic',
            mergePr: target.number, mergeHead: target.headRefOid, expectedMain: expectedBaseSha ?? null, advisoryMain });
        }
      } catch { /* @silent-fallback-ok: telemetry cannot veto a merge */ }
      // The local floor always merges synchronously (neither --auto nor --admin),
      // whatever mergeStrategy says (local-verify-merge-authority §2/§3).
      result = await this.deps.runner.run({
        pr: target.number, headRefOid: target.headRefOid, repo: this.cfg.repo,
        ...(expectedBaseSha ? { expectedBaseSha } : {}),
        ...(floor === 'local' ? { strategy: 'sync' as const } : {}),
      });
      if (result.confirmedMerged) this.lastLanded = { pr: target.number, head: target.headRefOid };
      observation = result.confirmedMerged ? 'confirmed'
        : /^(skipped|refused):/.test(result.outcome) ? 'declined' : 'unknown';
    } catch (e) { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */
      result = { outcome: `error:runner-${String((e as Error)?.message).slice(0, 40)}`, confirmedMerged: false };
    } finally {
      this.inFlight = false;
      try { close?.(observation); } catch { /* @silent-fallback-ok: preserve the runner result on telemetry failure */ }
    }
    try {
      const acted = this.afterRun(target, state, result);
      this.journalMergeStep(target, state, result, acted.outcome);
      if (acted.outcome === 'armed') await this.disarmIfHaltedMeanwhile(target.number, state);
      return { ...acted, settle };
    } catch (e) { /* @silent-fallback-ok: the bookkeeping failed, the attempt itself is over; the waiter must still be released */
      this.deps.audit({ kind: 'green-pr-automerge', event: 'post-run-error', pr: target.number, detail: String((e as Error)?.message).slice(0, 200) });
      return { acted: false, outcome: 'error:post-run', settle };
    }
  }

  /**
   * One journal line for a merge step that did not merge or arm: a fixed category, how long it ran and
   * which attempt it was for this PR (14 Dec 2026: #4707 sat green twelve minutes and the journal could
   * not say why). Record only; written after the bookkeeping, so `attempt` counts this one.
   */
  private journalMergeStep(target: PrSummary, state: GreenPrState, result: MergeRunResult, outcome: string | null): void {
    if (!outcome || outcome === 'merged' || outcome === 'armed') return;
    // A runner or spawn throw puts 40 characters of its message in the outcome; the journal keeps a fixed label.
    const label = /^error:(runner|spawn)-/.test(outcome) ? outcome.replace(/^(error:(?:runner|spawn))-[\s\S]*$/, '$1') : outcome;
    try {
      this.deps.audit({ kind: 'green-pr-automerge', event: 'merge-step-failed', pr: target.number, outcome: label,
        category: result.failureCategory ?? (outcome === 'error:merge-unconfirmed' ? 'unconfirmed' : 'unclassified'),
        ...(typeof result.elapsedMs === 'number' ? { elapsedMs: result.elapsedMs } : {}),
        attempt: state.episodes[target.number]?.attempts ?? null });
    } catch { /* @silent-fallback-ok: the journal line is record only; a failing sink never changes the attempt's result */ }
  }

  /**
   * An arm that was already running when a halt landed finishes after the halt's disarm sweep.
   * Take it back at once so GitHub is not left authorized to merge behind a stop.
   */
  private async disarmIfHaltedMeanwhile(pr: number, state: GreenPrState): Promise<void> {
    let stopped = this.haltedInProcess;
    if (!stopped) {
      try { stopped = !this.deps.latches.isMergeAllowed().allowed; } catch { /* @silent-fallback-ok: an unreadable gate counts as stopped, the safe direction */ stopped = true; }
    }
    if (!stopped) return;
    let ok = false;
    try { ok = await this.deps.disarmArmedEpisodes(pr); } catch { /* @silent-fallback-ok: an honest failed disarm, audited below */ ok = false; }
    const ep = state.episodes[pr];
    if (ok) {
      if (ep) { delete ep.armedAt; delete ep.armedHead; delete ep.overdue; delete ep.overdueSurfacedAt; }
      this.deps.audit({ kind: 'green-pr-automerge', event: 'disarmed-after-halt', pr });
    } else {
      this.deps.audit({ kind: 'green-pr-automerge', event: 'disarm-failed', pr, reason: 'armed-after-halt' });
      void this.refreshAggregate(state, [`PR #${pr} was armed while merging was being stopped and could not be disarmed; it may still merge on GitHub`]);
    }
  }

  /** The bookkeeping after an attempt (breaker, B10 classification, the episode ladder). */
  private afterRun(target: PrSummary, state: GreenPrState, result: MergeRunResult): ActResult {
    if (result.priorRecord && result.priorRecord !== 'orphan-reap-incomplete') {
      this.deps.audit({ kind: 'green-pr-automerge', event: result.priorRecord === 'orphan-presumed-foreign' ? 'orphan-presumed-foreign' : 'orphan-reaped', outcome: result.priorRecord, viaRun: true });
    }

    if (result.deadlineKilled) {
      state.breaker = feedBreaker(state.breaker, 'deadline-kill', this.deps.now(), this.breakerCfg());
    }

    // B10: classify "merged" ONLY on independent confirmation. This rewrite is
    // gated on outcome === 'merged' and MUST NOT touch 'armed' — an `armed`
    // result carries confirmedMerged:false BY DESIGN (the merge has not landed
    // at arm time; the independent confirm happens ONE TICK LATER in
    // reconcileArmed). Generalizing this to a merged-MIRROR form
    // ((merged || armed) && !confirmedMerged → error) would rewrite every
    // legitimate armed into an error and give up on a PR GitHub genuinely armed
    // — the exact inverse of intent. Do NOT do that (mergerunner-auto-arm-
    // handoff Blocker B).
    const outcome = result.outcome === 'merged' && !result.confirmedMerged ? 'error:merge-unconfirmed' : result.outcome;
    if (outcome === 'deferred:rate-limited') {
      const now = this.deps.now();
      const until = typeof result.retryAt === 'number' && result.retryAt > now ? result.retryAt : now + RATE_LIMIT_FALLBACK_MS;
      state.rateLimitedUntil = Math.min(until, now + RATE_LIMIT_CEILING_MS);
    }
    this.recordOutcome(state, target, outcome, result.armedHead, result.reasons, isTransientReadDetail(result.detail));
    // `act()` returns "did the watcher perform a real, intended terminal action"
    // — NOT "did the PR merge." Both `merged` (immediate) and `armed`
    // (terminal-success-pending; GitHub now owns the merge, the slot is freed,
    // the episode is stamped armedAt) are real terminal actions → acted:true.
    return { acted: outcome === 'merged' || outcome === 'armed', outcome, ...(result.detail ? { detail: result.detail } : {}) };
  }

  private recordOutcome(state: GreenPrState, target: PrSummary, outcome: string, armedHead?: string, reasons?: string[], failedRead = false): void {
    // Fixed reason codes only (MergeRunner.classifyResultProblem), bound to the head they were judged on.
    const why = reasons && reasons.length ? { reasons, reasonsHead: target.headRefOid } : {};
    // A queued CI floor is ordinary backpressure, not a failed merge attempt.
    // The next watcher tick rechecks this immutable head.
    if (outcome === 'deferred:checks-pending') {
      const ep: Episode = state.episodes[target.number] ?? { pr: target.number, headRefOid: target.headRefOid, attempts: 0, rearmEpisodes: 0, state: 'active' };
      ep.lastOutcome = outcome;
      ep.nextEligibleAt = this.deps.now() + 5 * 60_000;
      state.episodes[target.number] = ep;
      this.deps.audit({ kind: 'green-pr-automerge', event: outcome, pr: target.number, ...why });
      return;
    }
    // An earlier attempt's safe-merge may still be alive and its identity could
    // not be confirmed, so the runner refused to start a second one. Not this
    // PR's failure: no ladder attempt, no breaker feed. ONE attention line
    // (posted only when new), cleared when the runner can attempt again.
    if (outcome === 'skipped:orphan-unresolved') {
      const ep: Episode = state.episodes[target.number] ?? { pr: target.number, headRefOid: target.headRefOid, attempts: 0, rearmEpisodes: 0, state: 'active' };
      ep.lastOutcome = outcome;
      state.episodes[target.number] = ep;
      this.deps.audit({ kind: 'green-pr-automerge', event: outcome, pr: target.number, ...why });
      if (!(state.attentionLines ?? []).includes(ORPHAN_UNRESOLVED_LINE)) {
        void this.refreshAggregate(state, [ORPHAN_UNRESOLVED_LINE]);
      }
      return;
    }
    this.clearOrphanUnresolvedLine(state);
    // auto-merge-unavailable (repo setting OFF) — terminal-non-ladder. A
    // PERMANENT condition; do NOT burn maxAttempts over three pointless ticks
    // and do NOT silently flip to --admin (signal, not authority). Record the
    // refusal + raise ONE attention line; the operator chooses.
    if (outcome === 'refused:auto-arm-unavailable') {
      const ep: Episode = state.episodes[target.number] ?? { pr: target.number, headRefOid: target.headRefOid, attempts: 0, rearmEpisodes: 0, state: 'active' };
      ep.lastOutcome = outcome;
      ep.lastAttemptAt = this.deps.now();
      state.episodes[target.number] = ep;
      this.deps.audit({ kind: 'green-pr-automerge', event: 'auto-merge-unavailable', pr: target.number });
      void this.refreshAggregate(state, [`PR #${target.number} is green but I could not arm auto-merge — "Allow auto-merge" is disabled on the repo. Enable it, or set mergeStrategy:'admin'.`]);
      return;
    }

    if (outcome === NEEDS_INDEPENDENT_REVIEW) {
      // A flagged record (harness-changing / protected-path / skips / tests removed)
      // without the independent second pass. That is the AGENT's work — run the second
      // pass and commit its trace (a new head) — never an operator approval
      // (directive 2026-10-22). Terminal for THIS head, no ladder, no attention item;
      // gather() skips the head until it moves.
      const ep: Episode = state.episodes[target.number] ?? { pr: target.number, headRefOid: target.headRefOid, attempts: 0, rearmEpisodes: 0, state: 'active' };
      ep.headRefOid = target.headRefOid;
      ep.lastOutcome = outcome;
      ep.lastAttemptAt = this.deps.now();
      state.episodes[target.number] = ep;
      this.deps.audit({ kind: 'green-pr-automerge', event: 'needs-independent-review', pr: target.number, head: target.headRefOid });
      return;
    }

    // fix-classification §2: neither refusal consumes the ladder's attempts or reaches gave-up.
    if (outcome === 'refused:change-class-policy' || outcome === 'refused:change-class-transient') {
      const ep: Episode = state.episodes[target.number] ?? { pr: target.number, headRefOid: target.headRefOid, attempts: 0, rearmEpisodes: 0, state: 'active' };
      const now = this.deps.now();
      if (outcome === 'refused:change-class-policy') {
        ep.nextEligibleAt = now + CHANGE_CLASS_POLICY_REREAD_MS;
        ep.changeClassBackoffMs = undefined;
      } else {
        const backoff = ep.lastOutcome === 'refused:change-class-transient' && ep.changeClassBackoffMs
          ? Math.min(ep.changeClassBackoffMs * 2, CHANGE_CLASS_BACKOFF_CEILING_MS) : CHANGE_CLASS_BACKOFF_FLOOR_MS;
        ep.changeClassBackoffMs = backoff;
        ep.nextEligibleAt = now + backoff;
      }
      ep.lastOutcome = outcome;
      ep.lastAttemptAt = now;
      ep.changeClassKey = changeClassKey(target);
      state.episodes[target.number] = ep;
      this.deps.audit({ kind: 'green-pr-automerge', event: outcome, pr: target.number, ...why });
      return;
    }
    if (outcome === 'deferred:rate-limited') {
      // The account's, not this PR's: no episode change and no backoff (the tick-wide wait is set in afterRun).
      this.deps.audit({ kind: 'green-pr-automerge', event: outcome, pr: target.number, ...why, until: state.rateLimitedUntil });
      return;
    }

    if (outcome === 'refused:constitution-counterpart') {
      // Waiting on a line in the PR body, or on a read that failed. Neither moves
      // a head or needs the ladder, so this re-reads every 15 minutes.
      const ep: Episode = state.episodes[target.number] ?? { pr: target.number, headRefOid: target.headRefOid, attempts: 0, rearmEpisodes: 0, state: 'active' };
      ep.lastOutcome = outcome;
      ep.lastAttemptAt = this.deps.now();
      ep.nextEligibleAt = this.deps.now() + 15 * 60_000;
      state.episodes[target.number] = ep;
      this.deps.audit({ kind: 'green-pr-automerge', event: outcome, pr: target.number, ...why });
      return;
    }

    if (outcome === 'refused:approval-required') {
      // The base branch demands a HUMAN approval (ruleset require_last_push_approval
      // or a required review) that --admin cannot and must not bypass. safe-merge
      // has already REQUESTED the review; the only thing left is to hand the
      // operator the link. Terminal-non-ladder: retrying cannot produce an
      // approval, so this must not burn ladder attempts (2026-08-22, PR #1963).
      const ep: Episode = state.episodes[target.number] ?? { pr: target.number, headRefOid: target.headRefOid, attempts: 0, rearmEpisodes: 0, state: 'active' };
      ep.lastOutcome = outcome;
      ep.lastAttemptAt = this.deps.now();
      state.episodes[target.number] = ep;
      this.deps.audit({ kind: 'green-pr-automerge', event: 'approval-required', pr: target.number });
      void this.refreshAggregate(state, [`PR #${target.number} is green and waiting on YOUR approval — the main-branch rule needs a reviewer other than the pusher, and I have already requested you. One click: https://github.com/${this.cfg.repo}/pull/${target.number}/files → Review changes → Approve. I merge the moment it lands.`]);
      return;
    }

    const ep: Episode = state.episodes[target.number] ?? { pr: target.number, headRefOid: target.headRefOid, attempts: 0, rearmEpisodes: 0, state: 'active' };
    const folded = applyOutcome(ep, outcome, this.deps.now(), this.ladderCfg(), { armedHead: armedHead ?? target.headRefOid, failedRead });
    state.episodes[target.number] = folded.ep;
    if (folded.feedsBreaker) {
      // Per-PR ladder failures do NOT feed the global breaker directly (that is
      // for tick/deadline/busy classes); they advance the per-PR ladder only.
    }
    this.deps.audit({ kind: 'green-pr-automerge', event: outcome, pr: target.number, ...why });
    if (outcome === 'merged') {
      // Reap the episode on success.
      delete state.episodes[target.number];
    } else if (outcome === 'armed') {
      // GitHub now owns the merge — the episode stays armed; reconciliation
      // confirms the eventual merge. No attention, no reap.
    } else if (outcome === 'error:auto-arm-unconfirmed' || outcome === 'error:auto-confirm-unreadable') {
      // Non-ladder retry (Blocker D). The head-keyed unconfirmedArmAttempts
      // counter advanced in applyOutcome; surface ONE deduped attention line at
      // the ceiling (signal, not authority — never blocks the next attempt).
      const ctr = folded.ep.unconfirmedArmAttempts;
      if (ctr && ctr.count >= this.cfg.unconfirmedArmCeiling) {
        void this.refreshAggregate(state, [`Armed PR #${target.number} but cannot confirm it stuck (${ctr.count} attempts) — check GitHub auto-merge state for #${target.number}`]);
      }
    } else if (folded.ep.state === 'gave-up' && outcome !== 'merged-by-other' && outcome !== 'closed-by-other') {
      void this.refreshAggregate(state, [`PR #${target.number} could not be auto-merged after ${folded.ep.attempts} attempts (${outcome}) — needs a look`]);
    } else if (outcome === 'closed-by-other') {
      void this.refreshAggregate(state, [`PR #${target.number} was closed without merging — discarded work`]);
    }
  }

  // ---- armed-episode reconciliation (mergerunner-auto-arm-handoff) ---------

  /**
   * The top-of-acting-tick reconciliation: confirm the eventual GitHub merge of
   * each armed episode one tick after arming (the B10 truth, moved off the
   * synchronous arm). READ-ONLY — never calls `gh pr merge`; the disarm reach is
   * the SEPARATE in-route call (Blocker 3a). Resolves each `armedAt` episode:
   *   MERGED → reap (head-pin verified) · CLOSED → reap (closed-by-other)
   *   OPEN+armed → steady state (leave) · OPEN+disarmed/head-moved → clear + re-evaluate
   *   >ceiling → armed-overdue (keep reconciling + deduped re-raise) · read-fail → fail-open
   */
  /** Returns true when a rollback stop was set during this pass (the tick must end). */
  private async reconcileArmed(state: GreenPrState): Promise<boolean> {
    const armed = Object.values(state.episodes).filter((e) => e.armedAt != null);
    let haltedThisPass = false;
    for (const ep of armed) {
      // A halt earlier in this pass disarmed it: it is no longer an armed episode.
      if (ep.armedAt == null) continue;
      let live: Awaited<ReturnType<GreenPrAutoMergerDeps['refetchPr']>>;
      try {
        live = await this.deps.refetchPr(ep.pr);
      } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — fail-open on a reconciliation read error; never give up on a real in-flight merge */
        live = undefined as never;
      }
      // UNKNOWN / read-failure → fail-open: leave armed, NO ladder, NO breaker,
      // retry next tick. We never give up on a real in-flight merge.
      if (!live || live.state === 'UNKNOWN') {
        this.deps.audit({ kind: 'green-pr-automerge', event: 'armed-reconcile-read-failed', pr: ep.pr });
        this.maybeMarkOverdue(state, ep);
        continue;
      }

      if (live.state === 'MERGED') {
        // The PR's FINAL HEAD (autoMergeRequest.expectedHeadOid else headRefOid)
        // is the comparison operand — NEVER mergeCommitOid (the squash base
        // commit never equals the head; comparing it would false-fire on EVERY
        // clean squash merge).
        const finalHead = live.autoMergeRequest?.expectedHeadOid ?? live.headRefOid;
        if (finalHead && ep.armedHead && finalHead === ep.armedHead) {
          this.deps.audit({ kind: 'green-pr-automerge', event: 'merged', pr: ep.pr, head: finalHead, viaArmed: true });
        } else {
          // Merged at a head we did NOT arm — post-hoc detection of the residual
          // race. Audit + ONE attention line, but STILL reap (the merge happened).
          this.deps.audit({ kind: 'green-pr-automerge', event: 'merged-at-unexpected-head', pr: ep.pr, armedHead: ep.armedHead ?? null, finalHead: finalHead ?? null, mergeCommitOid: live.mergeCommitOid ?? null });
          // Fleet rollback signal (maturation fleet rung, 2026-12-18): this is the harm
          // metric, so it halts merging by itself. A rollback stop is set (operator PIN
          // re-enables) and everything still armed is disarmed. Never throws.
          const halted: boolean = haltedThisPass || await this.haltOnUnexpectedHead(state, ep.pr);
          haltedThisPass = haltedThisPass || halted;
          // A disarm that failed leaves GitHub auto-merge on, and no tick re-reads it while
          // stopped: name those PRs in the same line so the operator's look covers them.
          const stillArmed = halted
            ? Object.values(state.episodes).filter(o => o.armedAt != null && o.pr !== ep.pr).map(o => `#${o.pr}`)
            : [];
          const stopText = !halted ? ''
            : this.haltedInProcess
              ? '; the rollback stop could NOT be written, so merging is stopped in this process only and resumes on restart: set the stop by hand'
              : '; auto-merge is stopped until the operator re-enables it (on this machine: another machine that takes over merging is not stopped by it)';
          void this.refreshAggregate(state, [
            `PR #${ep.pr} auto-merged at a head I did not arm — review the merged commit`
            + stopText
            + (stillArmed.length ? `; could not disarm ${stillArmed.join(', ')}, which may still merge on GitHub` : ''),
          ]);
        }
        delete state.episodes[ep.pr];
        continue;
      }

      if (live.state === 'CLOSED') {
        this.deps.audit({ kind: 'green-pr-automerge', event: 'closed-by-other', pr: ep.pr, viaArmed: true });
        delete state.episodes[ep.pr];
        void this.refreshAggregate(state, [`PR #${ep.pr} was closed without merging — discarded work`]);
        continue;
      }

      // Still OPEN.
      const stillArmed = !!live.autoMergeRequest;
      const headMoved = ep.armedHead != null && live.headRefOid !== ep.armedHead;
      if (!stillArmed || headMoved) {
        // A force-push disarmed it, a maintainer turned it off, or the head moved
        // past armedHead → clear armedAt/armedHead and let the candidate path
        // re-evaluate and (if still eligible) re-arm. A new head is a genuine new
        // attempt, bounded by the existing maybeRearm ladder.
        this.deps.audit({ kind: 'green-pr-automerge', event: 'armed-cleared', pr: ep.pr, reason: !stillArmed ? 'disarmed' : 'head-moved' });
        const fresh = state.episodes[ep.pr];
        if (fresh) {
          delete fresh.armedAt;
          delete fresh.armedHead;
          delete fresh.overdue;
          delete fresh.overdueSurfacedAt;
        }
        continue;
      }

      // Steady state while CI runs — no ladder advance, no breaker feed. Leave
      // the armed episode; surface armed-overdue past the ceiling (Close the Loop).
      this.maybeMarkOverdue(state, ep);
    }
    return haltedThisPass;
  }

  /**
   * Transition an armed episode to `armed-overdue` past armedConfirmCeilingMs and
   * re-raise a byte-stable deduped attention line on the armedOverdueReraiseMs
   * cadence (Blocker 5). Never clears armedAt — the loop stays open.
   */
  private maybeMarkOverdue(state: GreenPrState, ep: Episode): void {
    if (ep.armedAt == null) return;
    const now = this.deps.now();
    const overdue = now - ep.armedAt >= this.cfg.armedConfirmCeilingMs;
    if (!overdue) return;
    const live = state.episodes[ep.pr];
    if (!live) return;
    const dueToReraise = live.overdueSurfacedAt == null || (now - live.overdueSurfacedAt) >= this.cfg.armedOverdueReraiseMs;
    if (!dueToReraise) return;
    live.overdue = true;
    live.overdueSurfacedAt = now;
    this.deps.audit({ kind: 'green-pr-automerge', event: 'armed-overdue', pr: ep.pr });
    // Byte-stable text so P17 attention-coalescing dedupes it instead of flooding.
    void this.refreshAggregate(state, [`PR #${ep.pr} has had auto-merge armed >24h and still hasn't merged — CI may be stuck or red; needs a look`]);
  }

  // ---- disarm reach — operator kill-switch (Blocker 3) --------------------

  /**
   * Set the rollback stop and disarm what is still armed. Works on the tick's own
   * `state` (the caller saves it), so no second load/save races the tick.
   * True when merging was stopped: by the rollback latch, or, when the latch write
   * throws, by stopping this process's tick loop (fail closed until restart; guard
   * posture then reads off-runtime-divergent).
   */
  private async haltOnUnexpectedHead(state: GreenPrState, pr: number): Promise<boolean> {
    if (!this.deps.haltMerging) return false;
    const reason = `merged-at-unexpected-head: PR #${pr}`;
    // Dry-run is inert (parent spec): no real stop, no disarms. A dry-run watcher
    // merges nothing, so there is nothing for a stop to protect; it records what it would do.
    if (this.cfg.dryRun === true) {
      this.deps.audit({ kind: 'green-pr-automerge', event: 'would-halt-on-unexpected-head', pr, dryRun: true });
      return false;
    }
    let latchId: string | null = null;
    try {
      latchId = this.deps.haltMerging(reason);
    } catch (err) { /* @silent-fallback-ok: the audit row below records the failure; the merge already happened and the attention line still goes out */
      this.deps.audit({ kind: 'green-pr-automerge', event: 'halt-failed', pr, error: err instanceof Error ? err.message : String(err) });
      this.haltedInProcess = true;
      this.stop();
    }
    if (latchId != null) this.deps.audit({ kind: 'green-pr-automerge', event: 'halted-on-unexpected-head', pr, latchId });
    for (const other of Object.values(state.episodes)) {
      if (other.armedAt == null || other.pr === pr) continue;
      let ok = false;
      try { ok = await this.deps.disarmArmedEpisodes(other.pr); } catch { /* @silent-fallback-ok: an honest failed disarm, audited below */ ok = false; }
      if (ok) {
        delete other.armedAt; delete other.armedHead; delete other.overdue; delete other.overdueSurfacedAt;
        this.deps.audit({ kind: 'green-pr-automerge', event: 'disarmed', pr: other.pr, reason });
      } else {
        this.deps.audit({ kind: 'green-pr-automerge', event: 'disarm-failed', pr: other.pr, reason });
      }
    }
    return true;
  }

  /**
   * Enumerate every `armedAt` episode and `gh pr merge <pr> --disable-auto` it.
   * Called IN-LINE from the rollback / pool-disarm route handlers (NOT the
   * latch-gated tick — the latch the operator just set is the very thing that
   * stops the tick reaching this code). LEASE-INDEPENDENT (like applyHold); the
   * operator's kill switch must reach the armed merges from wherever the route
   * is served, and `--disable-auto` is idempotent/safe from any holder.
   *
   * Honest failure (Blocker 3b): on a CONFIRMED disable, clear armedAt/armedHead
   * and add to the disarmed-confirmed set; on a FAILED disable, LEAVE armedAt set
   * (reconciliation keeps watching it) and add to a DISTINCT disarm-FAILED set.
   * The two outcomes are NEVER collapsed into one attention line.
   */
  async disarmAllArmed(reason: string): Promise<{ disarmed: number[]; failed: number[] }> {
    const state = this.deps.loadState();
    const armed = Object.values(state.episodes).filter((e) => e.armedAt != null).map((e) => e.pr);
    const disarmed: number[] = [];
    const failed: number[] = [];
    for (const pr of armed) {
      let ok = false;
      try {
        ok = await this.deps.disarmArmedEpisodes(pr);
      } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — a disable error is an honest FAILED disarm, never a silent strand */
        ok = false;
      }
      const ep = state.episodes[pr];
      if (ok) {
        if (ep) { delete ep.armedAt; delete ep.armedHead; delete ep.overdue; delete ep.overdueSurfacedAt; }
        disarmed.push(pr);
        this.deps.audit({ kind: 'green-pr-automerge', event: 'disarmed', pr, reason });
      } else {
        // Leave armedAt set so reconciliation keeps watching it.
        failed.push(pr);
        this.deps.audit({ kind: 'green-pr-automerge', event: 'disarm-failed', pr, reason });
      }
    }
    const lines: string[] = [];
    if (disarmed.length > 0) {
      lines.push(`Disarmed auto-merge on PR ${disarmed.map((p) => `#${p}`).join(', ')} per ${reason} — they will NOT merge until re-armed`);
    }
    for (const pr of failed) {
      lines.push(`Could NOT disable auto-merge on PR #${pr} — disable it on GitHub directly; it may still merge`);
    }
    if (lines.length > 0) await this.refreshAggregate(state, lines);
    this.deps.saveState(state);
    return { disarmed, failed };
  }

  // ---- identity (R4) ------------------------------------------------------

  private async identityOk(state: GreenPrState): Promise<'ok' | 'identity-unconfigured' | 'identity-mismatch' | 'identity-unresolved'> {
    if (!this.cfg.expectedGhLogin) return 'identity-unconfigured';
    const ttlMs = this.cfg.identityRecheckTicks * this.cfg.tickIntervalMs;
    const cached = state.identity;
    const fresh = cached && (this.deps.now() - cached.resolvedAt) < ttlMs;
    let login = fresh ? cached!.login : null;
    if (!fresh) {
      login = await this.deps.resolveGhLogin();
      state.identity = { login, resolvedAt: this.deps.now() };
    }
    if (login === null) return 'identity-unresolved';
    if (login !== this.cfg.expectedGhLogin) return 'identity-mismatch';
    return 'ok';
  }

  // ---- warm-up orphan reap (R5) ------------------------------------------

  private async warmupReap(state: GreenPrState): Promise<void> {
    try {
      const r = await this.deps.runner.reapOrphan();
      if (r.reaped) {
        this.deps.audit({ kind: 'green-pr-automerge', event: r.outcome === 'orphan-presumed-foreign' ? 'orphan-presumed-foreign' : 'orphan-reaped', outcome: r.outcome });
        this.clearOrphanUnresolvedLine(state);
      }
      else if (r.outcome === 'orphan-reap-incomplete') this.deps.audit({ kind: 'green-pr-automerge', event: 'orphan-reap-incomplete', detail: 'recorded safe-merge pid alive, identity unconfirmed — record kept, new attempts blocked until it exits' });
    } catch (e) { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */
      this.deps.audit({ kind: 'green-pr-automerge', event: 'orphan-reap-incomplete', detail: String((e as Error)?.message).slice(0, 120) });
    }
  }

  /** Drop the "auto-merge is paused" line and RE-POST the aggregate so the operator stops seeing it. */
  private clearOrphanUnresolvedLine(state: GreenPrState): void {
    if (!state.attentionLines?.includes(ORPHAN_UNRESOLVED_LINE)) return;
    state.attentionLines = state.attentionLines.filter((l) => l !== ORPHAN_UNRESOLVED_LINE);
    void this.refreshAggregate(state, []);
  }

  // ---- aggregated attention (P17) ----------------------------------------

  private async refreshAggregate(state: GreenPrState, addLines: string[]): Promise<void> {
    const lines = new Set([...(state.attentionLines ?? []), ...addLines]);
    state.attentionLines = [...lines].slice(-50);
    try {
      await this.deps.postAttentionAggregate(state.attentionLines);
    } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */ /* attention delivery failure is non-fatal to the tick */ }
  }

  /** Discovery is capped and scoped, so only a direct terminal read clears an episode. */
  private async reconcileGaveUpEpisodes(
    candidates: PrSummary[],
    leaseCurrent: () => boolean,
  ): Promise<void> {
    if (!leaseCurrent()) return;
    const state = this.deps.loadState();
    const listed = new Set(candidates.map((pr) => pr.number));
    const missing = Object.values(state.episodes)
      .filter((episode) => episode.state === 'gave-up' && episode.armedAt == null && !listed.has(episode.pr))
      .sort((a, b) => a.pr - b.pr);
    // Probe a few episodes per discovery tick so older open PRs cannot starve later entries.
    const next = missing.findIndex((episode) => episode.pr > this.lastTerminalEpisodeProbe);
    const start = next < 0 ? 0 : next;
    const batch = [...missing.slice(start), ...missing.slice(0, start)].slice(0, 4);
    if (batch.length === 0) return;
    this.lastTerminalEpisodeProbe = batch[batch.length - 1].pr;
    const results = await Promise.allSettled(batch.map((episode) => this.deps.refetchPr(episode.pr)));
    if (!leaseCurrent()) return;
    // A handoff can finish during the probes. Preserve its newly saved state.
    const latest = this.deps.loadState();
    let changed = false;
    for (const [index, result] of results.entries()) {
      if (result.status !== 'fulfilled') continue;
      const terminal = result.value?.state;
      if (terminal !== 'CLOSED' && terminal !== 'MERGED') continue;
      const observed = batch[index];
      const pr = observed.pr;
      const current = latest.episodes[pr];
      if (!current || current.state !== 'gave-up' || current.armedAt != null
        || current.headRefOid !== observed.headRefOid || current.lastAttemptAt !== observed.lastAttemptAt) continue;
      delete latest.episodes[pr];
      changed = true;
      this.deps.audit({ kind: 'green-pr-automerge', event: 'gave-up-episode-cleared', pr, state: terminal });
    }
    if (changed) this.deps.saveState(latest);
  }

  // ---- red-PR watchdog (red-pr-watchdog) ----------------------------------

  /**
   * SIGNAL-ONLY pass over MY OWN open PRs: raise ONE deduped, age-escalating
   * attention line for each PR that has a required check stuck RED past
   * `redThresholdMs`. Never blocks/merges/closes — it only calls refreshAggregate.
   *
   * Dedup: per-PR `redPrRaised` memory. First stuck observation raises; after
   * that, re-raise only when the elapsed-hours bucket GROWS or the failing-check
   * SET changes. A PR that recovers (no stuck-red checks) or leaves the open list
   * (merged/closed) has its memory cleared (Close the Loop).
   *
   * `listOpenPrs` establishes authorship with `--author @me`; the namespace
   * filter is the separately configurable ownership scope for this watcher.
   */
  private redPrWatchdogPass(prs: PrSummary[], state: GreenPrState): void {
    const wd = this.cfg.redPrWatchdog;
    if (!wd || wd.enabled === false) return;
    const now = this.deps.now();
    const thresholdMs = wd.redThresholdMs ?? DEFAULTS.redPrWatchdog.redThresholdMs;
    const raised = (state.redPrRaised ??= {});
    const openPrNumbers = new Set(prs.map((p) => p.number));
    const lines: string[] = [];

    for (const pr of prs) {
      // Only my own PRs (namespace or same-repo author — merge-line-author-eligibility).
      if (!this.ownership(pr).owned) continue;
      // A stacked PR (base is a feature branch) is red BY DESIGN — the
      // stacked-pr-guard check says "retarget to main" (ACT-053) and no suite
      // runs for it — so it is not "stuck". Judged again once retargeted.
      const stuck = isStackedPr(pr) ? [] : stuckRedChecks(pr, now, thresholdMs);
      if (stuck.length === 0) {
        // Green / recovered / not-yet-stuck → clear any prior raise.
        if (raised[pr.number]) {
          delete raised[pr.number];
          this.deps.audit({ kind: 'green-pr-automerge', event: 'red-pr-recovered', pr: pr.number });
        }
        continue;
      }
      const checkNames = [...new Set(stuck.map((c) => c.name))].sort();
      const firstFailAt = Math.min(...stuck.map((c) => c.completedAt));
      const hours = Math.max(1, Math.round((now - firstFailAt) / 3_600_000));
      const prior = raised[pr.number];
      const checksChanged = !prior || prior.checks.join('\u0000') !== checkNames.join('\u0000');
      const aged = !!prior && hours > prior.hours;
      if (!prior || aged || checksChanged) {
        raised[pr.number] = { at: now, firstFailAt, hours, checks: checkNames };
        lines.push(`PR #${pr.number} red for ${hours}h — ${checkNames.join(', ')}`);
        this.deps.audit({ kind: 'green-pr-automerge', event: 'red-pr-stuck', pr: pr.number, hours, checks: checkNames });
      }
    }

    // Clear memory for PRs no longer in the open list (they merged/closed).
    for (const key of Object.keys(raised)) {
      const n = Number(key);
      if (!openPrNumbers.has(n)) {
        delete raised[n];
        this.deps.audit({ kind: 'green-pr-automerge', event: 'red-pr-cleared', pr: n, reason: 'closed-or-merged' });
      }
    }

    if (lines.length > 0) void this.refreshAggregate(state, lines);
  }

  /**
   * The GET /green-pr-automerge read surface for the watchdog: the current
   * config + the live stuck-red memory (answers "why did I get a red-PR alert?").
   * `redForMs` is measured from each PR's oldest failing check.
   */
  redPrWatchdogView(): {
    config: { enabled: boolean; redThresholdMs: number };
    stuckRed: { pr: number; redForMs: number; failingChecks: string[] }[];
  } {
    const state = this.deps.loadState();
    const now = this.deps.now();
    const raised = state.redPrRaised ?? {};
    const stuckRed = Object.entries(raised).map(([pr, r]) => ({
      pr: Number(pr),
      redForMs: Math.max(0, now - (r.firstFailAt ?? r.at ?? now)),
      failingChecks: Array.isArray(r.checks) ? r.checks : [],
    }));
    return {
      config: {
        enabled: this.cfg.redPrWatchdog.enabled !== false,
        redThresholdMs: this.cfg.redPrWatchdog.redThresholdMs ?? DEFAULTS.redPrWatchdog.redThresholdMs,
      },
      stuckRed,
    };
  }

  // ---- runtime control (R9, via GuardLatchStore wired at boot) ------------
  // rollback / enable / pool-disarm are driven through the routes against the
  // GuardLatchStore directly; the watcher only READS the gate each tick.

  private breakerCfg() {
    return {
      busySkipBreakerThreshold: this.cfg.busySkipBreakerThreshold,
      deadlineKillBreakerThreshold: this.cfg.deadlineKillBreakerThreshold,
      breakerThreshold: this.cfg.breakerThreshold,
      breakerCooldownMs: this.cfg.breakerCooldownMin * 60_000,
    };
  }

  private ladderCfg() {
    return { maxAttempts: this.cfg.maxAttempts, maxRearmEpisodes: this.cfg.maxRearmEpisodes, backoffBaseMs: this.cfg.backoffBaseMs };
  }
}

/** A short, content-free audit summary of a verify request result. */
function summarize(r: unknown): string {
  if (!r || typeof r !== 'object') return 'unknown';
  const o = r as { ok?: unknown; status?: unknown; code?: unknown };
  return o.ok === true ? String(o.status ?? 'ok') : String(o.code ?? 'refused');
}

function safeBool(fn: () => boolean): boolean {
  try { return !!fn(); } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */ return false; }
}
function safeNum(fn: () => number, fallback = 0): number {
  try { const n = fn(); return Number.isFinite(n) ? n : fallback; } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */ return fallback; }
}
