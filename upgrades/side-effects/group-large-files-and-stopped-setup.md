# Side-Effects Review — Group: Large files are checked and a stopped setup ends calmly

**Version / slug:** `group-large-files-and-stopped-setup`

**Change class:** correction — corrects: observed: Two checks before each commit read staged files and the list of their names with the standard limit of one megabyte. What was larger was skipped without a word.; Ctrl+C at a question of the installer printed an error with its whole trace. — surface: the two check scripts that run before a commit and the questions of the installer

1. **Harm, one per member:** (1) A change to one of the largest source files passed the check for outside readings without having been read. (2) It looked like a crash, and the person could not tell whether the answers given so far were kept.
2. **Smallest change:** (1) Both scripts read up to 32 megabytes. The check for outside readings stops the commit with one line when it cannot read, and the start file of the server carries the reasons the check asks for. (2) At that point the installer saves the progress first and then prints one calm line that says how to go on.
3. **Left out:** (1) The check that asks for a whole-path test still passes when it cannot read. What the checks look for, and their exceptions, stay as they are. (2) Questions inside later steps, such as the one for a sign-in token on a computer without a browser, are not changed. Every other error is shown as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Pre-commit checks now read large files instead of skipping them | group-large-files-and-stopped-setup.md | upgrades/side-effects/large-files-and-stopped-setup.eli16.md |
| Stopping the installer at a question ends calmly and saves progress | group-large-files-and-stopped-setup.md | upgrades/side-effects/large-files-and-stopped-setup.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** in both something went wrong in the wrong tone: a check skipped a file without a word, and a stopped setup looked like a crash, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the checks no setting is added. For the installer no setting is added.

## Side-effects questions

1. **Over-block:** A commit that touches a large file without the reasons the check asks for is stopped now. Before, it was skipped. None for ordinary answers. Only an interrupted question is caught.
2. **Under-block:** Files above 32 megabytes are not read. The one check stops on them, the other still lets them pass. An interruption inside a later step still shows the old error.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. No new right, and stopping is no consent. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The list during a merge still falls back to the whole list when it cannot be read. It uses the saving that exists already. If that fails, the line about saved progress is not printed.
6. **External surfaces:** Two scripts for people who work on Instar, and one comment in the start file of the server; One line in the terminal of the installer.
7. **Multi-machine posture:** They run on the computer where the commit is made. The saved progress stays on the computer that is being set up.
8. **Rollback cost:** revert the commit, or one member's files. For the checks: revert. Nothing is stored. For the installer: revert. Saved progress stays readable.

## Framework generality

The scripts run at a commit, whichever program wrote the change. The questions come before any program for the agent is chosen.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the three planned of 39 cases in its two test files fail. With it all 25957 cases of the 571 named files pass.
- Without the change exactly the four planned of 57 cases in its test file fail. With it all 19716 cases of the 146 named files pass.

## 6b. Operator-surface quality

No page changes for the checks. No web page changes. One line in the terminal is new.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. Each script runs once for each commit and ends. The installer saves once and ends.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Pre-commit checks now read large files instead of skipping them: 2026-11-15 #3197 "safe-merge reads gh output up to 64 MiB".
  - Stopping the installer at a question ends calmly and saves progress: Earlier landed changes: none near. Words searched: calmly, aborterror, rethrown, installer, saves, stopping, interruptions, progress.
- **Differs:** One script already read file contents with 32 megabytes. The list of names and the other script did not. A missing answer without a person at the terminal already ended calmly. An interrupted question did not.

## Constitution check

Checked for each change by 1 January 2027 (one check for the two scripts; one check for the installer), every run completed; every point is answered in the member's record: One completed check for the two scripts with two possible points, both answered in the record, One completed check for the installer with one possible point, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Pre-commit checks now read large files instead of skipping them

