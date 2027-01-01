# A request stays with its project while one of the two project lists cannot be read: side effects

**Change class:** correction — corrects: observed: in a trial of the review on 1 January 2027 a request changed its recorded project while only one of the two project lists could be read, and changed back with the next good pass — surface: the list of what the owner asked for

Tier 1. Runtime file: src/intentAlignment/IntentReview.ts. Test file: tests/unit/intent-alignment-review.test.ts.

- **Harm removed.** The review of requests finds projects in two lists, and one project can carry a different key in each. When only one list answered, a request could be filed under the key of that list for one pass and go back with the next good pass. In between, the list showed it under that other key. This was found in a trial on 1 January 2027. It has not been seen in real use, and no request was lost.
- **Smallest change.** One condition at one place in the review: a request that already has a project keeps it in a pass in which one of the two lists did not answer.
- **Left out on purpose.** The two lists themselves and their keys; a source inside the list of work that failed while the list as a whole answered, which the review cannot tell apart. No setting, page, route or job is added.
- **Over-block and under-block.** A list that answers but leaves out one of its parts, because that part could not be read, counts as read. A link can then still change for a pass, as before.
- **Failure.** When one of the two lists, or both, cannot be read, existing links stay and no project is chosen again. The state of a request is still judged as before. When the lists are back, the next pass decides.
- **Does the server wait?** No. It is one comparison in a pass that runs in the background.
- **Layer and authority.** No new authority. The change only leaves a recorded link as it is. It gives no permission and approves nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that holds the review decides, as before. No field is added to a stored record, so an older version reads the same record.
- **External surfaces.** None is added. The list of requests shows the same project during the gap.
- **Rollback.** Revert the commit. No stored record has a new form, and links stay as they are.
- LIVE: on with the installation

## Seen before

- **Searched:** the review of requests, the place that reads the two project lists, and the pull requests that changed them.
- **Found:** the review already knows whether each list answered, and already chooses no project again without both.
- **Used again:** that same knowledge, for the links found by a card, a name or a conversation too.
- **No other change** repairs this.

## Constitution check

One completed run on 1 January 2027 at 06:10 Pacific, 113 standards, three possible points, all answered.

- **A card filed elsewhere also waits for both lists (Judgment Within Floors).** Kept, and written down under Over-block. A card names a project by its key, and the key is what differs between the two lists. With one list missing, the review cannot tell a real move from the same project under its other name. Nothing is refused for good: the next pass that reads both lists moves the request, and until then the session that carries the card is still the first one the review writes to.
- **A list can answer and still leave out a part (Verify the State, Not Its Symbol).** True, and it was so before this change. The review sees only whether a list answered. The limit is named under what is left out and under Under-block. This change makes no link less safe than it was.
- **A link that is kept too long would not be seen (Observability).** The paper was changed here. A kept project that stands on no list is already shown as unclear in the notice about requests nobody has, and the look at the real list by 9 January 2027 now asks for such requests too, not only for moved ones.

## Framework generality

The record of requests works on the server. It is the same for every program a session runs in.
