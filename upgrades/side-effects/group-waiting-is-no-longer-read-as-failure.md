# Side-Effects Review — Group: waiting is no longer read as a failure, nor a failure as good

**Version / slug:** `group-waiting-is-no-longer-read-as-failure`

**Change class:** correction — corrects: observed: reports of 19, 24 and 25 December 2026 (2d416dac, b2f20604, aab41aa8, 9b981f48, ea74570d) showed that a notice kept on purpose was tried again every hour, that a stop check without an answer was counted as good, and that waiting helper programs were ended as stuck — surface: the notices about missed jobs, the figures of the stop check and the watchdog for stuck commands

1. **Harm, one per member:** (1) A filter keeps some notices about missed jobs in the attention list on purpose. Two parts of the server took that for a failure and tried again every hour without end: 795 error lines in one log. (2) Before an agent stops, a small model checks whether that is right. When its answer came too late, the check had not happened, but the figures counted the call as good: 281 calls and no error on 24 December, while the log held repeated time-outs. (3) The watchdog took small helper programs that wait quietly, for example for a mailbox, for stuck commands and ended them. In one conversation three were lost within three and a half hours.
2. **Smallest change:** (1) Both parts know this one answer, note that the notice is kept and look again after a day. (2) The check tells the counting place that it stopped waiting, and the one line of that call counts as a time-out. (3) The watchdog skips helpers that Claude itself started and whose form is known.
3. **Left out:** (1) which notices reach the owner, the filter, and the hourly new try after a real failure; (2) the waiting time, the answer after a time-out and the call itself, which is not cancelled; (3) commands below a helper, which are still checked, and every other step of the watchdog.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A real failure is still tried again after an hour | group-waiting-is-no-longer-read-as-failure.md | upgrades/side-effects/waiting-is-no-longer-read-as-failure.eli16.md |
| The call itself is not cancelled and keeps its one line | group-waiting-is-no-longer-read-as-failure.md | upgrades/side-effects/waiting-is-no-longer-read-as-failure.eli16.md |
| Commands below a helper are still checked | group-waiting-is-no-longer-read-as-failure.md | upgrades/side-effects/waiting-is-no-longer-read-as-failure.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each repairs a place where the program read a state wrongly, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** a helper of an unknown form can still be ended as stuck. A call of the stop check that never ends still has no line in the figures.
3. **Level of abstraction:** each repair stands where the wrong reading was made: at the two callers of the filter, at the counting place, and in the search for stuck commands.
4. **Signal vs authority:** no member gains authority. The new signal of the stop check is for the figures only and never cancels work. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file.
6. **External surfaces:** fewer error lines in the log, truer figures, and helper programs that stay connected.
7. **Multi-machine posture:** machine-local by design, as in the members' records: each machine keeps its own notices, figures and running programs.
8. **Rollback cost:** revert the commit, or one member's files. No migration; an older state file is read as before.

## Framework generality

The helper rule applies to sessions of claude-code only, because it goes by what that program starts; codex-cli and gemini-cli sessions are read as before. The other two members do not branch on the program.

## Self-action

unbounded-self-action: no timer or job is added; one endless hourly retry becomes a daily look.

## Tests

- Notices kept on purpose: without the repair 21 of 23 cases of the two test files pass and exactly the two planned fail; with it all 1288 cases of the 108 named files that run pass, 3 are switched off in main itself.
- Figures of the stop check: without the repair 9 of 11 cases of the test file pass and exactly the two planned fail; with it all 677 cases of the 50 named files that run pass, 1 is switched off in main itself.
- Quiet helpers: without the repair 6 of 7 cases of the test file pass and exactly the planned one fails; with it all 989 cases of the 35 named files pass, none skipped.

## 6b. Operator-surface quality

Fewer error lines, truer figures, and helpers that stay connected. No new text or button.

## 6c. Delight the user

A mailbox or a PDF helper stays connected during a conversation.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One hourly retry without end becomes one look a day. No new loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place that read the state wrongly.

## Constitution check

Checked once for each change on 25 December 2026, 112 standards each, all three runs completed; every point is answered in the member's record: four for the notices, one for the figures and two for the helpers.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A notice kept on purpose is not a failure

- **Harm:** when a job was missed, the server writes a notice into the attention list. A filter decides whether it is also sent to the owner as a message. For these notices the filter says no, on purpose. Two parts of the server took that "no" for a failure. They tried again every hour, without end, and filled the log with errors.
- **Smallest change:** both parts now know this one answer. They note that the notice is kept and look again after a day.
- **Left out on purpose:** which notices are sent to the owner, the filter itself, and the hourly new try after a real failure.

### Summary of the change

Two callers treat the exact answer of the hub filter as recorded. Tier 1, two files, one optional field in a small state file.

### Decision-point inventory

