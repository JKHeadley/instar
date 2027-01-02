/**
 * Evolution Manager — the feedback loop that turns running into evolving.
 *
 * Four subsystems, one principle: every interaction is an opportunity
 * to improve. Not during batch reflection hours later, but at the
 * moment the insight is freshest.
 *
 * Subsystems:
 * 1. Evolution Queue — staged self-improvement proposals
 * 2. Learning Registry — structured, searchable insights
 * 3. Capability Gap Tracker — "what am I missing?"
 * 4. Action Queue — commitment tracking with stale detection
 *
 * Born from Portal's engagement pipeline (Steps 8-11) and proven
 * across 100+ evolution proposals and 10 platform engagement skills.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type {
  EvolutionProposal,
  EvolutionType,
  EvolutionStatus,
  LearningEntry,
  LearningSource,
  CapabilityGap,
  GapCategory,
  ActionItem,
  ActionArchiveEntry,
  FastTrackItem,
  EvolutionSessionBrief,
  EvolutionManagerConfig,
} from './types.js';
import type { TrustElevationTracker } from './TrustElevationTracker.js';
import type { AutonomousEvolution, ReviewResult } from './AutonomousEvolution.js';
import type { AutonomyProfileManager } from './AutonomyProfileManager.js';
import { EvolutionArchive, isEvolutionRecordId, type EvolutionArchiveKind } from './EvolutionArchive.js';
import { deriveLearningRecordKey } from './LearningsReplicatedStore.js';
import { deriveEvolutionActionRecordKey } from './EvolutionActionsReplicatedStore.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { AutoExpiryLedger, type AutoExpiryLedgerItem } from './AutoExpiryLedger.js';
import type { TaskFlowRegistry } from '../tasks/TaskFlowRegistry.js';
import type { TaskFlowRecord, TaskFlowPrincipal } from '../tasks/task-flow-types.js';
import { TaskFlowError } from '../tasks/task-flow-types.js';
import type { SemanticMemory } from '../memory/SemanticMemory.js';
import type { MemoryEvidence } from './types.js';

/**
 * WS2.2 (multi-machine-replicated-store-foundation) — the learning-record replication
 * emitter seam. server.ts injects a journal-backed emitter (built from the
 * CoherenceJournal clock + the `learning-record` kind) ONLY when
 * `multiMachine.stateSync.learnings.enabled` is true (default false ⇒ NOT injected ⇒ a
 * strict no-op, byte-identical single-machine behavior). The emitter NEVER throws out of
 * a learning write — a replication failure must never break a local write (the emitter
 * swallows + counts internally), so the manager calls it best-effort.
 *
 * Historical deletion seam: retention now preserves full memory and never calls emitDelete (the
 * saveLearnings prune path) — else a peer re-replicates the locally-pruned learning
 * forever (resurrection). The emitter keys the tombstone on the SAME content-fingerprint
 * recordKey the put used, so the delete reaches the same lesson on every machine even
 * though the local LRN-NNN ids differ.
 */
export interface LearningReplicationEmitter {
  /** Emit a `put` for a persisted learning (called from the save funnel). */
  emitPut(record: LearningEntry): void;
  /** Emit a `delete` tombstone for a removed/pruned learning, keyed on its content
   *  fingerprint (title/category/source). */
  emitDelete(title: string, category: string, source: LearningSource, deletedAt: string): void;
}

/**
 * WS2.5 (multi-machine-replicated-store-foundation) — the evolution-action-record
 * replication emitter seam. server.ts injects a journal-backed emitter (built from the
 * CoherenceJournal clock + the `evolution-action-record` kind) ONLY when
 * `multiMachine.stateSync.evolutionActions.enabled` is true (default false ⇒ NOT injected ⇒
 * a strict no-op, byte-identical single-machine behavior). The emitter NEVER throws out of an
 * action write — a replication failure must never break a local write (the emitter swallows +
 * counts internally), so the manager calls it best-effort.
 *
 * CRITICAL: emitPut MUST re-fire on a STATUS CHANGE (the whole point — a peer must SEE an
 * action was already completed/in_progress elsewhere so it does not redo it). The save funnel
 * re-emits every surviving action on every saveActions, so addAction AND updateAction both
 * re-emit.
 *
 * Historical deletion seam: retention now preserves full memory and never calls emitDelete (the
 * prune-over-maxActions path) — else a peer re-replicates the locally-removed action forever
 * (resurrection). A `completed`/`cancelled` action is a TERMINAL state, NOT a delete — its
 * record is retained (history); only an actual queue-removal tombstones. The emitter keys the
 * tombstone on the SAME content-fingerprint recordKey the put used, so the delete reaches the
 * same action on every machine even though the local ACT-NNN ids differ.
 */
export interface EvolutionActionReplicationEmitter {
  /** Emit a `put` for a persisted action (called from the save funnel; re-fires on every
   *  status change). */
  emitPut(record: ActionItem): void;
  /** Emit a `delete` tombstone for an action removed from the queue, keyed on its content
   *  fingerprint (title/commitTo/createdAt). */
  emitDelete(title: string, commitTo: string | null | undefined, createdAt: string, deletedAt: string): void;
}

/**
 * TaskFlow controller identity for EvolutionManager (Phase 3a dual-write).
 * Every proposal's flow is owned by this controllerId; the registry uses it
 * for OCC scope checks. Single-instance per server process.
 */
const EVOLUTION_TASKFLOW_CONTROLLER_ID = 'EvolutionManager';

/**
 * Map an `EvolutionStatus` to a TaskFlow-side status. Returned values match
 * the legal TaskFlow state-machine transitions:
 *   proposed     → queued (createFlow)
 *   approved     → running (startStep step='approved')
 *   in_progress  → running (startStep step='in_progress')
 *   implemented  → succeeded (finishFlow)
 *   rejected     → failed (failFlow)
 *   deferred     → cancelled (treated as soft-end; uses requestFlowCancel + cancelFlow)
 */
type ProposalFlowAction =
  | { kind: 'create'; step?: undefined }
  | { kind: 'start'; step: string }
  | { kind: 'finish' }
  | { kind: 'fail'; reason: string }
  | { kind: 'cancel'; reason: string }
  | { kind: 'noop' };

function statusToFlowAction(
  prev: EvolutionStatus | null,
  next: EvolutionStatus,
  resolution?: string
): ProposalFlowAction {
  // Initial create-from-proposed is handled in addProposal directly.
  if (prev === null && next === 'proposed') return { kind: 'create' };
  if (prev === next) return { kind: 'noop' };
  switch (next) {
    case 'approved':
      return { kind: 'start', step: 'approved' };
    case 'in_progress':
      return { kind: 'start', step: 'in_progress' };
    case 'implemented':
      return { kind: 'finish' };
    case 'rejected':
      return { kind: 'fail', reason: resolution ?? 'rejected' };
    case 'deferred':
      return { kind: 'cancel', reason: resolution ?? 'deferred' };
    case 'proposed':
      // Re-opening is not a legal transition; treat as no-op for v1.
      return { kind: 'noop' };
    default:
      return { kind: 'noop' };
  }
}

/**
 * Owner-key for a proposal-flow. Deterministic — used as both the TaskFlow
 * `ownerKey` and the basis of the `idempotencyKey`. Phase 3b's cutover
 * gate relies on `evolution:cluster:<id>` being a stable bidirectional join.
 */
function ownerKeyForProposal(proposalId: string): string {
  return `evolution:cluster:${proposalId}`;
}

export interface EvolutionRetentionStats {
  total: number;
  active: number;
  terminalRetained: number;
  target: number | null;
  terminalAllowance: number | null;
  overflow: number | null;
}

interface EvolutionState {
  proposals: EvolutionProposal[];
  stats: EvolutionRetentionStats & {
    totalProposals: number;
    byStatus: Record<string, number>;
    byType: Record<string, number>;
    lastUpdated: string;
  };
}

interface LearningState {
  learnings: LearningEntry[];
  stats: EvolutionRetentionStats & {
    totalLearnings: number;
    applied: number;
    pending: number;
    byCategory: Record<string, number>;
    lastUpdated: string;
  };
}

interface GapState {
  gaps: CapabilityGap[];
  stats: EvolutionRetentionStats & {
    totalGaps: number;
    bySeverity: Record<string, number>;
    byCategory: Record<string, number>;
    addressed: number;
    lastUpdated: string;
  };
}

interface ActionState {
  /** Local handoff times, never user-facing. A second check keeps the first wait. */
  workSince?: Record<string, number>;
  lastWorkLetter?: number;
  actions: ActionItem[];
  stats: EvolutionRetentionStats & {
    totalActions: number;
    pending: number;
    completed: number;
    overdue: number;
    lastUpdated: string;
  };
}

/** No sweep comes sooner than this after construction, so that none falls into a server start. */
const MIN_AUTO_EXPIRY_SWEEP_DELAY_MS = 5 * 60_000;
/** Each archived action is written for the other machines too, and the journal drops what comes faster than its rate. */
const AUTO_EXPIRY_BATCH = 25;
const AUTO_EXPIRY_NEXT_BATCH_MS = 60_000;

export class EvolutionManager {
  private stateDir: string;
  private config: EvolutionManagerConfig;
  readonly archive: EvolutionArchive;
  private retentionWarnings = new Map<string, string>();
  private trustElevationTracker: TrustElevationTracker | null = null;
  private autonomousEvolution: AutonomousEvolution | null = null;
  private autonomyManager: AutonomyProfileManager | null = null;

  // ── TaskFlow Phase 3a dual-write fields ──────────────────────────
  /** Registry handle (set when TaskFlow is enabled). */
  private taskFlowRegistry: TaskFlowRegistry | null = null;
  /** Per-process controller-instance id (server uuid). */
  private taskFlowControllerInstanceId: string | null = null;
  /**
   * Set to true by DivergenceChecker when state-divergence is detected.
   * When true, EvolutionManager continues JSON-only writes and DOES NOT
   * dual-write to TaskFlow. The signal is reset on next divergence pass that
   * reports zero divergence. This is a signal-emitted brake, not a hard gate.
   */
  private taskFlowShadowWritesHalted = false;
  /** Most recent reason for halting; surfaced in /health and tests. */
  private taskFlowShadowWritesHaltReason: string | null = null;
  /**
   * Source of the most recent halt. DivergenceChecker uses this to ensure it
   * only auto-clears halts that DivergenceChecker itself imposed — an operator
   * or sibling system's manual halt stays in place until that source clears it.
   */
  private taskFlowShadowWritesHaltSource: string | null = null;

