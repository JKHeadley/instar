/**
 * MachinePoolRegistry — the live machine-pool view (Multi-Machine Session Pool
 * §L2). Assembles a `MachineCapacity` per machine from the machine registry
 * (nickname + hardware), MachineHeartbeat (liveness), `os` (load), and
 * SessionManager diagnostics (sessions/memory), and runs the clock-skew
 * quarantine FSM. It is the input to placement (§L4) and the data behind
 * `GET /pool` + the Machines dashboard tab.
 *
 * Correctness rules from §L2 (do not weaken):
 *  - Liveness + placement freshness key on `routerReceivedAt` (the ROUTER's own
 *    clock at heartbeat arrival), NEVER the machine's self-reported timestamp —
 *    a fast-clocked machine must not appear fresher than it is.
 *  - A machine whose self-reported vs router-observed timestamps diverge beyond
 *    tolerance is quarantined via an explicit FSM (2-divergent-beats-out,
 *    2-clean-beats-in), not silently degraded.
 *
 * The pure pieces (`captureHardware`, `clockSkewTransition`) are exported so they
 * are unit-testable without I/O.
 */

import os from 'node:os';
import { EVIDENCE_RETENTION_MS, type StoredDirectEvidence } from './MachineEvidenceStore.js';
import type { ClockSkewStatus, MachineCapacity, MachineHardware } from './types.js';
import { isLoadReportFresh, loadReportAgeMs, type MachineLoadReport } from './machineLoadReport.js';
import {
  appendAttempt,
  deriveLiveness,
  type DirectAttempt,
  type PullFailureShape,
} from './machineLiveness.js';

/** A whole version, a development build included: `9..9` would pass the comparison, which reads an empty part as 0. */
const REPORTED_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

// ── Hardware capture (pure-ish: reads `os`, no other I/O) ────────────

/** Capture this machine's static hardware properties (§L2). */
export function captureHardware(instarVersion?: string): MachineHardware {
  const cpus = os.cpus();
  return {
    platform: os.platform(),
    arch: os.arch(),
    cpuModel: cpus[0]?.model?.trim() || 'unknown',
    cpuCores: cpus.length,
    totalMemBytes: os.totalmem(),
    hostname: os.hostname(),
    ...(instarVersion ? { instarVersion } : {}),
  };
}

// ── Clock-skew quarantine FSM (pure, §L2) ────────────────────────────

export interface ClockSkewFsmState {
  status: ClockSkewStatus;
  /** Consecutive in-tolerance beats since entering suspect-clock-removed (re-admit at 2). */
  removedCleanCount: number;
}

export type ClockSkewSideEffect =
  | 'none'
  | 'logged' // first divergent beat — armed, not removed
  | 'removed' // 2nd consecutive divergent — removed from placement + Attention
  | 'reset' // a divergent-armed machine recovered
  | 're-admitted'; // 2 consecutive clean beats after removal

export const INITIAL_CLOCK_SKEW_STATE: ClockSkewFsmState = { status: 'ok', removedCleanCount: 0 };

/**
 * Pure transition of the clock-skew FSM (§L2 transition table). `divergent` =
 * `|selfReportedLastSeen − routerReceivedAt| > clockSkewToleranceMs` for this beat.
 * Returns the next state + the side-effect the caller must enact (removal +
 * Attention happen on 'removed'; re-admission on 're-admitted').
 */
export function clockSkewTransition(
  current: ClockSkewFsmState,
  divergent: boolean,
): { next: ClockSkewFsmState; sideEffect: ClockSkewSideEffect } {
  switch (current.status) {
    case 'ok':
      return divergent
        ? { next: { status: 'divergence-detected-once', removedCleanCount: 0 }, sideEffect: 'logged' }
        : { next: { status: 'ok', removedCleanCount: 0 }, sideEffect: 'none' };
    case 'divergence-detected-once':
      return divergent
        ? { next: { status: 'suspect-clock-removed', removedCleanCount: 0 }, sideEffect: 'removed' }
        : { next: { status: 'ok', removedCleanCount: 0 }, sideEffect: 'reset' };
    case 'suspect-clock-removed':
      if (divergent) {
        return { next: { status: 'suspect-clock-removed', removedCleanCount: 0 }, sideEffect: 'none' };
      }
      // in-tolerance: re-admit only on the 2nd consecutive clean beat.
      if (current.removedCleanCount + 1 >= 2) {
        return { next: { status: 'ok', removedCleanCount: 0 }, sideEffect: 're-admitted' };
      }
      return {
        next: { status: 'suspect-clock-removed', removedCleanCount: current.removedCleanCount + 1 },
        sideEffect: 'none',
      };
    default:
      return { next: INITIAL_CLOCK_SKEW_STATE, sideEffect: 'none' };
  }
}

