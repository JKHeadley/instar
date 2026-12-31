# Side-Effects Review — Group: only tests that need a Mac wait for it, and a new leader keeps the second lane open

**Version / slug:** `group-more-tests-run-at-the-same-time`

**Change class:** correction — corrects: observed: on 30 December 2026 changes in which one single file needed a Mac were tested whole on the one Mac and waited there one after another; main is taken as suspect after each change of the leading server; read in the code: the second test lane then gets nothing — surface: the machine that tests changes before they land and how soon finished changes are tested

1. **Harm, one per member:** (1) A change can be tested on borrowed Linux machines. One changed line for macOS, or one changed test that starts a shell, kept the whole change on the Mac, with all its tests. On 30 December 2026 such changes stood in the line one after another, although nearly all of their tests could have run outside at the same time. (2) When another computer takes the lead, the new leader takes main as suspect until its own check has ended. For that time the code also closed the second test lane, the one that hands the long part of a run to other machines, although the change of the lead says nothing about main. That the lane closes was read in the code and is shown by a test; no lost run is known from it.
2. **Smallest change:** (1) The question whether a change may go outside now answers with the files that need a Mac. One function finds the tests that reach such a file by the import graph that exists, and that list joins the test files which already stay on the Mac. LIVE: with the update. (2) The record of the health of main remembers whether the new leader is the only reason for the suspicion. If so, the second lane goes on as with a healthy main. LIVE: with the update.
3. **Left out:** (1) What a green needs, what happens after a red or a missing answer, which changes stay home as a whole because of their path, private changes, both programs that hand the tests out, and every setting. (2) The suspicion itself, the check of main that ends it, and every rule for the first lane.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Only the tests that need a Mac keep to one | group-more-tests-run-at-the-same-time.md | upgrades/side-effects/more-tests-run-at-the-same-time.eli16.md |
| A new leading server keeps the second lane open | group-more-tests-run-at-the-same-time.md | upgrades/side-effects/more-tests-run-at-the-same-time.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both let more of the tests of a finished change run at the same time, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the split a revert does. For the second lane a revert does.

## Side-effects questions

1. **Over-block:** A test that only names a built file stays on the Mac although it may not need it. The second lane still closes after a failed check of main, and after any second reason for the suspicion.
2. **Under-block:** A test that starts a source for macOS by a name put together from pieces runs outside; a source for which no test is found keeps the whole change home. A fault that came to main while another computer led is found by the check of main, not by the lane.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** What may land is decided by the same result as before; the split decides only where a test runs. The second lane decides nothing about a landing; the check of main stays. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The split changes five source files that the other member does not touch; it is made after the question whether the second lane is open. The second lane asks the record of health; the split of a run asks nothing there.
6. **External surfaces:** None; the log of the machine names the number of test files kept on a Mac; None; one optional field in a record of the test line.
7. **Multi-machine posture:** The machine that joins the change makes the list; an older version keeps such a change home whole, as before. Each computer writes its own record of health; older versions ignore the new field.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the next run keeps such a change home whole; nothing of the split is stored. After a revert older versions ignore the field `newLeaderOnly` in the record of health.

## Framework generality

The machine that tests changes is a program of its own, the same for every agent program. The record of health knows no agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the repair exactly 29 of the 154 cases of the three test files fail, and four more cannot run because they call a function that is new; they are no proof. With it all 3,537 cases of the 140 named files pass on a free Linux machine and a Mac.
- Without the change exactly ten cases fail: nine cannot run without it, because the question they ask is new, and one fails on its assertion, the lane takes no change. With it the two test files pass on Linux, 644 cases, and all 241 test files that touch the changed code pass too.

## 6b. Operator-surface quality

No page for the split. No page for the second lane.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added; the run and the check of main existed. The split adds no loop and no second try. The second lane gets no new loop and no second try.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Only the tests that need a Mac keep to one: 2026-12-27 #5445 "Group: a second change can be tested at the same time, on borrowed Linux machines"; 2026-12-27 #5445 "A second change can be tested at the same time, on borrowed Linux machines"; 2026-12-27 #5468 "Another Mac Runs The Home Tests".
  - A new leading server keeps the second lane open: 2026-12-24 #5135 "A machine that led last comes back as the leader in one start"; 2026-12-28 #5574 "Group: after a restart a machine steps back when another one already leads"; 2026-12-28 #5574 "After a restart a machine steps back when another one already leads".
- **Differs:** Test files that ask for the platform stayed on a Mac before; the list now grows by what the change itself needs there. The suspicion after a change of the lead existed; new is that its reason is remembered.

## Constitution check

