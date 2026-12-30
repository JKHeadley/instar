# Side-Effects Review — Group: own records count once, readers that only watched are retired, tests pick free ports

**Version / slug:** `group-a-computer-counts-its-notes-once-and-small-corrections`

**Change class:** correction — corrects: observed: on 29 December 2026 the reading of these records showed that a computer counts its own newest ones twice, so a rule that waits for three looks acted after two; a set of model readers without an owner or a day was on its way to every agent, although a reading of their findings showed that they were seldom right about what mattered; on 29 December 2026 a full test run failed at two cases that have nothing to do with the change it tested — surface: when an agent asks its model again about a project whose evidence could not be read and the list of features on their way to every agent and the test run before a change is published

1. **Harm, one per member:** (1) When an agent judges whether a project waits for the right thing, it read its own newest records twice: once from its own file and once more together with the records of the other computers. The rule that the model is asked once after three looks without readable evidence was therefore reached after two. (2) The list of features kept a set of model readers on the way to every agent. They read the closing text of a working session, only watched, and nobody owned them or had a day to judge them. They were seldom right about what mattered, while every reading cost model calls. (3) On 29 December 2026 a full test run failed at two cases that have nothing to do with the change it tested. Both open a port, close it and expect that nobody listens there. Another program may have been given that port a moment later; this is possible, but it is not proven for these two failures.
2. **Smallest change:** (1) After a complete read of the own file, only the records of the other computers are added. The same holds for the reading behind the project page. LIVE: on with the installation. (2) One entry says "retire" instead of "ladder" and gives the reason. The one test that lists what each entry is asked for says the same. LIVE: on with the installation. (3) The test files that work this way take the port from the existing helper, whose ports lie below the range macOS and Linux give to every program by default. No case less, no check weaker, no time limit changed. LIVE: tests only.
3. **Left out:** (1) If the own file could not be read in full, the newest own records still come from the second reader and the result stays marked as incomplete. The overview of the Chief of Staff reads its own records in a similar way and is not changed here. (2) The readers in the program and the setting of every agent. An agent that switched them on keeps them. Taking the code out would be a change of its own. (3) The program itself, which judged the answer rightly. One fixed low port for all of them: fetch refuses such a port before it knocks.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A computer counts its own records once when it judges a project | group-a-computer-counts-its-notes-once-and-small-corrections.md | upgrades/side-effects/a-computer-counts-its-notes-once-and-small-corrections.eli16.md |
| A reader that only watched is taken off the way to every agent | group-a-computer-counts-its-notes-once-and-small-corrections.md | upgrades/side-effects/a-computer-counts-its-notes-once-and-small-corrections.eli16.md |
| Tests knock where nobody can listen | group-a-computer-counts-its-notes-once-and-small-corrections.md | upgrades/side-effects/a-computer-counts-its-notes-once-and-small-corrections.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all are small, share no file and stand on the same release, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the records a revert does. For the list a revert does. For the tests a revert does.

## Side-effects questions

1. **Over-block:** The model is asked one look later than before when the evidence stays unreadable. That is what the rule says. The list refuses nothing. No test refuses more than before.
2. **Under-block:** None new for the records. A look that is in the file counts. The readers only watched and never stopped anything. A computer whose own range of ports was set lower by hand works as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The rule about three looks and its number stay as they are. The list gives no authority. No authority in tests. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The rules that take the newest record of a kind see the same as before, because the second copy was the same record. Other changes to the same list touch other entries. The message check is not touched. The helper and its range are older than this change.
6. **External surfaces:** None for the records: the project page shows the same; The maturation page and the weekly look at open features read this entry; None for the tests: no product code changes.
7. **Multi-machine posture:** Each computer takes its own records from its own file and those of the others from their copies. The list is the same on every computer and keeps no state. The tests run on one computer.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the newest own records count twice again; the records stay as they are. After a revert the entry stands on its way to every agent again. After a revert the tests pick ports the system also hands out.

## Framework generality

