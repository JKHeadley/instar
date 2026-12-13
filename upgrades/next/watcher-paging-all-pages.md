# What Changed

The merge watcher now reads every page of open pull requests on main instead of stopping at its 100th own pull request. A verified change ranked past that point is found by the regular pass and goes through the same checks as any other. The read fails as a whole, and nothing merges or is sent for verification from it, if any page fails or the pages do not fit together: the signed-in account changes, a page cursor repeats, a pull request is missing a detail GitHub always sends, one pull request appears twice with different details, or a check result is incomplete (for example a finished check with no result, which could otherwise look like a pass). Each complete read is logged with its page count. Automatic verification requests are now capped at three a pass, taken in rounds: each round is a fixed list of the changes ready when it began, oldest first, and changes that become ready during a round join the next one. So a large backlog no longer costs GitHub reads for every waiting change on every pass, and a change that keeps waiting always gets another turn.

At the usual ten-minute interval, the watcher can request verification for up to three changes per pass. A backlog of 55 ready changes takes 19 passes, or about three hours, to cycle through. The watcher still considers already verified changes for merging on every successful pass.

## What to Tell Your User

Verified changes no longer get stuck because too many pull requests are open; the merge line now sees all of them. If GitHub returns an incomplete list, the watcher waits for the next full read rather than acting on part of it. With many changes waiting for verification, each one is asked for in turn, a few per pass, rather than all of them every pass; a change that becomes ready waits at most the rest of the current round plus its place in the next.

## Summary of New Capabilities

Merge-watcher discovery covers every open pull request on main (bounded at 40 pages, failing loudly past it), with full per-node and per-check validation, cross-page consistency checks and a `list-read` audit line recording each listing's cost; automatic verify requests bounded to 3 a pass from a finite readiness cycle (`verify-requests-bounded` audit line with the cycle's remaining and next-cycle counts when the bound applies).

## Evidence

Unit, HTTP integration and lifecycle tests cover 99, 100, 101 and 155 open pull requests, mixed authors and drafts, an older eligible winner (#41 before #155), a green past 100 as the only eligible change, held and stale heads, duplicate page boundaries, viewer change, broken and looping cursors, rate limits, later-page failures and malformed, corrupt-check or conflicting later pages after earlier eligible rows, request bounding over many cycles with sustained arrivals, restarts and a full queue (counted at the real Local Verify request, by read kind), churn and a later verified winner, and an unchanged exact handoff. The pinned key list of a listed row now includes the base commit (`baseRefOid`, after `baseRefName`), matching the rows the listing already returns. Source type check only; the tests were not run in this build.
