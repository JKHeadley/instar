- **Harm:** While the computer of a conversation is away, a message for it was tried ten times in about 26 minutes and then dropped with a loss report. A restart, a nap or a change of the leading computer dropped it even sooner.
- **Smallest change:** While that computer is away, waiting costs a message none of its time and none of its tries. The queue, the store and the takeover by another computer are the ones that exist.
- **Left out on purpose:** No takeover of its own: an existing engine does that. Messages of the app keep their own rules, because the phone holds them itself. Slack messages are kept too, but no sentence is written there in this first version. No setting changes.

# Side-Effects Review — Group: a message for a conversation whose computer is away is kept until a computer can answer it

**Version / slug:** `group-a-message-waits-for-its-absent-computer`

**Change class:** correction — corrects: observed: between 25 November and 1 December 2026 five messages for conversations whose computer was away were dropped by the waiting queue and answered hours later or only by a later report (matched by time, so probable); shown again in tests on main on 30 December 2026 — surface: a message of a person for a conversation whose computer is away, on an agent with several computers

## Summary of the change

Before any limit is applied, the queue notes which waiting messages have an absent computer. For these, the time counts only from the end of the absence, and the tries begin anew. The takeover by another computer already wakes the queue. A small planner decides whether the person is told, without a clock or a send of its own.

## Composition

The single member is upgrades/side-effects/a-message-waits-for-its-absent-computer.md, with its plain record upgrades/side-effects/a-message-waits-for-its-absent-computer.eli16.md and its release fragment upgrades/next/a-message-waits-for-its-absent-computer.md.

## Decision-point inventory

Is the computer away? The owner of the conversation decides, or, without an owner, the computer it is tied to. Is a waiting message dropped? Not while its computer is away. Is the person told? After 90 minutes, once, with one reminder the next morning, never at night unless they wrote within the last two hours. Is it cancelled? Only what the person had been told about when they tapped, and only by a plain tap.

## 1. Over-block

Nothing is blocked that went out before. A message can wait for a very long time when its computer never comes back and no other one takes the conversation over; the person is told.

## 2. Under-block

A computer that is there but cannot take the message keeps the old limits. At most 50 messages wait for one conversation; beyond that the oldest is dropped with a report, as before. Slack gets no sentence yet. Somebody who writes again on the same day after the morning reminder gets no sentence for that message. In a group the sentence says "your" to everybody.

## 3. Level-of-abstraction fit

Simplest sound route: The waiting queue, which already keeps the message, knows its tries and hands it over once. A second waiting place would have needed its own protection against giving in twice.

## Framework generality

The same for claude-code, codex-cli, gemini-cli or another framework: the queue hands the message over before any framework is started, and the line for the session is plain text.

## 4. Signal and authority

Whether a computer is away is read from the same list that decides where a message goes. The state of a waiting message changes only in the store, and only while it is still waiting. Only a plain tap of the person cancels; a tap with words behind it is left to the session. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model call is added. Whether a late request still makes sense is judged by the session that gets it, which is asked to look first.

## 5. Interactions

The takeover moves at most two conversations in 30 seconds and needs more than half of the computers online; until then the message waits. The existing line after a few minutes stays. The watch for unanswered messages and the stall notice let go of a cancelled message, and it is not reported as lost when its time or tries run out; after rarer ends, such as a long sleep of the leading computer, it still is. A stop clears what waits, now also when the outcome of the stop is unknown.

## 6. External surfaces

Telegram: one sentence with one button after 90 minutes, and at most one reminder. The session: one line in front of a message that waited.

## 7. Multi-machine posture

The computer that receives the messages keeps them. If another computer leads in between, the message keeps waiting and comes with a line that says it may have been answered already. The absent computer is recognised by the same list of computers that decides where a message goes.

## 8. Rollback cost

Revert the commit. The four added columns stay in the store unused. Messages that still wait are then treated by the old limits.

## Conclusion

A message for an absent computer is no longer lost, and the person knows what happens to it. Five dropped messages were found for 25 November to 1 December 2026, none since. The count of messages dropped while a computer was away is made again after the installation.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A waiting message is tried at the slowest existing pace while its computer is away. The person is told at most once a day. No new timer is started.

