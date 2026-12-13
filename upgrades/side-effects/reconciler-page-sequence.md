# Side-Effects Review — the status reconciler refuses an open-PR page sequence it cannot prove whole

**Version / slug:** `reconciler-page-sequence`

**Change class:** correction — corrects: observed: on 13 December the open pull request query requested pageInfo but the reader ignored it and accepted an incomplete final page — surface: listOpenPrs in src/localVerify/reconcilerSeams.ts

## Summary of the change

- `src/localVerify/reconcilerSeams.ts`, `listOpenPrs`: each page of the `gh api graphql --paginate --slurp` output must carry the outer `pullRequests.pageInfo` with a boolean `hasNextPage`. Every page but the last must say `hasNextPage: true` with a non-empty string `endCursor` not seen earlier in the sequence; the last page must say `hasNextPage: false`. Any other shape returns `null` (the existing failed read), never a partial list.
- The type `GqlOpenPrsPage` now names the `pageInfo` it already received.
- Unchanged: the query, page size, the existing null failure paths (HTTP failure, unparseable output, no pages, GraphQL `errors`, missing connection, bad node), the output shape, nested check-rollup truncation (`rollupTruncated`), an empty repository (one terminal page with no nodes is `[]`), a single page (array or not), and every other seam. No change to scheduling, retries, eligibility, trust or authority.
- Test fixtures: `tests/unit/localVerify/reconcilerSeams-listOpenPrs.test.ts` gains the new cases and its existing multi-page fixtures now carry valid outer `pageInfo`. Four fakes of this same read had no outer `pageInfo` and now add `pageInfo: { hasNextPage: false, endCursor: null }` and nothing else: `tests/e2e/local-verify-lifecycle.test.ts` (two) and `tests/integration/local-verify-routes.test.ts` (two).

Harm prevented: a short open-PR list read as complete. The reconciler would treat PRs on the missing pages as absent from that pass: no queue admission and no status post for them, with nothing in the logs saying the list was short.

## Decision points

- **Terminal endCursor is not checked.** GitHub returns `null` for an empty connection and a string otherwise on the last page; neither proves or breaks completeness, so either is accepted.
- **Cursor checks only where they matter.** A continuing page's cursor must be a non-empty string and new; a repeat means the same page was served again (a loop or a misbehaving pager) and fails the read.
- **No total-count check.** `totalCount` is not in the query; adding it would change the query and is not needed to prove the sequence.

## Over-block

A response GitHub truly returns always has `pageInfo` with a boolean `hasNextPage` and cursors on continuing pages, so real reads are unaffected. A failed read makes the pass back off (`list-failed`), as every other null already does.

## Under-block

The check proves the sequence is internally consistent; it cannot detect GitHub itself omitting PRs from a consistent sequence. Unchanged from before.

## Signal vs authority

A read that now fails toward "no answer" in more malformed cases. No authority added.

## Self-action

unbounded-self-action: n/a. No action is added.

## Multi-machine posture

Machine-local; only the lease holder's reconciler runs this read. No shared state.

## Rollback cost

Revert the commit. No state, config or migration.

## Seen before

Searched: upgrades/side-effects for `listOpenPrs`, `OPEN_PRS_QUERY`, `reconcilerSeams`, `hasNextPage`, `pageInfo`
Found: 2026-11-13 `local-verify-pr-list-paging` introduced this paged GraphQL read; its review relied on "a mid-pagination failure makes gh exit non-zero" and checked live that the last page had `hasNextPage: false`, but the code did not check `pageInfo`. 2026-12-13 `watcher-paging-all-pages` added the same kind of completeness checks (missing `hasNextPage`, looping cursor) to the merge watcher's separate listing (`greenPrOpenPrList.ts`).
Differs: this brings the reconciler's read to the same standard without changing its query or output, and covers the cases gh's exit code does not (a page with no `pageInfo`, a last page that claims more, a page after the end, a repeated cursor).

## Verification and review

Red cases were written first (tests-only tree, recorded in the handback). Unit tests added in `tests/unit/localVerify/reconcilerSeams-listOpenPrs.test.ts`: missing, null, empty and non-boolean outer `pageInfo`; a sequence cut short (one and two pages, last still says more); a page after a terminal page (including two empty terminal pages); continuing pages with null, missing, empty or non-string cursors; a repeated cursor; a correct three-page sequence; a single non-array page; and the existing empty-repo, shape, bot-author, truncation and failure cases. None of these tests have been run in this build (no tests or type check on the Studio); the owner runs the Mini screen, including `tests/unit/localVerify/StatusReconciler.test.ts`, the e2e and the integration file above.

## Second-pass review

**Reviewer:** One Decision Card, independent source review of 0ed8bfaf on 13 December, handoff 8a8d207b. Concurred after checking the outer page sequence, the failed-read return, four single-page fixtures and the localVerifyWiring importer.
