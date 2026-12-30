import { createHash, randomUUID } from 'node:crypto';
import type { Cluster } from '../processor/types.js';
import { agreedView, takenBack, type AgreedTexts } from '../agreedReports.js';
import type { FeedbackProcessingService } from '../processing/FeedbackProcessingService.js';
import { FeedbackDrainStore, isAgedClaimSlot, type AuthorityRecord, type ReadinessProjection } from './FeedbackDrainStore.js';
import type { FeedbackInitiativeConsumer } from './FeedbackInitiativeConsumer.js';
import { FEEDBACK_READINESS_MODEL_TIMEOUT_MS, ReadinessContractViolation, ReadinessOutputRejected, type FeedbackReadinessArbiter, type ReadinessCallDiagnosis, type ReadinessCandidate, type ReadinessDecision } from './FeedbackReadinessArbiter.js';
import { scrubForStore } from '../../core/durableSecretScrub.js';
import { StageBudgetExceeded, unitsThatFit, withStageBudget } from './stageBudget.js';
import { brakePlainWords } from './readinessAuthorityProposal.js';
import type { ReadinessAccountAdmission, ReadinessAdmission, ReadinessAccountMode } from './readinessAccountAdmission.js';
import type { VerifiedTriageAccount } from '../triage/FeedbackTriageAccountSelector.js';

/** Which account served (or was refused for) the latest readiness call. Account id only, never credentials. */
export type ReadinessAccountServing =
  | { state: 'served'; accountId: string; pinned: boolean; verified: boolean; usedPercent: number; at: number }
  | { state: 'shared'; reason: string; observedAccountId: string | null; at: number }
  | { state: 'refused'; reason: string; pinned: boolean; at: number; cause?: string; attempts?: number };

export interface ReadinessAccountStatus {
  mode: ReadinessAccountMode;
  pinnedAccountId: string | null;
  /** Null until this process makes its first readiness call. */
  last: ReadinessAccountServing | null;
}

export const FEEDBACK_DRAIN_SERVICE_STAGE = {
  canonicalPipelineId: 'feedback-factory',
  stage: 'operated-drain',
} as const;

/**
 * Ticks in a row with no usable readiness answer before ONE stall notice is raised: six ticks is
 * about three hours at the 30-minute job cadence. Exposure only. Nothing is demoted on an
 * invocation failure (a timeout, a provider error, a rate limit): the demotion list in
 * docs/specs/feedback-factory-operating-drain.md line 121 is closed and does not include it, and
 * the PIN restore path "is never the default throughput chokepoint". Nothing is retried out of
 * cadence either (line 270: no feature-local retry workflow); the next tick retries as usual.
 * Live 2026-10-14: eight HTTP 429s on the approved model's lane over twelve hours paused the
 * sorter for four days under the earlier three-strike rule.
 */
export const READINESS_STALL_NOTICE_TICKS = 6;
/** A refused serving account puts the due groups back for this long. */
const ACCOUNT_REFUSED_RETRY_MS = 15 * 60 * 1000;
/**
 * Least time left for a readiness call after the first. Live 2026-10-01 a call cost ~9 s of
 * start-up plus ~2.4 s per candidate, which the pace estimate (no start-up term) only covers
 * with ~23 s or more left.
 */
export const MIN_LATER_READINESS_CALL_MS = 25_000;
/** Run note when readiness stopped for lack of tick time after reviewing some candidates; the rest stays due. */
export const READINESS_TIME_EXHAUSTED = 'readiness-time-exhausted-rest-due';
/**
 * Candidates per readiness model call. Live 2026-10-01 (gpt-6-astra via codex-cli): about 3-4 s
 * per candidate, so 10 finished in ~31 s while 50 hit the 60 s call budget twice in a row.
 */
export const READINESS_CHUNK_SIZE = 10;

export interface FeedbackDrainServiceOptions {
  store: FeedbackDrainStore;
  processing: FeedbackProcessingService;
  /** The report texts a model may read, read anew at every run. */
  agreedTexts: () => AgreedTexts;
  consumer: FeedbackInitiativeConsumer;
  arbiter?: FeedbackReadinessArbiter | null;
  authorityId: string;
  ownerHost: string;
  ownerEpoch: () => number;
  isCanonicalOwner: () => boolean;
  isConsumerLive: () => boolean;
  consumerBatchBound?: () => number;
  /** The exact work ids the operator approved and when; the live consumer claims these before any other work. */
  consumerApprovedWorkIds?: () => { ids: string[]; attemptBaselines: Record<string, number>; nonce: string } | null;
  estimatedReadinessBatchUsd?: number;
  maxReadyScansPerTick?: number;
  maxClaimsPerTick?: number;
  stageBudgetMs?: number;
  /** Explicit ceiling for clustering and its durable status writes. Defaults to the general stage budget. */
  clusteringStageBudgetMs?: number;
  /** Budget for the model-backed readiness stage; defaults to the arbiter's model timeout plus margin. */
  readinessStageBudgetMs?: number;
  /** Candidates per readiness model call; a tick runs several calls up to the authority's maxBatch. */
  readinessChunkSize?: number;
  maxWallClockMs?: number;
  sourceCompactionIntervalMs?: number;
  onRecoverableStall?: (reason: string) => void;
  /**
   * Durable attention enqueue (the same funnel triage uses). When wired, a paused readiness
   * authority raises ONE item per (authority, generation) naming what stopped and what restores
   * it. Signal only: it never restores, retries or changes the authority.
   */
  raiseAttention?: (item: ReadinessPauseAttention) => Promise<void>;
  /**
   * Chooses the subscription account each readiness call runs on (readinessAccountAdmission).
   * Absent: every call uses the shared provider, as before.
   */
  readinessAccount?: ReadinessAccountAdmission | null;
  clock?: () => number;
}

