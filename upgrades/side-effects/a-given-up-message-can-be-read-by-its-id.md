# A given-up message can be read by its id: side effects

**Change class:** correction — corrects: observed: on 11 and 26 December 2026 the address named in the notice "was not delivered" answered 404, so the sender could not read the full reason — surface: GET /messages/<id> and the notice to a sender

Tier 1. Runtime file: src/messaging/MessageStore.ts, src/messaging/MessageRouter.ts, src/messaging/SenderNotifier.ts, src/messaging/types.ts. Test file: tests/integration/messaging-routes.test.ts, tests/unit/message-store.test.ts, tests/unit/messages-reach-renamed-sessions.test.ts, tests/e2e/a-sender-hears-of-the-owners-stop.test.ts.

- **Harm removed.** When a message between two sessions is given up, its sender gets a notice that names an address for the full text. That address answered "not found", because a given-up message lies in a folder the read did not look into. The notice also cut a long reason in the middle and kept only its last 30 characters. So a sender could miss that the owner had stopped the conversation, and since when. Seen on 11 and 26 December 2026.
- **Smallest change.** The read looks into the folder of given-up messages last, after the store and the archive. The notice keeps the last 140 characters of a reason, and it still marks the place of the cut and names the message.
- **Left out on purpose.** When a message is given up, how often it is tried, who may read, and what a retry does. A given-up message is still "not there" for every part that decides about sending. Subject and name are cut as before.
- **Over-block and under-block.** Over-block and under-block: nothing is blocked or let through differently.
- **Failure.** If the file cannot be read, the answer is "not found", as before.
- **Does the server wait?** No wait is added. A read looks into one more folder, and only when the message is in neither of the first two.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A given-up message lies on the machine that tried to deliver it, and the notice names that machine’s own address. Nothing is copied between machines.
- **External surfaces.** The notice to a sending session can be a little longer. No page, button or question is added.
- **Rollback.** Reverting the commit removes the third look. No data changes.
- LIVE: on with the installation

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

## Framework generality

Messages between sessions are the same for every engine. No model is asked.
