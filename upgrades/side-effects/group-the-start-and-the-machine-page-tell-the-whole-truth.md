# Side-Effects Review — Group: the start and the machine page tell the whole truth

**Version / slug:** `group-the-start-and-the-machine-page-tell-the-whole-truth`

**Change class:** correction — corrects: observed: where the check of the signing key failed, the start printed "Git commit signing configured" all the same, and the same failure was filed as a new report at every start; the sheet of a machine said "All 13 parts working." above a list that ended at the twelfth part, so Infrastructure was missing — surface: GitSyncManager.configureCommitSigning and the block "My parts here" on the Machines page

1. **Harm, one per member:** (1) Where commit signing cannot work, the server says at its start that it is set up, and files the same failure as a new report at every start. About 48 such reports have come in since 20 November. (2) The sheet of a machine says "All 13 parts working." and lists twelve. On 25 December 2026 the part Infrastructure was missing, and nothing on the page said so.
2. **Smallest change:** (1) The check returns what it found, both places that call it print that, and an unchanged problem is filed once; it stays visible in the health view until signing works. (2) The page no longer cuts the list after twelve rows.
3. **Left out:** (1) the machine key, the check itself, the settings git gets, and the rule that commits stay unsigned when signing cannot work. (2) the sentence above the list, the order with troubled parts first, and the state for a health check that did not answer.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The check returns its result, both callers print it, and an unchanged case is filed once | group-the-start-and-the-machine-page-tell-the-whole-truth.md | upgrades/side-effects/the-start-and-the-machine-page-tell-the-whole-truth.eli16.md |
| The page no longer cuts the list after twelve rows | group-the-start-and-the-machine-page-tell-the-whole-truth.md | upgrades/side-effects/the-start-and-the-machine-page-tell-the-whole-truth.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A repeat on the same machine with the same key, tool and reason is no longer filed; it stays in the health view.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The version of the tool is read only when the check failed, and that call ends after five seconds at the latest. If the health check names more parts one day, the list on the Machines page grows with it.
6. **External surfaces:** the line about signing at the start of the server and in the setup, and the text of one report; one more row in a list on the Machines page.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

One change concerns how a machine signs its commits and one is a list on a page; neither depends on the program that runs in a session: claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The signing check: without the change 5 of 11 cases of the test file pass and exactly the six planned ones fail; with it all 2937 cases of the 115 named files pass (2530 unit, 121 integration, 286 end to end), none skipped.
- The list of parts: without the change 1 of 3 cases of the test file passes and exactly the two planned ones fail; with it all 79 cases of the 5 named files pass (53 unit, 5 integration, 21 end to end), none skipped.

## 6b. Operator-surface quality

One more row in a list, and another sentence at the start of the server when signing cannot work. No new button.

## 6c. Delight the user

The sheet of a machine lists every part it counts. The pictures show it with a made-up machine at 390 by 844 pixels.

Before: upgrades/side-effects/shots/all-parts-listed/before-390.png
After: upgrades/side-effects/shots/all-parts-listed/after-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The signing check runs once at a start, as before; an unchanged problem is filed once instead of at every start.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, two runs, both completed; every point is answered in the member's record: one for the signing check, two for the list of parts.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built neither change):** upgrades/side-effects/shots/all-parts-listed/before-390.png shows the list ending at Self-improvement, upgrades/side-effects/shots/all-parts-listed/after-390.png shows Infrastructure as its last row.

## Member: A signing problem is told truthfully, and once

- **Harm:** where commit signing cannot work, the server says at its start that it is set up, and files the same failure as a new report at every start. About 48 such reports have come in since 20 November.
- **Smallest change:** the check returns what it found, both places that call it print that, and an unchanged problem is filed once. It stays visible in the health view until signing works.
- **Left out on purpose:** the machine key, the check itself, the settings git gets, the rule that commits stay unsigned when signing cannot work, and every other notice.

### Summary of the change

configureCommitSigning returns null or one of two sentences; both callers print it. An unchanged case (public identity, ssh version, sentence), kept in machine/commit-signing-notice.json, goes to the health view through noteInMemory with the new alreadyTold value instead of report(). Success resolves the feature and removes the note. Tier 1.

### Decision-point inventory

None. Whether commits are signed is decided as before.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A repeat on the same machine with the same key, tool and reason is no longer filed. It stays in the health view.

### 3. Level-of-abstraction fit

