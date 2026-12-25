# Side-Effects Review — Group: three answers your agent gives are right again

**Version / slug:** `group-three-answers-are-right-again`

**Change class:** correction — corrects: observed: on 25 December 2026 the guard that helps a session after its memory was shortened found no transcript in 255 of 255 cases of one log; a report (fb-e96fd5e4-a) of 25 December 2026 of one warning that hid the names of all three refused job files; a report (fb-71769bec-a) of 25 December 2026 of a browser reported as ready on Windows with Linux inside, although PowerShell could not be reached — surface: the guard for sessions whose memory was shortened and the warning that the list of scheduled jobs is incomplete and the answer whether the browser of the agent works

1. **Harm, one per member:** (1) When a long conversation is shortened, a guard makes up for it if the agent did not get its notes back. The guard looked for the transcript of the conversation in a folder that does not exist when the project path has a dot, and never in the folder of a second login. So it did not see when the shortening had ended and waited three minutes instead of thirty seconds. (2) When files that describe scheduled jobs are faulty, a warning says that the list of jobs on this machine is incomplete. It did not say which files are at fault, so nobody could tell what to repair. (3) An agent in the Linux part of a Windows computer needs two Windows tools to use the browser. It said that the browser was ready without looking for them, and the first use then failed.
2. **Smallest change:** (1) A session with a known id is looked up by that id in every login folder; the copy written last counts. (2) The warning names up to three of the refused files, and how many more there are. (3) Before it says ready there, it looks for PowerShell and wslpath by the same rules as the driver script. If one is missing it says broken and names it.
3. **Left out:** (1) the search without a known id, the search for Codex and Gemini sessions, all waiting times and the number of attempts. (2) when the warning is sent, what other machines are told, how job files are read, and the old sentence when no file is known. (3) Mac, plain Linux and plain Windows, the installation, and the driver script itself.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A session without a known id is searched as before | group-three-answers-are-right-again.md | upgrades/side-effects/three-answers-are-right-again.eli16.md |
| No file name leaves the machine | group-three-answers-are-right-again.md | upgrades/side-effects/three-answers-are-right-again.eli16.md |
| Mac, plain Linux and plain Windows answer as before | group-three-answers-are-right-again.md | upgrades/side-effects/three-answers-are-right-again.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** The two tools are looked for and not started; a tool that is there but fails is still found only at the first use.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. 
6. **External surfaces:** a missed hand-over of notes is made up after about thirty seconds; a warning that is open at the update is sent once more, because its text changes; the answer about the browser names a missing Windows tool.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The compaction guard looks up the transcript of a claude-code session; codex-cli and gemini-cli sessions keep their own search, unchanged. The other changes do not depend on the program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The compaction guard: without the repair 2 of 5 cases of the test file pass and exactly the three planned ones fail; with it all 221 cases of the 21 named files pass (173 unit, 39 integration, 9 end to end), none skipped.
- The names of the job files: without the repair 18 of 20 cases of the test file pass and exactly the two planned ones fail; with it all 32 cases of the 4 named files pass (26 unit, 5 integration, 1 end to end), none skipped.
- The browser on Windows with Linux inside: without the repair 26 of 27 cases of the test file pass and exactly the planned one fails; with it all 78 cases of the 4 named files pass (68 unit, 7 integration, 3 end to end), none skipped.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

Three answers or warnings that were wrong or incomplete are right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The guard for shortened conversations keeps its number of attempts and its waiting times.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: three for the compaction guard, one for the names of the job files, one for the browser on Windows.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The compaction guard finds the transcript

- **Harm:** the guard that helps a session after its memory was shortened does not find the transcript of that session. So it does not see when the shortening has ended and waits three minutes instead of thirty seconds, and it cannot see that its help worked.
- **Smallest change:** a session with a known id is looked up by that id in every login folder, under the folder name Claude Code itself uses. The copy written last counts.
- **Left out on purpose:** the search without a known id, the search for Codex and Gemini sessions, all waiting times and the number of attempts.

### Summary of the change

