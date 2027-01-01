// Governed by (docs/STANDARDS-REGISTRY.md cites this file as enforcement of):
//   *Observable Intelligence — No Autonomous LLM Action Is Unauditable*

/**
 * FeatureMetricsLedger — per-feature observability for LLM-driven systems.
 *
 * Records, per call, which system (sentinel/gate) invoked the LLM, what it
 * cost (tokens, latency), and what it decided
 * (fired/noop/unclassified/error/shed), so that
 * every gate's cost and hit-rate becomes a tracked number instead of a guess.
 * 'shed' (circuit-open, no call) is counted separately so `realCalls` reflects
 * only real round-trips. Read-
 * only observability — it NEVER gates, blocks, or mutates any flow (same
 * guarantee as TokenLedger). Spec: docs/specs/llm-feature-metrics-spec.md.
 *
 * Phase 1a: this store + its read API. The single funnel tap that feeds it
 * (CircuitBreakingIntelligenceProvider.evaluate → record()) is Phase 1b, added
 * on top of #638's hardened funnel. The store is fully exercisable now via
 * record()/recordEvent() (used by tests and, later, the tap).
 *
 * The per-feature key is the existing IntelligenceOptions.attribution.component
 * tag (e.g. "MessagingToneGate"); calls without one bucket under "unlabeled".
 *
 * Also owns the decision-quality substrate (llm-decision-quality-meter §5.5):
 * the `decision_quality` / `decision_outcomes` / `decision_quality_rollup` /
 * `decision_grading_cursor` tables plus the CANONICAL winning-grade derivation
 * (the `decision_winning_grade` SQL view — the ONE place §5.4's precedence +
 * within-rung rules live; both the read route and the rollup recompute consume
 * it). Same posture as the metrics rows: synchronous WAL writes in isolated
 * try/catch that NEVER throw into a caller, injected now() everywhere.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import Database from 'better-sqlite3';
import { SqliteReadOffThread } from './sqliteReadOffThread.js';
import { getInstarVersion } from '../core/Config.js';
import { registerSqliteHandle } from '../core/SqliteRegistry.js';
import { isLlmErrorClass } from '../core/llmErrorClass.js';
import type { Database as BetterSqliteDatabase } from 'better-sqlite3';
import { NativeModuleHealer } from '../memory/NativeModuleHealer.js';

export type FeatureMetricKind = 'llm' | 'event';
/**
 * Outcome of a funnel call:
 *  - 'fired' — the gate acted (blocked/flagged). The fired-vs-noop verdict is
 *    supplied by the caller's verdict classifier.
 *  - 'noop'  — the verdict classifier ran and reported that the gate took no
 *    action.
 *  - 'unclassified' — a real call completed but no usable verdict classifier
 *    ran. This is not evidence that the gate took no action.
 *  - 'error' — a real call failed.
 *  - 'shed'  — the circuit was OPEN so no call ran (no token cost, no network
 *    round-trip). Distinct from 'noop' so `realCalls` (= calls − shed) reflects
 *    only real round-trips; otherwise breaker-shed load (0ms latency) inflates
 *    the call count and reads as completed work.
 */
export type FeatureMetricOutcome = 'fired' | 'noop' | 'unclassified' | 'error' | 'shed';

export interface FeatureMetricRecord {
  /** Source-side component label (IntelligenceOptions.attribution.component). */
  feature: string;
  /** 'llm' for a provider call; 'event' for a programmatic guard invocation. */
  kind?: FeatureMetricKind;
  /** What happened: fired/noop (classified verdict), unclassified, error, or shed (circuit-open, no call). */
  outcome: FeatureMetricOutcome;
  tokensIn?: number;
  tokensOut?: number;
  /**
   * Cache-read input tokens (token-audit-completeness). PINNED SEMANTICS
   * (P18 — the schema is the perception): tokensCached ⊆ tokensIn on every
   * framework — tokensIn's meaning is UNCHANGED (historical row continuity;
   * claude↔codex comparability), tokensCached is an informational subset,
   * and fresh cost is derivable as tokensIn − tokensCached. For claude this
   * is cache_read_input_tokens ONLY (cache CREATION costs ~1.25× fresh and
   * stays plain input; cache READS cost ~0.1× — collapsing them would point
   * the cost signal in two directions at once). For codex,
   * cached_input_tokens maps directly.
   */
  tokensCached?: number;
  latencyMs?: number;
  /** Resolved model string the provider actually ran (e.g. "gpt-5.4-mini", "claude-haiku-4-5"). */
  model?: string;
  /** Resolved framework that served the call (e.g. "codex-cli", "claude-code"). Observable Intelligence. */
  framework?: string;
  /**
   * CMT-2876: the subscription pool account that served the call, when the provider
   * named one (internal Codex calls). An account id, never an email or a path.
   * NULL when the call ran on the ambient login or the provider names no account.
   */
  accountId?: string;
  /**
   * Resolved routing DOOR (the access path — CLI harness or metered API) the call
   * used (routing-control-room-spend, Layer 0). NULL until the metered dispatch seam
   * stamps it (spec §Door attribution — out of scope for Increment A); NULL-door token
   * volume renders as UNCOSTED in the spend view, never a fabricated $0.
   */
  door?: string;
  /**
   * routing-control-room-spend Layer 1c: the per-call join key (=== the money
   * ledger reserveId === provider_cost_report.meteredCallId). Stamped only on
   * metered calls by the (future) dispatch seam; null on internal CLI calls.
   */
  callId?: string;
  /** Post-#638: did this call wait for a rate-limit window before running. */
  waited?: boolean;
  waitMs?: number;
  /** For Phase-2 effectiveness correlation (verdict ↔ downstream outcome). */
  verdictId?: string;
  /**
   * CMT-2289: WHY an `outcome: 'error'` call failed, as one fixed label from
   * LLM_ERROR_CLASSES (src/core/llmErrorClass.ts). Never message or stderr
   * text. Ignored on non-error rows; an unknown value is stored as 'other'.
   */
  errorClass?: string;
  /** Defaults to now(). */
  ts?: number;
  /**
   * Job-cost attribution (docs/specs/job-cost-reduction.md §9.1): the job slug,
   * machine and run/episode id a call was made FOR (the anomaly narrator, the
   * outage backup check, the supervision pass, Jev triage calls).
   * Optional and content-free; NULL on every call not made for a job.
   */
  jobSlug?: string;
  machineId?: string;
  runId?: string;
}

/** One per-job feature-metrics rollup row (§9.1): calls a component made for a job slug. */
export interface FeatureJobRollup {
  jobSlug: string;
  feature: string;
  framework: string | null;
  model: string | null;
  calls: number;
  tokensIn: number;
  tokensOut: number;
  tokensCached: number;
}

export interface FeatureRollup {
  feature: string;
  /** All recorded funnel rows (includes 'shed' no-calls). */
  calls: number;
  /** Real round-trips only (calls − shed) — the honest call count. */
  realCalls: number;
  llmCalls: number;
  /** LLM round-trips only (llmCalls − LLM shed rows). */
  realLlmCalls: number;
  events: number;
  tokensIn: number;
  tokensOut: number;
  /** Cache-read subset of tokensIn (token-audit-completeness). */
  tokensCached: number;
  /** Distinct frameworks that served this feature in the window (Observable Intelligence). */
  frameworks: string[];
  /** Distinct models this feature ran in the window. */
  models: string[];
  fired: number;
  noop: number;
  /** Successful real calls with no usable verdict classifier. */
  unclassified: number;
  errors: number;
  /** Error rows from LLM calls only (event errors excluded). */
  llmErrors: number;
  /**
   * CMT-2289: LLM error rows by fixed error class (see llmErrorClass.ts).
   * Rows written before the column existed count as 'unrecorded'.
   */
  errorClasses: Record<string, number>;
  /** Circuit-open no-calls: the breaker refused the call, nothing ran. */
  shed: number;
  /** fired / (fired + noop), or null when no verdicts were classified. */
  fireRate: number | null;
  /** True when fireRate has no classified-call denominator. */
  fireRateInsufficientEvidence: boolean;
  /** llmErrors / realLlmCalls, or null when no LLM round-trip ran. */
  errorRate: number | null;
  avgLatencyMs: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  maxLatencyMs: number;
  waitedCalls: number;
  avgWaitMs: number;
  /** This feature's slice of the feature×model partition (summary() only). */
  byModel?: FeatureModelRollup[];
}

export type FeatureReliabilityStatus = 'ok' | 'degraded' | 'failing';

export interface FeatureReliabilityComponent {
  feature: string;
  errors: number;
  realCalls: number;
  errorRate: number;
  status: Exclude<FeatureReliabilityStatus, 'ok'>;
  /** CMT-2289: this component's LLM error rows by fixed error class, when known. */
  errorClasses?: Record<string, number>;
}

export interface FeatureReliabilitySummary {
  status: FeatureReliabilityStatus;
  minimumCalls: number;
  degradedErrorRate: number;
  failingErrorRate: number;
  components: FeatureReliabilityComponent[];
}

export const FEATURE_RELIABILITY_MINIMUM_CALLS = 20;
export const FEATURE_RELIABILITY_DEGRADED_ERROR_RATE = 0.2;
export const FEATURE_RELIABILITY_FAILING_ERROR_RATE = 0.5;

/** The same snapshot without the components the person chose to stop counting (docs/specs/health-quick-actions.md). */
export function withoutComponents(summary: FeatureReliabilitySummary, ignored: (feature: string) => boolean): FeatureReliabilitySummary {
  const components = summary.components.filter((c) => !ignored(c.feature));
  if (components.length === summary.components.length) return summary;
  return { ...summary, components, status: components.some((c) => c.status === 'failing') ? 'failing' : components.length > 0 ? 'degraded' : 'ok' };
}

/**
 * Component-level reliability snapshot. The aggregate is deliberately not an
 * input: a high-volume healthy feature must never dilute a broken component.
 */
export function summarizeFeatureReliability(
  features: Array<Pick<FeatureRollup, 'feature' | 'realLlmCalls' | 'llmErrors' | 'errorRate'> & { errorClasses?: Record<string, number> }>,
): FeatureReliabilitySummary {
  const components = features
    .filter((f): f is typeof f & { errorRate: number } =>
      f.errorRate !== null
      && f.realLlmCalls >= FEATURE_RELIABILITY_MINIMUM_CALLS
      && f.errorRate >= FEATURE_RELIABILITY_DEGRADED_ERROR_RATE,
    )
    .map((f): FeatureReliabilityComponent => ({
      feature: f.feature,
      errors: f.llmErrors,
      realCalls: f.realLlmCalls,
      errorRate: f.errorRate,
      status: f.errorRate >= FEATURE_RELIABILITY_FAILING_ERROR_RATE ? 'failing' : 'degraded',
      ...(f.errorClasses && Object.keys(f.errorClasses).length > 0 ? { errorClasses: f.errorClasses } : {}),
    }))
    .sort((a, b) => b.errorRate - a.errorRate || b.realCalls - a.realCalls || a.feature.localeCompare(b.feature));
  return {
    status: components.some((c) => c.status === 'failing')
      ? 'failing'
      : components.length > 0
        ? 'degraded'
        : 'ok',
    minimumCalls: FEATURE_RELIABILITY_MINIMUM_CALLS,
    degradedErrorRate: FEATURE_RELIABILITY_DEGRADED_ERROR_RATE,
    failingErrorRate: FEATURE_RELIABILITY_FAILING_ERROR_RATE,
    components,
  };
}

/**
 * One feature×model×framework group (token-audit-completeness, Slice 2).
 * llm-kind rows only. NULL model/framework render "unknown". The presence
 * counts ride the same single GROUP BY query — usage-presence is a NULL
 * test, not a SUM (a recorded 0 must count as reported; one large row must
 * not mask N null rows).
 */
export interface FeatureModelRollup {
  feature: string;
  model: string;
  framework: string;
  calls: number;
  realCalls: number;
  tokensIn: number;
  tokensOut: number;
  tokensCached: number;
  fired: number;
  noop: number;
  unclassified: number;
  errors: number;
  shed: number;
  /** Successful (fired+noop+unclassified) rows whose tokens_in is non-NULL. */
  successRowsWithUsage: number;
  /** Error rows whose tokens_in is non-NULL (surfaces error-path recording). */
  errorRowsWithUsage: number;
}

/** Aggregate model×framework rollup across all features (totals.byModel). */
export interface ModelRollup {
  model: string;
  framework: string;
  calls: number;
  realCalls: number;
  tokensIn: number;
  tokensOut: number;
  tokensCached: number;
  fired: number;
  noop: number;
  unclassified: number;
  errors: number;
  shed: number;
}

/**
 * One aggregated spend-token bucket (routing-control-room-spend, Layer 2). Immutable
 * token sums per bucket×door×model — the "pre-aggregate the IMMUTABLE fact, join the
 * MUTABLE price on read" shape. `door`/`modelId` are 'unknown' when the source row
 * had none (NULL-door pre-attribution volume). `bucketStartMs` is the UTC start of
 * the bucket; `bucket` is 'YYYY-MM-DD' (daily) or an ISO hour (hourly).
 */
export interface SpendTokenBucket {
  bucket: string;
  bucketStartMs: number;
  door: string;
  modelId: string;
  tokensIn: number;
  tokensOut: number;
  tokensCached: number;
}

/* ------------------------------------------------------------------------ *
 * Decision-quality substrate types (llm-decision-quality-meter §5.5)
 * ------------------------------------------------------------------------ */

/** FD3: the bounded grade action space. `expired` is derived at READ, never written. */
export type DecisionGrade = 'right' | 'wrong' | 'unknown';

/** §5.4.2 — the grading ladder rung a registered evidence rule belongs to. */
export type GradingRung =
  | 'deterministic-ground-truth'
  | 'recurrence'
  | 'llm-interpreter'
  | 'self-report';

/** §5.4.2 — evidence-strength class (proof-like vs heuristic are never conflated). */
export type EvidenceStrength =
  | 'deterministic-proof'
  | 'negative-evidence'
  | 'recurrence-proxy'
  | 'self-report';

export interface DecisionMeasurementCohortRequest {
  decisionPoint: string; ruleId: string; rung: GradingRung; evidenceStrength: EvidenceStrength; sinceMs: number; untilMs: number; machineSegment?: string | null;
}
export interface DecisionMeasurementCohort { total: number; right: number; wrong: number; unknownOrUnmatched: number }


/**
 * One settled ENROLLED decision (§5.5 `decision_quality` — ~250B content-free
 * row, written by the router-settlement path for EVERY enrolled settlement
 * REGARDLESS of volume class; the volume valve governs the provenance JSONL
 * row only). All label fields are clamped content-free labels.
 */
export interface DecisionQualityRecord {
  /** The §5.1 correlation id (`d-<machineId8>-<uuid>`); the write-once key. */
  correlationId: string;
  /** Census decision-point id (§5.6). */
  decisionPoint: string;
  /** attribution.component label (the census 1:1 enrollment-key convention). */
  feature?: string;
  /** Bounded §5.2 verdict class label. */
  verdictClass?: string;
  /** Who minted the id ('router' | 'breaker-floor' …) — mintedBy honesty. */
  mintedBy?: string;
  /** Census volume class ('full' | 'sampled:<rate>' | 'budget:<rows/day>'). */
  volumeClass?: string;
  /** 'metadata' | 'content-bearing'. */
  contentClass?: string;
  /** 8-char machine-id segment of the correlation id; nullable. */
  machineId?: string;
  model?: string;
  framework?: string;
  promptId?: string;
  /** Key of the conversation the decision was about, when its decision point names one. */
  conversation?: string;
  /** Defaults to now(). The rollup bucket is THIS ts's UTC day. */
  ts?: number;
}

/**
 * One verdict of a judged sample (S1874): somebody read a stored decision and says whether it was right.
 * Kept apart from `decision_outcomes`, so no winning grade changes: there an automatic `unknown` outranks a
 * later reader, and the `llm-interpreter` rung stays dormant (FD11).
 */
export interface JudgedSampleVerdict {
  correlationId: string;
  /** Name and version of the written rule the reader judged by. */
  rule: string;
  verdict: DecisionGrade;
  /** False when the reader calls the case doubtful. */
  certain: boolean;
}

export type JudgedSampleResult =
  | { ok: true; added: number; repeated: number }
  | { ok: false; reason: 'unknown-decisions' | 'own-conversation' | 'different-verdict'; ids: string[] }
  | { ok: false; reason: 'closed'; ids: [] };

/** A decision counts once, however many judged it; `disputed` = its judges disagree. */
export interface JudgedSampleCounts { right: number; wrong: number; unknown: number; disputed: number; doubtful: number; judges: number }

/**
 * Two counts that are never added up. `shown`: the record names the decision's conversation and it is not the
 * judge's. `stated`: the record names none, so the judge's own word is all there is.
 */
export interface JudgedSampleView { shown: JudgedSampleCounts; stated: JudgedSampleCounts }

const noJudgedSample = (): JudgedSampleCounts => ({ right: 0, wrong: 0, unknown: 0, disputed: 0, doubtful: 0, judges: 0 });
export const emptyJudgedSampleView = (): JudgedSampleView => ({ shown: noJudgedSample(), stated: noJudgedSample() });

/**
 * One outcome annotation upsert (§5.5 `decision_outcomes`). The write key is
 * correlationId × gradedBy (§5.4.4 — a re-run supersedes its own prior grade,
 * never multiplies). Rung/strength arrive DERIVED from the ruleId registry at
 * the annotate chokepoint — this substrate stores them and enum-guards the
 * closed sets; registry/owner rejection-counting is the chokepoint's job.
 */
export interface DecisionOutcomeUpsert {
  correlationId: string;
  /** The grading COMPONENT (the ruleId's registered owner). */
  gradedBy: string;
  /** Immutable, versioned evidence-rule id (e.g. 'hog-respawn-wrong-v1'). */
  ruleId: string;
  rung: GradingRung;
  evidenceStrength: EvidenceStrength;
  grade: DecisionGrade;
  /** Effective rule window recorded per outcome (§5.4.5 — semantics never mix silently). */
  effectiveWindowMs?: number;
  /** ≤500 scrubbed chars; NEVER served by /decision-quality. */
  evidenceNote?: string;
  /**
   * Orphan attribution hint (FD10): when no decision_quality parent exists on
   * THIS machine, the orphan counter is bucketed under this decision point.
   */
  decisionPoint?: string;
  /** Defaults to now(). */
  ts?: number;
}

export interface OutcomeUpsertResult {
  /** True = the outcome row landed (orphan or not). */
  applied: boolean;
  /** True = no decision_quality parent on this machine (counted, never an error). */
  orphan: boolean;
  reason?: 'closed' | 'missing-key' | 'invalid-grade' | 'invalid-rung' | 'write-failed';
}

/** One row of the canonical winning-grade derivation (the `decision_winning_grade` view). */
export interface WinningGrade {
  correlationId: string;
  grade: DecisionGrade;
  rung: GradingRung;
  evidenceStrength: string;
  ruleId: string;
  gradedBy: string;
}

