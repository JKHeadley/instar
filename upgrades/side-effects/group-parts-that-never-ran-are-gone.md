# Side-Effects Review — Group: parts that never ran are gone

**Version / slug:** `group-parts-that-never-ran-are-gone`

**Change class:** correction — corrects: observed: on 24 December 2026 a public page said every outbound channel calls SendGateway before sending, and in the whole history of the program no file ever called it; and on 20 December 2026 a reading of the constitution check showed that an answer whose entries are all unreadable is reported as checked with no findings — surface: the page about the parts of the program, three program files without a caller, and the result line of the constitution check

1. **Harm, one per member:** (1) A public page promised a check of every outgoing message that never ran; three changes in 2026 improved code that nothing calls. (2) and (3) A log of updates and ready-made sentences about features were never connected to the program, yet their tests ran in every full check and looked like a protection. (4) When the constitution check gets findings and can read none of them, it reports a clean result. No live case is known; a test shows it on the code before this change.
2. **Smallest change:** the four unused files, their own tests and their entries on two pages and in one list are removed; and one line in the reader of the constitution check returns the existing result "not checked" when no finding could be read.
3. **Left out:** the checks of outgoing messages that do run, the update program and its own record, the rules an agent follows when it mentions a feature, and older papers that name the removed files. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The page no longer promises it; the checks that run are untouched | group-parts-that-never-ran-are-gone.md | upgrades/side-effects/parts-that-never-ran-are-gone.eli16.md |
| The update program is not touched | group-parts-that-never-ran-are-gone.md | upgrades/side-effects/parts-that-never-ran-are-gone.eli16.md |
| The rules for mentioning features stay with their tests | group-parts-that-never-ran-are-gone.md | upgrades/side-effects/parts-that-never-ran-are-gone.eli16.md |
| An empty list still means clean | group-parts-that-never-ran-are-gone.md | upgrades/side-effects/parts-that-never-ran-are-gone.eli16.md |

The four members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** three members only remove code without a caller, the fourth is one line in a function without side effects, and one test run serves them. Each can be undone alone.
- **What was run:** the members' own tests, the newer tests that name their files, and the tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program, which finds any forgotten import.
- **Interactions between the members:** the overview page lists all parts in one line; the first member corrects that line for the other two, so they do not touch it.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** none in the removals, because the code was never called. The constitution check says "not checked" where it said "no findings" before, if nothing in the answer could be read; it blocks nothing by that.
2. **Under-block:** nothing is allowed that was refused before. An answer with one readable and several unreadable entries still shows only the readable one, as today.
3. **Level of abstraction:** whole files go; no running file is changed for it.
4. **Signal vs authority:** no check is added and no permission changes. See docs/signal-vs-authority.md.
5. **Interactions:** the type check would name a forgotten import; it is clean for the removals.
6. **External surfaces:** two pages of the documentation. A private copy that imports one of the files by its path would no longer build; the package exports only its main entry.
7. **Multi-machine posture:** machine-local by design. The removed code stored nothing in use, and an update replaces the whole package on each machine.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Framework generality

None has a branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no controller, timer, retry or job is added.

## Tests

- Message check: 187 of 187 unit cases in five files, among them the script that checks messages today and the guard for its two copies.
- Update log: 11 of 11 unit and 4 of 4 end-to-end cases; the shared test had 5 cases before.
- Sentences: 24 of 24 end-to-end cases of the shared test; it had 50 cases before, and the 26 that are gone tested only the removed sentences.
- Constitution check: a list with only unreadable entries is "not checked", an empty list is clean; the case fails on the code before.
- A removal of code without a caller has no failing case to show first.

## 6b. Operator-surface quality

No screen, button or message of the program changes.

## 6c. Delight the user

A page says only what the program really does.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** no import of the removed files by the program in the whole history of main.
- **Differs:** no earlier removal or attempt to connect them was found.

## Constitution check

Checked once for each change on 24 December 2026, the runs completed. Message check: one point, which limit belongs to which of two searches; the record says it now. Update log: three points, how the files leave an installation, why nothing is shared between machines, and which standard the change rests on; answered in the record. Sentences: two points of the same kind, answered in the record. Constitution check: see the record of that member.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A check of outgoing messages that nothing called is gone

### What this change holds

