# Side-Effects Review — Group: the attachment route closes the file before it answers

**Version / slug:** `group-attachment-answer-after-close`

**Change class:** correction — corrects: observed: the attachment route answered before it closed the file and freed the device's place, so an immediate second request was refused as busy — surface: an answer from the exact attachment route leaves after the file is closed, and a refusal also after the place is free

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/server/mobileAttachmentContentRoute.ts and its route tests | attachment-answer-after-close.md | through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; no new controller, loop or timer.

## Signal vs authority
No authority added.

## Multi-machine posture
Machine-local by design, as before.

## Rollback cost
Revert the commit. No setting or stored data changes.

## Seen before

- **Searched:** the history of mobileAttachmentContentRoute.ts and our full-run journal since 1 December (499 finished runs)
- **Found:** 2026-12-01, #3807, which added the route; no earlier change to this file and no run whose final result names this test file
- **Differs:** this is the first correction of the order in which the route closes, frees and answers

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
