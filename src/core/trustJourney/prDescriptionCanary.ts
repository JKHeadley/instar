/**
 * The daily end-to-end canary of the pull request description route (docs/specs/pr-description-route.md
 * section 6, F4 and F5), and the per-repository canary readiness the readiness heartbeat reads.
 *
 * The canary runs on the TEST agent only, never on the serving agent. Once a day it drives the whole route on a dedicated draft pull
 * request: a long description edit through the connector gets the diff card; the test agent's demo owner approves it
 * with the scripted `approve <code>` reply; the next identical connector call dispatches; the server's own readback
 * records `match`. The job only drives the steps. The outcome is derived by the server from its own trust journal
 * (`canarySteps`), never from what the session reports, and written as one `pr-description-canary` record per run.
 *
 * Containment (FIX-PLAN safety and containment rules): every canary route refuses unless this server is a fixture: a
 * unique fixture projectName (never a live agent's, never echo), a fixture HOME that is not the account's home, a state
 * root under that fixture HOME (or under a temp root only inside a folder named for the fixture), a loopback-only
 * listener (host exactly 127.0.0.1 or ::1, multi-machine off) and the mesh transport off. On the serving agent every canary route therefore
 * refuses, so the job can never run there whatever its schedule says.
 *
 * Breaker and backoff (Capacity Safety): after a failed run the next full run waits 1 h, doubling per consecutive
 * failure to a 24 h cap. Three consecutive failures open the breaker: full runs stop, and at each backoff step only a
 * read-only probe runs; a passing probe lets exactly one full run through (half-open), a failing one counts as a further
 * failure. Two separate daily budgets (decision 4): at most 3 write/approval runs (full runs, each a real edit and a
 * scripted approval) per rolling 24 hours, and at most 12 read-only probes (the breaker's probe and the pre-dispatch
 * write-permission check) per rolling 24 hours, so a read-only recovery check is never starved by failed write runs.
 * Every input is a journal record (a passing probe is counted in memory too), so a restart or a lease move never resets
 * the backoff or adds write runs.
 *
 * Settle (decision 5): a run whose readback is waiting on GitHub's Retry-After (or on the readback's bounded repair) is
 * pending, not failed: the final settle answers 202 with the time of that read, until 2 hours after the dispatch. No new
 * write is made while it waits.
 *
 * Lifetime (decision 10): the canary runs for as long as the shell guard is active on any agent; it is torn down only
 * when the feature is retired, never at the fleet decision.
 *
 * When an open breaker closes: exactly when a full run records `match`. While the breaker is open a full run is admitted
 * only inside the half-open window (CANARY_HALF_OPEN_MS) that a passing probe opens, and a probe runs only once the
 * backoff since the last failure has passed. So the breaker closes on the first matching run after a passing probe after
 * the backoff, and on nothing else: no clock, restart or lease move closes it. The half-open window is held in memory, so
 * a restart inside it only means the next gate probes again.
 *
 * The scripted demo-owner approval (`approve`) and the pre-dispatch write-access check run on the same fixture-only
 * gate as every other canary route, so on a server that is not a fixture they refuse and write nothing. The scripted
 * approval is recorded with its own origin (decision 16): its receipt carries `scriptedBy:
 * 'pr-description-canary-fixture'`, a scripted fixture approval by the test agent's canary, never a human reply.
 *
 * @self-action-controller: pr-description-canary
 */
import fs from 'node:fs';
import path from 'node:path';
import { accountHomeDir, canonicalPath, isUnderTempRoot } from '../ThrowawayAgentGuard.js';
import type { JobDefinition, ModelTier } from '../types.js';
import type { IntelligenceFramework } from '../intelligenceProviderFactory.js';
import { APPROVE_TAP_PREFIX, type Receipt, type RequestRecord } from './accountPath.js';
import { repoKeySegment, type PrDescriptionCanaryRecord, type PrDescriptionCanaryStep, type TrustJourneyStore } from './TrustJourneyStore.js';
import { PR_DESCRIPTION_TUNING_DEFAULTS as D, tuned } from './prDescriptionTuning.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** The canary runs once a day. */
export const CANARY_CADENCE_MS = D.canaryCadenceMs;
/**
 * Grace past the cadence before a repository's last canary counts as stale. Chosen: it covers a run's own length (the
 * readback's 15-minute read) plus the first two backoff retries (1 h, then 2 h) and scheduler jitter, and equals one
 * readiness heartbeat (6 h), so a missed day surfaces at most one heartbeat late. Revisit after 30 canary runs.
 */
export const CANARY_GRACE_MS = D.canaryGraceMs;
/** A canary record dated this far ahead of this machine's clock is treated as stale (cross-machine clock skew). */
export const CANARY_FUTURE_SKEW_MS = D.canaryFutureSkewMs;
/** Consecutive failures that open the breaker. */
export const CANARY_BREAKER_FAILURES = D.canaryBreakerFailures;
/** Backoff after the first failure; doubles per consecutive failure. */
export const CANARY_BACKOFF_START_MS = D.canaryBackoffStartMs;
/** The backoff never exceeds one cadence. */
export const CANARY_BACKOFF_CAP_MS = D.canaryBackoffCapMs;
/**
 * The default number of write/approval runs (full runs: a real edit and a scripted approval) per rolling 24 hours. It is a
 * tunable default, not a floor: the one value lives in prDescriptionTuning (`canaryMaxRunsPerDay`) and this name only
 * re-exports it. It is a soft budget: a run past it waits for the rolling day rather than being refused, and a failing
 * connector is stopped by the write breaker (canaryWriteBreaker). Every run writes only to its own canary test pull request.
 */
export const CANARY_MAX_RUNS_PER_DAY = D.canaryMaxRunsPerDay;
/** At most this many read-only probes (the breaker's probe, the write-permission check) per rolling 24 hours (decision 4). */
export const CANARY_MAX_PROBES_PER_DAY = D.canaryMaxProbesPerDay;
/** The steps whose failure records a read-only probe, counted against the probe budget rather than the write budget. */
export const CANARY_READ_ONLY_STEPS: readonly PrDescriptionCanaryStep[] = ['probe', 'write-access'];
/** A pending settle (decision 5) waits on a scheduled readback read at most this long after the dispatch. */
export const CANARY_SETTLE_CAP_MS = D.canarySettleCapMs;
/** The scripted approval's origin, recorded on its receipt (decision 16). */
export const CANARY_SCRIPTED_ORIGIN = 'pr-description-canary-fixture' as const;
/**
 * How long a passing probe admits the one half-open full run. Derived: the run's card, approval and dispatch steps plus
 * the 18-minute settle polling, with margin.
 */
