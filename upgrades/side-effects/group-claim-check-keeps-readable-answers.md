# Side-Effects Review — Group: the claim check keeps readable answers, and three unused parts are gone

**Version / slug:** `group-claim-check-keeps-readable-answers`

**Change class:** correction — corrects: observed: 79 answers in the 7 days to 24 December 2026 were thrown away for one unreadable field (41 for the kind of action, 38 for corroboration), and those replies were not checked — surface: the check of completion claims in outgoing replies

1. **Harm, one per member:** (1) In the 7 days to 24 December 2026 on one machine 79 answers of the check of "done" claims were thrown away because one field held a word outside the list, 41 times the kind of action and 38 times the corroboration; no claim of those replies was checked. (2) to (4) No failure is claimed: eight program files, 2,241 lines together with their tests, were written in May and June 2026, nothing ever called them, and every full run reads, compiles and tests them.
2. **Smallest change:** an unreadable kind becomes "other" and not corroborated, an unreadable corroboration becomes false, in one place of one file; the eight unused files and the tests that load nothing else are deleted.
3. **Left out:** an unreadable scope still voids the answer for a claim (seen once in 7 days), because the scope decides whether a claim is judged at all; the failed calls of the model itself (187 in the same time) have another cause; the line in the public documentation that names one of the removed files is taken out by another change of today; and in the folder of the feedback comparison the guard for old records and the split of reports stay, because the switch to the new system is still open.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The label stays strict; an unreadable claim alone raises nothing | group-claim-check-keeps-readable-answers.md | upgrades/side-effects/claim-check-keeps-readable-answers.eli16.md |
| Project updates and the daily note stay | group-claim-check-keeps-readable-answers.md | upgrades/side-effects/claim-check-keeps-readable-answers.eli16.md |
| The server starts these sign-ins itself, as before | group-claim-check-keeps-readable-answers.md | upgrades/side-effects/claim-check-keeps-readable-answers.eli16.md |
| What the open switch may still need stays | group-claim-check-keeps-readable-answers.md | upgrades/side-effects/claim-check-keeps-readable-answers.eli16.md |

The four members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** three members only remove code that nothing calls, the fourth changes the reader of one answer in one file. One test run serves them, and each can be undone alone.
- **What was run:** the members' own tests, the newer tests that name their files, and the tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program, which finds any forgotten import.
- **Interactions between the members:** none. The claim check does not load any of the removed files.
- **Which setting removes it?** None. The claim check stays in its observing mode until an operator lifts it.

## Side-effects questions

1. **Over-block:** none. An unreadable claim alone raises nothing, and the check only observes today.
2. **Under-block:** a claim whose kind cannot be read is not compared with the tool calls; it was not compared before either.
3. **Level of abstraction:** the reader of the answer, where the same rule already stood for clauses that claim nothing; the other three are whole files.
4. **Signal vs authority:** no permission changes, and no check that ever ran goes away. See docs/signal-vs-authority.md.
5. **Interactions:** the labels of the other clauses of such an answer now reach the step that recognises promises, as they do for every readable answer. The number of failures before and after the installation is not comparable.
6. **External surfaces:** none. The package exports only its main entry, which names none of the removed files.
7. **Multi-machine posture:** machine-local by design. Each machine checks the replies of its own sessions; the removed code never ran.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Framework generality

None has a branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no controller, timer, retry or job is added.

## Tests

- Claim check: 3 of 47 cases fail on the code before, all pass with the change; 929 unit, 94 integration and 15 end-to-end cases passed around it.
- The three removals on one head: 15,618 unit, 161 integration and 25 end-to-end cases passed; the 3 known cases of the speech model did not run.
- A removal of code that nothing calls has no failing case to show first.

## 6b. Operator-surface quality

No screen, button or message of the program changes.

## 6c. Delight the user

A false "done" in a reply is noticed also when the labelling answer has one odd word in it.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** #4684 made the same rule for clauses that claim nothing and left the others strict; no import of the removed files by the program.
- **Differs:** the count shows that the strict half loses 79 checks a week; the rule is extended, not added a second time.

## Constitution check

Checked once for each change on 24 December 2026 between 17:05 and 17:07, every run completed. Claim check: one point, the older gate (an operator lifts the observing mode AND failures stay under 5 percent for seven days) is a fixed number; it is older than this change and not touched by it, and the count starts anew from the installation. Round message: one point, a public page still names the file; another change of today takes the name out of that line. Sign-in chain: no point. Feedback comparison: one point, who may see or act; the two files never ran and never made anything a person could see.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: One unreadable field does not void the whole answer