  // ── WikiClaim Evidence Phase 2 fields ───────────────────────────
  /**
   * SemanticMemory handle. When wired, EvolutionManager creates a `pattern`
   * MemoryEntity for each new proposal (the cluster) and populates evidence
   * rows linking the cluster to its constituent feedback IDs / commit SHAs /
   * session IDs. JSON state remains the source of truth for proposals; the
   * cluster entity is a parallel surface for inverse-traceability queries.
   *
   * See docs/specs/OPENCLAW-IMPORT-WIKICLAIM-EVIDENCE-SPEC.md § Producers.
   */
  private semanticMemory: SemanticMemory | null = null;

  /**
   * WS2.2 learning-record replication emitter (injected, dark by default). Absent ⇒
   * strict no-op (single-machine, byte-identical). server.ts late-binds a journal-backed
   * emitter ONLY when `multiMachine.stateSync.learnings.enabled` is true.
   */
  private learningReplication: LearningReplicationEmitter | null = null;

  /**
   * WS2.5 evolution-action-record replication emitter (injected, dark by default). Absent ⇒
   * strict no-op (single-machine, byte-identical). server.ts late-binds a journal-backed
   * emitter ONLY when `multiMachine.stateSync.evolutionActions.enabled` is true.
   */
  private actionReplication: EvolutionActionReplicationEmitter | null = null;

  /**
   * Standby-write-wedge fix (2026-07-10): the last-emitted content fingerprint per
   * record id, so a save re-emits ONLY records whose content actually changed. Without
   * this, saveActions/saveLearnings re-emitted EVERY surviving record on EVERY write, and
   * each emit's `loadWitness` re-scans the whole journal — turning one write into
   * O(records × journalBytes) SYNCHRONOUS fs reads on the event loop. On a real agent this
   * bloated the evolution-action journal to ~53MB / 61k records over 632 keys (each key
   * re-emitted ~112×) and made ONE `POST /evolution/actions` do tens of GB of synchronous
   * reads — starving the event loop until the supervisor killed the process. Skipping the
   * re-emit of an UNCHANGED record preserves the load-bearing "a status change re-emits so a
   * peer sees it" property (a changed record's fingerprint differs ⇒ it still emits) while
   * removing the redundant re-emits that caused both the wedge AND the journal bloat.
   * Seeded from the on-disk state when the emitter is attached (so a restart with a
   * populated queue does not re-emit everything once on its first write). A false "unchanged"
   * is bounded by the peer-pull backstop, so a compact non-cryptographic digest is safe.
   */
  private lastEmittedActionFp = new Map<string, string>();
  private lastEmittedLearningFp = new Map<string, string>();
  /* @self-action-controller: evolution-action-expiry-sweep */
  private actionAutoExpiryTimer: ReturnType<typeof setInterval> | null = null;
  private nextAutoExpirySweep: ReturnType<typeof setTimeout> | null = null;
  private readonly actionAutoExpiryLedger: AutoExpiryLedger;

  constructor(config: EvolutionManagerConfig) {
    this.config = config;
    this.stateDir = config.stateDir;
    this.archive = new EvolutionArchive(config.stateDir, config.archiveOrigin);
    this.actionAutoExpiryLedger = new AutoExpiryLedger({ stateDir: config.stateDir, feature: 'evolution-actions' });
    if (config.autoExpiry?.enabled === true) {
      const intervalMs = Math.max(MIN_AUTO_EXPIRY_SWEEP_DELAY_MS, config.autoExpiry.sweepIntervalMs ?? 21_600_000);
      // Not while the server starts: the index that makes each replicated write cheap is built at its end.
      this.planAutoExpirySweep(MIN_AUTO_EXPIRY_SWEEP_DELAY_MS);
      this.actionAutoExpiryTimer = setInterval(() => { this.runActionAutoExpirySweep(); }, intervalMs);
      this.actionAutoExpiryTimer.unref();
    }
  }

  /**
   * Content fingerprint for the replication-emit change-detector. Stable across
   * re-serializations (object keys sorted recursively) so a re-parsed-but-identical record
   * yields the SAME fingerprint and is skipped. NOT a security hash — collision-resistance
   * is not required here (a false "unchanged" only skips a redundant re-emit, and the
   * peer-pull path is the backstop). Kept private + local to the manager so this fix never
   * touches the generic replication machinery (journal / emitter / reader).
   */
  private emitFingerprint(record: unknown): string {
    const stable = JSON.stringify(record, (_k, val) =>
      val && typeof val === 'object' && !Array.isArray(val)
        ? Object.keys(val as Record<string, unknown>)
            .sort()
            .reduce((acc: Record<string, unknown>, k) => {
              acc[k] = (val as Record<string, unknown>)[k];
              return acc;
            }, {})
        : val,
    );
    return createHash('sha1').update(stable ?? 'null').digest('hex');
  }

  /**
   * Late-bind the WS2.2 learning-record replication emitter (server.ts constructs the
   * journal/clock AFTER the manager). Idempotent; passing undefined/null detaches (back
   * to single-machine no-op). The emit funnel checks `this.learningReplication` per
   * write, so attaching mid-life takes effect on the next save.
   */
  setLearningReplicationEmitter(emitter: LearningReplicationEmitter | null | undefined): void {
    this.learningReplication = emitter ?? null;
    // Seed the change-detector from the on-disk state so a restart with a populated
    // registry does NOT re-emit everything on the first save (the cold-start wedge). The
    // records in the persisted registry were already emitted by a prior session; a genuine
    // divergence from the journal is caught by the peer-pull backstop, never a lost write.
    this.lastEmittedLearningFp.clear();
    if (this.learningReplication) {
      for (const l of this.loadLearnings().learnings) {
        this.lastEmittedLearningFp.set(l.id, this.emitFingerprint(l));
      }
    }
  }

  /**
   * Late-bind the WS2.5 evolution-action-record replication emitter (server.ts constructs the
   * journal/clock AFTER the manager). Idempotent; passing undefined/null detaches (back to
   * single-machine no-op). The emit funnel checks `this.actionReplication` per write, so
   * attaching mid-life takes effect on the next save (add/updateAction).
   */
  setEvolutionActionReplicationEmitter(emitter: EvolutionActionReplicationEmitter | null | undefined): void {
    this.actionReplication = emitter ?? null;
    // Seed the change-detector from the on-disk queue so a restart with a populated queue
    // does NOT re-emit every action on the first save (the cold-start wedge). See
    // lastEmittedActionFp for the full rationale.
    this.lastEmittedActionFp.clear();
    if (this.actionReplication) {
      for (const a of this.loadActions().actions) {
        this.lastEmittedActionFp.set(a.id, this.emitFingerprint(a));
      }
    }
  }

  // ── TaskFlow wiring ─────────────────────────────────────────────

  /**
   * Wire a TaskFlow registry for Phase 3a dual-write. After this call:
   *   - addProposal / updateProposalStatus shadow-write to TaskFlow
   *   - migrateExistingToTaskFlow() backfills any in-flight clusters
   *   - DivergenceChecker can call setShadowWritesHalted() to brake writes
   *
   * Idempotent — safe to call multiple times; subsequent calls overwrite.
   */
  setTaskFlowRegistry(
    registry: TaskFlowRegistry,
    controllerInstanceId: string
  ): void {
    this.taskFlowRegistry = registry;
    this.taskFlowControllerInstanceId = controllerInstanceId;
  }

  getTaskFlowRegistry(): TaskFlowRegistry | null {
    return this.taskFlowRegistry;
  }

  /**
   * Halt or resume TaskFlow shadow-writes. Called by DivergenceChecker on a
   * mismatch. Signal-vs-authority compliance: this is a signal-consumed brake,
   * not a brittle blocker — the divergence checker decides, EvolutionManager
   * obeys. JSON writes continue regardless (read-authoritative TaskFlow is
   * shadow-mode in Phase 3a).
   *
   * The optional `source` parameter tags the halt with its origin so an
   * automatic clearer (DivergenceChecker) only cancels halts it caused.
   * Defaults to `'manual'` when omitted.
   */
  setShadowWritesHalted(halted: boolean, reason?: string, source?: string): void {
    this.taskFlowShadowWritesHalted = halted;
    this.taskFlowShadowWritesHaltReason = halted ? (reason ?? 'divergence-detected') : null;
    this.taskFlowShadowWritesHaltSource = halted ? (source ?? 'manual') : null;
  }

  isShadowWritesHalted(): { halted: boolean; reason: string | null; source: string | null } {
    return {
      halted: this.taskFlowShadowWritesHalted,
      reason: this.taskFlowShadowWritesHaltReason,
      source: this.taskFlowShadowWritesHaltSource,
    };
  }

  // ── WikiClaim Evidence Phase 2 wiring ───────────────────────────

  /**
   * Wire a SemanticMemory handle for cluster evidence emission. After this
   * call, `addProposal()` creates a `pattern` MemoryEntity for the cluster
   * with evidence linking to the proposal source, and `addClusterEvidence()`
   * appends evidence atomically as more inputs join the cluster.
   *
   * Idempotent — safe to call multiple times; subsequent calls overwrite.
   * Producers emit signals (evidence rows); they do NOT gate proposal flow.
   *
   * See docs/specs/OPENCLAW-IMPORT-WIKICLAIM-EVIDENCE-SPEC.md § Producers.
   */
  setSemanticMemory(memory: SemanticMemory): void {
    this.semanticMemory = memory;
  }

  getSemanticMemory(): SemanticMemory | null {
    return this.semanticMemory;
  }

  /**
   * Append evidence to the cluster MemoryEntity for an existing proposal.
   * Used when more feedback / commits / sessions join an open cluster.
   * No-op when SemanticMemory is not wired or when the proposal has no
   * cluster entity yet (legacy proposals from before Phase 2).
   *
   * Allowed kinds (per spec § Producers): `feedback`, `pattern-entity`,
   * `supersedes-evidence`. Mismatches throw `EvidencePolicyError`.
   */
  addClusterEvidence(proposalId: string, evidence: MemoryEvidence | MemoryEvidence[]): void {
    if (!this.semanticMemory) return;
    const state = this.loadEvolution();
    const proposal = state.proposals.find((p) => p.id === proposalId);
    if (!proposal || !proposal.entityId) return;
    // Throws EvidencePolicyError on producer/kind mismatch — surfaced to caller
    // by design so a buggy emit-site isn't silently dropped.
    this.semanticMemory.addEvidence(proposal.entityId, evidence, 'EvolutionManager');
  }

