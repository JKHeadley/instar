/**
 * DiskSteward — every machine watches its own free space (spec docs/specs/disk-steward.md §3).
 *
 * Runs in every agent server process on every machine (standbys included; it is
 * not a scheduled job). Each tick: measure (one statfs), fit growth, step the
 * level machine, run the heal-then-decide cycle when a post may be due, and —
 * on the lease holder only — deliver every machine's due post. Standbys never
 * send; the holder reads their due posts and acknowledges them back.
 *
 * Signals only decide when to clean and when to speak. What may be deleted is
 * fixed in the prune child (two tool caches) and never widened here.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  thresholdsFor, forecast, stepLevel, healCleared, repeatDue, gapAllows, sendRetryDelay, nextRepeatBackoff, shortageStep, REPEAT_RESET_FRACTION,
  type Sample, type LevelState, type CadenceState, type Level, type DiskStewardThresholdConfig, type Forecast, type Thresholds,
} from './diskSteward/levels.js';
import type { PruneChildResult, WorktreePlan } from './diskStewardMain.js';
import type { PruneRequest, RunRecord } from './diskSteward/pruneRunner.js';
import { markCleanupAlive, markCleanupOff, CLEANUP_RENEW_MS } from './diskSteward/cleanupMark.js';
import type { WholeDiskResult } from './diskSteward/wholeDisk.js';

const HOUR = 3_600_000;
/** §3.7a: how often the whole home folder is measured by owner. */
export const WHOLE_DISK_INTERVAL_MS = 24 * HOUR;
const DAY = 24 * HOUR;
const RETENTION_MS = 8 * DAY;
const MAX_SAMPLES = 768;

export interface DuePost {
  postId: string;
  machineId: string;
  machineName: string;
  kind: 'alert' | 'recovery' | 'manual';
  level: Level;
  critical: boolean;
  episodeStart: number;
  /** When the shortage began that a person was told about; absent from an older machine. */
  lowSince?: number;
  stage: number;
  createdAt: number;
  free: number;
  total: number;
  change24h: number | null;
  daysToFloor: number | null;
  cleared: Array<{ category: string; bytes: number }>;
  cacheReclaimableBytes: number;
  worktrees?: WorktreePlan;
  reaperArmed: boolean | null;
  biggest?: Array<{ name: string; bytes: number }>;
  sizesAt?: number;
  sizesPartial?: boolean;
  wholeDisk?: WholeDiskResult;
  /** Automatic cleanup is enabled and can remove files outside of preview mode. */
  pruneEnabled: boolean;
  cleanupNotHelping: boolean;
  failures: number;
  nextAttemptAt: number;
}

/** `not-delivered`: the notice was held quietly, so no person saw it (no-data-loss-on-machine-death.md §6.2). */
export type SendOutcome = 'posted' | 'failed' | 'not-delivered';

export interface PeerHandle {
  machineId: string;
  /** The peer's GET /disk-steward body, or an error string. */
  status(): Promise<{ ok: true; body: DiskStewardStatus } | { ok: false; error: string }>;
  ack(postId: string, outcome: SendOutcome): Promise<boolean>;
}

export interface DiskStewardDeps {
  machineId: string;
  machineName: () => string;
  agentHome: string;
  stateFile: string;
  now: () => number;
  /** `free` is what levels use; `plainFree` (statfs bavail) and `source` are reported alongside when known. */
  statfs: () => { free: number; total: number; plainFree?: number; source?: 'important-usage' | 'plain' } | null;
  isHolder: () => boolean;
  runner: {
    start(req: PruneRequest): { record: RunRecord; done: Promise<PruneChildResult | null> } | null;
    running(): RunRecord | null;
  };
  pruneEnabled: () => boolean;
  pruneDryRun: () => boolean;
  reaperArmed: () => boolean | null;
  thresholds: () => DiskStewardThresholdConfig;
  pruneMinIntervalMs: () => number;
  peers: () => Promise<PeerHandle[]>;
  send: (post: DuePost) => Promise<SendOutcome>;
  log: (event: Record<string, unknown>) => void;
  degrade: (feature: string, message: string) => void;
  evidence?: (kind: 'fired' | 'error', reason: string) => void;
  /** Optional: an APFS local-snapshot check, true when snapshots exist. */
  hasLocalSnapshots?: () => Promise<boolean>;
}

