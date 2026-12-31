# Side-Effects Review — Group: a second try repeats only what failed, and a restart does not test main again

**Version / slug:** `group-second-tries-cost-less`

**Change class:** correction — corrects: observed: On 30 December 2026 a failed case passed alone in two seconds, and the run stayed red because its whole file did not fit into the rest of the same 60 seconds.; A restart started a complete check of a main version that was already green, ahead of changes that were ready. — surface: the machine that tests changes before they land and the test line

1. **Harm, one per member:** (1) For a limited time a failed test gets one more try inside the same run, for at most 60 seconds. The program ran the failed case and then its whole file in the same 60 seconds. When the file did not fit, a change with a recovered test had to be tested again from the start. (2) When a test had needed a second try, the run left no clean proof. The next restart did not find the proof, could not tell why, and tested the whole main version at once. On 30 December 2026 that took more than half an hour, and changes that were ready waited.
2. **Smallest change:** (1) A file that has its repeat only through this trial gets no second run: only the failed cases run, once, by name. LIVE: with the installation; the lines of the first tries are read by 4 January. (2) The reason is written down beside the proof. A restart that finds this note for exactly the same version leaves the check to the clock, which orders it anyway. LIVE: to be looked at after the installation, the first restart behind a real second try.
3. **Left out:** (1) Every other repeat keeps its second run. The 60 seconds, the limit of two failed cases and the end date of the trial stay. (2) The check itself, the time at which the clock orders it, and how a second try is decided and counted.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The one more try repeats the failed cases, not their whole file after them | group-second-tries-cost-less.md | upgrades/side-effects/second-tries-cost-less.eli16.md |
| A restart no longer checks the main version again only because a test needed a second try | group-second-tries-cost-less.md | upgrades/side-effects/second-tries-cost-less.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both take away lost time behind a second try, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the one more try no setting is added. For the restart no setting is added.

## Side-effects questions

1. **Over-block:** No try is refused that was given before. None; every other missing proof still means a check at once.
2. **Under-block:** A test that fails only next to its neighbours is not noticed by this repeat; the complete check of the main version behind the landing still runs all of them. Until the next complete run on this computer, a change that was tested on another computer cannot use its result as proof here.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** What may land is decided by the same result as before. The note only says why a proof is missing. It is no proof, and no change lands because of it. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The record of tests that recover keeps the name, the first message and the repeat, as before. If the main version is red or in doubt, or somebody asked for the check, it starts at once as before.
6. **External surfaces:** None; the log of the test machine names each try; None.
7. **Multi-machine posture:** The one more try happens on the computer that runs the tests, from its own report. The note lies in the record of the computer that runs the test line and is valid for exactly one version there.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the whole file runs behind the failed case again. Nothing is stored in a new form. After a revert a restart checks at once again. An older program ignores the small field.

## Framework generality

The test machine is a program of its own and the same for every agent program. The restart of the test line concerns no agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the one planned case of 289 fails. With it all 3680 cases of the 145 named files pass, none skipped.
- Without the change exactly the four planned cases fail. With it all cases of the 398 named files pass on Linux, and the files that need a Mac pass there, except five Mac cases that never run in that lane: two with a real launchd and three of the desktop helper. It was not tried on the running test line.

## 6b. Operator-surface quality

No page for the one more try changes. No page for the restart changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. For the one more try one run falls away and none is added. For the restart no timer is added; the clock that orders the complete check stays.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The one more try repeats the failed cases, not their whole file after them: 2026-12-28 #5564 "One More Try Inside The Run"; 2026-12-24 #5055 "A check may repeat ten failed files alone, not six"; 2026-12-25 #5183 "An unchanged dashboard link is no failed job".
  - A restart no longer checks the main version again only because a test needed a second try: 2026-12-24 #5072 "A repeated second try no longer orders a full check of main"; 2026-12-24 #5062 "With shared checks on, only the clock orders a full check of a healthy main"; 2026-12-23 #5027 "Landings without a credit share one full check of main".
- **Differs:** The second run was written for repeats without a time limit of their own. The program knew that the proof was missing, but not why.

## Constitution check

Checked for each change by 31 December 2026 (one check for the one more try; one check for the restart), every run completed; every point is answered in the member's record: One completed check for the one more try with five points, all answered in the record, One completed check for the restart with two points; one changed the code before the seal, one was answered.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The one more try repeats the failed cases, not their whole file after them

