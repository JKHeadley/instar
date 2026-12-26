/**
 * JobRunHistory — Persistent, searchable history of every job execution.
 *
 * History is memory. Memory should never be lost.
 *
 * Records the full lifecycle of each job run: trigger → completion,
 * with duration, result, error context, model used, output summary,
 * and LLM reflection. This is the single source of truth for
 * "what did this job do, what did it learn, and when?"
 *
 * Storage: JSONL at {stateDir}/ledger/job-runs.jsonl
 * Retention: PERMANENT. No deletion, ever. Completed runs are kept forever.
 *   On startup, the file is compacted when duplicates pass a tenth of its rows:
 *   duplicate entries (pending → completed pairs for the same runId) are
 *   collapsed to just the final state. This saves space without losing any information.
 * Query: by slug, result, date range, with pagination
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { StringDecoder } from 'node:string_decoder';
import path from 'node:path';
import { capacityOutcome, type CapacityEnforcementResult } from '../core/CapacityEnforcement.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import type { JobRunLaunch } from '../core/types.js';

// capacity-enforcement-contract: job-run-history-row@1

export interface JobRunReflection {
  /** High-level summary of what the job did */
  summary: string;
  /** What went well */
  strengths: string[];
  /** What could improve */
  improvements: string[];
  /** Deviation analysis — why did deviations happen? */
  deviationAnalysis: string | null;
  /** Is the job evolving toward a different purpose? */
  purposeDrift: string | null;
  /** Suggested changes to the job definition */
  suggestedChanges: string[];
}

/** The launch record (job-launch-intent-record §4); the shape lives in core/types.ts. */
export type { JobRunLaunch } from '../core/types.js';

/** Max entries kept in each of launch.applied / launch.dropped. */
export const LAUNCH_ENTRY_CAP = 8;

/** Bound a launch record to the frozen shape: first 8 entries of each array, the rest counted. */
export function boundLaunchRecord(launch: JobRunLaunch): JobRunLaunch {
  const applied = Array.isArray(launch.applied) ? launch.applied : [];
  const dropped = Array.isArray(launch.dropped) ? launch.dropped : [];
  const removed = Math.max(0, applied.length - LAUNCH_ENTRY_CAP) + Math.max(0, dropped.length - LAUNCH_ENTRY_CAP);
  const out: JobRunLaunch = {
    ...launch,
    applied: applied.slice(0, LAUNCH_ENTRY_CAP),
    dropped: dropped.slice(0, LAUNCH_ENTRY_CAP),
  };
  if (removed > 0) out.omitted = (launch.omitted ?? 0) + removed;
  return out;
}

export interface JobRun {
  /** Disabled-by-default launch observation correlated to the native token ledger. */
  developmentReviewObservation?: { wouldSkip: boolean | null; nativeSessionId: string };
  /** Unique run ID (slug + timestamp hash) */
  runId: string;
  /** Job slug */
  slug: string;
  /** Session ID that executed this run */
  sessionId: string;
  /** What triggered the run (scheduled, manual, missed, queued:scheduled, etc.) */
  trigger: string;
  /** When the job was triggered */
  startedAt: string;
  /** When the job completed (null if still running) */
  completedAt?: string;
  /** Duration in seconds (computed on completion) */
  durationSeconds?: number;
  /** Result of the run */
  /** `skipped` (job-cost-reduction §5.2) — a script reported nothing to do
   *  (feature dark, prober absent). Neither success nor failure: excluded
   *  from stats, leaves consecutiveFailures unchanged, no retry. */
  result: 'pending' | 'success' | 'failure' | 'timeout' | 'spawn-error' | 'skipped';
  /** Error message if failed */
  error?: string;
  /** Model tier used */
  model?: string;
  /** Framework actually used for this session, when known. */
  framework?: string;
  /** How the model route was chosen; older rows have unknown provenance. */
  routeBasis?: 'bench' | 'category-default' | 'default' | 'fallback' | 'unknown';
  /** First failed pin check, when routeBasis is fallback. */
  reason?: string;
  /** Machine ID that ran this job (multi-machine) */
  machineId?: string;
  /** Condensed output from the session (last ~1000 chars) */
  outputSummary?: string;
  /** LLM reflection on what happened and what was learned */
  reflection?: JobRunReflection;
  /** Handoff notes for the next execution — human-readable continuity */
  handoffNotes?: string;
  /** Structured state snapshot for the next execution */
  stateSnapshot?: Record<string, unknown>;
  // ── Phase 1b observability (jobs-as-agentmd spec §"Run-record observability") ──
  /** Where the job came from. "legacy" = traditional jobs.json entry,
   *  "instar" or "user" = per-slug manifest entry with the matching origin. */
  /** `triage` (job-cost-reduction F13) marks a triage investigation session's
   *  row — recorded under the job's slug but OUTSIDE the slug's stats. */
  origin?: 'instar' | 'user' | 'legacy' | 'triage';
  /** job-cost-reduction §5.1 — `script` for a no-session script run. */
  runner?: 'script';
  /** Lock-file trust verdict at run time (script runs). */
  lockTrust?: string;
  /** LLM tokens used by the run. Always 0 for a script run. */
  tokens?: number;
  /** Absolute path the agentmd body was resolved from; null for non-agentmd. */
  resolvedPath?: string | null;
  /** SHA-256 of the body validated for this run. null for non-agentmd. */
  bodyHash?: string | null;
  /** SHA-256 of the canonicalized frontmatter object. null for non-agentmd. */
  frontmatterHash?: string | null;
  /** Monotonic counter from the per-slug manifest. null when absent. */
  manifestVersion?: number | null;
  /** Tool allowlist as resolved at spawn time. Array of names, or "*" when
   *  the unrestricted-tools two-flag guard passed, or null when no
   *  allowlist applies (legacy entries). */
  toolAllowlist?: string[] | '*' | null;
  /** Whether the manifest declared unrestricted tools. */
  unrestrictedTools?: boolean;
  /** Whether the resolver clamped the requested allowlist to [Read]
   *  because the unrestricted-tools two-flag guard failed. */
  clampedAllowlist?: boolean;
  /** EVO-008: true only when the launched session carried the confined launch form (no
   *  bypass flag; dontAsk + --tools) — read from the session, never from the request.
   *  Absent on old rows and on spawn errors: unknown, never "confined". */
  toolsConfined?: boolean;
  /** EVO-008: why the tool list was or was not applied (`confined`, `confined-with-shell`,
   *  `gate-off`, `config-unreadable`, `no-declared-allowlist`, `read-only-default`,
   *  `unsupported-tool-names`, `not-applied:<framework>`, `not-applicable`, and on a spawn
   *  error `confine-refused` / `confine-failed`). */
  toolEnforcement?: string;
  /** When the row exceeded the 2 KB cap, non-essential fields are
   *  truncated and this flag is set. */
  truncated?: boolean;
  /**
   * docs/specs/backup-email-sending.md: the email outbox row for this run's report, written in the same completion
   * bookkeeping. `quiet` means the run had nothing to report (Quiet by Default). It outlives the row's tombstone, so
   * a marked run is never reconciled again; an unmarked completed run of an emailing job is.
   */
  emailOutboxId?: string;
  /** The launch record (job-launch-intent-record §4). Optional and sheddable by the row cap. */
  launch?: JobRunLaunch;
}

