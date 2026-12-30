/**
 * AgentWorktreeReaper — reclaims stale CLI-created agent worktrees under
 * `~/.instar/agents/<agent>/.worktrees/`.
 *
 * Not about WorktreeManager *bindings* under `.instar/worktrees/`: the `.worktrees/`
 * worktrees created by `instar worktree create` are UNMANAGED — nothing prunes
 * them, so they accumulate (measured: ~120 / ~55GB), which is both a disk drain
 * and the macOS-indexing CPU drain that the Spotlight-exclusion marker mitigates.
 *
 * THE hard requirement: NEVER delete unmerged or dirty work. A worktree is
 * reap-eligible ONLY when ALL of these hold:
 *   - not in use (no live session/index lock AND no running process whose cwd is
 *     inside the worktree), and
 *   - clean (no uncommitted or untracked changes), and
 *   - merged (its branch's content is already in the default branch — including
 *     single-commit squash-merges, detected via `git cherry` patch-id).
 * When all three hold, removing the worktree loses NOTHING: the branch and its
 * commits remain in the repo (merged ⇒ content is in main; clean ⇒ no uncommitted
 * work), so only the working-dir checkout is reclaimed (re-creatable on demand.)
 * Staleness is deliberately NOT a gate: on a high-velocity fleet every branch is
 * rebased onto recent main, so commit/dir timestamps are uniformly "recent" and
 * cannot distinguish abandoned from active — "in use" (lock + live process cwd)
 * is the real signal. Any ambiguity → KEEP. Ships OFF + dry-run by default (the
 * only worktree path that deletes on a heuristic). Part of the Responsible
 * Resource Usage standard (OS resource hygiene).
 */

import { EventEmitter } from 'node:events';
import {
  type WorktreeEnumeration,
  type WorktreeEnumerationFailureHistoryPort,
  summarizeEnumerationError,
} from './worktreeEnumeration.js';
import { mergeDefaults } from '../core/mergeDefaults.js';
import { featureEvidence } from './FeatureEvidenceLog.js';

export interface AgentWorktreeReaperConfig {
  enabled: boolean;
  dryRun: boolean;
  reapIntervalMs: number;
  /**
   * Delay before the ONE-TIME initial pass after start() (default 15 min).
   * Without it the reaper's first pass is a full `reapIntervalMs` (24h) after
   * boot — and because agent servers restart far more often than daily, the
   * interval timer resets forever and an enabled+armed reaper NEVER runs a
   * single pass (the 2026-07-02 incident: 86 worktrees / 25GB accumulated with
   * the feature switched on). The delay keeps the pass off the busy post-boot
   * window; <= 0 disables the initial pass (interval-only — the rollback lever).
   */
  initialPassDelayMs: number;
  /** Bounded blast radius per pass. */
  maxReapsPerPass: number;
  /**
   * Per-path consecutive-removal-failure breaker (No Unbounded Loops standard).
   * After this many consecutive `removeWorktree` failures for the SAME path, the
   * reaper stops attempting it (keeps it as `reclaim-failed`) until restart, so a
   * permanently-unremovable worktree can't be retried forever. 0 disables the brake.
   */
  maxReclaimFailuresPerPath: number;
  /**
   * When true (default), merged-detection falls back to GitHub merged-PR state to
   * catch MULTI-COMMIT squash-merges that `git cherry` (patch-id) cannot — the
   * disk-accumulation root cause where squash-merged worktrees are kept forever.
   * One `gh` call per sweep, fail-safe to cherry-only (KEEP) on any error. Set
   * false to disable the network call and restore the legacy cherry-only behavior.
   */
  githubMergeCheck: boolean;
}

/**
 * Least time from one complete live pass to the next. One pass over about 220 checkouts costs
 * 80 to 95 s of processor time, and it used to run hourly and again after every server start.
 */
export const MIN_LIVE_PASS_GAP_MS = 24 * 3600 * 1000;

export const DEFAULT_AGENT_WORKTREE_REAPER_CONFIG: AgentWorktreeReaperConfig = {
  enabled: false,
  dryRun: true,
  // Hourly (spec reaper-removal-out-of-process §4): a worktree that becomes
  // eligible is reclaimed within about an hour, and the measured backlog drains
  // in about six runs. The dry-run pass is off the main thread (a worker).
  // While removal is live this is only how often the reaper LOOKS: see MIN_LIVE_PASS_GAP_MS.
  reapIntervalMs: 3600 * 1000,
  initialPassDelayMs: 15 * 60 * 1000,
  maxReapsPerPass: 20,
  maxReclaimFailuresPerPath: 3,
  githubMergeCheck: true,
};

export interface WorktreeInfo {
  path: string;
  branch: string | null;
  headSha: string;
}

export type Verdict = 'keep' | 'reap-eligible';

export interface WorktreeEvaluation {
  path: string;
  branch: string | null;
  verdict: Verdict;
  /** The gate that forced KEEP, or 'merged-clean-idle' when reap-eligible. */
  reason: string;
  /** The checkout's root `node_modules` (report counts only; never a gate). */
  nodeModules?: NodeModulesKind;
  /** Dry run, eligible only: what removal would archive and reclaim. null = could not be measured. */
  projection?: ReclaimProjection | null;
  /** Live reclaim run only: what the child did with this checkout. */
  outcome?: 'removed' | 'kept' | 'error' | 'not-attempted';
  /** Live reclaim run only: why it was kept or failed at removal time. */
  outcomeReason?: string;
}

/** One attempt's result, as the breaker reads it (spec reaper-removal-out-of-process §3). */
export interface ReclaimAttemptOutcome {
  attemptId: string;
  path: string;
  kind: 'removed' | 'failed';
  reason?: string;
}

/** The child's report file (spec reaper-removal-out-of-process §4, "The report in live mode"). */
export interface ReclaimReportFile {
  runId: string;
  at: number;
  phase: 'evaluated' | 'final';
  enumerationOk: boolean;
  enumerationError?: string | null;
  worktrees: WorktreeEvaluation[];
  archiveBytes: number | null;
  removed: string[];
  stopReason?: string | null;
  /** Leftover-trash cleanup this run: deleted, failed, deferred, and `trash-stuck` folders (skipped after 3 failures). */
  trash?: ReclaimTrashSummary;
}