/** Whether a machine in this clock-skew state may receive placement. */
export function isPlacementEligibleByClock(status: ClockSkewStatus): boolean {
  return status !== 'suspect-clock-removed';
}

// ── Registry assembly ────────────────────────────────────────────────

/** A heartbeat observation handed to the registry (router-side). */
export interface HeartbeatObservation {
  machineId: string;
  /** The machine's own timestamp from its heartbeat (ISO) — advisory. */
  selfReportedLastSeen?: string;
  /**
   * COARSE liveness beat (e.g. the git-synced file-based MachineHeartbeat, written
   * every ~30min and tolerant of 48h staleness). When true, the clock-skew FSM is
   * NOT driven from this beat: `selfReportedLastSeen` here is a coarse, possibly
   * 30-min-old file timestamp, NOT a live clock reading, so comparing it against the
   * 5-min clock-skew tolerance produces a PERMANENT false-positive quarantine that
   * the fresh live (PeerPresencePuller) beats can never undo (root-caused live
   * Laptop↔Mini, 2026-06-30: a stale file ts re-diverged before the 2 clean beats
   * needed to re-admit, stranding the peer in suspect-clock-removed forever). A
   * coarse beat still refreshes liveness (routerReceivedAt) — it only abstains from
   * the precise clock-skew judgement, which belongs to the live beat path. Absent =
   * a live beat = the skew FSM runs as before. */
  coarseHeartbeat?: boolean;
  /** A completed peer capacity pull, even if an older peer omitted all flags. */
  fullCapacityReport?: boolean;
  /**
   * B5 (multimachine-lease-poll-robustness, Decision 11) — whether this machine's
   * LIFELINE is ACTUALLY polling Telegram (sourced from its lifeline-poll-active
   * file, the truth — not the server's intent). Absent = an older peer that
   * doesn't emit it yet → the exactly-one-listener guard treats it as UNKNOWN
   * (→ indeterminate, never a false silence/dual alarm). Fail-open.
   */
  pollingActive?: boolean;
  loadAvg?: number;
  memPressure?: MachineCapacity['memPressure'];
  activeSessionCount?: number;
  maxSessions?: number;
  /** The machine's self-reported LLM-account quota state (quota-aware placement,
   *  2026-06-05). Absent = unknown (older heartbeats) = treated as not blocked. */
  quotaState?: MachineCapacity['quotaState'];
  /** Platform/workspace reachability (placement-platform-workspace-aware) — which
   *  channels this machine's adapters are connected to; consumed by placement so a
   *  channel is never owned by a machine that can't reach it. Absent = older heartbeat. */
  servesChannels?: MachineCapacity['servesChannels'];
  /** WS1.1 (MULTI-MACHINE-SEAMLESSNESS-SPEC invariant 5): the machine's
   *  self-advertised seamlessness capabilities. Absent = pre-spec peer or
   *  feature dark = non-participant (the conservative side). */
  seamlessnessFlags?: MachineCapacity['seamlessnessFlags'];
  /** Compact guard-posture summary (GUARD-POSTURE-ENDPOINT-SPEC §2.3). The
   *  caller keys the observation on the REGISTRY's machine identity — this
   *  field is the peer's self-reported DATA, never its identity. Absent =
   *  older peer / no posture (renders "unknown"). */
  guardPosture?: MachineCapacity['guardPosture'];
  /** Machine-coherence advert (machine-coherence-guard §3.2), ALREADY
   *  clamp-passed by the puller's narrowing step (M4). Absent = a sparse
   *  liveness beat (carry the last advert forward WITHOUT refreshing its
   *  receipt time — M5) or a pre-guard peer. */
  coherenceAdvert?: MachineCapacity['coherenceAdvert'];
  /** Clamp-rejection marker (M4): the peer sent an advert that FAILED the
   *  receive clamp. Replaces the stored advert for evaluation purposes. */
  coherenceAdvertRejected?: { atMs: number; reason: string };
  /** Durable Inbound Message Queue heartbeat fields (spec §5.1). Absent =
   *  older peer / queue dark — depth honestly unknown. */
  inboundQueue?: MachineCapacity['inboundQueue'];
  /** Multi-signal load report (trustworthy-machine-load B1), already clamped by
   *  the puller. Kept in its OWN receipt-stamped slot (like posture) so a coarse
   *  beat carries it forward without refreshing its age. Absent = unknown load. */
  loadReport?: MachineLoadReport;
}