Checked for each change by 30 December 2026 (one check for the split; one check for the second lane), every run completed; every point is answered in the member's record: One completed check for the split with four possible points, all answered in its record, One completed check for the second lane, its points answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Only the tests that need a Mac keep to one

- **Harm:** A change can be tested on borrowed Linux machines. One changed line for macOS, or one changed test that starts a shell, kept the whole change on the Mac, with all its tests. On 30 December 2026 such changes stood in the line one after another, although nearly all of their tests could have run outside at the same time.
- **Smallest change:** the question "may this change go outside" now answers with the files that need a Mac, one function finds the tests that reach such a file by the import graph that already exists, and that list joins the test files which already stay on the Mac.
- **Left out on purpose:** what a green needs, what happens after a red or a missing answer, which changes stay home as a whole because of their path, private changes, both programs that hand the tests out, and every setting.

### Summary of the change

landingApart.ts answers with the files that need a Mac. runtimeImportGraph.ts finds the tests that reach them, with the same reader of imports as before. orchestrator.ts makes the list from the joined checkout and gives the change back when it is too long. outsideRun.ts adds the list to the files for the Mac.

### Decision-point inventory

Which tests need a Mac? Facts of the files decide it: the changed places, the imports and the names of started files. No judgment is made and no model is asked.

### 1. Over-block

A test that only names a built file in its code stays on the Mac although it may not need it. That costs a little time on the Mac and no result.

### 2. Under-block

A test that starts a source file by a name put together from pieces runs outside, although the changed place is for macOS. The same test is found when the file is named in one piece, and a source for which no test is found keeps the whole change home.

### 3. Level-of-abstraction fit

Simplest sound route: the run already splits its files in one place, so the new list goes there. A second way to a Mac would have to be kept equal with the first one.

### Framework generality

The machine that tests changes is a program of its own. It is the same for every program a session runs in.

### 4. Signal and authority

No new authority. What may land is decided by the same result as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

The second reader of imports, which decides how a red test is run again, uses the same function for one file and gives the same answers as before. The place in the service that asks by path alone reads the answer as yes or no and is not changed.

### 6. External surfaces

None. The machine that tests changes works in the background; its log names the numbers.

### 7. Multi-machine posture

The machine that joins and judges the change makes the list. The machine for the Mac part receives it in the question it gets today. A machine with an older version keeps such a change home whole, as before.

### 8. Rollback cost

Revert the commit. Nothing is stored, and the next run keeps such a change home whole.

### Conclusion

A change goes out with its Linux tests and keeps the ones that need a Mac, and every file still runs exactly once. To be looked at after the installation: the log line that names the number of test files kept on a Mac, for the first changes that go out this way, and that every one of their test files has exactly one result.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The run ends as before: green when every file has a green result, otherwise the change goes back to be tested whole on the first machine.

### Evidence pointers

tests/unit/localVerify/landingApart.test.ts, tests/unit/localVerify/runtimeImportGraph.test.ts, tests/unit/localVerify/rentalSecondTry.test.ts. To be looked at after the installation: the log line that names the number of test files kept on a Mac, for the first changes that go out this way, and that every one of their test files has exactly one result.

### Seen before

- **Searched:** the function that decides whether a change goes outside, the run that joins both parts, the import graph, and the rule that already names test files for the Mac.
- **Found:** a run outside is already split. The test files that ask for the platform run on a Mac, the others outside, and the two parts count only together.
- **Used again:** that split, the reader of imports with its aliases, and the check that every file has exactly one result.
- **Differs:** the list of files for the Mac gets longer by what the change itself needs there.
- **Honest limit:** imports are read, not run. A test that starts a source file by a name put together from pieces is not found, unless it names the built program or has an import nobody can follow; those two count as reaching everything.

### Constitution check

One completed run on the constitutional record on 30 December 2026 at 11:35 Pacific, 113 standards, 4 possible points, all answered here:

- **A source that no test reaches keeps the whole change home (Judgment Within Floors):** such a change is not stopped. It is tested whole on the Mac, exactly as every change with a place for macOS was before. If no test is found, the likeliest reason is that the search missed one, and then the list for the Mac cannot be trusted. The first version had just such a gap: a source started as a worker was not found.
- **The limit of 550 files (Boundaries Come From Governance):** it is named now, with its reason. The other Mac runs its files one after another, and its program ends a part that takes longer than 24 minutes. By measured time 550 files stay well below that; about a thousand would come close to it and would keep that Mac from its other work. A change above it is tested whole, as before. The number is one constant.
- **Names and imports as evidence (Verify the State, Not Its Symbol):** the places for macOS were already found by reading before this change; new is only which tests belong to them. Doubt goes to the Mac: an import nobody can follow, or the name of the built program, counts as reaching everything. The one case that can be missed is named in the paper.
- **The look after the installation (No Deferrals):** that every file has exactly one result is checked in every run and held by tests, not left for later. Only the number of files in the first real runs is looked at afterwards, as a recorded task of the session that built it.

