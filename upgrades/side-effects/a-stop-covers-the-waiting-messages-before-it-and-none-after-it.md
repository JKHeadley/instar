# A stop drops the messages that were waiting, not the ones written after it: side effects

**Change class:** correction — corrects: observed: on 26 December 2026, in the code, the inbound queue kept a list of stopped conversations that was never emptied, so a later message that had to wait was dropped until the next server start, and a stop handed over by the forwarding process did not reach waiting messages at all — surface: a Telegram message that has to wait in the inbound queue

Tier 1. Runtime file: src/core/QueueDrainLoop.ts, src/commands/server.ts, src/server/routes.ts, src/server/AgentServer.ts. Test file: tests/e2e/message-after-a-stop.test.ts.

- **Harm removed.** A message that cannot be delivered at once waits in a queue. Where the server reads Telegram itself, a stop put the conversation on a list that was never emptied, so every later message of that conversation that had to wait was dropped until the next server start, although the person had written again. Where a separate process forwards Telegram, a stop did not reach the waiting messages, so one written before the stop could be delivered afterwards and start the conversation again. Read in the code on 26 December 2026, not seen in use.
- **Smallest change.** The queue remembers when a conversation was stopped and compares that with the time each message entered it. A message that was there at the stop is dropped, one that came later is delivered. The list that was never emptied and the question to it are removed. The stop on the road with the forwarding process now calls the same function as the other roads.
- **Left out on purpose.** What counts as a stop and who may give one; which messages have to wait; the time after which a waiting message ends; the pause; every switch.
- **Over-block and under-block.** Over-block: a message that enters the queue in the same millisecond as the stop counts as before it and is dropped; the person is told. Under-block: the time of entering the queue counts, not the time of writing, so a message written before the stop that enters only after it is delivered.
- **Failure.** If the queue cannot write at the moment of the stop, it still knows the time of the stop and asks again before each message is delivered and before it is typed. On the road with the forwarding process a failure is recorded, and the rest of the stop goes on.
- **Does the server wait?** No new wait. The queue compares two times it already has.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine has its own queue. A stop reaches the messages that wait on the machine that received the stop. A message that comes from another machine gets its time when it enters the queue here, so both times always come from one clock.
- **External surfaces.** On the road with the forwarding process the person now also gets one line that says how many messages were dropped by the stop, if something was waiting. It is the line the other road already sends, in the same conversation.
- **Rollback.** Revert the commit. The queue file keeps its form, so nothing has to be converted.

## Seen before

- **Searched:** every caller of the function that ends waiting messages, every place that asked the list, the moment between receipt and typing, the start of the server, the saved record of stops, open pull requests and waiting changes.
- **Found:** the queue already ends every waiting message of a conversation in its own file at the moment of the stop. After a restart nothing from before the stop is left, so no second record is needed.
- **Set aside:** asking the saved record of stops for each message. That record also holds a stop of everything and the end of a single run by a button; those would then have dropped the waiting messages of the person, which nobody asked for.
- **Differs:** nothing. docs/specs/durable-inbound-message-queue.md asks that a stop leaves no message of before it to be typed; that now holds on every road.

## Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named six points; all are answered here.

- **Cross-Machine Coherence Under Degraded Conditions.** True and not new: each machine has its own queue, and a stop acts where it is received. This change does not widen that gap and names it. Carrying a stop to the queues of other machines is a piece of its own and stays open.
- **Verify the State, Not Its Symbol.** The time of entering the queue is used because it is the one time that always comes from this machine's own clock. The time of writing comes from another clock and is not kept for every kind of message. What this costs is named: a message still on its way at the stop counts as a later one. It is then delivered, which is the smaller harm; before, a later message was lost.
- **Nothing that mattered is silently lost.** The step that ends the waiting messages is a write to the queue file, and its failure is recorded in the list of problems. While the server runs, the time of the stop still holds every earlier message back. Only a failed write followed by a restart leaves a message that is delivered although it is older than the stop. That message is not lost, and the limit is named.
- **Bounded Notification Surface.** One stop gives one line for one conversation, with the number of dropped messages. The earlier wording of this record, that each message is named, was wrong and is corrected.
- **Live-User-Channel Proof Before Done.** The conclusion is about the code and its tests, and the record says that no live case is counted. The first stop with a waiting message is read after the installation.
- **An Instar Agent Always Serves a Team.** The line goes into the conversation in which the messages were written, to those who read that conversation already. It holds a number and no text of a message.

## Framework generality

The same for every engine: the queue in front of the sessions decides, before any session gets a message.