- **Harm:** The pre-commit check for external-state detection read each staged source file and the list of staged file names with the default one-megabyte buffer limit. Whenever a staged source file exceeded one megabyte, the read failed, the error handler skipped the file silently, and the commit passed unchecked. Whenever the list of staged file names exceeded one megabyte, both pre-commit checks caught the error and treated the commit as having no staged files.
- **Smallest change:** Raise the git read buffer limit to thirty-two megabytes for the staged file list and staged file contents in the Rule 3 coverage check, and for the staged file list in the end-to-end pairing check (which already used that limit for contents). Make read errors in the Rule 3 coverage check print an error and stop the commit instead of passing silently. Add the required Rule 3.1 rationale comment to src/commands/server.ts and its row in the state-detector registry, so commits to that file are not blocked once it is read.
- **Left out on purpose:** In the end-to-end pairing check, read errors on the staged file list or file contents still fall back to empty output rather than stopping the commit. Files or staged file lists larger than thirty-two megabytes remain above the buffer limit: the Rule 3 coverage check now stops with an error on them, while the end-to-end pairing check still falls back to empty output. In the Rule 3 coverage check, a failure in the merge-specific file list read still falls back to the full staged list. Neither check changes its detection patterns, exemptions, or any runtime agent behavior.

### Summary of the change

Raise the git read buffer limit from one megabyte to thirty-two megabytes in scripts/check-rule3-coverage.cjs and scripts/check-e2e-pairing.cjs, make read errors in scripts/check-rule3-coverage.cjs print to stderr and exit with code one instead of silently skipping, and add the required Rule 3.1 rationale comment and registry row for src/commands/server.ts.

### Decision-point inventory

In scripts/check-rule3-coverage.cjs, the merge-branch staged file list read, the default staged file list read, and the staged file content read all use the thirty-two-megabyte limit; the merge-branch read still falls back to the full staged list on error, and the default list read and content read fail closed. In scripts/check-e2e-pairing.cjs, stagedFiles now matches stagedContent at thirty-two megabytes. For src/commands/server.ts the change brings both things the check wants: the Rule 3.1 rationale comment and a row in the registry.

### 1. Over-block

Large source files that already contained flagged patterns without a Rule 3.1 rationale comment will now be blocked when staged; src/commands/server.ts receives its rationale comment and its registry row in this change so commits to it are not blocked. A staged file or file list above thirty-two megabytes, or a git read error, will block the Rule 3 coverage check until resolved.

### 2. Under-block

In scripts/check-e2e-pairing.cjs, stagedFiles still returns an empty list if reading fails above thirty-two megabytes, and stagedContent still returns an empty string if a staged server file cannot be read. In scripts/check-rule3-coverage.cjs, a file or staged file list larger than thirty-two megabytes is rejected as unreadable rather than scanned.

### 3. Level-of-abstraction fit

Simplest sound route: The buffer cap is raised directly on the existing git execSync calls inside the pre-commit scripts rather than adding a separate checker or wrapper.

### Framework generality

Applies equally regardless of agent framework, because both scripts run only at repository commit time.

### 4. Signal and authority

No new authority is added. Both scripts are existing pre-commit checks; the change removes a silent bypass caused by the default buffer limit and keeps the existing exemption comments and environment bypass unchanged. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Works alongside the existing merge-head handling, state-detector registry lookup, exemption comments, and end-to-end pairing skip variable without changing any of those contracts.

### 6. External surfaces

No user-facing message, page, setting, route, or runtime file changes. On read failure, scripts/check-rule3-coverage.cjs now prints an error line to stderr and exits with code one.

### 7. Multi-machine posture

Local to the developer machine where git commits are created. Nothing changes at runtime or across paired agent machines.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Large source files and long staged file lists are no longer silently skipped by the pre-commit checks, and read failures in the Rule 3 coverage check now stop the commit visibly. Without the change, the planned cases fail on their assertions: checking a staged source file larger than one megabyte, checking a source file behind a list of names larger than one megabyte, and asking for a paired test behind a list of names larger than one megabyte. With the change all three pass.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Both scripts run once per commit and exit immediately. No background process, timer, or recurring job is added.

### Evidence pointers

tests/unit/scripts/check-rule3-coverage.test.ts and tests/unit/scripts/check-e2e-pairing.test.ts. Without the change, the planned cases fail on their assertions: checking a staged source file larger than one megabyte, checking a source file behind a list of names larger than one megabyte, and asking for a paired test behind a list of names larger than one megabyte. With the change all three pass.

### Seen before

- **Searched:** the pre-commit scripts changed in this diff and their unit tests.
- **Found:** scripts/check-e2e-pairing.cjs already raised maxBuffer to thirty-two megabytes for stagedContent while leaving stagedFiles at the default one-megabyte limit; scripts/check-rule3-coverage.cjs still used the default limit for both list and content reads and silently skipped unreadable files.
- **Difference:** this change aligns the buffer limit across the staged file list and content reads in both checks and makes read failures stop the commit in scripts/check-rule3-coverage.cjs.

