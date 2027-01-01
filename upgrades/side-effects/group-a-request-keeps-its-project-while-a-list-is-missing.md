- **Harm:** The review of requests finds projects in two lists, and one project can carry a different key in each. When only one list answered, a request could be filed under the key of that list for one pass and go back with the next good pass. In between, the list showed it under that other key. This was found in a trial on 1 January 2027. It has not been seen in real use, and no request was lost.
- **Smallest change:** one condition at one place in the review: a request that already has a project keeps it in a pass in which one of the two lists did not answer.
- **Left out on purpose:** the two lists themselves and their keys; a source inside the list of work that failed while the list as a whole answered, which the review cannot tell apart. No setting, page, route or job is added.

# Side-Effects Review — Group: a request stays with its project while one of the two project lists cannot be read

**Version / slug:** `group-a-request-keeps-its-project-while-a-list-is-missing`

**Change class:** correction — corrects: observed: in a trial of the review on 1 January 2027 a request changed its recorded project while only one of the two project lists could be read, and changed back with the next good pass — surface: the list of what the owner asked for

## Summary of the change

IntentReview.ts already read whether both project lists answered and used it only for a new choice. Now a request with a recorded project takes no other project in a pass without both lists. A caller that gives no such information behaves as before.

## Composition

The single member is upgrades/side-effects/a-request-keeps-its-project-while-a-list-is-missing.md, with its plain record upgrades/side-effects/a-request-keeps-its-project-while-a-list-is-missing.eli16.md and its release fragment upgrades/next/a-request-keeps-its-project-while-a-list-is-missing.md.

## Decision-point inventory

Is it safe to change the project of a request now? Code decides it from what the two lists answered. No meaning is judged, and no model is asked.

## 1. Over-block

A card that is filed in another project while a list is missing moves its request only with the next pass that reads both lists. Until then the session that carries the card is still the first one the review writes to. If one list fails for a long time, existing links stay as they are for that long. A kept project that only the missing list names cannot be looked up in that pass, so a request can count as held by nobody; a notice about that needs two daily reviews in a row.

## 2. Under-block

A list that answers with a part missing is not recognised. A first link that is made while the first list is missing can carry the key of the other list; the next pass that reads both lists puts the key of the first list there.

## 3. Level-of-abstraction fit

Simplest sound route: the review is the only place that writes the project of a request, and it already knows whether both lists answered. A repair in the lists would have to make two sources carry the same keys.

## Framework generality

The record of requests works on the server. It is the same for every program a session runs in.

## 4. Signal and authority

No new authority. The change only leaves a recorded link as it is. It gives no permission and approves nothing. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No new model call, and no changed question to a model.

## 5. Interactions

It stands on the change that lets a request follow its project. That one chooses no project again without both lists; this one extends the rule to links found by a card, a name or a conversation. Joined, ended and paused projects are handled as there.

## 6. External surfaces

None is added. The list of requests shows the same project during the gap.

## 7. Multi-machine posture

The machine that holds the review decides, as before. No field is added to a stored record, so an older version reads the same record.

## 8. Rollback cost

Revert the commit. No stored record has a new form, and links stay as they are.

## Conclusion

A list that cannot be read is no reason to move a request. The fault shows only while one list fails, and the two cases in the test hold exactly that state. After the installation the drafter looks on the real list, by 9 January 2027, for requests whose project stands on no list and for requests that changed their project; that is where a link kept too long or moved wrongly would show.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is started and nothing is repeated. A request that stays is looked at again in the next ordinary pass.

## Evidence pointers

tests/unit/intent-alignment-review.test.ts. The fault shows only while one list fails, and the two cases in the test hold exactly that state. After the installation the drafter looks on the real list, by 9 January 2027, for requests whose project stands on no list and for requests that changed their project; that is where a link kept too long or moved wrongly would show.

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

## Second-pass review

**Reviewer:** Jev read the change and its meaning on 1 January 2027, line by line, and drafted this record. It wrote none of the code and none of the cases, and it ran no tests.

**Concur: PASS**

1. The fault was found by Claude Builder Three, who read the change before this one and ran its review function with one list missing. That session also proposed the condition; the builder checked it against older callers and a list that is switched off, and added the part for callers without a list status.
2. The condition stands at the one place where a link is found, so both the pass without new evidence and the pass with a new judgment are covered.
3. An agent whose list of work is switched off still gets an answer from that list, so its requests follow as before. The third case holds that.
4. A list that stays unreadable for long keeps existing links for as long. That is named under Over-block, with what it can cause.