/**
 * One `decision_quality_rollup` bucket: decision_point × UTC day (the
 * DECISION's day) × winning-grade counts + the event counters. `expired` is
 * NOT a column — it is derived at read.
 */
export interface DecisionQualityRollupRow {
  decisionPoint: string;
  /** 'YYYY-MM-DD' UTC (the spend_token_rollup convention). */
  day: string;
  dayStartMs: number;
  right: number;
  wrong: number;
  unknown: number;
  orphanOutcomes: number;
  joinMiss: number;
  droppedByBudget: number;
}

/** The grading job's durable per-decision-point cursor (§5.5). */
export interface GradingCursor {
  decisionPoint: string;
  /** Keyset boundary: last graded (ts, correlation_id) compound position. */
  cursorTs: number;
  cursorCorrelationId: string;
  /** P19 recheck backoff: earliest next re-evaluation; null = no backoff armed. */
  nextRecheckTs: number | null;
  attempts: number;
  /** Last cursor write (injected clock) — the staleness key for cursor pruning. */
  updatedAt: number;
}

/**
 * Per-framework usage-reporting coverage (the drift tripwire's durable
 * surface). Denominator = SUCCESSFUL llm rows only (fired + noop) — error
 * rows legitimately lack usage (claude parses usage only on success; codex
 * timeouts can kill the child pre-flush), and including them would normalize
 * coverage below 1.0 and train operators to ignore the tripwire. Error rows
 * are reported alongside (errorRowsWithUsage also surfaces the error-path
 * recording directly). Exemption is keyed PER PROVIDER IMPLEMENTATION, not
 * per framework: claude-code rows with model 'interactive-pool' are excluded
 * from the claude denominator (that provider NEVER invokes onUsage by
 * documented contract); gemini-cli is exempt; pi-cli is NOT exempt
 * (PiCliIntelligenceProvider invokes onUsage — exempting it would mask a
 * future pi parse-rot).
 */
export interface UsageCoverageRow {
  framework: string;
  successRows: number;
  successRowsWithUsage: number;
  /** successRowsWithUsage / successRows (0..1); 0 when denominator is 0. */
  coverage: number;
  errorRows: number;
  errorRowsWithUsage: number;
  /** True = this framework's provider cannot surface usage by documented contract. */
  exempt: boolean;
  /** claude-code only: interactive-pool rows excluded from the denominator. */
  excludedRows?: number;
}

export interface FeatureMetricsSummary {
  sinceMs: number;
  reliability: FeatureReliabilitySummary;
  totals: {
    calls: number;
    realCalls: number;
    llmCalls: number;
    events: number;
    tokensIn: number;
    tokensOut: number;
    tokensCached: number;
    fired: number;
    noop: number;
    unclassified: number;
    errors: number;
    shed: number;
    /** Aggregate model×framework breakdown (token-audit-completeness). */
    byModel: ModelRollup[];
    /** Per-framework usage-reporting coverage (drift tripwire surface). */
    usageCoverage: UsageCoverageRow[];
    /** Unlabeled (tokensIn+tokensOut) share of total token spend. 0 on zero denominator. */
    unlabeledTokenShare: number;
    /**
     * Unlabeled realCalls share of total realCalls. Token-blind unlabeled
     * calls contribute 0/0 to the token share, so a token-weighted metric
     * alone reads 0.00 while unlabeled traffic runs at volume.
     */
    unlabeledCallShare: number;
  };
  features: FeatureRollup[];
}

export interface FeatureMetricsLedgerOptions {
  /** SQLite db path, or ':memory:' for tests. */
  dbPath: string;
  /** Test seam — inject a Database instance (e.g. an in-memory one). */
  databaseFactory?: (dbPath: string) => BetterSqliteDatabase;
  /** Injectable clock for deterministic tests. */
  now?: () => number;
  /**
   * Maintain the `spend_token_rollup` daily aggregate on each insert (Layer 2 of
   * routing-control-room-spend). Gated so the daily rollup writes only where the spend
   * view is live (dev agents; dark on the fleet) — the `door` column and batched prune
   * are always active (additive/safe). Absent ⇒ false (no rollup maintenance).
   */
  maintainSpendRollup?: boolean;
  /**
   * The operator's raw decision-row retention (provenance.quality.decisionRetentionDays,
   * default 90) — the freeze-don't-zero floor for the by_model reconcile arm
   * (benchmark-divergence-detector §Durable schema). Threaded from AgentServer so the
   * boot reconcile and every timer reconcile agree with the actual prune horizon.
   */
  rawRetentionDays?: number;
}

/**
 * THE precedence rule for a decision's winning grade (llm-decision-quality-meter
 * §5.4): strongest rung first, then wrong before unknown before right, then the
 * newest, then a stable tie-break. One text, used by the `decision_winning_grade`
 * view and by the bucket-scoped recompute, so the two cannot drift.
 */
