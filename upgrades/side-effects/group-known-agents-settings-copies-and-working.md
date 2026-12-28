# Side-Effects Review — Group: backups keep known agents, settings copies stay local and Working shows what is active

**Version / slug:** `group-known-agents-settings-copies-and-working`

**Change class:** correction — corrects: observed: a restored backup held no list of known agents, so on a new computer the history with other agents and every block was gone; on 27 December 2026 the automatic Git save of an agent took older copies of the settings file into the local history, because it knew only names that begin with config.json; on 27 December 2026 the Inbox counted a conversation under Working only by the last check of its project, so conversations with an agent at work stood under Recent — surface: backup and restore of an agent and the automatic save, the ignore files, the state copy and the file viewer and the Working section of the Inbox on the dashboard

1. **Harm, one per member:** (1) The agent keeps a list of other agents: what happened with each of them and what it must not accept from them. This list was missing in backups. After the loss of a computer, a restored agent met everybody as a stranger, and what had been blocked was no longer blocked. (2) The settings file of an agent holds its access token, so the automatic Git save has always left it out. Copies that people and programs make before a change were left out only when their name begins with config.json. (3) The owner opens the Inbox to see what goes on, and Working left out conversations in which an agent was at work at that moment. The number looked calm while a lot was happening.
2. **Smallest change:** (1) The list goes into every backup. A restore brings back the history and the blocks, and no permission. LIVE: on with the installation. (2) One list says what a copy of the settings file is: a JSON file directly in the agent folder or its state folder whose name begins with config and a dot or a dash. The automatic save, the ignore files, the state copy and the file viewer ask it. LIVE: on with the installation. (3) The page reads the list of sessions that the server already gives for all machines, and counts the project conversations that were active in the last five minutes. LIVE: on with the installation.
3. **Left out:** (1) How trust is given and taken away, pairing itself, the check of signatures, every other file of a backup, and the list that a computer already has. (2) No file is moved or deleted and no history is rewritten. A copy that Git already tracks stays tracked. Ordinary notes and the settings of a skill are saved as before. (3) Conversations that belong to no project stay under Recent, also while an agent works in them. The phone apps keep their own list. Waiting still comes from the check of the project.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A backup brings back known agents and blocks | group-known-agents-settings-copies-and-working.md | upgrades/side-effects/known-agents-settings-copies-and-working.eli16.md |
| Copies of the settings file stay on the machine | group-known-agents-settings-copies-and-working.md | upgrades/side-effects/known-agents-settings-copies-and-working.eli16.md |
| Working in the Inbox shows what is really active | group-known-agents-settings-copies-and-working.md | upgrades/side-effects/known-agents-settings-copies-and-working.eli16.md |

S1766 and S1826 both change src/server/routes.ts, one the answer of a restore, the other the list of sessions. The joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one takes the list of known agents into the backup, one keeps copies of the settings file on the machine and one lets the Inbox count what is really active, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the list in the backup a revert does. For the rule for copies a revert does. For the Working section a revert does.

## Side-effects questions

1. **Over-block:** After a restore every agent has to be confirmed again, also one whose permission had never changed. Whoever wrote a line of their own that takes the settings file back into Git finds our rules behind it after the update; the file then stays out unless they put their line last again. A session that thinks for longer than five minutes without a sign leaves Working; the page says "Last 5 minutes".
2. **Under-block:** The restored blocks stand on the computer where the restore was started; other computers keep their own list. A copy with a name that does not begin with config, or in another folder, is not recognised. If a machine with an older version sends a cut list, that cannot be seen.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** A restore gives no permission; a saved permission is shown as history. The rule only leaves files out; it opens nothing. The Working section only shows; the list of sessions is read with the sign-in of the owner as before. See docs/signal-vs-authority.md.
5. **Interactions:** S1766 and S1826 both change src/server/routes.ts, one the answer of a restore, the other the list of sessions, in two places far apart; neither uses what the other one adds. The nightly backup and the command take the same built-in list of files, so one entry reaches both. The save, the ignore files, the state copy and the file viewer ask one list instead of several. The Working section reads the list of sessions and the project rows that are already there.
6. **External surfaces:** The answer of a restore can name what was left out, in notRestored and warning; The ignore files of an agent get new lines with the update; they keep copies local and take nothing away; The Inbox of Conversations on the dashboard.
7. **Multi-machine posture:** A restore writes on the computer on which it is started; a list that is already there stays as it is. A copy stays on the machine on which it was made. The Working section covers all machines through the list that already exists; a machine that is off or does not answer within the time is named.
8. **Rollback cost:** revert the commit, or one member's files. Backups made meanwhile hold one more file. The added lines in an ignore file may stay; they only keep copies local. The older count under Working comes back; no record is written.

