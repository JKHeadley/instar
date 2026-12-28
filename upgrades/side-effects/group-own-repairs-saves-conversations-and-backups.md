# Side-Effects Review — Group: own repairs come as drafts, and saves, conversations and backups keep what they should

**Version / slug:** `group-own-repairs-saves-conversations-and-backups`

**Change class:** correction — corrects: observed: for a fault of our own code the feedback fixer would open an ordinary pull request and lay it before the owner, one automatic save of an agent folder had taken along old copies of the settings, replies between agents started over when the transcript was in a different account folder, and no backup held the projects, promises, tasks or open notices of an agent — surface: the feedback fixer with its pull requests and the morning list, the two Git saves of an agent folder with their status, agent conversations, and the backup an agent makes and restores

1. **Harm, one per member:** (1) The owner was to approve repairs that the usual review of changes covers, and the fixer would have waited for an approval that nobody needs to give. It could also order the merge itself. (2) Both saves chose files by their path only. A key in an ordinary note, or an old copy of the settings under a new name, was committed and pushed with everything else, and what is in a Git history once is hard to get out again. (3) A follow-up could spend time reconstructing a conversation that the computer already held, and a stale saved reference could keep a worker from starting. (4) When these files of an agent were lost or damaged, its projects, promises, tasks and open notices were gone for good, although there were backups.
2. **Smallest change:** (1) For a fault of proven own origin the fixer opens a draft, never orders its merge and puts nothing before the owner. An open draft that is reviewed holds up no other repair. A live start from reports is refused until the permission of their senders is checked. LIVE: on with the installation; the daily limit decides whether a repair starts. (2) Before the commit both saves look at exactly the content that is about to be taken. A file with a recognized key stays out of it and stays on the disk as it is; all other files go as before. LIVE: on with the installation. (3) Before a worker starts, the saved conversation is looked up in the account folders of this computer and placed where the worker needs it. If it cannot be used, the worker starts once with recent history. LIVE: after the installation. (4) Four more names in the list of what a backup holds. After a restore the promises count as a new list, and the answer says that the agent must be restarted. LIVE: on with the installation.
3. **Left out:** (1) The design page follows with the permission check. Daily limit, repeats, stops and the independent review stay as they are. (2) The rules by path, which already keep the known places of keys out, and everything that lies in the history already. Nothing is deleted, rewritten or changed. (3) The choice is made before the start; if the program fails after it started, no second copy is started. A longer but older transcript at the destination is left as it is. (4) Every blocked file, how often a backup is made, how many are kept, the second copy on another computer, and the documents, which get a way of their own.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Repairs of faults in our own code are handed in as drafts, and the owner is not asked about them | group-own-repairs-saves-conversations-and-backups.md | upgrades/side-effects/own-repairs-saves-conversations-and-backups.eli16.md |
| A file that holds a recognizable key stays out of both Git saves of an agent folder | group-own-repairs-saves-conversations-and-backups.md | upgrades/side-effects/own-repairs-saves-conversations-and-backups.eli16.md |
| A reply between agents continues the saved conversation when the account running it has changed | group-own-repairs-saves-conversations-and-backups.md | upgrades/side-effects/own-repairs-saves-conversations-and-backups.eli16.md |
| A backup of an agent now also holds its projects, promises, task list and open notices | group-own-repairs-saves-conversations-and-backups.md | upgrades/side-effects/own-repairs-saves-conversations-and-backups.eli16.md |

S1899 and S2006 both change src/server/routes.ts, one the answer about the state of the save, the other the answer after a restore. The other two share no file with them. The joined run tests all four together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one hands in repairs of our own faults as drafts that ask the owner nothing, one keeps a file with a recognizable key out of the Git saves of an agent folder, one continues a conversation between agents when the account changes, and one puts projects, promises, tasks and open notices into the backup, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the drafts of the fixer a revert does. For the saves a revert does, or gitBackup.leaveOutKeys set to false. For the conversation across accounts a revert does. For the backup a revert does.

## Side-effects questions

1. **Over-block:** A live start from reports is refused also for a sender who would agree; no such work is running. An example that has the exact form of a key keeps its file out; the status names it. A transcript that cannot be used can mean a start with less context. None is added for the backup.
2. **Under-block:** A notice about a failed sign-in to the code host still reaches the owner. A key without a form of its own, and a file over one million bytes, are saved as before. A transcript on another computer is not reached. If the recent history would exceed the size limit, the worker starts with the incoming message alone. Documents are still in no backup, and a backup on the same disk does not help against the loss of that disk.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The fixer loses the right to order the merge of these repairs. The save takes less than before, never more. No access to another computer or another agent is given. Who may restore is as before. See docs/signal-vs-authority.md.
5. **Interactions:** S1899 and S2006 both change src/server/routes.ts, one the answer about the state of the save, the other the answer after a restore, in two routes about forty lines apart; neither uses what the other adds. The limit of open pull requests counts these drafts too. The rules by path run first, as before. The choice of the account and the separate private spaces of agents are unchanged. After a restore other machines read the list of promises anew.
6. **External surfaces:** The status of the fixer, its pull requests and the morning list; One line in the log and one entry in the status of the save, with the file and the kind of key only; How agents continue a conversation; no new control or notice; A backup lists four more files, and the answer of a restore asks for a restart.
7. **Multi-machine posture:** Only the machine that owns the feedback work runs the fixer and keeps the notes about the tests of a draft. Every machine looks at its own saves and keeps its own note of what was left out; the other machines do not get such a file. The computer that starts the worker looks only into its own account folders, and the conversation stays there. Each machine backs up its own four files.
8. **Rollback cost:** revert the commit, or one member's files. The small notes about the tests of a draft are then not read any more; an open draft stays open and can be closed by hand. The files that were left out then go with the next save. Replies under another account start over again. Nothing stored needs a repair. Backups that already hold the four files can still be restored.

