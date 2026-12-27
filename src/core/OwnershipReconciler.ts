/**
 * OwnershipReconciler — WS1.3 of MULTI-MACHINE-SEAMLESSNESS-SPEC: a pin that
 * disagrees with ownership is a first-class PENDING state with a BOUNDED
 * convergence path, instead of an indefinite divergence that waits for an
 * inbound message that may never route (the 2026-06-12 live incident: topic
 * 13481 sat owner=Mini / pin=Laptop for hours; the closeout reaper attacked the
 * working session the whole time).
 *
 * Each machine runs its own reconciler over LOCAL replicated state (pins are
 * router-write-only on this machine's disk; ownership reads are the local CAS
 * registry view) — never a mesh call on the tick path. Convergence is the
 * cooperative FSM handoff whenever the owner is alive:
 *
 *   owner sees conflicting pin → (debounce, safe point, bounded) → CAS
 *   transfer→(pin target) → target's reconciler sees transferring-to-me → CAS
 *   claim → active. Claim-before-release; exactly-one-owner by the epoch fence.
 *
 * The FORCE path exists only for a PROVABLY DEAD owner: pool capacity offline
 * with last-seen older than the death-evidence bound AND quorum membership
 * (Phase C: online > total/2 for N-machine pools; a 2-machine pool degrades to
 * the surviving machine when its peer is provably dark — documented, since
 * majority-of-2 cannot lose a member). A reachable-but-slow owner is NEVER
 * force-claimed — that direction of error (stealing a live conversation
 * mid-turn) is the round-2 adversarial finding this design closed.
 *
 * Provenance: the pin store is written ONLY by the authenticated router
 * transfer path on this machine — a peer cannot write this machine's pin file,
 * and journal-replicated placement entries are evidence, never triggers. The
 * reconciler acts only on its OWN pin store (L15: reach ≠ authority).
 *
 * Posture (spec §7): the reconciler is per-machine BY DESIGN (each machine
 * reconciles its own view; the CAS registry is the shared arbiter). Ships DARK
 * behind multiMachine.seamlessness.ws13Reconcile with dryRun=true default
 * (logs intended actions without CAS). Single-machine pools: strict no-op —
 * the tick returns before touching any machinery when fewer than 2 machines
 * are registered.
 */

import { isSlackConversationKey } from './SlackForwardBridge.js';
import { isAppOwnershipKey } from './SessionOwnership.js';
import type { SessionOwnershipRegistry, CasResult } from './SessionOwnershipRegistry.js';
import type { SessionOwnershipRecord } from './SessionOwnership.js';
import type { TopicPin, TopicPlacementPinStore } from './TopicPlacementPinStore.js';
import { compareHlc } from './TopicPinReplicatedStore.js';
import { claimSuspensionExcludesPin } from './TopicClaimAnnotationStore.js';
import type { HlcTimestamp } from './HybridLogicalClock.js';
import type { StaleOwnerReleaseEngine } from './StaleOwnerReleaseEngine.js';
import { TopicRef } from '../messaging/shared/topicRef.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';

export interface ReconcilerMachineView {
  machineId: string;
  online: boolean;
  /** ms since epoch of the machine's last self-reported heartbeat (0 = never). */
  lastSeenMs: number;
}

export interface OwnershipReconcilerDeps {
  /** Dark flag — read live each tick. */
  enabled: () => boolean;
  /** Dry-run — log intended actions, never CAS. Read live. */
  dryRun: () => boolean;
  /**
   * This machine's mesh id, LATE-BOUND (Finding 2026-06-30: the boot-ordering bug the
   * live proof caught). In server.ts the reconciler is wired ~950 lines BEFORE `_meshSelfId`
   * is assigned, so a value here would always be null → the reconciler was never built and
   * never ticked. A getter is read at TICK time (by which point the id resolves), exactly the
   * pattern the sibling OwnershipApplier already uses (ownership-applier-meshself-ordering-fix).
   * A tick while it is still null is a strict no-op (treated like single-machine).
   */
  selfMachineId: () => string | null;
  /**
   * The local pin store, LATE-BOUND (Finding 2026-06-30 #2, the live proof's SECOND catch):
   * in server.ts `_topicPinStore` is assigned ~2200 lines AFTER the reconciler is wired, so a
   * value here (and the old `if (_topicPinStore)` construction gate) was ALWAYS null → the
   * reconciler still never built even after the `_meshSelfId` fix. A getter read at TICK time
   * resolves the store once boot completes; a tick while it is still null yields no pins (a
   * natural no-op). Same late-bound pattern as `selfMachineId` + the sibling OwnershipApplier.
   */
  pinStore: () => TopicPlacementPinStore | null;
  /**
   * Cross-machine convergence (Fix #2): the merged ADVISORY replicated pins (move-intent
   * from peers, HLC-ordered). The OWNING machine has no LOCAL pin for a stuck move (the pin
   * was set on the lease-holder) — this is how it sees "you are pinned away" and starts the
   * cooperative transfer. ADVISORY only: validated (known+online target) and able to trigger
   * the owner's OWN transfer, never a force-claim. Absent ⇒ local-pin-only (single-machine
   * / un-wired), today's behavior. Each entry is `{preferredMachine, hlc}` for a pinned topic.
   */
  advisoryPins?: () => Map<number, { preferredMachine: string; hlc: HlcTimestamp }>;
  ownership: SessionOwnershipRegistry;
  /** All REGISTERED machines (online and not). [] or [self] → strict no-op. */
  machines: () => ReconcilerMachineView[];
  /**
   * Safe-point check: is the topic's local session mid-turn right now?
   * Busy → defer the cooperative release until idle OR until safePointDeadlineMs
   * has elapsed since the conflict was first observed (the spec's bounded
   * "next safe point": end of turn or T seconds, whichever first).
   */
  isTopicBusy: (sessionKey: string) => boolean;
  /** Journal pairing (§3.3): every landed CAS emits a placement entry. */
  emitPlacement: (sessionKey: string, r: CasResult & { ok: true }, reason: 'reconcile-transfer' | 'reconcile-claim' | 'reconcile-force-claim' | 'reconcile-adopt' | 'reconcile-abort-transfer' | 'stale-owner-release') => void;
  /** A move this machine takes back returns its waiting messages too, as the drain's and the app pool's own
   *  taking back do. Without it nobody types them: they still name the machine that never claimed. */
  restoreDeliveryLedger?: (sessionKey: string, transferEpoch: number, activeEpoch: number) => void;
  /** Fix #3 / Finding N4: how long a `transferring` may sit (from its `timestamp`) before
   *  the owner aborts a transfer toward an unreachable target. Default 120s. */
  transferDeadlineMs?: number;
  /** Pin must be stable this long before the owner acts (flap debounce). */
  debounceMs?: number;
  /** Bounded safe-point wait: after this, transfer even if the session is busy. */
  safePointDeadlineMs?: number;
  /** Owner-death evidence: offline AND lastSeen older than this. */
  deathEvidenceMs?: number;
  /**
   * U4.2 (stale-owner-release) — the evidence-upgraded Case C engine. When
   * ACTIVE (feature resolved on), the engine runs as part of THIS tick (one
   * actor: the reconciler stays the sole takeover authority, spec §2.7.6) and
   * the legacy pin-loop force-claim branch is SUPERSEDED by the engine's
   * evidence bar (which covers pinned AND unpinned topics, lease-holder-only).
   * Absent / inactive ⇒ byte-for-byte today's behavior.
   */
  staleOwnerEngine?: () => StaleOwnerReleaseEngine | null;
  /**
   * U4.2 §2.4 — merged claim-suspension annotations per topic (the replicated
   * `topic-claim-annotation` read). effectivePins() consults this BEFORE
   * adopting or driving a pin: a pin whose HLC is not newer than the live
   * suspension is SUSPENDED (derived state — the pin record is never written);
   * a later operator re-pin (fresh HLC) clears the suspension.
   */
  claimSuspensions?: () => Map<number, { suspended: boolean; hlc: HlcTimestamp }>;
  /**
   * U4.1 §2E (R-r2-2) — the SUSTAINED-online gate for pin-driven actuation
   * toward a machine: Case-A cooperative-transfer initiation and Case-D adopt
   * proceed only when the target has been continuously online for
   * ws13SustainedOnlineMs (anti-flap hysteresis; an offline/flapping pinned
   * target yields `pending`, never a transfer→abort churn loop). Absent ⇒
   * plain-online gating (today's behavior — tests/single-machine unaffected).
   */
  sustainedOnline?: (machineId: string) => boolean;
  /**
   * U4.1 §2E brake (iii): a topic with a LIVE autonomous run defers pin-driven
   * transfers INDEFINITELY as pending — the safe-point deadline override does
   * NOT apply to pin-driven moves, and the consent gate is never auto-confirmed
   * or retried in a loop. Absent ⇒ no autonomous-run signal (today's behavior).
   */
  hasLiveAutonomousRun?: (sessionKey: string) => boolean;
  /** U4.1 §2D pacing: bounded MOVE-INITIATING actions (transfers + adoptions +
   *  force-claims) per tick — a lease flap can never trigger a transfer storm.
   *  Claims and aborts are exempt (they complete/unwind in-flight handoffs).
   *  Default 2 (ws13MaxMovesPerTick). */
  maxMovesPerTick?: number;
  /** U4.1 §2D: desired≠actual persisting past this raises `pinState: diverged`
   *  + ONE deduped attention item per episode. Default 10min (ws13DivergedWindowMs). */
  divergedWindowMs?: number;
  /** U4.1 §2E brake (ii): a pending pin older than this raises ONE deduped
   *  fulfil-or-unpin attention item. Default 24h (ws13PendingPinMaxAgeMs). */
  pendingPinMaxAgeMs?: number;
  /**
   * trustworthy-machine-load D1 — a TRANSIENT move input, separate from pins: topics this
   * machine should shed because it has stayed overloaded (topic → target, episode id).
   * Processed AFTER pins and at lower precedence: a pinned topic is never overload-moved,
   * and an entry is never written to the pin store (no durable pin, no pin-divergence
   * alarm). The proposer drops an entry once ownership lands on the target or it expires.
   * Absent ⇒ no overload moves (today's behavior).
   */
  overloadMoves?: () => ReadonlyArray<{ sessionKey: string; target: string; episodeId: string }>;
  /**
   * Performs an overload move through the owner-side drain, which closes the session
   * and hands over custody. Fire-and-forget: it reports its outcome to the planner.
   * Absent ⇒ no overload move happens: a bare transfer would leave the session running
   * on the overloaded machine with ownership pointing elsewhere.
   */
  drainMove?: (mv: { sessionKey: string; target: string; episodeId: string }, epoch: number) => void;
  /**
   * trustworthy-machine-load D4 — drive in-flight transfers to claim or abort INDEPENDENTLY
   * of pins, so a move outlives its proposal (expiry, restart): each tick the durable
   * registry is scanned for unpinned `transferring` records this machine is party to; the
   * target claims, and the source aborts past the deadline whether or not the target looks
   * online. Read live. Absent / false ⇒ only pinned transfers are driven (today's behavior).
   */
  driveUnpinnedTransfers?: () => boolean;
  /**
   * trustworthy-machine-load D4: whether THIS machine may take on moved work. A target
   * that became overloaded after a move was proposed does not claim it (the source
   * aborts it back after the deadline). Absent ⇒ always claims (today's behavior).
   */
  acceptingMovedWork?: () => boolean;
  /** U4.1 P17 escalation seam (deduped upstream by id). Absent ⇒ no escalation. */
  raiseAttention?: (item: { id: string; title: string; body: string; priority: string; sourceContext: string }) => void;
  now?: () => number;
  logger?: (msg: string) => void;
}