- **Harm:** For a limited time a failed test whose file uses the change gets one more try alone, inside the same run, for at most 60 seconds. The program ran the failed case by name and then the whole file again in the same 60 seconds. On 30 December 2026 the case passed in two seconds, the file was cut off when the time was up, and the run stayed red. The change had to be tested a second time from the start.
- **Smallest change:** one condition: a file that has its repeat only through this trial gets no second run.
- **Left out on purpose:** every other repeat, also the one by name with the whole file after it. The 60 seconds, the limit of two failed cases, no try for a test file the change edits or for a case saved before, the end date of the trial, and the line that is written for each try.

### Summary of the change

orchestrator.ts makes no second run for a file that has its repeat through the trial. oneRetry.ts says so in its description. The approved description and its plain version name the exception and its price.

### Decision-point inventory

Did the failed case recover? The report of the run by name answers it, by the full names of the cases. No judgment is made and no model is asked.

### 1. Over-block

None is added. A file whose list of cases is different in the repeat stays red, although the failed case passed.

### 2. Under-block

A fault that shows only when the whole file runs together, and not in the case alone, is no longer caught by this repeat. The check of the main branch runs the file whole behind the landing, and one such red ends the trial at once.

### 3. Level-of-abstraction fit

Simplest sound route: all repeats of a failed file go through one function, so the condition stands there. A second way to repeat a file would have to be kept equal with the first one.

### Framework generality

The machine that tests changes is a program of its own. It is the same for every program a session runs in.

### 4. Signal and authority

No new authority. What may land is decided by the same result as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

The repeats by the older rules are not touched. The record that counts how often a test recovers gets the same entry as before.

### 6. External surfaces

None. The machine that tests changes works in the background; its log names each try.

### 7. Multi-machine posture

The try happens on the machine that runs the tests, from its own report. Nothing is sent to another machine.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

The one more try does what its rule says: the failed cases, once, alone, for at most a minute. To be looked at after the installation: the builder reads by 4 January at 18:00 Pacific the lines of the first tries, each with its seconds and its result, and whether the check of the main branch behind such a landing is green.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The try ends with its single run. The trial itself ends at its set date.

### Evidence pointers

tests/unit/localVerify/orchestrator.test.ts. To be looked at after the installation: the builder reads by 4 January at 18:00 Pacific the lines of the first tries, each with its seconds and its result, and whether the check of the main branch behind such a landing is green.

### Seen before

- **Searched:** the function that repeats failed files, the rule for a repeat by name, the reader of test reports, and the tests of this trial.
- **Found:** the second run was written for the repeats without this time limit. The rule for a single run by name was there already.
- **Used again:** that rule as it stands. A run by name lists every case of the file and marks the others as skipped, so the comparison of the list of cases works for one run too. The reviewer saw that on two real reports, with 11 and 21 cases.
- **No other change** repairs this.

### Constitution check

One completed run on the constitutional record on 30 December 2026 at 12:59 Pacific, 113 standards, 5 possible points, all answered here:

- **A passing repeat clears a failure (Zero-Failure):** this was so before the change, for this trial and for the older repeats. The failure is not forgotten: its name, its first message and the repeat are written into the record of tests that recover, and a test that recovers three times in seven days goes to the repair list with an owner. New is only that the whole file does not follow in the trial. The price, a fault that shows only when the file runs together, is named in the paper; the check of the main branch runs the file whole.
- **One try, 60 seconds, two cases (Judgment Within Floors):** the three numbers are the rule of the trial and are older than this change, which touches none of them. The change removes a stop: a case that recovered inside the minute was sent back because of time that other cases needed.
- **No try for an edited test file or a case saved before (Judgment Within Floors):** both are older than this change and stay. They keep a repeat from hiding a fault of the change itself.
- **The end date of the trial (Judgment Within Floors):** it was set when the trial began and is not touched. The trial ends by itself so that a repeat never becomes a habit without being looked at.
- **The look after the installation (No Deferrals):** it is a recorded task of the session that built the change. The behaviour itself is held by tests and does not wait for it.

### Second-pass review

**Reviewer:** Scaling the Test Line, a session that did not write the change, on 30 December 2026, and compared the final version with the one it had passed on 31 December 2026.

**Verdict:** PASS

