/**
 * SingleMachineFailoverGapDetector — the leading machine asks all the time: is there a second machine that
 * may lead AND can answer? If not for fifteen minutes, one line to the owner names each machine and its reason.
 *
 * What it closes: other machines are online and none of them may lead, or the one that may cannot answer.
 * Asking only whether another machine is online stays silent then.
 *
 * SIGNAL-ONLY: it never changes who leads, never touches a session or a machine. One line per gap; it closes
 * itself when a machine is ready. A line the owner closed stays closed until the gap was really over once.
 * An agent with ONE machine hears it once and never again.
 *
 * Pure + injected: every read is a callback.
 */

import type { TakeoverReading, TakeoverReason } from '../core/takeoverReadiness.js';
import { featureEvidence } from './FeatureEvidenceLog.js';

/** nobody: every other machine is known not to be ready. cannot-tell: at least one could not be read. */
export type FailoverGapMode = 'one-machine' | 'nobody' | 'cannot-tell';

export interface FailoverGapAttention {
  title: string;
  body: string;
  priority: 'high';
  /** Stable id: one item for the gap, one for an agent with a single machine. */
  dedupKey: string;
  source: 'single-machine-failover-gap';
}

/** The stored line: never written, open, closed because the gap ended, or closed by a person. */
export type FailoverGapItemState = 'none' | 'open' | 'cleared' | 'dismissed';

export interface SingleMachineFailoverGapDetectorDeps {
  /** Dark gate. When false the detector is a strict no-op (never reads, never raises). */
  enabled: () => boolean;
  /** Compute and audit a would-raise, but send and close nothing. */
  dryRun: () => boolean;
  /** Only the leading machine asks; the others are what it asks about. */
  leads: () => boolean;
  selfName: () => string;
  /** False: this machine itself is known to have no AI account it can use. */
  selfAnswers: () => boolean;
  /** Every OTHER machine of this agent. */
  readOthers: () => TakeoverReading[];
  itemState: (id: string) => FailoverGapItemState;
  /** Stored, but not sent yet: the limit on notices held it. */
  unsent: (id: string) => boolean;
  raiseAttention: (item: FailoverGapAttention) => void;
  closeAttention: (id: string) => void;
  audit?: (event: string, detail: Record<string, unknown>) => void;
}

export interface FailoverGapTickResult {
  ran: boolean;
  /** The gap seen now, also before its fifteen minutes are over. */
  mode: FailoverGapMode | null;
  raised: boolean;
}

/** The two lines, by their whole id: attentionHubPolicy lets exactly these reach an owner who did not choose quiet. */
export const NO_SECOND_MACHINE_ID = 'takeover:no-second-machine';
export const ONE_MACHINE_ONLY_ID = 'takeover:one-machine-only';
/** The id until the guard asked about readiness; a line still open under it is closed. */
const EARLIER_ID = 'single-machine-failover-gap';
/** A restart, an update or a short break of the network is over by then. */
export const FAILOVER_GAP_SETTLE_MS = 15 * 60_000;

// ── Config resolution (dev-gated dark; dry-run first) ───────────────────────

/** The resolved, typed config the detector runs with. */
export interface SingleMachineFailoverGapResolvedConfig {
  /** Dev-agent gate: live on a development agent, dark on the fleet (unless set). */
  enabled: boolean;
  /** Dry-run first even on a dev agent: compute + audit, but do NOT raise. */
  dryRun: boolean;
}

/** The raw config block shape (all optional — everything defaults). */
export interface SingleMachineFailoverGapConfigBlock {
  enabled?: boolean;
  dryRun?: boolean;
}

/**
 * Resolve `monitoring.singleMachineFailoverGap` against the dev-agent gate.
 * `resolveEnabled` is the injected `resolveDevAgentGate(explicit, config)` result
 * (kept as a param so this module stays free of a hard import — the server wiring
 * passes the real gate). `dryRun` defaults TRUE (the graduated-rollout first rung).
 */
export function resolveSingleMachineFailoverGapConfig(
  block: SingleMachineFailoverGapConfigBlock | undefined,
  resolveEnabled: (explicit: boolean | undefined) => boolean,
): SingleMachineFailoverGapResolvedConfig {
  const b = block ?? {};
  return {
    enabled: resolveEnabled(typeof b.enabled === 'boolean' ? b.enabled : undefined),
    dryRun: typeof b.dryRun === 'boolean' ? b.dryRun : true,
  };
}