export interface ReconcileTickReport {
  examined: number;
  transfers: number;
  claims: number;
  forceClaims: number;
  adoptions: number;
  /** Fix #3 / Finding N4: a stuck `transferring(self→T)` whose target T went unreachable
   *  past the deadline was aborted back to active(self) — recovery, not a new stall. */
  aborts: number;
  deferredBusy: number;
  deferredDebounce: number;
  deferredNoEvidence: number;
  /** U4.2 named code fix (upgraded by U4.1 R-r2-2 to SUSTAINED-online): a pin
   *  toward an unknown/offline/not-yet-sustained machine defers the cooperative
   *  transfer — `pinState: pending`, zero transfer/abort churn cycles. */
  deferredTargetOffline: number;
  /** U4.1 §2E (iii): pin-driven move deferred indefinitely — live autonomous run. */
  deferredAutonomousRun: number;
  /** U4.1 §2D pacing: move-initiating actions withheld this tick (over ws13MaxMovesPerTick). */
  deferredPaced: number;
  /** Pins on Slack conversations, never acted on: a Slack conversation stays with its connection. */
  skippedSlackPins?: number;
  /** trustworthy-machine-load D1: overload-shed transfers initiated this tick (also counted in `transfers`). */
  overloadTransfers?: number;
  /** trustworthy-machine-load D4: unpinned in-flight transfers claimed / aborted this tick (also counted in claims/aborts). */
  unpinnedClaims?: number;
  unpinnedAborts?: number;
  dryRun: boolean;
  skipped?: 'disabled' | 'single-machine' | 'self-id-unresolved';
}

/**
 * U4.1 §2D — the verified pin actuation state on the placement read
 * (docs/specs/u4-1-pin-persistence.md; joint enum with U4.2 §2.4, R-r3-4).
 * `suspended-pending-owner-return` is derived from U4.2's replicated
 * `topic-claim-annotation` via the ONE comparison authority
 * (`claimSuspensionExcludesPin`); readers MUST tolerate it from day one.
 */
export type PinState = 'actuated' | 'pending' | 'diverged' | 'suspended-pending-owner-return';

export interface PinStateReport {
  pinned: boolean;
  preferredMachine?: string;
  pinState?: PinState;
  /** The winning pin record's HLC PHYSICAL component (R-r2) — never a separate
   *  wall-clock read, so the displayed hold-start can never disagree with the
   *  ordering authority. */
  pinHeldSince?: number;
  /** Named honesty for `pending` (e.g. the pinned machine's offline status). */
  pendingReason?: string;
}

/** Read-only per-topic decision explanation (Observable Intelligence): what the
 *  reconciler WOULD do for one topic right now, and why — for live debugging a
 *  stuck convergence without acting. Produced by OwnershipReconciler.explainTopic. */
export type ReconcileDecision =
  | 'no-pin' | 'converged' | 'claim' | 'await-other-claim' | 'adopt' | 'transfer'
  | 'deferred-debounce' | 'deferred-busy' | 'force-claim' | 'deferred-no-evidence'
  | 'deferred-target-offline' | 'abort-transfer' | 'not-my-move' | 'skipped';

export interface TopicReconcileExplanation {
  sessionKey: string;
  self: string;
  machinesCount: number;
  pinned?: boolean;
  preferredMachine?: string;
  owner?: string | null;
  status?: string | null;
  decision: ReconcileDecision;
  reason: string;
}

