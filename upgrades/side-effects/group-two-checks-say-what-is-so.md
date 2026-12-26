# Side-Effects Review — Group: the state check and the look at earlier backups say what is so

**Version / slug:** `group-two-checks-say-what-is-so`

**Change class:** correction — corrects: observed: reports of 24 and 25 December 2026 that the state check called expected archives, live stores and caches a problem because of their size alone; shown on 25 December 2026 with a made-up folder: the new rules for a Git backup say nothing to an owner about a backup made before them — surface: the instruction of the state check and the Git backup of the agent folder and the list of open points

1. **Harm, one per member:** (1) On 24 December 2026 a report said that the state check called expected archives and other large files bloat because of their size alone. On 25 December another report described the same check flagging live stores and caches. The instruction told the agent to prune where safe. (2) The new rules stop a Git backup before settings, machine keys or the secret store are uploaded. They look forward only and tell an owner nothing about a backup made before them. Shown on 25 December 2026 with a made-up folder.
2. **Smallest change:** (1) The two old texts of the instruction are replaced by one rule: size alone is insufficient, only growth without a limit is a finding, and this check never prunes files. (2) One look at the file names in the earlier history. Only if an upload is proven, the owner gets a private notice that offers help.
3. **Left out:** (1) Real growth without a limit is still reported, the separate cleanup of orphaned job entries stays, and a size text the owner has edited is kept. (2) Every backup and every key: the look reads names, leaves both unchanged and saves only its own local status. No key is replaced without the owner, and the setting for quiet notices is as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The state check reports growth without a limit and never prunes | group-two-checks-say-what-is-so.md | upgrades/side-effects/two-checks-say-what-is-so.eli16.md |
| A proven upload gives the owner a private notice; backups and keys stay unchanged | group-two-checks-say-what-is-so.md | upgrades/side-effects/two-checks-say-what-is-so.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** An expected archive, database, cache, model or bounded log is not called a fault for its size alone.
2. **Under-block:** Evidence of growth without a limit remains a finding; whether it is one, the agent that reads the instruction judges. An upload of which Git kept no note stays a private remark on the machine.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The step for installed copies changes only the unchanged old texts; an edit of the owner stays. The notices about people run first and are unchanged; an error in the look cannot stop them.
6. **External surfaces:** The agent that runs the state check reads the new text; A private notice in the list of open points, only for the owner and only after a proven upload.
7. **Multi-machine posture:** the state check reads its own machine; for the earlier history every machine looks at its own copy, and only the leading machine tells the owner.
8. **Rollback cost:** revert the commit, or one member's files. Installed copies of the changed instruction keep the new text, which removes nothing; the result file of the look stays and is not read any more.

## Framework generality

No difference: the state check, the Git backup and the notice are the same for an agent on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added; the look runs in the hourly pass that is there already.

## Tests

- The state check: without the repair none of the 4 cases of the test file passes, as planned; with it, joined with main, all 794 cases of the 58 named files pass (631 unit, 119 integration, 44 end to end), none skipped.
- The look at earlier history: without the repair 35 of 47 cases of the two test files pass and exactly twelve fail; with it, joined with main and two waiting changes, all 1925 cases of the 67 named files pass (1816 unit, 85 integration, 24 end to end), none skipped. The new cases use made-up folders only.

## 6b. Operator-surface quality

One private notice, only after a proven upload. No new button.

## 6c. Delight the user

Files that belong there are not called a fault, and an owner is told what is proven.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer. A failed post of the notice is tried again at most once in an hourly pass, and that ends with the first post that is taken.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all two runs completed; every point is answered in the member's record: one for the state check, 112 standards, four possible points that are answered in its record, one for the look at earlier history, 112 standards, six possible points that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A large file alone is no fault