## Framework generality

The list belongs to the agent and not to the program it runs on. The settings file belongs to the agent and not to the program it runs on. The list of sessions holds the sessions of every framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The list of known agents, joined with main, on 27 December 2026: without the repair but with the new tests 1 of 12 cases of the two test files pass and exactly eleven fail. With it all 1095 cases of the 70 named files pass, none skipped.
- The copies of the settings file, joined with main, on 27 December 2026: without the repair but with the new tests 162 of 167 cases of the four test files pass and exactly five fail. With it all 3070 cases of the 210 named files pass, taken over two runs, none skipped. One older case failed in the first of them, because the new rules already kept out what it wanted to see refused; it now writes the line of the owner behind our rules and passes.
- The Working section, joined with main, on 27 December 2026: without the repair but with the new tests 236 of 244 cases of the five test files pass and exactly eight fail. With it all 1796 cases of the 74 named files pass, none skipped. After that one test file was changed so that it joins with another change; it passes, alone and on main joined with that change.

## 6b. Operator-surface quality

The restored list changes no page. The file viewer no longer lists copies of the settings file. The Inbox shows more conversations under Working and names machines that were not checked.

## 6c. Delight the user

What you decided about other agents is still true on a new computer.

The pictures come from a real browser with invented content.

The Inbox with work going on. Phone:

Before: upgrades/side-effects/shots/working-activity/before-390.png
After: upgrades/side-effects/shots/working-activity/after-390.png

When the activity could not be read: upgrades/side-effects/shots/working-activity/after-not-checked-390.png

The Inbox with work going on. Computer:

Before: upgrades/side-effects/shots/working-activity/before-1280.png
After: upgrades/side-effects/shots/working-activity/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The list is copied when a backup is made or restored; no timer is added. The rule is asked when files are saved or opened; no timer is added. The Working section reads the list of sessions when the page is read; no timer is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The list is not copied back as it was; what was allowed is kept beside it as history. The older list knew only names that begin with config.json; now one shared list knows every copy by how its name begins. The Working section counted by the last check of a project; now it counts by the last sign of its session.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the list of known agents; one run for the copies of the settings file; one run for the Working section), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, three possible points, all answered in the record of the change, One completed run on 27 December 2026, three possible points, all answered in the review record, One completed run on 27 December 2026, six points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/working-activity/before-390.png, upgrades/side-effects/shots/working-activity/after-390.png, upgrades/side-effects/shots/working-activity/after-not-checked-390.png, upgrades/side-effects/shots/working-activity/before-1280.png, upgrades/side-effects/shots/working-activity/after-1280.png. The Inbox before: Working 1, Recent 1. After: Working 3, Recent 0, with the line "Working · Last 5 minutes · Activity not checked on Laptop." When the activity could not be read: no Working section, Waiting 1, Recent 2 and "Activity not checked." Nothing is cut off or overlaps; on the computer the list goes on below the first screen.

## Member: A backup brings back which agents you know and what you blocked

- **Harm:** the agent keeps a list of other agents: what happened with each of them and what it must not accept from them. This list was missing in backups. After the loss of a computer, a restored agent met everybody as a stranger, and what had been blocked was no longer blocked.
- **Smallest change:** the list goes into every backup. A restore brings back the history and the blocks, and no permission.
- **Left out on purpose:** how trust is given and taken away, pairing itself, the check of signatures, every other file of a backup, and the list that a computer already has.

### Summary of the change

BackupManager takes threadline/trust-profiles.json into the built-in list and leaves pairing-invites.json out. readRestrictedTrustProfiles keeps the history and the blocks and sets every permission to none. The file is written completely and then put in place without replacing one that is there. The route loads the list anew when it was created.

### Decision-point inventory

Two, both in code. One: whether the saved list may be put in place, only if no file is there. Two: what of it counts: history and blocks yes, permissions no.

### 1. Over-block

A permission that was still valid has to be given again.

### 2. Under-block

A block that was set after the last backup is not in it.

### 3. Level-of-abstraction fit

Simplest sound route: the program that makes and restores backups. It knows what comes from outside and what is on this computer.

### Framework generality

the same on all frameworks. The list belongs to the agent and not to the program it runs on.

### 4. Signal and authority

None is given by a restore. That is the point of the change: a saved permission is shown as history. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. Every step is decided by code.

