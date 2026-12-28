# Side-Effects Review — Group: an approved app stands on its project, the health view names slow folders, and git skips run-time files

**Version / slug:** `group-approved-app-health-view-and-ignore-list`

**Change class:** correction — corrects: observed: read in the running system on 27 December 2026, an app written for one project whose version the owner had approved on the phone stood nowhere on that project, because only a second tap on an offer brought it there and that offer was never made; git calls in an agent’s home used a large share of a processor core because very many run-time files were neither in git nor in .gitignore, and nothing named the cause; git calls in an agent’s home went through every message and backup file at each check, because these folders were not in .gitignore, although git sync never carries them — surface: the row of a project on the Work page and in the apps and the system review in the signed-in health answer and every git status call in the home of an agent

1. **Harm, one per member:** (1) The approval of an app on the phone let the app run, but did not put it on its project. For that a second tap on an offer was needed. Where no offer was made, the approved app stood nowhere, and nobody was told. (2) Every check of git in the home of an agent goes through all files that are neither in git nor in .gitignore. When run-time folders grow, each call takes seconds of processor time, for every open session. Nothing named the number or the folders. (3) An agent keeps messages, backups and other run-time files in its home. Git sync never carries them, but they were not on the ignore list. So git went through each of these files at every check, and the more there were, the longer it took.
2. **Smallest change:** (1) While the owner has given no answer about an app on a project, an app with a running version that the owner approved on the phone reads as attached to the project it was written for. The newest answer of the owner always decides instead. LIVE: on with the installation. (2) One more check in the review that runs every six hours lets git count, and names the number and the three fullest folders when there are more than 50,000. LIVE: on with the installation. (3) Four folders go into the ignore list of the project, for new agents and with the update. One of them is also added to the rule of git sync. LIVE: on with the installation.
3. **Left out:** (1) The approval of a version with Face ID, the offers for every other app, the taps of the owner and the way an app is removed stay as they are. (2) .gitignore itself, git sync, the other checks of the review and who gets messages. (3) What git sync carries of messages, backups and episodes, the ignore list inside the state folder, files that git already keeps, and every folder without proof.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| An approved app stands on its project | group-approved-app-health-view-and-ignore-list.md | upgrades/side-effects/approved-app-health-view-and-ignore-list.eli16.md |
| The health view names a folder that slows git down | group-approved-app-health-view-and-ignore-list.md | upgrades/side-effects/approved-app-health-view-and-ignore-list.eli16.md |
| Git no longer goes through run-time folders | group-approved-app-health-view-and-ignore-list.md | upgrades/side-effects/approved-app-health-view-and-ignore-list.eli16.md |

S1873 and S1681 both change src/commands/server.ts, one line each, in two places far apart. The joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one puts an app you approved on its project without a second tap, one lets the health view say when git goes through too many files, and one keeps git from going through run-time files that never leave the computer, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** S1680 takes four folders out of the files that git goes through, so the count of S1681 is smaller by them; otherwise no member reads what another one writes.
- **Which setting removes it?** For the approved apps a revert does. For the count of files a revert does. For the ignore list a revert does; the lines already written stay.

## Side-effects questions

1. **Over-block:** None for an approved app. The count of files adds one line to the review. The ignore list of the project gets four more lines.
2. **Under-block:** Another computer that still waits for the key of an app shows it only once it has the key; one that has not received a removal yet shows the app until it arrives. The limit of 50,000 files is a proposal; no value in between was measured, and a weak computer can be slow with fewer. Files in the four folders that git already keeps stay under git.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only the approval of the owner on the phone brings an app onto a project this way, and a later answer always wins. The count of files only reports. The ignore list touches no permission. See docs/signal-vs-authority.md.
5. **Interactions:** S1873 and S1681 change src/commands/server.ts in two places far apart, and neither uses what the other one adds. The four folders of S1680 no longer count in the line of S1681. The approved app stands where the apps of a project already stand; no store, route or timer is added for it. The count of files uses the existing timer, history and display of the review. The set-up of a new agent and the update read the four folders from one list.
6. **External surfaces:** A project shows an approved app in the place where its apps already stand; The signed-in health answer shows the number of files git goes through; the detailed answer of the review also names the folders; Four lines in the .gitignore of the home of the agent.
7. **Multi-machine posture:** Each machine reads the records of the apps it already has and leaves a pinned link alone until it can tell. Each machine counts the files of its own home and shows its own number. Each machine gets the lines with its own update; the four folders belong to one machine and git does not carry them.
8. **Rollback cost:** revert the commit, or one member's files. Approved apps leave their projects again; no record has to be changed. The line about files goes away; nothing is stored apart from the history of the review. Lines already written to .gitignore stay and do no harm; they can be removed by hand.

