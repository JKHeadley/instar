/**
 * OrphanedWorkSentinel — the silent-uncommitted-death backstop.
 *
 * The failure it closes (2026-06-12, topic 22367): a decoupled build/autonomous
 * session was spawned to do work in an agent worktree. It edited files, launched
 * its test suite in the BACKGROUND, said "standing by" — and the `claude -p`
 * turn ended, so the session died with all of its work UNCOMMITTED and no PR. No
 * commitment had been registered for the code itself, so the PromiseBeacon
 * escalation ladder (#1093/#1097) — which acts on REGISTERED promises — had
 * nothing to act on. The stranded work sat invisible for hours.
 *
 * This sentinel needs NOTHING registered. It reads the stranded work straight
 * off disk: an agent worktree with uncommitted changes (work) whose owning
 * session is DEAD (no live process cwd inside it, no session/index lock) and
 * that has been SETTLED for a while (no recent file activity — so we never grab
 * work that is merely paused mid-keystroke) is *orphaned work*. The sentinel
 * RECORDS it durably, raises ONE deduped attention item ("work was stranded
 * here — revive or discard"), and — only behind an explicit, off-by-default
 * sub-flag — creates a WIP preservation commit so the work can never be lost.
 *
 * Distinct from AgentWorktreeReaper, which is its INVERSE: the reaper reclaims
 * worktrees that are clean + merged + idle (KEEPS anything dirty); this sentinel
 * acts ONLY on the dirty + owner-dead + settled worktrees the reaper deliberately
 * leaves alone. They share the same git/fs signal sources.
 *
 * Posture: SIGNAL-ONLY by default — it records + surfaces, it never deletes and
 * never blocks. The optional preservation-commit only ADDS a commit (never
 * destroys). developmentAgent dark-feature gate: the config OMITS `enabled`, so
 * resolveDevAgentGate runs it LIVE on a dev agent (the dogfooding ground) and
 * DARK on the fleet. Spec: docs/specs/ORPHANED-WORK-SENTINEL-SPEC.md.
 */

import { EventEmitter } from 'node:events';
import { featureEvidence } from './FeatureEvidenceLog.js';
import {
  summarizeEnumerationError,
  type WorktreeEnumeration,
  type WorktreeEnumerationFailureHistoryPort,
} from './worktreeEnumeration.js';
import { mergeDefaults } from '../core/mergeDefaults.js';

export interface OrphanedWorkSentinelConfig {
  /** developmentAgent-gated at the wiring site; omitted from the default. */
  enabled: boolean;
  /** How often the sentinel scans the agent's worktrees. */
  scanIntervalMs: number;
  /**
   * A dirty + owner-dead worktree must have been idle (no file activity) for at
   * least this long before it counts as ORPHANED — guards against grabbing work
   * that is merely paused for a moment, not abandoned.
   */
  settleMs: number;
  /**
   * Optional: create a `wip:` preservation commit on the orphaned branch so the
   * work survives even if the worktree is later removed. OFF for everyone by
   * default (the dev-gate covers only the non-destructive detect+record+surface;
   * this sub-flag is the only mutation and is opt-in). Only ADDS a commit.
   */
  preserveWork: boolean;
  /** Bounded blast radius per scan pass (how many worktrees we'll flag at once). */
  maxFlagsPerPass: number;
}

export const DEFAULT_ORPHANED_WORK_SENTINEL_CONFIG: OrphanedWorkSentinelConfig = {
  enabled: false,
  scanIntervalMs: 10 * 60 * 1000, // 10 min
  settleMs: 8 * 60 * 1000, // 8 min idle ⇒ settled
  preserveWork: false,
  maxFlagsPerPass: 10,
};

export interface OrphanedWorktreeInfo {
  path: string;
  branch: string | null;
  headSha: string;
}

export type OrphanedVerdict = 'orphaned' | 'skip';

export interface OrphanedWorkEvaluation {
  path: string;
  branch: string | null;
  verdict: OrphanedVerdict;
  /** The gate that produced SKIP, or 'uncommitted-owner-dead-settled' when orphaned. */
  reason: string;
}

/** A durable record of a detected orphaned-work episode. */
export interface OrphanedWorkEvent {
  ts: number;
  path: string;
  branch: string | null;
  /** Short hash of the dirty `git status` so a re-scan of the SAME stranded
   *  state dedupes, but NEW changes re-flag. */
  workSig: string;
  preserved: boolean;
  preserveError?: string;
  headSha?: string;
  statusUnknown?: boolean;
  recordedLocally?: true;
  changedFiles?: number;
  newFiles?: number;
  lastChangeAt?: number | null;
  deliveredTo?: string;
}