export interface MachinePoolRegistryDeps {
  /** Returns {machineId, nickname, hardware?, capabilities?} for every known machine. */
  listMachines: () => Array<{
    machineId: string;
    nickname?: string;
    hardware?: MachineHardware;
    capabilities?: string[];
    modelsAvailable?: string[];
    agentsResident?: string[];
  }>;
  /** Clock-skew divergence tolerance (ms). */
  clockSkewToleranceMs: number;
  /** A machine is offline if (now − routerReceivedAt) ≥ this (ms). */
  failoverThresholdMs: number;
  /** Wall clock (injectable for tests). */
  now?: () => number;
  /** Monotonic clock used only for live peer-receipt freshness. */
  monoNow?: () => number;
  /** Fired when a machine is removed from placement for clock skew (Attention item). */
  onClockQuarantine?: (machineId: string, reason: string) => void;
  logger?: (msg: string) => void;
  /** Durable last-known guard posture (GUARD-POSTURE-ENDPOINT-SPEC §2.3(c)).
   *  When wired, every posture-carrying heartbeat persists, and `assemble`
   *  falls back to the stored copy (with its REAL receipt age) for a machine
   *  with no live observation — dark-peer honesty across local restarts. */
  postureStore?: {
    record: (machineId: string, posture: NonNullable<MachineCapacity['guardPosture']>, receivedAtMs: number) => void;
    get: (machineId: string) => { posture: NonNullable<MachineCapacity['guardPosture']>; receivedAtMs: number } | null;
  } | null;
  /** Durable last DIRECT contact per peer (trustworthy-machine-load A3). Display
   *  only: a saved record renders `stale` with its original age, never `live`.
   *  Its readers are used only by the Momentum gate, never in capacities. */
  evidenceStore?: {
    record: (machineId: string, ev: StoredDirectEvidence) => void;
    get: (machineId: string) => StoredDirectEvidence | null;
  } | null;
  /** What marks the present pairing with a machine, null when unknown (MachineIdentityManager.pairingMark). */
  pairingOf: (machineId: string) => string | null;
  /** This machine's id (resolved lazily — the server learns it after construction). */
  selfMachineId?: () => string | null | undefined;
}

/**
 * Tracks live per-machine state (router-observed timestamp + clock-skew FSM) and
 * assembles the MachineCapacity list. In-memory; rebuilt from heartbeats — the
 * durable machine identity/registry is the source of nickname/hardware.
 */
export class MachinePoolRegistry {
  private readonly d: MachinePoolRegistryDeps;
  private readonly observed = new Map<
    string,
    {
      routerReceivedAtMs: number;
      obs: HeartbeatObservation;
      skew: ClockSkewFsmState;
      /** Posture receipt is tracked SEPARATELY from heartbeat receipt: a
       *  posture-less beat carries the old block forward without refreshing
       *  its age (the age must reflect when the POSTURE was received). */
      posture?: { block: NonNullable<MachineCapacity['guardPosture']>; receivedAtMs: number };
      /** Coherence-advert receipt, tracked SEPARATELY like posture (spec M5):
       *  `receivedAtMs` stamps ONLY when a beat actually CARRIES an advert —
       *  carry-forward must never impersonate freshness (git beats refresh
       *  liveness without an advert; the evaluator needs the REAL advert age). */
      coherence?: { advert: NonNullable<MachineCapacity['coherenceAdvert']>; receivedAtMs: number };
      /** When a beat last actually carried seamlessnessFlags; the same pattern as `coherence.receivedAtMs`. */
      flagsReceivedAtMs?: number;
      /** Clamp-rejection marker (spec M4): REPLACES the advert for evaluation
       *  purposes while set (the last good advert above is retained for
       *  forensics only); cleared by the next clean advert. */
      coherenceRejected?: { atMs: number; reason: string };
      /** Load-report receipt, tracked SEPARATELY (B1): stamps ONLY when a beat
       *  CARRIES a report; the age shown is the report's, never the beat's. */
      load?: { report: MachineLoadReport; receivedAtMs: number };
    }
  >();
  private readonly liveReceivedMonoMs = new Map<string, number>();
  /** Last direct pull's quota and channel signals, for reports only; placement never reads this. */
  private readonly directAdverts = new Map<string, { quotaState?: MachineCapacity['quotaState']; servesChannels?: MachineCapacity['servesChannels'] }>();
  /**
   * Evidence slots (trustworthy-machine-load A1), kept APART and never merged:
   * the last direct success (wall receipt time), the recent direct attempts
   * (successes + failure shapes), the freshest relayed (git-synced) beat's
   * ORIGINAL time, and the freshest other-machine sighting. Display only — the
   * `online` field above keeps its existing semantics (A2).
   */
  private readonly directSuccess = new Map<string, { atMs: number; originAt?: string; loadAvg?: number; rttMs?: number; version?: string; pairing?: string; readers?: StoredDirectEvidence['readers'] }>();
  private readonly attempts = new Map<string, DirectAttempt[]>();
  private readonly relayedOriginMs = new Map<string, number>();
  private readonly sightings = new Map<string, { observerMachineId: string; ageMs: number; receivedAtMs: number }>();
  /** Per other machine: how long before its last report it had reached any machine (its freshest own contact). */
  private readonly peerHeardAnyone = new Map<string, number>();

