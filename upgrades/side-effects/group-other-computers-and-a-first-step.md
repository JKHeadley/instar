# Side-Effects Review — Group: change another computer in Machine Care, keep chats of a slow one, ask for a first step

**Version / slug:** `group-other-computers-and-a-first-step`

**Change class:** capability — ladder: not applicable: one more question in the review text and controls that a person presses, and nothing decides by itself

1. **Harm, one per member:** (1) A design can commit to extra work before anyone asks what an existing approach could already deliver. (2) When one of several computers was slow, its chats could disappear from the list and come back a moment later. A person looks for a chat that is there and does not find it. (3) Someone checking several computers had to open a separate dashboard to skip a scheduled restart or adjust the hours.
2. **Smallest change:** (1) One sentence stands in the review that exists, and the temporary paragraph of the trial goes. LIVE: with the installation, also in copies that are already installed. (2) Two kinds of a broken answer now count as no answer, so the last page of that computer stays in use. A refusal still takes the page away. LIVE: on with the installation. (3) When another computer supports these controls, its row lets the owner skip once, undo a skip or change the window. LIVE: on with the installation.
3. **Left out:** (1) No further approval, reviewer or score. The limited trial does not show that the question changes results. (2) How long a page is kept, how long a read waits and who may see a chat stay as they are. (3) Restart now, signing up and turning maintenance off stay on the dashboard of the computer itself.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The design review asks what useful result can come first | group-other-computers-and-a-first-step.md | upgrades/side-effects/other-computers-and-a-first-step.eli16.md |
| The conversation list keeps the last page of a computer whose answer is broken | group-other-computers-and-a-first-step.md | upgrades/side-effects/other-computers-and-a-first-step.eli16.md |
| Machine Care changes another computer, not only its own | group-other-computers-and-a-first-step.md | upgrades/side-effects/other-computers-and-a-first-step.eli16.md |

Two members change src/server/routes.ts, in two different places: the route of the Machine Care page and the reading of a chat over all computers. The joined run tests all three together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets the owner change the hours of another computer in one place, one keeps the chats of a slow computer in the list, and one asks in a design review what can come first, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the review text a revert and a look at installed copies. For the conversation list a revert does. For Machine Care a revert does.

## Side-effects questions

1. **Over-block:** A reviewer can still choose a larger design when the smaller one is not enough. Nothing is refused that was not refused before. An older computer or one that only reads shows no controls. If the answer cannot be verified, the page says that the change is unconfirmed.
2. **Under-block:** The question gives no permission to go on with an action that is held. A chat that was removed on the slow computer can stay in the list until that computer answers well again; it is named as failed the whole time. No computer was really restarted for the pictures; the look at a real second computer comes after the installation.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The question about the first step gives no permission. The conversation list shows the same chats to the same people. A change in Machine Care needs the signed-in owner and a signed call to a paired computer. See docs/signal-vs-authority.md.
5. **Interactions:** Two members change src/server/routes.ts, in two different places: the route of the Machine Care page and the reading of a chat over all computers. The updater carries the sentence on the paths that exist and keeps local notes. The count of silences now also counts broken answers, so a computer that keeps giving them is waited for less. The server clears the stored views after an attempt, so an old reading cannot undo what is shown.
6. **External surfaces:** One question inside the design review; The same fields and reasons in the list; the rows of a computer stay after a broken answer; The rows of other computers on the Machine Care page have controls.
7. **Multi-machine posture:** Every installation updates its own review text and asks no other machine. Only the computer that is asked for the list decides differently; the others need no new version. The chosen computer writes its own settings; only a computer new enough to understand the call offers the controls.
8. **Rollback cost:** revert the commit, or one member's files. For the review text the sentence and the update go back together; installed copies are checked separately. The chats of a slow computer can vanish from the list for a moment again. The rows of other computers point to their own dashboard again; a window already changed stays.

## Framework generality

The question about the first step is plain text for every engine. The conversation list is the same for every engine. Machine Care is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The first step, joined with main, on 27 December 2026: without the repair but with the new tests 23 of 27 cases of the two test files pass and exactly the four planned ones fail. With it all 1252 cases of the 66 named files pass, none skipped.
- The chats of a slow computer, joined with main, on 27 December 2026: without the repair but with the new tests 41 of 43 cases of the two test files pass and exactly the two planned ones fail. With it all 2899 cases of the 190 named files pass, none skipped.
- Machine Care for another computer, joined with main, on 27 December 2026: without the repair but with the new tests 215 of 220 cases of the thirteen test files pass and exactly the five planned ones fail. With it all 3069 cases of the 188 named files pass, taken over four runs; two cases failed in the first of them and were repaired. 2 more are switched off in main itself.

