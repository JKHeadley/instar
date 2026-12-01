import { createHash } from 'node:crypto';

export interface ProjectAnchorBatchSource {
  conversationKey: string;
  messageId: string;
  at: string;
}

export interface ProjectAnchorBatchRow {
  projectId: string;
  projectVersion: number;
  conversationKey: string;
  title: string;
  purpose: string;
  source: ProjectAnchorBatchSource;
  included: boolean;
}

export interface ProjectAnchorBatchReview {
  reviewId: string;
  rows: readonly ProjectAnchorBatchRow[];
}

/** Hash the exact operator-visible review. The server supplies and revalidates the rows. */
export function createProjectAnchorBatchReview(rows: readonly ProjectAnchorBatchRow[]): ProjectAnchorBatchReview {
  const ids = new Set<string>();
  const snapshot = rows.map((row) => {
    if (ids.has(row.projectId)) throw new Error('duplicate-project-in-anchor-review');
    ids.add(row.projectId);
    return { ...row, source: { ...row.source } };
  });
  const payload = snapshot.map((row) => [
    row.projectId, row.projectVersion, row.conversationKey, row.title, row.purpose,
    row.source.conversationKey, row.source.messageId, row.source.at, row.included,
  ]);
  const reviewId = createHash('sha256')
    .update(JSON.stringify(['project-purpose-review', 1, payload]))
    .digest('hex');
  return { reviewId, rows: snapshot };
}

export function selectConfirmedProjectAnchors(
  expectedReviewId: string,
  freshRows: readonly ProjectAnchorBatchRow[],
): ProjectAnchorBatchRow[] {
  const review = createProjectAnchorBatchReview(freshRows);
  if (review.reviewId !== expectedReviewId) throw new Error('project-anchor-review-stale');
  const included = review.rows.filter((row) => row.included);
  if (included.length === 0) throw new Error('project-anchor-review-empty');
  return included;
}

export interface ProjectAnchorBatchSelection {
  projectId: string;
  source: ProjectAnchorBatchSource;
  included: boolean;
}

export interface ProjectAnchorBatchApprovalStore {
  /** Resolve each selected source from authorized history and read the current project binding. */
  readReviewRows(selection: readonly ProjectAnchorBatchSelection[]): Promise<readonly ProjectAnchorBatchRow[]>;
  /** Recheck registry versions and commit all selected rows with the receipt in one transaction. */
  commit(reviewId: string, rows: readonly ProjectAnchorBatchRow[]): Promise<void>;
  hasReceipt(reviewId: string): Promise<boolean>;
}

export function createProjectAnchorBatchApproval(store: ProjectAnchorBatchApprovalStore) {
  async function preview(selection: readonly ProjectAnchorBatchSelection[]): Promise<ProjectAnchorBatchReview> {
    return createProjectAnchorBatchReview(await store.readReviewRows(selection));
  }

  return {
    preview,
    async confirm(reviewId: string, selection: readonly ProjectAnchorBatchSelection[]): Promise<void> {
      if (await store.hasReceipt(reviewId)) return;
      const rows = await store.readReviewRows(selection);
      await store.commit(reviewId, selectConfirmedProjectAnchors(reviewId, rows));
    },
  };
}
