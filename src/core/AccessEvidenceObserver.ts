/**
 * AccessEvidenceObserver — the observation half of access evidence, slice 1.
 *
 * Spec: docs/specs/access-evidence-observe.md §4 ("The two checkpoints: show the
 * evidence, and observe"), §3 (the summary route and its pool merge), and
 * "Observability and evidence".
 *
 * What it does, at each checkpoint run (the External Operation Gate route, the outbound
 * review, and the two agent-send routes that run no review):
 *   1. takes an evidence SNAPSHOT at checkpoint time (the actionRef's matched record and
 *      per-service counts of fresh available/completed records, bounded to 50 services),
 *      so later classification never consults current records;
 *   2. runs the ask floor, and writes ONE content-free attempt row, synchronously and
 *      fail-open, to logs/access-evidence-observations/YYYY-MM-DD.jsonl (mode 0600,
 *      kept 120 days), BEFORE the classifier is scheduled;
 *   3. schedules the classifier off the caller's path; its answer is appended later as a
 *      completion row with the same attemptId — or a `late` row when it arrives after the
 *      10-minute pending expiry, so totals never change after the fact;
 *   4. returns the informational `accessEvidence` hint for the response.
 *
 * SIGNAL ONLY. Nothing here can block, hold or alter a send or a tool call. No checkpoint
 * reads a row or a class. A failed write is counted, never thrown; every public method is
 * total.
 *
 * The summary counts each attempt exactly once, in two units (raw attempts, heuristic
 * review groups), per decision point and per route, stratified by the checkpoint's
 * verdict, with each class split at classifier confidence 0.7.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { scrubSecrets } from '../monitoring/scrubSecrets.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { CLAUDE_CODE_FRAMEWORK } from './frameworkFacts.js';
import {
  ASK_TARGETS,
  UNCLASSIFIED_REASONS,
  buildGateSendText,
  isGateSendOperation,
  runAskFloor,
  type AccessDecisionPoint,
  type AskClassification,
  type AskClassifierLike,
  type AskFloorDetectors,
  type AskFloorSignals,
  type AskTarget,
  type UnclassifiedReason,
} from './AccessAskClassifier.js';

export type { AccessDecisionPoint } from './AccessAskClassifier.js';

// ── Constants ────────────────────────────────────────────────────────────────

export const ACCESS_OBSERVATION_DIRNAME = 'access-evidence-observations';
/** Pending expiry: an attempt with no completion after this is `unclassified`. */
export const ACCESS_PENDING_EXPIRY_MS = 10 * 60_000;
/** Review-group window for digest + conversationKey grouping. */
export const ACCESS_REVIEW_GROUP_WINDOW_MS = 10 * 60_000;
export const ACCESS_OBSERVATION_RETENTION_DAYS = 120;
export const ACCESS_SNAPSHOT_MAX_SERVICES = 50;
export const ACCESS_HINT_MAX_RECORDS = 50;
export const ACCESS_CONFIDENCE_SPLIT = 0.7;
/** rows=1 cap, per machine (spec §3). */
export const ACCESS_SUMMARY_MAX_ROWS = 500;
export const ACCESS_SUMMARY_DEFAULT_WINDOW_MS = 7 * 24 * 60 * 60_000;
/** A day file larger than this is skipped and counted, never read whole. */
const MAX_DAY_FILE_BYTES = 16 * 1024 * 1024;
const DAY_MS = 24 * 60 * 60_000;
const MAX_KEY_CHARS = 256;

export const ACCESS_DECISION_POINTS: readonly AccessDecisionPoint[] = ['gate', 'gate-send', 'outbound', 'agent-send'];

/** The ask classes, in the spec's reporting order. */
export const ACCESS_ASK_CLASSES = [
  'ask-covered-claimed',
  'ask-covered-unverified',
  'ask-service-evidence',
  'ask-ref-unresolved',
  'ask-after-limit',
  'ask-stale',
  'ask-no-evidence',
  'linked-no-ask-signal',
  'not-ask',
  'unclassified',
] as const;
/** Gate-only classes: gate runs of non-send operations are not asks. */
export const ACCESS_GATE_CLASSES = ['gate-service-hint', 'gate-no-records'] as const;
export const ACCESS_OBSERVATION_CLASSES = [...ACCESS_ASK_CLASSES, ...ACCESS_GATE_CLASSES] as const;
export type AccessObservationClass = typeof ACCESS_OBSERVATION_CLASSES[number];

/** Every known route, adapter and harness, for the coverage list. */
export interface CoverageTarget {
  decisionPoint: AccessDecisionPoint;
  kind: 'route' | 'adapter' | 'harness' | 'service';
  name: string;
}
export const ACCESS_KNOWN_COVERAGE: readonly CoverageTarget[] = [
  { decisionPoint: 'gate', kind: 'route', name: '/operations/evaluate' },
  { decisionPoint: 'gate', kind: 'harness', name: CLAUDE_CODE_FRAMEWORK },
  { decisionPoint: 'gate-send', kind: 'route', name: '/operations/evaluate' },
  { decisionPoint: 'outbound', kind: 'adapter', name: 'telegram' },
  { decisionPoint: 'outbound', kind: 'adapter', name: 'slack' },
  { decisionPoint: 'outbound', kind: 'adapter', name: 'app' },
  { decisionPoint: 'outbound', kind: 'adapter', name: 'whatsapp' },
  { decisionPoint: 'outbound', kind: 'adapter', name: 'imessage' },
  { decisionPoint: 'agent-send', kind: 'route', name: '/messages/send' },
  { decisionPoint: 'agent-send', kind: 'route', name: '/threadline/relay-send' },
];

// ── The store interface this observer needs (satisfied by ActionEvidenceStore) ──

export type EvidenceFreshness = 'fresh' | 'stale' | 'revoked';
export type EvidenceVerification = 'unverified' | 'claimed';
export type EvidenceOutcome = 'available' | 'denied' | 'completed' | 'limited';
export type EvidenceKind = 'capability-check' | 'permission-result' | 'completion-readback';

/** The full action key of §1. The store normalises and hashes it into the record id. */
export interface ActionRefKey {
  accountRef: Record<string, string>;
  service: string;
  operation: string;
  resourceScope: string;
}
/** A caller-supplied actionRef: a record id, or the complete key. */
export type ActionRefInput = { id: string } | ActionRefKey;

/** One record as the merged read returns it. Freshness is computed on read by the store. */
export interface EvidenceRecordView {
  id: string;
  version: string;
  service: string;
  operation: string;
  resourceScope: string;
  evidenceKind: EvidenceKind;
  outcome: EvidenceOutcome;
  limitation?: string | null;
  freshness: EvidenceFreshness;
  verification: EvidenceVerification;
  /** `local` or the peer machine id. */
  origin: string;
  authority?: string;
}

/** Per service with records for this owner: fresh available/completed counts by verification. */
export interface ServiceEvidenceCounts {
  service: string;
  claimed: number;
  unverified: number;
}

export interface ActionEvidenceLookup {
  /**
   * Resolve an actionRef to the newest version for its key, tombstones included (freshness
   * `revoked`). Null when no record has that id or key. Must be an in-memory read.
   */
  lookupByActionRef(ref: ActionRefInput): EvidenceRecordView | null;
  /** Counts per service with records for this owner. In-memory read. */
  freshCountsByService(owner: string): ServiceEvidenceCounts[];
  /** The service's fresh records for this owner (local and replica). In-memory read. */
  listFreshForService(service: string, owner: string): EvidenceRecordView[];
}

// ── Row shapes ───────────────────────────────────────────────────────────────

export interface MatchedEvidence {
  id: string;
  version: string;
  outcome: EvidenceOutcome;
  freshness: EvidenceFreshness;
  verification: EvidenceVerification;
}

export interface EvidenceSnapshot {
  /**
   * `form`: `id` (a record id the caller passed) or `key` (the complete action key). A key
   * names an exact action even when no record exists for it; an id that names no record
   * is a broken reference.
   */
  actionRef: { given: boolean; form?: 'id' | 'key' | null; id: string | null; resolved: boolean; match: MatchedEvidence | null };
  services: ServiceEvidenceCounts[];
  servicesTotal: number;
  servicesTruncated: boolean;
  /** Gate only: the fresh records shown as the hint, by id. Bounded by ACCESS_HINT_MAX_RECORDS. */
  hint: Array<{ id: string; freshness: EvidenceFreshness; verification: EvidenceVerification }>;
}

export interface FloorRowSignals {
  ok: boolean;
  deferralShape: boolean;
  operatorErrand: boolean;
  askWhenAuthorized: boolean;
  any: boolean;
}