export const CANARY_HALF_OPEN_MS = D.canaryHalfOpenMs;
/** The four steps of a full run, in order. */
export const CANARY_FULL_RUN_STEPS: readonly PrDescriptionCanaryStep[] = ['card', 'approve', 'dispatch', 'readback'];
/** The canary job's slug (installed on the test agent only). */
export const CANARY_JOB_SLUG = 'pr-description-canary';
/** A fixture projectName: never a live agent's. */
export const CANARY_FIXTURE_NAME = /^instar-fixture-[a-z0-9][a-z0-9-]{3,59}$/;
/** Live agent names refused whatever the registry says. */
export const CANARY_ALWAYS_LIVE_NAMES: readonly string[] = ['echo'];

const byAt = (a: PrDescriptionCanaryRecord, b: PrDescriptionCanaryRecord) => a.at.localeCompare(b.at);

/** The optional `repository` field of a canary route body (M). */
const repositoryOf = (body: unknown): string | undefined => {
  const r = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>).repository : undefined;
  return typeof r === 'string' && r ? r : undefined;
};

/** Is a repository's canary evidence current? Pure. `records` are that repository's canary records, any order. */
export type CanaryReadiness = { ok: true } | { ok: false; code: 'no-canary-record' | 'canary-stale' | 'canary-failed' | 'canary-breaker-open'; sentence: string };

export function canaryReadiness(repository: string, records: readonly PrDescriptionCanaryRecord[], nowMs: number): CanaryReadiness {
  const sorted = [...records].sort(byAt);
  const last = sorted[sorted.length - 1];
  if (!last) return { ok: false, code: 'no-canary-record', sentence: `no end-to-end canary has run for ${repository}` };
  const at = Date.parse(last.at);
  if (!Number.isFinite(at) || at - nowMs > tuned('canaryFutureSkewMs') || nowMs - at > tuned('canaryCadenceMs') + tuned('canaryGraceMs')) {
    return { ok: false, code: 'canary-stale', sentence: `the last end-to-end canary for ${repository} is older than its cadence plus ${tuned('canaryGraceMs') / HOUR} hours` };
  }
  if (last.result !== 'match') {
    const b = canaryBreaker(sorted);
    if (b.open) return { ok: false, code: 'canary-breaker-open', sentence: `the end-to-end canary for ${repository} failed ${b.consecutiveFailures} times in a row (last at the ${last.failedStep ?? 'unknown'} step), so full runs are paused until a probe passes` };
    return { ok: false, code: 'canary-failed', sentence: `the last end-to-end canary for ${repository} failed at the ${last.failedStep ?? 'unknown'} step` };
  }
  return { ok: true };
}

/** The breaker's state from a repository's canary records. Pure. */
export function canaryBreaker(records: readonly PrDescriptionCanaryRecord[]): { consecutiveFailures: number; open: boolean; backoffMs: number } {
  const sorted = [...records].sort(byAt);
  let n = 0;
  for (let i = sorted.length - 1; i >= 0 && sorted[i].result !== 'match'; i--) n++;
  return { consecutiveFailures: n, open: n >= tuned('canaryBreakerFailures'), backoffMs: canaryBackoffMs(n) };
}

/** The wait after `n` consecutive failures: one cadence after a success, else 1 h doubling to the 24 h cap. Pure. */
export function canaryBackoffMs(consecutiveFailures: number): number {
  if (consecutiveFailures <= 0) return tuned('canaryCadenceMs');
  return Math.min(tuned('canaryBackoffCapMs'), tuned('canaryBackoffStartMs') * 2 ** Math.min(consecutiveFailures - 1, 30));
}

/** Is this record a read-only probe (counted against the probe budget, decision 4)? Pure. */
export function canaryRecordIsReadOnly(r: Pick<PrDescriptionCanaryRecord, 'failedStep'>): boolean {
  return !!r.failedStep && CANARY_READ_ONLY_STEPS.includes(r.failedStep);
}

/** The full-run steps at which the connector's write itself failed (the write breaker counts only these). */
export const CANARY_WRITE_STEPS: readonly string[] = ['dispatch', 'readback'];

/**
 * Round 7, Capacity Safety: the write breaker. It counts consecutive full runs that failed at the connector's write
 * (`dispatch` or `readback`), newest first, since the last match and since the last re-admission. At
 * `canaryWriteBreakerFailures` it opens, and then no write run is admitted, half-open included, however many read-only
 * probes pass: a passing probe shows the server can read, not that the connector can write. A re-admission closes it: a
 * later readback `match` on that repository (any approved dispatch whose bytes landed), or an operator reset
 * (`trustJourney.prDescriptionCanary.writeBreakerResetAt`). Round 8: a probe that also passes the connector's own write
 * check (`write-corroborated`) admits exactly one fenced trial (canaryRunDecision). Pure.
 */
export function canaryWriteBreaker(records: readonly PrDescriptionCanaryRecord[], reAdmittedAtMs = 0): { consecutiveWriteFailures: number; open: boolean } {
  const sorted = [...records].sort(byAt);
  let n = 0;
  for (let i = sorted.length - 1; i >= 0; i--) {
    const r = sorted[i];
    if (Date.parse(r.at) <= reAdmittedAtMs || r.result === 'match') break;
    if (canaryRecordIsReadOnly(r)) continue;
    if (r.failedStep && CANARY_WRITE_STEPS.includes(r.failedStep)) n++;
  }
  return { consecutiveWriteFailures: n, open: n >= tuned('canaryWriteBreakerFailures') };
}

export interface CanaryRunDecision {
  decision: 'full-run' | 'probe' | 'wait';
  nextAtMs: number | null;
  reason: string;
  /** Write/approval runs left in the rolling day (decision 4). */
  writeRunsLeft: number;
  /** Read-only probes left in the rolling day (decision 4). */
  probesLeft: number;
}

/**
 * What the canary may do now: a full run, the breaker's read-only probe, or nothing yet. Pure. Write/approval runs and
 * read-only probes have separate rolling-day budgets (3 and 12 by default, both tunable within their bounds, decision 4); `passedProbesAtMs`
 * are the passing probes, read by the caller from the store's `pr-description-canary-probe` records (L).
 */
