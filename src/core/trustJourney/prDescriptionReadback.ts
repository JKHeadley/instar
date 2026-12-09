/**
 * Readback of pull request description edits that went through a card (
 * docs/specs/pr-description-route.md section 4).
 *
 * Server-side only: no hook and no callback, so it works the same in every framework and a session cannot
 * forge it. For each dispatched description edit with no readback yet, the lease holder reads the live
 * body at 1, 5 and 15 minutes after dispatch:
 *  - the new body's hash: `match`, and it stops;
 *  - at 15 minutes, still the old body: `previous-text`; a small one-action edit (no old hash) that does not
 *    read back: `not-matched`; any other body: `mismatch`;
 *  - a failed read retries at most 6 times, delays doubling from 30 s (or Retry-After when longer); when
 *    Retry-After points past the give-up mark, a deferred read at the provider's stated time, for as many as GitHub asks,
 *    while that time is within `readbackReadBudgetMs` of the mark (round 8). Each is a read only, never a write; each is a durable
 *    `pr-description-readback-pending` record that keeps its date across a restart. When the budget is spent: `unknown`.
 * Self-heal before notify (decision 7): before a non-match result is recorded, a bounded repair re-reads the body
 * up to 3 times with backoff (1, 2, then 4 minutes), never past 45 minutes after dispatch; a re-read that finds the
 * approved text records `match`. Only a result the repair could not heal is recorded.
 * A `match` proves the approved bytes are present on the pull request. It does not establish who wrote them.
 * Closure capabilities: the calling session's was minted when its card was proposed and returned only in the answer to
 * its own HTTP request (only the sha256 is stored, copied onto the readback record here); the Chief of Staff's is minted
 * with the result and delivered privately to the Chief's own session. Nothing is ever sent to a session by name. The
 * calling session sees its result on the results route by presenting its capability.
 * A result reaches the Chief when still open an hour after it was recorded, at once when no caller capability exists, and
 * at the latest 24 hours after it was recorded. Only a linked replacement card (the same baseline, naming this result's
 * approvalId in `replaces`) that is open, or dispatched and not yet read back, holds the escalation, and never past those
 * 24 hours. A later `match` closes this result only when it is that linked replacement, and the closure says so
 * (`closedVia: linked-replacement`, `replacedBy`). A result is otherwise closed with a reason only by presenting one of
 * its two closure capabilities. A closure stops the alert, but closed mismatch, not-matched and unknown results are still
 * listed in the next hourly item. At most 4 reads run at once, fewer after GitHub rate-limits us (decision 6). It never
 * restores a body (R5). What is pending is rebuilt from the records, at boot and on lease acquisition. Every number here
 * is a tunable default (prDescriptionTuning.ts).
 *
 * Self-action brakes (Capacity Safety; registered as `pr-description-readback` in
 * src/testing/selfActionRegistry.ts, which drives the pure functions below):
 *  - reads: at most one per approval per pass, never before 1 minute after dispatch, and a failed read
 *    past 30 minutes after dispatch is final (`unknown`). The repair adds at most 3 reads and ends 45 minutes
 *    after dispatch. Both limits are keyed to the durable dispatch time, so a restart (which forgets the retry
 *    and repair counters) cannot extend them.
 *  - notices: each result is posted to its caller once (when recorded) and raised to the Chief once; a
 *    result raised, and a closure listed, are kept in a ledger that survives a restart.
 *
 * @self-action-controller: pr-description-readback
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { PrDescriptionClosureRecord, PrDescriptionRawEditRecord, PrDescriptionReadable, PrDescriptionReadbackResult, TrustJourneyStore } from './TrustJourneyStore.js';
import { bodySha, type LiveRead } from './prDescriptionDiff.js';
import { featureEvidence } from '../../monitoring/FeatureEvidenceLog.js';
import { tuned, PR_DESCRIPTION_TUNING_DEFAULTS } from './prDescriptionTuning.js';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
export const READBACK_POINTS_MS = [PR_DESCRIPTION_TUNING_DEFAULTS.readbackPoint1Ms, PR_DESCRIPTION_TUNING_DEFAULTS.readbackPoint2Ms, PR_DESCRIPTION_TUNING_DEFAULTS.readbackPoint3Ms] as const;
export const READBACK_GIVE_UP_MS = PR_DESCRIPTION_TUNING_DEFAULTS.readbackGiveUpMs;
export const READBACK_MAX_RETRIES = PR_DESCRIPTION_TUNING_DEFAULTS.readbackMaxRetries;
/**
 * Simultaneous reads: a ceiling of 4, chosen (decision 6), revisited when 30 rebuilds of more than 20 pending reads have
 * been observed. A pass in which GitHub answers 429 or a secondary rate limit halves it, down to 1; it grows back by one
 * after each 10 minutes without a rate-limited read.
 */
export const READBACK_MAX_CONCURRENT = PR_DESCRIPTION_TUNING_DEFAULTS.readbackMaxConcurrent;
export const READBACK_MIN_CONCURRENT = 1;
export const READBACK_CONCURRENCY_REGROW_MS = PR_DESCRIPTION_TUNING_DEFAULTS.readbackConcurrencyRegrowMs;
/** The bounded repair before a non-match result is recorded (decision 7): up to 3 re-reads, backoff 1, 2, 4 minutes. */
export const READBACK_REPAIR_TRIES = PR_DESCRIPTION_TUNING_DEFAULTS.readbackRepairTries;
export const READBACK_REPAIR_BACKOFF_START_MS = PR_DESCRIPTION_TUNING_DEFAULTS.readbackRepairBackoffStartMs;
/** The repair never runs past this long after the durable dispatch time. */
export const READBACK_REPAIR_DEADLINE_MS = PR_DESCRIPTION_TUNING_DEFAULTS.readbackRepairDeadlineMs;
/** The tunable readback points, in order (defaults 1, 5 and 15 minutes). */
export function readbackPoints(): number[] { return [tuned('readbackPoint1Ms'), tuned('readbackPoint2Ms'), tuned('readbackPoint3Ms')]; }
const READ_DEADLINE_MS = 10 * SECOND;
/** Results older than this are not rebuilt into the self-heal queue at boot. */
const REBUILD_WINDOW_MS = 24 * HOUR;

/**
 * How long a CLOSED result stays on the Chief of Staff's results list after its closure (section 4, decision 8): 7 days,
 * so a closure stays auditable for a week, past the 24-hour cap on an open result and the hourly item that listed it once.
 * An unresolved result is listed whatever its age. Chosen; revisit when 20 closures are recorded.
 */
export const RESULTS_LIST_WINDOW_MS = PR_DESCRIPTION_TUNING_DEFAULTS.resultsListWindowMs;

/** One non-match readback result as the Chief's list shows it: never a capability or its hash. */
export interface ReadbackResultRow {
  approvalId: string;
  repository: string;
  prNumber: number;
  result: Exclude<PrDescriptionReadbackResult, 'match'>;
  at: string;
  state: 'open' | 'closed';
  /** The closure record, for a closed result: which delivery's capability closed it, why, and when. */
  closure?: { closedVia: PrDescriptionClosureRecord['closedVia']; reason: PrDescriptionClosureRecord['reason']; at: string };
}

/**
 * The Chief of Staff's list of readback results (section 4, decision 8, Close the Loop): every unresolved non-match
 * result, whatever its age, and every closed one whose closure is within the window, with its closure record, newest
 * first. A result leaves the list only by a deliberate closure, and its closure stays listed for the window. Pure over
 * the store.
 */
/** Round 7: one page of a results list. `cursor` is the count of rows already returned; `limit` is clamped to 1..200. Pure. */
export function readbackResultsPage<T>(rows: readonly T[], cursor: unknown, limit: unknown): { rows: T[]; next: string | null } {
  const start = typeof cursor === 'string' && /^\d{1,9}$/.test(cursor) ? Number(cursor) : 0;
  const n = typeof limit === 'string' && /^\d{1,4}$/.test(limit) ? Math.min(200, Math.max(1, Number(limit))) : 50;
  const page = rows.slice(start, start + n);
  return { rows: page, next: start + n < rows.length ? String(start + n) : null };
}