### 5. Interactions

The list is read again at once only by a server whose connection to other agents is running. Otherwise it is read at the next start. The note of an encrypted contact counts for old messages only after a new pairing with the same key. Where the nightly second copy is switched on, the list travels inside it to another paired computer of the same agent, sealed for that computer. It holds no secret key. Opening such a copy only lays it beside the other backups; the restore after it is the same one, so it too brings back only history and blocks.

### 6. External surfaces

The answer of a restore can name what was left out, in notRestored and warning. The command says that a restart is needed. No route and no setting is added.

### 7. Multi-machine posture

A restore writes on the computer on which it is started. A list that is already there stays as it is.

### 8. Rollback cost

Revert the commit and install. Backups made meanwhile hold one more file, which the version before restores as an ordinary file only if it is named in its list.

### Conclusion

A restored agent knows whom it knew and what was blocked, and it asks before it trusts again. Nothing was measured for this record.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer.

### Evidence pointers

tests/integration/trust-profile-restore.test.ts, tests/e2e/trust-profile-restore-alive.test.ts. Nothing was measured for this record.

### Seen before

- **Searched:** the list of files in a backup, restore on the command line and on the server, the nightly backup, the program that keeps the trust list, and the pairing of agents.
- **Found:** the nightly backup and the command take the same built-in list, so one entry reaches all of them. An own list in the settings is added to it.
- **Differs:** the list is not copied back as it was. What was allowed is stored beside it as history and does not count as a permission.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. None changed the code.

- **Could a permission that is still valid be checked and kept?** Not from what a backup holds. A withdrawal is noted on the computer on which it happens. After the loss of that computer nobody can say whether a permission in an older backup was taken away later. A check against another place would need a record that does not exist. Confirming once again is the smaller harm.
- **How do restored blocks reach the other computers of the agent?** Not through this change. The list is kept by each computer for itself today, and a restore writes where it is started. If another computer of the agent is still there, its list is there too and stays unchanged. A shared list would be a change of its own.
- **Who may see and restore the list in a team?** The same people as before. Making and restoring a backup already needs the owner's access to the server or the computer. The list belongs to the agent and not to single members, and the change shows nothing new to anybody.

### Second-pass review

**Reviewer:** Identity and Security Levels, and No Security Stalls. Neither built the change.

**Verdict:** PASS on the code from both, on 27 December 2026, on the third version.

1. A saved permission never counts after a restore. It is kept as history beside the entry.
2. A list that is already on the computer is never replaced, also when it cannot be read.
3. First correction: a damaged saved list no longer stops the whole restore. It gives one warning, and the rest is restored.
4. Second correction: the running server loads the restored list at once, and its answer names what was left out.
5. The list is loaded again at once only by a server whose connection to other agents is running. The record says so.
6. Pairing invitations stay out of every backup.

Nothing on a page changes, so there are no pictures.

Tier 1. Runtime file: src/core/BackupManager.ts, src/commands/backup.ts, src/server/routes.ts. Test file: tests/integration/trust-profile-restore.test.ts, tests/e2e/trust-profile-restore-alive.test.ts.

- **Harm removed.** The agent keeps a list of other agents: what happened with each of them and what it must not accept from them. This list was missing in backups. After the loss of a computer, a restored agent met everybody as a stranger, and what had been blocked was no longer blocked.
- **Smallest change.** The list goes into every backup. A restore brings back the history and the blocks, and no permission.
- **Left out on purpose.** How trust is given and taken away, pairing itself, the check of signatures, every other file of a backup, and the list that a computer already has.
- **Over-block and under-block.** After a restore every agent has to be confirmed again, also one whose permission had never changed.
- **Failure.** A damaged or unreadable saved list is skipped with one warning, and the rest is restored. If the running server cannot load the restored list, the answer says that the file was written and that a restart is needed.
- **Does the server wait?** No. One small file more is copied.
- **Layer and authority.** None is given by a restore. That is the point of the change: a saved permission is shown as history. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A restore writes on the computer on which it is started. A list that is already there stays as it is.
- **External surfaces.** The answer of a restore can name what was left out, in notRestored and warning. The command says that a restart is needed. No route and no setting is added.
- **Rollback.** Revert the commit and install. Backups made meanwhile hold one more file, which the version before restores as an ordinary file only if it is named in its list.
- LIVE: on with the installation

### Seen before