Simplest sound route: the check itself, because it alone knows the result; both callers only print it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The version is read from ssh, which comes from the same package as ssh-keygen; ssh-keygen has no option for it. resolveFeature closes the event in the health view, as for other features. The version call runs only when the check failed and ends after five seconds at the latest.

### 6. External surfaces

The line at the start of the server and in the setup, and the text of one report.

### 7. Multi-machine posture

Each machine checks its own key and keeps its own note beside that key. That folder is never committed, so machines do not overwrite each other.

### 8. Rollback cost

Revert the commit. A leftover note in the machine folder is read by nothing else.

### Conclusion

The start says what is true, and one problem makes one report. About 48 reports of this one failure since 20 November 2026. With a made-up key of the kind Instar writes, the installed ssh-keygen answered "invalid format".

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The note is removed as soon as signing works.

### Evidence pointers

tests/unit/git-sync-commit-signing.test.ts. About 48 reports of this one failure since 20 November 2026. With a made-up key of the kind Instar writes, the installed ssh-keygen answered "invalid format".

### Seen before

- **Searched:** the signing check, both places that call it, the reporter of degraded features and its health view, and open changes in the same files.
- **Found:** the reporter can already keep an event in memory for the health view without filing it.
- **Differs:** such an event was still filed once the reporting services were connected after the start; it can now be marked as already told.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the limit of five seconds for the version call an arbitrary cap?** The call only asks ssh for its version, on this machine, without a network, and only after the signing check has failed. It runs while the server starts and holds everything else meanwhile, so it must end. If the limit is ever reached nothing is refused or lost: the version counts as unknown, which at worst makes the problem told once more. No judgment is replaced, because nothing is decided by it except whether the same sentence is filed again.

### Second-pass review

**Reviewer:** Increasing Throughput. It gave the order, rewrote parts of the code and most of the tests, so this is not an independent reading. Ladder Operations reads the change independently; Identity set the conditions beforehand.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The first version said that the same case was not filed again, but it still was: the event stayed open as an alert, and connecting the reporting services after the start wrote it to the file of reports. It is now kept as already told. A test starts the way the server does, with those services connected afterwards.
2. The first version kept its note in the folder that is shared between machines. Two machines would have overwritten each other and told the problem again each time. The note now lies beside the machine key, which is never committed.
3. The format is named only when ssh-keygen says so in its own answer. A missing tool and a refused write give the general sentence.
4. No raw error, key or path leaves the check. The note holds the public identity, the version line of ssh and one of the two sentences.
5. What git is told, when the check runs, and the unsigned commit on failure are as before.
6. A note that cannot be read or written leads to telling the problem, never to silence.

Tier 1. Runtime file: src/core/GitSync.ts, src/monitoring/DegradationReporter.ts, src/commands/server.ts, src/commands/init.ts. Test file: tests/unit/git-sync-commit-signing.test.ts.

- **Harm removed.** Where commit signing cannot work, the server says at its start that it is set up, and files the same failure as a new report at every start. About 48 such reports have come in since 20 November.
- **Smallest change.** The check returns what it found, both places that call it print that, and an unchanged problem is filed once. It stays visible in the health view until signing works.
- **Left out on purpose.** The machine key, the check itself, the settings git gets, the rule that commits stay unsigned when signing cannot work, and every other notice.
- **Over-block and under-block.** None known.
- **Failure.** If the note cannot be read or written, the problem is told again at the next start. It is never hidden because of a missing note.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine checks its own key and keeps its own note beside that key. That folder is never committed, so machines do not overwrite each other.
- **External surfaces.** The line at the start of the server and in the setup, and the text of one report.
- **Rollback.** Revert the commit. A leftover note in the machine folder is read by nothing else.

### Seen before

- **Searched:** the signing check, both places that call it, the reporter of degraded features and its health view, and open changes in the same files.
- **Found:** the reporter can already keep an event in memory for the health view without filing it.
- **Differs:** such an event was still filed once the reporting services were connected after the start; it can now be marked as already told.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the limit of five seconds for the version call an arbitrary cap?** The call only asks ssh for its version, on this machine, without a network, and only after the signing check has failed. It runs while the server starts and holds everything else meanwhile, so it must end. If the limit is ever reached nothing is refused or lost: the version counts as unknown, which at worst makes the problem told once more. No judgment is replaced, because nothing is decided by it except whether the same sentence is filed again.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: The sheet of a machine lists every part it counts

- **Harm:** the sheet of a machine says "All 13 parts working." and lists twelve. On 25 December 2026 the part Infrastructure was missing, and nothing on the page said so.
- **Smallest change:** the page no longer cuts the list after twelve rows.
- **Left out on purpose:** the sentence above the list, the order with troubled parts first, the state for a health check that did not answer, the model of the page and the routes.