/** The guard-posture grade for `GET /guards`: dark ▸ dry-run ▸ live. */
export function guardStatusFor(cfg: SingleMachineFailoverGapResolvedConfig): 'dark' | 'dry-run' | 'live' {
  return cfg.enabled ? (cfg.dryRun ? 'dry-run' : 'live') : 'dark';
}

/** `GET /pool/failover-gap`. */
export interface SingleMachineFailoverGapStatus {
  enabled: boolean;
  dryRun: boolean;
  lastTickAt: string | null;
  /** False on a machine that does not lead: it reads nobody. */
  leads: boolean;
  /** Each other machine as read on the last tick, with the reason. */
  machines: TakeoverReading[];
  openGapMode: FailoverGapMode | null;
  gapSince: string | null;
  counters: { ticks: number; raises: number; wouldRaise: number; errors: number };
}

/** One ready machine is enough, whatever the others say. */
export function gapOf(others: readonly TakeoverReading[]): FailoverGapMode | null {
  if (others.length === 0) return 'one-machine';
  if (others.some((o) => o.ready === 'yes')) return null;
  return others.some((o) => o.ready === 'unknown') ? 'cannot-tell' : 'nobody';
}

export class SingleMachineFailoverGapDetector {
  private readonly counters = { ticks: 0, raises: 0, wouldRaise: 0, errors: 0 };
  private lastTickAtMs = 0;
  private leading = false;
  private machines: TakeoverReading[] = [];
  private gap: FailoverGapMode | null = null;
  private gapSinceMs: number | null = null;
  private followsSinceMs: number | null = null;
  private wouldHaveRaised = false;
  private raisedAtMs: number | null = null;
  /** Rides a 30s tick, so evidence is written only when the outcome changes. */
  private lastEvidenceKey: string | null = null;

  constructor(
    private readonly deps: SingleMachineFailoverGapDetectorDeps,
    private readonly now: () => number = Date.now,
  ) {}

  /** One evaluation on a shared timer. An internal error is counted and sends nothing. */
  tick(): FailoverGapTickResult {
    if (!this.deps.enabled()) return { ran: false, mode: null, raised: false };
    this.counters.ticks += 1;
    const nowMs = this.now();
    this.lastTickAtMs = nowMs;
    try {
      this.leading = this.deps.leads();
      if (!this.leading) return this.follow(nowMs);
      this.followsSinceMs = null;
      this.close((s) => s === 'open', EARLIER_ID);
      this.machines = this.deps.readOthers();
      const gap = gapOf(this.machines);
      this.gap = gap;
      if (gap === null) {
        this.over();
        this.evidence('held', 'second-machine-ready', null);
        return { ran: true, mode: null, raised: false };
      }
      this.gapSinceMs ??= nowMs;
      if (nowMs - this.gapSinceMs < FAILOVER_GAP_SETTLE_MS) return { ran: true, mode: gap, raised: false };
      const raised = this.say(gap);
      return { ran: true, mode: gap, raised };
    } catch (err) { // @silent-fallback-ok: counted, recorded as an error and shown in the status; the next look tries again
      this.counters.errors += 1;
      this.lastEvidenceKey = 'tick-error';
      featureEvidence.recordAtMostEvery('monitoring.singleMachineFailoverGap', 'tick-error', 3_600_000, {
        kind: 'error',
        reason: 'check-failed',
        context: { errorName: err instanceof Error ? err.name : 'unknown', errors: this.counters.errors },
      });
      this.audit('tick-error', { error: err instanceof Error ? err.message : String(err) });
      return { ran: true, mode: null, raised: false };
    }
  }

  /** Another machine leads and asks for itself; a line this one left open would never end. */
  private follow(nowMs: number): FailoverGapTickResult {
    this.machines = [];
    this.gap = null;
    this.gapSinceMs = null;
    this.followsSinceMs ??= nowMs;
    if (nowMs - this.followsSinceMs >= FAILOVER_GAP_SETTLE_MS) this.close((s) => s === 'open');
    return { ran: true, mode: null, raised: false };
  }

  /** A machine is ready. Also a line the owner closed becomes `cleared`, so the next gap may speak again. */
  private over(): void {
    this.gapSinceMs = null;
    this.wouldHaveRaised = false;
    this.close((s) => s === 'open' || s === 'dismissed');
    this.close((s) => s === 'open', ONE_MACHINE_ONLY_ID); // it has a second machine now
  }

  private close(when: (s: FailoverGapItemState) => boolean, id = NO_SECOND_MACHINE_ID): void {
    if (this.deps.dryRun() || !when(this.deps.itemState(id))) return;
    this.deps.closeAttention(id);
    this.audit('closed', { id });
  }