- **Searched:** the list of files in a backup, restore on the command line and on the server, the nightly backup, the program that keeps the trust list, and the pairing of agents.
- **Found:** the nightly backup and the command take the same built-in list, so one entry reaches all of them. An own list in the settings is added to it.
- **Differs:** the list is not copied back as it was. What was allowed is stored beside it as history and does not count as a permission.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. None changed the code.

- **Could a permission that is still valid be checked and kept?** Not from what a backup holds. A withdrawal is noted on the computer on which it happens. After the loss of that computer nobody can say whether a permission in an older backup was taken away later. A check against another place would need a record that does not exist. Confirming once again is the smaller harm.
- **How do restored blocks reach the other computers of the agent?** Not through this change. The list is kept by each computer for itself today, and a restore writes where it is started. If another computer of the agent is still there, its list is there too and stays unchanged. A shared list would be a change of its own.
- **Who may see and restore the list in a team?** The same people as before. Making and restoring a backup already needs the owner's access to the server or the computer. The list belongs to the agent and not to single members, and the change shows nothing new to anybody.

### Framework generality

the same on all frameworks. The list belongs to the agent and not to the program it runs on.

## Member: Copies of the settings file stay on the machine

- **Harm:** the settings file of an agent holds its access token, so the automatic Git save has always left it out. Copies of it that people and programs make before a change were left out only when their name begins with config.json. On 27 December 2026 the automatic save took copies with other names into the local history of an agent.
- **Smallest change:** one list now says what a copy of the settings file is: a JSON file directly in the agent folder or its state folder whose name begins with config and a dot or a dash. The automatic save, the ignore files, the state copy and the file viewer all ask this list.
- **Left out on purpose:** no file is moved or deleted and no history is rewritten. A copy that Git already tracks stays tracked. Ordinary notes, the settings of a skill and other files whose names only look similar are saved as before.

### Summary of the change

keyMaterialPaths.ts gets the shared list SETTINGS_FILE_GLOBS with its two spellings for ignore files, and the question whether one path is such a file. FileClassifier asks it beside its own lines, which stay. GitStateManager uses it for the ignore rules, for the refusal before a commit and for the check of a history before it is sent. MachineIdentity and init write the lines for new agents, one function in PostUpdateMigrator adds them for existing agents where an ignore file exists. earlierBackup counts such a copy as settings, and isNeverServed in fileRoutes refuses it.

### Decision-point inventory

One, by a fixed rule on the name: whether a file is a copy of the settings file. No model is asked.

### 1. Over-block

A JSON file that a person puts directly into the agent folder or its state folder, and whose name begins with config and a dot or a dash, now stays local even if it holds nothing private. The program itself writes no other file with such a name. Another name, or a folder of its own, is saved as before. Whoever wrote a line of their own that takes the settings file back into Git finds our rules behind it after the update; the file then stays out unless they put their line last again. Even then only a plain Git command takes it: the automatic save leaves it out and the state copy refuses it. A file Git already tracks stays tracked.

### 2. Under-block

A copy under a quite different name, for example old-config.json, or in another folder is not recognised. A changed copy that Git already tracks is left out by the automatic save, but a plain git add -A still takes it, because Git does not apply ignore rules to files it already tracks.

### 3. Level-of-abstraction fit

Simplest sound route: the list of private paths that the ignore files, the save and the file viewer already share. A line in each place would drift apart again.

### Framework generality

No framework difference. The list is asked by the server and by Git; whether the session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. The places that already refuse the settings file refuse its copies too; no one gets a new right and no switch can loosen the rule. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The new rules are added at the end of an ignore file that is already there. If somebody had written an older line there that takes the settings file back in, the new rules now win over it: the save goes on and the file stays out, where it used to stop with a refusal. A line written behind them later still takes the file back in, and is refused as before. The state copy checks its history before it is sent. When such a copy is in there, nothing is sent and the message names the file, as it already was for config.json.bak. The existing notice about an earlier backup then speaks of settings. The backup to a folder does not contain these files by default and is not changed.

### 6. External surfaces

What the automatic save and the state copy leave out, four lines in the ignore files, and which files the file viewer refuses.

### 7. Multi-machine posture

Machine-local on purpose. The settings file belongs to one machine, and so does every copy of it. Each machine gets the new ignore lines with its own update.

### 8. Rollback cost

Revert the commit. The added lines in an ignore file may stay; they only keep copies local.

### Conclusion

With invented files and real Git commands none of twelve forms of copies gets into the state copy or a plain save, the file viewer refuses the three it was asked for, and files with similar names go through as before. One comparison of a name for each file that is asked about. No file is opened for it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The update adds the lines once and changes nothing at the next one. The automatic save says in its log how many files it kept local.