- **Harm:** On 24 December 2026, a report said that a state check called expected operational archives and other large files a bloat problem because of their size alone. On 25 December, another report described the same check flagging live stores and caches. The instruction told the agent to prune where safe.
- **Smallest change:** Replace the two old stock instruction texts with one rule that size alone is insufficient, only unbounded growth is a finding, and this check never prunes files.
- **Left out on purpose:** The check still reports real unbounded growth and still allows the separate orphaned active-job cleanup. A size instruction edited by an owner is kept, and a second migration changes nothing.

### Summary of the change

init.ts exports shared STATE_FILE_CHECK and STATE_ISSUE_ACTION text. PostUpdateMigrator replaces only the two old stock fragments, preserves unrelated edits, repairs a half-finished pass and is idempotent. The new text says size alone is insufficient, reports only growth without a limit and never prunes during the check.

### Decision-point inventory

The instruction distinguishes retention-managed large artifacts from unbounded growth without changing the check's separate orphan cleanup.

### 1. Over-block

An expected archive, database, cache, binary, model or bounded log is not called a fault solely because it is large.

### 2. Under-block

Evidence of growth without a limit remains a reportable problem.

### 3. Level-of-abstraction fit

Simplest sound route: The same exported text is used by new-agent scaffolding and the installed-copy migration, so their guidance stays aligned.

### Framework generality

Every new or still-stock installed state check gives the same careful size guidance.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The migration changes only unchanged stock fragments. An owner edit elsewhere, or an edit to the size text itself, remains intact.

### 6. External surfaces

The agent running the state check sees the new guidance in the built-in instruction before deciding whether a size is a finding.

### 7. Multi-machine posture

The instruction is installed locally for the agent that runs the check. It does not name a person, machine, path or credential.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The state check can focus attention on uncontrolled growth without encouraging unsafe pruning of operational files. The first report was received on 24 December 2026 and the second on 25 December 2026. They describe expected large archives, live stores, caches, binaries and a model being flagged by size alone.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A second migration sees no old stock fragments and leaves the installed instruction unchanged.

### Evidence pointers

tests/unit/state-integrity-skill.test.ts. The first report was received on 24 December 2026 and the second on 25 December 2026. They describe expected large archives, live stores, caches, binaries and a model being flagged by size alone.

### Seen before

- **Searched:** I read both dated reports and followed the built-in instruction from init.ts through the installed-copy migration in PostUpdateMigrator.ts.
- **Found:** The old text treated every state file over one megabyte as bloat and included a prune instruction.
- **Differs:** The new stock text distinguishes expected large artifacts from growth without a limit and the migration repairs only unchanged stock text, including an interrupted half-finished pass.

### Constitution check

One completed run, 112 standards, four possible points. They are answered here; the code stays.

- **A cache with a limit can still fill a disk.** That is a question of free space, not of a damaged state file, and the disk check asks it separately. This check looks at whether the state is consistent. Its old rule could not tell the two apart either: it knew only one size.
- **Never prune during this check.** The sentence takes a permission away and gives none. The check has no way to tell a disposable file from the only copy, and both reports describe files that had to stay. Whoever may remove files keeps that right, with the checks that belong to it.
- **Taking the change back.** Reverting the commit gives new installations the old text again. Copies already corrected keep the new text. That is harmless, because the new text only reports and removes nothing. Bringing the old text back there would need a change of its own.
- **The simplest way that holds.** Two sentences in one instruction are exchanged, and both places use the same text. A list of allowed names or a second size limit would have been more to maintain and wrong again with the next large file. The agent that reads the instruction judges the growth; the code judges nothing.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code of the version for the first base. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, after one condition was taken out so that a copy with an edit in another section is corrected too.

- **What was joined afterwards:** two other changes of the same migration landed first. The join keeps their handling of a missing size text and of the stamp. The joined place was read by Increasing Throughput and is named to the package reader, who compares it again.
- **What was asked:** whether an owner's own size text stays. It does: the exchange needs both old stock texts word for word.
- **What was asked:** whether an interrupted run is finished. It is, and a second run changes nothing.

Tier 1. Runtime file: src/commands/init.ts, src/core/PostUpdateMigrator.ts. Test file: tests/unit/state-integrity-skill.test.ts.

