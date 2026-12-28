# Side-Effects Review — Group: repairs in hand leave the list, long talks keep their purpose, and new records are checked first

**Version / slug:** `group-own-repairs-real-purpose-and-key-check`

**Change class:** correction — corrects: observed: the general notice for an automatic sign-in repair stayed on the list after the matching account row had been removed; on 26 December 2026 the text an agent gets after its conversation is shortened named the first message of the conversation as its purpose, also when that message was only a short go-ahead, and a message of the last days could be missing; with many old session files the check for keys came to a new file only after the whole backlog, because each pass went through the same list from its start and still opened every other file when its share was used up — surface: the list of things that need the owner, and its diagnostic replay and the text an agent gets after a long conversation is shortened and the check of session records and logs for keys, shown on GET /credential-scrub

1. **Harm, one per member:** (1) The general notice for an automatic sign-in repair stayed on the list of things that need the owner after the matching account row had been removed, although nobody had to do anything. (2) After a long conversation was shortened, the agent was told that its purpose is whatever was written first. That can be "please go on". A message from the last days could be missing from the same text. (3) The agent goes through its session records and logs and looks for keys that were written there by accident. Each pass may read a fixed amount and always went through the files in the same order. With many old files, a file that was being written now waited behind all of them, and when the amount was used up the pass still opened every remaining file.
2. **Smallest change:** (1) The list keeps the machine identifiers when notices are grouped. It hides the notice only when the current account and repair answers show automatic handling for every machine involved. LIVE: on with the installation. (2) The text shows the purpose the operator approved. Without one it shows a sentence from the messages of the operator, checked word for word and marked as chosen by an agent and not approved. Without that it says that no purpose is shown. A message of the last seven days always has its place. LIVE: on with the installation. (3) Each pass checks the newest files first with one half of its amount and the longest unchanged with the other half, and stops when the amount is used. LIVE: on where the cleaning of old files is switched on.
3. **Left out:** (1) The sign-in process, permissions and messages outside this list stay unchanged. With the filter off the list behaves as before. (2) Choosing such a sentence by program, a page to choose or approve one, any change to the approved record and to what is stored. (3) The amount per pass, the time between two passes, the pause when the machine is busy, what counts as a key, how a key is made unreadable, and the switch.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Automatic sign-in repairs stay off the list | group-own-repairs-real-purpose-and-key-check.md | upgrades/side-effects/own-repairs-real-purpose-and-key-check.eli16.md |
| A long conversation keeps its real purpose | group-own-repairs-real-purpose-and-key-check.md | upgrades/side-effects/own-repairs-real-purpose-and-key-check.eli16.md |
| The check of records for keys reaches new files first | group-own-repairs-real-purpose-and-key-check.md | upgrades/side-effects/own-repairs-real-purpose-and-key-check.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps a sign-in that repairs itself off the list of things that need you, one gives an agent the real purpose of a long conversation, and one looks for keys in the newest records first, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the sign-in notices the existing filter of the list can be switched off, or a revert does. For the purpose at the top a revert does. For the check of records the existing switch or a revert does.

## Side-effects questions

1. **Over-block:** A sign-in notice with an incomplete answer or an unknown machine stays visible. A true sentence is not shown as the purpose when its message may hold pasted text. A record of middle age waits until the files newer or older than it are done.
2. **Under-block:** A real sign-in may appear twice on the list if the descriptions differ. A sentence that names the purpose badly can still be chosen; the label says who chose it. A line that is too long to check stays unchecked, as before, and is named in the status.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The checks of permission and ownership for the list apply as before. The purpose at the top gives no permission. What the check makes unreadable is decided by the same rules as before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The list and its diagnostic replay use the same decision; the check of sign-in notices reads answers that are already there. The route that describes the text after a shortening reads the same sources as the text itself. The check of records keeps its stored state for each file; only the order and the end of a pass differ.
6. **External surfaces:** The list of things that need the owner leaves out a sign-in notice that every machine involved handles itself; The text for the agent after a shortening, and the route GET /topic/:id/standing-packet, which tells whether a purpose is shown; The order of the files, and the numbers on GET /credential-scrub while a folder waits: they stay at their last value instead of falling to zero.
7. **Multi-machine posture:** Every machine named by a grouped sign-in notice must have a matching account row in the same answer; only identifiers count, not names. Each machine builds the text after a shortening from the messages it holds; the file with chosen sentences is local, and without it the text says that no purpose is shown. Each machine checks its own records.
8. **Rollback cost:** revert the commit, or one member's files. The sign-in notice stands on the list again; no state has to be repaired. The first message stands as the purpose again; no state has to be repaired. The stored states of the check keep their form.