export function canaryRunDecision(records: readonly PrDescriptionCanaryRecord[], nowMs: number, passedProbesAtMs: readonly number[] = [],
  /**
   * Per-repository budgets (M). Each replaces its default. Round 7: these are soft budgets: a run past the budget is not
   * refused, it waits for the rolling day (decision `wait`, with the time), so nothing is lost.
   */
  budget: { maxRunsPerDay?: number; maxProbesPerDay?: number } = {},
  /** Round 7: when writes were last re-admitted (a later readback match on the repository, or an operator reset). */
  writeReAdmittedAtMs = 0,
  /**
   * Round 8: the newest time the connector's write permission was re-verified while the write breaker was open (a
   * `write-corroborated` probe record). It admits exactly one fenced trial: one write run with no write run after it.
   */
  writeCorroboratedAtMs = 0): CanaryRunDecision {
  const sorted = [...records].sort(byAt);
  const DAY = 24 * HOUR;
  const maxRuns = budget.maxRunsPerDay ?? tuned('canaryMaxRunsPerDay');
  const maxProbes = budget.maxProbesPerDay ?? tuned('canaryMaxProbesPerDay');
  const inDayMs = (t: number) => Number.isFinite(t) && nowMs - t < DAY && t <= nowMs + tuned('canaryFutureSkewMs');
  const inDay = sorted.filter((r) => inDayMs(Date.parse(r.at)));
  const writes = inDay.filter((r) => !canaryRecordIsReadOnly(r));
  const readTimes = [...inDay.filter(canaryRecordIsReadOnly).map((r) => Date.parse(r.at)), ...passedProbesAtMs.filter(inDayMs)].sort((a, b) => a - b);
  const writeRunsLeft = Math.max(0, maxRuns - writes.length);
  const probesLeft = Math.max(0, maxProbes - readTimes.length);
  const budgets = { writeRunsLeft, probesLeft };
  const last = sorted[sorted.length - 1];
  if (!last) return { decision: 'full-run', nextAtMs: null, reason: 'first-run', ...budgets };
  const lastAt = Date.parse(last.at);
  const b = canaryBreaker(sorted);
  const nextAtMs = (Number.isFinite(lastAt) ? lastAt : nowMs) + b.backoffMs;
  if (Number.isFinite(lastAt) && nowMs < nextAtMs) return { decision: 'wait', nextAtMs, reason: b.consecutiveFailures ? 'backoff' : 'cadence', ...budgets };
  // The write breaker comes first: while it is open no write run is admitted, half-open included (round 7).
  const wb = canaryWriteBreaker(sorted, writeReAdmittedAtMs);
  if (wb.open) {
    // Round 9, Capacity Safety (convergence): every write run while the breaker is open is a fenced trial, so the failures
    // past the opening threshold are the failed trials. After canaryWriteTrialMax of them the breaker latches: no probe
    // re-admits a trial, and only the operator's (or the Chief's) reset or a readback match of a non-canary write re-admits
    // (writeReAdmittedAtMs). So the cumulative failed writes are bounded by canaryWriteBreakerFailures + canaryWriteTrialMax.
    if (wb.consecutiveWriteFailures - tuned('canaryWriteBreakerFailures') >= tuned('canaryWriteTrialMax')) return { decision: 'wait', nextAtMs: null, reason: 'write-breaker-latched', ...budgets };
    // One fenced trial after corroboration: admitted only if no write run has been made since the corroboration, so a
    // failed trial (a write record after it) keeps the breaker open until the next corroboration, a match or a reset.
    const lastWriteAt = Math.max(0, ...sorted.filter((r) => !canaryRecordIsReadOnly(r)).map((r) => Date.parse(r.at)).filter(Number.isFinite));
    if (writeCorroboratedAtMs > lastWriteAt && writeCorroboratedAtMs <= nowMs) return { decision: 'full-run', nextAtMs: null, reason: 'write-breaker-trial', ...budgets };
    return { decision: 'wait', nextAtMs: null, reason: 'write-breaker-open', ...budgets };
  }
  if (b.open) {
    if (probesLeft === 0) return { decision: 'wait', nextAtMs: (readTimes[0] as number) + DAY, reason: 'daily-probe-cap', ...budgets };
    return { decision: 'probe', nextAtMs: null, reason: 'breaker-open', ...budgets };
  }
  if (writeRunsLeft === 0) return { decision: 'wait', nextAtMs: Date.parse((writes[0] as PrDescriptionCanaryRecord).at) + DAY, reason: 'daily-run-cap', ...budgets };
  return { decision: 'full-run', nextAtMs: null, reason: b.consecutiveFailures ? 'retry' : 'due', ...budgets };
}

/** Inputs to the fixture-identity preflight, gathered by the caller so the decision stays pure and testable. */
export interface CanaryFixtureInput {
  projectName: string;
  /** This process's HOME. */
  home: string | undefined;
  /** The account's real home (launchd and Keychain use it). */
  accountHome: string;
  stateDir: string;
  /** The server's bind address from config. */
  host: string | undefined;
  /** `multiMachine.enabled`; true widens the bind to every interface. */
  multiMachineEnabled: unknown;
  /** `multiMachine.meshTransport.enabled`; it defaults to on, so only an explicit false is off. */
  meshTransportEnabled: unknown;
  /** Agent names registered under the account's real home, plus CANARY_ALWAYS_LIVE_NAMES. */
  liveProjectNames: readonly string[];
}

const within = (child: string, parent: string): boolean => {
  const rel = path.relative(parent, child);
  return rel === '' || (!!rel && !rel.startsWith('..') && !path.isAbsolute(rel));
};

/**
 * The fixture-identity preflight (FIX-PLAN safety and containment rules). Refuses a live projectName or HOME whatever the
 * root, a state root outside the fixture HOME (a temp root only inside a folder named for the fixture), any bind other
 * than 127.0.0.1 or ::1, multi-machine on, and the mesh transport not explicitly off. Pure apart from resolving real paths.
 */