  constructor(deps: MachinePoolRegistryDeps) {
    this.d = deps;
  }

  private now(): number {
    return (this.d.now ?? Date.now)();
  }

  private monoNow(): number {
    return this.d.monoNow?.() ?? Number(process.hrtime.bigint() / 1_000_000n);
  }

  /** Last direct PeerPresencePuller receipt in this process incarnation. */
  lastLiveReceiptMono(machineId: string): number | undefined {
    return this.liveReceivedMonoMs.get(machineId);
  }

  /** Record a heartbeat arrival: stamp router-clock receipt + run the clock-skew FSM. */
  recordHeartbeat(obs: HeartbeatObservation & { rttMs?: number }): ClockSkewSideEffect {
    const nowMs = this.now();
    if (!obs.coarseHeartbeat) this.liveReceivedMonoMs.set(obs.machineId, this.monoNow());
    if (!obs.coarseHeartbeat && obs.loadReport) {
      this.directAdverts.set(obs.machineId, { quotaState: obs.quotaState, servesChannels: obs.servesChannels });
    }
    this.recordEvidence(obs, nowMs);
    const prev = this.observed.get(obs.machineId);
    // COARSE beats (the git-synced file MachineHeartbeat) NEVER drive the clock-skew
    // FSM: their `selfReportedLastSeen` is a coarse, possibly-30-min-old file timestamp,
    // not a live clock reading, so judging it against the 5-min tolerance is a category
    // error that produces a permanent false-positive quarantine (the live Laptop↔Mini
    // bug, 2026-06-30). A coarse beat carries the prior skew state forward untouched and
    // only refreshes liveness (routerReceivedAt, below).
    let divergent = false;
    if (!obs.coarseHeartbeat && obs.selfReportedLastSeen) {
      const selfMs = Date.parse(obs.selfReportedLastSeen);
      if (Number.isFinite(selfMs)) {
        divergent = Math.abs(selfMs - nowMs) > this.d.clockSkewToleranceMs;
      }
    }
    const { next, sideEffect }: { next: ClockSkewFsmState; sideEffect: ClockSkewSideEffect } =
      obs.coarseHeartbeat
        ? { next: prev?.skew ?? INITIAL_CLOCK_SKEW_STATE, sideEffect: 'none' }
        : clockSkewTransition(prev?.skew ?? INITIAL_CLOCK_SKEW_STATE, divergent);
    // Posture handling (GUARD-POSTURE-ENDPOINT-SPEC §2.3): a beat WITH a block
    // stamps a fresh receiver-side receipt time and persists durably; a beat
    // WITHOUT one (older peer / lighter beat) carries the previous block
    // forward UNCHANGED — including its original receipt time, so the
    // rendered age stays honest.
    let posture = prev?.posture;
    if (obs.guardPosture) {
      posture = { block: obs.guardPosture, receivedAtMs: nowMs };
      this.d.postureStore?.record(obs.machineId, obs.guardPosture, nowMs);
    }
    // Coherence-advert handling (machine-coherence-guard §3.2 M4/M5, the same
    // separate-receipt pattern as posture above): a beat WITH a clamp-passed
    // advert stamps a fresh receipt AND clears any standing rejection; a beat
    // WITH a rejection marker records it (replacing the advert for evaluation —
    // the last good advert is retained for forensics only); a beat with NEITHER
    // carries both forward UNCHANGED — including the original receipt time, so
    // carry-forward can never impersonate freshness (M5).
    let load = prev?.load;
    if (obs.loadReport) load = { report: obs.loadReport, receivedAtMs: nowMs };
    let coherence = prev?.coherence;
    let coherenceRejected = prev?.coherenceRejected;
    if (obs.coherenceAdvert) {
      coherence = { advert: obs.coherenceAdvert, receivedAtMs: nowMs };
      coherenceRejected = undefined;
    } else if (obs.coherenceAdvertRejected) {
      coherenceRejected = obs.coherenceAdvertRejected;
    }
    // seamlessnessFlags carry-forward (the SAME pattern as `posture` above): a
    // LIGHT/liveness beat that OMITS seamlessnessFlags (e.g. refreshPool's 30s
    // sparse `{machineId, selfReportedLastSeen}` echo) must NOT erase a peer's
    // last pulled capability — otherwise the HTTP-pulled stateSyncReceive advert
    // is wiped every 30s and the flag-coherence gate falsely reads "peer cannot
    // receive", blocking cross-machine replication (root-caused live Laptop↔Mini,
    // 2026-06-14). A GENUINE rich beat ALWAYS builds the object (server.ts
    // ~L14071) — a withdrawn sub-capability flips its boolean to false INSIDE a
    // present object, never omitting it — so carry-forward preserves a real
    // capability across our own synthetic beats and never strands a withdrawn
    // one. Field-specific (not a generic deep-merge) by design: merging stale
    // fail-OPEN fields like quotaState forward would regress placement. A fully
    // offline peer still ages out via routerReceivedAtMs → online:false.
    let obsToStore: HeartbeatObservation =
      obs.seamlessnessFlags === undefined && prev?.obs.seamlessnessFlags !== undefined
        ? { ...obs, seamlessnessFlags: prev.obs.seamlessnessFlags }
        : obs;
    // selfReportedLastSeen carry-forward for COARSE beats: a coarse (stale, git-synced
    // file) beat must NOT overwrite a FRESHER live `selfReportedLastSeen` from the
    // PeerPresencePuller path — keep the newer of the two so the displayed last-seen
    // stays honest and a coarse beat can't visually "age" a peer that is live.
    if (obs.coarseHeartbeat && obs.selfReportedLastSeen && prev?.obs.selfReportedLastSeen) {
      const coarseMs = Date.parse(obs.selfReportedLastSeen);
      const prevMs = Date.parse(prev.obs.selfReportedLastSeen);
      if (Number.isFinite(coarseMs) && Number.isFinite(prevMs) && prevMs > coarseMs) {
        obsToStore = { ...obsToStore, selfReportedLastSeen: prev.obs.selfReportedLastSeen };
      }
    }
    const flagsReceivedAtMs = obs.seamlessnessFlags !== undefined ? nowMs : prev?.flagsReceivedAtMs;
    this.observed.set(obs.machineId, { routerReceivedAtMs: nowMs, flagsReceivedAtMs, obs: obsToStore, skew: next, posture, coherence, coherenceRejected, load });
    if (sideEffect === 'removed') {
      this.d.onClockQuarantine?.(
        obs.machineId,
        `clock divergence > ${this.d.clockSkewToleranceMs}ms on 2 consecutive heartbeats — removed from placement`,
      );
      this.d.logger?.(`[pool] machine ${obs.machineId} clock-skew quarantined`);
    } else if (sideEffect === 're-admitted') {
      this.d.logger?.(`[pool] machine ${obs.machineId} clock recovered — re-admitted to placement`);
    }
    return sideEffect;
  }