None added. The filter decides as before; its answer is now understood.

### 1. Over-block

None.

### 2. Under-block

None known.

### 3. Level-of-abstraction fit

Simplest sound route: the callers decide when to try again, so they must know what the answer means; the sender keeps its clear answer.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the notices are about scheduled jobs in general.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An old state file without the new field is read as before. Two other changes of the day touch the same scheduler file in other places.

### 6. External surfaces

Fewer error lines in the log; the list of notices looks the same.

### 7. Multi-machine posture

The machine that runs the jobs keeps its own note of when it last tried. Nothing is exchanged.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A kept notice is no longer an error. One agent, 795 such lines in one log; one job alone 110 times. With the repair it is one try per job and day.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It ends a loop: the hourly new try without end becomes one look per day while the matter is open.

### Evidence pointers

tests/unit/promotion-catch-up.test.ts and tests/unit/lease-job-coverage.test.ts. One agent, 795 such lines in one log; one job alone 110 times. With the repair it is one try per job and day.

### Seen before

- **Searched:** every caller of the function that sends such a notice, and what each does with a refusal.
- **Found:** exactly two callers. One of them already knows the state "kept, not sent" for another case and uses it now for this one too.
- **Differs:** in one stricter mode of the filter the second part still notes "sent" for a kept notice. Nobody has seen harm from it; it is named here and not changed.

### Constitution check

One completed run, 112 standards, four possible points. They are answered here; the code stays.

- **Does the daily look need an end?** It ends when the missed job is settled: then the open entry is gone and nobody looks any more. It costs one check of a saved row per day. The same daily look exists already for notices that were sent.
- **Why one day?** The value is not new. It is the one that already holds for a notice that was sent or kept in the other case. This change only puts the third case beside the two.
- **Is the repair proven?** The reviewer of the code ran no tests, but the tests ran separately. They fail without the repair and pass with it; both results stand in this record.
- **Why is the time of the last try kept on one machine?** It belongs to the machine that runs the jobs and writes the notice. If another one takes over, it checks the open cases anew. This is older than the change and is not touched.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. It chose this of two ways the builder offered; Ladder Operations agreed to this reading beforehand.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The whole text of the answer is compared. A connection error that contains the words is still a failure.
2. Nothing is noted as sent; the record says "recorded".
3. An old state file is read as before, and a changed gap is told at once.
4. The notice itself is saved before the filter answers, so nothing is lost.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts and src/core/JobCoverageMonitor.ts. Test file: tests/unit/promotion-catch-up.test.ts and tests/unit/lease-job-coverage.test.ts.

- **Harm removed.** When a job was missed, the server writes a notice into the attention list. A filter decides whether it is also sent to the owner as a message. For these notices the filter says no, on purpose. Two parts of the server took that "no" for a failure. They tried again every hour, without end, and filled the log with errors.
- **Smallest change.** Both parts now know this one answer. They note that the notice is kept and look again after a day.
- **Left out on purpose.** Which notices are sent to the owner, the filter itself, and the hourly new try after a real failure.
- **Over-block and under-block.** A kept notice is looked at again after a day, no longer after an hour. It stands in the list all the time.
- **Failure.** If the text of the answer is changed one day, the old behaviour comes back: a new try every hour. The tests hold the text.
- **Does the server wait?** No. There are fewer tries than before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that runs the jobs keeps its own note of when it last tried. Nothing is exchanged.
- **External surfaces.** Fewer error lines in the log; the list of notices looks the same.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every caller of the function that sends such a notice, and what each does with a refusal.
- **Found:** exactly two callers. One of them already knows the state "kept, not sent" for another case and uses it now for this one too.
- **Differs:** in one stricter mode of the filter the second part still notes "sent" for a kept notice. Nobody has seen harm from it; it is named here and not changed.

### Constitution check

One completed run, 112 standards, four possible points. They are answered here; the code stays.

- **Does the daily look need an end?** It ends when the missed job is settled: then the open entry is gone and nobody looks any more. It costs one check of a saved row per day. The same daily look exists already for notices that were sent.
- **Why one day?** The value is not new. It is the one that already holds for a notice that was sent or kept in the other case. This change only puts the third case beside the two.
- **Is the repair proven?** The reviewer of the code ran no tests, but the tests ran separately. They fail without the repair and pass with it; both results stand in this record.
- **Why is the time of the last try kept on one machine?** It belongs to the machine that runs the jobs and writes the notice. If another one takes over, it checks the open cases anew. This is older than the change and is not touched.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the notices are about scheduled jobs in general.

## Member: The figures show when the stop check ran out of time

