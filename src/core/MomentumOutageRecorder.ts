/**
 * The Momentum judge outage recorder (docs/specs/project-momentum-registry-additions.md §5.3).
 *
 * Only this recorder may open an outage, and only an open outage lets a project judge itself.
 * - Opens after `consecutiveFailures` (default 3) judge calls in a row end in a transport error or timeout.
 * - Admission refusals (spend cap, lane reserve, component budget) and unparseable answers never count,
 *   and never reset the streak either: they say nothing about whether the judge is reachable.
 * - Closes on the first answered call.
 * - While open, a probe is due every `probeMs` (default 5 minutes). If a probe is refused admission,
 *   the outage is frozen: no new self-judged dones until a probe actually runs.
 * - After `selfJudgeMaxMs` (default 4 hours) open, self-judged dones stop and self-judged keeps can't be renewed.
 *
 * Pure state machine. The caller persists `snapshot()` as a `momentum-state` record so the outage is
 * server-recorded and survives a lease move, and restores it with `fromSnapshot`.
 */
import { LlmQueueAdmissionError } from '../monitoring/LlmQueue.js';

export type JudgeCallOutcome = 'answered' | 'transport-error' | 'timeout' | 'admission-refused' | 'unparseable';

export interface OutageConfig { consecutiveFailures: number; probeMs: number; selfJudgeMaxMs: number }
export const DEFAULT_OUTAGE: OutageConfig = { consecutiveFailures: 3, probeMs: 5 * 60_000, selfJudgeMaxMs: 4 * 3_600_000 };

export interface OutageSnapshot {
  streak: number;
  openSince: number | null;
  lastProbeAt: number | null;
  frozen: boolean;
  /** Increments each time an outage opens; self-judged verdicts are stamped with it. */
  outageId: number;
}

export type OutageEvent = { kind: 'opened'; outageId: number; at: number } | { kind: 'closed'; outageId: number; at: number; openedMs: number } | null;

export class MomentumOutageRecorder {
  private s: OutageSnapshot;
  constructor(private readonly cfg: OutageConfig = DEFAULT_OUTAGE, snap?: OutageSnapshot) {
    this.s = snap ? { ...snap } : { streak: 0, openSince: null, lastProbeAt: null, frozen: false, outageId: 0 };
  }

  snapshot(): OutageSnapshot { return { ...this.s }; }

  isOpen(): boolean { return this.s.openSince !== null; }

  /** Record the outcome of one judge call (or probe). Returns an event when the outage opens or closes. */
  record(outcome: JudgeCallOutcome, now: number, isProbe = false): OutageEvent {
    if (isProbe && this.isOpen()) this.s.lastProbeAt = now;
    if (outcome === 'answered') {
      const wasOpen = this.s.openSince;
      this.s.streak = 0;
      this.s.frozen = false;
      if (wasOpen !== null) {
        this.s.openSince = null;
        this.s.lastProbeAt = null;
        return { kind: 'closed', outageId: this.s.outageId, at: now, openedMs: now - wasOpen };
      }
      return null;
    }
    if (outcome === 'admission-refused') {
      if (isProbe && this.isOpen()) this.s.frozen = true;
      return null;
    }
    if (outcome === 'unparseable') return null; // the judge answered; the answer was bad. Not an outage, not a recovery.
    // transport-error | timeout
    if (isProbe && this.isOpen()) this.s.frozen = false; // a probe ran and failed: the outage is live, not frozen
    this.s.streak += 1;
    if (this.s.openSince === null && this.s.streak >= this.cfg.consecutiveFailures) {
      this.s.openSince = now;
      this.s.lastProbeAt = now;
      this.s.outageId += 1;
      return { kind: 'opened', outageId: this.s.outageId, at: now };
    }
    return null;
  }

  probeDue(now: number): boolean {
    return this.isOpen() && (this.s.lastProbeAt === null || now - this.s.lastProbeAt >= this.cfg.probeMs);
  }

  /** What a project may self-judge right now. */
  selfJudge(now: number): { allowed: boolean; dones: boolean; renewKeeps: boolean; outageId: number | null; why: string } {
    if (!this.isOpen()) return { allowed: false, dones: false, renewKeeps: false, outageId: null, why: 'no-open-outage' };
    const age = now - (this.s.openSince as number);
    if (age >= this.cfg.selfJudgeMaxMs) return { allowed: true, dones: false, renewKeeps: false, outageId: this.s.outageId, why: 'outage-over-limit' };
    if (this.s.frozen) return { allowed: true, dones: false, renewKeeps: true, outageId: this.s.outageId, why: 'outage-frozen' };
    return { allowed: true, dones: true, renewKeeps: true, outageId: this.s.outageId, why: 'outage-open' };
  }
}

/** Map an error thrown by a judge call to an outcome. Admission errors are named by LlmQueue. */
export function classifyJudgeError(e: unknown): JudgeCallOutcome {
  if (e instanceof LlmQueueAdmissionError) return 'admission-refused';
  const name = (e as { name?: string })?.name ?? '';
  const msg = String((e as { message?: string })?.message ?? e ?? '').toLowerCase();
  if (name === 'AbortError' || /timeout|timed out|aborted/.test(msg)) return 'timeout';
  return 'transport-error';
}
