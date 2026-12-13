/**
 * Hard floors and tunable defaults (docs/specs/pr-description-route.md, "Hard floors and tunable defaults").
 *
 * The route's hard floors are NOT here and are not configurable, and each has a reason in the spec: owner approval before
 * any write, one write per approval, readback after every write (and no write ever made by a readback), no raw description
 * edit while the guard is on, and the journal's real replicated-entry limit (CoherenceJournal
 * REPLICATED_RECORD_MAX_ENTRY_BYTES), which is a storage limit, not a choice.
 *
 * Every other number the route uses is a default that is not a floor. This module is the ONE place each number lives:
 * every other module's named constant only re-exports the default from here. Each is read from the agent's config at
 * `trustJourney.prDescription.tuning.<name>`, with the default below. A configured value must be a finite number above 0
 * (an integer where the default is a count); anything else is ignored and the default stands. Each override is logged
 * once per value, with its value and source, and every basis row reports `default` or `config`.
 *
 * Round 7 (Judgment Within Floors): a number past which the route would reject work is a soft budget, not a rejection.
 * Work past it waits in a queue (the open-request cap keeps a request and sends it when room frees; the canary's daily
 * runs wait for the rolling day; the suspicion reader carries unchecked pull requests to the next pass). An override has
 * a ceiling only where a measured outside budget sets one (PR_DESCRIPTION_TUNING_BOUNDS, each with its source); every
 * other override is taken as configured. Rejections remain only at the hard floors.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Round 9: the measured storage budgets two defaults are derived from. Mirrored here (this module imports nothing) and
 * pinned equal to their sources by tests/unit/pr-description-tuning.test.ts:
 *  - JOURNAL_ENTRY_BYTES = REPLICATED_RECORD_MAX_ENTRY_BYTES (CoherenceJournal): the largest record the journal keeps.
 *  - TRUST_JOURNAL_FILE_BYTES = DEFAULT_RETENTION['trust-grant-record'].maxFileBytes: the trust journal's live file, which
 *    rotates at this size and keeps every archive (the store folds the whole stream).
 */
export const JOURNAL_ENTRY_BYTES = 80 * 1024;
export const TRUST_JOURNAL_FILE_BYTES = 8 * 1024 * 1024;
/** Round 10: the split route's request body cap, checked before the body is read (AgentServer). Not tunable: derived. */
export const PR_DESCRIPTION_SPLIT_MAX_BODY_BYTES = JOURNAL_ENTRY_BYTES + 4 * 1024;