## Framework generality

The apps on a project are the same for every framework; the server decides. The count of files is the same for every framework; no session is involved. The ignore list is the same for every framework; no session is involved.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The approved app on its project, joined with main, on 27 December 2026: without the repair but with the new tests 30 of 38 cases of the four test files pass and exactly eight fail. With it all 1309 cases of the 99 named files pass, none skipped.
- The count of the files git goes through, joined with main, on 27 December 2026: without the repair but with the new tests 12 of 15 cases of the test file pass and exactly three fail. With it all 1345 cases of the 94 named files pass, none skipped.
- The four folders in the ignore list, joined with main, on 27 December 2026: without the repair but with the new tests 13 of 16 cases of the test file pass and exactly three fail. With it all 2278 cases of the 170 named files pass, none skipped.

## 6b. Operator-surface quality

The approved app stands where the apps of a project already stand; no page is changed for it. The health view has one more line when git goes through too many files. The ignore list shows nothing on a screen.

## 6c. Delight the user

What was wrong or incomplete is right.

No page is drawn differently. An app you approved now stands in its row on the project, and the health view can have one more line.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No timer or retry is added for the approved apps; the state is read each time a project is shown. The count of files runs in the existing review, every six hours, and ends after 20 seconds at the latest. The ignore list is written once with the update.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The record of offers and answers existed; an approval alone now counts for the project the app was written for. No check counted the files that are neither in git nor in .gitignore. The four names stand in one list that the set-up and the update both use.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the approved apps; one run for the count of files; one run for the ignore list), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, three points, all answered in the record of the change, One completed run on 27 December 2026, four possible points, all answered in the record of the change, One completed run on 27 December 2026, three possible points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: An app you approved on your phone stands on its project without a second tap

- **Harm:** An agent can write an app for one project, for example a page with its charts. The owner approves each version on the phone. That approval let the app run, but it did not put the app on the project. For that the agent had to offer it and the owner had to tap a second time. Where no offer was made, the approved app stood nowhere, and nobody was told.
- **Smallest change:** While the owner has given no answer about an app on a project, an app with a running version that the owner approved on the phone reads as attached to the project it was written for. The owner's newest answer always decides instead, so an app that was removed stays away.
- **Left out on purpose:** The approval of a version stays as it is, with Face ID on the phone. Offers for every other app, the owner's own taps and the way an app is removed stay as they are. The page for a project's measures has a reserved name in the list of Instar's own pages, but it is not available yet and shows nowhere.

### Summary of the change

An approved app is attached to the project it was written for until the owner decides otherwise.

### Decision-point inventory

Is this app attached to this project? The owner's newest answer decides. Without one, the app counts as attached exactly when a version the owner approved on the phone is running and the app was written for this project. Is a pinned link taken off? Without an answer only when the app was surely stopped.

### 1. Over-block

An app that is approved but whose key has not arrived on this machine yet is not shown there.

### 2. Under-block

An owner who approved a version and does not want the app on the project removes it with one tap.

### 3. Level-of-abstraction fit

Simplest sound route: The attached state is worked out in one place that every reader already uses.

### Framework generality

The same for every framework: the server decides, no session is involved.

### 4. Signal and authority

Only the owner's approval on the phone brings an app onto a project this way. The agent gains no way to attach anything, and an answer of the owner always wins. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The approval of a version, the offers and the pinned links read the same state as before. A change that adds a page for the measures of a project uses the reserved name.

### 6. External surfaces

No page is changed. A project shows one more app in the place where its apps already stand.

### 7. Multi-machine posture

Each machine reads the records it already has. A machine that has no key for an app does not show it as running and leaves a pinned link alone until it can tell. A machine that has not received the owner's removal yet shows the app until it arrives, and posts nothing meanwhile.

### 8. Rollback cost

Reverting takes the approved apps off their projects again. No record has to be changed.

### Conclusion

One approval is enough, and the owner's no still counts everywhere. To be looked at after the installation: one app that was approved on the phone stands on the row of its project without a second tap.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is written, so nothing has to be cleaned up. The app leaves the project when it is stopped, deleted or removed.

### Evidence pointers