- **Harm:** when an agent wants to stop, a small model checks whether that is right. The check waits a few seconds and then lets the agent stop without an answer. The figures did not show that: the model finished later and its call was counted as a good one. On 24 December 2026 the figures of one agent showed 281 calls and no error, while its log held repeated time-outs. Whoever read the figures saw a healthy check that in truth had not checked.
- **Smallest change:** the check tells the counting place, with a signal of its own, that it has stopped waiting. The one line of that call is then counted as an error by time-out.
- **Left out on purpose:** the waiting time, the answer after a time-out, the brake after repeated failures, and the call itself, which is not cancelled. Other checks with their own waiting time are not part of this. A call that never ends still has no line.

### Summary of the change

A stop check that stopped waiting marks the one line of its call as a time-out. Tier 1, three runtime files, one optional field.

### Decision-point inventory

None added. The label of an existing line is corrected.

### 1. Over-block

None.

### 2. Under-block

Other checks with a waiting time of their own can still hide a late answer. A call that never ends has no line.

### 3. Level-of-abstraction fit

Simplest sound route: only the caller knows that it stopped waiting, and only the counting place writes the line. One optional field joins the two.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli as the program behind the check: the counting place stands in front of all of them.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A call that is not made because a brake is on stays counted as such. The brakes see the real result of the model and not the label. The record that measures the quality of decisions is not changed.

### 6. External surfaces

The figures show errors by time-out for the stop check that were hidden before. The rate of errors will rise at first; the check did not get worse.

### 7. Multi-machine posture

Each machine counts its own calls, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Late checks are visible. The share of late ones is read after the release. One report of 24 December 2026: 281 calls, no error in the figures, repeated time-outs in the log. How many of the 281 were late is not known.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/UnjustifiedStopGate-call-budget.test.ts. One report of 24 December 2026: 281 calls, no error in the figures, repeated time-outs in the log. How many of the 281 were late is not known.

### Seen before

- **Searched:** the history of the stop check and of the counting place, the fields that a caller can hand over, and open changes that touch the files.
- **Found:** a cancelled call is already counted as a time-out, and the waiting time can be widened by the caller. No field said that the caller had only stopped waiting.
- **Differs:** the existing cancel signal is not used, because it would end the call and lose its real cost.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **May a call that never ends stay without a line?** That was so before, for every caller, and this change does not add such a call. The line is written once, at the end, with the real cost. A line at the start would be a second one for each call and would change every figure. No call without an end has been reported.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. The builder proposed the solution. Ladder Operations agreed to this reading beforehand.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The timer signal fires only when the check stops waiting; an answer in time never sets it.
2. It does not reach the call as a cancel signal, so the real cost is still counted.
3. Every end of a call goes through the one place that writes the line, so no call gets two.
4. A call refused by a brake stays counted as refused.

Tier 1. Runtime file: src/core/UnjustifiedStopGate.ts, src/core/CircuitBreakingIntelligenceProvider.ts and src/core/types.ts. Test file: tests/unit/UnjustifiedStopGate-call-budget.test.ts.

- **Harm removed.** When an agent wants to stop, a small model checks whether that is right. The check waits a few seconds and then lets the agent stop without an answer. The figures did not show that: the model finished later and its call was counted as a good one. On 24 December 2026 the figures of one agent showed 281 calls and no error, while its log held repeated time-outs. Whoever read the figures saw a healthy check that in truth had not checked.
- **Smallest change.** The check tells the counting place, with a signal of its own, that it has stopped waiting. The one line of that call is then counted as an error by time-out.
- **Left out on purpose.** The waiting time, the answer after a time-out, the brake after repeated failures, and the call itself, which is not cancelled. Other checks with their own waiting time are not part of this. A call that never ends still has no line.
- **Over-block and under-block.** None. No stop is judged in another way.
- **Failure.** Without the signal everything is counted as before. An error while counting has never changed the call and does not now.
- **Does the server wait?** No. One flag is read when the line is written.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine counts its own calls, as before.
- **External surfaces.** The figures show errors by time-out for the stop check that were hidden before. The rate of errors will rise at first; the check did not get worse.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the stop check and of the counting place, the fields that a caller can hand over, and open changes that touch the files.
- **Found:** a cancelled call is already counted as a time-out, and the waiting time can be widened by the caller. No field said that the caller had only stopped waiting.
- **Differs:** the existing cancel signal is not used, because it would end the call and lose its real cost.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **May a call that never ends stay without a line?** That was so before, for every caller, and this change does not add such a call. The line is written once, at the end, with the real cost. A line at the start would be a second one for each call and would change every figure. No call without an end has been reported.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli as the program behind the check: the counting place stands in front of all of them.

## Member: Quiet helper programs are not ended as stuck