export const WINNING_GRADE_RANK_SQL = `ROW_NUMBER() OVER (
           PARTITION BY o.correlation_id
           ORDER BY
             CASE o.rung
               WHEN 'deterministic-ground-truth' THEN 0
               WHEN 'recurrence'                 THEN 1
               WHEN 'llm-interpreter'            THEN 2
               WHEN 'self-report'                THEN 3
               ELSE 4 END ASC,
             CASE o.grade WHEN 'wrong' THEN 0 WHEN 'unknown' THEN 1 WHEN 'right' THEN 2 ELSE 3 END ASC,
             o.ts DESC,
             o.graded_by ASC
         ) AS rn`;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS feature_metrics (
     id          INTEGER PRIMARY KEY AUTOINCREMENT,
     ts          INTEGER NOT NULL,
     feature     TEXT NOT NULL,
     kind        TEXT NOT NULL,
     outcome     TEXT NOT NULL,
     tokens_in   INTEGER,
     tokens_out  INTEGER,
     latency_ms  INTEGER,
     model       TEXT,
     framework   TEXT,
     waited      INTEGER NOT NULL DEFAULT 0,
     wait_ms     INTEGER,
     verdict_id  TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS idx_feature_metrics_ts ON feature_metrics (ts)`,
  `CREATE INDEX IF NOT EXISTS idx_feature_metrics_feature ON feature_metrics (feature, ts)`,
  `CREATE TABLE IF NOT EXISTS feature_metrics_schema_meta (
     key   TEXT PRIMARY KEY,
     value TEXT NOT NULL
   )`,
  // Layer 2 (routing-control-room-spend): a maintained daily aggregate of IMMUTABLE
  // token sums per UTC day×door×model. Provably untouched by any price/subsidy/credit
  // correction (it holds tokens only — cost is a read-time join). Created idempotently
  // at open; door/modelId are NOT NULL (COALESCE'd to 'unknown') so ON CONFLICT can
  // dedupe (SQLite treats each NULL as distinct in a UNIQUE key).
  `CREATE TABLE IF NOT EXISTS spend_token_rollup (
     day           TEXT NOT NULL,
     door          TEXT NOT NULL DEFAULT 'unknown',
     model_id      TEXT NOT NULL DEFAULT 'unknown',
     tokens_in     INTEGER NOT NULL DEFAULT 0,
     tokens_out    INTEGER NOT NULL DEFAULT 0,
     tokens_cached INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (day, door, model_id)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_spend_token_rollup_day ON spend_token_rollup (day)`,
  // ---- Decision-quality substrate (llm-decision-quality-meter §5.5) ----
  // One ~250B content-free row per settled ENROLLED decision, written for EVERY
  // enrolled settlement regardless of volume class (the volume valve governs the
  // provenance JSONL row only) — so outcome rows always have parents and counts
  // are complete. recheck_count/next_recheck_ts carry the per-decision
  // unknown-regrade backoff state (§5.4.6, DC r3).
  `CREATE TABLE IF NOT EXISTS decision_quality (
     correlation_id  TEXT PRIMARY KEY,
     decision_point  TEXT NOT NULL,
     feature         TEXT,
     ts              INTEGER NOT NULL,
     verdict_class   TEXT,
     minted_by       TEXT,
     volume_class    TEXT,
     content_class   TEXT,
     machine_id      TEXT,
     model           TEXT,
     framework       TEXT,
     prompt_id       TEXT,
     recheck_count   INTEGER NOT NULL DEFAULT 0,
     next_recheck_ts INTEGER
   )`,
  // Covering index for the read surface + grading keyset walk (point, ts,
  // correlation_id); a plain ts index carries the retention prune.
  `CREATE INDEX IF NOT EXISTS idx_decision_quality_point_ts ON decision_quality (decision_point, ts, correlation_id)`,
  `CREATE INDEX IF NOT EXISTS idx_decision_quality_ts ON decision_quality (ts)`,
  // Outcome annotations (§5.4): upsert key = (correlation_id, graded_by) — a
  // grader supersedes its own prior grade, never multiplies. evidence_note is
  // ≤500 scrubbed chars and NEVER served by /decision-quality.
  `CREATE TABLE IF NOT EXISTS decision_outcomes (
     correlation_id      TEXT NOT NULL,
     graded_by           TEXT NOT NULL,
     rule_id             TEXT NOT NULL,
     rung                TEXT NOT NULL,
     evidence_strength   TEXT NOT NULL,
     grade               TEXT NOT NULL,
     effective_window_ms INTEGER,
     evidence_note       TEXT,
     ts                  INTEGER NOT NULL,
     UNIQUE (correlation_id, graded_by)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_decision_outcomes_ts ON decision_outcomes (ts)`,
  // Verdicts of judged samples (S1874). `judge` is the conversation, which survives a restart; `session_id` is
  // information only. No text of a message or of a reason is ever stored here.
  `CREATE TABLE IF NOT EXISTS decision_judged_samples (
     correlation_id TEXT NOT NULL,
     judge          TEXT NOT NULL,
     session_id     TEXT,
     rule           TEXT NOT NULL,
     verdict        TEXT NOT NULL,
     certain        INTEGER NOT NULL,
     basis          TEXT NOT NULL,
     ts             INTEGER NOT NULL,
     UNIQUE (correlation_id, judge)
   )`,
  // Which conversation a decision was about, where its decision point says so. A table of its own, so the insert
  // of the decision row never depends on a column an older database may lack.
  `CREATE TABLE IF NOT EXISTS decision_conversations (
     correlation_id TEXT PRIMARY KEY,
     conversation   TEXT NOT NULL,
     ts             INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_decision_conversations_ts ON decision_conversations (ts)`,
  `CREATE INDEX IF NOT EXISTS idx_decision_judged_samples_ts ON decision_judged_samples (ts)`,
  // Content-free daily aggregate: decision_point × the DECISION's UTC day ×
  // winning-grade counts + event counters. Grades are MUTABLE facts (unlike the
  // spend rollup's immutable increments): each outcome upsert RECOMPUTES its
  // affected bucket from decision_quality ⋈ decision_winning_grade. 'expired'
  // is NOT a column — derived at read.
  `CREATE TABLE IF NOT EXISTS decision_quality_rollup (
     decision_point    TEXT NOT NULL,
     day               TEXT NOT NULL,
     right_count       INTEGER NOT NULL DEFAULT 0,
     wrong_count       INTEGER NOT NULL DEFAULT 0,
     unknown_count     INTEGER NOT NULL DEFAULT 0,
     orphan_outcomes   INTEGER NOT NULL DEFAULT 0,
     join_miss         INTEGER NOT NULL DEFAULT 0,
     dropped_by_budget INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (decision_point, day)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_decision_quality_rollup_day ON decision_quality_rollup (day)`,
  // ---- Benchmark-Divergence Detector substrate (benchmark-divergence-detector) ----
  // NEW PARALLEL per-model rollup (deliberately NOT an extension of
  // decision_quality_rollup, whose inline PK (decision_point, day) cannot be
  // altered in SQLite): PK (decision_point, model, day). Maintained at the SAME
  // annotate chokepoint (recomputeQualityBucketInTx recomputes BOTH tables in
  // one transaction) and by the reconcile's GROUP BY model arm — recompute-
  // from-raw is naturally supersede-correct and replay-idempotent.
  // `decided_total` counts ALL recorded decisions (the correlation spine —
  // NEVER outcome rows); a bucket is materialized for every (point, model,
  // day) with ≥1 raw decision even at zero outcomes. `prompt_id` is the
  // recorded prompt identity when uniform within the bucket, else '__mixed__';
  // an empty/unparseable model id is REFUSED into '' and written under the
  // reserved '__missing__' (excluded from comparisons, surfaced as
  // missingModelShare). Retention: its own byModelRetentionDays knob (180).
  `CREATE TABLE IF NOT EXISTS decision_quality_rollup_by_model (
     decision_point TEXT NOT NULL,
     model          TEXT NOT NULL,
     day            TEXT NOT NULL,
     right_n        INTEGER NOT NULL DEFAULT 0,
     wrong_n        INTEGER NOT NULL DEFAULT 0,
     unknown_n      INTEGER NOT NULL DEFAULT 0,
     decided_total  INTEGER NOT NULL DEFAULT 0,
     prompt_id      TEXT,
     last_write_at  INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (decision_point, model, day)
   )`,
  // Backs the analyzer's window read, the retention prune, and the reconcile's
  // day-range scans (the meter's own rollup ships the same index shape).
  `CREATE INDEX IF NOT EXISTS idx_decision_quality_rollup_by_model_day ON decision_quality_rollup_by_model (day)`,
  // Findings latest view (FD10/FD11): one row per (task, decision point,
  // model); all fields content-free; advisory is an envelope invariant.
  `CREATE TABLE IF NOT EXISTS benchmark_divergence_findings (
     task_id                TEXT NOT NULL,
     decision_point         TEXT NOT NULL,
     model                  TEXT NOT NULL,
     verdict                TEXT NOT NULL,
     precondition_reason    TEXT,
     partial_reason         TEXT,
     real_grade_rate        REAL,
     predicted_rate         REAL,
     delta                  REAL,
     graded_n               INTEGER NOT NULL DEFAULT 0,
     unknown_share          REAL,
     ci_half_width          REAL,
     bench_n                INTEGER,
     bench_ci_half_width    REAL,
     orphan_tainted         INTEGER NOT NULL DEFAULT 0,
     chronic                INTEGER NOT NULL DEFAULT 0,
     chronic_streak         INTEGER NOT NULL DEFAULT 0,
     chronic_reason         TEXT,
     coverage_json          TEXT,
     dominant_machine_share REAL,
     unmapped               INTEGER,
     benched_prompt_hash    TEXT,
     mirror_captured_at     TEXT,
     window_from_day        TEXT,
     window_to_day          TEXT,
     first_seen_at          INTEGER NOT NULL,
     last_seen_at           INTEGER NOT NULL,
     PRIMARY KEY (task_id, decision_point, model)
   )`,
  // Content-free history rows keyed + (analysisWindow.toDay, mirrorCapturedAt)
  // (FD11): a same-day re-analysis UPSERTS, never appends. Capped per key
  // (maxHistoryPerKey) with the FIRST row per key retained permanently.
  `CREATE TABLE IF NOT EXISTS benchmark_divergence_findings_history (
     task_id            TEXT NOT NULL,
     decision_point     TEXT NOT NULL,
     model              TEXT NOT NULL,
     window_to_day      TEXT NOT NULL,
     mirror_captured_at TEXT NOT NULL DEFAULT '',
     verdict            TEXT NOT NULL,
     delta              REAL,
     graded_n           INTEGER NOT NULL DEFAULT 0,
     chronic_streak     INTEGER NOT NULL DEFAULT 0,
     recorded_at        INTEGER NOT NULL,
     PRIMARY KEY (task_id, decision_point, model, window_to_day, mirror_captured_at)
   )`,
  // Per-machine watermark — PURE R1 loss-accounting (FD7): PK (machineId,
  // decisionPointId, model) with analyzedThroughDay as a VALUE column. NOT a
  // processing checkpoint; guarantees NO coverage and NO exactly-once — it
  // exists solely to COUNT unanalyzed loss (unanalyzed_loss accrues when a day
  // ages past retention having never been covered by any pass).
  `CREATE TABLE IF NOT EXISTS benchmark_analysis_watermark (
     machine_id           TEXT NOT NULL,
     decision_point       TEXT NOT NULL,
     model                TEXT NOT NULL,
     analyzed_through_day TEXT NOT NULL,
     unanalyzed_loss      INTEGER NOT NULL DEFAULT 0,
     updated_at           INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (machine_id, decision_point, model)
   )`,
  // The grading job's durable per-decision-point keyset cursor (§5.5 — a table,
  // not an implicit "fourth thing"), + the per-point P19 recheck backoff.
  `CREATE TABLE IF NOT EXISTS decision_grading_cursor (
     decision_point        TEXT PRIMARY KEY,
     cursor_ts             INTEGER NOT NULL DEFAULT 0,
     cursor_correlation_id TEXT NOT NULL DEFAULT '',
     next_recheck_ts       INTEGER,
     attempts              INTEGER NOT NULL DEFAULT 0,
     updated_at            INTEGER NOT NULL DEFAULT 0
   )`,
  // THE CANONICAL WINNING-GRADE DERIVATION (§5.5, codex r7 — defined ONCE).
  // Precedence: deterministic-ground-truth > recurrence > llm-interpreter >
  // self-report (a self-report NEVER overrides an independent grader); within
  // a rung, conservative: wrong > unknown > right. Deterministic tie-break
  // (ts DESC, graded_by ASC) affects only WHICH row reports the grade, never
  // the grade itself. Both the /decision-quality reads AND the rollup
  // recompute consume THIS view — a parallel reimplementation of precedence
  // is a correctness bug by construction.
  `CREATE VIEW IF NOT EXISTS decision_winning_grade AS
     SELECT correlation_id, grade, rung, evidence_strength, rule_id, graded_by
       FROM (
         SELECT o.*, ${WINNING_GRADE_RANK_SQL}
         FROM decision_outcomes o
       )
      WHERE rn = 1`,
];

/**
 * The winning grade of every decision in ONE (decision_point, day) bucket, as a
 * joinable subquery with the columns `correlation_id` and `grade`. Binds
 * `@decisionPoint`, `@start` and `@end`.
 *
 * It is the `decision_winning_grade` view restricted to the bucket's own
 * decisions BEFORE the ranking runs. Joining the view itself ranks every row of
 * `decision_outcomes` first (a window function cannot be pushed below), so each
 * bucket recompute cost a scan of the whole table: about 100 ms per query at
 * 62,000 outcomes, twice per graded decision, up to 200 decisions in one
 * synchronous grading pass. That held the server's event loop for over a minute
 * and its supervisor killed it (2026-11-13 13:00Z). Restricted, the same answer
 * takes 1 to 5 ms.
 *
 * Precedence is NOT reimplemented here: the ranking is `WINNING_GRADE_RANK_SQL`,
 * the same text the view is built from.
 */
export const BUCKET_WINNING_GRADE_SQL = `(
           SELECT correlation_id, grade FROM (
             SELECT o.correlation_id, o.grade, ${WINNING_GRADE_RANK_SQL}
               FROM decision_outcomes o
              WHERE o.correlation_id IN (
                SELECT correlation_id FROM decision_quality
                 WHERE decision_point = @decisionPoint AND ts >= @start AND ts < @end)
           ) WHERE rn = 1
         )`;

/**
 * Columns added after the table's first ship. CREATE TABLE IF NOT EXISTS never
 * alters an existing table, so a DB created by an earlier instar lacks these —
 * we add them idempotently at open (pragma-guarded). `model` predates this list
 * (it shipped in the original schema) so only genuinely-new columns appear here.
 */
const ADDED_COLUMNS: Array<{ name: string; ddl: string }> = [
  { name: 'framework', ddl: 'ALTER TABLE feature_metrics ADD COLUMN framework TEXT' },
  { name: 'tokens_cached', ddl: 'ALTER TABLE feature_metrics ADD COLUMN tokens_cached INTEGER' },
  // routing-control-room-spend Layer 0: the routing DOOR dimension. Additive + nullable
  // (matches framework/tokens_cached); a DB from an earlier instar gains it at open.
  { name: 'door', ddl: 'ALTER TABLE feature_metrics ADD COLUMN door TEXT' },
  // routing-control-room-spend Layer 1c: the per-call join key (=== the money
  // ledger's reserveId === every provider_cost_report row's meteredCallId).
  // Additive + nullable; only metered calls stamp it (FD-21).
  { name: 'call_id', ddl: 'ALTER TABLE feature_metrics ADD COLUMN call_id TEXT' },
  // job-cost-reduction §9.1: per-job attribution of calls made FOR a job. Additive +
  // nullable; only calls whose attribution carries a jobSlug stamp them.
  { name: 'job_slug', ddl: 'ALTER TABLE feature_metrics ADD COLUMN job_slug TEXT' },
  { name: 'machine_id', ddl: 'ALTER TABLE feature_metrics ADD COLUMN machine_id TEXT' },
  { name: 'run_id', ddl: 'ALTER TABLE feature_metrics ADD COLUMN run_id TEXT' },
  // CMT-2289: fixed error class on error rows (closed set, never message text).
  // Additive + nullable; rows written before it read as 'unrecorded'.
  { name: 'error_class', ddl: 'ALTER TABLE feature_metrics ADD COLUMN error_class TEXT' },
  // CMT-2876: which pool account served the call. Additive + nullable.
  { name: 'account_id', ddl: 'ALTER TABLE feature_metrics ADD COLUMN account_id TEXT' },
  // The running package identifies shipped prompts. Never infer it for historical calls.
  { name: 'instar_version', ddl: 'ALTER TABLE feature_metrics ADD COLUMN instar_version TEXT' },
];

/** Batch ceiling for the retention prune (scal-F4): SQLite-portable bounded DELETE. */
const PRUNE_BATCH = 5000;

/** FD3 grade enum — validated at the substrate write (invalid → refused, never stored). */
const QUALITY_GRADES: ReadonlySet<string> = new Set(['right', 'wrong', 'unknown']);

/** §5.4.2 rung enum — the closed set the canonical view's precedence CASE knows. */
const GRADING_RUNGS: ReadonlySet<string> = new Set([
  'deterministic-ground-truth',
  'recurrence',
  'llm-interpreter',
  'self-report',
]);

/**
 * Rollup event-counter columns (closed map — counter names never interpolate
 * user input into SQL). These are EVENT counters, not derivable from the
 * decisions⋈outcomes join, so the bucket recompute/reconcile preserves them.
 */
const QUALITY_COUNTER_COLUMNS: Record<'orphanOutcomes' | 'joinMiss' | 'droppedByBudget', string> = {
  orphanOutcomes: 'orphan_outcomes',
  joinMiss: 'join_miss',
  droppedByBudget: 'dropped_by_budget',
};

/** Outcome evidence-note hard bound (§5.5 — ≤500 scrubbed chars, never served). */
const EVIDENCE_NOTE_MAX = 500;

/** Content-free label clamp: trimmed + bounded; null when absent/empty. */
function clampLabel(v: string | undefined | null, max = 128): string | null {
  if (v === undefined || v === null) return null;
  const t = String(v).trim();
  if (!t) return null;
  return t.length > max ? t.slice(0, max) : t;
}

// The references, not the grade timestamps, are bounded. A later outcome can
// still outrank the original grade for a decision made in this slice.
const RANGE_WINNING_GRADE_SQL = `(
  SELECT correlation_id, grade FROM (
    SELECT o.correlation_id, o.grade, ${WINNING_GRADE_RANK_SQL}
    FROM decision_outcomes o
    WHERE o.correlation_id IN (
      SELECT correlation_id FROM decision_quality WHERE ts >= @start AND ts < @end
    )
  ) WHERE rn = 1
)`;


/** UTC day key 'YYYY-MM-DD' for a timestamp (the daily-rollup bucket key). */
function dayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** UTC day-start ms for a 'YYYY-MM-DD' key. */
function dayStartMs(day: string): number {
  return Date.parse(`${day}T00:00:00.000Z`);
}

const summarySql = {
  features: `
    SELECT
      feature,
      COUNT(*)                                           AS calls,
      SUM(CASE WHEN kind='llm'   THEN 1 ELSE 0 END)      AS llmCalls,
      SUM(CASE WHEN kind='llm' AND outcome!='shed' THEN 1 ELSE 0 END) AS realLlmCalls,
      SUM(CASE WHEN kind='event' THEN 1 ELSE 0 END)      AS events,
      COALESCE(SUM(tokens_in), 0)                        AS tokensIn,
      COALESCE(SUM(tokens_out), 0)                       AS tokensOut,
      COALESCE(SUM(tokens_cached), 0)                    AS tokensCached,
      SUM(CASE WHEN outcome='fired' THEN 1 ELSE 0 END)   AS fired,
      SUM(CASE WHEN outcome='noop'  THEN 1 ELSE 0 END)   AS noop,
      SUM(CASE WHEN outcome='unclassified' THEN 1 ELSE 0 END) AS unclassified,
      SUM(CASE WHEN outcome='error' THEN 1 ELSE 0 END)   AS errors,
      SUM(CASE WHEN kind='llm' AND outcome='error' THEN 1 ELSE 0 END) AS llmErrors,
      SUM(CASE WHEN outcome='shed'  THEN 1 ELSE 0 END)   AS shed,
      SUM(waited)                                        AS waitedCalls,
      COALESCE(AVG(CASE WHEN waited=1 THEN wait_ms END), 0) AS avgWaitMs,
      COALESCE(AVG(latency_ms), 0)                       AS avgLatencyMs,
      COALESCE(MAX(latency_ms), 0)                       AS maxLatencyMs
    FROM feature_metrics
    WHERE ts >= ?
    GROUP BY feature
    ORDER BY calls DESC`,
  // Nearest-rank percentiles, one row per feature. The sum of the cut value and the comparison rounds up as Math.ceil does.
  // As in reliability(), +feature lets SQLite search by time.
  latencies: `
    SELECT feature,
      MAX(CASE WHEN i = MIN(n, MAX(1, CAST(0.5 * n AS INTEGER) + (0.5 * n > CAST(0.5 * n AS INTEGER)))) THEN latency_ms END) AS p50,
      MAX(CASE WHEN i = MIN(n, MAX(1, CAST(0.95 * n AS INTEGER) + (0.95 * n > CAST(0.95 * n AS INTEGER)))) THEN latency_ms END) AS p95
    FROM (
      SELECT feature, latency_ms,
        ROW_NUMBER() OVER (PARTITION BY +feature ORDER BY latency_ms) AS i,
        COUNT(*) OVER (PARTITION BY +feature) AS n
      FROM feature_metrics
      WHERE ts >= ? AND latency_ms IS NOT NULL
    )
    GROUP BY feature`,
  errors: `
    SELECT feature, COALESCE(error_class, 'unrecorded') AS errorClass, COUNT(*) AS n
      FROM feature_metrics
     WHERE ts >= ? AND kind='llm' AND outcome='error'
     GROUP BY +feature, errorClass`,
  models: `
    SELECT
      feature,
      model,
      framework,
      COUNT(*)                                                          AS calls,
      COALESCE(SUM(tokens_in), 0)                                       AS tokensIn,
      COALESCE(SUM(tokens_out), 0)                                      AS tokensOut,
      COALESCE(SUM(tokens_cached), 0)                                   AS tokensCached,
      SUM(CASE WHEN outcome='fired' THEN 1 ELSE 0 END)                  AS fired,
      SUM(CASE WHEN outcome='noop'  THEN 1 ELSE 0 END)                  AS noop,
      SUM(CASE WHEN outcome='unclassified' THEN 1 ELSE 0 END)           AS unclassified,
      SUM(CASE WHEN outcome='error' THEN 1 ELSE 0 END)                  AS errors,
      SUM(CASE WHEN outcome='shed'  THEN 1 ELSE 0 END)                  AS shed,
      COUNT(CASE WHEN outcome IN ('fired','noop','unclassified') THEN tokens_in END) AS successRowsWithUsage,
      COUNT(CASE WHEN outcome='error' THEN tokens_in END)               AS errorRowsWithUsage
    FROM feature_metrics
    WHERE ts >= ? AND kind='llm'
    GROUP BY feature, model, framework
    ORDER BY tokensIn + tokensOut DESC, calls DESC`,
};

export class FeatureMetricsLedger {
  private db: BetterSqliteDatabase;
  private now: () => number;
  private insertStmt!: ReturnType<BetterSqliteDatabase['prepare']>;
  /**
   * CMT-2876: whether feature_metrics has account_id. ensureAddedColumns swallows a refused
   * ALTER, so the insert keeps the prior shape when the column is still absent; otherwise
   * prepare would fail and the server would open without its metrics ledger.
   */
  private hasAccountIdColumn = false;
  private readonly hasVersionColumn: boolean;
  private readonly instarVersion: string | null;
  private rollupUpsertStmt: ReturnType<BetterSqliteDatabase['prepare']> | null = null;
  /** Quality substrate (§5.5): null = the substrate failed to prepare; writes no-op. */
  private decisionInsertStmt: ReturnType<BetterSqliteDatabase['prepare']> | null = null;
  private outcomeUpsertStmt: ReturnType<BetterSqliteDatabase['prepare']> | null = null;
  private readonly maintainSpendRollup: boolean;
  /** Freeze-don't-zero floor input for the by_model reconcile arm (benchmark-divergence). */
  private readonly rawRetentionDays: number = 90;
  private lastRollupReconcileMs: number | null = null;
  private lastQualityReconcileMsValue: number | null = null;
  private closed = false;

  private readonly reads: SqliteReadOffThread | null;
  private readonly pendingSummaries = new Map<number, Promise<FeatureMetricsSummary>>();

  constructor(opts: FeatureMetricsLedgerOptions) {
    this.reads = opts.dbPath === ':memory:' || opts.databaseFactory
      ? null : new SqliteReadOffThread(opts.dbPath, 'Feature metrics');
    this.now = opts.now ?? (() => Date.now());
    this.maintainSpendRollup = opts.maintainSpendRollup === true;
    this.rawRetentionDays = typeof opts.rawRetentionDays === 'number' && opts.rawRetentionDays > 0 ? opts.rawRetentionDays : 90;
    if (opts.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(opts.dbPath), { recursive: true });
    }
    // Open through the native-module healer — same ABI-resilience as TokenLedger,
    // so a Node upgrade can't brick /metrics/features forever.
    this.db = NativeModuleHealer.openWithHealSync(
      'FeatureMetricsLedger',
      () => opts.databaseFactory?.(opts.dbPath) ?? new Database(opts.dbPath),
    );
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    for (const ddl of SCHEMA) this.db.exec(ddl);
    this.ensureAddedColumns();
    this.ensureBenchmarkDivergenceFindingColumns();
    this.migrateLegacyNoopOutcomes();
    // Partial index for the quality join (feature_metrics.verdict_id → correlation
    // id, §5.5). Guarded separately from the SCHEMA loop: verdict_id shipped in the
    // original CREATE (it is NOT in ADDED_COLUMNS), but an index-create failure on
    // an exotic old DB must degrade (slower join) rather than brick the open path.
    try {
      this.db.exec(
        `CREATE INDEX IF NOT EXISTS idx_feature_metrics_verdict_id
           ON feature_metrics (verdict_id) WHERE verdict_id IS NOT NULL`,
      );
    } catch {
      // @silent-fallback-ok: the partial index is a read-path optimization only.
    }
    // job-cost-reduction §9.1: partial index for the per-job read (GET /jobs/cost).
    try {
      this.db.exec(
        `CREATE INDEX IF NOT EXISTS idx_feature_metrics_job_slug
           ON feature_metrics (job_slug, ts) WHERE job_slug IS NOT NULL`,
      );
    } catch {
      // @silent-fallback-ok: the partial index is a read-path optimization only.
    }
    // Close-on-exit registry (SqliteRegistry.ts) — closed once at shutdown.
    registerSqliteHandle(() => this.close());
    this.hasAccountIdColumn = this.featureMetricsHasColumn('account_id');
    this.hasVersionColumn = this.featureMetricsHasColumn('instar_version');
    const version = getInstarVersion();
    this.instarVersion = version && version !== '0.0.0' ? version : null;
    this.insertStmt = this.db.prepare(
      `INSERT INTO feature_metrics
         (ts, feature, kind, outcome, tokens_in, tokens_out, tokens_cached, latency_ms, model, framework, door, call_id, waited, wait_ms, verdict_id, job_slug, machine_id, run_id, error_class${this.hasAccountIdColumn ? ', account_id' : ''}${this.hasVersionColumn ? ', instar_version' : ''})
       VALUES (@ts, @feature, @kind, @outcome, @tokensIn, @tokensOut, @tokensCached, @latencyMs, @model, @framework, @door, @callId, @waited, @waitMs, @verdictId, @jobSlug, @machineId, @runId, @errorClass${this.hasAccountIdColumn ? ', @accountId' : ''}${this.hasVersionColumn ? ', @instarVersion' : ''})`,
    );
    if (this.maintainSpendRollup) {
      try {
        this.rollupUpsertStmt = this.db.prepare(
          `INSERT INTO spend_token_rollup (day, door, model_id, tokens_in, tokens_out, tokens_cached)
             VALUES (@day, @door, @modelId, @tokensIn, @tokensOut, @tokensCached)
           ON CONFLICT(day, door, model_id) DO UPDATE SET
             tokens_in     = tokens_in     + excluded.tokens_in,
             tokens_out    = tokens_out    + excluded.tokens_out,
             tokens_cached = tokens_cached + excluded.tokens_cached`,
        );
      } catch {
        // @silent-fallback-ok: the rollup is a reporting aggregate. A prepare/reconcile
        // failure leaves it un-maintained (the spend view degrades to what it can read)
        // — it must never break the primary metrics insert path this store exists for.
        this.rollupUpsertStmt = null;
      }
    }
    // Quality substrate (llm-decision-quality-meter §5.5): prepared writes + the
    // bounded BOOT reconcile (mirrors reconcileSpendRollup's boot arm; the PERIODIC
    // arm rides AgentServer's boot+6h prune timer — both are the same idempotent
    // fold). Not option-gated: the tables always exist here and the fold is a cheap
    // indexed no-op on an agent with no enrolled decisions. Isolated try/catch — a
    // quality-substrate failure degrades quality writes to no-ops and must never
    // break the primary metrics insert path.
    try {
      this.decisionInsertStmt = this.db.prepare(
        `INSERT OR IGNORE INTO decision_quality
           (correlation_id, decision_point, feature, ts, verdict_class, minted_by, volume_class, content_class, machine_id, model, framework, prompt_id)
         VALUES (@correlationId, @decisionPoint, @feature, @ts, @verdictClass, @mintedBy, @volumeClass, @contentClass, @machineId, @model, @framework, @promptId)`,
      );
      this.outcomeUpsertStmt = this.db.prepare(
        `INSERT INTO decision_outcomes
           (correlation_id, graded_by, rule_id, rung, evidence_strength, grade, effective_window_ms, evidence_note, ts)
         VALUES (@correlationId, @gradedBy, @ruleId, @rung, @evidenceStrength, @grade, @effectiveWindowMs, @evidenceNote, @ts)
         ON CONFLICT(correlation_id, graded_by) DO UPDATE SET
           rule_id             = excluded.rule_id,
           rung                = excluded.rung,
           evidence_strength   = excluded.evidence_strength,
           grade               = excluded.grade,
           effective_window_ms = excluded.effective_window_ms,
           evidence_note       = excluded.evidence_note,
           ts                  = excluded.ts`,
      );
    } catch {
      // @silent-fallback-ok: the quality substrate is observability. A prepare
      // failure leaves recordDecision/upsertOutcome as no-ops (the quality view
      // degrades to what it can read) — never the primary insert path's problem.
      this.decisionInsertStmt = null;
      this.outcomeUpsertStmt = null;
    }
    try {
      this.scheduleBootRollups();
    } catch {
      // @silent-fallback-ok: startup repair is optional. Keep the ledger available for writes and later repair.
    }
  }

  private bootTimer?: ReturnType<typeof setTimeout>;

  /** Quality keeps the inclusive cutoff. Spend skips the partially pruned day. Yield even between the two
   * reports for one day. A rolled-back slice must not advance the freshness clock. */
  private scheduleBootRollups(): void {
    const spend = !!this.rollupUpsertStmt;
    const quality = !!this.decisionInsertStmt && !!this.outcomeUpsertStmt;
    if (!spend && !quality) return;
    const day = 86_400_000;
    const today = dayStartMs(dayKey(this.now()));
    const floor = today - 30 * day;
    const modelFloor = Math.max(floor, dayStartMs(dayKey(this.now() - this.rawRetentionDays * day + day)));
    let start = today;
    let spendTurn = spend;
    let spendOk = true, qualityOk = true;
    // A new decision could populate an empty table before the first timer.
    const seed = quality && !this.db.prepare('SELECT 1 FROM decision_quality_rollup_by_model LIMIT 1').get();
    const next = () => {
      if (this.closed) return;
      this.bootTimer = setTimeout(() => {
        try { step(); } catch {
          // @silent-fallback-ok: a failing clock or scheduler must not escape the timer into the server.
        }
      }, 1);
      this.bootTimer.unref();
    };
    const step = () => {
      this.bootTimer = undefined;
      if (this.closed) return;
      // The synchronous window also includes records dated ahead of this machine.
      const until = start === today ? undefined : start + day;
      if (spendTurn) {
        try { if (start > floor) this.foldSpend(start, until); } catch {
          // @silent-fallback-ok: retain the previous bucket and retry next reconciliation.
          spendOk = false;
        }
        if (start === floor && spendOk) this.lastRollupReconcileMs = this.now();
        if (quality) { spendTurn = false; next(); return; }
      } else {
        try {
          // The first migration seeds even older raw history. Never clear a frozen bucket.
          if (start >= floor) {
            this.foldQuality(start, seed ? start : modelFloor, until);
          } else {
            const row = this.db.prepare('SELECT MAX(ts) AS ts FROM decision_quality WHERE ts >= 0 AND ts < ?')
              .get(start + day) as { ts: number | null };
            if (row.ts === null) return;
            start = dayStartMs(dayKey(row.ts));
            this.db.transaction(() => this.rebuildByModelRangeInTx(dayKey(start), start, start + day, true))();
          }
        } catch {
          // @silent-fallback-ok: never discard a last good bucket on a reporting failure.
          qualityOk = false;
          if (start < floor) return;
        }
        if (start === floor && qualityOk) this.lastQualityReconcileMsValue = this.now();
      }
      start -= day;
      spendTurn = spend && start >= floor;
      if (start >= floor || seed) next();
    };
    next();
  }



  /** Whether feature_metrics has this column now (false when the read itself fails). */
  private featureMetricsHasColumn(name: string): boolean {
    try {
      return (this.db.prepare(`PRAGMA table_info(feature_metrics)`).all() as Array<{ name: string }>)
        .some((c) => c.name === name);
    } catch {
      // @silent-fallback-ok: unknown shape ⇒ the prior insert shape, which every DB has.
      return false;
    }
  }

  /** Add post-ship columns to an existing table, idempotently (pragma-guarded). */
  private ensureAddedColumns(): void {
    try {
      const existing = new Set(
        (this.db.prepare(`PRAGMA table_info(feature_metrics)`).all() as Array<{ name: string }>).map((c) => c.name),
      );
      for (const col of ADDED_COLUMNS) {
        if (!existing.has(col.name)) this.db.exec(col.ddl);
      }
    } catch {
      // @silent-fallback-ok: a failed column add leaves the DB on the old shape;
      // record() writes the new field as null and the rollup degrades to []
      // rather than throwing. Observability must never break its own open path.
    }
  }

  /** Add post-ship columns to the benchmark findings table, idempotently. */
  private ensureBenchmarkDivergenceFindingColumns(): void {
    try {
      const existing = new Set(
        (this.db.prepare(`PRAGMA table_info(benchmark_divergence_findings)`).all() as Array<{ name: string }>).map((c) => c.name),
      );
      if (!existing.has('partial_reason')) {
        this.db.exec(`ALTER TABLE benchmark_divergence_findings ADD COLUMN partial_reason TEXT`);
      }
    } catch {
      // @silent-fallback-ok: benchmark findings are observability; if this
      // shape repair fails, the existing upsert/read catches degrade safely.
    }
  }

  /**
   * Before `unclassified` shipped, every successful LLM call without a verdict
   * classifier was persisted as `noop`. A feature with any historical `fired`
   * row proves that a classifier was wired, so its noops are genuine and must
   * remain classified evidence. For features with no such proof, conservatively
   * relabel legacy LLM noops once rather than preserving a fabricated 0% fire
   * rate. The transaction marker makes the rewrite one-shot: noops recorded by
   * the new classifier-aware code remain noops on later opens.
   */
  private migrateLegacyNoopOutcomes(): void {
    const migrationKey = 'outcome-unclassified-v1';
    const alreadyApplied = this.db
      .prepare(`SELECT 1 FROM feature_metrics_schema_meta WHERE key = ?`)
      .get(migrationKey);
    if (alreadyApplied) return;
    this.db.transaction(() => {
      this.db.prepare(
        `UPDATE feature_metrics
            SET outcome = 'unclassified'
          WHERE kind = 'llm'
            AND outcome = 'noop'
            AND feature NOT IN (
              SELECT feature
                FROM feature_metrics
               WHERE kind = 'llm' AND outcome = 'fired'
            )`,
      ).run();
      this.db.prepare(
        `INSERT INTO feature_metrics_schema_meta (key, value) VALUES (?, ?)`,
      ).run(migrationKey, 'applied');
    })();
  }

  /** Record a metric row (typically one LLM funnel call). Never throws to callers. */
  record(r: FeatureMetricRecord): void {
    if (this.closed) return;
    const ts = r.ts ?? this.now();
    const kind = r.kind ?? 'llm';
    try {
      this.insertStmt.run({
        ts,
        feature: r.feature && r.feature.trim() ? r.feature : 'unlabeled',
        kind,
        outcome: r.outcome,
        tokensIn: r.tokensIn ?? null,
        tokensOut: r.tokensOut ?? null,
        tokensCached: r.tokensCached ?? null,
        latencyMs: r.latencyMs ?? null,
        model: r.model ?? null,
        framework: r.framework ?? null,
        door: r.door ?? null,
        callId: r.callId ?? null,
        waited: r.waited ? 1 : 0,
        waitMs: r.waitMs ?? null,
        verdictId: r.verdictId ?? null,
        jobSlug: clampLabel(r.jobSlug),
        machineId: clampLabel(r.machineId),
        runId: clampLabel(r.runId),
        errorClass: r.outcome === 'error' && r.errorClass !== undefined
          ? (isLlmErrorClass(r.errorClass) ? r.errorClass : 'other')
          : null,
        ...(this.hasAccountIdColumn ? { accountId: clampLabel(r.accountId) } : {}),
        ...(this.hasVersionColumn ? { instarVersion: kind === 'llm' ? this.instarVersion : null } : {}),
      });
    } catch {
      // Observability must never break the path it observes (Close the Loop:
      // the metric is a side-channel, not a gate). Swallow write errors.
    }
    // Layer 2 daily-rollup upsert — post-insert, fire-and-forget, fully isolated in its
    // own try/catch so it can NEVER affect the primary insert above or its guarantees.
    // llm-kind rows only (token-bearing); events carry no spend.
    if (this.rollupUpsertStmt && kind === 'llm') {
      try {
        this.rollupUpsertStmt.run({
          day: dayKey(ts),
          door: r.door && r.door.trim() ? r.door : 'unknown',
          modelId: r.model && r.model.trim() ? r.model : 'unknown',
          tokensIn: r.tokensIn ?? 0,
          tokensOut: r.tokensOut ?? 0,
          tokensCached: r.tokensCached ?? 0,
        });
      } catch {
        // @silent-fallback-ok: the daily rollup is a reporting aggregate repaired by the
        // boot reconcile from raw truth — a dropped upsert is never lost data.
      }
    }
  }

  /** Convenience for programmatic (non-LLM) guards: invocation + verdict, no token cost. */
  recordEvent(feature: string, outcome: FeatureMetricOutcome, verdictId?: string): void {
    this.record({ feature, kind: 'event', outcome, verdictId });
  }

  private sinceMsFrom(opts: { sinceHours?: number }): number {
    return opts.sinceHours && opts.sinceHours > 0 ? this.now() - opts.sinceHours * 3_600_000 : 0;
  }

  /**
   * Cheap component reliability snapshot for hot health reads. One grouped,
   * index-bounded query only: no latency-row materialization, model partition,
   * or token rollup work from summary().
   */
  reliability(opts: { sinceHours?: number } = {}): FeatureReliabilitySummary {
    const sinceMs = this.sinceMsFrom(opts);
    // One grouped query: (feature, error_class) groups, folded per feature in JS.
    // `+feature` keeps SQLite off the (feature, ts) index: for the grouping it walked every row ever
    // recorded, on the server's own thread, every 15 seconds. With it, only the window is read.
    const rows = this.db.prepare(
      `SELECT
         feature,
         CASE WHEN outcome='error' THEN COALESCE(error_class, 'unrecorded') ELSE NULL END AS errorClass,
         SUM(CASE WHEN kind='llm' AND outcome!='shed' THEN 1 ELSE 0 END) AS realLlmCalls,
         SUM(CASE WHEN kind='llm' AND outcome='error' THEN 1 ELSE 0 END) AS llmErrors
       FROM feature_metrics
       WHERE ts >= ? AND kind='llm'
       GROUP BY +feature, errorClass`,
    ).all(sinceMs) as Array<{ feature: string; errorClass: string | null; realLlmCalls: number; llmErrors: number }>;
    const byFeature = new Map<string, { realLlmCalls: number; llmErrors: number; errorClasses: Record<string, number> }>();
    for (const row of rows) {
      const key = String(row.feature);
      const acc = byFeature.get(key) ?? { realLlmCalls: 0, llmErrors: 0, errorClasses: {} };
      acc.realLlmCalls += Number(row.realLlmCalls) || 0;
      const errs = Number(row.llmErrors) || 0;
      acc.llmErrors += errs;
      if (row.errorClass && errs > 0) acc.errorClasses[row.errorClass] = (acc.errorClasses[row.errorClass] ?? 0) + errs;
      byFeature.set(key, acc);
    }
    return summarizeFeatureReliability(Array.from(byFeature, ([feature, acc]) => ({
      feature,
      realLlmCalls: acc.realLlmCalls,
      llmErrors: acc.llmErrors,
      errorRate: acc.realLlmCalls > 0 ? acc.llmErrors / acc.realLlmCalls : null,
      errorClasses: acc.errorClasses,
    })));
  }

  /** Per-feature rollup over the lookback window (default: all time). */
  byFeature(opts: { sinceHours?: number } = {}): FeatureRollup[] {
    return this.byFeatureCore(this.sinceMsFrom(opts), { includeProviderScan: true });
  }

  /** Did this feature make at least `n` LLM calls in the window? Stops counting at `n`. */
  hasLlmCalls(feature: string, n: number, opts: { sinceHours?: number } = {}): boolean {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS n FROM (
           SELECT 1 FROM feature_metrics WHERE feature = ? AND ts >= ? AND kind = 'llm' LIMIT ?)`,
      )
      .get(feature, this.sinceMsFrom(opts), Math.ceil(n)) as { n: number };
    return Number(row.n) >= n;
  }

  /**
   * Core per-feature rollup. `includeProviderScan: false` skips the DISTINCT
   * frameworks/models window scan — summary() derives those arrays from the
   * byFeatureModel partition instead (its group keys ARE feature×framework×
   * model), so the per-model slice lands at NET-ZERO window scans, not +1.
   */
  private byFeatureCore(
    sinceMs: number,
    o: { includeProviderScan: boolean },
    snapshot?: unknown[][],
  ): FeatureRollup[] {
    const agg = (snapshot?.[1] ?? this.db.prepare(summarySql.features).all(sinceMs)) as Array<Record<string, number | string>>;

    const latRows = (snapshot?.[2] ?? this.db.prepare(summarySql.latencies).all(sinceMs)) as Array<{ feature: string; p50: number; p95: number }>;
    const latByFeature = new Map(latRows.map((row) => [row.feature, row]));

    // Distinct provider/model per feature in the window (Observable
    // Intelligence). Skipped when the caller derives these from the
    // byFeatureModel partition (summary()).
    const fwByFeature = new Map<string, Set<string>>();
    const modelByFeature = new Map<string, Set<string>>();
    if (o.includeProviderScan) {
      const fwRows = this.db
        .prepare(
          `SELECT DISTINCT feature, framework, model FROM feature_metrics
            WHERE ts >= ? AND (framework IS NOT NULL OR model IS NOT NULL)`,
        )
        .all(sinceMs) as Array<{ feature: string; framework: string | null; model: string | null }>;
      for (const row of fwRows) {
        if (row.framework) {
          const s = fwByFeature.get(row.feature) ?? new Set<string>();
          s.add(row.framework);
          fwByFeature.set(row.feature, s);
        }
        if (row.model) {
          const s = modelByFeature.get(row.feature) ?? new Set<string>();
          s.add(row.model);
          modelByFeature.set(row.feature, s);
        }
      }
    }

    // CMT-2289: LLM error rows per (feature, error class). Bounded by the error rows
    // in the window only; legacy rows without the column value read 'unrecorded'.
    const errClassByFeature = new Map<string, Record<string, number>>();
    try {
      const ecRows = (snapshot?.[3] ?? this.db.prepare(summarySql.errors).all(sinceMs)) as Array<{ feature: string; errorClass: string; n: number }>;
      for (const row of ecRows) {
        const m = errClassByFeature.get(row.feature) ?? {};
        m[row.errorClass] = Number(row.n) || 0;
        errClassByFeature.set(row.feature, m);
      }
    } catch {
      // @silent-fallback-ok: the error-class breakdown is descriptive only; a failed read leaves it empty.
    }

    return agg.map((a) => {
      const calls = Number(a.calls) || 0;
      const fired = Number(a.fired) || 0;
      const noop = Number(a.noop) || 0;
      const classifiedCalls = fired + noop;
      const shed = Number(a.shed) || 0;
      const realCalls = calls - shed;
      const realLlmCalls = Number(a.realLlmCalls) || 0;
      const latency = latByFeature.get(String(a.feature));
      return {
        feature: String(a.feature),
        calls,
        realCalls,
        llmCalls: Number(a.llmCalls) || 0,
        realLlmCalls,
        events: Number(a.events) || 0,
        tokensIn: Number(a.tokensIn) || 0,
        tokensOut: Number(a.tokensOut) || 0,
        tokensCached: Number(a.tokensCached) || 0,
        frameworks: Array.from(fwByFeature.get(String(a.feature)) ?? []).sort(),
        models: Array.from(modelByFeature.get(String(a.feature)) ?? []).sort(),
        fired,
        noop,
        unclassified: Number(a.unclassified) || 0,
        errors: Number(a.errors) || 0,
        llmErrors: Number(a.llmErrors) || 0,
        errorClasses: errClassByFeature.get(String(a.feature)) ?? {},
        shed,
        fireRate: classifiedCalls > 0 ? fired / classifiedCalls : null,
        fireRateInsufficientEvidence: classifiedCalls === 0,
        errorRate: realLlmCalls > 0
          ? (Number(a.llmErrors) || 0) / realLlmCalls
          : null,
        avgLatencyMs: Math.round(Number(a.avgLatencyMs) || 0),
        p50LatencyMs: latency?.p50 ?? 0,
        p95LatencyMs: latency?.p95 ?? 0,
        maxLatencyMs: Number(a.maxLatencyMs) || 0,
        waitedCalls: Number(a.waitedCalls) || 0,
        avgWaitMs: Math.round(Number(a.avgWaitMs) || 0),
      };
    });
  }

  /**
   * Feature×model×framework partition (token-audit-completeness, Slice 2).
   * llm-kind rows only; NULL model/framework render "unknown". ONE composite-
   * key GROUP BY carries the usage-presence counts itself — SQLite
   * COUNT(expr) counts non-NULL, so `COUNT(CASE WHEN outcome IN
   * ('fired','noop','unclassified') THEN tokens_in END)` is the
   * success-rows-with-usage
   * count (a recorded 0 counts as reported; a SUM would let one large row
   * mask N null rows). No latency percentiles on this dimension.
   */
  byFeatureModel(opts: { sinceHours?: number } = {}): FeatureModelRollup[] {
    return this.modelRows(this.sinceMsFrom(opts));
  }

  private modelRows(sinceMs: number, snapshot?: unknown[][]): FeatureModelRollup[] {
    let rows: Array<Record<string, number | string | null>>;
    try {
      rows = (snapshot?.[0] ?? this.db.prepare(summarySql.models).all(sinceMs)) as Array<Record<string, number | string | null>>;
    } catch {
      // @silent-fallback-ok: identical failure envelope to byFeature on a DB
      // whose ALTER was swallowed — degrade to [] rather than throw.
      return [];
    }
    return rows.map((r) => {
      const calls = Number(r.calls) || 0;
      const shed = Number(r.shed) || 0;
      return {
        feature: String(r.feature),
        model: r.model === null || r.model === undefined ? 'unknown' : String(r.model),
        framework: r.framework === null || r.framework === undefined ? 'unknown' : String(r.framework),
        calls,
        realCalls: calls - shed,
        tokensIn: Number(r.tokensIn) || 0,
        tokensOut: Number(r.tokensOut) || 0,
        tokensCached: Number(r.tokensCached) || 0,
        fired: Number(r.fired) || 0,
        noop: Number(r.noop) || 0,
        unclassified: Number(r.unclassified) || 0,
        errors: Number(r.errors) || 0,
        shed,
        successRowsWithUsage: Number(r.successRowsWithUsage) || 0,
        errorRowsWithUsage: Number(r.errorRowsWithUsage) || 0,
      };
    });
  }

  /**
   * Per-job rollup (docs/specs/job-cost-reduction.md §9.1): llm calls a component
   * made FOR a job slug (rows whose attribution carried a jobSlug), grouped by slug ×
   * feature × framework × model, inside [sinceMs, untilMs). 'shed' rows are excluded —
   * no call ran, so they carry no cost and are not model calls. `machineId`, when
   * given, keeps rows stamped with that machine OR with no machine stamp (a call made
   * on this machine before the stamp existed). Degrades to [] on a read failure.
   */
  byJobSlug(opts: { sinceMs: number; untilMs?: number; machineId?: string | null }): FeatureJobRollup[] {
    const until = opts.untilMs ?? Number.MAX_SAFE_INTEGER;
    const machine = opts.machineId ?? null;
    try {
      const rows = this.db
        .prepare(
          `SELECT job_slug AS jobSlug, feature, framework, model,
             COUNT(*)                      AS calls,
             COALESCE(SUM(tokens_in), 0)   AS tokensIn,
             COALESCE(SUM(tokens_out), 0)  AS tokensOut,
             COALESCE(SUM(tokens_cached), 0) AS tokensCached
           FROM feature_metrics
           WHERE job_slug IS NOT NULL AND ts >= ? AND ts < ? AND kind='llm' AND outcome != 'shed'
             AND (? IS NULL OR machine_id IS NULL OR machine_id = ?)
           GROUP BY job_slug, feature, framework, model`,
        )
        .all(opts.sinceMs, until, machine, machine) as Array<Record<string, number | string | null>>;
      return rows.map((r) => ({
        jobSlug: String(r.jobSlug),
        feature: String(r.feature),
        framework: r.framework === null || r.framework === undefined ? null : String(r.framework),
        model: r.model === null || r.model === undefined ? null : String(r.model),
        calls: Number(r.calls) || 0,
        tokensIn: Number(r.tokensIn) || 0,
        tokensOut: Number(r.tokensOut) || 0,
        tokensCached: Number(r.tokensCached) || 0,
      }));
    } catch {
      // @silent-fallback-ok: a DB whose job_slug ALTER was swallowed reads as "no
      // per-job calls" — the cost report states feature attribution, never throws.
      return [];
    }
  }

  /**
   * Frameworks whose provider implementation cannot surface per-call usage by
   * documented contract (the cannot-surface list, keyed per implementation —
   * see the provider usage-contract test, which derives expectations from
   * fixtures, never from this list).
   */
  private static readonly USAGE_EXEMPT_FRAMEWORKS = new Set(['gemini-cli']);

  /** Share only outstanding requests. Each new report chooses its own exact cutoff. */
  summaryAsync(opts: { sinceHours?: number } = {}): Promise<FeatureMetricsSummary> {
    const hours = opts.sinceHours && opts.sinceHours > 0 ? opts.sinceHours : 0;
    const pending = this.pendingSummaries.get(hours);
    if (pending) return pending;
    const run = this.readSummary(hours).finally(() => this.pendingSummaries.delete(hours));
    this.pendingSummaries.set(hours, run);
    return run;
  }

  private async readSummary(sinceHours: number): Promise<FeatureMetricsSummary> {
    if (!this.reads) return this.summary({ sinceHours });
    const sinceMs = this.sinceMsFrom({ sinceHours });
    let snapshot: unknown[][];
    try {
      snapshot = await this.reads.read(
        [summarySql.models, summarySql.features, summarySql.latencies, summarySql.errors]
          .map(sql => ({ sql: sql.replace('?', '@sinceMs'), params: { sinceMs } })),
      );
    } catch (error) {
      if (this.closed) throw error;
      // Preserve the local reader's handling of unavailable or older databases.
      return this.summary({ sinceHours });
    }
    return this.assembleSummary(sinceMs, this.modelRows(sinceMs, snapshot),
      this.byFeatureCore(sinceMs, { includeProviderScan: false }, snapshot));
  }

  /** Totals + per-feature rollup, enriched with the per-model partition. */
  summary(opts: { sinceHours?: number } = {}): FeatureMetricsSummary {
    const sinceMs = this.sinceMsFrom(opts);
    // ONE byFeatureModel call, partitioned in JS — per-feature slicing
    // queries are forbidden (N× full-window scans on synchronous
    // better-sqlite3).
    const partition = this.byFeatureModel(opts);
    const features = this.byFeatureCore(sinceMs, { includeProviderScan: false });

    return this.assembleSummary(sinceMs, partition, features);
  }

  private assembleSummary(sinceMs: number, partition: FeatureModelRollup[], features: FeatureRollup[]): FeatureMetricsSummary {
    // Derive per-feature byModel + frameworks/models from the partition
    // (scan-neutral: subsumes the DISTINCT provider scan).
    const byFeaturePartition = new Map<string, FeatureModelRollup[]>();
    for (const row of partition) {
      const arr = byFeaturePartition.get(row.feature) ?? [];
      arr.push(row);
      byFeaturePartition.set(row.feature, arr);
    }
    for (const f of features) {
      const rows = byFeaturePartition.get(f.feature) ?? [];
      f.byModel = rows;
      f.frameworks = Array.from(new Set(rows.filter((r) => r.framework !== 'unknown').map((r) => r.framework))).sort();
      f.models = Array.from(new Set(rows.filter((r) => r.model !== 'unknown').map((r) => r.model))).sort();
    }

    // totals.byModel — aggregate the same partition by model×framework.
    const modelAgg = new Map<string, ModelRollup>();
    for (const row of partition) {
      const key = `${row.model}\u0000${row.framework}`;
      const acc =
        modelAgg.get(key) ??
        ({
          model: row.model,
          framework: row.framework,
          calls: 0,
          realCalls: 0,
          tokensIn: 0,
          tokensOut: 0,
          tokensCached: 0,
          fired: 0,
          noop: 0,
          unclassified: 0,
          errors: 0,
          shed: 0,
        } as ModelRollup);
      acc.calls += row.calls;
      acc.realCalls += row.realCalls;
      acc.tokensIn += row.tokensIn;
      acc.tokensOut += row.tokensOut;
      acc.tokensCached += row.tokensCached;
      acc.fired += row.fired;
      acc.noop += row.noop;
      acc.unclassified += row.unclassified;
      acc.errors += row.errors;
      acc.shed += row.shed;
      modelAgg.set(key, acc);
    }
    const byModel = Array.from(modelAgg.values()).sort(
      (a, b) => b.tokensIn + b.tokensOut - (a.tokensIn + a.tokensOut),
    );

    // usageCoverage — per framework from the SAME partition (no second window
    // scan). Success-only denominator; interactive-pool rows excluded from
    // the claude-code denominator (that provider never invokes onUsage by
    // documented contract).
    const coverageAgg = new Map<
      string,
      { successRows: number; successRowsWithUsage: number; errorRows: number; errorRowsWithUsage: number; excludedRows: number }
    >();
    for (const row of partition) {
      const fw = row.framework;
      const acc =
        coverageAgg.get(fw) ??
        { successRows: 0, successRowsWithUsage: 0, errorRows: 0, errorRowsWithUsage: 0, excludedRows: 0 };
      const isInteractivePool = fw === 'claude-code' && row.model === 'interactive-pool';
      if (isInteractivePool) {
        acc.excludedRows += row.fired + row.noop + row.unclassified;
      } else {
        acc.successRows += row.fired + row.noop + row.unclassified;
        acc.successRowsWithUsage += row.successRowsWithUsage;
      }
      acc.errorRows += row.errors;
      acc.errorRowsWithUsage += row.errorRowsWithUsage;
      coverageAgg.set(fw, acc);
    }
    const usageCoverage: UsageCoverageRow[] = Array.from(coverageAgg.entries())
      .map(([framework, c]) => ({
        framework,
        successRows: c.successRows,
        successRowsWithUsage: c.successRowsWithUsage,
        coverage: c.successRows > 0 ? c.successRowsWithUsage / c.successRows : 0,
        errorRows: c.errorRows,
        errorRowsWithUsage: c.errorRowsWithUsage,
        exempt: FeatureMetricsLedger.USAGE_EXEMPT_FRAMEWORKS.has(framework),
        ...(c.excludedRows > 0 ? { excludedRows: c.excludedRows } : {}),
      }))
      .sort((a, b) => a.framework.localeCompare(b.framework));

    const totals = features.reduce(
      (acc, f) => {
        acc.calls += f.calls;
        acc.realCalls += f.realCalls;
        acc.llmCalls += f.llmCalls;
        acc.events += f.events;
        acc.tokensIn += f.tokensIn;
        acc.tokensOut += f.tokensOut;
        acc.tokensCached += f.tokensCached;
        acc.fired += f.fired;
        acc.noop += f.noop;
        acc.unclassified += f.unclassified;
        acc.errors += f.errors;
        acc.shed += f.shed;
        return acc;
      },
      {
        calls: 0, realCalls: 0, llmCalls: 0, events: 0,
        tokensIn: 0, tokensOut: 0, tokensCached: 0,
        fired: 0, noop: 0, unclassified: 0, errors: 0, shed: 0,
      },
    );

    // Unlabeled shares — both needed: token-blind unlabeled calls contribute
    // 0/0 to the token share, so the call share is what catches unlabeled
    // traffic running at volume. Zero denominators → 0.
    const unlabeled = features.find((f) => f.feature === 'unlabeled');
    const totalTokens = totals.tokensIn + totals.tokensOut;
    const unlabeledTokens = unlabeled ? unlabeled.tokensIn + unlabeled.tokensOut : 0;
    const unlabeledTokenShare = totalTokens > 0 ? unlabeledTokens / totalTokens : 0;
    const unlabeledCallShare = totals.realCalls > 0 ? (unlabeled?.realCalls ?? 0) / totals.realCalls : 0;

    return {
      sinceMs,
      reliability: summarizeFeatureReliability(features),
      totals: { ...totals, byModel, usageCoverage, unlabeledTokenShare, unlabeledCallShare },
      features,
    };
  }

  /**
   * Delete raw rows older than `cutoffMs`. Returns rows deleted. Fail-open.
   * Observable Intelligence is balanced by the Responsible Resource standard:
   * the audit trail is kept long enough to see behaviour/performance trends, then
   * aged out — never hoarded forever. Mirrors ResourceLedger.pruneOlderThan.
   *
   * BATCHED (scal-F4): a single unbounded DELETE could lock the DB for a long span on
   * a large table. This deletes in bounded batches (SQLite-portable rowid idiom) up to
   * a per-tick ceiling so a big backlog is drained across ticks, never in one stall.
   */
  pruneOlderThan(cutoffMs: number, opts: { maxBatches?: number } = {}): number {
    if (this.closed) return 0;
    const maxBatches = opts.maxBatches ?? 20;
    let deleted = 0;
    try {
      const stmt = this.db.prepare(
        `DELETE FROM feature_metrics WHERE rowid IN
           (SELECT rowid FROM feature_metrics WHERE ts < ? LIMIT ${PRUNE_BATCH})`,
      );
      for (let i = 0; i < maxBatches; i++) {
        const res = stmt.run(cutoffMs);
        const n = Number(res.changes ?? 0);
        deleted += n;
        if (n < PRUNE_BATCH) break; // drained
      }
      return deleted;
    } catch {
      // @silent-fallback-ok: retention prune is best-effort housekeeping. A failed
      // prune just leaves older rows for the next tick; it must never throw into
      // the path it observes.
      return deleted;
    }
  }

  /**
   * Retention prune for the daily spend rollup (routing-control-room-spend, scal-F3):
   * the long spend history lives here, decoupled from the short raw-row horizon.
   * Deletes buckets whose day is older than `retentionDays`. Fail-open.
   */
  pruneSpendRollup(retentionDays: number): number {
    if (this.closed) return 0;
    try {
      const cutoff = dayKey(this.now() - retentionDays * 86_400_000);
      const res = this.db.prepare(`DELETE FROM spend_token_rollup WHERE day < ?`).run(cutoff);
      return Number(res.changes ?? 0);
    } catch {
      // @silent-fallback-ok: rollup retention prune is best-effort housekeeping (mirrors
      // pruneOlderThan) — a failed prune just leaves old buckets for the next tick.
      return 0;
    }
  }

  /**
   * Recompute the last `days` daily buckets of `spend_token_rollup` from raw
   * feature_metrics rows (idempotent fold — DELETE the window, re-INSERT from truth).
   * Repairs an upsert dropped by a crash and backfills a missing/empty table. No-op
   * when rollup maintenance is off. Returns the number of buckets written.
   */
  reconcileSpendRollup(days: number): number {
    if (this.closed || !this.maintainSpendRollup) return 0;
    try {
      const cutoffDay = dayKey(this.now() - days * 86_400_000);
      const written = this.foldSpend(dayStartMs(cutoffDay));
      this.lastRollupReconcileMs = this.now();
      return written;
    } catch {
      // @silent-fallback-ok: a reconcile failure leaves the last-good rollup in place;
      // the next boot/reconcile retries. It never touches the raw truth it reads from.
      return 0;
    }
  }

  private foldSpend(start: number, end = Number.MAX_SAFE_INTEGER): number {
    const until = end === Number.MAX_SAFE_INTEGER ? '9999-12-31~' : dayKey(end);
    const tx = this.db.transaction(() => {
      this.db.prepare(`DELETE FROM spend_token_rollup WHERE day >= ? AND day < ?`).run(dayKey(start), until);
      const res = this.db
        .prepare(
          `INSERT INTO spend_token_rollup (day, door, model_id, tokens_in, tokens_out, tokens_cached)
           SELECT
             strftime('%Y-%m-%d', ts/1000, 'unixepoch')       AS day,
             COALESCE(NULLIF(TRIM(door), ''), 'unknown')       AS door,
             COALESCE(NULLIF(TRIM(model), ''), 'unknown')      AS model_id,
             COALESCE(SUM(tokens_in), 0),
             COALESCE(SUM(tokens_out), 0),
             COALESCE(SUM(tokens_cached), 0)
           FROM feature_metrics
           WHERE kind='llm' AND ts >= @start AND ts < @end
           GROUP BY day, door, model_id`,
        )
        .run({ start, end });
      return Number(res.changes ?? 0);
    });
    return tx();
  }

  /** When the daily rollup was last reconciled from raw truth (reportingBasis surface). */
  lastSpendReconcileMs(): number | null {
    return this.lastRollupReconcileMs;
  }

  /** Is the daily spend rollup being maintained on this ledger? */
  spendRollupEnabled(): boolean {
    return this.maintainSpendRollup;
  }

  /**
   * Daily spend-token buckets from the maintained rollup (survives the 400-day horizon).
   * `sinceDays` bounds the window (default: all rollup rows). Returns immutable token
   * sums per day×door×model; price is joined ON READ by the composer.
   */
  spendTokenRollupDaily(opts: { sinceDays?: number } = {}): SpendTokenBucket[] {
    try {
      const params: unknown[] = [];
      let where = '';
      if (opts.sinceDays && opts.sinceDays > 0) {
        where = 'WHERE day >= ?';
        params.push(dayKey(this.now() - opts.sinceDays * 86_400_000));
      }
      const rows = this.db
        .prepare(
          `SELECT day, door, model_id AS modelId, tokens_in AS tokensIn, tokens_out AS tokensOut, tokens_cached AS tokensCached
             FROM spend_token_rollup ${where}
            ORDER BY day ASC`,
        )
        .all(...params) as Array<Record<string, string | number>>;
      return rows.map((r) => ({
        bucket: String(r.day),
        bucketStartMs: dayStartMs(String(r.day)),
        door: String(r.door),
        modelId: String(r.modelId),
        tokensIn: Number(r.tokensIn) || 0,
        tokensOut: Number(r.tokensOut) || 0,
        tokensCached: Number(r.tokensCached) || 0,
      }));
    } catch {
      // @silent-fallback-ok: a read-only reporting query — degrade to an empty result
      // (the spend view shows no rows) rather than throw into the read path.
      return [];
    }
  }

  /**
   * Hourly spend-token buckets computed on read from raw feature_metrics rows within
   * the short raw-retention window (spec Layer 2 — hourly detail is not offered beyond
   * the raw horizon). `sinceHours` bounds the scan (indexed on ts).
   */
  spendTokenRollupHourly(opts: { sinceHours?: number } = {}): SpendTokenBucket[] {
    try {
      const sinceMs = this.sinceMsFrom(opts);
      const rows = this.db
        .prepare(
          `SELECT
             strftime('%Y-%m-%dT%H:00:00Z', ts/1000, 'unixepoch')  AS hour,
             COALESCE(NULLIF(TRIM(door), ''), 'unknown')           AS door,
             COALESCE(NULLIF(TRIM(model), ''), 'unknown')          AS modelId,
             COALESCE(SUM(tokens_in), 0)                           AS tokensIn,
             COALESCE(SUM(tokens_out), 0)                          AS tokensOut,
             COALESCE(SUM(tokens_cached), 0)                       AS tokensCached
           FROM feature_metrics
           WHERE kind='llm' AND ts >= ?
           GROUP BY hour, door, modelId
           ORDER BY hour ASC`,
        )
        .all(sinceMs) as Array<Record<string, string | number>>;
      return rows.map((r) => ({
        bucket: String(r.hour),
        bucketStartMs: Date.parse(String(r.hour)),
        door: String(r.door),
        modelId: String(r.modelId),
        tokensIn: Number(r.tokensIn) || 0,
        tokensOut: Number(r.tokensOut) || 0,
        tokensCached: Number(r.tokensCached) || 0,
      }));
    } catch {
      // @silent-fallback-ok: a read-only reporting query — degrade to an empty result
      // (the spend view shows no hourly rows) rather than throw into the read path.
      return [];
    }
  }

  /* ---------------------------------------------------------------------- *
   * Decision-quality substrate (llm-decision-quality-meter §5.5)
   * ---------------------------------------------------------------------- */

  /**
   * Record one settled ENROLLED decision (the router-settlement write). Write-
   * once per correlation id (INSERT OR IGNORE — the first settlement wins; a
   * duplicate settle is a no-op, never a rewrite). Synchronous WAL insert in an
   * isolated try/catch — NEVER throws into the decision path (the record()
   * posture), strictly ≤1 per settled decision.
   */
  recordDecision(rec: DecisionQualityRecord): void {
    if (this.closed || !this.decisionInsertStmt) return;
    const correlationId = clampLabel(rec.correlationId, 128);
    const decisionPoint = clampLabel(rec.decisionPoint, 128);
    if (!correlationId || !decisionPoint) return; // keyless row = unjoinable noise
    try {
      this.decisionInsertStmt.run({
        correlationId,
        decisionPoint,
        feature: clampLabel(rec.feature),
        ts: rec.ts ?? this.now(),
        verdictClass: clampLabel(rec.verdictClass),
        mintedBy: clampLabel(rec.mintedBy),
        volumeClass: clampLabel(rec.volumeClass),
        contentClass: clampLabel(rec.contentClass),
        machineId: clampLabel(rec.machineId, 32),
        model: clampLabel(rec.model),
        framework: clampLabel(rec.framework),
        promptId: clampLabel(rec.promptId),
      });
      const conversation = clampLabel(rec.conversation, 128);
      if (conversation) {
        this.db.prepare(`INSERT OR IGNORE INTO decision_conversations (correlation_id, conversation, ts) VALUES (?, ?, ?)`)
          .run(correlationId, conversation, rec.ts ?? this.now());
      }
    } catch {
      // @silent-fallback-ok: observability must never break the path it observes;
      // a dropped decision row surfaces as joinMiss on the read surface, not a throw.
    }
  }

  /**
   * Indexed COUNT of decision_quality rows for a point since `sinceMs` — the
   * `budget:<rows/day>` volume-class enforcement read (§5.6: UTC-day window,
   * restart-safe, no new state; rides idx_decision_quality_point_ts). Returns
   * null when the count cannot be produced (closed / substrate degraded) —
   * the caller decides the fail direction, honestly, rather than trusting a
   * fabricated 0.
   */
  countDecisionsSince(decisionPoint: string, sinceMs: number): number | null {
    if (this.closed || !this.decisionInsertStmt) return null;
    try {
      const row = this.db
        .prepare(`SELECT COUNT(*) AS n FROM decision_quality WHERE decision_point = ? AND ts >= ?`)
        .get(decisionPoint, sinceMs) as { n: number } | undefined;
      return Number(row?.n) || 0;
    } catch {
      // @silent-fallback-ok: a failed budget count degrades to null — the seam
      // treats it as "budget unverifiable" and writes (observability must not
      // starve a decision class on a transient read failure).
      return null;
    }
  }

  /**
   * Upsert one outcome annotation (§5.4.4: key = correlationId × gradedBy — a
   * re-run supersedes its own prior grade, never multiplies), then RECOMPUTE
   * the affected (decision_point, decision-UTC-day) rollup bucket from
   * decision_quality ⋈ decision_winning_grade (§5.5 reference implementation —
   * bounded, self-healing; a grade flip decrements the old bucket column and
   * increments the new one by construction). An outcome with no local parent
   * row is an ORPHAN (FD10 cross-machine honesty): stored + counted under the
   * caller's decisionPoint hint, never an error and never a graded decision.
   * Never throws into the caller.
   */
  upsertOutcome(o: DecisionOutcomeUpsert): OutcomeUpsertResult {
    if (this.closed || !this.outcomeUpsertStmt) return { applied: false, orphan: false, reason: 'closed' };
    const correlationId = clampLabel(o.correlationId, 128);
    const gradedBy = clampLabel(o.gradedBy, 128);
    const ruleId = clampLabel(o.ruleId, 128);
    if (!correlationId || !gradedBy || !ruleId) return { applied: false, orphan: false, reason: 'missing-key' };
    if (!QUALITY_GRADES.has(o.grade)) return { applied: false, orphan: false, reason: 'invalid-grade' };
    if (!GRADING_RUNGS.has(o.rung)) return { applied: false, orphan: false, reason: 'invalid-rung' };
    const ts = o.ts ?? this.now();
    try {
      const tx = this.db.transaction((): OutcomeUpsertResult => {
        this.outcomeUpsertStmt!.run({
          correlationId,
          gradedBy,
          ruleId,
          rung: o.rung,
          evidenceStrength: clampLabel(o.evidenceStrength) ?? 'self-report',
          grade: o.grade,
          effectiveWindowMs: o.effectiveWindowMs ?? null,
          evidenceNote: clampLabel(o.evidenceNote, EVIDENCE_NOTE_MAX),
          ts,
        });
        const parent = this.db
          .prepare(`SELECT decision_point AS decisionPoint, ts FROM decision_quality WHERE correlation_id = ?`)
          .get(correlationId) as { decisionPoint: string; ts: number } | undefined;
        if (!parent) {
          this.bumpQualityCounterInTx(clampLabel(o.decisionPoint) ?? 'unknown', dayKey(ts), 'orphanOutcomes', 1);
          return { applied: true, orphan: true };
        }
        // The bucket is the DECISION's UTC day (looked up from decision_quality),
        // never the outcome's — late evidence lands in the day it grades.
        this.recomputeQualityBucketInTx(parent.decisionPoint, dayKey(parent.ts));
        return { applied: true, orphan: false };
      });
      return tx();
    } catch {
      // @silent-fallback-ok: a dropped upsert is repaired by the bounded reconcile
      // from raw truth — never lost data, never a throw into the grading caller.
      return { applied: false, orphan: false, reason: 'write-failed' };
    }
  }

  /**
   * Store the verdicts of a judged sample, all or none. Insert only: an exact repeat adds nothing, a different
   * verdict of the same judge is refused with its ids and the first one stays. `judge` is a conversation key;
   * a decision about that same conversation is refused.
   */
  addJudgedSample(judge: string, sessionId: string | null, verdicts: readonly JudgedSampleVerdict[]): JudgedSampleResult {
    if (this.closed) return { ok: false, reason: 'closed', ids: [] };
    const known = this.db.prepare(`SELECT 1 FROM decision_quality WHERE correlation_id = ?`);
    const earlier = this.db.prepare(`SELECT verdict FROM decision_judged_samples WHERE correlation_id = ? AND judge = ?`);
    const about = this.db.prepare(`SELECT conversation FROM decision_conversations WHERE correlation_id = ?`);
    const insert = this.db.prepare(
      `INSERT INTO decision_judged_samples (correlation_id, judge, session_id, rule, verdict, certain, basis, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    const tx = this.db.transaction((): JudgedSampleResult => {
      const unknown = verdicts.filter((v) => !known.get(v.correlationId)).map((v) => v.correlationId);
      if (unknown.length) return { ok: false, reason: 'unknown-decisions', ids: unknown };
      const conversations = verdicts.map((v) => (about.get(v.correlationId) as { conversation: string } | undefined)?.conversation);
      const own = verdicts.filter((_, i) => conversations[i] === judge).map((v) => v.correlationId);
      if (own.length) return { ok: false, reason: 'own-conversation', ids: own };
      const before = verdicts.map((v) => (earlier.get(v.correlationId, judge) as { verdict: string } | undefined)?.verdict);
      const different = verdicts.filter((v, i) => before[i] !== undefined && before[i] !== v.verdict).map((v) => v.correlationId);
      if (different.length) return { ok: false, reason: 'different-verdict', ids: different };
      const ts = this.now();
      let added = 0;
      verdicts.forEach((v, i) => {
        if (before[i] !== undefined) return;
        insert.run(v.correlationId, judge, sessionId, v.rule, v.verdict, v.certain ? 1 : 0, conversations[i] ? 'shown' : 'stated', ts);
        added++;
      });
      return { ok: true, added, repeated: verdicts.length - added };
    });
    return tx.immediate();
  }

  /**
   * Judged-sample counts by decision point, over the DECISION's time like every other count of the quality view.
   * `currentName` maps a retired name of a point to its current one, so both count as one point.
   */
  judgedSampleCounts(opts: { sinceHours?: number; currentName?: (point: string) => string } = {}): Map<string, JudgedSampleView> {
    const out = new Map<string, JudgedSampleView>();
    if (this.closed) return out;
    const since = opts.sinceHours && opts.sinceHours > 0 ? this.now() - opts.sinceHours * 3_600_000 : 0;
    const rows = this.db.prepare(
      `SELECT q.decision_point AS point, j.basis AS basis, j.correlation_id AS id, j.judge AS judge, j.verdict AS verdict, j.certain AS certain
         FROM decision_judged_samples j JOIN decision_quality q ON q.correlation_id = j.correlation_id
        WHERE q.ts >= ?`).all(since) as Array<{
          point: string; basis: keyof JudgedSampleView; id: string; judge: string; verdict: DecisionGrade; certain: number }>;
    const decisions = new Map<string, typeof rows>();
    const judges = new Map<JudgedSampleCounts, Set<string>>();
    for (const r of rows) {
      r.point = opts.currentName?.(r.point) ?? r.point;
      const view = out.get(r.point) ?? emptyJudgedSampleView();
      out.set(r.point, view);
      const counts = view[r.basis];
      const seen = judges.get(counts) ?? new Set<string>();
      judges.set(counts, seen.add(r.judge));
      counts.judges = seen.size;
      decisions.set(r.id, [...(decisions.get(r.id) ?? []), r]);
    }
    for (const own of decisions.values()) {
      const counts = out.get(own[0]!.point)![own[0]!.basis];
      if (own.some((r) => r.verdict !== own[0]!.verdict)) counts.disputed++; else counts[own[0]!.verdict]++;
      if (own.some((r) => !r.certain)) counts.doubtful++;
    }
    return out;
  }

  /**
   * Recompute ONE (decision_point, day) bucket's winning-grade counts from
   * truth via the canonical view. Event counters (orphan/joinMiss/dropped) are
   * preserved — they are not derivable from the join. Caller holds the tx.
   *
   * benchmark-divergence-detector stage 2: the SAME transaction ALSO recomputes
   * the parallel `decision_quality_rollup_by_model` bucket — recompute-from-raw
   * is naturally supersede-correct and replay-idempotent, so a sentinel-landed
   * wrong grade or an unknown→right regrade nets counts in BOTH tables at once.
   */
  private recomputeQualityBucketInTx(decisionPoint: string, day: string): void {
    const start = dayStartMs(day);
    const agg = this.db
      .prepare(
        `SELECT
           SUM(CASE WHEN w.grade='right'   THEN 1 ELSE 0 END) AS rightCount,
           SUM(CASE WHEN w.grade='wrong'   THEN 1 ELSE 0 END) AS wrongCount,
           SUM(CASE WHEN w.grade='unknown' THEN 1 ELSE 0 END) AS unknownCount
         FROM decision_quality q
         JOIN ${BUCKET_WINNING_GRADE_SQL} w ON w.correlation_id = q.correlation_id
         WHERE q.decision_point = @decisionPoint AND q.ts >= @start AND q.ts < @end`,
      )
      .get({ decisionPoint, start, end: start + 86_400_000 }) as
      { rightCount: number | null; wrongCount: number | null; unknownCount: number | null } | undefined;
    this.db
      .prepare(
        `INSERT INTO decision_quality_rollup (decision_point, day, right_count, wrong_count, unknown_count)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(decision_point, day) DO UPDATE SET
           right_count   = excluded.right_count,
           wrong_count   = excluded.wrong_count,
           unknown_count = excluded.unknown_count`,
      )
      .run(decisionPoint, day, Number(agg?.rightCount) || 0, Number(agg?.wrongCount) || 0, Number(agg?.unknownCount) || 0);
    this.recomputeByModelBucketInTx(decisionPoint, day);
  }

  /**
   * Recompute the (decision_point, *, day) rows of the PARALLEL by_model
   * rollup from raw truth (benchmark-divergence-detector §Durable schema).
   * DELETE-then-INSERT within the caller's tx — every column is derivable, so
   * the rebuild is exact, supersede-correct, and replay-idempotent.
   * `decided_total` comes from DECISION rows via LEFT JOIN (a decisions-only
   * day materializes 0/0/0 buckets with decided_total > 0); the model id is
   * refused-into-'__missing__' when empty; prompt_id records the bucket's
   * uniform recorded prompt identity, else '__mixed__'.
   */
  private recomputeByModelBucketInTx(decisionPoint: string, day: string): void {
    const start = dayStartMs(day);
    this.db
      .prepare(`DELETE FROM decision_quality_rollup_by_model WHERE decision_point = ? AND day = ?`)
      .run(decisionPoint, day);
    this.db
      .prepare(
        `INSERT INTO decision_quality_rollup_by_model
           (decision_point, model, day, right_n, wrong_n, unknown_n, decided_total, prompt_id, last_write_at)
         SELECT
           q.decision_point,
           COALESCE(NULLIF(TRIM(COALESCE(q.model, '')), ''), '__missing__') AS m,
           @day,
           SUM(CASE WHEN w.grade='right'   THEN 1 ELSE 0 END),
           SUM(CASE WHEN w.grade='wrong'   THEN 1 ELSE 0 END),
           SUM(CASE WHEN w.grade='unknown' THEN 1 ELSE 0 END),
           COUNT(*),
           CASE WHEN COUNT(DISTINCT COALESCE(q.prompt_id, '')) = 1
                THEN MIN(COALESCE(q.prompt_id, ''))
                ELSE '__mixed__' END,
           @lastWriteAt
         FROM decision_quality q
         LEFT JOIN ${BUCKET_WINNING_GRADE_SQL} w ON w.correlation_id = q.correlation_id
         WHERE q.decision_point = @decisionPoint AND q.ts >= @start AND q.ts < @end
         GROUP BY m`,
      )
      .run({ day, lastWriteAt: this.now(), decisionPoint, start, end: start + 86_400_000 });
  }

  /** In-tx counter bump (column name from the closed map — never interpolated input). */
  private bumpQualityCounterInTx(
    decisionPoint: string,
    day: string,
    counter: keyof typeof QUALITY_COUNTER_COLUMNS,
    n: number,
  ): void {
    const col = QUALITY_COUNTER_COLUMNS[counter];
    this.db
      .prepare(
        `INSERT INTO decision_quality_rollup (decision_point, day, ${col})
         VALUES (?, ?, ?)
         ON CONFLICT(decision_point, day) DO UPDATE SET ${col} = ${col} + excluded.${col}`,
      )
      .run(decisionPoint, day, n);
  }

  /**
   * Increment a rollup EVENT counter (orphanOutcomes / joinMiss /
   * droppedByBudget) for a decision point's UTC-day bucket. These counters are
   * additive events (not recomputable from the join) and survive bucket
   * recompute + reconcile. Never throws.
   */
  bumpQualityCounter(
    decisionPoint: string,
    counter: keyof typeof QUALITY_COUNTER_COLUMNS,
    opts: { ts?: number; n?: number } = {},
  ): void {
    if (this.closed) return;
    const point = clampLabel(decisionPoint) ?? 'unknown';
    const n = Math.max(1, Math.floor(opts.n ?? 1));
    try {
      this.bumpQualityCounterInTx(point, dayKey(opts.ts ?? this.now()), counter, n);
    } catch {
      // @silent-fallback-ok: a dropped counter bump under-counts an event class;
      // it must never throw into the settlement/annotation path.
    }
  }

  /**
   * THE canonical winning-grade read (§5.5 — the single derivation API). Reads
   * the `decision_winning_grade` view; chunked IN-lists keep parameter counts
   * bounded. Fail-open to [].
   */
  getWinningGrades(correlationIds: readonly string[]): WinningGrade[] {
    if (this.closed || correlationIds.length === 0) return [];
    try {
      const out: WinningGrade[] = [];
      for (let i = 0; i < correlationIds.length; i += 500) {
        const chunk = correlationIds.slice(i, i + 500);
        const rows = this.db
          .prepare(
            `SELECT correlation_id AS correlationId, grade, rung,
                    evidence_strength AS evidenceStrength, rule_id AS ruleId, graded_by AS gradedBy
               FROM decision_winning_grade
              WHERE correlation_id IN (${chunk.map(() => '?').join(',')})`,
          )
          .all(...chunk) as WinningGrade[];
        out.push(...rows);
      }
      return out;
    } catch {
      // @silent-fallback-ok: a read-only reporting query — degrade to [].
      return [];
    }
  }

  /**
   * Bounded reconcile of the quality rollup's GRADE counts from raw truth
   * (decision_quality ⋈ decision_winning_grade) over the last `days` of
   * DECISION days — the §5.5 self-heal for a crash between the outcome upsert
   * and its bucket recompute (and for a hand-corrupted bucket). Event counters
   * are preserved. Idempotent fold; runs in slices after boot AND from the
   * AgentServer 6h prune timer. Returns buckets written.
   */
  reconcileQualityRollup(days: number, opts: { rawRetentionDays?: number } = {}): number {
    if (this.closed) return 0;
    try {
      const cutoffDay = dayKey(this.now() - days * 86_400_000);
      const cutoffMs = dayStartMs(cutoffDay);
      // benchmark-divergence stage 2 (freeze-don't-zero): the by_model arm
      // rebuilds ONLY days whose raw truth still exists. The raw floor is the
      // first FULLY-intact day under the raw retention horizon; days below it
      // are FROZEN (left at their last-good values), never blindly zeroed —
      // the meter's rollup is a derived cache of raw, and zeroing beyond the
      // floor would silently destroy not-yet-analyzed per-model essence.
      const rawRetentionDays = opts.rawRetentionDays && opts.rawRetentionDays > 0 ? opts.rawRetentionDays : this.rawRetentionDays;
      const rawFloorDay = dayKey(this.now() - rawRetentionDays * 86_400_000 + 86_400_000);
      const byModelFromDay = cutoffDay >= rawFloorDay ? cutoffDay : rawFloorDay;
      const byModelFromMs = dayStartMs(byModelFromDay);
      const written = this.foldQuality(cutoffMs, byModelFromMs);
      this.lastQualityReconcileMsValue = this.now();
      return written;
    } catch {
      // @silent-fallback-ok: a reconcile failure leaves the last-good rollup in
      // place; the next boot/timer tick retries. Raw truth is never touched.
      return 0;
    }
  }

  private foldQuality(start: number, modelFloor: number, end = Number.MAX_SAFE_INTEGER): number {
    const until = end === Number.MAX_SAFE_INTEGER ? '9999-12-31~' : dayKey(end);
    const tx = this.db.transaction(() => {
      // Zero (not DELETE) the window's grade counts so event counters survive
      // and a bucket whose underlying rows vanished is honestly zeroed.
      this.db
        .prepare(`UPDATE decision_quality_rollup SET right_count = 0, wrong_count = 0, unknown_count = 0 WHERE day >= ? AND day < ?`)
        .run(dayKey(start), until);
      const res = this.db
        .prepare(
          `INSERT INTO decision_quality_rollup (decision_point, day, right_count, wrong_count, unknown_count)
           SELECT
             q.decision_point,
             strftime('%Y-%m-%d', q.ts/1000, 'unixepoch') AS day,
             SUM(CASE WHEN w.grade='right'   THEN 1 ELSE 0 END),
             SUM(CASE WHEN w.grade='wrong'   THEN 1 ELSE 0 END),
             SUM(CASE WHEN w.grade='unknown' THEN 1 ELSE 0 END)
           FROM decision_quality q
           JOIN ${RANGE_WINNING_GRADE_SQL} w ON w.correlation_id = q.correlation_id
           WHERE q.ts >= @start AND q.ts < @end
           GROUP BY q.decision_point, day
           ON CONFLICT(decision_point, day) DO UPDATE SET
             right_count   = excluded.right_count,
             wrong_count   = excluded.wrong_count,
             unknown_count = excluded.unknown_count`,
        )
        .run({ start, end });
      const modelStart = Math.max(start, modelFloor);
      if (modelStart < end) this.rebuildByModelRangeInTx(dayKey(modelStart), modelStart, end);
      return Number(res.changes ?? 0);
    });
    return tx();
  }

  /** Rebuild the by_model rollup for every day >= fromDay from raw truth
   *  (DELETE-then-INSERT — exact + replay-idempotent). Caller holds the tx. */
  private rebuildByModelRangeInTx(fromDay: string, start: number, end = Number.MAX_SAFE_INTEGER, seedOnly = false): void {
    const until = end === Number.MAX_SAFE_INTEGER ? '9999-12-31~' : dayKey(end);
    if (!seedOnly) this.db.prepare(`DELETE FROM decision_quality_rollup_by_model WHERE day >= ? AND day < ?`).run(fromDay, until);
    this.db
      .prepare(
        `INSERT ${seedOnly ? 'OR IGNORE ' : ''}INTO decision_quality_rollup_by_model
           (decision_point, model, day, right_n, wrong_n, unknown_n, decided_total, prompt_id, last_write_at)
         SELECT
           q.decision_point,
           COALESCE(NULLIF(TRIM(COALESCE(q.model, '')), ''), '__missing__') AS m,
           strftime('%Y-%m-%d', q.ts/1000, 'unixepoch') AS day,
           SUM(CASE WHEN w.grade='right'   THEN 1 ELSE 0 END),
           SUM(CASE WHEN w.grade='wrong'   THEN 1 ELSE 0 END),
           SUM(CASE WHEN w.grade='unknown' THEN 1 ELSE 0 END),
           COUNT(*),
           CASE WHEN COUNT(DISTINCT COALESCE(q.prompt_id, '')) = 1
                THEN MIN(COALESCE(q.prompt_id, ''))
                ELSE '__mixed__' END,
           @now
         FROM decision_quality q
         LEFT JOIN ${RANGE_WINNING_GRADE_SQL} w ON w.correlation_id = q.correlation_id
         WHERE q.ts >= @start AND q.ts < @end
         GROUP BY q.decision_point, m, day`,
      )
      .run({ now: this.now(), start, end });
  }

  /**
   * ONE-TIME by_model backfill (benchmark-divergence §Durable schema): when
   * the parallel table is EMPTY and raw decisions exist (a DB migrated from a
   * pre-detector meter), seed per-model history from ALL raw rows still on
   * disk — days already pruned from raw are lost, and that is accepted,
   * stated. Idempotent (a non-empty table is a no-op). The boot chain seeds in daily slices.
   */
  backfillByModelRollupIfEmpty(): number {
    if (this.closed || !this.decisionInsertStmt) return 0;
    try {
      const existing = this.db
        .prepare(`SELECT COUNT(*) AS n FROM decision_quality_rollup_by_model`)
        .get() as { n: number } | undefined;
      if (Number(existing?.n) > 0) return 0;
      const raw = this.db.prepare(`SELECT COUNT(*) AS n FROM decision_quality`).get() as { n: number } | undefined;
      if (!Number(raw?.n)) return 0;
      const tx = this.db.transaction(() => this.rebuildByModelRangeInTx('0000-01-01', 0));
      tx();
      const after = this.db
        .prepare(`SELECT COUNT(*) AS n FROM decision_quality_rollup_by_model`)
        .get() as { n: number } | undefined;
      return Number(after?.n) || 0;
    } catch {
      // @silent-fallback-ok: the backfill is a seeding convenience — a failure
      // leaves the reconcile to fill the window incrementally.
      return 0;
    }
  }

  /** When the quality rollup was last reconciled from raw truth (read-honesty surface). */
  lastQualityReconcileMs(): number | null {
    return this.lastQualityReconcileMsValue;
  }

  /** Quality rollup buckets (per decision_point × UTC day), oldest first. Fail-open to []. */
  decisionQualityRollupDaily(opts: { sinceDays?: number; decisionPoint?: string } = {}): DecisionQualityRollupRow[] {
    try {
      const where: string[] = [];
      const params: unknown[] = [];
      if (opts.sinceDays && opts.sinceDays > 0) {
        where.push('day >= ?');
        params.push(dayKey(this.now() - opts.sinceDays * 86_400_000));
      }
      if (opts.decisionPoint) {
        where.push('decision_point = ?');
        params.push(opts.decisionPoint);
      }
      const rows = this.db
        .prepare(
          `SELECT decision_point AS decisionPoint, day,
                  right_count AS rightCount, wrong_count AS wrongCount, unknown_count AS unknownCount,
                  orphan_outcomes AS orphanOutcomes, join_miss AS joinMiss, dropped_by_budget AS droppedByBudget
             FROM decision_quality_rollup
             ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
            ORDER BY day ASC, decision_point ASC`,
        )
        .all(...params) as Array<Record<string, string | number>>;
      return rows.map((r) => ({
        decisionPoint: String(r.decisionPoint),
        day: String(r.day),
        dayStartMs: dayStartMs(String(r.day)),
        right: Number(r.rightCount) || 0,
        wrong: Number(r.wrongCount) || 0,
        unknown: Number(r.unknownCount) || 0,
        orphanOutcomes: Number(r.orphanOutcomes) || 0,
        joinMiss: Number(r.joinMiss) || 0,
        droppedByBudget: Number(r.droppedByBudget) || 0,
      }));
    } catch {
      // @silent-fallback-ok: a read-only reporting query — degrade to [].
      return [];
    }
  }

  /**
   * Keyset walk of `decision_quality` rows for ONE point AFTER the compound
   * cursor `(ts, correlation_id)` — the P9 grade-pass's bounded, same-ms-safe
   * page (§5.5: "keyset pagination ORDER BY (ts, correlation_id) with the
   * compound cursor as the page boundary — same-ms bursts cannot skip rows").
   * Rides idx_decision_quality_point_ts (decision_point, ts, correlation_id).
   * Content-free: only the join key + decision ts. Fail-open to [].
   */
  walkDecisionsForGrading(
    decisionPoint: string,
    cursorTs: number,
    cursorCorrelationId: string,
    limit: number,
  ): Array<{ correlationId: string; ts: number }> {
    if (this.closed) return [];
    const cap = Math.max(1, Math.min(10_000, Math.floor(limit) || 1));
    try {
      const rows = this.db
        .prepare(
          `SELECT correlation_id AS correlationId, ts
             FROM decision_quality
            WHERE decision_point = ?
              AND (ts > ? OR (ts = ? AND correlation_id > ?))
            ORDER BY ts ASC, correlation_id ASC
            LIMIT ?`,
        )
        .all(decisionPoint, cursorTs, cursorTs, cursorCorrelationId, cap) as Array<{ correlationId: string; ts: number }>;
      return rows.map((r) => ({ correlationId: String(r.correlationId), ts: Number(r.ts) || 0 }));
    } catch {
      // @silent-fallback-ok: a failed keyset read yields an empty page — the
      // grade-pass makes no progress this run and retries next tick (never a throw).
      return [];
    }
  }

  /**
   * Per-decision-point read model for GET /decision-quality (§5.5): decision
   * COUNT + distinct attribution labels (model/framework/prompt_id) over the
   * window. Pure indexed reads. Fail-open to [].
   */
  decisionPointStats(opts: { sinceHours?: number } = {}): Array<{
    decisionPoint: string;
    decisions: number;
    models: string[];
    frameworks: string[];
    promptIds: string[];
  }> {
    if (this.closed) return [];
    const sinceMs = this.sinceMsFrom(opts);
    try {
      const counts = this.db
        .prepare(`SELECT decision_point AS dp, COUNT(*) AS n FROM decision_quality WHERE ts >= ? GROUP BY decision_point`)
        .all(sinceMs) as Array<{ dp: string; n: number }>;
      const attr = this.db
        .prepare(
          `SELECT DISTINCT decision_point AS dp, model, framework, prompt_id AS promptId
             FROM decision_quality WHERE ts >= ?`,
        )
        .all(sinceMs) as Array<{ dp: string; model: string | null; framework: string | null; promptId: string | null }>;
      const models = new Map<string, Set<string>>();
      const frameworks = new Map<string, Set<string>>();
      const prompts = new Map<string, Set<string>>();
      const add = (m: Map<string, Set<string>>, k: string, v: string | null): void => {
        if (!v) return;
        const s = m.get(k) ?? new Set<string>();
        s.add(v);
        m.set(k, s);
      };
      for (const r of attr) {
        add(models, r.dp, r.model);
        add(frameworks, r.dp, r.framework);
        add(prompts, r.dp, r.promptId);
      }
      return counts.map((c) => ({
        decisionPoint: String(c.dp),
        decisions: Number(c.n) || 0,
        models: Array.from(models.get(c.dp) ?? []).sort(),
        frameworks: Array.from(frameworks.get(c.dp) ?? []).sort(),
        promptIds: Array.from(prompts.get(c.dp) ?? []).sort(),
      }));
    } catch {
      // @silent-fallback-ok: read-only reporting — degrade to [].
      return [];
    }
  }

  /** Exact winning-grade cohort for measurement. Null is a failed read;
   * real zero denominators remain zero counts for the caller to disclose.
   * Unmatched includes unknown, ungraded and incompatible winning cohorts. */
  decisionMeasurementCohort(input: DecisionMeasurementCohortRequest): DecisionMeasurementCohort | null {
    return this.decisionMeasurementCohorts([input])?.[0] ?? null;
  }

  /** One canonical winning-view read per bounded pass, not one per subject. */
  decisionMeasurementCohorts(inputs: DecisionMeasurementCohortRequest[]): DecisionMeasurementCohort[] | null {
    if (this.closed || inputs.length > 64 || inputs.some(i => !Number.isSafeInteger(i.sinceMs) || !Number.isSafeInteger(i.untilMs) ||
        i.sinceMs <= 0 || i.sinceMs > i.untilMs || (i.machineSegment!==null && (typeof i.machineSegment!=='string'||i.machineSegment.length<1||i.machineSegment.length>32)) || [i.decisionPoint,i.ruleId,i.rung,i.evidenceStrength].some(v => typeof v !== 'string' || v.length < 1 || v.length > 128))) return null;
    if (!inputs.length) return [];
    try {
      const bindings = inputs.flatMap((i, index) => [index,i.decisionPoint,i.ruleId,i.rung,i.evidenceStrength,i.sinceMs,i.untilMs,i.machineSegment??null]);
      const rows = this.db.prepare(`WITH requested(idx,point,rule,rung,strength,since,until,machine) AS (VALUES ${inputs.map(() => '(?,?,?,?,?,?,?,?)').join(',')})
        SELECT r.idx,COUNT(q.correlation_id) AS total,
          COALESCE(SUM(CASE WHEN q.machine_id IS r.machine AND w.rule_id=r.rule AND w.rung=r.rung AND w.evidence_strength=r.strength AND w.grade='right' THEN 1 ELSE 0 END),0) AS right,
          COALESCE(SUM(CASE WHEN q.machine_id IS r.machine AND w.rule_id=r.rule AND w.rung=r.rung AND w.evidence_strength=r.strength AND w.grade='wrong' THEN 1 ELSE 0 END),0) AS wrong
        FROM requested r LEFT JOIN decision_quality q ON q.decision_point=r.point AND q.ts>=r.since AND q.ts<=r.until AND (q.machine_id IS r.machine OR q.machine_id IS NULL)
        LEFT JOIN decision_winning_grade w ON w.correlation_id=q.correlation_id GROUP BY r.idx ORDER BY r.idx`)
        .all(...bindings) as Array<{ idx: number; total: number; right: number; wrong: number }>;
      if (rows.length !== inputs.length || rows.some((row,index) => row.idx !== index || ![row.total,row.right,row.wrong].every(n => Number.isSafeInteger(n) && n >= 0) || row.right + row.wrong > row.total)) return null;
      return rows.map(({total,right,wrong}) => ({total,right,wrong,unknownOrUnmatched:total-right-wrong}));
    } catch { /* @silent-fallback-ok — null exposes unavailable cohort evidence instead of a zero-quality observation */ return null; }
  }

  /**
   * Grade breakdown for GET /decision-quality (§5.5): winning grades joined to
   * their decision point over the window, grouped by (decisionPoint, ruleId,
   * rung, evidenceStrength, grade). The route pivots these into
   * by-strength/by-rule/by-rung views (strength FIRST — proof-like and
   * heuristic grades are never conflated). Consumes the CANONICAL
   * `decision_winning_grade` view (one derivation, both consumers). Window is on
   * the DECISION ts. Fail-open to [].
   */
  decisionGradeBreakdown(opts: { sinceHours?: number } = {}): Array<{
    decisionPoint: string;
    ruleId: string;
    rung: string;
    evidenceStrength: string;
    grade: string;
    n: number;
  }> {
    if (this.closed) return [];
    const sinceMs = this.sinceMsFrom(opts);
    try {
      const rows = this.db
        .prepare(
          `SELECT q.decision_point AS decisionPoint, w.rule_id AS ruleId, w.rung,
                  w.evidence_strength AS evidenceStrength, w.grade, COUNT(*) AS n
             FROM decision_winning_grade w
             CROSS JOIN decision_quality q ON q.correlation_id = w.correlation_id
            WHERE q.ts >= ?
            GROUP BY q.decision_point, w.rule_id, w.rung, w.evidence_strength, w.grade`,
        )
        .all(sinceMs) as Array<Record<string, string | number>>;
      return rows.map((r) => ({
        decisionPoint: String(r.decisionPoint),
        ruleId: String(r.ruleId),
        rung: String(r.rung),
        evidenceStrength: String(r.evidenceStrength),
        grade: String(r.grade),
        n: Number(r.n) || 0,
      }));
    } catch {
      // @silent-fallback-ok: read-only reporting — degrade to [].
      return [];
    }
  }

  /**
   * Per-point count of EXPIRED decisions for GET /decision-quality (§5.5 read
   * honesty): in-window decisions whose age exceeds `expiryCutoffMs` (the
   * evidence-carrier horizon — beyond which no window-close grade can arrive)
   * AND which carry NO winning grade. `expired` is derived at READ, never a
   * stored grade. Fail-open to [].
   */
  countExpiredByPoint(opts: { sinceHours?: number; expiryCutoffMs: number }): Array<{ decisionPoint: string; expired: number }> {
    if (this.closed) return [];
    const sinceMs = this.sinceMsFrom(opts);
    try {
      const rows = this.db
        .prepare(
          `SELECT q.decision_point AS decisionPoint, COUNT(*) AS n
             FROM decision_quality q
            WHERE q.ts >= ? AND q.ts < ?
              AND NOT EXISTS (SELECT 1 FROM decision_outcomes o WHERE o.correlation_id = q.correlation_id)
            GROUP BY q.decision_point`,
        )
        .all(sinceMs, opts.expiryCutoffMs) as Array<{ decisionPoint: string; n: number }>;
      return rows.map((r) => ({ decisionPoint: String(r.decisionPoint), expired: Number(r.n) || 0 }));
    } catch {
      // @silent-fallback-ok: read-only reporting — degrade to [].
      return [];
    }
  }

  /** The grading job's durable per-decision-point cursor. null = no cursor yet (or read failed). */
  getGradingCursor(decisionPoint: string): GradingCursor | null {
    if (this.closed) return null;
    try {
      const row = this.db
        .prepare(
          `SELECT decision_point AS decisionPoint, cursor_ts AS cursorTs,
                  cursor_correlation_id AS cursorCorrelationId,
                  next_recheck_ts AS nextRecheckTs, attempts, updated_at AS updatedAt
             FROM decision_grading_cursor WHERE decision_point = ?`,
        )
        .get(decisionPoint) as GradingCursor | undefined;
      return row ?? null;
    } catch {
      // @silent-fallback-ok: a failed cursor read makes the grading pass start
      // from its last durable boundary next run — never a throw.
      return null;
    }
  }

  /**
   * Keep the scheduled grade-pass effect check and the pass itself on one
   * SQLite writer lane. A second process cannot add a decision between the
   * strict pre-read and the strict post-read. Nested ledger transactions use
   * savepoints. The callback must be synchronous and bounded.
   */
  withExclusiveGradingPass<T>(work: () => T): T {
    if (this.closed) throw new Error('quality ledger closed');
    return this.db.transaction(work).immediate();
  }

  /** Strict, content-free read for proving a grade pass was genuinely idle. */
  strictGradingIdleSnapshot(points: readonly string[]): Array<{
    decisionPoint: string; cursorTs: number; cursorCorrelationId: string;
    nextCorrelationId: string | null; nextTs: number | null; totalRows: number;
  }> {
    if (this.closed) throw new Error('quality ledger closed');
    return points.map(decisionPoint => {
      const cursor = this.db.prepare(`SELECT cursor_ts AS cursorTs,
        cursor_correlation_id AS cursorCorrelationId FROM decision_grading_cursor
        WHERE decision_point=?`).get(decisionPoint) as
        { cursorTs: number; cursorCorrelationId: string } | undefined;
      const cursorTs = cursor?.cursorTs ?? 0;
      const cursorCorrelationId = cursor?.cursorCorrelationId ?? '';
      const next = this.db.prepare(`SELECT correlation_id AS correlationId,ts
        FROM decision_quality WHERE decision_point=?
        AND (ts>? OR (ts=? AND correlation_id>?))
        ORDER BY ts ASC,correlation_id ASC LIMIT 1`)
        .get(decisionPoint, cursorTs, cursorTs, cursorCorrelationId) as
        { correlationId: string; ts: number } | undefined;
      // Count the whole point, including late rows behind the cursor. A
      // cursor-only read can falsely certify idle after a late insert.
      const count = this.db.prepare(`SELECT COUNT(*) AS totalRows FROM decision_quality
        WHERE decision_point=?`).get(decisionPoint) as { totalRows: number };
      if (!Number.isSafeInteger(count.totalRows) || count.totalRows < 0) throw new Error('invalid grading row count');
      return { decisionPoint, cursorTs, cursorCorrelationId,
        nextCorrelationId: next?.correlationId ?? null, nextTs: next?.ts ?? null,
        totalRows: count.totalRows };
    });
  }

  /**
   * Upsert the grading cursor (keyset boundary + P19 recheck backoff).
   * `updated_at` is stamped from the injected clock — it is the staleness key
   * cursor pruning keys on. Never throws.
   */
  setGradingCursor(
    decisionPoint: string,
    c: { cursorTs: number; cursorCorrelationId: string; nextRecheckTs?: number | null; attempts?: number },
  ): void {
    if (this.closed) return;
    const point = clampLabel(decisionPoint);
    if (!point) return;
    try {
      this.db
        .prepare(
          `INSERT INTO decision_grading_cursor
             (decision_point, cursor_ts, cursor_correlation_id, next_recheck_ts, attempts, updated_at)
           VALUES (@decisionPoint, @cursorTs, @cursorCorrelationId, @nextRecheckTs, @attempts, @updatedAt)
           ON CONFLICT(decision_point) DO UPDATE SET
             cursor_ts             = excluded.cursor_ts,
             cursor_correlation_id = excluded.cursor_correlation_id,
             next_recheck_ts       = excluded.next_recheck_ts,
             attempts              = excluded.attempts,
             updated_at            = excluded.updated_at`,
        )
        .run({
          decisionPoint: point,
          cursorTs: c.cursorTs,
          cursorCorrelationId: clampLabel(c.cursorCorrelationId, 128) ?? '',
          nextRecheckTs: c.nextRecheckTs ?? null,
          attempts: Math.max(0, Math.floor(c.attempts ?? 0)),
          updatedAt: this.now(),
        });
    } catch {
      // @silent-fallback-ok: a dropped cursor write re-grades a page idempotently
      // next pass (upserts converge) — never a throw into the grading job.
    }
  }

  /**
   * Retention prune for `decision_quality` (default horizon 90d via
   * provenance.quality.decisionRetentionDays). PRUNE_BATCH-bounded. Fail-open.
   */
  pruneDecisionQuality(retentionDays: number, opts: { maxBatches?: number } = {}): number {
    if (this.closed || retentionDays <= 0) return 0;
    const cutoff = this.now() - retentionDays * 86_400_000;
    return this.batchedPrune(
      `DELETE FROM decision_quality WHERE rowid IN
         (SELECT rowid FROM decision_quality WHERE ts < ? LIMIT ${PRUNE_BATCH})`,
      [cutoff],
      opts.maxBatches ?? 20,
    );
  }

  /**
   * Retention prune for `decision_outcomes`. Governed by the same
   * decisionRetentionDays knob but FLOORED at 30d — grading evidence windows +
   * slack need the outcomes to outlive the raw metrics horizon, so a
   * mis-tuned low knob can never starve the grade join. Fail-open.
   */
  pruneDecisionOutcomes(retentionDays: number, opts: { maxBatches?: number } = {}): number {
    if (this.closed || retentionDays <= 0) return 0;
    const cutoff = this.now() - Math.max(30, retentionDays) * 86_400_000;
    for (const table of ['decision_judged_samples', 'decision_conversations']) {
      this.batchedPrune(
        `DELETE FROM ${table} WHERE rowid IN (SELECT rowid FROM ${table} WHERE ts < ? LIMIT ${PRUNE_BATCH})`,
        [cutoff],
        opts.maxBatches ?? 20,
      );
    }
    return this.batchedPrune(
      `DELETE FROM decision_outcomes WHERE rowid IN
         (SELECT rowid FROM decision_outcomes WHERE ts < ? LIMIT ${PRUNE_BATCH})`,
      [cutoff],
      opts.maxBatches ?? 20,
    );
  }

  /**
   * Retention prune for the quality rollup (provenance.quality.rollupRetentionDays,
   * default 90) — day-keyed like pruneSpendRollup, batch-bounded like the rest. Fail-open.
   */
  pruneQualityRollup(retentionDays: number, opts: { maxBatches?: number } = {}): number {
    if (this.closed || retentionDays <= 0) return 0;
    const cutoffDay = dayKey(this.now() - retentionDays * 86_400_000);
    return this.batchedPrune(
      `DELETE FROM decision_quality_rollup WHERE rowid IN
         (SELECT rowid FROM decision_quality_rollup WHERE day < ? LIMIT ${PRUNE_BATCH})`,
      [cutoffDay],
      opts.maxBatches ?? 20,
    );
  }

  /**
   * Cursor hygiene: a cursor row whose decision_point is REGISTERED is never
   * pruned (pass the census's decision-point ids); an UNKNOWN point's cursor is
   * pruned only once stale past `retentionDays` (updated_at — a live grading
   * job re-stamps it every pass, so only a de-registered/abandoned point ages
   * out; re-grading after a cursor loss converges idempotently). Fail-open.
   */
  pruneGradingCursors(
    retentionDays: number,
    opts: { registeredDecisionPoints?: readonly string[]; maxBatches?: number } = {},
  ): number {
    if (this.closed || retentionDays <= 0) return 0;
    const cutoff = this.now() - retentionDays * 86_400_000;
    const registered = opts.registeredDecisionPoints ?? [];
    const notIn = registered.length ? ` AND decision_point NOT IN (${registered.map(() => '?').join(',')})` : '';
    return this.batchedPrune(
      `DELETE FROM decision_grading_cursor WHERE rowid IN
         (SELECT rowid FROM decision_grading_cursor WHERE updated_at < ?${notIn} LIMIT ${PRUNE_BATCH})`,
      [cutoff, ...registered],
      opts.maxBatches ?? 20,
    );
  }

  /** Shared bounded-DELETE loop (the pruneOlderThan idiom). Fail-open to count-so-far. */
  private batchedPrune(deleteSql: string, params: unknown[], maxBatches: number): number {
    let deleted = 0;
    try {
      const stmt = this.db.prepare(deleteSql);
      for (let i = 0; i < maxBatches; i++) {
        const n = Number(stmt.run(...params).changes ?? 0);
        deleted += n;
        if (n < PRUNE_BATCH) break; // drained
      }
      return deleted;
    } catch {
      // @silent-fallback-ok: retention prune is best-effort housekeeping — a failed
      // batch leaves older rows for the next tick; never a throw.
      return deleted;
    }
  }

  /* ────────────────────────────────────────────────────────────────────────
   * Benchmark-Divergence Detector substrate (benchmark-divergence-detector)
   * ──────────────────────────────────────────────────────────────────────── */

  /**
   * The analyzer's window read (FD12): by_model buckets for day ∈
   * [fromDay, toDay], one grouped indexed query — O(points × models ×
   * window-days), never O(raw). Also serves GET
   * /benchmark-divergence/rollup-aggregates. Fail-open to [].
   */
  byModelAggregates(fromDay: string, toDay: string): Array<{
    decisionPointId: string;
    model: string;
    day: string;
    rightN: number;
    wrongN: number;
    unknownN: number;
    decidedTotal: number;
    promptId: string;
  }> {
    if (this.closed) return [];
    try {
      const rows = this.db
        .prepare(
          `SELECT decision_point AS decisionPointId, model, day,
                  right_n AS rightN, wrong_n AS wrongN, unknown_n AS unknownN,
                  decided_total AS decidedTotal, prompt_id AS promptId
             FROM decision_quality_rollup_by_model
            WHERE day >= ? AND day <= ?
            ORDER BY day ASC, decision_point ASC, model ASC`,
        )
        .all(fromDay, toDay) as Array<Record<string, string | number>>;
      return rows.map((r) => ({
        decisionPointId: String(r.decisionPointId),
        model: String(r.model),
        day: String(r.day),
        rightN: Number(r.rightN) || 0,
        wrongN: Number(r.wrongN) || 0,
        unknownN: Number(r.unknownN) || 0,
        decidedTotal: Number(r.decidedTotal) || 0,
        promptId: r.promptId == null ? '' : String(r.promptId),
      }));
    } catch {
      // @silent-fallback-ok: read-only reporting — degrade to [].
      return [];
    }
  }

  /** Per-(point, day) orphan counts from the meter's rollup for the window
   *  (FD9: the peer envelope carries these through the same clamps). Fail-open. */
  orphanAggregates(fromDay: string, toDay: string): Array<{ decisionPointId: string; day: string; orphanOutcomes: number }> {
    if (this.closed) return [];
    try {
      const rows = this.db
        .prepare(
          `SELECT decision_point AS decisionPointId, day, orphan_outcomes AS orphanOutcomes
             FROM decision_quality_rollup
            WHERE day >= ? AND day <= ? AND orphan_outcomes > 0
            ORDER BY day ASC, decision_point ASC`,
        )
        .all(fromDay, toDay) as Array<Record<string, string | number>>;
      return rows.map((r) => ({
        decisionPointId: String(r.decisionPointId),
        day: String(r.day),
        orphanOutcomes: Number(r.orphanOutcomes) || 0,
      }));
    } catch {
      // @silent-fallback-ok: read-only reporting — degrade to [].
      return [];
    }
  }

  /** Retention prune for the by_model rollup — its OWN knob
   *  (benchmarkDivergence.byModelRetentionDays, default 180 — P19 bounded). */
  pruneQualityRollupByModel(retentionDays: number, opts: { maxBatches?: number } = {}): number {
    if (this.closed || retentionDays <= 0) return 0;
    const cutoffDay = dayKey(this.now() - retentionDays * 86_400_000);
    return this.batchedPrune(
      `DELETE FROM decision_quality_rollup_by_model WHERE rowid IN
         (SELECT rowid FROM decision_quality_rollup_by_model WHERE day < ? LIMIT ${PRUNE_BATCH})`,
      [cutoffDay],
      opts.maxBatches ?? 20,
    );
  }

  /**
   * Upsert one finding into the latest view AND its content-free history row
   * (FD11): history keys + (windowToDay, mirrorCapturedAt) so a same-day
   * re-analysis UPSERTS, never appends; the cap prunes oldest EXCEPT the FIRST
   * history row per key (the first detection is never evicted). Never throws.
   */
  upsertBenchmarkFinding(f: {
    taskId: string;
    decisionPointId: string;
    model: string;
    verdict: string;
    preconditionReason?: string | null;
    partialReason?: string | null;
    realGradeRate: number | null;
    predictedRate: number | null;
    delta: number | null;
    gradedN: number;
    unknownShare: number | null;
    ciHalfWidth: number | null;
    benchN: number | null;
    benchCiHalfWidth: number | null;
    orphanTainted: boolean;
    chronic: boolean;
    chronicStreak: number;
    chronicReason?: string | null;
    coverageJson: string;
    dominantMachineShare: number | null;
    unmapped?: boolean | null;
    benchedPromptHash: string | null;
    mirrorCapturedAt: string | null;
    windowFromDay: string;
    windowToDay: string;
    maxHistoryPerKey: number;
  }): void {
    if (this.closed) return;
    const ts = this.now();
    try {
      const tx = this.db.transaction(() => {
        this.db
          .prepare(
            `INSERT INTO benchmark_divergence_findings
               (task_id, decision_point, model, verdict, precondition_reason, partial_reason,
                real_grade_rate, predicted_rate, delta,
                graded_n, unknown_share, ci_half_width, bench_n, bench_ci_half_width, orphan_tainted, chronic,
                chronic_streak, chronic_reason, coverage_json, dominant_machine_share, unmapped, benched_prompt_hash,
                mirror_captured_at, window_from_day, window_to_day, first_seen_at, last_seen_at)
             VALUES (@taskId, @decisionPointId, @model, @verdict, @preconditionReason, @partialReason,
                @realGradeRate, @predictedRate,
                @delta, @gradedN, @unknownShare, @ciHalfWidth, @benchN, @benchCiHalfWidth, @orphanTainted, @chronic,
                @chronicStreak, @chronicReason, @coverageJson, @dominantMachineShare, @unmapped, @benchedPromptHash,
                @mirrorCapturedAt, @windowFromDay, @windowToDay, @ts, @ts)
             ON CONFLICT(task_id, decision_point, model) DO UPDATE SET
               verdict = excluded.verdict,
               precondition_reason = excluded.precondition_reason,
               partial_reason = excluded.partial_reason,
               real_grade_rate = excluded.real_grade_rate,
               predicted_rate = excluded.predicted_rate,
               delta = excluded.delta,
               graded_n = excluded.graded_n,
               unknown_share = excluded.unknown_share,
               ci_half_width = excluded.ci_half_width,
               bench_n = excluded.bench_n,
               bench_ci_half_width = excluded.bench_ci_half_width,
               orphan_tainted = excluded.orphan_tainted,
               chronic = excluded.chronic,
               chronic_streak = excluded.chronic_streak,
               chronic_reason = excluded.chronic_reason,
               coverage_json = excluded.coverage_json,
               dominant_machine_share = excluded.dominant_machine_share,
               unmapped = excluded.unmapped,
               benched_prompt_hash = excluded.benched_prompt_hash,
               mirror_captured_at = excluded.mirror_captured_at,
               window_from_day = excluded.window_from_day,
               window_to_day = excluded.window_to_day,
               last_seen_at = excluded.last_seen_at`,
          )
          .run({
            taskId: f.taskId,
            decisionPointId: f.decisionPointId,
            model: f.model,
            verdict: f.verdict,
            preconditionReason: f.preconditionReason ?? null,
            partialReason: f.partialReason ?? null,
            realGradeRate: f.realGradeRate,
            predictedRate: f.predictedRate,
            delta: f.delta,
            gradedN: f.gradedN,
            unknownShare: f.unknownShare,
            ciHalfWidth: f.ciHalfWidth,
            benchN: f.benchN,
            benchCiHalfWidth: f.benchCiHalfWidth,
            orphanTainted: f.orphanTainted ? 1 : 0,
            chronic: f.chronic ? 1 : 0,
            chronicStreak: f.chronicStreak,
            chronicReason: f.chronicReason ?? null,
            coverageJson: f.coverageJson,
            dominantMachineShare: f.dominantMachineShare,
            unmapped: f.unmapped == null ? null : f.unmapped ? 1 : 0,
            benchedPromptHash: f.benchedPromptHash,
            mirrorCapturedAt: f.mirrorCapturedAt,
            windowFromDay: f.windowFromDay,
            windowToDay: f.windowToDay,
            ts,
          });
        // FD11 history row (same-day upsert, never append).
        this.db
          .prepare(
            `INSERT INTO benchmark_divergence_findings_history
               (task_id, decision_point, model, window_to_day, mirror_captured_at, verdict, delta, graded_n, chronic_streak, recorded_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(task_id, decision_point, model, window_to_day, mirror_captured_at) DO UPDATE SET
               verdict = excluded.verdict,
               delta = excluded.delta,
               graded_n = excluded.graded_n,
               chronic_streak = excluded.chronic_streak,
               recorded_at = excluded.recorded_at`,
          )
          .run(
            f.taskId, f.decisionPointId, f.model, f.windowToDay, f.mirrorCapturedAt ?? '', f.verdict,
            f.delta, f.gradedN, f.chronicStreak, ts,
          );
        // Cap per key, retaining the FIRST row permanently (FD11): prune the
        // oldest rows above the cap, always excluding the key's earliest row.
        const cap = Math.max(2, Math.floor(f.maxHistoryPerKey) || 50);
        this.db
          .prepare(
            `DELETE FROM benchmark_divergence_findings_history
              WHERE task_id = ? AND decision_point = ? AND model = ?
                AND rowid NOT IN (
                  SELECT rowid FROM benchmark_divergence_findings_history
                   WHERE task_id = ? AND decision_point = ? AND model = ?
                   ORDER BY recorded_at ASC, rowid ASC LIMIT 1)
                AND rowid NOT IN (
                  SELECT rowid FROM benchmark_divergence_findings_history
                   WHERE task_id = ? AND decision_point = ? AND model = ?
                   ORDER BY recorded_at DESC, rowid DESC LIMIT ?)`,
          )
          .run(
            f.taskId, f.decisionPointId, f.model,
            f.taskId, f.decisionPointId, f.model,
            f.taskId, f.decisionPointId, f.model, cap - 1,
          );
      });
      tx();
    } catch {
      // @silent-fallback-ok: a dropped finding upsert is repaired by the next
      // idempotent analysis pass — never a throw into the analyzer.
    }
  }

  /** The findings latest view, ordered (window_to_day DESC, last_seen_at DESC). Fail-open. */
  listBenchmarkFindings(): Array<Record<string, unknown>> {
    if (this.closed) return [];
    try {
      return this.db
        .prepare(
          `SELECT task_id AS taskId, decision_point AS decisionPointId, model, verdict,
                  precondition_reason AS preconditionReason, partial_reason AS partialReason,
                  real_grade_rate AS realGradeRate,
                  predicted_rate AS predictedRate, delta, graded_n AS gradedN, unknown_share AS unknownShare,
                  ci_half_width AS ciHalfWidth, bench_n AS benchN, bench_ci_half_width AS benchCiHalfWidth,
                  orphan_tainted AS orphanTainted, chronic, chronic_streak AS chronicStreak,
                  chronic_reason AS chronicReason, coverage_json AS coverageJson,
                  dominant_machine_share AS dominantMachineShare, unmapped,
                  benched_prompt_hash AS benchedPromptHash, mirror_captured_at AS mirrorCapturedAt,
                  window_from_day AS windowFromDay, window_to_day AS windowToDay,
                  first_seen_at AS firstSeenAt, last_seen_at AS lastSeenAt
             FROM benchmark_divergence_findings
            ORDER BY window_to_day DESC, last_seen_at DESC, task_id ASC, decision_point ASC, model ASC`,
        )
        .all() as Array<Record<string, unknown>>;
    } catch {
      // @silent-fallback-ok: read-only reporting — degrade to [].
      return [];
    }
  }

  /** Per-key history rows (oldest first) — the FD11 bounded trajectory. Fail-open. */
  listBenchmarkFindingHistory(taskId: string, decisionPointId: string, model: string): Array<Record<string, unknown>> {
    if (this.closed) return [];
    try {
      return this.db
        .prepare(
          `SELECT window_to_day AS windowToDay, mirror_captured_at AS mirrorCapturedAt, verdict, delta,
                  graded_n AS gradedN, chronic_streak AS chronicStreak, recorded_at AS recordedAt
             FROM benchmark_divergence_findings_history
            WHERE task_id = ? AND decision_point = ? AND model = ?
            ORDER BY recorded_at ASC, rowid ASC`,
        )
        .all(taskId, decisionPointId, model) as Array<Record<string, unknown>>;
    } catch {
      // @silent-fallback-ok: read-only reporting — degrade to [].
      return [];
    }
  }

  /** All watermark rows (FD7 loss accounting). Fail-open to []. */
  listBenchmarkWatermarks(): Array<{
    machineId: string;
    decisionPointId: string;
    model: string;
    analyzedThroughDay: string;
    unanalyzedLoss: number;
  }> {
    if (this.closed) return [];
    try {
      const rows = this.db
        .prepare(
          `SELECT machine_id AS machineId, decision_point AS decisionPointId, model,
                  analyzed_through_day AS analyzedThroughDay, unanalyzed_loss AS unanalyzedLoss
             FROM benchmark_analysis_watermark`,
        )
        .all() as Array<Record<string, string | number>>;
      return rows.map((r) => ({
        machineId: String(r.machineId),
        decisionPointId: String(r.decisionPointId),
        model: String(r.model),
        analyzedThroughDay: String(r.analyzedThroughDay),
        unanalyzedLoss: Number(r.unanalyzedLoss) || 0,
      }));
    } catch {
      // @silent-fallback-ok: read-only reporting — degrade to [].
      return [];
    }
  }

  /**
   * Advance one watermark (FD7): first-seen keys SEED at the supplied
   * `seedDay` (today − maxDaysPerAnalysis — prevents a months-long false-loss
   * drip after holder churn); an existing key only ever moves FORWARD.
   */
  advanceBenchmarkWatermark(machineId: string, decisionPointId: string, model: string, throughDay: string, seedDay: string): void {
    if (this.closed) return;
    try {
      this.db
        .prepare(
          `INSERT INTO benchmark_analysis_watermark
             (machine_id, decision_point, model, analyzed_through_day, unanalyzed_loss, updated_at)
           VALUES (?, ?, ?, ?, 0, ?)
           ON CONFLICT(machine_id, decision_point, model) DO UPDATE SET
             analyzed_through_day = MAX(analyzed_through_day, excluded.analyzed_through_day),
             updated_at = excluded.updated_at`,
        )
        .run(machineId, decisionPointId, model, throughDay >= seedDay ? throughDay : seedDay, this.now());
    } catch {
      // @silent-fallback-ok: a dropped watermark write re-seeds next pass —
      // the watermark is pure loss-accounting, never a processing checkpoint.
    }
  }

  /**
   * FD7 loss accounting: for every watermark row of `machineId`, days in
   * (analyzedThroughDay, retentionEdgeDay] have aged past retention having
   * never been covered by any pass — accrue them into `unanalyzed_loss` and
   * advance the watermark to the edge (never double-counted). Returns total
   * days accrued this call.
   */
  accrueBenchmarkWatermarkLoss(machineId: string, retentionEdgeDay: string): number {
    if (this.closed) return 0;
    try {
      const rows = this.db
        .prepare(
          `SELECT decision_point AS dp, model, analyzed_through_day AS through
             FROM benchmark_analysis_watermark
            WHERE machine_id = ? AND analyzed_through_day < ?`,
        )
        .all(machineId, retentionEdgeDay) as Array<{ dp: string; model: string; through: string }>;
      let accrued = 0;
      const stmt = this.db.prepare(
        `UPDATE benchmark_analysis_watermark
            SET unanalyzed_loss = unanalyzed_loss + ?, analyzed_through_day = ?, updated_at = ?
          WHERE machine_id = ? AND decision_point = ? AND model = ?`,
      );
      for (const r of rows) {
        const throughMs = dayStartMs(r.through);
        const edgeMs = dayStartMs(retentionEdgeDay);
        if (!Number.isFinite(throughMs) || !Number.isFinite(edgeMs) || edgeMs <= throughMs) continue;
        const lostDays = Math.round((edgeMs - throughMs) / 86_400_000);
        stmt.run(lostDays, retentionEdgeDay, this.now(), machineId, r.dp, r.model);
        accrued += lostDays;
      }
      return accrued;
    } catch {
      // @silent-fallback-ok: loss accounting is observability — a failed pass
      // retries next tick; it never gates retention or analysis.
      return 0;
    }
  }

  /** Watermark hygiene (FD7): prune rows stale past `retentionDays` (mirrors
   *  the meter's cursor pruning — stale machines / retired points age out). */
  pruneBenchmarkWatermarks(retentionDays: number, opts: { maxBatches?: number } = {}): number {
    if (this.closed || retentionDays <= 0) return 0;
    const cutoff = this.now() - retentionDays * 86_400_000;
    return this.batchedPrune(
      `DELETE FROM benchmark_analysis_watermark WHERE rowid IN
         (SELECT rowid FROM benchmark_analysis_watermark WHERE updated_at < ? LIMIT ${PRUNE_BATCH})`,
      [cutoff],
      opts.maxBatches ?? 20,
    );
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.reads?.close();
    if (this.bootTimer) clearTimeout(this.bootTimer);
    this.bootTimer = undefined;
    try { this.db.close(); } catch { /* ignore */ }
  }
}