export interface JobRunStats {
  slug: string;
  totalRuns: number;
  successes: number;
  failures: number;
  /** Percentage of completed runs that succeeded, or null when none completed. */
  successRate: number | null;
  /** Average duration of runs with a measured positive duration, or null when absent. */
  avgDurationSeconds: number | null;
  lastRun?: JobRun;
  longestRun?: { durationSeconds: number; runId: string; startedAt: string };
  /** Runs per day over the stats window */
  runsPerDay: number;
  /** Completed rows that were intentionally condensed to the storage budget. */
  budgetCondensedRuns: number;
}

/** Average only measured per-job success rates; never turn an unrun job into 0% or 100%. */
export function averageMeasuredJobSuccessRates(
  stats: Array<Pick<JobRunStats, 'successRate'>>,
): number | null {
  const measured = stats
    .map((row) => row.successRate)
    .filter((rate): rate is number => rate !== null);
  if (measured.length === 0) return null;
  return measured.reduce((sum, rate) => sum + rate, 0) / measured.length;
}

/** Trigger stamped on canary rows (job-cost-reduction §5.6.4). */
export const SCRIPT_CANARY_TRIGGER = 'script-canary';

/**
 * A "side run" is recorded under a job's slug but is not the job doing its
 * work: a triage investigation session (`origin: 'triage'`, F13) or a daily
 * must-fail canary (`trigger: 'script-canary'`, §5.6.4). Side runs are excluded
 * from stats and must be excluded from any failure-streak / crash-loop
 * counting — a canary is SUPPOSED to fail.
 */
export function isSideRun(r: Pick<JobRun, 'origin' | 'trigger'>): boolean {
  return r.origin === 'triage' || r.trigger === SCRIPT_CANARY_TRIGGER;
}

/** Monotonic counter to ensure unique runIds even within the same millisecond */
let runCounter = 0;

/** Per-row size cap from spec §"Run-record observability". When a row's
 *  serialized JSON exceeds this many bytes, non-essential fields are
 *  condensed and the row carries durable outcome telemetry. The essential set —
 *  runId, slug, sessionId, trigger, startedAt, result, origin — is
 *  always preserved so query results remain coherent. */
const ROW_SIZE_CAP_BYTES = 2 * 1024;
const ERROR_OMISSION_MARKER_PREFIX = '\n...[omitted ';
const ERROR_OMISSION_MARKER_SUFFIX = ' bytes to fit JobRunHistory row cap]...\n';
const NOTE_CUT_MARKER = '\n[This note was cut here: only its start fits in the run record.]';

/** Fields that are dropped first when a row exceeds the size cap.
 *  Ordered loosely by user-visibility: bulky outputs first, summaries last. */
const TRUNCATABLE_FIELDS = [
  'outputSummary',
  'stateSnapshot',
  'reflection',
  // The next run waits for this one, so it is cut to what fits and not dropped.
  'handoffNotes',
  // job-launch-intent-record D9: shed LAST among the optional fields, before any essential one.
  // A shed launch reads as "no launch record".
  'launch',
] as const;

export class JobRunHistory {
  private ledgerDir: string;
  private file: string;
  private machineId: string | null = null;

  // ── Event-loop-freeze fix: incremental in-memory cache of parsed runs ──
  //
  // job-runs.jsonl is an append-only ledger that grows to tens of MB. Every
  // read operation (findRun, recordCompletion, recordReflection, recordHandoff,
  // query, stats, allStats, getLastHandoff) used to call readLines(), which did
  // a SYNCHRONOUS full-file readFileSync + per-line JSON.parse on every call.
  // The scheduler calls these on every job completion, on the wake-reaper tick,
  // and on every job spawn — and the dashboard polls history routes — so a
  // 13MB ledger blocked the event loop for 13-16s, repeatedly. A live
  // /usr/bin/sample caught ~39% of main-thread time in JsonParser.
  //
  // The ledger is single-writer-per-process for JobRun rows (this instance),
  // but a SECOND writer exists in-process — MigrationLedger.appendMigrationEvent
  // appends `migration.*` rows to the SAME file. So the cache is validated
  // against the file's (size, mtimeMs) and, when the file only GREW with an
  // intact prefix, only the appended TAIL is read+parsed (O(delta), not O(13MB)).
  // A shrink/truncation (compaction by another path, or external rewrite) falls
  // back to a full re-read. This preserves the existing "JSONL append-only,
  // dedup last-entry-per-runId, skip torn lines" semantics exactly — it only
  // removes the per-call full parse.
  private cachedRuns: JobRun[] | null = null;
  private cachedSize = 0;
  private cachedMtimeMs = 0;
  private lastReadHealthy = true;
  // The de-duplicated view, kept so the per-call Map over every row (118k rows
  // on the lead machine) is not rebuilt on the main thread for each reader.
  // Rows change only by a new array (readLines, compact) or a push (appendLine),
  // so (array, length) names the rows it was built from.
  private dedupedRuns: JobRun[] = [];
  private dedupedFrom: JobRun[] | null = null;
  private dedupedLen = 0;
  // Lines parseJsonl could not parse. compact() rewrites when this is not zero,
  // because supervisionSnapshot() throws on such a line for as long as it stays in the file.
  private unparsedLines = 0;

