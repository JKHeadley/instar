# Side-Effects Review — Group: a hung browser copy or a slow program start no longer spoils a run

**Version / slug:** `group-test-runs-survive-a-hung-copy-and-a-slow-start`

**Change class:** correction — corrects: observed: On 31 December 2026 a full test run was red although no case in it had failed.; On 31 December 2026 three cases of one test file failed in a full run and passed only at the second try. — surface: the test line and three test files

1. **Harm, one per member:** (1) One Chrome is started before the browser tests and closed again. It had split off a copy of itself and hung. Our code ended the browser, but the copy kept its private folder, so the test file stopped before its first case and the whole run had to be repeated. (2) Some tests start a small stand-in program. Two files gave it only 10 seconds and the Windows check gave PowerShell 6, less than the shared setup allows. On a busy computer that was too short, and a case failed without a fault.
2. **Smallest change:** (1) Whatever still uses that private folder two seconds after the browser was closed is ended, and then the folder is looked at again. LIVE: after the installation, because the test line knows the setup file by its fingerprint; then the first full test run in which such a copy is left behind is looked at. (2) The two files use the 20 seconds of the shared setup, and the Windows check waits 20 seconds as well and names the reason when a start fails. LIVE: with the landing, in the next full run; nothing of it is installed.
3. **Left out:** (1) No second try of that first start, and no change to the part of the program that closes a browser outside of tests, where no harm is known. (2) No second try inside the tests, and no change to how long the product itself waits for a program.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A hanging copy of the test browser no longer stops a test run | group-test-runs-survive-a-hung-copy-and-a-slow-start.md | upgrades/side-effects/test-runs-survive-a-hung-copy-and-a-slow-start.eli16.md |
| Three tests give a program start enough time | group-test-runs-survive-a-hung-copy-and-a-slow-start.md | upgrades/side-effects/test-runs-survive-a-hung-copy-and-a-slow-start.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both remove a red test run that had no fault in the program, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the browser setup no setting is added. For the program starts no setting is added.

## Side-effects questions

1. **Over-block:** None. Only programs that name the private folder of this very start are ended. None. No case is gone and no comparison is changed.
2. **Under-block:** A copy that cannot be ended still stops the file, as before. Why Chrome hangs is not known, and this change does not prevent it. That the short limit caused the two red Windows jobs fits their log but is not proven. If it happens again, the log names the reason.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only programs of the same user that name the private folder of this start are ended. The program starts give no permission. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The test line knows the setup file by its fingerprint, and the new fingerprint is part of the change. Both changes touch tests only at different places; no file is in both.
6. **External surfaces:** None for the browser setup; None for the program starts.
7. **Multi-machine posture:** Only programs on the computer that runs the test are looked at. The program starts concern the computer that runs the test.
8. **Rollback cost:** revert the commit, or one member's files. After a revert a hanging copy stops the test file again. Nothing is stored. After a revert the shorter limits of the tests are back. Nothing is stored.

## Framework generality

The browser setup belongs to the tests and is the same for every engine. The program starts belong to the tests and are the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- With the new cases on the old setup exactly two cases fail. With it 48 unit, 44 integration and 8 end-to-end cases of the browser files pass on a Mac, and three more are skipped there by name.
- With the new case and the old Windows check exactly that one case fails. With it all 67 cases of the three test files pass on Linux, and all 18892 cases of the 112 tests that read whole folders.

## 6b. Operator-surface quality

No page changes for the browser setup. No page changes for the program starts.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The browser setup looks again until the deadline of that one start, at most 20 seconds, and adds no timer. The program starts add no repeat; a hanging program is noticed after 20 seconds.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A hanging copy of the test browser no longer stops a test run: 2026-12-24 #5056 "The engine pre-tool adapter test gives one guard run 30 seconds"; 2026-12-30 #5723 "A late answer stays late in the test of the session start"; 2026-12-22 #4978 "Test cleanup waits for the programs it killed".
  - Three tests give a program start enough time: 2026-12-23 #5017 "Two tests wait long enough for their stand-in program to start"; 2026-12-24 #5069 "Two tests give a slow start more time"; 2026-12-24 #5112 "The Windows package check gets a free port and a second answer".