const DEFAULT_DEBOUNCE_MS = 30_000;
/** WS1.2 drain-grace: hold the transferring-to-me claim back long enough for a
 *  LIVE owner's bounded drain (SessionDrainRunner) to finish and land the claim
 *  itself — the reconciler claim is the BACKSTOP for an owner that died
 *  mid-drain, never the front-runner that releases the inbound barrier before
 *  the old session reached its turn boundary. Mirrors
 *  DEFAULT_DRAIN_CLAIM_GRACE_MS (drain bound 30s + 15s close/CAS slack). */
const DEFAULT_DRAIN_CLAIM_GRACE_MS = 45_000;
const DEFAULT_SAFE_POINT_DEADLINE_MS = 120_000;
const DEFAULT_DEATH_EVIDENCE_MS = 180_000;
/** Fix #3 / Finding N4: how long a `transferring` may sit before the owner aborts a
 *  transfer toward an unreachable target (the convergence deadline). */
const DEFAULT_TRANSFER_DEADLINE_MS = 120_000;
/** U4.1 §2.G ws13MaxMovesPerTick default: bounded move-initiations per tick. */
const DEFAULT_MAX_MOVES_PER_TICK = 2;
/** U4.1 §2.G ws13DivergedWindowMs default: 10min (20 ticks) of persistent
 *  desired≠actual before `diverged` + its attention item. */
const DEFAULT_DIVERGED_WINDOW_MS = 600_000;
/** U4.1 §2.G ws13PendingPinMaxAgeMs default: 24h before the fulfil-or-unpin item. */
const DEFAULT_PENDING_PIN_MAX_AGE_MS = 86_400_000;

export class OwnershipReconciler {
  private readonly d: OwnershipReconcilerDeps;
  /** First time we observed each topic's CURRENT conflict (cleared on convergence). */
  private readonly conflictSince = new Map<string, number>();
  /** trustworthy-machine-load D1: topic → overload episode already transferred (one transfer per topic per episode). */
  private readonly overloadTransferred = new Map<string, string>();
  /** Observability (Observable Intelligence): the most recent tick's report + when. */
  private lastReport: ReconcileTickReport | null = null;
  private lastTickAtMs = 0;

  constructor(deps: OwnershipReconcilerDeps) {
    this.d = deps;
  }

  /** Stamp the last-tick observability state and return the report (single funnel
   *  for every tick() exit so the status readout is never stale on an early return). */
  private finish(report: ReconcileTickReport): ReconcileTickReport {
    this.lastReport = report;
    this.lastTickAtMs = this.now();
    return report;
  }

  private now(): number {
    return (this.d.now ?? Date.now)();
  }
  private log(msg: string): void {
    try { this.d.logger?.(`[OwnershipReconciler] ${msg}`); } catch { /* observability never gates */ }
  }

  /** The local pin's skew-proof HLC: its stored `hlc` (Fix #2), else a fallback derived
   *  from `updatedAt` (the migration for pre-Fix-#2 pins). */
  private deriveLocalPinHlc(pin: TopicPin): HlcTimestamp {
    if (pin.hlc) return pin.hlc;
    return { physical: Date.parse(pin.updatedAt) || 0, logical: 0, node: this.d.selfMachineId() ?? '' };
  }

  /**
   * The EFFECTIVE pin per topic = the union of LOCAL pins (authoritative on the machine
   * that set them) and ADVISORY replicated pins (the move-intent the OWNER receives),
   * resolved by HLC precedence (Finding N3): a stale LOCAL self-pin must never mask a
   * FRESHER replicated move-intent. With no advisory dep this is exactly the local pins
   * (today's behavior). A replicated pin is ADVISORY — it only ever yields a `preferredMachine`
   * the owner cooperatively transfers toward; the force-claim path never reads it.
   */
  private effectivePins(): Record<string, TopicPin> {
    // U4.2 §2.4: the claim-suspension read applies to LOCAL pins too — a
    // suspension must hold even when no advisory pins exist, or the local
    // reconciler would fight a stale-owner claim.
    return this.applyClaimSuspensions(this.effectivePinsRaw());
  }

  /** The union WITHOUT the suspension filter — pinStateOf() needs to SEE a
   *  suspended pin (to report `suspended-pending-owner-return`) that tick()
   *  must never ACT on (U4.1 §2D / U4.2 §2.4 composition).
   *  `includeOfflineAdvisory` (READ surfaces only): the known-and-online
   *  advisory filter protects ACTUATION; the placement READ still wants to
   *  report an offline-target advisory pin honestly as `pending`. */
  private effectivePinsRaw(includeOfflineAdvisory = false): Record<string, TopicPin> {
    const ps = this.d.pinStore();
    const local = ps ? ps.all() : {}; // null until _topicPinStore resolves at boot → no pins (natural no-op)
    const advisory = this.d.advisoryPins?.();
    if (!advisory || advisory.size === 0) return local;
    // Validate PRIMARY = membership/liveness (skew-proof): only act on a replicated pin
    // whose target is a KNOWN and currently-ONLINE machine (Findings N2/SE4/AD5). A stale
    // advisory pointing at a departed/offline machine must NOT trigger a transfer.
    const online = new Set(this.d.machines().filter((m) => m.online).map((m) => m.machineId));
    const out: Record<string, TopicPin> = { ...local };
    for (const [topic, adv] of advisory) {
      if (!includeOfflineAdvisory && !online.has(adv.preferredMachine)) continue; // unknown/offline target → ignore advisory (actuation)
      const key = String(topic);
      const localPin = local[key];
      const advPin: TopicPin = { preferredMachine: adv.preferredMachine, pinned: true, updatedAt: new Date(adv.hlc.physical).toISOString(), hlc: adv.hlc };
      if (!localPin || !localPin.pinned) {
        out[key] = advPin; // no authoritative local pin → advisory move-intent IS the effective pin
      } else if (compareHlc(adv.hlc, this.deriveLocalPinHlc(localPin)) > 0) {
        out[key] = advPin; // replicated intent is newer (HLC) → it wins (N3)
      }
    }
    return out;
  }

  /**
   * U4.2 §2.4 — a stale-owner claim SUSPENDS the topic's pin (derived at read
   * time from the replicated `topic-claim-annotation`; the pin record is never
   * written). A pin whose HLC is NOT strictly newer than the live suspension is
   * excluded here, so the reconciler never fights the claim (no claim/transfer-
   * back oscillation). A later operator re-pin carries a fresher HLC and WINS —
   * the operator's newer statement clears the suspension.
   */
  private applyClaimSuspensions(pins: Record<string, TopicPin>): Record<string, TopicPin> {
    const suspensions = this.d.claimSuspensions?.();
    if (!suspensions || suspensions.size === 0) return pins;
    const out: Record<string, TopicPin> = {};
    for (const [key, pin] of Object.entries(pins)) {
      const s = suspensions.get(Number(key));
      // ONE comparison authority (shared with the closeout veto wiring).
      if (claimSuspensionExcludesPin(pin.hlc ?? this.deriveLocalPinHlc(pin), s)) {
        continue; // suspended-pending-owner-return
      }
      out[key] = pin;
    }
    return out;
  }

