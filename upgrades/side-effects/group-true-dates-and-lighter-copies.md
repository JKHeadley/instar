# Side-Effects Review — Group: The maturation board keeps every completion day, and a push copies fewer files

**Version / slug:** `group-true-dates-and-lighter-copies`

**Change class:** correction — corrects: observed: When a feature moved to a new stage and finished it between two reviews, the maturation board dropped that completion day.; The rule check before a push copied the records of earlier changes into a temporary folder, although no listed rule needs them. — surface: the dates of a stage on the maturation board and the rule check that runs before a push

1. **Harm, one per member:** (1) The window of a new stage began on the day of the review that first reported it. A true completion day before that review was refused and left blank. (2) Developers waited while the records were written into the temporary folder and removed again.
2. **Smallest change:** (1) When the stage changes, the window starts on the day of the last real review that named the stage before. A review that only copied an earlier row does not count. (2) Three folders of records stay out of the temporary copy, and nothing else does. The commands that prepare the copy ignore inherited Git variables.
3. **Left out:** (1) No route, page, setting or stored state is added. A date has no time of day, so two events on the same day cannot be put in order. (2) The merge, the list of rules and the check in the current folder stay the same. Windows was read and not tried.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A feature stage keeps a completion day that fell between reviews | group-true-dates-and-lighter-copies.md | upgrades/side-effects/true-dates-and-lighter-copies.eli16.md |
| The rule check before a push copies fewer files | group-true-dates-and-lighter-copies.md | upgrades/side-effects/true-dates-and-lighter-copies.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each of them corrects one wrong detail of a part that otherwise works: a window that began too late, and a copy that held more than anybody reads, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the stage dates no setting is added. For the check before a push no setting is added.

## Side-effects questions

1. **Over-block:** A named stage whose review does not say whether it was copied can narrow the window, but it cannot confirm a completion. A rule that only quotes the path of one of the three folders trips the new case, even in an example.
2. **Under-block:** A completion on the first day of the window can lie before or after the review of that day. The new case reads only the text of the listed files. A path built while it runs, or a walk over the whole tree, is not seen.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The board is for reading. A date changes no stage and no approval. The change gives no permission to skip a rule. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The end of the window at the first confirmation, the first plan and the check for fresh evidence stay as they are. When the pushed commit is checked out and the merge gives the same tree, the check still uses the current folder.
6. **External surfaces:** The completion day in the list of stage dates on the detail card of a feature; Only the temporary folder of the check changes. No setting and no screen.
7. **Multi-machine posture:** The dates come from the reviews on the computer that serves the board. The temporary folder belongs to the computer that pushes.
8. **Rollback cost:** revert the commit, or one member's files. For the stage dates: revert. Nothing is stored. For the check before a push: revert. Nothing is stored.

## Framework generality

The board reads the files of the reviews on the server, whichever program wrote them. The change runs in the local Git hook and does not depend on the program of the agent.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the repair exactly two of the 50 cases in its test file fail. With it all 19324 cases of the 117 named files pass, none skipped.
- Without the repair exactly three of the 30 cases in its two test files fail. With it all 32 cases of the 3 named files pass, none skipped. The full list runs in one more joined run before the change is published.

## 6b. Operator-surface quality

A date that was blank can now be filled on the detail card. No page changes for the check before a push.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. It is calculated when the board is read. Nothing repeats. The check removes its temporary folder at the end and keeps no copy between pushes.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A feature stage keeps a completion day that fell between reviews: 2026-12-30 #5720 "Compare the first plan for a feature with its completion date".
  - The rule check before a push copies fewer files: 2026-12-07 #4415 "pre-push rule tests run main's list on the merged tree and fail closed".
- **Differs:** The list of stage dates existed. Only the first day of its window was too late. The temporary copy existed. It held more than the rules read.

## Constitution check

Checked for each change by 1 January 2027 (one check for the stage dates; one check for the rule check before a push), every run completed; every point is answered in the member's record: One completed check for the stage dates against 113 standards with no possible point, One completed check for the rule check before a push with two possible points, both kept with reasons in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A feature stage keeps a completion day that fell between reviews