1. The change is one condition. The older rule for repeats keeps its second run, and a file without names to pick runs whole once, as before.
2. The mark that leads to the single run is set only where the older rule had refused the repeat.
3. The comparison of the list of cases works for a run by name. The reviewer checked it on real reports: one with 11 and one with 21 cases, each with the same names in the same order as the run of the whole file.
4. The 60 seconds, the own test file, the third failed case and a case saved before are treated as they were.
5. One existing test was changed on purpose, because it held the two runs. The price of the single run is named in the paper.
6. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.
7. Five cases of the listed files skip themselves on the test Mac: three in tests/e2e/desktop-helper-retention-lifecycle.test.ts and two in tests/integration/localVerify-launchdSpawn.test.ts. The condition for that stands in those files on the main branch, and this change does not touch them.

Tier 1. Runtime file: src/localVerify/orchestrator.ts, src/localVerify/oneRetry.ts, docs/specs/local-verify-named-flake-retry.md, docs/specs/local-verify-named-flake-retry.eli16.md. Test file: tests/unit/localVerify/orchestrator.test.ts.

- **Harm removed.** For a limited time a failed test whose file uses the change gets one more try alone, inside the same run, for at most 60 seconds. The program ran the failed case by name and then the whole file again in the same 60 seconds. On 30 December 2026 the case passed in two seconds, the file was cut off when the time was up, and the run stayed red. The change had to be tested a second time from the start.
- **Smallest change.** One condition: a file that has its repeat only through this trial gets no second run.
- **Left out on purpose.** Every other repeat, also the one by name with the whole file after it. The 60 seconds, the limit of two failed cases, no try for a test file the change edits or for a case saved before, the end date of the trial, and the line that is written for each try.
- **Over-block and under-block.** No try is refused that was given before.
- **Failure.** A case that is not found by its name, a cut run, an unreadable report or an error outside a test leaves the run red.
- **Does the server wait?** At most 60 seconds, as before. Usually less, because one run falls away.
- **Layer and authority.** No new authority. What may land is decided by the same result as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The try happens on the machine that runs the tests, from its own report. Nothing is sent to another machine.
- **External surfaces.** None. The machine that tests changes works in the background; its log names each try.
- **Rollback.** Revert the commit. Nothing is stored in a new form.
- LIVE: on with the installation

### Seen before

- **Searched:** the function that repeats failed files, the rule for a repeat by name, the reader of test reports, and the tests of this trial.
- **Found:** the second run was written for the repeats without this time limit. The rule for a single run by name was there already.
- **Used again:** that rule as it stands. A run by name lists every case of the file and marks the others as skipped, so the comparison of the list of cases works for one run too. The reviewer saw that on two real reports, with 11 and 21 cases.
- **No other change** repairs this.

### Constitution check

One completed run on the constitutional record on 30 December 2026 at 12:59 Pacific, 113 standards, 5 possible points, all answered here:

- **A passing repeat clears a failure (Zero-Failure):** this was so before the change, for this trial and for the older repeats. The failure is not forgotten: its name, its first message and the repeat are written into the record of tests that recover, and a test that recovers three times in seven days goes to the repair list with an owner. New is only that the whole file does not follow in the trial. The price, a fault that shows only when the file runs together, is named in the paper; the check of the main branch runs the file whole.
- **One try, 60 seconds, two cases (Judgment Within Floors):** the three numbers are the rule of the trial and are older than this change, which touches none of them. The change removes a stop: a case that recovered inside the minute was sent back because of time that other cases needed.
- **No try for an edited test file or a case saved before (Judgment Within Floors):** both are older than this change and stay. They keep a repeat from hiding a fault of the change itself.
- **The end date of the trial (Judgment Within Floors):** it was set when the trial began and is not touched. The trial ends by itself so that a repeat never becomes a habit without being looked at.
- **The look after the installation (No Deferrals):** it is a recorded task of the session that built the change. The behaviour itself is held by tests and does not wait for it.

### Framework generality

The machine that tests changes is a program of its own. It is the same for every program a session runs in.

## Member: A restart no longer checks the main version again only because a test needed a second try

### Three questions

1. **Harm removed, and how often:** when the last test run needed a second try for one test, the next restart of the server checks the main version again in full, at once. On 30 December 2026 that took more than half an hour, and changes that were ready waited behind it. Until this lands, somebody has to look before each restart.
2. **Smallest change:** one note is kept: this main version is green, only not at the first try. A restart that finds the note for exactly this version leaves the check to the clock, which orders it anyway.
3. **Left out on purpose:** the check itself and the time at which the clock orders it. A second try still gives no proof for the next landing. How a second try is decided and counted also stays.