  /** Evidence-slot bookkeeping for one heartbeat (A1). Self beats are not peer evidence. */
  private recordEvidence(obs: HeartbeatObservation & { rttMs?: number }, nowMs: number): void {
    if (obs.machineId === this.selfId()) return;
    if (obs.coarseHeartbeat) {
      // Relayed evidence keeps its ORIGINAL time: re-recording the same git
      // file every 30 s must never make it look younger (spec A1).
      const origin = obs.selfReportedLastSeen ? Date.parse(obs.selfReportedLastSeen) : NaN;
      if (Number.isFinite(origin)) {
        const prev = this.relayedOriginMs.get(obs.machineId);
        if (prev === undefined || origin > prev) this.relayedOriginMs.set(obs.machineId, Math.min(origin, nowMs));
      }
      return;
    }
    // Every direct contact replaces the version of the one before, also when it brings none.
    const version = obs.coherenceAdvert?.instarVersion;
    const pairing = this.pairingNow(obs.machineId);
    // Use the incoming report before the live capacity carry-forward below.
    // A versionless light beat clears lastReportedVersion but must not lose
    // the version against which the next reader-less contact is checked.
    const previous = this.directSuccess.get(obs.machineId) ?? this.d.evidenceStore?.get(obs.machineId);
    let readers = pairing && previous?.pairing === pairing ? previous.readers : undefined;
    if (obs.fullCapacityReport || obs.seamlessnessFlags !== undefined) {
      const flags = obs.seamlessnessFlags?.stateSyncReceive;
      readers = pairing && flags
        ? { receivedAtMs: nowMs, version, flags: { ...flags } }
        : undefined;
    } else if (version && version !== readers?.version) {
      readers = undefined;
    }
    const claim = { ...(version ? { version } : {}), ...(pairing ? { pairing } : {}), ...(readers ? { readers } : {}) };
    this.directSuccess.set(obs.machineId, {
      atMs: nowMs,
      ...claim,
      ...(obs.selfReportedLastSeen ? { originAt: obs.selfReportedLastSeen } : {}),
      ...(typeof obs.loadAvg === 'number' ? { loadAvg: obs.loadAvg } : {}),
      ...(typeof obs.rttMs === 'number' ? { rttMs: obs.rttMs } : {}),
    });
    this.attempts.set(obs.machineId, appendAttempt(this.attempts.get(obs.machineId) ?? [], { atMs: nowMs, ok: true }, nowMs));
    this.d.evidenceStore?.record(obs.machineId, {
      receivedAtMs: nowMs,
      ...claim,
      ...(obs.selfReportedLastSeen ? { originAt: obs.selfReportedLastSeen } : {}),
      ...(typeof obs.loadAvg === 'number' ? { loadAvg: obs.loadAvg } : {}),
    });
  }

