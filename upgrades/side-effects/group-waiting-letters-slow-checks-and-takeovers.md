# Side-Effects Review — Group: a letter waits for a free place, a slow line does not use up the lockout check, and a machine that takes over reads everything first

**Version / slug:** `group-waiting-letters-slow-checks-and-takeovers`

**Change class:** correction — corrects: observed: on 26 December 2026 seven letters to conversations without a session were given up after five minutes because too few session places were free; on 22 December 2026 fourteen refused reads were not judged because calls without any answer had used up the limit of the day; on 26 December 2026, on a machine that had received the messages of a conversation but had not worked in it, the first recovery text held only the oldest lasting words of the operator and did not say that newer ones were missing — surface: what happens to a letter that finds no room to start its conversation and the device-limit judge and its daily count and the text an agent gets when a session starts after another machine took over

1. **Harm, one per member:** (1) A letter to a conversation that has no running session starts that conversation, but only while enough session places are free. If none was free, the letter was given up after five minutes. On 26 December 2026 this happened to seven letters, and four had to be passed on by hand. (2) On 22 December 2026 fourteen refused reads of a Codex account were not judged, because calls that never got an answer had used up the limit of the day. A real lockout on such a day would not be noticed. Between 6 and 22 December 2026 the second engine was asked 96 times after the first had run out of time, and all 96 ran out of time as well. (3) A machine that takes a conversation over has a copy of its messages and has to read them in. It did that one portion for each start, the oldest first. On 26 December 2026 the first recovery text on such a machine held only the oldest lasting words of the operator, and did not say that newer ones were missing.
2. **Smallest change:** (1) Such a letter waits. It looks for room every two minutes, and while it waits its tries do not count. When its own time runs out, the sender hears once that there was no room. (2) When the first check runs out of time, the question ends there. A call that got no answer does not count toward the limit. The limits themselves stay. (3) Every waiting message is read in before the text is built, the newest portion second. It stops after 50 portions or one second; then the text says how many messages are missing, and the next build goes on.
3. **Left out:** (1) No new setting, list or timer. Who may be started, how many places stay free and how many starts an hour are allowed do not change. A paused, stopped or finished conversation is not started. (2) What counts as a lockout, the two judged refusals that are needed before an account is paused, the time limits, the size of the daily limits, and the second engine in every other case. (3) The lane that reads old conversations in, which messages count as lasting, and the size and order of the text. The text of the other machine is not copied.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A letter that finds no room to start its conversation waits for it instead of being given up | group-waiting-letters-slow-checks-and-takeovers.md | upgrades/side-effects/waiting-letters-slow-checks-and-takeovers.eli16.md |
| Checks that get no answer no longer count toward the limit of the day | group-waiting-letters-slow-checks-and-takeovers.md | upgrades/side-effects/waiting-letters-slow-checks-and-takeovers.eli16.md |
| The first text after a takeover holds the newest messages too, or says how many are missing | group-waiting-letters-slow-checks-and-takeovers.md | upgrades/side-effects/waiting-letters-slow-checks-and-takeovers.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was counted or seen on running machines, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A letter that waits stays in the inbox longer, at most for its own time: eight hours for an ordinary one. The reading runs on the thread of the server. With several thousand waiting messages it can take more than its one second, once.
2. **Under-block:** A conversation that was closed on purpose, is paused, was stopped by the owner or is finished gets no start, also when a place is free; its letters are given up after a few minutes and the sender is told, as before. If only the first engine is slow and the second would have answered, a lockout is recognised at a later read. When the limit is reached, a middle part is missing in that one text; the text says so.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A waiting letter is delivered by the same way as any other, so it is typed once; the limits for starting are the same. The daily count of the lockout check is read back from its log after a restart and follows the same rule. A failed write stops the reading, the mark does not move past it, and the next build tries again.
6. **External surfaces:** the answer to a session that writes says that its letter waits and need not be sent again; the line to the lead session after six starts in an hour no longer says that further letters are given up; the existing report of an outage says that the second engine was not asked; the text for an agent can hold one more line, the number of messages that are not read in yet.
7. **Multi-machine posture:** a waiting letter is marked on the machine that delivers it, and an older version gives it up as today; each machine counts its own lockout checks, because a lockout is about one device; each machine reads in the messages it holds.
8. **Rollback cost:** revert the commit, or one member's files. No migration. A letter and a row of the check log each have one optional field more, which an older version skips.