  /**
   * Build the initial evidence array for a newly-created cluster from the
   * proposal's `source` field. Recognized patterns (mirrors backfill rules
   * in spec § Migration of Existing MemoryEntity Records, restricted to
   * EvolutionManager's allowlist):
   *
   *   - `feedback:<id>` → kind: 'feedback', sourceId: '<id>'
   *
   * Unrecognized sources produce no evidence (cluster is created with
   * `evidence: []`). Subsequent `addClusterEvidence()` calls populate as
   * inputs join. Empty evidence arrays are valid — `rememberWithEvidence`
   * with `evidence: []` is functionally equivalent to `remember()` plus the
   * consolidated JSONL action.
   */
  private buildInitialClusterEvidence(p: EvolutionProposal): MemoryEvidence[] {
    const now = this.now();
    const evidence: MemoryEvidence[] = [];
    const feedbackMatch = p.source.match(/^feedback:(.+)$/);
    if (feedbackMatch) {
      evidence.push({
        kind: 'feedback',
        sourceId: feedbackMatch[1],
        weight: 1.0,
        confidence: 0.8,
        // privacyTier omitted — inherits cluster's privacyScope ('shared-project')
        note: p.title.slice(0, 200),
        updatedAt: now,
      });
    }
    return evidence;
  }

  /**
   * Best-effort cluster-entity creation for a new proposal. Never throws to
   * the caller — JSON state remains the source of truth for proposals.
   * `EvidencePolicyError` (e.g., cap exceeded, kind mismatch) is logged and
   * swallowed; subsequent `addClusterEvidence()` calls can recover.
   *
   * Returns the entity id when created, or null when memory is not wired or
   * the cluster entity cannot be created.
   */
  private createClusterEntity(p: EvolutionProposal): string | null {
    if (!this.semanticMemory) return null;
    try {
      const evidence = this.buildInitialClusterEvidence(p);
      const id = this.semanticMemory.rememberWithEvidence(
        {
          type: 'pattern',
          name: p.title.slice(0, 200),
          content: p.description,
          confidence: p.impact === 'high' ? 0.85 : p.impact === 'low' ? 0.6 : 0.75,
          lastVerified: p.proposedAt,
          source: `evolution:${p.id}`,
          tags: ['cluster', 'evolution', p.type, ...(p.tags ?? [])],
          privacyScope: 'shared-project',
        },
        evidence,
        'EvolutionManager',
      );
      return id;
    } catch (err) {
      console.warn(
        `[EvolutionManager] cluster-entity create failed for ${p.id}:`,
        err instanceof Error ? err.message : err,
      );
      return null;
    }
  }

  private taskFlowPrincipal(): TaskFlowPrincipal | null {
    if (!this.taskFlowRegistry || !this.taskFlowControllerInstanceId) return null;
    return {
      scope: 'controller',
      controllerId: EVOLUTION_TASKFLOW_CONTROLLER_ID,
      controllerInstanceId: this.taskFlowControllerInstanceId,
    };
  }

  /**
   * Best-effort dual-write to TaskFlow. NEVER throws to the caller — JSON
   * remains the local durability path; TaskFlow is shadow until Phase 3b
   * cutover. All TaskFlow errors land in console and the divergence checker
   * picks up via state comparison.
   */
  private async dualWriteCreate(p: EvolutionProposal): Promise<void> {
    if (!this.taskFlowRegistry || this.taskFlowShadowWritesHalted) return;
    const principal = this.taskFlowPrincipal();
    if (!principal || principal.scope !== 'controller') return;
    try {
      await this.taskFlowRegistry.createFlow({
        controllerId: EVOLUTION_TASKFLOW_CONTROLLER_ID,
        controllerInstanceId: principal.controllerInstanceId,
        ownerKey: ownerKeyForProposal(p.id),
        idempotencyKey: `evolution-cluster-create-${p.id}`,
        goal: p.title.slice(0, 1024),
        currentStep: 'proposed',
        stateJson: { proposalId: p.id, type: p.type, source: p.source },
      });
    } catch (err) {
      // Swallow — JSON is the source of truth in Phase 3a.
      this.logTaskFlowError('createFlow', p.id, err);
    }
  }

  private async dualWriteTransition(
    proposalId: string,
    action: ProposalFlowAction
  ): Promise<void> {
    if (!this.taskFlowRegistry || this.taskFlowShadowWritesHalted) return;
    if (action.kind === 'noop' || action.kind === 'create') return;
    const principal = this.taskFlowPrincipal();
    if (!principal) return;
    const registry = this.taskFlowRegistry;
    try {
      // Look up current flow by owner key + deterministic idempotency key.
      const existing = registry.findByIdempotency(
        EVOLUTION_TASKFLOW_CONTROLLER_ID,
        ownerKeyForProposal(proposalId),
        `evolution-cluster-create-${proposalId}`
      );
      if (!existing) {
        // No backfill yet — proposal exists in JSON but not TaskFlow. Skip
        // the transition silently; the next migrate-existing pass will pick
        // it up at its terminal state.
        return;
      }
      const flow = registry.getFlow(existing.flowId, { bypassCache: true });
      if (!flow) return;
      const expectedRevision = flow.revision;
      switch (action.kind) {
        case 'start': {
          if (flow.status !== 'queued' && flow.status !== 'running') return;
          await registry.startStep({
            flowId: flow.flowId,
            expectedRevision,
            principal,
            currentStep: action.step,
          });
          break;
        }
        case 'finish': {
          // Need flow in `running` state for finishFlow. If currently queued,
          // promote first.
          let rev = expectedRevision;
          let cur = flow;
          if (cur.status === 'queued') {
            const r = await registry.startStep({
              flowId: flow.flowId,
              expectedRevision: rev,
              principal,
              currentStep: 'implementing',
            });
            cur = r.flow;
            rev = r.flow.revision;
          }
          if (cur.status !== 'running') return;
          await registry.finishFlow({
            flowId: flow.flowId,
            expectedRevision: rev,
            principal,
          });
          break;
        }
        case 'fail': {
          let rev = expectedRevision;
          let cur = flow;
          // failFlow requires running|waiting. Promote queued → running.
          if (cur.status === 'queued') {
            const r = await registry.startStep({
              flowId: flow.flowId,
              expectedRevision: rev,
              principal,
              currentStep: 'reject-transition',
            });
            cur = r.flow;
            rev = r.flow.revision;
          }
          if (cur.status !== 'running' && cur.status !== 'waiting') return;
          await registry.failFlow({
            flowId: flow.flowId,
            expectedRevision: rev,
            principal,
            failureReason: action.reason,
          });
          break;
        }
        case 'cancel': {
          if (flow.status === 'succeeded' || flow.status === 'failed' ||
              flow.status === 'cancelled' || flow.status === 'lost') return;
          // Two-phase: request, then cancel.
          const r = await registry.requestFlowCancel({
            flowId: flow.flowId,
            expectedRevision,
            requesterOrigin: { kind: 'system', id: 'EvolutionManager' },
          });
          await registry.cancelFlow({
            flowId: flow.flowId,
            expectedRevision: r.flow.revision,
            principal,
          });
          break;
        }
      }
    } catch (err) {
      this.logTaskFlowError(`transition:${action.kind}`, proposalId, err);
    }
  }

  private logTaskFlowError(op: string, proposalId: string, err: unknown): void {
    if (err instanceof TaskFlowError) {
      // OCC conflicts and invalid-transition errors are expected during
      // races and concurrent updates — log at debug level only.
      console.warn(
        `[EvolutionManager] taskflow ${op} for ${proposalId} skipped: ${err.code} (${err.message})`
      );
    } else {
      console.warn(
        `[EvolutionManager] taskflow ${op} for ${proposalId} unexpected error:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  /**
   * Backfill all in-flight proposals (status !== 'implemented' && !== 'rejected')
   * into TaskFlow. Idempotent via `findIdempotent` on
   * `evolution:cluster:<proposalId>` ownerKey. Safe to call multiple times.
   *
   * Returns counts: created, alreadyExisted, advanced (transitioned beyond
   * 'queued' to match the proposal's current status).
   */
  async migrateExistingToTaskFlow(): Promise<{
    created: number;
    alreadyExisted: number;
    advanced: number;
    skipped: number;
  }> {
    if (!this.taskFlowRegistry) {
      return { created: 0, alreadyExisted: 0, advanced: 0, skipped: 0 };
    }
    const principal = this.taskFlowPrincipal();
    if (!principal || principal.scope !== 'controller') {
      return { created: 0, alreadyExisted: 0, advanced: 0, skipped: 0 };
    }
    const registry = this.taskFlowRegistry;
    const state = this.loadEvolution();
    let created = 0;
    let alreadyExisted = 0;
    let advanced = 0;
    let skipped = 0;
    for (const p of state.proposals) {
      try {
        const existing = registry.findByIdempotency(
          EVOLUTION_TASKFLOW_CONTROLLER_ID,
          ownerKeyForProposal(p.id),
          `evolution-cluster-create-${p.id}`
        );
        let flow: TaskFlowRecord;
        if (existing) {
          alreadyExisted++;
          flow = existing;
        } else {
          const r = await registry.createFlow({
            controllerId: EVOLUTION_TASKFLOW_CONTROLLER_ID,
            controllerInstanceId: principal.controllerInstanceId,
            ownerKey: ownerKeyForProposal(p.id),
            idempotencyKey: `evolution-cluster-create-${p.id}`,
            goal: p.title.slice(0, 1024),
            currentStep: 'proposed',
            stateJson: { proposalId: p.id, type: p.type, source: p.source },
          });
          if (r.created) created++;
          else alreadyExisted++;
          flow = r.flow;
        }
        // Catch the flow up to the proposal's current status.
        const advancedThis = await this.catchUpFlowToStatus(flow, p, principal);
        if (advancedThis) advanced++;
      } catch (err) {
        skipped++;
        this.logTaskFlowError('migrate', p.id, err);
      }
    }
    return { created, alreadyExisted, advanced, skipped };
  }

  /** Catch a flow record up to the proposal's current status. */
  private async catchUpFlowToStatus(
    flow: TaskFlowRecord,
    p: EvolutionProposal,
    principal: TaskFlowPrincipal
  ): Promise<boolean> {
    if (!this.taskFlowRegistry) return false;
    const registry = this.taskFlowRegistry;
    let cur = registry.getFlow(flow.flowId, { bypassCache: true }) ?? flow;
    let mutated = false;
    const target = p.status;
    // Already terminal — leave alone.
    if (cur.status === 'succeeded' || cur.status === 'failed' ||
        cur.status === 'cancelled' || cur.status === 'lost') {
      return false;
    }
    // Promote queued → running if target is running/terminal-success/failed.
    if (cur.status === 'queued' && (target === 'approved' || target === 'in_progress' ||
        target === 'implemented' || target === 'rejected' || target === 'deferred')) {
      const step = target === 'in_progress' ? 'in_progress'
        : target === 'approved' ? 'approved' : 'catch-up';
      const r = await registry.startStep({
        flowId: cur.flowId,
        expectedRevision: cur.revision,
        principal,
        currentStep: step,
      });
      cur = r.flow;
      mutated = true;
    }
    // Finalize.
    if (target === 'implemented' && cur.status === 'running') {
      await registry.finishFlow({
        flowId: cur.flowId,
        expectedRevision: cur.revision,
        principal,
      });
      mutated = true;
    } else if (target === 'rejected' &&
               (cur.status === 'running' || cur.status === 'waiting')) {
      await registry.failFlow({
        flowId: cur.flowId,
        expectedRevision: cur.revision,
        principal,
        failureReason: p.resolution ?? 'rejected',
      });
      mutated = true;
    } else if (target === 'deferred' &&
               (cur.status === 'running' || cur.status === 'waiting' || cur.status === 'queued')) {
      const r = await registry.requestFlowCancel({
        flowId: cur.flowId,
        expectedRevision: cur.revision,
        requesterOrigin: { kind: 'system', id: 'EvolutionManager' },
      });
      await registry.cancelFlow({
        flowId: cur.flowId,
        expectedRevision: r.flow.revision,
        principal,
      });
      mutated = true;
    }
    return mutated;
  }

  /**
   * Wire adaptive autonomy modules for runtime integration.
   * - TrustElevationTracker: receives proposal approval/rejection events
   * - AutonomousEvolution: handles auto-implementation when in autonomous mode
   * - AutonomyProfileManager: provides current autonomy profile state
   */
  setAdaptiveAutonomyModules(modules: {
    trustElevationTracker?: TrustElevationTracker | null;
    autonomousEvolution?: AutonomousEvolution | null;
    autonomyManager?: AutonomyProfileManager | null;
  }): void {
    this.trustElevationTracker = modules.trustElevationTracker ?? null;
    this.autonomousEvolution = modules.autonomousEvolution ?? null;
    this.autonomyManager = modules.autonomyManager ?? null;
  }

  /**
   * Get the wired TrustElevationTracker (for external access, e.g. routes).
   */
  getTrustElevationTracker(): TrustElevationTracker | null {
    return this.trustElevationTracker;
  }

  /**
   * Get the wired AutonomousEvolution module (for external access, e.g. routes).
   */
  getAutonomousEvolution(): AutonomousEvolution | null {
    return this.autonomousEvolution;
  }

  // ── File I/O ────────────────────────────────────────────────────

  private filePath(name: string): string {
    return path.join(this.stateDir, 'state', 'evolution', `${name}.json`);
  }

  private readFile<T>(name: string, defaultValue: T): T {
    const fp = this.filePath(name);
    if (!fs.existsSync(fp)) return defaultValue;
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8'));
    const names: Record<string, EvolutionArchiveKind> = { 'evolution-queue': 'proposals', 'learning-registry': 'learnings',
      'capability-gaps': 'gaps', 'action-queue': 'actions' };
    const kind = names[name];
    const rows = parsed?.[kind];
    const statuses: Record<string, string[]> = {
      proposals: ['proposed', 'approved', 'in_progress', 'implemented', 'rejected', 'deferred'],
      actions: ['pending', 'in_progress', 'completed', 'cancelled'],
      gaps: ['identified', 'addressed', 'wont_fix'],
    };
    if (!Array.isArray(rows) || rows.some((r: any) => !r || !isEvolutionRecordId(r.id)
      || typeof r.title !== 'string' || (kind === 'learnings' ? typeof r.applied !== 'boolean'
        : !statuses[kind]?.includes(r.status)))) {
      throw new Error(`Invalid evolution store: ${fp}`);
    }
    if (new Set(rows.map((row: {id: string}) => row.id)).size !== rows.length) throw new Error(`Duplicate evolution IDs: ${fp}`);
    return parsed as T;
  }

  private writeFile<T>(name: string, data: T): void {
    const fp = this.filePath(name);
    const dir = path.dirname(fp);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = fp + `.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    try {
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2));
      fs.renameSync(tmpPath, fp);
    } catch (err) {
      try { SafeFsExecutor.safeUnlinkSync(tmpPath, { operation: 'src/core/EvolutionManager.ts:147' }); } catch { /* ignore */ }
      throw err;
    }
  }