- **Harm:** Claude starts small helper programs beside a conversation, for example one for the mailbox and one for PDF files. They wait quietly until they are needed. The watchdog looks for stuck commands. It took this waiting for being stuck and ended them. In one conversation three of them were lost within three and a half hours, and each connection stayed away until the conversation ended.
- **Smallest change:** during the search for stuck commands the watchdog skips these helpers, known by their form and by who started them.
- **Left out on purpose:** commands below a helper, which are still checked, every other step of the watchdog, and the list of programs it already leaves alone.

### Summary of the change

Candidate selection skips a direct child of Claude with a known helper shape, and a named server entry at most two steps below a known launcher. Tier 1, one file.

### Decision-point inventory

None added. The model that judges a stuck command is asked less often, never more.

### 1. Over-block

None.

### 2. Under-block

A stuck helper of a known shape is left running until the conversation ends.

### 3. Level-of-abstraction fit

Simplest sound route: the choice of candidates is the place where the watchdog already leaves programs alone.

### Framework generality

Only claude-code. The helpers are started by Claude Code itself; for codex-cli and gemini-cli nothing changes.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Another change of the day (part of a group already waiting) adds one name to the list in the same file; both were put together without a conflict.

### 6. External surfaces

None on a page. Fewer helpers are ended.

### 7. Multi-machine posture

Each machine watches its own conversations. Nothing is exchanged.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A helper that waits is not a stuck command. Three helpers lost in one conversation on 19 December between 03:32 and 07:02 (UTC), and one language helper on 25 December at 05:54 (UTC).

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop. The search runs as before and skips a few entries.

### Evidence pointers

tests/unit/session-watchdog-poll-loop-wiring.test.ts. Three helpers lost in one conversation on 19 December between 03:32 and 07:02 (UTC), and one language helper on 25 December at 05:54 (UTC).

### Seen before

- **Searched:** the list of programs the watchdog already leaves alone, and the changes of the day that touch the same file.
- **Found:** the list knows helpers by one way of writing the name. The three reported ones are written in other ways.
- **Differs:** another change of the day adds one of the three names to that list. This one also covers the other two and stands behind it.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Why at most two steps below?** That is how the package tool starts such a helper: itself, a shell, then the program. The limit protects nobody by a guess. A helper that lies deeper is treated as today, that is, a model still looks at it before anything is ended. Without a limit every command below a helper could be left hanging.
- **Why only claude-code, and no adapter?** The fault is about programs that Claude Code starts itself. The check asks the one shared name of that framework and changes nothing for the others. No such loss was seen with codex-cli or gemini-cli. An adapter for one yes or no question would be more code than the repair.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code but set its conditions. It sent the first version back once.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The first version also narrowed the old list. That would have ended a browser helper that is safe today. The old list is now unchanged.
2. A helper is only skipped if Claude started it itself, or if it is a named entry at most two steps below a known launcher.
3. A shell is never a helper by itself, and a name that only stands in an argument gives no protection.
4. The check applies to claude-code only.

Tier 1. Runtime file: src/monitoring/SessionWatchdog.ts. Test file: tests/unit/session-watchdog-poll-loop-wiring.test.ts.

- **Harm removed.** Claude starts small helper programs beside a conversation, for example one for the mailbox and one for PDF files. They wait quietly until they are needed. The watchdog looks for stuck commands. It took this waiting for being stuck and ended them. In one conversation three of them were lost within three and a half hours, and each connection stayed away until the conversation ended.
- **Smallest change.** During the search for stuck commands the watchdog skips these helpers, known by their form and by who started them.
- **Left out on purpose.** Commands below a helper, which are still checked, every other step of the watchdog, and the list of programs it already leaves alone.
- **Over-block and under-block.** A helper of this kind that really hangs is no longer ended by the watchdog. It ends with the conversation.
- **Failure.** If a helper has a form the check does not know, it is treated as today. If a path contains a space, the name may not be recognised, and it is treated as today too.
- **Does the server wait?** No. Nothing is asked and nothing waits.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine watches its own conversations. Nothing is exchanged.
- **External surfaces.** None on a page. Fewer helpers are ended.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the list of programs the watchdog already leaves alone, and the changes of the day that touch the same file.
- **Found:** the list knows helpers by one way of writing the name. The three reported ones are written in other ways.
- **Differs:** another change of the day adds one of the three names to that list. This one also covers the other two and stands behind it.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Why at most two steps below?** That is how the package tool starts such a helper: itself, a shell, then the program. The limit protects nobody by a guess. A helper that lies deeper is treated as today, that is, a model still looks at it before anything is ended. Without a limit every command below a helper could be left hanging.
- **Why only claude-code, and no adapter?** The fault is about programs that Claude Code starts itself. The check asks the one shared name of that framework and changes nothing for the others. No such loss was seen with codex-cli or gemini-cli. An adapter for one yes or no question would be more code than the repair.

### Framework generality

Only claude-code. The helpers are started by Claude Code itself; for codex-cli and gemini-cli nothing changes.
