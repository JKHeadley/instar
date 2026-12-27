# Side-Effects Review — Group: two corrections of the test line: the next change starts right behind a landing, and a run of main outlives a restart

**Version / slug:** `group-next-change-at-once-and-main-outlives-a-restart`

**Change class:** correction — corrects: observed: on 26 December 2026 the change-over from one full test run to the next took 54 minutes of the day; in one of sixteen landings the next change waited about 20 seconds longer because the testing machine still read as overloaded by the run that had just ended; read in the code on 27 December 2026: a restart of the leading server gives up and cancels a run of main on another machine, although the design of these runs says that a restart goes on asking for the same attempt — surface: the test line of main (Local Verify) and its runs of main on another machine

1. **Harm, one per member:** (1) After a full test run ends green, the change lands and the next one should start at once. On 26 December 2026 this change-over took 54 minutes of the day in all, and the testing machine did nothing in that time. Two small parts of it are needless. The load report of that machine is up to a minute old: right after a run it still shows that run, and the machine is passed over for about 20 seconds. And when a release lands during a run, a calculation of about 3 seconds is made after the run, although everything it needs is known before. (2) The complete run of main can take place on another machine. When the leading server restarts meanwhile, it gives that run up and cancels it, and main has to be tested from the beginning. The run of a change is kept in the same situation, and the design says the same for main. This was read in the code on 27 December 2026; in the saved log it has not happened yet, so no loss is counted.
2. **Smallest change:** (1) A reading that shows only our own run just ended counts as busy instead of overloaded, for ninety seconds. The existing calculation is asked for earlier, and its answer is kept for exactly the same commits. One line is added to the log. LIVE: on with the installation. (2) One line is removed, the one that leaves main out. The checks that already decide about the run of a change now decide about main too, and compare in addition that both are of the same kind. LIVE: on with the installation; it follows the existing setting that keeps the runs of changes over a restart.
3. **Left out:** (1) Which machine is asked, its own fresh answer whether it is free, the checks before a landing, the full run before each landing, and what counts as overloaded at any other time. (2) When a run may be kept at all, what is checked when its result comes in, who judges main, the run of main on the leading machine itself, and the number of runs at once.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A load report that shows only our own run just ended counts as busy, not as overloaded | group-next-change-at-once-and-main-outlives-a-restart.md | upgrades/side-effects/next-change-at-once-and-main-outlives-a-restart.eli16.md |
| The run is kept by the same checks as the run of a change | group-next-change-at-once-and-main-outlives-a-restart.md | upgrades/side-effects/next-change-at-once-and-main-outlives-a-restart.eli16.md |

The members share no file. The second member stands on the first. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was measured in use or read in the code, and the second is built on the code of the first. One test run serves both. The second can be undone alone, the first only together with it.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; the first decides which machine is asked for the next change, the second whether a run already sent is kept after a restart.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** Nothing new is held or refused.
2. **Under-block:** A machine that is overloaded by something else within ninety seconds after our own run, and shows only a busy processor, is asked too; its own answer decides. A new version that changes the test program itself still ends the run of main, because its result could not count.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. The machine is asked whether it is free, as always, and its answer decides; a kept run counts only after the same checks of its result. See docs/signal-vs-authority.md.
5. **Interactions:** they stand in the same test line and share no file. The first decides which machine is asked for the next change; the second decides whether a run already sent is kept after a restart. A hand-off waits for an early calculation that is still going, instead of starting a second one beside it. While the kept run goes on, no second run of main starts, because the saved entry stands in the waiting line.
6. **External surfaces:** One new kind of line in the log of the test line, when the pass behind a landing starts nothing; The known line of the log that says a run was kept now also appears for main.
7. **Multi-machine posture:** only the machine that leads the test line decides. It remembers when its last run on each other machine ended; a new leader does not know that and waits as before. A run of main is kept only if no other machine was in charge between its start and now.
8. **Rollback cost:** revert the commit. Nothing is saved in a new form; older code gives a kept run up, which is safe.

## Framework generality