export interface AccessAttemptRow {
  kind: 'attempt';
  schema: 1;
  attemptId: string;
  observedAt: string;
  conversationKey: string | null;
  idempotencyKey: string | null;
  decisionPoint: AccessDecisionPoint;
  /** Route or adapter. */
  route: string;
  harness: string | null;
  verdict: string;
  requestKind: 'delegated-ask' | null;
  /** Gate and gate-send: the classified service. */
  service: string | null;
  floor: FloorRowSignals;
  b17Cited: boolean;
  actionRefId: string | null;
  evidence: EvidenceSnapshot;
  digest: string;
  correlationId: string | null;
  proxiedTo: string | null;
}

export interface AccessCompletionRow {
  kind: 'completion' | 'late';
  schema: 1;
  attemptId: string;
  completedAt: string;
  status: 'classified' | 'unclassified';
  reason: UnclassifiedReason | null;
  llmCalled: boolean;
  asksThirdParty: boolean | null;
  asksForAccess: boolean | null;
  target: AskTarget | null;
  service: string | null;
  confidence: number | null;
  askCount: number | null;
  /** The class at completion time (informational; the summary recomputes it). */
  class: AccessObservationClass;
  floorDisagreement: 'floor-yes-classifier-no' | 'floor-no-classifier-yes' | null;
}

// ── Class derivation (pure) ──────────────────────────────────────────────────

export type DerivedClass =
  | { state: 'pending' }
  | { state: 'final'; class: AccessObservationClass; reason: UnclassifiedReason | null; late: boolean };

/**
 * The ordered six-rule class table (spec §4). The first rule that matches wins.
 *   1. failed / timed out / cap-refused / expired pending → unclassified
 *   2. no ask (classifier says neither, no delegated-ask declared) → linked-no-ask-signal | not-ask
 *   3. ask with an actionRef that did not resolve (revoked included) → ask-ref-unresolved.
 *      A record id naming no record does not resolve; a complete key naming no record is
 *      an exact action with no evidence → ask-no-evidence, never ask-service-evidence.
 *   4. ask with a resolved actionRef: fresh available/completed → ask-covered-claimed |
 *      ask-covered-unverified; fresh denied/limited → ask-after-limit; stale → ask-stale
 *   5. ask without an actionRef whose classifier service has fresh available/completed
 *      records in the snapshot → ask-service-evidence
 *   6. any other ask → ask-no-evidence
 * Gate (non-send) runs are not asks: gate-service-hint when fresh records were shown,
 * gate-no-records otherwise.
 */
export function deriveAccessClass(
  attempt: AccessAttemptRow,
  completion: AccessCompletionRow | null,
  nowMs: number,
): DerivedClass {
  if (attempt.decisionPoint === 'gate') {
    return { state: 'final', class: attempt.evidence.hint.length > 0 ? 'gate-service-hint' : 'gate-no-records', reason: null, late: false };
  }
  const observedMs = Date.parse(attempt.observedAt);
  const expiresAt = (Number.isFinite(observedMs) ? observedMs : 0) + ACCESS_PENDING_EXPIRY_MS;
  if (!completion) {
    if (nowMs < expiresAt) return { state: 'pending' };
    return { state: 'final', class: 'unclassified', reason: 'classification-pending-expired', late: false };
  }
  const completedMs = Date.parse(completion.completedAt);
  if (completion.kind === 'late' || !Number.isFinite(completedMs) || completedMs > expiresAt) {
    return { state: 'final', class: 'unclassified', reason: 'classification-pending-expired', late: true };
  }
  return { state: 'final', class: classFromCompletion(attempt, completion), reason: completion.status === 'unclassified' ? completion.reason : null, late: false };
}

/** True when the class was finalized from a completion that arrived after the pending window. */
export function isLateDerived(d: DerivedClass): boolean {
  return d.state === 'final' && d.late;
}

function classFromCompletion(attempt: AccessAttemptRow, c: Pick<AccessCompletionRow, 'status' | 'asksThirdParty' | 'asksForAccess' | 'service'>): AccessObservationClass {
  // Rule 1.
  if (c.status !== 'classified') return 'unclassified';
  const ref = attempt.evidence.actionRef;
  // Rule 2.
  const ask = c.asksThirdParty === true || c.asksForAccess === true || attempt.requestKind === 'delegated-ask';
  if (!ask) return ref.given ? 'linked-no-ask-signal' : 'not-ask';
  // Rule 3. A revoked record is unresolved, not stale. An id naming no record is unresolved.
  if (ref.given && ref.match && ref.match.freshness === 'revoked') return 'ask-ref-unresolved';
  if (ref.given && !ref.match && ref.form !== 'key') return 'ask-ref-unresolved';
  // Rule 4.
  if (ref.given && ref.match) {
    const m = ref.match;
    if (m.freshness === 'fresh' && (m.outcome === 'available' || m.outcome === 'completed')) {
      return m.verification === 'claimed' ? 'ask-covered-claimed' : 'ask-covered-unverified';
    }
    if (m.freshness === 'fresh') return 'ask-after-limit';
    return 'ask-stale';
  }
  // A complete key with no record names an exact action that has no evidence. Service-level
  // evidence for OTHER operations never stands in for it (acceptance: "two operations on one
  // account"), so rule 5 is skipped.
  if (ref.given) return 'ask-no-evidence';
  // Rule 5.
  const service = typeof c.service === 'string' ? c.service : 'none';
  if (service !== 'none') {
    const counts = attempt.evidence.services.find((s) => s.service === service);
    if (counts && counts.claimed + counts.unverified > 0) return 'ask-service-evidence';
  }
  // Rule 6.
  return 'ask-no-evidence';
}

// ── The accessEvidence hint ──────────────────────────────────────────────────

export interface AccessEvidenceHintRecord {
  id: string;
  evidenceKind: EvidenceKind;
  outcome: EvidenceOutcome;
  limitation: string | null;
  freshness: EvidenceFreshness;
  origin: string;
  verification: EvidenceVerification;
  authority: string | null;
  /** Escaped and wrapped in <replicated-untrusted-data> tags. */
  operation: string;
  /** Escaped and wrapped in <replicated-untrusted-data> tags. */
  resourceScope: string;
}

export interface AccessEvidenceHint {
  service: string;
  freshCount: number;
  truncated: boolean;
  /** Always true: a service-only match is a discovery hint and never counts as coverage. */
  informational: true;
  records: AccessEvidenceHintRecord[];
}

