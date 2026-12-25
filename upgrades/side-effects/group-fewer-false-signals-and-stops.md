# Side-Effects Review — Group: a running agent gives fewer false signals and stops less

**Version / slug:** `group-fewer-false-signals-and-stops`

**Change class:** correction — corrects: observed: two reports of 19 December 2026 of one session summary that ascribed a suggestion to the user although it was never sent; five reports in the 14 days up to 25 December 2026 of trouble with the outside link, among them six failed starts and one refusal for too many requests; a report (59ee764c) of 25 December 2026 of 194 failed health checks in a row, about 16 hours, on a server that was well; on 25 December 2026 between 09:05 and 10:05 the server stopped 5 times for 1.1 to 1.7 seconds during the check for idle sessions — surface: the summary of what a session did and the repeated tries of the outside link and the port that scheduled scripts are told and the check for idle sessions

1. **Harm, one per member:** (1) The server writes a short summary of what happened in a session from the text on its screen. A reply the terminal only suggested stood in that text like something the person had said. Two reports of 19 December 2026 describe one such summary. (2) When the outside link cannot be made, the server first tries quickly and then every 15 minutes. After each failed slow try the quick ones began again. Five reports in the 14 days up to 25 December 2026 describe trouble with the link, among them six failed starts and one refusal for too many requests. Which requests led to that refusal is not known. (3) If the settings of an agent name no port, its server listens on 4040. Scheduled jobs were not told a port in this case, and most of our scripts then try another one. The health check of one agent failed 194 times in a row although the server was well, so a real problem would not have stood out. (4) Every two minutes the server checks whether a session is idle and can be closed. It read all sessions in one go, with about three blocking calls each, and with many sessions open the whole server stood still for one to nearly two seconds.
2. **Smallest change:** (1) The last framed input box is taken out of the text before it is summarised. (2) The counter of failed tries is kept when a slow try begins; a successful link still resets it. (3) The one function that tells jobs the port names 4040 when the settings were read and hold no port. Jobs that run as a shell command get the port from the same function. (4) The check lets waiting work run before it reads each session.
3. **Left out:** (1) other screen layouts, summaries already written, and a box that is cut off or has no frame. Nothing shows that the suggestion ever granted a permission or started an action. (2) the quick tries at the beginning, the choice of the provider, and an outage at the provider itself. (3) the scripts themselves and their own spare value, agents with a port in their settings, and settings that cannot be read. (4) the calls themselves, which stay blocking, and the rules that keep or close a session. Nothing pauses between a decision and the closing.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Another screen layout is left as it is | group-fewer-false-signals-and-stops.md | upgrades/side-effects/fewer-false-signals-and-stops.eli16.md |
| The link may come back up to 15 minutes later | group-fewer-false-signals-and-stops.md | upgrades/side-effects/fewer-false-signals-and-stops.eli16.md |
| Settings that cannot be read name no port, as before | group-fewer-false-signals-and-stops.md | upgrades/side-effects/fewer-false-signals-and-stops.eli16.md |
| What keeps or closes a session stays the same | group-fewer-false-signals-and-stops.md | upgrades/side-effects/fewer-false-signals-and-stops.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A draft in another screen layout is not recognised and stays in the text as before. During a long outage the link may come back up to 15 minutes after the service does. The proof on a running server can come only after an installation.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. 
6. **External surfaces:** a suggestion that was not sent no longer appears in a session summary; fewer requests go to the service that provides the link; false failures of the health check stop where the settings name no port; a short stop of the server every two minutes is gone.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The filter looks for the framed input box of claude-code. On any other screen, also one of codex-cli or gemini-cli without that box, the text goes through unchanged. The other changes do not depend on the program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The session summary: without the repair 22 of 24 cases of the test file pass and exactly the two planned ones fail; with it all 277 cases of the 12 named files pass (193 unit, 33 integration, 51 end to end), none skipped.
- The outside link: without the repair 29 of 30 cases of the test file pass and exactly the planned one fails; with it all 133 cases of the 9 named files pass (126 unit, 7 end to end), none skipped.
- The port for scheduled scripts: without the repair 52 of 55 cases of the test file pass and exactly the three planned ones fail; with it all 1231 cases of the 102 named files pass (959 unit, 106 integration, 166 end to end), 3 more are switched off in main itself.
- The check for idle sessions: without the repair 67 of 68 cases of the test file pass and exactly the planned one fails; with it all 310 cases of the 20 named files pass (233 unit, 59 integration, 18 end to end), none skipped.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

