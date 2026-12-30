# Side-Effects Review — Group: the command guard asks for the harm itself, and its test no longer stops by chance

**Version / slug:** `group-guard-asks-for-the-harm-and-steady-guard-test`

**Change class:** correction — corrects: observed: on 29 December 2026 the guard for destructive commands was seen to stop folders far below the disk, disk copies into a plain file, notes with database words and a reset in the own clean work copy, and to let one forced removal go on that could reach the whole disk; on 29 and 30 December 2026 the test of the command guard was red by chance in about three of 35 runs, always in the case that hands a very long text to the guard — surface: every session whose shell commands pass the guard and every test run that holds this file

1. **Harm, one per member:** (1) Work stands still when a session names a deeper folder inside a script text, writes a note with database words or resets its own clean work copy. And a forced removal of a name that may be empty, with only a slash or a star behind it, went on, although that can be the whole disk. (2) A change that is right is stopped by chance, and somebody looks for a fault that is not there. The program that hands over the long text sometimes stood still when the text went through a pipe.
2. **Smallest change:** (1) Each rule asks for its own harm: whether the target is the disk itself, whether a copy writes to a device, whether a database program gets the words, whether the work copy is the own, clean and saved one. LIVE: with the installation, no setting is needed. (2) The test hands its long text over from a file. No expected answer is weaker and the guard itself is not touched. LIVE: with the landing, it changes a test only.
3. **Left out:** (1) A setting, a list of exceptions or a question to a person. The rules for a push by force and for formatting a disk are unchanged. (2) The guard, the length of the text and every other case of the file.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The command guard reads what a command does in its last three rules | group-guard-asks-for-the-harm-and-steady-guard-test.md | upgrades/side-effects/guard-asks-for-the-harm-and-steady-guard-test.eli16.md |
| A guard test reads its long text from a file | group-guard-asks-for-the-harm-and-steady-guard-test.md | upgrades/side-effects/guard-asks-for-the-harm-and-steady-guard-test.eli16.md |

`dangerous-command-guard-fail-closed.test.ts` gets the pull request table of S2448 and the long text from a file of S2521. S2521 stands on S2448. The joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both belong to the command guard and edit the same test file, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** S2521 changes only how a test of the guard hands over its text, so it does not touch what S2448 changes in the guard.
- **Which setting removes it?** For the guard a revert is the way back. For the test a revert is enough.

## Side-effects questions

1. **Over-block:** Some harmless texts are still refused, for example a removal of the whole disk quoted inside a program text that also starts other programs. The test refuses nothing that it accepted before.
2. **Under-block:** A form of harm that no rule names goes on as before. A pipe that stands still in a real call would not be seen by this test; the guard then refuses, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The guard refuses less in four rules and more in one; nobody gets a new right. The test gives nobody a right. See docs/signal-vs-authority.md.
5. **Interactions:** S2521 changes only how a test of the guard hands over its text, so it does not touch what S2448 changes in the guard. It is the base of the other change of the guard in this group. It stands on the other change of this group, which edits the same test file.
6. **External surfaces:** One more line in a refusal that says what was found, and a record on the machine that only its owner reads; None, it is a test.
7. **Multi-machine posture:** Each machine runs its own copy of the guard and writes its own record. The test runs alike on every machine.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the guard is written anew at the next update. After a revert the test hands its text through a pipe again.

## Framework generality

The guard has three installed forms with one reading, for each agent program the same. The test covers the same installed form of the guard as before.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change and joined with the main line exactly 273 of the 2812 cases of the seven test files fail. With it all 4543 cases of the 96 named files pass on Linux and a Mac, none skipped.
- There is no failing run by plan, because the old test fails only by chance. Measured on a Mac: 7 of 4,995 starts with the long text through a pipe never ended, and none of 4,419 with the same text from a file. All 1309 cases of the three named files pass, none skipped.

## 6b. Operator-surface quality

