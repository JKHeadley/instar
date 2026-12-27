- **Harm:** when a message between two sessions is given up, its sender gets a notice that names an address for the full text. That address answered "not found", because a given-up message lies in a folder the read did not look into. The notice also cut a long reason in the middle and kept only its last 30 characters. So a sender could miss that the owner had stopped the conversation, and since when. Seen on 11 and 26 December 2026.
- **Smallest change:** the read looks into the folder of given-up messages last, after the store and the archive. The notice keeps the last 140 characters of a reason, and it still marks the place of the cut and names the message.
- **Left out on purpose:** when a message is given up, how often it is tried, who may read, and what a retry does. A given-up message is still "not there" for every part that decides about sending. Subject and name are cut as before.

# Side-Effects Review — Group: a given-up message can be read by its id

**Version / slug:** `group-a-given-up-message-can-be-read-by-its-id`

**Change class:** correction — corrects: observed: on 11 and 26 December 2026 the address named in the notice "was not delivered" answered 404, so the sender could not read the full reason — surface: GET /messages/<id> and the notice to a sender

## Summary of the change

MessageStore.getDeadLettered reads one file, with the same guard for the id as the archive. MessageRouter.getMessage asks it last. SenderNotifier keeps a longer end of a reason than of a name.

## Composition

The single member is upgrades/side-effects/a-given-up-message-can-be-read-by-its-id.md, with its plain record upgrades/side-effects/a-given-up-message-can-be-read-by-its-id.eli16.md and its release fragment upgrades/next/a-given-up-message-can-be-read-by-its-id.md.

## Decision-point inventory

One: where is this message? Store first, then archive, then given up. A copy in the store always wins.

## 1. Over-block

None. A read that answered before gives the same answer.

## 2. Under-block

A given-up message whose file has been cleaned away stays "not found".

## 3. Level-of-abstraction fit

Simplest sound route: the store reads its own folder, and the router keeps the order.

## Framework generality

Messages between sessions are the same for every engine. No model is asked.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The retry asks the store itself, not this read, so it does not take a given-up message up again.

## 6. External surfaces

The notice to a sending session can be a little longer. No page, button or question is added.

## 7. Multi-machine posture

A given-up message lies on the machine that tried to deliver it, and the notice names that machine’s own address. Nothing is copied between machines.

## 8. Rollback cost

Reverting the commit removes the third look. No data changes.

## Conclusion

The address in the notice answers, the reason keeps its end, and nothing is sent again. After the installation the address in the next real notice of this kind is opened once: it must answer with the reason.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Reading changes nothing and starts nothing.

## Evidence pointers

tests/integration/messaging-routes.test.ts, tests/unit/message-store.test.ts, tests/unit/messages-reach-renamed-sessions.test.ts, tests/e2e/a-sender-hears-of-the-owners-stop.test.ts. After the installation the address in the next real notice of this kind is opened once: it must answer with the reason.

## Seen before

- **Searched:** every caller of the read by id, every place that takes "not found" as an answer, both older cases of the cut, and the longest form of the sentence about a stop.
- **Limit:** a given-up message can be read as long as its file is kept.
- **Limit:** in the first moments after a start the notice may come later. That is unchanged.
- **Differs:** nothing found.

## Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named 3 points; all are answered here.

- **Judgment Within Floors:** right that 140 is no proven maximum. The start of a reason stays as well, the notice says that something was cut and names the message, and that address now gives the whole reason. So a longer reason costs one read and loses nothing.
- **Never Silently Cut the Data a Decision Depends On:** the notice does say it: "(cut; full text in message …)" stands at the place of the cut, as before. What failed until now was the address it names. The record now says this openly.
- **An Instar Agent Always Serves a Team:** the read stands behind the same key of the agent as before, and the same callers could already read this message while it was under way and after it arrived. No new caller and no list of given-up messages is added.

## Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 26 December 2026 (carried by 421b1a4e), head bdff5714dc7472f9c69adcafeac22c8909cb5666

- Read on 26 December 2026, on head 0e5659b7, and the three corrected test lines on bdff5714, the whole difference and the tests.
- The route is the only caller of the read by id, so the retry still sees "not there". The guard for the id is the same as for the archive.
- The longest form of the sentence about a stop, with a date, fits into the 140 characters that stay. The two older cases of the cut keep their result.
- No existing case expects 404 for a given-up message.
