# Side-Effects Review — Group: secrets leave the safe only by a private way, and the merge guard has one text

**Version / slug:** `group-private-secrets-and-one-merge-guard`

**Change class:** correction — corrects: observed: the text of the merge guard stood twice in the code, 862 lines each; a secret read ended up in the history of a session through ordinary output — surface: the installation and the update of an agent and src/templates/scripts/secret-get.mjs

1. **Harm, one per member:** (1) The guard that stops an agent from merging without passed checks is written at the installation and again at every update. Its text stood twice in the code, 862 lines each. A repair in one copy only would have given new and updated agents two different guards. Today both are equal. (2) The helper that reads a secret from the safe wrote the value to its ordinary output when that output was a pipe. In zsh, `2>&1 >/dev/null | head` sends that output to both places, so the value was shown and kept in the saved text of the session. This was confirmed twice and repeated on 27 December 2026 with an invented value.
2. **Smallest change:** (1) The text moves unchanged into one file, and installation and update both insert it. 1724 lines go, 869 come. (2) The plain form is refused, and the readers in Instar that still used it take the private pipe.
3. **Left out:** (1) Every rule of the guard, its messages, the other guards, when the file is written and with which rights. (2) A new guard, a filter over outputs, and a setting. The two private forms and the list of names work as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The installed guard is the same, byte for byte | group-private-secrets-and-one-merge-guard.md | upgrades/side-effects/private-secrets-and-one-merge-guard.eli16.md |
| The two private forms and the list of names work as before | group-private-secrets-and-one-merge-guard.md | upgrades/side-effects/private-secrets-and-one-merge-guard.eli16.md |

Both members change src/core/PostUpdateMigrator.ts in different places: one moves the text of the merge guard out of it, the other changes how the hooks read a token and adds one repair step. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each removes one thing that was seen in use or measured, and they are independent. One test run serves them. Each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A script that somebody wrote and that reads a secret with the plain form stops getting its value. That is intended, and the refusal names what to write instead.
2. **Under-block:** The tests build both files from the program text. That the two real installers write the same bytes is shown by a separate comparison, not by a test. A private pipe that is sent to the screen on purpose still shows the value.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. The helper refuses one form of its own call, by a fixed rule on its arguments. The merge guard decides exactly as before. See docs/signal-vs-authority.md.
5. **Interactions:** both change the update step file in different places, and neither reads what the other one writes. The shared text holds shell and Python inside a program text; its escapes are the same in the new place, as the checksums of the written files show. The update writes the new helper first and repairs the two installed autonomous files a moment later in the same run. Files that are always written new get the new call with the update.
6. **External surfaces:** The same script file is written with the same content; Own scripts that read a secret with the plain form get an empty value after the update, and the refusal and the release note name the two forms that work.
7. **Multi-machine posture:** machine-local by design: the helper reads the safe of the computer it runs on, as before, and every computer gets the new files with its own update. Nothing is stored or exchanged.
8. **Rollback cost:** revert the commit, or one member's files. No stored form changes. The older helper understands the private pipe too, so repaired files work after a revert.

## Framework generality

The hooks of claude-code and the tool guard for codex-cli and gemini-cli all read the token through the private pipe. The merge guard is the same file as before for each of them.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The merge guard: a removal that changes no behaviour, so no test can fail before it. Joined with main, all 4754 cases of the 119 named files pass (4506 unit, 111 integration, 137 end to end), none skipped. A real installation and a real update wrote the guard before and after: same size, same rights, same checksum.
- The helper: with the old source and the new tests exactly the 20 planned cases fail; with the change, joined with main, all 462 cases of the 26 named files pass on a Mac, newest result of each, none skipped. On a Linux machine 43 files ran and eight cases were red: three were mistakes in the new tests, which were corrected, and five read an old commit that this copy does not hold. All eight are green on the Mac.

## 6b. Operator-surface quality

Nothing the owner sees or taps changes. One refusal of a helper names the two forms that work.

## 6c. Delight the user

A secret stays where it belongs, and a repair of the merge guard reaches new and existing agents alike.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The one new repair step runs once in each update, changes one exact call in at most six files, and does nothing when that call is not there.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run each), every run completed; every point is answered in the member's record: no point for the merge guard, three possible points for the helper, all answered in the text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The guard against unsafe merges has one text for new and for updated agents

- **Harm:** the guard that stops an agent from merging without passed checks is a script that is written at the installation and again at every update. Its text stood twice in the code, 862 lines each. A repair in one copy only would have given new and updated agents two different guards. Today both are equal.
- **Smallest change:** the text moves unchanged into one file, and installation and update both insert it. 1724 lines go, 869 come.
- **Left out on purpose:** every rule of the guard, its messages, the other guards, when the file is written and with which rights.

### Summary of the change

A pure move: one long text from two files into one. The installed script is the same byte for byte. One line in the list of guards says what the new file is. Tier 1.