tests/unit/ProjectAppsRuntime.test.ts, tests/unit/project-app-custom-wiring.test.ts, tests/integration/project-app-custom-routes.test.ts, tests/e2e/project-apps-alive.test.ts. To be looked at after the installation: one app that was approved on the phone stands on the row of its project without a second tap.

### Seen before

- **Searched:** every reader of the attached state, the pinned links, the offers and the source of the approved apps.
- **Who calls it:** the row of a project, the offer route, the answer route, the route for the pinned link and the worker that keeps the pinned link.
- **Reused:** the record of offers and answers, the running state of an app and the existing row. No new store, route or timer.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Intelligence infers, keywords only guard.** Kept. Nothing is guessed. An app of this kind is written for one named project, and the owner approves it with that project on the card. The approval therefore already names the place. An owner who wants it to run without standing there removes it with one tap, and that answer always wins.
- **An agent always serves a team.** Kept. The list of projects with its apps is shown to the owner only; members and guests do not get it. An app on a project therefore has no other reader. If projects are shared with a team later, the apps follow the rules of that sharing.
- **Coherence between machines.** Right as a limit, and written here: a machine that has not received the owner's removal yet shows the app until the removal arrives. It posts nothing and pins nothing meanwhile, and the removal then holds there too.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code and then the difference after the repair on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head a226fe7e30239c76a2c4792ddb9b273a3c100780

1. The reader tried the real runtime and found one fault: a pinned link the owner had asked for would have been taken off for good when a machine could not tell whether the app runs. Without an answer of the owner a pin now goes only when the app was surely stopped. A case shows both.
2. Only a version that runs after the owner's approval on the phone counts. Not approved, still being copied and stopped do not. Confirmed.
3. No answer record is written and nothing is posted by itself. Confirmed.
4. An agent that takes back its own offer does not hide an app the owner approved. Accepted.
5. An app without a tap stands first on the row. Accepted as meant.

Tier 1. Runtime file: src/server/ProjectAppsRuntime.ts, src/core/ProjectAppStore.ts, src/commands/server.ts, src/data/awareness/project-apps.md, docs/specs/project-apps.md, docs/specs/project-apps.eli16.md. Test file: tests/unit/ProjectAppsRuntime.test.ts, tests/unit/project-app-custom-wiring.test.ts, tests/integration/project-app-custom-routes.test.ts, tests/e2e/project-apps-alive.test.ts.

- **Harm removed.** An agent can write an app for one project, for example a page with its charts. The owner approves each version on the phone. That approval let the app run, but it did not put the app on the project. For that the agent had to offer it and the owner had to tap a second time. Where no offer was made, the approved app stood nowhere, and nobody was told.
- **Smallest change.** While the owner has given no answer about an app on a project, an app with a running version that the owner approved on the phone reads as attached to the project it was written for. The owner's newest answer always decides instead, so an app that was removed stays away.
- **Left out on purpose.** The approval of a version stays as it is, with Face ID on the phone. Offers for every other app, the owner's own taps and the way an app is removed stay as they are. The page for a project's measures has a reserved name in the list of Instar's own pages, but it is not available yet and shows nowhere.
- **Over-block and under-block.** The computer that holds the key of an app shows it. Another computer of the same agent that is still waiting for the key shows the app only once it has it. An app whose approval you take back leaves the project at once.
- **Failure.** If the list of approved apps cannot be read, the project is shown without them. Nothing wrong is shown, and a pinned link stays as it is.
- **Does the server wait?** No. The state is read from memory each time the project is shown.
- **Layer and authority.** Only the owner's approval on the phone brings an app onto a project this way. The agent gains no way to attach anything, and an answer of the owner always wins. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads the records it already has. A machine that has no key for an app does not show it as running and leaves a pinned link alone until it can tell. A machine that has not received the owner's removal yet shows the app until it arrives, and posts nothing meanwhile.
- **External surfaces.** No page is changed. A project shows one more app in the place where its apps already stand.
- **Rollback.** Reverting takes the approved apps off their projects again. No record has to be changed.
- LIVE: on with the installation

### Seen before