  /**
   * Read a single stable ledger generation asynchronously. Pages contain only
   * relevant last-write-wins rows and are exposed after the snapshot is checked.
   */
  async supervisionSnapshot(baseline: string, slug?: string): Promise<Map<string, JobRun>> {
    const latest = new Map<string, JobRun>();
    const file = await fs.promises.open(this.file, 'r').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (!file) return latest;
    try {
      const before = await file.stat();
      let remainder = '';
      let bytesRead = 0;
      const digest = createHash('sha256');
      const decoder = new StringDecoder('utf8');
      const openPrefix = () => file.createReadStream({
        autoClose: false,
        start: 0,
        end: before.size - 1,
        highWaterMark: 32 * 1024,
      });
      if (before.size > 0) {
        for await (const chunk of openPrefix()) {
          bytesRead += chunk.length;
          digest.update(chunk);
          const lines = (remainder + decoder.write(chunk)).split('\n');
          remainder = lines.pop() ?? '';
          if (remainder.length > 1024 * 1024) throw new Error('Job run ledger line exceeds snapshot bound');
          for (const line of lines) {
            if (!line.trim()) continue;
            const run = JSON.parse(line) as JobRun;
            if (typeof run?.runId !== 'string' || typeof run.startedAt !== 'string') {
              throw new Error('Invalid job run ledger row');
            }
            if (run.runner === 'script' && run.startedAt >= baseline && !isSideRun(run)
              && (slug === undefined || run.slug === slug)) {
              latest.set(run.runId, run);
            } else {
              latest.delete(run.runId);
            }
          }
        }
      }
      const after = await fs.promises.stat(this.file);
      const changed = () => new Error('Job run ledger changed during supervision snapshot');
      // A partial row may be a pending script run. Require a committed line
      // boundary even if a concurrent writer completed the row after capture.
      if (remainder || decoder.end() || bytesRead !== before.size
        || before.dev !== after.dev || before.ino !== after.ino
        || after.size < before.size) throw changed();
      if (after.size === before.size) {
        if (before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) throw changed();
      } else if (before.size > 0) {
        // Verify the captured prefix byte-for-byte so a same-inode rewrite
        // cannot masquerade as growth.
        const readback = createHash('sha256');
        let verifiedBytes = 0;
        for await (const chunk of openPrefix()) {
          verifiedBytes += chunk.length;
          readback.update(chunk);
        }
        const current = await fs.promises.stat(this.file);
        if (current.dev !== before.dev || current.ino !== before.ino || current.size < before.size
          || verifiedBytes !== before.size || digest.digest('hex') !== readback.digest('hex')) throw changed();
      }
      return latest;
    } finally {
      await file.close();
    }
  }

  /** Lets coverage reporters distinguish an empty ledger from a failed read. */
  isReadHealthy(): boolean { return this.lastReadHealthy; }

  /**
   * `skipCompaction` is for a process that is not the server (the `instar job` commands):
   * a rewrite from there replaces the ledger under the running server, which loses any row
   * the server appended meanwhile and makes the server re-read the whole file.
   */
  constructor(stateDir: string, opts?: { skipCompaction?: boolean }) {
    this.ledgerDir = path.join(stateDir, 'ledger');
    this.file = path.join(this.ledgerDir, 'job-runs.jsonl');
    this.ensureDirectory();
    if (!opts?.skipCompaction) this.compact();
  }

  setMachineId(machineId: string): void {
    this.machineId = machineId;
  }

  /**
   * Record that a job was triggered. Returns the runId for later completion.
   */
  recordStart(opts: {
    slug: string;
    sessionId: string;
    trigger: string;
    model?: string;
    framework?: string;
    routeBasis?: JobRun['routeBasis'];
    reason?: string;
    // Phase 1b observability extensions (jobs-as-agentmd spec)
    origin?: 'instar' | 'user' | 'legacy' | 'triage';
    runner?: 'script';
    lockTrust?: string;
    tokens?: number;
    resolvedPath?: string | null;
    bodyHash?: string | null;
    frontmatterHash?: string | null;
    manifestVersion?: number | null;
    toolAllowlist?: string[] | '*' | null;
    unrestrictedTools?: boolean;
    clampedAllowlist?: boolean;
    toolsConfined?: boolean;
    toolEnforcement?: string;
    launch?: JobRunLaunch;
    developmentReviewObservation?: JobRun['developmentReviewObservation'];
  }): string {
    const runId = `${opts.slug}-${Date.now().toString(36)}-${(runCounter++).toString(36)}`;
    const run: JobRun = {
      runId,
      slug: opts.slug,
      sessionId: opts.sessionId,
      trigger: opts.trigger,
      startedAt: new Date().toISOString(),
      result: 'pending',
      model: opts.model,
      ...(opts.framework !== undefined ? { framework: opts.framework } : {}),
      ...(opts.routeBasis !== undefined ? { routeBasis: opts.routeBasis } : {}),
      ...(opts.reason !== undefined ? { reason: opts.reason } : {}),
      machineId: this.machineId ?? undefined,
      origin: opts.origin,
      ...(opts.runner !== undefined ? { runner: opts.runner } : {}),
      ...(opts.lockTrust !== undefined ? { lockTrust: opts.lockTrust } : {}),
      ...(opts.tokens !== undefined ? { tokens: opts.tokens } : {}),
      resolvedPath: opts.resolvedPath ?? null,
      bodyHash: opts.bodyHash ?? null,
      frontmatterHash: opts.frontmatterHash ?? null,
      manifestVersion: opts.manifestVersion ?? null,
      toolAllowlist: opts.toolAllowlist ?? null,
      unrestrictedTools: opts.unrestrictedTools ?? false,
      clampedAllowlist: opts.clampedAllowlist ?? false,
      ...(opts.toolsConfined !== undefined ? { toolsConfined: opts.toolsConfined } : {}),
      ...(opts.toolEnforcement !== undefined ? { toolEnforcement: opts.toolEnforcement } : {}),
      ...(opts.launch !== undefined ? { launch: boundLaunchRecord(opts.launch) } : {}),
      ...(opts.developmentReviewObservation ? { developmentReviewObservation: opts.developmentReviewObservation } : {}),
    };
    this.appendLine(run);
    return runId;
  }