### Decision-point inventory

None. No decision is added, moved or removed.

### 1. Over-block

None. No check is added or tightened.

### 2. Under-block

None. No check is removed or loosened.

### 3. Level-of-abstraction fit

Simplest sound route: one shared text beside the other shared guard texts.

### Framework generality

The guard is the one that is installed for Claude Code. Other frameworks use their own way in, which is not touched.

### 4. Signal and authority

No authority changes. The guard keeps every refusal and every exception it has. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The shared text holds shell and Python inside a program text, so its escapes matter. They are the same in the new place, as the checksums of the written files show. Changes to the guard are made in the new file from now on.

### 6. External surfaces

None new. The same script file is written, with the same content.

### 7. Multi-machine posture

Each machine writes its own guard, as before, and the text is the same. Nothing is stored, sent or replicated in a new way. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.

### 8. Rollback cost

Revert the change. Nothing stored has to be repaired.

### Conclusion

New and updated agents get the same guard from one text. The two removed copies and the shared text were compared line by line and are the same. A real installation and a real update wrote the guard before and after the change: both files have the same size, the same rights and the same checksum as before.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, loop or automatic action is added.

### Evidence pointers

tests/unit/dangerous-command-guard-fail-closed.test.ts, tests/unit/dangerous-command-guard-gh-pr-merge-gate.test.ts, tests/helpers/renderInitGuard.ts. The two removed copies and the shared text were compared line by line and are the same. A real installation and a real update wrote the guard before and after the change: both files have the same size, the same rights and the same checksum as before.

### Seen before

- **Searched:** the two places that write the guard, and the other shared guard texts.
- **Found:** four other guard texts are already shared in this way between installation and update. This one was the last long copy.
- **Extend:** the same way is used, with one more file of the same kind.

### Constitution check

One completed run on 26 December 2026, 113 standards, no point.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the whole difference on 26 December 2026.

**Verdict:** CODE PASS, carried on 27 December 2026 to head 5e57e6fca026d3729716508ecec0adda0fcb734a

1. No fault was named.
2. After that reading two lines were added for the code rules: the new file names its standard, and the list of guards says that it only holds the text of the hook. The same reader checked both lines.
2. Limit, named by the reader and written in the record: the tests build both files from the program text. That the two real installers write the same bytes is shown by a separate comparison, not by a test.

Tier 1. Runtime file: src/core/prMergeGuard.ts (new), src/commands/init.ts, src/core/PostUpdateMigrator.ts, src/monitoring/guardManifest.ts (one line: the new file is named in the list of guards). Test file: tests/unit/dangerous-command-guard-fail-closed.test.ts, tests/unit/dangerous-command-guard-gh-pr-merge-gate.test.ts, tests/helpers/renderInitGuard.ts.

- **Harm removed.** The guard that stops an agent from merging without passed checks is a script that is written at the installation and again at every update. Its text stood twice in the code, 862 lines each. A repair in one copy only would have given new and updated agents two different guards. Today both are equal.
- **Smallest change.** The text moves unchanged into one file, and installation and update both insert it. 1724 lines go, 869 come.
- **Left out on purpose.** Every rule of the guard, its messages, the other guards, when the file is written and with which rights.
- **Over-block and under-block.** Over-block: none, no check is added or tightened. Under-block: none, no check is removed or loosened.
- **Failure.** If the shared text could not be loaded, installation and update would stop with an error and would not write a guard without this part. An installed guard keeps working on its own.
- **Does the server wait?** None. No new work at run time.
- **Layer and authority.** No authority changes. The guard keeps every refusal and every exception it has. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes its own guard, as before, and the text is the same. Nothing is stored, sent or replicated in a new way. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.
- **External surfaces.** None new. The same script file is written, with the same content.
- **Rollback.** Revert the change. Nothing stored has to be repaired.
- LIVE: on with the installation; no setting.

### Seen before

- **Searched:** the two places that write the guard, and the other shared guard texts.
- **Found:** four other guard texts are already shared in this way between installation and update. This one was the last long copy.
- **Extend:** the same way is used, with one more file of the same kind.

### Constitution check

One completed run on 26 December 2026, 113 standards, no point.

### Framework generality

The guard is the one that is installed for Claude Code. Other frameworks use their own way in, which is not touched.

## Member: The helper gives a secret only through a private channel

### Three questions

1. **Harm removed, and how often:** the helper that reads a secret from the safe wrote the value to its ordinary output when that output was a pipe. In zsh, the shell our sessions use, `2>&1 >/dev/null | head` sends that output to both places, so the value was shown and kept in the saved text of the session. This was confirmed twice and repeated on 27 December 2026 with an invented value.
2. **Smallest change:** the plain form is refused; the two private forms stay. The readers in Instar that still used the plain form take the private pipe.
3. **Left out on purpose:** no new guard, no filter over outputs, no setting. The two private forms and the list of names work as before.