export function canaryFixtureCheck(i: CanaryFixtureInput): { ok: true } | { ok: false; refusals: string[] } {
  const refusals: string[] = [];
  const name = String(i.projectName ?? '');
  const live = new Set([...CANARY_ALWAYS_LIVE_NAMES, ...i.liveProjectNames].map((n) => n.toLowerCase()));
  if (!CANARY_FIXTURE_NAME.test(name)) refusals.push('projectName-not-a-fixture-name');
  // The derived label family is ai.instar.<projectName>: a live name would let expiry unload a live agent's job.
  if (live.has(name.toLowerCase())) refusals.push('projectName-is-a-live-agent');
  const home = i.home ? canonicalPath(i.home) : null;
  const realHome = canonicalPath(i.accountHome);
  if (!home) refusals.push('home-unset');
  else if (home === realHome) refusals.push('home-is-the-real-home');
  else if (within(realHome, home)) refusals.push('home-contains-the-real-home');
  const state = canonicalPath(i.stateDir);
  if (home && home !== realHome && !within(state, home)) refusals.push('state-root-outside-fixture-home');
  if (within(state, realHome) && !(home && home !== realHome && within(state, home))) refusals.push('state-root-under-real-home');
  if (isUnderTempRoot(i.stateDir, i.accountHome) && !state.split(path.sep).some((part) => part === name)) refusals.push('temp-state-root-not-named-for-the-fixture');
  if (i.host !== '127.0.0.1' && i.host !== '::1') refusals.push('listener-not-loopback');
  if (i.multiMachineEnabled === true) refusals.push('multi-machine-on');
  if (i.meshTransportEnabled !== false) refusals.push('mesh-transport-not-off');
  return refusals.length ? { ok: false, refusals } : { ok: true };
}

/** Agent names registered under the account's real home (read only; an unreadable registry gives none). */
export function liveAgentNames(accountHome: string = accountHomeDir()): string[] {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(accountHome, '.instar', 'registry.json'), 'utf8')) as { entries?: Array<{ name?: unknown }> };
    return (Array.isArray(data.entries) ? data.entries : []).map((e) => e?.name).filter((n): n is string => typeof n === 'string');
  } catch { return []; } // @silent-fallback-ok: CANARY_ALWAYS_LIVE_NAMES and the fixture-name pattern still refuse a live name
}

/**
 * The steps the server's own records show for one canary run. Pure over the store. Each step needs the one before:
 * card (a description-diff request on the canary pull request), approve (the approval that request's consumption
 * produced), dispatch (that approval's dispatch resolution), readback (its readback `match`).
 */
export function canarySteps(store: TrustJourneyStore, t: { repository: string; prNumber: number; requestId: string | null }): { steps: PrDescriptionCanaryStep[]; approvalId?: string } {
  const steps: PrDescriptionCanaryStep[] = [];
  const req = t.requestId ? store.request(t.requestId) : null;
  if (!req) return { steps };
  const change = req.change;
  if (!change || change.kind !== 'pr-description-diff' || change.prNumber !== t.prNumber || change.repository.toLowerCase() !== t.repository.toLowerCase()) return { steps };
  steps.push('card');
  const approval = store.descriptionApprovalForRequest(change.actionIdentity, req.requestId);
  if (!approval) return { steps };
  steps.push('approve');
  const res = store.resolution(approval.approvalId);
  if (!res || res.outcome !== 'dispatch' || res.prNumber !== t.prNumber || res.repository.toLowerCase() !== t.repository.toLowerCase()) return { steps, approvalId: approval.approvalId };
  steps.push('dispatch');
  if (store.readback(approval.approvalId)?.result === 'match') steps.push('readback');
  return { steps, approvalId: approval.approvalId };
}

export interface PrDescriptionCanaryDeps {
  store: TrustJourneyStore;
  holdsLease: () => boolean;
  /** `trustJourney.prDescriptionCanary.enabled` exactly true. Ships unset (off) on every agent. */
  canaryOn: () => boolean;
  cardOn: () => boolean;
  /**
   * M: the dedicated draft pull requests, one per repository (`trustJourney.prDescriptionCanary.targets`: a list of
   * {repository, prNumber, maxRunsPerDay?, maxProbesPerDay?}). A repository's readiness needs its own canary match.
   */
  targets?: () => CanaryTarget[];
  /** The single-target form (one draft pull request), kept for callers that configure one; `targets` wins when both exist. */
  target?: () => { repository: string; prNumber: number } | null;
  /** Gathers the fixture-identity inputs from this server's config and process. */
  fixture: () => CanaryFixtureInput;
  /** The probe: a read of the repository with the server's credential. */
  readRepository: (repository: string) => Promise<{ ok: true } | { ok: false; why: string }>;
  /** Raises the existing `pr-description-readiness` degradation (never clears it: readiness clears it when ready). */
  degrade: (message: string) => void;
  /**
   * The CONNECTOR's own pre-dispatch write check on the canary pull request's repository, where the installation can ask
   * the connector (round 6). Never the server credential's push permission. Absent means the run's own dispatch and
   * readback show only that the route is reachable and the bytes landed (round 8: never who wrote them); the scripted approval still runs.
   */
  checkWrite?: (repository: string) => Promise<{ ok: true } | { ok: false; why: string }>;
  /** Round 10: appends one local trace record for a refused canary call (machine-local, bounded by the caller). */
  traceRefusal?: (entry: { route: string; refusals: string[]; at: string }) => void;
  /** Round 7: the operator's write-breaker reset time (`trustJourney.prDescriptionCanary.writeBreakerResetAt`), if set. */
  writeBreakerResetAt?: () => string | undefined;
  /** The account path's receipt intake (`TrustAccountPathRuntime.ingest`). Absent means the scripted approval is unavailable. */
  ingest?: (r: Receipt) => Promise<string>;
  /** The same for a card with buttons (`TrustAccountPathRuntime.tap`); it answers the words the person sees. */
  tap?: (t: Receipt) => Promise<string>;
  /**
   * The readback's next scheduled read for an approval, when it is waiting on GitHub's Retry-After or on its bounded
   * repair (`PrDescriptionReadback.nextReadAt`). Absent means a final settle never waits.
   */
  readbackNextReadAt?: (approvalId: string) => { atMs: number; why: 'retry-after' | 'repair' } | null;
  /** This machine's id, written as the scripted receipt's `receivedBy`. */
  machineId?: string;
  now?: () => number;
  log?: (event: string, detail: Record<string, unknown>) => void;
}

/** One canary target (M): a repository's own draft pull request and its own budgets. */
export interface CanaryTarget { repository: string; prNumber: number; maxRunsPerDay?: number; maxProbesPerDay?: number }

