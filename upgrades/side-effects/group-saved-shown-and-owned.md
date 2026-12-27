# Side-Effects Review — Group: saving works after a deletion, projects and approval cards say what they are about, added wishes have an owner

**Version / slug:** `group-saved-shown-and-owned`

**Change class:** correction — corrects: observed: a staged deletion caused every later save to fail; in December 2026 the running projects on the Work page said only that they move; a private card asked the owner to allow an action and said only “Use threadline: modify”; on 26 December 2026, a list of requests made by hand held half-done ones that hung on a finished one and had no owner; the record sorts such messages the same way — surface: automatic saving of the agent folder and an opened project on the Work page and the sentence of the private approval card and a message that extends a closed request is a request of its own

1. **Harm, one per member:** (1) A deletion that was already staged was passed to Git again. Git could no longer find that path, and the whole save failed without a word. Trying again at every start repeated the failure. (2) The owner cannot see on the Work page what a running project is doing. On 26 December 2026 each running project said only "Moving". (3) A private card asked the owner to allow an action and said only “Use threadline: modify”. It named neither the action nor the agent it was for. When stored requests were rendered again with the present code, 13 of 16 came out like that. (4) When a person adds a wish to a request that is already done or withdrawn, the wish was attached to that closed request, and nobody owned it. Seen on 26 December 2026 in a list made by hand, not yet in the record.
2. **Smallest change:** (1) Changes that are fully staged stay in the commit without being added again. Files that are meant to stay on the machine are looked for in the index before staging and once more before the commit. (2) The agent already writes a short summary when a stretch of work ends. The read of the projects takes the newest finished one of each project conversation, and an opened project shows it as "Last worked on" with the time of that work. (3) The approval card says the action and the agent in one plain sentence: before “Use threadline: modify (details in the record).”, now “Tell Garden Helper that its message has arrived.” What is asked, what a yes covers and the stored record stay as they are. (4) When a message is sorted and it extends a closed request, it becomes a request of its own. The closed one stays named on it.
3. **Left out:** (1) History, copies that are already tracked, the working files and the rules for pushing stay as they were. No earlier commit is rewritten. (2) No store, setting, job, route or model call for the Work page. The closed row stays as it is. (3) Whether a receipt asks at all is not changed. The owner's list and the app get the same sentence without a looked-up name. The lookup of the agent behind a receipt was read by the reviewer and has no case of its own. (4) No new setting, no change to how two open requests are joined, and nothing for older entries. "This is still not right" opens a finished request again, as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A deletion that was already staged no longer stops every later save of the agent folder | group-saved-shown-and-owned.md | upgrades/side-effects/saved-shown-and-owned.eli16.md |
| An opened project on the Work page shows what its conversation last worked on, with the time of that work | group-saved-shown-and-owned.md | upgrades/side-effects/saved-shown-and-owned.eli16.md |
| The private approval card names the action and the agent in one plain sentence | group-saved-shown-and-owned.md | upgrades/side-effects/saved-shown-and-owned.eli16.md |
| A message that adds a wish to a finished request becomes a request of its own | group-saved-shown-and-owned.md | upgrades/side-effects/saved-shown-and-owned.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in use, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A staged version of a local file that is missing on disk may be the only copy: the save then stops, and the log says how to keep it. The line on the Work page stands only for work less than three hours old, and never for a paused or finished project. The approval card blocks nothing. A message that only says the same wish again after it was done now stands as a request of its own; that is wanted.
2. **Under-block:** The save checks only the agent folder on its own machine; other machines and earlier history are not cleaned. The sentence on the Work page is written by a model and can be general or slightly wrong. It is called "last worked on" with a time, never a result. An agent chooses its own display name, so a name alone can mislead; where trust is given or a pairing begins, the approval card shows the fingerprint beside it. A wish that the sorting takes for a mere question is still missed until the daily second look.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The lease renewal can still save its own file while another staged file stops a save of the whole folder. A summary that cannot be read leaves the row of the project as it was; no state, count or order depends on it. The hash of a request for approval, its record and the buttons of the card are unchanged; cards sent before keep their old text. The daily joining of equal requests looks at open ones only and works as before.
6. **External surfaces:** the save log names the step that failed; no new message is sent; one more line in an opened project, and the optional field lastWork in GET /work/projects; only the owner gets it; the text of the private approval card in the chat, and the same sentence without looked-up names in the owner's list and the app; the list of requests and the daily summary show such a wish as an open request.
7. **Multi-machine posture:** as in the members' records: each machine saves its own agent folder. The page reads the summaries this computer holds; where it holds none for a conversation, the row has no line. The machine that sends an approval card looks up the name in its own list of agents. A request is kept where it was kept before.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The saving, the page, the approval card and the reading of requests are the same for claude-code, codex-cli and gemini-cli. A program whose sessions leave no summaries has no line on the page; the row is then as before.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Saving the agent folder: without the change exactly the 29 planned cases of 92 fail. With it, joined with the main branch of 26 December, 18,729 unit, 329 integration and 353 end-to-end cases pass; five are switched off in the main branch itself.
- The Work page: the cases for the new line fail without the change and pass with it, joined with the main branch of 26 December; the counts stand in the record of the change.
- The approval card: without the change exactly the nine planned cases of 95 fail. With it, joined with the main branch of 26 December, 1,215 unit, 267 integration and 63 end-to-end cases pass, none skipped.
- The wish added to a closed request: without the change exactly the two planned cases fail. With it, joined with the main branch of 26 December, 413 unit, 17 integration and 5 end-to-end cases pass.