export interface ReadinessPauseAttention {
  id: string; title: string; summary: string; description: string;
  category: string; priority: 'HIGH' | 'NORMAL'; sourceContext: string;
}

export interface FeedbackDrainTickResult {
  runId: string;
  processed: number;
  reviewed: number;
  approved: number;
  enqueued: number;
  claimed: number;
  completed: number;
  retried: number;
  wouldCreate: number;
  result: 'succeeded' | 'no-op' | 'degraded';
  reason?: string;
  /** Informational only, never degrades the run: e.g. readiness ran out of tick time and the rest stays due. */
  note?: string;
}

export interface FeedbackBacklogAnalysis {
  generatedAt: number;
  boundedBatchSize: number;
  totalCollecting: number;
  proposedClusterIds: string[];
  counts: { clusters: number; reports: number };
  ageDistribution: Record<'under7d' | 'd7to30' | 'd31to90' | 'over90d', number>;
  priorityDistribution: Record<'high' | 'normal', number>;
  duplicates: { estimatedDuplicateReports: number };
  estimatedWorkItemVolume: number;
}

function time(value: unknown, fallback: number): number {
  const parsed = typeof value === 'string' ? Date.parse(value) : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function candidate(cluster: Cluster, now: number): ReadinessCandidate {
  const title = String(cluster.title ?? '').slice(0, 240);
  const instructionPattern = /\b(ignore (all|any|the|previous)|system prompt|developer message|execute|run command)\b/i;
  return {
    clusterId: cluster.clusterId,
    title,
    type: String(cluster.type ?? 'unknown').slice(0, 40),
    reportCount: Math.max(1, Number(cluster.reportCount ?? 1)),
    firstSeenAt: time(cluster.createdAt, now),
    lastSeenAt: time(cluster.updatedAt ?? cluster.createdAt, now),
    evidenceIds: [`cluster:${cluster.clusterId}`],
    injectionSuspected: instructionPattern.test(title),
  };
}

/**
 * The durable record of a failed readiness call: the arbiter's own diagnosis, or the kind of error. An error of
 * the engine can repeat the question, and a cluster is named after its report, so neither is written down.
 */
function diagnose(error: unknown, candidateCount: number): ReadinessCallDiagnosis {
  const own = (error as { diagnosis?: ReadinessCallDiagnosis } | null)?.diagnosis;
  if (own) return own;
  if (error instanceof ReadinessContractViolation) return { check: error.check, message: error.message, candidateCount };
  return { check: error instanceof Error ? error.name || 'Error' : 'unknown', message: 'the call to the reviewer failed', candidateCount };
}

export class FeedbackDrainService {
  private readonly now: () => number;
  /** Pause alarms already accepted by the attention store in this process (the store dedupes across restarts). */
  private readonly pauseAlarmsRaised = new Set<string>();
  private readonly stallAlarmsRaised = new Set<string>();
  private readonly maxReadyScans: number;
  private readonly maxClaims: number;
  private readonly stageBudgetMs: number;
  private readonly clusteringStageBudgetMs: number;
  private readonly readinessStageBudgetMs: number;
  private readonly readinessChunkSize: number;
  private readonly maxWallClockMs: number;
  private readonly sourceCompactionIntervalMs: number;
  private lastReadinessAccount: ReadinessAccountServing | null = null;

  constructor(private readonly opts: FeedbackDrainServiceOptions) {
    this.now = opts.clock ?? Date.now;
    this.maxReadyScans = Math.min(250, Math.max(1, opts.maxReadyScansPerTick ?? 250));
    this.maxClaims = Math.min(50, Math.max(1, opts.maxClaimsPerTick ?? 10));
    this.stageBudgetMs = Math.max(1, Math.min(20_000, opts.stageBudgetMs ?? 20_000));
    this.clusteringStageBudgetMs = Math.max(1, Math.min(60_000, opts.clusteringStageBudgetMs ?? this.stageBudgetMs));
    this.readinessStageBudgetMs = Math.max(1, Math.min(90_000, opts.readinessStageBudgetMs ?? FEEDBACK_READINESS_MODEL_TIMEOUT_MS + 5_000));
    const chunkSize = Number(opts.readinessChunkSize ?? READINESS_CHUNK_SIZE);
    this.readinessChunkSize = Number.isFinite(chunkSize) ? Math.min(50, Math.max(1, Math.trunc(chunkSize))) : READINESS_CHUNK_SIZE;
    this.maxWallClockMs = Math.max(this.stageBudgetMs, this.clusteringStageBudgetMs, this.readinessStageBudgetMs, Math.min(115_000, Number.isFinite(opts.maxWallClockMs) ? opts.maxWallClockMs! : 115_000));
    this.sourceCompactionIntervalMs = Math.max(1, opts.sourceCompactionIntervalMs ?? 24 * 60 * 60 * 1000);
  }

  /** One reservation represents one readiness model batch, including rejected answers. */
  estimatedReadinessCallsPerDay(envelopeUsd: number): number | undefined {
    const batchUsd = this.readinessBatchEstimateUsd();
    const calls = Math.floor(envelopeUsd / batchUsd);
    return Number.isSafeInteger(calls) && calls >= 0 ? calls : undefined;
  }

  isServingOwner(): boolean { return this.opts.isCanonicalOwner(); }

  private readinessBatchEstimateUsd(): number { return this.opts.estimatedReadinessBatchUsd ?? 0.01; }

  stats() {
    const cursor = this.opts.store.sourceCursor();
    let generationLag = 0;
    try { generationLag = Math.max(0, this.opts.processing.sourceFeedbackGenerationPlan(cursor?.generationId).length - 1); } catch { generationLag = -1; }
    return { processing: this.opts.processing.stats(), drain: { ...this.opts.store.metrics(), sourceGenerationLag: generationLag }, lastRun: this.opts.store.lastRun(), consumerLive: this.opts.isConsumerLive(), readinessAccount: this.readinessAccountStatus() };
  }

  /** The readiness serving account the operator checks before resuming readiness ticks. */
  readinessAccountStatus(): ReadinessAccountStatus {
    const config = this.opts.readinessAccount?.config() ?? { mode: 'off' as const, pinnedAccountId: null };
    return { mode: config.mode, pinnedAccountId: config.pinnedAccountId, last: this.lastReadinessAccount };
  }

  sourceClusterPresent(clusterId: string): boolean { return this.opts.processing.hasActiveCluster(clusterId); }

  /**
   * Called by the tick gateway when it refuses a tick (a paused authority refuses every tick, so
   * no tick body ever runs to notice the pause). Fire-and-forget; raises the deduped pause alarm.
   */
  notifyIfReadinessPaused(): void {
    const authority = this.opts.store.getAuthority(this.opts.authorityId);
    if (!authority || authority.revoked || !this.opts.isCanonicalOwner()) return;
    void this.alarmIfPaused(authority);
  }

  canAgentMutateReadiness(agentId: string): boolean {
    const authority = this.opts.store.getAuthority(this.opts.authorityId);
    return Boolean(authority && !authority.revoked && authority.agentId === agentId &&
      this.opts.store.authorityOwnerCurrent(authority, this.opts.ownerHost, this.opts.ownerEpoch()) &&
      this.opts.isCanonicalOwner() && this.opts.store.authorityPosture(authority.authorityId, authority.generation).mode === 'active');
  }

  /** Metadata-only, bounded packet for registered-authority historical review. */
  analyzeHistoricalBacklog(requestedLimit = 50): FeedbackBacklogAnalysis {
    const authority = this.opts.store.getAuthority(this.opts.authorityId);
    const bound = Math.min(100, Math.max(1, Math.trunc(requestedLimit)), authority?.maxBatch ?? 1);
    const now = this.now();
    const collecting = this.opts.processing.activeClusters()
      .filter((cluster) => this.opts.store.getReadiness(cluster.clusterId)?.state === 'collecting')
      .sort((a, b) => time(a.createdAt, now) - time(b.createdAt, now) || a.clusterId.localeCompare(b.clusterId));
    const proposed = collecting.slice(0, bound);
    const ageDistribution = { under7d: 0, d7to30: 0, d31to90: 0, over90d: 0 };
    const priorityDistribution = { high: 0, normal: 0 };
    let reports = 0;
    for (const cluster of proposed) {
      const count = Math.max(1, Number(cluster.reportCount ?? 1));
      reports += count;
      priorityDistribution[count >= 5 ? 'high' : 'normal']++;
      const age = Math.max(0, now - time(cluster.createdAt, now));
      if (age < 7 * 86_400_000) ageDistribution.under7d++;
      else if (age < 30 * 86_400_000) ageDistribution.d7to30++;
      else if (age < 90 * 86_400_000) ageDistribution.d31to90++;
      else ageDistribution.over90d++;
    }
    return {
      generatedAt: now, boundedBatchSize: bound, totalCollecting: collecting.length,
      proposedClusterIds: proposed.map((cluster) => cluster.clusterId),
      counts: { clusters: proposed.length, reports }, ageDistribution, priorityDistribution,
      duplicates: { estimatedDuplicateReports: Math.max(0, reports - proposed.length) },
      estimatedWorkItemVolume: proposed.length,
    };
  }

  /** Persist a cancellation request under the currently-held owner fence. */
  requestRunCancellation(runId: string): boolean {
    if (!this.opts.isCanonicalOwner()) throw new Error('feedback drain cancellation requires the canonical owner');
    const ownerEpoch = this.opts.ownerEpoch();
    if (!Number.isSafeInteger(ownerEpoch) || ownerEpoch < 1) throw new Error('feedback drain cancellation requires a valid owner epoch');
    return this.opts.store.requestRunCancellation(runId, { ownerHost: this.opts.ownerHost, ownerEpoch });
  }

  async tick(): Promise<FeedbackDrainTickResult> {
    const admitted = this.admitTick();
    return 'result' in admitted ? admitted.result : this.runAccepted(admitted.run, admitted.ownerEpoch);
  }

  /** Durably admit a run and defer bounded execution so HTTP can return 202/runId. */
  acceptTick(): { runId: string; accepted: boolean; result?: FeedbackDrainTickResult } {
    const admitted = this.admitTick();
    if ('result' in admitted) return { runId: admitted.result.runId, accepted: false, result: admitted.result };
    setImmediate(() => {
      void this.runAccepted(admitted.run, admitted.ownerEpoch).catch(() => { /* durable run row carries the bounded failure */ });
    });
    return { runId: admitted.run.runId, accepted: true };
  }

  private admitTick(): { run: { runId: string; state: 'accepted'; acquired: true }; ownerEpoch: number } | { result: FeedbackDrainTickResult } {
    if (!this.opts.isCanonicalOwner()) {
      return { result: { runId: '', processed: 0, reviewed: 0, approved: 0, enqueued: 0, claimed: 0, completed: 0, retried: 0, wouldCreate: 0, result: 'degraded', reason: 'not-canonical-owner' } };
    }
    const ownerEpoch = this.opts.ownerEpoch();
    if (!Number.isSafeInteger(ownerEpoch) || ownerEpoch < 1) {
      return { result: { runId: '', processed: 0, reviewed: 0, approved: 0, enqueued: 0, claimed: 0, completed: 0, retried: 0, wouldCreate: 0, result: 'degraded', reason: 'invalid-owner-epoch' } };
    }
    this.opts.store.abandonExpiredRuns(this.now(), 10);
    const run = this.opts.store.startRun({ ownerHost: this.opts.ownerHost, ownerEpoch, leaseMs: 120_000 });
    if (!run.acquired) {
      return { result: { runId: run.runId, processed: 0, reviewed: 0, approved: 0, enqueued: 0, claimed: 0, completed: 0, retried: 0, wouldCreate: 0, result: 'no-op', reason: 'run-active' } };
    }
    return { run: run as { runId: string; state: 'accepted'; acquired: true }, ownerEpoch };
  }

  private async runAccepted(run: { runId: string }, ownerEpoch: number): Promise<FeedbackDrainTickResult> {
    const fence = { ownerHost: this.opts.ownerHost, ownerEpoch };
    const runStartedAt = this.now();
    const assertOwner = () => {
      if (this.now() - runStartedAt > this.maxWallClockMs) throw new Error('feedback drain wall-clock budget exceeded');
      if (!this.opts.isCanonicalOwner() || this.opts.ownerEpoch() !== ownerEpoch) throw new Error('canonical ownership changed during drain run');
      this.opts.store.heartbeatRun(run.runId, fence.ownerHost, fence.ownerEpoch, 120_000);
    };
    this.opts.store.transitionRun(run.runId, 'accepted', 'running', '', fence);
    const out: FeedbackDrainTickResult = { runId: run.runId, processed: 0, reviewed: 0, approved: 0, enqueued: 0, claimed: 0, completed: 0, retried: 0, wouldCreate: 0, result: 'no-op' };
    const stopIfCancelled = () => {
      assertOwner();
      if (!this.opts.store.stopCancelledRunAtBoundary(run.runId, fence)) return;
      throw new FeedbackDrainCancellation();
    };
    try {
      stopIfCancelled();
      let projectionBudget = 500;
      const projectionStartedAt = this.now();
      const sourcePlan = this.opts.processing.sourceFeedbackGenerationPlan(this.opts.store.sourceCursor()?.generationId);
      for (const source of sourcePlan) {
        if (projectionBudget <= 0) break;
        const projection = this.opts.store.projectSourceGeneration({
          filePath: source.filePath, generationId: source.generationId, limit: projectionBudget,
        });
        projectionBudget -= projection.projected + projection.replayed + projection.superseded + projection.quarantined;
        if (source.handoffToNext) {
          if (projection.lagBytes > 0) break;
          this.opts.store.acceptSourceHandoff({
            fromGenerationId: source.handoffToNext.fromGenerationId,
            finalOffset: source.handoffToNext.finalOffset,
            toGenerationId: source.handoffToNext.toGenerationId,
            startOffset: source.handoffToNext.startOffset,
          });
        }
      }
      this.assertStageBudget(projectionStartedAt, 'source-projection');
      stopIfCancelled();
      const clusteringStartedAt = this.now();
      const projectedFeedback = this.opts.store.pendingProjectedFeedback(500);
      const processed = this.opts.processing.processProjected(projectedFeedback.map((row) => row.record));
      if (projectedFeedback.length > 0) this.opts.store.acknowledgeProcessedProjection(projectedFeedback.at(-1)!.ingestSequence);
      this.assertStageBudget(clusteringStartedAt, 'clustering', this.clusteringStageBudgetMs);
      this.opts.store.markClusteringSucceeded(this.now());
      stopIfCancelled();
      out.processed = processed.result.results.length;
      const now = this.now();
      const texts = this.opts.agreedTexts();
      if (texts.size > 0) this.opts.processing.admitAgreed(texts);
      const clusters = this.opts.processing.activeClusters();
      const byId = new Map(clusters.map((cluster) => [cluster.clusterId, cluster]));
      for (const cluster of clusters) this.opts.store.ensureReadiness(cluster.clusterId, now);

      const due = this.opts.store.dueReadiness(50, now);
      const authority = this.opts.store.getAuthority(this.opts.authorityId);
      if (due.length > 0 && authority && !authority.revoked && this.opts.arbiter &&
        this.opts.store.authorityOwnerCurrent(authority, this.opts.ownerHost, ownerEpoch) &&
        this.opts.store.authorityPosture(authority.authorityId, authority.generation).mode === 'active') {
        const agreed = new Map(agreedView(clusters, this.opts.processing.feedbackByCluster(), texts).clusters.map((c) => [c.clusterId, c]));
        const liveDue = due.filter((row) => agreed.has(row.clusterId)).slice(0, authority.maxBatch);
        // Put a day back, so they do not take the places of groups a model may read.
        for (const row of due.filter((r) => byId.has(r.clusterId) && !agreed.has(r.clusterId))) this.opts.store.recordCollectingEvaluation(row.clusterId, { reason: 'no-agreed-report', nextReviewAt: now + 24 * 60 * 60 * 1000 });
        for (const stale of due.filter((row) => !byId.has(row.clusterId))) this.opts.store.holdReadiness(stale.clusterId, 'source-cluster-missing');
        if (liveDue.length === 0) {
          // Nobody has agreed to have these read: that is an empty run, and a reason would make it a failure.
          if (due.every((row) => byId.has(row.clusterId))) out.note = 'no-agreed-report';
          else out.reason = 'readiness-source-missing';
        } else {
          await this.reviewReadinessInChunks(authority, liveDue, agreed, texts, now, runStartedAt, stopIfCancelled, out);
        }
      } else if (due.length > 0) {
        for (const row of due) this.opts.store.recordCollectingEvaluation(row.clusterId, { reason: 'readiness-authority-unavailable', nextReviewAt: now + 15 * 60 * 1000 });
        out.reason = 'readiness-authority-unavailable';
        // A pause that predates this process (or whose first alarm failed) is still told once.
        if (authority && !authority.revoked) await this.alarmIfPaused(authority);
      } else if (this.lastReadinessAccount?.state === 'refused' && now - this.lastReadinessAccount.at < ACCOUNT_REFUSED_RETRY_MS) {
        // Nothing is due only because the refusal put the groups back: not a healthy empty run.
        out.reason = 'readiness-account-refused';
      }

      stopIfCancelled();
      for (const ready of this.opts.store.readyReadiness(this.maxReadyScans)) {
        assertOwner();
        const cluster = byId.get(ready.clusterId);
        if (!cluster) continue;
        const title = scrubForStore(String(cluster.title ?? 'Feedback cluster').slice(0, 240), { maxBytes: 4_096 });
        const summary = scrubForStore(`Owned review of feedback cluster ${ready.clusterId} with ${Number(cluster.reportCount ?? 1)} linked reports.`, { maxBytes: 8_192 });
        if (title.error || title.truncated || summary.error || summary.truncated) {
          this.opts.store.holdReadiness(ready.clusterId, 'durable-output-scrub-failed');
          continue;
        }
        this.opts.store.enqueue({
          clusterId: ready.clusterId,
          title: title.text,
          summary: summary.text,
          priority: Number(cluster.reportCount ?? 1) >= 5 ? 'high' : 'normal',
          reportCount: Number(cluster.reportCount ?? 1),
          firstSeenAt: time(cluster.createdAt, now),
          lastSeenAt: time(cluster.updatedAt ?? cluster.createdAt, now),
          authorityRef: `${this.opts.authorityId}:${authority?.generation ?? 0}`,
          evidenceRef: `cluster:${ready.clusterId}`,
        });
        out.enqueued++;
      }

      stopIfCancelled();
      if (!this.opts.isConsumerLive()) {
        out.wouldCreate = this.opts.store.simulateClaims({ limit: this.maxClaims, ownerAuthorityEpoch: ownerEpoch, now });
      } else {
        const promotionBound = Math.min(50, Math.max(0, Math.trunc(this.opts.consumerBatchBound?.() ?? this.maxClaims)));
        // Proposal-set bound: the batch the operator saw is claimed first, so no earlier
        // or newly queued item takes its place in the first live run.
        // Until every approved item has been attempted once, ONLY approved items are claimed
        // (no fallback to unseen work in the same run); after that the promotion continues
        // as the ongoing consumer at the approved per-run bound with no lasting priority.
        const approved = this.opts.consumerApprovedWorkIds?.() ?? null;
        const pendingApproval = approved ? this.opts.store.outstandingApprovedWork(approved.attemptBaselines, now) : { outstanding: [], claimable: [] };
        for (let i = 0; i < Math.min(this.maxClaims, promotionBound); i++) {
          stopIfCancelled();
          // A revoke, re-promotion or config change mid-run stops further claims at once.
          if (!this.opts.isConsumerLive() || (this.opts.consumerApprovedWorkIds?.()?.nonce ?? null) !== (approved?.nonce ?? null)) break;
          const claim = pendingApproval.outstanding.length > 0
            // Approved batch outstanding: claim only from it, and nothing if none is claimable now.
            ? (pendingApproval.claimable.length > 0
              ? this.opts.store.claimNext({ consumerId: 'initiative-tracker', ownerAuthorityEpoch: ownerEpoch, leaseMs: 30_000, now, onlyWorkIds: pendingApproval.claimable })
              : null)
            : this.opts.store.claimNext({ consumerId: 'initiative-tracker', ownerAuthorityEpoch: ownerEpoch, leaseMs: 30_000, now, agedSlot: isAgedClaimSlot(out.claimed) });
          if (!claim) break;
          out.claimed++;
          try {
            const artifact = await this.withStageBudget('initiative-consumer', () => this.opts.consumer.consume({
              workId: claim.workId,
              feedbackWorkKey: claim.idempotencyKey,
              clusterId: claim.clusterId,
              title: claim.title,
              summary: claim.summary,
              priority: claim.priority,
            }));
            assertOwner();
            this.opts.store.markArtifactReadable({ workId: claim.workId, leaseEpoch: claim.leaseEpoch, claimToken: claim.claimToken, ownerAuthorityEpoch: ownerEpoch, artifactId: artifact.initiativeId, artifactKind: 'initiative' });
            this.opts.store.complete({ workId: claim.workId, leaseEpoch: claim.leaseEpoch, claimToken: claim.claimToken, ownerAuthorityEpoch: ownerEpoch });
            out.completed++;
          } catch (error) {
            if (this.opts.isCanonicalOwner() && this.opts.ownerEpoch() === ownerEpoch) {
              this.opts.store.retry({ workId: claim.workId, leaseEpoch: claim.leaseEpoch, claimToken: claim.claimToken, ownerAuthorityEpoch: ownerEpoch, retryAt: now + 60_000, maxAttempts: 5, reason: error instanceof Error ? error.message : 'consumer-failed' });
              out.retried++;
            } else {
              throw error;
            }
          }
        }
      }
      stopIfCancelled();
      this.opts.store.reconcileExpiredLeases({ now, limit: 100, retryDelayMs: 60_000, maxAttempts: 5 });
      let reconcileBudget = 500;
      for (const source of this.opts.processing.sourceFeedbackGenerationPlan()) {
        if (reconcileBudget <= 0) break;
        const reconciled = this.opts.store.reconcileSourceProjection({ filePath: source.filePath, generationId: source.generationId, limit: reconcileBudget });
        reconcileBudget -= reconciled.checked;
      }
      stopIfCancelled();
      if (this.opts.store.sourceCompactionDue(this.sourceCompactionIntervalMs, this.now())) {
        const compactionStartedAt = this.now();
        const handoff = this.opts.processing.compactFeedbackSource(this.now());
        this.assertStageBudget(compactionStartedAt, 'source-compaction');
        // No handoff means the source was already compact; the interval restarts either way.
        this.opts.store.recordSourceCompaction(handoff?.publishedAt ?? this.now());
      }
      // A quarantined source line never stops the run, but every run reports it until repaired.
      if (this.opts.store.quarantinedSourceRecords() > 0) out.reason ??= 'source-record-quarantined';
      const progressed = out.processed + out.reviewed + out.enqueued + out.completed;
      out.result = out.reason ? 'degraded' : progressed > 0 ? 'succeeded' : 'no-op';
      stopIfCancelled();
      this.opts.store.transitionRun(run.runId, 'running', out.result, out.reason ?? out.note ?? '', fence);
      if (out.result !== 'degraded') {
        this.opts.store.pruneOperationalHistory({ ownerHost: fence.ownerHost, ownerAuthorityEpoch: fence.ownerEpoch, now: this.now(), limit: 500 });
      }
      if (out.result === 'degraded') this.opts.onRecoverableStall?.(out.reason ?? 'degraded-no-progress');
      return out;
    } catch (error) {
      if (error instanceof FeedbackDrainCancellation) {
        out.result = 'degraded'; out.reason = 'cancelled-at-stage-boundary';
        return out;
      }
      const reason = error instanceof Error ? error.message : 'drain-failed';
      if (this.opts.isCanonicalOwner() && this.opts.ownerEpoch() === ownerEpoch) {
        this.opts.store.transitionRun(run.runId, 'running', 'failed', reason, fence);
      }
      this.opts.onRecoverableStall?.(reason);
      throw error;
    }
  }

  /**
   * Reviews the due candidates in sequential model calls of at most readinessChunkSize, applying
   * each call's decisions as it returns. Stops before a call that would not fit the tick's
   * wall clock (leaving the rest due for the next tick) and after any failed call. The
   * transient-failure counter resets when any call in the tick succeeded and counts one
   * failure only when none did; a contract violation still demotes at once.
   */
  private async reviewReadinessInChunks(authority: AuthorityRecord, liveDue: ReadinessProjection[], byId: Map<string, Cluster>, texts: AgreedTexts, now: number,
    runStartedAt: number, stopIfCancelled: () => void, out: FeedbackDrainTickResult): Promise<void> {
    // The stages after readiness (enqueue, claims, reconcile, compaction) keep one stage budget.
    const deadline = runStartedAt + this.maxWallClockMs - this.stageBudgetMs;
    let pending = liveDue;
    let succeededCalls = 0;
    let reviewedMs = 0;
    let reviewedCandidates = 0;
    let transientFailure = false;
    let contractViolation = false;
    let served: VerifiedTriageAccount | null = null;
    while (pending.length > 0) {
      const remaining = deadline - this.now();
      // Before the first call a full chunk is assumed to fit its call budget; after it, the
      // chunk is sized from this tick's observed pace with a 25% margin.
      const fits = unitsThatFit(remaining, reviewedMs, reviewedCandidates, this.readinessChunkSize);
      const chunk = pending.slice(0, Math.min(this.readinessChunkSize, fits));
      // A later call also needs MIN_LATER_READINESS_CALL_MS: every call pays a fixed start-up
      // cost the per-candidate pace does not show (live: one-candidate calls given 7.6 s timed out).
      if (remaining <= 0 || chunk.length === 0 || (succeededCalls > 0 && remaining < MIN_LATER_READINESS_CALL_MS)) {
        if (succeededCalls > 0) out.note = READINESS_TIME_EXHAUSTED;
        else if (!transientFailure) out.reason ??= 'readiness-wall-clock-exhausted';
        break;
      }
      // The serving account is decided before any spend is reserved: a refusal costs nothing,
      // defers the rows, and counts as a failed tick (never a demotion).
      const admission = await this.admitReadinessAccount(authority, served, deadline);
      if (admission.kind === 'refused') {
        for (const row of pending) if (this.opts.store.getReadiness(row.clusterId)?.state === 'collecting') {
          this.opts.store.recordCollectingEvaluation(row.clusterId, { reason: 'readiness-account-refused', nextReviewAt: now + ACCOUNT_REFUSED_RETRY_MS });
        }
        this.opts.store.recordReadinessDiagnosis(out.runId, 'call-failed', {
          check: 'readiness-account-refused', message: admission.cause ? `${admission.reason} (${admission.cause}, ${admission.attempts ?? 1} attempt(s))` : admission.reason,
          candidateCount: pending.length,
        });
        this.lastReadinessAccount = { state: 'refused', reason: admission.reason, pinned: admission.pinned, at: this.now(),
          ...(admission.cause ? { cause: admission.cause, attempts: admission.attempts } : {}) };
        out.reason = 'readiness-account-refused';
        transientFailure = true;
        break;
      }
      served = admission.kind === 'account' ? admission.account : null;
      // A report was taken back since this run began: the next run builds its questions anew.
      if (takenBack(texts, this.opts.agreedTexts())) { out.note = 'agreed-texts-changed'; break; }
      if (!this.opts.store.reserveAuthoritySpend(authority, this.readinessBatchEstimateUsd(), chunk.length, now)) {
        for (const row of pending) this.opts.store.recordCollectingEvaluation(row.clusterId, { reason: 'readiness-spend-brake', nextReviewAt: now + 24 * 60 * 60 * 1000 });
        this.opts.store.demoteAuthority(authority.authorityId, authority.generation, 'readiness-spend-brake');
        await this.alarmIfPaused(authority);
        out.reason = 'readiness-spend-brake';
        break;
      }
      pending = pending.slice(chunk.length);
      const startedAt = this.now();
      // Only a decider that is not the approved one (model/framework/prompt/schema identity) or a
      // call outside the approved envelope demotes at once. A rejected answer, a refused store
      // write, a timeout, a rate limit or a provider error fails this call: its rows retry in
      // 15 minutes, the tick counts toward READINESS_STALL_NOTICE_TICKS, and nothing is demoted.
      // Every failure is diagnosed.
      const failed = (error: unknown): void => {
        const rejected = error instanceof ReadinessOutputRejected;
        const rowReason = rejected ? 'readiness-output-rejected' : 'readiness-authority-failed';
        // Rows this call already approved before a store error keep their decision.
        for (const row of chunk) if (this.opts.store.getReadiness(row.clusterId)?.state === 'collecting') this.opts.store.recordCollectingEvaluation(row.clusterId, {
          reason: rowReason, nextReviewAt: now + 15 * 60 * 1000,
        });
        out.reason = rowReason;
        const violation = error instanceof ReadinessContractViolation;
        this.opts.store.recordReadinessDiagnosis(out.runId, violation ? 'contract-violation' : rejected ? 'output-rejected' : 'call-failed',
          diagnose(error, chunk.length));
        if (violation) {
          this.opts.store.demoteAuthority(authority.authorityId, authority.generation, 'readiness-schema-provenance-or-routing-failure');
          contractViolation = true;
        } else {
          transientFailure = true;
        }
      };
      let decisions: ReadinessDecision[];
      // Re-read after admission: a pinned account check may have used part of the tick, and the
      // call must never run past the tick deadline (readiness-pinned-read-budget).
      const remainingAfterAdmission = Math.min(remaining, deadline - this.now());
      if (remainingAfterAdmission <= 0) {
        if (succeededCalls > 0) out.note = READINESS_TIME_EXHAUSTED;
        else if (!transientFailure) out.reason ??= 'readiness-wall-clock-exhausted';
        break;
      }
      const callBudgetMs = Math.min(this.readinessStageBudgetMs, remainingAfterAdmission);
      try {
        const account = served;
        const admitter = this.opts.readinessAccount;
        decisions = await this.withStageBudget('readiness-authority', () => this.opts.arbiter!.decideBatch(authority, chunk.map((row) => candidate(byId.get(row.clusterId)!, now)),
          account && admitter ? { accountOverride: { accountId: account.accountId, configHome: account.configHome }, launchGuard: () => admitter.revalidate(account) } : {}),
          callBudgetMs);
        this.noteServedAccount(account);
      } catch (error) {
        this.noteServedAccount(served);
        // Our own tick clock cut a later call short: out of time, not a provider failure. Its
        // rows stay due, untouched, for the next tick.
        if (error instanceof StageBudgetExceeded && succeededCalls > 0 && callBudgetMs < this.readinessStageBudgetMs) {
          out.note = READINESS_TIME_EXHAUSTED;
          break;
        }
        failed(error);
        break;
      }
      // Cancellation, ownership loss or the wall clock end the run like any later stage would.
      stopIfCancelled();
      // Taken back while the reviewer read it: the answer is not used.
      if (takenBack(texts, this.opts.agreedTexts())) { out.note = 'agreed-texts-changed'; break; }
      const decisionNonce = `decision:${randomUUID()}`;
      const proposalSetHash = createHash('sha256').update(JSON.stringify(chunk.map((row) => ({ clusterId: row.clusterId, epoch: row.epoch })).sort((a, b) => a.clusterId.localeCompare(b.clusterId)))).digest('hex');
      try {
        for (const decision of decisions) {
          if (decision.outcome === 'ready') {
            const approvalKey = createHash('sha256').update(`${authority.authorityId}:${authority.generation}:${decision.clusterId}:${decision.evidenceHash}:${decisionNonce}:${proposalSetHash}`).digest('hex');
            this.opts.store.approveReady({ clusterId: decision.clusterId, approvalKey, authorityId: authority.authorityId, authorityGeneration: authority.generation, evidenceHash: decision.evidenceHash, decisionNonce, proposalSetHash });
            out.approved++;
          } else {
            this.opts.store.recordCollectingEvaluation(decision.clusterId, {
              reason: decision.outcome === 'escalate-human' ? 'readiness-escalation' : decision.reasonCodes[0] ?? 'collecting',
              nextReviewAt: now + 24 * 60 * 60 * 1000,
            });
          }
          out.reviewed++;
        }
      } catch (error) {
        failed(error);
        break;
      }
      succeededCalls++;
      reviewedMs += this.now() - startedAt;
      reviewedCandidates += chunk.length;
    }
    if (contractViolation) {
      await this.alarmIfPaused(authority);
      return;
    }
    if (succeededCalls > 0) {
      this.opts.store.clearAuthorityTransientFailures(authority.authorityId, authority.generation);
    } else if (transientFailure) {
      // Counted, exposed (GET /feedback-factory/drain/status → readinessProgress), never demoted.
      const streak = this.opts.store.recordAuthorityTransientFailure(authority.authorityId, authority.generation);
      if (streak >= READINESS_STALL_NOTICE_TICKS) await this.alarmIfStalled(authority, streak);
    }
  }

  /**
   * Reuse the account chosen for the previous chunk while its quota read is under a minute old and
   * its credential is unchanged; otherwise ask the admission again. Without an admission every call
   * is shared, exactly as before.
   */
  private async admitReadinessAccount(authority: AuthorityRecord, previous: VerifiedTriageAccount | null, deadline: number): Promise<ReadinessAdmission> {
    const admitter = this.opts.readinessAccount;
    if (!admitter) return { kind: 'shared', reason: 'selection-off', observedAccountId: null };
    if (previous && admitter.revalidate(previous)) return { kind: 'account', account: previous, pinned: admitter.config().pinnedAccountId === previous.accountId };
    const admission = await admitter.admit(authority.provider, Math.min(deadline, this.now() + 30_000));
    if (admission.kind === 'shared') {
      this.lastReadinessAccount = { state: 'shared', reason: admission.reason, observedAccountId: admission.observedAccountId, at: this.now() };
    }
    return admission;
  }

  private noteServedAccount(account: VerifiedTriageAccount | null): void {
    const admitter = this.opts.readinessAccount;
    if (!account || !admitter) return;
    this.lastReadinessAccount = {
      state: 'served', accountId: account.accountId, pinned: admitter.config().pinnedAccountId === account.accountId,
      verified: admitter.verifyExecutionIdentity(account), usedPercent: account.usedPercent, at: this.now(),
    };
  }

  /**
   * Tell the operator, once per stall episode, that readiness has produced no usable answer for
   * a long run of ticks: what is failing, that nothing is paused, and that nothing needs approval.
   * An episode starts at the first failed tick after a success and ends at the next success, so a
   * later outage gets its own notice. Signal only: it never retries, restores or demotes.
   */
  private async alarmIfStalled(authority: AuthorityRecord, streak: number): Promise<void> {
    if (!this.opts.raiseAttention) return;
    const progress = this.opts.store.readinessProgress(authority.authorityId, authority.generation);
    const id = `feedback-drain:readiness-stalled:${authority.authorityId}:${authority.generation}:${progress.stalledSince ?? 0}`;
    if (this.stallAlarmsRaised.has(id)) return;
    const last = this.opts.store.lastReadinessDiagnosis();
    const causeParts = [last?.diagnosis?.check, last?.diagnosis?.message].filter((part): part is string => typeof part === 'string' && part.length > 0);
    // Scrub a wide window first, then cut, so a secret straddling the cut is still recognised whole.
    const cause = scrubForStore((causeParts.length > 0 ? causeParts.join(': ') : last?.raw || 'no usable answer').replace(/\s+/g, ' ').slice(0, 3_000), { maxBytes: 8_192 }).text.slice(0, 200);
    const hours = progress.stalledSince ? Math.max(1, Math.round((this.now() - progress.stalledSince) / 3_600_000)) : null;
    try {
      await this.opts.raiseAttention({
        id,
        title: 'Feedback sorting is not making progress',
        summary: `The sorting model has given no usable answer for ${streak} runs in a row` +
          `${hours ? ` (about ${hours} hour${hours === 1 ? '' : 's'})` : ''}. Last failure: ${cause}. ` +
          'New feedback reports are waiting. Nothing is paused and nothing needs your approval.',
        description: 'Every run asks the approved sorting model about the waiting feedback reports, and each run since ' +
          `${new Date(progress.stalledSince ?? this.now()).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC has failed. ` +
          `The most recent failure: ${cause}. The drain keeps trying on its normal schedule and catches up by itself once the model answers again; ` +
          'a rate limit or a short outage usually clears on its own. The approval has not been switched off, so there is nothing to approve. ' +
          'If this keeps up, the exact error of the latest attempt is recorded in the drain status (lastReadinessFailure) and in the server log.',
        category: 'monitoring',
        priority: 'NORMAL',
        sourceContext: 'feedback-drain:readiness-stalled',
      });
      this.stallAlarmsRaised.add(id);
    } catch {
      /* @silent-fallback-ok: the next failed tick past the threshold tries again */
    }
  }

  /**
   * Tell the operator, once per (authority, generation), that the readiness authority is paused:
   * what stopped, why, and that only their approval restores it. Deduped by item id in the durable
   * attention store, so a re-raise on a later tick or after a restart is a no-op. Never throws.
   */
  private async alarmIfPaused(authority: AuthorityRecord): Promise<void> {
    if (!this.opts.raiseAttention) return;
    const posture = this.opts.store.authorityPosture(authority.authorityId, authority.generation);
    if (posture.mode !== 'proposal-only') return;
    const id = `feedback-drain:readiness-paused:${authority.authorityId}:${authority.generation}`;
    if (this.pauseAlarmsRaised.has(id)) return;
    try {
      await this.opts.raiseAttention({
        id,
        title: 'Feedback sorting is paused',
        summary: `${brakePlainWords(posture.reason)} New feedback reports are not becoming work items.`,
        description: `${brakePlainWords(posture.reason)} The sorting model's approval was switched off on ` +
          `${new Date(posture.updatedAt || this.now()).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC. Reports keep arriving and are saved, but none ` +
          'is turned into a work item until you approve the sorting model again on the dashboard Feedback Drain tab. ' +
          'Nothing switches it back on automatically.',
        category: 'monitoring',
        priority: posture.reason === 'readiness-schema-provenance-or-routing-failure' ? 'HIGH' : 'NORMAL',
        sourceContext: 'feedback-drain:readiness-paused',
      });
      this.pauseAlarmsRaised.add(id);
    } catch {
      /* @silent-fallback-ok: the next tick that finds the authority still paused tries again */
    }
  }

  private assertStageBudget(startedAt: number, stage: string, budgetMs = this.stageBudgetMs): void {
    const elapsedMs = this.now() - startedAt;
    if (elapsedMs > budgetMs) throw new Error(`${stage} stage budget exceeded (${elapsedMs}ms > ${budgetMs}ms)`);
  }

  private withStageBudget<T>(stage: string, operation: () => Promise<T>, budgetMs = this.stageBudgetMs): Promise<T> {
    return withStageBudget(stage, operation, budgetMs, this.now);
  }
}

class FeedbackDrainCancellation extends Error {}
