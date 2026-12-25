# Side-Effects Review — Group: four false alarms and stuck places are gone

**Version / slug:** `group-four-false-alarms-and-stuck-places`

**Change class:** correction — corrects: observed: a report (c367ded0) of 22 December 2026 of 39 warnings in one day that a job had gone silent, 37 of them while that job was running; a report of 22 December 2026 of 12 jobs whose ended process still counted as running; a report of 21 December 2026 of a message that was held as if its link were invented, although a connected tool had just returned that link; on 25 December 2026 the guard against purchases refused harmless commands because a comment in two shipped scripts holds a word that also means paying — surface: the warning about a silent scheduled job and the places for scheduled jobs and the check of links before a message goes out and two helper scripts for stored secrets

1. **Harm, one per member:** (1) The owner is warned when a scheduled job has not finished for too long. The warning did not look whether the job was at work at that moment. On one day 39 such warnings were sent, 37 of them during a run that was in order. (2) Scheduled jobs share a few places. When the terminal of a job was dead without a reason, the server asked whether its process still exists. A process that has ended but was not collected by its parent still answers yes, so the place was never given back. (3) Before a message goes out, a check looks whether its links really came from a tool. Some tools return a table with commas. The check then read the link together with the next cells as one long link, did not find the real one, and held the message. (4) A guard stops commands that would spend money. It also reads the script a command starts. Two of our own helper scripts for stored secrets held the word checkout in a comment, meaning a copy of the source code. When such a helper was used next to browser automation, the guard refused the command and asked for the consent of the owner, although nothing was to be bought.
2. **Smallest change:** (1) If the job has started and is still within the time it says it needs, there is no warning yet. (2) When the process answers, its state is read once; a process the system calls a zombie counts as ended. (3) When a link in the result of a tool runs into a comma, the part before the first comma counts too. (4) One word in one comment is replaced in each of the two scripts.
3. **Left out:** (1) when the warning is due, its words, and the rule that a successful run ends the case. (2) terminals that report an exit status or a signal, unreadable ones and those with several panes. The leftover process itself is not removed. (3) every other rule of the check: links written by the agent itself, shortened links, and links from earlier refusals still do not count. (4) the guard and all its rules, the code of the two scripts, and the refusal of real purchases.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A job that hangs or never started is still reported | group-four-false-alarms-and-stuck-places.md | upgrades/side-effects/four-false-alarms-and-stuck-places.eli16.md |
| A process that cannot be read keeps its place | group-four-false-alarms-and-stuck-places.md | upgrades/side-effects/four-false-alarms-and-stuck-places.eli16.md |
| A link that no tool returned is still held | group-four-false-alarms-and-stuck-places.md | upgrades/side-effects/four-false-alarms-and-stuck-places.eli16.md |
| A real purchase is still refused | group-four-false-alarms-and-stuck-places.md | upgrades/side-effects/four-false-alarms-and-stuck-places.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** If the system gives no answer within two seconds, the job keeps its place and the next pass asks again. The start of a link with a comma counts as seen although the tool returned only the whole one; it leads to the same site.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. 
6. **External surfaces:** the message that a job has gone silent no longer comes during a run that is in order; scheduled jobs start again where ended ones had kept all places; fewer messages with a real link are held; a needless question about spending money stays away.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The check of a finished job looks at a dead terminal and its process, never at the program that ran in it, so claude-code, codex-cli and gemini-cli are treated alike. The link check uses the record of the session that claude-code hands over; without such a record it behaves as before.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The silent job: without the repair 16 of 17 cases of the test file pass and exactly the planned one fails; with it all 1227 cases of the 102 named files pass (956 unit, 105 integration, 166 end to end), 3 more are switched off in main itself.
- The leftover process: without the repair 5 of 6 cases of the test file pass and exactly the planned one fails; with it all 189 cases of the 12 named files pass (180 unit, 9 integration), none skipped.
- The link check: without the repair 18 of 19 cases of the test file pass and exactly the planned one fails; with it all 348 cases of the 13 named files pass (327 unit, 21 integration), none skipped.
- The two scripts: without the repair 28 of 30 cases of the test file pass and exactly the two planned fail; with it all 1145 cases of the 27 named files pass (1114 unit, 7 integration, 24 end to end), none skipped.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

Four messages or refusals that were wrong stay away, and scheduled jobs get their places back.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A place that is given back is used under the same rules as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all four runs completed; every point is answered in the member's record: one for the silent job, one for the leftover process, one for the link check, one for the two scripts.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A running job is not reported as silent