- **Differs:** The setup looked for leftovers already but only looked; now it ends them. Other program starts in tests have had 20 seconds already; these three had a shorter limit of their own.

## Constitution check

Checked for each change by 31 December 2026 (one check for the browser setup; one check for the program starts), every run completed; every point is answered in the member's record: One completed check for the browser setup with three remarks, all answered in the record, One completed check for the program starts with two remarks, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A hanging copy of the test browser no longer stops a test run

### Three questions

1. **Harm removed, and how often:** on 31 December 2026 a full test run was red after 30 minutes although no case in it had failed. A Chrome that is started once before the browser tests split off a copy of itself and hung. Our code ended the browser. The copy stayed for another 19 minutes and kept the private folder of that browser, so the test file stopped before its first case. The run had to be repeated.
2. **Smallest change:** after that first browser has been closed, whatever still uses its own private folder gets two seconds to go and is then ended. Then the folder is looked at again.
3. **Left out on purpose:** - A second try of the first start. The browser had already been given up when the file stopped; only the copy was in the way.
- The same gap in the part of the program that closes a browser outside of tests. No harm from it is known.

### What is known and what is inferred

- Why Chrome hangs at such a start is not known. This change does not prevent it.
- If the browser itself cannot be closed, or if the list of running programs cannot be read, the file still stops, as before.
- If the start has used all of its time and closing was slow too, about one second is left for ending the copy. It may then be too late, and the file stops, as before.

### What changes

- **The test setup** (`tests/setup/browserLane.ts`): the last look, which asks whether a program still uses the private folder, now ends such a program once two seconds have passed. It looks again until the folder is free or the time is up.
- **The test line** (`src/localVerify/orchestrator.ts`): it knows this setup file by its fingerprint. The fingerprint is the new one.

### 1. Over-block

None.

### 2. Under-block

A copy that cannot be ended either still stops the file, as before.

### 3. Level-of-abstraction fit

In the shared test setup, at the one point that already looks for leftovers of this browser.

### 4. Signal vs authority compliance

No permission is touched. Only programs of the same user are ended, and only those that name the private folder this very start has just made.

### 4b. Judgment-point check

None. The new time limit of two seconds is an invariant: it only decides how long a program that belongs to nobody any more may take to leave by itself. Measure: the whole cleanup has 20 seconds, and in the case seen 40 of the 90 seconds of the first start were used.

### 5. Interactions

The change to the retry rule of the test line that is to land before this one edits the same file at another place. Joined, both stand, and the fingerprint fits the setup file.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
unbounded-self-action: bounded. Programs are ended only at the end of the first start of a browser in a test file, only if they use the private folder of that start, and only until the deadline of that start.

### Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a red run without a fault in the program is repaired at its cause in the test setup, not only repeated. Required outcome: a copy that hangs does not stop the test file. Failure prevented: a full run that is repeated for nothing. Guard: programs are found by the exact private folder, never by the name of the program, and one that uses a folder with a longer name lives on; a new case with real processes shows both.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: it is about programs on the computer that runs the test.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the kept records of earlier full runs for a test browser left over at the end, the history of the shared browser setup, and the system record of the computer around the start
- **Nearest record:** the landed change that starts one browser before the first case
- **Found:** it ends the browser and looks whether its folder is free, but it only looks
- **Differs:** what is left over is now ended

### Constitution check

One run was completed on 31 December 2026, 16:52, with 113 standards checked. Three remarks:

- **Judgment Within Floors:** kept. At this moment the browser has been closed and its folder is thrown away next, so a leftover that is ended after two seconds loses nothing. If it is not ended, the whole test file stops. That was seen on 31 December 2026: the leftover was still there after 19 minutes.
- **Verify the State, Not Its Symbol:** kept. The folder gets a new, random name at every start and is known only to this start. A program that names it uses it. The new test uses a plain program on purpose, and a second one with a longer folder name that must live on.
- **No Unbounded Loops:** kept. The loop ends at the deadline of this one start, at most 20 seconds of cleanup, and is not started again. Asking again is what ends a copy that appears late.

No line of the change was altered after the run.

