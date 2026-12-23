The watchdog ends Python scripts that wait on purpose. Counted from 19 to 23 December 2026: of 39 Python commands it interrupted, at least 11 were such waits, among them the return report before a server order.
A shell loop with `sleep` is already left alone for up to two hours. A Python command whose text or script file calls sleep is now left alone for the same two hours. A shell loop loses that earlier, five minutes after its last sleep was seen; a Python script shows no such sign.
Left out: a new setting, any saved state, any change to the judge, and scripts that cannot be read. They are treated as before.

# The watchdog leaves a waiting Python script alone

**Change class:** correction — corrects: observed: from 2026-12-19 to 2026-12-23 at least 11 Python scripts that were waiting on purpose were interrupted as stuck commands — surface: the watchdog that ends stuck commands in sessions

## Summary of the change

Tier 1. In SessionWatchdog.ts the place that skips a sleeping shell loop also skips a Python command that calls sleep, while the command is no older than two hours (`MAX_PROTECTED_WAIT_MS`, unchanged). A new function, `isSleepingPythonCommand`, looks at the command's text and, if it names a .py file, into that file. Relative names are read from the project folder.

## Decision-point inventory

One existing decision: may this old command be put before the judge? It gets one more reason for "not yet".

## 1. Over-block

Less than before: a waiting script is not interrupted.

## 1b. Simplest robust route

A command can already declare a long run with `INSTAR_LONG_RUN=<minutes>`. None of the 39 did, so a rule that has to be remembered did not help. Taking processor use as the sign does not work either: a script that sleeps uses almost none, like one that hangs.

## 2. Under-block

- A script that calls sleep in one place and hangs in another is judged only after two hours instead of a few minutes. That is the price of the change. A shell loop that stops sleeping is judged again after five minutes (`POLL_LOOP_SLEEP_RECENT_MS`); from a Python script no such sign can be seen from outside.
- A script given through standard input, one whose file is gone, or one named relative to another folder shows no sleep call and is judged as before.
- A Python script without a sleep call that hangs is ended as before, also when a waiting one runs beside it.

## 3. Level-of-abstraction fit

It stands beside the rule for shell loops and shares its two-hour bound and its log line, not its earlier five-minute end.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md: the change removes a harmful act in a clear case. It gives nothing new the power to stop anything. The text search is a fact about the script, and its only effect is to wait.

## 4b. Judgment-point check

The judge and its prompt are unchanged. It is asked less often.

## 5. Interactions

- The search goes on after a skipped script, so a stuck neighbour is still found.
- Children of a waiting script are judged on their own, as for shell loops.
- The file is read only for a Python command past the threshold, once per check of the session.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Not touched.

## 6c. Delight the user

A wait that the agent has set up arrives.

## 7. Multi-machine posture

Each machine looks at its own processes. No state.

## 8. Rollback cost

Revert the commit. The interruptions then come back. No data is involved.

## Self-action

Fewer interruptions. None is added.

## Seen before

- **Searched:** the history of SessionWatchdog.ts, its tests, and the record of interventions since 2026-12-19
- **Found:** the rule for shell loops (#4008, 2026-11-27) and the declared long run (#4552, 2026-12-10)
- **Differs:** both concern the same harm. The first sees only a `sleep` program below a shell, the second only a command that declares itself. A Python script does neither

## Evidence pointers

- The record of interventions, distinct first-level events from 2026-12-19 to 2026-12-23 08:00 PT: 116, of them 39 Python. A sleep call was found in 11: 6 in the command, 5 in the script file. Ten were younger than two hours, one was five hours old. The judge had called all 11 stuck. Four more have the name of a wait, but their files are gone.
- Examples: 2026-12-23 06:52 (return report before a server order), 07:58 (account moves). 07:13, the hand-out of test turns, is one of the four by name.

## Constitutional review

Checked on the final draft; three points, all on the same trade. After the check only the count was corrected (11 waits, not 12).

- "Signal vs. Authority: a brittle regex blocks the intelligent hang judgment." The judge decided all 11 proven cases, and in six of them the sleep call stood in the command it was shown; it said "stuck" each time. The search can only make the watchdog wait. It cannot stop or end anything.
- "Verify the State, Not Its Symbol: a sleep call does not prove that the script waits now." True, and it is the stated price: such a script is judged after two hours. A process that sleeps and one that hangs look the same from outside, so there is no cheap state to read.
- "Judgment Within Floors: the two-hour window has no demonstrated basis." It is the bound that shell loops already have, reused unchanged. Ten of the 11 proven waits were younger than two hours, one was five hours old and is not helped.

## Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt or schedule is added.

## Second-pass review

**Reviewer:** Echo Bugs

**Verdict:** PASS on 2026-12-23, with one sentence in the records to correct, which is done.

Read against the code; the reviewer ran no test.

1. Hung longer than two hours unjudged: no. The rule needs an elapsed time of at most `MAX_PROTECTED_WAIT_MS` for that process; after it the command goes on to the judge as before.
2. Hidden neighbour: no. The skip is a `continue` inside the selection loop, so siblings and the script's own children are still looked at. The test shows it for a sibling.
3. Text search: wide, but its only effect is the bounded wait. It also covers a shell whose text contains both "python" and "sleep(", and a sleep( in a comment. It takes the first word ending in .py, which can be an argument instead of the script. Too narrow for quoted names or names with spaces: judged as before. No harm that holds it.
4. Records: one statement was not true. They said the price is the same as for a shell loop. A shell loop loses its protection five minutes after its last sleep was seen; a Python script has no such sign and waits up to the full two hours. The two-hour bound is the same, the earlier end is not.

**Answer to point 4:** corrected in the summary, in sections 2 and 3, in the plain explanation and in the release note. The source is unchanged since the review; one comment in the test now says 11 instead of 12. The reviewer took the count as given and did not recount it.