- **Harm:** the owner is warned when a scheduled job has not finished for too long. The warning did not look whether the job was at work at that moment. On one day 39 such warnings were sent, 37 of them during a run that was in order.
- **Smallest change:** if the job has started and is still within the time it says it needs, there is no warning yet.
- **Left out on purpose:** when the warning is due, its words, and the rule that a successful run ends the case. A job that never started, was skipped or runs over its time is still reported.

### Summary of the change

checkSilentJobs skips the alert inside its overdue branch while a pending run is within expectedDurationMinutes. Tier 1, four lines.

### Decision-point inventory

None added.

### 1. Over-block

A job with a very long stated time is reported that much later if it hangs.

### 2. Under-block

A job that states too short a time is still reported during a good run. A job that hangs in every run until its time is up, on a schedule hardly longer than that time, can be found running at each check, so this notice stays away; the notice of the failed run after its time limit covers that case.

### 3. Level-of-abstraction fit

Simplest sound route: the check itself is the only place that decides about this warning.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Other changes of the day touch the same file in other places; all of them join without a common line.

### 6. External surfaces

Fewer messages about jobs that are in order.

### 7. Multi-machine posture

Each machine warns only about jobs it runs itself, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The owner hears of a silent job, not of a working one. 39 warnings on 21 December 2026, 37 of them while the job was running.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop; the existing check does one comparison more.

### Evidence pointers

tests/unit/job-continuity-alert.test.ts. 39 warnings on 21 December 2026, 37 of them while the job was running.

### Seen before

- **Searched:** every place that raises this warning, the three ways a job is started, and open changes in the same file.
- **Found:** the start of a run and the expected time are already saved. Only the warning did not read them.
- **Differs:** no new record and no new timer.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the stated time an arbitrary limit?** It is not a new number: every job states it itself, and the server already uses it. The warning is only held back until then; if the job hangs, it comes as soon as that time is over. Guessing whether a run makes progress would need a model for a plain reminder.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. The builder found the cause and proposed the solution.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The new lines stand only inside the branch that would warn. They can hold a warning back, never cause one.
2. All three ways a job is started save the start and the state before the work begins, so the check reads a true start.
3. A job that hangs is still reported: when its stated time is over the condition no longer holds.
4. The two old cases of the test file for a job that never started and for a pinned job still warn.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts. Test file: tests/unit/job-continuity-alert.test.ts.

- **Harm removed.** The owner is warned when a scheduled job has not finished for too long. The warning did not look whether the job was at work at that moment. On one day 39 such warnings were sent, 37 of them during a run that was in order.
- **Smallest change.** If the job has started and is still within the time it says it needs, there is no warning yet.
- **Left out on purpose.** When the warning is due, its words, and the rule that a successful run ends the case. A job that never started, was skipped or runs over its time is still reported.
- **Over-block and under-block.** None known.
- **Failure.** If the start or the stated time cannot be read, the warning comes as before.
- **Does the server wait?** A job that hangs is reported when its stated time is over, not earlier.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine warns only about jobs it runs itself, as before.
- **External surfaces.** Fewer messages about jobs that are in order.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that raises this warning, the three ways a job is started, and open changes in the same file.
- **Found:** the start of a run and the expected time are already saved. Only the warning did not read them.
- **Differs:** no new record and no new timer.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the stated time an arbitrary limit?** It is not a new number: every job states it itself, and the server already uses it. The warning is only held back until then; if the job hangs, it comes as soon as that time is over. Guessing whether a run makes progress would need a model for a plain reminder.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: A zombie process frees its job place

Tier 1. Files: src/core/SessionManager.ts, tests/unit/dead-pane-process-gone.test.ts, upgrades/next/zombie-frees-job-slot.md (release note).

- **Harm removed.** 12 job sessions in six episodes, one report. A place taken this way is never given back by this check.
- **Smallest change.** Where the process answers signal 0, its state is read once; a zombie counts as ended.
- **Left out on purpose.** Terminals that report an exit status or a signal, unreadable ones and those with several panes are judged as before. The zombie itself is not removed; that is its parent's task.

### Review

- **Over-block and under-block.** A job is closed only when its terminal is already dead AND the system names its process a zombie. If ps gives no answer, the job keeps its place and the next pass asks again.
- **A number used again.** If the process number belongs to another, living program by now, its state is not zombie and the job keeps its place, as before.
- **Time.** One short ps call for one process, at most two seconds, only for a dead terminal without exit data. It does not run in ordinary operation.
- **Systems.** The state letter Z and this form of ps are the same on Linux and macOS.
- **Layer and authority.** See docs/signal-vs-authority.md. The same check decides as before, with a fact from the system, not a guess.
- **Interactions.** The job is closed by the same path as a job whose process is missing.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: processes belong to one machine.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every use of deadPaneProcessGone and of the exit data of a terminal.
- **Found:** a terminal with exit status or signal frees the place already, and so does a missing process.
- **Differs:** a process that has ended but was not collected counted as alive.