## 6b. Operator-surface quality

1. Leads with the primary action: yes. The list and the closed rows are as before; the line stands first in the opened row, under the state. 2. Zero raw internals: yes. A time and a sentence, no ids. 3. Destructive actions: there are none here, and none is added. 4. Plain language and phone width: yes. The line wraps at 390 pixels, and nothing runs off the side. On the private approval card the sentence names the action and the agent; the buttons stay as they are.

## 6c. Delight the user

A person sees what a project is busy with by one tap, without opening the conversation.

1. Clear visual hierarchy: the state first, then the last work, then the goal of the project in stronger type.
2. One obvious next action: "Open the project conversation" stands under it, as before.
3. Calm spacing and type: the same quiet type and distances as the lines around it.
4. No internal ids or raw formatting: words and a time.
5. Polish matched across surfaces: phone and computer show the same line.

The pictures show made-up projects.

A project opened. Phone:

Before: upgrades/side-effects/shots/project-row-says-what-it-last-worked-on/before-390.png
After: upgrades/side-effects/shots/project-row-says-what-it-last-worked-on/after-390.png

A project opened. Computer:

Before: upgrades/side-effects/shots/project-row-says-what-it-last-worked-on/before-1280.png
After: upgrades/side-effects/shots/project-row-says-what-it-last-worked-on/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing new is started or sent.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for saving the agent folder, five possible points, all answered in the record, one run for the Work page, eight possible points, one led to a change, the others are answered in the record, one run for the approval card, four possible points, all answered in the record, the code stays, one run for the wish added to a closed request, three possible points, all answered in the record, the code stays.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the page), each one opened:** upgrades/side-effects/shots/project-row-says-what-it-last-worked-on/before-390.png, upgrades/side-effects/shots/project-row-says-what-it-last-worked-on/after-390.png, upgrades/side-effects/shots/project-row-says-what-it-last-worked-on/before-1280.png, upgrades/side-effects/shots/project-row-says-what-it-last-worked-on/after-1280.png. The words are as the record says, and nothing is cut at the side.

## Member: The agent folder can be saved again after a deletion

- **Harm:** An already staged deletion was passed to Git again. Git could no longer find that path and the whole save failed silently. Retrying on every start repeated the failure.
- **Smallest change:** Keep fully staged changes in the commit without adding them again. Check the existing index for files meant to stay on the machine before staging and verify it again before committing.
- **Left out on purpose:** History, existing tracked copies, the working files and the rules for pushing stay as they were. No previous commit is rewritten.

### Summary of the change

Files that belong on one machine stay on disk. Removing a staged change leaves older history intact.

### Decision-point inventory

The live upload database changes continually. Only at its exact location, with regular files in both places, may a different staged snapshot be discarded. The working database and its companion files stay untouched.

### 1. Over-block

A staged local version missing from disk may be the only copy. Stop before any add can replace it.

### 2. Under-block

Recheck the index after staging, including rename destinations. Keep local additions and edits out of the commit. For a named save beside blocked changes, check only the selected files and leave the rest of the index intact.

### 3. Level-of-abstraction fit

Simplest sound route: The save step can still commit the registry when an unrelated staged private file blocks a whole-folder save. If the registry itself has changed since it was staged, the save also stops in that blocked state to preserve the staged version. The same file classifier now recognizes the previously missing local folder. Staged deletions introduce no contents.

### Framework generality

A successful save must include the intended deletions and keep local files on the machine.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Selection uses literal paths and individual untracked files. An empty or failed status cannot select the whole folder.

### 6. External surfaces

The existing save log identifies the failed step. No new message is sent.

### 7. Multi-machine posture

The checks apply to the agent folder on the machine making the commit. They do not clean other machines or earlier history.

### 8. Rollback cost

Reverting restores the previous staging behavior. It cannot change commits already made.

### Conclusion

A staged deletion no longer blocks the save. Unsafe local differences are reported for review. On the first ordinary startup that saves after installation, check that one commit is made and inspect its paths for unintended additions without opening the files.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Check the next automatic save after installation by commit and path list.

### Evidence pointers

tests/unit/GitSync.test.ts, tests/unit/git-sync-index.test.ts, tests/unit/machine-local-policy-fences.test.ts, tests/unit/tone-gate-replay-boundaries.test.ts. On the first ordinary startup that saves after installation, check that one commit is made and inspect its paths for unintended additions without opening the files.

### Seen before

- **Searched:** the path selection, bulk and individual staging, file classification, commit and push paths.
- **Found:** a staged deletion blocked the batch. Git would include earlier staged content even when omitted from the batch.
- **Changed:** select only paths still needing staging, remove local content from the index when safe and stop on uncertainty.

### Constitution check

One completed run on 26 December 2026 checked 113 standards and raised five possible concerns.