Both changes are in the server that runs the tests. They are the same for changes made with claude-code, codex-cli, gemini-cli or another framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The next change behind a landing: without the repair, with the new tests, 486 of 494 cases of the test file pass and exactly eight fail; with it, joined with main, all 4804 cases of the 204 named files pass (4587 unit, 122 integration, 95 end to end), none skipped.
- The run of main: without the repair, with the new tests, 65 of 68 cases of the test file pass and exactly three fail; with it, joined with main, all 4851 cases of the 205 named files pass (4634 unit, 122 integration, 95 end to end), none skipped.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

The testing machine stands still for less time between two runs, and a restart no longer costs a run of main on another machine.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. If the early calculation fails, it is made once more after the run, as before. A kept run ends as before: by its result, by silence of the other machine, or at its limit of time.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 27 December 2026 (one run each), every run completed; every point is answered in the member's record: two possible points for the next change behind a landing, both answered in the record, two possible points for the run of main, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The next change starts right behind a landing

- **Harm:** after a full test run ends green, the change lands and the next one should start at once. On 26 December 2026 this change-over took 54 minutes of the day in all, time in which the testing machine did nothing. Two small parts of it are needless. First, the report about the load of that machine is up to a minute old. Right after a run it still shows that run, reads as overloaded, and the machine is passed over; the next look comes about 20 seconds later. This was the likely cause in 13 of the slow landings that were read, and nothing in the log said so. Second, when a release lands during a run, a calculation of about 3 seconds is made after the run, although everything it needs is known minutes before.
- **Smallest change:** a reading that shows only our own run just ended counts as busy instead of overloaded, for ninety seconds. The existing calculation is asked for earlier and its answer kept for exactly the same commits. One line is added to the log. No setting is added.
- **Left out on purpose:** which machine is asked, its own fresh answer whether it is free, the checks before a landing, the full run before each landing, and what counts as overloaded at any other time are the same.

### Summary of the change

LocalVerifyService.ts remembers when our last run on each machine ended and reads an overloaded report within ninety seconds as busy if it holds only processor signals. It asks for the release calculation when a run is found to be followed only by a release, and gives the answer to all four places that need it.

### Decision-point inventory

Two, by fixed rules: is a report of overload most likely our own run just ended, and does an early answer belong to exactly this question. No text is interpreted and no model is asked.

### 1. Over-block

None. Nothing new is held or refused.

### 2. Under-block

If foreign work fills the processor of the testing machine right after our run, the next run starts beside it, as it does already when that machine reads as busy.

### 3. Level-of-abstraction fit

Simplest sound route: the function that already decides which machine is fit for work, and the four places that already ask for the calculation.

### Framework generality

The change is in the server that runs the tests. It is the same for changes made with claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Only changes are sent this way, never a run of main, because main needs a quiet machine. The setting that lets a machine take work when busy is still needed.

### 6. External surfaces

No setting. One new kind of line in the log of the test line, when the pass behind a landing starts nothing; it names the change, how many wait, and why each machine was left out. The line about the calculation says when the answer was made early.

### 7. Multi-machine posture

Only the machine that leads the test line decides this. It remembers when its last run on each other machine ended; a new leader does not know that and waits as before. A machine whose entry does not allow work when busy is passed over as before.

### 8. Rollback cost

Revert the commit. Nothing is saved in a new form.

### Conclusion

The testing machine stands still for a shorter time between two runs. The new checks run the real service with made-up machines and a made-up clock. The next change is sent in the same pass as the landing, although the load report still shows the run that ended. It is not sent when the machine is impaired, when its server is slow, when memory is short, or when the signals cannot be read; each of these leaves one line in the log. After 89 seconds the reading still counts as our own run, after 90 it does not. The calculation is asked for once, while the change tests; a hand-off that comes sooner waits for it, and a failed one is made again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer and no repeat is added. One early calculation is kept at a time; one line is written per landing at most.

### Evidence pointers

tests/unit/localVerify/peerVerifier.test.ts. The new checks run the real service with made-up machines and a made-up clock. The next change is sent in the same pass as the landing, although the load report still shows the run that ended. It is not sent when the machine is impaired, when its server is slow, when memory is short, or when the signals cannot be read; each of these leaves one line in the log. After 89 seconds the reading still counts as our own run, after 90 it does not. The calculation is asked for once, while the change tests; a hand-off that comes sooner waits for it, and a failed one is made again.

### Seen before