export function readbackResultsList(store: TrustJourneyStore, nowMs: number, windowMs: number = tuned('resultsListWindowMs'),
  /** Section 4 (H): only these results; absent lists every result (the Chief of Staff's capability was presented). */
  only?: (approvalId: string) => boolean,
  /** Round 7: these results' closed rows are listed whatever their age (a capability holder reading its own history). */
  history?: (approvalId: string) => boolean): { windowMs: number; open: ReadbackResultRow[]; closed: ReadbackResultRow[] } {
  const inWindow = (iso: string | undefined) => { const t = iso ? Date.parse(iso) : NaN; return Number.isFinite(t) && nowMs - t <= windowMs; };
  const open: ReadbackResultRow[] = [];
  const closed: ReadbackResultRow[] = [];
  for (const rb of store.allReadbacks()) {
    if (rb.result === 'match') continue;
    if (only && !only(rb.approvalId)) continue;
    const c = store.closure(rb.approvalId);
    if (c && !inWindow(c.at) && !history?.(rb.approvalId)) continue;
    const row: ReadbackResultRow = { approvalId: rb.approvalId, repository: rb.repository, prNumber: rb.prNumber, result: rb.result as ReadbackResultRow['result'], at: rb.at, state: c ? 'closed' : 'open',
      ...(c ? { closure: { closedVia: c.closedVia, reason: c.reason, at: c.at } } : {}) };
    (c ? closed : open).push(row);
  }
  const newest = (a: ReadbackResultRow, b: ReadbackResultRow) => (b.closure?.at ?? b.at).localeCompare(a.closure?.at ?? a.at);
  return { windowMs, open: open.sort(newest), closed: closed.sort(newest) };
}

/**
 * Section 4 (H, round 6 Team): which results a request may see. A closure capability reads only the result it was issued
 * for: a caller capability its own result, a Chief of Staff capability (first or re-issued) the one result it was minted
 * with. A capability never widens to other results, repositories or callers; a wider view is not served on a capability
 * at all and would need the owner's signed team record (the route refuses `scope=all`). No capability sees nothing.
 * Compared by sha256 in constant time. Round 7: no count cap; the request's own size is the budget (Node's HTTP header
 * limit, 16 KB by default, about 490 capabilities; a larger header is refused by Node itself with 431). Pure over the store.
 */
export function readbackResultsVisibleTo(store: TrustJourneyStore, capabilities: readonly unknown[]): { all: false; approvalIds: Set<string> } {
  const shas = capabilities.filter((c): c is string => typeof c === 'string' && c.length > 0 && c.length <= 200).map((c) => closureCapabilitySha(c));
  const approvalIds = new Set<string>();
  if (!shas.length) return { all: false, approvalIds };
  for (const rb of store.allReadbacks()) {
    const issued = [rb.callerCapabilitySha, rb.chiefCapabilitySha, ...store.chiefReissueShas(rb.approvalId)].filter((x): x is string => !!x);
    if (issued.some((stored) => shas.some((sha) => shaEqual(sha, stored)))) approvalIds.add(rb.approvalId);
  }
  return { all: false, approvalIds };
}

/** Where one approval's reads stand (the in-memory part; the dispatch time is durable). */
export interface ReadbackReadState {
  /** The highest readback point (0, 1, 2) already read without a match; -1 when none. */
  passed: number;
  /** Not before this time: a retry after a failed read. */
  retryAt?: number;
  /** The one final read a Retry-After past the 30-minute mark asked for. */
  finalReadAt?: number;
}

/** The readback point (0, 1 or 2) an age has reached, or -1 before the first. */
export function readbackPointReached(ageMs: number): number {
  let reached = -1;
  readbackPoints().forEach((p, i) => { if (ageMs >= p) reached = i; });
  return reached;
}

/** Is a read of this approval due now? Pure: the self-action registry drives it. */
export function readbackReadDue(state: ReadbackReadState, dispatchedAtMs: number, nowMs: number): boolean {
  const age = nowMs - dispatchedAtMs;
  if (!Number.isFinite(age) || age < (readbackPoints()[0] as number)) return false;
  if (state.finalReadAt !== undefined) return nowMs >= state.finalReadAt;
  if (state.retryAt !== undefined) return nowMs >= state.retryAt;
  return readbackPointReached(age) > state.passed;
}

/**
 * Round 9: the hard outer bound on a provider-directed read after the give-up mark. Not tunable. Basis: while a dispatch's
 * readback is unsettled, no new card is proposed against that pull request's held baseline (section 3), so this is the
 * longest the description route of one pull request may stay waiting on GitHub; it equals the card lifetime the owner
 * already accepts for a kept request in a full queue (waitingQueueMaxMs, 7 days). Past it the result is `unknown`.
 */
export const READBACK_OUTER_BOUND_MS = 7 * 24 * 3_600_000;

/**
 * What follows a failed read. Pure: the self-action registry drives it. `failures` counts this one; `final` means this read
 * was itself a deferred read. Past the mark, every provider Retry-After gets a deferred read scheduled at the provider's
 * stated time, as long as that time is within `readbackReadBudgetMs` of the mark (round 8: no count cuts a
 * provider-directed read; GitHub sets the pace and the time budget bounds it). Round 9: a Retry-After pointing past that
 * budget still gets ONE durable read at its stated time, rather than `unknown`, if the time is within the hard outer bound
 * (READBACK_OUTER_BOUND_MS after the mark); a read that itself runs past the budget gets no further deferral. A deferred
 * read is a read only; nothing here ever writes the description. Otherwise `unknown`.
 */
export function readbackAfterFailedRead(i: { failures: number; dispatchedAtMs: number; nowMs: number; final: boolean; retryAfterMs?: number }):
  { action: 'unknown' } | { action: 'retry'; atMs: number } | { action: 'final'; atMs: number } {
  const giveUp = i.dispatchedAtMs + tuned('readbackGiveUpMs');
  const budgetEnd = giveUp + tuned('readbackReadBudgetMs');
  // Within the budget: every provider-directed read. Past it: one more, only from a read that ran inside the budget, and
  // never past the outer bound.
  const deferredAllowed = (atMs: number) => atMs <= budgetEnd || (i.nowMs <= budgetEnd && atMs <= giveUp + READBACK_OUTER_BOUND_MS);
  if (i.final || i.nowMs >= giveUp) {
    if (i.retryAfterMs && deferredAllowed(i.nowMs + i.retryAfterMs)) return { action: 'final', atMs: i.nowMs + i.retryAfterMs };
    return { action: 'unknown' };
  }
  if (i.failures > tuned('readbackMaxRetries')) return { action: 'unknown' };
  const next = i.nowMs + Math.max(tuned('readbackRetryBackoffStartMs') * 2 ** (i.failures - 1), i.retryAfterMs ?? 0);
  if (next <= giveUp) return { action: 'retry', atMs: next };
  // Past the 30-minute mark: when Retry-After asks for it, a deferred read at that time within the read budget (the caller
  // records it durably as a pending read; no new write is made). Otherwise one at the mark.
  if (i.retryAfterMs && i.nowMs + i.retryAfterMs > giveUp) return deferredAllowed(i.nowMs + i.retryAfterMs) ? { action: 'final', atMs: i.nowMs + i.retryAfterMs } : { action: 'unknown' };
  return { action: 'retry', atMs: giveUp };
}

/**
 * The bounded repair before a non-match result is recorded (decision 7, Self-Heal Before Notify). `triesDone` counts the
 * repair re-reads already made (0 when the result is first found). Record once 3 re-reads failed to heal it or once 45
 * minutes have passed since the durable dispatch time; otherwise re-read after 1, 2, then 4 minutes. Pure.
 */
export function readbackRepairNext(i: { triesDone: number; dispatchedAtMs: number; nowMs: number }): { action: 'record' } | { action: 'retry'; atMs: number } {
  if (i.triesDone >= tuned('readbackRepairTries') || !Number.isFinite(i.dispatchedAtMs) || i.nowMs >= i.dispatchedAtMs + tuned('readbackRepairDeadlineMs')) return { action: 'record' };
  return { action: 'retry', atMs: i.nowMs + tuned('readbackRepairBackoffStartMs') * 2 ** i.triesDone };
}

/**
 * The simultaneous-read limit for the next pass (decision 6). A pass with a rate-limited read (429 or a secondary rate
 * limit) halves it, never below 1; after 10 minutes without one it grows back by one, never above 4. Pure.
 */