/**
 * All signal sources injected so the classifier + pass are unit-testable with
 * fakes; production wiring supplies git/fs-backed implementations.
 */
export interface OrphanedWorkSentinelDeps {
  /** Prepare shared liveness indexes before a timed pass. */
  preparePass?: () => Promise<void>;
  /** Send one grouped handoff to the configured responsible reader. */
  notifyReader?: (events: OrphanedWorkEvent[], olderThan72Hours?: number) => Promise<boolean>;
  /** Previously delivered path/signature keys, read from the durable log. */
  loadReported?: () => Set<string>;
  workDetails?: (path: string) => Pick<OrphanedWorkEvent, 'changedFiles' | 'newFiles' | 'lastChangeAt' | 'statusUnknown'>;
  readerName?: () => string | null;
  /** The passes run in the worker: snapshot() answers from the last one and starts no look here. */
  passesInWorker?: boolean;
  /** The local ledger is the delivery destination. */
  fileOnly?: boolean;
  /** Worker mode returns candidates without recording or emitting evidence. */
  deferSurface?: boolean;
  /**
   * Worktrees under the agent's `.worktrees/` (excludes the main checkout).
   *
   * Three-state result — see `WorktreeEnumeration`. The failure state is not
   * skippable: a caller cannot reach the list without narrowing on `ok`, so
   * "could not look" can never be silently reported as "nothing stranded".
   */
  listWorktrees: () => WorktreeEnumeration<OrphanedWorktreeInfo>;
  /**
   * Same listing, awaited. The timed scan uses it when present: the blocking
   * `git worktree list` held the server's main thread for seconds every scan.
   */
  listWorktreesAsync?: () => Promise<WorktreeEnumeration<OrphanedWorktreeInfo>>;
  /** True when the worktree has uncommitted or untracked changes (the "work"). */
  hasUncommittedWork: (path: string) => boolean;
  /** A stable short signature of the current dirty state (for episode dedup). */
  workSignature: (path: string) => string;
  /** True when the worktree is in use: a live session/index lock OR a running
   *  process whose cwd is inside it. The "owner is alive — leave it" signal. */
  isInUse: (path: string) => boolean;
  /** Most recent file-activity time (ms epoch) inside the worktree, or null when
   *  unknown. Drives the settle gate. */
  lastActivityMs: (path: string) => number | null;
  /** Create a WIP preservation commit. Only called when preserveWork && !dryRun
   *  (here, preserveWork is the gate; there is no separate dryRun). Throws on
   *  failure; the caller records the error and continues. */
  preserve: (info: OrphanedWorktreeInfo) => void;
  /** Append a durable record of the episode. */
  record: (event: OrphanedWorkEvent) => void;
  /** Raise ONE deduped attention item for a stranded worktree. */
  raiseAttention?: (event: OrphanedWorkEvent) => void;
  /**
   * attention-lifecycle-close-on-cause §3.3 — a previously flagged worktree is
   * no longer orphaned (clean, owner alive again, or gone from the listing):
   * close its attention row. Absent ⇒ rows wait for the hourly expiry.
   */
  clearAttention?: (path: string, reason: string) => void;
  /** Passive trace for an enumeration failure — see the reaper's `warn`. */
  warn?: (line: string) => void;
  /** Restart-surviving failure count/time. Current blind state is never restored. */
  failureHistory?: WorktreeEnumerationFailureHistoryPort;
  now?: () => number;
}

export class OrphanedWorkSentinel extends EventEmitter {
  private readonly cfg: OrphanedWorkSentinelConfig;
  private readonly deps: OrphanedWorkSentinelDeps;
  private readonly now: () => number;
  private readonly warn: (line: string) => void;
  private timer?: NodeJS.Timeout;
  private running = false;
  private lastEvaluations: OrphanedWorkEvaluation[] | null = null;
  private lastPassAt = 0;
  /** Metric (Observability): failed SCAN passes in retained history — never incremented by
   *  snapshot(), which runs per route hit. Mirrors the reaper's contract. */
  private enumerationFailures = 0;
  private lastEnumerationFailureAt: number | null = null;
  private lastEnumerationOk: boolean | null = null;
  private lastEnumerationError: string | null = null;
  /** Episode dedup: `${path}::${workSig}` already flagged this process-lifetime. */
  private readonly flagged = new Set<string>();