### What is known and what is inferred

- Known: `--pipe-fd3` typed without `VALUE=$( ... )` around it can still show the value. The private form protects the reader who keeps the value in a variable, as every shipped reader does.
- Known: a script that somebody wrote on their own machine with the plain form gets an empty value after the update, and the helper names the two forms that work.

### What changes

- `src/templates/scripts/secret-get.mjs`: a read without a delivery form ends with code 2 and a sentence that names the two private forms.
- `src/core/PostUpdateMigrator.ts` and `src/core/hookTokenRefresh.ts`: the shipped hooks read through the private pipe; the ones in JavaScript use a value only when the read succeeded. The update also changes the one call in installed copies of the autonomous stop hook and setup script.
- The autonomous stop hook and setup script, the design review script and the monthly Gemini invoice check: the same call.
- The site page on what a session knows at its start: the example shows a private form.
- Ten test files: the split in bash and zsh, the readers, the repaired installed copies, and a failed read that must count as no token.

### 1. Over-block

A script of a user that reads with the plain form stops getting its value. That is intended, and the refusal names what to write instead. All readers that Instar ships were moved in this change.

### 2. Under-block

A private pipe that is sent to the screen on purpose still shows the value. The helper refuses the case it can see: when the private pipe and the ordinary output are the same.

### 3. Level-of-abstraction fit

In the helper itself, the one place every read passes. A filter over the outputs of all commands would look for a leak after it happened.

### 4. Signal vs authority compliance

The helper refuses one form of its own call, by a fixed rule on its arguments. It decides nothing else and judges no text.

### 4b. Judgment-point check

None. Which form was used is plain from the arguments.

### 5. Interactions

The update writes the new helper first and repairs the two autonomous files a moment later in the same run. Files that are always written new get the new call with the update. The readers in JavaScript use a value only when the helper ended without an error. The shell hooks do not look at the exit code, as before: the helper writes the value as its last step, so a failed transfer can only leave a cut token, which the server refuses.

### 6. External surfaces

Scripts that somebody wrote on their own machine and that read a secret with the plain form get an empty value after the update. The refusal and the release note name the two forms that work. The helper cannot keep the plain form for them: it sees a pipe both in a harmless capture and in the split in zsh.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing to notice, except that a secret stays where it belongs.

### Self-action
none new. Nothing runs on its own.

### Simplest robust route
simplestRobustRoute: Required outcome: a value leaves the helper only by a form made for it, in every shell. A warning in the instructions is out: it was there, and the value was shown all the same. A filter over outputs is out: it is large, and it misses what it does not know. Failure prevented: a secret in the saved text of a session. Guard: the split call runs in bash and in zsh with an invented value.

### 7. Multi-machine posture
machine-local BY DESIGN: The helper reads the safe of the machine it runs on, as before. Every machine gets the new helper and its readers with its own update. Nothing is stored or exchanged, so a machine that is not updated yet disturbs no other.

### Team posture
Who may see: nobody sees more than before, and the saved text of a session shows less. Who may act: unchanged; the reader needs the same access to the safe as before.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** all callers in src, scripts, skills and the installed files, also those that keep the path in a variable; the design documents; open and landed changes to the helper
- **Found:** the private pipe came with #4670 and left the plain form working for older scripts
- **Differs:** this change takes away what that one left for a time

### Constitution check

one run on this text, completed (113 standards, 27 December 2026): three possible points. (1) The private pipe typed without a variable around it can still show the value: true, and it stands under Known. The helper refuses it where it can see it, when both outputs are the same pipe; with the ordinary output thrown away it cannot see where the private pipe ends. (2) A failed read in a shell hook: the papers said too much, and the text is corrected. The readers in JavaScript drop a value from a failed read. The shell hooks do not look at the exit code, as before; the helper writes the value as its last step, so a failed transfer can only leave a cut token, which the server refuses. (3) Own scripts that read with the plain form stop working: true and intended, and it now also stands under External surfaces. A compatible way was looked for: the helper sees a pipe in both cases, the harmless capture and the split in zsh, and cannot tell them apart.

### Second-pass review

**Reviewer:** VERDICT: PASS. Two readers who are not the author read the code at `e4c051796bd3ce7e828ff14624c6f6eeb70ea6aa`: No Security Stalls (whether a caller is missing, the order of the update steps, the tool guard, silent fallbacks) and Identity and Security Levels (the split call in bash and zsh, failed reads, the repaired installed files). Their findings are in the code: a failed read counts as no token again, one more caller was moved, and one older test names the new text. After this reading two test files were repaired: one left its stand-in for the helper behind, and one demanded success on a machine without the built program. No Security Stalls read that difference at `c8da72972f1ba66a2a87f6ce6c635e5aee777339`: the PASS stands, and the program is byte for byte the same.