  /**
   * One reconcile pass. Deterministic over local state; bounded by the number
   * of pinned topics. Safe to call on any cadence.
   */
  tick(): ReconcileTickReport {
    const report: ReconcileTickReport = {
      examined: 0, transfers: 0, claims: 0, forceClaims: 0, adoptions: 0, aborts: 0,
      deferredBusy: 0, deferredDebounce: 0, deferredNoEvidence: 0, deferredTargetOffline: 0,
      deferredAutonomousRun: 0, deferredPaced: 0,
      dryRun: this.d.dryRun(),
    };
    // U4.2 — the stale-owner-release engine rides THIS tick (one actor: the
    // reconciler stays the sole takeover authority) but gates INDEPENDENTLY:
    // its evidence pass runs whenever its own feature resolves active, even if
    // the pin-reconcile layer (ws13Reconcile) is disabled. All engine gates
    // (≥2 machines, self id, lease-holder for claims) live inside the engine.
    const runStaleOwnerPass = () => {
      const engine = this.d.staleOwnerEngine?.() ?? null;
      if (!engine || !engine.isActive()) return;
      try {
        engine.tick();
      } catch (err) {
        this.log(`stale-owner pass error: ${err instanceof Error ? err.message : String(err)}`);
      }
    };
    if (!this.d.enabled()) {
      report.skipped = 'disabled';
      runStaleOwnerPass();
      return this.finish(report);
    }
    const machines = this.d.machines();
    if (machines.length < 2) {
      // Spec invariant 6: single-machine strict no-op — no machinery entered.
      // (The engine is also a strict single-machine no-op — nothing to run.)
      report.skipped = 'single-machine';
      return this.finish(report);
    }
    const now = this.now();
    const self = this.d.selfMachineId();
    if (!self) {
      // The mesh id has not resolved yet (early boot). Strict no-op until it does — the
      // FSM decisions are all relative to "self", so acting without it would be unsound.
      report.skipped = 'self-id-unresolved';
      return this.finish(report);
    }
    const byId = new Map(machines.map((m) => [m.machineId, m]));
    const staleOwnerActive = !!(this.d.staleOwnerEngine?.()?.isActive());
    // U4.1 §2D pacing: bounded MOVE-INITIATING actions per tick (transfers +
    // adoptions + force-claims); a lease flap can never trigger a transfer storm.
    const maxMoves = Math.max(1, this.d.maxMovesPerTick ?? DEFAULT_MAX_MOVES_PER_TICK);
    const movesInitiated = () => report.transfers + report.adoptions + report.forceClaims;
    // U4.1 §2E (R-r2-2): sustained-online gate for pin-driven actuation toward a
    // machine. Absent dep ⇒ plain online (today's behavior).
    const targetActuationOk = (view: ReconcilerMachineView | undefined, machineId: string): boolean => {
      if (!view || !view.online) return false;
      const gate = this.d.sustainedOnline;
      if (!gate) return true;
      try { return gate(machineId); } catch { return true; /* @silent-fallback-ok — a broken hysteresis signal degrades to plain-online (today's behavior), never wedges convergence */ }
    };
    const pinnedSeenThisTick = new Set<string>();

    for (const [sessionKey, pin] of Object.entries(this.effectivePins())) {
      if (!pin.pinned || !pin.preferredMachine) continue;
      // app-conversations-in-the-pool §2.2: an app conversation moves only by a completed drain or the
      // operator's "bring it back here". A leftover pin on one is never acted on.
      if (isAppOwnershipKey(sessionKey)) continue;
      // slack-conversations-stay-with-connection §2.1: a pin left on a Slack conversation (from a move
      // tried before this fix, or replicated from an older machine) never moves it. No case below may
      // transfer, claim or adopt it: nothing would close the old session, and two would answer.
      if (isSlackConversationKey(sessionKey)) {
        report.skippedSlackPins = (report.skippedSlackPins ?? 0) + 1;
        continue;
      }
      pinnedSeenThisTick.add(sessionKey);
      const rec = this.d.ownership.read(sessionKey);
      const owner = rec && rec.status !== 'released' ? rec.ownerMachineId : null;
      if (owner === pin.preferredMachine && rec?.status === 'active') {
        this.conflictSince.delete(sessionKey);
        this.closePinEpisodes(sessionKey);
        continue; // converged
      }
      report.examined++;
      this.escalatePinDivergence(sessionKey, pin, now);
      if (!this.conflictSince.has(sessionKey)) this.conflictSince.set(sessionKey, now);
      const since = this.conflictSince.get(sessionKey)!;

      // ── Case B: a transfer is mid-flight TO ME → claim (completes the handoff).
      // WS1.2 drain-grace: a FRESH drain-flow transferring record
      // (drainInFlight) means the owner's SessionDrainRunner is still running
      // — it lands the claim itself at drain completion. The reconciler claims
      // only past the grace (the owner died mid-drain). Reconciler-cooperative
      // transfers (no flag) claim promptly — the owner already waited for a
      // safe point before transferring.
      if (rec?.status === 'transferring' && rec.transferTo === self) {
        if (rec.drainInFlight === true && now - (rec.timestamp ?? 0) < DEFAULT_DRAIN_CLAIM_GRACE_MS) {
          report.deferredBusy++;
          continue;
        }
        this.act(report, 'claims', sessionKey, { type: 'claim', machineId: self }, 'reconcile-claim');
        continue;
      }
      if (rec?.status === 'transferring') {
        // ── N4 recovery: I am the draining SOURCE and my transfer TARGET went
        // unreachable past the deadline → abort-transfer back to active(self), so a
        // dead-target handoff self-heals instead of freezing the topic (the "don't
        // trade one stuck-state for another" finding). Owner-only by FSM construction.
        if (owner === self && rec.transferTo && rec.transferTo !== self) {
          const targetView = byId.get(rec.transferTo);
          const targetUnreachable = !targetView || !targetView.online;
          const pastDeadline = now - (rec.timestamp ?? now) >= (this.d.transferDeadlineMs ?? DEFAULT_TRANSFER_DEADLINE_MS);
          if (targetUnreachable && pastDeadline) {
            this.act(report, 'aborts', sessionKey, { type: 'abort-transfer', machineId: self }, 'reconcile-abort-transfer');
            continue;
          }
        }
        continue; // still in flight / someone else's claim to make
      }

      // ── Case D: no live record and the pin names ME → adopt (place→claim).
      if ((!rec || rec.status === 'released') && pin.preferredMachine === self) {
        // U4.1 §2E (i): fulfilment on return requires SUSTAINED online — a
        // flapping machine must not grab its pinned topics on each blink.
        if (!targetActuationOk(byId.get(self), self)) {
          report.deferredTargetOffline++;
          continue;
        }
        if (movesInitiated() >= maxMoves) {
          report.deferredPaced++;
          continue;
        }
        const placed = this.act(report, 'adoptions', sessionKey, { type: 'place', machineId: self }, 'reconcile-adopt');
        if (placed) this.act(report, 'adoptions', sessionKey, { type: 'claim', machineId: self }, 'reconcile-adopt', /*countOnce*/ true);
        continue;
      }
      if (!rec || rec.status === 'released') continue;

      // From here the record is active with owner ≠ pin target.
      // ── Case A: I am the live owner → cooperative transfer at a safe point.
      if (owner === self) {
        // Flap debounce: the pin must be stable before the owner gives up custody.
        const pinAgeMs = now - Date.parse(pin.updatedAt);
        if (Number.isFinite(pinAgeMs) && pinAgeMs < (this.d.debounceMs ?? DEFAULT_DEBOUNCE_MS)) {
          report.deferredDebounce++;
          continue;
        }
        // U4.2 named code fix, upgraded by U4.1 R-r2-2: LOCAL pins in the
        // cooperative path gain the SUSTAINED-online gate the advisory pins'
        // online filter foreshadowed — never start a transfer toward an
        // unknown/offline/just-flapped-on machine (the N4 abort would only
        // have to unwind it ~every 2.5min, forever, silently). The pin stays
        // QUEUED (`pinState: pending`), never re-routed.
        const targetView = byId.get(pin.preferredMachine);
        if (!targetActuationOk(targetView, pin.preferredMachine)) {
          report.deferredTargetOffline++;
          continue;
        }
        // U4.1 §2E (iii): a LIVE autonomous run defers a pin-driven move
        // INDEFINITELY as pending — the safe-point deadline override does NOT
        // apply, and the consent gate is never auto-confirmed. The aged-pending
        // attention item (brake ii) is the bounded escape, not a forced move.
        if (this.d.hasLiveAutonomousRun) {
          let live = false;
          try { live = this.d.hasLiveAutonomousRun(sessionKey); } catch { live = false; /* @silent-fallback-ok — an unreadable run registry reads as no live run; the busy/safe-point gates below still apply */ }
          if (live) {
            report.deferredAutonomousRun++;
            continue;
          }
        }
        // Bounded safe point: wait for idle, but never past the deadline.
        const busy = this.d.isTopicBusy(sessionKey);
        const pastDeadline = now - since >= (this.d.safePointDeadlineMs ?? DEFAULT_SAFE_POINT_DEADLINE_MS);
        if (busy && !pastDeadline) {
          report.deferredBusy++;
          continue;
        }
        if (movesInitiated() >= maxMoves) {
          report.deferredPaced++;
          continue;
        }
        this.act(report, 'transfers', sessionKey, { type: 'transfer', to: pin.preferredMachine }, 'reconcile-transfer');
        continue;
      }

      // ── Case C: the pin names ME but a DEAD machine holds the record → force.
      if (pin.preferredMachine === self) {
        if (staleOwnerActive) {
          // U4.2: the evidence-upgraded engine SUPERSEDES the legacy pin-based
          // force-claim (it covers pinned AND unpinned topics with the full
          // §2.2 evidence bar, lease-holder-only). The legacy weaker bar must
          // not race it — this branch defers to the engine pass below.
          report.deferredNoEvidence++;
          continue;
        }
        const ownerView = owner ? byId.get(owner) : undefined;
        const ownerProvablyDead = !!ownerView
          && !ownerView.online
          && (now - ownerView.lastSeenMs) >= (this.d.deathEvidenceMs ?? DEFAULT_DEATH_EVIDENCE_MS);
        // Owner not even REGISTERED → it cannot heartbeat or hold a lease here;
        // treat as dead only with the same age discipline (no view = no liveness
        // proof; lastSeenMs 0 satisfies the age bound trivially, which is right:
        // a machine the pool has never seen cannot be the live owner).
        const ownerUnknown = !!owner && !ownerView;
        // Quorum (Phase C — N machines): act only from the majority partition.
        // total ≤ 2 degrades to "the surviving machine proceeds against a
        // provably dark peer" (majority-of-2 cannot lose a member; documented).
        const online = machines.filter((m) => m.online).length;
        const inQuorum = machines.length <= 2 || online * 2 > machines.length;
        if ((ownerProvablyDead || ownerUnknown) && inQuorum) {
          if (movesInitiated() >= maxMoves) {
            report.deferredPaced++;
            continue;
          }
          this.act(report, 'forceClaims', sessionKey, { type: 'force-claim', machineId: self }, 'reconcile-force-claim');
        } else {
          // Alive (or merely slow / unproven) owner: its own reconciler runs
          // Case A. We surface the pending state and wait — never steal.
          report.deferredNoEvidence++;
        }
        continue;
      }
      // Neither owner nor pin target: not my move this tick.
    }
    // ── trustworthy-machine-load D1: overload moves (transient, lower precedence than pins).
    const moves = (() => {
      try { return this.d.overloadMoves?.() ?? []; } catch { return []; /* @silent-fallback-ok — a broken proposer yields no overload moves this tick; pins are unaffected */ }
    })();
    for (const mv of moves) {
      if (pinnedSeenThisTick.has(mv.sessionKey)) continue; // a pinned topic is never overload-moved
      // One transfer per topic per overload episode at the ACTUATOR: a transfer that the
      // target did not claim is aborted back, and must not be re-initiated from the same
      // proposal (that would loop transfer → abort every deadline).
      if (this.overloadTransferred.get(mv.sessionKey) === mv.episodeId) continue;
      if (!mv.target || mv.target === self) continue;
      const rec = this.d.ownership.read(mv.sessionKey);
      if (!rec || rec.status !== 'active' || rec.ownerMachineId !== self) continue; // only the live owner sheds
      if (!targetActuationOk(byId.get(mv.target), mv.target)) { report.deferredTargetOffline++; continue; }
      if (this.d.hasLiveAutonomousRun) {
        let live = false;
        try { live = this.d.hasLiveAutonomousRun(mv.sessionKey); } catch { live = false; /* @silent-fallback-ok — unreadable run registry reads as no live run; the busy gate below still applies */ }
        if (live) { report.deferredAutonomousRun++; continue; }
      }
      // No safe-point deadline override for an overload move: wait for idle.
      if (this.d.isTopicBusy(mv.sessionKey)) { report.deferredBusy++; continue; }
      if (movesInitiated() >= maxMoves) { report.deferredPaced++; continue; }
      if (!this.d.drainMove) continue;
      let reconcileDryRun = true;
      try { reconcileDryRun = this.d.dryRun(); } catch { reconcileDryRun = true; /* @silent-fallback-ok — an unreadable gate reads as dry-run: nothing moves */ }
      if (reconcileDryRun) continue;
      this.overloadTransferred.set(mv.sessionKey, mv.episodeId);
      if (this.overloadTransferred.size > 1000) this.overloadTransferred.delete(this.overloadTransferred.keys().next().value as string);
      report.transfers += 1;
      report.overloadTransfers = (report.overloadTransfers ?? 0) + 1;
      this.log(`overload-shed drain ${mv.sessionKey} → ${mv.target} (episode ${mv.episodeId})`);
      try { this.d.drainMove(mv, rec.ownershipEpoch); }
      catch (err) { this.log(`overload-shed drain failed to start for ${mv.sessionKey}: ${err instanceof Error ? err.message : String(err)}`); }
    }

    // ── trustworthy-machine-load D4: drive UNPINNED in-flight transfers (a started move
    // outlives its proposal). Pinned records are already driven by the loop above.
    let driveUnpinned = false;
    try { driveUnpinned = this.d.driveUnpinnedTransfers?.() === true; } catch { driveUnpinned = false; /* @silent-fallback-ok — unreadable flag keeps today's pin-only behavior */ }
    // A drain-flow record is always driven, whatever the shed's dry-run says, so flipping
    // that switch mid-move cannot strand a topic in `transferring`.
    {
      const deadline = this.d.transferDeadlineMs ?? DEFAULT_TRANSFER_DEADLINE_MS;
      let all: ReturnType<SessionOwnershipRegistry['all']> = [];
      try { all = this.d.ownership.all(); } catch { all = []; /* @silent-fallback-ok — an unreadable registry drives nothing this tick; the next tick retries */ }
      for (const rec of all) {
        if (rec.status !== 'transferring' || pinnedSeenThisTick.has(rec.sessionKey)) continue;
        // app-conversations-in-the-pool §2.5: a `transferring` app record is resolved by its own owner.
        if (isAppOwnershipKey(rec.sessionKey)) continue;
        // slack-conversations-stay-with-connection §2.1: a Slack conversation caught mid-transfer (an
        // older owner's move, or one in flight at upgrade) is never claimed elsewhere — its owner takes
        // it back at once, whatever the flags, so it is neither split nor left queuing in `transferring`.
        if (isSlackConversationKey(rec.sessionKey)) {
          if (rec.ownerMachineId === self && rec.transferTo && rec.transferTo !== self) {
            this.act(report, 'aborts', rec.sessionKey, { type: 'abort-transfer', machineId: self }, 'reconcile-abort-transfer');
          }
          continue;
        }
        if (!driveUnpinned && rec.drainInFlight !== true) continue;
        const age = now - (rec.timestamp ?? 0); // same fallback as the pinned path
        if (rec.transferTo === self) {
          let accepting = true;
          try { accepting = this.d.acceptingMovedWork?.() !== false; } catch { accepting = true; /* @silent-fallback-ok — unreadable admission reads as accepting (today's behavior); the source's deadline still bounds the move */ }
          if (!accepting) { report.deferredBusy++; continue; }
          if (rec.drainInFlight === true && age < DEFAULT_DRAIN_CLAIM_GRACE_MS) { report.deferredBusy++; continue; }
          const before = report.claims;
          this.act(report, 'claims', rec.sessionKey, { type: 'claim', machineId: self }, 'reconcile-claim');
          if (report.claims > before) report.unpinnedClaims = (report.unpinnedClaims ?? 0) + 1;
          continue;
        }
        if (rec.ownerMachineId === self && rec.transferTo && rec.transferTo !== self) {
          // A drain-flow transfer gets its drain grace on top of the deadline.
          const limit = deadline + (rec.drainInFlight === true ? DEFAULT_DRAIN_CLAIM_GRACE_MS : 0);
          if (age < limit) continue;
          // The deadline applies whether or not the target looks online (D4): a live target
          // that has not claimed by now is aborted the same way as an unreachable one.
          const before = report.aborts;
          this.act(report, 'aborts', rec.sessionKey, { type: 'abort-transfer', machineId: self }, 'reconcile-abort-transfer');
          if (report.aborts > before) report.unpinnedAborts = (report.unpinnedAborts ?? 0) + 1;
        }
      }
    }

    // U4.1 §2D/§2E episode boundaries: a pin that vanished (cleared/tombstoned)
    // closes its open attention episodes — a re-pin later opens a NEW episode.
    for (const key of [...this.divergedEpisodes]) {
      if (!pinnedSeenThisTick.has(key)) this.divergedEpisodes.delete(key);
    }
    for (const key of [...this.agedPendingEpisodes]) {
      if (!pinnedSeenThisTick.has(key)) this.agedPendingEpisodes.delete(key);
    }
    // The conflict clock resets with the episode too: a topic whose pin was
    // cleared must not carry the OLD episode's divergence age into a later
    // re-pin (it would classify `diverged` instantly instead of earning a
    // fresh ws13DivergedWindowMs). conflictSince is only ever populated for
    // pinned topics inside this loop, so pruning unseen keys is sound.
    for (const key of [...this.conflictSince.keys()]) {
      if (!pinnedSeenThisTick.has(key)) this.conflictSince.delete(key);
    }
    // U4.2 — the stale-owner evidence pass (claims for provably-dead owners,
    // pinned AND unpinned; ambiguity escalation on any quorum member).
    runStaleOwnerPass();
    return this.finish(report);
  }