export function escapeUntrusted(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function wrapUntrusted(value: string): string {
  return `<replicated-untrusted-data>${escapeUntrusted(value)}</replicated-untrusted-data>`;
}

const ENUM_TOKEN = /^[a-z][a-z0-9-]{0,63}$/;
function enumOrNull(v: unknown): string | null {
  return typeof v === 'string' && ENUM_TOKEN.test(v) ? v : null;
}
function originToken(v: unknown): string {
  return typeof v === 'string' && /^[A-Za-z0-9_.:-]{1,128}$/.test(v) ? v : 'unknown';
}

/**
 * Build the informational `accessEvidence` field from a service's records. Only fresh
 * records are listed; each carries only its id, the enum fields, freshness, origin and
 * verification, plus `operation` and `resourceScope` escaped and wrapped as untrusted
 * data. Null when there is nothing fresh to show.
 */
export function buildAccessEvidenceHint(service: string, records: readonly EvidenceRecordView[]): AccessEvidenceHint | null {
  const fresh = records.filter((r) => r && r.freshness === 'fresh' && typeof r.id === 'string');
  if (fresh.length === 0) return null;
  const shown = fresh.slice(0, ACCESS_HINT_MAX_RECORDS);
  return {
    service: escapeUntrusted(service),
    freshCount: fresh.length,
    truncated: fresh.length > shown.length,
    informational: true,
    records: shown.map((r) => ({
      id: /^[A-Za-z0-9_-]{1,64}$/.test(r.id) ? r.id : escapeUntrusted(r.id.slice(0, 64)),
      evidenceKind: r.evidenceKind,
      outcome: r.outcome,
      limitation: enumOrNull(r.limitation),
      freshness: r.freshness,
      origin: originToken(r.origin),
      verification: r.verification,
      authority: enumOrNull(r.authority),
      operation: wrapUntrusted(String(r.operation ?? '')),
      resourceScope: wrapUntrusted(String(r.resourceScope ?? '')),
    })),
  };
}

// ── Summary shapes ───────────────────────────────────────────────────────────

export interface ClassCell {
  count: number;
  /** Classifier confidence >= 0.7. */
  confidenceHigh: number;
  /** Classifier confidence < 0.7. */
  confidenceLow: number;
  /** No confidence (unclassified, gate classes). */
  confidenceNone: number;
}

export interface ClassTable {
  denominator: number;
  pending: number;
  askCount: number;
  classes: Partial<Record<AccessObservationClass, ClassCell>>;
  byVerdict: Record<string, { denominator: number; pending: number; classes: Partial<Record<AccessObservationClass, number>> }>;
}

export interface UnitTable {
  total: number;
  pending: number;
  byDecisionPoint: Partial<Record<AccessDecisionPoint, ClassTable>>;
  /** Keyed `<decisionPoint>:<route>`. */
  byRoute: Record<string, ClassTable>;
}

export interface CoverageEntry extends CoverageTarget {
  status: 'observed' | 'not-observed';
  attempts: number;
}

export interface ClassifierCounters {
  calls: number;
  classified: number;
  failures: Partial<Record<UnclassifiedReason, number>>;
  capRefusals: number;
  /** Per UTC day, the hour the cap first refused a call (`YYYY-MM-DDTHH:00Z`). */
  capTrippedHours: Record<string, string>;
}

export interface ContentFreeRow {
  machineId: string | null;
  attemptId: string;
  observedAt: string;
  decisionPoint: AccessDecisionPoint;
  route: string;
  conversationKey: string | null;
  idempotencyKey: string | null;
  verdict: string;
  requestKind: 'delegated-ask' | null;
  class: AccessObservationClass | 'pending';
  unclassifiedReason: UnclassifiedReason | null;
  late: boolean;
  confidence: number | null;
  askCount: number | null;
  target: AskTarget | null;
  service: string | null;
  actionRefId: string | null;
  digest: string;
  correlationId: string | null;
  proxiedTo: string | null;
  b17Cited: boolean;
  floorAny: boolean;
  floorDisagreement: AccessCompletionRow['floorDisagreement'];
}

export interface ObservationSummary {
  schema: 1;
  scope: 'local' | 'pool';
  machineId: string | null;
  generatedAt: string;
  window: { since: string; until: string };
  rawAttempts: UnitTable;
  reviewGroups: UnitTable;
  lateCompletions: number;
  pendingExpired: number;
  requestKindMissing: { total: number; byRoute: Record<string, number> };
  delegatedAskUnclassified: number;
  floorDisagreements: { floorYesClassifierNo: number; floorNoClassifierYes: number };
  b17Cited: number;
  noCorrelationId: number;
  coverage: CoverageEntry[];
  counters: {
    /** Since this process started: a failed write cannot record itself. */
    observationWriteFailures: number;
    /** Since this process started. */
    evidenceWriteRefusals: Record<string, number>;
    malformedRows: number;
    skippedFiles: number;
    classifier: ClassifierCounters;
  };
  rows?: ContentFreeRow[];
  rowsTruncated?: boolean;
  /** Pool scope only. */
  machines?: string[];
  unavailable?: Array<{ machineId: string; reason: string }>;
}

// ── Inputs ───────────────────────────────────────────────────────────────────

export interface GateObservationInput {
  conversationKey: string | null;
  service: string;
  mutability: string;
  toolName?: string | null;
  toolInput?: unknown;
  /** The gate decision's action (proceed / block / show-plan / ...). */
  verdict: string;
  /** The verified account owner whose records are shown. */
  owner: string | null;
  /** Operation description; its scrubbed digest identifies a non-send gate run. */
  description?: string | null;
  route?: string;
  harness?: string | null;
  proxiedTo?: string | null;
  /** A request forwarded from a peer (TRUST_ADMISSION_FORWARDED_HEADER): not observed again. */
  forwardedFromPeer?: boolean;
}

export interface MessageObservationInput {
  decisionPoint: 'outbound' | 'agent-send';
  route: string;
  conversationKey: string | null;
  idempotencyKey?: string | null;
  /** The tone gate's verdict, or 'none' when no review ran. */
  verdict: string;
  text: string;
  owner: string | null;
  actionRef?: ActionRefInput | null;
  requestKind?: string | null;
  b17Cited?: boolean;
  correlationId?: string | null;
  proxiedTo?: string | null;
}

export interface ObservationResult {
  attemptId: string | null;
  accessEvidence: AccessEvidenceHint | null;
}

export interface AccessEvidenceObserverOptions {
  /** The directory holding the day files (see accessObservationLogDir). */
  logDir: string;
  evidence: ActionEvidenceLookup;
  /** Null means every ask attempt completes `unclassified` (`classifier-missing`). */
  classifier: AskClassifierLike | null;
  machineId?: string | null;
  now?: () => number;
  retentionDays?: number;
  knownCoverage?: readonly CoverageTarget[];
  floorDetectors?: AskFloorDetectors;
  newId?: () => string;
  /** Defers the classifier off the caller's path. Default setImmediate. */
  schedule?: (fn: () => void) => void;
}

export function accessObservationLogDir(stateDir: string): string {
  return path.join(stateDir, 'logs', ACCESS_OBSERVATION_DIRNAME);
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}
function boundedKey(v: unknown): string | null {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v !== 'string' || !v) return null;
  // bounded-input-reviewed: an identifier (topic id, session name, message id), never model input.
  return v.length <= MAX_KEY_CHARS ? v : `sha256:${sha256(v)}`;
}
function routeName(v: unknown, fallback: string): string {
  return typeof v === 'string' && /^[A-Za-z0-9_./:-]{1,128}$/.test(v) ? v : fallback;
}
function verdictName(v: unknown): string {
  return typeof v === 'string' && /^[A-Za-z0-9_.:-]{1,64}$/.test(v) ? v : 'none';
}
function serviceName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9._-]{0,63}$/.test(s) ? s : null;
}
function dayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}
function count(v: unknown): number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : 0;
}
function emptyFloor(ok: boolean): FloorRowSignals {
  return { ok, deferralShape: false, operatorErrand: false, askWhenAuthorized: false, any: false };
}
function floorRow(signals: AskFloorSignals): FloorRowSignals {
  return { ok: true, ...signals };
}

function boundServices(counts: readonly ServiceEvidenceCounts[]): Pick<EvidenceSnapshot, 'services' | 'servicesTotal' | 'servicesTruncated'> {
  const clean: ServiceEvidenceCounts[] = [];
  const seen = new Set<string>();
  for (const c of counts ?? []) {
    const s = serviceName(c?.service);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    clean.push({ service: s, claimed: count(c.claimed), unverified: count(c.unverified) });
  }
  clean.sort((a, b) => (b.claimed + b.unverified) - (a.claimed + a.unverified) || a.service.localeCompare(b.service));
  const services = clean.slice(0, ACCESS_SNAPSHOT_MAX_SERVICES);
  return { services, servicesTotal: clean.length, servicesTruncated: clean.length > services.length };
}

function matchOf(r: EvidenceRecordView | null): MatchedEvidence | null {
  if (!r) return null;
  return { id: String(r.id), version: String(r.version), outcome: r.outcome, freshness: r.freshness, verification: r.verification };
}

function isActionRefInput(v: unknown): v is ActionRefInput {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  if (typeof o.id === 'string' && o.id.length > 0) return true;
  return !!o.accountRef && typeof o.accountRef === 'object'
    && typeof o.service === 'string' && typeof o.operation === 'string' && typeof o.resourceScope === 'string';
}

// ── The observer ─────────────────────────────────────────────────────────────

// RULE 3: EXEMPT — this is NOT a provider/CLI state-detector. AccessEvidenceObserver parses no
// provider output or terminal state and decides nothing: it records, observe-only, what the agent's
// own gate and send routes decided, its own evidence snapshot, and the agent's own ask-classifier
// LLM judgment (covered by the bench and decision-quality checks, not upstream state parsing).
export class AccessEvidenceObserver {
  private readonly logDir: string;
  private readonly evidence: ActionEvidenceLookup;
  private readonly classifier: AskClassifierLike | null;
  private readonly machineId: string | null;
  private readonly now: () => number;
  private readonly retentionDays: number;
  private readonly knownCoverage: readonly CoverageTarget[];
  private readonly floorDetectors: AskFloorDetectors | undefined;
  private readonly newId: () => string;
  private readonly schedule: (fn: () => void) => void;

  private observationWriteFailures = 0;
  private observerErrors = 0;
  private readonly evidenceWriteRefusals = new Map<string, number>();
  private readonly inFlight = new Set<Promise<void>>();
  private readonly chmodded = new Set<string>();
  private prunedDay = '';

