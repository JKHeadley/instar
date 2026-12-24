# Side-Effects Review — Group: two logs and the watchdog

**Version / slug:** `group-records-and-python-waits`

**Change class:** correction — corrects: observed: on 23 December 2026 the freeze log of one server gave no line to 99 freezes in the hour before 11:10 Pacific and to 12 in the hour before 13:45, and said nothing until each hour was over; and 89 numbers on the maturation ladder, across 87 features, had no value because the shared evidence log covered 28.3 of 30 days; and from 19 to 23 December at least 11 Python scripts that were waiting on purpose were interrupted as stuck commands — surface: the log lines about server freezes, the readings that decide whether a feature on trial may advance, and the watchdog that ends stuck commands in sessions

1. **Harm, one per member:** on 23 December 2026 the log of server freezes stopped at its limit of 60 an hour without saying so. 99 freezes in the hour before 11:10 Pacific and 12 in the hour before 13:45 have no line, and their seconds and causes are nowhere in the log. On the same day 89 numbers on the maturation ladder, across 87 features, had no value: the shared evidence log covered 28.3 days and they need 30. From 19 to 23 December the watchdog interrupted at least 11 Python scripts that were waiting on purpose.
2. **Smallest change:** one line when the limit is reached, and totals in the summary line that exists; one constant, 16 kept files instead of 8; one condition beside the existing rule for sleeping shell loops.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The log of server freezes says when it reaches its hourly limit, and its summary line gives the whole hour | group-records-and-python-waits.md | upgrades/side-effects/records-and-python-waits.eli16.md |
| The shared evidence log keeps 16 full files instead of 8 | group-records-and-python-waits.md | upgrades/side-effects/records-and-python-waits.eli16.md |
| The watchdog leaves a Python command that calls sleep alone for up to two hours | group-records-and-python-waits.md | upgrades/side-effects/records-and-python-waits.eli16.md |

The three members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only some of them exists.

## Decision points

- **Why together:** one full test run serves three changes. Each can be undone alone, because no file is shared.
- **Interactions between the members:** reading a longer evidence log takes more work on the server's main thread. If that ever holds the thread for a second, the freeze log names it like any other step or counts it in its totals. Neither reads the other's file. The watchdog reads and writes neither of the two logs.
- **A design text changes:** only for the evidence log. One sentence of the ladder's design names the number of kept files.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** nothing is blocked or refused.
2. **Under-block:** the evidence log is limited by size, not by time. If features write more than about 1.6 times as fast as now, 30 days are short again, and the ladder says so. A Python script that sleeps in one place and hangs in another is judged only after two hours.
3. **Level of abstraction:** each change is in the module that caused the harm.
4. **Signal vs authority:** the two logs are records. The watchdog gets one more reason to wait and no new power to stop anything.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** none.
7. **Multi-machine posture:** each log describes its own machine and each watchdog its own processes, by design; a machine keeps the older behaviour until it updates.
8. **Rollback cost:** revert the commit, or one member's files. The next rotation then deletes evidence files beyond the newest eight, and the interruptions come back.

## Self-action

unbounded-self-action: n/a. No new loop, timer or retry. The watchdog interrupts less.

## Seen before

