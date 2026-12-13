/**
 * resumeQueueLateInit — the part of the revival-queue block that a queue
 * initialized AFTER boot builds once (spec reaper-open-work-revival-cmt2813,
 * D3 "Late block").
 *
 * Each step has its own done flag and a single-flight guard, so a step that
 * failed is retried (on its own backoff: one tick, doubling, capped at 15
 * minutes) without re-running the steps that already succeeded. A step marked
 * `blocksDrain` holds the drainer (`pending()`) until it is done; the others
 * (the liveness reconciler, the enforced-termination watchdog and their guard
 * registrations) are built beside a draining queue.
 *
 * `close()` is the shutdown mark: no step starts after it, and a step whose
 * async import resolves after it is not started (its `onClosedAfterBuild`
 * stops whatever it built). One `internalOnly` degradation per step per
 * failure episode, with a running count.
 */

export interface LateInitStep {
  name: string;
  /** Holds draining until done (e.g. the shared closures the drainer reads). */
  blocksDrain: boolean;
  /** Build the step. Throw or reject to fail; resolve to succeed. */
  run: () => void | Promise<void>;
  /** Called when the step finished building only after `close()`: stop what it built. */
  onClosedAfterBuild?: () => void;
}

export interface LateInitDeps {
  now?: () => number;
  /** Base backoff: one drainer tick (default 60 s). */
  baseMs?: number;
  reportDegradation?: (event: { feature: string; reason: string; count: number }) => void;
  audit?: (event: Record<string, unknown>) => void;
}

const CAP_MS = 15 * 60_000;

interface StepState {
  step: LateInitStep;
  done: boolean;
  inFlight: boolean;
  failures: number;
  nextAt: number;
  degradedCount: number;
}

export class ResumeQueueLateInit {
  private readonly steps: StepState[];
  private readonly now: () => number;
  private readonly baseMs: number;
  private closed = false;

  constructor(steps: LateInitStep[], private readonly deps: LateInitDeps = {}) {
    this.steps = steps.map((step) => ({ step, done: false, inFlight: false, failures: 0, nextAt: 0, degradedCount: 0 }));
    this.now = deps.now ?? (() => Date.now());
    this.baseMs = deps.baseMs ?? 60_000;
  }

  /** Start every due, not-done, not-in-flight step in order. Never awaits. */
  run(): void {
    void this.runAll();
  }

  /**
   * Run every due step, in order, awaiting each (boot uses this so the queue
   * block is complete before the server listens). A `blocksDrain` step that
   * fails stops the pass: later steps may read what it builds.
   */
  async runAll(): Promise<void> {
    if (this.closed) return;
    for (const st of this.steps) {
      if (this.closed) return;
      if (st.done) continue;
      if (st.inFlight) {
        if (st.step.blocksDrain) return;
        continue;
      }
      if (this.now() < st.nextAt) {
        if (st.step.blocksDrain) return;
        continue;
      }
      const ok = await this.runStep(st);
      if (!ok && st.step.blocksDrain) return;
    }
  }

  private async runStep(st: StepState): Promise<boolean> {
    st.inFlight = true;
    try {
      await st.step.run();
      if (this.closed) {
        try { st.step.onClosedAfterBuild?.(); } catch { /* @silent-fallback-ok — shutting down */ }
        return false;
      }
      st.done = true;
      if (st.failures > 0) this.deps.audit?.({ event: 'late-init-step-recovered', step: st.step.name, failures: st.failures });
      st.failures = 0;
      st.degradedCount = 0;
      return true;
    } catch (err) {
      st.failures += 1;
      st.nextAt = this.now() + Math.min(CAP_MS, this.baseMs * 2 ** Math.min(st.failures - 1, 20));
      st.degradedCount += 1;
      const reason = err instanceof Error ? err.message : String(err);
      this.deps.audit?.({ event: 'late-init-step-failed', step: st.step.name, failures: st.failures, error: reason.slice(0, 255) });
      if (st.degradedCount === 1) {
        try {
          this.deps.reportDegradation?.({ feature: `resume-queue.late-init.${st.step.name}`, reason, count: st.degradedCount });
        } catch { /* @silent-fallback-ok — reporting never endangers the queue */ }
      }
      return false;
    } finally {
      st.inFlight = false;
    }
  }

  /** Steps that still hold draining. */
  pending(): string[] {
    return this.steps.filter((s) => s.step.blocksDrain && !s.done).map((s) => s.step.name);
  }

  /** Every step not yet built (for status surfaces). */
  notBuilt(): string[] {
    return this.steps.filter((s) => !s.done).map((s) => s.step.name);
  }

  isDone(name: string): boolean {
    return this.steps.some((s) => s.step.name === name && s.done);
  }

  /** Shutdown mark: nothing starts after this. */
  close(): void {
    this.closed = true;
  }

  isClosed(): boolean {
    return this.closed;
  }
}