- **Verify the State.** A staged snapshot can differ from a working file. The sole exception is the upload store's live database. Its writer uses a separate journal, so a Git snapshot of the database alone is not a consistent backup. Removing that snapshot from staging can lose the staged version. The live database and journal stay on disk. The exception requires the exact path and two regular files.
- **Judgment Within Floors.** A normal commit takes the entire index. Proceeding with a different local version still staged would publish it to history. Removing it could discard the only staged version. The save stops before staging and the warning explains how to preserve the copy. This can hold up unrelated work.
- **Bug-Fix Evidence.** The observed failed save and the controlled repository cases establish the conditions for the correction. A successful startup on the affected installation has yet to be observed.
- **No Manual Work and No Deferrals.** The index checks run automatically on each save. The separate deployment check belongs to the maintainer tracking the affected installation. The first startup that runs the save after installation must show a new commit without local additions. That observation cannot be made on the earlier version.

The lease review identified a case where the selected work can be saved independently. With a blocked index, a request naming eligible regular files can commit only those literal files. The exception stops before staging if the named file has a conflicting staged version. The ordinary whole-folder save still stops. The guarantee that unrelated entries stay staged byte for byte applies only to the save. Before the save, the lease refresh can pull a waiting commit and restore working files without restoring a version held only in staging. Previously tracked files can still conflict during a pull from a machine running an older version.

### Second-pass review

**Reviewer:** Ladder Operations
**Verdict:** PASS on the code at dfedea0f against the test-only revision 2010c9be. The reviewer checked the literal path arguments for Git reads and the unchanged handling of writes. The two policy tests compare both complete lists and check for staging conflicts. Identity and Machine Stewardship previously reviewed the lease change and the exception for the live upload database. The save preserves unrelated staged versions in the lease test, which skips the earlier pull. Test results and the first save after installation require separate verification.

Tier 1. Runtime file: src/core/GitSync.ts, src/core/FileClassifier.ts. Test file: tests/unit/GitSync.test.ts, tests/unit/git-sync-index.test.ts, tests/unit/machine-local-policy-fences.test.ts, tests/unit/tone-gate-replay-boundaries.test.ts.

- **Harm removed.** An already staged deletion was passed to Git again. Git could no longer find that path and the whole save failed silently. Retrying on every start repeated the failure.
- **Smallest change.** Keep fully staged changes in the commit without adding them again. Check the existing index for files meant to stay on the machine before staging and verify it again before committing.
- **Left out on purpose.** History, existing tracked copies, the working files and the rules for pushing stay as they were. No previous commit is rewritten.
- **Over-block and under-block.** The filter applies only to the agent folder. An ordinary save still includes changes already staged outside that folder. When a local difference blocks a whole save, a caller naming eligible files can commit only those files. A directory cannot stand in for a file.
- **Failure.** A failed check stops the save before commit or push. On an older installation, another changing private file in the index can stop every whole-folder save until someone reviews the staged version. Only one line in the server log reports each stop, with a count and a remedy. No notification is sent.
- **Does the server wait?** There is no new retry loop. The next normal save checks the current state again.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The checks apply to the agent folder on the machine making the commit. They do not clean other machines or earlier history.
- **External surfaces.** The existing save log identifies the failed step. No new message is sent.
- **Rollback.** Reverting restores the previous staging behavior. It cannot change commits already made.
- LIVE: on with the installation

### Seen before

- **Searched:** the path selection, bulk and individual staging, file classification, commit and push paths.
- **Found:** a staged deletion blocked the batch. Git would include earlier staged content even when omitted from the batch.
- **Changed:** select only paths still needing staging, remove local content from the index when safe and stop on uncertainty.

### Constitution check

One completed run on 26 December 2026 checked 113 standards and raised five possible concerns.

- **Verify the State.** A staged snapshot can differ from a working file. The sole exception is the upload store's live database. Its writer uses a separate journal, so a Git snapshot of the database alone is not a consistent backup. Removing that snapshot from staging can lose the staged version. The live database and journal stay on disk. The exception requires the exact path and two regular files.
- **Judgment Within Floors.** A normal commit takes the entire index. Proceeding with a different local version still staged would publish it to history. Removing it could discard the only staged version. The save stops before staging and the warning explains how to preserve the copy. This can hold up unrelated work.
- **Bug-Fix Evidence.** The observed failed save and the controlled repository cases establish the conditions for the correction. A successful startup on the affected installation has yet to be observed.
- **No Manual Work and No Deferrals.** The index checks run automatically on each save. The separate deployment check belongs to the maintainer tracking the affected installation. The first startup that runs the save after installation must show a new commit without local additions. That observation cannot be made on the earlier version.

The lease review identified a case where the selected work can be saved independently. With a blocked index, a request naming eligible regular files can commit only those literal files. The exception stops before staging if the named file has a conflicting staged version. The ordinary whole-folder save still stops. The guarantee that unrelated entries stay staged byte for byte applies only to the save. Before the save, the lease refresh can pull a waiting commit and restore working files without restoring a version held only in staging. Previously tracked files can still conflict during a pull from a machine running an older version.

### Framework generality

A successful save must include the intended deletions and keep local files on the machine.

## Member: An opened project says what it last worked on