interface PersistedState {
  v: 1;
  samples: Sample[];
  level: LevelState;
  episodeStart: number | null;
  episodePosted: boolean;
  criticalFirstDone: boolean;
  cadence: CadenceState;
  lastPruneAt: number | null;
  /** A real run was started and has not ended well since: the cleanup may not call itself alive. */
  realRunUnproven?: boolean;
  lastPrune: PruneSummary | null;
  breaker: number;
  due: DuePost | null;
  lastPost: { at: number; postId: string; level: Level; critical: boolean; free?: number } | null;
  /** What a person was told about the shortage that is not over yet (§3.5); null = nothing. */
  told?: { step: 1 | 2 | 3; since: number; betterSince?: number | null } | null;
  /** Since when the disk is fine again, while the end is still to be told. */
  okSince?: number | null;
  sizes?: { at: number; partial: boolean; folders: Array<{ name: string; bytes: number }> };
  worktrees?: WorktreePlan;
  wholeDisk?: WholeDiskResult;
  lastMeasureFailedAt?: number | null;
  /** When this episode's last cycle healed the disk without a post. */
  healedAt?: number | null;
  /**
   * Prune runs already recorded, newest last. A finished run's `run.json` stays on disk, so
   * every server boot collects the same result again; without this its recovery was added
   * to a sample once per boot (Mac Mini, 2026-11-16: one 9.2 GB cleanup counted five times,
   * turning a 10 GB/day drain into a 41 GB/day forecast of two days to the floor).
   */
  recordedRuns?: string[];
}

/** How many recorded run ids are kept; boots collect only the latest run, so a few suffice. */
const RECORDED_RUNS_KEPT = 20;

export interface PruneSummary {
  runId: string;
  at: number;
  trigger: 'auto' | 'manual';
  dryRun: boolean;
  bytesFreed: number;
  observedRecovered: number | null;
  categories: PruneChildResult['categories'];
}

export interface DiskStewardStatus {
  machine: { id: string; name: string };
  level: Level;
  critical: boolean;
  measured: boolean;
  measuredAt: number | null;
  freeBytes: number | null;
  /** Plain statfs free space (bavail). On macOS `freeBytes` also counts purgeable space. */
  plainFreeBytes?: number | null;
  /** Which reading `freeBytes` is: the system's important-usage capacity, or plain statfs. */
  freeSource?: 'important-usage' | 'plain' | null;
  totalBytes: number | null;
  thresholds: Thresholds | null;
  forecast: { daysToFloor: number | null; fit24h: Forecast['fit24h'] | null; fit7d: Forecast['fit7d'] | null };
  duePost: DuePost | null;
  lastPost: PersistedState['lastPost'];
  prune: { enabled: boolean; dryRun: boolean; lastRun: PruneSummary | null; running: RunRecord | null; breaker: number };
  sizes: PersistedState['sizes'] | null;
  worktrees: WorktreePlan | null;
  wholeDisk: WholeDiskResult | null;
}

function emptyState(): PersistedState {
  return {
    v: 1, samples: [], level: { level: 'ok', critical: false, leaveStreak: 0 },
    episodeStart: null, episodePosted: false, criticalFirstDone: false,
    cadence: { lastPostAt: null, stage: 0, warnBackoff: 1 },
    lastPruneAt: null, lastPrune: null, breaker: 0, due: null, lastPost: null,
  };
}

/** True when every category that planned bytes was cut short because its tool was busy (a deferral, not a failure). */
export function onlyBusyDeferred(categories: ReadonlyArray<{ plannedBytes: number; bytesFreed: number; skipped?: string }>): boolean {
  const planned = categories.filter((c) => c.plannedBytes > 0);
  if (planned.length === 0) return false;
  return planned.every((c) => typeof c.skipped === 'string' && c.skipped.endsWith('-busy'));
}

// These outcomes establish that a category had nothing to remove. Unreadable sizes do not.
const emptyOutcomes = new Set([
  'under-limit', 'no-cache', 'not-installed', 'not-macos', 'no-archive', 'no-state-folder', 'no-active-install',
]);

export class DiskSteward {
  private state: PersistedState;
  private timer: ReturnType<typeof setInterval> | null = null;
  private firstTimer: ReturnType<typeof setTimeout> | null = null;
  private cycleRunning = false;
  private pendingCycle: Promise<unknown> | null = null;
  private ticking = false;
  private lastForecast: Forecast | null = null;
  private lastReading: { plainFree: number; source: 'important-usage' | 'plain' } | null = null;
  private lastThresholds: Thresholds | null = null;
  private stateWriteFailed = false;
  private lastMarkedAt: number | null = null;
  private sendFailureReported = false;

