# Side-Effects Review — Group: the state review and the history of a job say what is so

**Version / slug:** `group-the-state-review-and-a-job-history-say-what-is-so`

**Change class:** correction — corrects: observed: fourteen reports in the 14 days ending 25 December 2026 described a missing Telegram health field, eight in the last week, and two more described topic checks without Telegram; on 25 December 2026 the sheet of a job said "Last 20 runs" above twenty marks that were all skips, not one of them a run — surface: the daily review of the state files and the sheet of a job on the Schedule page

1. **Harm, one per member:** (1) The daily state review looked for the Telegram connection in a health report that no longer has that field. Fourteen reports in the 14 days up to 25 December 2026 describe the missing field, eight of them in the last week; two more, on 22 and 24 December, describe topic checks on an installation without Telegram. (2) The sheet of a job says "Last 20 runs" also when the marks under it are skips, that is, times at which the job did not run. Seen on 25 December 2026 with twenty marks and no run among them. Whoever reads the heading believes the job ran twenty times. With nothing recorded it still says "Last 20 runs".
2. **Smallest change:** (1) The review reads the entry for Telegram in the local list of channels, and it skips the topic check unless Telegram is on and the file with the topics exists. The update puts both into the installed copies of the instruction. (2) The heading says "Runs and skips", always the same words and without a number.
3. **Left out:** (1) a connection check that a person has changed keeps its words; who reads the messages, the topics themselves and test messages are not touched. (2) the marks, their order, colours and words, the dates, "Show all", the note when nothing is recorded, and the shared limit of 50 entries.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| It asks the local list of channels, and skips the topic check without Telegram | group-the-state-review-and-a-job-history-say-what-is-so.md | upgrades/side-effects/the-state-review-and-a-job-history-say-what-is-so.eli16.md |
| The row always held both, and the heading now says so without a number | group-the-state-review-and-a-job-history-say-what-is-so.md | upgrades/side-effects/the-state-review-and-a-job-history-say-what-is-so.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A connection check that a person has changed keeps its old words. Runs and skips still share one limit of 50 entries, so for a job that is skipped often its last real run can be missing from the row; the line "Last run" above still names it.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The update keeps the port that is already written in the installed instruction, and a second update rewrites nothing.
6. **External surfaces:** the result of the daily state review calls an unclear Telegram connection uncertain, not broken; another heading in the sheet of a job.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. The update rewrites the unchanged check in installed copies of the instruction; restoring the earlier instruction undoes it.

## Framework generality

The update treats the copies of the instruction for claude-code (.claude) and for codex-cli and gemini-cli (.agents) alike; the heading on the Schedule page does not depend on the program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The state review: without the repair 6 of 10 cases of the test file pass and exactly the four planned ones fail; with it all 799 cases of the 14 files that ran pass (762 unit, 37 integration), none skipped. After these runs the update step was changed in two words: its two notes of a stamp are empty text instead of null when there is none, which means the same there. Types, the count of silent fallbacks and the case that walks both notes ran again after that: 21 of 21.
- The history of a job: without the change 1 of 8 cases of the test file passes and exactly the seven planned ones fail; with it all 192 cases of the 6 named files pass (166 unit, 5 integration, 21 end to end), none skipped.

## 6b. Operator-surface quality

Another heading above the marks of a job. No new button.

## 6c. Delight the user

The heading of the history says what the row shows. The pictures show the sheet of a made-up job at 390 by 844 pixels.

Before: upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/before-390.png
After: upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/after-390.png
Before: upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/before-none-390.png
After: upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/after-none-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The step of the update runs once per update and changes nothing the second time.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, two runs, both completed; every point is answered in the member's record: one for the state review, one for the history of a job.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built none of these changes):** upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/before-390.png shows "Last 7 runs" above seven skips, upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/after-390.png shows "Runs and skips" above the same marks; upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/before-none-390.png shows "Last 20 runs" with no run recorded, upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/after-none-390.png shows "Runs and skips" there.

## Member: The daily state review reads the Telegram connection where it stands

### Summary of the change

1. **Harm.** Fourteen reports in the 14 days ending 25 December 2026 described a missing Telegram health field, eight in the last week. Two additional reports on 22 and 24 December described topic checks without Telegram.
2. **Smallest change.** The state review checks user-telegram in the local channel report. It skips topic checks unless Telegram is enabled and the mapping file exists. The upgrade replaces stock instructions in the canonical skill and its installed copies.
3. **Left out.** A customized connection check keeps its existing wording and may still refer to the old field. I do not change polling, move topics or send test messages.

### Decision points