- **Searched:** every place that reads the load of another machine, every caller of the release calculation, the open pull requests and the history of the file.
- **Found:** the setting that lets a machine take work when busy leaves an overloaded one out on purpose; four places ask for the calculation, all behind the end of a run.
- **Not a repeat:** the setting for busy machines answers how much foreign load is acceptable; this change only recognizes our own load after it is over.

### Constitution check

One completed run, 113 standards, two possible points, both answered; they led to clearer words, none to a change in the code.

- **A busy processor soon after our run does not prove that our run was the cause.** Right, and the text now says so. The reading is only taken as busy instead of overloaded, never as free. A machine that reads as busy gets work only if the operator allowed that for it, and it is then asked itself whether it is free. If foreign work fills the processor in those seconds, the next run starts beside it, as it already does for such a machine at any other time it reads as busy
- **Why a fixed ninety seconds, when the report is at most about seventy-five seconds late?** The clock starts when the result is taken in, and the reader of the code worked out about 75 seconds at worst; the rest is room for a late report. A report that is still old after ninety seconds leads to the waiting that was usual before, about twenty seconds. The report does not say which program caused the load, so there is nothing to judge by beyond the time and the kind of signal. A wrong guess costs little in both directions

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole program and the tests on 27 December 2026.

**Verdict:** PASS on the code

1. Ninety seconds are right. After the end of a run the load reading needs two good samples, at worst 45 seconds, and then the next report, 30 seconds more: about 75 at worst. The clock starts when the result is taken in, a little after the real end.
2. If the time were too long it would do little harm: only a machine that is allowed to work when busy, only changes, and only signals of the processor.
3. The early calculation depends on three fixed commits, ends after 120 seconds at the latest, and a failed one is made again at the hand-off.
4. All places that calculate go through the same waiting point, so two never meet in the same folder. The live checks at the end stay.
5. Not beside another change of the same folder, except the three it stands on.
6. The green run began before those three landed and was joined with them; they landed while it ran, in the same form.

Tier 1. Runtime file: src/localVerify/LocalVerifyService.ts, src/data/awareness/verify-peer-takes-work-when-busy.md. Test file: tests/unit/localVerify/peerVerifier.test.ts.

- **Harm removed.** After a full test run ends green, the change lands and the next one should start at once. On 26 December 2026 this change-over took 54 minutes of the day in all, time in which the testing machine did nothing. Two small parts of it are needless. First, the report about the load of that machine is up to a minute old. Right after a run it still shows that run, reads as overloaded, and the machine is passed over; the next look comes about 20 seconds later. This was the likely cause in 13 of the slow landings that were read, and nothing in the log said so. Second, when a release lands during a run, a calculation of about 3 seconds is made after the run, although everything it needs is known minutes before.
- **Smallest change.** A reading that shows only our own run just ended counts as busy instead of overloaded, for ninety seconds. The existing calculation is asked for earlier and its answer kept for exactly the same commits. One line is added to the log. No setting is added.
- **Left out on purpose.** Which machine is asked, its own fresh answer whether it is free, the checks before a landing, the full run before each landing, and what counts as overloaded at any other time are the same.
- **Over-block and under-block.** Over-block: none. Under-block: a machine that is overloaded by something else within ninety seconds after our own run, and shows only a busy processor, is asked too; its own answer decides.
- **Failure.** If the early calculation fails, it is made again after the run. If the time of our last run is not known, the reading counts as before.
- **Does the server wait?** A hand-off waits for an early calculation that is still going, instead of starting a second one beside it, which was refused before. The calculation has its own time limit.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads the test line decides this. It remembers when its last run on each other machine ended; a new leader does not know that and waits as before. A machine whose entry does not allow work when busy is passed over as before.
- **External surfaces.** No setting. One new kind of line in the log of the test line, when the pass behind a landing starts nothing; it names the change, how many wait, and why each machine was left out. The line about the calculation says when the answer was made early.
- **Rollback.** Revert the commit. Nothing is saved in a new form.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place that reads the load of another machine, every caller of the release calculation, the open pull requests and the history of the file.
- **Found:** the setting that lets a machine take work when busy leaves an overloaded one out on purpose; four places ask for the calculation, all behind the end of a run.
- **Not a repeat:** the setting for busy machines answers how much foreign load is acceptable; this change only recognizes our own load after it is over.

### Constitution check

One completed run, 113 standards, two possible points, both answered; they led to clearer words, none to a change in the code.