No page for the guard. No page for the test.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added by either of the two. The guard adds no loop. The test adds no loop.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The command guard reads what a command does in its last three rules: 2026-12-29 #5696 "The command guard stops real harm and no longer stops texts that only mention it"; 2026-12-25 #5263 "A named folder that begins with a dot is not the current folder".
  - A guard test reads its long text from a file: 2026-12-24 #5067 "The watchdog progress test waits until its pipe has a reader"; 2026-12-27 #5523 "A test hands git a large input as a file"; 2026-12-28 #5595 "A command that waits for a slower program is left alone".
- **Differs:** These rules matched words before; now they use the reading the other rules already had. The long text went through a pipe before; now it comes from a file.

## Constitution check

Checked for each change by 30 December 2026 (one check for the last rules; one check for the test of the guard), every run completed; every point is answered in the member's record: One completed check for the last rules of the guard with one point, answered in its record, One completed check for the test of the guard with one point about a sentence, changed in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The command guard reads what a command does in its last three rules

- **Harm:** work stands still, and one real harm is missed. A session that names a deeper folder inside a script text, writes a note with database words or resets its own clean work copy is refused. A forced removal of a name that may be empty, with only a slash or a star behind it, went on: when it is empty, that is the whole disk.
- **Smallest change:** each rule asks for its own harm. Is the target the disk itself? Does the copy write to a device? Does a database program get these words? Is this work copy the own, clean and saved one? Where the answer is no harm, the command goes on and its form is recorded. A name that may be empty, with only a slash or a star behind it, counts as the disk; with a folder behind it, it does not.
- **Left out on purpose:** a setting, a list of exceptions or a question to a person. The rules for a push by force and for formatting a disk are unchanged.

### Summary of the change

disk_meant() decides whether a target in an unreadable text is the disk; filled() puts in the one known value of a variable and leaves the others unknown. The disk copy rule asks for a device, the database rule for a program that gets the words or for a statement typed as the command itself, and the reset rule asks Git about the own work copy. to_script() treats words handed to a script file as data unless that script is written or copied in the same command.

### Decision-point inventory

The rules keep their authority to refuse. Each refusal now names a harm it found. The guard is still only a hook in front of the shell and no proof against a program that hides its act.

### 1. Over-block

Named above: a whole-disk removal quoted inside a program text that starts other programs stays refused, and so does a whole system folder.

### 2. Under-block

A deeper folder in a text the guard cannot follow goes on and is recorded by its form. Database words that a script takes from a file go on. A reset in a work copy that this session did not make stays refused.

### 3. Level-of-abstraction fit

Simplest sound route: the guard itself: only there the whole command stands before it runs.

### Framework generality

claude-code and codex-cli run the same guard before a shell command. gemini-cli and the others that take the installed guard get the same text; an engine without such a hook is unchanged.

### 4. Signal and authority

The guard refuses less in four rules and more in one; no new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It stands on the change before it on the same guard and uses its record of passes. The separate rule for the code host is asked about the text without harmless bodies, which also corrects the place where a part begins.

### 6. External surfaces

The refusal itself carries one more line, "Found: ...", and the file .instar/logs/dangerous-command-passes.jsonl on the machine, readable by its owner only.

### 7. Multi-machine posture

Each machine runs its own copy and writes its own record. Which work copy belongs to a session is noted on that machine only. For a team: the record names a session, never a person, and holds no command.

### 8. Rollback cost

Revert the commit; the guard is written anew at the next update. The record stays and may be deleted.

### Conclusion

Every rule of the guard that this change touches now refuses a harm that it can name, and a removal of a name that may be empty, with only a slash or a star behind it, no longer slips through. Without the change exactly 273 cases of the changed tests fail. In 231 of them a harmless command is refused; in 42 a harm goes on that is now stopped. Every other dangerous example is refused by the old guard and by the new one.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One line for each yes that an older rule would have refused, one file with a size limit. Nobody is asked and nothing is repeated.

### Evidence pointers