## 6b. Operator-surface quality

No page for the question about the first step. The conversation list looks the same. On Machine Care the row of another computer has "Skip once" and "Change window".

## 6c. Delight the user

With several computers less has to be opened and nothing seems to be gone.

The pictures come from a real browser with invented content.

Machine Care with two computers. Phone:

- Before: upgrades/side-effects/shots/machine-care-remote/before-390.png
- After: upgrades/side-effects/shots/machine-care-remote/after-390.png

The same. Computer:

- Before: upgrades/side-effects/shots/machine-care-remote/before-1280.png
- After: upgrades/side-effects/shots/machine-care-remote/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The question about the first step starts nothing. The conversation list starts nothing new. A change in Machine Care is sent once and never repeated by itself.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The review compared approaches already; it did not ask which useful result can come first. The topic list kept its page after a broken answer; the conversation list and the chat page threw it away. The controls existed for the computer itself; no signed call carried them to another one.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the review text; one run for the conversation list; one run for Machine Care), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, two points, both answered in the record of the change, One completed run on 27 December 2026, two points, both answered in the record of the change, One completed run on 27 December 2026, four points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/machine-care-remote/before-390.png, upgrades/side-effects/shots/machine-care-remote/after-390.png, upgrades/side-effects/shots/machine-care-remote/before-1280.png, upgrades/side-effects/shots/machine-care-remote/after-1280.png. Before, the row of the other computer, "Fern", says "To change Fern, open its own dashboard." After, it has "Skip once" and "Change window". The row of this computer is the same in both. The lower edge of the second card lies below the picture.

## Member: Choose the smallest useful first step before settling a design

- **Harm:** A design can commit to extra work before anyone asks what an existing approach could already deliver.
- **Smallest change:** Keep one sentence in the existing review and retire the temporary pilot paragraph.
- **Left out on purpose:** No additional approval, reviewer or score. The limited trial does not establish that the question changes outcomes.

### Summary of the change

A temporary prompt becomes a single sentence in the review of the simplest approach.

### Decision-point inventory

Preserve the local notes and make a repeat installation safe.

### 1. Over-block

The reviewer can still choose a larger design when the smaller approach falls short.

### 2. Under-block

The question grants no authority to proceed with a held action.

### 3. Level-of-abstraction fit

Simplest sound route: The existing review already asks whether a simpler design works. It does not explicitly ask what can proceed when a step has to wait. One sentence puts that question beside the design choice and replaces a longer trial paragraph. A separate reviewer or approval step adds no useful check.

### Framework generality

The same review question goes to the installed copies used by supported assistants.

### 4. Signal and authority

Existing approvals and constraints stay in force. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The update uses the existing installation paths.

### 6. External surfaces

The question appears inside the existing review.

### 7. Multi-machine posture

Each installation updates its own instructions. The review requires no network request.

### 8. Rollback cost

Revert the bundled instruction and update logic together. Check installed copies separately.

### Conclusion

The trial supports a small wording change. Its practical effect remains unmeasured. Compare how often work stops without a concrete reason on January 1 and January 8. Include the number of opportunities in each period. This observation cannot establish causation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The pilot ends with this update.

### Evidence pointers

tests/unit/spec-review-experience-migration.test.ts and tests/unit/PostUpdateMigrator-changeClassProducers.test.ts. Compare how often work stops without a concrete reason on January 1 and January 8. Include the number of opportunities in each period. This observation cannot establish causation.

### Seen before

- **Searched:** the existing review, its temporary prompt and updates to installed copies.
- **Who calls it:** the design reviewer and the normal agent updater.
- **Reused:** the existing review section and installed copy checks.
- **Not used:** an additional review stage would repeat a decision.

### Constitution check

One completed run on 27 December 2026 checked 113 standards and raised two points.