  /** Only for Momentum record gates. Keep every member, including unknown readers. */
  momentumGateMachines(): Array<{ machineId: string; stateSyncReceive: Record<string, boolean> | null }> {
    const self = this.selfId();
    const now = this.now();
    return this.d.listMachines().map(({ machineId }) => {
      if (machineId === self) {
        return { machineId, stateSyncReceive: this.observed.get(machineId)?.obs.seamlessnessFlags?.stateSyncReceive ?? null };
      }
      const last = this.directSuccess.get(machineId) ?? this.d.evidenceStore?.get(machineId);
      const report = last?.readers;
      if (!report || !Number.isFinite(report.receivedAtMs) || report.receivedAtMs > now
        || now - report.receivedAtMs > EVIDENCE_RETENTION_MS
        || !last?.pairing || last.pairing !== this.pairingNow(machineId)) {
        return { machineId, stateSyncReceive: null };
      }
      return { machineId, stateSyncReceive: { ...report.flags } };
    });
  }

  private selfId(): string | null | undefined {
    try { return this.d.selfMachineId?.(); } catch { return undefined; /* @silent-fallback-ok — unresolved self id: treat every machine as a peer (display only) */ }
  }

  private pairingNow(machineId: string): string | null {
    try { return this.d.pairingOf(machineId); } catch { return null; } // @silent-fallback-ok — an unreadable pairing gives no version, so the caller keeps its stricter way
  }

  /**
   * The version a machine gave in its last DIRECT contact, also across a restart of this server and also when it was
   * lower than one before. Null when that contact brought none of the full form, came under another pairing, lies in
   * the future or is older than the retention. The version floor (PeerVersionFloor) never answers this: it hides a downgrade.
   */
  lastReportedVersion(machineId: string): string | null {
    const live = this.directSuccess.get(machineId);
    const last = live ? { ...live, receivedAtMs: live.atMs } : this.d.evidenceStore?.get(machineId);
    if (!last?.pairing || typeof last.version !== 'string' || !REPORTED_VERSION.test(last.version)) return null;
    const age = this.now() - last.receivedAtMs;
    if (age < 0 || age > EVIDENCE_RETENTION_MS) return null;
    return last.pairing === this.pairingNow(machineId) ? last.version : null;
  }

  /** This process's recent direct attempts to a machine (a copy, oldest first), for callers that weigh failures. */
  directAttempts(machineId: string): DirectAttempt[] {
    return [...(this.attempts.get(machineId) ?? [])];
  }

  /** Record a failed direct attempt and its shape (A1 `lastDirectFailure`). */
  recordPullFailure(machineId: string, shape: PullFailureShape): void {
    if (machineId === this.selfId()) return;
    const nowMs = this.now();
    this.attempts.set(machineId, appendAttempt(this.attempts.get(machineId) ?? [], { atMs: nowMs, ok: false, shape }, nowMs));
  }

