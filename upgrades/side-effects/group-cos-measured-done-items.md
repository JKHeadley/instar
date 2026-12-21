# Side-Effects Review — Chief of Staff items that agents measure

**Version / slug:** `group-cos-measured-done-items`
**Date:** 2026-12-20
**Author:** Echo, Needs You
**Second-pass reviewer:** Jobs and Projects (echo-jobs-projects-and-one-source-of-truth)
**Change class:** capability — ladder: not applicable: it rides the Chief of Staff gate (chiefOfStaff.enabled)

## Summary of the change

A judged done item on a Chief of Staff project can move from the owner to the project's own agent, when it is plainly measurable technical work. The rules are in `docs/specs/cos-measured-done-items.md`. Files: a new pure module `src/core/ChiefOfStaffMeasuredItems.ts`; `ChiefOfStaffLoop.ts`, `ChiefOfStaffStore.ts` and `ChiefOfStaffWaitCards.ts` (the card's words and wait kind); the item routes in `src/server/chiefOfStaffAgentItemRoute.ts` and `routes.ts`; `middleware.ts` (the restore path); `workProjectsRoutes.ts` and the console Projects page; an exact message lookup in `TelegramAdapter.ts`; wiring in `src/commands/server.ts`.

## Decision-point inventory

- Whether an item leaves the owner's list (`foldMeasured`) — add — protected by default; needs a technical classification, a matching review from another conversation, the Chief's designation and a verified delivered notice.
- Project verdict (`checkProject`) — modify — only while an item is moved; otherwise the existing path.
- Wait kind of a project (`waitKindOf`, `ChiefOfStaffWaitCards.ts`) — modify — `answer` while a moved project still has an item only the owner can decide, so the owner filter cannot hide it as "looks done"; otherwise unchanged.
- Card suppressed because Momentum owns the wait (`syncOne`, `ChiefOfStaffWaitCards.ts`) — modify — not applied to such a decision; every other answer card is still handed to Momentum.
- Confirm-done offer in the daily note (`checkProject`, `derivedNeeds`) — modify — not offered while such an item is left; the note names that item instead.
- Closing a project (Finish, Confirm-done, owner-needs completion) — modify — refuses when the item picture changed since the tap was shown.
- Restore path sign-in (`middleware.ts`) — modify — the exact restore path is checked by its own token instead of the bearer.
- Remeasure request (`remeasureStep`) — add — five attempts for one deadline, counted from the records the holder can see.

## 1. Over-block

- A close tap is refused if a report, restore or re-designation landed after the page or note was drawn. The owner reloads and taps again.
- The owner-needs completion is refused on any project with a moved item, even when every item is met. Finish and Confirm-done still work.
- One stripped record from an older build keeps every item of that project with the owner.

## 2. Under-block

- The review records which conversation agreed. It does not prove the reviewer was independent, since all sessions share one account and key. The installed independence proof the Chief first asked for is not met; the Chief withdrew that requirement in 5f5c8f99.
- "Delivered" means Telegram accepted the notice, not that the owner read it.
- Anyone holding a notice's link can restore that one item. That only makes it visible to the owner again.

## 3. Level-of-abstraction fit

The state rules are one pure fold, read by the loop, the routes and the page, so no surface computes its own answer. Messages, receipts, cards and the journal are the existing ones.

## 4. Signal vs authority compliance

- [x] No — the judgment (is this item technical?) is made by the Chief and a named reviewer. The code checks records, exact keys and times. A report is evidence and never closes anything. Every unclear case leaves the item with the owner.

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point. No keyword or text rule classifies an item.

## 5. Interactions

- **Shadowing:** a project with no moved item takes the old path; its evidence hash changes only when it has measured records.
- **Double-fire:** the note keeps one Done button for a project even if its digest changed between checks.
- **Races:** writes go through the lease holder under one lock per conversation. A restore may be written on any machine and wins in any order. The close is re-checked before the first write and again before the closure.
- **Handoff:** a remeasure attempt re-reads the lease, epoch and attempts in the step that writes it, and the lease again before sending. A new holder waits 15 minutes. If the machines cannot exchange records for longer, extra attempts are possible, with no fixed maximum across several isolated machines. Accepted in review: a duplicate request closes nothing and never reaches the owner.
- **Feedback loops:** a report changes the evidence hash, which triggers one new check. It does not create another request.

## 6. External surfaces

- **Telegram:** none from this code. The Chief's session sends the move notice; the loop only verifies it. The daily note can gain one line, once for each late item.
- **Agent messages:** up to five remeasure requests to the project's own session for one deadline, more only if replication is delayed beyond 15 minutes.
- **Persistent state:** new `binding-lifecycle` events in the coherence journal. An older build counts them as unknown and keeps asking the owner.
- **Public link:** the restore page is reachable through the agent's tunnel. Opening it writes nothing. It sends `no-store`, `no-referrer` and a nonce-only content policy, and escapes the item text.
- **Operator surface:** every owner action is one tap on a phone: the notice link, or "This is my decision" on the Projects page.

## 6b. Operator-surface quality

1. **Leads with the primary action?** In the item's evidence, the result comes first and the button second.
2. **Zero raw internals?** Yes. The reviewing conversation is a link, not a topic number.
3. **Destructive actions de-emphasized?** There are none. A restore only returns the item to the owner.
4. **Plain language and phone width?** Checked at 390 wide: no sideways scroll, full-size buttons, whole labels.

## 6c. Delight the user

Before, a project that still needed seven clean days said "Waiting on you". Now it says agents are measuring it, and the evidence is one tap away.

