# Side-Effects Review — Group: a red test run names its file, and the pairing test keeps no old line

**Version / slug:** `group-red-run-names-file-pairing-test-new-line`

**Change class:** correction — corrects: observed: on 27 December 2026 a full test run was red and its result said only "lane-exit-nonzero:unit:1" with an empty list of failures, although the runner knew the file and the error; on 27 December 2026 a complete test run on another machine turned red in the pairing test alone, although pairing works — surface: the result of a red test run and one test of the pairing between two agents

1. **Harm, one per member:** (1) On 27 December 2026 a full test run was red and its result named no file and no words. The file had to be looked up by hand on the machine that ran it, while a waiting change stood still. (2) A complete test run on another machine turned red in this one test, and that run could not be counted. Under load the test failed in 47 of 120 runs, because the server had closed a kept connection just as the next question went out.
2. **Smallest change:** (1) The runner reads a file it already writes, also for a part that ended red without a failed case, and puts its lines behind the reasons in the result. LIVE: on with the installation. (2) The test asks each question over a new connection: one header.
3. **Left out:** (1) The list of failures stays empty: the rules for a second try read that list, and an error outside the cases is not a failed case. (2) No check is removed or loosened, and nothing in the program changes.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A red test run without a failed test says which file and which error | group-red-run-names-file-pairing-test-new-line.md | upgrades/side-effects/red-run-names-file-pairing-test-new-line.eli16.md |
| The pairing test asks each question on its own connection | group-red-run-names-file-pairing-test-new-line.md | upgrades/side-effects/red-run-names-file-pairing-test-new-line.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets the result of a red test run name the file and the error, and one stops a test from failing on a lost connection, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the reason a revert does. For the test a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** An error that the test program ties to no file still has no name in the result; its words are in the kept failure file, as before. The test no longer uses a kept connection, so it would not notice a server that handles a second question on the same line badly; it was never written to check that.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** A line in a result decides nothing. A test gives no right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The first reason of a red run stays the same, so whoever reads it sees what stood there before; the result still carries at most forty reasons. The other cases of the same file use the same helper and pass.
6. **External surfaces:** The result of a red test run has up to five more lines; One test opens more connections than before.
7. **Multi-machine posture:** The result travels between the machines of the test line as before; the machine that sends it masks and shortens each line. A test holds no state that machines could share.
8. **Rollback cost:** revert the commit, or one member's files. The result names no file again. The test keeps its connection open again.

## Framework generality

The test runner does not depend on a framework. The test does not depend on a framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change but with the new test exactly one case fails, on 27 December 2026. With it, joined with main: 165 test files with 4,218 cases pass, none skipped.
- Under load, thirty runs at a time, on 27 December 2026: without the change 47 of 120 runs were red, each with a lost connection; with it 120 of 120 runs were green. On the Mac mini all 8 cases of the file pass, none skipped.

## 6b. Operator-surface quality

The test runner has no screen. A test has no screen.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The added lines start nothing. The test starts nothing by itself.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The runner wrote the file and the words already, but used them only for files with a failed state. The calls made through another helper already try a lost connection again; this test uses plain calls, and here the cause is removed instead of repeating.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the red run; one run for the pairing test), every run completed; every point is answered in the member's record: One completed run on 27 December 2026 at 10:43 Pacific, three possible points, all answered in the record of the change., One completed run on 27 December 2026, before the test results were in, 113 standards, no finding..

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A red run without a failed case names the file

### Three questions

1. **Harm removed, and how often:** a full test run was red on 27 December 2026 and its result named no file and no words. The file had to be looked up by hand on the machine that ran it, while a waiting change stood still.
2. **Smallest change:** the runner reads a file it already writes, also for a part that ended red without a failed case, and puts its lines behind the reasons in the result. One source file and one test case.
3. **Left out on purpose:** the list of failures stays empty: the rules for a second try read that list, and an error outside the cases is not a failed case.

### What is known and what is inferred

- Known: the test program ties an error outside the cases to the file that was running when it came. If the cause lies in another file, the name points to where it was seen, not to where it began.
- Known: at most five lines for each test program, each at most 400 characters.
- Known: if the causes file is missing or unreadable, the result says what it said before.

### What changes