- **Simplest robust route.** The existing review already compares approaches. Keeping it unchanged would leave the question about work that can proceed only in a temporary pilot elsewhere. Replacing that paragraph with one sentence at the decision point preserves the question without adding a new review.
- **Follow-through.** The January 1 and January 8 comparisons are assigned in a separate tracked order recorded in the pilot decision. Only the wording and installation checks can be determined at release time. The comparisons are observations of later work and cannot by themselves establish why a rate changed.

### Second-pass review

**Reviewer:** Ladder Operations, independent of Constitutional Alignment and Codex Builder Two.
**Verdict:** PASS on the code after reviewing the older copies on 27 December 2026.

The upgrade inserts the question under one heading, keeps a local note, and leaves ambiguous headings alone. Repeating the update does not add the question again. If the machine stops between updating the first copy and the next, this change adds no new way to recognize the old copy on retry. The joined test list includes the other readers of the updater.

Tier 1. Runtime file: skills/spec-converge/SKILL.md and src/core/PostUpdateMigrator.ts. Test file: tests/unit/spec-review-experience-migration.test.ts and tests/unit/PostUpdateMigrator-changeClassProducers.test.ts.

- **Harm removed.** A design can commit to extra work before anyone asks what an existing approach could already deliver.
- **Smallest change.** Keep one sentence in the existing review and retire the temporary pilot paragraph.
- **Left out on purpose.** No additional approval, reviewer or score. The limited trial does not establish that the question changes outcomes.
- **Over-block and under-block.** The question cannot stop work.
- **Failure.** An ambiguous heading or edited pilot is left alone.
- **Does the server wait?** A blocked step does not prevent the reviewer from identifying other permitted work.
- **Layer and authority.** Existing approvals and constraints stay in force. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each installation updates its own instructions. The review requires no network request.
- **External surfaces.** The question appears inside the existing review.
- **Rollback.** Revert the bundled instruction and update logic together. Check installed copies separately.
- LIVE: on with the installation

### Seen before

- **Searched:** the existing review, its temporary prompt and updates to installed copies.
- **Who calls it:** the design reviewer and the normal agent updater.
- **Reused:** the existing review section and installed copy checks.
- **Not used:** an additional review stage would repeat a decision.

### Constitution check

One completed run on 27 December 2026 checked 113 standards and raised two points.

- **Simplest robust route.** The existing review already compares approaches. Keeping it unchanged would leave the question about work that can proceed only in a temporary pilot elsewhere. Replacing that paragraph with one sentence at the decision point preserves the question without adding a new review.
- **Follow-through.** The January 1 and January 8 comparisons are assigned in a separate tracked order recorded in the pilot decision. Only the wording and installation checks can be determined at release time. The comparisons are observations of later work and cannot by themselves establish why a rate changed.

### Framework generality

The same review question goes to the installed copies used by supported assistants.

## Member: The chats of a slow computer stay in the list

- **Harm:** An agent can run on several machines. When one of them is slow, its chats could disappear from the list and come back a moment later. A person looks for a chat that is there and does not find it.
- **Smallest change:** two kinds of a broken answer count as no answer, so the last page of that machine stays in use. A refusal still takes the page away.
- **Left out on purpose:** what a refusal does, how long a page is kept, how long a read waits, how often a machine is asked, and who may see a chat.

### Summary of the change

mobileConversationRoutes.ts: a signed read that fails with "malformed answer" or "local-read-failed" is silence. routes.ts: the chat page has a read of its own with words of its own; "refused", which this machine sets itself when an answer names no reason, and "read-failed" are silence there.

### Decision-point inventory

One, by a fixed list of words: did the machine say no, or did it give no usable answer? No model is asked.

### 1. Over-block

None is added. The change drops less than before.

### 2. Under-block

A chat that was removed on the slow machine can stay in the list until that machine answers well again. The machine is named as failed the whole time. If a machine ever refused without naming a reason, the last page would stay too; today every refusal in the code names one.

### 3. Level-of-abstraction fit

Simplest sound route: the place that reads the other machine, because only there the reason of a failure is known.

### Framework generality

No framework difference. The server reads lists and messages for the apps; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. Every remembered row is checked against the rights of the reader at every read, and a page is never used for another reader. A refusal of rights keeps its own word and drops the page. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The count of silences now also counts these answers, so a machine that keeps giving them is waited for less, like a silent one. Changes to the same memory that land before or after this one were joined and compared.

### 6. External surfaces

GET /mobile/conversations and GET /telegram/topics/N/messages, both with scope=pool: the same fields and the same reasons. After a broken answer the rows of that machine stay, and with waiting=1 the time of its last page is given instead of none.

