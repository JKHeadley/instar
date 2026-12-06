/**
 * Readback of pull request description edits that went through a card (CMT-2708,
 * docs/specs/pr-description-route.md section 4).
 *
 * Server-side only: no hook and no callback, so it works the same in every framework and a session cannot
 * forge it. For each dispatched description edit with no readback yet, the lease holder reads the live
 * body at 1, 5 and 15 minutes after dispatch:
 *  - the new body's hash: `match`, and it stops;
 *  - at 15 minutes, still the old body: `previous-text`; a small one-action edit (no old hash) that does not
 *    read back: `not-matched`; any other body: `mismatch`;
 *  - a failed read retries at most 6 times, delays doubling from 30 s (or Retry-After when longer); when
 *    Retry-After points past the 30-minute mark, exactly one more read at that time; then `unknown`.
 * Every non-match result is posted once to the calling session first (self-heal). It reaches the Chief of
 * Staff only when still open an hour later, or at once when the caller has no topic; a fresh card pending
 * for the same pull request restarts the hour once. A later edit closes a result only when that edit's own
 * readback is `match` and it was made against the text this result saw. A session may close a result with a
 * reason (a `pr-description-closure` record): that stops the alert, but closed mismatch, not-matched and
 * unknown results are still listed in the next hourly item. At most 4 reads run at once. It never restores
 * a body (R5). What is pending is rebuilt from the records, at boot and on lease acquisition.
 *
 * Self-action brakes (Capacity Safety; registered as `pr-description-readback` in
 * src/testing/selfActionRegistry.ts, which drives the pure functions below):
 *  - reads: at most one per approval per pass, never before 1 minute after dispatch, and a failed read
 *    past 30 minutes after dispatch is final (`unknown`). The give-up is keyed to the durable dispatch time,
 *    so a restart (which forgets the retry counters) cannot extend it.
 *  - notices: each result is posted to its caller once (when recorded) and raised to the Chief once; a
 *    result raised, and a closure listed, are kept in a ledger that survives a restart.
 *
 * @self-action-controller: pr-description-readback
 */
import type { PrDescriptionClosureRecord, PrDescriptionReadable, PrDescriptionReadbackResult, TrustJourneyStore } from './TrustJourneyStore.js';
import { bodySha, type LiveRead } from './prDescriptionDiff.js';
import { featureEvidence } from '../../monitoring/FeatureEvidenceLog.js';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
export const READBACK_POINTS_MS = [1 * MINUTE, 5 * MINUTE, 15 * MINUTE] as const;
export const READBACK_GIVE_UP_MS = 30 * MINUTE;
export const READBACK_MAX_RETRIES = 6;
export const READBACK_MAX_CONCURRENT = 4;
const FIRST_RETRY_MS = 30 * SECOND;
const READ_DEADLINE_MS = 10 * SECOND;
/** Results older than this are not rebuilt into the self-heal queue at boot. */
const REBUILD_WINDOW_MS = 24 * HOUR;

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
  READBACK_POINTS_MS.forEach((p, i) => { if (ageMs >= p) reached = i; });
  return reached;
}

/** Is a read of this approval due now? Pure: the self-action registry drives it. */
export function readbackReadDue(state: ReadbackReadState, dispatchedAtMs: number, nowMs: number): boolean {
  const age = nowMs - dispatchedAtMs;
  if (!Number.isFinite(age) || age < READBACK_POINTS_MS[0]) return false;
  if (state.finalReadAt !== undefined) return nowMs >= state.finalReadAt;
  if (state.retryAt !== undefined) return nowMs >= state.retryAt;
  return readbackPointReached(age) > state.passed;
}

/**
 * What follows a failed read. Pure: the self-action registry drives it. `failures` counts this one. A failed
 * read at or past 30 minutes after dispatch is final, so the give-up holds across a restart.
 */
export function readbackAfterFailedRead(i: { failures: number; dispatchedAtMs: number; nowMs: number; final: boolean; retryAfterMs?: number }):
  { action: 'unknown' } | { action: 'retry'; atMs: number } | { action: 'final'; atMs: number } {
  const giveUp = i.dispatchedAtMs + READBACK_GIVE_UP_MS;
  if (i.final || i.failures > READBACK_MAX_RETRIES || i.nowMs >= giveUp) return { action: 'unknown' };
  const next = i.nowMs + Math.max(FIRST_RETRY_MS * 2 ** (i.failures - 1), i.retryAfterMs ?? 0);
  if (next <= giveUp) return { action: 'retry', atMs: next };
  // Past the 30-minute mark: one more read only when Retry-After asks for it; otherwise one at the mark.
  if (i.retryAfterMs && i.nowMs + i.retryAfterMs > giveUp) return { action: 'final', atMs: i.nowMs + i.retryAfterMs };
  return { action: 'retry', atMs: giveUp };
}