### Constitution check

One run on the full text, 112 standards, one finding.

- **Judgment Within Floors.** The two seconds for ps are no judgment about the job: if the answer comes later, nothing is decided, the job keeps its place and the next pass asks again. The limit only keeps a hanging ps from stopping the server.

### Framework generality

The check looks at a dead terminal and its process, never at the program that ran in it. It holds in the same way for jobs of claude-code, codex-cli and gemini-cli.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: A link from a comma table is recognised

- **Harm:** before a message goes out, a check looks whether its links really came from a tool. Some tools return a table with commas. The check then read the link together with the next cells as one long link, did not find the real one, and held the message.
- **Smallest change:** when a link in the result of a tool runs into a comma, the part before the first comma counts too.
- **Left out on purpose:** every other rule of the check: links written by the agent itself, shortened links, and links from earlier refusals still do not count.

### Summary of the change

In the URL scan of tool results the prefix before the first comma is added to the seen set. Candidates from the message are unchanged. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

Less than before: links from tables are no longer refused.

### 2. Under-block

The start of a link with a comma counts as seen although the tool returned only the whole one. It leads to the same site, and the agent did receive it.

### 3. Level-of-abstraction fit

Simplest sound route: the place that already collects links from results of tools.

### Framework generality

claude-code hands over the record of the session; without such a record the check behaves as before.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Existing agents get the script with the next update, because it is written anew every time; no migration is needed. The newer repair for our own page addresses changes another part of the same file and joins cleanly.

### 6. External surfaces

None on a page. Fewer messages are held.

### 7. Multi-machine posture

The check runs where the message is written; nothing is shared between machines.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Two lines close the gap; nothing new has to be looked after. One report of 21 December 2026 with links that a connected chat tool had returned in the same session. The table form with commas was tried again on the code of today and is still held.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No state is kept.

### Evidence pointers

tests/unit/convergence-check-url-tool-output-credit.test.ts. One report of 21 December 2026 with links that a connected chat tool had returned in the same session. The table form with commas was tried again on the code of today and is still held.

### Seen before

- **Searched:** the whole check, its older copy inside the updater, the hook that calls it, and what has landed on it since the report.
- **Found:** the check reads the results of tools since the middle of December, those of connected tools included. Only the separator of a table was missing.
- **Differs:** no new list of allowed addresses and no exception for one service.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the first comma a boundary without a reason, and can it credit another link?** The comma is how tables separate their cells; the report names such a table. The check only ever adds this short form, it takes none away: a real link with a comma still counts as a whole, as before. What becomes possible is the short form of such a link, which the agent did receive as part of the whole. It stays on the same site. A model that judges each link would have to run before every message, for a case that two lines settle.

### Second-pass review

**Reviewer:** Increasing Throughput. It named the cause and the change, so this is not an independent reading. The independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Only the links seen in results of tools gain a second form, up to the first comma. The links of the message itself are compared as before.
2. A shortened link without a comma stays refused; the new case asks for exactly that.
3. Text of the agent, reports written by helpers and earlier refusals still never count, because they are left out before this line.
4. The script was tried once by hand with a made-up record: the table link passes, the shortened one is held.

Tier 1. Runtime file: src/templates/scripts/convergence-check.sh. Test file: tests/unit/convergence-check-url-tool-output-credit.test.ts.

- **Harm removed.** Before a message goes out, a check looks whether its links really came from a tool. Some tools return a table with commas. The check then read the link together with the next cells as one long link, did not find the real one, and held the message.
- **Smallest change.** When a link in the result of a tool runs into a comma, the part before the first comma counts too.
- **Left out on purpose.** Every other rule of the check: links written by the agent itself, shortened links, and links from earlier refusals still do not count.
- **Over-block and under-block.** A real link that itself contains a comma is now also accepted in its short form up to the first comma.
- **Failure.** If the record cannot be read, nothing counts, as before.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The check runs where the message is written; nothing is shared between machines.
- **External surfaces.** None on a page. Fewer messages are held.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the whole check, its older copy inside the updater, the hook that calls it, and what has landed on it since the report.
- **Found:** the check reads the results of tools since the middle of December, those of connected tools included. Only the separator of a table was missing.
- **Differs:** no new list of allowed addresses and no exception for one service.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the first comma a boundary without a reason, and can it credit another link?** The comma is how tables separate their cells; the report names such a table. The check only ever adds this short form, it takes none away: a real link with a comma still counts as a whole, as before. What becomes possible is the short form of such a link, which the agent did receive as part of the whole. It stays on the same site. A model that judges each link would have to run before every message, for a case that two lines settle.

