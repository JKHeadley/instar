- **Harm:** when the owner has stopped a conversation, a message from another session rightly starts nothing there. But the sender read only that no session holds the conversation right now, and later that the message was not delivered after some tries. It never learned that a person had stopped it, so it could send again and again, or open another session for the same conversation. The unclear answer was seen with real sessions of a test agent on 26 December 2026, release 1.3.2669. That a sender then opened another session was not seen.
- **Smallest change:** the server already knows the stop, but asked first how the session had ended. A stop ends a session on purpose, and for such an end the server said nothing more. Now it looks at the stop first. If the stop still holds, one sentence with its time goes into the answer and into the later notice.
- **Left out on purpose:** which message may start which conversation, and every limit on such starts; how long a message waits; what counts as a stop and what lifts it; every switch.

# Side-Effects Review — Group: a sender hears that the owner stopped the conversation

**Version / slug:** `group-a-sender-hears-that-the-owner-stopped-the-conversation`

**Change class:** correction — corrects: observed: on 26 December 2026 a message from another session to a conversation the owner had stopped was answered only with "no session holds this conversation right now", so the sender never learned of the stop — surface: the answer to a message between sessions and the later notice that it was not delivered

## Summary of the change

MessageWaker.decide reads the stop before it asks how the last session ended. If the stop is later than the start of that session, and the owner has not written since, it returns the sentence with the time. The existing road carries it into the answer and into the later notice.

## Composition

The single member is upgrades/side-effects/a-sender-hears-that-the-owner-stopped-the-conversation.md, with its plain record upgrades/side-effects/a-sender-hears-that-the-owner-stopped-the-conversation.eli16.md and its release fragment upgrades/next/a-sender-hears-that-the-owner-stopped-the-conversation.md.

## Decision-point inventory

One, and it already existed: may this message start that conversation? Its answer is the same in every case. Only the words that go with a refusal after a stop are new.

## 1. Over-block

None is added. The same messages as before start nothing.

## 2. Under-block

In the first ninety seconds after a server start the sentence is not said yet; a later try says it. If a stop could not be stored, the record later keeps a stop of everything with the later time, so the time in the sentence can then be too late. After a stop of everything the sentence also says "this conversation", which is then one of all that were stopped. Ending a single run by its button is kept in the same record: the sender then reads that the owner stopped the conversation, although only the run was ended. Nothing started there before either. The first message of a session that was itself started for a waiting message now also hears the sentence; it still starts nothing.

## 3. Level-of-abstraction fit

Simplest sound route: the place that already holds both facts, the stop and the end of the session.

## Framework generality

The same for every engine: the server answers the sender before any session gets a message.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The change that lets a Telegram stop count after a server restart uses the same record in the same file, at another place; both join cleanly.

## 6. External surfaces

One sentence more in the answer a sending session gets, and in the notice that its message was given up. A person sees neither directly.

## 7. Multi-machine posture

Each machine answers from its own record of stops and gives the time in its own time zone. A stop that is recorded only on another machine is not known here; the sender then hears what it heard before.

## 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

## Conclusion

A sender learns that the owner stopped the conversation, when, and what to do. What may start a conversation is unchanged. After the installation the trial of 26 December 2026 is repeated once with the same test agent: a stopped conversation gets a message from another session. The answer must name the stop and its time, and no session may start.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or further try is added. The tries end as before.

## Evidence pointers

tests/integration/message-starts-closed-conversation.test.ts, tests/e2e/a-sender-hears-of-the-owners-stop.test.ts. After the installation the trial of 26 December 2026 is repeated once with the same test agent: a stopped conversation gets a message from another session. The answer must name the stop and its time, and no session may start.

## Seen before

- **Searched:** the one place that decides whether a waiting message starts a conversation, everything that calls it, the two notices a sender can get, the saved record of stops, open pull requests and waiting changes.
- **Found:** the saved record of stops is already read there, but only for sessions that did not end on purpose.
- **Set aside:** keeping the message until the owner writes again. That would be a new store with its own limits; the notice says truthfully that the message is given up, and the sender can send again.
- **Differs:** nothing. The rule stays that a message of another session does not lift a stop.

## Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named four points; all are answered here.

- **Purpose, least revelation.** Followed in the code: the sentence is made only on the road for messages of the same agent. A sender there is a session of this agent, on this machine or on one of its own machines with a signed request. A message from another agent takes a different road and never gets this sentence. The sender learns that there was a stop and its time, and no word of what the person wrote. It needs both to do the right thing: open nothing, and wait for a newer message.
- **Always a Multi-Machine Entity.** True and not new: each machine keeps its own record of stops. This change reads it one step earlier and does not add to the gap. A stop known only elsewhere gives the answer of before. Sharing the stops between machines is a piece of its own and stays open.
- **Judgment Within Floors.** The ninety seconds are the existing rest after a server start, in which conversations come back by themselves. They hold back only the sentence, never the message. The message is tried again for some minutes, and a later try carries the reason. A second rule beside the existing one would save a minute at most.
- **Verify the State, Not Its Symbol.** Right in one rare case, and named in this record: if a stop could not be stored, the record later keeps a stop of everything with the later time. Then the time can be too late and the stop may have been meant for another conversation. It errs towards the owner's stop and starts nothing, as before. The reader of the meaning looked at this case and agreed to name it.

## Second-pass review

**Reviewer:** echo-no-security-stalls for the code, echo-jev for the meaning; none of them the author
**Verdict:** PASS on the code

- Both read on 26 December 2026, on head e8aab5b0. Both PASS, on the code and on the meaning.
- Code: every way that led to a start still does, with the same time handed on. Every message that now hears the sentence started nothing before either. A record that cannot be read says nothing and starts nothing.
- Meaning: the sentence is true for a stop of this conversation. For a stop of everything it is true in what it asks of the sender; this conversation is one of those the stop covered.
- The reader of the meaning asked for one more case, now named under the limits: ending a single run by its button is kept in the same record, so the sender then reads that the owner stopped the conversation. Nothing started there before either.
- The reader of the code asked that a message marked as a report is described as hearing what it hears today, and that two test files which are newer than the tested base run along before the change is published.