/** An open result's hour to the Chief: wait, restart the hour once for a pending fresh card, or raise. Pure. */
export function readbackChiefStep(o: { sinceMs: number; restarted: boolean }, nowMs: number, freshCardPending: boolean): 'wait' | 'restart' | 'raise' {
  if (nowMs - o.sinceMs < HOUR) return 'wait';
  if (!o.restarted && freshCardPending) return 'restart';
  return 'raise';
}

/** Which results were raised to the Chief and which closures were listed: kept across a restart. */
export interface ReadbackNoticeLedger {
  has(key: string): boolean;
  add(key: string): void;
}

export type ClosureReason = PrDescriptionClosureRecord['reason'];
export const CLOSURE_REASONS: readonly ClosureReason[] = ['superseded-by-person', 'no-longer-wanted', 'made-again'];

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
  /** Raises or updates the attention item in the Chief of Staff conversation. */
  raiseAttention: (item: ReadbackAttention) => Promise<void>;
  /** Posts to the calling session's topic; false when that session has no topic. */
  postToCaller: (caller: string, text: string) => Promise<boolean>;
  /** True when a fresh description card for this pull request is waiting for the owner. */
  freshCardPending?: (repository: string, prNumber: number) => boolean;
  /** Raised results and listed closures; a file on the server so a restart never repeats a notice. */
  noticeLedger?: ReadbackNoticeLedger;
  now?: () => number;
  log?: (event: string, detail: Record<string, unknown>) => void;
}

interface OpenResult {
  readable: PrDescriptionReadable;
  result: Exclude<PrDescriptionReadbackResult, 'match'>;
  observedSha?: string;
  /** When the hour to the Chief started; restarted at most once while a fresh card is pending. */
  since: number;
  restarted: boolean;
}

const link = (x: { repository: string; prNumber: number }) => `https://github.com/${x.repository}/pull/${x.prNumber}`;
const short = (sha: string | null | undefined) => (sha ? sha.slice(0, 12) : 'none');

export class PrDescriptionReadback {
  private readonly now: () => number;
  private passed = new Map<string, number>();
  private failures = new Map<string, number>();
  private retryAt = new Map<string, number>();
  /** A Retry-After past the 30-minute mark: the one final read is due then. */
  private finalReadAt = new Map<string, number>();
  private inFlight = new Set<string>();
  private open = new Map<string, OpenResult>();
  private closedLines: string[] = [];
  private running = false;
  private held = false;
  private attention: { openedAt: number; item: ReadbackAttention } | null = null;