  /**
   * Record another machine's report of ITS OWN direct contacts (A4). Ages are
   * on the observer's clock, so skew cannot make a sighting look fresh. Display
   * only: a sighting never refreshes our own slots and is never re-relayed.
   */
  recordPeerSightings(observerMachineId: string, sightings: Record<string, { ageMs: number }>): void {
    const nowMs = this.now();
    const self = this.selfId();
    // Bounded by the REGISTRY's membership: a peer-supplied id that is not a
    // known machine is dropped, so the map can never grow past the pool.
    const known = new Set(this.d.listMachines().map((m) => m.machineId));
    const ages = Object.values(sightings).map((s) => s?.ageMs).filter((age) => Number.isFinite(age) && age >= 0);
    // No contact on its list says nothing: it may just have started, or be an older build.
    if (ages.length === 0) this.peerHeardAnyone.delete(observerMachineId);
    else if (known.has(observerMachineId)) this.peerHeardAnyone.set(observerMachineId, Math.min(...ages));
    for (const [machineId, s] of Object.entries(sightings)) {
      if (machineId === observerMachineId || machineId === self || !known.has(machineId)) continue;
      if (!s || typeof s.ageMs !== 'number' || !Number.isFinite(s.ageMs) || s.ageMs < 0) continue;
      const prev = this.sightings.get(machineId);
      const prevAge = prev ? prev.ageMs + (nowMs - prev.receivedAtMs) : Infinity;
      if (s.ageMs <= prevAge) this.sightings.set(machineId, { observerMachineId, ageMs: s.ageMs, receivedAtMs: nowMs });
    }
  }

  /**
   * This machine's own direct contacts as ages (A4 advert). Only in-process
   * direct successes; never relayed, saved, or other machines' sightings.
   * Ages use the monotonic clock so a wall-clock jump cannot shrink them.
   */
  getSightingsAdvert(): Record<string, { ageMs: number }> {
    const mono = this.monoNow();
    const out: Record<string, { ageMs: number }> = {};
    for (const [machineId, at] of this.liveReceivedMonoMs) {
      if (machineId === this.selfId()) continue;
      out[machineId] = { ageMs: Math.max(0, mono - at) };
    }
    return out;
  }

  /** Current clock-skew status for a machine (defaults to ok if unseen). */
  clockSkewStatus(machineId: string): ClockSkewStatus {
    return this.observed.get(machineId)?.skew.status ?? 'ok';
  }

  /** Whether a machine is eligible for placement (online + clock ok). */
  isPlacementEligible(machineId: string): boolean {
    const cap = this.getCapacity(machineId);
    return !!cap && cap.online && isPlacementEligibleByClock(cap.clockSkewStatus);
  }

  /** Assemble the MachineCapacity for one machine (null if unknown to the registry). */
  getCapacity(machineId: string): MachineCapacity | null {
    const known = this.d.listMachines().find((m) => m.machineId === machineId);
    if (!known) return null;
    return this.assemble(known);
  }

  /**
   * The capacity row with the last direct pull's quota and channel signals restored. Those two
   * fields are deliberately not carried across a coarse beat for placement (see recordHeartbeat),
   * but a report must not read a coarse beat as "this peer stopped serving". Read-only.
   */
  getCapacityForReport(machineId: string): MachineCapacity | null {
    const row = this.getCapacity(machineId);
    if (!row) return null;
    const advert = this.directAdverts.get(machineId);
    return advert ? { ...row, quotaState: advert.quotaState, servesChannels: advert.servesChannels } : row;
  }

  /** Assemble the full pool view (§L2) — the data behind GET /pool. */
  getCapacities(): MachineCapacity[] {
    return this.d.listMachines().map((m) => this.assemble(m));
  }