- **Harm:** The owner cannot see on the Work page what a running project is doing. On 26 December 2026 eighteen projects had worked in the last three hours, and each row said only "Moving".
- **Smallest change:** The agent already writes a short summary when a stretch of work ends. The read of the projects takes the newest finished summary of each project's conversation, and an opened project shows it as "Last worked on" with the time of that work.
- **Left out on purpose:** No store, setting, job, route or model call. The closed row stays as it is. The watcher for overlapping work is not touched.

### Summary of the change

LayerStore.keys gives the names of the records of one conversation without opening them, and newestClosedChunk opens the newest until one is finished. mountProjectsRoutes puts lastWork on the rows, with the time of the last entry of the work; routes.ts passes nothing for a conversation of another person or a shared place. The page model turns it into one line.

### Decision-point inventory

Which summary: the newest finished one. Which time: the last entry of the work, never the time of writing; without it there is no line. When it is left out: work more than three hours old, a paused or finished project, a conversation that is not the owner's alone.

### 1. Over-block

A line stands there only for a project with a Telegram conversation whose summaries lie on this computer, for work less than three hours old, and never for a paused or finished project. A stretch that is still running has no summary yet, so the line names the stretch before it. Longer text ends at a whole word after 200 characters.

### 2. Under-block

The sentence is written by a model and can be general or slightly wrong. It is therefore called "last worked on" with a time and never a result; the state of the project does not rest on it.

### 3. Level-of-abstraction fit

Simplest sound route: The row is filled where the other fields of a row are filled, from the store that holds the sentence.

### Framework generality

The summaries are written the same way for every agent framework whose sessions the agent can read. A framework without summaries has no line; the row is then as before.

### 4. Signal and authority

The page only shows it. No project is started, stopped, moved or judged by it, and no session is told anything. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment and no model call. The summary exists already.

### 5. Interactions

A summary that cannot be read leaves the row as it was. No state, count or order of a project depends on it. The finding of a check stays its own line, "Latest report". The writing of summaries, the packet for a new session and the list route of the summaries are unchanged.

### 6. External surfaces

The Work page shows one more line in an opened project. The read GET /work/projects returns the optional field lastWork with text and time. Only the owner gets it; a team member gets an empty list, as before.

### 6b. Operator-surface quality

1. Leads with the primary action: yes. The list and the closed rows are as before; the line stands first in the opened row, under the state.
2. Zero raw internals: yes. A time and a sentence, no ids.
3. Destructive actions: there are none here, and none is added.
4. Plain language and phone width: yes. The line wraps at 390 pixels, and nothing runs off the side.

### 6c. Delight the user

A person sees what a project is busy with by one tap, without opening the conversation.

1. Clear visual hierarchy: the state first, then the last work, then the goal of the project in stronger type.
2. One obvious next action: "Open the project conversation" stands below, as before.
3. Calm spacing and type: the same quiet type and distances as the lines around it.
4. No internal ids or raw formatting: words and a time.
5. Polish matched across surfaces: phone and computer show the same line; the apps show this page.

The pictures show made-up projects.

A project opened. Phone

- Before: upgrades/side-effects/shots/project-row-says-what-it-last-worked-on/before-390.png

![Before: A project opened. Phone](shots/project-row-says-what-it-last-worked-on/before-390.png)

- After: upgrades/side-effects/shots/project-row-says-what-it-last-worked-on/after-390.png

![After: A project opened. Phone](shots/project-row-says-what-it-last-worked-on/after-390.png)

A project opened. Computer

- Before: upgrades/side-effects/shots/project-row-says-what-it-last-worked-on/before-1280.png

![Before: A project opened. Computer](shots/project-row-says-what-it-last-worked-on/before-1280.png)

- After: upgrades/side-effects/shots/project-row-says-what-it-last-worked-on/after-1280.png

![After: A project opened. Computer](shots/project-row-says-what-it-last-worked-on/after-1280.png)

### 7. Multi-machine posture

The read uses the summaries this computer holds. Where it holds none for a conversation, the row has no line; nothing is said that this computer does not know.

### 8. Rollback cost

Revert the commit. No migration or state repair; nothing is stored. LIVE: on with the installation.

### Conclusion

A running project says what it is busy with. How it reads on the running page is looked at after the installation. Tests with invented projects: the row takes the summary of its own conversation and the time of the work, also when the summary was written fourteen hours later; three hours is the limit; an empty or unreadable one, a paused project and a conversation of another person or a shared place show nothing; a stretch still being written is passed over, and at most five files are opened; the page shows the line in the opened row only, with the day when it was yesterday.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry.

### Evidence pointers

tests/unit/context-layer-chunks.test.ts, tests/unit/work-projects-read.test.ts, tests/unit/console-project-rows.test.ts, tests/e2e/project-roster-inventory-alive.test.ts. Tests with invented projects: the row takes the summary of its own conversation and the time of the work, also when the summary was written fourteen hours later; three hours is the limit; an empty or unreadable one, a paused project and a conversation of another person or a shared place show nothing; a stretch still being written is passed over, and at most five files are opened; the page shows the line in the opened row only, with the day when it was yesterday.

### Seen before