A summary and a health check no longer give a false picture, the outside link is tried less often, and the server stops less.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The tries of the outside link become fewer, never more.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all four runs completed; every point is answered in the member's record: one for the session summary, three for the outside link, one for the port, one for the check for idle sessions.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: What stands unsent in the input box stays out of the summary

### Summary of the change

1. **Harm.** Two reports on 19 December 2026 describe one session summary attributing an ignored suggestion to the user.
2. **Smallest change.** SessionActivitySentinel removes the final framed input box before dividing captured text into work for a summary. The upper border can include a title. The lower border must be a plain rule.
3. **Left out.** This also leaves out a draft you typed yourself while it is still in that box. Other screen layouts and previous summaries stay as they were.

### Decision points

The test inspects the text sent for summarization for both plain and titled boxes. It checks a multiline suggestion, an earlier request and a submitted request with no open box.

### Seen before

Two reports on 19 December 2026 describe one session summary attributing an ignored suggestion to the user. The first review found a titled border on a live screen. Ladder Operations checked the revised pattern and both test variants by inspection.

### Side-effects questions

1. **Over-block.** This also leaves out a draft you typed yourself while it is still in that box. Other screen layouts and previous summaries stay as they were.
2. **Under-block.** An unframed or cropped prompt may still appear in a summary.
3. **Level of abstraction.** SessionActivitySentinel removes the final framed input box before dividing captured text into work for a summary. The upper border can include a title. The lower border must be a plain rule.
4. **Signal vs authority.** No permissions change. The summary is a record of activity and cannot grant approval.
5. **Interactions.** The screen fingerprint, Telegram input and message cursor are unchanged.
6. **External surfaces.** No new API or persistent format.
7. **Multi-machine posture.** Each agent handles this locally. No coordination is needed.
8. **Rollback cost.** Reverting this change puts open input back into future summaries. No stored memories are rewritten.

### Framework generalization

The screen fingerprint, Telegram input and message cursor are unchanged.

### 6c. Delight the user

I leave drafts and suggested replies in the open Claude input box out of session summaries. I still include requests you sent.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. This filter starts no work.

### Second-pass review

**Reviewer:** Ladder Operations. The first review found a titled border on a live screen. Ladder Operations checked the revised pattern and both test variants by inspection.

### Tests

The test inspects the text sent for summarization for both plain and titled boxes. It checks a multiline suggestion, an earlier request and a submitted request with no open box.

### Constitution check

One completed run on 25 December 2026 over 112 standards raised Verify the State, Not Its Symbol. A screen capture cannot establish that a request was sent. The filter treats the last framed input as uncertain and excludes it from the summary only. The preceding submitted turn and independent message history remain available. A cropped box can escape detection and an answer resembling a box could be omitted. The tests cover both titles and plain borders. This rule must never serve as proof of consent.

### Framework generality

The filter looks for the framed input box of claude-code. On any other screen, also one of codex-cli or gemini-cli without that box, the text goes through unchanged.

## Member: A failed slow try of the outside link starts no new burst

### Summary of the change

1. **Harm.** Five reports in the 14 days ending 25 December 2026 describe tunnel trouble, including six failed starts and a rate limit response on one installation.
2. **Smallest change.** TunnelManager keeps the exhausted retry counter when the 15-minute check begins. A successful connection still resets the counter.
3. **Left out.** A link may return up to 15 minutes later during a prolonged outage. The initial fast retries stay in place. This does not fix a provider outage or guarantee that an address is reachable.

### Decision points

A fake provider returns 429 for the first 12 calls. The test checks the call count one millisecond before the next 15-minute interval ends and confirms recovery at the boundary.

### Seen before

Five reports in the 14 days ending 25 December 2026 describe tunnel trouble, including six failed starts and a rate limit response on one installation. Ladder Operations verified by inspection that success, a long-lived connector and stopping still reset the counter.

### Side-effects questions