- **Harm removed.** On 24 December 2026, a report said that a state check called expected operational archives and other large files a bloat problem because of their size alone. On 25 December, another report described the same check flagging live stores and caches. The instruction told the agent to prune where safe.
- **Smallest change.** Replace the two old stock instruction texts with one rule that size alone is insufficient, only unbounded growth is a finding, and this check never prunes files.
- **Left out on purpose.** The check still reports real unbounded growth and still allows the separate orphaned active-job cleanup. A size instruction edited by an owner is kept, and a second migration changes nothing.
- **Over-block and under-block.** A large file that is an expected archive, database, cache, binary or model is no longer called a fault by size alone.
- **Failure.** A file that genuinely grows without a limit can still be reported. The instruction does not claim that all growth is harmless.
- **Does the server wait?** The check reads its existing state files and instructions. It does not wait for a file to shrink or delete anything during this step.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The instruction is installed locally for the agent that runs the check. It does not name a person, machine, path or credential.
- **External surfaces.** The agent running the state check sees the new guidance in the built-in instruction before deciding whether a size is a finding.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I read both dated reports and followed the built-in instruction from init.ts through the installed-copy migration in PostUpdateMigrator.ts.
- **Found:** The old text treated every state file over one megabyte as bloat and included a prune instruction.
- **Differs:** The new stock text distinguishes expected large artifacts from growth without a limit and the migration repairs only unchanged stock text, including an interrupted half-finished pass.

### Constitution check

One completed run, 112 standards, four possible points. They are answered here; the code stays.

- **A cache with a limit can still fill a disk.** That is a question of free space, not of a damaged state file, and the disk check asks it separately. This check looks at whether the state is consistent. Its old rule could not tell the two apart either: it knew only one size.
- **Never prune during this check.** The sentence takes a permission away and gives none. The check has no way to tell a disposable file from the only copy, and both reports describe files that had to stay. Whoever may remove files keeps that right, with the checks that belong to it.
- **Taking the change back.** Reverting the commit gives new installations the old text again. Copies already corrected keep the new text. That is harmless, because the new text only reports and removes nothing. Bringing the old text back there would need a change of its own.
- **The simplest way that holds.** Two sentences in one instruction are exchanged, and both places use the same text. A list of allowed names or a second size limit would have been more to maintain and wrong again with the next large file. The agent that reads the instruction judges the growth; the code judges nothing.

### Framework generality

Every new or still-stock installed state check gives the same careful size guidance.

## Member: Earlier Git backup history is checked by file names

- **Harm:** the new rules stop a Git backup before settings, machine keys or the secret store are uploaded. They look forward only and tell an owner nothing about a backup made before them. Shown on 25 December 2026 with a made-up folder.
- **Smallest change:** one look at the file names in the earlier history. Only if an upload is proven, the owner gets a private notice that offers help.
- **Left out on purpose:** every backup and every key: the look reads names, leaves both unchanged and saves only its own local status. No key is replaced without the owner, and the setting for quiet notices is as before.

### Summary of the change

A small class looks once at the names in the proven part of the history, keeps the result readable for the owner of the folder only, and tells through the notice path that is there. A failed post is retried. Tier 1, the lightest of the review levels: backups and keys are only read, by names, and only a local status is saved; undone by a revert.

### Decision-point inventory

Two: whether an upload is proven, by two records that Git itself keeps, and which kind a file is, by an explicit list. Neither is a guess.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

An upload of which Git kept no note stays a private remark on the machine. A key saved under another name is not seen.

### 3. Level-of-abstraction fit

Simplest sound route: its own small file beside the class that makes the backup, called from the pass that already tells an owner about access.

### Framework generality

No difference: the Git backup and the notice are the same for an agent on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The notices about people run first and are unchanged. An error in this look, its result file or its delivery cannot stop them.

### 6. External surfaces

