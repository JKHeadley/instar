# Side-Effects Review — Group: fewer program starts, and a record that names the rest

**Version / slug:** `group-fewer-program-starts-and-a-record-that-names-the-rest`

**Change class:** correction — corrects: observed: on 2026-12-24 one agent's server stood still 331 times between 06:08 and 13:04 PT, 630 seconds together; it had started 181 full process listings in 105 seconds for idle sessions and 72 to 144 programs every 30 seconds for the watchdog, and its record of slow calls explained only 63 of the seconds — surface: the server's background work with many sessions open, and the record of slow calls an agent reads after a freeze

1. **Harm, one per member:** on 24 December 2026 one server with 24 to 25 running sessions stood still 331 times, 630 seconds together. (1) The session watchdog started three to six programs per session every 30 seconds to read the same lists. (2) The idle check started one full listing of all programs per idle session, 181 in 105 seconds. (3) The record that should name the cause explained 63 of the 630 seconds. What share of the freezes comes from (1) and (2) was not measured.
2. **Smallest change:** the watchdog reads its lists once per round; the idle check uses the shared listing that already exists; the record's timer now also covers twenty synchronous file functions and program starts, with one sum line every five minutes.
3. **Left out:** a setting, another length of any round, any change to what counts as stuck or active, and the repair of the places the record will name. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Three readings are kept for one round, at most five seconds | group-fewer-program-starts-and-a-record-that-names-the-rest.md | upgrades/side-effects/fewer-program-starts-and-a-record-that-names-the-rest.eli16.md |
| The listing that already exists, at most two seconds old | group-fewer-program-starts-and-a-record-that-names-the-rest.md | upgrades/side-effects/fewer-program-starts-and-a-record-that-names-the-rest.eli16.md |
| The same timer around more functions, one sum line every five minutes | group-fewer-program-starts-and-a-record-that-names-the-rest.md | upgrades/side-effects/fewer-program-starts-and-a-record-that-names-the-rest.eli16.md |

The three members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** they concern the same standstills of the server, and one test run serves all. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** the record also counts the program starts of the other two. After the installation it shows directly how many are left.
- **Which setting removes it?** The record has its existing setting. The two readings have none.

## Side-effects questions

1. **Over-block:** none. No rule about what is stuck, idle or active changes.
2. **Under-block:** a program started in the last two seconds (idle check) or five seconds (watchdog) can be missing in one look. Before an interruption or a close, both look again.
3. **Level of abstraction:** each change sits in the function that made the starts, and in the file that already does the timing.
4. **Signal vs authority:** the readings stay signals to the same decisions, and the record has no authority. See docs/signal-vs-authority.md.
5. **Interactions:** the watchdog compares two rounds; its copy is thrown away at the start of each round, so a round is never compared with itself.
6. **External surfaces:** none. A local log gets more kinds of line, without paths or arguments.
7. **Multi-machine posture:** machine-local by design: each server looks at its own sessions and its own thread.
8. **Rollback cost:** revert the commit, or one member's files. Nothing has to be repaired.

## Framework generality

Framework-agnostic: the readings see all sessions of an agent, whichever framework they run, and no branch on claude-code, codex-cli or gemini-cli is added.

## Self-action

unbounded-self-action: no loop, timer or retry. The existing rounds start fewer programs than before.

## 6b. Operator-surface quality

No page, button or message changes.

## 6c. Delight the user

A server with many sessions has less to do in the background.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** #3867 and #4490 made these readings non-blocking or shared for other checks; the watchdog and the idle check were left out.
- **Differs:** none of them lowered the number of starts in these two checks or recorded file calls.

## Constitution check

Checked once for each change on 24 December 2026, all three runs completed with one possible point each (Judgment Within Floors). Watchdog: repaired, the compaction check reads fresh before it calls a session idle, with a test. Idle check: answered in the record, a session is closed only after more than one look. Record of slow calls: answered in the record, its numbers bound a log and reject nothing.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: The watchdog reads its lists once per round

Tier 1. Files: src/monitoring/SessionWatchdog.ts, tests/unit/watchdog-shared-poll-reading.test.ts (new), upgrades/next/watchdog-reads-the-tables-once.md (release note).

- **Harm removed.** Needless program starts on the server's main thread, growing with the number of sessions. The share of the freezes that came from them was not measured; the count of starts was calculated from the code.
- **Smallest change.** The same three readings (terminals, program names, process table) are kept for the length of one round and at most five seconds. Everything that decides what is stuck is untouched.
- **Left out on purpose.** No setting, no change of the 30 seconds, no shared table with the session manager, no change to the rarer commands for pipelines and shell-wrapped sessions.

### Review