1. **Over-block.** A link may return up to 15 minutes later during a prolonged outage. The initial fast retries stay in place. This does not fix a provider outage or guarantee that an address is reachable.
2. **Under-block.** Other processes or a fresh restart can still make requests.
3. **Level of abstraction.** TunnelManager keeps the exhausted retry counter when the 15-minute check begins. A successful connection still resets the counter.
4. **Signal vs authority.** No permissions change. No provider choice or consent changes.
5. **Interactions.** The existing timer handles the next check. No second timer or fallback service is added.
6. **External surfaces.** No new API or persistent format.
7. **Multi-machine posture.** Each agent handles this locally. No coordination is needed.
8. **Rollback cost.** Reverting the change brings back bursts between slow checks. There is no file to convert or setting to undo.

### Framework generalization

The existing timer handles the next check. No second timer or fallback service is added.

### 6c. Delight the user

If a tunnel stays down, I keep checking every 15 minutes after the first retries. I no longer start another burst of requests after each failed check.

### Class-Closure Declaration

`unbounded-self-action`: the existing slow retry remains bounded to one attempt per interval after exhaustion. Stopping clears the timer.

### Second-pass review

**Reviewer:** Ladder Operations. Ladder Operations verified by inspection that success, a long-lived connector and stopping still reset the counter.

### Tests

A fake provider returns 429 for the first 12 calls. The test checks the call count one millisecond before the next 15-minute interval ends and confirms recovery at the boundary.

### Constitution check

One completed run on 25 December 2026 over 112 standards raised No Unbounded Loops, No Unbounded Self-Action and Judgment Within Floors. The existing recovery timer already repeats for the lifetime of the service when disconnected. This change removes an early reset that multiplied its requests. After exhaustion, one timer permits one probe per existing 15-minute interval. Stop cancels the timer and success ends recovery. A permanent outage still has no lifetime cap. A new cutoff would leave an unattended agent disconnected after service returns. The interval is an existing product choice, not a new constraint on the operator.

## Member: Scheduled scripts find the server

- **Harm:** if the settings of an agent name no port, the server listens on 4040. The jobs were not told a port in this case, and most of our scripts then try 4042. The health check of one agent failed 194 times in a row, for about 16 hours, although the server was well. During that time nobody watched over it.
- **Smallest change:** the one function that tells jobs the port now names 4040 when the settings were read and hold no port. Jobs that run as a shell command get the port from the same function; until now they got none.
- **Left out on purpose:** the scripts themselves and their own spare value, agents with a port in their settings, and the case that the settings cannot be read: then no port is named, as today.

### Summary of the change

resolveAgentPort returns 4040, the default of loadConfig, when the config was read and has no port, and undefined only when it could not be read. runScriptJob passes INSTAR_PORT from the same function. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

If the settings cannot be read, a script still uses its own spare value.

### 3. Level-of-abstraction fit

Simplest sound route: the one function in the scheduler that knows the port.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

S889 and S891 change other parts of the same file; both join cleanly with this change.

### 6. External surfaces

Nothing new is shown. False notices about an unreachable server disappear.

### 7. Multi-machine posture

Every machine names the port of its own server, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

One answer for a missing port replaces a dozen guesses. Two reports of the last seven days (22 and 25 December): 194 failed health checks in a row for one agent, and for another a job that never started. The same script answered well at once when it was given the right port.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, no memory and no write is added.

### Evidence pointers

tests/unit/JobScheduler.test.ts. Two reports of the last seven days (22 and 25 December): 194 failed health checks in a row for one agent, and for another a job that never started. The same script answered well at once when it was given the right port.

### Seen before

- **Searched:** every place that hands a port to a job, every shipped script with its own spare value, and what has landed on the scheduler since the report.
- **Found:** the check before a job and the shipped scripts already share one function. Only its answer for a missing port was empty.
- **Differs:** one place is repaired instead of a dozen scripts, and the loading of the settings stays untouched.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Was the failure of the real job reproduced and shown to stop?** The failure was seen on a real agent, not only in a test: 194 failed runs in a row, and the same shipped script answered well at once when the reporter ran it with the right port. The new tests go through the real scheduler: it starts a real shell job, the job writes down the port it was given, and today it is given none. For the shipped scripts the test reads the environment the scheduler builds for them. What is not shown yet is the health check of that agent after the update, because it is an agent of another owner; this record does not claim it.

### Second-pass review

