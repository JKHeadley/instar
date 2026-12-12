# Recheck a two-parent landing after its clean parent finishes

**Change class:** correction — corrects: observed: the late-parent credit path refused the two-parent landing of PR 4623 on December 12 — surface: Local Verify late-parent credit

When a local parent check finishes after main advances, the verifier can now apply its existing exact-tree merge-commit proof to the current two-parent landing. It still checks both parents, the merge association, the exact tested tree, lease and health. Required main checks still run.

## Seen before

Reviewed the December 12 PR 4623 audit and the installed Local Verify path. The service already has a bounded automatic merge hold and an exact-tree landing proof. This change closes the observed gap using those existing controls.

This recheck applies when an old-head check already started and finishes clean. If the companion grace prevented that start, ordinary credit still depends on the existing last-green baseline and exact-tree proof.

## Second-pass review

**Reviewer:** One Decision Card (echo-one-decision-card)

CONCUR on exact tree c69ee06e at 13:31 Pacific, handoff 47421a41-4b0d-4167-8f5b-5d4e59e56926. No required changes.