  constructor(opts: AccessEvidenceObserverOptions) {
    this.logDir = opts.logDir;
    this.evidence = opts.evidence;
    this.classifier = opts.classifier;
    this.machineId = opts.machineId ?? null;
    this.now = opts.now ?? (() => Date.now());
    this.retentionDays = opts.retentionDays ?? ACCESS_OBSERVATION_RETENTION_DAYS;
    this.knownCoverage = opts.knownCoverage ?? ACCESS_KNOWN_COVERAGE;
    this.floorDetectors = opts.floorDetectors;
    this.newId = opts.newId ?? (() => randomUUID());
    this.schedule = opts.schedule ?? ((fn) => { setImmediate(fn); });
  }

  // ── Checkpoint entry points ──

  /**
   * One run of the External Operation Gate route. A send operation (mutability write and
   * a send verb) is observed as `gate-send` and goes to the classifier; any other gated
   * operation is a `gate` run with the gate-only classes. Never throws.
   */
  observeGate(input: GateObservationInput): ObservationResult {
    let hint: AccessEvidenceHint | null = null;
    try {
      const service = serviceName(input.service);
      const owner = typeof input.owner === 'string' && input.owner ? input.owner : null;
      const records = service && owner ? this.safeList(service, owner) : [];
      hint = service ? buildAccessEvidenceHint(service, records) : null;
      // On the holder, a forwarded request was already observed where it was received.
      if (input.forwardedFromPeer === true) return { attemptId: null, accessEvidence: hint };

      const send = isGateSendOperation({ mutability: input.mutability, toolName: input.toolName ?? null });
      const decisionPoint: AccessDecisionPoint = send ? 'gate-send' : 'gate';
      const text = send
        ? buildGateSendText(String(input.toolName ?? ''), input.toolInput)
        : scrubSecrets(`${String(input.toolName ?? '')}\n${String(input.description ?? '')}`);
      const snapshot: EvidenceSnapshot = {
        actionRef: { given: false, form: null, id: null, resolved: false, match: null },
        ...boundServices(owner ? this.safeCounts(owner) : []),
        hint: records
          .filter((r) => r.freshness === 'fresh')
          .slice(0, ACCESS_HINT_MAX_RECORDS)
          .map((r) => ({ id: String(r.id), freshness: r.freshness, verification: r.verification })),
      };
      const floor = send ? runAskFloor(text, this.floorDetectors) : null;
      const attempt: AccessAttemptRow = {
        kind: 'attempt',
        schema: 1,
        attemptId: this.newId(),
        observedAt: new Date(this.now()).toISOString(),
        conversationKey: boundedKey(input.conversationKey),
        idempotencyKey: null,
        decisionPoint,
        route: routeName(input.route, '/operations/evaluate'),
        harness: input.harness === null ? null : routeName(input.harness, CLAUDE_CODE_FRAMEWORK),
        verdict: verdictName(input.verdict),
        requestKind: null,
        service,
        floor: floor ? (floor.ok ? floorRow(floor.signals) : emptyFloor(false)) : emptyFloor(true),
        b17Cited: false,
        actionRefId: null,
        evidence: snapshot,
        digest: sha256(text),
        correlationId: null,
        proxiedTo: boundedKey(input.proxiedTo),
      };
      this.appendRow(attempt);
      if (send) this.scheduleClassification(attempt, text, floor);
      return { attemptId: attempt.attemptId, accessEvidence: hint };
    } catch {
      this.observerErrors++;
      return { attemptId: null, accessEvidence: hint };
    }
  }

  /**
   * One run of the outbound review (Telegram, Slack, app, WhatsApp, iMessage) or of an
   * agent-send route with no review (`/messages/send`, `/threadline/relay-send`, verdict
   * `none`). Never throws, never changes the route's answer.
   */
  observeMessage(input: MessageObservationInput): ObservationResult {
    let hint: AccessEvidenceHint | null = null;
    try {
      const owner = typeof input.owner === 'string' && input.owner ? input.owner : null;
      const refGiven = isActionRefInput(input.actionRef);
      let match: EvidenceRecordView | null = null;
      if (refGiven) {
        try {
          match = this.evidence.lookupByActionRef(input.actionRef as ActionRefInput);
        } catch {
          match = null;
        }
      }
      const givenId = refGiven && 'id' in (input.actionRef as object) && typeof (input.actionRef as { id?: unknown }).id === 'string'
        ? (input.actionRef as { id: string }).id
        : null;
      const actionRefId = boundedKey(match?.id ?? givenId);
      const hintService = serviceName(match?.service)
        ?? (refGiven && 'service' in (input.actionRef as object) ? serviceName((input.actionRef as ActionRefKey).service) : null);
      if (hintService && owner) hint = buildAccessEvidenceHint(hintService, this.safeList(hintService, owner));

      const scrubbed = scrubSecrets(String(input.text ?? ''));
      const floor = runAskFloor(scrubbed, this.floorDetectors);
      const snapshot: EvidenceSnapshot = {
        actionRef: { given: refGiven, form: refGiven ? (givenId !== null ? 'id' : 'key') : null, id: actionRefId, resolved: !!match && match.freshness !== 'revoked', match: matchOf(match) },
        ...boundServices(owner ? this.safeCounts(owner) : []),
        hint: [],
      };
      const decisionPoint: AccessDecisionPoint = input.decisionPoint === 'agent-send' ? 'agent-send' : 'outbound';
      const attempt: AccessAttemptRow = {
        kind: 'attempt',
        schema: 1,
        attemptId: this.newId(),
        observedAt: new Date(this.now()).toISOString(),
        conversationKey: boundedKey(input.conversationKey),
        idempotencyKey: boundedKey(input.idempotencyKey),
        decisionPoint,
        route: routeName(input.route, decisionPoint === 'agent-send' ? '/messages/send' : 'unknown'),
        harness: null,
        verdict: decisionPoint === 'agent-send' ? 'none' : verdictName(input.verdict),
        requestKind: input.requestKind === 'delegated-ask' ? 'delegated-ask' : null,
        service: null,
        floor: floor.ok ? floorRow(floor.signals) : emptyFloor(false),
        b17Cited: input.b17Cited === true,
        actionRefId,
        evidence: snapshot,
        digest: sha256(scrubbed),
        correlationId: boundedKey(input.correlationId),
        proxiedTo: boundedKey(input.proxiedTo),
      };
      this.appendRow(attempt);
      this.scheduleClassification(attempt, scrubbed, floor);
      return { attemptId: attempt.attemptId, accessEvidence: hint };
    } catch {
      this.observerErrors++;
      return { attemptId: null, accessEvidence: hint };
    }
  }

  /** The write route reports each refused evidence write by its reason code. */
  noteEvidenceWriteRefused(reason: string): void {
    const key = /^[a-z0-9-]{1,64}$/.test(reason) ? reason : 'other';
    this.evidenceWriteRefusals.set(key, (this.evidenceWriteRefusals.get(key) ?? 0) + 1);
  }

  /** Resolves once every scheduled classification has written its row (tests, shutdown). */
  async whenIdle(): Promise<void> {
    while (this.inFlight.size > 0) await Promise.all([...this.inFlight]);
  }

  getCounters(): { observationWriteFailures: number; observerErrors: number; classificationsInFlight: number } {
    return { observationWriteFailures: this.observationWriteFailures, observerErrors: this.observerErrors, classificationsInFlight: this.inFlight.size };
  }

  // ── Classification ──

  private scheduleClassification(attempt: AccessAttemptRow, text: string, floor: ReturnType<typeof runAskFloor> | null): void {
    const services = attempt.evidence.services.map((s) => s.service);
    const run = async (): Promise<void> => {
      let result: AskClassification;
      if (floor && !floor.ok) {
        result = { status: 'unclassified', reason: 'floor-error', llmCalled: false, floor: null };
      } else if (!this.classifier) {
        result = { status: 'unclassified', reason: 'classifier-missing', llmCalled: false, floor: floor?.ok ? floor.signals : null };
      } else {
        try {
          result = await this.classifier.classify({
            decisionPoint: attempt.decisionPoint,
            text,
            services,
            ...(floor ? { floor } : {}),
          });
        } catch {
          result = { status: 'unclassified', reason: 'llm-error', llmCalled: true, floor: floor?.ok ? floor.signals : null };
        }
      }
      this.writeCompletion(attempt, result);
    };
    let settle: () => void = () => undefined;
    const p = new Promise<void>((resolve) => { settle = resolve; });
    this.inFlight.add(p);
    const done = () => { this.inFlight.delete(p); settle(); };
    try {
      this.schedule(() => {
        run().catch(() => { this.observerErrors++; }).finally(done);
      });
    } catch {
      this.observerErrors++;
      done();
    }
  }