- **Harm:** When a feature moved to a new stage and finished it between two reviews, the maturation board dropped that completion day. A newly seen stage began its allowed window on the day of the review that first reported it, so any true completion day before that review was refused and left blank.
- **Smallest change:** Record the date of the last review without an explicit carry marker that named a feature’s previous stage and use that day, inclusive, as the earliest allowed completion day when the stage changes. Keep the reopening review date as the lower bound on a witnessed reopening, keep the first confirmation date as the upper bound, keep the genuine-evidence check, and keep a missing target for the new stage blank.
- **Left out on purpose:** No new route, page, setting, or stored state is added. Day-only evidence cannot order events within one day, so a completion day equal to the last review without an explicit carry marker naming the previous stage is accepted even though day-only dates cannot separate an earlier event in the old stage from a later event in the new one. The existing upper bound at first confirmation, the guard against reusing an earlier visit’s completion day, and the requirement for fresh evidence remain unchanged.

### Summary of the change

Track the date of the last review without an explicit carry marker that named a feature’s stage in buildMaturationBoard. On a stage change, start the new stage’s allowed completion window on that date (inclusive) instead of the current review date, while keeping the current review date as the lower bound on a witnessed reopening.

### Decision-point inventory

The lower bound on a stage change is the date of the last review without an explicit carry marker that named the previous stage, inclusive, so a completion day on or after that review and on or before first confirmation is shown, while any earlier or later day is refused. On a witnessed reopening of a confirmed stage, the lower bound stays the reopening review date. Fresh evidence and valid calendar date checks remain required.

### 1. Over-block

A named stage with an unknown carry status can narrow the window but cannot confirm completion. After a confirmed result, a fresh on-track, stalled or regressed verdict starts the window on its own day even at a stage change. A carried row cannot establish that the old stage still held.

### 2. Under-block

Dates have day precision. A completion on the boundary day can precede or follow the review. A witnessed reopening resets the boundary even without a stage name.

### 3. Level-of-abstraction fit

Simplest sound route: The date window is already enforced inside buildMaturationBoard while building stageDates; adjusting the lower bound there avoids adding a second pass or a separate date store.

### Framework generality

The board runs on the server and reads review files directly, so the behaviour is identical across all agent frameworks.

### 4. Signal and authority

None. The maturation board is a read-only view; stage dates never change a flag, rollout stage, review verdict, or approval. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model judgment is added. The server compares YYYY-MM-DD calendar strings deterministically against the lower bound and first confirmation date.

### 5. Interactions

The existing confirmation upper bound, first-plan capture, witnessed-evidence check, and calendar-date validation stay intact and apply to every stage entry.

### 6. External surfaces

The existing stageDates completion field in the maturation board response and feature detail card. No new route, screen, setting, or stored file.

### 6b. Operator-surface quality

No dashboard file, screen, layout, or control changes. Only the server-side completion date value inside the existing feature detail card is affected.

1. **Leads with its primary action:** unchanged; the board remains a read-only view.
2. **Raw internals as primary content:** none added; the feature detail card shows the same calendar date format as before.
3. **Destructive actions de-emphasized:** there are no destructive actions on this read-only view.
4. **Plain language at phone width:** no text, label, or layout changes.

**Agent proposes, operator approves:** unchanged; the board is read-only and grants no authority.

### 6c. Delight the user

When a feature finishes a stage between reviews, the detail card now shows the true day it finished alongside the plan instead of showing only the later review date, making plan-versus-actual timing accurate without adding clutter.

- Screenshots: no visible change in layout or parts; only a date in the existing stage list, computed in src/monitoring/MaturationBoard.ts, is now filled in where it was blank

### 7. Multi-machine posture

Stage dates are computed from the review history read on the serving machine and shared through the existing board view. No new local file or replication path is added.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

True stage completion days that fall between reviews are now shown on the maturation board instead of being dropped, while earlier, later, and prior-visit dates remain refused. On the code before the change, the planned unit cases fail on their assertions: accepting completion from the last review without an explicit carry marker naming the previous stage through confirmation, and keeping a regression separate while dating a return only from the intervening stage.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. This is a pure read-time calculation over existing reviews. It starts no background work, writes no files, and introduces no recurring task.