### Three questions

1. **Harm removed, and how often:** in the 7 days to 24 December 2026 on one machine 79 answers of the claim check were thrown away because one field held a word outside the list. In each case no claim of that reply was checked. 41 times it was the kind of action, 38 times the field for corroboration.
2. **Smallest change:** an unreadable kind becomes `other` and not corroborated; an unreadable corroboration becomes false. One place in one file, and one rule for every label instead of two.
3. **Left out on purpose:** an unreadable scope still voids the answer for a claim (seen once in 7 days), because the scope decides whether a claim is judged at all. The failed calls of the model itself (187 in the same time) have another cause.

### What is known and what is inferred

- Known: a claim of kind `other` without corroboration gets the verdict `uncorroborated-unknown`. It never raises a flag.
- Known: for the named kinds the tool calls of the turn decide; the model's own word on corroboration is not used there.
- Known: these answers count as read from here on. The check leaves its observing mode only when an operator lifts it AND the failures stay under 5 percent for seven days; the first of the two is untouched. The number of failures before and after the installation of this change is therefore not comparable; count anew from that day.
- Not known: which words the model used, because the record of a failure keeps no content.

### What changes

- `src/monitoring/ClaimClauseArbiter.ts`: the two fields take the value that proves nothing.
- `tests/unit/turn-evidence-completion-verifier.test.ts`: the values for each label, and a whole turn in which the claim beside the unreadable one is still found to be contradicted.
- `tests/unit/completion-claim-failure-ledger.test.ts`: the two causes that no longer exist leave the list.

### 1. Over-block

None. An unreadable claim alone raises nothing.

### 2. Under-block

A claim whose kind cannot be read is not compared with the tool calls. It was not compared before either.

### 3. Level-of-abstraction fit

In the reader of the answer, where the same rule already stood for clauses that claim nothing.

### 4. Signal vs authority compliance

The label stays strict: an answer with an unknown label or an unknown clause number is dropped as before.

### 4b. Judgment-point check

No new judgment. The model labels, the code compares.

### 5. Interactions

The labels of the other clauses now reach the step that recognises promises, too, as they do for every readable answer.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

A false "done" in a reply is noticed also when the labelling answer has one odd word in it.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: this is it: the odd field is set aside instead of the whole answer.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine checks the replies of its own sessions. Nothing is shared.

### Team posture
Who sees which reply is not touched.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of this file, its tests, the ledger of failures and open changes on it
- **Found:** #4684 made the same rule for clauses that claim nothing and left the others strict
- **Differs:** the count shows that the strict half loses 79 checks a week; the rule is extended, not added a second time.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24: the code passes; the package is asked for.

## Member: The unused message at the end of a project round is gone

### Three questions

1. **Harm removed, and how often:** no failure is claimed. The module writes and sends one message when a round of a project ends. It was written in May 2026 and no code ever called it: only its own tests load it. It costs reading, compiling and testing on every full run (597 lines).
2. **Smallest change:** delete the files and the tests that load nothing else. Nothing is edited.
3. **Left out on purpose:** the line in the public documentation that lists the name; another change edits that line today.

### What is known and what is inferred

- Known: every import in the repository was followed from the command line, the public index, the workers and the scripts; then each name was searched in code, scripts and documents.
- Known: the owner of the projects says on 24 December 2026 that updates and the daily note do this, and that no separate message is wanted.
- Known: the package has one public entry, `src/index.ts`; it does not name these files.
- Constitution check: 24 December 2026, 17:06 PT, one run, completed, ONE POINT: a public page still names the module. ANSWER: right; another change takes the name out of that same line today, so that two changes do not edit one line.

### What changes

- `src/core/ProjectRoundCompleteMessage.ts`: removed.
- `tests/unit/ProjectRoundCompleteMessage.test.ts` (20 cases): removed; it loads only this module and the helper that deletes its temporary folder.

### 1. Over-block

None.

### 2. Under-block

None.

### 3. Level-of-abstraction fit

The files themselves.

### 4. Signal vs authority compliance

None. No check or permission goes away, because nothing ever asked these files.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

Project updates and the daily note tell a person what a project finished; they are not touched.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person can see changes.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: this is it: unused code is removed.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing runs on any machine that did not run before.