/** The tunable defaults. Counts are integers; the rest are milliseconds or ratios. */
export const PR_DESCRIPTION_TUNING_DEFAULTS = {
  // Delivery reserve (section 3, Budget): an EWMA over the last samples, times headroom, capped at a share of the deadline.
  deliveryReserveStartMs: 3_000,
  deliveryReserveSamples: 20,
  deliveryReserveAlpha: 0.3,
  deliveryReserveHeadroom: 1.2,
  deliveryReserveDeadlineShare: 0.75,
  // Readback (section 4).
  readbackPoint1Ms: 1 * MINUTE,
  readbackPoint2Ms: 5 * MINUTE,
  readbackPoint3Ms: 15 * MINUTE,
  readbackGiveUpMs: 30 * MINUTE,
  readbackMaxRetries: 6,
  readbackRetryBackoffStartMs: 30_000,
  readbackMaxConcurrent: 4,
  readbackConcurrencyRegrowMs: 10 * MINUTE,
  readbackRepairTries: 3,
  readbackRepairBackoffStartMs: 1 * MINUTE,
  readbackRepairDeadlineMs: 45 * MINUTE,
  resultsListWindowMs: 7 * DAY,
  chiefEscalationMs: 1 * HOUR,
  /** A linked replacement card suppresses escalation for at most this long. */
  replacementSuppressCapMs: 24 * HOUR,
  /** The recovery index releases a baseline claim with no dispatch resolution after this long (J). */
  // Rounds 10 and 11, Cross-Machine Coherence: the FALLBACK handover wait. Round 11 decides the handover by evidence (the
  // previous holder's last trust-journal entry applied here); only where no evidence source exists (trust records do not
  // replicate; round 14: no peer known with a source is pending, not this timer) is no description dispatch admitted for
  // this long after this machine began holding the epoch (its lease acquisition time). Basis: the forwarded admission
  // deadline plus margin. Round 14: an unproven gap, not a bound; the readback's conflict report is the backstop.
  baselineHandoverMs: 2 * MINUTE,
  // Round 14, independent review (dead predecessor): where handover evidence exists but the machines it waits on stop
  // exchanging, a request kept as handover-pending is raised to the Chief of Staff once nothing has been heard from them
  // for this many journal sync intervals (handoverSyncIntervalMs each). Never dispatched on that account: it stays kept,
  // and the re-invocation still runs once the evidence arrives. Basis: ten missed 30-second exchanges (5 minutes) is well
  // past a restart or a brief network drop, and short against the owner's day.
  handoverUnreachableSyncIntervals: 10,
  // The journal exchange cadence the bound above counts in: the server's peer-presence tick (30 s), which carries every
  // journal delta exchange.
  handoverSyncIntervalMs: 30_000,
  // Round 10, Bounded Blast Radius: parts in one split, checked right after the size-capped body is parsed (round 7 removed
  // the old ceiling of 20 as a judgment cap; this one is an HTTP-layer blast-radius bound set well above any real split).
  // Basis: each part is its own owner card; the body cap already limits the bytes. An operator may set any count.
  splitMaxParts: 100,
  baselineClaimTimeoutMs: 10 * MINUTE,
  // Readiness (section 6).
  readinessCheckMs: 15 * MINUTE,
  readinessHeartbeatMs: 6 * HOUR,
  readinessFreshMs: 7 * HOUR,
  readinessDegradeRepeatMs: 25 * MINUTE,
  readinessFutureSkewMs: 5 * MINUTE,
  readinessBackoffCapMs: 24 * HOUR,
  readinessBreakerFailures: 5,
  readinessMaxReposPerPass: 10,
  // Canary (section 6). Every canary budget, the daily write runs included, is a tunable default here.
  canaryCadenceMs: 24 * HOUR,
  canaryGraceMs: 6 * HOUR,
  canaryFutureSkewMs: 5 * MINUTE,
  canaryBreakerFailures: 3,
  canaryBackoffStartMs: 1 * HOUR,
  canaryBackoffCapMs: 24 * HOUR,
  canaryMaxProbesPerDay: 12,
  canarySettleCapMs: 2 * HOUR,
  canaryHalfOpenMs: 30 * MINUTE,
  canaryPullTimeoutMs: 3_000,
  // Round 9: derived from the status producer's largest answer, {repository, latest}: `latest` is one canary journal record,
  // which can never exceed JOURNAL_ENTRY_BYTES, and the wrapper is under 1 KB; 4 KB headroom.
  canaryPullMaxBytes: JOURNAL_ENTRY_BYTES + 4 * 1024,
  canaryPullEveryMs: 15 * MINUTE,
  // Open requests one person sees at a time (AccountPathService). A soft display budget: a description request past it is
  // kept and sent by the server when one is answered or expires (waiting drain), never refused.
  openRequestCap: 3,
  // Canary write runs per repository per rolling day (section 6). A soft budget: a run past it waits for the rolling day
  // (decision `wait`, with the time). A failing connector is stopped by the write breaker, not by this count.
  canaryMaxRunsPerDay: 3,
  // The canary's write breaker (section 6, Capacity Safety): consecutive full runs failed at the connector's write
  // (dispatch or readback) before every write run stops, half-open included, until a readback match or an operator reset.
  canaryWriteBreakerFailures: 3,
  // Round 9, convergence: failed fenced trials (one each after a corroborating probe) before the write breaker latches until
  // a reset or a readback match of a non-canary write; probes then admit no further trial.
  canaryWriteTrialMax: 2,
  // Readback (section 4; round 8): deferred reads after the give-up mark when the provider answers with Retry-After. Reads
  // only, never a write; GitHub sets their pace: each is scheduled at the provider's stated time, as many as GitHub asks
  // for, while that time is within this budget past the mark. Past it the result is `unknown`, which reaches the Chief.
  // Round 9, Accepted Intake Must Drain (through dispatch): an approved kept or split edit is made by the asking session's
  // connector, so the server re-invokes that session: first once the approval is reinvokeAfterMs old (a live caller makes
  // it first), then with doubling waits from reinvokeBackoffMs, at most reinvokeMaxAttempts times, then the Chief.
  reinvokeAfterMs: 2 * MINUTE,
  reinvokeBackoffMs: 10 * MINUTE,
  reinvokeMaxAttempts: 3,
  // Round 9, Close the Loop under restart loops: a re-issued Chief capability already delivered stays usable (its sha256 is
  // durable) for chiefReissueValidMs, so no new one is minted meanwhile; none is minted within chiefReissueBackoffMs of the
  // last attempt; and at most chiefReissueMaxPerPass are minted and delivered per 30-second pass.
  chiefReissueValidMs: 7 * 24 * HOUR,
  chiefReissueBackoffMs: HOUR,
  chiefReissueMaxPerPass: 10,
  readbackReadBudgetMs: 24 * HOUR,
  // Kept requests (section 3, rounds 7 and 8): each has its own bounded retry, waitingRetryStartMs doubling to
  // waitingRetryCapMs. After waitingMaxAttempts failed reads, or waitingQueueMaxMs with the queue still full, the request
  // PAUSES at the cap and the Chief is told once; it is retired only by a decision (retireWaiting), never by a clock.
  waitingRetryStartMs: 1 * MINUTE,
  waitingRetryCapMs: 30 * MINUTE,
  waitingMaxAttempts: 10,
  waitingQueueMaxMs: 7 * DAY,
  // Rounds 8 and 9, Bounded Blast Radius: the open kept requests, all durable journal records whose bodies the store also
  // folds into memory, are bounded in body bytes and in count; past either, a new request is refused (`waiting-full`).
  // Derived from the measured trust-journal budget: the open bodies may take at most half of one live trust-journal file
  // (TRUST_JOURNAL_FILE_BYTES / 2 = 4 MiB), so they never crowd out the authority records in the same file or the fold;
  // the count is that budget in records at the journal's largest entry (4 MiB / 80 KB = 51).
  waitingMaxBytes: TRUST_JOURNAL_FILE_BYTES / 2,
  waitingMaxCount: Math.floor(TRUST_JOURNAL_FILE_BYTES / 2 / JOURNAL_ENTRY_BYTES),
  // Round 8, No Unbounded Loops: consecutive failed journal writes in one drain open the drain's breaker, which pauses the
  // drain for waitingRetryCapMs; a later successful write closes it.
  waitingWriteBreakerFailures: 5,
  // Suspicion reader (section 5): its own budget, pull requests read per pass (the readback pass runs every 30 seconds).
  // 10 per pass is at most 1,200 reads an hour, under a quarter of GitHub's 5,000-request hourly REST limit for an
  // authenticated token, leaving the rest for readback and readiness. Pull requests past it are listed and carried.
  suspicionMaxPrsPerPass: 10,
  // Fixture pull backoff and breaker (section 6): after a failed pull the next waits canaryPullBackoffStartMs, doubling
  // to canaryPullBackoffCapMs; after canaryPullBreakerFailures consecutive failures the breaker opens for
  // canaryPullBreakerOpenMs, then one half-open pull decides.
  canaryPullBackoffStartMs: 15 * MINUTE,
  canaryPullBackoffCapMs: 6 * HOUR,
  canaryPullBreakerFailures: 5,
  canaryPullBreakerOpenMs: 24 * HOUR,
  // Opaque raw edits (section 5): a suspicion readback runs this long after an opaque edit is recorded.
  suspicionReadbackDelayMs: 1 * MINUTE,
  // Graduation (Maturation plan, decision 18): waivable defaults. The two reviewers may graduate below them only with a
  // stated reason recorded beside their verdicts; the case coverage itself is not waivable.
  graduationDayMinimum: 3,
  graduationMatchCount: 5,
} as const;