### 7. Multi-machine posture

Only the machine that is asked for the list decides differently. The other machines need no new version, because both words exist already.

### 8. Rollback cost

Revert the commit. There is no file, no setting and no stored state to clean up.

### Conclusion

A broken answer is no longer taken for a no. The chats of a slow machine stay where they are, and a real no still counts at once. No new work. One comparison of a word after a failed read.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The first good answer of the machine replaces the remembered page. Nothing has to be done by a person.

### Evidence pointers

tests/integration/conversation-list-pins.test.ts, tests/integration/pool-reads-signed.test.ts. No new work. One comparison of a word after a failed read.

### Seen before

- **Searched:** every place that decides whether a remembered page may stand in for a machine, and every word a failed read between two machines can carry.
- **Found:** three places decide this. The topic list keeps the page after a broken answer. The conversation list and the chat page threw it away, because they knew only silence and server errors.
- **Not a repeat:** remembering the last page came with an earlier change. This closes the two cases in which it was dropped without the machine having said no.
- **Honest limit:** an answer in a broken form was seen on a real machine, in the topic list. That a machine cannot read its own list in time follows from the code and was not seen. Which of the two emptied the list was not recorded. To be looked at after the installation: the conversation list read many times while one machine is slow.

### Constitution check

One completed run on the final record on 27 December 2026 at 19:23 Pacific, 113 standards, two possible points:

- **A no without a reason (A Refusal Stays a Refusal):** checked in the code. A refusal of rights comes before the read itself and always with a word of its own or an HTTP status, and both still drop the page. The part that answers a chat page has a fixed form in which every "no" must name a reason. So "refused" is set only by the asking machine, when an answer is empty or unreadable. Besides, every remembered row is checked against the rights of the reader at every read. The record names the remaining limit.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation, with an owner: the conversation list read many times while one machine is slow, and no chat missing.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code on 27 December 2026.

**Verdict:** PASS

1. "local-read-failed" and "read-failed" each stand at one single place, the machine's own read. Neither is ever a refusal; too large and not allowed have words of their own.
2. "malformed answer" and "refused" are set by the asking side only when the answer names no reason. None of the four can hide a no.
3. A named no still drops the page. The machine still counts as awake, not as asleep.
4. The first draft covered the conversation list only. The reader asked about the chat page, which dropped its messages the same way; it is part of this change now.
5. An answer in a broken form was seen. That a machine cannot read its own list in time follows from the code.
6. One of the two test files changed on the main line after the full run, by another change. It ran once more alone, joined with that newer main line: without the repair only its planned case of 21 fails, with the repair all 21 pass.

Tier 1. Runtime file: src/server/mobileConversationRoutes.ts, src/server/routes.ts. Test file: tests/integration/conversation-list-pins.test.ts, tests/integration/pool-reads-signed.test.ts.

- **Harm removed.** An agent can run on several machines. When one of them is slow, its chats could disappear from the list and come back a moment later. A person looks for a chat that is there and does not find it.
- **Smallest change.** Two kinds of a broken answer count as no answer, so the last page of that machine stays in use. A refusal still takes the page away.
- **Left out on purpose.** What a refusal does, how long a page is kept, how long a read waits, how often a machine is asked, and who may see a chat.
- **Over-block and under-block.** Over-block: none is added. Under-block: a machine that gives broken answers for hours goes on being shown with its last page, for at most a day, as it is with a silent machine today.
- **Failure.** An unknown word counts as a refusal, as before: the page is dropped.
- **Does the server wait?** No.
- **Layer and authority.** None is added. Every remembered row is checked against the rights of the reader at every read, and a page is never used for another reader. A refusal of rights keeps its own word and drops the page. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that is asked for the list decides differently. The other machines need no new version, because both words exist already.
- **External surfaces.** GET /mobile/conversations and GET /telegram/topics/N/messages, both with scope=pool: the same fields and the same reasons. After a broken answer the rows of that machine stay, and with waiting=1 the time of its last page is given instead of none.
- **Rollback.** Revert the commit. There is no file, no setting and no stored state to clean up.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that decides whether a remembered page may stand in for a machine, and every word a failed read between two machines can carry.
- **Found:** three places decide this. The topic list keeps the page after a broken answer. The conversation list and the chat page threw it away, because they knew only silence and server errors.
- **Not a repeat:** remembering the last page came with an earlier change. This closes the two cases in which it was dropped without the machine having said no.
- **Honest limit:** an answer in a broken form was seen on a real machine, in the topic list. That a machine cannot read its own list in time follows from the code and was not seen. Which of the two emptied the list was not recorded. To be looked at after the installation: the conversation list read many times while one machine is slow.