  /**
   * Patch the launched CLI version onto a run (job-launch-intent-record §4, "Never waits").
   * Copies the LATEST row for the run whole and changes only `launch.cliVersion`, so a completion
   * (or reflection) row that landed while the probe was pending is never overwritten. Does nothing
   * when the latest row has no `launch` (shed by the row cap, or never set) — it never invents one.
   */
  recordLaunchVersion(runId: string, cliVersion: string): void {
    const run = this.findRun(runId);
    if (!run || !run.launch) return;
    if (run.launch.cliVersion === cliVersion) return;
    // A failed probe never downgrades a version the start row already knew.
    if (cliVersion === 'unknown' && run.launch.cliVersion !== 'unknown') return;
    this.appendLine({ ...run, launch: { ...run.launch, cliVersion } });
  }

  /**
   * Record that a job run completed. Updates the existing pending entry
   * by appending a completion record (JSONL is append-only — queries
   * deduplicate by taking the last entry per runId).
   *
   * Idempotent: if the run already has a non-pending result, this is a
   * no-op. This closes the wake-reaper race where a tmux session ends
   * during sleep and its completion callback fires after the reaper has
   * already written 'timeout' — first writer wins, late writers are
   * silently dropped with a debug log.
   */
  recordCompletion(opts: {
    runId: string;
    result: 'success' | 'failure' | 'timeout' | 'skipped';
    error?: string;
    outputSummary?: string;
    emailOutboxId?: string;
  }): void {
    // Find the pending entry to get start time
    const pending = this.findRun(opts.runId);
    if (!pending) {
      console.warn(`[JobRunHistory] No pending run found for ${opts.runId}`);
      return;
    }
    if (pending.result !== 'pending') {
      // Already completed — first writer wins.
      console.debug(`[JobRunHistory] recordCompletion no-op for ${opts.runId}: already ${pending.result}`);
      return;
    }

    const completedAt = new Date().toISOString();
    const durationSeconds = Math.round(
      (new Date(completedAt).getTime() - new Date(pending.startedAt).getTime()) / 1000
    );

    const completed: JobRun = {
      ...pending,
      completedAt,
      durationSeconds,
      result: opts.result,
      error: opts.error,
      outputSummary: opts.outputSummary,
      ...(opts.emailOutboxId ? { emailOutboxId: opts.emailOutboxId } : {}),
    };
    this.appendLine(completed);
  }

  /**
   * Marks a completed run with its email outbox row (docs/specs/backup-email-sending.md): the reconciliation sweep's
   * write for a run whose completion bookkeeping did not get to it. Appends a new version of the row.
   */
  recordEmailOutboxId(runId: string, emailOutboxId: string): void {
    const run = this.findRun(runId);
    if (!run || run.emailOutboxId) return;
    this.appendLine({ ...run, emailOutboxId });
  }

  /**
   * Attach an LLM reflection to a completed run.
   * Appends a new version of the run record with the reflection field set.
   * Called asynchronously after the reflection LLM call completes.
   */
  recordReflection(runId: string, reflection: JobRunReflection): void {
    const run = this.findRun(runId);
    if (!run) {
      console.warn(`[JobRunHistory] No run found for reflection: ${runId}`);
      return;
    }

    const enriched: JobRun = {
      ...run,
      reflection,
    };
    this.appendLine(enriched);
  }

  /**
   * Record a spawn error (job never made it to a session).
   */
  recordSpawnError(opts: {
    slug: string;
    trigger: string;
    error: string;
    model?: string;
    toolEnforcement?: string;
  }): string {
    const runId = `${opts.slug}-${Date.now().toString(36)}-${(runCounter++).toString(36)}`;
    const now = new Date().toISOString();
    const run: JobRun = {
      runId,
      slug: opts.slug,
      sessionId: '',
      trigger: opts.trigger,
      startedAt: now,
      completedAt: now,
      durationSeconds: 0,
      result: 'spawn-error',
      error: opts.error,
      model: opts.model,
      machineId: this.machineId ?? undefined,
      ...(opts.toolEnforcement !== undefined ? { toolEnforcement: opts.toolEnforcement } : {}),
    };
    this.appendLine(run);
    return runId;
  }