## Framework generality

The letters, the lockout check and the text for a session are all handled by the server: the same for claude-code, codex-cli and gemini-cli. The lockout check is about Codex accounts, whichever engine a session uses.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The waiting letter: without the change exactly the seven planned cases fail. With it, joined with the main branch of 26 December, 551 unit, 290 integration and 194 end-to-end cases pass; one end-to-end case did not run, because the main branch itself has it switched off.
- The lockout check: without the change exactly the six planned cases of 59 fail. With it, joined with the main branch of 26 December, 607 unit, 39 integration and 3 end-to-end cases pass, none skipped.
- The machine that takes over: without the change exactly the two planned cases fail. With it, joined with the main branch of 26 December, 815 unit, 193 integration and 180 end-to-end cases pass, none skipped.

## 6b. Operator-surface quality

No new text for a person, no page and no button.

## 6c. Delight the user

A letter to a closed conversation gets its answer later instead of never, and after a change of machine nobody has to repeat what was said last.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer. A waiting letter is tried every two minutes by the retry that exists and ends at its own time, at most 240 tries for an ordinary one; each try reads two counts and starts nothing unless there is room. The one new loop reads messages in before a text is built and ends when all are listed, when a page fails, after 50 pages or after one second.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the waiting letter, six points, each answered in the record, one run for the lockout check, 113 standards, five possible points, all answered; three led to clearer sentences, one run for the machine that takes over, five points, each answered; the sentence for users now names the case of a cut-short reading.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A letter to a closed conversation waits for a free session place

- **Harm:** A letter to a conversation that has no running session starts that conversation, but only while enough session places are free. If none is free, the letter is given up after five minutes. On 26 December 2026 this happened to seven letters in one day, and four had to be passed on by hand.
- **Smallest change:** Such a letter now waits. It looks for room every two minutes and starts the conversation as soon as there is some. While it waits, its tries do not count. When its own time runs out, the sender hears once that there was no room.
- **Left out on purpose:** No new setting, no new list and no new timer. Who may be started, how many places stay free and how many starts an hour are allowed do not change. A paused, stopped or finished conversation is not started, as before.

### Summary of the change

MessageWaker marks a letter with waitsForPlace when only room is missing: too few places, or six starts within the hour. While the mark stands, layer2RetryDecision never gives the letter up and tries every two minutes, and no try counts. Every try judges the mark anew. When there is room, the conversation is started and the usual five minutes begin.

### Decision-point inventory

One: is only room missing? Yes: wait. No: give up after a few minutes as before.

### 1. Over-block

Nothing is refused that was allowed before. A letter that waits stays in the inbox longer, at most for its own time: eight hours for an ordinary one, two hours for a request, half an hour for a question or a notice, a quarter of an hour for an answer.

### 2. Under-block

A conversation that was closed on purpose, is paused, was stopped by the owner or is finished gets no start, also when no place is free, and its letters are given up after a few minutes as before; the sender is told. A letter marked as a report starts nothing either.

### 3. Level-of-abstraction fit

Simplest sound route: the one retry that already holds such letters.

### Framework generality

Letters are the same for every agent framework; the change does not look at which one runs.

### 4. Signal and authority

The number of free places and of starts in the last hour are counted facts, and the same rule reads them as before. The change decides only how long a letter is tried. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment and no model call. Two counts are read.

### 5. Interactions

If the mark cannot be stored, the letter is given up after a few minutes and the sender is told, as before. A letter that waited is delivered by the same way as any other, so it is typed once. The limits for starting (free places, six an hour, one per conversation an hour, stop, pause) are the same. The self-action record of this retry stays true: its bound of ten tries is for letters that do not wait; a waiting one ends at its own time: eight hours for a handoff, two hours for a request, one for an alert, thirty minutes for information or a query, fifteen for a response or sync. That is at most about 240 looks, and nothing is sent meanwhile.