### Second-pass review

**Reviewer:** Reader: Scaling the Test Line, a session that did not write this change. PASS on the code, 31 December 2026, on head 6d0f39ac; the whole difference was read. The reader found that only programs naming the private folder of this very start are ended, and only after the browser itself is confirmed closed; that the file stops as before when closing fails or the list of programs cannot be read; and that the new fingerprint is the one of the file. The one wish of the reader, more time for the new case on a busy computer, is built in at the present head: longer limits in that case, nothing else.

## Member: Three tests give a program start enough time

### Three questions

1. **Harm removed, and how often:** on 31 December 2026 three cases of one test file failed in a full test run and passed only at the second try. They start a small stand-in program and gave it 10 seconds to answer; the computer was busy and needed more. The Windows package job was red twice, on 28 and 30 December 2026: it gives PowerShell 6 seconds. The time in its log fits that limit. This is possible, not proven, because the job did not say why the start failed.
2. **Smallest change:** the shared test setup already gives such a start 20 seconds. Two test files cut it to 10; those lines are gone. The Windows check now gives 20 seconds too, and names the reason when the start fails.
3. **Left out on purpose:** a second try inside the tests, and the product itself: how long it waits for a program is unchanged.

### What is known and what is inferred

- A program that really hangs is noticed later than before: after 20 seconds instead of 10 or 6.
- If the Windows job fails again in this way, more time was not the whole answer. Then the log names the reason.

### What changes

- **The reviewer test** (`tests/unit/crossModelReviewer-piece3.test.ts`) keeps the 20 seconds of the shared setup, and its stand-in programs come from the shared helper, which avoids the check macOS makes at the first start of every new file.
- **The proposal test** (`tests/unit/feedback-readiness-authority-proposal.test.ts`) keeps the 20 seconds too.
- **The Windows check** (`tests/e2e/windows-desktop-local-transport-smoke.mjs`) waits up to 20 seconds. When the start fails, its message holds the error code or the exit number and everything the program wrote about its error.
- **One new case** (`tests/unit/windows-desktop-smoke-probe.test.ts`) checks that the reason is named.

### 1. Over-block

None.

### 2. Under-block

None. No case is gone and no comparison is changed.

### 3. Level-of-abstraction fit

In the test files, at the places that set the limit.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None. The limit of 20 seconds is an invariant: it only ends a test program that hangs. Measure: in the run of 31 December 2026 the start needed more than 10 seconds three times; other tests of this kind have used 20 seconds since December.

### 5. Interactions

None.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
unbounded-self-action: none. No restart, repeat, notice or message is added to the product.

### Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a test that fails without a fault in the product is repaired, not only repeated. Required outcome: a slow start of a stand-in program does not turn a run red. Failure prevented: a full run or a package job that has to be repeated for nothing. Guard: a program that hangs still fails the case, and the Windows check says why.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every test that sets this limit itself, and the earlier repairs of the Windows package job
- **Nearest record:** the landed change that gave the Windows check a free port and a second answer, and the one that gave other program starts 20 seconds
- **Found:** the second answer helps only when the companion program answers too late, not when PowerShell itself starts slowly
- **Differs:** the start itself now has room, and a failure is named

### Constitution check

One run was completed on 31 December 2026, 17:06, with 113 standards checked. Two remarks:

- **Judgment Within Floors:** kept. The limit belongs to a stand-in program of a test and to one check on a build computer; nobody waits for it but the test. It only has to be longer than a slow start. With starts slowed to 12 seconds all cases pass. A healthy start of more than 20 seconds would fail the case, and then the Windows check names the time limit as the reason.
- **Never Silently Cut the Data a Decision Depends On:** right, and taken. The message no longer cuts the error text; it holds all the program wrote about its error.

Only that one expression changed after the run.

### Second-pass review

**Reviewer:** Reader: Scaling the Test Line, a session that did not write this change. CODE PASS, 31 December 2026; the whole difference was read, and the same lines stand on the base of this request. The reader found that the two test files fall back to the limit of the shared setup; that the Windows check ends at its first failed start, so the 20 seconds cannot add up; and that the error text holds no secret.