Harm. The component page says of SendGateway: "Every outbound channel calls it before sending." No program file has ever called it. A reader relies on a check that does not run, and three changes (two in April, one in June 2026) improved code that never ran.
Smallest change. Remove SendGateway.ts and ConvergenceChecker.ts, which only the gateway used, their entries on two pages and in one list whose pinned length goes from 267 to 266, and the tests of the unused copy. Nothing is added.
Left out. The checks that do run are not touched: CoherenceGate in the server, the tone gate, and the script convergence-check.sh. Older proposals and specs that name the gateway stay as the record of their time.

### Decision points

None that ever ran. The file held four review stages; no message ever reached them.

### Over-block and under-block

Nothing is refused that was allowed before, and nothing is allowed that was refused before, because the removed code was never called.

### Failure modes

If a private copy of the program imports the file by its path, its build fails. The package exports only its main entry, and that does not name either file.

### Self-action

None.

### Class-Closure Declaration

`unbounded-self-action`: n/a, code that never ran is removed and no action is added. The drift guard in tests/unit/convergence-check-settling-word-boundary.test.ts now watches the two copies that are in use.

### Signal vs authority

Unchanged. The change adds no check and no permission.

### Multi-machine posture

machine-local BY DESIGN: the change is program code and holds no state that machines could share. The removed code never stored anything in use. An update replaces the whole installed package, so on every machine the removed files disappear with it and no migration is needed.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** all of main's history for an import of either file, the open pull requests, the attribution log and the specs.
- **Found:** no import of `SendGateway` ever. It came in March 2026 and was changed in April (two commits) and June 2026 (#1270). That search covers every commit of main. A separate search for a person's request found none, but it is incomplete: three machines did not answer, and entries older than the log have no origin.
- **Same page line:** the overview page lists all parts in one line. This change also takes out the names of three other unused files that are removed the same evening (`MigrationProvenance`, `SurfacingTemplates`, `ProjectRoundCompleteMessage`), so that the changes do not collide there.
- **Differs:** no earlier removal or attempt to connect it was found in main or in the open pull requests.
- **Tests that go:** `convergence-checker-commitment-boundary.test.ts` and the block "TypeScript port" protected only the unused copy. The same cases run against the script in `convergence-check.test.ts` and in the block "shell template".

### Constitutional review

The review, run once on 24 December 2026 on this record, raised one point. Claims Carry Their Evidence: the record says that no import ever existed, and also that three machines did not answer. These are two searches. The one for imports read every commit of main and is complete for main; other people's private copies were not looked at. The incomplete one asked whether a person had wanted the file. The record now says which limit belongs to which search.
The change itself serves the same standard: a page no longer claims a check that does not run.

### Second-pass review

**simplestRobustRoute** Outcome: the page tells the truth and no one repairs dead code again. Failure prevented: trust in a check that does not run. The other route, connecting the gateway, would add a second central check beside the ones that run. Cost: none at run time. Guard: the type check finds any forgotten import.

**Reviewer:** Ladder Operations, who did not write this change, read the exact code (5e58af2c) and its record and passed it on 24 December 2026. Afterwards one more name was taken out of a page line at the wish of the same reader.

## Member: An update log that nothing wrote is gone

### What this change holds

Harm. MigrationProvenance.ts was to log every update step and to tell careful users about it. In the whole history of main no program file ever used it, so the log was never written. Three test files still ran in every full check for it.
Smallest change. Remove the file, its two own test files and its parts in one shared test. Nothing is added.
Left out. The update program itself, and its record of what an update changed, which it returns as before.

### Decision points

None that ever ran.

### Over-block and under-block

Nothing is refused or allowed differently; the removed code was never called.

### Failure modes

If a private copy of the program imports the file by its path, its build fails. The package exports only its main entry, and that does not name it. A log file from a test, if one exists, is left alone.

### Self-action

None.

### Class-Closure Declaration

`unbounded-self-action`: n/a, code that never ran is removed and no action is added.

### Signal vs authority

Unchanged. The change adds no check and no permission.

### Multi-machine posture

machine-local BY DESIGN: the change is program code and holds no state that machines could share. The removed code never stored anything in use. An update replaces the whole installed package, so on every machine the removed files disappear with it and no migration is needed.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** all of main's history for an import of the file, the open pull requests and the attribution log.
- **Found:** no import in the program ever. The file came with version 0.12.17 in March 2026 and was never changed. That search covers every commit of main. A separate search for a person's request found none, but it is incomplete: three machines did not answer, and entries older than the log have no origin.
- **Differs:** no earlier removal or attempt to connect it was found in main or in the open pull requests.
- **Tests that go:** 19 unit cases and 4 integration cases that protected only this file, and in `phase4-dispatch-scope-provenance.test.ts` one case and one step. The trust and dispatch parts of that test stay.

### Constitutional review

The review, run once on 24 December 2026 on this record, raised three points.
Migration Parity: how does the file leave existing installations? An update replaces the whole installed package. No hook, script, skill, setting or agent text names the file, so no migration is needed. The record now says so.
Multi-Machine Entity: why machine-local? The removed code held no state in use, so there is nothing to share between machines. The record now says so.
Constitutional Traceability: this section was empty, because it holds the result of the review itself. The change rests on Structure beats Willpower: code and tests that protect nothing in use are removed instead of being kept with a note.

### Second-pass review

**simplestRobustRoute** Outcome: less code to keep and to test. Failure prevented: effort spent on a part no one uses. The other route, connecting it, would add a log and messages nobody has asked for in nine months. Cost: none. Guard: the type check finds any forgotten import.

**Reviewer:** Ladder Operations, who did not write this change, read the exact code (92adab0d) and its record and passed it on 24 December 2026.

## Member: Sentences that were never sent are gone

### What this change holds

Harm. SurfacingTemplates.ts builds texts with which an agent could point to a feature. In the whole history of main no program file ever used it, so no such text was ever sent. Its cases still ran in every full check and looked like a protection against pushy messages.
Smallest change. Remove the file and its cases in one shared test. Nothing is added.
Left out. The rules an agent really follows, in the text of AGENT.md, and the server's record of which feature was mentioned when. Both stay with their tests.

### Decision points

None that ever ran.

### Over-block and under-block

Nothing is refused or allowed differently; the removed code was never called.

### Failure modes

If a private copy of the program imports the file by its path, its build fails. The package exports only its main entry, and that does not name it.

### Self-action

None.

### Class-Closure Declaration

`unbounded-self-action`: n/a, code that never ran is removed and no action is added.

### Signal vs authority

Unchanged. The change adds no check and no permission.

### Multi-machine posture

machine-local BY DESIGN: the change is program code and holds no state that machines could share. The removed code never stored anything in use. An update replaces the whole installed package, so on every machine the removed files disappear with it and no migration is needed.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** all of main's history for an import of the file, the open pull requests, the specs and the attribution log.
- **Found:** no import in the program ever. The file came in March 2026 and one label in it was changed in May 2026. That search covers every commit of main. A separate search for a person's request found none, but it is incomplete: three machines did not answer, and entries older than the log have no origin.
- **Differs:** no earlier removal or attempt to connect it was found in main or in the open pull requests.
- **Tests that go:** the blocks "Surfacing Templates" and "Template Design Principles", which tested only these texts. The cases for the rules in AGENT.md, for the recovery hook, the autonomy levels and the knowledge tree stay.

### Constitutional review

The review, run once on 24 December 2026 on this record, raised two points.
Constitutional Traceability: this section was empty, because it holds the result of the review itself. The change rests on Structure beats Willpower: test cases that look like a protection but guard nothing in use are removed instead of being kept with a note.
Multi-Machine Entity: why machine-local? The removed code held no state, so there is nothing to share between machines. The record now says so.

### Second-pass review

**simplestRobustRoute** Outcome: the tests that remain protect something in use. Failure prevented: false trust in a protection that never ran. The other route, making the agent use the texts, would replace its own words by fixed sentences. Cost: none. Guard: the type check finds any forgotten import.

**Reviewer:** Ladder Operations, who did not write this change, read the exact code (0c5832b4) and its record and passed it on 24 December 2026.

## Member: Unreadable findings are not a clean result

- **Harm:** when the model names violations but not one of them can be read, the constitution check reports "checked, no findings". No live case is known; the fault is shown by a test that fails on the present code. The check runs on every change, so one such answer would pass as a clean one.
- **Smallest change:** a list that holds entries, none of them readable, counts as an answer that could not be read. The check already has that result ("unparseable") and says "not checked" for it. No setting removes the fault, and none is added.
- **Left out on purpose:** an answer in which some entries can be read and others cannot. It still shows the readable ones and does not mention the others.

### Summary of the change

When the model sent findings and none of them could be read, the check reported "checked, no findings". It now reports "not checked", as it already does for any other answer it cannot read. An empty list still means clean. Tier 1, one runtime file.

### Decision-point inventory

One: does the answer count as read. It is a fixed rule: entries were there, and none was understood.

### What happens in both cases

Before: a list of unreadable entries became an empty list, and an empty list means clean. After: it becomes "not checked" with the reason "unparseable". A truly empty list from the model still means no findings.

### 1. Over-block

None in normal use: with the constitution readable, every entry that has a name and a reason becomes a finding, also one with an unknown name. If the constitution itself could not be read, an answer that names only unknown rules now says "not checked".

### 2. Under-block

If at least one entry can be read, the unreadable ones are still dropped without a word.

### 3. Level-of-abstraction fit

The line stands at the end of the function that reads the answer, where an unreadable answer is already recognised.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The callers already handle "not checked": the report says so, and the instructions forbid calling such a text clean.

### 6. External surfaces

The answer of the check to its caller says "not checked" in this case. Its form does not change.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; an existing result, "not checked", is given in one more case

### 7. Multi-machine posture

The same on every machine: a pure function of the answer.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An answer that nobody could read no longer passes as a clean one.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing new. No registered class names this fault.

### Evidence pointers

tests/unit/standards-conformance-gate.test.ts.

### Seen before

- **Searched:** the history of the check, its tests and its callers.
- **Found:** the change that made the check say when it did not run or could not read the answer at all.
- **Differs:** that change covers an answer that is no list. A list whose entries are all unreadable still passed as clean.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

**Verdict:** PASS on the code, read on the exact code of this change. The tests had not run when it was read; they have since run green on the same code.

1. "With the constitution readable, every entry with a name and a reason becomes a finding, also an unknown name; so the new line speaks only when no entry has both, and an empty list stays clean."
2. "A list where some entries are readable and some are not still shows only the readable ones, as before."

The author has corrected the records after the first point. The second is named there as left out.

Tier 1. One runtime file, src/core/reviewers/standards-conformance.ts. Test file: tests/unit/standards-conformance-gate.test.ts.

- **Harm removed.** When the model names violations but not one of them can be read, the constitution check reports "checked, no findings". No live case is known; the fault is shown by a test that fails on the present code. The check runs on every change, so one such answer would pass as a clean one.
- **Smallest change.** A list that holds entries, none of them readable, counts as an answer that could not be read. The check already has that result ("unparseable") and says "not checked" for it. No setting removes the fault, and none is added.
- **Left out on purpose.** An answer in which some entries can be read and others cannot. It still shows the readable ones and does not mention the others.
- **In both cases.** Before: a list of unreadable entries became an empty list, and an empty list means clean. After: it becomes "not checked" with the reason "unparseable". A truly empty list from the model still means no findings.
- **Over-block.** None in normal use: with the constitution readable, every entry that has a name and a reason becomes a finding, also one with an unknown name. If the constitution itself could not be read, an answer that names only unknown rules now says "not checked".
- **Under-block.** If at least one entry can be read, the unreadable ones are still dropped without a word.
- **Layer and authority.** The line stands at the end of the function that reads the answer, where an unreadable answer is already recognised. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The callers already handle "not checked": the report says so, and the instructions forbid calling such a text clean.
- **Multi-machine posture.** The same on every machine: a pure function of the answer.
- **External surfaces.** The answer of the check to its caller says "not checked" in this case. Its form does not change.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, one possible violation.

- **Self-Hosting, unreadable entries beside readable ones are still dropped without a word.** True, it was so before, and it is named here as left out. Such a report is never clean: it shows at least one finding, so somebody looks at it. This change removes only the case in which the result looks clean. Showing the number of dropped entries would need a new field in the answer of the check, and no case is known.

### Seen before

- **Searched:** the history of the check, its tests and its callers.
- **Found:** the change that made the check say when it did not run or could not read the answer at all.
- **Differs:** that change covers an answer that is no list. A list whose entries are all unreadable still passed as clean.
