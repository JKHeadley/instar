/**
 * SpeakerElection — the WS3 "one voice" gate (MULTI-MACHINE-SEAMLESSNESS-SPEC).
 *
 * Decides whether THIS machine speaks for a topic's sentinel-class emissions
 * (PresenceProxy standby notices, PromiseBeacon heartbeats). The invariant is
 * exactly-one-speaks in BOTH directions:
 *
 *   ≤1 — only the topic's owner machine speaks; a non-owner stays silent
 *        (kills the F18/F23 double-voice family).
 *   ≥1 — "unknown owner" NEVER maps to pool-wide silence: the gate fails
 *        toward speech-with-dedup via the lease-holder, then a deterministic
 *        lowest-machineId tiebreak (kills the silent-agent dual the round-1
 *        adversarial review proved was worse than double-voice).
 *
 * Lease-stability dwell: while the lease epoch is advancing/contested, the
 * verdict is DEFER (the caller re-arms) rather than a speak decision on a
 * transient lease read — and a chosen speaker identity is HELD for a dwell
 * window so a mid-flap flip cannot hand the microphone back and forth.
 * Deferral is bounded: once instability persists past the dwell window, the
 * deterministic tiebreak speaks (fail toward speech, never unbounded silence).
 *
 * Signal-vs-authority: this gate constrains only WHO SPEAKS a duplicate-prone
 * notice — never recovery actions, never message content, never user-initiated
 * flows. It is deterministic over replicated state, fails open to "speak"
 * whenever it cannot decide, and is dark behind multiMachine.seamlessness
 * (ws3OneVoice). Flag off, no machine id, or single-machine pool → verdict is
 * always "speak" with zero behavior delta (spec invariant 6).
 */

import { featureEvidence } from './FeatureEvidenceLog.js';

export interface SpeakerElectionDeps {
  /** Dark flag: multiMachine.seamlessness.ws3OneVoice (read live per decision). */
  enabled: () => boolean;
  /** This machine's pool id; absent → legacy behavior (always speak). */
  currentMachineId?: string;
  /** Online pool machine ids INCLUDING self. Length < 2 → single-machine no-op. */
  poolMachineIds: () => string[];
  /**
   * The topic's current owner from local replicated placement (never a mesh
   * call — hot path). null = unknown/unowned.
   */
  resolveTopicOwner: (topicId: number) => string | null;
  /** The current lease-holder's machine id (null = no/unknown holder). */
  leaseHolderId: () => string | null;
  /** Is the lease epoch stable (not mid-flap/contested)? */
  leaseStable: () => boolean;
  /** Dwell window ms for both defer-bounding and speaker-identity hold. */
  dwellMs?: number;
  /** Observability hook (P7): a topic's verdict is reported when it differs from the last one
   *  reported. A 'dwell-hold' repeats a verdict already reported, so it is never reported itself. */
  onVerdict?: (topicId: number, verdict: SpeakerVerdict) => void;
  /**
   * Owner-liveness ENFORCE flag (speaker-election-owner-liveness Layer 1/2).
   * Absent/false = OBSERVE-ONLY (default): a DARK placement/stamp owner still
   * wins (today's verdict), the would-fall-through is only recorded via
   * onOwnerLivenessObservation. True = ENFORCE: a SUSTAINED-dark owner
   * (see sustainedDarkChecks) falls THROUGH to rules 3+4.
   */
  ownerLivenessEnforce?: () => boolean;
  /** Records a dark-owner observation (observe-only measurement surface). */
  onOwnerLivenessObservation?: (obs: {
    topicId: number; owner: string; self: string; rule: 1 | 2; onlinePool: string[];
  }) => void;
  /**
   * Sustained-dark bar (ACT-1196): under ENFORCE a dark owner loses the voice
   * only after this many consecutive dark checks spanning at least the dwell
   * window. One local pool miss never hands the voice over, so two machines do
   * not both answer a person. Default 3.
   */
  sustainedDarkChecks?: number;
  now?: () => number;
}

export interface SpeakerVerdict {
  speak: boolean;
  /** When true the caller should re-arm and re-ask after a short backoff —
   *  the election could not safely decide yet (lease mid-flap). */
  defer: boolean;
  reason:
    | 'legacy-disabled'
    | 'legacy-no-machine-id'
    | 'single-machine'
    | 'owner-self'
    | 'owner-other'
    | 'owner-stamp-self'
    | 'owner-stamp-other'
    | 'lease-holder-fallback'
    | 'tiebreak-lowest-id'
    | 'tiebreak-lost'
    | 'lease-unstable-defer'
    | 'dwell-hold';
}

const DEFAULT_DWELL_MS = 60_000;
const DEFAULT_SUSTAINED_DARK_CHECKS = 3;

interface DwellEntry {
  verdict: SpeakerVerdict;
  at: number;
}