export function nextReadbackConcurrency(i: { current: number; rateLimitedThisPass: boolean; msSinceLastRateLimit: number }): number {
  const max = tuned('readbackMaxConcurrent');
  const cur = Math.min(max, Math.max(READBACK_MIN_CONCURRENT, Math.floor(i.current) || READBACK_MIN_CONCURRENT));
  if (i.rateLimitedThisPass) return Math.max(READBACK_MIN_CONCURRENT, Math.floor(cur / 2));
  if (i.msSinceLastRateLimit >= tuned('readbackConcurrencyRegrowMs')) return Math.min(max, cur + 1);
  return cur;
}

/**
 * An open result's escalation to the Chief (decision 7). At the latest 24 hours after the result was recorded, whatever
 * else holds: the cap is checked first. Otherwise a linked replacement card (same baseline, naming this result) that is
 * progressing restarts the hour instead; else at once when no caller capability exists, else an hour after the result
 * (or after the last progress). Pure; the hour and the cap are tunable defaults.
 */
export function readbackChiefStep(o: { sinceMs: number; deliveredAtMs: number; noCaller: boolean }, nowMs: number, replacementProgressing: boolean): 'wait' | 'restart' | 'raise' {
  if (nowMs - o.deliveredAtMs >= tuned('replacementSuppressCapMs')) return 'raise';
  if (replacementProgressing) return 'restart';
  if (o.noCaller) return 'raise';
  if (nowMs - o.sinceMs < tuned('chiefEscalationMs')) return 'wait';
  return 'raise';
}

/** Which results were raised to the Chief and which closures were listed: kept across a restart. */
export interface ReadbackNoticeLedger {
  has(key: string): boolean;
  add(key: string): void;
}

export type ClosureReason = PrDescriptionClosureRecord['reason'];
export const CLOSURE_REASONS: readonly ClosureReason[] = ['superseded-by-person', 'no-longer-wanted', 'made-again'];

/** Which delivery's capability closed a result: the one sent privately to the calling session, or the Chief of Staff's private one. */
export type ClosedVia = PrDescriptionClosureRecord['closedVia'];

/** sha256 (hex) of a closure capability. Only this is ever stored. */
export function closureCapabilitySha(capability: string): string {
  return createHash('sha256').update(capability, 'utf8').digest('hex');
}

/** One result's two closure capabilities (128 random bits each, hex) and their sha256s (a test helper; the server mints the caller's at proposal time). */
export interface ClosureCapabilities {
  caller: string;
  chief: string;
  callerSha: string;
  chiefSha: string;
}

/** Mints a result's two closure capabilities, one per delivery. The plain values live only in memory and in the two deliveries. */
export function mintClosureCapabilities(): ClosureCapabilities {
  const caller = randomBytes(16).toString('hex');
  const chief = randomBytes(16).toString('hex');
  return { caller, chief, callerSha: closureCapabilitySha(caller), chiefSha: closureCapabilitySha(chief) };
}

const SHA_HEX = /^[0-9a-f]{64}$/;

/** Masks anything shaped like a closure capability in a log detail, so an error that echoed a delivery never logs one. */
const maskCapabilities = (text: string): string => text.replace(/[0-9a-f]{32}/gi, '[capability]');