### Second-pass review

**Reviewer:** Scaling the Test Line, a session that did not write the change, on 30 December 2026.

**Verdict:** PASS

1. The first version was read. One gap was named: a source started as a worker was not found by its imports. It is closed, and a test holds it.
2. A source that no test reaches keeps the whole change home. This rule came from the reading.
3. A name put together from pieces stays the one named limit. The reviewer looked for a real case with a place for macOS and found none.
4. The reason beside the limit of 550 files was corrected after the reading. Words only; no other line changed.
5. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.
6. A later head was read as a difference: one file, the same behaviour. An empty list now stands where the word for "nothing" stood, so the counter of silent error branches reads the file rightly. The verdict holds for it.
7. Every test file that names the test line ran once on this head beside the listed files. Five cases in two of those files skip themselves on that Mac: two when macOS defers a started job, three around the desktop helper. This change touches neither.

Tier 1. Runtime file: src/localVerify/landingApart.ts, src/localVerify/runtimeImportGraph.ts, src/localVerify/orchestrator.ts, src/localVerify/orchestratorSeams.ts, src/localVerify/outsideRun.ts, docs/specs/local-verify-main-on-peer.md, docs/specs/local-verify-main-on-peer.eli16.md. Test file: tests/unit/localVerify/landingApart.test.ts, tests/unit/localVerify/runtimeImportGraph.test.ts, tests/unit/localVerify/rentalSecondTry.test.ts.

- **Harm removed.** A change can be tested on borrowed Linux machines. One changed line for macOS, or one changed test that starts a shell, kept the whole change on the Mac, with all its tests. On 30 December 2026 such changes stood in the line one after another, although nearly all of their tests could have run outside at the same time.
- **Smallest change.** The question "may this change go outside" now answers with the files that need a Mac, one function finds the tests that reach such a file by the import graph that already exists, and that list joins the test files which already stay on the Mac.
- **Left out on purpose.** What a green needs, what happens after a red or a missing answer, which changes stay home as a whole because of their path, private changes, both programs that hand the tests out, and every setting.
- **Over-block and under-block.** No change is refused. A change that keeps too many files on the Mac is tested whole at home, as before.
- **Failure.** Every doubt keeps the work on the Mac: a file that cannot be read counts as reaching every source, and a reading that fails as a whole keeps the change home. A red or missing part never becomes a green.
- **Does the server wait?** The list is made in about a quarter of a minute, once for each run that has a source for macOS.
- **Layer and authority.** No new authority. What may land is decided by the same result as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that joins and judges the change makes the list. The machine for the Mac part receives it in the question it gets today. A machine with an older version keeps such a change home whole, as before.
- **External surfaces.** None. The machine that tests changes works in the background; its log names the numbers.
- **Rollback.** Revert the commit. Nothing is stored, and the next run keeps such a change home whole.
- LIVE: on with the installation

### Seen before

- **Searched:** the function that decides whether a change goes outside, the run that joins both parts, the import graph, and the rule that already names test files for the Mac.
- **Found:** a run outside is already split. The test files that ask for the platform run on a Mac, the others outside, and the two parts count only together.
- **Used again:** that split, the reader of imports with its aliases, and the check that every file has exactly one result.
- **Differs:** the list of files for the Mac gets longer by what the change itself needs there.
- **Honest limit:** imports are read, not run. A test that starts a source file by a name put together from pieces is not found, unless it names the built program or has an import nobody can follow; those two count as reaching everything.

### Constitution check

One completed run on the constitutional record on 30 December 2026 at 11:35 Pacific, 113 standards, 4 possible points, all answered here:

- **A source that no test reaches keeps the whole change home (Judgment Within Floors):** such a change is not stopped. It is tested whole on the Mac, exactly as every change with a place for macOS was before. If no test is found, the likeliest reason is that the search missed one, and then the list for the Mac cannot be trusted. The first version had just such a gap: a source started as a worker was not found.
- **The limit of 550 files (Boundaries Come From Governance):** it is named now, with its reason. The other Mac runs its files one after another, and its program ends a part that takes longer than 24 minutes. By measured time 550 files stay well below that; about a thousand would come close to it and would keep that Mac from its other work. A change above it is tested whole, as before. The number is one constant.
- **Names and imports as evidence (Verify the State, Not Its Symbol):** the places for macOS were already found by reading before this change; new is only which tests belong to them. Doubt goes to the Mac: an import nobody can follow, or the name of the built program, counts as reaching everything. The one case that can be missed is named in the paper.
- **The look after the installation (No Deferrals):** that every file has exactly one result is checked in every run and held by tests, not left for later. Only the number of files in the first real runs is looked at afterwards, as a recorded task of the session that built it.