## Framework generality

The list of things that need the owner is the same for every framework. The text after a shortening is the same for claude-code and codex-cli. The session records of each framework are in the same list of the check.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The notice about sign-in repairs, joined with main, on 27 December 2026: without the repair but with the new tests 80 of 85 cases of the three test files pass and exactly five fail. With it all 19421 cases of the 166 named files pass; 3 more are switched off in main itself.
- The purpose at the top, joined with main, on 27 December 2026: without the repair but with the new tests 91 of 113 cases of the six test files pass and exactly 22 fail. With it all 5864 cases of the 355 named files pass; 10 more are switched off in main itself. It was tried on copies of real conversations and has not yet run on a live server.
- The check of records, joined with main, on 27 December 2026: without the repair but with the new tests 45 of 50 cases of the test file pass and exactly five fail. With it all 235 cases of the 18 named files pass, none skipped. How fast a real backlog goes down is read from the status after the installation.

## 6b. Operator-surface quality

The list of things that need the owner is shorter by a notice that needs nobody. The text after a shortening stands on no page. The check of records shows nothing on a page.

## 6c. Delight the user

Your list holds only what really needs you.

The pictures come from a real browser with invented content.

A sign-in that repairs itself. Phone:

Before: upgrades/side-effects/shots/needs-automatic-repair/before-390.png
After: upgrades/side-effects/shots/needs-automatic-repair/after-390.png

A sign-in that repairs itself. Computer:

Before: upgrades/side-effects/shots/needs-automatic-repair/before-1280.png
After: upgrades/side-effects/shots/needs-automatic-repair/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No timer or retry is added for the sign-in notices; they are checked when the list is read. The text after a shortening is built once for each shortening. The passes of the check run as often as before; no timer is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The earlier filter removed the account rows before the notice that belongs to them could be recognized. The first message was taken for the purpose; now nothing is guessed. The state of each file already says how far it was checked, so a pass can stop without opening the rest.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the sign-in notices; one run for the purpose at the top; one run for the check of records), every run completed; every point is answered in the member's record: One completed run on 27 December 2026 without a finding, One completed run, four possible points, all answered in the record of the change, One completed run on 27 December 2026, four possible points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/needs-automatic-repair/before-390.png, upgrades/side-effects/shots/needs-automatic-repair/after-390.png, upgrades/side-effects/shots/needs-automatic-repair/before-1280.png, upgrades/side-effects/shots/needs-automatic-repair/after-1280.png. The list before: "Repair the sign-in on Sample" and "Choose a date for the project review", with the number 2. After: only "Choose a date for the project review", with the number 1. Nothing is cut off or overlaps at either width.

## Member: Automatic sign-in repairs stay off the list of things that need you

- **Harm:** The general notice for an automatic sign-in repair stayed on the list after the matching account row had been removed.
- **Smallest change:** The list keeps the machine identifiers when notices are grouped. It hides the notice only when the current account and repair answers show automatic handling for every machine involved.
- **Left out on purpose:** The sign-in process, permissions and messages outside this list stay unchanged. Turning the filter off keeps the original list behavior.

### Summary of the change

The list keeps the machine identifiers when notices are grouped. It hides the notice only when the current account and repair answers show automatic handling for every machine involved. An incomplete answer, an unknown machine or an unrelated request stays visible. A real sign-in may appear twice if the descriptions differ. This keeps a possible request available.

### Decision-point inventory