- **Searched:** every reader of the conversation summaries, the index of parallel work, and every line of a project row.
- **Found:** the summaries hold the sentence and had a list route only, which opens every record of a conversation; the index of parallel work reads what the owner said, not what was done; the latest report on a row is the finding of a check, not the work.
- **Changed:** one small reader for the newest finished summary, and one more line on the row. No second record of activity was built.

### Constitution check

One completed run, eight possible points. One led to a change; the others are answered here.

- **Verify the state, not its symbol:** right, and repaired. For older records the time of writing still stood in for the time of the work. Now a summary without the time of the work gives no line.
- **Judgment within floors (three hours):** the condition of the project that writes the summaries. "What is it doing" is a question about now; for older work the state of the row already says since when the project is quiet.
- **Judgment within floors (five files):** a stretch is unfinished only while its summary is being written. In every conversation measured, the newest finished one stood among the first five.
- **Judgment within floors (200 characters):** the line is a pointer to the conversation, whose link stands in the same row. It ends at a whole word with a mark that more was said.
- **Always a multi-machine entity:** the read uses the summaries this computer holds and claims nothing where it holds none. Copying them between computers is a matter of their store, not of this page.
- **Framework-agnostic, and channel parity:** projects on this page are Telegram conversations today, and the summaries do not depend on the framework of the session. The field is optional, so another source can fill it later.
- **Live proof before done:** the changed code was run on the real summaries of 26 December (all read in 44 milliseconds); the public pictures show made-up projects. The look at the running page follows the installation and is booked.

### Second-pass review

**Reviewer:** Ladder Operations for the code; a separate Claude agent that did not write the change for the pictures

Read by a session that did not write it (Ladder Operations), on the code of head b24e09dd, the same changed lines as f66b3079 on the later base: PASS. A conversation of another person or a shared place gives no sentence, and the end-to-end case proves it for each kind; a team member's list stays empty. The cost is one folder listing and at most five small files for each project inside the answer that is kept for ten seconds. A failed read leaves the row without the line, and the time is that of the work. The session that owns the summaries (Context Budget) read the two places in its store: PASS, after the time of writing was replaced by the time of the work.

The pictures were looked at by a separate Claude agent that did not write the change, on 26 December 2026: PASS.

- before-390.png and after-390.png: a grey paragraph of four lines, "Last worked on", stands between the state and the goal.
- before-1280.png and after-1280.png: the same text on two lines. The link to the conversation stays the one clear action.

One remark, it does not hold the change: the goal has no label of its own, and below the new line it can be read as a result. It is kept for the next change of this page.

Tier 1. Runtime file: dashboard/console/projects-model.js, dashboard/console/projects.js, src/monitoring/contextLayers/LayerStore.ts, src/monitoring/contextLayers/chunkLookup.ts, src/server/routes.ts, src/server/workProjectsRoutes.ts. Test file: tests/unit/context-layer-chunks.test.ts, tests/unit/work-projects-read.test.ts, tests/unit/console-project-rows.test.ts, tests/e2e/project-roster-inventory-alive.test.ts. docs/specs/work-door-project-rows.md and its overview describe the new field.

- **Harm removed.** The owner cannot see on the Work page what a running project is doing. On 26 December 2026 eighteen projects had worked in the last three hours, and each row said only "Moving".
- **Smallest change.** The agent already writes a short summary when a stretch of work ends. The read of the projects takes the newest finished summary of each project's conversation, and an opened project shows it as "Last worked on" with the time of that work.
- **Left out on purpose.** No store, setting, job, route or model call. The closed row stays as it is. The watcher for overlapping work is not touched.
- **Over-block and under-block.** A line stands there only for a project with a Telegram conversation whose summaries lie on this computer, for work less than three hours old, and never for a paused or finished project. A stretch that is still running has no summary yet, so the line names the stretch before it. Longer text ends at a whole word after 200 characters.
- **Failure.** A summary that cannot be read leaves the row as it was. No state, count or order of a project depends on it.
- **Does the server wait?** Hardly. For each open project it lists one folder and opens one small file, at most five, inside the answer that is kept for ten seconds and read only while the page is open.
- **Layer and authority.** The page only shows it. No project is started, stopped, moved or judged by it, and no session is told anything. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The read uses the summaries this computer holds. Where it holds none for a conversation, the row has no line; nothing is said that this computer does not know.
- **External surfaces.** The Work page shows one more line in an opened project. The read GET /work/projects returns the optional field lastWork with text and time. Only the owner gets it; a team member gets an empty list, as before.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every reader of the conversation summaries, the index of parallel work, and every line of a project row.
- **Found:** the summaries hold the sentence and had a list route only, which opens every record of a conversation; the index of parallel work reads what the owner said, not what was done; the latest report on a row is the finding of a check, not the work.
- **Changed:** one small reader for the newest finished summary, and one more line on the row. No second record of activity was built.

### Constitution check

One completed run, eight possible points. One led to a change; the others are answered here.