### Evidence pointers

tests/unit/maturation-board.test.ts. On the code before the change, the planned unit cases fail on their assertions: accepting completion from the last review without an explicit carry marker naming the previous stage through confirmation, and keeping a regression separate while dating a return only from the intervening stage.

### Seen before

- **Searched:** stageDates and stageStart in src/monitoring/MaturationBoard.ts, its unit tests in tests/unit/maturation-board.test.ts, docs/specs/maturation-board.md, and src/data/awareness/feature-stage-dates.md.
- **Found:** stageStart previously reset to the current review date on every new stage entry, which guarded against old dates from earlier visits but also rejected genuine completion days between reviews.
- **Difference:** stage changes now anchor the lower bound at the last review without an explicit carry marker that named the previous stage (inclusive), while witnessed reopenings keep the reopening review date.

### Constitution check

One completed run, 113 standards, no possible point. Nothing was changed for it.

### Second-pass review

**Reviewer:** Project Momentum, another session than the builder.

**Verdict:** PASS on the code, on 1 January 2027 (message d10f04c5).

1. The reviewer read the difference and replayed the three new test bodies apart from the suite: the two expected comparisons failed without the repair and all three passed with it.
2. An unnamed reopening passed with and without the repair, so that behaviour does not change.
3. A copied review of 31 December keeps 30 December as a completion day; a fresh one of that day excludes it. The stricter case of an unknown marker was checked as well.
4. Both real completion dates came back, with the plans left blank.
5. The full suite and the type check were not run by the reviewer; the results stand in the evidence.
6. After this verdict only the guide page and its plain summary were added. The source and the tests are the ones the reviewer read.

Tier 1. Runtime file: src/monitoring/MaturationBoard.ts. Test file: tests/unit/maturation-board.test.ts.

- **Harm removed.** When a feature moved to a new stage and finished it between two reviews, the maturation board dropped that completion day. A newly seen stage began its allowed window on the day of the review that first reported it, so any true completion day before that review was refused and left blank.
- **Smallest change.** Record the date of the last review without an explicit carry marker that named a feature’s previous stage and use that day, inclusive, as the earliest allowed completion day when the stage changes. Keep the reopening review date as the lower bound on a witnessed reopening, keep the first confirmation date as the upper bound, keep the genuine-evidence check, and keep a missing target for the new stage blank.
- **Left out on purpose.** No new route, page, setting, or stored state is added. Day-only evidence cannot order events within one day, so a completion day equal to the last review without an explicit carry marker naming the previous stage is accepted even though day-only dates cannot separate an earlier event in the old stage from a later event in the new one. The existing upper bound at first confirmation, the guard against reusing an earlier visit’s completion day, and the requirement for fresh evidence remain unchanged.
- **Over-block and under-block.** None. The board is read-only and only widens the accepted completion-day window on a stage change back to the last review without an explicit carry marker naming the previous stage.
- **Failure.** If no earlier review named a stage, the lower bound falls back to the current review date. Invalid calendar dates, dates after first confirmation, dates before the lower bound, and rows without fresh evidence continue to leave the completion date null.
- **Does the server wait?** No. The board computes stage dates in memory during the existing single pass over reviews.
- **Layer and authority.** None. The maturation board is a read-only view; stage dates never change a flag, rollout stage, review verdict, or approval. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Stage dates are computed from the review history read on the serving machine and shared through the existing board view. No new local file or replication path is added.
- **External surfaces.** The existing stageDates completion field in the maturation board response and feature detail card. No new route, screen, setting, or stored file.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: To be looked at after the installation: the next load of the maturation board shows any verified stage completion day that falls between the last review without an explicit carry marker naming the previous stage and the review confirming the new stage.

### Seen before

