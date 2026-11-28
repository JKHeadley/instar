import { describe, expect, it, vi } from 'vitest';
import { createProjectAnchorBatchApproval, createProjectAnchorBatchReview, selectConfirmedProjectAnchors } from '../../src/core/ProjectAnchorBatchReview.js';

const row = {
  projectId: 'context-budget', projectVersion: 3, conversationKey: 'telegram:141133',
  title: 'Context Budget', purpose: 'Keep the original context.',
  source: { conversationKey: 'telegram:141385', messageId: '149884', at: '2026-11-26T23:09:34.000Z' },
  included: true,
};
const firstReview = createProjectAnchorBatchReview([row]);

describe('project anchor batch review', () => {
  it('accepts exactly the reviewed selection and leaves exclusions out', () => {
    const rows = [row, { ...row, projectId: 'second-project', included: false }];
    const { reviewId } = createProjectAnchorBatchReview(rows);
    expect(selectConfirmedProjectAnchors(reviewId, rows)).toEqual([row]);
  });

  it.each([
    { ...row, projectVersion: 4 },
    { ...row, conversationKey: 'telegram:141134' },
    { ...row, purpose: 'Keep a different purpose.' },
    { ...row, source: { ...row.source, messageId: '149927' } },
    { ...row, included: false },
  ])('requires a new review when the displayed row changes', (changed) => {
    expect(() => selectConfirmedProjectAnchors(firstReview.reviewId, [changed]))
      .toThrow('project-anchor-review-stale');
  });

  it('refuses duplicate projects and an empty selection', () => {
    expect(() => createProjectAnchorBatchReview([row, row])).toThrow('duplicate-project-in-anchor-review');
    const review = createProjectAnchorBatchReview([{ ...row, included: false }]);
    expect(() => selectConfirmedProjectAnchors(review.reviewId, review.rows)).toThrow('project-anchor-review-empty');
  });
});

describe('batch approval orchestration', () => {
  const selection = [{ projectId: row.projectId, source: row.source, included: true }];

  it('commits only a fresh snapshot and uses the receipt on retry', async () => {
    let receipt: string | null = null;
    const readReviewRows = vi.fn(async () => [row]);
    const commit = vi.fn(async (reviewId: string) => { receipt = reviewId; });
    const approval = createProjectAnchorBatchApproval({
      readReviewRows, commit, hasReceipt: async (reviewId) => reviewId === receipt,
    });
    const review = await approval.preview(selection);
    readReviewRows.mockResolvedValueOnce([{ ...row, projectVersion: row.projectVersion + 1 }]);
    await expect(approval.confirm(review.reviewId, selection)).rejects.toThrow('project-anchor-review-stale');
    expect(commit).not.toHaveBeenCalled();
    await approval.confirm(review.reviewId, selection);
    await approval.confirm(review.reviewId, selection);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledWith(review.reviewId, [row]);
  });
});