### 6. External surfaces

The answer to the sender says that the letter waits and need not be sent again. The line to the lead session after six starts in an hour no longer says that further letters are given up.

### 6b. Operator-surface quality

No page or form is touched.

### 7. Multi-machine posture

The mark is on the letter, on the computer that delivers it. An older computer does not know the mark and gives the letter up as today.

### 8. Rollback cost

Revert the commit. No migration or state repair. LIVE: on with the installation.

### Conclusion

A letter over the limit waits, and its sender hears how it ended. The tests run the real store, router and retry with a made-up clock: a letter waits two hours, also over a server restart, and is typed once after a place is free; two letters to one conversation arrive with one start; the seventh in an hour starts when the hour is over; at the end of its time the sender hears once why; when there is room but the session does not come up, the usual few minutes hold.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. A waiting letter is tried every two minutes and ends at its own time, at most 240 tries for an ordinary one; each try reads and starts nothing unless there is room, and starts stay at six an hour.

### Evidence pointers

tests/integration/message-starts-closed-conversation.test.ts. The tests run the real store, router and retry with a made-up clock: a letter waits two hours, also over a server restart, and is typed once after a place is free; two letters to one conversation arrive with one start; the seventh in an hour starts when the hour is over; at the end of its time the sender hears once why; when there is room but the session does not come up, the usual few minutes hold.

### Seen before

- **Searched:** the earlier changes that start a conversation for a letter, the retry of letters, and the changes in work on the same files.
- **Found:** three earlier changes start the conversation, tell the sender of an owner's stop and keep reports from starting one. None of them waits for room. Another change in work keeps a typed letter when its session restarts; this one is built on it.
- **Changed:** the existing retry, by one mark. No second queue was built; every letter already has a time limit, and that ends the wait.

### Constitution check

One completed run, six points, each answered here; the code stays.