  private assemble(known: {
    machineId: string;
    nickname?: string;
    hardware?: MachineHardware;
    capabilities?: string[];
    modelsAvailable?: string[];
    agentsResident?: string[];
  }): MachineCapacity {
    const live = this.observed.get(known.machineId);
    const nowMs = this.now();
    const online =
      !!live && nowMs - live.routerReceivedAtMs < this.d.failoverThresholdMs;
    const direct = this.directSuccess.get(known.machineId);
    const saved = direct ? null : this.d.evidenceStore?.get(known.machineId) ?? null;
    const freshReport = live?.load && isLoadReportFresh(live.load.report, live.load.receivedAtMs, nowMs)
      ? live.load.report
      : null;
    const isSelf = known.machineId === this.selfId();
    const ownContacts = isSelf ? Object.values(this.getSightingsAdvert()).map((s) => s.ageMs) : [];
    const liveness = deriveLiveness({
      isSelf,
      nowMs,
      failoverThresholdMs: this.d.failoverThresholdMs,
      lastDirectSuccessAtMs: direct?.atMs,
      attempts: this.attempts.get(known.machineId) ?? [],
      relayedOriginAtMs: this.relayedOriginMs.get(known.machineId),
      savedDirectAtMs: saved?.receivedAtMs,
      peerSighting: this.sightings.get(known.machineId),
      lastHeardAnyoneAgeMs: !isSelf ? this.peerHeardAnyone.get(known.machineId) : ownContacts.length > 0 ? Math.min(...ownContacts) : undefined,
    });
    return {
      machineId: known.machineId,
      nickname: known.nickname,
      online,
      selfReportedLastSeen: live?.obs.selfReportedLastSeen,
      routerReceivedAt: live ? new Date(live.routerReceivedAtMs).toISOString() : undefined,
      loadAvg: live?.obs.loadAvg,
      memPressure: live?.obs.memPressure,
      // A peer's beat carries the load report, not these fields, so a fresh report
      // fills them. A stale one fills nothing: an old count must never make a machine
      // look free (Overload shed needs `maxSessions` to accept a target at all).
      activeSessionCount: live?.obs.activeSessionCount ?? freshReport?.sessionsActive ?? undefined,
      maxSessions: live?.obs.maxSessions ?? freshReport?.sessionsMax ?? undefined,
      capabilities: known.capabilities,
      modelsAvailable: known.modelsAvailable,
      agentsResident: known.agentsResident,
      hardware: known.hardware,
      clockSkewStatus: live?.skew.status ?? 'ok',
      liveness,
      // The last direct contact's load, kept with its own age so a restart or a
      // coarse beat never erases it (A3; the git beat carries no load).
      ...(direct?.loadAvg !== undefined
        ? { lastDirectLoadAvg: { value: direct.loadAvg, at: new Date(direct.atMs).toISOString() } }
        : saved?.loadAvg !== undefined
          ? { lastDirectLoadAvg: { value: saved.loadAvg, at: new Date(saved.receivedAtMs).toISOString() } }
          : {}),
      ...(direct?.rttMs !== undefined ? { lastPullRttMs: direct.rttMs } : {}),
      // Load report (B1): the report's OWN age (sampleAge + time since receipt);
      // past 60 s the verdict reads `unknown` however fresh the transport contact.
      ...(live?.load
        ? {
            loadReport: live.load.report,
            loadReportReceivedAt: new Date(live.load.receivedAtMs).toISOString(),
            loadReportAgeMs: loadReportAgeMs(live.load.report, live.load.receivedAtMs, nowMs),
            loadVerdict: isLoadReportFresh(live.load.report, live.load.receivedAtMs, nowMs) ? live.load.report.verdict : 'unknown',
          }
        : { loadVerdict: 'unknown' as const }),
      quotaState: live?.obs.quotaState,
      pollingActive: live?.obs.pollingActive,
      servesChannels: live?.obs.servesChannels,
      inboundQueue: live?.obs.inboundQueue,
      // WS1.1: capability advertisement passthrough. Memory-only (lost on a
      // local restart, like posture's in-memory half — no durable disk
      // fallback): a peer that goes dark stops advertising and ages out of
      // `online`, the safe direction. recordHeartbeat carries the last pulled
      // value forward across our OWN sparse liveness beats (see its
      // carry-forward note), so a 30s `{machineId,selfReportedLastSeen}` echo no
      // longer erases an HTTP-pulled stateSyncReceive advert. A genuine
      // withdrawal flips a boolean inside a still-present object and DOES
      // propagate.
      seamlessnessFlags: live?.obs.seamlessnessFlags,
      ...(live?.flagsReceivedAtMs !== undefined ? { seamlessnessFlagsReceivedAt: new Date(live.flagsReceivedAtMs).toISOString() } : {}),
      // Machine-coherence advert (§3.2): rejection REPLACES the advert for
      // evaluation purposes (M4 — rejected ≠ absent; the evaluator classifies
      // `advert-rejected`, a loud named condition). The receipt time is the
      // ADVERT's own receipt, never the beat's (M5 carry-forward honesty).
      ...(live?.coherenceRejected
        ? { coherenceAdvertRejected: live.coherenceRejected }
        : live?.coherence
          ? {
              coherenceAdvert: live.coherence.advert,
              coherenceAdvertReceivedAt: new Date(live.coherence.receivedAtMs).toISOString(),
            }
          : {}),
      // Guard posture: live observation first, durable last-known second —
      // a machine with no posture EVER received carries neither field
      // (renders "guards: unknown", never "0 on / 0 off").
      ...(() => {
        const p = live?.posture ?? this.d.postureStore?.get(known.machineId) ?? null;
        if (!p) return {};
        const block = 'block' in p ? p.block : p.posture;
        return {
          guardPosture: block,
          guardPostureReceivedAt: new Date(p.receivedAtMs).toISOString(),
        };
      })(),
    };
  }
}