### Evidence pointers

tests/unit/git-state-own-rules.test.ts, tests/unit/file-classifier.test.ts, tests/unit/earlier-backup-notice.test.ts, tests/e2e/files-never-serve-key-material-alive.test.ts. One comparison of a name for each file that is asked about. No file is opened for it.

### Seen before

- **Searched:** every list that keeps the settings file out of something, their callers, the names the program itself writes, and the open changes at the same files.
- **Found:** one shared list for key files already feeds these places; the settings file stood beside it, in a different spelling in each.
- **Not a repeat:** main takes a file named config-backup-example.json into the save; five cases fail without this change.
- **Honest limit:** shown with invented files in temporary folders and with real Git commands. To be looked at after the installation: the ignore file of one existing agent has the four new lines once.

### Constitution check

One completed run on 27 December 2026 at 14:49 Pacific, 113 standards, three possible points:

- **The name alone keeps a file local (Signal vs. Authority):** on purpose. What is at stake is the access token of the agent, and a token that was saved or sent cannot be called back, while a harmless file that stays local is still there. The rule covers two folders that belong to the program, and a file of one's own is saved again under any other name. The settings file itself has always been kept by its name. A model that judged each file would have to read the token to decide.
- **The content is not looked at (Verify the State, Not Its Symbol):** correct, and the record says so under what is not caught. Git can only ignore by name, and the plain save of a session asks only Git. Reading contents would be a second, different check for one of the ways only. The forms people and programs were seen to use all begin like the settings file; a quite different name is not covered.
- **The look at an existing agent (No Deferrals):** it cannot be done before the installation. It is entered in the list of looks owed after an installation, with the session that wrote the change as its owner: the ignore file has the four lines once, and a second update adds none. The behaviour itself is tested here with the real update function and a real git add -A.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the code on 27 December 2026, and again after the last correction of a test on the same day.

**Verdict:** PASS

1. First round, returned: the automatic save asked the new names through a pattern whose star also crosses folders. A document in a folder named config-tools would have stayed local, and a settings file in a nested agent folder, kept local until now, would have been saved. Repaired: the old lines of the automatic save stay as they were, and copies are recognised by a function that looks only at the two folders. Both cases are tests now.
2. The same star was found in one more place by the author: the question to a history whether it holds such a file. It would have counted the same folder as private. The question to Git now stops at the folder border, tried with a real history: exactly the copies are found and none of the lookalikes.
3. The file viewer refuses the copies too. It asks the same function, so it cannot drift from the save.
4. A copy that Git already tracks is not touched, neither the file nor the history. That is accepted and said in the record, together with its limit: a plain git add -A still takes a changed copy that is already tracked.
5. A state copy whose history holds such a copy is no longer sent. That is the present rule for the settings file itself.
6. The existing notice about an earlier backup now counts such a copy as settings. Its words are unchanged.

Tier 1. Runtime file: src/core/keyMaterialPaths.ts, src/core/FileClassifier.ts, src/core/GitStateManager.ts, src/core/PostUpdateMigrator.ts, src/core/MachineIdentity.ts, src/core/earlierBackup.ts, src/commands/init.ts, src/server/fileRoutes.ts. Test file: tests/unit/git-state-own-rules.test.ts, tests/unit/file-classifier.test.ts, tests/unit/earlier-backup-notice.test.ts, tests/e2e/files-never-serve-key-material-alive.test.ts.

- **Harm removed.** The settings file of an agent holds its access token, so the automatic Git save has always left it out. Copies of it that people and programs make before a change were left out only when their name begins with config.json. On 27 December 2026 the automatic save took copies with other names into the local history of an agent.
- **Smallest change.** One list now says what a copy of the settings file is: a JSON file directly in the agent folder or its state folder whose name begins with config and a dot or a dash. The automatic save, the ignore files, the state copy and the file viewer all ask this list.
- **Left out on purpose.** No file is moved or deleted and no history is rewritten. A copy that Git already tracks stays tracked. Ordinary notes, the settings of a skill and other files whose names only look similar are saved as before.
- **Over-block and under-block.** Over-block: a JSON file of your own directly in the agent folder whose name begins with config and a dot or a dash is no longer saved. Under-block: a copy with a name that begins differently, or in another folder.
- **Failure.** The rule reads only the name. Nothing can fail in it that would let a file through or stop the save of others. A copy added by force stops that one commit with a message that names the file, as for the settings file itself.
- **Does the server wait?** No.
- **Layer and authority.** None is added. The places that already refuse the settings file refuse its copies too; no one gets a new right and no switch can loosen the rule. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local on purpose. The settings file belongs to one machine, and so does every copy of it. Each machine gets the new ignore lines with its own update.
- **External surfaces.** What the automatic save and the state copy leave out, four lines in the ignore files, and which files the file viewer refuses.
- **Rollback.** Revert the commit. The added lines in an ignore file may stay; they only keep copies local.
- LIVE: on with the installation.