- The list keeps the machine identifiers when notices are grouped. It hides the notice only when the current account and repair answers show automatic handling for every machine involved.
- An incomplete answer, an unknown machine or an unrelated request stays visible. A real sign-in may appear twice if the descriptions differ. This keeps a possible request available.

### 1. Over-block

An incomplete answer, an unknown machine or an unrelated request stays visible. A real sign-in may appear twice if the descriptions differ. This keeps a possible request available.

### 2. Under-block

A read-only comparison removed only the automatic notice. The notice remained in five variations with missing information or an approval requirement. The replay gives a reason for each hidden notice.

### 3. Level-of-abstraction fit

Simplest sound route: The list keeps the machine identifiers when notices are grouped. It hides the notice only when the current account and repair answers show automatic handling for every machine involved.

### Framework generality

Every machine mentioned by a grouped notice must have a matching account row in this answer. Names can coincide, so only identifiers count. The check adds no network wait. The behavior follows the data available to each installation.

### 4. Signal and authority

The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No decision is delegated to a model.

### 5. Interactions

The owner list and the diagnostic replay share the same decision across all three response formats. The sign-in process, permissions and messages outside this list stay unchanged. Turning the filter off keeps the original list behavior.

### 6. External surfaces

The owner list and the diagnostic replay share the same decision across all three response formats.

### 6b. Operator-surface quality

The layout, labels and buttons stay the same. The page removes a redundant notice only when all affected machines can handle it themselves.

### 6c. Delight the user

The owner can look at the list once and see what still needs a decision. Any uncertainty leaves the sign-in visible.

The console renders an invented sign-in and a separate decision. The first view uses the original list. The second applies the automatic repair check. The date decision stays in both.

At 390 pixels wide

- Before: upgrades/side-effects/shots/needs-automatic-repair/before-390.png

![Before at 390 pixels](upgrades/side-effects/shots/needs-automatic-repair/before-390.png)

- After: upgrades/side-effects/shots/needs-automatic-repair/after-390.png

![After at 390 pixels](upgrades/side-effects/shots/needs-automatic-repair/after-390.png)

At 1280 pixels wide

- Before: upgrades/side-effects/shots/needs-automatic-repair/before-1280.png

![Before at 1280 pixels](upgrades/side-effects/shots/needs-automatic-repair/before-1280.png)

- After: upgrades/side-effects/shots/needs-automatic-repair/after-1280.png

![After at 1280 pixels](upgrades/side-effects/shots/needs-automatic-repair/after-1280.png)

### 7. Multi-machine posture

Every machine mentioned by a grouped notice must have a matching account row in this answer. Names can coincide, so only identifiers count. The check adds no network wait.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Automatic sign-in repairs stay off the list of things that need you. A read-only comparison of both versions on the same answers removed one automatic notice and no other item.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing permissions and ownership checks still apply.

### Evidence pointers

tests/e2e/needs-read-alive.test.ts, tests/integration/needs-owner-admission-replay-fidelity.test.ts, tests/unit/console-home-model.test.ts. A read-only comparison of both versions on the same answers removed one automatic notice and no other item.

### Seen before

The earlier filter removed automatic account rows before the console could identify the corresponding attention notice. The replay reproduced that mismatch.

### Constitution check

One completed run on 27 December 2026 at 17:06 Pacific, 113 standards, no findings.

### Second-pass review

**Reviewer:** Operations, independent of the author, read the code and tests. The Needs You team separately compared the old and new versions against the same list.

**Verdict:** PASS

1. The filter checks the identifiers of every machine in the notice, including folded copies. It leaves the notice visible if the answer is incomplete or any account still needs the owner.
2. The comparison removed one automatic notice. The five variations that needed a visible notice kept it. Every removal had an explanation.
3. With the filter off, the existing list still applies. This change grants no sign-in authority.

Review messages 004d1ef7-83ac-4244-b627-78a606a6bafe and 079a11e7-3922-41e2-932d-81495bf99ec7.

Operations opened and accepted before-390.png, after-390.png, before-1280.png and after-1280.png in review 724e4558-856e-4cce-b404-509c9e5118f5. At both widths the count drops from two to one. The request to choose a date remains readable. Open details and Hide stay in place with no overlap or clipping. The pictures use invented names and do not show the empty list.

