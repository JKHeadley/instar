- **Harm:** An emergency stop ended a session at once and said so. Then the server started a new session for the same conversation by itself, after 23.5 seconds in one trial and 60.9 seconds in the other. The check that looks every minute for unanswered messages took the stop message for one of them. The new session happened to read the stop and did not go on, but that rested on the model reading well and not on the program.
- **Smallest change:** Before the check does anything for an unanswered message, it asks the saved record of stops. If the conversation, or everything, was stopped at or after that message, it does nothing. It asks once more right before a restart, for a stop that came in the meantime.
- **Left out on purpose:** A conversation that ended without a stop is still brought back, and a new message after the stop starts it as before. The stop itself, its record and its receipt do not change. No setting and no new state.

# Side-Effects Review — Group: a conversation you stopped stays stopped until you write again

**Version / slug:** `group-a-stopped-conversation-stays-stopped`

**Change class:** correction — corrects: observed: on 26 December 2026 a session ended by an emergency stop was started again by the server after 23.5 and after 60.9 seconds, in both tries. — surface: the check that starts a conversation again when a message was left unanswered.

## Summary of the change

SessionMonitor gets operatorStoppedSince(topicId, sinceMs). checkSession returns before checkAndRecover when the last user message is not newer than the stop, and the dead branch asks again before restartStoppedConversation. server.ts answers with OperatorStopTimes.lastStop, joined with the stops in memory.

## Composition

The single member is upgrades/side-effects/a-stopped-conversation-stays-stopped.md, with its plain record upgrades/side-effects/a-stopped-conversation-stays-stopped.eli16.md and its release fragment upgrades/next/a-stopped-conversation-stays-stopped.md.

## Decision-point inventory

The question is asked immediately before the start. A stop that falls into the few seconds in which a new session is already coming up meets the same limit as with every other start; this change neither adds nor removes that window. A message sent just before a stop counts as covered by it.

## 1. Over-block

A message that was written shortly before the stop was recorded, but not meant to be stopped, is not taken up by this check either. It stays in the history, and the next message starts the conversation.

## 2. Under-block

A plain interruption without an end of the session leaves no record of a stop, so it is not covered.

## 3. Level-of-abstraction fit

Simplest sound route: The question stands in the check that starts the session, and uses the record that the stop already writes.

## Framework generality

What the owner stopped is answered by the stop. Only something new from a person starts it again.

## 4. Signal and authority

It lets the check do less: after an operator stop it starts nothing. It gives no part of the program a new power. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The start for a waiting agent message reads the same record. A conversation served by another computer is skipped earlier in the same check, unchanged.

## 6. External surfaces

Nothing on a page. In a stopped conversation the unwanted new session and the notice that it could not be restored no longer appear.

## 7. Multi-machine posture

Each computer asks its own record of stops, for the conversations it serves itself. Conversations served by another computer are left alone before this question, as before.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

In the tests a stopped conversation stays stopped over several rounds and a server restart, and an unstopped one is brought back. The proof with a real session follows after the installation. In the trial on the installed version the server started the stopped conversation again in both tries without a new message. The same trial is repeated after the installation, with a wait of five minutes and with a server restart.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The trial that found the fault is repeated on the installed version and written into its record.

## Evidence pointers

tests/unit/SessionMonitor.test.ts. In the trial on the installed version the server started the stopped conversation again in both tries without a new message. The same trial is repeated after the installation, with a wait of five minutes and with a server restart.

## Seen before

- **Searched:** every step of the minute check that can start a session, and every place that records a stop.
- **Found:** besides the restart itself, an earlier recovery step in the same check can start a session after a crash or an error loop. The stops in memory are gone after a server restart; the saved ones stay, and the start for a waiting message already reads those.
- **Changed:** the question stands before the first of these steps and reads the saved record.

## Constitution check

One completed run, 113 standards, three possible points, answered here; the code stays, one sentence on the limits is worded more exactly.

- **Structure instead of memory, a stop during a start:** the question is asked immediately before the start, and before every earlier recovery step. What remains are the few seconds in which a new session is already coming up. That window exists for every start of a session, also for one a person asked for, and is not made wider here. The fault that was seen, a start long after the stop, is closed by the program.
- **Several computers:** this check only looks at conversations that have a session on this computer and that no other computer serves. The computer that ended the session is the one that recorded the stop. A conversation that moves is served from its new place by its next message.
- **A message written just before a stop:** a stop means that what was asked before it is not to go on. The message is not lost: it stays in the history, and the next message starts the conversation with it. Taking it up again by itself is exactly the fault this change repairs.

## Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the code. Jev read the meaning independently.

**Verdict:** PASS on the code, on 26 December 2026, by reading the whole source, the tests, the three places that record a stop, and the saved record. The proof is the run named in this record, not this reading.

1. The question comes before the steps for an error loop, a crash and a restart, and once more behind the recovery step.
2. The saved stops survive a restart of the server. A stop of everything counts for each conversation. A newer message lifts it.
3. A stop is saved after its own message is logged, so it is never older than that message.
4. A run ended because its time was used up also records a stop, so it stays ended too.
5. If the saved stops cannot be read, those since the last server start decide and the failure is reported. Starting nothing would leave every unanswered message lying silently.
6. Limit: a message written in the seconds between the stop message and the moment the stop is saved counts as before the stop. The next message brings the conversation back.
7. Limit: a stop is saved on the computer that heard it. A conversation served by another computer is covered by the question who serves it.