  constructor(deps: OrphanedWorkSentinelDeps, cfg?: Partial<OrphanedWorkSentinelConfig>) {
    super();
    this.deps = deps;
    this.cfg = mergeDefaults(DEFAULT_ORPHANED_WORK_SENTINEL_CONFIG, (cfg ?? {}));
    this.now = deps.now ?? (() => Date.now());
    this.warn = deps.warn ?? ((line) => console.warn(line));
    try {
      const history = deps.failureHistory?.load();
      if (history) {
        this.enumerationFailures = history.enumerationFailures;
        this.lastEnumerationFailureAt = history.lastEnumerationFailureAt;
      }
    } catch (err) {
      // @silent-fallback-ok — not silent: current scans remain honest and the
      // missing historical load is named in the server log.
      this.warn(`[orphaned-work-sentinel] enumeration failure history load FAILED: ${summarizeEnumerationError(err)}`);
    }
    try { for (const key of deps.loadReported?.() ?? []) this.flagged.add(key); } catch (err) {
      // @silent-fallback-ok — named in the server log; the cost is one repeated report, never a missed one.
      this.warn(`[orphaned-work-sentinel] reported history load FAILED: ${summarizeEnumerationError(err)}`);
    }
  }

  start(): void {
    if (this.timer || !this.cfg.enabled) return;
    this.timer = setInterval(() => { void this.scan(); }, this.cfg.scanIntervalMs);
    if (typeof this.timer.unref === 'function') this.timer.unref();
  }