A private notice in the list of open points, and once more if it turns out worse. When Git records identify a matching GitHub repository containing those files, Instar may ask GitHub about its current visibility using the repository name, without signing in. An inconclusive answer leaves visibility unknown. Instar retries failed posts. With quiet notices enabled, the notice can stay in the list without a Telegram message. No route, request format or limit changes.

### 7. Multi-machine posture

Every machine looks at its own copy. Its result file is private to that machine; the leading machine can write a first, unfinished one without having a backup. Between the machines of one agent only kinds of files, the visibility as far as it is known, and opaque marks are exchanged. The leading machine keeps what the others found and is the only one that tells the owner. In rare cases a notice can come twice; they are named under failure.

### 8. Rollback cost

Revert the commit. The result file stays and is not read any more.

### Conclusion

An owner gets a private notice in plain words if an earlier backup is proven to have taken settings, machine keys or the secret store along. We tested 35 cases using simulated backups.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer: the look runs in the hourly pass that is there already. A finished look is not made again.

### Evidence pointers

tests/unit/earlier-backup-notice.test.ts. We tested 35 cases using simulated backups.

### Seen before

- **Searched:** the hourly pass that already tells an owner who can reach the agent, the list of open points, the exchange between the machines of one agent, the tests of these, open pull requests and waiting changes.
- **Found:** that pass, its one voice and its exchange are used here; there is no new route and no new timer.
- **Order:** this stands on the change that leaves settings, machine keys and the secret store out of a Git backup.

### Constitution check

One completed run, 112 standards, six possible points, answered here; the code stays.

- **Is a file name proof (Verify the State, Not Its Symbol)?** The upload is proven by Git's own records, not by a name. The name says which kind of file it was. Reading the contents would mean opening the files of an old copy, and that is left out on purpose. The notice says "included", asks, and replaces nothing.
- **Why only one look (Judgment Within Floors)?** The new rules stop such uploads from now on. Instar retries incomplete checks. A completed check covers the Git records available at that time.
- **Is a second worsening kept quiet?** No. The mark goes by backup, kinds of files and mild or urgent. Each further kind and the step to urgent are said; only the same again is not.
- **Can there be a burst of notices (Bounded Notification Surface)?** A burst is unlikely: on one machine the look covers the current address and at most two branches, with two kinds of proof for each. Machines can have different copies, so the agent as a whole can have more. Different addresses are not put into one notice, because one of them could be public and the other not.
- **Repeated tries after a failed delivery (Capacity Safety)?** At most one try for each notice in an hourly pass, and it ends with the first post that is taken. The model in the list of self-actions covers it.
- **Why ask the owner before keys are replaced?** Because replacing a key can cut off a machine or a service that the owner uses. The notice offers the help; an owner's standing permission is not touched by this change, which replaces nothing itself.

### Second-pass review

**Reviewer:** Identity and Security Levels (non-author), code reading of 3e0da364 on 25 December 2026, carried to 7005d1cc by the difference on the same day; Ladder Operations (non-author), reading of 7005d1cc. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The third version was accepted. Two earlier ones were sent back: files without a key counted as keys, different destinations shared one mark, and one unreadable record hid what another one proved.
2. Failures are kept apart for each record and each branch, and what is proven is told at once.
3. The question about a repository is asked without a token. No clear answer means unknown.
4. The answers of the other machines are used once, and a pass that changes nothing writes nothing.
5. The rare second message is accepted and written down.
6. The red run shows 12 failing cases, accepted by Ladder Operations and by Identity. Seven show a function the old program lacks, five show the behavior. The plan before the run said 32; that was an error of the plan. Twenty cases exercise only the new file, which the red version must hold so that the test can load. They show how the new file works and prove nothing against the old program.
7. Breakdown of the 35 new cases: twelve failed as said, twenty exercise the new file alone, three hold before and after. Made-up folders, a made-up address and a made-up chat only. No real copy was opened, no network was used and no message was sent.