- **Over-block.** None. No rule about what counts as stuck is changed.
- **Under-block.** A command that starts within the last five seconds before its session is looked at can be missing until the next round, 30 seconds later. A command counts as stuck only after minutes, so this delays no finding that matters. The compaction check reads again, fresh, before it calls a session idle, so a command that has just started is seen there.
- **Layer and authority.** The reading feeds the same judgement as before. The authority to interrupt keeps its own fresh check of process id, parent and command directly before the signal. See docs/signal-vs-authority.md.
- **Interactions.** Progress is judged by comparing two rounds. The kept tables are thrown away at the start of every round, so two rounds never compare the same table with itself. The check of a running upload before and during an interruption reads fresh.
- **Failure.** An empty answer is never kept, so a failed reading is tried again for the next session, as before.
- **Session names.** The list of all terminals is matched by the full session name and the active window, the same first pane the single question gave.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: each server watches its own sessions.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of the watchdog and of every reading of the process table.
- **Found:** #3867 (readings no longer block the server while they run), #4490 (the session manager shares one process table for two seconds).
- **Differs:** both left the number of starts in the watchdog as it was. This lowers it.

### Constitution check

Run once on the text before this section; 112 standards, one finding.

- **Judgment Within Floors:** a table kept for five seconds could miss a command that has just started, and the compaction check could then call the session idle. Accepted: that check now reads fresh before it says so, with a test. The five seconds are only an upper limit for needless repeats, not a rule about what is stuck.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The idle check shares one listing

Tier 1. Files: src/core/SessionManager.ts, tests/unit/session-manager-hotpath-helpers-async.test.ts, upgrades/next/idle-check-one-process-table.md (release note).

- **Harm removed.** 181 program starts in 105 seconds, all with the same answer, growing with the number of idle sessions. What share of the freezes came from them was not measured.
- **Smallest change.** The check uses the shared listing that already exists in the same class (`getPsSnapshotShared`, at most 2 seconds old). Six lines go, two come.
- **Left out on purpose.** No new cache, no setting, no change of the round's length, no change to what counts as active.

### Review

- **Over-block and under-block.** None. The walk through the table is the same function.
- **Age of the table.** Up to two seconds. A program started inside that time can be missing in this one look. A session is closed only after minutes of quiet, or past its age limit when the prompt is idle, no transcript was written and no work was seen recently; the synchronous form of the same check already works with a table of that age.
- **Failure.** If the listing fails, the answer is "active", as before, so nothing is closed. The failed answer is shared for up to two seconds and then asked again; before, each session asked again at once.
- **Layer and authority.** The check stays a signal to the same decisions; none of them is changed. See docs/signal-vs-authority.md.
- **Interactions.** The work check before an account change uses the same shared listing. It gets the same table and may save a start of its own.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: each server looks at its own sessions.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of the idle check and of every reading of the process table.
- **Found:** the shared listing was written for the work check before an account change; the synchronous form of this check got a shared table later. #2920 (two jobs that held the event loop) and #2837 (buffer size of the listing) touch the same command.
- **Differs:** the asynchronous form, which runs every round, was left out both times.

### Constitution check

Run once on the text before this section; 112 standards, one finding.

- **Judgment Within Floors:** a program started within the last two seconds could be missed just before a session past its age limit is closed. Kept as it is, because that close needs more than this one look: an idle prompt, no transcript written for two minutes and no work seen for ten minutes. Two seconds is the age the synchronous form of this check already accepts, and the final close asks that form again.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The record of slow calls names file calls and program starts

- **Harm:** the server of an agent sometimes stands still for seconds. The record made to name the cause saw only child programs it waited for. On 24 December 2026 there were 331 such freezes, 630 seconds together, and the record explained 63 seconds of them. A look from outside showed what was missing: 31 % of the waiting was the file question lstat and 17 % the start of programs, and neither was recorded.
- **Smallest change:** the same timer the record already puts around three functions now also stands around twenty synchronous file functions and the start of asynchronous programs, and every five minutes one line adds up all of these calls per caller.
- **Left out on purpose:** file calls that do not hold the server, the database, a new setting, a new page, a timer, and any repair of the places it will name. Those follow one by one, when they are named.

### Summary of the change

The existing recorder wraps more functions and writes one more kind of line. Tier 1, one runtime file.

### Decision-point inventory

None. The record is read by agents after a freeze; nothing decides from it.

### 1. Over-block

Nothing is blocked. A recorded call runs, returns and throws as before.

### 2. Under-block

Not applicable. What stays unseen is named in the member record.

### 3. Level-of-abstraction fit

Simplest sound route: the wrapper, the log, the limits and the switch exist. Labelling places one by one would need a guess where the time goes, which is the question.

### Framework generality

The change is framework-agnostic: it times calls of the server process and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

Signal only, without authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A labelled place now can have the file call inside it as a line of its own. The text for agents already says that such lines are never added up. In the sum line every action counts once, by its outermost call.

### 6. External surfaces

None. Two more kinds of line in a local log.

### 7. Multi-machine posture

Machine-local on purpose, as before: each machine records the calls of its own server in its own log. machine-local-justification: hardware-bound-resource.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

After a freeze the record names the file calls and program starts that held the server, the many short ones included.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; at most 500 callers are held between two sum lines.

### Evidence pointers

tests/unit/SyncCallRecorder.test.ts and tests/integration/timed-sync-log.test.ts

### Seen before