The records belong to the server and are read the same way for every agent program. The entry concerns every agent program alike. The tests concern no agent program in particular.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The notes: without the repair but with the new test, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52630266065) on 29 December 2026: 44 of 45 cases of the test file pass and exactly one fails. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52632885418) and the Mac mini on 29 December 2026: all 2303 cases of the 170 named files pass (2020 unit, 193 integration, 90 end to end), 10 more are switched off in main itself, before this change.
- The switch: without the repair but with the new test, joined with main, on a Linux machine on 29 December 2026: 40 of 41 cases of the test file pass and exactly one fails. With the repair, joined with main, on the Mac mini on 29 December 2026: all 1092 cases of the 41 named files pass (1028 unit, 36 integration, 28 end to end), none skipped.
- The tests: on 29 December 2026, joined with that day's main branch, on a free Linux machine of GitHub: 30 files with 406 cases, every changed test file and its neighbours, none failed; the same files are green on a Mac, 406 cases, and the change's own list is green on a Mac: 46 files with 610 cases. Tests only, so there is no counter proof without the change.

## 6b. Operator-surface quality

The project page is unchanged. The maturation page shows another word at one entry. No page for the tests.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added; the model is asked one look later than before. The look at a project keeps its pace. The list starts nothing. The tests add no loop.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The second reader brought the own newest records along again. The entry had no owner and no day. The helper existed; these files did not use it yet.

## Constitution check

Checked for each change by 29 December 2026 (one check for the records; two checks for the list; one check for the tests), every run completed; every point is answered in the member's record: One completed check for the records, answered in its record, Two completed checks for the list against 113 standards with the same one point, answered in its record, One completed check for the tests with one remark, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A computer counts its own records once when it judges a project

- **Harm:** when an agent judges whether a project waits for the right thing, it read its own newest records twice: once from its own file and once more together with the records of the other computers. The rule “after three looks that could not read the evidence, ask the model once” counts records, so it was reached after two looks. Found on 29 December 2026 while the reading of these records was reviewed, and repeated with invented records: two looks were counted as four. A wrong decision that came from it has not been seen.
- **Smallest change:** after a complete read of the own file, only the records of the other computers are added. The same holds for the reading behind the project page.
- **Left out on purpose:** if the own file could not be read in full, the newest own records still come from the second reader, as before, and the result stays marked as incomplete. The overview of the Chief of Staff reads its own records in a similar way. It is not changed here, and nobody has checked yet whether anything is counted there.

### Summary of the change

ProjectMomentumUnion.ts asks the reader for the other computers only when the own read was complete. ChiefOfStaffDashboardJournal.ts gives its second reader only the files of the other computers.

### Decision-point inventory

After how many unreadable looks the model is asked.

### 1. Over-block

The model is asked one look later than before when the evidence stays unreadable. That is what the rule says.

### 2. Under-block

None new. A look that is in the file counts.

### 3. Level-of-abstraction fit

Simplest sound route: the records are joined in one place, so the double is taken out there and not in each rule that counts.

### Framework generality

No framework difference. The records belong to the server and are read the same way for claude-code, codex-cli, gemini-cli and every other framework.

### 4. Signal and authority

It gives no new authority. The rule and its number stay as they are. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The rules that take the newest record of a kind see the same as before, because the second copy was the same record. Only a rule that counts sees a difference.

### 6. External surfaces

None. The project page shows the same.

### 7. Multi-machine posture

Each computer takes its own records from its own file and those of the others from their copies. With one computer there are no copies, and its own file is enough.

### 8. Rollback cost

Reverting the commit brings the double reading back. The records stay as they are.

### Conclusion

The rule about three looks now counts three looks. The builder looks within three days after the installation: in the records of the judge, a question to the model that follows unreadable looks has three of them before it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored, and no record is changed.

### Evidence pointers

tests/unit/MomentumJudgeService.test.ts, tests/unit/project-momentum-wiring.test.ts. The builder looks within three days after the installation: in the records of the judge, a question to the model that follows unreadable looks has three of them before it.

### Seen before

- **Three looks are three looks:** the model is asked after the third look that could not read the evidence, no longer after the second.
- **Looks of other computers** still count.
- **A partial read** of the own file keeps its newest records and stays marked as incomplete.
- **Unchanged:** which project is late, what it waits for and what is asked of the owner. This was compared on a copy of real records, in counts only.
- **What the owner has to do:** nothing.

### Constitution check

One completed run on 29 December 2026 at 14:19 Pacific, 113 standards, two possible points, both answered. The second one changed this record.