  // ── U4.1 §2D/§2E — P17 escalation (one deduped item per EPISODE, never per tick) ──

  /** Open attention episodes (a flap WITHIN an open episode never re-raises). */
  private readonly divergedEpisodes = new Set<string>();
  private readonly agedPendingEpisodes = new Set<string>();

  /** Convergence (or pin removal) closes both episodes for the topic. */
  private closePinEpisodes(sessionKey: string): void {
    this.divergedEpisodes.delete(sessionKey);
    this.agedPendingEpisodes.delete(sessionKey);
  }

  /**
   * Raise the two U4.1 attention items for a topic currently in desired≠actual
   * conflict: `u41:pin-diverged:<topicId>` when the conflict has persisted past
   * ws13DivergedWindowMs (declarative intent with no controller escalation is a
   * wish), and `u41:pin-pending-aged:<topicId>` when the pin itself has sat
   * unfulfilled past ws13PendingPinMaxAgeMs (fulfil-or-unpin — covers the
   * decommissioned/rebuilt-machineId case AND the owner-side offline-target
   * pending, R-r2-2). Both are once-per-episode; the attention store dedupes by
   * id as the backstop.
   */
  private escalatePinDivergence(sessionKey: string, pin: TopicPin, now: number): void {
    const raise = this.d.raiseAttention;
    if (!raise) return;
    const since = this.conflictSince.get(sessionKey) ?? now;
    const divergedWindow = this.d.divergedWindowMs ?? DEFAULT_DIVERGED_WINDOW_MS;
    if (now - since >= divergedWindow && !this.divergedEpisodes.has(sessionKey)) {
      this.divergedEpisodes.add(sessionKey);
      try {
        raise({
          id: `u41:pin-diverged:${sessionKey}`,
          title: `${TopicRef(sessionKey)} placement diverged from its pin`,
          body: `${TopicRef(sessionKey)} is pinned to ${pin.preferredMachine} but has been running elsewhere for over ${Math.round(divergedWindow / 60000)} minutes. The reconciler keeps converging it; if this persists, the pinned machine may be refusing the topic — check GET /pool/placement?topic=${sessionKey} and GET /pool/reconciler?topic=${sessionKey}.`,
          priority: 'medium',
          sourceContext: 'ws13-pin-persistence',
        });
      } catch { /* escalation is observability — never gates the tick */ }
    }
    const pinAge = now - this.deriveLocalPinHlc(pin).physical;
    const maxPendingAge = this.d.pendingPinMaxAgeMs ?? DEFAULT_PENDING_PIN_MAX_AGE_MS;
    if (pinAge >= maxPendingAge && !this.agedPendingEpisodes.has(sessionKey)) {
      this.agedPendingEpisodes.add(sessionKey);
      try {
        raise({
          id: `u41:pin-pending-aged:${sessionKey}`,
          title: `${TopicRef(sessionKey)}'s pin has waited ${Math.round(pinAge / 3600000)}h unfulfilled`,
          body: `${TopicRef(sessionKey)} is pinned to ${pin.preferredMachine} but the pin has not been fulfilled for over ${Math.round(maxPendingAge / 3600000)} hours (the machine may be offline, decommissioned, or the topic is deferring on live work). Fulfil it (bring ${pin.preferredMachine} back / free the topic) or unpin via POST /pool/unpin {"topic":${JSON.stringify(sessionKey)}}.`,
          priority: 'medium',
          sourceContext: 'ws13-pin-persistence',
        });
      } catch { /* escalation is observability — never gates the tick */ }
    }
  }