- **Searched:** landed and open changes about the record of slow calls, labelled places and freezes, and docs/specs/timed-sync.md.
- **Found:** #4159 made the record for child programs, #4521 added eighteen labelled places and said that many short calls are not named. A profiler in the running server is ruled out there: it crashed one.
- **Differs:** no place has to be labelled first. An open change of the freeze log names what ran during a freeze and shares no file with this one.

### Constitution check

One run, completed, one possible finding.

- **Judgment Within Floors.** The finding asks why the sum is written every five minutes and why at most 500 callers are held, and says that the limit would reject a freeze with more callers. It rejects nothing: the time of a further caller is counted in the line's total for the other callers, and a single slow call still gets a line of its own with its caller. Both numbers are bounds of a log, not a judgment: 500 bounds the memory, and five minutes keeps the log's two files at more than two days, with about 290 lines a day of 1,000 characters.

### Second-pass review

**Reviewer:** Ladder Operations, a different session than the author. Read completely on 24 December 2026 at 13:15, against the base.

**Verdict:** PASS.

The first reading at 13:13 held the change for two reasons, and both were right: a line that is written today would have been lost when the caller cannot be read, and an action of the runtime that calls further file functions would have been counted more than once. The repaired version writes the line first and counts only the outermost call; both are driven by cases. The reading also asked for the short calls to be summed per function, which was done, and for three effects to be named, which are in the member record.

Tier 1. Runtime file: src/monitoring/SyncCallRecorder.ts. Also docs/specs/timed-sync.md, its plain overview, and the text for agents in src/data/awareness/sync-call-recorder.md. Test file: tests/unit/SyncCallRecorder.test.ts and tests/integration/timed-sync-log.test.ts.

- **Harm removed.** The server of an agent sometimes stands still for seconds. The record made to name the cause saw only child programs it waited for. On 24 December 2026 there were 331 such freezes, 630 seconds together, and the record explained 63 seconds of them. A look from outside showed what was missing: 31 % of the waiting was the file question lstat and 17 % the start of programs, and neither was recorded.
- **Smallest change.** The same timer the record already puts around three functions now also stands around twenty synchronous file functions and the start of asynchronous programs, and every five minutes one line adds up all of these calls per caller.
- **Left out on purpose.** File calls that do not hold the server, the database, a new setting, a new page, a timer, and any repair of the places it will name. Those follow one by one, when they are named.
- **On the path of every synchronous file call.** This is the point to look at. Each call of the twenty functions now reads a clock twice. Measured with 200,000 file questions in a row on the machine that freezes: no difference beyond the noise. A caller is named, which costs 3 to 8 microseconds, only for calls of 1 ms and more.
- **Results stay.** The answer, the error, `this` and the function's own properties (such as `realpathSync.native`) are passed on unchanged. A fault in recording is counted and never reaches the caller.
- **Counted once.** File functions of the runtime call each other, for example a write opens and closes its file. Only the outermost call is recorded, so the sum cannot explain more seconds than there were. A test holds this. The same rule keeps a file read while forming a line out of the record.
- **Two lines for one check.** A file check that already had its own named line (`measureSyncFs`) and takes more than 250 ms now writes two: its own and that of the wrapper.
- **Shared limit.** Slow file calls share the 60 lines a minute of the labelled places. A burst of them can push labelled lines out; `dropped` shows how many.
- **Volume.** At most 60 lines a minute of each kind, as before, and one sum line of about 1,000 characters every five minutes. The log keeps its two files of 512 KB.
- **Six older test cases adjusted.** They set the limit to 0 ms and count lines. With file calls recorded, the look of the test at its own log made further lines, and one case over six simulated minutes also got the new five-minute sum. Five now time labelled places only, the sixth leaves the sum out of its count. What they check is unchanged, and two cases still go through the complete installation. A server uses 250 ms, where the reading of a small log is not recorded.
- **Privacy.** No path, no argument, no file name except the source file of the caller. A test holds this.
- **What stays unseen.** Calls the runtime makes itself without the public function, the database, and work of the processor that is no call at all.
- **Multi-machine posture.** Machine-local on purpose, as before: each machine records the calls of its own server in its own log. machine-local-justification: hardware-bound-resource.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair. The setting `monitoring.syncCallRecorder.enabled` false switches it off at the next start.

### Seen before

- **Searched:** landed and open changes about the record of slow calls, labelled places and freezes, and docs/specs/timed-sync.md.
- **Found:** #4159 made the record for child programs, #4521 added eighteen labelled places and said that many short calls are not named. A profiler in the running server is ruled out there: it crashed one.
- **Differs:** no place has to be labelled first. An open change of the freeze log names what ran during a freeze and shares no file with this one.

### Constitution check

One run, completed, one possible finding.

- **Judgment Within Floors.** The finding asks why the sum is written every five minutes and why at most 500 callers are held, and says that the limit would reject a freeze with more callers. It rejects nothing: the time of a further caller is counted in the line's total for the other callers, and a single slow call still gets a line of its own with its caller. Both numbers are bounds of a log, not a judgment: 500 bounds the memory, and five minutes keeps the log's two files at more than two days, with about 290 lines a day of 1,000 characters.

### Framework generality

The change is framework-agnostic: it times calls of the server process and has no branch on claude-code, codex-cli or gemini-cli.