Tier 1. Runtime file: src/core/earlierBackup.ts, src/core/GitStateManager.ts, src/messaging/TelegramAdapter.ts, src/recommended/githubBackup.ts, src/server/AgentServer.ts, src/server/teamPeople.ts, src/testing/selfActionRegistry.ts, src/users/ReachablePeople.ts. Test file: tests/unit/earlier-backup-notice.test.ts.

- **Harm removed.** The new rules stop a Git backup before settings, machine keys or the secret store are uploaded. They look forward only and tell an owner nothing about a backup made before them. Shown on 25 December 2026 with a made-up folder.
- **Smallest change.** One look at the file names in the earlier history. Only if an upload is proven, the owner gets a private notice that offers help.
- **Left out on purpose.** Every backup and every key: the look reads names, leaves both unchanged and saves only its own local status. No key is replaced without the owner, and the setting for quiet notices is as before.
- **Over-block and under-block.** Over-block: none, nothing is refused. A later upload without a known address gets a notice of its own, because nobody can say where it went. Under-block: an upload of which Git kept no note is not told.
- **Failure.** What is proven is told, also if another part cannot be read. If the look cannot be finished, that is noted, and it never counts as clean. Instar retries incomplete checks. A completed check covers the Git records available at that time. If the notice cannot be posted, the next hourly pass tries again. In rare cases the owner can get the same message twice: if the server stops between the message and its mark, if the leading machine is gone before another one read its mark, or if a record becomes readable later.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine looks at its own copy. Its result file is private to that machine; the leading machine can write a first, unfinished one without having a backup. Between the machines of one agent only kinds of files, the visibility as far as it is known, and opaque marks are exchanged. The leading machine keeps what the others found and is the only one that tells the owner. In rare cases a notice can come twice; they are named under failure.
- **External surfaces.** A private notice in the list of open points, and once more if it turns out worse. When Git records identify a matching GitHub repository containing those files, Instar may ask GitHub about its current visibility using the repository name, without signing in. An inconclusive answer leaves visibility unknown. Instar retries failed posts. With quiet notices enabled, the notice can stay in the list without a Telegram message. No route, request format or limit changes.
- **Rollback.** Revert the commit. The result file stays and is not read any more.

### Seen before

- **Searched:** the hourly pass that already tells an owner who can reach the agent, the list of open points, the exchange between the machines of one agent, the tests of these, open pull requests and waiting changes.
- **Found:** that pass, its one voice and its exchange are used here; there is no new route and no new timer.
- **Order:** this stands on the change that leaves settings, machine keys and the secret store out of a Git backup.

### Constitution check

One completed run, 112 standards, six possible points, answered here; the code stays.

- **Is a file name proof (Verify the State, Not Its Symbol)?** The upload is proven by Git's own records, not by a name. The name says which kind of file it was. Reading the contents would mean opening the files of an old copy, and that is left out on purpose. The notice says "included", asks, and replaces nothing.
- **Why only one look (Judgment Within Floors)?** The new rules stop such uploads from now on. Instar retries incomplete checks. A completed check covers the Git records available at that time.
- **Is a second worsening kept quiet?** No. The mark goes by backup, kinds of files and mild or urgent. Each further kind and the step to urgent are said; only the same again is not.
- **Can there be a burst of notices (Bounded Notification Surface)?** A burst is unlikely: on one machine the look covers the current address and at most two branches, with two kinds of proof for each. Machines can have different copies, so the agent as a whole can have more. Different addresses are not put into one notice, because one of them could be public and the other not.
- **Repeated tries after a failed delivery (Capacity Safety)?** At most one try for each notice in an hourly pass, and it ends with the first post that is taken. The model in the list of self-actions covers it.
- **Why ask the owner before keys are replaced?** Because replacing a key can cut off a machine or a service that the owner uses. The notice offers the help; an owner's standing permission is not touched by this change, which replaces nothing itself.

### Framework generality

No difference: the Git backup and the notice are the same for an agent on claude-code, codex-cli or gemini-cli.
