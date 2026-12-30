# A priority card no longer rests on delays alone: side effects

**Change class:** correction — corrects: observed: every evening the owner could get a card that proposes to change the priority of projects only because their work is late, waiting or stalled — surface: MomentumPrioritySuggestionService

Tier 1. Runtime file: src/core/MomentumPrioritySuggestionService.ts. Test file: tests/unit/MomentumPrioritySuggestionService.test.ts, tests/unit/project-momentum-wiring.test.ts.

- **Harm removed.** Once a day the agent may propose to the owner to change the priority of a project. Where no daily review of the projects is set up, this look ran at ten in the evening on the agent’s own notes. Those notes say only that steps are late, that something is waited for, or that the work stands still. None of that is a reason to change what matters more to the owner. On 29 December 2026 such a card was opened and had to be taken back. Without a change the look runs again every evening.
- **Smallest change.** One optional field and one condition in the place that decides whether the look is due. The running server does not ask for the look, so it is not made. No setting, no new record and no new text.
- **Left out on purpose.** The look on the day a review was written, the card and its question, the answers to cards that are already open, the refusals that are kept, and the limits on calls to the model.
- **Over-block and under-block.** Nothing is refused.
- **Failure.** If the field is missing the look is not made. That is the quiet side: a missed proposal costs nothing that the owner cannot set, a needless card costs their attention.
- **Does the server wait?** Nothing waits for this look.
- **Layer and authority.** No new authority. The owner alone sets a priority, as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the leading machine makes this look, as before. Nothing new is sent between machines.
- **External surfaces.** The list of things that need the owner: one kind of card no longer arises. No text is new or changed.
- **Rollback.** Revert the commit. No stored record has a new form.
- LIVE: on with the installation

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

## Framework generality

The look belongs to the server and is the same for every program a conversation runs in.