### Constitution check

One completed run on the final record on 27 December 2026 at 19:23 Pacific, 113 standards, two possible points:

- **A no without a reason (A Refusal Stays a Refusal):** checked in the code. A refusal of rights comes before the read itself and always with a word of its own or an HTTP status, and both still drop the page. The part that answers a chat page has a fixed form in which every "no" must name a reason. So "refused" is set only by the asking machine, when an answer is empty or unreadable. Besides, every remembered row is checked against the rights of the reader at every read. The record names the remaining limit.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation, with an owner: the conversation list read many times while one machine is slow, and no chat missing.

### Framework generality

No framework difference. The server reads lists and messages for the apps; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

## Member: Change the maintenance window of another computer from Machine Care

- **Harm:** Someone checking several computers had to open a separate dashboard to skip a scheduled restart or adjust the hours.
- **Smallest change:** When another computer supports these controls, its row lets you skip once, undo a skip or change the window.
- **Left out on purpose:** Restart now stays on the dashboard of the machine itself. Signing up and turning maintenance off also stay there.

### Summary of the change

When another computer supports these controls, its row lets you skip once, undo a skip or change the window. An older computer or a read-only installation may have no controls. When the answer cannot be verified the page says the change is unconfirmed.

### Decision-point inventory

- When another computer supports these controls, its row lets you skip once, undo a skip or change the window.
- An older computer or a read-only installation may have no controls. When the answer cannot be verified the page says the change is unconfirmed.

### 1. Over-block

An older computer or a read-only installation may have no controls. When the answer cannot be verified the page says the change is unconfirmed.

### 2. Under-block

The cases check the dashboard connection, signed delivery, refusal of unsupported actions and the stored setting on the selected computer. No live restarts were used for the pictures.

### 3. Level-of-abstraction fit

Simplest sound route: When another computer supports these controls, its row lets you skip once, undo a skip or change the window.

### Framework generality

The chosen machine writes its own settings. The server sends once and clears saved views after an attempt so that an old read cannot undo the visible result. The behavior follows the data available to each installation.

### 4. Signal and authority

The signed-in owner can address a listed machine. Both ends enforce the minimum build for a command that changes settings. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No decision is delegated to a model.

### 5. Interactions

Machine Care shows the available controls under each name. Restart now stays on the dashboard of the machine itself. Signing up and turning maintenance off also stay there.

### 6. External surfaces

Machine Care shows the available controls under each name. Restart now stays on the dashboard of the machine itself.

### 6b. Operator-surface quality

The second computer offers Skip once and Change window. Restart now stays on the dashboard of the machine itself. Operations checked all four pictures with sample data.

### 6c. Delight the user

If a second computer will be busy overnight, choose Skip once under its name. The other computers keep their schedules.

At 390 pixels wide

- Before: upgrades/side-effects/shots/machine-care-remote/before-390.png

![Before at 390 pixels](upgrades/side-effects/shots/machine-care-remote/before-390.png)

- After: upgrades/side-effects/shots/machine-care-remote/after-390.png

![After at 390 pixels](upgrades/side-effects/shots/machine-care-remote/after-390.png)

At 1280 pixels wide

- Before: upgrades/side-effects/shots/machine-care-remote/before-1280.png

![Before at 1280 pixels](upgrades/side-effects/shots/machine-care-remote/before-1280.png)

- After: upgrades/side-effects/shots/machine-care-remote/after-1280.png

![After at 1280 pixels](upgrades/side-effects/shots/machine-care-remote/after-1280.png)

### 7. Multi-machine posture

The chosen machine writes its own settings. The server sends once and clears saved views after an attempt so that an old read cannot undo the visible result.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Change another computer’s maintenance window from Machine Care. Five cases cover signed maintenance requests, unsupported actions and the setting saved on the selected computer.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The signed-in owner can address a listed machine. Both ends enforce the minimum build for a command that changes settings.

### Evidence pointers

