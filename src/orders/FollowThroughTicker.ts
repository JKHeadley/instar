/**
 * FollowThroughTicker — the server timer for the order pass
 * (docs/specs/orders-come-back.md, "One pass, unified").
 *
 * Single-flight: the timer and `POST /follow-through/pass` share one in-flight
 * pass, so two callers never send concurrently. A pass still running after the
 * stall bound is reported, never overlapped. Gated only by
 * `followThrough.enabled`; independent of the check-in reminder.
 */
import type { FollowThroughPass, FollowThroughReport } from './FollowThroughPass.js';

export const FOLLOW_THROUGH_DEFAULT_INTERVAL_MS = 5 * 60_000;
export const FOLLOW_THROUGH_STALL_MS = 10 * 60_000;
const FAILURE_STREAK = 3;

export function resolveFollowThroughIntervalMs(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return FOLLOW_THROUGH_DEFAULT_INTERVAL_MS;
  return Math.max(raw, 1_000);
}

export interface FollowThroughTickerDeps {
  pass: FollowThroughPass;
  /** Why a tick must not run right now (feature off), or null. Re-read every tick. */
  skipReason: () => string | null;
  intervalMs: number;
  now?: () => number;
  onFailureStreak?: (streak: number, error: string) => void;
}

export interface FollowThroughStatus {
  armed: boolean;
  intervalMs: number;
  ticks: number;
  lastTickAt: string | null;
  lastSkip: string | null;
  lastReport: FollowThroughReport | null;
  consecutiveFailures: number;
  lastError: string | null;
}

export class FollowThroughTicker {
  private inFlight: Promise<FollowThroughReport> | null = null;
  private inFlightSince = 0;
  private armed = false;
  private ticks = 0;
  private lastTickAt: number | null = null;
  private lastSkip: string | null = null;
  private lastReport: FollowThroughReport | null = null;
  private consecutiveFailures = 0;
  private lastError: string | null = null;
  private pending = false;
  private soonTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(private readonly d: FollowThroughTickerDeps) {}

  setArmed(v: boolean): void { this.armed = v; }

  pickupNotes(): Map<string, string> { return this.d.pass.pickupNoteMap(); }

  /** One pass, or the one already running. */
  pass(): Promise<FollowThroughReport> {
    if (this.inFlight) return this.inFlight;
    if (this.closed) return Promise.reject(new Error('the order pass is closed'));
    const run = this.d.pass.run().then((r) => {
      this.lastReport = r;
      this.consecutiveFailures = 0;
      this.lastError = null;
      return r;
    }).finally(() => { if (this.inFlight === run) this.inFlight = null; });
    this.inFlight = run;
    this.inFlightSince = this.nowMs();
    return run;
  }

  /** Ask for a pass soon (after an order is recorded), coalescing bursts. Never throws. */
  requestSoon(): void {
    if (this.pending || this.closed) return;
    this.pending = true;
    this.soonTimer = setTimeout(() => { this.pending = false; this.soonTimer = null; void this.tick(); }, 250);
    this.soonTimer.unref?.();
  }

  /** Stop: no further requested passes; resolves once a pass in flight has finished. */
  async close(): Promise<void> {
    this.closed = true;
    this.armed = false;
    if (this.soonTimer) { clearTimeout(this.soonTimer); this.soonTimer = null; this.pending = false; }
    // Wait for a running pass, at most 5 s: shutdown must not hang on a slow peer read.
    if (this.inFlight) {
      let t: ReturnType<typeof setTimeout> | null = null;
      try { await Promise.race([this.inFlight, new Promise<void>((r) => { t = setTimeout(r, 5_000); t.unref?.(); })]); } catch { /* @silent-fallback-ok — closing */ }
      if (t) clearTimeout(t);
    }
  }

  stalled(): boolean {
    return !!this.inFlight && this.nowMs() - this.inFlightSince >= FOLLOW_THROUGH_STALL_MS;
  }

  async tick(): Promise<FollowThroughReport | null> {
    this.ticks++;
    this.lastTickAt = this.nowMs();
    this.lastSkip = this.closed ? 'closed' : this.d.skipReason();
    if (this.lastSkip) return null;
    if (this.stalled()) { this.fail('pass-stalled'); return null; }
    try { return await this.pass(); } catch (err) { this.fail(String(err)); return null; }
  }

  status(): FollowThroughStatus {
    return {
      armed: this.armed, intervalMs: this.d.intervalMs, ticks: this.ticks,
      lastTickAt: this.lastTickAt === null ? null : new Date(this.lastTickAt).toISOString(),
      lastSkip: this.lastSkip, lastReport: this.lastReport,
      consecutiveFailures: this.consecutiveFailures, lastError: this.lastError,
    };
  }

  private fail(error: string): void {
    this.lastError = error;
    this.consecutiveFailures++;
    if (this.consecutiveFailures === FAILURE_STREAK) this.d.onFailureStreak?.(this.consecutiveFailures, error);
  }

  private nowMs(): number { return (this.d.now ?? Date.now)(); }
}