the cases of all rules in tests/helpers/dangerousCommandGuardAnchorCases.ts, the pull request table in tests/unit/dangerous-command-guard-fail-closed.test.ts, the database cases in tests/unit/dangerous-command-guard-command-context.test.ts, and a new file, tests/unit/dangerous-command-guard-own-work.test.ts, that works on real small work copies and databases made for the test. Without the change exactly 273 cases of the changed tests fail. In 231 of them a harmless command is refused; in 42 a harm goes on that is now stopped. Every other dangerous example is refused by the old guard and by the new one.

### Seen before

- **Searched:** the guard in its three installed forms, its tests, and the changes to it since the autumn.
- **Found:** the rules for removals and for the code host already judge the target; the rules for the disk in unreadable texts, disk copies, database words and resets still matched words.
- **Differs:** those rules now use the same reading, and a refusal says what was found.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named one point.

- **The guard decides by fixed rules what a command does; no model reads the whole.** Right, and this change does not end it. It moves the rules in the direction the standard asks for: four of them stopped at a word and now ask for the harm itself, so fewer commands are stopped without a harm. One refusal is new: a forced removal of a name that may be empty, with only a slash or a star behind it. When it is empty, that is the whole disk. We have not seen this harm happen. It is refused all the same, because it is the one exception for guards: it destroys everything and cannot be undone. What the rules cannot read is not refused for that; it goes on and is recorded by its form. A command that stays refused for a named harm can be done in another, safer way, and the refusal says what was found.

**Simplest route.** The same reading of the command that the guard already does, asked one more question per rule. A second program or a list of exceptions was not needed.

### Second-pass review

**Reviewer:** echo-identity-and-security-levels, not the author
**Verdict:** PASS on the code, given again after repairs

- Before the code was written the reviewer set one limit: words that change a database may run only in a throwaway test database in the session's own scratch space, never in a shared, linked or unclear one.
- After the first PASS the author found a gap: a setting such as GIT_DIR can lead Git to another folder than the one the command names. A hard reset stays stopped when such a setting is in the text or in the session. The reviewer read that difference and passed it.
- A later look showed that what runs between two resets of one command could change the copy unseen. The first signed version was withdrawn for it before it was issued. Now everything up to the last reset is looked at, and a reset in a loop is refused.
- The reviewer then found that a reset called from a folder below missed unsaved files elsewhere in the copy. The whole copy is now looked at, and so are names that differ only in capital letters, a folder that becomes a file, and a file whose edits Git was told not to show.
- One kind of removal is newly refused and is named as such: a name that may be empty, with only a slash or a star behind it.
- The reviewer read the source and the changed expectations, tried the check for unsaved files by itself on invented copies without any reset, and did not run the full tests. The runs stand below as evidence of their own.

Tier 1. Runtime file: src/core/dangerousCommandAnchor.ts, src/core/prMergeGuard.ts, the template of the guard, and a few lines each in src/core/PostUpdateMigrator.ts and src/commands/init.ts. Test file: the cases of all rules in tests/helpers/dangerousCommandGuardAnchorCases.ts, the pull request table in tests/unit/dangerous-command-guard-fail-closed.test.ts, the database cases in tests/unit/dangerous-command-guard-command-context.test.ts, and a new file, tests/unit/dangerous-command-guard-own-work.test.ts, that works on real small work copies and databases made for the test.