Tier 1. Runtime file: dashboard/console/home-model.js, src/server/needsRoutes.ts. Test file: tests/e2e/needs-read-alive.test.ts, tests/integration/needs-owner-admission-replay-fidelity.test.ts, tests/unit/console-home-model.test.ts.

- **Harm removed.** The general notice for an automatic sign-in repair stayed on the list after the matching account row had been removed.
- **Smallest change.** The list keeps the machine identifiers when notices are grouped. It hides the notice only when the current account and repair answers show automatic handling for every machine involved.
- **Left out on purpose.** The sign-in process, permissions and messages outside this list stay unchanged. Turning the filter off keeps the original list behavior.
- **Over-block and under-block.** An incomplete answer, an unknown machine or an unrelated request stays visible. A real sign-in may appear twice if the descriptions differ. This keeps a possible request available.
- **Failure.** An incomplete answer, an unknown machine or an unrelated request stays visible. A real sign-in may appear twice if the descriptions differ. This keeps a possible request available.
- **Does the server wait?** No new wait. Both source answers are already available when the page groups its notices.
- **Layer and authority.** The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine mentioned by a grouped notice must have a matching account row in this answer. Names can coincide, so only identifiers count. The check adds no network wait.
- **External surfaces.** The owner list and the diagnostic replay share the same decision across all three response formats.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

The earlier filter removed automatic account rows before the console could identify the corresponding attention notice. The replay reproduced that mismatch.

### Constitution check

One completed run on 27 December 2026 at 17:06 Pacific, 113 standards, no findings.

### Framework generality

Every machine mentioned by a grouped notice must have a matching account row in this answer. Names can coincide, so only identifiers count. The check adds no network wait. The behavior follows the data available to each installation.

## Member: A long conversation keeps its real purpose at the top

- **Harm:** after a long conversation was shortened, the agent was told that its purpose is whatever was written first. That can be "please go on". A message from the last days could be missing from the same text.
- **Smallest change:** the text shows the purpose the operator approved. Without one it shows a sentence chosen from his own messages, checked word for word and marked as chosen by an agent and not approved. Without that it says that no purpose is shown. A message of the last seven days always has its place: whole when short, else its beginning and its length.
- **Left out on purpose:** choosing such a sentence by program, a page to choose or approve one, any change to the approved record, and any change to what is stored.

### Summary of the change

Tier 1. purposeLine.ts decides what is shown: the approved record, else the chosen sentence after a comparison with the message of the operator, else the reason why nothing is shown. standingPacket.ts no longer quotes the first message as the purpose and gives messages of the last seven days a fixed place. The stager gives out its sources, so the route and the practice fold read the same.

### Decision-point inventory

One: whether a chosen sentence may be shown. It is a comparison of words, not a judgment about meaning.

### 1. Over-block

A sentence from a message that may hold pasted text is left out, also when it is his own. The text says why, and the message itself still stands below.

### 2. Under-block

The check proves that the words are his and unbroken. It does not prove that they name the purpose; that is why the line says who chose them and that he did not approve them.

### 3. Level-of-abstraction fit

Simplest sound route: the text is built in one place; the purpose is decided once, right there. Taking the first message only when it is long enough was left out: length says nothing about purpose.

### Framework generality

The text is the same for claude-code and codex-cli; the sessions of both get it from the same place.

### 4. Signal and authority

The line gives no permission. A chosen sentence is marked as not approved. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The approved record is only read. The older field for the first message stays in the stored layers, because other readers use it. More messages of the last days can mean one more page of older ones; what the pages cannot hold is counted there, as before.

### 6. External surfaces

The route GET /topic/:id/standing-packet now tells whether a purpose is shown, from the same sources as the text. No page changes.

### 7. Multi-machine posture

Each machine builds the text from the messages it holds. The file with chosen sentences is local; without it the text says that no purpose is shown.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The purpose at the top is approved, or his own sentence with an honest label, or named as missing. Tried on copies of real conversations with the new program: each showed the sentence chosen for it, and no message of the last seven days was missing. It has not yet run on a live server.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no loop, no schedule and no model call.

