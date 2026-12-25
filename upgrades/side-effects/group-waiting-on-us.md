# Side-Effects Review — A question waits until we have done our part

**Version / slug:** `group-waiting-on-us`

**Change class:** correction — corrects: observed: on 25 December 2026 two of the five rows on the owner's Needs You list asked for a judgment the owner could not give yet, because the agents had not finished their own part — surface: the Needs You list

## Three questions

1. **Harm removed, and how often:** two of the five rows on the owner's Needs You list on 25 December 2026 asked for a judgment the owner could not give yet.
2. **Smallest change:** one dated record on the item, written only by the Chief of Staff session. The check that already honours the owner's "Not yet" honours it in the same place.
3. **Left out on purpose:** any automatic rule that decides which rows to hide; any new page, button or message; a way for other sessions to write it.

## What changes

- `src/core/ChiefOfStaffAgentWait.ts` (new): the record, its bounds and four small pure functions.
- `src/core/ChiefOfStaffStore.ts`: the record is stored and folded. It counts only on the current binding and item text, after the newest reopen, and not once the owner tapped that item: a check taken back asks again.
- `src/core/ChiefOfStaffLoop.ts`: writing it, and one step in the project check.
- `src/server/chiefOfStaffAgentItemRoute.ts`, `routes.ts`, `memorySessionGuard.ts`: `POST /chief-of-staff/projects/:key/items/:itemId/agent-wait`.
- `src/server/workProjectsRoutes.ts`: the words on the Projects page.
- `src/data/awareness/chief-of-staff-measured-done-items.md`: the agent's own note.

## 1. Over-block

It is refused when any other judged item is open, a check does not pass, the project is paused, or the owner already checked the item. Then the row stays, as before.

## 2. Under-block

The Chief of Staff session could write an entry for something the owner could answer today. The code cannot tell whether work of ours is really open. The reason stands on the Projects page, the owner can still check the item there, and the row returns after 14 days at the latest.

## 3. Level-of-abstraction fit

The entry is one more lifecycle record beside the owner's pause and the measured items, and is read by the same check.

## 4. Signal vs authority compliance

The code holds bounds only (docs/signal-vs-authority.md). A session decides that an entry is right. The owner's authority is unchanged: no answer, item or closure is written, and any tap of the owner's on the item ends the entry for good.

## 4b. Judgment-point check

Whether our part must come first is the Chief of Staff's judgment, written down as the reason. The 14 days are the Chief of Staff's ruling of 25 December 2026 and equal the rest after the owner's "Not yet". Longer work is not refused: it needs a second entry with its own reason, so the owner sees the project at least every two weeks. The reason has 200 characters because it is one line on the project's row.

## 5. Interactions

- The project's card closes at the next check and opens again after the date, as after "Not yet".
- A real question of the project (a check fails, the project waits for an answer) still reaches the owner during the entry.
- A changed done list ends the entry.
- "Reopen" ends it. Pause and resume work as before.

## 6. External surfaces

One new route. The Projects page and every client that prints the server's state words show the new line.

## 6b. Operator-surface quality

1. **Leads with the primary action?** The row leads with who must act, until when and why. The owner has nothing to do.
2. **Zero raw internals as primary content?** Yes.
3. **Destructive actions de-emphasized?** Not applicable: no action is added.
4. **Plain language and phone width?** Yes. At 390 pixels the line wraps and nothing runs off the side.

## 6c. Delight the user

The list no longer asks too early, and the project says why. The pictures show the page code of this commit at 390 by 844 in Chromium with one made-up project; the row comes from this commit's own server function. It is not a live dashboard or a physical phone.

- Before: upgrades/side-effects/shots/waiting-on-us/before-390.png

- After: upgrades/side-effects/shots/waiting-on-us/after-390.png

## Self-action
unbounded-self-action: no loop, timer or message. One call writes one record; the existing check reads it.

## Simplest robust route
simplestRobustRoute: this is it: one record and one step in the existing check. Reusing the owner's "Not yet" would answer for the owner.

## 7. Multi-machine posture
Unified: the record replicates with the other Chief of Staff records. A machine on an older version stores and ignores it, so while such a machine runs the Chief of Staff the owner is asked as before.

## Team posture
The question belongs to the owner. Only the Chief of Staff session can write an entry.

## 8. Rollback cost
Revert the commit. The records are then ignored and the rows come back at the next check.

## Seen before

- **Searched:** the card buttons, the pause of a project, the items that agents measure, and the open and landed changes on these cards
- **Found:** #5114 gave the owner "Not yet"; #4911 lets agents take over technical items, and both items here are recorded as the owner's to judge
- **Differs:** the owner keeps the item and gives no answer; the agents say that their part comes first

## Constitution check

One completed run on the final text of this change: 112 rules checked, 1 advisory note. Judgment Within Floors: the 14 days and the new reason for each entry could refuse a case where the same thing is still open after 14 days. Both limits stay; they are the Chief of Staff's decision of 25 December 2026, so that nothing can vanish from the owner's sight. If a new entry is refused, the owner is asked, as today.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Its answer is recorded in the pull request's description.