- **Harm removed.** Work stands still, and one real harm is missed. A session that names a deeper folder inside a script text, writes a note with database words or resets its own clean work copy is refused. A forced removal of a name that may be empty, with only a slash or a star behind it, went on: when it is empty, that is the whole disk.
- **Smallest change.** Each rule asks for its own harm. Is the target the disk itself? Does the copy write to a device? Does a database program get these words? Is this work copy the own, clean and saved one? Where the answer is no harm, the command goes on and its form is recorded. A name that may be empty, with only a slash or a star behind it, counts as the disk; with a folder behind it, it does not.
- **Left out on purpose.** A setting, a list of exceptions or a question to a person. The rules for a push by force and for formatting a disk are unchanged.
- **Over-block and under-block.** Less than before. Some harmless texts are still refused, for example a whole-disk removal quoted inside a program text that also starts other programs.
- **Failure.** If the reading fails or breaks off, the refusal stays, as before. If the record cannot be written, the answer is the same. If Git gives no clear answer about a work copy, the reset is refused. It is refused too when a setting such as GIT_DIR could lead Git to another folder than the one named, when anything that may change files runs between two resets of one command, and in a loop. Files that Git does not hold are looked for in the whole work copy, also when the reset is called in a folder below.
- **Does the server wait?** Hardly. The question to Git about a work copy is asked only for a reset, and it has a short time limit; no answer means no.
- **Layer and authority.** The guard refuses less in four rules and more in one; no new authority. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine runs its own copy and writes its own record. Which work copy belongs to a session is noted on that machine only. For a team: the record names a session, never a person, and holds no command.
- **External surfaces.** The refusal itself carries one more line, "Found: ...", and the file .instar/logs/dangerous-command-passes.jsonl on the machine, readable by its owner only.
- **Rollback.** Revert the commit; the guard is written anew at the next update. The record stays and may be deleted.
- LIVE: on with the installation; no setting is needed.

### Seen before

- **Searched:** the guard in its three installed forms, its tests, and the changes to it since the autumn.
- **Found:** the rules for removals and for the code host already judge the target; the rules for the disk in unreadable texts, disk copies, database words and resets still matched words.
- **Differs:** those rules now use the same reading, and a refusal says what was found.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named one point.

- **The guard decides by fixed rules what a command does; no model reads the whole.** Right, and this change does not end it. It moves the rules in the direction the standard asks for: four of them stopped at a word and now ask for the harm itself, so fewer commands are stopped without a harm. One refusal is new: a forced removal of a name that may be empty, with only a slash or a star behind it. When it is empty, that is the whole disk. We have not seen this harm happen. It is refused all the same, because it is the one exception for guards: it destroys everything and cannot be undone. What the rules cannot read is not refused for that; it goes on and is recorded by its form. A command that stays refused for a named harm can be done in another, safer way, and the refusal says what was found.

**Simplest route.** The same reading of the command that the guard already does, asked one more question per rule. A second program or a list of exceptions was not needed.

### Framework generality

claude-code and codex-cli run the same guard before a shell command. gemini-cli and the others that take the installed guard get the same text; an engine without such a hook is unchanged.

## Member: A guard test reads its long text from a file

- **Harm:** one test of the command guard stops now and then for thirty seconds on a Mac and then fails, although nothing is wrong. Three of about thirty-five recorded runs failed on it alone, two of them runs of changes that have nothing to do with the guard. Each time a finished change waits for a new run.
- **Smallest change:** the test writes each text to a file in its own throwaway folder and gives the program the open file as its input. Before, Node handed the text over through a pipe, and with a text above 64 KB that sometimes never ended.
- **Left out on purpose:** the guard itself, the other tests of the guard, a longer time limit and an automatic second try. A longer limit would only wait longer, and a second try would hide a real stop.

### Summary of the change

The loop over the example texts writes each one to a file in the test's own folder, opens it, starts the program with it as input and closes it again.

### Decision-point inventory

None is added.

### 1. Over-block

None. The guard is not touched.

### 2. Under-block

The test no longer proves that the program can take a long text through a pipe from Node. In real use a shell feeds the guard, and other cases still start the whole guard that way.

### 3. Level-of-abstraction fit

Simplest sound route: the one test that hands over the long text.

### Framework generality

The test starts the part of the guard that writes the record. It names no agent program and no model.

### 4. Signal and authority

None is added. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It stands on the change of the guard before it, because both touch the same test file.

### 6. External surfaces

None. One test file.

### 7. Multi-machine posture

A test in the repository. It runs the same way on every computer; the stop was seen on Macs.

### 8. Rollback cost

Revert the commit.

### Conclusion