- **A busy processor soon after our run does not prove that our run was the cause.** Right, and the text now says so. The reading is only taken as busy instead of overloaded, never as free. A machine that reads as busy gets work only if the operator allowed that for it, and it is then asked itself whether it is free. If foreign work fills the processor in those seconds, the next run starts beside it, as it already does for such a machine at any other time it reads as busy
- **Why a fixed ninety seconds, when the report is at most about seventy-five seconds late?** The clock starts when the result is taken in, and the reader of the code worked out about 75 seconds at worst; the rest is room for a late report. A report that is still old after ninety seconds leads to the waiting that was usual before, about twenty seconds. The report does not say which program caused the load, so there is nothing to judge by beyond the time and the kind of signal. A wrong guess costs little in both directions

### Framework generality

The change is in the server that runs the tests. It is the same for changes made with claude-code, codex-cli, gemini-cli or another framework.

## Member: A run of main on another machine goes on when the leading server restarts

- **Harm:** the complete run of main can take place on another machine. When the leading server restarts meanwhile, it gives that run up and cancels it, and main has to be tested from the beginning. The run of a change is kept in the same situation. The design of the runs of main says that a restart goes on asking for the same attempt; the code does not do that. This was read in the code on 27 December 2026. In the saved log it has not happened yet, because such a run is rare: 18 in the time the log covers. So no loss is counted. The gap opens now, because main is also run to test two landings together, and a lost run leaves them untested for longer.
- **Smallest change:** one line is removed, the one that leaves main out. The checks that already decide about the run of a change now decide about main too, and compare in addition that both are of the same kind.
- **Left out on purpose:** when a run may be kept at all, what is checked when its result comes in, who judges main, the run of main on the leading machine itself, and the number of runs at once are the same.

### Summary of the change

peer.ts, markerEpochDecision: the exclusion of main is removed and the kind is compared with the other fields. The design and the note for agents say the same.

### Decision-point inventory

One, by fixed rules: is the saved run exactly the one that was sent. No text is interpreted and no model is asked.

### 1. Over-block

None. No run is held or refused that was allowed before.

### 2. Under-block

A new version that changes the test program itself still ends the run of main, because its result could not count.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that already decides whether a run is kept after a restart.

### Framework generality

The change is in the server that runs the tests. It is the same for changes made with claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

While the kept run goes on, no second run of main starts, because the saved entry stands in the waiting line. An ordinary planned restart already waits for a run on another machine; this change concerns the restarts that do not wait.

### 6. External surfaces

No setting. The line of the log that says a run was kept now also appears for main, with the number 0. The reason lease-changed:main is no longer written.

### 7. Multi-machine posture

Only the machine that leads the test line decides this. A run is kept only if no other machine was in charge between the start of the run and now; otherwise it is given up as before.

### 8. Rollback cost

Revert the commit. Nothing is saved in a new form; older code gives a kept run up, which is safe.

### Conclusion

A restart no longer costs a run of main on another machine. The saved log holds 18 runs of main on another machine and nine runs of a change that were kept over a restart. The new checks run the real service with a made-up second machine, clock and restart: the run of main goes on, nothing is cancelled, its result counts once and empties the saved list of landings that were not tested together; a second restart after the result starts no other run. This is checked with main unmoved and with main moved on meanwhile. A run of main and a run of a change are never taken for each other.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer and no repeat is added. A kept run ends as before: by its result, by silence of the other machine, or at its limit of time.

### Evidence pointers

tests/unit/localVerify/peerWorksThroughRestart.test.ts. The saved log holds 18 runs of main on another machine and nine runs of a change that were kept over a restart. The new checks run the real service with a made-up second machine, clock and restart: the run of main goes on, nothing is cancelled, its result counts once and empties the saved list of landings that were not tested together; a second restart after the result starts no other run. This is checked with main unmoved and with main moved on meanwhile. A run of main and a run of a change are never taken for each other.

### Seen before

- **Searched:** every place that keeps or gives up a run after a restart, the saved waiting line, the designs of the test line that speak of a restart and of main, the open pull requests and the history of the file.
- **Found:** the saved waiting line has kept the run of main all along; one line gave it up afterwards. The design names no harm as the reason, only that main keeps its own rules.
- **Not a repeat:** the run on the leading machine itself is another place; there main is still started anew.