### Constitution check

One completed run, 113 standards, two possible points, answered here. Nothing was changed for them.

- **The end-to-end pairing check still treats a failed read as an empty list.** True, and older than this change. Its only known failure, a list longer than the limit, is gone with the higher limit. What happens when Git itself cannot answer stays as it was and is named as a limit in the review.
- **Thirty-two megabytes is a fixed number.** It is the limit the pairing check already used for file contents, and far above every source file in this repository. A file above it is not skipped: the check says its name and stops the commit, so the limit would be seen at once and can be raised.

### Second-pass review

**Reviewer:** Constitutional Alignment, another session than the builder and the session that prepared the heads.

**Verdict:** PASS on the code, on 1 January 2027 (message bdf70885).

1. The reviewer read the whole difference to the version before and the whole change.
2. Would the stricter check refuse a file that is right? The reviewer ran the new script against the registry and the real server file of this head: it ends without an error. An earlier version would have refused that file; the missing registry row and its comment are part of the change now.
3. Are the row and the comment true? Yes, for the places the reviewer named.
4. Does the tree without the repair differ in anything else? No: only in the two scripts, the registry row and the comment.
5. The test files were not run by the reviewer; the results stand in the evidence.

Tier 1. Runtime file: scripts/check-rule3-coverage.cjs, scripts/check-e2e-pairing.cjs, src/commands/server.ts and specs/provider-portability/06-state-detector-registry.md. Test file: tests/unit/scripts/check-rule3-coverage.test.ts and tests/unit/scripts/check-e2e-pairing.test.ts.

- **Harm removed.** The pre-commit check for external-state detection read each staged source file and the list of staged file names with the default one-megabyte buffer limit. Whenever a staged source file exceeded one megabyte, the read failed, the error handler skipped the file silently, and the commit passed unchecked. Whenever the list of staged file names exceeded one megabyte, both pre-commit checks caught the error and treated the commit as having no staged files.
- **Smallest change.** Raise the git read buffer limit to thirty-two megabytes for the staged file list and staged file contents in the Rule 3 coverage check, and for the staged file list in the end-to-end pairing check (which already used that limit for contents). Make read errors in the Rule 3 coverage check print an error and stop the commit instead of passing silently. Add the required Rule 3.1 rationale comment to src/commands/server.ts and its row in the state-detector registry, so commits to that file are not blocked once it is read.
- **Left out on purpose.** In the end-to-end pairing check, read errors on the staged file list or file contents still fall back to empty output rather than stopping the commit. Files or staged file lists larger than thirty-two megabytes remain above the buffer limit: the Rule 3 coverage check now stops with an error on them, while the end-to-end pairing check still falls back to empty output. In the Rule 3 coverage check, a failure in the merge-specific file list read still falls back to the full staged list. Neither check changes its detection patterns, exemptions, or any runtime agent behavior.
- **Over-block and under-block.** Commits touching a staged source file larger than one megabyte that contains a flagged state-detection pattern without a rationale comment and registry entry or canary will now be blocked as intended, whereas before they were silently skipped. A git read error in the Rule 3 coverage check now also stops the commit instead of passing.
- **Failure.** In scripts/check-rule3-coverage.cjs, if reading the staged file list or a staged source file fails, the script writes an error line to stderr and exits with code one. Deleted files are filtered out by --diff-filter=ACMR before reading so they do not trigger a read error. In scripts/check-e2e-pairing.cjs, read errors still return an empty list or empty content as before.
- **Does the server wait?** No. Both scripts run synchronously at commit time as before, with a higher memory cap on the git child-process output buffer.
- **Layer and authority.** No new authority is added. Both scripts are existing pre-commit checks; the change removes a silent bypass caused by the default buffer limit and keeps the existing exemption comments and environment bypass unchanged. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Local to the developer machine where git commits are created. Nothing changes at runtime or across paired agent machines.
- **External surfaces.** No user-facing message, page, setting, route, or runtime file changes. On read failure, scripts/check-rule3-coverage.cjs now prints an error line to stderr and exits with code one.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: Active on the next local commit after pulling the change.

### Seen before