- **Searched:** every reader of the attached state, the pinned links, the offers and the source of the approved apps.
- **Who calls it:** the row of a project, the offer route, the answer route, the route for the pinned link and the worker that keeps the pinned link.
- **Reused:** the record of offers and answers, the running state of an app and the existing row. No new store, route or timer.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Intelligence infers, keywords only guard.** Kept. Nothing is guessed. An app of this kind is written for one named project, and the owner approves it with that project on the card. The approval therefore already names the place. An owner who wants it to run without standing there removes it with one tap, and that answer always wins.
- **An agent always serves a team.** Kept. The list of projects with its apps is shown to the owner only; members and guests do not get it. An app on a project therefore has no other reader. If projects are shared with a team later, the apps follow the rules of that sharing.
- **Coherence between machines.** Right as a limit, and written here: a machine that has not received the owner's removal yet shows the app until the removal arrives. It posts nothing and pins nothing meanwhile, and the removal then holds there too.

### Framework generality

The same for every framework: the server decides, no session is involved.

## Member: The health view says when git goes through too many files

- **Harm:** Every check of git in the home of an agent goes through all files that are neither in git nor in .gitignore. When run-time folders grow, each call takes seconds of processor time, for every open session. Nothing named the number or the folders.
- **Smallest change:** one more check in the review that runs every six hours. It lets git count and names the number and the three fullest folders when there are more than 50,000.
- **Left out on purpose:** .gitignore itself, git sync, the other checks of the review and who gets messages.

### Summary of the change

UnlistedFilesProbe reads the output of "git ls-files --others --exclude-standard" as a stream and counts it by the first two folder names. createPlatformProbes adds it when it is given the home, and the server gives it. The check has step 3: only steps 1 and 2 send a message.

### Decision-point inventory

One: too many? The number git counts, against a fixed limit. Two: is an unfinished count a finding? Yes, because a count that takes 20 seconds is the harm itself.

### 1. Over-block

Nothing is blocked. A home with many wanted new files can show the line for a while.

### 2. Under-block

A home with somewhat fewer than 50,000 files can already be slow on a weak computer. The number stands in the review then, but as passed.

### 3. Level-of-abstraction fit

Simplest sound route: the existing system review, beside the other checks of the machine.

### Framework generality

the same on all frameworks. Git counts, no model takes part.

### 4. Signal and authority

None. The check only reports. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

A failed check of step 3 sets the review to "degraded", as the two checks for macOS do. If the owner switched on the sending of fault reports, the number goes along, but no folder name.

### 6. External surfaces

The signed-in health answer shows the number. The detailed answer of the review also names the folders.

### 7. Multi-machine posture

Each machine counts its own home and shows its own number.

### 8. Rollback cost

Revert the commit and install. Nothing is stored apart from the review’s own history.

### Conclusion

The cause is now named where the health of the agent is read. Whether a folder may be ignored stays a decision of the person or the agent. In one home the load of git fell by more than nine tenths once the fullest run-time folders were ignored. The limit of 50,000 is a proposal: no value in between was measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The count ends with the review. Nothing keeps running.

### Evidence pointers

tests/unit/PlatformProbe.test.ts. In one home the load of git fell by more than nine tenths once the fullest run-time folders were ignored. The limit of 50,000 is a proposal: no value in between was measured.

### Seen before

- **Searched:** the health checks, the system review and its checks, and every place that asks git for files outside .gitignore.
- **Found:** a class for health checks that the server never creates, and the system review, which runs and is shown in the health answer. Only this one can carry a line that somebody sees.
- **Differs:** no check counted these files. The new one uses the review's existing timer, history and display.

### Constitution check

One completed run, 113 standards, four possible points, all answered here. The code did not change for them.

- **Is a number of files proof that git is slow?** No, and the line does not say so: it says that git goes through very many files, and names how many. A quick computer can cope with more, a weak one is slow with fewer; both limits stand in this record.
- **Are the limit and the 20 seconds shown to be right?** They are not. Both are proposals, and the record says that no value in between was measured. The result decides nothing: it sends no message and holds nothing up. At or below the limit the number stands in the review as well, so a person or the agent can judge for itself.
- **Can the count fill the memory?** It keeps one short name and one number for each folder, two names deep, not for each file. It ends after 20 seconds at the latest.
- **Who sees the folder names?** They stand only in the detailed answer of the review, which needs the agent's own key. No phone route and no team route leads there. A fault report carries the number and no folder name; a test case asks for that.

### Second-pass review

**Reviewer:** Ladder Operations, independent of the author.

**Verdict:** PASS on the code, 27 December 2026.

The reviewer asked for two changes, and both were made. Folder names now stand only in the description, which never goes into a fault report. A count that git cannot finish in 20 seconds is now a finding instead of a pass. A third small point was corrected as well: without a counted folder the sentence about the fullest folders is left out.

