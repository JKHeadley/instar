- **Harm:** Once a day the agent may propose to the owner to change the priority of a project. Where no daily review of the projects is set up, this look ran at ten in the evening on the agent’s own notes. Those notes say only that steps are late, that something is waited for, or that the work stands still. None of that is a reason to change what matters more to the owner. On 29 December 2026 such a card was opened and had to be taken back. Without a change the look runs again every evening.
- **Smallest change:** one optional field and one condition in the place that decides whether the look is due. The running server does not ask for the look, so it is not made. No setting, no new record and no new text.
- **Left out on purpose:** the look on the day a review was written, the card and its question, the answers to cards that are already open, the refusals that are kept, and the limits on calls to the model.

# Side-Effects Review — Group: a priority card no longer rests on delays alone

**Version / slug:** `group-no-priority-card-from-delays-alone`

**Change class:** correction — corrects: observed: every evening the owner could get a card that proposes to change the priority of projects only because their work is late, waiting or stalled — surface: MomentumPrioritySuggestionService

## Summary of the change

MomentumPrioritySuggestionService.ts gets the optional field lookWithoutReview, and its due method asks for it before the evening hour counts.

## Composition

The single member is upgrades/side-effects/no-priority-card-from-delays-alone.md, with its plain record upgrades/side-effects/no-priority-card-from-delays-alone.eli16.md and its release fragment upgrades/next/no-priority-card-from-delays-alone.md.

## Decision-point inventory

Did the caller ask for a look without a review: one fact. No judgment is added; one call to the model that had no sound basis is not made.

## 1. Over-block

An agent without a daily review gets no priority proposals at all until the next change of this service gives the look real reasons. The owner can set every priority on the Work page as before.

## 2. Under-block

A look that rests on a review may still name a project that the review calls stalled. That is unchanged here and is the subject of the next change.

## 3. Level-of-abstraction fit

Simplest sound route: the change stands where it is decided whether the look is due. Taking the card away afterwards would still cost the call and could still reach the owner.

## Framework generality

The look belongs to the server and is the same for every program a conversation runs in.

## 4. Signal and authority

No new authority. The owner alone sets a priority, as before. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model call is added; one a day is no longer made where there is no review.

## 5. Interactions

Cards that are open, their answers and the refusals that are kept go on as before. Proposals already saved on the same day are still finished into their card; where no look is made, none are saved.

## 6. External surfaces

The list of things that need the owner: one kind of card no longer arises. No text is new or changed.

## 7. Multi-machine posture

Only the leading machine makes this look, as before. Nothing new is sent between machines.

## 8. Rollback cost

Revert the commit. No stored record has a new form.

## Conclusion

Without a review nothing is asked, recorded or shown. With one, everything is as before. To be looked at after the installation: the evening passes on the leading machine without a priority-assessment record of that day. Every look that is finished leaves such a record, also one that proposes nothing. The proof that the condition itself holds is the case below; this look shows that the installed server behaves the same.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is opened, so nothing stays open. Older cards still reach their end through the answer of the owner.

## Evidence pointers

tests/unit/MomentumPrioritySuggestionService.test.ts, tests/unit/project-momentum-wiring.test.ts. To be looked at after the installation: the evening passes on the leading machine without a priority-assessment record of that day. Every look that is finished leaves such a record, also one that proposes nothing. The proof that the condition itself holds is the case below; this look shows that the installed server behaves the same.

## Seen before

- **Searched:** every place that starts this look, that reads its hour and that opens its card.
- **Found:** one method decides whether the look is due, and it alone knows the evening hour.
- **Used again:** that method, its two other conditions and the way a card of the same day is finished.
- **Differs:** the evening look now has to be asked for by the caller. Before, it ran wherever no review was set up.
- **Honest limit:** docs/specs/project-momentum-registry-additions.md still says that an agent without a review looks at 22:00. The next change of this service gives the look real reasons and writes that sentence anew. It is ordered, with its own number, builder and day.

## Constitution check

One completed run on the final record on 30 December 2026 at 08:25 Pacific, 113 standards, 4 possible points, all answered here:

- **A second look on the same day (Judgment Within Floors):** the limit of one look a day is older than this change and is not touched by it. The change only takes away the look that had no sound basis.
- **No proposals without a daily review (Boundaries Come From Governance):** kept, for a harm that was seen. On 29 December 2026 the evening look opened a card that rested on delays alone, and it had to be taken back. Without a review the server gives the look nothing but delays, waiting and standstill, so there is no other evidence it could judge. The owner sets every priority as before. The next change of this service gives the look real reasons and lets it run again; it is ordered, with its own number, builder and day.
- **What the look after the installation can show (Verify the State, Not Its Symbol):** right, a missing record alone would not prove the condition. The proof is the case that sets the clock to 22 and 23 o’clock without a review and fails without the change. The look after the installation only adds that the installed server behaves the same.
- **The older description (Purpose Rule 4):** docs/specs/project-momentum-registry-additions.md names the evening hour until the next change of this service. The record says so openly in its related work. That change writes the sentence anew together with the new behaviour, so that it is not written twice within a few days.

## Second-pass review

**Reviewer:** Claude Builder Four, a session that did not write the change, on 30 December 2026.

**Verdict:** PASS on the code

1. Both heads were read in full. They differ only in the one source file; the tests are the same.
2. The whole service and its place in the server were read. One method alone starts a look without a review, and the server does not ask for it.
3. A first version switched the look off from the server. The reader found that such a version would need a case that starts the server; the smaller version read here leaves the server as it is.
4. Answers to cards that are already open are read in a step of their own, which the change does not touch.
5. The case that reads the source of the server is green with and without the change. It is a guard and is not counted as proof.
6. Known and accepted: the description in docs/specs/project-momentum-registry-additions.md still names the evening hour. The next change of this service writes that sentence anew.
7. Known and accepted: until then an agent without a daily review gets no priority proposals.
8. The reader ran no tests. The test runs are listed apart. The same session wrote the papers and made the package; another session reads the package.
