# Give a marked manual merge one minute before routine main starts

**Change class:** correction — corrects: observed: a routine main check began at 13:21:53 Pacific on December 12 between the held handoff and the manual landing of PR 4623 — surface: Local Verify main scheduling

After a verified current-base handoff finds a marked manual-merge hold, routine checks on that base can wait for up to sixty seconds. Both machines apply the hold and release it as soon as main advances. Unhealthy main, required checks and the scheduling ceiling bypass the wait.

## Seen before

Reviewed the December 12 PR 4623 audit and the installed Local Verify path. The service already has a bounded automatic merge hold and an exact-tree landing proof. This change closes the observed gap using those existing controls.

The companion late-parent recheck covers a merge that lands after an old-head check already started. The grace itself does not establish a baseline or grant credit.

## Second-pass review

**Reviewer:** One Decision Card (echo-one-decision-card)

CONCUR on exact tree 87881cc0 at 13:31 Pacific, handoff 47421a41-4b0d-4167-8f5b-5d4e59e56926. No required changes.