### Evidence pointers

tests/unit/purpose-line.test.ts (new), tests/unit/context-layer-standing-packet.test.ts, tests/unit/standing-packet-hook.test.ts, tests/unit/fold-packet.test.ts, tests/integration/context-layer-standing-packet.test.ts, tests/e2e/context-layer-standing-packet-alive.test.ts. Tried on copies of real conversations with the new program: each showed the sentence chosen for it, and no message of the last seven days was missing. It has not yet run on a live server.

### Seen before

- **Searched:** the text after a shortening, its tests, and what has landed on both.
- **Found:** the first message was taken as the purpose when no approved one was read there; lasting messages were chosen by age and size only.
- **Differs:** nothing is guessed any more; what is shown is approved, or is his own sentence with its number, or is named as missing.

### Constitution check

One completed run, 113 standards, four possible points, all answered here.

- **Seven days are a fixed limit and could push out an older order for a recent "thank you".** An older message is not dropped: decisions stand in their own part of the text, lasting messages follow on the pages, and what does not fit is counted there. Seven days was chosen after messages of the last days were found missing in such a text. A judgment by a model at every shortening could again leave out a recent message without anybody seeing it.
- **The beginning of a long message can lack a correction at its end.** True. The line shows that it is cut, how long the message is, and its number, and the head of the pages says to look it up before deciding. Before this change such a message could be missing without a line.
- **A sentence of his own is not shown when its message may hold pasted text.** Yes, on purpose. The line at the top says "his own words", so a doubt counts against it. Nothing is lost: the reason is shown, and the message itself still stands below.
- **The file with chosen sentences is local; another machine would not show them.** True and named under the machines. The other machine then says that no purpose is shown and guesses nothing. An approved purpose is not in this file. Copying the file to the other machines of an agent is a step of its operation, not of this program.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the author.

**Verdict:** PASS on the code, on a46ed419. The first version went back with two points: the route and the practice fold read other sources than the text, and a pasted text could have stood there as his words. Both are repaired and have a case. A third remark, that a part of a sentence must be recognisable as a part, is built in too.

Tier 1. Runtime file: src/monitoring/contextLayers/purposeLine.ts (new), standingPacket.ts, standingPacketBoot.ts and userCorpus.ts beside it, src/monitoring/foldPacket.ts, src/server/routes.ts, src/commands/server.ts. Test file: tests/unit/purpose-line.test.ts (new), tests/unit/context-layer-standing-packet.test.ts, tests/unit/standing-packet-hook.test.ts, tests/unit/fold-packet.test.ts, tests/integration/context-layer-standing-packet.test.ts, tests/e2e/context-layer-standing-packet-alive.test.ts.

- **Harm removed.** After a long conversation was shortened, the agent was told that its purpose is whatever was written first. That can be "please go on". A message from the last days could be missing from the same text.
- **Smallest change.** The text shows the purpose the operator approved. Without one it shows a sentence chosen from his own messages, checked word for word and marked as chosen by an agent and not approved. Without that it says that no purpose is shown. A message of the last seven days always has its place: whole when short, else its beginning and its length.
- **Left out on purpose.** Choosing such a sentence by program, a page to choose or approve one, any change to the approved record, and any change to what is stored.
- **Over-block and under-block.** A true sentence is not shown when its message holds a line of dashes or is very long, because it may then be pasted. A sentence of his that names the purpose badly can still be chosen; the label says who chose it.
- **Failure.** If the file with chosen sentences is missing or damaged, the text says that no purpose is shown. The rest of the text is built as before.
- **Does the server wait?** One small local file is read when the text is built; no call leaves the machine.
- **Layer and authority.** The line gives no permission. A chosen sentence is marked as not approved. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine builds the text from the messages it holds. The file with chosen sentences is local; without it the text says that no purpose is shown.
- **External surfaces.** The route GET /topic/:id/standing-packet now tells whether a purpose is shown, from the same sources as the text. No page changes.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