### Seen before

- **Searched:** every list that keeps the settings file out of something, their callers, the names the program itself writes, and the open changes at the same files.
- **Found:** one shared list for key files already feeds these places; the settings file stood beside it, in a different spelling in each.
- **Not a repeat:** main takes a file named config-backup-example.json into the save; five cases fail without this change.
- **Honest limit:** shown with invented files in temporary folders and with real Git commands. To be looked at after the installation: the ignore file of one existing agent has the four new lines once.

### Constitution check

One completed run on 27 December 2026 at 14:49 Pacific, 113 standards, three possible points:

- **The name alone keeps a file local (Signal vs. Authority):** on purpose. What is at stake is the access token of the agent, and a token that was saved or sent cannot be called back, while a harmless file that stays local is still there. The rule covers two folders that belong to the program, and a file of one's own is saved again under any other name. The settings file itself has always been kept by its name. A model that judged each file would have to read the token to decide.
- **The content is not looked at (Verify the State, Not Its Symbol):** correct, and the record says so under what is not caught. Git can only ignore by name, and the plain save of a session asks only Git. Reading contents would be a second, different check for one of the ways only. The forms people and programs were seen to use all begin like the settings file; a quite different name is not covered.
- **The look at an existing agent (No Deferrals):** it cannot be done before the installation. It is entered in the list of looks owed after an installation, with the session that wrote the change as its owner: the ignore file has the four lines once, and a second update adds none. The behaviour itself is tested here with the real update function and a real git add -A.

### Framework generality

No framework difference. The list is asked by the server and by Git; whether the session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

## Member: Working in the Inbox shows the conversations that are really active

- **Harm:** the owner opens the Inbox to see what goes on, and Working leaves out conversations in which an agent is at work at that moment. The number looks calm while a lot is happening.
- **Smallest change:** the page reads the list of sessions that the server already gives for all machines. No new route, no new store, no new setting, no job and no model call.
- **Left out on purpose:** conversations that belong to no project stay under Recent, also while an agent works in them. The phone apps keep their own list. Waiting still comes from the check of the project.

### Summary of the change

chats.js reads the list of sessions while the Inbox is open, at the same pace as the projects. chats-model.js keeps the newest time per conversation and the machines that are not known. workProjectsRoutes.ts says whether a project waits for the owner, from all its cards. routes.ts names the machines whose list was cut.

### Decision-point inventory

Whether a conversation stands under Working: a sign in the last five minutes and nothing in it that needs the owner.

### 1. Over-block

A conversation in Working is folded into its section, which carries its number and opens with one tap. Whatever needs the owner is kept out of the section.

### 2. Under-block

A session that thinks for longer than five minutes without any sign leaves Working until its next sign. A conversation without a project is not counted.

### 3. Level-of-abstraction fit

Simplest sound route: in the page, from two readings the server already gives; whether something needs the owner is said by the server from the whole project.

### Framework generality

The Inbox of the dashboard has a section called Working. It stands for conversations in which an agent works right now.

### 4. Signal and authority

It shows only. Nothing is started, stopped or changed, and the list of sessions is read with the owner’s sign-in as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added; times are compared.

### 5. Interactions

It stands on the change that brought Done and Settled and on the one that counts older conversations. Both sections stay as they are.

### 6. External surfaces

The Inbox of Conversations on the dashboard.

### 6b. Operator-surface quality

The Inbox has one task: see what goes on and what needs me. The number under Working can be trusted, and one quiet line above the sections says what it covers. No number of a record and no name of a setting is on it. Agent proposes, operator approves: this page part only shows, it carries no approval.

### 6c. Delight the user

The owner sees at a glance how much is going on. The pictures come from a real browser with invented conversations.

1. Clear visual hierarchy: what needs the owner stands above, then what is running.
2. One obvious next action: open Working and tap a conversation.
3. Calm spacing and type: one short line, and only the sections that hold something known.
4. No internal ids or raw formatting: names of machines and conversations only.
5. In a narrow window the line breaks and nothing runs out of the page.

Working counts what was active, wide