- **Judgment within floors (three points: the free places and six starts an hour, the letters' own times, reports start nothing):** all three rules exist already and are not touched. This change only takes away the loss they caused: a letter over the limit waits instead of being given up.
- **No unbounded loops (a try every two minutes without a longer pause):** the wait ends at the letter's own time, at most 240 looks for an ordinary letter. A look reads two counts and starts nothing. A growing pause would make the letter late after a place is free, which is the harm this change removes.
- **Coherence across machines (an older computer gives the letter up):** true until that computer is updated, and it is today's behavior. The computer that delivers a letter also starts the conversation, so two computers never judge one letter.
- **Verify the state (letters can still be lost at the end of their time):** right. The texts say that the letter waits up to its own time and that the sender then hears it, not that no letter is ever lost.

### Second-pass review

**Reviewer:** No Security Stalls

PASS by No Security Stalls (0fcd70ba, 26 December), carried on the same day (9f80d43b) to red a7da2402 and fix 78bba0e8 with every changed line the same: the marking before the project was read and a stale mark were found and repaired; the first head d477cafc was refused.

After a red test row two lines changed and were read again by the same reader: PASS (7cc3c6c3) on red e3eb114d and fix bec82106. A report no longer reaches the line that clears the mark, and a letter that was given up is expected to have left the store.

Tier 1. Runtime file: src/messaging/DeliveryRetryManager.ts, wakeForMessage.ts, MessageRouter.ts, types.ts. Test file: tests/integration/message-starts-closed-conversation.test.ts.

- **Harm removed.** A letter to a conversation that has no running session starts that conversation, but only while enough session places are free. If none is free, the letter is given up after five minutes. On 26 December 2026 this happened to seven letters in one day, and four had to be passed on by hand.
- **Smallest change.** Such a letter now waits. It looks for room every two minutes and starts the conversation as soon as there is some. While it waits, its tries do not count. When its own time runs out, the sender hears once that there was no room.
- **Left out on purpose.** No new setting, no new list and no new timer. Who may be started, how many places stay free and how many starts an hour are allowed do not change. A paused, stopped or finished conversation is not started, as before.
- **Over-block.** Nothing is refused that was allowed before. A letter that waits stays in the inbox longer, at most for its own time: eight hours for an ordinary one, two hours for a request, half an hour for a question or a notice, a quarter of an hour for an answer.
- **Under-block.** A conversation that was closed on purpose, is paused, was stopped by the owner or is finished gets no start, also when no place is free, and its letters are given up after a few minutes as before; the sender is told. A letter marked as a report starts nothing either.
- **Failure.** If the mark cannot be stored, the letter is given up after a few minutes and the sender is told, as before.
- **Does the server wait?** No. A waiting letter is looked at every two minutes in the pass that runs already.
- **Layer and authority.** The number of free places and of starts in the last hour are counted facts, and the same rule reads them as before. The change decides only how long a letter is tried. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The mark is on the letter, on the computer that delivers it. An older computer does not know the mark and gives the letter up as today.
- **External surfaces.** The answer to the sender says that the letter waits and need not be sent again. The line to the lead session after six starts in an hour no longer says that further letters are given up.
- **Rollback.** Revert the commit. A letter that still waits is then given up after a few minutes and the sender is told.

### Seen before

- **Searched:** the earlier changes that start a conversation for a letter, the retry of letters, and the changes in work on the same files.
- **Found:** three earlier changes start the conversation, tell the sender of an owner's stop and keep reports from starting one. None of them waits for room. Another change in work keeps a typed letter when its session restarts; this one is built on it.
- **Changed:** the existing retry, by one mark. No second queue was built; every letter already has a time limit, and that ends the wait.

### Constitution check

One completed run, six points, each answered here; the code stays.

- **Judgment within floors (three points: the free places and six starts an hour, the letters' own times, reports start nothing):** all three rules exist already and are not touched. This change only takes away the loss they caused: a letter over the limit waits instead of being given up.
- **No unbounded loops (a try every two minutes without a longer pause):** the wait ends at the letter's own time, at most 240 looks for an ordinary letter. A look reads two counts and starts nothing. A growing pause would make the letter late after a place is free, which is the harm this change removes.
- **Coherence across machines (an older computer gives the letter up):** true until that computer is updated, and it is today's behavior. The computer that delivers a letter also starts the conversation, so two computers never judge one letter.
- **Verify the state (letters can still be lost at the end of their time):** right. The texts say that the letter waits up to its own time and that the sender then hears it, not that no letter is ever lost.

### Framework generality

Letters are the same for every agent framework; the change does not look at which one runs.

## Member: A slow line no longer uses up the daily checks for a locked-out Codex account

- **Harm:** seen on 22 December 2026: fourteen refused reads of a Codex account were not judged, because calls that never got an answer had used up the limit of the day. A real lockout on such a day would not be noticed. Between 6 and 22 December 2026 the second engine was asked 96 times after the first had run out of time, and all 96 ran out of time as well, after 15 seconds each.
- **Smallest change:** one source file. When the first check runs out of time, the question ends there. A call that got no answer does not count toward the limit. The limits themselves stay.
- **Left out on purpose:** what counts as a lockout, the two judged refusals that are needed before an account is paused, the time limits, the size of the daily limits, and the second engine in every other case.

### Summary of the change

One judge asks less and counts only answers. Tier 1, the lightest of the review levels: one source file, no new action, the decision about an account is unchanged, undone by going back.

### Decision-point inventory

One: did the first check run out of time? Then stop. Every other failure still asks the second engine.

### 1. Over-block

Nothing is blocked. An undecided answer changes nothing about an account.

### 2. Under-block

If only Jev is slow and the second engine would have answered, the lockout is recognised at a later read. In the record this never happened: all 96 such calls ran out of time as well.

### 3. Level-of-abstraction fit

Simplest sound route: the judge knows why a call ended; its caller only sees the verdict and stays as it is.

### Framework generality

The check is about Codex accounts. It runs in the server and is the same whichever of claude-code, codex-cli, gemini-cli and the other frameworks the session uses.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The second engine is shared with other checks and is not changed. The count is read back from the log after a restart and follows the same rule.

### 6. External surfaces

None of its own. The existing report of an outage names Jev as out of time and says that the second engine was not asked.

### 7. Multi-machine posture

A device limit is about one device, so each machine has to judge its own refusals: the same account can be locked out on one machine and fine on another. Each keeps its own count, as before. Nothing is sent to another machine.

### 8. Rollback cost

Go back to the earlier version. Rows with the new field are read by it as before, by their number of calls and their time.

### Conclusion

A slow connection costs one short wait for each refused read and none of the checks of the day. Whether it holds is seen in the log on the next slow day: after rows with no-answer-in-time, a later refused read of the same day is judged and gets an answer. Counted in the call record between 6 and 22 December 2026: 96 calls to the second engine, all ended at their limit of 15 seconds, each after the first check had ended at 1.5 seconds. Fourteen refused reads were turned away on 22 December.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added. There is one judgement for each refused read, as before; the reads are at least ten minutes apart, a confirmation excepted, and the waiting line keeps its limit.

### Evidence pointers

tests/unit/CodexDeviceLimitJudge.test.ts. Counted in the call record between 6 and 22 December 2026: 96 calls to the second engine, all ended at their limit of 15 seconds, each after the first check had ended at 1.5 seconds. Fourteen refused reads were turned away on 22 December.

### Seen before

- **Searched:** the judge, everything that calls it, the second engine it shares with other checks, its log, its design and open pull requests.
- **Found:** every call counted toward the limit of the day, also one that nobody answered. When the first check ran out of time, a second engine was asked over the same slow line.
- **Found in the count:** the count after a restart is read from the log. It has to agree with the count in memory, so both follow the same rule now.
- **Reused:** the log, the limits and the report of an outage. No new timer, no new store, no new message.
- **Honest limits:** a real lockout during a slow stretch is recognised only when a later read gets an answer; that can take several reads. A call that ran out of time may still have been worked on at the other end; the limit counts answers, not work done elsewhere. What bounds the attempts is the reading itself: a question needs a finished read of the account that was refused. The planned reads are fifteen minutes apart, and a read somebody asks for comes at most every ten minutes, except one that confirms a suspicion.
- **Found by the reader and repaired:** a reply that could not be read was taken for a missing one, and a call from before midnight could have given its place back to the next day.

### Constitution check

One completed run, 113 standards, five possible points, all answered.

- **Could the second engine answer while only the first is slow?** It could. In the record it never did: all 96 such calls ran out of time as well. If it happens, nothing is lost but time, because the next refused read asks again. Every other failure of the first engine still asks the second
- **Are the size of the daily limits and the two refusals well chosen?** Both are older than this change and stay as they are. The change only makes sure that the limit is used up by answers and not by silence
- **Can unanswered calls go on without end?** No. A question needs a finished read of the account that was refused. Planned reads are fifteen minutes apart, a read somebody asks for comes at most every ten minutes, and an undecided answer does not start another read. The record now says so
- **Why does each machine count for itself?** A device limit is about one device. The same account can be locked out on one machine and fine on another, so the refusals of one machine say nothing about the other. The record now says so
- **Does a log without "cap-exhausted" prove that it works?** No. The check was right and the sentence is corrected: what counts is a later read of the same day that is judged and gets an answer

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the whole code on 26 December 2026.

**Verdict:** PASS on the code, after two rounds of repairs

**Found in reading and repaired:** a reply that could not be read was taken for a missing one, so it did not count toward the limit; now it counts and the second engine is asked as usual. A call from before midnight could give its place back to the next day; now every call keeps the day it was made on, in memory and in the log. The first repair would have broken two older test files that hand over a simpler reply; the reading of the reply was put back to its earlier form.

**Looked at and accepted:** a real lockout during a slow stretch may be recognised only after several slow reads. A time-out does not prove that no work was done at the other end, so the text speaks of the limit only and not of cost.

Tier 1. Runtime file: src/core/CodexDeviceLimitJudge.ts. Test file: tests/unit/CodexDeviceLimitJudge.test.ts.

- **Harm removed.** Seen on 22 December 2026: fourteen refused reads of a Codex account were not judged, because calls that never got an answer had used up the limit of the day. A real lockout on such a day would not be noticed. Between 6 and 22 December 2026 the second engine was asked 96 times after the first had run out of time, and all 96 ran out of time as well, after 15 seconds each.
- **Smallest change.** One source file. When the first check runs out of time, the question ends there. A call that got no answer does not count toward the limit. The limits themselves stay.
- **Left out on purpose.** What counts as a lockout, the two judged refusals that are needed before an account is paused, the time limits, the size of the daily limits, and the second engine in every other case.
- **Over-block and under-block.** Over-block: nothing is blocked. Under-block: a lockout during a slow stretch is recognised when a later read gets an answer, not by the second engine during the stretch.
- **Failure.** No answer in time gives "undecided", which takes no action, and one report for the whole stretch, as before.
- **Does the server wait?** Shorter than before. The question ends after the limit of the first check, 1.5 seconds, instead of up to 15 seconds more.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A device limit is about one device, so each machine has to judge its own refusals: the same account can be locked out on one machine and fine on another. Each keeps its own count, as before. Nothing is sent to another machine.
- **External surfaces.** None of its own. The existing report of an outage names Jev as out of time and says that the second engine was not asked.
- **Rollback.** Go back to the earlier version. Rows with the new field are read by it as before, by their number of calls and their time.
- LIVE: on with the installation.

### Seen before

- **Searched:** the judge, everything that calls it, the second engine it shares with other checks, its log, its design and open pull requests.
- **Found:** every call counted toward the limit of the day, also one that nobody answered. When the first check ran out of time, a second engine was asked over the same slow line.
- **Found in the count:** the count after a restart is read from the log. It has to agree with the count in memory, so both follow the same rule now.
- **Reused:** the log, the limits and the report of an outage. No new timer, no new store, no new message.
- **Honest limits:** a real lockout during a slow stretch is recognised only when a later read gets an answer; that can take several reads. A call that ran out of time may still have been worked on at the other end; the limit counts answers, not work done elsewhere. What bounds the attempts is the reading itself: a question needs a finished read of the account that was refused. The planned reads are fifteen minutes apart, and a read somebody asks for comes at most every ten minutes, except one that confirms a suspicion.
- **Found by the reader and repaired:** a reply that could not be read was taken for a missing one, and a call from before midnight could have given its place back to the next day.

### Constitution check

One completed run, 113 standards, five possible points, all answered.

- **Could the second engine answer while only the first is slow?** It could. In the record it never did: all 96 such calls ran out of time as well. If it happens, nothing is lost but time, because the next refused read asks again. Every other failure of the first engine still asks the second
- **Are the size of the daily limits and the two refusals well chosen?** Both are older than this change and stay as they are. The change only makes sure that the limit is used up by answers and not by silence
- **Can unanswered calls go on without end?** No. A question needs a finished read of the account that was refused. Planned reads are fifteen minutes apart, a read somebody asks for comes at most every ten minutes, and an undecided answer does not start another read. The record now says so
- **Why does each machine count for itself?** A device limit is about one device. The same account can be locked out on one machine and fine on another, so the refusals of one machine say nothing about the other. The record now says so
- **Does a log without "cap-exhausted" prove that it works?** No. The check was right and the sentence is corrected: what counts is a later read of the same day that is judged and gets an answer

### Framework generality

The check is about Codex accounts. It runs in the server and is the same whichever of claude-code, codex-cli, gemini-cli and the other frameworks the session uses.

## Member: A machine that takes over a conversation reads all its messages in first

### Summary of the change

Tier 1. `userCorpus.ts`: `readIn` repeats `refresh` until the listing is complete, within 50 pages and one second, and lists the newest page second. `standingPacket.ts`: the packet states how many messages are missing when the limit was reached. `contextLayersBoot.ts` passes the number on. `TopicMemory.ts`: the row query can start at the newest row.

### Decision-point inventory

None. No question to a model and no rule about the content of a message is added.

### 1. Over-block

Nothing is blocked.

### 1b. Simplest robust route

A larger page would only move the limit. Copying the finished text from the other machine would show an old state, because it is built from what this machine holds. Reading on is the same step that was there, repeated.

### 2. Under-block

- The pages with lasting words are shown after a compaction, not at a fresh start. This change does not alter that.
- When the limit is reached, a middle part is missing in that one text. The text says so and the next build goes on.
- A message that is refused for its form is never listed, as before. It is counted as missing only while the listing is not complete.

### 3. Level-of-abstraction fit

The loop stands where the listing and its watermark live. The packet only gets a number.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md: nothing here gives or takes a permission.

### 4b. Judgment-point check

None.

### 5. Interactions

- The background lane that reads old conversations in is untouched and calls `refresh` as before.
- A failed write stops the page and the loop; the watermark does not move past it, and the next build tries again.
- The reading runs on the server's own thread. That is why it has a limit of time. The limit is looked at between two pages: the newest page before it, and the count of what is missing after it, come on top. With several thousand waiting messages that is more than a second, once. A cheaper count can follow if that is ever seen.
- The count of what is missing stops at 10,000.
- When it changes who counts as the operator, the listing starts again from the first message. The count then says none is missing, because the records exist; they carry the old label until they are read again, as before.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Not touched.

### 6c. Delight the user

After a change of machine he does not have to say again what he had already settled.

### 7. Multi-machine posture

Machine-local by design: each machine reads in the messages it holds. This is what makes the first session after a takeover complete.

### 8. Rollback cost

Revert the commit. Nothing stored has to be repaired; records already listed stay valid.

### Self-action

One loop, inside a build that was asked for. It ends when everything is listed, when a page fails, after 50 pages, or after one second.

### Seen before

- **Searched:** the history of the listing and of the standing packet, on 2026-12-26
- **Found:** the listing was limited to one page for each build when conversations grew one message at a time
- **Differs:** a machine that takes over has the whole history waiting at once

### Evidence pointers

- On a copy of a real conversation, with the program installed on the standby machine, the old reading needed several builds and the repeated one a single build of a fraction of a second.
- 79 test files that name the changed modules, with the files every source change needs, passed on a second machine, joined with main: 815 unit, 193 integration and 180 end-to-end cases, none skipped.
The old program with the two new cases fails exactly those two, by the names written down before the run: it has only the oldest message and does not say that any is missing.
The type-check of the whole program is green on the same source joined with main.
- Not proven yet: the first session after a real takeover.

### Constitutional review

Checked once; five points.

- "The text for the user promises knowledge from the first session, although a cut-short reading lacks a middle part." Right. The sentence now names that case.
- "50 pages and one second have no evidence." They are no judgment about content, only a brake for a start that would otherwise wait. In the trial on the standby machine the longest conversation needed five pages and a fraction of the second. If the brake is ever reached, the text says so and the next build goes on.
- "The newest page holds 200 messages; a correction 201 messages back could be missing." Only when the brake is reached, and then the text says that messages are missing and to search the history first. Before this change the newest messages were missing without a word.
- "The count stops at 10,000." Named under Interactions. Such a backlog in one conversation has not been seen.
- "If the reading itself fails, the number stays zero." Right, and as before this change: the text is then built from what is there. The failure of a single record is not such a case: the page stops, the count runs and the next build tries again.

### Class-Closure Declaration

unbounded-self-action: n/a. The one loop runs inside a build that was asked for and ends by itself: at the end of the list, at a failed page, after 50 pages or one second. No schedule and no call is added.

### Second-pass review

**Reviewer:** Ladder Operations

Read by Ladder Operations, who did not write it: code pass. The loop ends rightly, also when a write fails exactly at the end of a page; the mark never passes the failed message, and messages already taken from the newest end are not written twice. The line about missing messages stands among the operator's messages and says what to do.
Three notes of the reader stand under Interactions: the limit of time does not cover the last count, the count has a ceiling, and a change of the operator's binding.