- `src/localVerify/orchestrator.ts`: for a part that ended red without a failed file, the lines of the causes file are added to the reasons, for example "error-outside-tests:tests/unit/a.test.ts: Unhandled Rejection: ReferenceError: document is not defined". Known forms of secrets are masked before the line is cut.
- `tests/unit/localVerify/orchestrator.test.ts`: one new case.

### 1. Over-block

None: the line is added only when that part is already red by its exit, so a green run stays green.

### 2. Under-block

An error that the test program ties to no file still has no name in the result; its words are in the kept failure file, as before.

### 3. Level-of-abstraction fit

Where the runner already keeps the output of such a part.

### 4. Signal vs authority compliance

None. The lines explain a result; they decide nothing.

### 4b. Judgment-point check

None.

### 5. Interactions

The first reason stays the same, so everything that reads the first reason sees what it saw before. The result still carries at most forty reasons.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change in the app or the dashboard.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: whoever reads a red result sees where to look. Putting the file into the list of failures is out: the rules for a second try would treat it as a failed case. Failure prevented: a red run nobody can place without looking on the other machine. Guard: one test case that fails without the change.

### 7. Multi-machine posture
machine-local BY DESIGN: The result travels between the machines of the test line as before; the machine that sends it masks and shortens each reason. Reason: only one more line of text in a list that exists.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the runner, its reporter, the kept failure file, and the readers of the reasons
- **Found:** the reporter already writes the file and the words; the runner used them only for files with a failed state
- **Differs:** the same lines now also reach the result of a run that is red without a failed file.

### Constitution check

One run of the constitution check on this text, 27 December 2026, 10:43, completed, three possible violations named. (1) Judgment Within Floors: the limits of five lines, 400 characters and forty reasons. Kept: the forty reasons are the limit that exists; the other two only shorten a hint, and the reporter's own file with every line stays in the kept run. (2) Never Silently Cut the Data a Decision Depends On: kept, because nothing is decided by these lines; they tell a reader where to look, and the full file stays beside the run. (3) Verify the State, Not Its Symbol: an unreadable report could hide a failed case. It cannot get this line: a lane without a report gets the reason "report missing", and the line is added only behind the reason that is given when the report is there and shows no failed case.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), verdict PASS on the code, by reading. 2026-12-27. Checked: no reader of the reasons decides differently because of the added line; the repeat rules read the list of failures and the first reason, and both stay; the text is masked before it leaves the machine. Note named by the reader: the audit line keeps twenty reasons, so with very many reasons in front the new line could be cut off there.

## Member: The pairing test opens a new connection for every question

### What this change holds

Harm. A complete test run on another machine turned red in this one test, and that run could not be counted. Under load the test failed in 47 of 120 runs.
Smallest change. The test asks each question over a new connection: one header.
Left out. No check is removed or loosened, and nothing in the program changes.

### Decision points

None. Tests decide nothing in the running program.

### Over-block and under-block

The test no longer uses a kept connection, so it would not notice if the server handled a second question on the same line badly. It was never written to check that.

### Failure modes

The new header could hide a real fault of kept connections between two agents. The test asked from the same program the servers run in, so it never showed how two separate agents behave.

### Self-action

None.

### Class-Closure Declaration

`unbounded-self-action`: n/a, only a test changes and no action is added.

### Signal vs authority

Unchanged. No check and no permission of the program changes; only a test.

### Multi-machine posture

machine-local BY DESIGN: the change is a test and holds no state that machines could share. Only a test changes, so no migration is needed.

### Team posture

There is no new permission.

### Rollback cost

Take the commit back. Nothing is stored.

### Seen before

- **Searched:** the 366 test files that make such calls, the record of the test line since 4 December, and the helpers for tests.
- **Found:** the calls made through supertest already have a retry for this (`tests/setup/supertest-connect-retry.ts`); this test uses fetch.
- **Differs:** no retry is added here, because a retry could also hide a real failure. The cause is removed.

### Constitutional review

One run on 27 December 2026, before the test results were in: 113 standards, no finding.

### Second-pass review

**simplestRobustRoute** Outcome: the test fails only when pairing fails. Failure prevented: a complete run thrown away for a lost question. Simpler route: repeating the test when it fails would be no smaller and would hide real faults. Guard: 120 runs under the load that made it fail before.

**Reviewer:** Ladder Operations read head 033f9b4a and its evidence without having written it: one header in one test, no check loosened. PASS on 033f9b4a.