## Framework generality

What decides is where the work comes from, not which engine repairs it. The server makes the save, the same for every engine. A change of account keeps the context of a conversation with the same agent. A backup reads files of the agent, the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The drafts of the fixer, on 27 and 28 December 2026: seventeen of 76 cases of the four test files fail without the change, and all pass with it.
- The look into the saves, on 28 December 2026: six of 53 cases of the three test files fail without the change, and all pass with it.
- The conversation across accounts, on 28 December 2026: six of 114 cases of the six test files fail without the change, and all pass with it.
- The backup, on 28 December 2026: four of 73 cases of the three test files fail without the change, and all pass with it.

## 6b. Operator-surface quality

The morning list no longer has lines about repairs of our own faults. No page changes for the saves. No page changes for conversations between agents. No page changes for the backup.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. After a draft was closed without landing, the same fault is offered again only after a week; no timer is added. If the content cannot be read, this save commits nothing and the next one tries again. The worker is started once; no timer or polling is added. A backup is made as often as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** A repair of our own fault went to the owner like a repair from a report. Both saves chose files by path and never looked inside. The lookup searched only the default account folder. The four files were missing in the list of what a backup holds.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the drafts of the fixer; one run for the look into the saves; the check of the conversation across accounts; one run for the backup), every run completed; every point is answered in the member's record: One completed run for the drafts of the fixer, six points, all answered in the record of the change, One completed run for the look into the saves, four possible points, all answered in the record of the change, The check for the conversation across accounts covered 113 standards; the points are answered in the record of the change, One completed run for the backup, five possible points, all answered in the record of the change; one of them corrected the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The fixer hands in repairs of our own faults as drafts and asks the owner nothing

- **Harm:** the owner is asked to approve repairs that the usual review of changes covers, and gets a notice when others land one. The fixer then waits for an approval that nobody needs to give. It can also order the merge itself.
- **Smallest change:** for a fault of proven own origin the fixer opens a draft, never orders its merge and puts nothing before the owner. An open draft that is reviewed holds up no other repair. A closed draft counts as landed when main has its tests, else as ended. A live start from reports is refused until the fixer asks for the permission of their senders.
- **Left out on purpose:** the design page follows with the permission check, recorded as CMT-9652, because another change edits the same page. Daily limit, repeats, stops and the independent review stay as they are.

### Summary of the change

createPr takes an optional label and an optional draft flag. Rows of own faults open a draft without the hold label, return before the merge order, are recorded as merged without the elsewhere state, and are left out of actionItems. startNew refuses source reports in live mode unless reportsChecked is set, which production does not set. Tier 1. ownFaultCandidates waits only for a draft whose independent review is due. For a CLOSED draft commitThatBrought looks on main for the commit that gave the tests exactly this content: found is recorded as merged with that commit, not found ends the attempt as pr-closed, unknown is asked again. disarm does nothing for an own fault whose merge was never ordered, also when the fixer is not built. An unknown publication raises no notice for an own fault.

### Decision-point inventory

The fixer loses the right to order the merge of these repairs. No check is removed: the independent review still runs, and the usual review of changes decides.

### 1. Over-block

A live start from reports is refused, also for a sender who would agree. No such work is running. A draft whose tests were changed before it landed counts as closed without landing; the fault then waits a week, and longer while the repaired file differs from the release that reported it.

### 2. Under-block

A notice about a failed GitHub sign-in still reaches the owner, and so does one about a merge order from an older version that could not be withdrawn. Those are about the machine, not about one repair.

### 3. Level-of-abstraction fit

Simplest sound route: the four places in the fixer where the owner was asked, and the one place that orders a merge.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. What decides is where the work comes from, not which model repairs it.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The limit of open pull requests counts these drafts, so it also says how many may wait to land. The second look at a refused repair and its closing work as before.

### 6. External surfaces

The status of the fixer, its pull requests, and the morning list, which no longer has lines about faults of our own code.

### 7. Multi-machine posture

Only the machine that owns the feedback work runs the fixer. For each draft it keeps the paths of its tests and the git numbers of their content, on that machine only.

### 8. Rollback cost

Revert the commit. The small notes about the tests of a draft are then not read any more. An open draft stays open and can be closed by hand.

### Conclusion

A repair of our own fault reaches the usual review as a draft and nobody is asked about it in the morning. On the code before this change, the new cases see an ordinary pull request, a merge order, lines and notices for the owner, a next repair that waits, and a landed draft that is held as refused.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A draft that lands goes on to its release and is watched there, also when it landed inside another pull request. One that was closed without landing ends without a task for a person.

### Evidence pointers

tests/unit/feedback-factory/execute-own-faults.test.ts, execute-publish-evidence.test.ts, execute-github-runtime.test.ts and execute-wiring.test.ts, with the shared harness; one line in tests/e2e/feedback-execute-lifecycle.test.ts. On the code before this change, the new cases see an ordinary pull request, a merge order, lines and notices for the owner, a next repair that waits, and a landed draft that is held as refused.