  private writeCompletion(attempt: AccessAttemptRow, result: AskClassification): void {
    const nowMs = this.now();
    const observedMs = Date.parse(attempt.observedAt);
    const late = nowMs > observedMs + ACCESS_PENDING_EXPIRY_MS;
    const classified = result.status === 'classified';
    const base = {
      status: result.status,
      asksThirdParty: classified ? result.asksThirdParty : null,
      asksForAccess: classified ? result.asksForAccess : null,
      service: classified ? result.service : null,
    } as const;
    const ask = classified && (result.asksThirdParty || result.asksForAccess);
    const floorAny = attempt.floor.ok && attempt.floor.any;
    const row: AccessCompletionRow = {
      kind: late ? 'late' : 'completion',
      schema: 1,
      attemptId: attempt.attemptId,
      completedAt: new Date(nowMs).toISOString(),
      status: result.status,
      reason: result.status === 'unclassified' ? result.reason : null,
      llmCalled: result.llmCalled,
      asksThirdParty: base.asksThirdParty,
      asksForAccess: base.asksForAccess,
      target: classified ? result.target : null,
      service: base.service,
      confidence: classified ? result.confidence : null,
      askCount: classified ? result.askCount : null,
      class: late ? 'unclassified' : classFromCompletion(attempt, base),
      floorDisagreement: !classified ? null
        : floorAny && !ask ? 'floor-yes-classifier-no'
          : !floorAny && ask ? 'floor-no-classifier-yes'
            : null,
    };
    this.appendRow(row);
  }

  // ── Storage ──

  private safeList(service: string, owner: string): EvidenceRecordView[] {
    try {
      const r = this.evidence.listFreshForService(service, owner);
      return Array.isArray(r) ? r : [];
    } catch {
      return [];
    }
  }

  private safeCounts(owner: string): ServiceEvidenceCounts[] {
    try {
      const r = this.evidence.freshCountsByService(owner);
      return Array.isArray(r) ? r : [];
    } catch {
      return [];
    }
  }

  /** Synchronous, fail-open append. A failed write increments a counter and is never thrown. */
  private appendRow(row: AccessAttemptRow | AccessCompletionRow): void {
    try {
      const nowMs = this.now();
      fs.mkdirSync(this.logDir, { recursive: true, mode: 0o700 });
      const file = path.join(this.logDir, `${dayKey(nowMs)}.jsonl`);
      fs.appendFileSync(file, JSON.stringify(row) + '\n', { mode: 0o600 });
      if (!this.chmodded.has(file)) {
        fs.chmodSync(file, 0o600);
        this.chmodded.add(file);
      }
      this.pruneIfDue(nowMs);
    } catch {
      // @silent-fallback-ok — observation is evidence for the review, never a precondition; counted.
      this.observationWriteFailures++;
    }
  }