- Before: upgrades/side-effects/shots/working-activity/before-1280.png

![Before: Working counts what was active, wide](shots/working-activity/before-1280.png)

- After: upgrades/side-effects/shots/working-activity/after-1280.png

![After: Working counts what was active, wide](shots/working-activity/after-1280.png)

Working counts what was active, narrow

- Before: upgrades/side-effects/shots/working-activity/before-390.png

![Before: Working counts what was active, narrow](shots/working-activity/before-390.png)

- After: upgrades/side-effects/shots/working-activity/after-390.png

![After: Working counts what was active, narrow](shots/working-activity/after-390.png)

The activity could not be read: no Working and no wrong zero, narrow

- Before: upgrades/side-effects/shots/working-activity/before-390.png

![Before: The activity could not be read: no Working and no wrong zero, narrow](shots/working-activity/before-390.png)

- After: upgrades/side-effects/shots/working-activity/after-not-checked-390.png

![After: The activity could not be read: no Working and no wrong zero, narrow](shots/working-activity/after-not-checked-390.png)

### 7. Multi-machine posture

The reading covers the owner’s machines through the list that already exists. A machine that is off or does not answer within the time is named. One with a cut list is named too. A machine with an older version answers as before; if its list was cut, that cannot be seen.

### 8. Rollback cost

Reverting the commit brings the older count back. No record is written, so nothing stays behind.

### Conclusion

The number under Working says what is really going on, and the page says what it does not know. To be looked at after the installation: the page is opened once, and the number under Working is compared with the sessions of project conversations that were active in the five minutes before, as the server lists them. Two of the counted conversations are opened, and their newest sign is read there.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A conversation leaves Working by itself five minutes after its last sign.

### Evidence pointers

tests/e2e/work-door-project-rows-alive.test.ts, tests/integration/pool-reads-signed.test.ts, tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/work-projects-read.test.ts. To be looked at after the installation: the page is opened once, and the number under Working is compared with the sessions of project conversations that were active in the five minutes before, as the server lists them. Two of the counted conversations are opened, and their newest sign is read there.

### Seen before

- **Working** holds the conversations of projects whose session was active in the last five minutes, on every machine that answered.
- **Each conversation counts once,** also when two machines have a session for it or when it is not among the loaded ones. Such a row says “Open to see messages”.
- **What needs the owner is never folded away:** a conversation with an open question, a card that waits for the owner or a last point only the owner can judge does not go into Working or Waiting.
- **The page names what it does not know:** “Activity not checked on” and the name of the machine, when one did not answer, sent a cut list or sent a time that cannot be right.
- **If the whole reading fails,** there is no Working section and the line says “Activity not checked.” A zero is never shown for something nobody looked at.
- **A clock that runs a little ahead** counts as now, up to two minutes. A time further ahead counts as not checked.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named six points; each is answered here.

- **Verify the State, Not Its Symbol.** A finished session is not counted: only a session that the server lists as running or starting can count, and its last sign must be younger than five minutes. A session that thinks for longer without a sign does leave Working; the page therefore says what it measures, “Last 5 minutes”, and does not claim more. The look after the installation also opens two of the counted conversations and reads their newest sign there, not in the list.
- **Judgment Within Floors, five minutes.** The limit only sorts a conversation on the page. Nothing is stopped, sent or decided by it, and a conversation outside it stays in the ordinary list. Asking a model about every session at every reading would cost far more than the sorting is worth.
- **Judgment Within Floors, two minutes for the clock.** The server gives no measured difference between the clocks of the machines. A time further ahead is not thrown away silently: the page names that machine as not checked.
- **Judgment Within Floors, fifteen seconds.** The limit ends one reading of the page, so that a hanging one does not hold the next. After it the page says “Activity not checked.” and reads again at the ordinary pace.
- **Cross-machine coherence.** A machine with an older version can cut its list without saying so. This is named above as a limit. It ends when that machine takes the version, because the word for a cut list already comes from it.
- **Observability.** The number is made anew from two readings each time and is on the page together with what was not read. No record is written, because a count of moments would say nothing a day later.

### Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 27 December 2026, read on d701c541de2a4ff74d1df58c6cc79f485f910129, carried to a6c03bf50c3f044dde0a2a5df87e53c3675d42c9

