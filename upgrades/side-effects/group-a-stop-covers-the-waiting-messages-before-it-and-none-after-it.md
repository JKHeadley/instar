- **Harm:** a message that cannot be delivered at once waits in a queue. Where the server reads Telegram itself, a stop put the conversation on a list that was never emptied, so every later message of that conversation that had to wait was dropped until the next server start, although the person had written again. Where a separate process forwards Telegram, a stop did not reach the waiting messages, so one written before the stop could be delivered afterwards and start the conversation again. Read in the code on 26 December 2026, not seen in use.
- **Smallest change:** the queue remembers when a conversation was stopped and compares that with the time each message entered it. A message that was there at the stop is dropped, one that came later is delivered. The list that was never emptied and the question to it are removed. The stop on the road with the forwarding process now calls the same function as the other roads.
- **Left out on purpose:** what counts as a stop and who may give one; which messages have to wait; the time after which a waiting message ends; the pause; every switch.

# Side-Effects Review — Group: a stop drops the messages that were waiting, not the ones written after it

**Version / slug:** `group-a-stop-covers-the-waiting-messages-before-it-and-none-after-it`

**Change class:** correction — corrects: observed: on 26 December 2026, in the code, the inbound queue kept a list of stopped conversations that was never emptied, so a later message that had to wait was dropped until the next server start, and a stop handed over by the forwarding process did not reach waiting messages at all — surface: a Telegram message that has to wait in the inbound queue

## Summary of the change

onOperatorStop notes the time of the stop for that conversation and ends the rows that entered before it. The drain and the check in the moment before typing compare the time of each row with it. The route for forwarded Telegram messages calls it in its own step, so that a failure there changes nothing else.

## Composition

The single member is upgrades/side-effects/a-stop-covers-the-waiting-messages-before-it-and-none-after-it.md, with its plain record upgrades/side-effects/a-stop-covers-the-waiting-messages-before-it-and-none-after-it.eli16.md and its release fragment upgrades/next/a-stop-covers-the-waiting-messages-before-it-and-none-after-it.md.

## Decision-point inventory

One. The queue decides whether a waiting message is delivered after a stop. It decided this before, for the whole conversation; now for each message, by its time.

## 1. Over-block

Only messages that were waiting at the moment of the stop are dropped. One line in that conversation says how many there were; it does not repeat their text.

## 2. Under-block

A stop does not reach messages that wait on another machine; one of them that is handed over later gets a later time here and is delivered. If the queue file cannot be written at the stop and the server is started again before it could be, a message from before the stop can still be delivered. A start that is already in progress is not called back. The time of the stop is kept in memory; after a restart it is not needed, because the messages from before the stop were ended in the file.

## 3. Level-of-abstraction fit

Simplest sound route: the queue itself, because every road to it already calls the same function at a stop.

## Framework generality

The same for every engine: the queue in front of the sessions decides, before any session gets a message.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The change that lets a stop in Slack end only its own conversation calls the same function and is the base of this one. A project paused from another conversation uses the stop of the Telegram road and so drops its waiting messages too.

## 6. External surfaces

On the road with the forwarding process the person now also gets one line that says how many messages were dropped by the stop, if something was waiting. It is the line the other road already sends, in the same conversation.

## 7. Multi-machine posture

Each machine has its own queue. A stop reaches the messages that wait on the machine that received the stop. A message that comes from another machine gets its time when it enters the queue here, so both times always come from one clock.

## 8. Rollback cost

Revert the commit. The queue file keeps its form, so nothing has to be converted.

## Conclusion

A stop drops what was waiting and nothing that comes later, on every road. No live case is counted: the fault was read in the code. After the installation the queue file is read once after the first stop with a waiting message: messages from before the stop stand there as ended by the stop, later ones as delivered.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer. A dropped message is ended for good and reported once.

## Evidence pointers

tests/e2e/message-after-a-stop.test.ts. No live case is counted: the fault was read in the code. After the installation the queue file is read once after the first stop with a waiting message: messages from before the stop stand there as ended by the stop, later ones as delivered.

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

## Second-pass review

**Reviewer:** echo-ladder-operations for the code, echo-jev for the meaning; none of them the author
**Verdict:** PASS on the code

- Read on 26 December 2026. Both PASS, on the code and on the meaning, stand on head cdff2177. The code reader passed head 7c5def0d as well; it differs only in the set-up of the new test.
- The order asked for a comparison with the saved record of stops. The author built a smaller form, and both readers found it better: the queue ends the earlier messages in its own file at once, and the saved record would have widened what a stop drops.
- The readers asked that the record names: the line about dropped messages is new on the road with the forwarding process; the time of entering the queue counts, not the time of writing; a stop does not reach messages that wait on another machine; before the change a later message was dropped only on agents that read Telegram themselves. All stand in this record.