  /**
   * U4.2 — the engine's single CAS funnel (one actor, §2.7.6). Stamps the
   * EXTENDED nonce grammar `${self}:stale-owner-release:${sessionKey}:${episodeId}:${now}`
   * (§2.7.5 — visible in the decision trace + reap-log) and pairs the landed
   * CAS with a placement emission exactly like every other reconciler action.
   */
  actStaleOwnerForceClaim(sessionKey: string, episodeId: string): boolean {
    const self = this.d.selfMachineId() ?? '';
    const r = this.d.ownership.cas(
      { type: 'force-claim', machineId: self },
      {
        sessionKey,
        sender: self,
        nonce: `${self}:stale-owner-release:${sessionKey}:${episodeId}:${this.now()}`,
      },
    );
    if (r.ok) {
      this.log(`stale-owner-release force-claim landed for ${sessionKey} (episode ${episodeId}, epoch ${r.record.ownershipEpoch})`);
      try { this.d.emitPlacement(sessionKey, r, 'stale-owner-release'); } catch { /* @silent-fallback-ok — §3.3 journal pairing is observability; a failed emission must never endanger or roll back the landed CAS */ }
      this.conflictSince.delete(sessionKey);
      return true;
    }
    this.log(`stale-owner-release force-claim rejected for ${sessionKey} (${'reason' in r ? r.reason : 'unknown'})`);
    return false;
  }

