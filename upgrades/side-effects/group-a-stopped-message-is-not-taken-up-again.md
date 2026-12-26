- **Harm:** A message a session is working on is noted as being in processing. If the person stops the conversation, the session ends, but that note stays. After the next start of the server, and later on a timer, a pass finds the note, sees no answer, and puts the old message in again. That can start the stopped conversation. Read on 26 December 2026 in the code, not seen in use. A neighbouring check did start a stopped conversation again on the same day, in both tries.
- **Smallest change:** Before the pass does anything with such a message, it asks the saved record of stops. If the conversation, or everything, was stopped at or after the moment the message came in, the note is closed once: no replay, no notice, no invented answer, and one line in the log.
- **Left out on purpose:** A message that came after the stop is put in again as before, and so is one in a conversation nobody stopped. The way a stop is recorded, the number of tries, the age limit and the notice for a message that was really lost do not change. No setting and no new stored form.

# Side-Effects Review — Group: a message you had stopped is not taken up again after a restart

**Version / slug:** `group-a-stopped-message-is-not-taken-up-again`

**Change class:** correction — corrects: observed: on 26 December 2026, in the code, the pass that puts unfinished messages in again after a server start asked no record of stops, so a message covered by a stop could start the conversation again. — surface: the recovery of Telegram messages that were left in processing.

## Summary of the change

recoverStuckMessages gets lastStop(topicId). For a Telegram row it compares the original receivedAt with the newest saved stop before the checks for a reply, for age and for tries. A covered row is settled with markAbandoned and left out of the list that is announced. server.ts passes operatorStopTimes.lastStop.

## Composition

The single member is upgrades/side-effects/a-stopped-message-is-not-taken-up-again.md, with its plain record upgrades/side-effects/a-stopped-message-is-not-taken-up-again.eli16.md and its release fragment upgrades/next/a-stopped-message-is-not-taken-up-again.md.

## Decision-point inventory

The original time of the message is compared, not the time of the last try, so a repeated try cannot make an old message look new. A later message of the person does not revive the old one; it is worked on itself.

## 1. Over-block

A stop of everything closes the waiting messages of all conversations on this computer, without a notice. That is what the word says. Two rarer roads lead to the same record: a stop that could not be written, for example with a full disk, counts as a stop of everything once writing works again; and the watchdog that ends a run over its time records a stop for its conversation when somebody switches it on. Before that switch is used, this must be looked at.

## 2. Under-block

A stop that another computer received is not known here. A plain interruption that leaves the session running leaves no record of a stop, so it is not covered.

## 3. Level-of-abstraction fit

Simplest sound route: The question stands in the one pass that puts messages in again, and uses the record the stop already writes and the closing the ledger already has.

## Framework generality

A stop also covers the message that was being worked on. Only something new from a person starts the work again.

## 4. Signal and authority

It lets the pass do less: after a stop it closes an older message instead of putting it in again. It gives no part of the program a new power. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

It needs the change that lets the end of one run count for that run only. Without it, ending one Slack run was noted as a stop of everything, and this pass would then have closed waiting messages of other conversations. So it is installed with that change or after it, never before.

## 6. External surfaces

Nothing on a page. A stopped conversation stays quiet after a restart. The log names a message closed because of a stop, by its key and never by its text.

## 7. Multi-machine posture

Each computer asks its own record of stops, for the notes in its own ledger. A stop given on another computer is not known here; that is as before.

## 8. Rollback cost

Revert the commit. The ledger keeps its form; a note that was closed stays closed, and its message stands in the history.

## Conclusion

In the tests a message covered by a stop is closed once and never replayed, also after a restart, and every other message is put in again as before. No live case is counted: the fault was read in the code. After the installation the log line for a closed message is read once after a stop and a restart in a test conversation.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer is added. A closed note stays closed.

## Evidence pointers

tests/unit/stuck-message-recovery.test.ts. No live case is counted: the fault was read in the code. After the installation the log line for a closed message is read once after a stop and a restart in a test conversation.

## Seen before

- **Searched:** what a stop does with a message that is still being worked on, and every step of the pass that puts messages in again.
- **Found:** the stop leaves the note as it is, and its receipt does not count as an answer. The record of stops is saved and survives a restart. The ledger already has a way to close a note for good.
- **Changed:** the pass asks that record first and uses that way.

## Constitution check

One completed run, 113 standards, four possible points, answered here; the code stays.

- **A stop no person gave, or one that grew:** the record of stops is the program's one answer to the question whether work was stopped, and the other starts already follow it. Two rare entries are wider than one word of a person: a run ended because its time was used up, which is only noted when somebody turns that watchdog on, and a stop that could not be written, which on purpose counts for everything once writing works again. Both are named in this paper. The message stays in the history and one log line names it, so a wrongly closed one can be found. Asking a model at this place would add a doubt where the record is exact.
- **The same moment:** a stop is saved only after its own message has been logged, so in practice the message that shares its time is one from before the stop. A message written after it arrives later and is put in again; a test shows it.
- **Several computers:** each computer asks its own record, for the notes in its own ledger, as before this change. A shared record of stops would be a change of its own, and the paper names the limit.
- **Proof in the running system:** the tests use the real ledger and the real record, closed and opened anew as in a restart. After the installation the same is done once in a test conversation: a message, a stop, a restart, and the log line is read.

## Second-pass review

**Reviewer:** No Security Stalls, a separate session that did not write the code. Jev read the meaning independently.

**Verdict:** PASS on the code, on 26 December 2026, by reading both source places, the cases, the ledger and every place that records a stop. The proof is the run named in this record, not this reading.

1. The original time of receipt is compared. A repeated try changes only the time of processing.
2. The same moment counts as stopped. A later message is put in again.
3. A record that cannot be read holds the message and uses up no try.
4. A stopped message gets no invented reply and no notice of a loss. One log line names its key and conversation, never its text, so a message closed by mistake can be found.
5. Condition: not installed before the change that lets the end of one run count for that run only. Otherwise one ordinary stop of a Slack run would close waiting messages of other conversations.
6. Limits named: the watchdog for overlong runs, a stop that could not be written, stops on another computer.