  /**
   * Query job run history with filters and pagination.
   */
  query(opts?: {
    slug?: string;
    result?: JobRun['result'];
    sinceHours?: number;
    limit?: number;
    offset?: number;
    /** Drop triage + canary rows (see isSideRun). Default false. */
    excludeSideRuns?: boolean;
  }): { runs: JobRun[]; total: number } {
    const all = this.getDeduplicatedRuns();
    const cutoff = opts?.sinceHours
      ? new Date(Date.now() - opts.sinceHours * 60 * 60 * 1000).toISOString()
      : undefined;

    const filtered = all.filter(r => {
      if (opts?.slug && r.slug !== opts.slug) return false;
      if (opts?.result && r.result !== opts.result) return false;
      if (opts?.excludeSideRuns && isSideRun(r)) return false;
      if (cutoff && r.startedAt < cutoff) return false;
      return true;
    });

    // Sort by startedAt descending (most recent first). Every writer stamps startedAt with
    // toISOString(), so a plain comparison gives the order localeCompare gave; localeCompare
    // on every row of a large ledger held the main thread for seconds per call.
    filtered.sort((a, b) => (a.startedAt < b.startedAt ? 1 : a.startedAt > b.startedAt ? -1 : 0));

    const total = filtered.length;
    const offset = opts?.offset ?? 0;
    const limit = opts?.limit ?? 50;
    // Preserve the exact capped row. Adding a default field after persistence
    // can push a 2 KB row over its bound; absent provenance means unknown.
    const runs = filtered.slice(offset, offset + limit);

    return { runs, total };
  }

  /**
   * This machine's rows for one slug, newest first (job-cost-reduction §13:
   * each machine triages the runs it executed). Rows with no machineId count
   * as local only when this history has no machine id either.
   */
  localRunsForSlug(slug: string, limit: number): JobRun[] {
    const { runs } = this.query({ slug, limit: 10000 });
    const mine = runs.filter(r => (r.machineId ?? null) === (this.machineId ?? null));
    return mine.slice(0, Math.max(0, limit));
  }

  /**
   * Get aggregated stats for a specific job.
   */
  stats(slug: string, sinceHours?: number): JobRunStats {
    return this.statsOf(slug, this.query({ slug, sinceHours, limit: 10000 }).runs);
  }

  /** The figures of one job from its own rows, newest first. */
  private statsOf(slug: string, runs: JobRun[]): JobRunStats {
    // `skipped` runs and side runs (triage sessions, canaries) are neither
    // successes nor failures (job-cost-reduction §5.2, F13, §5.6.4): out of
    // numerator AND denominator.
    const completed = runs.filter(r => r.result !== 'pending' && r.result !== 'skipped' && !isSideRun(r));
    const successes = completed.filter(r => r.result === 'success').length;
    const failures = completed.filter(r => r.result !== 'success').length;
    const budgetCondensedRuns = completed.filter(r => r.truncated === true).length;
    const withDuration = completed.filter(r => r.durationSeconds != null && r.durationSeconds > 0);
    const totalDuration = withDuration.reduce((sum, r) => sum + (r.durationSeconds ?? 0), 0);

    // Calculate runs per day
    let runsPerDay = 0;
    if (completed.length >= 2) {
      const oldest = new Date(completed[completed.length - 1].startedAt).getTime();
      const newest = new Date(completed[0].startedAt).getTime();
      const daySpan = Math.max(1, (newest - oldest) / (24 * 60 * 60 * 1000));
      runsPerDay = Math.round((completed.length / daySpan) * 10) / 10;
    } else if (completed.length === 1) {
      runsPerDay = completed.length;
    }

    // Find longest run
    let longestRun: JobRunStats['longestRun'];
    if (withDuration.length > 0) {
      const longest = withDuration.reduce((max, r) =>
        (r.durationSeconds ?? 0) > (max.durationSeconds ?? 0) ? r : max
      );
      longestRun = {
        durationSeconds: longest.durationSeconds!,
        runId: longest.runId,
        startedAt: longest.startedAt,
      };
    }

    return {
      slug,
      totalRuns: completed.length,
      successes,
      failures,
      successRate: completed.length > 0 ? Math.round((successes / completed.length) * 1000) / 10 : null,
      avgDurationSeconds: withDuration.length > 0 ? Math.round(totalDuration / withDuration.length) : null,
      lastRun: runs[0],
      longestRun,
      runsPerDay,
      budgetCondensedRuns,
    };
  }

  /**
   * Get stats for ALL jobs at once.
   */
  allStats(sinceHours?: number): JobRunStats[] {
    // One pass over the ledger for all jobs. Asking stats() per job read every
    // row once per job and held the main thread for seconds on a large ledger.
    const { runs } = this.query({ sinceHours, limit: Infinity });
    const bySlug = new Map<string, JobRun[]>();
    // Only jobs with a run among the newest 100,000 rows are listed.
    for (const run of runs.slice(0, 100000)) if (!bySlug.has(run.slug)) bySlug.set(run.slug, []);
    for (const run of runs) bySlug.get(run.slug)?.push(run);

    const result = [...bySlug].map(([slug, own]) => this.statsOf(slug, own.slice(0, 10000)));

    // Sort by most recent run
    result.sort((a, b) => {
      const aTime = a.lastRun?.startedAt ?? '';
      const bTime = b.lastRun?.startedAt ?? '';
      return bTime.localeCompare(aTime);
    });

    return result;
  }

  /**
   * Record handoff notes for the next execution.
   * Called when a job session completes and wants to leave context for the next run.
   */
  recordHandoff(runId: string, handoffNotes: string, stateSnapshot?: Record<string, unknown>): void {
    const run = this.findRun(runId);
    if (!run) {
      console.warn(`[JobRunHistory] No run found for handoff: ${runId}`);
      return;
    }

    const updated: JobRun = {
      ...run,
      handoffNotes,
      stateSnapshot,
    };
    this.appendLine(updated);
  }