  private now(): string {
    return new Date().toISOString();
  }

  private target(kind: EvolutionArchiveKind): number | null {
    const aliases = { proposals: 'maxProposals', learnings: 'maxLearnings', gaps: 'maxGaps', actions: 'maxActions' } as const;
    const defaults = { proposals: 200, learnings: 500, gaps: 200, actions: 300 };
    const supplied = this.config.retentionTargets?.[kind];
    const legacy = this.config[aliases[kind]];
    const value = supplied !== undefined ? supplied : legacy !== undefined ? legacy : defaults[kind];
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
  }

  private terminal(kind: EvolutionArchiveKind, row: any): boolean {
    switch (kind) {
      case 'proposals': return ['implemented', 'rejected'].includes(row.status);
      case 'learnings': return row.applied === true;
      case 'gaps': return row.status !== 'identified';
      case 'actions': return !row.autoExpiryHold && ['completed', 'cancelled'].includes(row.status);
    }
  }

  private retentionStats(kind: EvolutionArchiveKind, rows: readonly unknown[]): EvolutionRetentionStats {
    const active = rows.filter(row => !this.terminal(kind, row)).length;
    const target = this.target(kind);
    return { total: rows.length, active, terminalRetained: rows.length - active, target,
      terminalAllowance: target === null ? null : Math.max(0, target - active),
      overflow: target === null ? null : Math.max(0, rows.length - target) };
  }

  private warnRetention(kind: EvolutionArchiveKind, detail: unknown): void {
    const signature = JSON.stringify(detail);
    if (this.retentionWarnings.get(kind) === signature) return;
    this.retentionWarnings.set(kind, signature);
    console.warn(`[EvolutionManager] retention-pressure ${JSON.stringify({store: kind, ...detail as object})}`);
  }

  private retain<T extends { id: string }>(kind: EvolutionArchiveKind, rows: T[]): T[] {
    const target = this.target(kind);
    let retained = rows;
    let preservationError: string | undefined;
    if (target !== null && rows.length > target) {
      const active = rows.filter(row => !this.terminal(kind, row));
      const terminal = rows.filter(row => this.terminal(kind, row));
      const allowance = Math.max(0, target - active.length);
      const keep = allowance > 0 ? terminal.slice(-allowance) : [];
      const removed = terminal.slice(0, terminal.length - keep.length);
      if (removed.length) {
        try {
          this.archive.preserve(kind, removed as any);
          retained = [...active, ...keep];
        } catch (error) {
          // @silent-fallback-ok: preservation failed; every source record remains hot and pressure is observable.
          preservationError = String(error);
        }
      }
    }
    const stats = this.retentionStats(kind, retained);
    if (preservationError) this.warnRetention(kind, {...stats, reason: 'archive-unavailable', error: preservationError});
    else if (target === null || (stats.overflow ?? 0) > 0) this.warnRetention(kind, stats);
    else this.retentionWarnings.delete(kind);
    return retained;
  }

  getArchivePage(options: Parameters<EvolutionArchive['page']>[0] = {}) {
    return this.archive.page(options);
  }

  getRetentionReport(): Record<EvolutionArchiveKind, EvolutionRetentionStats & {status: 'known'} | {status: 'unknown'; error: string}> {
    const loaders = { proposals: () => this.loadEvolution().proposals, learnings: () => this.loadLearnings().learnings,
      gaps: () => this.loadGaps().gaps, actions: () => this.loadActions().actions };
    return Object.fromEntries(Object.entries(loaders).map(([kind, load]) => {
      try { return [kind, {status: 'known', ...this.retentionStats(kind as EvolutionArchiveKind, load())}]; }
      catch (error) { return [kind, {status: 'unknown', error: String(error)}]; }
    })) as ReturnType<EvolutionManager['getRetentionReport']>;
  }

  private nextRetainedId(kind: EvolutionArchiveKind, prefix: string, live: {id: string}[]): string {
    const records = [...live, ...this.archive.localEntries(kind)];
    const max = records.reduce((n, record) => {
      const suffix = record.id.startsWith(prefix + '-') ? record.id.slice(prefix.length + 1) : '';
      if (!/^[0-9]+$/.test(suffix)) return n;
      const value = Number(suffix);
      if (!Number.isSafeInteger(value)) throw new Error(`Evolution ${kind} IDs exhausted`);
      return Math.max(n, value);
    }, 0);
    if (!Number.isSafeInteger(max + 1)) throw new Error(`Evolution ${kind} IDs exhausted`);
    return `${prefix}-${String(max + 1).padStart(3, '0')}`;
  }

  // ── Evolution Queue ─────────────────────────────────────────────

  private loadEvolution(): EvolutionState {
    return this.readFile<EvolutionState>('evolution-queue', {
      proposals: [],
      stats: { ...this.retentionStats('proposals', []), totalProposals: 0, byStatus: {}, byType: {}, lastUpdated: this.now() },
    });
  }

  private computeEvolutionStateStats(state: EvolutionState): EvolutionState['stats'] {
    // Recompute stats
    const statusCounts: Record<string, number> = {};
    const typeCounts: Record<string, number> = {};
    for (const p of state.proposals) {
      statusCounts[p.status] = (statusCounts[p.status] || 0) + 1;
      typeCounts[p.type] = (typeCounts[p.type] || 0) + 1;
    }
    return {
      ...this.retentionStats('proposals', state.proposals),
      totalProposals: state.proposals.length,
      byStatus: statusCounts,
      byType: typeCounts,
      lastUpdated: this.now(),
    };
  }

  private saveEvolution(state: EvolutionState): void {
    state.proposals = this.retain('proposals', state.proposals);
    state.stats = this.computeEvolutionStateStats(state);

    this.writeFile('evolution-queue', state);
  }

  private nextProposalId(state: EvolutionState): string {
    return this.nextRetainedId('proposals', 'EVO', state.proposals);
  }

  addProposal(opts: {
    title: string;
    source: string;
    description: string;
    type: EvolutionType;
    impact?: 'high' | 'medium' | 'low';
    effort?: 'high' | 'medium' | 'low';
    proposedBy?: string;
    tags?: string[];
  }): EvolutionProposal {
    const state = this.loadEvolution();
    const id = this.nextProposalId(state);
    const proposal: EvolutionProposal = {
      id,
      title: opts.title,
      source: opts.source,
      description: opts.description,
      type: opts.type,
      impact: opts.impact || 'medium',
      effort: opts.effort || 'medium',
      status: 'proposed',
      proposedBy: opts.proposedBy || 'agent',
      proposedAt: this.now(),
      tags: opts.tags,
    };
    // WikiClaim Phase 2: create cluster MemoryEntity and capture entityId BEFORE
    // saving JSON, so the persisted proposal carries its cluster reference.
    // Failure to create the cluster entity is logged and swallowed inside
    // createClusterEntity — the proposal still ships with `entityId: undefined`.
    const entityId = this.createClusterEntity(proposal);
    if (entityId) proposal.entityId = entityId;

    state.proposals.push(proposal);
    this.saveEvolution(state);

    // TaskFlow Phase 3a shadow-write — best-effort, JSON remains source of truth.
    void this.dualWriteCreate(proposal);

    return proposal;
  }