- **Searched:** the text after a shortening, its tests, and what has landed on both.
- **Found:** the first message was taken as the purpose when no approved one was read there; lasting messages were chosen by age and size only.
- **Differs:** nothing is guessed any more; what is shown is approved, or is his own sentence with its number, or is named as missing.

### Constitution check

One completed run, 113 standards, four possible points, all answered here.

- **Seven days are a fixed limit and could push out an older order for a recent "thank you".** An older message is not dropped: decisions stand in their own part of the text, lasting messages follow on the pages, and what does not fit is counted there. Seven days was chosen after messages of the last days were found missing in such a text. A judgment by a model at every shortening could again leave out a recent message without anybody seeing it.
- **The beginning of a long message can lack a correction at its end.** True. The line shows that it is cut, how long the message is, and its number, and the head of the pages says to look it up before deciding. Before this change such a message could be missing without a line.
- **A sentence of his own is not shown when its message may hold pasted text.** Yes, on purpose. The line at the top says "his own words", so a doubt counts against it. Nothing is lost: the reason is shown, and the message itself still stands below.
- **The file with chosen sentences is local; another machine would not show them.** True and named under the machines. The other machine then says that no purpose is shown and guesses nothing. An approved purpose is not in this file. Copying the file to the other machines of an agent is a step of its operation, not of this program.

### Framework generality

The text is the same for claude-code and codex-cli; the sessions of both get it from the same place.

## Member: The check of old files for keys reaches new files first and leaves no folder waiting

- **Harm:** the agent goes through its session records and logs and looks for keys that were written there by accident. Each pass may read a fixed amount. It always went through the files in the same order. With many old files, a file that was being written now waited behind all of them. And when the amount was used up, the pass still opened every remaining file without checking it, which cost time and changed nothing.
- **Smallest change:** look all files up together, check the newest first with one half of the amount and the longest unchanged with the other half, and stop when the amount is used.
- **Left out on purpose:** the amount per pass, the time between two passes, the pause when the machine is busy, what counts as a key, how a key is made unreadable, and the switch.

### Summary of the change

onePass looks up all files, 64 at a time, and sorts out those with nothing left. The rest is sorted by the time of the last change and checked from both ends until the amount is used. What is left over is counted by stillOpen from the stored state. A stored state that ends in an unreadable long line is not opened again while size and time stay the same.

### Decision-point inventory

One: which file is checked next. By code: the newest until half of the amount is used, then the longest unchanged.

### 1. Over-block

Nothing is held back by this change.

### 2. Under-block

A line over 32 MB stays unchecked, as before. The status names the file with a covered name.

### 3. Level-of-abstraction fit

Simplest sound route: the runner, which decides over a whole pass. The check of a single file does not know the others.

### Framework generality

the same on all frameworks. The session records of each framework are in the same list.

### 4. Signal and authority

None. What is made unreadable is decided by the same rules as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. Every step is decided by code.

### 5. Interactions

The state of a file that is not reached stays stored, so no work is done twice. A folder with files left over is not marked as readable, so its waiting time and its report stay.

### 6. External surfaces

The order of the files and the numbers on GET /credential-scrub while a folder waits: they stay at their last value instead of falling to zero. No route, setting or stored field is added.

### 7. Multi-machine posture

Each machine checks its own files, as before.

### 8. Rollback cost

Revert the commit and install. The stored states keep their form.

### Conclusion

New records are cleaned soon, and the backlog goes down from pass to pass. Nothing was measured for this record. The status shows after the installation how much is left, from pass to pass.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing passes at their fixed rhythm. The first run is called finished only when every file was read.

### Evidence pointers

tests/unit/sec164-sweeper.test.ts. Nothing was measured for this record. The status shows after the installation how much is left, from pass to pass.

### Seen before

- **Searched:** the runner of the passes, the program that checks one file, the list of files, the stored state of each file and the status that shows the progress.
- **Found:** the state of each file already says how far it was checked, so files that are not reached can be counted without opening them.
- **Differs:** the order and the end of a pass. The check of a single file is unchanged.

### Constitution check

One completed run, 113 standards, four possible points, all answered here. None changed the code.