readJsonlBaseline looks for the id of the session in all login folders under the encoded project path and takes the newest copy; otherwise the path of before. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

A session without a known id is still not found when the project path has a dot; its text is then brought after the longer wait, as today.

### 3. Level-of-abstraction fit

Simplest sound route: the guard itself, at the one place where it looks for the transcript.

### Framework generality

Claude Code only. Codex and Gemini sessions have their own search, which is asked first and is unchanged.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The notes brought by the usual hand-over count when their mark is at most two seconds older than the line that ends the compaction. Measured by the independent reader on 65 real compactions: the mark came 0.1 to 1.0 seconds before the line in 55 cases, up to 3.1 seconds after it in 9, and 28.9 seconds after it in one. The guard waits 30 seconds after the line; a mark that comes even later is still seen, because the guard looks once more before it speaks. Seeing the end of the compaction also lets the guard write the mark that the notes were brought, so that no second helper brings them again. That part existed and could not run.

### 6. External surfaces

None on a page.

### 7. Multi-machine posture

Each machine reads the transcripts of the sessions it runs itself. Nothing has to be shared.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The guard sees what it was built to see. State BEFORE the change, read from the log of one day on 25 December 2026: in no single compaction was a transcript found.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored that would have to be ended.

### Evidence pointers

tests/unit/CompactionSentinel-transcript-location.test.ts. State BEFORE the change, read from the log of one day on 25 December 2026: in no single compaction was a transcript found.

### Seen before

- **Searched:** the guard, the two other places that look for a transcript, the log of one day, what has landed on this file, and open changes.
- **Found:** the guard against rate limits and the reader of job results were already repaired in the same way; the two helpers for the folder name and the login folders exist and are used here again.
- **Differs:** the search for the newest file, used when no id is known, keeps its old folder name on purpose. With the right name it could take the file of another session of the same project.

### Constitution check

One completed run, 112 standards, three possible points, answered here; the code stays.

- **Does the conclusion contradict the measurement?** No. The measurement, no transcript found in a whole day, is the state BEFORE the change and the reason for it. That the change repairs it is shown by the three cases which fail without it and pass with it. The same log line is read again after the change is installed.
- **Was the constitution check itself pending?** Yes, at the moment of the run, because this answer is written from its result. The standard served is Verify the State, Not Its Symbol: the guard judges by the transcript of the session itself.
- **Why is nothing shared between machines?** A transcript is written by the program that runs the session, on the machine where it runs, and the guard on that machine watches only sessions which run there. A session that moves to another machine is watched by the guard over there, which reads the transcript over there.

### Second-pass review

**Reviewer:** Increasing Throughput. It also wrote the change, so this is not an independent reading. The independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The id must be a plain session id before it becomes part of a path.
2. Only the exact file of this session is taken. The growth of another session in the same folder never counts; a test asks for it.
3. After a move between logins an older copy can remain. The copy written last is taken.
4. The search without a known id keeps its old folder name on purpose: with the right name it could take the file of another session.
5. The same two helpers already serve the guard against rate limits.

Tier 1. Runtime file: src/monitoring/CompactionSentinel.ts. Test file: tests/unit/CompactionSentinel-transcript-location.test.ts.

- **Harm removed.** The guard that helps a session after its memory was shortened does not find the transcript of that session. So it does not see when the shortening has ended and waits three minutes instead of thirty seconds, and it cannot see that its help worked.
- **Smallest change.** A session with a known id is looked up by that id in every login folder, under the folder name Claude Code itself uses. The copy written last counts.
- **Left out on purpose.** The search without a known id, the search for Codex and Gemini sessions, all waiting times and the number of attempts.
- **Over-block and under-block.** If two copies of the same transcript exist after a move between logins, the one written last is taken. The older one is not looked at.
- **Failure.** If no file of this id exists in any login folder, the guard goes on as today.
- **Does the server wait?** None added. The wait after a missed hand-over becomes shorter, because the end of the compaction is now seen.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads the transcripts of the sessions it runs itself. Nothing has to be shared.
- **External surfaces.** None on a page.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the guard, the two other places that look for a transcript, the log of one day, what has landed on this file, and open changes.
- **Found:** the guard against rate limits and the reader of job results were already repaired in the same way; the two helpers for the folder name and the login folders exist and are used here again.
- **Differs:** the search for the newest file, used when no id is known, keeps its old folder name on purpose. With the right name it could take the file of another session of the same project.

