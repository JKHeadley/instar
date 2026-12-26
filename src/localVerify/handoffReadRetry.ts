/**
 * One bounded retry for a current-main merge hand-off that failed on a READ before any
 * merge attempt (current-base-read-retry, 13 Dec 2026).
 *
 * On 12 Dec #4661 was verified green on current main, the hand-off's live main read failed
 * while GitHub's settings reads were failing too, and the watcher answered
 * `stacked-base-unreadable` with nothing attempted. The green then waited for an ordinary
 * watcher pass that could not see it. Settings recovered 82 seconds later.
 *
 * This store keeps such a green, releases nothing itself (the hand-off hold is already
 * released by its owner), and is woken by the NEXT successful status reconciliation of that
 * head (readable settings, no local-floor hold, success status). It is level-triggered: every
 * successful pass whose reads started after the failure wakes it, so a recovery that races the
 * failure only waits for the next pass, never forever. Concurrent wakes coalesce (the entry is
 * removed before the re-offer). Memory and lifetime are bounded; expiry, eviction and
 * invalidation are audited. In memory only: a restart drops every entry.
 *
 * Budget: ARMING spends the per-head transient budget (the service marks the head before it
 * arms). An entry that later expires, is evicted or is invalidated has still spent it: no path
 * routes an ended entry to a second, unbudgeted attempt. After the retry ends without a merge
 * the green is "left for the watcher": the ordinary watcher pass is the only remaining path, and
 * it can only find the green once its discovery pages through every open PR (complete watcher
 * paging, a separate change). Every ending is counted on the read surface (`ended`) and audited
 * with `budgetSpent: true` and `dependsOn: 'complete-watcher-paging'`.
 *
 * The store decides nothing about merging. The re-offer goes back through the service's
 * normal hand-off (fresh current-base proof) and the watcher's every gate.
 */

export const HANDOFF_READ_RETRY = Object.freeze({
  /** At most this many greens wait at once; the oldest is evicted (audited) beyond it. */
  maxPending: 16,
  /**
   * A waiting green expires after an hour. At 10 minutes three greens expired on 22 Dec 2026 while
   * GitHub could not be read; it answered again 12 to 26 minutes after the failure.
   */
  lifetimeMs: 60 * 60_000,
  /**
   * Re-offers per exact PR/head across every read cause, shared by both retry paths. Spent when
   * armed, so an entry that expires, is evicted or is invalidated still used its slot. Three
   * because on 14 Dec one slow-network episode lasted about eleven minutes and spent a single
   * re-offer inside itself; a GitHub that never reconciles fires none.
   */
  budgetPerHead: 3,
});