  updateProposalStatus(id: string, status: EvolutionStatus, resolution?: string): boolean {
    const state = this.loadEvolution();
    const proposal = state.proposals.find(p => p.id === id);
    if (!proposal) return false;
    const prevStatus = proposal.status;
    proposal.status = status;
    if (resolution) proposal.resolution = resolution;
    if (status === 'implemented') proposal.implementedAt = this.now();
    this.saveEvolution(state);

    // Feed decision to TrustElevationTracker for acceptance rate tracking
    if (this.trustElevationTracker && (status === 'approved' || status === 'rejected')) {
      const decision = status === 'approved' ? 'approved' : 'rejected';
      this.trustElevationTracker.recordProposalDecision(proposal, decision, false);
    }

    // TaskFlow Phase 3a shadow-write — best-effort, JSON remains source of truth.
    const action = statusToFlowAction(prevStatus, status, resolution);
    void this.dualWriteTransition(id, action);

    return true;
  }

  /**
   * Process a proposal through the autonomous evolution pipeline.
   * If in autonomous mode and the review approves with safe scope,
   * the proposal is auto-implemented via sidecar pattern.
   *
   * Returns the action taken, or null if autonomous modules aren't wired.
   */
  processProposalAutonomously(
    proposalId: string,
    review: ReviewResult,
  ): { action: string; reason: string } | null {
    if (!this.autonomousEvolution || !this.autonomyManager) return null;

    const resolved = this.autonomyManager.getResolvedState();
    const isAutonomous = resolved.evolutionApprovalMode === 'autonomous';

    const evaluation = this.autonomousEvolution.evaluateForAutoImplementation(review, isAutonomous);

    const state = this.loadEvolution();
    const proposal = state.proposals.find(p => p.id === proposalId);
    if (!proposal) return null;

    switch (evaluation.action) {
      case 'auto-implement':
        // Auto-approve and create notification
        this.updateProposalStatus(proposalId, 'approved', evaluation.reason);
        this.autonomousEvolution.createNotification(proposal, 'auto-implemented', review, evaluation.reason);
        break;
      case 'reject':
        this.updateProposalStatus(proposalId, 'rejected', evaluation.reason);
        this.autonomousEvolution.createNotification(proposal, 'rejected', review, evaluation.reason);
        break;
      case 'needs-review':
        this.autonomousEvolution.createNotification(proposal, 'needs-review', review, evaluation.reason);
        break;
      case 'queue-for-approval':
        // Stays as proposed — human will approve via API
        break;
    }

    return { action: evaluation.action, reason: evaluation.reason };
  }

  listProposals(filter?: { status?: EvolutionStatus; type?: EvolutionType }): EvolutionProposal[] {
    const state = this.loadEvolution();
    let proposals = state.proposals;
    if (filter?.status) proposals = proposals.filter(p => p.status === filter.status);
    if (filter?.type) proposals = proposals.filter(p => p.type === filter.type);
    return proposals;
  }

  getEvolutionStats(): EvolutionState['stats'] {
    return this.computeEvolutionStateStats(this.loadEvolution());
  }

  // ── Learning Registry ───────────────────────────────────────────

  private loadLearnings(): LearningState {
    return this.readFile<LearningState>('learning-registry', {
      learnings: [],
      stats: { ...this.retentionStats('learnings', []), totalLearnings: 0, applied: 0, pending: 0, byCategory: {}, lastUpdated: this.now() },
    });
  }

  private computeLearningStateStats(state: LearningState): LearningState['stats'] {
    const categoryCounts: Record<string, number> = {};
    let applied = 0;
    for (const l of state.learnings) {
      categoryCounts[l.category] = (categoryCounts[l.category] || 0) + 1;
      if (l.applied) applied++;
    }
    return {
      ...this.retentionStats('learnings', state.learnings),
      totalLearnings: state.learnings.length,
      applied,
      pending: state.learnings.length - applied,
      byCategory: categoryCounts,
      lastUpdated: this.now(),
    };
  }

  private saveLearnings(state: LearningState): void {
    const beforePrune = state.learnings;
    state.learnings = this.retain('learnings', state.learnings);
    state.stats = this.computeLearningStateStats(state);

    this.writeFile('learning-registry', state);

    // Preserve the final full-content put for evicted records. The archive-inclusive
    // reconciler retries failures; operational eviction is never a memory deletion.
    const emitter = this.learningReplication;
    if (emitter) {
      // Hot-list eviction preserves memory; it never emits deletion authority.
      // Standby-write-wedge fix (see saveActions): re-emit ONLY changed learnings. The old
      // "re-emit every survivor" made each write O(records × journalBytes) synchronous
      // journal scans; a status/applied change alters the fingerprint so it still re-emits.
      for (const l of beforePrune) {
        const fp = this.emitFingerprint(l);
        if (this.lastEmittedLearningFp.get(l.id) === fp) continue; // unchanged ⇒ skip re-emit
        try {
          emitter.emitPut(l);
          this.lastEmittedLearningFp.set(l.id, fp);
        } catch {
          // @silent-fallback-ok: replication remains best-effort — replication is
          // best-effort and must never break the local write. The fingerprint is NOT
          // recorded on a throw so the next save retries this record.
        }
      }
    }
  }

  private nextLearningId(state: LearningState): string {
    return this.nextRetainedId('learnings', 'LRN', state.learnings);
  }

  addLearning(opts: {
    title: string;
    category: string;
    description: string;
    source: LearningSource;
    tags?: string[];
    evolutionRelevance?: string;
  }): LearningEntry {
    const state = this.loadLearnings();
    const id = this.nextLearningId(state);
    const learning: LearningEntry = {
      id,
      title: opts.title,
      category: opts.category,
      description: opts.description,
      source: opts.source,
      tags: opts.tags || [],
      applied: false,
      evolutionRelevance: opts.evolutionRelevance,
    };
    state.learnings.push(learning);
    this.saveLearnings(state);
    return learning;
  }

  markLearningApplied(id: string, appliedTo: string): boolean {
    const state = this.loadLearnings();
    const learning = state.learnings.find(l => l.id === id);
    if (!learning) return false;
    learning.applied = true;
    learning.appliedTo = appliedTo;
    this.saveLearnings(state);
    return true;
  }

  listLearnings(filter?: { category?: string; applied?: boolean }): LearningEntry[] {
    const state = this.loadLearnings();
    let learnings = state.learnings;
    if (filter?.category) learnings = learnings.filter(l => l.category === filter.category);
    if (filter?.applied !== undefined) learnings = learnings.filter(l => l.applied === filter.applied);
    return learnings;
  }

  /** Archive-inclusive current projection for puts-only repair. Live records win by replication identity. */
  listLearningsForReplication(): LearningEntry[] {
    const records = new Map<string, LearningEntry>();
    for (const row of this.archive.localEntries('learnings') as LearningEntry[]) {
      const key = deriveLearningRecordKey(row.title, row.category, row.source);
      if (key) records.set(key, row);
    }
    for (const row of this.listLearnings()) {
      const key = deriveLearningRecordKey(row.title, row.category, row.source);
      if (key) records.set(key, row);
    }
    return [...records.values()];
  }

  listActionsForReplication(): ActionItem[] {
    const records = new Map<string, ActionItem>();
    for (const entry of this.loadActionArchive()) {
      const row: ActionItem = entry.class === 'retention' || entry.restoredAt ? entry.action : {
        ...entry.action, status: 'cancelled', resolution: 'auto-archived after long inactivity; restorable',
      };
      const key = deriveEvolutionActionRecordKey(row.title, row.commitTo, row.createdAt);
      if (key) records.set(key, row);
    }
    for (const row of this.listActions()) {
      const key = deriveEvolutionActionRecordKey(row.title, row.commitTo, row.createdAt);
      if (key) records.set(key, row);
    }
    return [...records.values()];
  }

  getLearningStats(): LearningState['stats'] {
    return this.computeLearningStateStats(this.loadLearnings());
  }

  // ── Capability Gap Tracker ──────────────────────────────────────

  private loadGaps(): GapState {
    return this.readFile<GapState>('capability-gaps', {
      gaps: [],
      stats: { ...this.retentionStats('gaps', []), totalGaps: 0, bySeverity: {}, byCategory: {}, addressed: 0, lastUpdated: this.now() },
    });
  }

  private computeGapStateStats(state: GapState): GapState['stats'] {
    const severityCounts: Record<string, number> = {};
    const categoryCounts: Record<string, number> = {};
    let addressed = 0;
    for (const g of state.gaps) {
      severityCounts[g.severity] = (severityCounts[g.severity] || 0) + 1;
      categoryCounts[g.category] = (categoryCounts[g.category] || 0) + 1;
      if (g.status === 'addressed') addressed++;
    }
    return {
      ...this.retentionStats('gaps', state.gaps),
      totalGaps: state.gaps.length,
      bySeverity: severityCounts,
      byCategory: categoryCounts,
      addressed,
      lastUpdated: this.now(),
    };
  }

  private saveGaps(state: GapState): void {
    state.gaps = this.retain('gaps', state.gaps);
    state.stats = this.computeGapStateStats(state);

    this.writeFile('capability-gaps', state);
  }

  private nextGapId(state: GapState): string {
    return this.nextRetainedId('gaps', 'GAP', state.gaps);
  }

  addGap(opts: {
    title: string;
    category: GapCategory;
    severity: 'critical' | 'high' | 'medium' | 'low';
    description: string;
    context: string;
    platform?: string;
    session?: string;
    currentState?: string;
    proposedSolution?: string;
  }): CapabilityGap {
    const state = this.loadGaps();
    const id = this.nextGapId(state);
    const gap: CapabilityGap = {
      id,
      title: opts.title,
      category: opts.category,
      severity: opts.severity,
      description: opts.description,
      discoveredFrom: {
        context: opts.context,
        platform: opts.platform,
        discoveredAt: this.now(),
        session: opts.session,
      },
      currentState: opts.currentState || 'Not implemented',
      proposedSolution: opts.proposedSolution,
      status: 'identified',
    };
    state.gaps.push(gap);
    this.saveGaps(state);
    return gap;
  }

  addressGap(id: string, resolution: string): boolean {
    const state = this.loadGaps();
    const gap = state.gaps.find(g => g.id === id);
    if (!gap) return false;
    gap.status = 'addressed';
    gap.resolution = resolution;
    gap.addressedAt = this.now();
    this.saveGaps(state);
    return true;
  }