  stop(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = undefined; }
  }

  /**
   * Pure, stateless per-worktree classifier. Returns SKIP unless EVERY orphan
   * gate clears, in this order (cheapest / most-protective first, short-circuit
   * on the first SKIP — never scan mtimes on a live or clean worktree):
   *   1. owner alive            → SKIP (work is in flight; leave it)
   *   2. no uncommitted work    → SKIP (nothing stranded)
   *   3. not settled long enough → SKIP (paused, not abandoned)
   *   else                       → ORPHANED.
   */
  evaluate(info: OrphanedWorktreeInfo): OrphanedWorkEvaluation {
    const skip = (reason: string): OrphanedWorkEvaluation =>
      ({ path: info.path, branch: info.branch, verdict: 'skip', reason });

    if (this.deps.isInUse(info.path)) return skip('owner-alive');
    if (!this.deps.hasUncommittedWork(info.path)) return skip('clean');

    const last = this.deps.lastActivityMs(info.path);
    if (last != null && this.now() - last < this.cfg.settleMs) return skip('active-recently');

    return { path: info.path, branch: info.branch, verdict: 'orphaned', reason: 'uncommitted-owner-dead-settled' };
  }

  /** One scan pass. Records + surfaces (and optionally preserves) orphaned work. */
  async scan(): Promise<{ ts: number; evaluations: OrphanedWorkEvaluation[]; flagged: OrphanedWorkEvent[] }> {
    if (this.running) return { ts: this.now(), evaluations: [], flagged: [] };
    this.running = true;
    const evaluations: OrphanedWorkEvaluation[] = [];
    const flaggedEvents: OrphanedWorkEvent[] = [];
    try {
      await this.deps.preparePass?.();
      // `ok` narrowing is mandatory; an enumeration failure aborts the pass
      // rather than scanning an empty list that looks like a clean machine.
      const enumeration = this.deps.listWorktreesAsync ? await this.deps.listWorktreesAsync() : this.deps.listWorktrees();
      if (!enumeration.ok) {
        // Named event, never 'error' — see the reaper: an unlistened 'error' emit
        // throws, and would escape from the scan timer in the exact failure case
        // this handles.
        const failedAt = this.now();
        this.lastPassAt = failedAt;
        this.lastEnumerationOk = false;
        this.lastEnumerationError = enumeration.error;
        this.recordEnumerationFailure(failedAt);
        featureEvidence.recordAtMostEvery('monitoring.orphanedWorkSentinel', 'enumeration-failed', 3_600_000, { kind: 'error', reason: 'worktree-enumeration-failed', context: { preserveWork: this.cfg.preserveWork } });
        this.emit('enumeration-failed', { error: enumeration.error });
        this.warn(`[orphaned-work-sentinel] enumeration FAILED — stranded-work count is UNKNOWN, not zero: ${enumeration.error}`);
        return { ts: failedAt, evaluations, flagged: flaggedEvents };
      }
      const worktrees: OrphanedWorktreeInfo[] = enumeration.worktrees;

      // §3.3 — a flagged worktree that vanished from the listing is no longer stranded.
      const listed = new Set(worktrees.map((w) => w.path));
      for (const flaggedPath of this.flaggedPaths()) {
        if (!listed.has(flaggedPath)) this.clearFlagged(flaggedPath, 'the worktree is gone');
      }

      for (const info of worktrees) {
        const evalResult = this.evaluate(info);
        evaluations.push(evalResult);
        if (evalResult.verdict === 'skip' && (evalResult.reason === 'clean' || evalResult.reason === 'owner-alive')) {
          this.clearFlagged(info.path, evalResult.reason === 'clean' ? 'the worktree has no uncommitted work' : 'its owning session is alive again');
        }
        if (evalResult.verdict !== 'orphaned') continue;
        if (flaggedEvents.length >= this.cfg.maxFlagsPerPass) continue;

        const sig = (() => { try { return this.deps.workSignature(info.path); } catch { return 'unknown'; } })();
        const key = `${info.path}::${sig}`;
        if (this.flagged.has(key)) continue; // same stranded state, already surfaced
        const event: OrphanedWorkEvent = {
          ts: this.now(),
          path: info.path,
          branch: info.branch,
          workSig: sig,
          preserved: false,
          headSha: info.headSha,
          ...(this.deps.workDetails?.(info.path) ?? {}),
        };

        if (this.cfg.preserveWork) {
          try { this.deps.preserve(info); event.preserved = true; }
          catch (e) { event.preserveError = e instanceof Error ? e.message : String(e); } // @silent-fallback-ok — the error is part of the report and its record
        }

        flaggedEvents.push(event);
      }
      this.lastPassAt = this.now();
      this.lastEnumerationOk = true;
      this.lastEnumerationError = null;
    } finally {
      this.running = false;
    }
    // A candidate is not a report until the configured responsible reader has
    // accepted the grouped handoff. With no reader, leave it unreported so a
    // later configured pass can try again.
    if (!this.deps.deferSurface && flaggedEvents.length && this.deps.notifyReader && await this.deps.notifyReader(flaggedEvents)) {
      flaggedEvents.forEach((event) => this.surface(event));
    }
    return {
      ts: this.now(),
      evaluations,
      flagged: this.deps.deferSurface ? flaggedEvents : flaggedEvents.filter((event) => this.flagged.has(`${event.path}::${event.workSig}`)),
    };
  }

  /** Accept candidates computed in the shared worker, then notify and record them. */
  async acceptWorkerEvents(events: OrphanedWorkEvent[], olderThan72Hours = 0, evaluations: OrphanedWorkEvaluation[] = []): Promise<boolean> {
    this.lastEvaluations = evaluations;
    this.lastPassAt = this.now();
    this.lastEnumerationOk = true;
    this.lastEnumerationError = null;
    if (!events.length) return true; // the count of old copies travels with a report, it is none by itself
    const candidates = this.deps.fileOnly
      ? events.filter(e => !this.flagged.has(`${e.path}::${e.workSig}`))
      : events;
    const reportable = candidates.slice(0, this.cfg.maxFlagsPerPass);
    if (!this.deps.notifyReader || !(await this.deps.notifyReader(reportable, olderThan72Hours))) return false;
    for (const event of reportable) {
      this.surface(event);
      if (!this.lastEnumerationOk) return false;
    }
    return true;
  }

  recordWorkerFailure(error: unknown): void {
    this.lastPassAt = this.now();
    this.lastEnumerationOk = false;
    this.lastEnumerationError = error instanceof Error ? error.message : String(error);
  }

  /** Apply an event produced by the off-thread evaluator and surface it once. */
  surface(event: OrphanedWorkEvent): boolean {
    const key = `${event.path}::${event.workSig}`;
    if (this.flagged.has(key)) return false;
    if (this.deps.fileOnly) {
      // The ledger is the only delivery. A failed append must leave the key retryable.
      try { this.deps.record({ ...event, recordedLocally: true }); }
      catch (err) {
        this.recordWorkerFailure('Could not save abandoned edits: ' + summarizeEnumerationError(err));
        return false;
      }
    }
    this.flagged.add(key);
    featureEvidence.record('monitoring.orphanedWorkSentinel', {
      kind: event.preserveError ? 'error' : 'fired',
      reason: event.preserveError ? 'preserve-commit-failed' : 'orphaned-work-flagged',
      context: { worktreePath: event.path, branch: event.branch ?? null, workSig: event.workSig, preserved: event.preserved, preserveWork: this.cfg.preserveWork, flaggedThisProcess: this.flagged.size },
    });
    if (!this.deps.fileOnly) {
      const recorded = this.deps.readerName?.() ? { ...event, deliveredTo: this.deps.readerName!()! } : event;
      try { this.deps.record(recorded); } catch (err) {
        // @silent-fallback-ok — the named reader already has the report.
        this.warn(`[orphaned-work-sentinel] recording a report FAILED: ${summarizeEnumerationError(err)}`);
      }
    }
    try { this.deps.raiseAttention?.(event); } catch { /* attention must never throw the pass */ }
    this.emit('orphaned-work-detected', event);
    return true;
  }

  private flaggedPaths(): string[] {
    return [...new Set([...this.flagged].map((key) => key.slice(0, key.lastIndexOf('::'))))];
  }

  /** Drop every flagged signature for `path` and close its attention row (once). */
  private clearFlagged(path: string, reason: string): void {
    let had = false;
    for (const key of [...this.flagged]) {
      if (key.startsWith(`${path}::`)) { this.flagged.delete(key); had = true; }
    }
    if (!had) return;
    try { this.deps.clearAttention?.(path, reason); } catch { /* clearing must never throw the pass */ }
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
      // @silent-fallback-ok — not silent: retain in-memory history and name the
      // durability failure while the signal-only sentinel keeps scanning.
      this.warn(`[orphaned-work-sentinel] enumeration failure history persist FAILED: ${summarizeEnumerationError(err)}`);
    }
  }

  /** Cheap, in-memory posture read for GuardRegistry (`GET /guards`). */
  guardStatus(): {
    enabled: boolean;
    lastTickAt: number;
    verdictUnknown?: true;
    verdictUnknownReason?: string;
  } {
    return {
      enabled: this.cfg.enabled,
      lastTickAt: this.lastPassAt,
      ...(this.lastEnumerationOk === false
        ? { verdictUnknown: true as const, verdictUnknownReason: this.lastEnumerationError ?? 'worktree enumeration failed' }
        : {}),
    };
  }

  /**
   * Observability snapshot for GET /orphaned-work (read-only: takes NO action,
   * records nothing, never preserves). With passesInWorker it shows the last
   * worker pass, and orphanedCount is null before the first one. Otherwise it
   * runs one classifier pass over the current worktrees.
   */
  snapshot(): {
    enabled: boolean;
    preserveWork: boolean;
    lastPassAt: number;
    settleMs: number;
    evaluations: OrphanedWorkEvaluation[];
    orphanedCount: number | null;
    enumerationOk: boolean;
    enumerationError: string | null;
    enumerationFailures: number;
    lastEnumerationFailureAt: number | null;
  } {
    let evaluations: OrphanedWorkEvaluation[] = [];
    let enumerationOk = true;
    let enumerationError: string | null = null;
    // FAIL-VISIBLE, mirroring AgentWorktreeReaper.snapshot(). This sentinel shares
    // the reaper's enumeration (orphanedWorkGit delegates to base.listWorktrees),
    // so it inherited the same collapse: an enumeration FAILURE and "no stranded
    // work" both produced `orphanedCount: 0`. For a backstop whose entire purpose
    // is noticing work nobody else will, that is the worst possible direction to
    // fail in — it reports the reassuring answer precisely when it is blind.
    if (this.deps.passesInWorker) {
      evaluations = this.lastEvaluations ?? [];
      enumerationOk = this.lastEnumerationOk !== false;
      enumerationError = this.lastEnumerationError;
    } else try {
      const enumeration = this.deps.listWorktrees();
      if (enumeration.ok) evaluations = enumeration.worktrees.map((info) => this.evaluate(info));
      else { enumerationOk = false; enumerationError = enumeration.error; }
    } catch (err) {
      enumerationOk = false;
      // Same bounded, single-line, stack-free contract as the reaper — one shared
      // helper so the two surfaces cannot drift apart.
      enumerationError = summarizeEnumerationError(err);
      evaluations = [];
    }
    return {
      enabled: this.cfg.enabled,
      preserveWork: this.cfg.preserveWork,
      lastPassAt: this.lastPassAt,
      settleMs: this.cfg.settleMs,
      evaluations,
      orphanedCount: enumerationOk && !(this.deps.passesInWorker && !this.lastEvaluations) ? evaluations.filter((e) => e.verdict === 'orphaned').length : null,
      enumerationOk,
      enumerationError,
      enumerationFailures: this.enumerationFailures,
      lastEnumerationFailureAt: this.lastEnumerationFailureAt,
    };
  }
}