/** Constant-time comparison of two sha256 hex strings; false when either is not one. */
function shaEqual(a: string, b: unknown): boolean {
  if (typeof b !== 'string' || !SHA_HEX.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

/**
 * Which delivery a presented capability belongs to, or null (missing, malformed or wrong). Both stored
 * sha256s are always compared, in constant time, so the answer's timing does not say which one matched.
 * A name is never an input: sessions share one bearer token, so only the capability is authority. Pure.
 */
export function closureCapabilityMatch(capability: unknown, stored: { callerCapabilitySha?: string; chiefCapabilitySha?: string; reissuedChiefShas?: readonly string[] }): ClosedVia | null {
  if (typeof capability !== 'string' || capability.length === 0 || capability.length > 200) return null;
  const sha = closureCapabilitySha(capability);
  const caller = shaEqual(sha, stored.callerCapabilitySha);
  const chief = shaEqual(sha, stored.chiefCapabilitySha);
  // Every re-issued sha is compared too (no early exit), so timing does not say which matched.
  const reissued = (stored.reissuedChiefShas ?? []).map((x) => shaEqual(sha, x)).some(Boolean);
  return caller ? 'caller-session' : chief ? 'chief-item' : reissued ? 'chief-reissued' : null;
}

/**
 * Is a `made-again` closure verified (F3)? Only when a newer dispatch on the same pull request has its own
 * readback `match`, and that newer dispatch was made against the text this result last saw: its `oldBodySha`
 * (the live body read at its dispatch, which the dispatch binding requires to equal the live text) equals
 * this result's `observedSha`. The records hold `observedSha` on the failed readback and `oldBodySha` on the
 * newer dispatch, so those two are compared; nothing else records the live text at the newer dispatch.
 * A result with no `observedSha` (`unknown`) can never be verified as made again. Pure.
 */
/**
 * made-again closes a failed result only when a newer dispatch on the same pull request was made from the text the
 * failed readback observed (oldBodySha), wrote the SAME intended text as the failed dispatch (newBodySha), and read
 * back as `match` itself. So the text the person approved is what is live now. Pure (F3).
 */
export function madeAgainVerified(failed: { approvalId: string; at: string; observedSha?: string; newBodySha?: string },
  newerDispatches: ReadonlyArray<{ approvalId: string; at: string; oldBodySha: string; newBodySha: string }>, readbackResult: (approvalId: string) => PrDescriptionReadbackResult | null): boolean {
  if (!failed.observedSha || !failed.newBodySha) return false;
  return newerDispatches.some((x) => x.approvalId !== failed.approvalId && x.at > failed.at && x.oldBodySha === failed.observedSha
    && x.newBodySha === failed.newBodySha && readbackResult(x.approvalId) === 'match');
}

export interface ReadbackAttention {
  /** Stable for one hour's item, so later findings in that hour are added to it. */
  id: string;
  title: string;
  lines: string[];
}

export interface PrDescriptionReadbackDeps {
  store: TrustJourneyStore;
  holdsLease: () => boolean;
  read: (repository: string, prNumber: number, deadlineMs: number) => Promise<LiveRead>;
  /** Raises or updates the attention item in the Chief of Staff conversation. Its text never carries a capability. */
  raiseAttention: (item: ReadbackAttention) => Promise<void>;
  /**
   * Delivers the Chief of Staff's closure capability privately to the Chief of Staff's own session (the Chief's private
   * item), never in a topic. False (or absent) when it cannot be delivered.
   */
  deliverToChief?: (text: string) => Promise<boolean>;
  /** Called with every `match` this readback records or is told of (a server-carried split proposes its next part). */
  onMatch?: (approvalId: string) => Promise<unknown>;
  /**
   * Called with every terminal result this readback records or is told of, match or not (round 6, No Manual Work): a
   * request that waited on this approval's baseline is proposed by the server itself.
   */
  onSettled?: (approvalId: string) => Promise<unknown>;
  /**
   * Round 7, Accepted Intake Must Drain: the runtime's drain of kept requests, run on every pass so a kept request never
   * depends on another settlement. The requests it gave up on are raised in the Chief's item.
   */
  /** Round 8: proof that a baseline claim's claimant can no longer dispatch (the runtime's claimantGone); absent releases nothing. */
  claimantGone?: (claim: { approvalId: string; leaseEpoch: number; claimant?: string }) => 'epoch-moved' | 'process-restarted' | 'admission-ended' | null;
  drainWaiting?: () => Promise<{ gaveUp: Array<{ waitId: string; repository: string; prNumber: number; outcome: string }> }>;
  /**
   * Round 9/10: re-invokes the asking session for approved kept and split edits; `unreached` ones (with their stored body,
   * round 10) are delivered privately to the Chief's own session, never posted in a topic.
   */
  reinvokeApproved?: () => Promise<{ unreached: Array<{ approvalId: string; repository: string; prNumber: number; text: string }> }>;
  /**
   * Round 10, No Manual Work: pushes a recorded result to the calling session (the same owned-session delivery as the
   * re-invocation; true only when delivered to a session this machine owns now). The capability stays usable for pull.
   */
  deliverToCaller?: (session: string, text: string) => Promise<boolean>;
  /** Raised results and listed closures; a file on the server so a restart never repeats a notice. */
  noticeLedger?: ReadbackNoticeLedger;
  now?: () => number;
  log?: (event: string, detail: Record<string, unknown>) => void;
}

interface OpenResult {
  readable: PrDescriptionReadable;
  result: Exclude<PrDescriptionReadbackResult, 'match'>;
  observedSha?: string;
  /** When the hour to the Chief started; restarted whenever a replacement edit shows progress. */
  since: number;
  /** When the result was recorded; the 24-hour cap counts from here. */
  deliveredAt: number;
  /** No caller capability exists for this result: the Chief hears at once (a linked replacement may hold it). */
  noCaller: boolean;
  /** The Chief's closure capability, kept in memory only until it is delivered privately to the Chief (lost on a restart). */
  chiefCapability?: string;
  /** The capability is one the server re-issued after a restart (round 6, Close the Loop). */
  reissue?: boolean;
}

/** A non-match result found but not yet recorded: the bounded repair is re-reading it first (decision 7). */
interface Repair {
  tries: number;
  nextAt: number;
  result: Exclude<PrDescriptionReadbackResult, 'match'>;
  observedSha?: string;
}

const link = (x: { repository: string; prNumber: number }) => `https://github.com/${x.repository}/pull/${x.prNumber}`;
const short = (sha: string | null | undefined) => (sha ? sha.slice(0, 12) : 'none');
const WAIT_OUTCOME_WORDS: Record<string, string> = {
  // Round 8: paused, still kept and retried at the cap; the Chief decides whether to retire it (retireWaiting).
  'paused-baseline-unreadable': 'the description could not be read after every quick retry',
  'paused-no-read-access': 'the server has no access to read that pull request',
  'paused-queue-full': 'the person has had too many requests open for a whole card lifetime',
  // Terminal.
  'retired-by-decision': 'it was retired by a decision',
  'too-large': 'it was kept by an older version only in memory, and no copy of the text survives',
  'not-a-description-edit': 'it no longer named a description edit',
};
const VIA_WORDS: Record<ClosedVia, string> = { 'caller-session': "with the calling session's capability", 'chief-item': "with the Chief of Staff's private capability",
  'chief-reissued': "with the Chief of Staff's capability, re-issued by the server after a restart", 'linked-replacement': 'by its linked replacement edit, which read back as approved' };
const closedLine = (rb: { repository: string; prNumber: number; result: string }, via: ClosedVia | undefined, reason: string) =>
  `${link(rb)}: ${rb.result} closed ${via ? VIA_WORDS[via] : 'through an unrecorded delivery'} (${reason}).`;

export class PrDescriptionReadback {
  private readonly now: () => number;
  private passed = new Map<string, number>();
  private failures = new Map<string, number>();
  private retryAt = new Map<string, number>();
  /** A Retry-After past the 30-minute mark: the one final read is due then. */
  private finalReadAt = new Map<string, number>();
  /** Which scheduled retries were set by GitHub's Retry-After (decision 5: the canary waits on these). */
  private retryAfterSet = new Set<string>();
  private repairs = new Map<string, Repair>();
  private concurrency = tuned('readbackMaxConcurrent');
  private lastRateLimitAt = Number.NEGATIVE_INFINITY;
  private rateLimitedThisPass = false;
  private inFlight = new Set<string>();
  private open = new Map<string, OpenResult>();
  private closedLines: string[] = [];
  private running = false;
  private held = false;
  private attention: { openedAt: number; item: ReadbackAttention } | null = null;

  private readonly ledger: ReadbackNoticeLedger;
  /**
   * Re-issued Chief capabilities still to be recorded (rebuild is synchronous; the next pass writes them), with the private
   * delivery for a result that was already raised before the restart.
   */
  private lastSuspicionCarried: Array<{ rawEditId: string; repository: string; prNumber: number }> = [];
  private pendingReissues = new Map<string, { sha: string; deliver?: { readable: PrDescriptionReadable; capability: string } }>();
  /** Opaque raw edits whose suspicion readback is in flight. */
  private suspicionInFlight = new Set<string>();

  constructor(private readonly d: PrDescriptionReadbackDeps) {
    this.now = d.now ?? (() => Date.now());
    const mem = new Set<string>();
    this.ledger = d.noticeLedger ?? { has: (k) => mem.has(k), add: (k) => { mem.add(k); } };
  }

  /** One pass: due reads (at most 4 at once), then the self-heal deadlines and the closed-result listing. */
  async tick(): Promise<void> {
    const holds = this.d.holdsLease();
    if (holds && !this.held) this.rebuild(); // at boot and on lease acquisition
    this.held = holds;
    if (this.running || !holds) return;
    this.running = true;
    try {
      const due = this.d.store.pendingDescriptionReadbacks().filter((x) => this.isDue(x));
      this.rateLimitedThisPass = false;
      for (let i = 0; i < due.length; i += this.concurrency) {
        if (!this.d.holdsLease()) return;
        await Promise.all(due.slice(i, i + this.concurrency).map((x) => this.step(x)));
      }
      this.concurrency = nextReadbackConcurrency({ current: this.concurrency, rateLimitedThisPass: this.rateLimitedThisPass, msSinceLastRateLimit: this.now() - this.lastRateLimitAt });
      await this.deadlines();
      await this.releaseOrphanClaims();
      await this.suspicionPass();
      await this.drain();
    } finally {
      this.running = false;
    }
  }

  /** The simultaneous-read limit the next pass uses (decision 6). */
  currentConcurrency(): number { return this.concurrency; }

  /**
   * When this approval's next scheduled read is, and why, if the readback is still waiting: on GitHub's Retry-After, or
   * on the bounded repair. The canary's settle answers pending, not failed, while it waits (decision 5). A Retry-After
   * past the give-up mark is durable (a `pr-description-readback-pending` record), so it survives a restart.
   */
  nextReadAt(approvalId: string): { atMs: number; why: 'retry-after' | 'repair' } | null {
    const repair = this.repairs.get(approvalId);
    if (repair) return { atMs: repair.nextAt, why: 'repair' };
    const durable = this.d.store.readback(approvalId) ? null : this.d.store.readbackPending(approvalId);
    if (durable) return { atMs: Date.parse(durable.readAt), why: 'retry-after' };
    if (!this.retryAfterSet.has(approvalId)) return null;
    const at = this.finalReadAt.get(approvalId) ?? this.retryAt.get(approvalId);
    return at !== undefined ? { atMs: at, why: 'retry-after' } : null;
  }

  /** A readback recorded elsewhere (a dispatch-time read settling an earlier edit as `match`). */
  async notify(approvalId: string): Promise<void> {
    const rec = this.d.store.readback(approvalId);
    if (rec) await this.settled(approvalId);
    if (rec && rec.result === 'match') await this.matched(approvalId);
  }

  /** A `match`: close the result it is the linked replacement of, then let a split propose its next part. */
  /** Every terminal result: a request waiting on this baseline is proposed by the server (round 6, No Manual Work). */
  private async settled(approvalId: string): Promise<void> {
    try { await this.d.onSettled?.(approvalId); }
    catch (err) { this.d.log?.('pr-description-readback-on-settled-failed', { approvalId, error: maskCapabilities(err instanceof Error ? err.message : String(err)) }); } // @silent-fallback-ok: the waiting request stays recorded and is proposed on the next settlement on that pull request
  }

  /**
   * Section 5, Verify the State (round 6): an opaque raw edit (`unverified-raw-edit`, or a visible edit allowed under observe
 * mode, `observe-mode-allowed`) has no dispatch or target record, so
   * the ordinary readback never reads it. Each one gets a suspicion log (the raw-edit record and its degradation, written
   * by the route) plus this scheduled readback: once `suspicionReadbackDelayMs` has passed, the pull request is read and
   * its body compared with the last known body (the newest readback's observation, else the newest dispatch's baseline).
   * The outcome is recorded as `pr-description-suspicion-readback`: `unchanged`, `changed` (raised to the Chief),
   * `no-baseline` (nothing was ever read to compare with; raised too, as the edit cannot be checked) or `unreadable`. An
   * edit naming no pull request is checked on every pull request of that repository with a known body. The reader's
   * own budget is `suspicionMaxPrsPerPass` pull requests per pass; the rest are listed and carried (round 7). One read per edit and pull request, driven by durable records, so a restart
   * neither repeats nor loses it. Reads only; never a write.
   */
  private async suspicionPass(): Promise<void> {
    // Round 9: bounded work per pass (chiefReissueMaxPerPass); the rest wait for the next 30-second pass, oldest first.
    for (const [approvalId, r] of [...this.pendingReissues].slice(0, tuned('chiefReissueMaxPerPass'))) {
      this.pendingReissues.delete(approvalId);
      const w = await this.d.store.write('pr-description-chief-reissue', { approvalId, chiefCapabilitySha: r.sha, at: new Date(this.now()).toISOString() }, `tj:pr-description-chief-reissue:${approvalId}:${r.sha.slice(0, 16)}`);
      if (!w.ok) { this.d.log?.('pr-description-chief-reissue-not-recorded', { approvalId }); continue; }
      if (r.deliver && this.d.deliverToChief) {
        const x = r.deliver.readable;
        try {
          const ok = await this.d.deliverToChief(`${link(x)}: a restart lost the closure capability for the readback result of approval ${x.approvalId}: ${r.deliver.capability} is its re-issued capability. To withdraw the result by its id, use the readback resolve route with it. Keep it private: do not repeat it in a topic, a log or another message.`);
          if (ok) await this.d.store.write('pr-description-chief-reissue', { approvalId, chiefCapabilitySha: r.sha, outcome: 'delivered', at: new Date(this.now()).toISOString() }, `tj:pr-description-chief-reissue:${approvalId}:${r.sha.slice(0, 16)}:delivered`);
        } catch (err) {
          this.d.log?.('pr-description-chief-reissue-delivery-failed', { approvalId, error: maskCapabilities(err instanceof Error ? err.message : String(err)) }); // @silent-fallback-ok: the next restart re-issues again
        }
      }
    }
    const now = this.now();
    const delay = tuned('suspicionReadbackDelayMs');
    // Round 7: the suspicion reader has its own budget, in pull requests read per pass (suspicionMaxPrsPerPass), and it
    // cuts nothing silently. Every (edit, pull request) pair not yet checked is pending, oldest edit first, whatever its
    // age; this pass reads at most the budget, and the rest are listed (lastSuspicionCarried, and one log line naming
    // them) and carried to the next pass, which starts with them. The check is a durable record, so a pair stays pending
    // until it has one.
    const pending: Array<{ e: PrDescriptionRawEditRecord; rawEditId: string; prNumber: number; key: string }> = [];
    const edits = this.d.store.rawEdits()
      .filter((e) => (e.kind === 'unverified-raw-edit' || e.kind === 'observe-mode-allowed') && Number.isFinite(Date.parse(e.at)) && now - Date.parse(e.at) >= delay)
      .sort((a, b) => a.at.localeCompare(b.at));
    for (const e of edits) {
      // An opaque edit, or a visible one allowed under observe mode: neither has a dispatch or target record.
      const rawEditId = `${e.commandSha256.slice(0, 32)}:${e.at}`;
      const targets = e.prNumber !== undefined ? [e.prNumber] : this.knownPullRequests(e.repository);
      for (const prNumber of targets) {
        const key = `${rawEditId}|${e.repository.toLowerCase()}#${prNumber}`;
        if (this.suspicionInFlight.has(key) || this.d.store.suspicionReadback(rawEditId, e.repository, prNumber)) continue;
        pending.push({ e, rawEditId, prNumber, key });
      }
    }
    const budget = tuned('suspicionMaxPrsPerPass');
    const thisPass = pending.slice(0, budget);
    this.lastSuspicionCarried = pending.slice(budget).map((p) => ({ rawEditId: p.rawEditId, repository: p.e.repository, prNumber: p.prNumber }));
    if (this.lastSuspicionCarried.length) this.d.log?.('pr-description-suspicion-carried', { count: this.lastSuspicionCarried.length, pullRequests: this.lastSuspicionCarried.slice(0, 50) });
    for (const { e, rawEditId, prNumber, key } of thisPass) {
      if (!this.d.holdsLease()) return;
      this.suspicionInFlight.add(key);
      try {
        const baselineSha = this.d.store.lastKnownDescriptionSha(e.repository, prNumber);
        const r = await this.d.read(e.repository, prNumber, READ_DEADLINE_MS);
        const observedSha = r.ok ? bodySha(r.pr.body) : undefined;
        const result = !r.ok ? 'unreadable' : !baselineSha ? 'no-baseline' : observedSha === baselineSha ? 'unchanged' : 'changed';
        const w = await this.d.store.write('pr-description-suspicion-readback', { rawEditId, repository: e.repository, prNumber, result,
          ...(baselineSha ? { baselineSha } : {}), ...(observedSha ? { observedSha } : {}) }, `tj:pr-description-suspicion-readback:${key}`);
        if (!w.ok) { this.d.log?.('pr-description-suspicion-readback-not-recorded', { repository: e.repository, prNumber }); continue; }
        if (result === 'changed' || result === 'no-baseline') {
          const line = result === 'changed'
            ? `${link({ repository: e.repository, prNumber })}: a raw description edit the guard could not read was allowed, and the description has changed since it was last read (was ${short(baselineSha)}, now ${short(observedSha)}). Please look.`
            : `${link({ repository: e.repository, prNumber })}: a raw description edit the guard could not read was allowed, and this agent never read the description before, so whether it changed cannot be told. Please look.`;
          await this.raise(line); // the Chief's hourly item; raise() logs a failed send, and the record is durable
        }
      } finally {
        this.suspicionInFlight.delete(key);
      }
    }
  }

  /** Round 7: drains the runtime's kept requests; each given up is raised to the Chief with its plain reason. */
  private async drain(): Promise<void> {
    if (!this.d.drainWaiting) return;
    let gaveUp: Array<{ waitId: string; repository: string; prNumber: number; outcome: string }> = [];
    try { gaveUp = (await this.d.drainWaiting()).gaveUp; }
    catch (err) { this.d.log?.('pr-description-drain-failed', { error: maskCapabilities(err instanceof Error ? err.message : String(err)) }); return; } // @silent-fallback-ok: the next 30-second pass drains again; nothing is lost, every kept request is a record
    for (const g of gaveUp) {
      const words = WAIT_OUTCOME_WORDS[g.outcome] ?? g.outcome;
      // Round 14: a kept request held by a lease handover whose previous holder has stopped exchanging. Not paused, not
      // closed: it stays kept and is re-invoked once the previous holder's records are applied here.
      if (g.outcome === 'handover-unreachable') {
        await this.raise(`${link({ repository: g.repository, prNumber: g.prNumber })}: an approved description edit is waiting for this machine to apply the records of the machine that handled approvals before it, and that machine has not been heard from for a while. Nothing was dispatched: an edit made before those records arrive could repeat one already made. It stays kept and is made by itself once that machine is back or its records arrive. If that machine is gone for good, retire it by adding ${g.waitId} to trustJourney.prDescription.retireWaiting, and ask for the edit again.`);
        continue;
      }
      await this.raise(g.outcome.startsWith('paused-')
        ? `${link({ repository: g.repository, prNumber: g.prNumber })}: a description edit the server is keeping for the agent is paused (${words}). It stays kept but makes no further reads until it is resumed: by setting trustJourney.prDescription.resumeWaitingAt to now, by a change of the server's GitHub credential, or by a new approved edit on that pull request (a full queue resumes by itself when room frees). Nothing was approved or written. To retire it, add ${g.waitId} to trustJourney.prDescription.retireWaiting.`
        : `${link({ repository: g.repository, prNumber: g.prNumber })}: a description edit the server had kept for the agent was closed (${words}), so no card was sent and nothing was approved or written.`);
    }
    // Round 9: an approved kept or split edit whose asking session could not be reached is the Chief's to make.
    if (!this.d.reinvokeApproved) return;
    let unreached: Array<{ approvalId: string; repository: string; prNumber: number; text: string }> = [];
    try { unreached = (await this.d.reinvokeApproved()).unreached; }
    catch (err) { this.d.log?.('pr-description-reinvoke-failed', { error: maskCapabilities(err instanceof Error ? err.message : String(err)) }); return; } // @silent-fallback-ok: the next 30-second pass tries again; every attempt is a record
    for (const u of unreached) {
      // Round 10: the approved text travels only inside the server's own message to the Chief's own session.
      let delivered = false;
      try { delivered = !!(await this.d.deliverToChief?.(u.text)); } catch { delivered = false; } // @silent-fallback-ok: raised below without the text either way
      await this.raise(`${link({ repository: u.repository, prNumber: u.prNumber })}: the owner approved a description edit the server kept, but the session that asked for it could not be reached, so it is not made yet. ${delivered ? 'The approved text was sent privately to the Chief of Staff\'s session to make it.' : 'The Chief of Staff\'s session could not be reached either; the approval stays unused.'}`);
    }
  }

  /** The (edit, pull request) pairs the last suspicion pass left for the next one, beyond its budget (round 7). */
  suspicionCarried(): ReadonlyArray<{ rawEditId: string; repository: string; prNumber: number }> { return this.lastSuspicionCarried; }

  /** The pull requests of a repository whose description this agent has a known body for, newest first. */
  private knownPullRequests(repository: string): number[] {
    const repo = repository.toLowerCase();
    const seen = new Map<number, string>();
    for (const r of this.d.store.allReadbacks()) if (r.repository.toLowerCase() === repo && r.observedSha && (seen.get(r.prNumber) ?? '') < r.at) seen.set(r.prNumber, r.at);
    for (const x of this.d.store.descriptionReadables()) if (x.repository.toLowerCase() === repo && (seen.get(x.prNumber) ?? '') < x.at) seen.set(x.prNumber, x.at);
    return [...seen.entries()].sort((a, b) => b[1].localeCompare(a[1])).map(([n]) => n);
  }

  private async matched(approvalId: string): Promise<void> {
    await this.closeFollowedUp(approvalId);
    try { await this.d.onMatch?.(approvalId); }
    catch (err) { this.d.log?.('pr-description-readback-on-match-failed', { approvalId, error: maskCapabilities(err instanceof Error ? err.message : String(err)) }); } // @silent-fallback-ok: the next part is proposed again on the agent's retry
  }

  /**
   * Section 3, recovery index (J; rounds 8 and 9). A baseline claim with no dispatch resolution is released on PROOF that
   * its claimant can no longer dispatch (`claimantGone`: the lease epoch moved, the claiming process restarted, or the
   * claiming call returned), at once: proof plus fencing already make it safe, so no quiet period applies (round 9). A
   * claim whose call is still running in this process has no proof and is never released. The release is a
   * `claimant-gone` record naming the proof, and the store then refuses that claimant's dispatch (fencing). Only where no
   * proof source is wired does the fallback apply: a claim older than `baselineClaimTimeoutMs` is released as
   * `claim-timeout`, fenced the same way.
   */
  private async releaseOrphanClaims(): Promise<void> {
    const proofSource = this.d.claimantGone;
    const quiet = proofSource ? 0 : tuned('baselineClaimTimeoutMs');
    for (const c of this.d.store.orphanBaselineClaims(quiet, new Date(this.now()))) {
      if (!this.d.holdsLease()) return;
      const proof = proofSource ? proofSource(c) : null;
      if (proofSource && !proof) continue;
      const reason = proof ? 'claimant-gone' : 'claim-timeout';
      const w = await this.d.store.write('pr-description-baseline-release', { approvalId: c.approvalId, repository: c.repository, prNumber: c.prNumber, oldBodySha: c.oldBodySha,
        reason, ...(proof ? { proof } : {}), releasedBy: 'recovery-index' }, `tj:pr-description-baseline-release:${c.approvalId}:${reason}`);
      this.d.log?.(w.ok ? 'pr-description-orphan-claim-released' : 'pr-description-orphan-claim-not-released', { approvalId: c.approvalId, reason, ...(proof ? { proof } : {}) });
    }
  }

  /**
   * Closes an open result with a reason (the resolve route, on the holder), when `capability` is one of the
   * result's two closure capabilities. The capability is compared, never stored, logged or returned.
   */
  async close(approvalId: string, reason: ClosureReason, capability: unknown): Promise<{ ok: true; closedVia: ClosedVia } | { ok: false; status: number; error: string }> {
    if (!this.d.holdsLease()) return { ok: false, status: 409, error: 'not-holder' };
    if (!CLOSURE_REASONS.includes(reason)) return { ok: false, status: 400, error: 'unknown-reason' };
    const rb = this.d.store.readback(approvalId);
    if (!rb) return { ok: false, status: 404, error: 'no-readback-result' };
    if (rb.result === 'match') return { ok: false, status: 409, error: 'nothing-to-close' };
    // Only the holder of one of this result's capabilities may close it; a name in the request is never authority.
    const closedVia = closureCapabilityMatch(capability, { ...rb, reissuedChiefShas: this.d.store.chiefReissueShas(approvalId) });
    if (!closedVia) return { ok: false, status: 403, error: 'not-the-holder-of-this-result' };
    if (this.d.store.closure(approvalId)) return { ok: false, status: 409, error: 'already-closed' };
    const readable = this.d.store.descriptionReadables().find((x) => x.approvalId === approvalId);
    if (reason === 'made-again') {
      const verified = !!readable && madeAgainVerified({ approvalId, at: readable.at, observedSha: rb.observedSha, newBodySha: readable.newBodySha },
        this.d.store.dispatchesOn(rb.repository, rb.prNumber), (id) => this.d.store.readback(id)?.result ?? null);
      if (!verified) return { ok: false, status: 409, error: 'made-again-not-verified' };
    }
    const w = await this.d.store.write('pr-description-closure', { approvalId, reason, closedVia, at: new Date(this.now()).toISOString() }, `tj:pr-description-closure:${approvalId}`);
    if (!w.ok) return { ok: false, status: 409, error: 'not-recorded' };
    this.open.delete(approvalId);
    this.ledger.add(`closed:${approvalId}`);
    if (rb.result !== 'previous-text') this.closedLines.push(closedLine(rb, closedVia, reason));
    return { ok: true, closedVia };
  }

  /**
   * On every lease acquisition (and at boot): what is pending is read again from the records, which include
   * whatever another holder recorded meanwhile. Open results this machine is not yet following are added;
   * closures another holder recorded in the last hour (one listing cycle) and this machine has not listed
   * are queued for the next listing, since that holder may have lost the lease before its hourly item.
   */
  private rebuild(): void {
    this.passed.clear(); this.failures.clear(); this.retryAt.clear(); this.finalReadAt.clear(); this.retryAfterSet.clear(); this.repairs.clear();
    const now = this.now();
    for (const x of this.d.store.descriptionReadables()) {
      const rb = this.d.store.readback(x.approvalId);
      if (!rb || rb.result === 'match' || this.d.store.closure(x.approvalId)) continue;
      if (this.open.has(x.approvalId)) continue;
      // Close the Loop (round 7): a restart loses every capability the server held in memory, and the server cannot tell
      // whether a caller still holds its own (it may have lost it in the same restart). So on every rebuild the server
      // re-issues a Chief capability for EVERY open result, whatever its age and whether or not it ever had a caller
      // capability, and records its sha256. Not yet raised: it rides the raise. Already raised, or older than the rebuild
      // window: it is delivered privately to the Chief on its own. The Chief withdraws the result by its id with it; the
      // closure is recorded as `chief-reissued`. So no open result is ever left without a usable closure path.
      const noCaller = !rb.callerCapabilitySha;
      const reissued = randomBytes(16).toString('hex');
      if (this.ledger.has(`raised:${x.approvalId}`) || now - Date.parse(rb.at) > REBUILD_WINDOW_MS) {
        // Round 9: a restart loop must not re-mint and re-send. The capability's sha256 is durable, so one already delivered
        // to the Chief stays usable: none is re-issued while the newest delivered one is younger than chiefReissueValidMs,
        // nor within chiefReissueBackoffMs of the last re-issue at all (delivered or not).
        const hist = this.d.store.chiefReissueHistory(x.approvalId);
        const lastDelivered = Math.max(0, ...hist.filter((h) => h.delivered).map((h) => Date.parse(h.at)).filter(Number.isFinite));
        const lastAny = Math.max(0, ...hist.map((h) => Date.parse(h.at)).filter(Number.isFinite));
        if ((lastDelivered && now - lastDelivered < tuned('chiefReissueValidMs')) || (lastAny && now - lastAny < tuned('chiefReissueBackoffMs'))) continue;
        this.pendingReissues.set(x.approvalId, { sha: closureCapabilitySha(reissued), deliver: { readable: x, capability: reissued } });
        continue;
      }
      // The Chief hears an hour after the record (at once with no caller capability).
      this.open.set(x.approvalId, { readable: x, result: rb.result, observedSha: rb.observedSha, since: Date.parse(rb.at), deliveredAt: Date.parse(rb.at), noCaller, chiefCapability: reissued, reissue: true });
      this.pendingReissues.set(x.approvalId, { sha: closureCapabilitySha(reissued) });
    }
    // A Retry-After read past the give-up mark is durable: its latest scheduled read is restored (the count is the store's).
    for (const x of this.d.store.pendingDescriptionReadbacks()) {
      const p = this.d.store.readbackPending(x.approvalId);
      if (p) { this.finalReadAt.set(x.approvalId, Date.parse(p.readAt)); this.retryAfterSet.add(x.approvalId); }
    }
    for (const c of this.d.store.allClosures()) {
      if (this.ledger.has(`closed:${c.approvalId}`) || now - Date.parse(c.at) > HOUR) continue;
      this.ledger.add(`closed:${c.approvalId}`);
      this.open.delete(c.approvalId);
      const rb = this.d.store.readback(c.approvalId);
      if (rb && rb.result !== 'previous-text' && rb.result !== 'match') this.closedLines.push(closedLine(rb, c.closedVia, c.reason));
    }
  }

  private isDue(x: PrDescriptionReadable): boolean {
    if (this.inFlight.has(x.approvalId)) return false;
    const repair = this.repairs.get(x.approvalId);
    if (repair) return this.now() >= repair.nextAt;
    return readbackReadDue({ passed: this.passed.get(x.approvalId) ?? -1, retryAt: this.retryAt.get(x.approvalId), finalReadAt: this.finalReadAt.get(x.approvalId) }, Date.parse(x.at), this.now());
  }

  private async step(x: PrDescriptionReadable): Promise<void> {
    this.inFlight.add(x.approvalId);
    try {
      const now = this.now();
      const age = now - Date.parse(x.at);
      const reached = readbackPointReached(age);
      const final = this.finalReadAt.has(x.approvalId);
      const r = await this.d.read(x.repository, x.prNumber, READ_DEADLINE_MS);
      if (!r.ok && r.rateLimited) { this.rateLimitedThisPass = true; this.lastRateLimitAt = now; }
      const repair = this.repairs.get(x.approvalId);
      if (repair) { await this.repairStep(x, repair, r, now); return; }
      if (!r.ok) {
        const n = (this.failures.get(x.approvalId) ?? 0) + 1;
        this.failures.set(x.approvalId, n);
        const next = readbackAfterFailedRead({ failures: n, dispatchedAtMs: Date.parse(x.at), nowMs: now, final, retryAfterMs: r.retryAfterMs });
        if (next.action === 'unknown') { await this.beginRepair(x, 'unknown', undefined, now); return; }
        if (r.retryAfterMs) this.retryAfterSet.add(x.approvalId); else this.retryAfterSet.delete(x.approvalId);
        if (next.action === 'final') {
          this.retryAt.delete(x.approvalId); this.finalReadAt.set(x.approvalId, next.atMs);
          // Durable: a scheduled later read at the provider's Retry-After, within the read budget, recorded so a restart keeps
          // it and the budget counts it. A read only: no write follows.
          const w = await this.d.store.write('pr-description-readback-pending', { approvalId: x.approvalId, readAt: new Date(next.atMs).toISOString() },
            `tj:pr-description-readback-pending:${x.approvalId}:${next.atMs}`);
          if (!w.ok) this.d.log?.('pr-description-readback-pending-not-recorded', { approvalId: x.approvalId });
          return;
        }
        this.retryAt.set(x.approvalId, next.atMs);
        return;
      }
      this.retryAt.delete(x.approvalId);
      this.retryAfterSet.delete(x.approvalId);
      const sha = bodySha(r.pr.body);
      if (sha === x.newBodySha) { await this.record(x, 'match', sha); return; }
      if (reached < readbackPoints().length - 1 && !final) { this.passed.set(x.approvalId, reached); return; }
      await this.beginRepair(x, this.classify(x, sha), sha, now);
    } finally {
      this.inFlight.delete(x.approvalId);
    }
  }

  private classify(x: PrDescriptionReadable, sha: string): Exclude<PrDescriptionReadbackResult, 'match' | 'unknown'> {
    return x.oldBodySha === null ? 'not-matched' : sha === x.oldBodySha ? 'previous-text' : 'mismatch';
  }

  /** A non-match result was found: re-read it before anything is recorded or delivered (decision 7). */
  private async beginRepair(x: PrDescriptionReadable, result: Exclude<PrDescriptionReadbackResult, 'match'>, observedSha: string | undefined, now: number): Promise<void> {
    this.passed.delete(x.approvalId); this.failures.delete(x.approvalId); this.retryAt.delete(x.approvalId); this.finalReadAt.delete(x.approvalId); this.retryAfterSet.delete(x.approvalId);
    const next = readbackRepairNext({ triesDone: 0, dispatchedAtMs: Date.parse(x.at), nowMs: now });
    if (next.action === 'record') { await this.record(x, result, observedSha); return; }
    this.repairs.set(x.approvalId, { tries: 0, nextAt: next.atMs, result, ...(observedSha ? { observedSha } : {}) });
  }

  /** One repair re-read: the approved text records `match`; otherwise the repair continues or the result is recorded. */
  private async repairStep(x: PrDescriptionReadable, repair: Repair, r: LiveRead, now: number): Promise<void> {
    if (r.ok) {
      const sha = bodySha(r.pr.body);
      if (sha === x.newBodySha) { this.repairs.delete(x.approvalId); await this.record(x, 'match', sha); return; }
      repair.result = this.classify(x, sha);
      repair.observedSha = sha;
    }
    repair.tries += 1;
    const next = readbackRepairNext({ triesDone: repair.tries, dispatchedAtMs: Date.parse(x.at), nowMs: now });
    if (next.action === 'retry') { repair.nextAt = next.atMs; return; }
    this.repairs.delete(x.approvalId);
    await this.record(x, repair.result, repair.observedSha);
  }

  /**
   * Round 10, No Manual Work: when a result is recorded, it is pushed to the calling session through the same owned-session
   * delivery as the re-invocation (the delivery checks, at delivery time, that this machine owns that session now). Plain
   * words only, no capability; polling stays possible and is no longer required. Best effort: a result not delivered is
   * still listed for the caller's capability and reaches the Chief on the usual schedule.
   */
  private async pushResult(x: PrDescriptionReadable, result: PrDescriptionReadbackResult): Promise<void> {
    if (!this.d.deliverToCaller || !x.caller || !this.d.holdsLease()) return;
    const words = result === 'match' ? 'landed exactly as approved' : `did not land as approved (${result}${result === 'mismatch' ? ': a conflicting edit, never a match' : ''})`;
    try { await this.d.deliverToCaller(x.caller, `${link(x)}: the approved description edit (approval ${x.approvalId}) ${words}.${result === 'match' ? '' : ' Your closure capability from the card answer still closes it on the readback resolve route.'}`); }
    catch (err) { this.d.log?.('pr-description-result-push-failed', { approvalId: x.approvalId, error: maskCapabilities(err instanceof Error ? err.message : String(err)) }); } // @silent-fallback-ok: the result stays listed for the caller's capability and reaches the Chief on schedule
  }

  /** The caller capability sha minted when this approval's card was proposed (approval -> consumption -> request), or null. */
  private callerShaFor(approvalId: string): string | null {
    const requestId = this.d.store.consumption(approvalId)?.requestId;
    return requestId ? this.d.store.callerCapabilityFor(requestId) : null;
  }

  private async record(x: PrDescriptionReadable, result: PrDescriptionReadbackResult, observedSha?: string): Promise<void> {
    // A result other than `match` carries the caller's capability sha (minted at proposal time) and a fresh Chief of Staff
    // capability; only sha256s are stored.
    const callerSha = result === 'match' ? null : this.callerShaFor(x.approvalId);
    const chief = result === 'match' ? null : randomBytes(16).toString('hex');
    const w = await this.d.store.write('pr-description-readback', {
      approvalId: x.approvalId, prNumber: x.prNumber, repository: x.repository, result, ...(observedSha ? { observedSha } : {}),
      ...(callerSha ? { callerCapabilitySha: callerSha } : {}), ...(chief ? { chiefCapabilitySha: closureCapabilitySha(chief) } : {}),
      // Round 11: stamped with the reader's own clock, the one every later decision on this record compares against
      // (rebuild window, re-issue validity and backoff), never the store's separate wall clock.
      at: new Date(this.now()).toISOString(),
    }, `tj:pr-description-readback:${x.approvalId}`);
    this.passed.delete(x.approvalId); this.failures.delete(x.approvalId); this.retryAt.delete(x.approvalId); this.finalReadAt.delete(x.approvalId);
    this.retryAfterSet.delete(x.approvalId); this.repairs.delete(x.approvalId);
    // The first record for an approval wins; a later one is logged and dropped.
    if (!w.ok) { this.d.log?.('pr-description-readback-not-recorded', { approvalId: x.approvalId, result }); return; }
    // Maturation evidence (ladder trustJourney.prDescriptionCard): a match is a run, any other result a harm sample.
    featureEvidence.record('trustJourney.prDescriptionCard', result === 'match'
      ? { kind: 'fired', reason: 'readback-match', context: { repository: x.repository, prNumber: x.prNumber } }
      : { kind: 'error', reason: `readback-${result}`, context: { repository: x.repository, prNumber: x.prNumber } });
    await this.settled(x.approvalId);
    if (result === 'match' || !chief) { await this.pushResult(x, result); await this.matched(x.approvalId); return; }
    const now = this.now();
    await this.pushResult(x, result);
    // Round 10: the result is pushed to the calling session (pushResult); its capability still reads it on the results route.
    this.open.set(x.approvalId, { readable: x, result, observedSha, since: now, deliveredAt: now, noCaller: !callerSha, chiefCapability: chief });
  }

  /**
   * The approvals this approval is the linked replacement of: the earlier results its card named in `replaces`, made
   * from the same baseline (oldBodySha). Read from its request (approval -> consumption -> request).
   */
  private replacedBy(approvalId: string): { replaces: string[]; oldBodySha: string } | null {
    const requestId = this.d.store.consumption(approvalId)?.requestId;
    const change = requestId ? this.d.store.request(requestId)?.change : null;
    if (!change || change.kind !== 'pr-description-diff' || !change.replaces?.length) return null;
    return { replaces: change.replaces, oldBodySha: change.oldBodySha };
  }

  /**
   * Section 4 (D): a later `match` closes an earlier result only when it is that result's linked replacement (its card named
   * the result in `replaces`, from the same baseline). The closure says so: `closedVia: linked-replacement`, `replacedBy`.
   */
  private async closeFollowedUp(matchedApprovalId: string): Promise<void> {
    const linked = this.replacedBy(matchedApprovalId);
    if (!linked) return;
    for (const id of linked.replaces) {
      const rb = this.d.store.readback(id);
      const res = this.d.store.resolution(id);
      if (!rb || rb.result === 'match' || this.d.store.closure(id) || !res || res.oldBodySha !== linked.oldBodySha) continue;
      const w = await this.d.store.write('pr-description-closure', { approvalId: id, reason: 'superseded-by-person', closedVia: 'linked-replacement', replacedBy: matchedApprovalId, at: new Date(this.now()).toISOString() },
        `tj:pr-description-closure:${id}`);
      if (!w.ok) { this.d.log?.('pr-description-linked-closure-not-recorded', { approvalId: id, replacedBy: matchedApprovalId }); continue; }
      this.open.delete(id);
      this.ledger.add(`closed:${id}`);
      if (rb.result !== 'previous-text') this.closedLines.push(closedLine(rb, 'linked-replacement', 'superseded-by-person'));
    }
  }

  /**
   * Is a linked replacement for this result progressing (D)? Only a card for the same baseline (same oldBodySha) that names
   * this result's approvalId in `replaces`: open and waiting for the owner, or approved and dispatched with no readback yet.
   */
  private replacementProgressing(o: OpenResult): boolean {
    const x = o.readable;
    if (x.oldBodySha === null) return false;
    const names = (c: { kind: string; oldBodySha?: string; replaces?: string[] } | null | undefined) =>
      !!c && c.kind === 'pr-description-diff' && c.oldBodySha === x.oldBodySha && !!c.replaces?.includes(x.approvalId);
    if (this.d.store.openRequests().some((r) => names(r.change as never))) return true;
    return this.d.store.dispatchesOn(x.repository, x.prNumber).some((d) => d.approvalId !== x.approvalId && !this.d.store.readback(d.approvalId)
      && names(this.d.store.request(this.d.store.consumption(d.approvalId)?.requestId ?? '')?.change as never));
  }

  private async deadlines(): Promise<void> {
    const now = this.now();
    for (const [id, o] of [...this.open]) {
      if (!this.open.has(id)) continue;
      if (this.d.store.closure(id)) { this.open.delete(id); continue; }
      const step = readbackChiefStep({ sinceMs: o.since, deliveredAtMs: o.deliveredAt, noCaller: o.noCaller }, now, this.replacementProgressing(o));
      if (step === 'wait') continue;
      if (step === 'restart') { o.since = now; continue; }
      this.open.delete(id);
      this.ledger.add(`raised:${id}`);
      const chiefDelivered = await this.deliverChiefCapability(o);
      await this.raise(this.attentionLine(o, chiefDelivered));
    }
    // Closed results are still listed, in the current hourly item (raise() groups by the hour), in this same pass and with
    // no hold: round 10's "an item is already open within the hour" pushed a closure out by an hour. Listed after the
    // open results, so a closure joins the item those opened as its last line and is sent once (round 12: listed first,
    // every later raise in the hour re-sent it).
    if (this.closedLines.length) {
      const lines = this.closedLines.splice(0);
      for (const line of lines) await this.raise(line);
    }
  }

  /**
   * Delivers the Chief's closure capability privately to the Chief of Staff's session (decision 12), never in the topic
   * item. After a restart it is no longer in memory (only its sha256 is stored), so nothing is delivered.
   */
  private async deliverChiefCapability(o: OpenResult): Promise<boolean> {
    if (!o.chiefCapability || !this.d.deliverToChief) return false;
    const x = o.readable;
    try {
      return await this.d.deliverToChief(`${link(x)}: closure capability for the readback result of approval ${x.approvalId}: ${o.chiefCapability}. To close it with a reason, use the readback resolve route. Keep it private: do not repeat it in a topic, a log or another message.`);
    } catch (err) {
      this.d.log?.('pr-description-readback-chief-delivery-failed', { approvalId: x.approvalId, error: maskCapabilities(err instanceof Error ? err.message : String(err)) });
      return false; // @silent-fallback-ok: the line below says the capability was not delivered; the caller's still closes it
    }
  }

  private attentionLine(o: OpenResult, chiefDelivered: boolean): string {
    const x = o.readable;
    const hashes = `expected ${short(x.newBodySha)}, found ${short(o.observedSha)}, before the edit ${short(x.oldBodySha)}`;
    // This line goes into a topic, so it never carries a capability (decision 12).
    const closeHow = chiefDelivered && o.reissue
      ? ` A restart lost its first closure capability, so the server re-issued one and delivered it privately to the Chief of Staff's session; withdraw it by its id with that capability (approval ${x.approvalId}).`
      : chiefDelivered
      ? ` Its closure capability was delivered privately to the Chief of Staff's session (approval ${x.approvalId}).`
      : o.chiefCapability
        ? ` Its Chief of Staff closure capability could not be delivered privately; the calling session's capability still closes it (approval ${x.approvalId}).`
        : ` Its Chief of Staff closure capability was lost in a restart; the calling session's capability still closes it (approval ${x.approvalId}).`;
    switch (o.result) {
      case 'mismatch': return `${link(x)}: conflict: the description does not match the approved edit, and it is not the text the edit replaced either (${hashes}), so another edit happened around this one; it is never counted as a match. Please look.${closeHow}`;
      case 'not-matched': return `${link(x)}: a small approved description edit does not read back (${hashes}).${closeHow}`;
      case 'unknown': return `${link(x)}: the description could not be read back after the approved edit (expected ${short(x.newBodySha)}), so whether it landed is unknown.${closeHow}`;
      default: return `${link(x)}: the approved description edit is not on the pull request; the previous text is still there (${hashes}).${closeHow}`;
    }
  }

  private async raise(line: string): Promise<void> {
    const now = this.now();
    if (!this.attention || now - this.attention.openedAt >= HOUR) {
      this.attention = { openedAt: now, item: { id: `pr-description-readback-${new Date(now).toISOString().slice(0, 16)}`, title: 'Pull request description edits that did not read back as approved', lines: [] } };
    }
    this.attention.item.lines.push(line);
    try { await this.d.raiseAttention({ ...this.attention.item, lines: [...this.attention.item.lines] }); }
    catch (err) { this.d.log?.('pr-description-readback-attention-failed', { error: maskCapabilities(err instanceof Error ? err.message : String(err)) }); } // @silent-fallback-ok: the readback record is already durable; the item is a prompt
  }
}