- **Verify the state, not its symbol:** right, and repaired. For older records the time of writing still stood in for the time of the work. Now a summary without the time of the work gives no line.
- **Judgment within floors (three hours):** the condition of the project that writes the summaries. "What is it doing" is a question about now; for older work the state of the row already says since when the project is quiet.
- **Judgment within floors (five files):** a stretch is unfinished only while its summary is being written. In every conversation measured, the newest finished one stood among the first five.
- **Judgment within floors (200 characters):** the line is a pointer to the conversation, whose link stands in the same row. It ends at a whole word with a mark that more was said.
- **Always a multi-machine entity:** the read uses the summaries this computer holds and claims nothing where it holds none. Copying them between computers is a matter of their store, not of this page.
- **Framework-agnostic, and channel parity:** projects on this page are Telegram conversations today, and the summaries do not depend on the framework of the session. The field is optional, so another source can fill it later.
- **Live proof before done:** the changed code was run on the real summaries of 26 December (all read in 44 milliseconds); the public pictures show made-up projects. The look at the running page follows the installation and is booked.

### Framework generality

The summaries are written the same way for every agent framework whose sessions the agent can read. A framework without summaries has no line; the row is then as before.

## Member: The private approval card says what is allowed and for which agent

- **Harm:** A private card asked the owner to allow an action and said only “Use threadline: modify”. It named neither the action nor the agent it was for. When stored requests were rendered again with the present code, 13 of 16 came out like that.
- **Smallest change:** The card says the action and the agent in one plain sentence: before “Use threadline: modify (details in the record).”, now “Tell Garden Helper that its message has arrived.” What is asked, what a yes covers and the stored record stay as they are.
- **Left out on purpose:** Whether a receipt asks at all is not changed. The owner's list and the app get the same plain sentence, but without looking up names; only the chat card looks them up. Three limits stay. The unit case of the receipt replaces the lookup in the server, so it proves the wording only; the lookup itself was read by the reviewer for this boundary and has no case of its own. “Show how to refuse the pairing” is what the tool does: it refuses nothing, a person does. An action without a sentence of its own still gets the general one, now with the name of the action.

### Summary of the change

The owner reads what is allowed and for whom before saying yes.

### Decision-point inventory

The short fingerprint is a help for the eye and does not prove that an agent is unique; the full one stays bound to the action. It has sixteen characters where trust is given and where a pairing is offered or begun, and eight elsewhere. A name is shown only if the profile carries exactly this fingerprint. A change of trust by name alone names the entry, without a fingerprint, because the tool acts on the entry.

### 1. Over-block

None. The change blocks nothing.

### 2. Under-block

An agent chooses its own display name, so a name alone can mislead. Therefore the fingerprint stands beside it where trust is given or pairing begins.

### 3. Level-of-abstraction fit

Simplest sound route: The sentence is built where the approval card already takes its text. The agent behind a receipt comes from the server's own record of received messages, never from a name in the call.

### Framework generality

The card is the same for every framework an agent runs on. Actions of other services keep the general sentence, now with the name of the action.

### 4. Signal and authority

No authority changes. The approval is still bound to the exact call; the sentence only describes it. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The hash of the request, the record and the buttons are unchanged. Cards sent before the change keep their old text.

### 6. External surfaces

The text of the private approval card in the chat, and the same sentence without looked-up names in the owner's list and the app.

### 7. Multi-machine posture

The machine that sends the card looks up the name in its own list of agents. Nothing is asked of another machine.

### 8. Rollback cost

Reverting brings the general sentence back. No stored record changes.

### Conclusion

The owner sees what a yes means; what it does is the same. After an installation, read the next real approval card for an agent-to-agent action: it must name the action and, where it is known, the agent.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The card ends as before: with the answer of the owner or when it runs out.

### Evidence pointers

tests/unit/trust-journey-change-a.test.ts, tests/integration/trust-governed-effects-routes.test.ts. After an installation, read the next real approval card for an agent-to-agent action: it must name the action and, where it is known, the agent.

### Seen before

- **Searched:** every action of the agent-to-agent tools that can ask for approval, what each one really acts on, and every place that builds the sentence.
- **Found:** one function builds it. Only sending a message had a plain sentence; all other actions fell through to the general one.
- **Changed:** that function and the read-only lookup of the agent behind a receipt.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Does the general sentence still show the name of an action?** Yes, for an action that has no sentence of its own. Before, it said even less. The list and the app show the same plain sentence without a looked-up name.
- **Was the real card seen?** Not yet. One case runs over the real routes, from the request to the approval of exactly that call. The next real approval card is read after the installation, as this record says under what is measured.
- **Is the lookup of the agent behind a receipt proven?** The case replaces it, so it proves the words only. The lookup is older code of the server and was read by the reviewer for this boundary. If it finds no single known sender, the card says “another agent” and names nobody.
- **Why no pictures?** The card is plain text in a chat, without a layout of its own. The exact sentences stand in the cases and in this record.

### Second-pass review

**Reviewer:** Identity and Security Levels for the boundary, One Decision Card for the words; Ladder Operations reads the package. None of them wrote the code.

**Verdict:** PASS on the boundary and yes on the words, on 26 December 2026, by reading. The proof is in the runs named in this record.

1. A name is shown only from the profile that carries exactly this fingerprint. An entry that merely has the fingerprint as its name does not lend its own name.
2. The agent behind a receipt comes from the server's own record, never from a name in the call. A mixed, unknown or unreadable sender is “another agent”.
3. The short fingerprint is a help for the eye. The full one stays bound to the action.
4. The unit case of the receipt proves the wording only. The lookup in the server was read, and it has no case of its own.
5. What is asked, what a yes covers and the stored record are unchanged.

