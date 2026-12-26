# A sender hears that the owner stopped the conversation: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 a message from another session to a conversation the owner had stopped was answered only with "no session holds this conversation right now", so the sender never learned of the stop — surface: the answer to a message between sessions and the later notice that it was not delivered

Tier 1. Runtime file: src/messaging/wakeForMessage.ts. Test file: tests/integration/message-starts-closed-conversation.test.ts, tests/e2e/a-sender-hears-of-the-owners-stop.test.ts.

- **Harm removed.** When the owner has stopped a conversation, a message from another session rightly starts nothing there. But the sender read only that no session holds the conversation right now, and later that the message was not delivered after some tries. It never learned that a person had stopped it, so it could send again and again, or open another session for the same conversation. The unclear answer was seen with real sessions of a test agent on 26 December 2026, release 1.3.2669. That a sender then opened another session was not seen.
- **Smallest change.** The server already knows the stop, but asked first how the session had ended. A stop ends a session on purpose, and for such an end the server said nothing more. Now it looks at the stop first. If the stop still holds, one sentence with its time goes into the answer and into the later notice.
- **Left out on purpose.** Which message may start which conversation, and every limit on such starts; how long a message waits; what counts as a stop and what lifts it; every switch.
- **Over-block and under-block.** Over-block: none is added, nothing is refused that was not refused before. Under-block: a sender that does not follow the sentence can still open a session through the ordinary way.
- **Failure.** If the record of stops cannot be read, nothing starts and the sender hears what it heard before. The failure stands in the log.
- **Does the server wait?** No new wait. The message waits and is given up as before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine answers from its own record of stops and gives the time in its own time zone. A stop that is recorded only on another machine is not known here; the sender then hears what it heard before.
- **External surfaces.** One sentence more in the answer a sending session gets, and in the notice that its message was given up. A person sees neither directly.
- **Rollback.** Revert the commit. Nothing is stored in a new form.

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

## Framework generality

The same for every engine: the server answers the sender before any session gets a message.