- **Searched:** stageDates and stageStart in src/monitoring/MaturationBoard.ts, its unit tests in tests/unit/maturation-board.test.ts, docs/specs/maturation-board.md, and src/data/awareness/feature-stage-dates.md.
- **Found:** stageStart previously reset to the current review date on every new stage entry, which guarded against old dates from earlier visits but also rejected genuine completion days between reviews.
- **Difference:** stage changes now anchor the lower bound at the last review without an explicit carry marker that named the previous stage (inclusive), while witnessed reopenings keep the reopening review date.

### Constitution check

One completed run, 113 standards, no possible point. Nothing was changed for it.

### Framework generality

The board runs on the server and reads review files directly, so the behaviour is identical across all agent frameworks.

## Member: The rule check before a push copies fewer files

- **Harm:** Developers waited while the rule check copied records of earlier changes into a temporary folder and removed them again. The listed rules did not need those records.
- **Smallest change:** Leave three folders of records out of the temporary checkout and nothing else. Give that checkout its own file selection and clear inherited Git variables for the commands that locate and apply it.
- **Left out on purpose:** The merge, the list of rules and checks in the current working folder stay the same. The new case reads only the text of the listed files. A later helper or a walk over the whole tree could read a record without being caught. Windows was read, not tried.

### Summary of the change

The runner creates an empty linked checkout for the merged commit. It then asks Git to populate everything except upgrades/side-effects, .instar/instar-dev-decisions and .instar/instar-dev-traces.

### Decision-point inventory

The runner uses the current folder when the pushed commit is checked out and the merge gives the same tree. Only the separate checkout omits the folders.

### 1. Over-block

A quoted path can trip the text check even in an example. Review the reference before adding such a rule.

### 2. Under-block

The new case reads only the text of the listed files. It can miss a path built at runtime, a helper that opens a paper or a walk over the whole tree.

### 3. Level-of-abstraction fit

Simplest sound route: Git chooses which files to write when preparing the temporary checkout. The merged commit retains all files.

### Framework generality

The change runs in the local Git hook, independently of the agent framework.

### 4. Signal and authority

The rule list still combines the branch and main. The change gives no new permission to skip a rule. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

Git applies fixed directory patterns. No model chooses the files or decides whether the push proceeds.

### 5. Interactions

The commands that locate the selection file and populate the checkout ignore inherited Git variables. They use the temporary index and leave shared settings alone.

### 6. External surfaces

The change affects local development tools. It adds no setting or screen.

### 7. Multi-machine posture

The temporary checkout belongs to the computer running the push.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The same rule list can run with less temporary copying. The old runner has no exclusion list for the text check to read. Both the ordinary and linked checkout cases find old records in the temporary copy. The linked case reaches that failure before it compares staged entries.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The runner still removes its temporary folder and its registration when the check ends. It keeps no copy between pushes.

### Evidence pointers

tests/unit/pre-push-rule-tests.test.ts and tests/integration/pre-push-rule-tests-merged.test.ts. The old runner has no exclusion list for the text check to read. Both the ordinary and linked checkout cases find old records in the temporary copy. The linked case reaches that failure before it compares staged entries.

### Seen before

- **Searched:** The merge runner and its rule list were reviewed.
- **Found:** The runner populated a complete temporary checkout.
- **Difference:** A local selection now omits only the record folders.

### Constitution check

One completed run on 1 January 2027 at 16:05 Pacific, 113 standards, 2 possible points, both kept with reasons:

- **The new case finds only folder names written in the listed test files (Verify the State, Not Its Symbol):** kept, and named as a limit in the paper. For today's list the state itself was verified: every walk over files and every question to Git in the twelve listed tests was read, with their helpers, and the twelve ran and passed in a copy prepared this way. The case is a reminder for whoever adds a test later. A path put together in another way is not noticed by the case. A test that then misses its file fails in the smaller copy, and the push check refuses the push and names the test. A later rule that walks the whole tree could pass here without having looked at these folders; the full test run before landing uses a complete checkout and still sees them.
- **A harmless quoted path could make the case fail (Signal vs. Authority):** kept. The case judges no act of an agent and no message. It is a test of this repository about a fixed list of twelve files and can only fail when someone adds a test to that list or edits one. Without it, a listed test that needs a left-out folder would make the check refuse every push that needs the temporary copy, until the reason was found (read in the code, not seen). The case reports it to the person adding the test, with the name of the file. A false alarm ends by writing the path another way or correcting the case in the same change.