### Seen before

- **Searched:** every notice and every line of the morning list that the fixer writes, every place that orders or records a merge, and both callers that open a pull request.
- **Found:** the owner is asked in four places, and a merge by others was treated as a merge without approval.
- **Differs:** work that comes from reports keeps its approval, because its words come from people outside.
- **Same line of work:** a draft lands inside another pull request and is then closed. The fixer took that for a refusal and held the fault for a person, so the landing is now looked up on main.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named six points.

- **The same tests on main do not prove that the whole repair landed.** Right. They prove that a commit brought the tests that failed before the repair, and main accepts them only when they pass. The release is then watched, and the fault coming back shows a repair that did not hold. A draft whose tests were changed on the way counts as closed; the fault is then not lost, only offered later.
- **The notes about the tests stay on one machine.** They stand in the same store as the attempt itself, which has always belonged to the one machine that owns the feedback work. Without the notes a closed draft counts as closed, never as landed.
- **The daily limit and the limit of open pull requests.** Both are older than this change and are not touched by it.
- **The week after a closed draft.** Somebody decided against that draft, so the same attempt on the next day would cost work and a reader for nothing. The week ends by itself, and releasing the item ends it at once. The rule about a changed file is older; a newer release that reports the fault again ends that wait.
- **The refusal for reports also stops one whose sender has agreed.** The fixer cannot see today whether a sender agreed, and the first step of a session is to read the words. So there is no later point at which a narrower refusal would still protect them. The permission check that ends the refusal, and the sentences in the design page, are recorded as a promise with a date, CMT-9652.
- **Repairs from reports keep the approval of the owner.** That rule is older and is not changed here.

**Simplest route.** A draft uses what the code host already offers. The other way, a list of exceptions in the question to the owner, would leave the merge order in the fixer. The refusal is one condition at the one place where new work starts, and the landing is one question to git.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** PASS on the code

- First reading came back with three real points: an open draft held up every next repair, a draft that landed inside another pull request counted as refused, and two notices could still reach the owner. All three are changed, each with a case of its own.
- An open draft waits for nothing but its own reviewers. The existing limit of open pull requests stays the upper limit.
- A closed draft is looked up on main by the content of its tests. No answer from git means that it is asked again, never that it was refused.
- Accepted limit: a draft whose tests were changed before it landed counts as closed. Its fault is not taken again while the repaired file differs from that release; only the watch over its release is missing. The status counts closed drafts.
- echo-identity-and-security-levels had no objection to the design.

Tier 1. Runtime file: src/feedback-factory/execute/FeedbackExecutorService.ts, executorPorts.ts, buildFeedbackExecutor.ts, ownFaults.ts, and comments in executePolicy.ts and src/core/types.ts. Test file: tests/unit/feedback-factory/execute-own-faults.test.ts, execute-publish-evidence.test.ts, execute-github-runtime.test.ts and execute-wiring.test.ts, with the shared harness; one line in tests/e2e/feedback-execute-lifecycle.test.ts.

- **Harm removed.** The owner is asked to approve repairs that the usual review of changes covers, and gets a notice when others land one. The fixer then waits for an approval that nobody needs to give. It can also order the merge itself.
- **Smallest change.** For a fault of proven own origin the fixer opens a draft, never orders its merge and puts nothing before the owner. An open draft that is reviewed holds up no other repair. A closed draft counts as landed when main has its tests, else as ended. A live start from reports is refused until the fixer asks for the permission of their senders.
- **Left out on purpose.** The design page follows with the permission check, recorded as CMT-9652, because another change edits the same page. Daily limit, repeats, stops and the independent review stay as they are.
- **Over-block and under-block.** Work from reports cannot start live at all until the permission check exists. A dry run still shows what would start.
- **Failure.** If the draft cannot be opened, the item is held and counted in the status. If it cannot be found out whether a closed draft landed, the fixer asks again at its next round. The owner hears nothing about either.
- **Does the server wait?** One new wait: after a draft was closed without landing, the same fault is not offered again for a week. It ends by itself. A look into the history of our code takes less than a second and runs only for a closed draft.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that owns the feedback work runs the fixer. For each draft it keeps the paths of its tests and the git numbers of their content, on that machine only.
- **External surfaces.** The status of the fixer, its pull requests, and the morning list, which no longer has lines about faults of our own code.
- **Rollback.** Revert the commit. The small notes about the tests of a draft are then not read any more. An open draft stays open and can be closed by hand.
- LIVE: on with the installation; the daily limit decides whether a repair starts.

### Seen before

- **Searched:** every notice and every line of the morning list that the fixer writes, every place that orders or records a merge, and both callers that open a pull request.
- **Found:** the owner is asked in four places, and a merge by others was treated as a merge without approval.
- **Differs:** work that comes from reports keeps its approval, because its words come from people outside.
- **Same line of work:** a draft lands inside another pull request and is then closed. The fixer took that for a refusal and held the fault for a person, so the landing is now looked up on main.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named six points.

