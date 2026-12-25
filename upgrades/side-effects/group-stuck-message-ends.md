A message whose turn was cut off is held for ever when the agent runs on more than one machine: five messages from 25 November to 16 December were still held on 24 December, and nobody was told. The check for an answer looked up a number that is never in the history.
The check now goes by the time the message came in, and after a day the message is closed if it was answered, or its sender is asked to send it again.
Left out: a new record, a setting for the day, and the maintainer route that closes one held message by hand.

# A stuck message comes to an end

**Change class:** correction — corrects: observed: five messages from 25 November to 16 December still held on every recovery pass on 24 December, about 130 log lines each, nobody told — surface: stuck-message recovery, one notice to the sender

## Summary of the change

Tier 1. `crossMachineReplyEvidence` takes the time the ledger received the message instead of a message number. The ledger key holds Telegram's update number (915 of 1,026 rows on one agent) or an app operation id (85), and a history row holds the message number, so the two could not match. `recoverStuckMessages` ends an entry that is over a day old. `src/commands/server.ts` passes the time and sends the sentence through the existing summary notice.

## Decision-point inventory

Two. Was the message answered: yes when the history has a row by the agent, not an automatic notice, at or after the time of receipt; no only when the read is complete and reaches back to that time; otherwise unknown. Is it too old: over 24 hours since receipt.

## 1. Over-block

A message that really was unanswered and is over a day old was handled again before on an agent with one machine. Now its sender is asked. A request that old may be out of date, an approval above all, and handling it unasked is the larger harm.

## 1b. Simplest robust route

The time is in the ledger row already, for every kind of key. Storing the message number beside the key would need a new column and would not help the app's messages.

## 2. Under-block

An answer to a later message in the same conversation also counts as an answer, as before. A message can so be closed after a day although it was not answered itself. For a message with an answer after it the first day is unchanged: it is held, not closed. The maintainer route for closing one message by hand still compares numbers; with this change nothing needs it.

## 3. Level-of-abstraction fit

The evidence function judges the history, the recovery decides what happens, the server sends.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md nothing is blocked. The time rule ends a wait and never starts work.

## 4b. Judgment-point check

No model judges here. Both tests are comparisons of times.

## 5. Interactions

Inside the first day an unanswered message on an agent with several machines is now handled again, up to three times, as the code always intended and as an agent with one machine does. Before, the look-up prevented it. The rule for a conversation that another reachable machine owns still comes first inside the first day.

## 6. External surfaces

One message to a conversation, once, for all its messages that waited too long. On the agent where the five were found, three have an answer and are closed without a word; the other two are in one conversation, so one message is expected after the next start.

## 6b. Operator-surface quality

The notice names up to three messages by date and first words, gives the number of the rest and says what to do. The older notice for a message that failed three times is unchanged.

## 6c. Delight the user

A person no longer has to find out alone that a message got lost.

## 7. Multi-machine posture

Only the machine that holds the lease runs the recovery, as before. An answer given on another machine is seen through the shared history. If a machine that may have answered cannot be read, the message waits for the first day.

## 8. Rollback cost

A revert. The ledger keeps its form; entries closed in the meantime stay closed.

## Self-action

One notice for each conversation with old messages. An entry leaves the state the recovery reads in the same step, so it cannot repeat.

## Related work

The message for a turn that failed three times and the comparison with the history of other machines come from earlier changes; neither had an end for "unknown".

## Seen before

Not reported before. It was found in the server log, where the five messages made about 650 lines in 10.6 hours.

## Class-Closure Declaration

unbounded-self-action: closed for this loop; every entry now leaves it after a day at the latest.

## Tests

Unit: answered, unanswered and unknown over a day old, on several machines and on one; unknown below a day; the second pass is silent; the notice for one and for five messages; the evidence by time, with a read that starts too late, with an unreadable machine and with an automatic notice. Two tests read the server source for the call and the notice. The end to end test with two nodes keeps its result.

## Constitution check

One run at 16:57 Pacific on 24 December on the side-effects record and the patch, by the session for ladder operations, 112 standards, two advisory findings. One led to a change.

- **"Bounded Notification Surface":** taken. The first draft sent one notice for each old message; now all old messages of a conversation come in one notice that names the first three and the number of the rest.
- **"Judgment Within Floors", the fixed 24 hours and three tries:** after 24 hours nothing is thrown away, the sender is asked. The three tries were there before this change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author, 16:59 on 24 December. It passed the code and asked for the one change named above. It looked for a second answer inside the first day and saw one way only, an answer marked as automatic; in this agent's history since 20 December all 713 answers carry the mark of the agent and all 137 marked as automatic are notices. It agreed with asking the sender after a day. It did not run the tests or the types.