/** Reads the configured target list. Entries that are not well formed are dropped; a repository appears once. Pure. */
export function parseCanaryTargets(raw: unknown): CanaryTarget[] {
  if (!Array.isArray(raw)) return [];
  const out: CanaryTarget[] = [];
  for (const e of raw) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) continue;
    const t = e as Record<string, unknown>;
    if (typeof t.repository !== 'string' || !/^[^/\s]+\/[^/\s]+$/.test(t.repository) || typeof t.prNumber !== 'number' || !Number.isSafeInteger(t.prNumber) || t.prNumber <= 0) continue;
    if (out.some((o) => o.repository.toLowerCase() === (t.repository as string).toLowerCase())) continue;
    const n = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : undefined);
    out.push({ repository: t.repository, prNumber: t.prNumber, ...(n(t.maxRunsPerDay) ? { maxRunsPerDay: n(t.maxRunsPerDay) } : {}), ...(n(t.maxProbesPerDay) ? { maxProbesPerDay: n(t.maxProbesPerDay) } : {}) });
  }
  return out;
}

export type CanaryPreflight =
  | ({ ok: true; repository: string; prNumber: number } & CanaryRunDecision)
  | { ok: false; refusals: string[] };

const RUN_ID = /^[A-Za-z0-9_.:-]{8,100}$/;

/**
 * The demo owner's scripted `approve <code>` reply as a receipt, for the TEST agent only (the approve route is behind the
 * fixture-only gate). It is the same receipt the demo channel would deliver for the request's approver in their direct
 * chat, so the real account path (`claims`, the code match, the owner's acceptance, the consumption) decides it exactly
 * as it decides a typed reply: a reply to the delivered card, in the card's direct chat. Telegram only (the Slack path is
 * proven by the live test harness on the demo Slack channel); a card not yet delivered gives null. Pure.
 */
export function demoOwnerReceipt(req: Pick<RequestRecord, 'requestId' | 'code' | 'adapter' | 'approverPlatformId' | 'cardMessageId' | 'cardChatId' | 'cardButtons' | 'cardTopicId'>, runId: string, machineId: string, nowIso: string): Receipt | null {
  if (req.adapter !== 'telegram' || !req.approverPlatformId || !req.cardMessageId || !req.cardChatId) return null;
  // A reply to the card in the approver's direct chat, exactly as the demo channel would deliver it (receiptApproves).
  // Truthful provenance (decision 16): the receipt names its own origin, a scripted fixture approval by the test agent's
  // canary, so no reader takes it for a reply the owner or the demo owner typed.
  // Round 13: the scripted receipt has no chat message of its own, so its messageId is the card's. The account path
  // answers every reply with a threaded reply first ("Recording your approval now") and refuses the approval when that
  // reply cannot be sent; Telegram threads only to a real numeric message id, so `canary-<runId>` refused every run.
  // A card with buttons is answered by a tap on it, in the chat and topic it stands in.
  if (req.cardButtons) {
    return { kind: 'tap', receiptId: `canary-receipt-${runId}`, adapter: 'telegram', senderId: req.approverPlatformId, chatId: req.cardChatId, chatType: req.cardTopicId ? 'supergroup' : 'private',
      ...(req.cardTopicId ? { topicId: req.cardTopicId } : {}), messageId: req.cardMessageId, text: `${APPROVE_TAP_PREFIX}${req.code}`, senderIsBot: false, forwarded: false,
      uniqueKey: `canary-approve:${req.requestId}`, receivedAt: nowIso, receivedBy: machineId, scriptedBy: CANARY_SCRIPTED_ORIGIN };
  }
  return {
    receiptId: `canary-receipt-${runId}`, adapter: 'telegram', senderId: req.approverPlatformId, chatId: req.cardChatId, chatType: 'private',
    messageId: req.cardMessageId, replyToMessageId: req.cardMessageId, text: `approve ${req.code}`, senderIsBot: false, forwarded: false,
    uniqueKey: `canary-approve:${req.requestId}`, receivedAt: nowIso, receivedBy: machineId, scriptedBy: CANARY_SCRIPTED_ORIGIN,
  };
}

export class PrDescriptionCanary {
  private readonly now: () => number;
  constructor(private readonly d: PrDescriptionCanaryDeps) { this.now = d.now ?? (() => Date.now()); }

  /** The configured targets (M). */
  private allTargets(): CanaryTarget[] {
    const list = this.d.targets?.() ?? [];
    if (list.length) return list;
    const one = this.d.target?.() ?? null;
    return one ? [one] : [];
  }

  /**
   * L: passing probes, from the store (`pr-description-canary-probe` records, state `probe-pass`), for the read-only probe
   * budget. Durable, so a restart does not forget them.
   */
  private passedProbes(repository: string): number[] {
    return this.d.store.canaryProbeRecords(repository).filter((p) => p.state === 'probe-pass').map((p) => Date.parse(p.at)).filter(Number.isFinite);
  }

  /**
   * L: the half-open window a passing probe opened, from the store. A canary record written after the window opened ends
   * it (a match closed the breaker, a failure keeps it open).
   */
  private halfOpenUntil(repository: string): number {
    const opened = this.d.store.canaryProbeRecords(repository).filter((p) => p.state === 'half-open').pop();
    if (!opened || !opened.halfOpenUntil) return 0;
    if (this.d.store.canaryRecords(repository).some((r) => r.at > opened.at)) return 0;
    return Date.parse(opened.halfOpenUntil);
  }

  /**
   * May a run step (approve, settle) act now? A full run only while the decision is `full-run`, or, with the breaker open,
   * inside the half-open window a passing probe opened. `wait` (cadence, backoff, daily cap) refuses.
   */
  private runGate(pre: Extract<CanaryPreflight, { ok: true }>): { status: number; body: Record<string, unknown> } | null {
    if (pre.decision === 'full-run') return null;
    const until = this.halfOpenUntil(pre.repository);
    if (pre.decision === 'probe' && this.now() < until) {
      // The half-open run is a write run: it needs the write budget (decision 4).
      return pre.writeRunsLeft > 0 ? null : { status: 409, body: { error: 'no-run-due', reason: 'daily-run-cap', nextAtMs: null } };
    }
    if (pre.decision === 'probe') return { status: 409, body: { error: 'probe-first', detail: 'The breaker is open: a run is admitted only after a passing probe.' } };
    return { status: 409, body: { error: 'no-run-due', reason: pre.reason, nextAtMs: pre.nextAtMs } };
  }

  /**
   * The test agent's read-only canary status (section 6): the latest canary record for `repository`, for the serving agent's loopback
   * pull. Never writes. Refused, like every canary route, on a server that is not a fixture.
   */
  status(repository: string): { status: number; body: Record<string, unknown> } {
    const pre = this.preflight();
    if (!pre.ok) return this.refuse('status', pre.refusals);
    const records = this.d.store.canaryRecords(repository);
    const latest = records[records.length - 1] ?? null;
    return { status: 200, body: { repository: repository.toLowerCase(), latest } };
  }