- **The same tests on main do not prove that the whole repair landed.** Right. They prove that a commit brought the tests that failed before the repair, and main accepts them only when they pass. The release is then watched, and the fault coming back shows a repair that did not hold. A draft whose tests were changed on the way counts as closed; the fault is then not lost, only offered later.
- **The notes about the tests stay on one machine.** They stand in the same store as the attempt itself, which has always belonged to the one machine that owns the feedback work. Without the notes a closed draft counts as closed, never as landed.
- **The daily limit and the limit of open pull requests.** Both are older than this change and are not touched by it.
- **The week after a closed draft.** Somebody decided against that draft, so the same attempt on the next day would cost work and a reader for nothing. The week ends by itself, and releasing the item ends it at once. The rule about a changed file is older; a newer release that reports the fault again ends that wait.
- **The refusal for reports also stops one whose sender has agreed.** The fixer cannot see today whether a sender agreed, and the first step of a session is to read the words. So there is no later point at which a narrower refusal would still protect them. The permission check that ends the refusal, and the sentences in the design page, are recorded as a promise with a date, CMT-9652.
- **Repairs from reports keep the approval of the owner.** That rule is older and is not changed here.

**Simplest route.** A draft uses what the code host already offers. The other way, a list of exceptions in the question to the owner, would leave the merge order in the fixer. The refusal is one condition at the one place where new work starts, and the landing is one question to git.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. What decides is where the work comes from, not which model repairs it.

## Member: Both Git saves of an agent folder leave out a file that holds a key

- **Harm:** an agent folder has two Git saves: one shares it between machines by itself, the other keeps a history of its own on request. Both choose files by their path only. A key that somebody writes into an ordinary note, or an old copy of the settings under a new name, is committed and pushed with everything else. A read on 27 December 2026 of the automatic saves of 90 days found one save that had taken along old copies of the settings. What is in a Git history once is hard to get out again.
- **Smallest change:** before the commit both saves look at exactly the content that is about to be taken. A file with a recognized key stays out of it and stays on the disk as it is; all other files go as before.
- **Left out on purpose:** the rules by path, which already keep the known places of keys out, and everything that lies in the history already. Nothing is deleted, rewritten or changed.

### Summary of the change

After staging, commitAndPush in GitSync and init and commit in GitStateManager read the staged blobs, or with --only the working copies, and compare them with the fixed forms of durableSecretScrub.ts, without the one that goes by a label and with a strict form for session keys. Files with a find are taken out of the index of this save again. keysLeftOutOfSave.ts keeps the note beside the machine key, and GET /git/status adds leftOutBecauseOfAKey as long as the key stands in the file. gitBackup.leaveOutKeys false turns it off.

### Decision-point inventory

One, by fixed forms: does this content hold a key. No model is asked.

### 1. Over-block

A text with an example in the exact form of a key stays out of the save. It is named in the status, so it can be seen.

### 2. Under-block

A key without a form of its own, and a file over one million bytes, are saved as before.

### 3. Level-of-abstraction fit

Simplest sound route: the two methods that commit an agent folder, one shared look for both, and the one list of key forms that exists.

### Framework generality

The save is made by the server and not by a session, so it is the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

None is added. The save takes less than before, never more. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The rules by path run first, as before. The save of the own history fetches without setting local changes aside: if a file that was left out has also changed on the other side, that fetch stops, as with any file that is not saved. The saves for the lease of the machines name one file without keys and go through the same look.

### 6. External surfaces

One line in the log and one entry in the status of the save. Both name the file and the kind of key only.

### 7. Multi-machine posture

Every machine looks at its own saves and keeps its own note of what it left out. The note is never committed. The other machines do not get such a file, and the status of the machine that has it says why.

### 8. Rollback cost

Revert the commit, or set gitBackup.leaveOutKeys to false. The files that were left out then go with the next save.

### Conclusion

With real Git and an invented key the file stays out on both ways, everything else goes, and nothing of the key is written down. The same forms were tried on 27 December 2026 on the automatic saves between machines of 90 days: ordinary files pass, and an example or a chance match was rare. The save of the own history was not measured. The save reads the changed files once more; no model and no network.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A file that was left out is named in the status until its key is gone, and then goes with the next save.

### Evidence pointers

tests/unit/git-sync-index.test.ts, tests/unit/git-state-own-rules.test.ts, tests/integration/git-status-route.test.ts. The same forms were tried on 27 December 2026 on the automatic saves between machines of 90 days: ordinary files pass, and an example or a chance match was rare. The save of the own history was not measured. The save reads the changed files once more; no model and no network.

### Seen before

- **Searched:** every way in which the two saves hand files to Git, the lists of key forms that exist, who reads the status of the save, and the open changes at the same files.
- **Found:** the save between machines commits either the staged files or a few named working copies; the save of the own history commits the staged files. One list of key forms already protects what is stored and sent, and it is used here too.
- **Not a repeat:** on main the new tests find the file with the key in the commit.
- **Honest limits:** only keys with a form of their own are recognized. One that is just a row of letters and digits passes. A file over one million bytes is saved as before and not looked at. An example in a text that has the exact form of a key is left out as well, and is named.

### Constitution check

One completed run on 28 December 2026 at 08:01 Pacific, 113 standards, four possible points, all answered. No repair followed.