- **Is “three looks” a fixed number instead of a judgment (Judgment Within Floors)?** The rule is older than this change and stays as it is. It only holds while nothing of the evidence can be read. As soon as one source can be read, the model is asked at the next look, whatever the count says, so new evidence never waits for it. The change takes out a double count and adds no stop: the agent is not held and nobody is asked. Whether the number itself is needed is a question for the owner of that rule, and it was passed on.
- **Is the check after the installation left open (No Deferrals)?** It has an owner and a day now: the builder of this change looks within three days after the installation, and the look stands in the list of owed checks.

### Second-pass review

**Reviewer:** Another builder session of the same agent, not the author.

**Verdict:** CODE PASS on 29 December 2026, read on 590ab9e8416b42b7f7db986420e3aee137bc10be, and carried over to 8156fb978d4c456a5e7a4555241f82024454d10a, where only a test changed. The reader ran no tests and no type check.

1. A first form dropped the newest own records when the own file could not be read in full. The reader named it, and this form keeps them, with a case of its own.
2. The author compared both forms on a copy of real records, in counts only: the lateness of projects, their waits, the marks of life, the coverage, the list of projects, the spend and the questions to the owner came out equal.
3. That no rule needs the second copy was checked by reading, not by a run.

Tier 1. Runtime file: src/core/ProjectMomentumUnion.ts, src/core/ChiefOfStaffDashboardJournal.ts. Test file: tests/unit/MomentumJudgeService.test.ts, tests/unit/project-momentum-wiring.test.ts.

- **Harm removed.** When an agent judges whether a project waits for the right thing, it read its own newest records twice: once from its own file and once more together with the records of the other computers. The rule “after three looks that could not read the evidence, ask the model once” counts records, so it was reached after two looks. Found on 29 December 2026 while the reading of these records was reviewed, and repeated with invented records: two looks were counted as four. A wrong decision that came from it has not been seen.
- **Smallest change.** After a complete read of the own file, only the records of the other computers are added. The same holds for the reading behind the project page.
- **Left out on purpose.** If the own file could not be read in full, the newest own records still come from the second reader, as before, and the result stays marked as incomplete. The overview of the Chief of Staff reads its own records in a similar way. It is not changed here, and nobody has checked yet whether anything is counted there.
- **Over-block and under-block.** Over-block and under-block: when the model is asked about evidence that could not be read.
- **Failure.** If the own file cannot be read in full, the result is incomplete, as before, and nobody takes it for the whole truth.
- **Does the server wait?** Nobody waits longer. A complete read does one reading less.
- **Layer and authority.** It gives no new authority. The rule and its number stay as they are. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer takes its own records from its own file and those of the others from their copies. With one computer there are no copies, and its own file is enough.
- **External surfaces.** None. The project page shows the same.
- **Rollback.** Reverting the commit brings the double reading back. The records stay as they are.
- LIVE: on with the installation

### Seen before

- **Three looks are three looks:** the model is asked after the third look that could not read the evidence, no longer after the second.
- **Looks of other computers** still count.
- **A partial read** of the own file keeps its newest records and stays marked as incomplete.
- **Unchanged:** which project is late, what it waits for and what is asked of the owner. This was compared on a copy of real records, in counts only.
- **What the owner has to do:** nothing.

### Constitution check

One completed run on 29 December 2026 at 14:19 Pacific, 113 standards, two possible points, both answered. The second one changed this record.

- **Is “three looks” a fixed number instead of a judgment (Judgment Within Floors)?** The rule is older than this change and stays as it is. It only holds while nothing of the evidence can be read. As soon as one source can be read, the model is asked at the next look, whatever the count says, so new evidence never waits for it. The change takes out a double count and adds no stop: the agent is not held and nobody is asked. Whether the number itself is needed is a question for the owner of that rule, and it was passed on.
- **Is the check after the installation left open (No Deferrals)?** It has an owner and a day now: the builder of this change looks within three days after the installation, and the look stands in the list of owed checks.

### Framework generality

No framework difference. The records belong to the server and are read the same way for claude-code, codex-cli, gemini-cli and every other framework.

## Member: A reader that only watched is taken off the way to every agent