- **Searched:** each member's cause in source, tests, designs and history (2026-12-23).
- **Found:** the summary line with the number of hidden freezes, and an earlier case (27 November) where a young evidence log was wrongly read as cut; the rule for shell loops (#4008) and the declared long run (#4552).
- **Differs:** see each member's section.

## Constitution check

One run on the combined text, 111 standards, 2 advisory findings, no code change:

- **Signal vs. Authority (the search for a sleep call):** the search can only make the watchdog wait. It cannot stop or end anything. The judge had decided all 11 proven cases, and called every one of these waiting scripts stuck. A script that sleeps in one place and hangs in another is judged after two hours; that is the stated price.
- **Judgment Within Floors (60 lines an hour, five steps, two hours):** the 60 lines are older than this change, which only says what they hide. The two hours are the bound that sleeping shell loops already have, reused unchanged; ten of the 11 proven waits were younger. The five steps limit the length of one log line and decide nothing.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: The freeze log says what it leaves out

### Three questions

1. **Harm removed, and how often:** on 23 December 2026 the log hid 50 freezes (110 seconds) between 10:32 and 10:54 Pacific and 36 in the hour before 07:19. Counts of freezes taken from the log were too low, and repairs were chosen by them. One reader took the silence for a healthy server.
2. **Smallest change:** one line when the limit is reached, and totals in the summary line that exists. No setting does this: the limit is fixed, and a higher one would only move the silence.
3. **Left out on purpose:** a higher limit, a new file, a new route, totals for hours below the limit (every freeze has its line there).

### What is known and what is inferred

- Known: the times and numbers above, from the server's log and its list of the last 50 freezes.
- Known limit: the summary is written when the hour ends. If the server restarts before that, the totals of that hour are lost, as the count was before.

### What changes

The log has at most one more line in an hour that reaches the limit, and its summary line is longer. Only the longest named step of each freeze is counted, with its own seconds. The rest of a freeze may be shorter named steps or code outside them.

### 1. Over-block

None. Nothing is blocked.

### 2. Under-block

None.

### 3. Level-of-abstraction fit

The class that applies the limit also says what the limit hid.

### 4. Signal vs authority compliance

A record only. Nothing acts on it.

### 4b. Judgment-point check

No judgment: sums and a sort.

### 5. Interactions

The single lines and the list on `/health` are unchanged. The start of the summary line is unchanged, so a search for it still works. The totals hold one entry per step name; names are route patterns and fixed task names, and they are cleared every hour.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

The cause of a slow server is found sooner.

### Self-action
unbounded-self-action: no new loop, timer or retry.

### Simplest robust route
simplestRobustRoute: this is it. A separate record of all freezes would be a second place for the same facts.

### 7. Multi-machine posture
machine-local BY DESIGN: it describes the server of its own machine.

### Team posture
No person's content is stored or shown: step names are route patterns without ids.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the freeze record, its limit, its tests and the text that tells agents about it
- **Found:** the summary line with the number of hidden freezes, written when the hour ends
- **Differs:** it named neither their seconds nor their causes, and nothing was said when the lines stopped.

### Second-pass review

**Reviewer:** Machine Stewardship (non-author). It read this exact commit and passed it on 2026-12-23.

## Member: The shared evidence log keeps 16 files

89 numbers on the maturation ladder, across 87 features, have no value since 2026-12-23: the shared log covers 28.1 days and they need 30.
The log keeps 16 full files instead of 8: one constant.
Left out: a new setting, compression, any change to what features write, to a threshold or window, or to the rule that a cut log gives no number where a missing row could change the answer. No existing setting changes the limit; it is compiled in.

### Summary of the change

Tier 1. `KEEP_SEGMENTS` in `src/monitoring/FeatureEvidenceLog.ts` goes from 8 to 16. One new test case makes the real writer rotate, one existing case, one spec sentence and the entry in `src/data/state-coherence-registry.json` follow the number.

### Decision-point inventory

None is added or changed. The reader still withholds a number when rows are missing from its window and could change the answer.

### 1. Over-block

Nothing new is refused. Numbers that are withheld today can be read again once the kept files reach back 30 days.

### 1b. Simplest robust route

- One constant: without it every later rotation shortens the history again. Keep.
- One test of the real writer: the existing case builds its files by hand and passes with any limit. Keep.

### 2. Under-block

The limit is a size, not a time. Eight files held 28 days, about 3.5 days each; the newest took just under 3. At 3 days each, 16 files hold about 48 days. If writing became more than about 1.6 times as fast as that, 30 days would be short again; the ladder then shows `evidence-cut`, as it did this time.

### 3. Level-of-abstraction fit

The number stands in the module that owns the log. The rotation helper is shared and keeps its defaults.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md this is retention of a record. It holds no authority.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

- The reader streams every segment and refuses a log over 512 MB. The new ceiling is about 170 MB.
- A pass reads up to about twice as many bytes, one file at a time as before. The reads are asynchronous, but the rows are parsed on the main thread of the server, with a yield between pieces, so that work grows up to twofold too. The longer time has not been measured.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Not touched.

### 6c. Delight the user

Not visible, apart from readings that have a value again.

### 7. Multi-machine posture

Machine-local by design: each machine keeps its own log of what ran there, and gets the new limit with its update. At most about 80 MB more disk on each.

### 8. Rollback cost

Revert the commit. The next rotation then deletes files beyond the newest eight. No other data is involved.

### Self-action

None is added.

### Seen before

- **Searched:** the history of `LadderEvidenceReader.ts` and of `KEEP_SEGMENTS`
- **Found:** ce9987c528 (2026-11-27), where a young log was wrongly read as cut
- **Differs:** that was a wrong reading of a complete log. This time rows were really dropped, and the reader is right

### Evidence pointers

- The ladder route on 2026-12-23 at 11:38 PT: 89 metrics with reason `evidence-cut`, each with coverage 28.1 days.
- The oldest kept row is from 2026-11-25 12:26 UTC.

### Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt or schedule is added.

### Constitutional review

One run, completed, 111 standards, one point. The one-word entry in the state registry and some wording were corrected after it.

- "The fixed KEEP_SEGMENTS=16 cap is not justified beyond a current three-day fill rate and a 30-day window." The number is a storage limit, not a judgment. Its margin is about 1.6 times today's pace, for at most 80 MB. If that is used up, the ladder shows `evidence-cut` instead of a wrong number, which is how this case was found. An adapting limit would be a second mechanism for a harm seen once.

### Test results

- `LadderEvidenceReader.test.ts` and `FeatureEvidenceLog.test.ts` on the base with this change: 24 of 24 passed. The registry entry was corrected after that run; neither file reads it.
- One rotation with 16 files present: the old writer kept 8 files, the new one 16.

### Second-pass review

**Reviewer:** Independent review agent (did not write the change)

**Verdict:** PASS, after a first HOLD for two false statements that are corrected.

"The state registry now says 16 segments, matching the code and the specification, and the record's summary names it. Section 5 now correctly says that reads are asynchronous, rows are parsed on the server's main thread, and the longer time has not been measured. I did not verify the live figures, the 24 of 24 test result, the before-and-after rotation run or the constitution check run."

Rulings on section 1b: keep the constant, keep the writer test. The change class "correction" is right.

## Member: A waiting Python script is left alone

The watchdog ends Python scripts that wait on purpose. Counted from 19 to 23 December 2026: of 39 Python commands it interrupted, at least 11 were such waits, among them the return report before a server order.
A shell loop with `sleep` is already left alone for up to two hours. A Python command whose text or script file calls sleep is now left alone for the same two hours. A shell loop loses that earlier, five minutes after its last sleep was seen; a Python script shows no such sign.
Left out: a new setting, any saved state, any change to the judge, and scripts that cannot be read. They are treated as before.

### Summary of the change

Tier 1. In SessionWatchdog.ts the place that skips a sleeping shell loop also skips a Python command that calls sleep, while the command is no older than two hours (`MAX_PROTECTED_WAIT_MS`, unchanged). A new function, `isSleepingPythonCommand`, looks at the command's text and, if it names a .py file, into that file. Relative names are read from the project folder.

### Decision-point inventory

One existing decision: may this old command be put before the judge? It gets one more reason for "not yet".

### 1. Over-block

Less than before: a waiting script is not interrupted.

### 1b. Simplest robust route

A command can already declare a long run with `INSTAR_LONG_RUN=<minutes>`. None of the 39 did, so a rule that has to be remembered did not help. Taking processor use as the sign does not work either: a script that sleeps uses almost none, like one that hangs.

### 2. Under-block

- A script that calls sleep in one place and hangs in another is judged only after two hours instead of a few minutes. That is the price of the change. A shell loop that stops sleeping is judged again after five minutes (`POLL_LOOP_SLEEP_RECENT_MS`); from a Python script no such sign can be seen from outside.
- A script given through standard input, one whose file is gone, or one named relative to another folder shows no sleep call and is judged as before.
- A Python script without a sleep call that hangs is ended as before, also when a waiting one runs beside it.

### 3. Level-of-abstraction fit

It stands beside the rule for shell loops and shares its two-hour bound and its log line, not its earlier five-minute end.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md: the change removes a harmful act in a clear case. It gives nothing new the power to stop anything. The text search is a fact about the script, and its only effect is to wait.

### 4b. Judgment-point check

The judge and its prompt are unchanged. It is asked less often.

### 5. Interactions

- The search goes on after a skipped script, so a stuck neighbour is still found.
- Children of a waiting script are judged on their own, as for shell loops.
- The file is read only for a Python command past the threshold, once per check of the session.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Not touched.

### 6c. Delight the user

A wait that the agent has set up arrives.

### 7. Multi-machine posture

Each machine looks at its own processes. No state.

### 8. Rollback cost

Revert the commit. The interruptions then come back. No data is involved.

### Self-action

Fewer interruptions. None is added.

### Seen before

- **Searched:** the history of SessionWatchdog.ts, its tests, and the record of interventions since 2026-12-19
- **Found:** the rule for shell loops (#4008, 2026-11-27) and the declared long run (#4552, 2026-12-10)
- **Differs:** both concern the same harm. The first sees only a `sleep` program below a shell, the second only a command that declares itself. A Python script does neither

### Evidence pointers

- The record of interventions, distinct first-level events from 2026-12-19 to 2026-12-23 08:00 PT: 116, of them 39 Python. A sleep call was found in 11: 6 in the command, 5 in the script file. Ten were younger than two hours, one was five hours old. The judge had called all 11 stuck. Four more have the name of a wait, but their files are gone.
- Examples: 2026-12-23 06:52 (return report before a server order), 07:58 (account moves). 07:13, the hand-out of test turns, is one of the four by name.

### Constitutional review

Checked on the final draft; three points, all on the same trade. After the check only the count was corrected (11 waits, not 12).

- "Signal vs. Authority: a brittle regex blocks the intelligent hang judgment." The judge decided all 11 proven cases, and in six of them the sleep call stood in the command it was shown; it said "stuck" each time. The search can only make the watchdog wait. It cannot stop or end anything.
- "Verify the State, Not Its Symbol: a sleep call does not prove that the script waits now." True, and it is the stated price: such a script is judged after two hours. A process that sleeps and one that hangs look the same from outside, so there is no cheap state to read.
- "Judgment Within Floors: the two-hour window has no demonstrated basis." It is the bound that shell loops already have, reused unchanged. Ten of the 11 proven waits were younger than two hours, one was five hours old and is not helped.

### Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt or schedule is added.

### Second-pass review

**Reviewer:** Echo Bugs

**Verdict:** PASS on 2026-12-23, with one sentence in the records to correct, which is done.

Read against the code; the reviewer ran no test.

1. Hung longer than two hours unjudged: no. The rule needs an elapsed time of at most `MAX_PROTECTED_WAIT_MS` for that process; after it the command goes on to the judge as before.
2. Hidden neighbour: no. The skip is a `continue` inside the selection loop, so siblings and the script's own children are still looked at. The test shows it for a sibling.
3. Text search: wide, but its only effect is the bounded wait. It also covers a shell whose text contains both "python" and "sleep(", and a sleep( in a comment. It takes the first word ending in .py, which can be an argument instead of the script. Too narrow for quoted names or names with spaces: judged as before. No harm that holds it.
4. Records: one statement was not true. They said the price is the same as for a shell loop. A shell loop loses its protection five minutes after its last sleep was seen; a Python script has no such sign and waits up to the full two hours. The two-hour bound is the same, the earlier end is not.

**Answer to point 4:** corrected in the summary, in sections 2 and 3, in the plain explanation and in the release note. The source is unchanged since the review; one comment in the test now says 11 instead of 12. The reviewer took the count as given and did not recount it.