### Second-pass review

**Reviewer:** echo-small-failures, a session that did not write the code, on 1 January 2027

**Verdict:** PASS on the code

Read and tried: the runner with real pushes in an invented repository, from a linked copy with a staged file, for an ordinary checkout and for two kinds of partial checkout.

1. **The author's own files stay as they were.** Staged entries, the pattern file and the Git settings were the same after each push. The first version failed here: a push from a linked copy rewrote the author's index, because Git hands the hook its own variables. That version was withdrawn. The repair clears those variables for the commands that prepare the checkout, and a case covers it.
2. **No listed rule test misses the folders.** Every walk over files and every question to Git in the twelve listed tests was read, with the helpers they import. They look at the source, the design documents, the dashboard folders and the upcoming release notes, which all stay in the copy.
3. **The selection belongs to the temporary copy alone.** It holds the rule tests even when the author works with a partial checkout that leaves the tests out.

Afterwards the twelve rule tests ran in a copy prepared this way and passed.

Limits that stay: the new case reads only the text of the listed test files, so a later helper that opens a record, or a walk over the whole tree, would not be caught. Windows was read, not tried. The commands that run the tests still receive Git's variables, as before this change.

Tier 1. Runtime file: scripts/pre-push-rule-tests.mjs. Test file: tests/unit/pre-push-rule-tests.test.ts and tests/integration/pre-push-rule-tests-merged.test.ts.

- **Harm removed.** Developers waited while the rule check copied records of earlier changes into a temporary folder and removed them again. The listed rules did not need those records.
- **Smallest change.** Leave three folders of records out of the temporary checkout and nothing else. Give that checkout its own file selection and clear inherited Git variables for the commands that locate and apply it.
- **Left out on purpose.** The merge, the list of rules and checks in the current working folder stay the same. The new case reads only the text of the listed files. A later helper or a walk over the whole tree could read a record without being caught. Windows was read, not tried.
- **Over-block and under-block.** The text check can flag a quoted folder name even if the test never opens it.
- **Failure.** If Git cannot prepare the temporary copy, the check stops the push and gives the reason.
- **Does the server wait?** The existing time limit stays in place. The saving comes from writing and removing fewer files.
- **Layer and authority.** The rule list still combines the branch and main. The change gives no new permission to skip a rule. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The temporary checkout belongs to the computer running the push.
- **External surfaces.** The change affects local development tools. It adds no setting or screen.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

- **Searched:** The merge runner and its rule list were reviewed.
- **Found:** The runner populated a complete temporary checkout.
- **Difference:** A local selection now omits only the record folders.

### Constitution check

One completed run on 1 January 2027 at 16:05 Pacific, 113 standards, 2 possible points, both kept with reasons:

- **The new case finds only folder names written in the listed test files (Verify the State, Not Its Symbol):** kept, and named as a limit in the paper. For today's list the state itself was verified: every walk over files and every question to Git in the twelve listed tests was read, with their helpers, and the twelve ran and passed in a copy prepared this way. The case is a reminder for whoever adds a test later. A path put together in another way is not noticed by the case. A test that then misses its file fails in the smaller copy, and the push check refuses the push and names the test. A later rule that walks the whole tree could pass here without having looked at these folders; the full test run before landing uses a complete checkout and still sees them.
- **A harmless quoted path could make the case fail (Signal vs. Authority):** kept. The case judges no act of an agent and no message. It is a test of this repository about a fixed list of twelve files and can only fail when someone adds a test to that list or edits one. Without it, a listed test that needs a left-out folder would make the check refuse every push that needs the temporary copy, until the reason was found (read in the code, not seen). The case reports it to the person adding the test, with the name of the file. A false alarm ends by writing the path another way or correcting the case in the same change.

### Framework generality

The change runs in the local Git hook, independently of the agent framework.