**Reviewer:** Increasing Throughput. It moved the repair into the existing function and wrote two of the tests, so it is not an independent reader. The independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The value 4040 is the one the server itself uses when the settings name no port.
2. Settings that cannot be read give no port at all, so no wrong port is guessed for an agent that has another one.
3. The check before a job, the shipped scripts and the shell jobs now ask the same function.
4. Agents with a port in their settings get exactly the port they had before.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts. Test file: tests/unit/JobScheduler.test.ts.

- **Harm removed.** If the settings of an agent name no port, the server listens on 4040. The jobs were not told a port in this case, and most of our scripts then try 4042. The health check of one agent failed 194 times in a row, for about 16 hours, although the server was well. During that time nobody watched over it.
- **Smallest change.** The one function that tells jobs the port now names 4040 when the settings were read and hold no port. Jobs that run as a shell command get the port from the same function; until now they got none.
- **Left out on purpose.** The scripts themselves and their own spare value, agents with a port in their settings, and the case that the settings cannot be read: then no port is named, as today.
- **Over-block and under-block.** A shell job that was written with another port as its own spare value now gets the port of the server. Jobs whose check before the start has always failed for lack of the port run for the first time on such agents, so more jobs start there after the update.
- **Failure.** If the settings cannot be read, no port is named and the scripts use their own spare value, as today.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine names the port of its own server, as before.
- **External surfaces.** Nothing new is shown. False notices about an unreachable server disappear.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that hands a port to a job, every shipped script with its own spare value, and what has landed on the scheduler since the report.
- **Found:** the check before a job and the shipped scripts already share one function. Only its answer for a missing port was empty.
- **Differs:** one place is repaired instead of a dozen scripts, and the loading of the settings stays untouched.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Was the failure of the real job reproduced and shown to stop?** The failure was seen on a real agent, not only in a test: 194 failed runs in a row, and the same shipped script answered well at once when the reporter ran it with the right port. The new tests go through the real scheduler: it starts a real shell job, the job writes down the port it was given, and today it is given none. For the shipped scripts the test reads the environment the scheduler builds for them. What is not shown yet is the health check of that agent after the update, because it is an agent of another owner; this record does not claim it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: The check for idle sessions no longer stops the server

Tier 1. The file belongs to the session lifecycle, so a second reader looks at it before it lands. Files: src/monitoring/SessionReaper.ts, tests/unit/session-reaper.test.ts, upgrades/next/idle-check-lets-others-run.md (release note).

- **Harm removed.** 5 of 36 freezes in one hour, 6.5 seconds together.
- **Smallest change.** One line: let waiting work run before each session is read.
- **Left out on purpose.** The calls themselves stay blocking. No shared helper with the check for stuck sessions: it would be longer than the line it replaces. No new setting.

### Review

- **Over-block and under-block.** The rules that keep or close a session are untouched.
- **Where the pause stands.** Before the reading of a session, never between the reading, the decision and the closing. A decision rests on values read after the pause.
- **A session ends or gets work during the pass.** Its own reading comes after the pause and sees it. Before a session is closed, the closing authority checks the reasons to keep it once more, as today.
- **The pressure value is read once at the start of a pass.** It can now be up to a few seconds old for the last session instead of one to two. It moves over minutes.
- **Two passes at once.** Excluded by the existing marker for a running pass. If the check is stopped in the middle of a pass, that pass runs to its end over the pauses; the closing authority still decides about each session.
- **Layer and authority.** See docs/signal-vs-authority.md. No new authority, no new rule.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: each machine reads its own terminal sessions.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the uses of setImmediate in src/monitoring and the check for stuck sessions, which got the same line today.
- **Found:** that repair was built from a count of calls in which both checks looked like one.
- **Differs:** this is the second of the two loops on the same beat. No other loop over all sessions with this beat showed up in the hour measured.

### Constitution check

One run on the full text, 112 standards, one finding.

- **Bug-Fix Evidence Bar.** Right: the proof on the running server is still missing, and it can come only after the installation. What exists: the new test is red without the change, and a stand-in with 29 rounds of three short blocking programs held the main thread for 1,111 ms without the pause and 126 ms with it. In the first full hour after the installation, freezes with about 90 blocking calls on the two-minute beat are counted again; the expected number is zero. Until then this change counts as landed, not as proven.

### Framework generality

The check goes over the open sessions of claude-code, codex-cli and gemini-cli alike, and the pause stands before each of them.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
