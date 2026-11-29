/** Project Momentum S11: the approved plan (docs/specs/project-momentum-s11-purpose-review.md §3; case 30). */
import { describe, it, expect } from 'vitest';
import { decidePlanApproval, ownerApprovedPlanItems } from '../../src/core/PurposePlanApproval.js';
import { buildPurposeRecord, buildRecordPrompt, type CandidateMessage } from '../../src/core/PurposeRecordBuilder.js';
import type { PurposeWrite } from '../../src/core/PurposeReviewService.js';

const KEY = 'telegram:149855';
const open = { kind: 'all-bearers' as const, sources: [KEY] };

describe('S11 plan approval (§3)', () => {
  it('S11 case 30: an unapproved plan reads "approval not found" and is never treated as approved', () => {
    expect(decidePlanApproval([{ kind: 'plan', messageId: '1', at: 1, verified: true, attributedTo: 'owner' }])).toBe('approval-not-found');
    expect(decidePlanApproval([{ kind: 'plan', messageId: '1', at: 1, verified: true }, { kind: 'plan-approval', messageId: '2', at: 2, verified: true }])).toBe('approved');
    // An approval that failed verification, or came before the newest plan, or from a teammate, approves nothing.
    expect(decidePlanApproval([{ kind: 'plan', messageId: '1', at: 1, verified: true }, { kind: 'plan-approval', messageId: '2', at: 2, verified: false }])).toBe('approval-not-found');
    expect(decidePlanApproval([{ kind: 'plan-approval', messageId: '2', at: 2, verified: true }, { kind: 'plan', messageId: '3', at: 3, verified: true }])).toBe('approval-not-found');
    expect(decidePlanApproval([{ kind: 'plan', messageId: '1', at: 1, verified: true }, { kind: 'plan-approval', messageId: '2', at: 2, verified: true, attributedTo: 'teammate:x' }])).toBe('approval-not-found');
    expect(decidePlanApproval([{ kind: 'origin', messageId: '1', at: 1, verified: true }])).toBe('none');
  });

  it('S11 case 30: the record builder stores "approval-not-found" for a plan with no approval, and the tree check sees no plan items', async () => {
    const plan = 'first ship the reader, then the writer, then retire the scripts';
    const msgs: CandidateMessage[] = [{ messageId: '1', conversationKey: KEY, text: plan, at: 1, sender: 'owner', access: open }];
    const writes: PurposeWrite[] = [];
    await buildPurposeRecord({
      candidates: async () => ({ messages: msgs, coverage: { conversations: [KEY], machines: ['m1'], through: 2, complete: true } }),
      ask: async () => JSON.stringify({ messages: [{ messageId: '1', direction: true, kind: 'plan', spans: [{ text: plan, endorsed: { kind: 'own-voice-continuous', messageId: '1', reason: 'his own plan' }, keepsQualifications: true, supersededLater: false }] }] }),
      previous: () => null, write: (r) => { writes.push(r); return { outcome: 'emitted' }; }, scrub: (t) => t, leaseEpoch: () => 7, now: () => 10,
    }, { conversationKey: KEY, title: 'x' });
    const rec = writes.find((w) => w.type === 'purpose-record')!.body;
    expect(rec.planApproval).toBe('approval-not-found');
    expect(ownerApprovedPlanItems(rec)).toEqual([]);
    expect(ownerApprovedPlanItems({ planApproval: 'approved', quotes: [{ kind: 'plan', messageId: 'p', verified: true }, { kind: 'change', messageId: 'c', verified: true }] })).toEqual(['p']);
  });

  it('the record prompt asks the model to mark plan messages', () => {
    expect(buildRecordPrompt('x', [])).toContain('"plan"');
  });
});