/**
 * Hand-off outcomes that are a transient READ failure before any merge attempt, on a
 * current-main proof. Together they share the per-head budget (`budgetPerHead`):
 * - `handoff-read-failed`: the exact PR read threw or answered malformed JSON.
 * - `current-base-pr-unreadable`: the PR read answered a malformed row.
 * - `current-base-main-unreadable`: the live main read failed (watcher or service).
 * - `handoff-held:settings-unreadable`: the local floor was held only because GitHub's
 *   settings reads failed.
 * - `current-base-pins-changed`: the pre-hand-off recheck read the SAME main, but main health
 *   or the credit generation changed since the proof (not a moved base; the retry waits for a
 *   healthy main and proves everything again).
 * Ownership loss (`current-base-ownership-lost`: stop, hold or lease lost while main was read)
 * is neither retried nor repaired: nothing about main was proven, and the hold may be another's.
 * - `refused:contexts-unverifiable` and `error:pr-unreadable`: safe-merge could not read the
 *   checks or the PR. They come from the merge script after it started but BEFORE any merge call
 *   is sent: safe-merge prints them and exits, and its merge helper (mergeAndConfirm) ends the
 *   process on every path, so no read failure is ever printed after a merge call.
 * - `error:counterpart-unreadable`: safe-merge could not read the file list or the counterpart for
 *   the rule-book check, also before any merge call. The script keeps a definite answer (such as a
 *   404) under `refused:constitution-counterpart`, which is NOT in this set.
 * - `refused:verify-record-unmeasurable`: ONLY with a failed-read category. safe-merge could not reach
 *   the server, re-read the PR or read the verify record; the record itself was never judged
 *   (21 Dec, #4925: a green waited 9.5 minutes for a second offer). MergeRunner.parseResultDetail
 *   gives the category only when every reason is such a read; without it the refusal is definite.
 * - `refused:stack-protection`: ONLY with a failed-read category. safe-merge could not ask GitHub, before
 *   the merge call, which pull requests build on this branch (24 Dec, #5071: one timeout, landed three
 *   minutes later by the ordinary pass). Any other reason of that refusal has no category and is definite.
 * - `refused:stacked-base-unreadable`: safe-merge could not read the PR or live main in its last check before
 *   the merge call (24 Dec, #5084: landed three and a half minutes later by the ordinary pass). It never judged
 *   the base; a base it did read and found moved is `refused:stacked-base-moved`, which is NOT in this set.
 * - `handoff-not-eligible:code-owners-unverifiable`: the merger could not read which files need an owner's
 *   review, before it started any attempt (19 Dec, #4759: landed 2.6 minutes later by the ordinary pass).
 * A verified absent or ineligible PR, a moved base, a policy hold, an ambiguous result (timeout,
 * no result line, a thrown hand-off), anything after a merge call (merge unconfirmed,
 * confirmation unreadable) and every other refusal are NOT in this set.
 */
export const RETRYABLE_HANDOFF_READ_REASONS: ReadonlySet<string> = new Set([
  'handoff-read-failed',
  'current-base-pr-unreadable',
  'current-base-main-unreadable',
  'handoff-held:settings-unreadable',
  'current-base-pins-changed',
  'refused:contexts-unverifiable',
  'error:pr-unreadable',
  'error:counterpart-unreadable',
  'refused:verify-record-unmeasurable',
  'refused:stack-protection',
  'refused:stacked-base-unreadable',
  'handoff-not-eligible:code-owners-unverifiable',
]);

export function isRetryableHandoffReadFailure(outcome: string): boolean {
  return RETRYABLE_HANDOFF_READ_REASONS.has(outcome);
}

/**
 * Hand-off outcomes where the merger was NOT READY to judge the green at all; the merge was not
 * refused on its merits and no merge call was sent:
 * - `warm-up`: the merger had not finished its first gather after a start.
 * - `skipped:busy-in-act`: the merger was already acting on another PR.
 * - `handoff-not-eligible:hold-release-debounce`: a hold had just cleared and the merger's
 *   release debounce (two clear gathers and its tick interval since the hold was first seen) had
 *   not yet passed.
 * - `handoff-not-eligible:held`: a hold was in force when the green was handed off. Holds are
 *   often released within seconds of a pass (19 Dec, #4807). The re-offer goes back to the merger,
 *   which reads the live hold again, so a hold still in force is simply refused again.
 * Without a re-offer such a green waits for the merger's own 10-minute tick, while the next
 * verify starts on a main that the green's later landing then moves (19 Dec: four such results).
 * The service re-offers the same PR/head after the delays in `MERGER_NOT_READY_REOFFER_MS`, from
 * the same per-head budget (`budgetPerHead`) as the read retries, and never holds dispatch meanwhile.
 * Every re-offer goes back through the normal hand-off and the merger's every gate, so a
 * debounce that has not passed simply answers the same again. `refused:verify-record-unmeasurable`
 * is NOT in this set: a failed read is retried as a read (above), anything else is definite.
 */
export const MERGER_NOT_READY_OUTCOMES: ReadonlySet<string> = new Set([
  'warm-up',
  'skipped:busy-in-act',
  'handoff-not-eligible:hold-release-debounce',
  'handoff-not-eligible:held',
  'skipped:operator-held', // the same hold, set in the verify queue: a green that met it is offered again
]);