  listGaps(filter?: { severity?: string; category?: GapCategory; status?: string }): CapabilityGap[] {
    const state = this.loadGaps();
    let gaps = state.gaps;
    if (filter?.severity) gaps = gaps.filter(g => g.severity === filter.severity);
    if (filter?.category) gaps = gaps.filter(g => g.category === filter.category);
    if (filter?.status) gaps = gaps.filter(g => g.status === filter.status);
    return gaps;
  }

  getGapStats(): GapState['stats'] {
    return this.computeGapStateStats(this.loadGaps());
  }

  // ── Action Queue ────────────────────────────────────────────────

  private loadActions(): ActionState {
    return this.readFile<ActionState>('action-queue', {
      actions: [],
      stats: { ...this.retentionStats('actions', []), totalActions: 0, pending: 0, completed: 0, overdue: 0, lastUpdated: this.now() },
    });
  }

  /** At most one run is planned beside the regular interval, so that runs never add up to a second chain. */
  private planAutoExpirySweep(delayMs: number): void {
    if (this.nextAutoExpirySweep) return;
    this.nextAutoExpirySweep = setTimeout(() => {
      this.nextAutoExpirySweep = null;
      this.runActionAutoExpirySweep();
    }, delayMs);
    this.nextAutoExpirySweep.unref();
  }

  /**
   * Archive only stale, ordinary PENDING actions (CMT-1132). Age cannot prove an
   * action is dead, so nothing here is destroyed: the full record is written to
   * the archive FIRST, and a failed archive write leaves the queue untouched.
   * Taking the row out of the queue is coalesced through one saveActions call and
   * emits NO tombstone; peers get a `cancelled` put instead, which a restore can
   * undo. A row marked cancelled in place would not do: the queue cap prunes
   * terminal rows first, so at saturation it would be gone in the same save.
   * A long list goes in batches, one a minute, so that no run holds the server.
   */
  runActionAutoExpirySweep(): { scanned: number; eligible: number; expired: number; dryRun: boolean } {
    const cfg = this.config.autoExpiry;
    const dryRun = cfg?.dryRun ?? true;
    const state = this.loadActions();
    const maxAgeDays = Math.max(1, cfg?.maxAgeDays ?? 21);
    const cutoff = Date.now() - maxAgeDays * 86_400_000;
    const eligibleIds = new Set<string>();
    const batchIds = new Set<string>();
    const items: AutoExpiryLedgerItem[] = [];
    for (const action of state.actions) {
      if (action.status !== 'pending') continue;
      // High and critical actions stay available for the daily work list.
      if (action.priority === 'critical' || action.priority === 'high') continue;
      if (action.tags?.some((tag) => tag.toLowerCase() === 'pinned')) continue;
      if (action.autoExpiryHold) continue;
      if (action.dueBy) {
        // A dated action must be overdue by the full age bound, not merely past
        // due: freshly-overdue items are what the overdue check resurfaces.
        const due = Date.parse(action.dueBy);
        if (!Number.isFinite(due) || due >= cutoff) continue;
      }
      const created = Date.parse(action.createdAt);
      if (!Number.isFinite(created) || created >= cutoff) continue;
      eligibleIds.add(action.id);
      if (!dryRun && eligibleIds.size > AUTO_EXPIRY_BATCH) continue; // counted, archived by a later batch
      batchIds.add(action.id);
      const optOut = action.followThroughOptOutReason?.trim();
      items.push({
        id: action.id,
        title: action.title.slice(0, 200),
        ageDays: Math.floor((Date.now() - created) / 86_400_000),
        class: action.dueBy ? 'long-overdue' : optOut ? 'opted-out' : 'undated',
        applied: !dryRun,
        ...(optOut ? { reason: `created with no follow-through needed ("${optOut.slice(0, 200)}")` } : {}),
      });
    }
    let expired = 0;
    if (!dryRun && eligibleIds.size > 0) {
      const archivedActions = state.actions.filter((action) => batchIds.has(action.id));
      if (this.archiveActions(archivedActions, items)) {
        state.actions = state.actions.filter((action) => !batchIds.has(action.id));
        this.saveActions(state); // ONE durable write; removed here, so no tombstone.
        this.emitArchivedActions(archivedActions);
        expired = batchIds.size;
        if (cfg?.enabled && eligibleIds.size > expired) this.planAutoExpirySweep(AUTO_EXPIRY_NEXT_BATCH_MS);
      } else {
        for (const item of items) item.applied = false;
      }
    }
    // CMT-1118: the would-expire (or expired) ids, durable for the dry-run review.
    this.actionAutoExpiryLedger.record({
      dryRun,
      maxAgeDays,
      scanned: state.actions.length + expired,
      eligible: eligibleIds.size,
      expired,
      items,
    });
    console.log(`[EvolutionManager] Action auto-expiry sweep: scanned=${state.actions.length + expired} eligible=${eligibleIds.size} expired=${expired} dryRun=${dryRun} maxAgeDays=${maxAgeDays}`);
    return { scanned: state.actions.length + expired, eligible: eligibleIds.size, expired, dryRun };
  }

  /**
   * Strict read: a damaged archive must stop the sweep, because the tolerant
   * `readFile` would hand back an empty archive and the next write would erase it.
   */
  private loadActionArchive(): ActionArchiveEntry[] {
    return this.archive.read().entries;
  }