### Framework generality

The machine that tests changes is a program of its own. It is the same for every program a session runs in.

## Member: A new leading server keeps the second lane open

### Three questions

1. **Harm removed, and how often:** when another of our computers takes the lead, the new leader takes main as suspect until its own check of main has ended. That is a precaution: it has not seen what happened meanwhile. For that time the code also closes the second test lane, the one that hands the long part of a test run to rented machines. The change of the lead says nothing about main, so finished changes would wait for no reason. The suspicion was seen after each change of the lead in the days before this change; that the lane closes with it was read in the code and is shown by a test. No lost run is known from it.
2. **Smallest change:** the record of the health of main remembers whether the new leader is the only reason for the suspicion. If so, the second lane goes on as with a healthy main. One question in the code gives that answer for all seven places of the lane.
3. **Left out on purpose:** the suspicion itself, the check of main that ends it, and every rule for the first lane. A larger change of those rules was looked at and is not built: it would have repaired a stop that the program does not have.

### What is known and what is inferred

- A red that only the leader before saw is not known to the new leader. The first lane goes on in that case today, and now the second one does as well, until the own check of main has spoken. Tests may then run for nothing; the rules for a landing are the same as before.
- An older version that takes the record over does not know the new mark. It ignores it, and the lane is closed as before.
- While the new leader runs its own check of main itself, that check still takes its place on the computer.

### What changes

- `src/localVerify/mainHealth.ts`: the mark, in memory and in the record on disk, and the question for it. It is set only when a different computer led meanwhile and the last word of this one on main was green.
- `src/localVerify/LocalVerifyService.ts`: the one question of the second lane.
- Two test files with new cases.

### 1. Over-block

A suspicion for a second reason closes the lane, also when the first one was only the new leader. That can be stricter than needed.

### 2. Under-block

See the known limits: a red that only the leader before saw.

### 3. Level-of-abstraction fit

In the record of the health of main, which alone knows why main is suspect. The lane only asks.

### 4. Signal vs authority compliance

No new right. See docs/signal-vs-authority.md: the mark decides about the second lane only. Whether a change may land is decided as before, by the same gates.

### 4b. Judgment-point check

None. A fixed rule over facts of the record; without the mark the answer is the stricter one.

### 5. Interactions

The lane keeps its own green result back until the first lane is between two runs. That works under this suspicion too, because all places of the lane share the one question. A red check of main closes the lane at once, so that a repair lands without waiting.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: after a change of the leading server the second lane goes on, unless something was red. Leaving the suspicion out altogether is no way: the new leader really does not know what happened meanwhile. Failure prevented: finished changes wait although nothing is wrong with main. Guard: ten cases, among them a red before and a red after the change of the lead.

### 7. Multi-machine posture
machine-local BY DESIGN: machine-local-justification: hardware-bound-resource, because the record says what this one computer has itself seen of main, and only the leading computer uses it. It was machine-local before, and nothing new is shared.

### Team posture
Who may see: unchanged. Who may act: unchanged. No person takes part in this decision.

### 8. Rollback cost
Revert the commit. One new optional field in `state/local-verify/main-health.json`: `newLeaderOnly`, written only while it is true. It names no person and no machine. Older versions ignore it.

### Seen before

- **Searched:** earlier changes of the second lane and of the health of main, and the log of the changes of the lead
- **Found:** the lane asked for a healthy main from its first version on, when a red was the case in mind; the suspicion after a change of the lead was not looked at
- **Differs:** this separates the two reasons, instead of making the suspicion shorter.

### Constitution check

Run once (30 December 2026, 113 rules checked): two remarks.
- Always a Multi-Machine Entity (Rule 32): kept, and named as a limit. The record of the health of main stood on each computer before this change, and this change shares nothing new and hides nothing. A red that only the leader before saw is unknown to the new one for the rules of the first lane as well. The change opens a lane for tests, not a landing: whether a change may land is decided by the same gates as before, and the new leader's own check of main shows the red.
- Judgment Within Floors (Rule 57): kept. The limit for the age of main without a check is the one that exists already; this change adds none. In that state the lane is closed today in every case, so nothing becomes stricter: the change only does not open it when a second reason for the suspicion is there.

### Second-pass review

**Reviewer:** Ladder Operations (non-author) read all four files: CODE PASS (30 December 2026). The state is changed in one place only, which ends the mark by itself, and the cases start again from the real record. That a red seen only by the earlier leader is not known was accepted as the limit: the first lane starts in that case today as well, and a landing has its own gates.