- **Searched:** the pre-commit scripts changed in this diff and their unit tests.
- **Found:** scripts/check-e2e-pairing.cjs already raised maxBuffer to thirty-two megabytes for stagedContent while leaving stagedFiles at the default one-megabyte limit; scripts/check-rule3-coverage.cjs still used the default limit for both list and content reads and silently skipped unreadable files.
- **Difference:** this change aligns the buffer limit across the staged file list and content reads in both checks and makes read failures stop the commit in scripts/check-rule3-coverage.cjs.

### Constitution check

One completed run, 113 standards, two possible points, answered here. Nothing was changed for them.

- **The end-to-end pairing check still treats a failed read as an empty list.** True, and older than this change. Its only known failure, a list longer than the limit, is gone with the higher limit. What happens when Git itself cannot answer stays as it was and is named as a limit in the review.
- **Thirty-two megabytes is a fixed number.** It is the limit the pairing check already used for file contents, and far above every source file in this repository. A file above it is not skipped: the check says its name and stops the commit, so the limit would be seen at once and can be raised.

### Framework generality

Applies equally regardless of agent framework, because both scripts run only at repository commit time.

## Member: Stopping the installer at a question ends calmly and saves progress

- **Harm:** When a person pressed Ctrl+C at a question during setup, the installer printed an unhandled AbortError with a stack trace instead of stopping cleanly. It looked like a crash and did not tell the person whether setup had saved their place.
- **Smallest change:** Catch an AbortError while waiting for an interactive question answer in the installer flow engine, save the unfinished progress first, print a blank line and the calm stop line, and return the needs-answers status.
- **Left out on purpose:** Every other error while asking is still rethrown unchanged. Interactive prompts inside later step handlers, such as the question for a sign-in token on a computer without a browser, and interruptions that do not raise AbortError are not changed here.

### Summary of the change

In runInstallFlow, wrap obtainAnswer in a try/catch so an Error named AbortError saves progress with stop("needs-answers") first, then prints a blank line and the calm stop line, and returns that status. All other errors are rethrown.

### Decision-point inventory

Only an Error with name "AbortError" thrown by obtainAnswer triggers the calm stop. Saving runs before printing. Any other thrown value is rethrown unchanged.

### 1. Over-block

None. No valid answer, preset answer or install step is refused or delayed.

### 2. Under-block

Interactive prompts inside step handlers (such as a secret-token prompt) and interruptions that do not throw AbortError are not caught by this branch.

### 3. Level-of-abstraction fit

Simplest sound route: Handled directly around obtainAnswer in runInstallFlow, where the state machine already owns the cursor and calls stop.

### Framework generality

The installer question loop runs before any agent framework starts, so the same behaviour applies to every AI door.

### 4. Signal and authority

No permission, consent or decision changes. Stopping at a question saves the unfinished install as needing answers and runs no further setup step. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Uses the existing stop("needs-answers") path and progress ledger without changing the ledger format, state machine transitions or consent rules.

### 6. External surfaces

One blank line and one calm stop line printed in the terminal after saving progress when Ctrl+C interrupts a setup question. An install started with --restart names the way on without that option. No new flag, setting, route or dashboard page.

### 6b. Operator-surface quality

No web page, card or button changes; the only user-visible surface is one terminal line printed by src/commands/install/engine.ts when a person presses Ctrl+C at a setup question.

1. **Leads with its primary action:** the line states what happened ("Setup stopped. Your progress is saved.") and the exact next step ("Run the same install command again to continue.").
2. **Raw internals as primary content:** removed. The raw AbortError and stack trace are no longer shown to the person.
3. **Destructive actions de-emphasized:** there is none; earlier answers stay saved in the progress ledger.
4. **Plain language at phone width:** three short plain sentences on one line, printed only after the save succeeds.

**Agent proposes, operator approves:** unchanged. Stopping at a question grants no consent and runs no installation step.

### 6c. Delight the user

Pressing Ctrl+C during setup used to dump an AbortError and stack trace, which felt like a crash and left the person unsure whether their answers were lost. Now setup stops calmly, confirms that progress is saved, and tells them how to pick up where they left off.

- Screenshots: no visible change — no page, card or button is drawn; only the last sentence in the terminal differs.

### 7. Multi-machine posture

The installer and its progress ledger stay on the computer being set up. Nothing is sent or copied to another computer.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Pressing Ctrl+C at an installer question now stops cleanly after saving progress instead of printing an unhandled error trace. On the code before the change, four planned cases fail on their assertions: stopping at a later question and continuing from there on the next run, stopping at the first question and being asked it again, a save that fails after the stop, and a stop in an install that was started with --restart. With the change all of them pass.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change exits the current interactive prompt after one ledger save. It starts no background task, timer or retry loop.

