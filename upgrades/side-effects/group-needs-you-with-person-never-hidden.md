# Side-Effects Review — Group: Needs You never hides a card that waits on the person

**Version / slug:** `group-needs-you-with-person-never-hidden`

**Change class:** correction — corrects: observed: with the owner-admission filter on, both projections hid every "looks done and needs your OK" project wait, four of them the owner's own decisions, and the replay counted none as lost — surface: a Work Board card marked with-person and its linked Chief of Staff wait stay on the Needs You list for every client contract

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/server/ownerNeedsSources.ts, src/server/needsRoutes.ts, dashboard/console/work-model.js, dashboard/console/needs-model.js and their tests | needs-you-with-person-never-hidden.md | through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; no new controller, loop or timer.

## Signal vs authority
No authority added.

## Multi-machine posture
As before: each machine composes its own list.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the history of src/server/ownerNeedsSources.ts
- **Found:** #4178 (2026-12-02) added the confirm-wait hide
- **Differs:** this reverses it and adds a with-person guard plus a replay count

## 6b. Operator-surface quality

The surface is the Needs You list (`dashboard/console/needs-model.js` row titles and `work-model.js` row facts); no page layout, button or style changes.

1. **Leads with the primary action?** Yes. Each row is the ask itself and opens the page where it is done. A card that waits on the person now always keeps its row, so the owner's own decisions are no longer missing from the list. The two feedback approvals each lead with what to approve.
2. **Zero raw internals as primary content?** Yes. Row text is plain words; the `board.withPerson` fact and the replay counts are data fields and are never shown.
3. **Destructive actions de-emphasized?** Not applicable: the change adds no destructive action; rows only link to the page where the owner acts.
4. **Plain language + phone width?** Yes. The two feedback titles ("Feedback: approve the model that sorts incoming reports" / "Feedback: approve the model that picks reports to fix") were shortened so each fits in two lines at 390 px, checked on the screenshots below; no horizontal scroll.

## 6c. Delight the user

Before, two different feedback decisions showed as one row, "Feedback is waiting on one approval from you.", with "2 of these" under it, so the second decision could only be found on the feedback page. After, each decision has its own row and says what is being approved.

1. **Clear visual hierarchy:** the title is the ask; the grey line under it is the detail.
2. **One obvious next action:** each row opens the feedback page where that one approval is made.
3. **Calm spacing and type:** the console's own row styles, unchanged; two short rows instead of one crowded one.
4. **No internal ids or raw formatting:** none in either row.
5. **Polish matched across surfaces:** the rows come from the shared console model the dashboard and the apps embed, so every surface gets the same titles; no native app code changes.

- Before: upgrades/side-effects/screenshots/needs-you-with-person-never-hidden/needs-feedback-before.png
- After: upgrades/side-effects/screenshots/needs-you-with-person-never-hidden/needs-feedback-after.png

These are local-file fixtures at 390 px, using the console stylesheet and the real model output of the feedback source before and after this change.

## Second-pass review

**Reviewer:** independent non-author agent review, 2026-12-20. Round 1: DO NOT CONCUR on one high finding: the schema 2 fold keyed only on a link, so two approvals or attention asks with the same title but different actions could merge and lose the second action. Fixed: the fold now takes only plain-link rows with no ask id, and the unit test covers approval and attention pairs. Also taken: the any-contract test now asserts the card in v2 and the combined row in v1, and one stale test comment was fixed. Left as designed: schema 2 shows a Chief of Staff wait once through its card only when both name the same wait episode (live data: all six match), so a card with no episode shows beside its row, as before. Every other part was checked and found correct: the ownerAction readers, grace copies, ordering, replay bookkeeping and async order.

Screenshots (2026-12-20): an independent non-author agent reviewer inspected upgrades/side-effects/screenshots/needs-you-with-person-never-hidden/needs-feedback-before.png and upgrades/side-effects/screenshots/needs-you-with-person-never-hidden/needs-feedback-after.png and concurred. Before shows one row whose title says "one approval" while its subtitle says two. After shows two rows, each with its own title and arrow, wrapping in two lines at 390 px with no clipping, overflow or internal ids. The reviewer suggested a non-blocking wording tweak, putting the distinguishing words first; it was left as is so both rows still read as feedback approvals.