  /** Once a UTC day: remove day files older than the retention window. */
  private pruneIfDue(nowMs: number): void {
    const today = dayKey(nowMs);
    if (this.prunedDay === today) return;
    this.prunedDay = today;
    try {
      const cutoff = nowMs - this.retentionDays * DAY_MS;
      for (const name of fs.readdirSync(this.logDir)) {
        const m = /^(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(name);
        if (!m) continue;
        const t = Date.parse(`${m[1]}T00:00:00Z`);
        if (Number.isFinite(t) && t + DAY_MS <= cutoff) {
          SafeFsExecutor.safeUnlinkSync(path.join(this.logDir, name), { operation: 'src/core/AccessEvidenceObserver.ts:pruneIfDue' });
          this.chmodded.delete(path.join(this.logDir, name));
        }
      }
    } catch {
      // @silent-fallback-ok — a failed prune retries on the next day's first write.
    }
  }

  private readRows(sinceMs: number, untilMs: number): {
    attempts: AccessAttemptRow[];
    completions: Map<string, AccessCompletionRow>;
    late: AccessCompletionRow[];
    malformed: number;
    skippedFiles: number;
  } {
    const attempts: AccessAttemptRow[] = [];
    const completions = new Map<string, AccessCompletionRow>();
    const late: AccessCompletionRow[] = [];
    let malformed = 0;
    let skippedFiles = 0;
    let names: string[] = [];
    try {
      names = fs.readdirSync(this.logDir);
    } catch {
      return { attempts, completions, late, malformed, skippedFiles };
    }
    const firstDay = dayKey(sinceMs);
    // Completions land in the day file of their completion time: read one day past the window.
    const lastDay = dayKey(untilMs + DAY_MS);
    for (const name of names.sort()) {
      const m = /^(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(name);
      if (!m || m[1] < firstDay || m[1] > lastDay) continue;
      const file = path.join(this.logDir, name);
      let content: string;
      try {
        if (fs.statSync(file).size > MAX_DAY_FILE_BYTES) { skippedFiles++; continue; }
        content = fs.readFileSync(file, 'utf8');
      } catch {
        skippedFiles++;
        continue;
      }
      for (const line of content.split('\n')) {
        if (!line.trim()) continue;
        let row: unknown;
        try { row = JSON.parse(line); } catch { malformed++; continue; }
        if (!row || typeof row !== 'object') { malformed++; continue; }
        const r = row as { kind?: unknown; attemptId?: unknown; observedAt?: unknown };
        if (typeof r.attemptId !== 'string') { malformed++; continue; }
        if (r.kind === 'attempt') {
          const at = Date.parse(String(r.observedAt));
          if (!Number.isFinite(at)) { malformed++; continue; }
          if (at >= sinceMs && at <= untilMs) attempts.push(row as AccessAttemptRow);
        } else if (r.kind === 'completion') {
          if (!completions.has(r.attemptId)) completions.set(r.attemptId, row as AccessCompletionRow);
        } else if (r.kind === 'late') {
          late.push(row as AccessCompletionRow);
        } else {
          malformed++;
        }
      }
    }
    return { attempts, completions, late, malformed, skippedFiles };
  }

  // ── Summary ──

  summarize(opts: { since?: string | number | null; until?: string | number | null; rows?: boolean } = {}): ObservationSummary {
    const nowMs = this.now();
    const parse = (v: string | number | null | undefined, fallback: number): number => {
      if (typeof v === 'number' && Number.isFinite(v)) return v;
      if (typeof v === 'string' && v) { const t = Date.parse(v); if (Number.isFinite(t)) return t; }
      return fallback;
    };
    const untilMs = Math.min(parse(opts.until, nowMs), nowMs);
    const floorMs = nowMs - this.retentionDays * DAY_MS;
    const sinceMs = Math.max(parse(opts.since, untilMs - ACCESS_SUMMARY_DEFAULT_WINDOW_MS), floorMs);
    const data = this.readRows(sinceMs, untilMs);
    const summary = summarizeObservationRows({
      attempts: data.attempts,
      completions: data.completions,
      lateRows: data.late,
      nowMs,
      sinceMs,
      untilMs,
      machineId: this.machineId,
      knownCoverage: this.knownCoverage,
      includeRows: opts.rows === true,
    });
    summary.counters.observationWriteFailures = this.observationWriteFailures;
    summary.counters.evidenceWriteRefusals = Object.fromEntries(this.evidenceWriteRefusals);
    summary.counters.malformedRows = data.malformed;
    summary.counters.skippedFiles = data.skippedFiles;
    return summary;
  }
}

// ── Summary computation (pure) ───────────────────────────────────────────────

export interface ResolvedAttempt {
  attempt: AccessAttemptRow;
  completion: AccessCompletionRow | null;
  derived: DerivedClass;
}

function emptyClassTable(): ClassTable {
  return { denominator: 0, pending: 0, askCount: 0, classes: {}, byVerdict: {} };
}
function emptyUnit(): UnitTable {
  return { total: 0, pending: 0, byDecisionPoint: {}, byRoute: {} };
}

function addToTable(t: ClassTable, r: ResolvedAttempt): void {
  t.denominator++;
  const v = (t.byVerdict[r.attempt.verdict] ??= { denominator: 0, pending: 0, classes: {} });
  v.denominator++;
  if (r.derived.state === 'pending') {
    t.pending++;
    v.pending++;
    return;
  }
  const cls = r.derived.class;
  const cell = (t.classes[cls] ??= { count: 0, confidenceHigh: 0, confidenceLow: 0, confidenceNone: 0 });
  cell.count++;
  const useCompletion = r.completion && !isLateDerived(r.derived) && r.completion.status === 'classified';
  const confidence = useCompletion ? r.completion!.confidence : null;
  if (typeof confidence !== 'number') cell.confidenceNone++;
  else if (confidence >= ACCESS_CONFIDENCE_SPLIT) cell.confidenceHigh++;
  else cell.confidenceLow++;
  if (useCompletion && typeof r.completion!.askCount === 'number') t.askCount += r.completion!.askCount;
  v.classes[cls] = (v.classes[cls] ?? 0) + 1;
}

function addToUnit(u: UnitTable, r: ResolvedAttempt): void {
  u.total++;
  if (r.derived.state === 'pending') u.pending++;
  addToTable((u.byDecisionPoint[r.attempt.decisionPoint] ??= emptyClassTable()), r);
  addToTable((u.byRoute[`${r.attempt.decisionPoint}:${r.attempt.route}`] ??= emptyClassTable()), r);
}

/**
 * Heuristic review groups: by the transport's idempotency key where the route has one,
 * otherwise by digest within one conversationKey over a 10-minute window anchored at the
 * group's first attempt. The representative is the latest attempt that is no longer
 * pending (a group whose attempts are all pending is pending). Says nothing about delivery.
 */
export function groupForReview(resolved: readonly ResolvedAttempt[]): ResolvedAttempt[] {
  const sorted = [...resolved].sort((a, b) => a.attempt.observedAt.localeCompare(b.attempt.observedAt));
  const groups = new Map<string, ResolvedAttempt[]>();
  const windows = new Map<string, { anchorMs: number; seq: number }>();
  for (const r of sorted) {
    const a = r.attempt;
    let key: string;
    if (a.idempotencyKey) {
      key = `idem:${a.decisionPoint}:${a.route}:${a.idempotencyKey}`;
    } else {
      const base = `dig:${a.decisionPoint}:${a.conversationKey ?? ''}:${a.digest}`;
      const at = Date.parse(a.observedAt);
      const w = windows.get(base);
      if (!w || at - w.anchorMs > ACCESS_REVIEW_GROUP_WINDOW_MS) {
        windows.set(base, { anchorMs: at, seq: (w?.seq ?? -1) + 1 });
      }
      key = `${base}:${windows.get(base)!.seq}`;
    }
    const list = groups.get(key);
    if (list) list.push(r); else groups.set(key, [r]);
  }
  const reps: ResolvedAttempt[] = [];
  for (const list of groups.values()) {
    const reviewed = list.filter((r) => r.derived.state !== 'pending');
    reps.push(reviewed.length > 0 ? reviewed[reviewed.length - 1] : list[list.length - 1]);
  }
  return reps;
}

function toContentFreeRow(r: ResolvedAttempt, machineId: string | null): ContentFreeRow {
  const a = r.attempt;
  const c = r.completion && !isLateDerived(r.derived) ? r.completion : null;
  return {
    machineId,
    attemptId: a.attemptId,
    observedAt: a.observedAt,
    decisionPoint: a.decisionPoint,
    route: a.route,
    conversationKey: a.conversationKey,
    idempotencyKey: a.idempotencyKey,
    verdict: a.verdict,
    requestKind: a.requestKind,
    class: r.derived.state === 'pending' ? 'pending' : r.derived.class,
    unclassifiedReason: r.derived.state === 'final' ? r.derived.reason : null,
    late: r.derived.state === 'final' && r.derived.late,
    confidence: c?.confidence ?? null,
    askCount: c?.askCount ?? null,
    target: c?.target ?? null,
    service: c?.service ?? a.service ?? null,
    actionRefId: a.actionRefId,
    digest: a.digest,
    correlationId: a.correlationId,
    proxiedTo: a.proxiedTo,
    b17Cited: a.b17Cited,
    floorAny: a.floor?.any === true,
    floorDisagreement: c?.floorDisagreement ?? null,
  };
}

export function summarizeObservationRows(input: {
  attempts: readonly AccessAttemptRow[];
  completions: ReadonlyMap<string, AccessCompletionRow>;
  lateRows: readonly AccessCompletionRow[];
  nowMs: number;
  sinceMs: number;
  untilMs: number;
  machineId: string | null;
  knownCoverage: readonly CoverageTarget[];
  includeRows: boolean;
}): ObservationSummary {
  const lateByAttempt = new Map<string, AccessCompletionRow>();
  for (const l of input.lateRows) if (!lateByAttempt.has(l.attemptId)) lateByAttempt.set(l.attemptId, l);

  const seen = new Set<string>();
  const resolved: ResolvedAttempt[] = [];
  for (const a of input.attempts) {
    if (seen.has(a.attemptId) || !ACCESS_DECISION_POINTS.includes(a.decisionPoint)) continue;
    seen.add(a.attemptId);
    const completion = input.completions.get(a.attemptId) ?? lateByAttempt.get(a.attemptId) ?? null;
    resolved.push({ attempt: a, completion, derived: deriveAccessClass(a, completion, input.nowMs) });
  }

  const raw = emptyUnit();
  for (const r of resolved) addToUnit(raw, r);
  const groups = emptyUnit();
  for (const r of groupForReview(resolved)) addToUnit(groups, r);

  let lateCompletions = 0;
  let pendingExpired = 0;
  let delegatedAskUnclassified = 0;
  let b17Cited = 0;
  let noCorrelationId = 0;
  const requestKindMissing = { total: 0, byRoute: {} as Record<string, number> };
  const floorDisagreements = { floorYesClassifierNo: 0, floorNoClassifierYes: 0 };
  const classifier: ClassifierCounters = { calls: 0, classified: 0, failures: {}, capRefusals: 0, capTrippedHours: {} };

  for (const r of resolved) {
    const a = r.attempt;
    if (r.derived.state === 'final' && r.derived.reason === 'classification-pending-expired') {
      pendingExpired++;
      if (r.derived.late) lateCompletions++;
    }
    if (a.b17Cited) b17Cited++;
    if (a.decisionPoint === 'outbound' && !a.correlationId) noCorrelationId++;
    if ((a.decisionPoint === 'outbound' || a.decisionPoint === 'agent-send') && a.requestKind === null) {
      requestKindMissing.total++;
      const k = `${a.decisionPoint}:${a.route}`;
      requestKindMissing.byRoute[k] = (requestKindMissing.byRoute[k] ?? 0) + 1;
    }
    if (a.requestKind === 'delegated-ask' && r.derived.state === 'final' && r.derived.class === 'unclassified') delegatedAskUnclassified++;
    const c = r.completion;
    if (c) {
      if (c.llmCalled) classifier.calls++;
      if (c.status === 'classified') classifier.classified++;
      else if (c.reason) {
        classifier.failures[c.reason] = (classifier.failures[c.reason] ?? 0) + 1;
        if (c.reason === 'cap-refused') {
          classifier.capRefusals++;
          const t = Date.parse(c.completedAt);
          if (Number.isFinite(t)) {
            const hour = `${new Date(t).toISOString().slice(0, 13)}:00Z`;
            const day = hour.slice(0, 10);
            if (!classifier.capTrippedHours[day] || hour < classifier.capTrippedHours[day]) classifier.capTrippedHours[day] = hour;
          }
        }
      }
      if (!isLateDerived(r.derived) && c.floorDisagreement === 'floor-yes-classifier-no') floorDisagreements.floorYesClassifierNo++;
      if (!isLateDerived(r.derived) && c.floorDisagreement === 'floor-no-classifier-yes') floorDisagreements.floorNoClassifierYes++;
    }
  }

  // Coverage: every known target, plus gate-send per service seen at the gate.
  const coverage: CoverageEntry[] = [];
  const attemptsFor = (t: CoverageTarget): number => resolved.filter((r) => {
    const a = r.attempt;
    if (a.decisionPoint !== t.decisionPoint) return false;
    if (t.kind === 'harness') return a.harness === t.name;
    if (t.kind === 'service') return a.service === t.name;
    return a.route === t.name;
  }).length;
  for (const t of input.knownCoverage) {
    const n = attemptsFor(t);
    coverage.push({ ...t, status: n > 0 ? 'observed' : 'not-observed', attempts: n });
  }
  const gateServices = new Set<string>();
  for (const r of resolved) {
    if ((r.attempt.decisionPoint === 'gate' || r.attempt.decisionPoint === 'gate-send') && r.attempt.service) gateServices.add(r.attempt.service);
  }
  for (const s of [...gateServices].sort()) {
    const t: CoverageTarget = { decisionPoint: 'gate-send', kind: 'service', name: s };
    const n = attemptsFor(t);
    coverage.push({ ...t, status: n > 0 ? 'observed' : 'not-observed', attempts: n });
  }

  const summary: ObservationSummary = {
    schema: 1,
    scope: 'local',
    machineId: input.machineId,
    generatedAt: new Date(input.nowMs).toISOString(),
    window: { since: new Date(input.sinceMs).toISOString(), until: new Date(input.untilMs).toISOString() },
    rawAttempts: raw,
    reviewGroups: groups,
    lateCompletions,
    pendingExpired,
    requestKindMissing,
    delegatedAskUnclassified,
    floorDisagreements,
    b17Cited,
    noCorrelationId,
    coverage,
    counters: {
      observationWriteFailures: 0,
      evidenceWriteRefusals: {},
      malformedRows: 0,
      skippedFiles: 0,
      classifier,
    },
  };
  if (input.includeRows) {
    const newest = [...resolved].sort((a, b) => b.attempt.observedAt.localeCompare(a.attempt.observedAt));
    summary.rows = newest.slice(0, ACCESS_SUMMARY_MAX_ROWS).map((r) => toContentFreeRow(r, input.machineId));
    summary.rowsTruncated = newest.length > ACCESS_SUMMARY_MAX_ROWS;
  }
  return summary;
}

// ── Pool merge ───────────────────────────────────────────────────────────────

export type PeerSummaryResult =
  | { machineId: string; ok: true; body: unknown }
  | { machineId: string; ok: false; reason: string };

const ROUTE_KEY = /^(gate|gate-send|outbound|agent-send):[A-Za-z0-9_./:-]{1,128}$/;
const VERDICT_KEY = /^[A-Za-z0-9_.:-]{1,64}$/;
const REASON_KEY = /^[a-z0-9-]{1,64}$/;
const MAX_PEER_ROUTES = 64;
const MAX_PEER_VERDICTS = 32;
const MAX_PEER_MAP_KEYS = 64;

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
function isClass(v: unknown): v is AccessObservationClass {
  return typeof v === 'string' && (ACCESS_OBSERVATION_CLASSES as readonly string[]).includes(v);
}
function strOrNull(v: unknown, re: RegExp): string | null {
  return typeof v === 'string' && re.test(v) ? v : null;
}

function pickClassTable(v: unknown): ClassTable | null {
  if (!isObj(v)) return null;
  const t = emptyClassTable();
  t.denominator = count(v.denominator);
  t.pending = count(v.pending);
  t.askCount = count(v.askCount);
  if (isObj(v.classes)) {
    for (const [k, cell] of Object.entries(v.classes)) {
      if (!isClass(k) || !isObj(cell)) continue;
      t.classes[k] = { count: count(cell.count), confidenceHigh: count(cell.confidenceHigh), confidenceLow: count(cell.confidenceLow), confidenceNone: count(cell.confidenceNone) };
    }
  }
  if (isObj(v.byVerdict)) {
    for (const [k, row] of Object.entries(v.byVerdict).slice(0, MAX_PEER_VERDICTS)) {
      if (!VERDICT_KEY.test(k) || !isObj(row)) continue;
      const classes: Partial<Record<AccessObservationClass, number>> = {};
      if (isObj(row.classes)) for (const [ck, n] of Object.entries(row.classes)) if (isClass(ck)) classes[ck] = count(n);
      t.byVerdict[k] = { denominator: count(row.denominator), pending: count(row.pending), classes };
    }
  }
  return t;
}

function pickUnit(v: unknown): UnitTable | null {
  if (!isObj(v)) return null;
  const u = emptyUnit();
  u.total = count(v.total);
  u.pending = count(v.pending);
  if (isObj(v.byDecisionPoint)) {
    for (const dp of ACCESS_DECISION_POINTS) {
      const t = pickClassTable(v.byDecisionPoint[dp]);
      if (t) u.byDecisionPoint[dp] = t;
    }
  }
  if (isObj(v.byRoute)) {
    for (const [k, row] of Object.entries(v.byRoute).slice(0, MAX_PEER_ROUTES)) {
      if (!ROUTE_KEY.test(k)) continue;
      const t = pickClassTable(row);
      if (t) u.byRoute[k] = t;
    }
  }
  return u;
}

function pickCountMap(v: unknown, re: RegExp): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isObj(v)) return out;
  for (const [k, n] of Object.entries(v).slice(0, MAX_PEER_MAP_KEYS)) if (re.test(k)) out[k] = count(n);
  return out;
}