export type PrDescriptionTuningName = keyof typeof PR_DESCRIPTION_TUNING_DEFAULTS;
export interface PrDescriptionTuningValue { name: PrDescriptionTuningName; value: number; source: 'default' | 'config'; floor: false; heldAtBound?: number }

/**
 * Ceilings on an operator override, only where a measured outside budget sets one (round 7). A configured value above its
 * ceiling is held at it (the basis row carries `heldAtBound`).
 * - readbackMaxConcurrent: GitHub documents a secondary rate limit of no more than 100 concurrent requests across its REST
 *   and GraphQL APIs for one token; the reader never takes more than that.
 * Every other tunable has no ceiling: past it work waits (a soft budget), or the number only paces reads whose real limit
 * is the provider's own (GitHub answers 403/429 with Retry-After, which every reader here honours and backs off on).
 */
export const PR_DESCRIPTION_TUNING_BOUNDS: Partial<Record<PrDescriptionTuningName, number>> = {
  readbackMaxConcurrent: 100,
};

const COUNTS = new Set<PrDescriptionTuningName>(['deliveryReserveSamples', 'readbackMaxRetries', 'readbackMaxConcurrent', 'readbackRepairTries',
  'readinessBreakerFailures', 'readinessMaxReposPerPass', 'canaryBreakerFailures', 'canaryMaxProbesPerDay', 'canaryPullMaxBytes', 'graduationDayMinimum', 'graduationMatchCount',
  'openRequestCap', 'canaryMaxRunsPerDay', 'canaryWriteBreakerFailures', 'canaryPullBreakerFailures', 'waitingMaxAttempts', 'suspicionMaxPrsPerPass',
  'waitingMaxCount', 'waitingMaxBytes', 'waitingWriteBreakerFailures', 'reinvokeMaxAttempts', 'canaryWriteTrialMax', 'chiefReissueMaxPerPass', 'splitMaxParts', 'handoverUnreachableSyncIntervals']);