- **A fixed form decides alone, and an example with the exact form of a key keeps its file out (Structure Decides Alone Only on an Exact Match)?** Only forms count that a provider gives its own keys; the form that goes by a label alone is left out. A wrong decision keeps that one file out until the text is out of it: it stays on the disk, and the log and the status name it, so it is seen. Asking a model would send the very content with the key in it to one more place.
- **A file over one million bytes is saved without a look (Judgment Within Floors)?** Yes, and this record says so openly. It is the limit that the protection of stored texts has today, and such a file is saved exactly as before this change, so nothing gets less safe. The save runs by itself again and again, and the limit keeps one read small.
- **The whole file stays on one machine, not only the line with the key (Always a Multi-Machine Entity)?** A save that changes the text of a file would put a content into the history that nobody wrote, and the other machines would write it back over the original. So the file goes whole or not at all. The status on the machine that has it says which file it is and why, and it goes as soon as the key is out.
- **A switch can turn the look off (The agent never administers its own safeguards)?** The switch is there for the owner, it is on without any setting, and an unreadable settings file means on. Nothing in the server sets it by itself. It stands where the other settings of the same save stand, under the same rules for changes to the settings.

### Second-pass review

**Reviewer:** Ladder Operations and the session that looks after identity, two sessions that did not write the change, read the code on 27 December 2026.

**Verdict:** PASS

1. Which forms count as a key: only those with a form of their own, taken from the list that exists; the form that goes by a label is left out, and session keys have to match a strict form. Read and right.
2. The first version looked at one of the two saves. Now one function serves both, and the save of the own history has its own case.
3. How the staged content is read from Git was checked with two real contents byte for byte, and with one that is missing: that one is refused, so the save stops and commits nothing.
4. Named and left: a key without a form of its own passes, and so does a file over one million bytes. The save of the own history was not part of the count.

Tier 1. Runtime file: src/core/GitSync.ts, src/core/GitStateManager.ts, src/core/keysLeftOutOfSave.ts, src/server/routes.ts. Test file: tests/unit/git-sync-index.test.ts, tests/unit/git-state-own-rules.test.ts, tests/integration/git-status-route.test.ts.

- **Harm removed.** An agent folder has two Git saves: one shares it between machines by itself, the other keeps a history of its own on request. Both choose files by their path only. A key that somebody writes into an ordinary note, or an old copy of the settings under a new name, is committed and pushed with everything else. A read on 27 December 2026 of the automatic saves of 90 days found one save that had taken along old copies of the settings. What is in a Git history once is hard to get out again.
- **Smallest change.** Before the commit both saves look at exactly the content that is about to be taken. A file with a recognized key stays out of it and stays on the disk as it is; all other files go as before.
- **Left out on purpose.** The rules by path, which already keep the known places of keys out, and everything that lies in the history already. Nothing is deleted, rewritten or changed.
- **Over-block and under-block.** Over-block: an example that has the exact form of a key keeps its file out; the status names it and the switch turns the look off. Under-block: a key without a form of its own passes, and so does a file over one million bytes.
- **Failure.** If the staged content cannot be read, this save stops with a line in the log and commits nothing; the next one tries again.
- **Does the server wait?** None for people. The save reads the changed files once more before the commit.
- **Layer and authority.** None is added. The save takes less than before, never more. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine looks at its own saves and keeps its own note of what it left out. The note is never committed. The other machines do not get such a file, and the status of the machine that has it says why.
- **External surfaces.** One line in the log and one entry in the status of the save. Both name the file and the kind of key only.
- **Rollback.** Revert the commit, or set gitBackup.leaveOutKeys to false. The files that were left out then go with the next save.
- LIVE: on with the installation.

### Seen before

- **Searched:** every way in which the two saves hand files to Git, the lists of key forms that exist, who reads the status of the save, and the open changes at the same files.
- **Found:** the save between machines commits either the staged files or a few named working copies; the save of the own history commits the staged files. One list of key forms already protects what is stored and sent, and it is used here too.
- **Not a repeat:** on main the new tests find the file with the key in the commit.
- **Honest limits:** only keys with a form of their own are recognized. One that is just a row of letters and digits passes. A file over one million bytes is saved as before and not looked at. An example in a text that has the exact form of a key is left out as well, and is named.

### Constitution check

One completed run on 28 December 2026 at 08:01 Pacific, 113 standards, four possible points, all answered. No repair followed.

- **A fixed form decides alone, and an example with the exact form of a key keeps its file out (Structure Decides Alone Only on an Exact Match)?** Only forms count that a provider gives its own keys; the form that goes by a label alone is left out. A wrong decision keeps that one file out until the text is out of it: it stays on the disk, and the log and the status name it, so it is seen. Asking a model would send the very content with the key in it to one more place.
- **A file over one million bytes is saved without a look (Judgment Within Floors)?** Yes, and this record says so openly. It is the limit that the protection of stored texts has today, and such a file is saved exactly as before this change, so nothing gets less safe. The save runs by itself again and again, and the limit keeps one read small.
- **The whole file stays on one machine, not only the line with the key (Always a Multi-Machine Entity)?** A save that changes the text of a file would put a content into the history that nobody wrote, and the other machines would write it back over the original. So the file goes whole or not at all. The status on the machine that has it says which file it is and why, and it goes as soon as the key is out.
- **A switch can turn the look off (The agent never administers its own safeguards)?** The switch is there for the owner, it is on without any setting, and an unreadable settings file means on. Nothing in the server sets it by itself. It stands where the other settings of the same save stand, under the same rules for changes to the settings.

### Framework generality

