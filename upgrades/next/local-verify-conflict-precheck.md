<!-- bump: patch -->

## What Changed

Local Verify now checks GitHub's definite mergeability result before admitting a pull request and when `main` moves. A confirmed conflict is removed from the runnable line and reported once for that pull request head through the existing operator notice path. When `main` moves, starts wait only while the bounded runnable queue is checked; the longer waiting list is checked in the background, and each pull request is checked again before admission. Unknown mergeability remains eligible, and a conflict is released only after a fresh read confirms the same head is mergeable against the current `main`.

## What to Tell Your User

A pull request that conflicts with the current main branch will be reported and kept out of the verifier line until it is updated or becomes mergeable. It will no longer occupy a test slot just to discover that conflict. A change in main may briefly pause starts while pull requests already in the runnable queue are checked; waiting pull requests do not pause starts.

## Summary of New Capabilities

Local Verify can keep confirmed merge conflicts out of the test line and notify the configured operator using its existing notice path.

## Evidence

`tests/unit/localVerify/LocalVerifyService.test.ts` checks conflict refusal and one notice per head, keeps unknown mergeability eligible, and removes an already queued pull request when a new main head makes it conflict. The focused Local Verify service suite and TypeScript check are recorded with the handoff screen.