### Constitution check

One completed run, 112 standards, three possible points, answered here; the code stays.

- **Does the conclusion contradict the measurement?** No. The measurement, no transcript found in a whole day, is the state BEFORE the change and the reason for it. That the change repairs it is shown by the three cases which fail without it and pass with it. The same log line is read again after the change is installed.
- **Was the constitution check itself pending?** Yes, at the moment of the run, because this answer is written from its result. The standard served is Verify the State, Not Its Symbol: the guard judges by the transcript of the session itself.
- **Why is nothing shared between machines?** A transcript is written by the program that runs the session, on the machine where it runs, and the guard on that machine watches only sessions which run there. A session that moves to another machine is watched by the guard over there, which reads the transcript over there.

### Framework generality

Claude Code only. Codex and Gemini sessions have their own search, which is asked first and is unchanged.

## Member: The warning about faulty job files names them

- **Harm:** the warning says that the local job list is incomplete, but not which files are at fault. The owner cannot tell what to repair.
- **Smallest change:** the warning names up to three of the refused files, and how many more there are.
- **Left out on purpose:** when the warning is sent, what other machines are told, how job files are read, and the sentence itself when no file is known.

### Summary of the change

readJobCoverageCatalog hands back up to three sorted file names of the refused job files; checkPromotionCoverage adds them to the local line of the warning. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

A job whose text is missing is counted as before and is not named here.

### 3. Level-of-abstraction fit

Simplest sound route: the monitor, at the line where the warning is written.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The text is part of the mark that keeps the same warning from coming twice; a changed set of files gives one new warning. A warning that is open at the time of the update is sent once more, because its text changes.

### 6. External surfaces

None on a page.

### 7. Multi-machine posture

Each machine names its own files, because each machine reads its own copy. What is sent to other machines is unchanged and carries no file name.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The warning leads to the fault. One counted case on 25 December 2026: one warning, three refused files, none of them named.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The warning ends as before when the list is complete again.

### Evidence pointers

tests/unit/lease-job-coverage.test.ts. One counted case on 25 December 2026: one warning, three refused files, none of them named.

### Seen before

- **Searched:** the monitor, the reader of the job files, the reports of the last seven days, what has landed on this file, and open changes.
- **Found:** the reader already hands over the path of every refused file; the monitor turned the list into yes or no.
- **Differs:** the reason for each refusal stays where it is shown today, in the job list. The warning only leads to the file.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the limit of three names a judgement without a reason?** The limit is only about the length of a message on a phone, and the number of the files left out stands beside it, so nothing is hidden. Nothing is decided by it: the warning comes in every case, the job list shows every refused file with its reason, and after the named files are repaired the next warning names the next ones.

### Second-pass review

**Reviewer:** Increasing Throughput. The change was written by a Codex builder after its own reading of the report.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Only the name of the file is shown, never its path or content.
2. What other machines receive is built from the jobs alone and carries no name.
3. The names are sorted, so the same set gives the same text and no second warning.

Tier 1. Runtime file: src/core/JobCoverageMonitor.ts. Test file: tests/unit/lease-job-coverage.test.ts.

- **Harm removed.** The warning says that the local job list is incomplete, but not which files are at fault. The owner cannot tell what to repair.
- **Smallest change.** The warning names up to three of the refused files, and how many more there are.
- **Left out on purpose.** When the warning is sent, what other machines are told, how job files are read, and the sentence itself when no file is known.
- **Over-block and under-block.** If the set of refused files changes, the text changes and one new warning comes. That is wanted: it is a new fault.
- **Failure.** If the list cannot be read at all, no name is known and the sentence of before is shown.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine names its own files, because each machine reads its own copy. What is sent to other machines is unchanged and carries no file name.
- **External surfaces.** None on a page.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the monitor, the reader of the job files, the reports of the last seven days, what has landed on this file, and open changes.
- **Found:** the reader already hands over the path of every refused file; the monitor turned the list into yes or no.
- **Differs:** the reason for each refusal stays where it is shown today, in the job list. The warning only leads to the file.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the limit of three names a judgement without a reason?** The limit is only about the length of a message on a phone, and the number of the files left out stands beside it, so nothing is hidden. Nothing is decided by it: the warning comes in every case, the job list shows every refused file with its reason, and after the named files are repaired the next warning names the next ones.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: On Windows, ready means the browser can start