The save is made by the server and not by a session, so it is the same for claude-code, codex-cli, gemini-cli or another framework.

## Member: Keep an agent conversation together when its account changes

- **Harm:** A follow-up could spend time reconstructing a conversation that the computer already held. A stale saved reference could also prevent a worker from starting.
- **Smallest change:** Use the existing local transcript placement routine before choosing how to launch the worker.
- **Left out on purpose:** The decision is made before launch. If the program fails after it starts, this change does not start another copy. When the destination has a longer but older transcript, the worker starts fresh with recent history and leaves the longer copy intact. If adding recent history would exceed the size limit, the worker starts with the incoming message alone.

### Summary of the change

Check for a local copy of the saved conversation before starting the reply.

### Decision-point inventory

The account running the reply can use the transcript associated with the thread.

### 1. Over-block

A missing or unusable saved session can still continue from recent history.

### 2. Under-block

Only the existing thread can supply the saved session number. Other senders follow the existing ownership checks.

### 3. Level-of-abstraction fit

Simplest sound route: The existing sender and thread checks run before a worker is requested.

### Framework generality

A change of account should preserve the context of a conversation with the same agent.

### 4. Signal and authority

The change does not grant access to another computer or a different agent. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Topic conversations retain their rule against opening a one-off task. A thread worker can itself be a one-off command.

### 6. External surfaces

These changes affect how agents continue conversations. There is no new control or notification.

### 7. Multi-machine posture

The computer starting the worker checks only its local account directories. The conversation stays on that computer. The account selector and the handling of separate private agent spaces are unchanged.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A single launch decision prevents this fallback from starting two workers for one letter. To be looked at after the installation: compare how many replies continue a saved thread and how many start from recent history. Count starts without logging conversation text.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. When a fresh worker starts, the thread records its new session number for the next reply.

### Evidence pointers

tests/unit/threadline/ThreadResumeMap-framework.test.ts, tests/unit/claude-resume-transcript.test.ts, tests/unit/headless-spawn-reroute.test.ts, tests/unit/session-headless-continuity.test.ts, tests/integration/threadline/local-attribution-resume.test.ts and tests/e2e/june15-headless-spawn-reroute.test.ts. To be looked at after the installation: compare how many replies continue a saved thread and how many start from recent history. Count starts without logging conversation text.

### Seen before

- **Searched:** Thread ownership, transcript discovery, spawn admission and both Claude launch paths.
- **Who calls it:** The conversation router requests a worker for an existing thread.
- **Reused:** The local account directory list, transcript placement routine and bounded history builder.
- **Not used:** A second launch after the first worker starts.
- **Compatibility.** Only the thread continuation change edits SessionManager.ts. Both startup recovery drafts change a separate part of server.ts and merge cleanly with this change.

### Constitution check

The review checked 113 standards.

- Rule 96 and Never Silently Cut the Data a Decision Depends On. The first choice is the full saved thread. The fallback uses recent history for the same peer. If the combined prompt exceeds the existing size limit, only the complete incoming letter fits reliably. This loses context. A partial excerpt might omit a qualification. The worker must not assume it has the full history. The limit and consequence are recorded in the release explanation.
- Rule 32. This covers account changes on one computer. A transcript elsewhere is not made accessible by a local account change. Moving private histories between computers would require separate authority. The same sender and thread checks still apply.
- Rules 39 and 71. Safe Build owns the comparison of resumed and fresh starts one day after installation in the S2102 order. Count starts with the incoming letter alone as fresh. The aggregate cannot prove how many of those lacked history, and no new measurement of prompt contents is added.
- Rule 116. simplestRobustRoute uses the existing transcript placement routine and decides before launch. Starting again after an error could deliver the letter twice.

### Second-pass review

**Reviewer:** No Security Stalls
**Verdict:** PASS on the code.

The reviewer checked both start paths, the thread ownership check and the separation of other senders. The choice to resume or start with bounded history happens before a single launch. An incoming letter appears once. Private conversations keep their existing storage path. If history would make the input too large, the letter goes alone.

The first lookup for a thread after restart may scan all configured account folders. Later lookups first check the last successful location. A longer, older target transcript stays in place and the new session starts with the available thread history.

Tier 1. Runtime file: src/commands/server.ts, src/core/SessionManager.ts, src/core/claudeResumeTranscript.ts, src/messaging/SpawnRequestManager.ts, src/threadline/ThreadResumeMap.ts and src/threadline/ThreadlineRouter.ts. Test file: tests/unit/threadline/ThreadResumeMap-framework.test.ts, tests/unit/claude-resume-transcript.test.ts, tests/unit/headless-spawn-reroute.test.ts, tests/unit/session-headless-continuity.test.ts, tests/integration/threadline/local-attribution-resume.test.ts and tests/e2e/june15-headless-spawn-reroute.test.ts.