- **Why one half for new and one half for old files?** Nothing is lost when one side is small. If there are few old files, the second half goes on with the rest, and that is the new ones. The fixed share only matters when both sides are large, and then neither may starve.
- **Why does a line over 32 MB stay unchecked?** That limit was there before and is not changed here. The file is named in the status as one that cannot be checked, and its bytes never count as checked.
- **Can a file change and keep its size and time?** A program can do that on purpose, an ordinary write does not. The rule is the same as for every file that was already checked: size, time, version of the detector and mode. Reading such a file in full on every pass was the harm that is repaired here.
- **Was the starving shown on the running way?** The cases run the real runner with real files and its real store: with a backlog larger than one pass, the new file is not reached before the change and is reached after it. How fast the backlog of a real installation goes down is read from the status after the installation.

### Second-pass review

**Reviewer:** No Security Stalls. They did not build the change.

**Verdict:** PASS on the code, on 27 December 2026, after one addition.

1. The stored states are kept for the whole list, not only for the files of one pass, so no progress is lost.
2. A waiting folder keeps its files, its waiting time and its last number. A folder with files left over is not marked as readable.
3. What is not reached is counted from the stored state. A new version of the detector, another file under the same name, a file that got smaller and a file that was only looked at without cleaning all count as not checked.
4. A file whose size cannot be read is still reported. With no amount left, the pass stops at once.
5. Addition from the review: a file with a line too long to check used up a large part of every pass. It is now remembered by size and time, and its bytes stay counted as not checked.

Nothing on a page changes, so there are no pictures.

Tier 1. Runtime file: src/core/credentialSweepRunner.ts. Test file: tests/unit/sec164-sweeper.test.ts.

- **Harm removed.** The agent goes through its session records and logs and looks for keys that were written there by accident. Each pass may read a fixed amount. It always went through the files in the same order. With many old files, a file that was being written now waited behind all of them. And when the amount was used up, the pass still opened every remaining file without checking it, which cost time and changed nothing.
- **Smallest change.** Look all files up together, check the newest first with one half of the amount and the longest unchanged with the other half, and stop when the amount is used.
- **Left out on purpose.** The amount per pass, the time between two passes, the pause when the machine is busy, what counts as a key, how a key is made unreadable, and the switch.
- **Over-block and under-block.** A file of middle age waits until the files newer or older than it are done.
- **Failure.** A file that cannot be read is reported as before, and its folder is tried again later. If the machine is too busy, the pass waits and says so.
- **Does the server wait?** No. The check runs in the background and gives the server its turn after each step.
- **Layer and authority.** None. What is made unreadable is decided by the same rules as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine checks its own files, as before.
- **External surfaces.** The order of the files and the numbers on GET /credential-scrub while a folder waits: they stay at their last value instead of falling to zero. No route, setting or stored field is added.
- **Rollback.** Revert the commit and install. The stored states keep their form.
- LIVE: on where the cleaning of old files is switched on

### Seen before

- **Searched:** the runner of the passes, the program that checks one file, the list of files, the stored state of each file and the status that shows the progress.
- **Found:** the state of each file already says how far it was checked, so files that are not reached can be counted without opening them.
- **Differs:** the order and the end of a pass. The check of a single file is unchanged.

### Constitution check

One completed run, 113 standards, four possible points, all answered here. None changed the code.

- **Why one half for new and one half for old files?** Nothing is lost when one side is small. If there are few old files, the second half goes on with the rest, and that is the new ones. The fixed share only matters when both sides are large, and then neither may starve.
- **Why does a line over 32 MB stay unchecked?** That limit was there before and is not changed here. The file is named in the status as one that cannot be checked, and its bytes never count as checked.
- **Can a file change and keep its size and time?** A program can do that on purpose, an ordinary write does not. The rule is the same as for every file that was already checked: size, time, version of the detector and mode. Reading such a file in full on every pass was the harm that is repaired here.
- **Was the starving shown on the running way?** The cases run the real runner with real files and its real store: with a backlog larger than one pass, the new file is not reached before the change and is reached after it. How fast the backlog of a real installation goes down is read from the status after the installation.

### Framework generality

the same on all frameworks. The session records of each framework are in the same list.