Tier 1. Runtime file: src/core/trustJourney/TrustJourneyRuntime.ts, src/commands/server.ts. Test file: tests/unit/trust-journey-change-a.test.ts, tests/integration/trust-governed-effects-routes.test.ts.

- **Harm removed.** A private card asked the owner to allow an action and said only “Use threadline: modify”. It named neither the action nor the agent it was for. When stored requests were rendered again with the present code, 13 of 16 came out like that.
- **Smallest change.** The card says the action and the agent in one plain sentence: before “Use threadline: modify (details in the record).”, now “Tell Garden Helper that its message has arrived.” What is asked, what a yes covers and the stored record stay as they are.
- **Left out on purpose.** Whether a receipt asks at all is not changed. The owner's list and the app get the same plain sentence, but without looking up names; only the chat card looks them up. Three limits stay. The unit case of the receipt replaces the lookup in the server, so it proves the wording only; the lookup itself was read by the reviewer for this boundary and has no case of its own. “Show how to refuse the pairing” is what the tool does: it refuses nothing, a person does. An action without a sentence of its own still gets the general one, now with the name of the action.
- **Over-block and under-block.** Nothing is blocked. The same actions ask as before.
- **Failure.** If a name cannot be read, the card shows the short fingerprint. If the sender of a receipt is mixed, unknown or cannot be read, the card says “another agent”.
- **Does the server wait?** No. The names come from lists the server already holds.
- **Layer and authority.** No authority changes. The approval is still bound to the exact call; the sentence only describes it. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that sends the card looks up the name in its own list of agents. Nothing is asked of another machine.
- **External surfaces.** The text of the private approval card in the chat, and the same sentence without looked-up names in the owner's list and the app.
- **Rollback.** Reverting brings the general sentence back. No stored record changes.
- LIVE: on with the installation

### Seen before

- **Searched:** every action of the agent-to-agent tools that can ask for approval, what each one really acts on, and every place that builds the sentence.
- **Found:** one function builds it. Only sending a message had a plain sentence; all other actions fell through to the general one.
- **Changed:** that function and the read-only lookup of the agent behind a receipt.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Does the general sentence still show the name of an action?** Yes, for an action that has no sentence of its own. Before, it said even less. The list and the app show the same plain sentence without a looked-up name.
- **Was the real card seen?** Not yet. One case runs over the real routes, from the request to the approval of exactly that call. The next real approval card is read after the installation, as this record says under what is measured.
- **Is the lookup of the agent behind a receipt proven?** The case replaces it, so it proves the words only. The lookup is older code of the server and was read by the reviewer for this boundary. If it finds no single known sender, the card says “another agent” and names nobody.
- **Why no pictures?** The card is plain text in a chat, without a layout of its own. The exact sentences stand in the cases and in this record.

### Framework generality

The card is the same for every framework an agent runs on. Actions of other services keep the general sentence, now with the name of the action.

## Member: A wish added to a finished request becomes its own

- **Harm:** When a person adds a wish to a request that is already done or withdrawn, the wish is attached to that closed request, and nobody owns it. A withdrawn request is never looked at again, and one confirmed as done stays done. Seen on 26 December 2026 in a list made by hand, not yet in the record.
- **Smallest change:** When a message is sorted and it extends a closed request, it becomes a request of its own. The closed one stays named on it, so the connection is not lost.
- **Left out on purpose:** No new setting, no change to how two open requests are joined, and nothing for older entries. "This is still not right" keeps its way: it opens a finished request again at once.

### Summary of the change

IntentIntake.classify turns an ask of the kind more-of into the kind new-request when the request it names is done or withdrawn. The name of that request stays on it. A message judged again keeps the open request it was put with the first time.

### Decision-point inventory

One: is the request this message extends closed? No: put it there as before. Yes: make it a request of its own.

### 1. Over-block

A message that only says the same wish again, after it was done, now stands as a request of its own. That is wanted: if the person asks again, somebody should look. Each separate wish in a message is sorted for itself. Judging the same wish a second time gives the same request, never a second one. If the closed request is opened again before that second judgment, the message goes back to it and its own request disappears.

### 2. Under-block

A message that extends a standing rule stays with the rule. Older entries are not sorted again. The sorting itself is a judgment of a model: a wish it takes for a mere question is still missed until the daily second look.

### 3. Level-of-abstraction fit

Simplest sound route: the one place where a message gets its request.

### Framework generality

The request record is the same for every agent framework; the change does not look at which one runs.

### 4. Signal and authority

The state of the earlier request is read from the record, not guessed; the judge still decides what the message is about. The change only decides under which request it stands. Nothing is started, sent or refused. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment and no further model call. The state of the earlier request is read, not guessed.

### 5. Interactions

If the message cannot be judged, it stays pending and is tried again, as before. Every reader takes the own id of a request before the name of another, so both can stand on one entry. The daily joining of equal requests looks at open ones only and works as before.

### 6. External surfaces

The list of requests and the daily summary: such a wish appears there as an open request instead of being hidden under a finished one.

### 6b. Operator-surface quality

No page or form is touched.

### 7. Multi-machine posture