  private say(gap: FailoverGapMode): boolean {
    const item = buildAttention(gap, this.deps.selfName(), this.machines, this.deps.selfAnswers());
    if (this.deps.dryRun()) {
      if (!this.wouldHaveRaised) { this.counters.wouldRaise += 1; this.audit('would-raise', { mode: gap }); }
      this.wouldHaveRaised = true;
      this.evidence('fired', 'would-raise', gap);
      return false;
    }
    const state = this.deps.itemState(item.dedupKey);
    const nowMs = this.now();
    // A line the limit on notices held is tried again. What was sent is stored with the item, so a restart repeats nothing.
    const again = state === 'open' && (this.raisedAtMs === null || nowMs - this.raisedAtMs >= FAILOVER_GAP_SETTLE_MS) && this.deps.unsent(item.dedupKey);
    if (state !== 'none' && !(state === 'cleared' && gap !== 'one-machine') && !again) return false;
    this.raisedAtMs = nowMs;
    this.deps.raiseAttention(item);
    this.counters.raises += 1;
    this.audit('raised', { mode: gap });
    this.evidence('fired', 'raised', gap);
    return true;
  }

  status(): SingleMachineFailoverGapStatus {
    return {
      enabled: this.deps.enabled(),
      dryRun: this.deps.dryRun(),
      lastTickAt: this.lastTickAtMs ? new Date(this.lastTickAtMs).toISOString() : null,
      leads: this.leading,
      machines: this.machines,
      openGapMode: this.gap,
      gapSince: this.gapSinceMs === null ? null : new Date(this.gapSinceMs).toISOString(),
      counters: { ...this.counters },
    };
  }

  private evidence(kind: 'fired' | 'held', reason: string, mode: FailoverGapMode | null): void {
    const key = `${reason}:${mode}`;
    if (key === this.lastEvidenceKey) return;
    this.lastEvidenceKey = key;
    featureEvidence.record('monitoring.singleMachineFailoverGap', {
      kind, reason, context: { mode, others: this.machines.length, dryRun: this.deps.dryRun() },
    });
  }

  private audit(event: string, detail: Record<string, unknown>): void {
    try { this.deps.audit?.(event, detail); } catch { /* best-effort: never breaks the tick */ }
  }
}

const REASON_WORDS: Record<TakeoverReason, string> = {
  offline: 'does not answer. If it is switched off, please switch it on.',
  'may-not-lead': 'is set never to take over. If it should, tell me in our chat and I change it.',
  telegram: 'has no key for Telegram, so it could not write to you.',
  owner: 'has no record of who you are, so it could not answer you.',
  model: 'cannot use an AI account right now.',
  'no-report': 'runs an older version that does not say whether it could take over.',
  'old-report': 'has not said for a while whether it could take over.',
};
const UNSURE_WORDS = 'could not check everything it needs to take over.';

/** The line to the owner: which machine, why, and what they have to do, which is mostly nothing. */
export function buildAttention(gap: FailoverGapMode, selfName: string, others: readonly TakeoverReading[], selfAnswers: boolean): FailoverGapAttention {
  const base = { priority: 'high' as const, source: 'single-machine-failover-gap' as const };
  if (gap === 'one-machine') {
    return {
      ...base,
      dedupKey: ONE_MACHINE_ONLY_ID,
      title: 'I run on one computer only',
      body: `If ${selfName} stops, I cannot answer you until it is back. If you want a second computer to take over, tell me in our chat and I set it up with you. If one is enough, there is nothing to do. I say this only once.`,
    };
  }
  const now = selfAnswers
    ? `${selfName} answers you as usual. If it stops, ${gap === 'nobody' ? 'no other computer could answer you' : 'I am not sure that another computer could answer you'}.`
    : `${selfName} cannot use an AI account right now, and ${gap === 'nobody' ? 'no other computer can answer you' : 'I am not sure that another computer can answer you'}.`;
  const lines = others.map((o) => {
    const words = o.ready === 'unknown' && !o.reasons.some((r) => r === 'no-report' || r === 'old-report')
      ? UNSURE_WORDS : o.reasons.map((r) => REASON_WORDS[r]).join(' It ');
    return `${o.name} ${words}`;
  });
  return {
    ...base,
    dedupKey: NO_SECOND_MACHINE_ID,
    title: gap === 'nobody' ? 'No other computer could take over right now' : 'I cannot tell whether another computer could take over',
    body: `${now}\n${lines.join('\n')}\nThis note closes by itself as soon as one is ready.`,
  };
}