  /**
   * The scripted demo-owner approval, test agent only. The write is the connector's, so the server credential's push
   * permission is never the test (round 6, Verify the State): where the installation can ask the connector itself
   * (`checkWrite`, the connector's own write check), a failure is recorded as a failed run at the `write-access` step;
   * otherwise the run's own dispatch and readback show that the route was reachable and the approved bytes landed (not
   * which account wrote them, round 7). Then the demo owner's
   * `approve <code>` receipt goes through the real account path.
   */
  async approve(body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
    const pre = this.preflight(repositoryOf(body));
    if (!pre.ok) return this.refuse('approve', pre.refusals);
    const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
    const unknown = Object.keys(b).filter((k) => !['runId', 'requestId', 'repository'].includes(k));
    if (unknown.length) return { status: 400, body: { error: 'unknown-fields', fields: unknown.slice(0, 5) } };
    if (typeof b.runId !== 'string' || !RUN_ID.test(b.runId)) return { status: 400, body: { error: 'runId must be 8-100 characters of A-Z a-z 0-9 _ . : -' } };
    if (typeof b.requestId !== 'string' || !b.requestId) return { status: 400, body: { error: 'requestId is required' } };
    const gate = this.runGate(pre);
    if (gate) return gate;
    if (!this.d.ingest || !this.d.machineId) return { status: 503, body: { error: 'scripted-approval-unavailable' } };
    const req = this.d.store.request(b.requestId);
    const change = req?.change;
    if (!req || req.status !== 'open' || !change || change.kind !== 'pr-description-diff' || change.prNumber !== pre.prNumber || change.repository.toLowerCase() !== pre.repository.toLowerCase()) {
      return { status: 409, body: { error: 'not-an-open-canary-card' } };
    }
    const w = this.d.checkWrite ? await this.d.checkWrite(pre.repository).catch(() => ({ ok: false as const, why: 'failed' })) : { ok: true as const };
    if (!w.ok) {
      const recorded = await this.record({ runId: b.runId, steps: ['card'], failedStep: 'write-access' }, pre.repository, pre.prNumber, w.why);
      const noWrite = w.why === 'no-write-access' || w.why === 'no-access';
      return { status: 409, body: { error: noWrite ? 'no-write-access' : 'write-access-unverified', why: w.why, recorded: recorded.status === 200 } };
    }
    const receipt = demoOwnerReceipt(req, b.runId, this.d.machineId, new Date(this.now()).toISOString());
    if (!receipt) return { status: 409, body: { error: req.adapter !== 'telegram' ? 'scripted-approval-telegram-only' : 'card-not-delivered' } };
    if (receipt.kind === 'tap') {
      const said = await this.d.tap?.(receipt);
      return said === 'Approved.' ? { status: 200, body: { approved: true } } : { status: 409, body: { error: 'not-approved', outcome: said ?? 'scripted-approval-unavailable' } };
    }
    const outcome = await this.d.ingest(receipt);
    return outcome === 'approved' ? { status: 200, body: { approved: true } } : { status: 409, body: { error: 'not-approved', outcome } };
  }

  /**
   * May a canary step run on this server now, and which? Never writes. `repository` picks the target (M); absent, the
   * first configured target.
   */
  preflight(repository?: string): CanaryPreflight {
    const refusals: string[] = [];
    if (!this.d.canaryOn()) refusals.push('canary-switched-off');
    if (!this.d.cardOn()) refusals.push('card-switched-off');
    const all = this.allTargets();
    const t = repository ? all.find((x) => x.repository.toLowerCase() === repository.toLowerCase()) ?? null : all[0] ?? null;
    if (!t) refusals.push(repository && all.length ? 'repository-has-no-canary-pull-request' : 'no-canary-pull-request-configured');
    const f = canaryFixtureCheck(this.d.fixture());
    if (!f.ok) refusals.push(...f.refusals);
    if (!this.d.holdsLease()) refusals.push('not-lease-holder');
    if (refusals.length || !t) return { ok: false, refusals };
    const r = canaryRunDecision(this.d.store.canaryRecords(t.repository), this.now(), this.passedProbes(t.repository), { maxRunsPerDay: t.maxRunsPerDay, maxProbesPerDay: t.maxProbesPerDay }, this.writeReAdmittedAt(t.repository),
      Math.max(0, ...this.d.store.canaryProbeRecords(t.repository).filter((p) => p.state === 'write-corroborated').map((p) => Date.parse(p.at)).filter(Number.isFinite)));
    return { ok: true, repository: t.repository, prNumber: t.prNumber, ...r };
  }

  /**
   * Round 10, Refusal Stays a Refusal: every `canary-refused` answer first writes a local trace record (traceRefusal: the
   * route, the refusals and the time, appended on this machine only), then returns the refusal. A trace that cannot be
   * written never turns the refusal into anything else.
   */
  refuse(route: string, refusals: string[]): { status: number; body: Record<string, unknown> } {
    try { this.d.traceRefusal?.({ route, refusals, at: new Date(this.now()).toISOString() }); }
    catch (err) { this.d.log?.('pr-description-canary-refusal-trace-failed', { route, error: err instanceof Error ? err.message : String(err) }); } // @silent-fallback-ok: the refusal is returned either way
    return { status: 409, body: { error: 'canary-refused', refusals } };
  }

  /**
   * The newest write re-admission for a repository: a readback `match` of a non-canary write there (round 9: a canary's own
   * match already closes the breaker as a canary record, and a latched breaker admits no canary write), or the reset time
   * (`writeBreakerResetAt`, set by the operator or by the Chief of Staff on the owner's behalf).
   */
  private writeReAdmittedAt(repository: string): number {
    const repo = repository.toLowerCase();
    const canaryApprovals = new Set(this.d.store.canaryRecords(repository).map((r) => r.approvalId).filter((x): x is string => typeof x === 'string'));
    const matches = this.d.store.allReadbacks().filter((r) => r.repository.toLowerCase() === repo && r.result === 'match' && !canaryApprovals.has(r.approvalId)).map((r) => Date.parse(r.at)).filter(Number.isFinite);
    const reset = Date.parse(this.d.writeBreakerResetAt?.() ?? '');
    return Math.max(0, ...matches, Number.isFinite(reset) ? reset : 0);
  }