/**
 * Back-off before each re-offer of a green the merger was not ready for, by the number of re-offers
 * this PR/head has already spent: 45 s, then 4 minutes, then 6 minutes. The first catches a
 * warm-up or a busy merger. The last lands 10 min 45 s after the first answer, just past the
 * merger's hold-release debounce (600 s since it first saw the hold), so a hold released seconds
 * after a pass is merged then instead of at the merger's next 10-minute tick.
 */
export const MERGER_NOT_READY_REOFFER_MS: readonly number[] = Object.freeze([45_000, 240_000, 360_000]);

/** The back-off for the next re-offer, given how many re-offers this PR/head has already spent. */
export function mergerNotReadyReofferDelay(spent: number): number {
  return MERGER_NOT_READY_REOFFER_MS[Math.min(Math.max(spent, 0), MERGER_NOT_READY_REOFFER_MS.length - 1)];
}

export function isMergerNotReady(outcome: string): boolean {
  return MERGER_NOT_READY_OUTCOMES.has(outcome);
}

export interface PendingHandoffReadRetry<R> {
  key: string;
  pr: number;
  headSha: string;
  record: R;
  /** The failed read that armed it. */
  reason: string;
  /** The live main the green was proven on (the record's base). */
  expectedBaseSha: string;
  /** Whether the re-offer must prove current main (true once a current-base proof existed). */
  requireCurrentBase: boolean;
  /** When the hand-off that failed started (its hold), for the recovery-to-handoff timing. */
  handoffStartedAt: number;
  armedAt: number;
  expiresAt: number;
  leaseEpoch: number | null;
  leaseHolder: string | null;
  /** The last reason a wake deferred it (one audit per reason, not one per pass). */
  lastDeferReason: string | null;
}

/** How a kept green ended without its retry being taken (the read surface's counters). */
export type HandoffReadRetryEnding = 'expired' | 'evicted' | 'invalidated' | 'exhausted';

/** Every ending leaves the green to the ordinary watcher, which needs complete paging to see it. */
export const LEFT_FOR_WATCHER = Object.freeze({ outcome: 'left-for-watcher', dependsOn: 'complete-watcher-paging', budgetSpent: true });

export interface HandoffReadRetrySeams {
  now(): number;
  setTimer(fn: () => void, ms: number): void;
  audit(event: Record<string, unknown>): void;
}

export class HandoffReadRetryStore<R> {
  private readonly pending = new Map<string, PendingHandoffReadRetry<R>>();
  private readonly endedCounts: Record<HandoffReadRetryEnding, number> = { expired: 0, evicted: 0, invalidated: 0, exhausted: 0 };
  private lastEnded: { pr: number; headSha: string; ending: HandoffReadRetryEnding; why: string; at: number } | null = null;

  constructor(private readonly seams: HandoffReadRetrySeams) {}

  get size(): number { return this.pending.size; }

  /** Keep a green for one retry. Replaces an entry for the same key; evicts the oldest beyond the bound. */
  arm(entry: Omit<PendingHandoffReadRetry<R>, 'armedAt' | 'expiresAt' | 'lastDeferReason'>): PendingHandoffReadRetry<R> {
    const armedAt = this.seams.now();
    const p: PendingHandoffReadRetry<R> = { ...entry, armedAt, expiresAt: armedAt + HANDOFF_READ_RETRY.lifetimeMs, lastDeferReason: null };
    this.pending.delete(p.key);
    this.pending.set(p.key, p);
    while (this.pending.size > HANDOFF_READ_RETRY.maxPending) {
      const oldest = this.pending.values().next().value as PendingHandoffReadRetry<R>;
      this.drop(oldest, 'evicted', 'merge-handoff-read-retry-evicted', 'capacity');
    }
    this.seams.setTimer(() => {
      if (this.pending.get(p.key) !== p) return;
      this.drop(p, 'expired', 'merge-handoff-read-retry-expired', 'lifetime');
    }, HANDOFF_READ_RETRY.lifetimeMs);
    return p;
  }

