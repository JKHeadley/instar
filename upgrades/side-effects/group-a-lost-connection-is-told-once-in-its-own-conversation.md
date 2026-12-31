# Side-Effects Review — A lost connection is told once, in its own conversation

**Version / slug:** `group-a-lost-connection-is-told-once-in-its-own-conversation`

**Change class:** correction — corrects: observed: on 22 December 2026 a session lost its connection for 55 minutes, and the notice went to the common system topic instead of the conversation that was waiting — surface: messages to a conversation

## Three questions

1. **Harm removed, and how often:** when a session loses its connection to the model and does not get it back, the person waiting in its conversation is not told there. The notice went to the common system topic; with that setting off it goes nowhere. Seen once in the 32 days before 28 December 2026: 55 minutes, on 22 December.
2. **Smallest change:** the watch that already tries to reconnect sends its one notice into the conversation of that session. Which cases are open is on record before the line goes out, so a restart repeats nothing.
3. **Left out on purpose:** a notice in a common topic, a line for a session without a conversation, a new way to repair the connection, a start or a stop of a session, a new setting, and newer words of the same error on the screen.

## What is known and what is inferred

- Known: a server that stops between the record and the line, or between the line and its proof, leaves a case that is not told again, and whose end is not told either. A line too few was chosen over a line twice.
- Known: after a restart a case that was given up before is not tried again; it ends when the error is gone from the screen.
- Known: the watch knows the words of the error it was written for. A newer wording is not recognised yet; it stands on a list of its own.
- Known: a very long message of the person can push the old error off the screen, and "I'm back." can then come a little early.
- Known: if the record cannot be read or written, nobody is told; the server log says so.
- Known: the watch now reads the screens of all sessions together. A session that was given up stays in that common reading, so its end is seen; one that is being nudged right now is left out, as before.

## What changes

- `src/monitoring/SocketDisconnectSentinel.ts`: one case until the error is gone from the screen, told once; by day only; "I'm back." when it ends.
- `src/monitoring/sentinelWiring.ts`: the way into the session's own conversation, and the open cases read back from the log.
- `src/commands/server.ts`: the connection to the existing function for messages, the proof that a line arrived, and the record before it goes out.
- `src/core/PostUpdateMigrator.ts`: the sentence that agents read about these notices, for new and for existing agents.
- `docs/specs/silently-stopped-trio.md` and its short version: where the notice goes.
- Four test files: the cases.

## 1. Over-block

None known: nothing is refused.

## 2. Under-block

A session without a conversation, such as a job, leaves a record only.

## 3. Level-of-abstraction fit

In the watch that already sees the lost connection and already tries to repair it.

## 4. Signal vs authority compliance

No permission is touched. The notice goes out as a message of the program, through the same function as the notices of the watch for silent sessions.

## 4b. Judgment-point check

None. The case begins and ends with the words of the error on the screen.

## 5. Interactions

The watch for silent sessions already writes into the own conversation; both use the same function. This one counts a line as told only when its arrival is proven. The common notifier keeps the record.

## 6. External surfaces

The notice of a lost connection has new words and a new place; "I'm back." is new.

## 6b. Operator-surface quality

Nothing to do and nothing to set. The setting for notices in the common topic no longer matters for a lost connection.

## 6c. Delight the user

The person learns in the place where they wait that answers may be late, and learns when it is over.

## Self-action
class unbounded-self-action, closure n/a: at most two messages per case to the person. The tries to reconnect stay as they were; one is left out when the session is already back.

## Simplest robust route
simplestRobustRoute: Required outcome: the person who waits knows why, in the conversation where they wait. Failure prevented: a notice that nobody sees, or that everybody sees. Guard: without the change the cases for one notice, for the morning, for the restart and for the end fail.

## 7. Multi-machine posture
machine-local BY DESIGN: Each machine watches its own sessions. Reason: machine-local, since the screen of a session can be read only where it runs; its message goes to the one conversation it serves.

## Team posture
Who may see: the people of that conversation, instead of those of the system topic. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Three kinds of line in the log of this watch say which cases were told; the version before does not read them, and they may stay.

## Seen before

- **Searched:** the three watches of this kind, their notifier, and their design paper
- **Found:** the watch for silent sessions already tells the own conversation
- **Differs:** the watch for lost connections did not; it now does, with a proof of arrival and a record before the line

## Constitution check

The check ran twice on 28 December 2026, and both runs completed: at 12:59 on an earlier text, with eleven remarks, and at 13:12 on the corrected text, with thirteen. The later run is the final record. Three remarks came only in the earlier run, and this is how the change stands on them: when the record of who was told cannot be read, nobody is told; when the line about the return does not arrive, that is put on record; and the overview in plain words says that the person is told only after the tries have failed. Of the thirteen, four changed the text or the code: the end of a case that waits for the morning now survives a restart; the undo part says what stays in the log; the design paper states the rule without a date in its text and without naming who asked. The others: the end of a case is read from the screen, as before, and what can push the error off it is said under Known. The hours between 21:00 and 8:00 are the rule for messages of the program here. The four tries, their times and the forty lines are the numbers of the watch from before. One claim per case: after a send without proof the line may have arrived, and a line too few was chosen over a line twice. Many sessions at once: each conversation gets only its own line, which is the purpose. The log is read once at the start, in one piece, as before by other readers; it grows slowly. "I" is the voice of the agent in its own conversation, as in the notices of the other watches. Other messaging surfaces: the way into the conversation is the one the watch for silent sessions uses.

## Second-pass review

**Reviewer:** Codex Builder One (non-author) read the code before the seal. First reading: right change, not yet a pass; the wake line, the timers that were late and the restart case were rebuilt at the reader's word. VERDICT: PASS on 0dd5c610, 28 December 2026: the restart keeps open cases and notices still to come apart, and a new loss can be told again. One limit is named under what is known: a line that was claimed but never proven is not sent a second time. On 29 December 2026 the change moved behind the one that reads all screens together; the same reader read the place where both meet, two lines and one new case: PASS. After another change had touched the same line of `src/commands/server.ts`, the same reader compared the carried version with the one read before: only the removed line differs, and no other caller of the other change's link is lost. CODE PASS on 29 December 2026.
