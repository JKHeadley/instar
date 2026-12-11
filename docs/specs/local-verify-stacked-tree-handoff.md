# Stacked Tree Local Verify Handoff

## Purpose

Allow a complete green PR run to reach the merge step when another PR has moved `main`, but only when the run still proves the exact tree GitHub will merge. This avoids spending another full local run on an unchanged tested tree.

## Acceptance

- The coordinator holds its existing merge hold while it reads the current remote `main`, PR head/base and GitHub's prospective merge commit.
- The PR run must be successful, unborrowed, complete across all gating lanes, and match the installed verifier, policy and Node version.
- If the PR's recorded base differs from current `main`, its base tree must equal the current main tree. GitHub's prospective merge evidence must be open, mergeable, based on that exact current main SHA, have the pinned PR head as its other parent, and have a tree equal to the recorded `mergeTree`.
- The watcher re-reads the PR base and head, main health and hold state before acting. `safe-merge` re-reads the base, head, open state and hold immediately before the GitHub merge request. Missing or changed evidence refuses the handoff and requests the ordinary full verification.
- The merge API pins the PR head but cannot atomically pin the base. If another merge lands after the final read, compare the actual landing tree with the tested `mergeTree`. Equal trees use the existing equal-tree proof and credit checks. A different tree receives no credit, writes `stacked-landing-tree-differs`, and immediately queues a full main verification.
- Tree equality is about file contents. The existing PR landing association, signed or exact local run provenance, verifier, policy, complete-lane, health, lease and audit-input checks remain in force. No known test or build in this path depends on commit ancestry or metadata.

## Fallback and recovery

Every failed read, incomplete proof, lease or head change, red main, open hold, or prospective-tree mismatch keeps the full-run path. A red main continues to hold merges under the existing rule. An actual landing-tree mismatch cannot earn credit and triggers a current-main verification.

## Rollback

Revert the stacked-handoff changes to `LocalVerifyService`, the merge watcher, `MergeRunner`, and `safe-merge.mjs`. Ordinary PR verification and merge handoff return to the existing behavior. No durable schema is added.