export class SpeakerElection {
  private readonly deps: SpeakerElectionDeps;
  /** Per-topic held verdicts (speaker-identity dwell). */
  private readonly held = new Map<number, DwellEntry>();
  /** Per-topic first-seen instability timestamps (defer bounding). */
  private readonly unstableSince = new Map<number, number>();
  /** Per topic+owner consecutive dark checks (sustained-dark, ACT-1196). */
  private readonly darkStreak = new Map<string, { first: number; misses: number }>();
  /** Per topic the reason last reported to onVerdict. */
  private readonly reported = new Map<number, SpeakerVerdict['reason']>();

  constructor(deps: SpeakerElectionDeps) {
    this.deps = deps;
  }

  /**
   * Decide whether this machine speaks for `topicId`.
   * `stampedOwner` is the durable fallback (e.g. a commitment's ownerMachineId)
   * used when live placement has no owner for the topic.
   */
  decide(topicId: number, stampedOwner?: string | null): SpeakerVerdict {
    const v = this.decideInner(topicId, stampedOwner ?? null);
    if (v.reason !== 'dwell-hold' && this.reported.get(topicId) !== v.reason) {
      if (this.reported.size > 512) this.reported.clear(); // bounded; a reset only repeats a line
      // Remembered only once it was reported: a failed report is tried again at the next decision.
      try { this.deps.onVerdict?.(topicId, v); this.reported.set(topicId, v.reason); } catch { /* observability never gates */ }
    }
    if (!v.speak && !v.defer && v.reason !== 'dwell-hold') {
      // decide() runs per emission: one row per topic and reason per hour.
      featureEvidence.recordAtMostEvery('multiMachine.seamlessness.ws3OneVoice', `withheld|${topicId}|${v.reason}`, 60 * 60_000, { kind: 'fired', reason: `send withheld: ${v.reason}`, context: { topicId, verdict: v.reason, poolSize: this.deps.poolMachineIds().length } });
    }
    return v;
  }