tests/e2e/machine-care-app-alive.test.ts, tests/integration/machine-maintenance-route.test.ts, tests/unit/console-machine-care.test.ts. Five cases cover signed maintenance requests, unsupported actions and the setting saved on the selected computer.

### Seen before

The earlier behavior at aa4eb857e652 was checked against the callers in the change record. Someone checking several computers had to open a separate dashboard to skip a scheduled restart or adjust the hours.

### Constitution check

One run checked 113 standards and all 5,727 characters. It raised four concerns. The limit of ten requests per minute follows the adjacent job control and can delay rapid corrections across machines. It is a local request limit, not a measured capacity estimate. The mesh class for changes to settings enforces the existing minimum build. That can exclude older builds with backported support. The route checks writability separately. One signed dispatch avoids repeating a change after an uncertain reply. A definite refusal before delivery also requires a fresh action. The current path does not establish that a second dispatch would be safe for every failure.

Code review and invented screenshots do not prove a live change. After installation, the remaining check uses two disposable test machines. Change the maintenance window of one from the other, read it on the chosen computer, restore it and verify again. Leave all real schedules alone. Restart now stays on the dashboard of the machine itself.

### Second-pass review

**Reviewer:** Operations, independent of the author, reviewed the code and tests.

**Verdict:** PASS

Only a writable controller advertises remote controls. A signed command requires the right authority and the rate limit applies. Restart now stays on the dashboard of the machine itself.

The pictures were opened by the reviewer from Operations, who accepted before-390.png, after-390.png, before-1280.png and after-1280.png using invented data. The second computer offers Skip once and Change window. Restart now stays on the dashboard of the machine itself.

Tier 1. Runtime file: dashboard/console/machine-care-model.js, dashboard/console/machine-care.js, src/commands/server.ts, src/core/MeshRpc.ts, src/core/MeshRpcClient.ts, src/core/WriteDomainRegistry.ts, src/core/meshVerbFenceClass.ts, src/monitoring/machineMaintenance/DrainRehearsal.ts, src/server/CapabilityIndex.ts, src/server/routes.ts. Test file: tests/e2e/machine-care-app-alive.test.ts, tests/integration/machine-maintenance-route.test.ts, tests/unit/console-machine-care.test.ts.

- **Harm removed.** Someone checking several computers had to open a separate dashboard to skip a scheduled restart or adjust the hours.
- **Smallest change.** When another computer supports these controls, its row lets you skip once, undo a skip or change the window.
- **Left out on purpose.** Restart now stays on the dashboard of the machine itself. Signing up and turning maintenance off also stay there.
- **Over-block and under-block.** An older computer or a read-only installation may have no controls. When the answer cannot be verified the page says the change is unconfirmed.
- **Failure.** An older computer or a read-only installation may have no controls. When the answer cannot be verified the page says the change is unconfirmed.
- **Does the server wait?** The chosen machine writes its own settings. The server sends once and clears saved views after an attempt so that an old read cannot undo the visible result.
- **Layer and authority.** The signed-in owner can address a listed machine. Both ends enforce the minimum build for a command that changes settings. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The chosen machine writes its own settings. The server sends once and clears saved views after an attempt so that an old read cannot undo the visible result.
- **External surfaces.** Machine Care shows the available controls under each name. Restart now stays on the dashboard of the machine itself.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

The earlier behavior at aa4eb857e652 was checked against the callers in the change record. Someone checking several computers had to open a separate dashboard to skip a scheduled restart or adjust the hours.

### Constitution check

One run checked 113 standards and all 5,727 characters. It raised four concerns. The limit of ten requests per minute follows the adjacent job control and can delay rapid corrections across machines. It is a local request limit, not a measured capacity estimate. The mesh class for changes to settings enforces the existing minimum build. That can exclude older builds with backported support. The route checks writability separately. One signed dispatch avoids repeating a change after an uncertain reply. A definite refusal before delivery also requires a fresh action. The current path does not establish that a second dispatch would be safe for every failure.

Code review and invented screenshots do not prove a live change. After installation, the remaining check uses two disposable test machines. Change the maintenance window of one from the other, read it on the chosen computer, restore it and verify again. Leave all real schedules alone. Restart now stays on the dashboard of the machine itself.

### Framework generality

The chosen machine writes its own settings. The server sends once and clears saved views after an attempt so that an old read cannot undo the visible result. The behavior follows the data available to each installation.