export interface ReclaimTrashSummary {
  deleted: string[];
  errors: Array<{ name: string; reason: string }>;
  stuck: Array<{ name: string; bytes: number | null; lastError: string }>;
  deferred: string[];
}

/**
 * The live reclaim runner (agentWorktreeReclaimRunner.ts). Every method is
 * asynchronous and does no git, lsof, ps or file walk on the caller's thread.
 */
export interface ReclaimRunnerPort {
  /** Start at most one reclaim child. `started: false` names why (busy, unresolved ownership, intent write failed, spawn failed). */
  startRun(req: { excludedPaths: string[] }): Promise<{ started: true; runId: string; done: Promise<void> } | { started: false; reason: string }>;
  /** Attempt outcomes not yet read, each attempt at most once across restarts. */
  collectOutcomes(): Promise<ReclaimAttemptOutcome[]>;
  /** The latest report the child wrote, or null. */
  readReport(): Promise<ReclaimReportFile | null>;
  /** True while a run's process group is alive (or its ownership is unresolved). */
  busy(): boolean;
  /** When the last run ended, if it was a complete pass; null = none on record, so a pass is due. Survives a restart. */
  lastCompletePassAt?(): Promise<number | null>;
  /** A run ended with a complete list: renew the time of the last cleanup (diskSteward/cleanupMark.ts). */
  markCleanupAlive?(): void;
}

export type NodeModulesKind = 'real' | 'symlink' | 'none' | 'unknown';

/** Spec reaper-generated-files-regenerable §5: the cost and gain of removing one checkout. */
export interface ReclaimProjection {
  /** Bytes the archive step would copy (gate records + archived residue). */
  residueBytes: number;
  /** Apparent bytes (file sizes, links not followed) removal would reclaim. */
  apparentBytes: number;
}

/** The report fields spec reaper-generated-files-regenerable §5 adds. */
export interface ReclaimReportSummary {
  /** Total apparent size of the archive (`instar-dev-decisions-archive`); null = unmeasured. */
  archiveBytes: number | null;
  /** Dry run only (null when removal is live): projected totals over the eligible checkouts. */
  projection: { eligible: number; measured: number; residueBytes: number | null; apparentBytes: number | null } | null;
  /** Checkouts kept as uncommitted-changes that hold a real `node_modules`, and checkouts with a symlinked one. */
  nodeModules: { keptForRealNodeModules: number; withSymlinkedNodeModules: number };
}

/** Totals for the report, from the per-checkout evaluations. */
export function summarizeReclaim(worktrees: WorktreeEvaluation[], archiveBytes: number | null, dryRun: boolean): ReclaimReportSummary {
  const eligible = worktrees.filter((w) => w.verdict === 'reap-eligible');
  let residueBytes: number | null = 0;
  let apparentBytes: number | null = 0;
  let measured = 0;
  for (const w of eligible) {
    if (!w.projection) { residueBytes = null; apparentBytes = null; continue; }
    measured++;
    if (residueBytes !== null) residueBytes += w.projection.residueBytes;
    if (apparentBytes !== null) apparentBytes += w.projection.apparentBytes;
  }
  return {
    archiveBytes,
    projection: dryRun ? { eligible: eligible.length, measured, residueBytes, apparentBytes } : null,
    nodeModules: {
      keptForRealNodeModules: worktrees.filter((w) => w.verdict === 'keep' && w.reason === 'uncommitted-changes' && w.nodeModules === 'real').length,
      withSymlinkedNodeModules: worktrees.filter((w) => w.nodeModules === 'symlink').length,
    },
  };
}

/**
 * All signal sources injected so the classifier is unit-testable without git/fs.
 * Production wiring supplies git-backed implementations via SafeGitExecutor.
 */