  /**
   * Get the most recent handoff notes for a job slug.
   * Returns notes from the last completed execution that left handoff data, or
   * null when nothing of that execution's note could be stored.
   * This is the primary continuity mechanism between job executions.
   *
   * Scans the raw JSONL in reverse (newest entries last) to correctly handle
   * runs that start within the same millisecond.
   */
  getLastHandoff(slug: string): { handoffNotes: string; stateSnapshot?: Record<string, unknown>; fromRunId: string; fromSession: string; completedAt: string } | null {
    // Last entry per runId wins, in order of each runId's first appearance in the file.
    const deduped = this.getDeduplicatedRuns();

    // Reverse so we check most recently appended first
    for (let i = deduped.length - 1; i >= 0; i--) {
      const run = deduped[i];
      if (run.slug === slug && typeof run.handoffNotes === 'string' && run.result !== 'pending') {
        // Empty: this run left a note, but nothing of it fitted. An older one would pass for the newest.
        if (!run.handoffNotes) return null;
        return {
          handoffNotes: run.handoffNotes,
          stateSnapshot: run.stateSnapshot,
          fromRunId: run.runId,
          fromSession: run.sessionId,
          completedAt: run.completedAt ?? run.startedAt,
        };
      }
    }

    return null;
  }

  /**
   * Find a specific run by ID.
   */
  findRun(runId: string): JobRun | null {
    const all = this.readLines();
    // Last entry for this runId wins (append-only dedup)
    for (let i = all.length - 1; i >= 0; i--) {
      if (all[i].runId === runId) return all[i];
    }
    return null;
  }

  /**
   * Read all entries and deduplicate by runId (last entry wins).
   * The returned array is shared between calls: callers must not sort or change it.
   */
  private getDeduplicatedRuns(): JobRun[] {
    const all = this.readLines();
    if (all === this.dedupedFrom && all.length === this.dedupedLen) return this.dedupedRuns;
    const byId = new Map<string, JobRun>();
    for (const run of all) {
      byId.set(run.runId, run);
    }
    this.dedupedRuns = Array.from(byId.values());
    this.dedupedFrom = all;
    this.dedupedLen = all.length;
    return this.dedupedRuns;
  }

  private ensureDirectory(): void {
    if (!fs.existsSync(this.ledgerDir)) {
      fs.mkdirSync(this.ledgerDir, { recursive: true });
    }
  }

  /** Remove temp files left by a start that was killed during a rewrite (each is the size of the ledger). */
  private removeStaleCompactionTemps(): void {
    const prefix = `${path.basename(this.file)}.tmp-`;
    let names: string[];
    try {
      names = fs.readdirSync(this.ledgerDir);
    } catch {
      // @silent-fallback-ok: best-effort clean-up; an unreadable directory leaves the temp files for the next start
      return;
    }
    for (const name of names) {
      if (!name.startsWith(prefix)) continue;
      const full = path.join(this.ledgerDir, name);
      try {
        // A live rewrite finishes in seconds; a minute-old temp file belongs to a start that was killed.
        if (Date.now() - fs.statSync(full).mtimeMs < 60_000) continue;
        SafeFsExecutor.safeRmSync(full, { force: true, operation: 'JobRunHistory.compact.stale-temp' });
      } catch {
        // @silent-fallback-ok: best-effort clean-up; the next start tries again
      }
    }
  }

  /**
   * Compact the JSONL file on startup: deduplicate entries so each runId
   * has exactly one record (the final state). This collapses pending → completed
   * pairs without losing any completed data. Nothing is ever deleted.
   *
   * The rewrite is skipped while duplicates are at most a tenth of the rows.
   * Readers de-duplicate in memory, so a skipped rewrite changes no answer; doing
   * it at every start cost a sort, a serialise and a whole-file write (75 MB,
   * 1.2-2.0 s before the server listens) to drop under 1% of the rows. A tenth
   * keeps the extra bytes read at start to about a tenth of the file.
   */
  private compact(): void {
    this.removeStaleCompactionTemps();
    if (!fs.existsSync(this.file)) return;

    const lines = this.readLines();
    if (lines.length === 0) return;

    const byId = new Map<string, JobRun>();
    for (const run of lines) {
      byId.set(run.runId, run);
    }

    const deduped = Array.from(byId.values());
    const removed = lines.length - deduped.length;

    if (removed * 10 > lines.length || this.unparsedLines > 0) {
      // Sort by startedAt to preserve chronological order in the file
      deduped.sort((a, b) => (a.startedAt < b.startedAt ? -1 : a.startedAt > b.startedAt ? 1 : 0));
      const content = deduped.map(l => JSON.stringify(l)).join('\n') + '\n';
      // Temp file + rename: a start killed during an in-place write left a truncated ledger.
      const tmp = `${this.file}.tmp-${process.pid}`;
      try {
        fs.writeFileSync(tmp, content);
        fs.renameSync(tmp, this.file);
      } catch (err) {
        // The ledger is untouched (the write went to the temp file) and the rows and
        // (size, mtime) readLines() cached still match it: start without compacting.
        try { SafeFsExecutor.safeRmSync(tmp, { force: true, operation: 'JobRunHistory.compact.cleanup' }); }
        catch { /* @silent-fallback-ok: best-effort temp cleanup; the failure is reported below */ }
        DegradationReporter.getInstance().report({
          feature: 'JobRunHistory.compact',
          primary: 'Rewrite the job run ledger without duplicate rows',
          fallback: 'Keep the ledger as it is; readers de-duplicate in memory',
          reason: `Compaction write failed: ${err instanceof Error ? err.message : String(err)}`,
          impact: 'The ledger keeps its duplicate rows until a later start can rewrite it',
        });
        return;
      }
      // The rewrite invalidates the (size, mtime) readLines() just cached.
      // Seed the cache with the deduped set and the post-rewrite stat so the
      // first read after boot is a no-IO cache hit, not a full 13MB re-parse.
      try {
        const stat = fs.statSync(this.file);
        this.cachedRuns = deduped;
        this.cachedSize = stat.size;
        this.cachedMtimeMs = stat.mtimeMs;
      } catch {
        // @silent-fallback-ok — if the post-compaction stat fails, drop the cache
        // so the next read re-reads the freshly-written file from disk. The
        // compaction itself already succeeded (writeFileSync above); this only
        // governs whether we seed the in-memory cache or rebuild it lazily.
        this.cachedRuns = null;
        this.cachedSize = 0;
        this.cachedMtimeMs = 0;
      }
      console.log(`[JobRunHistory] Compacted ${removed} duplicate entries (${deduped.length} unique runs preserved)`);
    }
  }