  private readonly ledger: ReadbackNoticeLedger;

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
      for (let i = 0; i < due.length; i += READBACK_MAX_CONCURRENT) {
        if (!this.d.holdsLease()) return;
        await Promise.all(due.slice(i, i + READBACK_MAX_CONCURRENT).map((x) => this.step(x)));
      }
      await this.deadlines();
    } finally {
      this.running = false;
    }
  }

  /** A readback recorded elsewhere (a dispatch-time read settling an earlier edit as `match`). */
  async notify(approvalId: string): Promise<void> {
    const rec = this.d.store.readback(approvalId);
    if (rec && rec.result === 'match') this.closeFollowedUp(approvalId);
  }

  /**
   * A session closes an open result with a reason (the resolve route, on the holder). Returns why it
   * cannot, or null when the closure is recorded.
   */
  async close(approvalId: string, reason: ClosureReason, closedBy: string): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
    if (!this.d.holdsLease()) return { ok: false, status: 409, error: 'not-holder' };
    if (!CLOSURE_REASONS.includes(reason)) return { ok: false, status: 400, error: 'unknown-reason' };
    const rb = this.d.store.readback(approvalId);
    if (!rb) return { ok: false, status: 404, error: 'no-readback-result' };
    if (rb.result === 'match') return { ok: false, status: 409, error: 'nothing-to-close' };
    if (this.d.store.closure(approvalId)) return { ok: false, status: 409, error: 'already-closed' };
    const readable = this.d.store.descriptionReadables().find((x) => x.approvalId === approvalId);
    if (reason === 'made-again') {
      const newer = readable && this.d.store.dispatchesOn(rb.repository, rb.prNumber).some((x) => x.approvalId !== approvalId && x.at > readable.at);
      if (!newer) return { ok: false, status: 409, error: 'made-again-needs-a-newer-dispatch' };
    }
    const w = await this.d.store.write('pr-description-closure', { approvalId, reason, closedBy: closedBy.slice(0, 200) }, `tj:pr-description-closure:${approvalId}`);
    if (!w.ok) return { ok: false, status: 409, error: 'not-recorded' };
    this.open.delete(approvalId);
    this.ledger.add(`closed:${approvalId}`);
    if (rb.result !== 'previous-text') this.closedLines.push(`${link(rb)}: ${rb.result} closed by ${closedBy.slice(0, 80)} (${reason}).`);
    return { ok: true };
  }

  /**
   * On every lease acquisition (and at boot): what is pending is read again from the records, which include
   * whatever another holder recorded meanwhile. Open results this machine is not yet following are added;
   * closures another holder recorded in the last hour (one listing cycle) and this machine has not listed
   * are queued for the next listing, since that holder may have lost the lease before its hourly item.
   */
  private rebuild(): void {
    this.passed.clear(); this.failures.clear(); this.retryAt.clear(); this.finalReadAt.clear();
    const now = this.now();
    for (const x of this.d.store.descriptionReadables()) {
      const rb = this.d.store.readback(x.approvalId);
      if (!rb || rb.result === 'match' || this.d.store.closure(x.approvalId) || now - Date.parse(rb.at) > REBUILD_WINDOW_MS) continue;
      if (this.open.has(x.approvalId) || this.ledger.has(`raised:${x.approvalId}`)) continue;
      // Assume it was posted to the caller when recorded; the Chief hears an hour after that.
      this.open.set(x.approvalId, { readable: x, result: rb.result, observedSha: rb.observedSha, since: Date.parse(rb.at), restarted: false });
    }
    for (const c of this.d.store.allClosures()) {
      if (this.ledger.has(`closed:${c.approvalId}`) || now - Date.parse(c.at) > HOUR) continue;
      this.ledger.add(`closed:${c.approvalId}`);
      this.open.delete(c.approvalId);
      const rb = this.d.store.readback(c.approvalId);
      if (rb && rb.result !== 'previous-text' && rb.result !== 'match') this.closedLines.push(`${link(rb)}: ${rb.result} closed by ${c.closedBy.slice(0, 80)} (${c.reason}).`);
    }
  }

  private isDue(x: PrDescriptionReadable): boolean {
    if (this.inFlight.has(x.approvalId)) return false;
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
      if (!r.ok) {
        const n = (this.failures.get(x.approvalId) ?? 0) + 1;
        this.failures.set(x.approvalId, n);
        const next = readbackAfterFailedRead({ failures: n, dispatchedAtMs: Date.parse(x.at), nowMs: now, final, retryAfterMs: r.retryAfterMs });
        if (next.action === 'unknown') { await this.record(x, 'unknown'); return; }
        if (next.action === 'final') { this.retryAt.delete(x.approvalId); this.finalReadAt.set(x.approvalId, next.atMs); return; }
        this.retryAt.set(x.approvalId, next.atMs);
        return;
      }
      this.retryAt.delete(x.approvalId);
      const sha = bodySha(r.pr.body);
      if (sha === x.newBodySha) { await this.record(x, 'match', sha); return; }
      if (reached < READBACK_POINTS_MS.length - 1 && !final) { this.passed.set(x.approvalId, reached); return; }
      await this.record(x, x.oldBodySha === null ? 'not-matched' : sha === x.oldBodySha ? 'previous-text' : 'mismatch', sha);
    } finally {
      this.inFlight.delete(x.approvalId);
    }
  }

  private async record(x: PrDescriptionReadable, result: PrDescriptionReadbackResult, observedSha?: string): Promise<void> {
    const w = await this.d.store.write('pr-description-readback', {
      approvalId: x.approvalId, prNumber: x.prNumber, repository: x.repository, result, ...(observedSha ? { observedSha } : {}),
    }, `tj:pr-description-readback:${x.approvalId}`);
    this.passed.delete(x.approvalId); this.failures.delete(x.approvalId); this.retryAt.delete(x.approvalId); this.finalReadAt.delete(x.approvalId);
    // The first record for an approval wins; a later one is logged and dropped.
    if (!w.ok) { this.d.log?.('pr-description-readback-not-recorded', { approvalId: x.approvalId, result }); return; }
    // Maturation evidence (ladder trustJourney.prDescriptionCard): a match is a run, any other result a harm sample.
    featureEvidence.record('trustJourney.prDescriptionCard', result === 'match'
      ? { kind: 'fired', reason: 'readback-match', context: { repository: x.repository, prNumber: x.prNumber } }
      : { kind: 'error', reason: `readback-${result}`, context: { repository: x.repository, prNumber: x.prNumber } });
    if (result === 'match') { this.closeFollowedUp(x.approvalId); return; }
    await this.postToCaller(x, result, observedSha);
  }

  /** A later edit's `match` closes earlier open results on that pull request it was made against. */
  private closeFollowedUp(matchedApprovalId: string): void {
    const later = this.d.store.descriptionReadables().find((x) => x.approvalId === matchedApprovalId);
    if (!later || later.oldBodySha === null) return;
    for (const [id, o] of [...this.open]) {
      if (id === matchedApprovalId || o.readable.prNumber !== later.prNumber || o.readable.repository.toLowerCase() !== later.repository.toLowerCase()) continue;
      if (later.at > o.readable.at && o.observedSha && later.oldBodySha === o.observedSha) this.open.delete(id);
    }
  }

  private async postToCaller(x: PrDescriptionReadable, result: Exclude<PrDescriptionReadbackResult, 'match'>, observedSha?: string): Promise<void> {
    const what: Record<typeof result, string> = {
      'previous-text': 'The description still reads as it did before the edit: the write may never have happened, or someone restored the old text.',
      mismatch: 'The description holds other text than the approved edit; a person may have edited it since.',
      'not-matched': 'The description does not read as the approved edit.',
      unknown: 'The description could not be read back, so whether the edit landed is unknown.',
    };
    const text = `${link(x)}: the approved description edit did not read back as approved. ${what[result]} Check the pull request, then either make the edit again with a new card, or close this result with a reason through the readback resolve route for approval ${x.approvalId}.`;
    let posted = false;
    try { posted = x.caller ? await this.d.postToCaller(x.caller, text) : false; }
    catch (err) { this.d.log?.('pr-description-readback-caller-post-failed', { error: err instanceof Error ? err.message : String(err) }); } // @silent-fallback-ok: an unposted result goes to the Chief at once below
    const open: OpenResult = { readable: x, result, observedSha, since: this.now(), restarted: false };
    if (!posted) { this.ledger.add(`raised:${x.approvalId}`); await this.raise(this.attentionLine(open)); return; } // no topic: the Chief hears at once
    this.open.set(x.approvalId, open);
  }

  private async deadlines(): Promise<void> {
    const now = this.now();
    for (const [id, o] of [...this.open]) {
      if (this.d.store.closure(id)) { this.open.delete(id); continue; }
      const step = readbackChiefStep({ sinceMs: o.since, restarted: o.restarted }, now, !!this.d.freshCardPending?.(o.readable.repository, o.readable.prNumber));
      if (step === 'wait') continue;
      if (step === 'restart') { o.since = now; o.restarted = true; continue; }
      this.open.delete(id);
      this.ledger.add(`raised:${id}`);
      await this.raise(this.attentionLine(o));
    }
    // Closed results are still listed, in the next hourly item.
    if (this.closedLines.length && (!this.attention || now - this.attention.openedAt >= HOUR)) {
      const lines = this.closedLines.splice(0);
      for (const line of lines) await this.raise(line);
    }
  }

  private attentionLine(o: OpenResult): string {
    const x = o.readable;
    const hashes = `expected ${short(x.newBodySha)}, found ${short(o.observedSha)}, before the edit ${short(x.oldBodySha)}`;
    switch (o.result) {
      case 'mismatch': return `${link(x)}: the description does not match the approved edit (${hashes}). A person may have edited it since; please look.`;
      case 'not-matched': return `${link(x)}: a small approved description edit does not read back (${hashes}).`;
      case 'unknown': return `${link(x)}: the description could not be read back after the approved edit (expected ${short(x.newBodySha)}), so whether it landed is unknown.`;
      default: return `${link(x)}: the approved description edit is not on the pull request; the previous text is still there (${hashes}).`;
    }
  }

  private async raise(line: string): Promise<void> {
    const now = this.now();
    if (!this.attention || now - this.attention.openedAt >= HOUR) {
      this.attention = { openedAt: now, item: { id: `pr-description-readback-${new Date(now).toISOString().slice(0, 16)}`, title: 'Pull request description edits that did not read back as approved', lines: [] } };
    }
    this.attention.item.lines.push(line);
    try { await this.d.raiseAttention({ ...this.attention.item, lines: [...this.attention.item.lines] }); }
    catch (err) { this.d.log?.('pr-description-readback-attention-failed', { error: err instanceof Error ? err.message : String(err) }); } // @silent-fallback-ok: the readback record is already durable; the item is a prompt
  }
}