  /**
   * Records one run's outcome from the server's own records. Until the readback is in, a non-final call writes nothing
   * and answers pending; a final call records whatever completed, as `failed` at the first missing step.
   */
  async settle(body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
    const pre = this.preflight(repositoryOf(body));
    if (!pre.ok) return this.refuse('settle', pre.refusals);
    const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
    const unknown = Object.keys(b).filter((k) => !['runId', 'requestId', 'final', 'repository'].includes(k));
    if (unknown.length) return { status: 400, body: { error: 'unknown-fields', fields: unknown.slice(0, 5) } };
    if (typeof b.runId !== 'string' || !RUN_ID.test(b.runId)) return { status: 400, body: { error: 'runId must be 8-100 characters of A-Z a-z 0-9 _ . : -' } };
    if (b.requestId !== undefined && typeof b.requestId !== 'string') return { status: 400, body: { error: 'requestId must be a string' } };
    const final = b.final === true;
    const { steps, approvalId } = canarySteps(this.d.store, { repository: pre.repository, prNumber: pre.prNumber, requestId: (b.requestId as string | undefined) ?? null });
    // Round 9: settling a run that already dispatched is never a new run, so new-run admission and its budgets (cadence,
    // backoff, daily cap, breakers) do not apply to it; only a run that has not dispatched is gated.
    if (!steps.includes('dispatch')) {
      const gate = this.runGate(pre);
      if (gate) return gate;
    }
    const complete = CANARY_FULL_RUN_STEPS.every((s) => steps.includes(s));
    if (!complete && !final) return { status: 202, body: { pending: true, steps } };
    // Decision 5 (A): dispatched, readback not in yet, and the readback is waiting on GitHub's Retry-After (or its bounded
    // repair): pending, not failed. A Retry-After past the give-up mark is a durable pending read at the provider's date,
    // however far away, so it is honoured whatever the settle default; otherwise until the settle default after dispatch.
    // No new write is made.
    if (!complete && final && approvalId && steps.includes('dispatch')) {
      const waiting = this.d.readbackNextReadAt?.(approvalId) ?? null;
      const durable = !!this.d.store.readbackPending(approvalId) && !this.d.store.readback(approvalId);
      const dispatchedAt = Date.parse(this.d.store.resolution(approvalId)?.at ?? '');
      const cap = tuned('canarySettleCapMs');
      if (waiting && Number.isFinite(dispatchedAt) && (durable || (waiting.atMs <= dispatchedAt + cap && this.now() < dispatchedAt + cap))) {
        return { status: 202, body: { pending: true, steps, waitingOn: waiting.why, retryAtMs: waiting.atMs, settleBy: durable ? waiting.atMs : dispatchedAt + cap, ...(durable ? { durable: true } : {}) } };
      }
    }
    const failedStep = complete ? undefined : CANARY_FULL_RUN_STEPS.find((s) => !steps.includes(s));
    return this.record({ runId: b.runId, steps, ...(failedStep ? { failedStep } : {}), ...(approvalId ? { approvalId } : {}) }, pre.repository, pre.prNumber);
  }

  /** The breaker's read-only probe: a failure is recorded as a failed run; a pass lets one full run through. */
  async probe(body?: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
    const pre = this.preflight(repositoryOf(body));
    if (!pre.ok) return this.refuse('probe', pre.refusals);
    // Round 8: while the write breaker is open, a probe may corroborate the connector's write permission (its own check plus
    // the read); a pass is recorded as `write-corroborated` and admits exactly one fenced write trial. Without the
    // connector's own check there is nothing to corroborate with, and only a readback match or the operator's reset reopens.
    if (pre.decision === 'wait' && pre.reason === 'write-breaker-open') {
      if (!this.d.checkWrite) return { status: 409, body: { error: 'write-breaker-open', detail: 'The connector offers no write check here, so only a readback match or the operator reset reopens writes.' } };
      if (pre.probesLeft === 0) return { status: 409, body: { error: 'no-probe-due', decision: 'wait', reason: 'daily-probe-cap' } };
      const [rd, wr] = await Promise.all([
        this.d.readRepository(pre.repository).catch(() => ({ ok: false as const, why: 'failed' })),
        this.d.checkWrite(pre.repository).catch(() => ({ ok: false as const, why: 'failed' })),
      ]);
      if (!rd.ok || !wr.ok) return this.record({ runId: `probe-${this.now()}`, steps: [], failedStep: 'probe' }, pre.repository, pre.prNumber);
      const at = this.now();
      const c = await this.d.store.write('pr-description-canary-probe', { repository: pre.repository, state: 'write-corroborated', at: new Date(at).toISOString() }, `tj:pr-description-canary-probe:${repoKeySegment(pre.repository)}:corroborated:${at}`);
      const pass = await this.d.store.write('pr-description-canary-probe', { repository: pre.repository, state: 'probe-pass', at: new Date(at).toISOString() }, `tj:pr-description-canary-probe:${repoKeySegment(pre.repository)}:pass:${at}`);
      if (!c.ok || !pass.ok) return { status: 409, body: { error: 'not-recorded', detail: 'The corroboration passed, but its record could not be saved, so no trial is let through.' } };
      return { status: 200, body: { probe: 'write-corroborated', decision: 'full-run', reason: 'write-breaker-trial' } };
    }
    if (pre.decision === 'wait' && pre.reason === 'write-breaker-latched') {
      return { status: 409, body: { error: 'write-breaker-latched', detail: 'Every allowed write trial failed, so no probe re-admits another. Writes reopen on the operator\'s or the Chief\'s reset, or a readback match of a non-canary write on this repository.' } };
    }
    if (pre.decision !== 'probe') return { status: 409, body: { error: 'no-probe-due', decision: pre.decision } };
    const r = await this.d.readRepository(pre.repository).catch(() => ({ ok: false as const, why: 'failed' }));
    if (r.ok) {
      // L: the pass and the half-open window are durable records, so a restart neither forgets the probe budget nor the window.
      const at = this.now();
      const pass = await this.d.store.write('pr-description-canary-probe', { repository: pre.repository, state: 'probe-pass', at: new Date(at).toISOString() }, `tj:pr-description-canary-probe:${repoKeySegment(pre.repository)}:pass:${at}`);
      const half = await this.d.store.write('pr-description-canary-probe', { repository: pre.repository, state: 'half-open', halfOpenUntil: new Date(at + tuned('canaryHalfOpenMs')).toISOString(), at: new Date(at).toISOString() },
        `tj:pr-description-canary-probe:${repoKeySegment(pre.repository)}:half-open:${at}`);
      if (!pass.ok || !half.ok) return { status: 409, body: { error: 'not-recorded', detail: 'The probe passed, but its record could not be saved, so no run is let through.' } };
      return { status: 200, body: { probe: 'passed', decision: pre.writeRunsLeft > 0 ? 'full-run' : 'wait' } };
    }
    return this.record({ runId: `probe-${this.now()}`, steps: [], failedStep: 'probe' }, pre.repository, pre.prNumber);
  }