export interface AgentWorktreeReaperDeps {
  /**
   * Optional async preparation run at the start of every pass and before a
   * snapshot (disk-steward §4): builds the inbound-link index so `isInUse` can
   * keep checkouts that other checkouts or pipeline folders link into, without
   * a long scan on the event loop. Never throws; a failed scan makes `isInUse`
   * report every checkout in use.
   */
  preparePass?: () => Promise<void>;
  /**
   * Worktrees under the agent's `.worktrees/` (excludes the main checkout).
   *
   * Returns a THREE-STATE result, not a bare array. The states are
   * success-nonempty, success-empty, and failure — and the whole point of this
   * type is that a caller cannot reach the worktrees without first passing
   * through `ok`. A bare array (or a throw, which is the same thing with the
   * failure state left implicit) let "could not look" and "looked, found nothing"
   * collapse into one value; that collapse reported a clean bill of health over a
   * broken guard twice in production.
   *
   * This is deliberately structural rather than documented: the compiler, not a
   * convention, is what stops the next caller from forgetting.
   */
  listWorktrees: () => WorktreeEnumeration<WorktreeInfo>;
  /** True when the worktree has NO uncommitted or untracked changes. */
  isClean: (path: string) => boolean;
  /**
   * Optional: true when the last `isClean` of this path was dirty only because its
   * untracked state files exceed the archive cap, so the report can say so rather
   * than show it as real uncommitted work.
   */
  stateOverArchiveCap?: (path: string) => boolean;
  /**
   * Optional: true when the last `isClean` of this path was dirty only because a
   * put-back journal for it is still kept in the archive, so the archive step would
   * refuse; reported as its own reason instead of retried as reclaimable.
   */
  putBackJournalKept?: (path: string) => boolean;
  /**
   * Finish every state-file put-back a killed removal left behind (journals in the
   * archive). Called at the start of every in-process pass, dry run included, so a
   * machine switched back to dry run after a kill still gets its files back.
   */
  recoverPutBacks?: () => Array<{ checkout: string; restored: boolean; failed: string[] }>;
  /** True when the branch's content is already in the default branch. */
  isMerged: (info: WorktreeInfo) => boolean;
  /** True when the worktree is in use: a live session/index lock OR a running
   *  process whose cwd is inside it. The real "don't yank it" signal. */
  isInUse: (path: string) => boolean;
  /** The worktree's LIVE currently-checked-out branch, read at RECLAIM time to close
   *  the enumerate→reclaim TOCTOU: `info.branch` is captured at enumeration, but a
   *  builder may `git checkout -b <new-unmerged>` before the reaper reaches the
   *  delete — and `isMerged(info)` would still check the STALE (merged) branch.
   *  Production: SafeGitExecutor `rev-parse --abbrev-ref HEAD` on the path. */
  currentBranch: (path: string) => string | null;
  /** Optional: the worktree's LIVE head commit, read at reclaim time. A new commit on the
   *  same branch since enumeration makes `isMerged(info)` stale (it checks the old head). */
  currentHead?: (path: string) => string | null;
  /** Optional belt-and-suspenders: true when a `.instar-build-active` marker file sits
   *  at the worktree root — an in-flight builder's explicit "don't reap me" claim.
   *  Production: fs.existsSync(path/.instar-build-active). */
  hasActiveBuildMarker?: (path: string) => boolean;
  /** Remove the worktree (git worktree remove). Only called when killsEnabled. */
  removeWorktree: (path: string) => void;
  /** Optional, report only: projected archive + reclaim bytes for an eligible checkout (dry run). */
  projectReclaim?: (path: string) => ReclaimProjection | null;
  /** Optional, report only: what the checkout's root node_modules is. */
  nodeModulesKind?: (path: string) => NodeModulesKind;
  /** Optional, report only: the archive's total size. */
  archiveBytes?: () => number | null;
  /** Passive trace for an enumeration failure. Retention follows the deployment log. */
  warn?: (line: string) => void;
  /** Restart-surviving failure count/time. Current blind state is never restored. */
  failureHistory?: WorktreeEnumerationFailureHistoryPort;
  /**
   * A dry-run pass, evaluated OFF the main thread (agentWorktreeEvaluationJob.ts).
   * When present, a pass that removes nothing (dry-run, or the reaper disabled) uses
   * it instead of evaluating every checkout synchronously on the event loop, and the
   * report route answers from the last pass. Never rejects: a failure resolves
   * `{ ok: false, error }` and is recorded as an enumeration failure.
   */
  evaluateAllOffThread?: () => Promise<WorktreeEnumeration<WorktreeEvaluation> & { archiveBytes?: number | null }>;
  /**
   * Live removal out of process (spec reaper-removal-out-of-process §1). When
   * present and removal is live (enabled, dryRun false), a pass does no git,
   * lsof, ps or file walk on this thread: it reads the last run's results, then
   * starts at most one reclaim child, which evaluates and removes.
   */
  reclaimRunner?: ReclaimRunnerPort;
  now?: () => number;
}

// The enumeration contract lives in its own module so the sentinel does not have
// to import its diagnostics from the reaper. Re-exported for existing consumers.
export { type WorktreeEnumeration, MAX_ENUMERATION_ERROR_CHARS, summarizeEnumerationError } from './worktreeEnumeration.js';

/** A failed off-thread pass is retried from a route read no sooner than this. */
export const FAILED_PASS_RETRY_MS = 5 * 60 * 1000;

export class AgentWorktreeReaper extends EventEmitter {
  private readonly cfg: AgentWorktreeReaperConfig;
  private readonly deps: AgentWorktreeReaperDeps;
  private readonly now: () => number;
  private readonly warn: (line: string) => void;
  private timer?: NodeJS.Timeout;
  private initialTimer?: NodeJS.Timeout;
  private running = false;
  private lastPassAt = 0;
  /** The last pass's evaluations, for the report route. In memory only. */
  private lastEvaluations: { at: number; worktrees: WorktreeEvaluation[] } | null = null;
  /** The archive's size as of the last pass (report only). */
  private lastArchiveBytes: number | null = null;
  private reapedLastPass = 0;
  /**
   * Metric (Observability standard): how many background REAP PASSES have failed
   * to enumerate in the retained history, and when the most recent one was.
   * Incremented ONLY by `reap()` — never by `snapshot()`, which runs per route hit
   * and would otherwise make this a measure of polling frequency. (With an off-thread
   * evaluator, `report()` may start a dry-run `reap()`: at most one at a time, and a
   * failed pass is retried no sooner than FAILED_PASS_RETRY_MS later, so polling the
   * route cannot inflate this count.) Without a count, the
   * only evidence a guard is blind is a log line someone has to be reading at the
   * right moment — and the defect this whole change addresses went unnoticed for
   * an unknown duration precisely because nothing counted it.
   */
  private enumerationFailures = 0;
  private lastEnumerationFailureAt: number | null = null;
  /** Current-process outcome of the last completed background pass. */
  private lastEnumerationOk: boolean | null = null;
  private lastEnumerationError: string | null = null;
  /** Per-path consecutive removal-failure counts (breaker). Keyed by worktree path;
   *  cleared on a successful removal of that path. Process-lifetime (resets on restart). */
  private reclaimFailures = new Map<string, number>();
  /** Paths whose breaker has tripped + already emitted (emit-once). */
  private reclaimTripped = new Set<string>();
  /** A live reclaim child is running (out-of-process removal). */
  private liveRunActive = false;
  private liveRunStartedAt = 0;
  /** The report on disk was written at the end of its run, not before its first removal. */
  private lastReportFinal = false;
  /** The last child report applied (runId@at), so a failed one is not counted twice. */
  private lastLoadedReportKey: string | null = null;
  /** The last live run's trash summary (report only; null in dry run or before any run). */
  private lastTrash: ReclaimTrashSummary | null = null;

  constructor(deps: AgentWorktreeReaperDeps, cfg?: Partial<AgentWorktreeReaperConfig>) {
    super();
    this.deps = deps;
    this.cfg = mergeDefaults(DEFAULT_AGENT_WORKTREE_REAPER_CONFIG, (cfg ?? {}));
    this.now = deps.now ?? (() => Date.now());
    this.warn = deps.warn ?? ((line) => console.warn(line));
    try {
      const history = deps.failureHistory?.load();
      if (history) {
        this.enumerationFailures = history.enumerationFailures;
        this.lastEnumerationFailureAt = history.lastEnumerationFailureAt;
      }
    } catch (err) {
      // @silent-fallback-ok — not silent: the guard remains live and the failed
      // historical load is surfaced. Current-pass honesty does not depend on it.
      this.warn(`[agent-worktree-reaper] enumeration failure history load FAILED: ${summarizeEnumerationError(err)}`);
    }
  }