The reviewer also read that the server is the only caller, that the reading call refuses anything that writes, and that a home without git honestly says that nothing was counted.

Tier 1. Runtime file: src/monitoring/probes/UnlistedFilesProbe.ts, src/monitoring/probes/PlatformProbe.ts, src/commands/server.ts. Test file: tests/unit/PlatformProbe.test.ts.

- **Harm removed.** Every check of git in the home of an agent goes through all files that are neither in git nor in .gitignore. When run-time folders grow, each call takes seconds of processor time, for every open session. Nothing named the number or the folders.
- **Smallest change.** One more check in the review that runs every six hours. It lets git count and names the number and the three fullest folders when there are more than 50,000.
- **Left out on purpose.** .gitignore itself, git sync, the other checks of the review and who gets messages.
- **Over-block and under-block.** One more line in the review.
- **Failure.** Where the home is no git folder or git is missing, the line says that nothing was counted, and the check passes.
- **Does the server wait?** No. The count runs beside the server and ends after 20 seconds at the latest.
- **Layer and authority.** None. The check only reports. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine counts its own home and shows its own number.
- **External surfaces.** The signed-in health answer shows the number. The detailed answer of the review also names the folders.
- **Rollback.** Revert the commit and install. Nothing is stored apart from the review’s own history.
- LIVE: on with the installation

### Seen before

- **Searched:** the health checks, the system review and its checks, and every place that asks git for files outside .gitignore.
- **Found:** a class for health checks that the server never creates, and the system review, which runs and is shown in the health answer. Only this one can carry a line that somebody sees.
- **Differs:** no check counted these files. The new one uses the review's existing timer, history and display.

### Constitution check

One completed run, 113 standards, four possible points, all answered here. The code did not change for them.

- **Is a number of files proof that git is slow?** No, and the line does not say so: it says that git goes through very many files, and names how many. A quick computer can cope with more, a weak one is slow with fewer; both limits stand in this record.
- **Are the limit and the 20 seconds shown to be right?** They are not. Both are proposals, and the record says that no value in between was measured. The result decides nothing: it sends no message and holds nothing up. At or below the limit the number stands in the review as well, so a person or the agent can judge for itself.
- **Can the count fill the memory?** It keeps one short name and one number for each folder, two names deep, not for each file. It ends after 20 seconds at the latest.
- **Who sees the folder names?** They stand only in the detailed answer of the review, which needs the agent's own key. No phone route and no team route leads there. A fault report carries the number and no folder name; a test case asks for that.

### Framework generality

the same on all frameworks. Git counts, no model takes part.

## Member: Run-time folders no longer slow down git

- **Harm:** An agent keeps messages, backups and other run-time files in its home. Git sync never carries them, but they were not on the ignore list. So git went through each of these files at every check, and the more there were, the longer it took.
- **Smallest change:** four folders go into the ignore list of the project, for new agents and with the update. One of them is also added to the rule of git sync.
- **Left out on purpose:** what git sync carries of messages, backups and episodes, the ignore list inside the state folder, files that git already keeps, and every folder without proof.

### Summary of the change

RUNTIME_FOLDERS_GITIGNORE in MachineIdentity holds the four names. ensureGitignore writes them for new agents, migrateRuntimeFoldersGitignore for existing ones where a .gitignore exists. FileClassifier now also keeps .instar/local/ out of git sync.

### Decision-point inventory

One: may a folder be ignored? Only when the rule of git sync excludes it; a test asks that rule for each of the four. Two: which list? The one of the project, the update never writes to the one inside the state folder. The set-up of a new standalone agent writes its shared entries there too, as it always did; in that place these lines match nothing.

### 1. Over-block

A person who adds files from these folders to git by hand now has to force it. Files that git already keeps stay kept.

### 2. Under-block

Other large folders are still gone through. The health view can name them.

### 3. Level-of-abstraction fit

Simplest sound route: the shared list of ignore entries and the rule of git sync.

### Framework generality

the same on all frameworks. Git reads the list.

### 4. Signal and authority

None. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

Two other ways than git sync take everything in the project: the git-sync skill and the saving of open changes before a branch is changed. They now leave out new files of these four folders. Files that git already tracks stay tracked and lose nothing. Git sync used to skip these files one by one after git had listed them. Now git does not list them at all. The result is the same.

### 6. External surfaces

