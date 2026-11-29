/**
 * Project Momentum S11: the approved plan (docs/specs/project-momentum-s11-purpose-review.md §3, case 30).
 *
 * Pure. A plan the owner sent is approved only when a verified approval message from the owner is found at or after
 * it. A plan with no approval message found reads "approval not found" and is never treated as approved. The plan items
 * an owner-approved plan names feed the tree check (§8): a mismatch on one of them is the owner's to release.
 */

export type PlanApproval = 'approved' | 'approval-not-found' | 'none';

export interface PlanSpanRef {
  kind: 'origin' | 'change' | 'plan' | 'plan-approval' | string;
  messageId: string;
  at: number;
  /** Passed §4 (exact match and currency). An unverified approval never approves. */
  verified: boolean;
  /** 'owner' for the owner's own message; anything else never approves a plan. */
  attributedTo?: string | null;
}

/**
 * Decide the record's plan approval. An approval needs a verified owner `plan-approval` span at or after the newest
 * plan; an approval with no plan detected still names an approved plan (the approval message itself refers to it).
 */
export function decidePlanApproval(spans: ReadonlyArray<PlanSpanRef>): PlanApproval {
  const owner = (s: PlanSpanRef) => s.attributedTo === undefined || s.attributedTo === 'owner';
  const plans = spans.filter((s) => s.kind === 'plan' && owner(s));
  const approvals = spans.filter((s) => s.kind === 'plan-approval' && s.verified && owner(s));
  if (plans.length === 0) return approvals.length ? 'approved' : 'none';
  const newestPlan = Math.max(...plans.map((p) => p.at));
  return approvals.some((a) => a.at >= newestPlan) ? 'approved' : 'approval-not-found';
}

/**
 * The approved plan's message references for the tree check, from a stored `purpose-record` body. Empty unless the
 * record's planApproval is 'approved': an unapproved plan has no owner-approved items.
 */
export function ownerApprovedPlanItems(record: { planApproval?: unknown; quotes?: unknown } | null | undefined): string[] {
  if (!record || record.planApproval !== 'approved' || !Array.isArray(record.quotes)) return [];
  return (record.quotes as Array<{ kind?: unknown; messageId?: unknown; verified?: unknown }>)
    .filter((q) => (q.kind === 'plan' || q.kind === 'plan-approval') && q.verified === true && typeof q.messageId === 'string')
    .map((q) => q.messageId as string);
}