### What is known and what is inferred

- After such a restart this computer has no complete check of its own that it can compare with. Until the next complete run at home, a landing that was tested on another computer gets no credit from it. That is so today as well once a second try has cleared the comparison.
- A note is only good for the program version that wrote it. An installation that changes the test program itself, in `src/localVerify`, still checks the main version at once, as today.
- Two restarts so close together that the first one never reached its regular look look like a gap in the lead. Then the main version is checked at once.
- A check that somebody orders for a release in the very moment in which the note is carried to it can be lost if the server restarts before it ran. The clock then brings the next one.
- If the note cannot be written, the next restart checks the main version at once, as before.

### What changes

- **The note is written in two places** in `src/localVerify/LocalVerifyService.ts`: when a landing is credited after a second try and no other check is owed, and when the main version itself was checked and was green only with a repeated second try. When a release follows such a landing, the note goes with it.
- **The restart reads it** at the one point where it would order the check. It looks for the same version, the same test program, the same rules and the same Node version, a readable list of second tries, and an unbroken lead of this computer.
- **The note goes** when somebody orders a check of that version.
- `src/localVerify/peerTrust.ts`: the field for the note.

The main version is checked at once, as before, when it is red or in doubt, when somebody ordered the check, when another computer led in between, when the list of second tries cannot be read, when this computer never checked the main version itself, when the clock is switched off, and when the proof is missing for any other reason.

### 1. Over-block

None. Nothing is refused that was allowed before.

### 2. Under-block

A fault that shows only in a second look at the same main version is found when the clock orders the check, not at the restart. That is so for every landing without a credit already.

### 3. Level-of-abstraction fit

At the one point where a restart decides about the check. The clock and the credit for landings keep their own rules.

### 4. Signal vs authority compliance

No permission is touched. A red main version stops the line as before.

### 4b. Judgment-point check

None. The note is compared field by field, and anything that does not match means a check at once. No new time limit or number is added.

### 5. Interactions

- **The clock:** it counts from the last complete check of this computer, and a restart does not move that.
- **The credit for landings:** a second try still leaves no proof behind, so nothing is credited that was not credited before.
- **The release behind a landing:** it changes only version numbers, so the note goes with it as it is, together with the program version that wrote it.
- **An older program** after a revert ignores the field.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
unbounded-self-action: none is added. The change starts one check less. The clock orders its check once for each version, as before.

### Simplest robust route
simplestRobustRoute: The change rests on the standard Verify the State, Not Its Symbol: a missing proof was read as a doubt about the main version, although the reason for it was known. Required outcome: a restart starts a check only when something about the main version is unknown. Failure prevented: a complete check of a green version ahead of changes that are ready. Guard: only the one named reason is taken, and the reason is saved at the moment it arises and is not guessed later.

### 7. Multi-machine posture
machine-local BY DESIGN: machine-local. The note stands beside the proof it explains, in the record of the computer that leads the test line. Reason: a proof counts only for the computer that made it, and a change of the lead makes both void.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. One small field in the record of the test line. An older program ignores it, and nothing has to be cleaned up.

### Seen before

- **Searched:** earlier changes to the check of the main version, to second tries and to restarts
- **Nearest record:** the landed changes #5062 and #5072
- **Found:** both leave checks of a healthy main version to the clock, and #5072 does so for a repeated second try while the server runs
- **Differs:** neither covers the restart. This change closes that gap with the same rule.

### Constitution check

One run was completed on 31 December 2026, 08:58, with 113 standards checked. Two remarks:

- **Verify the State, Not Its Symbol:** right, and taken. When a release followed such a landing, the note was written anew with the program version of that moment. A note of an older program would have looked current. The note now goes to the release as it is, and a new case shows that main is checked at once when the note comes from an older program. Nothing else in the program changed after the run.
- **Zero-Failure:** kept. This change does not decide what a second try is worth. Every second try is still written down with its file, and the landing still gets no proof from it. The note only says why a proof is missing. The complete check still comes, by the clock.

### Second-pass review

**Reviewer:** Ladder Operations (non-author) read both files of the program and the cases in the commit itself. CODE PASS (31 December 2026). Three questions were put to the reader: whether any restart that has to check at once no longer does, the note after a check of the main version itself, and the note that goes to a release. None was found wanting. One remark that holds nothing: a check ordered for a release in the very moment in which the note is carried on would be lost by a restart. It stands under the known limits.