The test checks the same as before, without the pipe on which it was seen to stop. In 4,419 starts on one Mac the new way did not stop once; that is a measurement and no proof that it never can. Measured on a Mac: with the long text through a pipe 7 of 4,995 starts never ended; with the same text from a file none of 4,419, and with a short text through a pipe none of 1,603.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, start or repeat is added.

### Evidence pointers

tests/unit/dangerous-command-guard-fail-closed.test.ts, the case that labels a refused command by fixed words. Measured on a Mac: with the long text through a pipe 7 of 4,995 starts never ended; with the same text from a file none of 4,419, and with a short text through a pipe none of 1,603.

### Seen before

- **Searched:** the tests of the guard for other long texts handed to a program, and the recorded runs for the same failure.
- **Found:** one case with a text above 64 KB; it is the only one of the guard's tests that ever ran longer than fifteen seconds in the recorded runs.
- **Differs:** no earlier change touched the way this text is handed over.

### Constitution check

The check was completed on this record on 30 December 2026, against 113 standards. The run named one point.

- **The record said that the test no longer stops by chance, which the measurement does not prove.** Right, and changed. The record now says what was seen: with the old way 7 of 4,995 starts never ended, with the new way none of 4,419, all on one Mac. That shows a cause and a way around it. It does not show that the test can never stop.

**Simplest route.** The same text from a file. A longer limit or a second try would only hide the stop.

### Second-pass review

**Reviewer:** echo-small-failures-big-delays, not the author
**Verdict:** PASS on the code

- The program reads its whole input, so a file gives it the same bytes as the pipe. All nine texts, their labels, the end code and the time limit are unchanged.
- The long text keeps its length, so the place where the program cuts it is still tried.
- Each text is written and opened anew, the file is closed also after a failure, and it lies in the case's own folder.
- The reviewer asked that the cause be called measured and not proven: it is shown that the pipe stands still and the file did not, not why.
- The reviewer read the change and ran nothing. The runs stand below as evidence of their own.

Tier 1. Runtime file: none; no source file changes. Test file: tests/unit/dangerous-command-guard-fail-closed.test.ts, the case that labels a refused command by fixed words.

- **Harm removed.** One test of the command guard stops now and then for thirty seconds on a Mac and then fails, although nothing is wrong. Three of about thirty-five recorded runs failed on it alone, two of them runs of changes that have nothing to do with the guard. Each time a finished change waits for a new run.
- **Smallest change.** The test writes each text to a file in its own throwaway folder and gives the program the open file as its input. Before, Node handed the text over through a pipe, and with a text above 64 KB that sometimes never ended.
- **Left out on purpose.** The guard itself, the other tests of the guard, a longer time limit and an automatic second try. A longer limit would only wait longer, and a second try would hide a real stop.
- **Over-block and under-block.** None. The test expects exactly what it expected before.
- **Failure.** If the file cannot be written or read, the test fails at once and says so.
- **Does the server wait?** None. No server code changes.
- **Layer and authority.** None is added. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A test in the repository. It runs the same way on every computer; the stop was seen on Macs.
- **External surfaces.** None. One test file.
- **Rollback.** Revert the commit.
- LIVE: with its landing; tests run from the repository

### Seen before

- **Searched:** the tests of the guard for other long texts handed to a program, and the recorded runs for the same failure.
- **Found:** one case with a text above 64 KB; it is the only one of the guard's tests that ever ran longer than fifteen seconds in the recorded runs.
- **Differs:** no earlier change touched the way this text is handed over.

### Constitution check

The check was completed on this record on 30 December 2026, against 113 standards. The run named one point.

- **The record said that the test no longer stops by chance, which the measurement does not prove.** Right, and changed. The record now says what was seen: with the old way 7 of 4,995 starts never ended, with the new way none of 4,419, all on one Mac. That shows a cause and a way around it. It does not show that the test can never stop.

**Simplest route.** The same text from a file. A longer limit or a second try would only hide the stop.

### Framework generality

The test starts the part of the guard that writes the record. It names no agent program and no model.