.gitignore in the home of the agent.

### 7. Multi-machine posture

Each machine gets the entries with its own update. The four folders belong to one machine and are not carried to another by git.

### 8. Rollback cost

Revert the commit and install. Lines already written to .gitignore stay and do no harm; they can be removed by hand.

### Conclusion

The four folders are ignored where git sync would not have carried them anyway, and a test ties the two lists together. In one home the load of git fell by more than nine tenths with these and some further folders on the ignore list. How much the four bring in another home depends on how many files lie there.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each line is added once. Nothing keeps running.

### Evidence pointers

tests/unit/PostUpdateMigrator-gitignore.test.ts. In one home the load of git fell by more than nine tenths with these and some further folders on the ignore list. How much the four bring in another home depends on how many files lie there.

### Seen before

- **Searched:** the ignore entries for new agents, the update path for existing ones, the rule by which git sync keeps files local, and every place that writes to these folders.
- **Found:** a shared list of entries for new agents, a helper of the update that adds an entry once, and three of the four folders already in the rule of git sync.
- **Differs:** nothing is written anew. The four names stand in one list that both paths use.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. The code did not change for them.

- **Why may the fourth folder stay on one machine?** Its writers are the two spend ledgers, the locks of the project rounds, of the server and of the worktrees, and a rate counter. Each describes one computer. A lock carried to another computer would be a fault. No reader on another machine was found.
- **What about an agent without a .gitignore?** Set-up writes that file for every new agent. Where it is missing, the person removed it or the home is not kept in git; the update does not create one, as with the other entries.
- **Does the test prove that sync behaves as before?** Not for the fourth folder, and the record does not claim it: that folder is newly kept local, which is a change. For the other three the same case also passes on the state before.

### Second-pass review

**Reviewer:** Ladder Operations, independent of the author.

**Verdict:** PASS on the code, 27 December 2026.

The reviewer went through every writer of the fourth folder and found only locks and counters of one computer. Nobody needs them on another machine.

The reviewer asked for two sentences in this record, and both are in: other ways of saving everything in the project now leave out new files of these folders, while files already tracked stay tracked; and the set-up of a new standalone agent also writes its shared entries into the state folder's list, where these lines match nothing.

Tier 1. Runtime file: src/core/MachineIdentity.ts, src/core/FileClassifier.ts, src/core/PostUpdateMigrator.ts. Test file: tests/unit/PostUpdateMigrator-gitignore.test.ts.

- **Harm removed.** An agent keeps messages, backups and other run-time files in its home. Git sync never carries them, but they were not on the ignore list. So git went through each of these files at every check, and the more there were, the longer it took.
- **Smallest change.** Four folders go into the ignore list of the project, for new agents and with the update. One of them is also added to the rule of git sync.
- **Left out on purpose.** What git sync carries of messages, backups and episodes, the ignore list inside the state folder, files that git already keeps, and every folder without proof.
- **Over-block and under-block.** Four more lines in .gitignore.
- **Failure.** If the file cannot be written, the update notes it as an error, as with the other entries, and goes on.
- **Does the server wait?** No. The lines are written during the update.
- **Layer and authority.** None. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine gets the entries with its own update. The four folders belong to one machine and are not carried to another by git.
- **External surfaces.** .gitignore in the home of the agent.
- **Rollback.** Revert the commit and install. Lines already written to .gitignore stay and do no harm; they can be removed by hand.
- LIVE: on with the installation

### Seen before

- **Searched:** the ignore entries for new agents, the update path for existing ones, the rule by which git sync keeps files local, and every place that writes to these folders.
- **Found:** a shared list of entries for new agents, a helper of the update that adds an entry once, and three of the four folders already in the rule of git sync.
- **Differs:** nothing is written anew. The four names stand in one list that both paths use.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. The code did not change for them.

- **Why may the fourth folder stay on one machine?** Its writers are the two spend ledgers, the locks of the project rounds, of the server and of the worktrees, and a rate counter. Each describes one computer. A lock carried to another computer would be a fault. No reader on another machine was found.
- **What about an agent without a .gitignore?** Set-up writes that file for every new agent. Where it is missing, the person removed it or the home is not kept in git; the update does not create one, as with the other entries.
- **Does the test prove that sync behaves as before?** Not for the fourth folder, and the record does not claim it: that folder is newly kept local, which is a change. For the other three the same case also passes on the state before.

### Framework generality

the same on all frameworks. Git reads the list.
