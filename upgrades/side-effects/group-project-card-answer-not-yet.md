# Side-Effects Review — The owner can answer "Not yet" on a project card

**Version / slug:** `group-project-card-answer-not-yet`

**Change class:** correction — corrects: observed: a project card objected to on 26 November 2026 still stood in the owner's list on 24 December 2026, because it offered no way to say "not yet" — surface: the project cards of the Chief of Staff on the work board and in Needs you

## Three questions

1. **Harm removed, and how often:** the owner objected to one project's card on 26 November 2026, and on 24 December the card was still in the list. A card that waits for the owner's own judgment could only be confirmed or paused, so a `not yet` changed nothing. Two of the five cards open that day are of this kind.
2. **Smallest change:** the existing card carries the board's existing question with one option, `Not yet`. The answer on the card is the only memory; the next check reads it and the path that already closes a card closes this one. Three files, no new record kind and no new setting.
3. **Left out on purpose:** the card does not come back because something new has landed: a project linked to the whole repository would have its card back the same day. It comes back when the project's done list changes, or after 14 days.

## What is known and what is inferred

- Known: these cards are written by the server, so a session cannot put its own question on one.
- Found while rehearsing: a verdict of a project that moves was carried over a changed done list, so the question never returned. The loop decides such a project afresh.
- Seen in the code: the board hands an answered question to a session. This one answer starts no hand-over, because the check itself reads it.

## What changes

- `src/core/ChiefOfStaffWaitCards.ts`: puts the question on the card once per wait, reads the owner's newest answer, and takes the question off when a check of the project no longer passes, or when the card asks for one decision beside points that agents measure: there only the project's own session puts the question.
- `src/core/ChiefOfStaffLoop.ts`: an answer newer than the last check makes the project due at the next round; for 14 days the project counts as moving while its done list stays the same.
- `src/core/WorkCardStore.ts`: this one answer starts no hand-over to a session.
- `tests/integration/cos-measured-restore.test.ts`: three new cases on the real loop, board and list.

## 1. Over-block

None. Confirming and pausing work as before.

## 2. Under-block

An answer given while the board cannot be read is honoured at the first check that can read it. Until then the card stays.

## 3. Level-of-abstraction fit

The card is where the owner is asked, so the answer belongs there. The loop that decides about the wait reads it.

## 4. Signal vs authority compliance

Only a person's own tap counts, and it holds for the done list that was in force when it was given. An agent cannot give this answer.

## 4b. Judgment-point check

No judgment and no call of a model is added. A project whose checks all pass and that is marked as moving is decided afresh by the fixed rule at each check instead of repeating the old verdict.

## 5. Interactions

A question that the project's own session has put on the card is never replaced. The project's session may replace this one.

## 6. External surfaces

Open cards get the question at the first check after the update. The project stays tracked while the card is away. A machine that still runs the old version could hand the answer to a session once; that ends with its update.

## 6b. Operator-surface quality

The owner sees one more button on a card that asks whether a project is done: "Not yet". A tap on it takes the card out of the list; the question comes back when the done list changes or after 14 days. The other buttons do what they did.

## 6c. Delight the user

The owner can say no with one tap, and is not asked the same thing again the next day.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: this is it: the missing answer is added to the card itself.

## 7. Multi-machine posture
machine-local BY DESIGN: The answer is a tap on the card, which is copied to every machine, so a machine that takes over the Chief of Staff reads the same answer. If it cannot read the board it asks as before.

## Team posture
Only the owner sees and answers these cards.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the question route for projects, the pause of a project, the cards of the neighbouring project on priorities, and open and landed changes on these cards
- **Found:** the question with fixed options on a card
- **Differs:** it was allowed only to a project's own session and only for another kind of wait.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24: the code passes; the package is asked for.