- **Harm:** The list of features kept a set of model readers on the way to every agent. They read the closing text of a working session, only watched, and nobody owned them or had a day to judge them. A reading of their findings showed that they were seldom right about what mattered, while every reading cost model calls.
- **Smallest change:** one entry says "retire" instead of "ladder" and gives the reason and where the aim behind it goes on. The one test that lists what each entry is asked for says the same. This is the simplest way: nothing is built, and a step that would have brought the readers to every agent is gone.
- **Left out on purpose:** the readers in the program and every agent's own setting. An agent that switched them on keeps them. Taking the code out would be a change of its own. The list itself knows "retire" as one of the ways a feature may end: it stands there with its reason and a tracked promise until the code is gone, so nobody loses sight of it.

### Summary of the change

One entry in the list of features goes from "ladder" to "retire", with reason and reference.

### Decision-point inventory

None is added or changed.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

None. The readers only watched and never stopped anything.

### 3. Level-of-abstraction fit

Simplest sound route: the one list that says what becomes of a feature.

### Framework generality

The entry concerns every agent program alike. It names no model.

### 4. Signal and authority

None is added. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Other changes to the same list touch other entries. The message check is not touched.

### 6. External surfaces

The entry responseReview in src/data/feature-ladders.json, which the maturation page and the weekly look at open features read.

### 7. Multi-machine posture

One entry of a list that is the same on every computer. It keeps no state.

### 8. Rollback cost

Revert the commit.

### Conclusion

Readers that watched the wrong text without an owner are no longer planned for every agent. The aim stays open at the message check. The changed line of the test fails on the old list and passes on the new one.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, start or repeat is added.

### Evidence pointers

tests/unit/maturation-registered-features.test.ts. The changed line of the test fails on the old list and passes on the new one.

### Seen before

- **Searched:** the list of features, the program that reads it, and the test that holds what each entry asks for.
- **Found:** one entry and one line of a test.
- **Whose wish stands behind it:** the owner asked that what an agent writes is checked before it is sent, by several readers whose advice the agent may accept or refuse with a reason. That aim stays open and belongs to the message check, which reads the message itself and before it goes out. These readers looked at another text, after the work.

### Constitution check

The check was completed twice on this record on 29 December 2026, each time against 113 standards. Each run named one point, the same one.

- **A feature that is still in the program leaves the way to every agent.** Kept. The rule wants no feature to rest without an end. "To be retired" is one of the ends the list knows, with a reason and an open promise beside it, so the entry stays in sight until the code is gone. What the rule warns of is what stood there before: readers without an owner and without a day. After the first run the record says this plainly. Nothing here stops or slows an agent.

**Simplest route.** One entry and one line of its test. Taking the code out in the same step would touch many more files for no gain today.

### Second-pass review

**Reviewer:** Project Momentum, a session that did not write the change and keeps the list of open features, read the whole difference on 29 December 2026 (c41d1503).

**Verdict:** PASS on the code

1. Of all entries of the list, only this one differs.
2. The program that reads the list accepts it whole.
3. The head with the failing test changes only what the test expects; the finished head has the same test.
4. The promise named in the entry is open. The entry says "to be retired"; it switches nothing off.
5. This is a reading, not a run. The runs are named above.

Tier 1. Runtime file: src/data/feature-ladders.json, tests/unit/maturation-registered-features.test.ts. Test file: tests/unit/maturation-registered-features.test.ts.

- **Harm removed.** The list of features kept a set of model readers on the way to every agent. They read the closing text of a working session, only watched, and nobody owned them or had a day to judge them. A reading of their findings showed that they were seldom right about what mattered, while every reading cost model calls.
- **Smallest change.** One entry says "retire" instead of "ladder" and gives the reason and where the aim behind it goes on. The one test that lists what each entry is asked for says the same. This is the simplest way: nothing is built, and a step that would have brought the readers to every agent is gone.
- **Left out on purpose.** The readers in the program and every agent's own setting. An agent that switched them on keeps them. Taking the code out would be a change of its own. The list itself knows "retire" as one of the ways a feature may end: it stands there with its reason and a tracked promise until the code is gone, so nobody loses sight of it.
- **Over-block and under-block.** None. The entry decides nothing about a message or an act.
- **Failure.** If the entry were unreadable, the program that reads the list refuses it in its own test.
- **Does the server wait?** None.
- **Layer and authority.** None is added. See docs/signal-vs-authority.md.
- **Multi-machine posture.** One entry of a list that is the same on every computer. It keeps no state.
- **External surfaces.** The entry responseReview in src/data/feature-ladders.json, which the maturation page and the weekly look at open features read.
- **Rollback.** Revert the commit.
- LIVE: with its landing; the list is read at the next start