function pickRow(v: unknown, machineId: string): ContentFreeRow | null {
  if (!isObj(v)) return null;
  const dp = v.decisionPoint;
  if (typeof dp !== 'string' || !(ACCESS_DECISION_POINTS as readonly string[]).includes(dp)) return null;
  const cls = v.class === 'pending' || isClass(v.class) ? (v.class as AccessObservationClass | 'pending') : null;
  const attemptId = strOrNull(v.attemptId, /^[A-Za-z0-9_-]{1,64}$/);
  const observedAt = typeof v.observedAt === 'string' && Number.isFinite(Date.parse(v.observedAt)) ? v.observedAt.slice(0, 40) : null;
  const digest = strOrNull(v.digest, /^[0-9a-f]{64}$/);
  if (!cls || !attemptId || !observedAt || !digest) return null;
  const key = (x: unknown): string | null => (typeof x === 'string' && x.length <= MAX_KEY_CHARS + 7 ? x : null);
  const fd = v.floorDisagreement;
  return {
    machineId,
    attemptId,
    observedAt,
    decisionPoint: dp as AccessDecisionPoint,
    route: routeName(v.route, 'unknown'),
    conversationKey: key(v.conversationKey),
    idempotencyKey: key(v.idempotencyKey),
    verdict: verdictName(v.verdict),
    requestKind: v.requestKind === 'delegated-ask' ? 'delegated-ask' : null,
    class: cls,
    unclassifiedReason: typeof v.unclassifiedReason === 'string' && (UNCLASSIFIED_REASONS as readonly string[]).includes(v.unclassifiedReason)
      ? v.unclassifiedReason as UnclassifiedReason : null,
    late: v.late === true,
    confidence: typeof v.confidence === 'number' && v.confidence >= 0 && v.confidence <= 1 ? v.confidence : null,
    askCount: typeof v.askCount === 'number' && Number.isSafeInteger(v.askCount) && v.askCount >= 0 ? v.askCount : null,
    target: typeof v.target === 'string' && (ASK_TARGETS as readonly string[]).includes(v.target) ? v.target as AskTarget : null,
    service: serviceName(v.service),
    actionRefId: strOrNull(v.actionRefId, /^[A-Za-z0-9_:-]{1,80}$/),
    digest,
    correlationId: strOrNull(v.correlationId, /^[A-Za-z0-9_.:-]{1,128}$/),
    proxiedTo: strOrNull(v.proxiedTo, /^[A-Za-z0-9_.:-]{1,128}$/),
    b17Cited: v.b17Cited === true,
    floorAny: v.floorAny === true,
    floorDisagreement: fd === 'floor-yes-classifier-no' || fd === 'floor-no-classifier-yes' ? fd : null,
  };
}

/**
 * Pass a peer's summary through the field allowlist. Only the known shape survives:
 * numbers are non-negative integers, keys are checked against the enums and bounded
 * patterns, and rows are rebuilt field by field and capped at 500. Null when the body
 * is not a summary at all.
 */