- Changed after the first reading: a clock up to two minutes ahead counts as now, and the reading gets fifteen seconds.
- Carried after a line by line comparison: only one line of a test differs, which gives its second invented project the field `linked`.
- Carried once more onto the main that holds the change to saving a chat during its first read: the own lines are identical, and the new activity reading touches neither the history request nor the saved copies.
- **Pictures reviewed (echo-instar-dashboard-makeover):** upgrades/side-effects/shots/working-activity/before-1280.png, upgrades/side-effects/shots/working-activity/before-390.png, upgrades/side-effects/shots/working-activity/after-390.png, upgrades/side-effects/shots/working-activity/after-1280.png, upgrades/side-effects/shots/working-activity/after-not-checked-390.png; opened by the reviewer, echo-instar-dashboard-makeover, not the author.
- **Carried:** the same own lines stand on release 1.3.2842 as 215afc3803bba7e520738d2ed9b119637411b732; compared by the reviewer on 27 December 2026. The head 6e7d851805384acd25c173822f195e17ae0609f9 changes one test file more, where a flag replaces a parameter; no source line changes; compared by the reviewer on 27 December 2026.

Tier 1. Runtime file: dashboard/console/chats-model.js, dashboard/console/chats.js, src/server/routes.ts, src/server/workProjectsRoutes.ts. Test file: tests/e2e/work-door-project-rows-alive.test.ts, tests/integration/pool-reads-signed.test.ts, tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/work-projects-read.test.ts.

- **Harm removed.** The owner opens the Inbox to see what goes on, and Working leaves out conversations in which an agent is at work at that moment. The number looks calm while a lot is happening.
- **Smallest change.** The page reads the list of sessions that the server already gives for all machines. No new route, no new store, no new setting, no job and no model call.
- **Left out on purpose.** Conversations that belong to no project stay under Recent, also while an agent works in them. The phone apps keep their own list. Waiting still comes from the check of the project.
- **Over-block and under-block.** Over-block and under-block: which conversations leave the ordinary list.
- **Failure.** A failed or slow reading ends after 15 seconds and leaves the conversations in the ordinary list with the words “Activity not checked.”
- **Does the server wait?** Nobody waits.
- **Layer and authority.** It shows only. Nothing is started, stopped or changed, and the list of sessions is read with the owner’s sign-in as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The reading covers the owner’s machines through the list that already exists. A machine that is off or does not answer within the time is named. One with a cut list is named too. A machine with an older version answers as before; if its list was cut, that cannot be seen.
- **External surfaces.** The Inbox of Conversations on the dashboard.
- **Rollback.** Reverting the commit brings the older count back. No record is written, so nothing stays behind.
- LIVE: on with the installation

### Seen before

- **Working** holds the conversations of projects whose session was active in the last five minutes, on every machine that answered.
- **Each conversation counts once,** also when two machines have a session for it or when it is not among the loaded ones. Such a row says “Open to see messages”.
- **What needs the owner is never folded away:** a conversation with an open question, a card that waits for the owner or a last point only the owner can judge does not go into Working or Waiting.
- **The page names what it does not know:** “Activity not checked on” and the name of the machine, when one did not answer, sent a cut list or sent a time that cannot be right.
- **If the whole reading fails,** there is no Working section and the line says “Activity not checked.” A zero is never shown for something nobody looked at.
- **A clock that runs a little ahead** counts as now, up to two minutes. A time further ahead counts as not checked.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named six points; each is answered here.

- **Verify the State, Not Its Symbol.** A finished session is not counted: only a session that the server lists as running or starting can count, and its last sign must be younger than five minutes. A session that thinks for longer without a sign does leave Working; the page therefore says what it measures, “Last 5 minutes”, and does not claim more. The look after the installation also opens two of the counted conversations and reads their newest sign there, not in the list.
- **Judgment Within Floors, five minutes.** The limit only sorts a conversation on the page. Nothing is stopped, sent or decided by it, and a conversation outside it stays in the ordinary list. Asking a model about every session at every reading would cost far more than the sorting is worth.
- **Judgment Within Floors, two minutes for the clock.** The server gives no measured difference between the clocks of the machines. A time further ahead is not thrown away silently: the page names that machine as not checked.
- **Judgment Within Floors, fifteen seconds.** The limit ends one reading of the page, so that a hanging one does not hold the next. After it the page says “Activity not checked.” and reads again at the ordinary pace.
- **Cross-machine coherence.** A machine with an older version can cut its list without saying so. This is named above as a limit. It ends when that machine takes the version, because the word for a cut list already comes from it.
- **Observability.** The number is made anew from two readings each time and is on the page together with what was not read. No record is written, because a count of moments would say nothing a day later.

### Framework generality

The Inbox of the dashboard has a section called Working. It stands for conversations in which an agent works right now.