### Seen before

- **Searched:** the list of features, the program that reads it, and the test that holds what each entry asks for.
- **Found:** one entry and one line of a test.
- **Whose wish stands behind it:** the owner asked that what an agent writes is checked before it is sent, by several readers whose advice the agent may accept or refuse with a reason. That aim stays open and belongs to the message check, which reads the message itself and before it goes out. These readers looked at another text, after the work.

### Constitution check

The check was completed twice on this record on 29 December 2026, each time against 113 standards. Each run named one point, the same one.

- **A feature that is still in the program leaves the way to every agent.** Kept. The rule wants no feature to rest without an end. "To be retired" is one of the ends the list knows, with a reason and an open promise beside it, so the entry stays in sight until the code is gone. What the rule warns of is what stood there before: readers without an owner and without a day. After the first run the record says this plainly. Nothing here stops or slows an agent.

**Simplest route.** One entry and one line of its test. Taking the code out in the same step would touch many more files for no gain today.

### Framework generality

The entry concerns every agent program alike. It names no model.

## Member: Tests knock where nobody can listen

### Three questions

1. **Harm removed, and how often:** on 29 December 2026 a full test run on a rented computer failed at two cases that have nothing to do with the change it tested. Both open a port, close it and expect that nobody listens there. Another program may have been given that port a moment later; this is possible and was measured beside full runs, but it is not proven for these two failures.
2. **Smallest change:** eleven test files that work this way take the port from the existing helper `tests/helpers/freePort.ts`, whose ports lie below the range macOS and Linux give to every program by default. No case less, no check weaker, no time limit changed.
3. **Left out on purpose:** the program itself, which judged the answer rightly. One fixed low port for all of them: fetch refuses such a port before it knocks, so several of these tests would see another error.

### What is known and what is inferred

- A measurement of 29 December 2026 knocked again and again on ports just closed: beside full test runs some knocks were answered, on a computer at rest none.
- Known: one case, a reply that meets a server going down during its start, closes its own port for a second and a half and opens it again. It needed a second try on 28 December 2026. That another program had its port is likely, but not measured.

### What changes

- Ten test files, the shared harness of the job script tests and one more file that took its port from it ask the helper for a port, where they opened and closed one of the system before. Seven own copies of that code are gone.
- `tests/helpers/freePort.ts`: its comment names this second use.

### 1. Over-block

None. A port where somebody listens is still tested as before.

### 2. Under-block

A program that opens exactly the chosen port on purpose would still disturb a case. Below that range this happens only to programs that ask for that very number. A computer whose range was set lower by hand would lose the advantage, and the cases would be as before.

### 3. Level-of-abstraction fit

In the tests that need a port without a listener.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The helper is used by other tests already and never gives the same port twice within one test file.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: these cases fail only when the program judges a silent port wrongly. A second try is out: it hides the cause. Failure prevented: a failed full run beside a change that has nothing to do with it. Guard: the helper, which stays below the range macOS and Linux use by default.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every test that opens a port of the system, closes it and uses its number afterwards; the landed changes to the helper
- **Found:** the helper was there, and three cases of the port lookup were moved to it on 28 December 2026. Eleven files were left
- **Differs:** that change repaired the cases that had failed. This one takes every place the search found.

### Constitution check

The check was run once, on 29 December 2026 at 15:45, and it completed, with one remark: the range of the ports is fixed, and a computer whose own range was set lower by hand would not profit. ANSWER: the boundary comes from outside. It is the lowest port that Linux gives out by itself in its default setting; macOS begins higher. Every computer that runs these tests uses the default. On a computer set lower by hand the cases work as they did before, not worse. The helper and its range are older than this change; only its comment is new here. It limits nothing for a user, because it is test code. After the check one more test file, which took its port from the shared harness, was moved to the helper as well, and the list above names it.

### Second-pass review

**Reviewer:** Scaling the Test Line (non-author) read the change on 29 December 2026: PASS. The reader asked for one correction of the text: beside full test runs, a connection to a port that had just been closed was answered 34 times in 226,221 tries, and on the same computer at rest never in 42,806 tries. That such an answer caused the two failures of 29 December 2026 is possible and not proven.