  start(): void {
    if (this.timer || !this.cfg.enabled) return;
    /* @self-action-controller: worktree-reclaim-run-spawn */
    this.timer = setInterval(() => { void this.timerPass(); }, this.cfg.reapIntervalMs);
    if (typeof this.timer.unref === 'function') this.timer.unref();
    // One-time initial pass shortly after boot. Without it, the first pass is a
    // full reapIntervalMs (24h) away — which on real deployments (servers restart
    // more often than daily, resetting the interval) means NO pass ever runs.
    // Delayed past the busy post-boot window; disabled by initialPassDelayMs <= 0.
    if (this.cfg.initialPassDelayMs > 0) {
      this.initialTimer = setTimeout(() => {
        this.initialTimer = undefined;
        void this.timerPass();
      }, this.cfg.initialPassDelayMs);
      if (typeof this.initialTimer.unref === 'function') this.initialTimer.unref();
    }
  }

  /**
   * What a timer does. A live pass runs only when the last complete one, as it stands on disk, is a
   * day old: a restart then neither starts a pass nor puts it off. Anything else on disk means due.
   */
  private async timerPass(): Promise<void> {
    const runner = this.deps.reclaimRunner;
    if (runner?.lastCompletePassAt && this.killsEnabled) {
      try {
        const last = await runner.lastCompletePassAt();
        const age = last === null ? null : this.now() - last;
        if (age !== null && age >= 0 && age < Math.max(MIN_LIVE_PASS_GAP_MS, this.cfg.reapIntervalMs)) {
          await this.loadReclaimReport(runner); // after a restart the guard view still shows that pass
          return;
        }
      } catch (err) {
        // @silent-fallback-ok — not silent: warned here, and the pass runs as if none were on record.
        this.warn(`[agent-worktree-reaper] reading the last pass FAILED: ${summarizeEnumerationError(err)}`);
      }
    }
    await this.reap();
  }