The fresh install and upgrade tests require a quoted local address. Two more cases check the canonical stamp on a clean copy and one with local notes. The upgrade runs again to check that nothing is rewritten.

### Seen before

Fourteen reports in the 14 days ending 25 December 2026 described a missing Telegram health field, eight in the last week. Two additional reports on 22 and 24 December described topic checks without Telegram. Ladder Operations identified the unquoted question mark in zsh and the risk of losing edits after a stamp change. The revised query is quoted. An installed copy whose stamp matched the old canonical body receives the new canonical stamp. Copies edited elsewhere stay protected.

### Side-effects questions

1. **Over-block.** A customized connection check keeps its existing wording and may still refer to the old field. I do not change polling, move topics or send test messages.
2. **Under-block.** A missing channel or failed lookup remains inconclusive. A working local probe cannot establish delivery of a particular message.
3. **Level of abstraction.** The state review checks user-telegram in the local channel report. It skips topic checks unless Telegram is enabled and the mapping file exists. The upgrade replaces stock instructions in the canonical skill and its installed copies.
4. **Signal vs authority.** No permissions change. The review only reads channel status. It grants no permission to send messages or change configuration.
5. **Interactions.** Existing ports and the headers used for the local request stay intact. The migration does not adopt unknown stamps.
6. **External surfaces.** No new API or persistent format.
7. **Multi-machine posture.** Each agent handles this locally. No coordination is needed.
8. **Rollback cost.** Reverting the release changes future installations. To undo an existing update, restore the earlier skill and its matching copies together, preserving any local edits.

### Framework generalization

Existing ports and the headers used for the local request stay intact. The migration does not adopt unknown stamps.

### 6c. Delight the user

I check Telegram only when it is configured. If the local service cannot confirm the connection, I say the result is uncertain. A failed lookup alone cannot tell me that a topic was deleted.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The review adds no loop, scheduled work or repeated request.

### Second-pass review

**Reviewer:** Ladder Operations. Ladder Operations identified the unquoted question mark in zsh and the risk of losing edits after a stamp change. The revised query is quoted. An installed copy whose stamp matched the old canonical body receives the new canonical stamp. Copies edited elsewhere stay protected.

### Tests

The fresh install and upgrade tests require a quoted local address. Two more cases check the canonical stamp on a clean copy and one with local notes. The upgrade runs again to check that nothing is rewritten.

### Constitution check

One completed run on 25 December 2026 over 112 standards raised Migration Parity. The migration updates stock instructions in the canonical file and both installed copies, including those with local edits elsewhere. Replacing a customized check itself would overwrite user decisions. That case intentionally retains its instructions. Tests cover repeat upgrades, untouched custom checks, and the stamp that protects local edits.

### Framework generality

The update treats the copies of the instruction for claude-code (.claude) and for codex-cli and gemini-cli (.agents) alike, together with the common original.

## Member: The history of a job is headed "Runs and skips"

- **Harm:** the sheet of a job says "Last 20 runs" also when the marks under it are skips, that is, times at which the job did not run. Seen on 25 December 2026 with twenty marks and no run among them. Whoever reads the heading believes the job ran twenty times. With nothing recorded it still says "Last 20 runs".
- **Smallest change:** the heading says "Runs and skips", always the same words and without a number. Nothing else on the page changes.
- **Left out on purpose:** the marks, their order, colours and words, the dates, "Show all", the note when nothing is recorded, and the shared limit of 50 entries.

### Summary of the change

openJob in schedule.js writes the fixed heading "Runs and skips" while loading and after reading. Tier 1, the lightest of the review levels: words on one page, undone by a revert.

### Decision-point inventory

None. It is text.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The shared limit of 50 entries stays; that is a question of its own.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that writes this heading.

### Framework generality

No difference: the heading is the same for a job of any framework, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

None. The marks, "Show all" and the first line of the sheet read the same data as before.

### 6. External surfaces

The Schedule page of the dashboard, the sheet of one job. No route, request or stored data changes. Who may see it does not change.

### 6b. Operator-surface quality

No control is moved or added. "Run now" stays the primary action of the sheet. No raw values or ids are added, and nothing destructive is offered. At 390 pixels the heading fits on one line.

### 6c. Delight the user

The heading no longer contradicts the marks under it.

1. Clear visual hierarchy: unchanged; the heading keeps its quiet style.
2. One obvious next action: unchanged, "Run now", and "Show all" for the history.
3. Calm spacing and type: unchanged.
4. No internal ids or raw formatting: three plain words.
5. Polish matched across surfaces: one page serves phone and computer.

The pictures show the page code of both versions with a made-up job, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

A job that was only skipped lately: the heading said "Last 7 runs", now "Runs and skips".

Phone

- Before: upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/before-390.png