### Constitution check

One completed run, 113 standards, two possible points, both answered; none led to a change in the code.

- **Was the original failure reproduced before the change and seen to stop afterwards?** Yes, with the real service and an invented second machine, clock and restart. The new cases were run once on the code without the repair, where the run of main is given up and cancelled, and once with it, where it goes on and its result is taken in. Both results stand in this record. It was not tried on the real machines, because that would have cost a complete run of main; the saved log has no such case, and the text says so
- **The simplest robust route is not named in a field of its own.** It is named in words: the one function that already decides about a run after a restart. One line is removed there and one more field is compared. A second way of keeping runs, a new note or a setting was not needed, because the saved waiting line has held the run of main all along

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole program and the tests on 27 December 2026.

**Verdict:** PASS on the code

1. A result taken in after a restart is as good as one without a restart: same commit, same version, same rules, and one unbroken time in charge since it was sent. Anything else gives the run up as before.
2. A run of main can never be taken for a run of a change, nor the other way round. Both ways are tested.
3. The case in which main moves on during the run, and the third start of the server after the result, are the right ones to test.
4. Not beside another change of the same folder, except the one it stands on.

Tier 1. Runtime file: src/localVerify/peer.ts, docs/specs/local-verify-peer-works-through-restart.md, src/data/awareness/local-verify-main-on-peers.md. Test file: tests/unit/localVerify/peerWorksThroughRestart.test.ts.

- **Harm removed.** The complete run of main can take place on another machine. When the leading server restarts meanwhile, it gives that run up and cancels it, and main has to be tested from the beginning. The run of a change is kept in the same situation. The design of the runs of main says that a restart goes on asking for the same attempt; the code does not do that. This was read in the code on 27 December 2026. In the saved log it has not happened yet, because such a run is rare: 18 in the time the log covers. So no loss is counted. The gap opens now, because main is also run to test two landings together, and a lost run leaves them untested for longer.
- **Smallest change.** One line is removed, the one that leaves main out. The checks that already decide about the run of a change now decide about main too, and compare in addition that both are of the same kind.
- **Left out on purpose.** When a run may be kept at all, what is checked when its result comes in, who judges main, the run of main on the leading machine itself, and the number of runs at once are the same.
- **Over-block and under-block.** Over-block: none; nothing new is held or refused. Under-block: none found; the checks at the import are unchanged.
- **Failure.** If the saved entry is not the same as the run that was sent, in kind, commit, base, program or rules, the run is given up as before and main is tested again.
- **Does the server wait?** None is added. A kept run has the same limits of time as before the restart.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads the test line decides this. A run is kept only if no other machine was in charge between the start of the run and now; otherwise it is given up as before.
- **External surfaces.** No setting. The line of the log that says a run was kept now also appears for main, with the number 0. The reason lease-changed:main is no longer written.
- **Rollback.** Revert the commit. Nothing is saved in a new form; older code gives a kept run up, which is safe.
- LIVE: on with the installation. It follows the existing setting that keeps the runs of changes over a restart.

### Seen before

- **Searched:** every place that keeps or gives up a run after a restart, the saved waiting line, the designs of the test line that speak of a restart and of main, the open pull requests and the history of the file.
- **Found:** the saved waiting line has kept the run of main all along; one line gave it up afterwards. The design names no harm as the reason, only that main keeps its own rules.
- **Not a repeat:** the run on the leading machine itself is another place; there main is still started anew.

### Constitution check

One completed run, 113 standards, two possible points, both answered; none led to a change in the code.

- **Was the original failure reproduced before the change and seen to stop afterwards?** Yes, with the real service and an invented second machine, clock and restart. The new cases were run once on the code without the repair, where the run of main is given up and cancelled, and once with it, where it goes on and its result is taken in. Both results stand in this record. It was not tried on the real machines, because that would have cost a complete run of main; the saved log has no such case, and the text says so
- **The simplest robust route is not named in a field of its own.** It is named in words: the one function that already decides about a run after a restart. One line is removed there and one more field is compared. A second way of keeping runs, a new note or a setting was not needed, because the saved waiting line has held the run of main all along

### Framework generality

The change is in the server that runs the tests. It is the same for changes made with claude-code, codex-cli, gemini-cli or another framework.
