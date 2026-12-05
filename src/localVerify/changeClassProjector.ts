/**
 * The change-class verdict for the `instar/local-verify` projection (docs/specs/fix-classification.md §2).
 *
 * safe-merge is the authority; this only lets the required status show red on a PR safe-merge will
 * refuse for POLICY, so a lag is acceptable. The verdict comes from the installed safe-merge run as
 * `--check-only` in a child process, so the projection never imports the judge (a judge edit does
 * not change the verifier version) and the server's event loop never blocks on GitHub reads.
 *
 * The read budget (§2 "Read budget"): about 30 GitHub requests a reconcile pass, checked between
 * PRs and never inside one, so an evaluation that starts always finishes; an overrun is debited
 * from the following passes until repaid; PRs are taken least recently computed first. A rate
 * limit stops the pass, and the interrupted PR keeps its previous verdict and its place.
 */

import { describeFailureSafely } from '../core/safeErrorDetail.js';

export type ChangeClassState = 'pass' | 'policy' | 'transient' | 'unknown';

export interface ChangeClassVerdict { state: ChangeClassState; reason?: string }

export interface CheckOutcome {
  verdict: ChangeClassVerdict;
  /** GitHub requests the check made (every page counts). */
  requests: number;
  rateLimited: boolean;
}

export interface ProjectorCandidate {
  pr: number;
  /** Changes when the PR's head, its updatedAt, its verify record or main's head changes. */
  key: string;
}

interface Entry { key: string; verdict: ChangeClassVerdict; computedAt: number }

export const CHANGE_CLASS_PROJECTION = Object.freeze({ budgetPerPass: 30, maxAgeMs: 15 * 60_000, evaluationMaxRequests: 170 });

export class ChangeClassProjector {
  private readonly entries = new Map<number, Entry>();
  private readonly lastStarted = new Map<number, number>();
  private debt = 0;

  constructor(private readonly deps: {
    check(pr: number): Promise<CheckOutcome>;
    now(): number;
    log?(event: Record<string, unknown>): void;
    budgetPerPass?: number;
    maxAgeMs?: number;
  }) {}

  /** The cached verdict, only while it still describes this exact PR state. */
  verdictFor(pr: number, key: string): ChangeClassVerdict | null {
    const e = this.entries.get(pr);
    return e && e.key === key ? e.verdict : null;
  }

  /** Outstanding debt in requests (for tests and the pass log). */
  outstandingDebt(): number { return this.debt; }

  /** One reconcile pass: recompute due PRs within the budget. Never throws. */
  async pass(candidates: ProjectorCandidate[]): Promise<{ evaluated: number; spent: number; rateLimited: boolean }> {
    const budget = this.deps.budgetPerPass ?? CHANGE_CLASS_PROJECTION.budgetPerPass;
    const maxAge = this.deps.maxAgeMs ?? CHANGE_CLASS_PROJECTION.maxAgeMs;
    const now = this.deps.now();
    const live = new Set(candidates.map((c) => c.pr));
    for (const pr of [...this.entries.keys()]) if (!live.has(pr)) { this.entries.delete(pr); this.lastStarted.delete(pr); }

    const due = candidates.filter((c) => {
      const e = this.entries.get(c.pr);
      return !e || e.key !== c.key || now - e.computedAt >= maxAge;
    });
    // Least recently computed first: never-started PRs, then the oldest start.
    due.sort((a, b) => (this.lastStarted.get(a.pr) ?? -1) - (this.lastStarted.get(b.pr) ?? -1) || a.pr - b.pr);

    const available = budget - this.debt;
    let spent = 0;
    let evaluated = 0;
    let rateLimited = false;
    for (const c of due) {
      if (spent >= available) break; // checked between PRs, never inside one
      let out: CheckOutcome;
      try {
        out = await this.deps.check(c.pr);
      } catch (e) {
        out = { verdict: { state: 'unknown', reason: describeFailureSafely(e) }, requests: 0, rateLimited: false };
      }
      spent += Math.max(0, out.requests);
      if (out.rateLimited) { rateLimited = true; break; } // keeps its previous verdict and its place
      this.lastStarted.set(c.pr, now);
      // An unknown result never overwrites a known verdict for the same PR (a hung check must not
      // clear a policy refusal); it still moves the PR to the back of the order.
      const prev = this.entries.get(c.pr);
      if (out.verdict.state === 'unknown' && prev && prev.verdict.state !== 'unknown') {
        this.entries.set(c.pr, { ...prev, computedAt: now });
      } else {
        this.entries.set(c.pr, { key: c.key, verdict: out.verdict, computedAt: now });
      }
      evaluated++;
    }
    this.debt = Math.max(0, this.debt + spent - budget);
    this.deps.log?.({ event: 'change-class-projection', due: due.length, evaluated, spent, debt: this.debt, rateLimited });
    return { evaluated, spent, rateLimited };
  }
}

/** Map one `safe-merge --check-only` result line to a check outcome. */
export function checkOutcomeFromResult(result: Record<string, unknown> | null): CheckOutcome {
  // No count (a timeout, a crash, or an earlier refusal that reports none) is charged as the most one
  // evaluation can spend, so the budget fails closed (second pass, finding 6).
  const reported = result && result.requests !== undefined && result.requests !== null ? Number(result.requests) : NaN;
  const requests = Number.isFinite(reported) ? reported : CHANGE_CLASS_PROJECTION.evaluationMaxRequests;
  const r = String(result?.result ?? '');
  const reason = typeof result?.reason === 'string' ? result.reason : undefined;
  if (r === 'deferred:rate-limited') return { verdict: { state: 'unknown', reason }, requests, rateLimited: true };
  if (r === 'change-class:pass' || r === 'change-class:not-applicable') return { verdict: { state: 'pass' }, requests, rateLimited: false };
  if (r === 'refused:change-class-policy') return { verdict: { state: 'policy', reason }, requests, rateLimited: false };
  if (r === 'refused:change-class-transient') return { verdict: { state: 'transient', reason }, requests, rateLimited: false };
  // Another safe-merge refusal reached first (pairing, base, draft): no change-class verdict.
  return { verdict: { state: 'unknown', reason: r || 'no result line' }, requests, rateLimited: false };
}