## Evidence pointers

tests/unit/queue-drain-loop.test.ts, tests/unit/still-waiting-notice.test.ts, tests/e2e/message-waits-for-absent-machine.test.ts. Five dropped messages were found for 25 November to 1 December 2026, none since. The count of messages dropped while a computer was away is made again after the installation.

## Seen before

- **Searched:** the waiting queue and its limits, the forced try after ten tries, the engine that releases a conversation from an absent computer, the watch for unanswered messages, the repair that lets an unanswered message follow its conversation, and the stop command.
- **Found:** the forced try never moves a conversation whose record is active, so it fails for every absent computer. The takeover already exists in another part and gives the conversation back later.
- **Reused:** the queue, its store, the takeover, the answer buttons and the sending way for notices of this kind. New are four columns, one line for the session and one sentence for the person.
- **Honest limit:** which of the causes acted in each of the five old cases is not proven.

## Constitution check

The check was run on this record on 30 December 2026, against 113 standards. The run named eight points; all are answered here.

- **Verify the state, not its symbol: a cancelled message was reported as lost. Changed.** This was right. A message the person had cancelled, and which could not be delivered in the end, produced a loss report. It no longer does when the time or the tries run out, with a case that fails without the repair. Rarer ends, such as a long sleep of the leading computer or a long pause, still report it.
- **Judgment within floors: 90 minutes, two hours, one reminder.** These times only decide when a person is told; they never stop a message from being handed over. A person who writes something urgent already reads an existing line within minutes that the computer cannot be reached. The later sentence is for a long absence, and a reminder more often than once a day would be noise.
- **Judgment within floors: two conversations in 30 seconds.** That limit belongs to the engine that takes conversations over. This change neither sets nor alters it.
- **Accepted intake must drain: a message can wait without an end.** This is the purpose: before, it was dropped after about 26 minutes. The amount is bounded: at most 50 waiting messages for one conversation. Beyond that the oldest is dropped with a report, as before. The person is told that it waits and can end it with one tap.
- **No unbounded loops: tries during the absence.** A try during the absence comes at the slowest pace the queue already has, and each is one look at whether the computer is there. The number of waiting messages is bounded. Stopping the tries would mean dropping the message, which is the fault this change repairs.
- **Channel parity: no sentence in Slack.** Right, this is a gap. Slack messages are kept and answered in the same way; the sentence and its button are missing there. It stands under what is left out on purpose.
- **Least revelation: a group reads the sentence.** The sentence goes only to the conversation in which the message was written, and quotes the beginning of a message that everybody there can already read. It reveals nothing new. That it says "your" to everybody in a group stands under the known limits.
- **The operator channel is sacred: a stop with an unknown outcome clears what waits.** What is unknown is whether the running work could be ended, not whether the person asked for the stop: they typed it. Only messages written before the stop are cleared, and the person reads that they were dropped.

## Second-pass review

**Reviewer:** Echo Bugs, a session that did not write the change, read the code and the tests on 30 December 2026.

**Verdict:** PASS on the code for head f03dd1019dfcee3f2bc65a77117cd25737f3422d, base beb24b27. The change was then carried onto base aeb3a870 as head 1bd5dd62ebae337bcc1672d234ae03055e41d6a8; its own lines are the same by program. The package is read when it is sealed.

1. The reader found four faults on earlier heads; each was repaired and read again: a message could be dropped just as its computer returned; a tap on "No longer needed" was counted as a waiting message; the line for the session stood in the stall notice; and a tap with the person's own words behind it cancelled what they still wanted.
2. Only a plain tap cancels, and only what the person had been told about. A tap with words ends the reminders and is given in like every waiting message.
3. The computer back in the same pass as the tap: the cancellation is noted before anything is given in or expires.
4. A stop takes only what was written up to the stop, and a second call finds nothing more.
5. The watch for unanswered messages and the stall notice let go of exactly the cancelled messages.
6. A cancelled message whose time or tries run out is no longer reported as lost. Known limit: after rarer ends, such as a long sleep of the leading computer or a long pause, it still is.

The meaning, the words for the person and the limits were read by Project Alignment on 30 December 2026: yes, with the one change that a cancelled request must not be carried out. That change is in this head.