The record is shared between the computers as before, and an entry of this kind has the fields it always had. An older computer reads it as a new request, which is what it is.

### 8. Rollback cost

Revert the commit. No migration or state repair. LIVE: on with the installation.

### Conclusion

A wish cannot disappear under a finished request. The tests hold both sides: a message that extends a done or a withdrawn request is one open request of its own that names the closed one, also when it is judged twice; a question, an answer, a confirmation or plain talk about a closed request makes none; a message put with an open request stays there after that one is closed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; one message makes at most the requests it made before, plus its own.

### Evidence pointers

tests/unit/intent-alignment-intake.test.ts. The tests hold both sides: a message that extends a done or a withdrawn request is one open request of its own that names the closed one, also when it is judged twice; a question, an answer, a confirmation or plain talk about a closed request makes none; a message put with an open request stays there after that one is closed.

### Seen before

- **Searched:** every place that puts a message with a request, joins two requests or closes one, and the changes of that folder so far.
- **Found:** joining already takes open requests only and leaves two apart in doubt. A complaint already opens a finished request again. Only the sorting of a new message offered closed requests and then left the wish there.
- **Changed:** that one place. No second way to make a request was built.

### Constitution check

One completed run, three possible points, each answered here; the code stays.

- **Close the loop (a request of its own disappears when the closed one is opened again before a second judgment):** the message moves with its words to the request that is open again, so the wish stands on an open request at every moment. A second judgment happens at most once, in the daily pass. A promise the agent made in those hours against the short-lived request is not carried over; that is accepted, the wish itself stays.
- **Judgment within floors (one request per message):** not the case. A message is split into its separate wishes first, up to ten, and each is sorted for itself. "One request, never two" is about judging the same wish twice.
- **Bug-fix evidence (only unit tests, seen in a list made by hand):** right, and said so. The test runs the real store, key store and sorting, only the model is faked. After the installation the running record is counted: messages put with a request after it was closed must be 0.

### Second-pass review

**Reviewer:** Ladder Operations

Read by a session that did not write it (Ladder Operations), on the code of head efc412d6: PASS. Every reader of the record takes the own id first, so both ids on one entry are safe; a message judged again keeps the open request it was put with; what extends a standing rule stays with the rule.

Tier 1. Runtime file: src/intentAlignment/IntentIntake.ts, src/intentAlignment/types.ts (one comment). Test file: tests/unit/intent-alignment-intake.test.ts.

- **Harm removed.** When a person adds a wish to a request that is already done or withdrawn, the wish is attached to that closed request, and nobody owns it. A withdrawn request is never looked at again, and one confirmed as done stays done. Seen on 26 December 2026 in a list made by hand, not yet in the record.
- **Smallest change.** When a message is sorted and it extends a closed request, it becomes a request of its own. The closed one stays named on it, so the connection is not lost.
- **Left out on purpose.** No new setting, no change to how two open requests are joined, and nothing for older entries. "This is still not right" keeps its way: it opens a finished request again at once.
- **Over-block.** A message that only says the same wish again, after it was done, now stands as a request of its own. That is wanted: if the person asks again, somebody should look. Each separate wish in a message is sorted for itself. Judging the same wish a second time gives the same request, never a second one. If the closed request is opened again before that second judgment, the message goes back to it and its own request disappears.
- **Under-block.** A message that extends a standing rule stays with the rule. Older entries are not sorted again. The sorting itself is a judgment of a model: a wish it takes for a mere question is still missed until the daily second look.
- **Failure.** If the message cannot be judged, it stays pending and is tried again, as before.
- **Does the server wait?** No. One look at values already in memory.
- **Layer and authority.** The state of the earlier request is read from the record, not guessed; the judge still decides what the message is about. The change only decides under which request it stands. Nothing is started, sent or refused. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The record is shared between the computers as before, and an entry of this kind has the fields it always had. An older computer reads it as a new request, which is what it is.
- **External surfaces.** The list of requests and the daily summary: such a wish appears there as an open request instead of being hidden under a finished one.
- **Rollback.** Revert the commit. Requests made this way stay as ordinary requests.

### Seen before

- **Searched:** every place that puts a message with a request, joins two requests or closes one, and the changes of that folder so far.
- **Found:** joining already takes open requests only and leaves two apart in doubt. A complaint already opens a finished request again. Only the sorting of a new message offered closed requests and then left the wish there.
- **Changed:** that one place. No second way to make a request was built.

### Constitution check

One completed run, three possible points, each answered here; the code stays.

- **Close the loop (a request of its own disappears when the closed one is opened again before a second judgment):** the message moves with its words to the request that is open again, so the wish stands on an open request at every moment. A second judgment happens at most once, in the daily pass. A promise the agent made in those hours against the short-lived request is not carried over; that is accepted, the wish itself stays.
- **Judgment within floors (one request per message):** not the case. A message is split into its separate wishes first, up to ten, and each is sorted for itself. "One request, never two" is about judging the same wish twice.
- **Bug-fix evidence (only unit tests, seen in a list made by hand):** right, and said so. The test runs the real store, key store and sorting, only the model is faked. After the installation the running record is counted: messages put with a request after it was closed must be 0.

### Framework generality

The request record is the same for every agent framework; the change does not look at which one runs.