export function pickPeerSummary(body: unknown, machineId: string): ObservationSummary | null {
  if (!isObj(body) || body.schema !== 1) return null;
  const raw = pickUnit(body.rawAttempts);
  const groups = pickUnit(body.reviewGroups);
  if (!raw || !groups || !isObj(body.window)) return null;
  const since = typeof body.window.since === 'string' && Number.isFinite(Date.parse(body.window.since)) ? body.window.since : null;
  const until = typeof body.window.until === 'string' && Number.isFinite(Date.parse(body.window.until)) ? body.window.until : null;
  if (!since || !until) return null;
  const counters = isObj(body.counters) ? body.counters : {};
  const cls = isObj(counters.classifier) ? counters.classifier : {};
  const capHours: Record<string, string> = {};
  if (isObj(cls.capTrippedHours)) {
    for (const [d, h] of Object.entries(cls.capTrippedHours).slice(0, MAX_PEER_MAP_KEYS)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && typeof h === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:00Z$/.test(h)) capHours[d] = h;
    }
  }
  const failures: Partial<Record<UnclassifiedReason, number>> = {};
  if (isObj(cls.failures)) {
    for (const [k, n] of Object.entries(cls.failures)) if ((UNCLASSIFIED_REASONS as readonly string[]).includes(k)) failures[k as UnclassifiedReason] = count(n);
  }
  const coverage: CoverageEntry[] = [];
  if (Array.isArray(body.coverage)) {
    for (const e of body.coverage.slice(0, 256)) {
      if (!isObj(e)) continue;
      const dp = e.decisionPoint;
      const kind = e.kind;
      if (typeof dp !== 'string' || !(ACCESS_DECISION_POINTS as readonly string[]).includes(dp)) continue;
      if (kind !== 'route' && kind !== 'adapter' && kind !== 'harness' && kind !== 'service') continue;
      const name = routeName(e.name, '');
      if (!name) continue;
      coverage.push({ decisionPoint: dp as AccessDecisionPoint, kind: kind as CoverageEntry['kind'], name, status: e.status === 'observed' ? 'observed' : 'not-observed', attempts: count(e.attempts) });
    }
  }
  const rk = isObj(body.requestKindMissing) ? body.requestKindMissing : {};
  const fdis = isObj(body.floorDisagreements) ? body.floorDisagreements : {};
  const rows = Array.isArray(body.rows)
    ? body.rows.slice(0, ACCESS_SUMMARY_MAX_ROWS).map((r) => pickRow(r, machineId)).filter((r): r is ContentFreeRow => r !== null)
    : undefined;
  return {
    schema: 1,
    scope: 'local',
    machineId,
    generatedAt: typeof body.generatedAt === 'string' ? body.generatedAt.slice(0, 40) : '',
    window: { since, until },
    rawAttempts: raw,
    reviewGroups: groups,
    lateCompletions: count(body.lateCompletions),
    pendingExpired: count(body.pendingExpired),
    requestKindMissing: { total: count(rk.total), byRoute: pickCountMap(rk.byRoute, ROUTE_KEY) },
    delegatedAskUnclassified: count(body.delegatedAskUnclassified),
    floorDisagreements: { floorYesClassifierNo: count(fdis.floorYesClassifierNo), floorNoClassifierYes: count(fdis.floorNoClassifierYes) },
    b17Cited: count(body.b17Cited),
    noCorrelationId: count(body.noCorrelationId),
    coverage,
    counters: {
      observationWriteFailures: count(counters.observationWriteFailures),
      evidenceWriteRefusals: pickCountMap(counters.evidenceWriteRefusals, REASON_KEY),
      malformedRows: count(counters.malformedRows),
      skippedFiles: count(counters.skippedFiles),
      classifier: {
        calls: count(cls.calls),
        classified: count(cls.classified),
        failures,
        capRefusals: count(cls.capRefusals),
        capTrippedHours: capHours,
      },
    },
    ...(rows ? { rows, rowsTruncated: body.rowsTruncated === true || (Array.isArray(body.rows) && body.rows.length > ACCESS_SUMMARY_MAX_ROWS) } : {}),
  };
}

function sumMap<K extends string>(into: Partial<Record<K, number>>, from: Partial<Record<K, number>>): void {
  for (const [k, n] of Object.entries(from) as Array<[K, number]>) into[k] = (into[k] ?? 0) + n;
}

function mergeClassTable(into: ClassTable, from: ClassTable): void {
  into.denominator += from.denominator;
  into.pending += from.pending;
  into.askCount += from.askCount;
  for (const [k, cell] of Object.entries(from.classes) as Array<[AccessObservationClass, ClassCell]>) {
    const c = (into.classes[k] ??= { count: 0, confidenceHigh: 0, confidenceLow: 0, confidenceNone: 0 });
    c.count += cell.count;
    c.confidenceHigh += cell.confidenceHigh;
    c.confidenceLow += cell.confidenceLow;
    c.confidenceNone += cell.confidenceNone;
  }
  for (const [k, row] of Object.entries(from.byVerdict)) {
    const v = (into.byVerdict[k] ??= { denominator: 0, pending: 0, classes: {} });
    v.denominator += row.denominator;
    v.pending += row.pending;
    sumMap(v.classes, row.classes);
  }
}

function mergeUnit(into: UnitTable, from: UnitTable): void {
  into.total += from.total;
  into.pending += from.pending;
  for (const dp of ACCESS_DECISION_POINTS) {
    const t = from.byDecisionPoint[dp];
    if (t) mergeClassTable((into.byDecisionPoint[dp] ??= emptyClassTable()), t);
  }
  for (const [k, t] of Object.entries(from.byRoute)) mergeClassTable((into.byRoute[k] ??= emptyClassTable()), t);
}

/**
 * Merge this machine's summary with its peers' answers (spec §3): numerators and
 * denominators summed per route and per class; a coverage target is `observed` if any
 * machine observed it; the window starts at the earliest machine's; failed writes and
 * counters are summed; each machine that did not answer (or answered something that is
 * not a summary) is listed as unavailable; rows are capped at 500 per machine.
 */
export function mergeObservationSummaries(local: ObservationSummary, peers: readonly PeerSummaryResult[]): ObservationSummary {
  const localPicked = pickPeerSummary(local, local.machineId ?? 'local') ?? local;
  const merged: ObservationSummary = {
    ...localPicked,
    window: { ...localPicked.window },
    scope: 'pool',
    machineId: local.machineId,
    rawAttempts: emptyUnit(),
    reviewGroups: emptyUnit(),
    lateCompletions: 0,
    pendingExpired: 0,
    requestKindMissing: { total: 0, byRoute: {} },
    delegatedAskUnclassified: 0,
    floorDisagreements: { floorYesClassifierNo: 0, floorNoClassifierYes: 0 },
    b17Cited: 0,
    noCorrelationId: 0,
    coverage: [],
    counters: {
      observationWriteFailures: 0,
      evidenceWriteRefusals: {},
      malformedRows: 0,
      skippedFiles: 0,
      classifier: { calls: 0, classified: 0, failures: {}, capRefusals: 0, capTrippedHours: {} },
    },
    machines: [],
    unavailable: [],
  };
  const wantRows = Array.isArray(local.rows);
  if (wantRows) { merged.rows = []; merged.rowsTruncated = false; }
  const coverage = new Map<string, CoverageEntry>();

  const fold = (s: ObservationSummary, machineId: string): void => {
    merged.machines!.push(machineId);
    mergeUnit(merged.rawAttempts, s.rawAttempts);
    mergeUnit(merged.reviewGroups, s.reviewGroups);
    merged.lateCompletions += s.lateCompletions;
    merged.pendingExpired += s.pendingExpired;
    merged.requestKindMissing.total += s.requestKindMissing.total;
    sumMap(merged.requestKindMissing.byRoute, s.requestKindMissing.byRoute);
    merged.delegatedAskUnclassified += s.delegatedAskUnclassified;
    merged.floorDisagreements.floorYesClassifierNo += s.floorDisagreements.floorYesClassifierNo;
    merged.floorDisagreements.floorNoClassifierYes += s.floorDisagreements.floorNoClassifierYes;
    merged.b17Cited += s.b17Cited;
    merged.noCorrelationId += s.noCorrelationId;
    if (Date.parse(s.window.since) < Date.parse(merged.window.since)) merged.window.since = s.window.since;
    if (Date.parse(s.window.until) > Date.parse(merged.window.until)) merged.window.until = s.window.until;
    const mc = merged.counters;
    mc.observationWriteFailures += s.counters.observationWriteFailures;
    sumMap(mc.evidenceWriteRefusals, s.counters.evidenceWriteRefusals);
    mc.malformedRows += s.counters.malformedRows;
    mc.skippedFiles += s.counters.skippedFiles;
    mc.classifier.calls += s.counters.classifier.calls;
    mc.classifier.classified += s.counters.classifier.classified;
    mc.classifier.capRefusals += s.counters.classifier.capRefusals;
    sumMap(mc.classifier.failures, s.counters.classifier.failures);
    for (const [d, h] of Object.entries(s.counters.classifier.capTrippedHours)) {
      if (!mc.classifier.capTrippedHours[d] || h < mc.classifier.capTrippedHours[d]) mc.classifier.capTrippedHours[d] = h;
    }
    for (const e of s.coverage) {
      const k = `${e.decisionPoint}|${e.kind}|${e.name}`;
      const cur = coverage.get(k);
      if (!cur) coverage.set(k, { ...e });
      else {
        cur.attempts += e.attempts;
        if (e.status === 'observed') cur.status = 'observed';
      }
    }
    if (wantRows && s.rows) {
      const capped = s.rows.slice(0, ACCESS_SUMMARY_MAX_ROWS);
      merged.rows!.push(...capped.map((r) => ({ ...r, machineId })));
      if (s.rowsTruncated || s.rows.length > capped.length) merged.rowsTruncated = true;
    }
  };

  fold(localPicked, local.machineId ?? 'local');
  for (const p of peers) {
    const id = typeof p.machineId === 'string' && /^[A-Za-z0-9_.:-]{1,128}$/.test(p.machineId) ? p.machineId : 'unknown';
    if (!p.ok) {
      merged.unavailable!.push({ machineId: id, reason: REASON_KEY.test(p.reason) ? p.reason : 'unreachable' });
      continue;
    }
    const picked = pickPeerSummary(p.body, id);
    if (!picked) {
      merged.unavailable!.push({ machineId: id, reason: 'malformed' });
      continue;
    }
    fold(picked, id);
  }
  merged.coverage = [...coverage.values()];
  return merged;
}