- **Harm removed.** A follow-up could spend time reconstructing a conversation that the computer already held. A stale saved reference could also prevent a worker from starting.
- **Smallest change.** Use the existing local transcript placement routine before choosing how to launch the worker.
- **Left out on purpose.** The decision is made before launch. If the program fails after it starts, this change does not start another copy. When the destination has a longer but older transcript, the worker starts fresh with recent history and leaves the longer copy intact. If adding recent history would exceed the size limit, the worker starts with the incoming message alone.
- **Over-block and under-block.** An unusable transcript can mean starting with less context. A fresh launch retains the thread and includes recent history when it fits.
- **Failure.** A refused placement selects a fresh session before the worker starts. A later launch error follows the existing handling for failed starts.
- **Does the server wait?** After a server restart, the first lookup for a thread can scan all local login folders. Repeated lookups check the last known file first. If it moved, the search includes linked and configured login folders. The worker starts after local transcript placement. No additional timer or polling loop is needed.
- **Layer and authority.** The change does not grant access to another computer or a different agent. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer starting the worker checks only its local account directories. The conversation stays on that computer. The account selector and the handling of separate private agent spaces are unchanged.
- **External surfaces.** These changes affect how agents continue conversations. There is no new control or notification.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

- **Searched:** Thread ownership, transcript discovery, spawn admission and both Claude launch paths.
- **Who calls it:** The conversation router requests a worker for an existing thread.
- **Reused:** The local account directory list, transcript placement routine and bounded history builder.
- **Not used:** A second launch after the first worker starts.
- **Compatibility.** Only the thread continuation change edits SessionManager.ts. Both startup recovery drafts change a separate part of server.ts and merge cleanly with this change.

### Constitution check

The review checked 113 standards.

- Rule 96 and Never Silently Cut the Data a Decision Depends On. The first choice is the full saved thread. The fallback uses recent history for the same peer. If the combined prompt exceeds the existing size limit, only the complete incoming letter fits reliably. This loses context. A partial excerpt might omit a qualification. The worker must not assume it has the full history. The limit and consequence are recorded in the release explanation.
- Rule 32. This covers account changes on one computer. A transcript elsewhere is not made accessible by a local account change. Moving private histories between computers would require separate authority. The same sender and thread checks still apply.
- Rules 39 and 71. Safe Build owns the comparison of resumed and fresh starts one day after installation in the S2102 order. Count starts with the incoming letter alone as fresh. The aggregate cannot prove how many of those lacked history, and no new measurement of prompt contents is added.
- Rule 116. simplestRobustRoute uses the existing transcript placement routine and decides before launch. Starting again after an error could deliver the letter twice.

### Framework generality

A change of account should preserve the context of a conversation with the same agent.

## Member: A backup now holds projects, promises, tasks and open notices

- **Harm:** When these files of an agent are lost or damaged, its projects, promises, tasks and open notices are gone for good, although there are backups. The copy that goes to a second computer at night did not hold them either.
- **Smallest change:** four more names in the list of what a backup holds. After a restore the promises count as a new list, and the answer says that the agent must be restarted.
- **Left out on purpose:** every file that is blocked, how often a backup is made, how many are kept, the second copy on another computer, and the documents, which are blocked on purpose and get a way of their own.

### Summary of the change

BackupManager.ts: four names in the default list; after state/commitments.json was copied back, a side file is written that lets the store of promises take a new identity at its next start. routes.ts and backup.ts say that the restart is needed.

### Decision-point inventory

None. A fixed list of names and one fixed step after a copy.

### 1. Over-block

None is added. Nothing that was in a backup leaves it.

### 2. Under-block

What was promised, noted or closed after the last backup is not in it.

### 3. Level-of-abstraction fit

Simplest sound route: the default list, so that every agent has it without a setting.

### Framework generality

No framework difference. The backup reads files of the agent; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. Who may restore is as before, and a restore is still refused while sessions run. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

A restore also puts these four back to the time of the backup on an agent that still works. Every restore makes a backup first, so the later state is not lost, but it is not merged. A promise that was kept after the backup can be reminded of once more, and a new promise can get a number that was already given after the backup.

### 6. External surfaces

A backup lists four more files. The answer of POST /backups/ID/restore has two more fields, restartNeeded and next. The command line prints one more line after a restore.

### 7. Multi-machine posture

Each machine backs up its own four files. After a restore the promises get a new identity, so the other machines read them anew instead of missing what comes next.

### 8. Rollback cost

Revert the commit. Backups that already hold the four files can still be restored; the older code copies every file a backup lists.

### Conclusion

What an agent is working on can be brought back from a backup, as it stood when the backup was made. With a second computer that holds after the loss of the first one too. Four more files per backup. For a new agent this is a few kilobytes; it grows with the projects and promises an agent keeps.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The next backup after the installation holds the four files. The side file is replaced by the first save of the promises.

### Evidence pointers

tests/unit/backup-manager.test.ts, tests/unit/CommitmentTracker-verify-batches-saves.test.ts, tests/integration/backup-second-copy-routes.test.ts. Four more files per backup. For a new agent this is a few kilobytes; it grows with the projects and promises an agent keeps.

### Seen before

- **Searched:** the list of what a backup holds, everything that is blocked, the way back, and how each of the four files is read and replaced.
- **Found:** none of the four was in the list and none is blocked. All four are finished files that are written whole and then put in place; no database is among them.
- **Not a repeat:** jobs with their programs and the trust list joined the backup before. These four were not among them.
- **Honest limit:** a backup lies on the same disk as the agent. Against the loss of that disk only a copy elsewhere helps: the nightly one on a second computer, or one a person keeps. An agent on one computer without such a copy still loses these files with its disk. Tested with a made-up agent in an empty folder, not with a broken computer. To be looked at after the installation: the project list of a real backup restored into an empty folder and compared with the original by number and check value.

### Constitution check