  stop(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = undefined; }
    if (this.initialTimer) { clearTimeout(this.initialTimer); this.initialTimer = undefined; }
  }

  private get killsEnabled(): boolean {
    return this.cfg.enabled && !this.cfg.dryRun;
  }

  /**
   * Pure, stateless per-worktree classifier. Returns KEEP unless EVERY safety
   * gate clears. Order: cheap protect-gates first (short-circuit on the first
   * KEEP) — never evaluate `isMerged` (a git call) on a dirty/active worktree.
   */
  evaluate(info: WorktreeInfo): WorktreeEvaluation {
    const keep = (reason: string): WorktreeEvaluation =>
      ({ path: info.path, branch: info.branch, verdict: 'keep', reason });

    if (this.deps.isInUse(info.path)) return keep('in-use');
    if (!info.branch) return keep('detached-or-unknown-branch');
    if (!this.deps.isClean(info.path)) {
      if (this.deps.putBackJournalKept?.(info.path)) return keep('putback-journal-kept');
      return keep(this.deps.stateOverArchiveCap?.(info.path) ? 'state-over-archive-cap' : 'uncommitted-changes');
    }
    if (!this.deps.isMerged(info)) return keep('unmerged');
    return { path: info.path, branch: info.branch, verdict: 'reap-eligible', reason: 'merged-clean-idle' };
  }

  /**
   * Report-only annotations (spec reaper-generated-files-regenerable §5): the
   * node_modules kind for every checkout and, on a pass that removes nothing, the
   * projected archive and reclaim bytes for each eligible one. Never changes a
   * verdict; a failed measurement reads as unknown.
   */
  annotate(evaln: WorktreeEvaluation, dryRun: boolean = !this.killsEnabled): WorktreeEvaluation {
    if (this.deps.nodeModulesKind) {
      try { evaln.nodeModules = this.deps.nodeModulesKind(evaln.path); }
      catch { evaln.nodeModules = 'unknown'; } // @silent-fallback-ok — report-only field
    }
    if (dryRun && evaln.verdict === 'reap-eligible' && this.deps.projectReclaim) {
      try { evaln.projection = this.deps.projectReclaim(evaln.path); }
      catch { evaln.projection = null; } // @silent-fallback-ok — report-only field, null = unmeasured
    }
    return evaln;
  }

  /** The archive's size, or null when it cannot be measured. Report only. */
  measureArchive(): number | null {
    try { return this.deps.archiveBytes ? this.deps.archiveBytes() : null; }
    catch { return null; } // @silent-fallback-ok — report-only field, null = unmeasured
  }

  /** One reap pass. Returns the per-worktree evaluations + what was reaped. */
  /** Put back state files a killed removal left out of a kept checkout; failures are recorded, never thrown. */
  private recoverPutBacks(): void {
    let done: Array<{ checkout: string; restored: boolean; failed: string[] }> = [];
    try { done = this.deps.recoverPutBacks?.() ?? []; }
    catch (err) { done = [{ checkout: '(archive)', restored: false, failed: [(err as Error).message.slice(0, 200)] }]; } // @silent-fallback-ok — recorded below
    for (const d of done) {
      featureEvidence.record('monitoring.agentWorktreeReaper', d.failed.length > 0
        ? { kind: 'error', reason: 'state-file put-back after a killed removal did not finish', context: { checkout: d.checkout, failedCount: d.failed.length, failed: d.failed.slice(0, 5).join('; ') } }
        : { kind: 'held', reason: d.restored ? 'state files put back after a killed removal' : 'put-back journal cleared (checkout gone)', context: { checkout: d.checkout } });
    }
  }

  async reap(): Promise<{ ts: number; evaluations: WorktreeEvaluation[]; reaped: string[]; dryRun: boolean }> {
    if (this.running) return { ts: this.now(), evaluations: [], reaped: [], dryRun: !this.killsEnabled };
    if (this.deps.reclaimRunner && this.killsEnabled) return this.reapOutOfProcess(this.deps.reclaimRunner);
    this.running = true;
    const reaped: string[] = [];
    const evaluations: WorktreeEvaluation[] = [];
    try {
      this.recoverPutBacks();
      if (this.deps.evaluateAllOffThread && !this.killsEnabled) {
        // A pass that removes nothing only classifies: do it in a worker, never on the event loop.
        const result = await this.deps.evaluateAllOffThread();
        if (!result.ok) {
          const failedAt = this.now();
          this.lastPassAt = failedAt;
          this.lastEnumerationOk = false;
          this.lastEnumerationError = result.error;
          this.lastEvaluations = null;
          this.recordEnumerationFailure(failedAt);
          this.emit('enumeration-failed', { error: result.error });
          this.warn(`[agent-worktree-reaper] off-thread pass FAILED — reclaimable is UNKNOWN, not zero: ${result.error}`);
          featureEvidence.record('monitoring.agentWorktreeReaper', { kind: 'error', reason: 'enumeration failed: reclaimable unknown', context: { dryRun: true, offThread: true, enumerationFailures: this.enumerationFailures } });
          return { ts: failedAt, evaluations: [], reaped: [], dryRun: true };
        }
        evaluations.push(...result.worktrees);
        this.lastArchiveBytes = result.archiveBytes ?? null;
        const at = this.now();
        this.lastPassAt = at;
        this.lastEnumerationOk = true;
        this.lastEnumerationError = null;
        this.reapedLastPass = 0;
        this.lastEvaluations = { at, worktrees: evaluations };
        this.emit('pass', { evaluations, reaped });
        const eligibleOff = evaluations.filter((e) => e.verdict === 'reap-eligible').length;
        featureEvidence.record('monitoring.agentWorktreeReaper', {
          kind: eligibleOff > 0 ? 'fired' : 'held',
          reason: eligibleOff > 0 ? 'would reap (dry run)' : 'pass kept everything',
          context: { dryRun: true, offThread: true, worktrees: evaluations.length, eligible: eligibleOff, reaped: 0, inUse: evaluations.filter((e) => e.reason === 'in-use').length, dirty: evaluations.filter((e) => e.reason === 'uncommitted-changes').length },
        });
        return { ts: at, evaluations, reaped, dryRun: true };
      }
      await this.deps.preparePass?.();
      // The `ok` narrowing is mandatory — `worktrees` is unreachable without it.
      const enumeration = this.deps.listWorktrees();
      if (!enumeration.ok) {
        // NOT `emit('error')`. Node's EventEmitter special-cases the 'error' event:
        // emitting it with NO listener THROWS. Nothing subscribes to this reaper in
        // production, and reap()'s body has only a `finally` — so an 'error' emit
        // here would escape as an unhandled rejection from the interval callback,
        // and it would do so precisely in the enumeration-failure case this change
        // exists to handle. A named, non-special event reports the same fact and
        // cannot crash a caller who is not listening.
        const failedAt = this.now();
        this.lastPassAt = failedAt;
        this.lastEnumerationOk = false;
        this.lastEnumerationError = enumeration.error;
        this.recordEnumerationFailure(failedAt);
        this.emit('enumeration-failed', { error: enumeration.error });
        this.warn(`[agent-worktree-reaper] enumeration FAILED — reclaimable is UNKNOWN, not zero: ${enumeration.error}`);
        featureEvidence.record('monitoring.agentWorktreeReaper', { kind: 'error', reason: 'enumeration failed: reclaimable unknown', context: { dryRun: !this.killsEnabled, enumerationFailures: this.enumerationFailures } });
        return { ts: failedAt, evaluations: [], reaped: [], dryRun: !this.killsEnabled };
      }
      const worktrees: WorktreeInfo[] = enumeration.worktrees;

      for (const info of worktrees) {
        let evaln: WorktreeEvaluation;
        try { evaln = this.evaluate(info); }
        catch {
          // A signal threw — cannot reason about it, so KEEP. Never reap on a
          // failed evaluation.
          evaluations.push({ path: info.path, branch: info.branch, verdict: 'keep', reason: 'eval-error' });
          continue;
        }
        // Per-path failure breaker (No Unbounded Loops): a reap-eligible worktree
        // whose removal has failed too many times is no longer attempted — surfaced
        // honestly as keep('reclaim-failed') so the operator sees WHY it persists.
        if (evaln.verdict === 'reap-eligible' && this.breakerTripped(info.path)) {
          evaluations.push({ path: info.path, branch: info.branch, verdict: 'keep', reason: 'reclaim-failed' });
          continue;
        }
        evaluations.push(this.annotate(evaln));
        if (evaln.verdict !== 'reap-eligible') continue;
        if (reaped.length >= this.cfg.maxReapsPerPass) continue; // blast-radius cap
        if (!this.killsEnabled) { continue; } // dry-run: classify, do not delete
        // EXEC-TIME RE-VALIDATION (close the enumerate→reclaim TOCTOU): `info` was
        // captured by listWorktrees() at enumeration; a builder may have checked out a
        // new UNMERGED branch since, yet isMerged(info) checks the STALE branch. Re-read
        // the LIVE state right before the irreversible delete; on any race, ABORT this
        // reap (keep) — strictly FEWER reaps, never more (a pure safety tightening).
        const raceReason = this.reclaimRaceGuard(info);
        if (raceReason) {
          evaln.verdict = 'keep';
          evaln.reason = raceReason;
          this.emit('reclaim-raced', { path: info.path, reason: raceReason, evaluatedBranch: info.branch });
          continue;
        }
        try {
          this.deps.removeWorktree(info.path);
          reaped.push(info.path);
          this.reclaimFailures.delete(info.path); // success → clear the breaker count
          this.reclaimTripped.delete(info.path);
          this.emit('reaped', info);
        } catch (err) {
          // @silent-fallback-ok: NOT silent — the removal failure is surfaced via
          // emit('error') AND recorded for the per-path breaker (which itself
          // emit('reclaim-breaker')s once on trip). The worktree is simply kept and
          // retried (bounded by the breaker), the safe direction for a deletion op.
          featureEvidence.record('monitoring.agentWorktreeReaper', { kind: 'error', reason: 'worktree removal failed', context: { worktree: info.path.split('/').pop() ?? '', branch: info.branch ?? null, failuresBefore: this.reclaimFailures.get(info.path) ?? 0 } });
          this.recordReclaimFailure(info.path);
          this.emit('error', err);
        }
      }
      this.lastArchiveBytes = this.measureArchive();
      this.lastPassAt = this.now();
      this.lastEnumerationOk = true;
      this.lastEnumerationError = null;
      this.reapedLastPass = reaped.length;
      this.lastEvaluations = { at: this.lastPassAt, worktrees: evaluations };
      this.emit('pass', { evaluations, reaped });
      const eligible = evaluations.filter((e) => e.verdict === 'reap-eligible').length;
      featureEvidence.record('monitoring.agentWorktreeReaper', {
        kind: reaped.length > 0 || (!this.killsEnabled && eligible > 0) ? 'fired' : 'held',
        reason: reaped.length > 0 ? 'reaped merged idle worktrees' : !this.killsEnabled && eligible > 0 ? 'would reap (dry run)' : 'pass kept everything',
        context: {
          dryRun: !this.killsEnabled, worktrees: evaluations.length, eligible, reaped: reaped.length,
          inUse: evaluations.filter((e) => e.reason === 'in-use').length,
          dirty: evaluations.filter((e) => e.reason === 'uncommitted-changes').length,
          raced: evaluations.filter((e) => e.reason.startsWith('raced-') || e.reason === 'reclaim-recheck-error').length,
          reapedNames: reaped.map((p) => p.split('/').pop() ?? '').join(','),
        },
      });
    } finally {
      this.running = false;
    }
    return { ts: this.now(), evaluations, reaped, dryRun: !this.killsEnabled };
  }

  /**
   * The live pass with an out-of-process runner (spec reaper-removal-out-of-process §1, §3).
   * Feeds every finished attempt to the breaker, leaves tripped paths out of the
   * list the child may act on, and starts at most one child. Returns at once;
   * the run's results arrive through `done`.
   */
  private async reapOutOfProcess(runner: ReclaimRunnerPort): Promise<{ ts: number; evaluations: WorktreeEvaluation[]; reaped: string[]; dryRun: boolean }> {
    this.running = true;
    try {
      await this.applyReclaimOutcomes(runner);
      const excludedPaths = [...this.reclaimFailures.keys()].filter((p) => this.breakerTripped(p));
      const startedAt = this.now();
      const started = await runner.startRun({ excludedPaths });
      if (started.started) {
        this.liveRunActive = true;
        this.liveRunStartedAt = startedAt;
        void started.done.then(() => this.finishLiveRun(runner), () => this.finishLiveRun(runner));
      } else {
        this.emit('reclaim-run-skipped', { reason: started.reason });
        featureEvidence.record('monitoring.agentWorktreeReaper', { kind: 'held', reason: `reclaim run not started: ${started.reason}`, context: { dryRun: false, outOfProcess: true } });
      }
      return { ts: this.now(), evaluations: this.lastEvaluations?.worktrees ?? [], reaped: [], dryRun: false };
    } finally {
      this.running = false;
    }
  }

  private cleanupAlive(runner: ReclaimRunnerPort): void {
    try { runner.markCleanupAlive?.(); }
    catch (err) {
      // @silent-fallback-ok — not silent: warned here, and the next pass (hourly) tries again.
      this.warn(`[agent-worktree-reaper] could not renew the cleanup time: ${summarizeEnumerationError(err)}`);
    }
  }

  /** A reclaim run ended: read its results into the breaker and its report into the route. */
  private async finishLiveRun(runner: ReclaimRunnerPort): Promise<void> {
    try {
      const outcomes = await this.applyReclaimOutcomes(runner);
      const loaded = await this.loadReclaimReport(runner);
      const reaped = outcomes.filter((o) => o.kind === 'removed').map((o) => o.path);
      // Only a report written at the END of this run counts: an older one on disk, or the one a run
      // writes before its first removal, is no proof that the cleaner still finishes.
      if (loaded && this.lastReportFinal && this.lastEnumerationOk && this.lastPassAt >= this.liveRunStartedAt) this.cleanupAlive(runner);
      this.emit('pass', { evaluations: this.lastEvaluations?.worktrees ?? [], reaped });
      featureEvidence.record('monitoring.agentWorktreeReaper', {
        kind: reaped.length > 0 ? 'fired' : 'held',
        reason: reaped.length > 0 ? 'reaped merged idle worktrees' : loaded ? 'pass kept everything' : 'reclaim run left no report',
        context: { dryRun: false, outOfProcess: true, reaped: reaped.length, failed: outcomes.filter((o) => o.kind === 'failed').length, reapedNames: reaped.map((p) => p.split('/').pop() ?? '').join(',') },
      });
    } catch (err) {
      // @silent-fallback-ok — not silent: surfaced through the warn line; outcomes stay unconsumed and are read next pass.
      this.warn(`[agent-worktree-reaper] reading a finished reclaim run FAILED: ${summarizeEnumerationError(err)}`);
    } finally {
      this.liveRunActive = false;
    }
  }

  /** Feed unread attempt outcomes to the per-path breaker. */
  private async applyReclaimOutcomes(runner: ReclaimRunnerPort): Promise<ReclaimAttemptOutcome[]> {
    const outcomes = await runner.collectOutcomes();
    for (const o of outcomes) {
      if (o.kind === 'removed') {
        this.reclaimFailures.delete(o.path);
        this.reclaimTripped.delete(o.path);
        this.emit('reaped', { path: o.path });
      } else {
        featureEvidence.record('monitoring.agentWorktreeReaper', { kind: 'error', reason: 'worktree removal failed', context: { worktree: o.path.split('/').pop() ?? '', failuresBefore: this.reclaimFailures.get(o.path) ?? 0, outOfProcess: true, why: (o.reason ?? '').slice(0, 200) } });
        this.recordReclaimFailure(o.path);
      }
    }
    return outcomes;
  }

  /** The child's full evaluation becomes the route's answer. Asynchronous read only. */
  private async loadReclaimReport(runner: ReclaimRunnerPort): Promise<boolean> {
    const report = await runner.readReport();
    this.lastReportFinal = report?.phase === 'final';
    if (!report) return false;
    const key = `${report.runId}@${report.at}`;
    if (key === this.lastLoadedReportKey) return true; // each report is applied once
    if (this.lastEvaluations && this.lastEvaluations.at >= report.at) return true;
    this.lastLoadedReportKey = key;
    this.lastTrash = report.trash ?? null;
    this.lastPassAt = report.at;
    this.lastArchiveBytes = report.archiveBytes;
    this.reapedLastPass = report.removed.length;
    if (report.enumerationOk) {
      this.lastEnumerationOk = true;
      this.lastEnumerationError = null;
      this.lastEvaluations = { at: report.at, worktrees: report.worktrees };
    } else {
      this.lastEnumerationOk = false;
      this.lastEnumerationError = report.enumerationError ?? 'reclaim run could not enumerate worktrees';
      this.lastEvaluations = null;
      this.recordEnumerationFailure(report.at);
      this.emit('enumeration-failed', { error: this.lastEnumerationError });
    }
    return true;
  }

  private recordEnumerationFailure(at: number): void {
    this.enumerationFailures = Math.min(Number.MAX_SAFE_INTEGER, this.enumerationFailures + 1);
    this.lastEnumerationFailureAt = at;
    try {
      const persisted = this.deps.failureHistory?.recordFailure(at);
      if (persisted) {
        this.enumerationFailures = persisted.enumerationFailures;
        this.lastEnumerationFailureAt = persisted.lastEnumerationFailureAt;
      }
    } catch (err) {
      // @silent-fallback-ok — not silent: retain the in-memory history and make
      // persistence degradation visible without disabling the safety guard.
      this.warn(`[agent-worktree-reaper] enumeration failure history persist FAILED: ${summarizeEnumerationError(err)}`);
    }
  }

  /** Cheap, in-memory posture read for GuardRegistry (`GET /guards`). */
  guardStatus(): {
    enabled: boolean;
    dryRun: boolean;
    lastTickAt: number;
    verdictUnknown?: true;
    verdictUnknownReason?: string;
  } {
    return {
      enabled: this.cfg.enabled,
      dryRun: this.cfg.dryRun,
      lastTickAt: this.lastPassAt,
      ...(this.lastEnumerationOk === false
        ? { verdictUnknown: true as const, verdictUnknownReason: this.lastEnumerationError ?? 'worktree enumeration failed' }
        : {}),
    };
  }

  /**
   * Re-check the LIVE worktree state at RECLAIM time (after enumeration) to close the
   * TOCTOU. Returns a KEEP reason string if it raced (a builder changed the branch /
   * dirtied it / took it in-use / dropped a build marker since evaluation), else null
   * (safe to reclaim). Fail-closed: any thrown signal → keep('reclaim-recheck-error').
   * Order mirrors evaluate(): the marker + branch identity first (the load-bearing
   * TOCTOU checks), then the protect-gates re-confirmed against the STILL-CURRENT branch.
   */
  reclaimRaceGuard(info: WorktreeInfo): string | null {
    try {
      if (this.deps.hasActiveBuildMarker?.(info.path)) return 'raced-build-active-marker';
      // The load-bearing check: has the checked-out branch changed since enumeration?
      // If so, isMerged(info) (which reads info.branch) is stale and must NOT authorize a delete.
      const liveBranch = this.deps.currentBranch(info.path);
      if (liveBranch !== info.branch) return 'raced-changed-since-eval';
      if (this.deps.currentHead && this.deps.currentHead(info.path) !== info.headSha) return 'raced-changed-since-eval';
      if (this.deps.isInUse(info.path)) return 'raced-now-in-use';
      if (!this.deps.isClean(info.path)) return 'raced-now-dirty';
      // Branch unchanged + clean + idle → info.branch is still current, so re-confirming
      // isMerged(info) is valid. (Belt: main may have moved, un-merging it.)
      if (!this.deps.isMerged(info)) return 'raced-now-unmerged';
      return null;
    } catch {
      // @silent-fallback-ok: NOT silent — returns a KEEP reason that is surfaced in the
      // worktree's verdict/reason (and the reclaim-raced event). Any thrown re-check
      // signal → keep, the delete-safe direction. Never a swallowed reap.
      return 'reclaim-recheck-error';
    }
  }

  /** True when this path's removal has failed >= the configured cap (breaker open).
   *  cap 0 disables the brake (never trips). */
  private breakerTripped(path: string): boolean {
    const cap = this.cfg.maxReclaimFailuresPerPath;
    if (cap <= 0) return false;
    return (this.reclaimFailures.get(path) ?? 0) >= cap;
  }

  /** Record one removal failure for a path; emit the breaker-trip ONCE when the cap is reached. */
  private recordReclaimFailure(path: string): void {
    const cap = this.cfg.maxReclaimFailuresPerPath;
    const n = (this.reclaimFailures.get(path) ?? 0) + 1;
    this.reclaimFailures.set(path, n);
    if (cap > 0 && n >= cap && !this.reclaimTripped.has(path)) {
      this.reclaimTripped.add(path);
      this.emit('reclaim-breaker', { path, failures: n });
    }
  }

  /**
   * Observability snapshot for GET /worktrees/agent-reaper (no side effects).
   *
   * FAIL-VISIBLE, not fail-silent. When enumeration throws we still do not crash
   * the route — but we MUST NOT report the failure as `reclaimable: 0`, because
   * "the check could not run" and "there is nothing to reclaim" are the same
   * bytes to a reader and opposite facts. That collapse is what let a
   * mis-wired repo path sit behind a clean bill of health while real worktrees
   * accumulated (2026-07-29: the reaper reported `reclaimable: 0` against 73
   * worktrees because `git -C <path> worktree list` was failing outright).
   *
   * `enumerationOk: false` + `reclaimable: null` is the honest shape: the
   * numbers are UNKNOWN, not zero. Callers that want a number must decide what
   * an unknown means for them rather than inheriting a fabricated zero.
   *
   * This mirrors `isClean`'s existing fail-closed contract in agentWorktreeGit:
   * a signal that cannot be determined must never resolve to the permissive
   * answer.
   */
  /** Run the deps' async preparation (the inbound-link index) before a snapshot read. */
  async prepare(): Promise<void> {
    try { await this.deps.preparePass?.(); }
    catch { /* @silent-fallback-ok — preparePass never throws by contract; a failure leaves isInUse fail-closed */ }
  }

  /**
   * The report for GET /worktrees/agent-reaper. With an off-thread evaluator it never
   * evaluates on the event loop: it answers from the last pass, and runs one pass in
   * the worker when there is none yet (or answers `passRunning: true` while one runs).
   * A last pass older than the reap interval, or a failed one, is refreshed in the
   * background, so a disabled reaper (no timer) does not serve one answer forever.
   * A live reaper (dryRun false) is never driven from here.
   * Without one it keeps the old shape: prepare, then a synchronous snapshot().
   */
  async report(): Promise<ReturnType<AgentWorktreeReaper['snapshot']> & { evaluatedAt?: number | null; source?: 'last-pass' | 'live'; passRunning?: boolean; trash?: ReclaimTrashSummary }> {
    if (this.deps.reclaimRunner && this.killsEnabled) {
      // Live with an out-of-process runner: the route serves the child's full
      // evaluation (read from its report file, asynchronously) and never evaluates here.
      if (this.lastEvaluations === null) {
        try { await this.loadReclaimReport(this.deps.reclaimRunner); }
        catch { /* @silent-fallback-ok — no report yet reads as 'no pass has finished yet' below */ }
      }
      return this.cachedReport(this.running || this.liveRunActive || this.deps.reclaimRunner.busy());
    }
    if (!this.deps.evaluateAllOffThread) {
      await this.prepare();
      return { ...this.snapshot(), source: 'live' };
    }
    // Only a pass that cannot remove anything may be started from a read. A live
    // reaper (dryRun false) is never driven by GET: it answers from its own timer's pass.
    if (!this.killsEnabled && !this.running) {
      const stale = this.lastEvaluations !== null && this.now() - this.lastEvaluations.at > this.cfg.reapIntervalMs;
      if (this.lastEvaluations === null && this.lastEnumerationOk !== false) {
        await this.reap(); // first read: wait for one off-thread pass (the event loop stays free)
      } else if (stale || (this.lastEnumerationOk === false && this.now() - this.lastPassAt > Math.min(this.cfg.reapIntervalMs, FAILED_PASS_RETRY_MS))) {
        void this.reap(); // refresh in the background; this answer carries passRunning: true
      }
    }
    return this.cachedReport(this.running);
  }

  private cachedReport(passRunning: boolean): ReturnType<AgentWorktreeReaper['snapshot']> & { evaluatedAt: number | null; source: 'last-pass'; passRunning: boolean; trash?: ReclaimTrashSummary } {
    const cached = this.lastEvaluations;
    const enumerationOk = this.lastEnumerationOk !== false && cached !== null;
    return {
      enabled: this.cfg.enabled,
      dryRun: this.cfg.dryRun,
      lastPassAt: this.lastPassAt,
      reapedLastPass: this.reapedLastPass,
      initialPassPending: this.initialTimer !== undefined,
      worktrees: cached?.worktrees ?? [],
      reclaimable: enumerationOk ? (cached?.worktrees ?? []).filter((w) => w.verdict === 'reap-eligible').length : null,
      enumerationOk,
      enumerationError: this.lastEnumerationOk === false ? this.lastEnumerationError : cached ? null : 'no pass has finished yet',
      enumerationFailures: this.enumerationFailures,
      lastEnumerationFailureAt: this.lastEnumerationFailureAt,
      ...summarizeReclaim(cached?.worktrees ?? [], this.lastArchiveBytes, !this.killsEnabled),
      evaluatedAt: cached?.at ?? null,
      source: 'last-pass',
      passRunning,
      ...(this.lastTrash && this.killsEnabled ? { trash: this.lastTrash } : {}),
    };
  }

  snapshot(): {
    enabled: boolean; dryRun: boolean; lastPassAt: number; reapedLastPass: number;
    initialPassPending: boolean;
    worktrees: WorktreeEvaluation[];
    reclaimable: number | null;
    enumerationOk: boolean;
    enumerationError: string | null;
    enumerationFailures: number;
    lastEnumerationFailureAt: number | null;
  } & ReclaimReportSummary {
    let worktrees: WorktreeEvaluation[] = [];
    let enumerationOk = true;
    let enumerationError: string | null = null;
    // The three-state result makes the failure branch unskippable: there is no way
    // to read `.worktrees` without having answered `ok` first. A defensive try/catch
    // remains only for a dep that throws in violation of its contract — the route
    // must never 500 — but it is a backstop, not the mechanism.
    try {
      const enumeration = this.deps.listWorktrees();
      if (enumeration.ok) {
        worktrees = enumeration.worktrees.map((info) => {
          try { return this.annotate(this.evaluate(info)); }
          catch { return { path: info.path, branch: info.branch, verdict: 'keep' as Verdict, reason: 'eval-error' }; }
        });
      } else {
        enumerationOk = false;
        enumerationError = enumeration.error;
      }
    } catch (err) {
      // Deliberately does NOT increment enumerationFailures. snapshot() runs on
      // every route hit, so counting here would make the metric a function of how
      // often someone polls rather than of how often the guard actually went
      // blind. `enumerationOk` already reports the CURRENT state; the counter
      // measures background PASSES.
      enumerationOk = false;
      enumerationError = summarizeEnumerationError(err);
      worktrees = [];
    }
    return {
      enabled: this.cfg.enabled,
      dryRun: this.cfg.dryRun,
      lastPassAt: this.lastPassAt,
      reapedLastPass: this.reapedLastPass,
      initialPassPending: this.initialTimer !== undefined,
      worktrees,
      reclaimable: enumerationOk ? worktrees.filter((w) => w.verdict === 'reap-eligible').length : null,
      enumerationOk,
      enumerationError,
      enumerationFailures: this.enumerationFailures,
      lastEnumerationFailureAt: this.lastEnumerationFailureAt,
      ...summarizeReclaim(worktrees, this.measureArchive(), !this.killsEnabled),
    };
  }
}