  private appendLine(data: JobRun): void {
    try {
      const outcome = this.applyRowSizeCap(data);
      if (outcome.kind === 'invariant-failure') {
        this.reportCapacityInvariantFailure(data, outcome);
        return;
      }
      const capped = outcome.value;
      const serialized = JSON.stringify(capped) + '\n';
      fs.appendFileSync(this.file, serialized);
      // Keep the in-memory cache coherent with our own append so the read that
      // typically follows a completion does NOT have to re-stat+tail-read. If
      // the cache isn't populated yet, leave it null — the next read builds it.
      if (this.cachedRuns !== null) {
        try {
          const stat = fs.statSync(this.file);
          // Only when the file holds exactly the cached bytes plus this row. If another
          // process appended too (the CLI's handoff row), stamping the new size would hide
          // its row until restart; left alone, the next read tail-reads both rows.
          const expected = this.cachedSize + Buffer.byteLength(serialized);
          if (stat.size === expected) {
            this.cachedRuns.push(capped);
            this.cachedSize = stat.size;
            this.cachedMtimeMs = stat.mtimeMs;
          } else if (stat.size < expected) {
            // The file was replaced by a smaller one. A tail-read from the old offset would
            // start inside this row and drop it from memory: re-read the whole file next.
            this.cachedRuns = null;
            this.cachedSize = 0;
            this.cachedMtimeMs = 0;
          }
        } catch {
          // @silent-fallback-ok — if we can't stat after writing, drop the cache
          // so the NEXT read does a fresh full re-read rather than trusting a
          // stale (size,mtime). This is a self-correcting fail-safe (the data is
          // already durably on disk via appendFileSync), not a lost write.
          this.cachedRuns = null;
          this.cachedSize = 0;
          this.cachedMtimeMs = 0;
        }
      }
    } catch (error) {
      console.error(`[JobRunHistory] Failed to write:`, error);
    }
  }

  /**
   * Enforce the 2 KB per-row cap from spec §"Run-record observability".
   * If the serialized row exceeds the cap, non-essential fields are
   * progressively dropped (longest first by TRUNCATABLE_FIELDS order); the note
   * for the next run is cut instead.
   * Essential fields are always preserved. Successful budget enforcement is
   * recorded durably on the row (`truncated: true`) and in aggregate stats; it
   * is not a degradation because the bounded write path completed as designed.
   */
  private applyRowSizeCap(row: JobRun): CapacityEnforcementResult<JobRun> {
    const initialSize = Buffer.byteLength(JSON.stringify(row), 'utf-8');
    if (initialSize <= ROW_SIZE_CAP_BYTES) {
      return capacityOutcome({
        value: row,
        originalBytes: initialSize,
        storedBytes: initialSize,
        capBytes: ROW_SIZE_CAP_BYTES,
        condensed: false,
      });
    }

    const limited: JobRun = { ...row, ["truncated"]: true };
    for (const field of TRUNCATABLE_FIELDS) {
      if (limited[field] === undefined) continue;
      if (field === 'handoffNotes') limited.handoffNotes = this.fitNoteToRowCap(limited);
      else delete (limited as unknown as Record<string, unknown>)[field];
      if (Buffer.byteLength(JSON.stringify(limited), 'utf-8') <= ROW_SIZE_CAP_BYTES) {
        break;
      }
    }

    const originalError = limited.error;
    if (Buffer.byteLength(JSON.stringify(limited), 'utf-8') > ROW_SIZE_CAP_BYTES &&
        typeof originalError === 'string') {
      const fitted = this.fitStringFieldToRowCap(limited, 'error', originalError);
      if (fitted !== null) {
        limited.error = fitted;
      }
    }

    const finalSize = Buffer.byteLength(JSON.stringify(limited), 'utf-8');
    if (finalSize > ROW_SIZE_CAP_BYTES && limited.error !== undefined) {
      delete (limited as unknown as Record<string, unknown>).error;
    }
    const storedSize = Buffer.byteLength(JSON.stringify(limited), 'utf-8');
    return capacityOutcome({
      value: limited,
      originalBytes: initialSize,
      storedBytes: storedSize,
      capBytes: ROW_SIZE_CAP_BYTES,
      condensed: true,
    });
  }

  private reportCapacityInvariantFailure(
    row: JobRun,
    outcome: Extract<CapacityEnforcementResult<JobRun>, { kind: 'invariant-failure' }>,
  ): void {
    const safeSlug = row.slug.slice(0, 120);
    // @unexpected-capacity-degradation contract=job-run-history-row@1
    DegradationReporter.getInstance().report({
      feature: 'JobRunHistory.appendLine',
      primary: `Store a run-history row at or below ${outcome.capBytes}B`,
      fallback: 'Refuse the over-budget row; no partial or oversized JSONL write was made',
      reason: `Capacity invariant failed for slug=${safeSlug}: essential row remained ${outcome.storedBytes}B after condensing (${outcome.originalBytes}B original)`,
      impact: 'This run-history transition was not persisted; the failure is explicit and operator-visible',
    });
  }