  private decideInner(topicId: number, stampedOwner: string | null): SpeakerVerdict {
    const now = this.deps.now?.() ?? Date.now();
    const dwellMs = this.deps.dwellMs ?? DEFAULT_DWELL_MS;

    // Legacy / no-op guards FIRST — none of the election machinery is entered.
    if (!this.deps.enabled()) return { speak: true, defer: false, reason: 'legacy-disabled' };
    const self = this.deps.currentMachineId;
    if (!self) return { speak: true, defer: false, reason: 'legacy-no-machine-id' };
    const pool = this.deps.poolMachineIds();
    if (pool.length < 2) return { speak: true, defer: false, reason: 'single-machine' };

    // Speaker-identity dwell: a recent decisive verdict is HELD so a lease flap
    // between two emissions cannot alternate the voice. Decisive = speak/silent
    // chosen by election (not legacy/no-op shapes, which never reach here).
    const heldEntry = this.held.get(topicId);
    if (heldEntry && now - heldEntry.at < dwellMs) {
      // The held verdict stands, but a live reading taken now still resets the
      // dark streak of any owner it shows live. Otherwise a live check during a
      // hold is lost, and later dark checks count on as if it never happened.
      for (const key of this.darkStreak.keys()) {
        const sep = key.indexOf('|');
        if (key.slice(0, sep) !== String(topicId)) continue;
        const owner = key.slice(sep + 1);
        if (owner === self || pool.includes(owner)) this.darkStreak.delete(key);
      }
      return { ...heldEntry.verdict, reason: 'dwell-hold' };
    }

    // Owner-liveness guard (speaker-election-owner-liveness). Self is ALWAYS
    // authoritative about its own liveness (F2: never dropped even if self's own
    // row is momentarily stale in the local pool view).
    const ownerLive = (owner: string): boolean => {
      const live = owner === self || pool.includes(owner);
      if (live) this.darkStreak.delete(`${topicId}|${owner}`);
      return live;
    };
    // ENFORCE falls through only for a SUSTAINED-dark owner: N consecutive dark
    // checks spanning the dwell window. A live check above resets the streak.
    const fallThrough = (owner: string): boolean => {
      const key = `${topicId}|${owner}`;
      const s = this.darkStreak.get(key) ?? { first: now, misses: 0 };
      s.misses += 1;
      if (this.darkStreak.size > 512 && !this.darkStreak.has(key)) this.darkStreak.clear(); // bounded; a reset only delays a fall-through
      this.darkStreak.set(key, s);
      if (!(this.deps.ownerLivenessEnforce?.() ?? false)) return false;
      return s.misses >= (this.deps.sustainedDarkChecks ?? DEFAULT_SUSTAINED_DARK_CHECKS) && now - s.first >= dwellMs;
    };

    // 1) Live placement owner wins — UNLESS it is dark (and enforcing).
    const liveOwner = this.deps.resolveTopicOwner(topicId);
    if (liveOwner) {
      if (!ownerLive(liveOwner)) {
        // Dark owner. Record the observation regardless of mode.
        this.deps.onOwnerLivenessObservation?.({ topicId, owner: liveOwner, self, rule: 1, onlinePool: pool });
        // The elected speaker is offline, so this turn may go unanswered unless enforce falls through.
        featureEvidence.recordAtMostEvery('multiMachine.seamlessness.ws3OneVoice', `dark-owner|${topicId}|${liveOwner}`, 60 * 60_000, { kind: 'error', reason: 'placement owner is offline: nobody may answer this turn', context: { topicId, owner: liveOwner, rule: 1, enforce: this.deps.ownerLivenessEnforce?.() ?? false, onlinePool: pool.length } });
        // ENFORCE + sustained dark → fall THROUGH to rules 3+4 (do not return).
        // OBSERVE (default) or not yet sustained → verdict UNCHANGED (dark owner
        // still wins), only measured.
        if (!fallThrough(liveOwner)) {
          this.unstableSince.delete(topicId);
          return this.hold(topicId, now, { speak: false, defer: false, reason: 'owner-other' });
        }
      } else {
        this.unstableSince.delete(topicId);
        return this.hold(topicId, now, liveOwner === self
          ? { speak: true, defer: false, reason: 'owner-self' }
          : { speak: false, defer: false, reason: 'owner-other' });
      }
    }

    // 2) Durable stamp fallback (a commitment's recorded owner) — same guard.
    if (stampedOwner) {
      if (!ownerLive(stampedOwner)) {
        this.deps.onOwnerLivenessObservation?.({ topicId, owner: stampedOwner, self, rule: 2, onlinePool: pool });
        featureEvidence.recordAtMostEvery('multiMachine.seamlessness.ws3OneVoice', `dark-owner|${topicId}|${stampedOwner}`, 60 * 60_000, { kind: 'error', reason: 'stamped owner is offline: nobody may answer this turn', context: { topicId, owner: stampedOwner, rule: 2, enforce: this.deps.ownerLivenessEnforce?.() ?? false, onlinePool: pool.length } });
        if (!fallThrough(stampedOwner)) {
          this.unstableSince.delete(topicId);
          return this.hold(topicId, now, { speak: false, defer: false, reason: 'owner-stamp-other' });
        }
      } else {
        this.unstableSince.delete(topicId);
        return this.hold(topicId, now, stampedOwner === self
          ? { speak: true, defer: false, reason: 'owner-stamp-self' }
          : { speak: false, defer: false, reason: 'owner-stamp-other' });
      }
    }

    // 3) Owner unknown → fail toward speech-with-dedup. While the lease is
    // mid-flap, DEFER (bounded) instead of deciding on a transient read.
    if (!this.deps.leaseStable()) {
      const since = this.unstableSince.get(topicId) ?? now;
      this.unstableSince.set(topicId, since);
      if (now - since < dwellMs) {
        return { speak: false, defer: true, reason: 'lease-unstable-defer' };
      }
      // Instability outlived the dwell bound → deterministic tiebreak speaks.
      this.unstableSince.delete(topicId);
      return this.hold(topicId, now, this.tiebreak(self, pool));
    }
    this.unstableSince.delete(topicId);

    // 4) Stable lease, unknown owner → the lease-holder speaks. The ≥1 half of
    // the invariant holds because every machine runs this same deterministic
    // election over replicated inputs: exactly the holder reaches speak here.
    const holder = this.deps.leaseHolderId();
    if (holder && pool.includes(holder)) {
      return this.hold(topicId, now, holder === self
        ? { speak: true, defer: false, reason: 'lease-holder-fallback' }
        : { speak: false, defer: false, reason: 'tiebreak-lost' });
    }
    // No holder, or the holder is not among the ONLINE machines (holder dark —
    // a "stable" lease pointing at a machine that can't speak): deterministic
    // lowest-online-id tiebreak keeps ≥1 true instead of pool-wide silence.
    return this.hold(topicId, now, this.tiebreak(self, pool));
  }

  private tiebreak(self: string, pool: string[]): SpeakerVerdict {
    const lowest = [...pool].sort()[0];
    return lowest === self
      ? { speak: true, defer: false, reason: 'tiebreak-lowest-id' }
      : { speak: false, defer: false, reason: 'tiebreak-lost' };
  }

  private hold(topicId: number, now: number, v: SpeakerVerdict): SpeakerVerdict {
    this.held.set(topicId, { verdict: v, at: now });
    // Bounded memory: drop entries past the dwell window opportunistically.
    if (this.held.size > 512) {
      const dwellMs = this.deps.dwellMs ?? DEFAULT_DWELL_MS;
      for (const [k, e] of this.held) {
        if (now - e.at >= dwellMs) this.held.delete(k);
      }
    }
    return v;
  }
}