  private act(
    report: ReconcileTickReport,
    counter: 'transfers' | 'claims' | 'forceClaims' | 'adoptions' | 'aborts',
    sessionKey: string,
    action: Parameters<SessionOwnershipRegistry['cas']>[0],
    reason: 'reconcile-transfer' | 'reconcile-claim' | 'reconcile-force-claim' | 'reconcile-adopt' | 'reconcile-abort-transfer',
    countOnce = false,
  ): boolean {
    if (this.d.dryRun()) {
      this.log(`DRY-RUN would ${action.type} ${sessionKey} (${reason})`);
      // A would-act repeats every tick until the pin converges: one row per topic and step per hour.
      featureEvidence.recordAtMostEvery('multiMachine.seamlessness.ws13Reconcile', `${sessionKey}|${action.type}|${reason}`, 60 * 60_000, { kind: 'fired', reason: `would ${action.type} (${reason})`, context: { topic: sessionKey, action: action.type, step: reason, dryRun: true } });
      if (!countOnce) report[counter]++;
      return false; // dry-run never lands a CAS, so chained steps stop here
    }
    const self = this.d.selfMachineId() ?? '';
    const r = this.d.ownership.cas(action, {
      sessionKey,
      sender: self,
      nonce: `${self}:${reason}:${sessionKey}:${this.now()}`,
    });
    if (r.ok) {
      if (!countOnce) report[counter]++;
      this.log(`${action.type} landed for ${sessionKey} (${reason}, epoch ${r.record.ownershipEpoch})`);
      featureEvidence.record('multiMachine.seamlessness.ws13Reconcile', { kind: 'fired', reason: `${action.type} landed (${reason})`, context: { topic: sessionKey, action: action.type, step: reason, epoch: r.record.ownershipEpoch, dryRun: false } });
      if (action.type === 'abort-transfer') {
        const activeEpoch = r.record.ownershipEpoch;
        try { this.d.restoreDeliveryLedger?.(sessionKey, activeEpoch - 1, activeEpoch); }
        catch (err) { this.log(`waiting messages of ${sessionKey} not reopened: ${err instanceof Error ? err.message : String(err)}`); } // @silent-fallback-ok — logged; as after the drain's own taking back, they stay fenced
      }
      try { this.d.emitPlacement(sessionKey, r, reason); } catch { /* §3.3 pairing is observability — never endangers the CAS */ }
      this.conflictSince.delete(sessionKey);
      return true;
    }
    this.log(`${action.type} rejected for ${sessionKey} (${'reason' in r ? r.reason : 'unknown'}) — will re-evaluate next tick`);
    featureEvidence.recordAtMostEvery('multiMachine.seamlessness.ws13Reconcile', `rejected|${sessionKey}|${action.type}`, 60 * 60_000, { kind: 'error', reason: `${action.type} refused (${'reason' in r ? r.reason : 'unknown'})`, context: { topic: sessionKey, action: action.type, step: reason, code: 'reason' in r ? String(r.reason) : 'unknown', dryRun: false } });
    return false;
  }

  /**
   * Read-only diagnostic: what the reconciler decides for ONE topic right now, and
   * WHY — without acting. A documented mirror of tick()'s decision tree (kept in
   * lock-step by parity unit tests). Answers "why is topic N not converging?" live —
   * the exact gap that left the cross-machine stuck-move bug a black box (2026-06-30).
   */
  explainTopic(sessionKey: string): TopicReconcileExplanation {
    const self = this.d.selfMachineId() ?? '(mesh id unresolved)';
    const machines = this.d.machines();
    const base = { sessionKey, self, machinesCount: machines.length };
    if (!this.d.enabled()) return { ...base, decision: 'skipped', reason: 'reconciler disabled' };
    if (machines.length < 2) return { ...base, decision: 'skipped', reason: 'single-machine (machines() < 2)' };
    const pin = this.effectivePins()[sessionKey];
    if (!pin || !pin.pinned || !pin.preferredMachine) {
      return { ...base, decision: 'no-pin', reason: "no pinned preferredMachine (local or advisory replicated) for this topic" };
    }
    const rec = this.d.ownership.read(sessionKey);
    const owner = rec && rec.status !== 'released' ? rec.ownerMachineId : null;
    const ctx = { ...base, pinned: true as const, preferredMachine: pin.preferredMachine, owner, status: rec?.status ?? null };
    if (owner === pin.preferredMachine && rec?.status === 'active') {
      return { ...ctx, decision: 'converged', reason: 'owner == pin target and active' };
    }
    if (rec?.status === 'transferring' && rec.transferTo === self) {
      return { ...ctx, decision: 'claim', reason: 'transferring to me → would claim (completes handoff)' };
    }
    if (rec?.status === 'transferring') {
      const now0 = this.now();
      if (owner === self && rec.transferTo && rec.transferTo !== self) {
        const tv = machines.find((m) => m.machineId === rec.transferTo);
        const unreachable = !tv || !tv.online;
        const past = now0 - (rec.timestamp ?? now0) >= (this.d.transferDeadlineMs ?? DEFAULT_TRANSFER_DEADLINE_MS);
        if (unreachable && past) {
          return { ...ctx, decision: 'abort-transfer', reason: `transfer target ${rec.transferTo} unreachable past deadline → would abort back to active(self)` };
        }
      }
      return { ...ctx, decision: 'await-other-claim', reason: `transferring to ${rec.transferTo ?? '?'} — that machine claims` };
    }
    const sustainedOk = (machineId: string): boolean => {
      if (!this.d.sustainedOnline) return true;
      try { return this.d.sustainedOnline(machineId); } catch { return true; }
    };
    if ((!rec || rec.status === 'released') && pin.preferredMachine === self) {
      const selfView = machines.find((m) => m.machineId === self);
      if (!selfView || !selfView.online || !sustainedOk(self)) {
        return { ...ctx, decision: 'deferred-target-offline', reason: 'pin names me but I have not been sustained-online yet (U4.1 §2E fulfilment hysteresis)' };
      }
      return { ...ctx, decision: 'adopt', reason: 'no live record + pin names me → would place→claim' };
    }
    if (!rec || rec.status === 'released') {
      return { ...ctx, decision: 'not-my-move', reason: 'no live record + pin names another machine' };
    }
    const now = this.now();
    if (owner === self) {
      const pinAgeMs = now - Date.parse(pin.updatedAt);
      const debounceMs = this.d.debounceMs ?? DEFAULT_DEBOUNCE_MS;
      if (Number.isFinite(pinAgeMs) && pinAgeMs < debounceMs) {
        return { ...ctx, decision: 'deferred-debounce', reason: `pin age ${Math.round(pinAgeMs)}ms < debounce ${debounceMs}ms` };
      }
      const tv = machines.find((m) => m.machineId === pin.preferredMachine);
      if (!tv || !tv.online) {
        return { ...ctx, decision: 'deferred-target-offline', reason: `pin target ${pin.preferredMachine} unknown/offline — cooperative transfer deferred (U4.2 online-gate)` };
      }
      if (!sustainedOk(pin.preferredMachine)) {
        return { ...ctx, decision: 'deferred-target-offline', reason: `pin target ${pin.preferredMachine} recently returned — waiting for sustained online (U4.1 §2E hysteresis)` };
      }
      if (this.d.hasLiveAutonomousRun) {
        let live = false;
        try { live = this.d.hasLiveAutonomousRun(sessionKey); } catch { live = false; }
        if (live) {
          return { ...ctx, decision: 'deferred-busy', reason: 'live autonomous run — pin-driven move defers indefinitely (no deadline override, U4.1 §2E iii)' };
        }
      }
      const since = this.conflictSince.get(sessionKey) ?? now;
      const busy = this.d.isTopicBusy(sessionKey);
      const pastDeadline = now - since >= (this.d.safePointDeadlineMs ?? DEFAULT_SAFE_POINT_DEADLINE_MS);
      if (busy && !pastDeadline) {
        return { ...ctx, decision: 'deferred-busy', reason: 'topic busy, within safe-point deadline' };
      }
      return { ...ctx, decision: 'transfer', reason: `I am the live owner, pin → ${pin.preferredMachine} → would transfer` };
    }
    if (pin.preferredMachine === self) {
      if (this.d.staleOwnerEngine?.()?.isActive()) {
        return { ...ctx, decision: 'deferred-no-evidence', reason: 'stale-owner-release engine owns force-claims (evidence-upgraded Case C, lease-holder-only)' };
      }
      const byId = new Map(machines.map((m) => [m.machineId, m]));
      const ownerView = owner ? byId.get(owner) : undefined;
      const ownerProvablyDead = !!ownerView && !ownerView.online
        && (now - ownerView.lastSeenMs) >= (this.d.deathEvidenceMs ?? DEFAULT_DEATH_EVIDENCE_MS);
      const ownerUnknown = !!owner && !ownerView;
      const onlineCount = machines.filter((m) => m.online).length;
      const inQuorum = machines.length <= 2 || onlineCount * 2 > machines.length;
      if ((ownerProvablyDead || ownerUnknown) && inQuorum) {
        return { ...ctx, decision: 'force-claim', reason: 'pin names me + owner provably dead/unknown + in quorum' };
      }
      return { ...ctx, decision: 'deferred-no-evidence', reason: `pin names me but owner ${owner} is alive/unproven-dead (online=${ownerView?.online ?? 'unknown'}) — waiting for its own Case-A transfer` };
    }
    return { ...ctx, decision: 'not-my-move', reason: 'neither owner nor pin target this tick' };
  }