- **Harm:** on Windows with Linux inside, the agent reports its browser as ready although PowerShell cannot be reached. The first use then fails.
- **Smallest change:** before it says ready there, it looks whether PowerShell and wslpath can be started, by the same rules as the driver script. If one is missing it says broken and names it.
- **Left out on purpose:** Mac, plain Linux and plain Windows, the installation, and the driver script itself.

### Summary of the change

browserCapability passes the missing program into deriveBrowserState, which answers broken with its name. The check mirrors the start of ndrive.sh. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

A browser that used to be called ready is called broken only where the driver script would refuse.

### 2. Under-block

A Windows that forbids its programs to Linux is not noticed.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that answers for the state of the browser.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The list of abilities uses the same function and so gives the same answer.

### 6. External surfaces

None on a page. The answer about the browser state carries the reason.

### 7. Multi-machine posture

The programs lie on the machine itself, so each machine answers for itself; the answer is marked as local, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Ready means that the driver would start. One counted case on 25 December 2026.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The state is read anew each time; as soon as the program is there it is ready again.

### Evidence pointers

tests/unit/linux-browser-provision.test.ts. One counted case on 25 December 2026.

### Seen before

- **Searched:** the state of the browser, the driver script for Windows, the reports of the last seven days, what has landed on this file, and open changes.
- **Found:** the driver script already refuses without these two programs and says why; the state did not ask.
- **Differs:** the check looks for files only and starts nothing. A Windows that forbids its programs to Linux while both files are there is still reported as ready.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Was the constitution check itself pending?** Yes, at the moment of the run, because this answer is written from its result. The standard served is Verify the State, Not Its Symbol: ready is no longer concluded from the kind of system but from the programs the driver needs.

### Second-pass review

**Reviewer:** Increasing Throughput. The change was written by a Codex builder after its own reading of the report.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The order is the one of the driver script: the named place or the usual one, then the search path, then wslpath.
2. Nothing is started; a place that cannot be read counts as not there.
3. The function that decides stays free of file access, so every state can be tested on any system.

Tier 1. Runtime file: src/core/linuxBrowserProvision.ts. Test file: tests/unit/linux-browser-provision.test.ts.

- **Harm removed.** On Windows with Linux inside, the agent reports its browser as ready although PowerShell cannot be reached. The first use then fails.
- **Smallest change.** Before it says ready there, it looks whether PowerShell and wslpath can be started, by the same rules as the driver script. If one is missing it says broken and names it.
- **Left out on purpose.** Mac, plain Linux and plain Windows, the installation, and the driver script itself.
- **Over-block and under-block.** None known: the rules are the ones of the driver script, so what the script accepts is accepted here.
- **Failure.** A place that cannot be read counts as not there, and the next one is tried.
- **Does the server wait?** None. A few looks at files.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The programs lie on the machine itself, so each machine answers for itself; the answer is marked as local, as before.
- **External surfaces.** None on a page. The answer about the browser state carries the reason.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the state of the browser, the driver script for Windows, the reports of the last seven days, what has landed on this file, and open changes.
- **Found:** the driver script already refuses without these two programs and says why; the state did not ask.
- **Differs:** the check looks for files only and starts nothing. A Windows that forbids its programs to Linux while both files are there is still reported as ready.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Was the constitution check itself pending?** Yes, at the moment of the run, because this answer is written from its result. The standard served is Verify the State, Not Its Symbol: ready is no longer concluded from the kind of system but from the programs the driver needs.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.