const RATIOS = new Set<PrDescriptionTuningName>(['deliveryReserveAlpha', 'deliveryReserveDeadlineShare']);

/** Whether a configured value is usable for this name. Pure. */
export function validTuningValue(name: PrDescriptionTuningName, v: unknown): v is number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return false;
  if (COUNTS.has(name) && !Number.isInteger(v)) return false;
  if (RATIOS.has(name) && v > 1) return false;
  return true;
}

/** Resolves one tunable from a runtime config object. Pure. */
export function resolveTuning(config: Record<string, unknown> | undefined | null, name: PrDescriptionTuningName): PrDescriptionTuningValue {
  const tj = config?.trustJourney as { prDescription?: { tuning?: Record<string, unknown> } } | undefined;
  const v = tj?.prDescription?.tuning?.[name];
  if (validTuningValue(name, v)) {
    const bound = PR_DESCRIPTION_TUNING_BOUNDS[name];
    if (bound !== undefined && v > bound) return { name, value: bound, source: 'config', floor: false, heldAtBound: bound };
    return { name, value: v, source: 'config', floor: false };
  }
  return { name, value: PR_DESCRIPTION_TUNING_DEFAULTS[name], source: 'default', floor: false };
}

type ConfigSource = () => Record<string, unknown> | undefined | null;
let source: ConfigSource | null = null;
let logger: ((event: string, detail: Record<string, unknown>) => void) | null = null;
const lastLogged = new Map<PrDescriptionTuningName, number>();

/**
 * Binds the process's config source (the server's live config) and the override log. Called once at boot; a test may call
 * it with its own source and `null` afterwards to reset.
 */
export function bindPrDescriptionTuning(cfg: ConfigSource | null, log?: (event: string, detail: Record<string, unknown>) => void): void {
  source = cfg;
  logger = log ?? null;
  lastLogged.clear();
}

/** The current value of a tunable, with its source. An override is logged once per value. */
export function tuning(name: PrDescriptionTuningName): PrDescriptionTuningValue {
  let cfg: Record<string, unknown> | undefined | null = null;
  try { cfg = source ? source() : null; } catch { cfg = null; } // @silent-fallback-ok: an unreadable config uses the default
  const r = resolveTuning(cfg, name);
  if (r.source === 'config' && lastLogged.get(name) !== r.value) {
    lastLogged.set(name, r.value);
    logger?.('pr-description-tuning-override', { name, value: r.value, source: `trustJourney.prDescription.tuning.${name}`, ...(r.heldAtBound !== undefined ? { heldAtBound: r.heldAtBound } : {}) });
  }
  return r;
}

/** The current value of a tunable. */
export function tuned(name: PrDescriptionTuningName): number { return tuning(name).value; }

/**
 * Round 8, Judgment Within Floors: the kept requests a person has decided to retire, by waitId, read live from
 * `trustJourney.prDescription.retireWaiting` in the same config the tunables come from. Retirement is that decision
 * (the owner's, or the Chief of Staff's on the owner's behalf), never a clock. Anything that is not a string is ignored.
 */
export function retiredWaitingIds(): Set<string> {
  let cfg: Record<string, unknown> | undefined | null = null;
  try { cfg = source?.() ?? null; } catch { cfg = null; }
  const list = ((cfg?.trustJourney as { prDescription?: { retireWaiting?: unknown } } | undefined)?.prDescription?.retireWaiting);
  return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
}