### Team posture
Not touched.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of the files, the specification they belong to, open changes on them, and their owner
- **Found:** Project updates and the daily note tell a person what a project finished; they are not touched.
- **Differs:** nothing is rebuilt; the unused copy goes.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24: the code passes; the package is asked for.

## Member: The first, unused chain for a sign-in on another machine is gone

### Three questions

1. **Harm removed, and how often:** no failure is claimed. Five modules start the sign-in of an account that its owner sent to another machine. It was written in June 2026 and no code ever called it: only its own tests load it. It costs reading, compiling and testing on every full run (1,077 lines).
2. **Smallest change:** delete the files and the tests that load nothing else. Nothing is edited.
3. **Left out on purpose:** a message to the owner after the fourth failed attempt. The old chain planned one, the live one writes a log line. No such failure is recorded on the machine that was checked.

### What is known and what is inferred

- Known: every import in the repository was followed from the command line, the public index, the workers and the scripts; then each name was searched in code, scripts and documents.
- Known: the owner of the accounts says on 24 December 2026 that the server does this work itself, and named each step.
- Known: the package has one public entry, `src/index.ts`; it does not name these files.
- Constitution check: 24 December 2026, 17:06 PT, one run, completed, no point.

### What changes

- `src/coordination/`: `followMeConsumerSweep.ts`, `driveFollowMeEnrollment.ts`, `enrollPointOfUseCheck.ts`, `AccountFollowMeSingleFlight.ts` and `AccountFollowMeOperatorOutbox.ts` are removed.
- `tests/unit/`: their five test files (38 cases) are removed.

### 1. Over-block

None.

### 2. Under-block

None.

### 3. Level-of-abstraction fit

The files themselves.

### 4. Signal vs authority compliance

None. No check or permission goes away, because nothing ever asked these files.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The server starts these sign-ins itself (`driveDeliveredFollowMeEnrollments` and the enroll/start route) with its own record of repeats; that part is not touched.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person can see changes.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: this is it: unused code is removed.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing runs on any machine that did not run before.

### Team posture
Not touched.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of the files, the specification they belong to, open changes on them, and their owner
- **Found:** The server starts these sign-ins itself (`driveDeliveredFollowMeEnrollments` and the enroll/start route) with its own record of repeats; that part is not touched.
- **Differs:** nothing is rebuilt; the unused copy goes.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24: the code passes; the package is asked for.

## Member: The unused sender of a feedback comparison is gone

### Three questions

1. **Harm removed, and how often:** no failure is claimed. Two modules build and send a batch that compares two feedback systems. It was written in June 2026 and no code ever called it: only its own tests load it. It costs reading, compiling and testing on every full run (567 lines).
2. **Smallest change:** delete the files and the tests that load nothing else. Nothing is edited.
3. **Left out on purpose:** the guard for old records and the split of reports in the same folder: the switch from the old to the new system is still open and may need them.

### What is known and what is inferred

- Known: every import in the repository was followed from the command line, the public index, the workers and the scripts; then each name was searched in code, scripts and documents.
- Known: the comparison itself runs today without them and has found no difference in its whole window.
- Known: the package has one public entry, `src/index.ts`; it does not name these files.
- Constitution check: 24 December 2026, 17:07 PT, one run, completed, ONE POINT: who may see or act is only answered with 'not touched'. ANSWER: the two files never ran and never made anything that a person could see; with them goes no list, no page and no right.

### What changes

- `src/feedback-factory/processor/paritySubmit.ts` and `paritySubmitClient.ts`: removed.
- `tests/unit/feedback-factory/parity-submit.test.ts` (9 cases) and `parity-submit-client.test.ts` (12 cases): removed.

### 1. Over-block

None.

### 2. Under-block

None.

### 3. Level-of-abstraction fit

The files themselves.

### 4. Signal vs authority compliance

None. No check or permission goes away, because nothing ever asked these files.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The server fetches the live data and compares it itself (`runParityPass`); that comparison and its record are not touched.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person can see changes.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: this is it: unused code is removed.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing runs on any machine that did not run before.

### Team posture
Not touched.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of the files, the specification they belong to, open changes on them, and their owner
- **Found:** The server fetches the live data and compares it itself (`runParityPass`); that comparison and its record are not touched.
- **Differs:** nothing is rebuilt; the unused copy goes.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24: the code passes; the package is asked for.