![Before: Phone](shots/a-job-heading-says-runs-and-skips/before-390.png)

- After: upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/after-390.png

![After: Phone](shots/a-job-heading-says-runs-and-skips/after-390.png)

Computer

- Before: upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/before-1280.png

![Before: Computer](shots/a-job-heading-says-runs-and-skips/before-1280.png)

- After: upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/after-1280.png

![After: Computer](shots/a-job-heading-says-runs-and-skips/after-1280.png)

A job with nothing recorded: the heading said "Last 20 runs".

Phone

- Before: upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/before-none-390.png

![Before: Phone](shots/a-job-heading-says-runs-and-skips/before-none-390.png)

- After: upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/after-none-390.png

![After: Phone](shots/a-job-heading-says-runs-and-skips/after-none-390.png)

Computer

- Before: upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/before-none-1280.png

![Before: Computer](shots/a-job-heading-says-runs-and-skips/before-none-1280.png)

- After: upgrades/side-effects/shots/a-job-heading-says-runs-and-skips/after-none-1280.png

![After: Computer](shots/a-job-heading-says-runs-and-skips/after-none-1280.png)

### 7. Multi-machine posture

No state. The heading is fixed text in the page.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The heading says what the row shows. The shipped page of both versions in Chrome on 25 December 2026, made-up data, seven kinds of history: only skips, mixed, one run, nothing, not readable, still loading, more than twenty. Before: "Last 3 runs" above three skips, "Last 1 runs" above one run, "Last 20 runs" above nothing. After: "Runs and skips" in all seven, with the same marks.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/console-schedule-history.test.ts. The shipped page of both versions in Chrome on 25 December 2026, made-up data, seven kinds of history: only skips, mixed, one run, nothing, not readable, still loading, more than twenty. Before: "Last 3 runs" above three skips, "Last 1 runs" above one run, "Last 20 runs" above nothing. After: "Runs and skips" in all seven, with the same marks.

### Seen before

- **Searched:** the page, its model, the tests, open pull requests and waiting changes.
- **Found:** the heading is written in two places of one function, while loading and after reading. The model puts runs and skips into one list, newest first.
- **Differs:** nothing is added. The two headings become the same words, and the count that was worked out for them is removed.

### Constitution check

One completed run, 112 standards, one possible point, right and answered here; the code stays.

- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page of both versions with made-up jobs through seven kinds of history, and the marks were the same in all seven. The page as installed was not part of that. A look at a job's history on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of d54eb9cf on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. Two headings change and one import that is no longer used is removed; nothing else is touched.
2. The number of marks in the strip stays in use in the model of the page.
3. No other test or page expects the old words.

**Pictures reviewed (Ladder Operations):** before-390.png, after-390.png, before-1280.png and after-1280.png for a job with seven skips; before-none-390.png, after-none-390.png, before-none-1280.png and after-none-1280.png for a job with nothing recorded. All eight were opened by the reviewer. "Last 7 runs" and "Last 20 runs" become "Runs and skips"; nothing else differs at either size.

Tier 1. Runtime file: dashboard/console/schedule.js. Test file: tests/unit/console-schedule-history.test.ts.

- **Harm removed.** The sheet of a job says "Last 20 runs" also when the marks under it are skips, that is, times at which the job did not run. Seen on 25 December 2026 with twenty marks and no run among them. Whoever reads the heading believes the job ran twenty times. With nothing recorded it still says "Last 20 runs".
- **Smallest change.** The heading says "Runs and skips", always the same words and without a number. Nothing else on the page changes.
- **Left out on purpose.** The marks, their order, colours and words, the dates, "Show all", the note when nothing is recorded, and the shared limit of 50 entries.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: runs and skips still share one limit of 50 entries, so for a job that is skipped often its last real run can be missing from the row; the line "Last run" above still names it.
- **Failure.** If the history cannot be read, the reason stands under the same heading, as before.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The heading is fixed text in the page.
- **External surfaces.** The Schedule page of the dashboard, the sheet of one job. No route, request or stored data changes. Who may see it does not change.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the page, its model, the tests, open pull requests and waiting changes.
- **Found:** the heading is written in two places of one function, while loading and after reading. The model puts runs and skips into one list, newest first.
- **Differs:** nothing is added. The two headings become the same words, and the count that was worked out for them is removed.

### Constitution check

One completed run, 112 standards, one possible point, right and answered here; the code stays.

- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page of both versions with made-up jobs through seven kinds of history, and the marks were the same in all seven. The page as installed was not part of that. A look at a job's history on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Framework generality

No difference: the heading is the same for a job of any framework, claude-code, codex-cli or gemini-cli.