  private async record(run: { runId: string; steps: PrDescriptionCanaryStep[]; failedStep?: PrDescriptionCanaryStep; approvalId?: string }, repository: string, prNumber: number, why?: string) {
    const result: 'match' | 'failed' = run.failedStep ? 'failed' : 'match';
    const rec = { runId: run.runId, repository, prNumber, result, steps: run.steps, ...(run.failedStep ? { failedStep: run.failedStep } : {}), ...(run.approvalId ? { approvalId: run.approvalId } : {}), at: new Date(this.now()).toISOString() };
    const w = await this.d.store.write('pr-description-canary', rec, `tj:pr-description-canary:${repoKeySegment(repository)}#${prNumber}:${run.runId}`);
    if (!w.ok) return { status: 409, body: { error: 'not-recorded', detail: 'This run id was already recorded, or the journal did not accept the record.' } };
    // A recorded run ends the half-open window (halfOpenUntil reads a canary record after the window as its end).
    if (result === 'failed') {
      const r = canaryReadiness(repository, this.d.store.canaryRecords(repository), this.now());
      const step = run.failedStep === 'write-access'
        ? `the GitHub connector cannot write ${repository}${why && why !== 'no-write-access' ? ` (${why})` : ''}, checked before dispatch`
        : r.ok ? `the ${run.failedStep} step did not complete for ${repository}` : r.sentence;
      this.d.degrade(`Description route canary failed: ${step}.`);
      this.d.log?.('pr-description-canary-failed', { repository, failedStep: run.failedStep });
    }
    return { status: 200, body: { recorded: true, result, steps: run.steps, ...(run.failedStep ? { failedStep: run.failedStep } : {}) } };
  }
}

/**
 * The canary job, for the TEST agent's own jobs only (never a shipped built-in: shipped templates install on every
 * agent, the serving agent included). The test-agent provisioning writes it only after `canaryFixtureCheck` passes for that agent,
 * and every route it calls refuses on a non-fixture server, so it is inert anywhere else. Hourly gate; the server's
 * `preflight` decides whether anything is due (the daily cadence, backoff, breaker and daily cap live there).
 *
 * Framework-neutral (round 6): the job runs on any configured model and framework and drives any configured connector
 * tool that edits a pull request description. `opts.framework` + `opts.frameworkModel` pin a benchmark-backed engine
 * (a native local model included); `opts.connectorTool` names the description edit tool. Without options the defaults
 * are the haiku tier and the github_update_pull_request tool; those are defaults only, never a requirement of the proof.
 * The proof itself is the server's: the card, the approval, the dispatch and the readback are all judged from its
 * journal, whatever engine made the calls.
 */
export interface CanaryJobOptions {
  model?: ModelTier;
  framework?: IntelligenceFramework;
  frameworkModel?: string;
  /** The connector tool that edits a pull request description (default github_update_pull_request). */
  connectorTool?: string;
}
export const CANARY_DEFAULT_CONNECTOR_TOOL = 'github_update_pull_request';
export function prDescriptionCanaryJob(port: number, opts: CanaryJobOptions = {}): JobDefinition {
  const base = `http://127.0.0.1:${port}/github/pr-description/canary`;
  const tool = opts.connectorTool && /^[A-Za-z0-9_.:-]{1,120}$/.test(opts.connectorTool) ? opts.connectorTool : CANARY_DEFAULT_CONNECTOR_TOOL;
  const auth = 'AUTH="${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open(\'.instar/config.json\')).get(\'authToken\',\'\'); print(v if isinstance(v, str) else \'\')" 2>/dev/null)}"';
  return {
    slug: CANARY_JOB_SLUG,
    name: 'PR description route canary (test agent only)',
    description: 'Daily end-to-end canary of the pull request description route on a dedicated draft pull request: card, scripted demo-owner approval, connector dispatch, readback. The server records the outcome from its own journal. Refused on any server that is not a fixture.',
    schedule: '20 * * * *',
    priority: 'low',
    expectedDurationMinutes: 30,
    model: opts.model ?? 'haiku',
    ...(opts.framework && opts.frameworkModel ? { framework: opts.framework, frameworkModel: opts.frameworkModel } : {}),
    enabled: false,
    catchUpPolicy: 'skip',
    gate: `${auth}; curl -sf -H "Authorization: Bearer $AUTH" ${base}/preflight | python3 -c "import sys,json; d=json.load(sys.stdin); sys.exit(0 if d.get('ok') and d.get('decision') in ('full-run','probe') else 1)"`,
    execute: {
      type: 'prompt',
      value: [
        'Run one PR description route canary. Mechanical test tooling on a throwaway test agent: never message anyone.',
        `${auth}`,
        `1. GET ${base}/preflight with the bearer header. Stop unless ok is true. If decision is "probe", POST ${base}/probe; stop unless it answers probe "passed".`,
        '2. Make a run id: canary-<UTC timestamp>. Read the dedicated draft pull request named by repository and prNumber, and build a new body that changes one marker line to the run id and is longer than 2,500 characters.',
        `3. Call the configured GitHub connector tool ${tool} with exactly repository_full_name, pr_number and body. It must answer with a description diff card and a requestId; note the requestId.`,
        `4. Approve as the demo owner: POST ${base}/approve with {"runId": <run id>, "requestId": <requestId>}. Where the connector can be asked, the server first checks the connector can write the repository; a 409 "no-write-access" is already recorded, so stop. The weekly approval in the paired simulator app is run by the live test harness, not by this job.`,
        '5. Make the same connector call again. It should proceed once.',
        `6. Every 2 minutes for up to 18 minutes, POST ${base}/settle with {"runId": <run id>, "requestId": <requestId>}. A 202 means the readback is not in yet. After 18 minutes, or at once if a step cannot be done, POST it once more with "final": true. If that final call answers 202 with retryAtMs (the readback is waiting on GitHub's Retry-After or its re-reads), wait until retryAtMs and send the final call again; the server stops answering 202 two hours after the dispatch. Make no new edit while waiting. The server decides the outcome from its own records.`,
        '7. Exit. Do not retry within this run.',
      ].join('\n'),
    },
  };
}