  /** Returns false, having changed nothing, when the archive cannot be written. */
  private archiveActions(actions: ActionItem[], items: AutoExpiryLedgerItem[]): boolean {
    try {
      const archivedAt = this.now();
      const byId = new Map(items.map((item) => [item.id, item]));
      // Preserve every version; identical retry snapshots are idempotent.
      const entries = this.loadActionArchive();
      for (const action of actions) {
        if (entries.some(entry => !entry.restoredAt && this.emitFingerprint(entry.action) === this.emitFingerprint(action))) continue;
        const item = byId.get(action.id);
        entries.push({
          action,
          archivedAt,
          ageDays: item?.ageDays ?? 0,
          class: item?.class ?? 'undated',
          ...(item?.reason ? { reason: item.reason } : {}),
        });
      }
      this.archive.write({ ...this.archive.read(), entries });
      return true;
    } catch (err) {
      // @silent-fallback-ok: refusing is the safe outcome; the rows stay queued and the next sweep retries.
      console.warn(`[EvolutionManager] Action archive unavailable, nothing removed: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }

  /** Tell peers an archived action is closed, in a form a later put can reverse. */
  private emitArchivedActions(actions: ActionItem[]): void {
    for (const action of actions) {
      this.lastEmittedActionFp.delete(action.id);
      if (!this.actionReplication) continue;
      try {
        this.actionReplication.emitPut({ ...action, status: 'cancelled', resolution: 'auto-archived after long inactivity; restorable' });
      } catch {
        // @silent-fallback-ok: replication is best-effort, as in saveActions; the archive is already durable.
      }
    }
  }

  listArchivedActions(): ActionArchiveEntry[] {
    return this.loadActionArchive();
  }

  /**
   * Put an archived action back in the queue. It returns held: its age is
   * unchanged, so without a hold the next sweep would archive it again.
   */
  restoreArchivedAction(id: string): ActionItem | 'not-archived' | 'id-in-use' {
    const entries = this.loadActionArchive();
    const entry = [...entries].reverse().find((candidate) => candidate.action.id === id && !candidate.restoredAt);
    if (!entry) return 'not-archived';
    const state = this.loadActions();
    if (state.actions.some((action) => action.id === id)) return 'id-in-use';
    const restoredAt = this.now();
    const action: ActionItem = { ...entry.action, autoExpiryHold: { reason: 'restored from the auto-expiry archive', setAt: restoredAt } };
    state.actions.push(action);
    this.saveActions(state);
    // Retention may have archived another terminal action while saving the restored
    // row. Merge the marker into the fresh document; never replace its new history.
    const latest = this.archive.read();
    const restoredEntry = [...latest.entries].reverse().find(candidate =>
      candidate.archivedAt === entry.archivedAt && this.emitFingerprint(candidate.action) === this.emitFingerprint(entry.action));
    if (!restoredEntry) throw new Error('restored archive snapshot unavailable');
    restoredEntry.restoredAt = restoredAt;
    this.archive.write(latest);
    return action;
  }

  private computeActionStateStats(state: ActionState): ActionState['stats'] {
    let pending = 0, completed = 0, overdue = 0;
    const now = new Date();
    for (const a of state.actions) {
      if (a.status === 'completed') completed++;
      else if (a.status === 'pending' || a.status === 'in_progress') {
        pending++;
        if (a.dueBy && new Date(a.dueBy) < now) overdue++;
      }
    }
    return {
      ...this.retentionStats('actions', state.actions),
      totalActions: state.actions.length,
      pending,
      completed,
      overdue,
      lastUpdated: this.now(),
    };
  }

  private saveActions(state: ActionState): void {
    const beforePrune = state.actions;
    state.actions = this.retain('actions', state.actions);
    state.stats = this.computeActionStateStats(state);

    this.writeFile('action-queue', state);

    // Preserve the final put (including status changes) without deletion tombstones.
    // Full-content custody and puts-only repair remain available from the archive.
    const emitter = this.actionReplication;
    if (emitter) {
      // Hot-list eviction preserves memory; it never emits deletion authority.
      // Standby-write-wedge fix: re-emit ONLY records whose content changed since their last
      // emit. Re-emitting every unchanged survivor (the old behavior) turned each write into
      // O(records × journalBytes) synchronous journal scans (loadWitness materializes the
      // whole store per emit) — the event-loop wedge. A status change alters the fingerprint,
      // so the load-bearing "a peer sees the latest status" property is preserved.
      for (const a of beforePrune) {
        const fp = this.emitFingerprint(a);
        if (this.lastEmittedActionFp.get(a.id) === fp) continue; // unchanged ⇒ skip re-emit
        try {
          emitter.emitPut(a);
          this.lastEmittedActionFp.set(a.id, fp); // record only after a successful emit
        } catch {
          // @silent-fallback-ok: replication remains best-effort — replication is best-effort
          // and must never break the local write. The fingerprint is NOT recorded on a throw
          // so the next save retries this record.
        }
      }
    }
  }

  private nextActionId(state: ActionState): string {
    return this.nextRetainedId('actions', 'ACT', state.actions);
  }

  addAction(opts: {
    title: string;
    description: string;
    priority?: 'critical' | 'high' | 'medium' | 'low';
    commitTo?: string;
    dueBy?: string;
    followThroughOptOutReason?: string;
    source?: ActionItem['source'];
    tags?: string[];
  }): ActionItem {
    const state = this.loadActions();
    const id = this.nextActionId(state);
    const action: ActionItem = {
      id,
      title: opts.title,
      description: opts.description,
      priority: opts.priority || 'medium',
      status: 'pending',
      commitTo: opts.commitTo,
      createdAt: this.now(),
      dueBy: opts.dueBy,
      followThroughOptOutReason: opts.followThroughOptOutReason,
      source: opts.source,
      tags: opts.tags,
    };
    state.actions.push(action);
    this.saveActions(state);
    return action;
  }

  updateAction(id: string, updates: {
    dueBy?: string;
    status?: ActionItem['status'];
    resolution?: string;
    /** CMT-1132: a hold to set, or null to clear one. */
    autoExpiryHold?: ActionItem['autoExpiryHold'] | null;
  }): boolean {
    const state = this.loadActions();
    const action = state.actions.find(a => a.id === id);
    if (!action) return false;
    if (state.workSince?.[id] !== undefined && (updates.status === 'completed' || updates.status === 'cancelled')
      && !updates.resolution?.trim()) return false;
    if (updates.dueBy !== undefined) {
      action.dueBy = updates.dueBy;
      delete action.followThroughOptOutReason;
    }
    if (updates.dueBy || updates.status === 'completed' || updates.status === 'cancelled') {
      if (state.workSince) delete state.workSince[id];
    }
    if (updates.autoExpiryHold === null) delete action.autoExpiryHold;
    else if (updates.autoExpiryHold) action.autoExpiryHold = updates.autoExpiryHold;
    if (updates.status) {
      action.status = updates.status;
      if (updates.status === 'completed') action.completedAt = this.now();
    }
    if (updates.resolution) action.resolution = updates.resolution;
    this.saveActions(state);
    return true;
  }

  listActions(filter?: { status?: ActionItem['status']; priority?: string }): ActionItem[] {
    const state = this.loadActions();
    let actions = state.actions;
    if (filter?.status) actions = actions.filter(a => a.status === filter.status);
    if (filter?.priority) actions = actions.filter(a => a.priority === filter.priority);
    return actions;
  }

  /** The existing four-hour job records a wait, never a change of status. */
  refreshActionWork(now = Date.now()): number {
    const state = this.loadActions();
    const waiting: Record<string, number> = {};
    for (const a of state.actions) {
      if (a.status !== 'pending' && a.status !== 'in_progress') continue;
      const due = Date.parse(a.dueBy ?? "");
      if (Number.isFinite(due) ? due < now
        : (a.priority === 'high' || a.priority === 'critical') && now - Date.parse(a.createdAt) > 14 * 86_400_000) {
        waiting[a.id] = state.workSince?.[a.id] ?? now;
      }
    }
    if (JSON.stringify(waiting) !== JSON.stringify(state.workSince ?? {})) {
      state.workSince = waiting;
      this.writeFile('action-queue', state);
    }
    return Object.keys(waiting).length;
  }

  actionWork(now = Date.now()) {
    const state = this.loadActions();
    return state.actions.flatMap((a) => {
      const since = state.workSince?.[a.id];
      if (typeof since !== 'number' || (a.status !== 'pending' && a.status !== 'in_progress')) return [];
      return [{ id: a.id, since, late: now - since >= 3 * 86_400_000, priority: a.priority, reason: Number.isFinite(Date.parse(a.dueBy ?? '')) ? 'overdue' : 'undated' }];
    }).sort((a, b) => a.since - b.since);
  }

  /** The coordinator reads the details locally. Keep free text out of handoffs. */
  actionWorkLetter(now = Date.now()): string {
    const rank = { critical: 0, high: 1, medium: 2, low: 2 };
    const rows = this.actionWork(now).sort((a, b) => rank[a.priority] - rank[b.priority] || a.since - b.since);
    if (!rows.length) return '';
    return [
      'Actions awaiting an answer (' + rows.length + '). Late: ' + rows.filter(a => a.late).length + '.',
      'Use PATCH /evolution/actions/<id> with a future dueBy timestamp, completed status with proof in resolution, or cancelled status with a reason in resolution. Keep this within agent sessions.',
      ...rows.slice(0, 10).map((a) => '- ' + a.id + ', ' + a.reason + (a.late ? ', LATE' : '')),
      'Read GET /evolution/actions/work-list for every entry and GET /evolution/actions for details.',
    ].join('\n');
  }

  /** Only the fallback without a daily intent review needs its own send clock. */
  workLetterDue(now: number): boolean {
    const last = this.loadActions().lastWorkLetter;
    return last === undefined || now - last >= 86_400_000;
  }

  recordWorkLetter(now: number): void {
    const state = this.loadActions();
    state.lastWorkLetter = now;
    this.writeFile('action-queue', state);
  }

  getOverdueActions(): ActionItem[] {
    const state = this.loadActions();
    const now = new Date();
    return state.actions.filter(a =>
      (a.status === 'pending' || a.status === 'in_progress') &&
      a.dueBy && new Date(a.dueBy) < now
    );
  }

  /**
   * Tag that opts an action into pre-deadline surfacing.
   *
   * Set at creation (`POST /evolution/actions` accepts `tags`). An action does
   * NOT need it to be surfaced once overdue — see getFastTrackItems.
   */
  static readonly FAST_TRACK_TAG = 'fast-track';

  /** How many lane rows the rendered brief prints before summarising the rest. */
  private static readonly BRIEF_LINE_CAP = 5;

  /** How many lane rows the brief carries. The counts stay whole. */
  private static readonly BRIEF_ITEM_CAP = 20;

  /**
   * How long an overdue row stays in the lane when it is neither marked nor critical. An agent with a long backlog
   * would otherwise open every session with the same old rows, and nobody reads that twice.
   */
  private static readonly UNMARKED_OVERDUE_MS = 7 * 24 * 3_600_000;

  /** The reason is free text; a row in the brief stays one readable line. A cut one ends in "…". */
  private static readonly BLOCKING_MAX_CHARS = 200;

  /**
   * The evolution fast-track lane, overdue rows first.
   *
   * The 4-hourly `evolution-overdue-check` job keeps one dashboard row with the
   * COUNT of overdue items and leaves the items to the agent's sessions. This lane
   * names them to a session. It also shows a marked item before it slips, and
   * whether past deadlines were met.
   *
   * Ordering is deliberate: most-overdue first (the thing that has been ignored
   * longest leads), then soonest in-window deadline.
   */
  getFastTrackItems(): FastTrackItem[] {
    const actions = this.loadActions().actions;
    const nowMs = Date.parse(this.now());
    const rows: FastTrackItem[] = [];

    for (const action of actions) {
      if (action.status !== 'pending' && action.status !== 'in_progress') continue;
      if (!action.dueBy) continue;
      const dueMs = Date.parse(action.dueBy);
      if (Number.isNaN(dueMs)) continue;

      const marked = (action.tags ?? []).includes(EvolutionManager.FAST_TRACK_TAG);
      const overdue = dueMs < nowMs;
      // A marked row is surfaced before its deadline and until it is closed, a critical
      // one from its deadline until it is closed, any other in the first days after it.
      if (!marked && !overdue) continue;
      if (!marked && action.priority !== 'critical' && nowMs - dueMs > EvolutionManager.UNMARKED_OVERDUE_MS) continue;

      const reason = action.source?.context;
      const max = EvolutionManager.BLOCKING_MAX_CHARS;
      const base = {
        id: action.id,
        title: action.title,
        priority: action.priority,
        status: action.status,
        dueBy: action.dueBy,
        marked,
        ...(reason ? { blocking: reason.length > max ? `${reason.slice(0, max)}…` : reason } : {}),
      };
      // Both directions round toward urgency: overdue floors ("at LEAST this
      // long ignored"), remaining ceils ("at MOST this long left"). Flooring
      // the remainder would render a deadline 5h out as "due in 4h".
      rows.push(overdue
        ? { ...base, state: 'overdue', hoursOverdue: Math.floor((nowMs - dueMs) / 3_600_000) }
        : { ...base, state: 'in-window', hoursRemaining: Math.ceil((dueMs - nowMs) / 3_600_000) });
    }

    return rows.sort((a, b) => {
      if (a.state !== b.state) return a.state === 'overdue' ? -1 : 1;
      if (a.state === 'overdue') return (b.hoursOverdue ?? 0) - (a.hoursOverdue ?? 0);
      return Date.parse(a.dueBy) - Date.parse(b.dueBy);
    });
  }

  /**
   * Deadline follow-through over completed, dated actions.
   *
   * Returns null rather than a rate when nothing dated has completed yet: a 0%
   * or 100% computed from an empty denominator reads as a verdict when it is
   * really an absence of evidence.
   */
  private getDeadlineFollowThrough(): { met: number; total: number; rate: number } | null {
    let met = 0;
    let total = 0;
    for (const action of this.loadActions().actions) {
      if (action.status !== 'completed') continue;
      if (!action.dueBy || !action.completedAt) continue;
      const due = Date.parse(action.dueBy);
      const done = Date.parse(action.completedAt);
      if (Number.isNaN(due) || Number.isNaN(done)) continue;
      total += 1;
      if (done <= due) met += 1;
    }
    if (total === 0) return null;
    return { met, total, rate: Math.round((met / total) * 100) / 100 };
  }

  /**
   * What the session-start hook reads.
   *
   * `lines` is rendered here, not in bash, so every hook copy surfaces the same
   * text. It is empty when the lane is empty — a forcing function that prints
   * "all clear" every session teaches the reader to skip the block.
   */
  getSessionBrief(hasCoordinator = false): EvolutionSessionBrief {
    const items = this.getFastTrackItems();
    const overdue = items.filter(i => i.state === 'overdue');
    const inWindow = items.filter(i => i.state === 'in-window');
    const datedPendingCount = this.loadActions().actions.filter(a =>
      (a.status === 'pending' || a.status === 'in_progress') && !!a.dueBy).length;
    const onTimeRate = this.getDeadlineFollowThrough();

    const lines: string[] = [];
    // The named session gets the list as a letter. What stays unanswered for three days shows here too: the letter may not have left.
    const work = this.actionWork().filter(a => !hasCoordinator || a.late);
    if (work.length) {
      lines.push('Agent work list (' + work.length + '): ' + work.slice(0, 6).map(a => a.id + (a.late ? ' LATE' : '')).join(', ')
        + '. Read GET /evolution/actions/work-list. Give each a day, proof of completion or a reason to drop it. Keep this within agent sessions.');
    }
    if (items.length > 0) {
      const head = [
        overdue.length > 0 ? `${overdue.length} OVERDUE` : null,
        inWindow.length > 0 ? `${inWindow.length} in-window` : null,
      ].filter(Boolean).join(', ');
      lines.push(`${overdue.length > 0 ? '🔴' : '🟡'} EVOLUTION FAST-TRACK: ${head}`);

      for (const item of items.slice(0, EvolutionManager.BRIEF_LINE_CAP)) {
        const when = item.state === 'overdue'
          ? `OVERDUE ${item.hoursOverdue}h`
          : `due in ${item.hoursRemaining}h`;
        const why = item.blocking ? ` — blocking: ${item.blocking}` : '';
        lines.push(`  [${when}] ${item.id} ${item.title}${why}`);
      }
      const hidden = items.length - EvolutionManager.BRIEF_LINE_CAP;
      if (hidden > 0) lines.push(`  ... +${hidden} more — GET /evolution/actions/overdue lists every overdue one`);

      lines.push('  → resolve: PATCH /evolution/actions/<id> {"status":"completed","resolution":"..."}');
      lines.push('    or cancel it with a reason. Left open, it comes back next session: a critical or fast-track one until closed, any other for 7 days.');
      if (onTimeRate) {
        lines.push(`  deadline follow-through so far: ${onTimeRate.met}/${onTimeRate.total} (${Math.round(onTimeRate.rate * 100)}%)`);
      }
    }

    return {
      overdueCount: overdue.length,
      inWindowCount: inWindow.length,
      datedPendingCount,
      items: items.slice(0, EvolutionManager.BRIEF_ITEM_CAP),
      onTimeRate,
      lines,
    };
  }

  getActionStats(): ActionState['stats'] {
    return this.computeActionStateStats(this.loadActions());
  }

  // ── Cross-System Queries ────────────────────────────────────────

  /**
   * Get a full dashboard of evolution health.
   * Useful for session-start orientation and status reporting.
   */
  getDashboard(): {
    evolution: EvolutionState['stats'];
    learnings: LearningState['stats'];
    gaps: GapState['stats'];
    actions: ActionState['stats'];
    highlights: string[];
  } {
    const evolution = this.getEvolutionStats();
    const learnings = this.getLearningStats();
    const gaps = this.getGapStats();
    const actions = this.getActionStats();
    const overdue = this.getOverdueActions();

    const highlights: string[] = [];
    const proposed = evolution.byStatus['proposed'] || 0;
    if (proposed > 0) highlights.push(`${proposed} evolution proposal(s) awaiting review`);
    if (learnings.pending > 0) highlights.push(`${learnings.pending} learning(s) not yet applied`);
    const criticalGaps = gaps.bySeverity['critical'] || 0;
    if (criticalGaps > 0) highlights.push(`${criticalGaps} critical capability gap(s)`);
    if (overdue.length > 0) highlights.push(`${overdue.length} overdue action item(s)`);
    if (highlights.length === 0) highlights.push('All systems healthy — no pending evolution items');

    return { evolution, learnings, gaps, actions, highlights };
  }

  // ── Implicit Evolution Detection ──────────────────────────────
  //
  // Inspired by Dawn's REC-52-2 pattern: scan open gaps and proposals
  // to detect when a capability need is already satisfied by existing
  // infrastructure (implemented proposals, applied learnings, addressed gaps).
  // This prevents duplicate proposals and accelerates the feedback loop.

  /**
   * Detect gaps or proposals that may already be resolved by existing infrastructure.
   *
   * Scans open gaps and proposed items against:
   *   - Implemented proposals (already built)
   *   - Applied learnings (already absorbed)
   *   - Addressed gaps (already resolved)
   *
   * Returns items that appear to have implicit resolutions, with evidence.
   */
  detectImplicitEvolution(): Array<{
    type: 'gap' | 'proposal';
    id: string;
    title: string;
    matchedBy: { type: string; id: string; title: string; similarity: string };
  }> {
    const evolutionState = this.loadEvolution();
    const gapState = this.loadGaps();
    const learningState = this.loadLearnings();

    const resolved: Array<{
      type: 'gap' | 'proposal';
      id: string;
      title: string;
      matchedBy: { type: string; id: string; title: string; similarity: string };
    }> = [];

    // Build keyword index from implemented/resolved items
    const implementedProposals = evolutionState.proposals.filter(
      (p: EvolutionProposal) => p.status === 'implemented',
    );
    const appliedLearnings = learningState.learnings.filter(
      (l: LearningEntry) => l.applied,
    );
    const addressedGaps = gapState.gaps.filter((g: CapabilityGap) => g.status === 'addressed');

    // Check open proposals against implemented ones
    const openProposals = evolutionState.proposals.filter(
      (p: EvolutionProposal) => p.status === 'proposed',
    );
    for (const open of openProposals) {
      const match = this.findKeywordMatch(
        open.title + ' ' + open.description,
        [
          ...implementedProposals.map((p: EvolutionProposal) => ({
            type: 'implemented-proposal',
            id: p.id,
            title: p.title,
            text: p.title + ' ' + p.description,
          })),
          ...appliedLearnings.map((l: LearningEntry) => ({
            type: 'applied-learning',
            id: l.id,
            title: l.title,
            text: l.title + ' ' + l.description,
          })),
        ],
      );
      if (match) {
        resolved.push({
          type: 'proposal',
          id: open.id,
          title: open.title,
          matchedBy: match,
        });
      }
    }

    // Check open gaps against resolved infrastructure
    const openGaps = gapState.gaps.filter((g: CapabilityGap) => g.status === 'identified');
    for (const gap of openGaps) {
      const match = this.findKeywordMatch(
        gap.title + ' ' + gap.description,
        [
          ...implementedProposals.map((p: EvolutionProposal) => ({
            type: 'implemented-proposal',
            id: p.id,
            title: p.title,
            text: p.title + ' ' + p.description,
          })),
          ...addressedGaps.map((g2: CapabilityGap) => ({
            type: 'addressed-gap',
            id: g2.id,
            title: g2.title,
            text: g2.title + ' ' + g2.description + ' ' + (g2.resolution || ''),
          })),
        ],
      );
      if (match) {
        resolved.push({
          type: 'gap',
          id: gap.id,
          title: gap.title,
          matchedBy: match,
        });
      }
    }

    return resolved;
  }

  /**
   * Verify that implemented proposals left actual file traces in the workspace.
   *
   * Inspired by Dawn's lesson-behavior-gap analyzer: proposals marked
   * "implemented" should have corresponding infrastructure (hooks, scripts,
   * config entries, code files). Proposals with no detectable traces may be
   * "phantom implementations" — marked done without actual changes.
   *
   * Returns proposals that lack verifiable infrastructure traces.
   */
  verifyImplementationTraces(): Array<{
    id: string;
    title: string;
    implementedAt: string;
    tracesFound: string[];
    verdict: 'verified' | 'unverified' | 'weak';
  }> {
    const evolutionState = this.loadEvolution();
    const implemented = evolutionState.proposals.filter(
      (p: EvolutionProposal) => p.status === 'implemented',
    );

    const results: Array<{
      id: string;
      title: string;
      implementedAt: string;
      tracesFound: string[];
      verdict: 'verified' | 'unverified' | 'weak';
    }> = [];

    // Build search paths
    const projectDir = this.config.stateDir.replace(/\/.instar\/state$/, '');
    const searchDirs = [
      path.join(projectDir, '.instar', 'hooks'),
      path.join(projectDir, '.instar', 'scripts'),
      path.join(projectDir, '.claude', 'hooks'),
      path.join(projectDir, '.claude', 'skills'),
      path.join(projectDir, '.claude', 'scripts'),
    ].filter(d => fs.existsSync(d));

    for (const proposal of implemented) {
      const keywords = this.extractKeywords(proposal.title + ' ' + proposal.description);
      const traces: string[] = [];

      // Check if any file in infrastructure dirs mentions keywords from the proposal
      for (const dir of searchDirs) {
        try {
          const files = fs.readdirSync(dir, { recursive: true }) as string[];
          for (const file of files) {
            const filePath = path.join(dir, String(file));
            try {
              const stat = fs.statSync(filePath);
              if (!stat.isFile()) continue;
              // Check filename match
              const fileName = path.basename(String(file)).toLowerCase();
              const nameKeywords = new Set(fileName.replace(/[^a-z0-9]/g, ' ').split(/\s+/).filter(w => w.length > 2));
              const nameOverlap = [...keywords].filter(k => nameKeywords.has(k));
              if (nameOverlap.length >= 2) {
                traces.push(`filename:${path.relative(projectDir, filePath)}`);
              }
            } catch { /* skip unreadable files */ }
          }
        } catch { /* skip unreadable dirs */ }
      }

      // Check git log for mentions (fast: just search commit messages)
      // Skip this for performance — file traces are sufficient

      const verdict = traces.length >= 2 ? 'verified'
        : traces.length === 1 ? 'weak'
        : 'unverified';

      results.push({
        id: proposal.id,
        title: proposal.title,
        implementedAt: proposal.implementedAt || proposal.proposedAt || '',
        tracesFound: traces,
        verdict,
      });
    }

    return results;
  }

  /**
   * Simple keyword overlap matching. Returns the best match if overlap
   * exceeds a threshold, or null if no match is strong enough.
   */
  private findKeywordMatch(
    query: string,
    candidates: Array<{ type: string; id: string; title: string; text: string }>,
  ): { type: string; id: string; title: string; similarity: string } | null {
    const queryWords = this.extractKeywords(query);
    if (queryWords.size < 2) return null;

    let bestMatch: { type: string; id: string; title: string; similarity: string } | null = null;
    let bestScore = 0;

    for (const candidate of candidates) {
      const candidateWords = this.extractKeywords(candidate.text);
      const intersection = new Set([...queryWords].filter(w => candidateWords.has(w)));
      // Jaccard-like overlap score
      const union = new Set([...queryWords, ...candidateWords]);
      const score = intersection.size / union.size;

      // Require at least 30% overlap and 3+ shared keywords
      if (score > bestScore && score >= 0.3 && intersection.size >= 3) {
        bestScore = score;
        bestMatch = {
          type: candidate.type,
          id: candidate.id,
          title: candidate.title,
          similarity: `${Math.round(score * 100)}% keyword overlap`,
        };
      }
    }

    return bestMatch;
  }

  /**
   * Extract meaningful keywords from text, filtering stop words.
   */
  private extractKeywords(text: string): Set<string> {
    const stopWords = new Set([
      'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
      'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
      'should', 'may', 'might', 'can', 'shall', 'to', 'of', 'in', 'for',
      'on', 'with', 'at', 'by', 'from', 'up', 'about', 'into', 'through',
      'during', 'before', 'after', 'above', 'below', 'between', 'and',
      'but', 'or', 'nor', 'not', 'so', 'yet', 'both', 'either', 'neither',
      'each', 'every', 'all', 'any', 'few', 'more', 'most', 'other',
      'some', 'such', 'no', 'only', 'own', 'same', 'than', 'too', 'very',
      'just', 'because', 'as', 'until', 'while', 'if', 'then', 'that',
      'this', 'these', 'those', 'it', 'its', 'when', 'where', 'which',
      'what', 'who', 'how', 'why', 'also', 'add', 'use', 'using', 'used',
    ]);

    return new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length > 2 && !stopWords.has(w)),
    );
  }
}