  /**
   * U4.1 §2D — the VERIFIED pin actuation state for one topic (the placement
   * read's `pinState` + `pinHeldSince`). The read reflects the verified actual
   * owner vs the pin, never intent alone (P20: Verify the State, Not Its
   * Symbol). Derivation:
   *  - a live claim suspension excluding the pin → `suspended-pending-owner-return`
   *    (U4.2 §2.4 joint enum value; the ONE comparison authority is
   *    `claimSuspensionExcludesPin` — never a re-implemented comparison);
   *  - owner === pin target && active → `actuated`;
   *  - desired≠actual persisting past ws13DivergedWindowMs → `diverged`;
   *  - otherwise → `pending` (with the target's offline status named).
   * `pinHeldSince` is the winning record's HLC PHYSICAL component (R-r2).
   */
  pinStateOf(sessionKey: string): PinStateReport {
    const pin = this.effectivePinsRaw(/*includeOfflineAdvisory*/ true)[sessionKey];
    if (!pin || !pin.pinned || !pin.preferredMachine) return { pinned: false };
    const pinHlc = pin.hlc ?? this.deriveLocalPinHlc(pin);
    const base = { pinned: true as const, preferredMachine: pin.preferredMachine, pinHeldSince: pinHlc.physical };
    if (isAppOwnershipKey(sessionKey)) {
      return { ...base, pinState: 'pending', pendingReason: 'An app conversation moves only by a completed move, so this pin is ignored.' };
    }
    // slack-conversations-stay-with-connection: a pin on a Slack conversation is never acted on — say so.
    if (isSlackConversationKey(sessionKey)) {
      return { ...base, pinState: 'pending', pendingReason: 'A Slack conversation stays with the machine that holds the Slack connection, so this pin is ignored.' };
    }
    // U4.2 §2.4: a claim suspension excludes the pin — derived, never written.
    try {
      const s = this.d.claimSuspensions?.()?.get(Number(sessionKey));
      if (claimSuspensionExcludesPin(pinHlc, s)) {
        return { ...base, pinState: 'suspended-pending-owner-return' };
      }
    } catch { /* an unreadable annotation view reads as no suspension — the states below stay honest */ }
    const rec = this.d.ownership.read(sessionKey);
    const owner = rec && rec.status !== 'released' ? rec.ownerMachineId : null;
    if (owner === pin.preferredMachine && rec?.status === 'active') {
      return { ...base, pinState: 'actuated' };
    }
    const now = this.now();
    const since = this.conflictSince.get(sessionKey);
    if (since !== undefined && now - since >= (this.d.divergedWindowMs ?? DEFAULT_DIVERGED_WINDOW_MS)) {
      return { ...base, pinState: 'diverged' };
    }
    // Pending — name the reason honestly (§2E: the offline pinned machine case).
    let pendingReason: string | undefined;
    try {
      const view = this.d.machines().find((m) => m.machineId === pin.preferredMachine);
      if (!view) pendingReason = `pinned machine ${pin.preferredMachine} is not registered in the pool`;
      else if (!view.online) pendingReason = `pinned machine ${pin.preferredMachine} is offline`;
      else if (this.d.sustainedOnline && !this.d.sustainedOnline(pin.preferredMachine)) {
        pendingReason = `pinned machine ${pin.preferredMachine} recently returned — waiting for sustained online`;
      }
    } catch { /* @silent-fallback-ok — the reason string is ADVISORY display detail; `pending` stands honestly on its own when the machines view is unreadable */ }
    return { ...base, pinState: 'pending', ...(pendingReason ? { pendingReason } : {}) };
  }

  /** U4.1 §2A — GuardRegistry self-registration getter (`expectRuntime: true`
   *  honesty: the manifest declares a runtime report ONLY because this exists
   *  and server.ts registers it at boot). */
  guardStatus(): { enabled: boolean; dryRun: boolean; lastTickAt: number } {
    // Read-only guard-posture report: an unreadable gate reads as the SAFEST
    // claim (disabled / dry-run), never a false "on".
    return {
      enabled: (() => { try { return !!this.d.enabled(); } catch { return false; /* @silent-fallback-ok — unreadable gate reads as the safest claim (off) */ } })(),
      dryRun: (() => { try { return !!this.d.dryRun(); } catch { return true; /* @silent-fallback-ok — unreadable gate reads as the safest claim (dry-run) */ } })(),
      lastTickAt: this.lastTickAtMs,
    };
  }

  /** Reconciler status (Observable Intelligence): last tick report + when, plus the
   *  live enabled/dryRun gate and machine-count the reconciler actually sees. */
  status(): {
    enabled: boolean;
    dryRun: boolean;
    lastTickAt: string | null;
    lastReport: ReconcileTickReport | null;
    machinesCount: number;
    selfMachineId: string | null;
  } {
    let machinesCount = 0;
    try { machinesCount = this.d.machines().length; } catch { /* best-effort */ }
    return {
      enabled: (() => { try { return !!this.d.enabled(); } catch { return false; } })(),
      dryRun: (() => { try { return !!this.d.dryRun(); } catch { return true; } })(),
      lastTickAt: this.lastTickAtMs ? new Date(this.lastTickAtMs).toISOString() : null,
      lastReport: this.lastReport,
      machinesCount,
      selfMachineId: this.d.selfMachineId(),
    };
  }
}