### Framework generality

claude-code hands over the record of the session; without such a record the check behaves as before.

## Member: Two helper scripts are not taken for a purchase

- **Harm:** a guard stops commands that would spend money. It also reads the script a command starts. Two of our own helper scripts for stored secrets held the word checkout in a comment, meaning a copy of the source code. When such a helper was used next to browser automation, the guard refused the command and asked for the consent of the owner, although nothing was to be bought.
- **Smallest change:** one word in one comment is replaced in each of the two scripts.
- **Left out on purpose:** the guard and all its rules, the code of the two scripts, and the refusal of real purchases and of checks that ask for a human.

### Summary of the change

The comment above the module lookup in secret-get.mjs and secret-set.mjs says tree instead of checkout. No code changes. Tier 1.

### Decision-point inventory

None added and none changed.

### 1. Over-block

Other scripts with such a word in a comment are still refused. The change only takes the word out of our own two helpers.

### 2. Under-block

None. The guard is unchanged.

### 3. Level-of-abstraction fit

Simplest sound route: the comment itself, not the guard.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

No other open change touches these files.

### 6. External surfaces

Nothing new is shown. A refusal without reason disappears.

### 7. Multi-machine posture

Every machine gets the two files anew with the update.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The false refusal goes away without any loosening of the guard. One report of 23 December. On 25 December the guard also refused a plain search in the source text that held the same comment.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, no memory and no write is added.

### Evidence pointers

tests/unit/signin-profile-guard.test.ts. One report of 23 December. On 25 December the guard also refused a plain search in the source text that held the same comment.

### Seen before

- **Searched:** both shipped helper scripts for every word the guard looks for, and what has landed on them since the report.
- **Found:** this one comment was the only match in both.
- **Differs:** the guard gets no exception for helpers, so nothing gets past it.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **The guard decides by single words and may stop a command. Is that not a weak signal with too much power?** The point is about the guard as it already is, not about this change, which adds no rule and no refusal. The guard protects spending, which stays the decision of the owner, and is meant to be strict there. This change takes away one known false refusal without making the guard weaker. A guard that decides by meaning would be a change of its own and is not claimed here.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the change. It set the scope, so the independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Only one word in one comment changes in each script. No line of code is different.
2. The guard is not touched and gets no exception. A script that really buys something is refused as before.
3. The new test uses the two real shipped files and the real guard, so it fails again if such a word comes back.
4. Existing agents receive both scripts anew with every update.
5. The checksum list for shipped scripts holds secret-set.mjs as a file without a blocking decision. Only a comment changed there, so the entry stays as it is and gets the new checksum.

Tier 1. Runtime file: src/templates/scripts/secret-get.mjs, src/templates/scripts/secret-set.mjs, scripts/blocking-decision-surfaces-baseline.json. Test file: tests/unit/signin-profile-guard.test.ts.

- **Harm removed.** A guard stops commands that would spend money. It also reads the script a command starts. Two of our own helper scripts for stored secrets held the word checkout in a comment, meaning a copy of the source code. When such a helper was used next to browser automation, the guard refused the command and asked for the consent of the owner, although nothing was to be bought.
- **Smallest change.** One word in one comment is replaced in each of the two scripts.
- **Left out on purpose.** The guard and all its rules, the code of the two scripts, and the refusal of real purchases and of checks that ask for a human.
- **Over-block and under-block.** None known.
- **Failure.** The guard refuses real purchases and checks for a human, as today.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine gets the two files anew with the update.
- **External surfaces.** Nothing new is shown. A refusal without reason disappears.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** both shipped helper scripts for every word the guard looks for, and what has landed on them since the report.
- **Found:** this one comment was the only match in both.
- **Differs:** the guard gets no exception for helpers, so nothing gets past it.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **The guard decides by single words and may stop a command. Is that not a weak signal with too much power?** The point is about the guard as it already is, not about this change, which adds no rule and no refusal. The guard protects spending, which stays the decision of the owner, and is meant to be strict there. This change takes away one known false refusal without making the guard weaker. A guard that decides by meaning would be a change of its own and is not claimed here.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.