  constructor(private readonly deps: DiskStewardDeps) {
    this.state = this.load();
  }

  // ── persistence ──────────────────────────────────────────────────────────

  private load(): PersistedState {
    try {
      const raw = fs.readFileSync(this.deps.stateFile, 'utf8');
      const parsed = JSON.parse(raw) as PersistedState;
      if (parsed && parsed.v === 1 && Array.isArray(parsed.samples) && parsed.level && parsed.cadence) {
        const { lastPost: last, samples } = parsed;
        const total = samples.at(-1)?.total;
        // A state from before `told`: the last notice counts if it is from this shortage or the day before it, so an update repeats nothing.
        if (parsed.told === undefined) {
          parsed.told = parsed.episodePosted && last && total && last.at >= (parsed.episodeStart ?? last.at) - DAY
            ? { step: last.free === undefined ? 1 : shortageStep(last.free, total, this.deps.thresholds()), since: parsed.episodeStart ?? last.at } : null;
        }
        return parsed;
      }
      this.deps.log({ event: 'state-replaced', reason: 'unrecognized shape' });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') this.deps.log({ event: 'state-replaced', reason: e instanceof Error ? e.message : String(e) });
    }
    return emptyState();
  }

  private persist(): void {
    try {
      fs.mkdirSync(path.dirname(this.deps.stateFile), { recursive: true });
      const tmp = `${this.deps.stateFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state), { mode: 0o600 });
      fs.renameSync(tmp, this.deps.stateFile);
      this.stateWriteFailed = false;
    } catch (e) {
      // A full disk: keep the state in memory and carry on (spec §3.1).
      if (!this.stateWriteFailed) this.deps.log({ event: 'state-write-failed', detail: e instanceof Error ? e.message : String(e) });
      this.stateWriteFailed = true;
    }
  }

  // ── lifecycle ────────────────────────────────────────────────────────────

  start(intervalMs: number, firstDelayMs = 120_000): void {
    if (this.timer) return;
    const run = () => {
      void this.tick().catch((e) => {
        // @silent-fallback-ok — a failed tick is written to the steward audit (tick-failed) and the next interval retries.
        this.deps.log({ event: 'tick-failed', detail: e instanceof Error ? e.message : String(e) });
      });
    };
    this.firstTimer = setTimeout(run, firstDelayMs);
    this.firstTimer.unref?.();
    this.timer = setInterval(run, intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    if (this.firstTimer) clearTimeout(this.firstTimer);
    this.timer = null;
    this.firstTimer = null;
  }

  // ── the tick ─────────────────────────────────────────────────────────────

  async tick(): Promise<void> {
    if (this.ticking) return;
    this.ticking = true;
    try {
      const now = this.deps.now();
      const m = this.deps.statfs();
      if (!m) {
        if (!this.state.lastMeasureFailedAt) this.deps.degrade('DiskSteward.measure', 'Could not read free disk space on this machine; the disk watcher is skipping its checks until it can.');
        this.state.lastMeasureFailedAt = now;
        return;
      }
      this.state.lastMeasureFailedAt = null;
      this.lastReading = { plainFree: m.plainFree ?? m.free, source: m.source ?? 'plain' };
      this.addSample({ t: now, free: m.free, total: m.total });
      const th = thresholdsFor(m.total, this.deps.thresholds());
      const fc = forecast(this.state.samples, now, th.floor, m.free);
      this.lastForecast = fc;
      this.lastThresholds = th;
      const prevLevel = this.state.level.level;
      const step = stepLevel(this.state.level, m.free, th, fc.daysToFloor, this.deps.thresholds());
      this.state.level = { level: step.level, critical: step.critical, leaveStreak: step.leaveStreak };

      const episodeActive = step.level !== 'ok' || step.critical;
      if ((step.rose || step.criticalEntered) && this.state.episodeStart === null) {
        this.state.episodeStart = now;
        this.state.episodePosted = false;
        this.state.criticalFirstDone = false;
        this.state.cadence = { lastPostAt: this.state.cadence.lastPostAt, stage: 0, warnBackoff: 1 };
        this.state.breaker = 0;
        this.state.healedAt = null;
        this.state.okSince = null; // low again within a day: the same shortage goes on
        // The end was on its way and may have been read although no receipt came: what comes now is told anew.
        if (this.state.due?.kind === 'recovery') { this.state.due = null; this.state.told = null; }
      }
      if (step.ended) {
        if (this.state.due?.kind === 'alert') this.state.due = null; // an unsent warning is out of date once the disk is fine again
        this.state.okSince = now;
        this.state.episodeStart = null;
        this.state.episodePosted = false;
        this.state.criticalFirstDone = false;
        this.state.breaker = 0;
        this.state.cadence.warnBackoff = 1;
        this.state.healedAt = null;
      }

      // The end is told once the disk stayed fine for a day; ups and downs before that are one shortage (§3.5).
      if (!episodeActive && this.state.told && !this.state.due && now - (this.state.okSince ??= now) >= DAY) this.state.due = this.basePost(now, 'recovery');

      // Before a cycle starts: its own child reads these times.
      this.markCleanup(now, th.warnBelow > m.free);

      const nowStep = shortageStep(m.free, m.total, this.deps.thresholds());
      // A new upload refusal matters again after a full day above the upload limit.
      const told = this.state.told;
      if (told?.step === 3) {
        if (nowStep === 3) told.betterSince = null;
        else if (now - (told.betterSince ??= now) >= DAY) this.state.told = { ...told, step: 2, betterSince: null };
      }
      // The intermediate cleanup level carries no extra notice.
      const toldStep = this.state.told ? Math.max(2, this.state.told.step) : 0;
      const waiting = this.state.due;
      if (episodeActive && waiting) {
        if (nowStep === 3 && !waiting.critical && nowStep > toldStep) {
          this.state.due = this.basePost(now, 'alert'); // a notice still waiting to be sent never holds back a worse one
        } else if (waiting.kind === 'alert' && nowStep <= toldStep) {
          this.state.due = null; // the disk got better before it was sent: nothing new is left to tell
        } else {
          // Still to be told: with the figures of this moment, and its own retry time.
          const { postId, stage, createdAt, failures, nextAttemptAt } = waiting;
          this.state.due = { ...this.basePost(now, waiting.kind), postId, stage, createdAt, failures, nextAttemptAt };
        }
      }
      if (episodeActive && !this.cycleRunning && !this.state.due) {
        const firstCritical = step.criticalEntered && !this.state.criticalFirstDone;
        const urgentRise = (step.rose && step.level === 'escalate') || firstCritical;
        const rising = step.rose || firstCritical;
        // A real drop since the last post ends the backoff now, not after the long wait (§3.5).
        const lpf = this.state.cadence.lastPostFree;
        if (lpf != null && lpf - m.free >= REPEAT_RESET_FRACTION * m.total) this.state.cadence.warnBackoff = 1;
        const repeat = !rising && this.state.episodePosted && repeatDue(this.state.cadence, step.level, step.critical, now);
        // Healed without a post, but still in the episode once the cleanup interval has passed: try again.
        const unposted = !rising && !this.state.episodePosted && !!this.state.healedAt && now - this.state.healedAt >= this.deps.pruneMinIntervalMs();
        // Worse than what a person was told. Nothing told yet (a restart during the first cleaning) counts too;
        // after a healing or a notice dropped unsent the ordinary times hold until it is serious or full.
        const worse = nowStep > (toldStep || (this.state.episodePosted ? 2 : this.state.healedAt ? 1 : 0));
        if ((rising || repeat || unposted || worse) && gapAllows(this.state.cadence, now, urgentRise || (worse && nowStep === 3))) {
          if (firstCritical) this.state.criticalFirstDone = true;
          this.pendingCycle = this.cycle({ firstCritical, prevLevel }).catch((e) => this.deps.log({ event: 'cycle-failed', detail: e instanceof Error ? e.message : String(e) }));
        }
      }

      if (this.deps.isHolder()) await this.deliver(now);
    } finally {
      this.persist();
      this.ticking = false;
    }
  }

  /**
   * Keep the outside marks true (cleanupMark.ts): both off files, and the time of the cache cleanup. (The
   * cleaner of work copies renews its own time.) The time is renewed once a day when the cache cleanup
   * is on and either had no reason to run (disk above the warning line) or waits on purpose after a
   * run that ended well (the longest planned pause is seven days, levels.ts repeatInterval).
   */
  private markCleanup(now: number, belowWarn: boolean): void {
    const dir = path.dirname(this.deps.stateFile);
    const on = this.deps.pruneEnabled() && !this.deps.pruneDryRun();
    try {
      markCleanupOff(dir, 'caches', !on, now);
      markCleanupOff(dir, 'work-copies', this.deps.reaperArmed() !== true, now);
      if (!on) return;
      // The first look after a start counts too: a server that was off is no cleanup that failed.
      const pausing = !this.state.realRunUnproven
        && (this.lastMarkedAt === null || (this.state.lastPruneAt !== null && now - this.state.lastPruneAt <= 8 * DAY));
      if (belowWarn && !pausing) return;
      if (now - (this.lastMarkedAt ?? 0) < CLEANUP_RENEW_MS) return;
      markCleanupAlive(dir, 'caches', now);
      this.lastMarkedAt = now;
    } catch (e) {
      // @silent-fallback-ok — a full disk may refuse the mark; it is logged and the next tick tries again.
      this.deps.log({ event: 'cleanup-mark-failed', detail: e instanceof Error ? e.message : String(e) });
    }
  }

  private addSample(s: Sample): void {
    const cutoff = s.t - RETENTION_MS;
    this.state.samples = this.state.samples.filter((x) => x.t >= cutoff);
    this.state.samples.push(s);
    if (this.state.samples.length > MAX_SAMPLES) this.state.samples = this.state.samples.slice(-MAX_SAMPLES);
  }

  private change24h(now: number, free: number): number | null {
    const old = this.state.samples.find((x) => x.t >= now - DAY);
    if (!old || now - old.t < 6 * HOUR) return null;
    const recovered = this.state.samples.filter((x) => x.t > old.t).reduce((a, x) => a + (x.recovered ?? 0), 0);
    return (free - recovered) - old.free;
  }

  // ── heal, then decide ────────────────────────────────────────────────────

  /** Spec §3.4. Never throws to the caller. */
  async cycle(opts: { firstCritical: boolean; prevLevel: Level; manual?: { cachesOnly?: boolean; dryRun: boolean; requestedBy?: PruneRequest['requestedBy']; post: boolean } }): Promise<{ runId: string | null }> {
    if (this.cycleRunning) return { runId: null };
    this.cycleRunning = true;
    try {
      const now = this.deps.now();
      const th = this.lastThresholds;
      const free0 = this.state.samples.at(-1)?.free ?? null;
      const enabled = this.deps.pruneEnabled();
      const dueForPrune = this.state.lastPruneAt === null || now - this.state.lastPruneAt >= this.deps.pruneMinIntervalMs() || opts.firstCritical;
      const belowWarn = th !== null && free0 !== null && free0 < th.warnBelow;
      const wantsMeasure = !this.state.sizes || now - this.state.sizes.at > 6 * HOUR;
      // §3.7a: the whole home folder is slower to walk, so at most once a day.
      const wantsWholeDisk = !this.state.wholeDisk || now - this.state.wholeDisk.at > WHOLE_DISK_INTERVAL_MS;
      let dryRun: boolean;
      let trigger: 'auto' | 'manual';
      if (opts.manual) { dryRun = opts.manual.dryRun; trigger = 'manual'; }
      else { dryRun = !(enabled && !this.deps.pruneDryRun() && dueForPrune && belowWarn); trigger = 'auto'; }
      if (!opts.manual && dryRun && !wantsMeasure && !wantsWholeDisk && this.state.lastPrune && now - this.state.lastPrune.at < 6 * HOUR) {
        // A recent plan is fresh enough: post from it without another child run.
        this.queueAlert(now, opts.firstCritical);
        return { runId: null };
      }
      let started: ReturnType<DiskStewardDeps['runner']['start']> = null;
      try {
        started = this.deps.runner.start({
          trigger, dryRun, ...(opts.manual?.cachesOnly ? { cachesOnly: true } : {}),
          measure: wantsMeasure || !!opts.manual,
          storedOwnBytes: wantsWholeDisk && !wantsMeasure
            ? this.state.sizes?.folders.reduce((sum, folder) => sum + folder.bytes, 0) : undefined,
          wholeDisk: wantsWholeDisk, requestedBy: opts.manual?.requestedBy ?? null,
        });
      } catch (e) {
        // A full disk can refuse the run's own record: the notice still goes out below.
        this.deps.evidence?.('error', 'prune run could not start');
        this.deps.log({ event: 'prune-start-failed', detail: e instanceof Error ? e.message : String(e) });
      }
      if (!started) { this.deps.log({ event: 'prune-busy' }); if (!opts.manual) this.queueAlert(now, opts.firstCritical); return { runId: null }; }
      if (!dryRun) this.state.realRunUnproven = true;
      this.deps.evidence?.('fired', `${trigger}${dryRun ? ' dry-run' : ''}`);
      const backstop = new Promise<'timeout'>((r) => { const t = setTimeout(() => r('timeout'), 45 * 60_000); t.unref?.(); });
      const outcome = await Promise.race([started.done, backstop]);
      if (outcome === 'timeout') {
        // §3.4: the post goes out at the latency backstop even if the child still runs.
        if (!opts.manual || opts.manual.post || !opts.manual.dryRun) this.queueAlert(this.deps.now(), opts.firstCritical, opts.manual ? 'manual' : 'alert');
        void started.done.then((r) => { if (r) this.recordPrune(r); });
        return { runId: started.record.runId };
      }
      if (outcome) this.recordPrune(outcome);
      else { this.deps.evidence?.('error', 'prune run left no result'); this.deps.log({ event: 'prune-unrecorded', runId: started.record.runId }); }
      const m = this.deps.statfs();
      const after = m ? m.free : free0;
      if (opts.manual) {
        if (!opts.manual.dryRun || opts.manual.post) this.queueAlert(this.deps.now(), false, 'manual', after);
        return { runId: started.record.runId };
      }
      if (th && after !== null && healCleared(after, th, this.lastForecast?.daysToFloor ?? null)) {
        this.deps.log({ event: 'healed', freeAfter: after, runId: started.record.runId });
        this.state.healedAt = this.deps.now();
        return { runId: started.record.runId };
      }
      this.queueAlert(this.deps.now(), opts.firstCritical, 'alert', after);
      return { runId: started.record.runId };
    } finally {
      this.cycleRunning = false;
      this.persist();
    }
  }

  private recordPrune(r: PruneChildResult): void {
    const seen = this.state.recordedRuns ?? (this.state.lastPrune ? [this.state.lastPrune.runId] : []);
    if (seen.includes(r.runId)) {
      this.deps.log({ event: 'prune-already-recorded', runId: r.runId });
      return;
    }
    this.state.recordedRuns = [...seen, r.runId].slice(-RECORDED_RUNS_KEPT);
    const observed = r.statfsBefore !== null && r.statfsAfter !== null
      ? Math.max(0, Math.min(r.statfsAfter - r.statfsBefore, r.bytesFreed)) : null;
    const total = this.state.samples.at(-1)?.total ?? 0;
    this.state.lastPrune = {
      runId: r.runId, at: r.finishedAt || this.deps.now(), trigger: r.trigger, dryRun: r.dryRun,
      bytesFreed: r.bytesFreed, observedRecovered: observed, categories: r.categories,
    };
    if (!r.dryRun) {
      this.state.lastPruneAt = this.state.lastPrune.at;
      this.state.realRunUnproven = r.categories.some((c) => c.error);
      if (!this.state.realRunUnproven) this.lastMarkedAt = null; // ended well: the next tick renews the time
      if (observed && this.state.samples.length) {
        const last = this.state.samples[this.state.samples.length - 1];
        last.recovered = (last.recovered ?? 0) + observed;
      }
      // An empty plan gives no evidence about cleanup effectiveness. Keep the prior count,
      // just as for busy deferrals. A category error can occur before a size is known.
      const emptyPlan = r.categories.every(c => c.plannedBytes === 0 && c.plannedItems === 0
        && c.error === undefined && (c.skipped === undefined || emptyOutcomes.has(c.skipped)));
      if (r.trigger === 'auto' && !emptyPlan && !onlyBusyDeferred(r.categories)) {
        this.state.breaker = total > 0 && r.bytesFreed < 0.01 * total ? this.state.breaker + 1 : 0;
      }
    }
    if (r.sizes) this.state.sizes = r.sizes;
    if (r.worktrees) this.state.worktrees = r.worktrees;
    if (r.wholeDisk) this.state.wholeDisk = r.wholeDisk;
    if (r.categories.some((c) => c.error)) this.deps.evidence?.('error', 'a cleanup category failed');
  }

  /** `measured`: the free space read after this round's cleaning; otherwise the last sample. */
  private basePost(now: number, kind: DuePost['kind'], measured: number | null = null): DuePost {
    const last = this.state.samples.at(-1);
    const free = measured ?? last?.free ?? 0;
    const total = last?.total ?? 0;
    const lp = this.state.lastPrune;
    const cleared = lp && !lp.dryRun ? lp.categories.filter((c) => c.bytesFreed > 0).map((c) => ({ category: c.category, bytes: c.bytesFreed })) : [];
    const cacheReclaimableBytes = lp ? lp.categories.filter(c => c.category === 'npm-cache' || c.category === 'derived-data').reduce((a, c) => a + Math.max(0, c.plannedBytes - c.bytesFreed), 0) : 0;
    return {
      postId: crypto.randomBytes(8).toString('hex'),
      machineId: this.deps.machineId, machineName: this.deps.machineName(),
      kind, level: this.state.level.level, critical: kind !== 'recovery' && total > 0 && shortageStep(free, total, this.deps.thresholds()) === 3,
      lowSince: this.state.told?.since ?? this.state.episodeStart ?? now,
      episodeStart: this.state.episodeStart ?? now, stage: this.state.cadence.stage, createdAt: now,
      free, total, change24h: this.change24h(now, free), daysToFloor: this.lastForecast?.daysToFloor ?? null,
      cleared, cacheReclaimableBytes,
      ...(this.state.worktrees ? { worktrees: this.state.worktrees } : {}),
      reaperArmed: this.deps.reaperArmed(),
      ...(this.state.sizes ? { biggest: this.state.sizes.folders.slice(0, 3), sizesAt: this.state.sizes.at, sizesPartial: this.state.sizes.partial } : {}),
      ...(this.state.wholeDisk ? { wholeDisk: this.state.wholeDisk } : {}),
      pruneEnabled: this.deps.pruneEnabled() && !this.deps.pruneDryRun(),
      cleanupNotHelping: this.state.breaker >= 3,
      failures: 0, nextAttemptAt: now,
    };
  }

  private queueAlert(now: number, _firstCritical: boolean, kind: DuePost['kind'] = 'alert', measured: number | null = null): void {
    const post = this.basePost(now, kind, measured);
    if (kind === 'alert') {
      if (this.state.episodePosted) {
        this.state.cadence.warnBackoff = nextRepeatBackoff(this.state.cadence.warnBackoff, {
          lastPostFree: this.state.cadence.lastPostFree, free: post.free, total: post.total, reclaimable: post.cacheReclaimableBytes,
        });
      }
      if (this.state.told && (!post.critical || this.state.told.step === 3)) {
        // Already told (§3.5): the cleaning ran and the round is recorded, nobody is notified.
        // The cadence goes on as after a post, so the cleaning keeps its times.
        const before = this.state.cadence.lastPostFree;
        this.state.episodePosted = true;
        this.state.cadence.lastPostAt = now;
        if (before == null || post.free > before || before - post.free >= REPEAT_RESET_FRACTION * post.total) this.state.cadence.lastPostFree = post.free;
        this.deps.log({ event: 'repeat-recorded', level: post.level, free: post.free, total: post.total });
        this.state.due = null;
        return;
      }
    }
    this.state.due = post;
  }

  // ── delivery (holder) ────────────────────────────────────────────────────

  /** Apply a send outcome to this machine's own due post (in-process ack or the route). */
  applyAck(postId: string, outcome: SendOutcome): boolean {
    const due = this.state.due;
    if (!due || due.postId !== postId) return false;
    const now = this.deps.now();
    if (outcome === 'posted') {
      this.state.lastPost = { at: now, postId, level: due.level, critical: due.critical, free: due.free };
      if (due.kind === 'recovery') this.state.told = null;
      else this.state.cadence.lastPostAt = now;
      if (due.kind === 'alert') {
        this.state.told = { step: shortageStep(due.free, due.total, this.deps.thresholds()), since: this.state.told?.since ?? due.episodeStart };
        this.state.episodePosted = true; this.state.cadence.stage += 1; this.state.cadence.lastPostFree = due.free;
      }
      this.state.due = null;
      this.sendFailureReported = false;
    } else {
      // Only a person-reachable delivery resets the repeat clock or advances the doubling
      // backoff (no-data-loss-on-machine-death.md §6.2). A quiet hold retries on the send
      // backoff like a failure, but it is the owner's choice, not a broken send, so it is
      // logged rather than reported as a degradation.
      const quiet = outcome === 'not-delivered';
      if (quiet) this.deps.log({ event: 'post-not-delivered', postId, machineId: due.machineId });
      due.failures += 1;
      due.nextAttemptAt = now + sendRetryDelay(due.failures);
      // A critical retry gets the next stage, so the gate's pre-delivery episode
      // reservation cannot answer it with episode-dedup (§3.5).
      if (due.critical) due.stage += 1;
      if (!quiet && due.failures === 4 && !this.sendFailureReported) {
        this.deps.degrade('DiskSteward.post', `The disk-space notice for ${due.machineName} could not be sent after 4 tries; retrying hourly.`);
        this.sendFailureReported = true;
      }
      if (now - due.createdAt > DAY) {
        this.deps.log({ event: 'post-dropped', postId, machineId: due.machineId, reason: 'unsent after 24 h' });
        // Counts as attempted, so the next cadence post (with current numbers) replaces it.
        if (due.kind === 'alert') this.state.episodePosted = true;
        if (due.kind === 'recovery') this.state.told = null;
        else this.state.cadence.lastPostAt = now;
        this.state.due = null;
      }
    }
    this.persist();
    return true;
  }

  /* @self-action-controller: disk-steward */
  private async deliver(now: number): Promise<void> {
    const own = this.state.due;
    if (own && now >= own.nextAttemptAt) {
      const outcome = await this.safeSend(own);
      this.applyAck(own.postId, outcome);
    }
    let peers: PeerHandle[] = [];
    try { peers = await this.deps.peers(); } catch { peers = []; } // @silent-fallback-ok — no peers this tick; they keep their due posts
    for (const peer of peers) {
      if (peer.machineId === this.deps.machineId) continue;
      const st = await peer.status().catch((e) => ({ ok: false as const, error: String(e) }));
      if (!st.ok) continue; // unreachable: its due post waits on the peer
      const due = st.body.duePost;
      if (!due || due.machineId !== peer.machineId || now < due.nextAttemptAt) continue;
      const outcome = await this.safeSend(due);
      const acked = await peer.ack(due.postId, outcome).catch(() => false);
      // A peer on an older version knows only posted / failed: a quiet hold is, for its clock, a failure.
      if (!acked && outcome === 'not-delivered') await peer.ack(due.postId, 'failed').catch(() => false);
    }
  }

  private async safeSend(post: DuePost): Promise<SendOutcome> {
    try { return await this.deps.send(post); }
    catch (e) { this.deps.log({ event: 'send-failed', postId: post.postId, detail: e instanceof Error ? e.message : String(e) }); return 'failed'; } // @silent-fallback-ok — logged; 'failed' drives the retry backoff
  }

  // ── manual and status ────────────────────────────────────────────────────

  /** POST /disk-steward/prune on this machine. */
  manualPrune(req: { cachesOnly?: boolean; dryRun: boolean; post: boolean; requestedBy?: PruneRequest['requestedBy'] }): { started: boolean; running: RunRecord | null; promise?: Promise<{ runId: string | null }> } {
    const running = this.deps.runner.running();
    if (running || this.cycleRunning) return { started: false, running };
    const promise = this.cycle({ firstCritical: false, prevLevel: this.state.level.level, manual: { cachesOnly: req.cachesOnly, dryRun: req.dryRun, post: req.post, requestedBy: req.requestedBy } });
    return { started: true, running: null, promise };
  }

  /** Resolves when the cycle started by the last tick has finished (tests, shutdown). */
  async settle(): Promise<void> {
    while (this.pendingCycle) { const p = this.pendingCycle; await p; if (this.pendingCycle === p) this.pendingCycle = null; }
  }

  status(): DiskStewardStatus {
    const last = this.state.samples.at(-1) ?? null;
    return {
      machine: { id: this.deps.machineId, name: this.deps.machineName() },
      level: this.state.level.level,
      critical: this.state.level.critical,
      measured: !!last && !this.state.lastMeasureFailedAt,
      measuredAt: last?.t ?? null,
      freeBytes: last?.free ?? null,
      plainFreeBytes: last ? (this.lastReading?.plainFree ?? null) : null,
      freeSource: last ? (this.lastReading?.source ?? null) : null,
      totalBytes: last?.total ?? null,
      thresholds: this.lastThresholds,
      forecast: { daysToFloor: this.lastForecast?.daysToFloor ?? null, fit24h: this.lastForecast?.fit24h ?? null, fit7d: this.lastForecast?.fit7d ?? null },
      duePost: this.state.due,
      lastPost: this.state.lastPost,
      prune: { enabled: this.deps.pruneEnabled(), dryRun: this.deps.pruneDryRun(), lastRun: this.state.lastPrune, running: this.deps.runner.running(), breaker: this.state.breaker },
      sizes: this.state.sizes ?? null,
      wholeDisk: this.state.wholeDisk ?? null,
      worktrees: this.state.worktrees ?? null,
    };
  }

  /** Collect a run finished while the server was down (boot recovery). */
  adoptRecoveredResult(r: PruneChildResult | null | undefined): void {
    if (r) { this.recordPrune(r); this.persist(); }
  }
}
