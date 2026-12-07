/** Project Momentum S11 accuracy over time (docs/specs/project-momentum-s11-purpose-review.md §10). */
import { describe, it, expect } from 'vitest';
import { gradeOutcomes, accuracySummary, outcomesExtension, DP_PURPOSE_REVIEW } from '../../src/core/PurposeOutcomes.js';
import type { PurposePassContext, PurposeWrite } from '../../src/core/PurposeReviewService.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const A = 'telegram:1';
const rec = (type: string, conversationKey: string, body: Record<string, unknown>): MomentumUnionEntry => ({ origin: 'm', data: { recordType: type, writerRole: 'server', conversationKey, recordKey: `${type}:${Math.random()}`, op: 'put', hlc: { physical: 1, logical: 0, node: 'm' }, body } });
function ctxWith(entries: MomentumUnionEntry[]) {
  const writes: PurposeWrite[] = [];
  const ctx = { epoch: 3, mode: 'observe', now: 10_000, entries, registry: [], ask: async () => ({ kind: 'refused', why: 'error' }),
    write: (r: PurposeWrite) => { writes.push(r); entries.push(rec(r.type, r.conversationKey, r.body)); return { outcome: 'emitted' }; } } as unknown as PurposePassContext;
  return { ctx, writes };
}

describe('S11 outcomes (§10)', () => {
  it('S11 case 83: verdict and brief outcomes reach the decision-quality meter, and the document shows corrected of assessed beside the total', () => {
    const entries = [
      rec('purpose-verdict', A, { conversationKey: A, slotId: 'daily-20261128', verdict: 'drifted' }),
      rec('purpose-verdict', A, { conversationKey: A, slotId: 'daily-20261129', verdict: 'aligned' }),
      rec('purpose-verdict', A, { conversationKey: A, slotId: 'daily-20261127', verdict: 'partly' }),
      rec('purpose-verdict', A, { conversationKey: A, slotId: 'window-20261129-0900', verdict: 'couldnt-check' }),
      rec('purpose-brief', A, { conversationKey: A, briefId: 'brief-1', state: 'delivered' }),
      rec('purpose-brief', A, { conversationKey: A, briefId: 'brief-2', state: 'not-sent-observe' }),
    ];
    const graded: Array<{ decisionPoint: string; subjectRef: string; outcome: string }> = [];
    const { ctx, writes } = ctxWith(entries);
    const d = {
      ownerCorrections: () => [
        { verdictSlotId: 'daily-20261128', at: 9_000, agreed: false, upstream: { kind: 'message-left-out' as const, ref: '150818' } },
        { verdictSlotId: 'daily-20261129', at: 9_500, agreed: true },
      ],
      deliverableAfterBrief: (_k: string, id: string) => (id === 'brief-1' ? 'met' as const : 'open' as const),
      grade: (g: { decisionPoint: string; subjectRef: string; outcome: 'right' | 'wrong' | 'unknown' }) => { graded.push(g); },
    };
    expect(gradeOutcomes(ctx, d)).toBe(4);
    expect(writes.map((w) => w.body.outcome)).toEqual(['corrected-by-owner', 'upstream-wrong-message-left-out', 'confirmed-by-owner', 'delivery-followed-brief']);
    expect(graded.every((g) => g.decisionPoint === DP_PURPOSE_REVIEW)).toBe(true);
    expect(graded.map((g) => g.outcome)).toEqual(['wrong', 'wrong', 'right', 'unknown']); // a brief followed by delivery is an association, never graded right
    expect(accuracySummary(entries)).toEqual({ total: 3, assessed: 2, corrected: 1, unknown: 1, briefsSettled: 1, briefsFollowedByDelivery: 1 });
    // Idempotent across ticks.
    expect(gradeOutcomes(ctx, d)).toBe(0);
  });

  it('unreadable corrections leave verdicts unassessed (unknown), never graded right', async () => {
    const entries = [rec('purpose-verdict', A, { conversationKey: A, slotId: 'daily-20261129', verdict: 'aligned' })];
    const { ctx, writes } = ctxWith(entries);
    await outcomesExtension({ ownerCorrections: () => { throw new Error('history down'); }, deliverableAfterBrief: () => 'open', grade: () => undefined }).onTick!(ctx);
    expect(writes).toHaveLength(0);
    expect(accuracySummary(entries)).toMatchObject({ total: 1, assessed: 0, unknown: 1 });
  });
});