One completed run on the draft of the record on 27 December 2026 at 19:53 Pacific, 113 standards, five possible points:

- **A conclusion that said too much (Verify the State, Not Its Symbol):** correct. The draft said that the work survives the loss of the only disk, but a backup lies on that disk. The record now says what is true: it helps when files are lost or damaged, and against a broken disk only together with a copy elsewhere, such as the nightly one on a second computer.
- **The restart is left to somebody (No Manual Work):** a restore has always needed it, because the agent keeps its state in memory; until now nothing said so. A restore is refused while sessions run, and it is started by a person or an agent who reads the answer. A restart by the program itself changes how every restore works and is a decision of its own.
- **Older promises come back (Close the Loop):** that is what a restore does. No promise disappears without a trace: the state before the restore is saved first, a promise that was settled is at most asked about once more, and other machines read the list anew.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation, with an owner: the project list of a real backup, restored into an empty folder and compared by number and check value.
- **Records of several people (An Agent Always Serves a Team):** the right to restore is unchanged and belongs to whoever runs the agent. The restore puts the files back where they were, with the same rights to read them; nobody sees more than before.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code on 27 December 2026.

**Verdict:** PASS

1. None of the four files is blocked, and nothing that is blocked was opened.
2. First reading: back with one repair. In an empty folder nothing would have said that the restored promises are older, and other machines would have missed later ones. A restored list now takes a new identity; its first save writes the identity and the real number together.
3. A running agent keeps promises, projects and notices in memory and would write over the restored files. The answer of a restore now asks for the restart.
4. Notices do not go out again after a restore. A promise settled after the backup can be told once more.
5. One older case from another change still expected a backup without the promises. A joined run with other changes showed it. Its expectation was corrected; no program line changed.
6. To be looked at after the installation: the project list of a real backup, restored into an empty folder and compared by number and check value.

Tier 1. Runtime file: src/core/BackupManager.ts, src/server/routes.ts, src/commands/backup.ts, site/src/content/docs/reference/cli.md. Test file: tests/unit/backup-manager.test.ts, tests/unit/CommitmentTracker-verify-batches-saves.test.ts, tests/integration/backup-second-copy-routes.test.ts.

- **Harm removed.** When these files of an agent are lost or damaged, its projects, promises, tasks and open notices are gone for good, although there are backups. The copy that goes to a second computer at night did not hold them either.
- **Smallest change.** Four more names in the list of what a backup holds. After a restore the promises count as a new list, and the answer says that the agent must be restarted.
- **Left out on purpose.** Every file that is blocked, how often a backup is made, how many are kept, the second copy on another computer, and the documents, which are blocked on purpose and get a way of their own.
- **Over-block and under-block.** Over-block: none is added. Under-block: documents are still in no backup; that is a change of its own.
- **Failure.** If one of the four files does not exist, the backup leaves it out, as with every other name in the list.
- **Does the server wait?** No. The copy is made in a separate thread, as before.
- **Layer and authority.** None is added. Who may restore is as before, and a restore is still refused while sessions run. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine backs up its own four files. After a restore the promises get a new identity, so the other machines read them anew instead of missing what comes next.
- **External surfaces.** A backup lists four more files. The answer of POST /backups/ID/restore has two more fields, restartNeeded and next. The command line prints one more line after a restore.
- **Rollback.** Revert the commit. Backups that already hold the four files can still be restored; the older code copies every file a backup lists.
- LIVE: on with the installation

### Seen before

- **Searched:** the list of what a backup holds, everything that is blocked, the way back, and how each of the four files is read and replaced.
- **Found:** none of the four was in the list and none is blocked. All four are finished files that are written whole and then put in place; no database is among them.
- **Not a repeat:** jobs with their programs and the trust list joined the backup before. These four were not among them.
- **Honest limit:** a backup lies on the same disk as the agent. Against the loss of that disk only a copy elsewhere helps: the nightly one on a second computer, or one a person keeps. An agent on one computer without such a copy still loses these files with its disk. Tested with a made-up agent in an empty folder, not with a broken computer. To be looked at after the installation: the project list of a real backup restored into an empty folder and compared with the original by number and check value.

### Constitution check

One completed run on the draft of the record on 27 December 2026 at 19:53 Pacific, 113 standards, five possible points:

- **A conclusion that said too much (Verify the State, Not Its Symbol):** correct. The draft said that the work survives the loss of the only disk, but a backup lies on that disk. The record now says what is true: it helps when files are lost or damaged, and against a broken disk only together with a copy elsewhere, such as the nightly one on a second computer.
- **The restart is left to somebody (No Manual Work):** a restore has always needed it, because the agent keeps its state in memory; until now nothing said so. A restore is refused while sessions run, and it is started by a person or an agent who reads the answer. A restart by the program itself changes how every restore works and is a decision of its own.
- **Older promises come back (Close the Loop):** that is what a restore does. No promise disappears without a trace: the state before the restore is saved first, a promise that was settled is at most asked about once more, and other machines read the list anew.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation, with an owner: the project list of a real backup, restored into an empty folder and compared by number and check value.
- **Records of several people (An Agent Always Serves a Team):** the right to restore is unchanged and belongs to whoever runs the agent. The restore puts the files back where they were, with the same rights to read them; nobody sees more than before.

### Framework generality

No framework difference. The backup reads files of the agent; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.