  /** The entries a successful reconciliation of `headSha` may wake: armed no later than the pass's reads began. */
  due(headSha: string, passStartedAt: number): PendingHandoffReadRetry<R>[] {
    const now = this.seams.now();
    const out: PendingHandoffReadRetry<R>[] = [];
    for (const p of [...this.pending.values()]) {
      if (now >= p.expiresAt) { this.drop(p, 'expired', 'merge-handoff-read-retry-expired', 'lifetime'); continue; }
      if (p.headSha === headSha && p.armedAt <= passStartedAt) out.push(p);
    }
    return out;
  }

  /** Remove before a re-offer (coalesces concurrent wakes): true only for the caller that took it. */
  take(p: PendingHandoffReadRetry<R>): boolean {
    if (this.pending.get(p.key) !== p) return false;
    this.pending.delete(p.key);
    return true;
  }

  /** End an entry with an audited reason (invalidated, superseded, ...). */
  invalidate(p: PendingHandoffReadRetry<R>, why: string): void {
    if (this.pending.get(p.key) !== p) return;
    this.drop(p, 'invalidated', 'merge-handoff-read-retry-invalidated', why);
  }

  /** End every entry for a PR (a newer record or a fresh offer supersedes it). */
  supersedePr(pr: number, why: string): void {
    for (const p of [...this.pending.values()]) if (p.pr === pr) this.drop(p, 'invalidated', 'merge-handoff-read-retry-invalidated', why);
  }

  /**
   * Count a head whose budget was already spent when a retryable failure came (the service audits
   * `merge-handoff-retry-exhausted`). Nothing is kept: the green is left for the watcher.
   */
  noteExhausted(pr: number, headSha: string, why: string): void {
    this.endedCounts.exhausted++;
    this.lastEnded = { pr, headSha, ending: 'exhausted', why, at: this.seams.now() };
  }

  /** How kept greens ended without a retry (since start), and the latest one, for GET /local-verify. */
  ended(): { counts: Record<HandoffReadRetryEnding, number>; last: { pr: number; headSha: string; ending: HandoffReadRetryEnding; why: string; at: string } | null;
    leftFor: 'ordinary-watcher'; dependsOn: 'complete-watcher-paging'; budgetSpent: true } {
    const l = this.lastEnded;
    return { counts: { ...this.endedCounts }, last: l ? { ...l, at: new Date(l.at).toISOString() } : null,
      leftFor: 'ordinary-watcher', dependsOn: 'complete-watcher-paging', budgetSpent: true };
  }

  /** The read surface (GET /local-verify mergeLine.readRetries). */
  list(): Array<{ pr: number; headSha: string; reason: string; armedAt: string; expiresAt: string; waitingFor: string; lastDeferReason: string | null }> {
    return [...this.pending.values()].map((p) => ({
      pr: p.pr, headSha: p.headSha, reason: p.reason,
      armedAt: new Date(p.armedAt).toISOString(), expiresAt: new Date(p.expiresAt).toISOString(),
      waitingFor: 'status-reconciled', lastDeferReason: p.lastDeferReason,
    }));
  }

  private drop(p: PendingHandoffReadRetry<R>, ending: HandoffReadRetryEnding, event: string, why: string): void {
    this.pending.delete(p.key);
    this.endedCounts[ending]++;
    this.lastEnded = { pr: p.pr, headSha: p.headSha, ending, why, at: this.seams.now() };
    // The budget stays spent: an ended entry is never routed to a second attempt.
    this.seams.audit({ event, pr: p.pr, headSha: p.headSha, reason: p.reason, why, waitedMs: this.seams.now() - p.armedAt, ...LEFT_FOR_WATCHER });
  }
}