/**
 * Round 10: the operator's (or the Chief's) resume time for paused kept requests, `trustJourney.prDescription.resumeWaitingAt`
 * (an ISO time): a request paused before it is read again. 0 when unset.
 */
export function waitingResumeAtMs(): number {
  let cfg: Record<string, unknown> | undefined | null = null;
  try { cfg = source?.() ?? null; } catch { cfg = null; }
  const v = ((cfg?.trustJourney as { prDescription?: { resumeWaitingAt?: unknown } } | undefined)?.prDescription?.resumeWaitingAt);
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : 0;
}

/** Open requests one person may have at a time: a tunable default (3), taken as configured (round 7: no ceiling). */
export function openRequestCap(): number { return tuned('openRequestCap'); }

/** Every tunable with its value and source: the basis rows (each says `default` or `config`, and `floor: false`). */
export function tuningBasis(): PrDescriptionTuningValue[] {
  return (Object.keys(PR_DESCRIPTION_TUNING_DEFAULTS) as PrDescriptionTuningName[]).map((n) => tuning(n));
}

/**
 * Graduation's two numeric thresholds (decision 18): days with the guard on and cards approved with readback `match`.
 * Both are waivable defaults: below either, the reviewers may still graduate, but only with a stated reason, which is
 * returned so it is recorded with the verdict. The case coverage is checked by the reviewers, not here, and is not
 * waivable. Pure apart from reading the tunables.
 */
export function graduationThresholds(i: { daysOn: number; matches: number; waiverReason?: string }):
  { ok: true; waived: false } | { ok: true; waived: true; reason: string; below: string[] } | { ok: false; below: string[] } {
  const below: string[] = [];
  if (!(i.daysOn >= tuned('graduationDayMinimum'))) below.push(`fewer than ${tuned('graduationDayMinimum')} days with the guard on`);
  if (!(i.matches >= tuned('graduationMatchCount'))) below.push(`fewer than ${tuned('graduationMatchCount')} cards approved with readback match`);
  if (!below.length) return { ok: true, waived: false };
  const reason = typeof i.waiverReason === 'string' ? i.waiverReason.trim() : '';
  return reason ? { ok: true, waived: true, reason, below } : { ok: false, below };
}

/**
 * One graduation case's evidence (decision 18). A case is shown by a record from the development agent (`live`), or, when
 * the event never occurs in development, by equivalent fixture evidence (`fixture`): a fixture record, the reason the
 * event does not occur in development, and BOTH reviewers' independent judgments that the fixture is equivalent. One
 * reviewer's judgment, a missing reason, or a missing fixture record does not count. The live proof that the route works
 * at all is not waivable: at least one case must be live. Pure.
 */
export interface GraduationCaseEvidence {
  case: string;
  live?: { recordKey: string };
  fixture?: { recordKey: string; neverInDevelopmentReason: string; equivalentPerReviewer: { reviewer: string; equivalent: boolean; reason: string }[] };
}
export function graduationCaseCoverage(required: string[], evidence: GraduationCaseEvidence[]):
  { ok: true; fixtureCases: string[] } | { ok: false; missing: string[]; fixtureRefused: { case: string; why: string }[] } {
  const missing: string[] = [];
  const fixtureRefused: { case: string; why: string }[] = [];
  const fixtureCases: string[] = [];
  let anyLive = false;
  for (const c of required) {
    const e = evidence.find((x) => x.case === c);
    if (e?.live?.recordKey) { anyLive = true; continue; }
    const f = e?.fixture;
    if (!f) { missing.push(c); continue; }
    const why = !f.recordKey ? 'no fixture record'
      : !f.neverInDevelopmentReason?.trim() ? 'no reason the event never occurs in development'
      : new Set(f.equivalentPerReviewer.filter((r) => r.equivalent && r.reason?.trim()).map((r) => r.reviewer)).size < 2 ? 'not judged equivalent by both reviewers'
      : '';
    if (why) { fixtureRefused.push({ case: c, why }); missing.push(c); continue; }
    fixtureCases.push(c);
  }
  if (!anyLive && required.length) missing.push('at least one case from the development agent');
  return missing.length ? { ok: false, missing, fixtureRefused } : { ok: true, fixtureCases };
}