1. **Hierarchy:** the newest result is the brightest line; the reasons are muted below it.
2. **Next action:** one button, "This is my decision".
3. **Spacing:** evidence is folded by default, with even gaps when open.
4. **No internals:** dates read as "Dec 20"; no ids.
5. **Surfaces:** the Mac and phone apps embed this console page, so they show the same thing.

Phone, 390 wide, demo data, project row and evidence open:

- Before: upgrades/side-effects/cos-measured-done-items-shots/projects-before-390.png
- After: upgrades/side-effects/cos-measured-done-items-shots/projects-after-390.png

The restore page, opened from an earlier notice:

- Before: none — new screen: the notice's one-tap link needs a page to open
- After: upgrades/side-effects/cos-measured-done-items-shots/restore-after-390.png

## 7. Multi-machine posture

- **Replicated:** every record travels in the coherence journal (`chief-of-staff-record`). The lease holder decides; any machine may record a restore, and says when it was not rechecked yet.
- **Notices:** only the lease holder verifies them. A new holder whose log lacks the receipt shows the item to the owner again and sends nothing twice.
- **Links:** the token is made from the agent's shared auth token, so a link works on whichever machine serves it. With no public address, nothing moves.
- **Status surfaces:** `GET /chief-of-staff` and its project detail keep their scope.

## 8. Rollback cost

Revert and ship a patch. The records stay in the journal, an older build ignores them, and both projects return to the owner's ask. No cleanup is needed.

## Seen before

- **Searched:** the history of `src/core/ChiefOfStaffWaitCards.ts` and `src/core/ChiefOfStaffLoop.ts`, and open pull requests on Needs You
- **Found:** #3483 (2026-11-19) wrote the wait cards, #4178 (2026-12-02) stored the wait kind, and #4887 (2026-12-20, open) stops the filter hiding a card that waits on the person
- **Differs:** those change how an ask is shown. This changes whose item it is, so a project that is not done stops asking.

## Conclusion

The server-level test found three defects that the unit tests had missed, all fixed: no read returned the restore key, so an item the owner took back could never move again; and the tick that confirmed a notice checked the project on older data, which left the item on the owner's list until its next check. The third was in the card itself: on a project with a moved item and a personal item left, the saved card still read "looks done and needs your OK" with the wait kind `confirm`, which the owner filter hides, so the owner's own question was missing with the filter on. The card, its wait kind and the daily note now read the item states: the card says "needs your decision", names only the owner's items, and is not hidden. With nothing moved, every text and kind is unchanged. The review changed three more things: a close is now refused before any check is written, a remeasure request now stops after five recorded sends instead of repeating every tick, and a request held for a busy session is followed instead of copied. The merge moves no item. Designating the first items is a separate, logged step.

## Second-pass review (if required)

**Reviewer:** Jobs and Projects (echo-jobs-projects-and-one-source-of-truth)
**Independent read of the artifact:** f648cd59 concurs with the mixed-card logic and the unchanged path when nothing moves, and asked for schema 2 evidence, the saved ask, the daily note and the Momentum case before full concurrence. Those were added, and c6fa93d7 gives full concurrence on this record and the test. It covers the branch only: the combined code still needs its ordinary checks, and whether unchanged confirmation rows show with the filter on belongs to #4887. The fold, receipts and restore rules were reviewed in 4867351e through 260cde39 and d961506c.

**Screenshots (3870ddae):** the reviewer opened `upgrades/side-effects/cos-measured-done-items-shots/projects-before-390.png`, `upgrades/side-effects/cos-measured-done-items-shots/projects-after-390.png` and `upgrades/side-effects/cos-measured-done-items-shots/restore-after-390.png`, and concurs with sections 6b and 6c. The before row says "Waiting on you" although agents are measuring. The after row makes clear that agents are tracking the seven-day streak, and the open evidence leads with the result, then one clear item action. The restore page names the item and project and offers one prominent button. No clipped labels, crowding or internal ids at 390 wide. Limit: the pictures show layout only; tapping, scrolling and app embedding were not tested.

## Evidence pointers

- `tests/unit/cos-measured-items.test.ts`, `tests/unit/cos-measured-loop.test.ts`, `tests/unit/console-project-rows.test.ts`
- `tests/integration/cos-measured-restore.test.ts`: the saved card, the daily note and Needs You, 7 of 7. The first full pass (6 of 6) read schema 1 only and proved nothing about schema 2; the reviewer found that gap. The test now reads both contracts with the filter off and on, asserts schema 2 only for the `in-place-v2` client with the filter on, and requires exactly one decision row in all four, also while Momentum owns the wait. For a project with no personal item, it compares each client's list after a restore with that client's own list before the move.
- `tests/e2e/chief-of-staff-alive.test.ts`
- `tests/unit/project-momentum-wiring.test.ts`: the first full verification of this change failed here and nowhere else. The test counts the folds of a project's pacing in the loop and pinned ten; refreshing the cards right after a restore is the eleventh. It uses the one shared settings helper like the others, which the test checks on its next line, so only the count changed. No product code changed after the reviews above, and those reviews do not cover this count.

## Class-Closure Declaration (display-only mirror)

- **`defectClass`** — `unbounded-self-action` (this change adds a self-triggered sender)
- **`closure`** — `guard`
- **`guardEvidence`** — `tests/unit/self-action-convergence.test.ts` runs the real `remeasureStep` as `cos-remeasure-request`. Edge: an overdue item triggers a send. Bound: five sends for one deadline, from the records the holder can see. Brake: attempts are durable records written before each send, with doubling gaps, so a restart does not reset them.