### Evidence pointers

tests/unit/install-flow.test.ts. On the code before the change, four planned cases fail on their assertions: stopping at a later question and continuing from there on the next run, stopping at the first question and being asked it again, a save that fails after the stop, and a stop in an install that was started with --restart. With the change all of them pass.

### Seen before

- **Searched:** the installer flow engine (src/commands/install/engine.ts) and its unit tests (tests/unit/install-flow.test.ts).
- **Found:** non-interactive missing answers and failed step handlers already stopped through stop(...), while an interactive question abort escaped obtainAnswer unhandled.
- **Difference:** an AbortError while waiting for a question answer now saves progress first, prints the calm stop line and returns needs-answers.

### Constitution check

One completed run, 113 standards, one possible point, answered here. Nothing was changed for it.

- **The line tells the person to run a command.** The person is in a terminal, has just run that command and has stopped it themselves. No agent exists on this computer yet that could go on for them, and starting again by itself would act against their stop. The line only names the way back for the moment they want it.

### Second-pass review

**Reviewer:** Easy Setup, another session than the builder and the session that prepared the heads.

**Verdict:** PASS on the code and on the words, on 1 January 2027 (message 8a8b300e).

1. The reviewer read the whole source difference and the tests, without running them.
2. Is the progress saved before the sentence says so? Yes. The saved state comes before both sentences.
3. Does the sentence name the right way on? Yes. Only an install started with the restart option tells the person to leave that option out; every other one says to run the same command again.
4. Are the tests of both trees the same? Yes, and the difference is clean.
5. Outside this change: the separate question for a token keeps its own behavior.

Tier 1. Runtime file: src/commands/install/engine.ts and src/commands/install.ts. Test file: tests/unit/install-flow.test.ts.

- **Harm removed.** When a person pressed Ctrl+C at a question during setup, the installer printed an unhandled AbortError with a stack trace instead of stopping cleanly. It looked like a crash and did not tell the person whether setup had saved their place.
- **Smallest change.** Catch an AbortError while waiting for an interactive question answer in the installer flow engine, save the unfinished progress first, print a blank line and the calm stop line, and return the needs-answers status.
- **Left out on purpose.** Every other error while asking is still rethrown unchanged. Interactive prompts inside later step handlers, such as the question for a sign-in token on a computer without a browser, and interruptions that do not raise AbortError are not changed here.
- **Over-block and under-block.** None for normal answers or unexpected errors. Only an Error named AbortError while waiting for a question answer is caught; all other errors are rethrown.
- **Failure.** If saving the progress ledger throws, stop("needs-answers") fails before the calm stop line is printed, so the installer never claims progress was saved when the write failed.
- **Does the server wait?** No. The ledger is saved once and the stop line is printed immediately when the prompt aborts.
- **Layer and authority.** No permission, consent or decision changes. Stopping at a question saves the unfinished install as needing answers and runs no further setup step. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The installer and its progress ledger stay on the computer being set up. Nothing is sent or copied to another computer.
- **External surfaces.** One blank line and one calm stop line printed in the terminal after saving progress when Ctrl+C interrupts a setup question. An install started with --restart names the way on without that option. No new flag, setting, route or dashboard page.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: Active as soon as the updated installer runs: pressing Ctrl+C at a setup question saves progress and prints the calm stop line instead of an error trace.

### Seen before

- **Searched:** the installer flow engine (src/commands/install/engine.ts) and its unit tests (tests/unit/install-flow.test.ts).
- **Found:** non-interactive missing answers and failed step handlers already stopped through stop(...), while an interactive question abort escaped obtainAnswer unhandled.
- **Difference:** an AbortError while waiting for a question answer now saves progress first, prints the calm stop line and returns needs-answers.

### Constitution check

One completed run, 113 standards, one possible point, answered here. Nothing was changed for it.

- **The line tells the person to run a command.** The person is in a terminal, has just run that command and has stopped it themselves. No agent exists on this computer yet that could go on for them, and starting again by itself would act against their stop. The line only names the way back for the moment they want it.

### Framework generality

The installer question loop runs before any agent framework starts, so the same behaviour applies to every AI door.