  /** The longest start of the note that fits, with a mark at its end; empty when nothing fits. */
  private fitNoteToRowCap(row: JobRun): string {
    const stored = row.handoffNotes ?? '';
    // A note that was cut before is cut again when the row grows, and carries the mark once.
    const note = stored.endsWith(NOTE_CUT_MARKER) ? stored.slice(0, -NOTE_CUT_MARKER.length) : stored;
    let low = 1;
    let high = note.length;
    let best = '';
    while (low <= high) {
      const keep = Math.floor((low + high) / 2);
      // Never half of a character that takes two units.
      const candidate = note.slice(0, keep).replace(/[\uD800-\uDBFF]$/, '') + NOTE_CUT_MARKER;
      if (Buffer.byteLength(JSON.stringify({ ...row, handoffNotes: candidate }), 'utf-8') <= ROW_SIZE_CAP_BYTES) {
        best = candidate;
        low = keep + 1;
      } else {
        high = keep - 1;
      }
    }
    return best;
  }

  private fitStringFieldToRowCap(row: JobRun, field: 'error', value: string): string | null {
    let low = 0;
    let high = value.length;
    let best: string | null = null;

    while (low <= high) {
      const keepChars = Math.floor((low + high) / 2);
      const candidate = this.headTailFit(value, keepChars);
      const candidateRow = { ...row, [field]: candidate };
      if (Buffer.byteLength(JSON.stringify(candidateRow), 'utf-8') <= ROW_SIZE_CAP_BYTES) {
        best = candidate;
        low = keepChars + 1;
      } else {
        high = keepChars - 1;
      }
    }

    return best;
  }

  private headTailFit(value: string, keepChars: number): string {
    if (keepChars >= value.length) return value;
    const headChars = Math.ceil(keepChars / 2);
    const tailChars = Math.floor(keepChars / 2);
    const omittedBytes = Buffer.byteLength(value.slice(headChars, value.length - tailChars), 'utf-8');
    const marker = `${ERROR_OMISSION_MARKER_PREFIX}${omittedBytes}${ERROR_OMISSION_MARKER_SUFFIX}`;
    return `${value.slice(0, headChars)}${marker}${tailChars > 0 ? value.slice(value.length - tailChars) : ''}`;
  }

  /**
   * Parse a JSONL string into JobRun rows, skipping torn/corrupt lines
   * (matches the long-standing readLines convention — a corrupt line reads as
   * absent and is repaired on the next compaction/append).
   */
  private parseJsonl(content: string): JobRun[] {
    const trimmed = content.trim();
    if (!trimmed) return [];
    return trimmed.split('\n').map(line => {
      try {
        return JSON.parse(line) as JobRun;
      } catch {
        // @silent-fallback-ok — a torn/corrupt JSONL line reads as absent; the
        // next compaction/append repairs it. This is the long-standing readLines
        // convention (moved here unchanged), not a new degradation.
        this.unparsedLines++;
        return null;
      }
    }).filter(Boolean) as JobRun[];
  }

  /**
   * Read all entries — cache-aware. Returns the parsed rows in file (append)
   * order. The result is the SAME as a full readFileSync+parse, but the
   * per-call cost is O(bytes-appended-since-last-read), not O(file-size):
   *
   *   - file unchanged (size + mtime match the cache) → return the cache, no IO.
   *   - file grew with an intact prefix → read ONLY the appended tail and merge.
   *   - file shrank / was rewritten (compaction, external truncation) → one
   *     full re-read (rare).
   *
   * On any read error the cache is cleared and an empty list is returned (the
   * historical fail-safe).
   */
  private readLines(): JobRun[] {
    if (!fs.existsSync(this.file)) {
      this.lastReadHealthy = true;
      this.cachedRuns = [];
      this.cachedSize = 0;
      this.cachedMtimeMs = 0;
      return [];
    }

    try {
      this.lastReadHealthy = true;
      const stat = fs.statSync(this.file);
      const size = stat.size;
      const mtimeMs = stat.mtimeMs;

      // Fast path: nothing changed on disk since the last read.
      if (this.cachedRuns !== null && size === this.cachedSize && mtimeMs === this.cachedMtimeMs) {
        return this.cachedRuns;
      }

      // Incremental tail-read: the file only grew and our cached prefix is
      // still valid (no truncation/rewrite). Read just the new bytes.
      if (this.cachedRuns !== null && size > this.cachedSize && this.cachedSize > 0) {
        const fd = fs.openSync(this.file, 'r');
        try {
          const tailLen = size - this.cachedSize;
          const buf = Buffer.allocUnsafe(tailLen);
          fs.readSync(fd, buf, 0, tailLen, this.cachedSize);
          const tail = buf.toString('utf-8');
          // The cached prefix ended on a newline boundary IFF the byte at
          // cachedSize-1 was '\n'. appendLine always writes a trailing '\n',
          // so a grow that begins mid-line means the previous write was torn;
          // parseJsonl drops that torn fragment safely. Merge the new rows.
          const newRuns = this.parseJsonl(tail);
          if (newRuns.length > 0) this.cachedRuns = this.cachedRuns.concat(newRuns);
          this.cachedSize = size;
          this.cachedMtimeMs = mtimeMs;
          return this.cachedRuns;
        } finally {
          fs.closeSync(fd);
        }
      }

      // Full re-read: first read, or the file shrank / was rewritten.
      const content = fs.readFileSync(this.file, 'utf-8');
      const runs = this.parseJsonl(content);
      this.cachedRuns = runs;
      this.cachedSize = size;
      this.cachedMtimeMs = mtimeMs;
      return runs;
    } catch (error) {
      this.lastReadHealthy = false;
      console.error(`[JobRunHistory] Failed to read:`, error);
      DegradationReporter.getInstance().report({
        feature: 'JobRunHistory.readLines',
        primary: 'Read job run history ledger',
        fallback: 'Return empty — no historical data',
        reason: `Failed to read ledger: ${error instanceof Error ? error.message : String(error)}`,
        impact: 'Job history queries return empty results',
      });
      // Clear the cache so a transient error doesn't pin a stale view.
      this.cachedRuns = null;
      this.cachedSize = 0;
      this.cachedMtimeMs = 0;
      return [];
    }
  }
}