### Summary of the change

openMachine in dashboard/console/machines.js passes all rows of healthOf to the list instead of the first twelve. Tier 1.

### Decision-point inventory

None.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

None known. The list shows what the health check names.

### 3. Level-of-abstraction fit

Simplest sound route: the page, because the model already builds every row and only the page cut them.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The parts belong to the agent, not to a framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

If the health check names more parts one day, the list grows with it. The sheet scrolls.

### 6. External surfaces

One more row in a list on the Machines page today, and as many as there are parts later. No request, route or stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Unchanged. The sheet keeps its order.
2. **Zero raw internals as primary content?** Yes. The row carries the same name as in the health check, like the other rows.
3. **Destructive actions de-emphasized?** Not concerned. The sheet has no such action.
4. **Plain language and phone width?** Yes. At 390 pixels the last row can be reached by scrolling the sheet, and nothing runs over the edge.

### 6c. Delight the user (Delight the User standard)

The number in the sentence and the list now agree. The pictures show the shipped page code with a made-up machine at 390 by 844 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

Before: upgrades/side-effects/shots/all-parts-listed/before-390.png

![Before](shots/all-parts-listed/before-390.png)

After: upgrades/side-effects/shots/all-parts-listed/after-390.png

![After](shots/all-parts-listed/after-390.png)

### 7. Multi-machine posture

The block stands only on the sheet of the machine that serves the page, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The list and the number above it agree. On the real answer of 25 December 2026 there are 13 parts, all working; the page listed 12.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change only shows. Nothing repeats by itself.

### Evidence pointers

tests/unit/console-machine-parts.test.ts (new). On the real answer of 25 December 2026 there are 13 parts, all working; the page listed 12.

### Seen before

- **Searched:** the Machines page, its model, the route behind it, open changes and changes not yet landed in the same file.
- **Found:** the model already builds one row for every part. Only the page cut them.
- **Differs:** no other place shows this list.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, two possible points, answered here; the code stays.

- **Live proof before done.** Right that the live page has not been observed with this change yet. This record says so: the pictures show a made-up machine. The live page can be looked at only after an installation.
- **Evidence for a repair.** The failure was reproduced: on 25 December 2026 the real health answer named 13 parts, and the shipped page code lists twelve rows, as the picture before the change shows. The new test opens the sheet of the shipped page and is planned to fail without the change. That the live page then lists 13 is not claimed before the installation.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change. It read the code on 25 December 2026 and opened both pictures, upgrades/side-effects/shots/all-parts-listed/before-390.png and upgrades/side-effects/shots/all-parts-listed/after-390.png.

**Verdict:** CODE PASS. Only the cut after twelve rows goes. Infrastructure now stands at the end of the list and the sheet reads well.

**Second reader:** Increasing Throughput, which did not write the change either: it holds; no other number was put in place of the cut.

Tier 1. Runtime file: dashboard/console/machines.js. Test file: tests/unit/console-machine-parts.test.ts (new).

- **Harm removed.** The sheet of a machine says "All 13 parts working." and lists twelve. On 25 December 2026 the part Infrastructure was missing, and nothing on the page said so.
- **Smallest change.** The page no longer cuts the list after twelve rows.
- **Left out on purpose.** The sentence above the list, the order with troubled parts first, the state for a health check that did not answer, the model of the page and the routes.
- **Over-block and under-block.** None. Nothing is refused.
- **Failure.** If the health check does not answer, the page says so, as before.
- **Does the server wait?** No. The rows are already in the answer.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The block stands only on the sheet of the machine that serves the page, as before.
- **External surfaces.** One more row in a list on the Machines page today, and as many as there are parts later. No request, route or stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the Machines page, its model, the route behind it, open changes and changes not yet landed in the same file.
- **Found:** the model already builds one row for every part. Only the page cut them.
- **Differs:** no other place shows this list.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, two possible points, answered here; the code stays.

- **Live proof before done.** Right that the live page has not been observed with this change yet. This record says so: the pictures show a made-up machine. The live page can be looked at only after an installation.
- **Evidence for a repair.** The failure was reproduced: on 25 December 2026 the real health answer named 13 parts, and the shipped page code lists twelve rows, as the picture before the change shows. The new test opens the sheet of the shipped page and is planned to fail without the change. That the live page then lists 13 is not claimed before the installation.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The parts belong to the agent, not to a framework.
