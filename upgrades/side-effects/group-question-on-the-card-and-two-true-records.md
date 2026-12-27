# Side-Effects Review — Group: a card shows its open question, and two records say the right thing

**Version / slug:** `group-question-on-the-card-and-two-true-records`

**Change class:** correction — corrects: observed: a Work board card that waited for approval and also carried a question showed the answer buttons without the question they belong to; on 27 December 2026 the record of a model call was read and holds the model, the time and the result, but not which program version asked; on 27 December 2026 the installed Pace card showed copies of orders from another machine as new promises that nobody finished — surface: the tile and the opened card on the Work board and the record of model calls and GET /queue-pace and the Pace card

1. **Harm, one per member:** (1) A card can need an approval and still have a separate question. The tile showed only the approval, and the opened card offered the answers without saying what they were answers to. (2) The instructions a model gets come with the program and change with its version. The record of a call did not name the version, so nobody could tell afterwards which instructions stood behind an answer. (3) When one machine takes the lead over, it writes its own copy of every order it does not hold. The Pace card counted these copies as new promises. It looked as if very many came in on that machine and none got done.
2. **Smallest change:** (1) The question is shown once on the tile and on the opened card, and on the opened card approval and answers have rows of their own. LIVE: on with the installation. (2) The record of model calls gets one more optional column with the version of the running program, filled for new model calls. LIVE: on with the installation. (3) The count of promises leaves out a promise whose request begins with the words the order pass writes for such a copy. One condition. LIVE: on with the installation.
3. **Left out:** (1) What approving and answering do, every card that has only one of the two, and cards that close a project, whose explanation already stands there. (2) Old records stay as they are and carry no version. Ordinary events carry none. No text of a request or an answer is stored. No page shows the column yet. (3) The copies themselves, the order pass, genuine orders, and how every other queue is counted.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The question stands directly above its answers, apart from the approval | group-question-on-the-card-and-two-true-records.md | upgrades/side-effects/question-on-the-card-and-two-true-records.eli16.md |
| The record of a model call gets one more optional column | group-question-on-the-card-and-two-true-records.md | upgrades/side-effects/question-on-the-card-and-two-true-records.eli16.md |
| Copies of orders from another machine are left out of the count of promises | group-question-on-the-card-and-two-true-records.md | upgrades/side-effects/question-on-the-card-and-two-true-records.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one shows the open question of a card that waits for approval, one adds the program version to the record of a model call, and one keeps copies of orders out of the count of promises, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the question a revert does. For the version a revert does. For the count a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** If the request says the same as the question in slightly other words, both are shown. A version alone does not name the settings or files outside the program that also shape a request. A genuine promise that began with exactly these words would be missing in the number; none is known.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Nobody can approve or answer more or less than before. A value in a record gives no right. A number decides nothing. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Cards that close a project keep their explanation, because their request already gives the question. An existing database gets the column when it is opened; if it refuses, the record goes on without it and tries again at the next opening. An order that is finished through its copy counts as done only when the first machine learns of it.
6. **External surfaces:** A card with an approval and a question shows the question and one link on the tile, and separate rows when it is opened; The database of model calls has one more optional column; The line for promises on the Pace card and on the pace page of the phone app shows a smaller, true number.
7. **Multi-machine posture:** A card of another machine is drawn by the same page. Each machine writes the version of its own running program into its own record. Each order is counted on the machine where it was given.
8. **Rollback cost:** revert the commit, or one member's files. The question no longer stands above its answers. The version column stays in the database, empty for new records, and disturbs no reader. The Pace card counts the copies again.

## Framework generality

The Work board is the same on all frameworks. The record of model calls is written at the one place through which every model call goes, whatever the framework. The count reads records and asks no model.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the repair but with the new tests, joined with main, on a hosted machine on 27 December 2026: 29 of 33 cases of the test file pass and exactly four fail. With it: all 1,018 cases of the 38 named files pass (979 unit, 25 integration, 14 end to end), none skipped.
- Without the repair but with the new tests, joined with main, on a hosted machine on 27 December 2026: 5 of 7 cases of the test file pass and exactly two fail. With it, there and on the Mac mini: all 621 cases of the 53 named files pass (406 unit, 175 integration, 40 end to end), none skipped.
- Without the repair but with the new test, joined with main, on a hosted machine on 27 December 2026: 11 of 12 cases of the test file pass and exactly one fails. With it, there and on the Mac mini: all 715 cases of the 18 named files pass (673 unit, 29 integration, 13 end to end), none skipped.

## 6b. Operator-surface quality

First the request with its button, then the question with its answers, then the rest. The version has no screen. The Pace card looks as before; only the number of promises changes.

## 6c. Delight the user

Whoever sees the choices of a card also sees what is being asked, and the Pace card shows a number one can trust.

The pictures come from a real browser with invented content.

The waiting card as a tile. Phone:

Before: upgrades/side-effects/shots/a-card-shows-its-open-question/before-tile-390.png
After: upgrades/side-effects/shots/a-card-shows-its-open-question/after-tile-390.png

The same card opened:

Before: upgrades/side-effects/shots/a-card-shows-its-open-question/before-opened-390.png
After: upgrades/side-effects/shots/a-card-shows-its-open-question/after-opened-390.png

The waiting card as a tile. Computer:

Before: upgrades/side-effects/shots/a-card-shows-its-open-question/before-tile-1280.png
After: upgrades/side-effects/shots/a-card-shows-its-open-question/after-tile-1280.png

The same card opened:

Before: upgrades/side-effects/shots/a-card-shows-its-open-question/before-opened-1280.png
After: upgrades/side-effects/shots/a-card-shows-its-open-question/after-opened-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The question starts nothing. The version starts nothing. The count starts nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The question was already in the card the page receives; both views forgot it when the approval came first. The program already added optional columns in one place and already knew its own version. The older check left out only copies that name another machine as their origin; a copy written by the order pass names the machine that wrote it.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the card; one run for the version; one run for the count), every run completed; every point is answered in the member's record: One completed run on 27 December 2026 at 10:22 Pacific, 113 standards, two possible points, both answered in the record of the change., One completed run on 27 December 2026 at 09:43 Pacific, 113 standards, two possible points, both answered in the record of the change; its conclusion was made more careful, the code was not changed., One completed run on 27 December 2026, 113 standards, three possible points, all answered in the record of the change..

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/a-card-shows-its-open-question/before-tile-390.png, upgrades/side-effects/shots/a-card-shows-its-open-question/after-tile-390.png, upgrades/side-effects/shots/a-card-shows-its-open-question/before-opened-390.png, upgrades/side-effects/shots/a-card-shows-its-open-question/after-opened-390.png, upgrades/side-effects/shots/a-card-shows-its-open-question/before-tile-1280.png, upgrades/side-effects/shots/a-card-shows-its-open-question/after-tile-1280.png, upgrades/side-effects/shots/a-card-shows-its-open-question/before-opened-1280.png, upgrades/side-effects/shots/a-card-shows-its-open-question/after-opened-1280.png. Work board card before: the tile shows only the approval, and on the opened card “Approve”, “Linen” and “Gloss” stand in one row without a question. After: the tile shows the question and the link “Open card to answer”; on the opened card “Approve” has its own row and the question stands directly above “Linen” and “Gloss”. Nothing is cut off or overlaps at either width.

## Member: A card that waits for approval also shows its open question

- **Harm:** a card can need an approval and still have a separate question. The tile showed only the approval, and the opened card offered the answers without saying what they were answers to.
- **Smallest change:** the question is shown once on the tile and on the opened card, and on the opened card approval and answers have rows of their own.
- **Left out on purpose:** what approving and answering do, every card that has only one of the two, and cards that close a project, whose explanation already stands there.

### Summary of the change

work.js gets questionLine, which returns the question when an answer can be given and the same words are not already there. The tile and the opened card call it; a finished tile does not. approvalWithQuestion says whether a card has both; only then the opened card draws approval, answers and the rest in separate rows, and the tile gets the link, which opens the same card. A style rule gives the question on a tile the size of the other requests there.

### Decision-point inventory

One in the page: whether a card has both an approval and a question. It decides only the rows and the link.

### 1. Over-block

Nothing is held back by this change.

### 2. Under-block

If the request says the same as the question in slightly other words, both are shown.

### 3. Level-of-abstraction fit

Simplest sound route: the page that draws the card.

### Framework generality

the same on all frameworks. Only the dashboard changes.

### 4. Signal and authority

None. Nobody can approve or answer more or less than before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. Every step is decided by code.

### 5. Interactions

Cards that close a project keep their explanation as it is, because their request already gives the question.

### 6. External surfaces

The question and one link on the tile, and separate rows on the opened card of the Work board. No route, message or stored record changes.

### 6b. Operator-surface quality

A card can wait for an approval and carry a question at the same time. On such a card the opened view now has “Approve” in a row of its own, then the question directly above its answers, then “Not important”. The tile shows the question and a quiet link, “Open card to answer”. Every other card looks as before.

### 6c. Delight the user

Somebody who sees the choices “Linen” and “Gloss” also sees what is being asked.

1. Clear visual hierarchy: the request with its button, then the question with its answers, then the rest.
2. One obvious next action: the main button is the same as before. “Approve” no longer stands among the answers, where it looked like one of them.
3. Calm spacing and type: the question has the type of the other requests on the page.
4. No internal ids or raw formatting: the question is shown in its own words.
5. Polish matched across surfaces: phone and computer, tile and opened card show it in the same place.

The pictures use a made-up card in Chrome on 27 December 2026. They do not show a live dashboard or a physical phone.

Work board, the waiting card as a tile. Phone

- Before: upgrades/side-effects/shots/a-card-shows-its-open-question/before-tile-390.png

![Before: Work board, the waiting card as a tile. Phone](shots/a-card-shows-its-open-question/before-tile-390.png)

- After: upgrades/side-effects/shots/a-card-shows-its-open-question/after-tile-390.png

![After: Work board, the waiting card as a tile. Phone](shots/a-card-shows-its-open-question/after-tile-390.png)

Work board, the waiting card as a tile. Computer

- Before: upgrades/side-effects/shots/a-card-shows-its-open-question/before-tile-1280.png

![Before: Work board, the waiting card as a tile. Computer](shots/a-card-shows-its-open-question/before-tile-1280.png)

- After: upgrades/side-effects/shots/a-card-shows-its-open-question/after-tile-1280.png

![After: Work board, the waiting card as a tile. Computer](shots/a-card-shows-its-open-question/after-tile-1280.png)

The same card opened. Phone

- Before: upgrades/side-effects/shots/a-card-shows-its-open-question/before-opened-390.png

![Before: The same card opened. Phone](shots/a-card-shows-its-open-question/before-opened-390.png)

- After: upgrades/side-effects/shots/a-card-shows-its-open-question/after-opened-390.png

![After: The same card opened. Phone](shots/a-card-shows-its-open-question/after-opened-390.png)

The same card opened. Computer

- Before: upgrades/side-effects/shots/a-card-shows-its-open-question/before-opened-1280.png

![Before: The same card opened. Computer](shots/a-card-shows-its-open-question/before-opened-1280.png)

- After: upgrades/side-effects/shots/a-card-shows-its-open-question/after-opened-1280.png

![After: The same card opened. Computer](shots/a-card-shows-its-open-question/after-opened-1280.png)

### 7. Multi-machine posture

A card of another machine is drawn by the same page.

### 8. Rollback cost

Revert the commit and install. Nothing stored has changed.

### Conclusion

Nobody has to choose an answer without seeing the question. Nothing was measured for this record.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer.

### Evidence pointers

tests/unit/console-work-brief.test.ts. Nothing was measured for this record.

### Seen before

- **Searched:** the tile, the opened card and the “Needs you” list, which opens the same card.
- **Found:** both views choose their first button from the approval and forgot the question when the approval came first.
- **Differs:** no new view. The question is shown once: if the title or the request already says the same words, it is not repeated.

### Constitution check

One completed run, 113 standards, two possible points, both answered here. Neither changed the code.

- **Is a unit test with made-up pictures enough proof?** Not for the live page, and this record does not claim more. The cases drive the real page code with a made-up card, and the pictures come from the real page files in a browser. No card with both an approval and a question was open when the change was read, so the first real card of that kind is still to be looked at after installation.
- **Who may see the question and answer it?** Nobody new. The question was already part of the card that the page receives, and its answers were already shown. The change adds no field and no request. Who may open a card, approve it or answer it is decided by the server as before.

### Second-pass review

**Reviewer:** No Security Stalls. They did not build the change.

**Verdict:** PASS on the code, on 27 December 2026, after two corrections.

1. Only cards whose main button is “Approve” and that also have an answer change their rows. The order is “Approve”, then the question with its answers, then the rest. Every other card keeps its rows.
2. First correction: a finished card must not ask an old question again on its tile. It is shown only when the card is opened.
3. Second correction, from the review of the pictures: “Approve” stood in one row with the answers and looked like one of them. It now has its own row, and the tile links to the opened card.
4. The link on the tile opens the same view as the title.

**Pictures reviewed (Dashboard Makeover, 27 December 2026):** upgrades/side-effects/shots/a-card-shows-its-open-question/before-tile-390.png, upgrades/side-effects/shots/a-card-shows-its-open-question/after-tile-390.png, upgrades/side-effects/shots/a-card-shows-its-open-question/before-tile-1280.png, upgrades/side-effects/shots/a-card-shows-its-open-question/after-tile-1280.png, upgrades/side-effects/shots/a-card-shows-its-open-question/before-opened-390.png, upgrades/side-effects/shots/a-card-shows-its-open-question/after-opened-390.png, upgrades/side-effects/shots/a-card-shows-its-open-question/before-opened-1280.png and upgrades/side-effects/shots/a-card-shows-its-open-question/after-opened-1280.png. All eight were opened by the reviewer. The link stands under the question, and approval stands apart from both answers.

Tier 1. Runtime file: dashboard/console/work.js, dashboard/console/console.css. Test file: tests/unit/console-work-brief.test.ts.

- **Harm removed.** A card can need an approval and still have a separate question. The tile showed only the approval, and the opened card offered the answers without saying what they were answers to.
- **Smallest change.** The question is shown once on the tile and on the opened card, and on the opened card approval and answers have rows of their own.
- **Left out on purpose.** What approving and answering do, every card that has only one of the two, and cards that close a project, whose explanation already stands there.
- **Over-block and under-block.** A tile with a question gets taller, by the question and the link.
- **Failure.** If a card has no question, nothing is added and the card looks as before.
- **Does the server wait?** No. No request to the server is added.
- **Layer and authority.** None. Nobody can approve or answer more or less than before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A card of another machine is drawn by the same page.
- **External surfaces.** The question and one link on the tile, and separate rows on the opened card of the Work board. No route, message or stored record changes.
- **Rollback.** Revert the commit and install. Nothing stored has changed.
- LIVE: on with the installation

### Seen before

- **Searched:** the tile, the opened card and the “Needs you” list, which opens the same card.
- **Found:** both views choose their first button from the approval and forgot the question when the approval came first.
- **Differs:** no new view. The question is shown once: if the title or the request already says the same words, it is not repeated.

### Constitution check

One completed run, 113 standards, two possible points, both answered here. Neither changed the code.

- **Is a unit test with made-up pictures enough proof?** Not for the live page, and this record does not claim more. The cases drive the real page code with a made-up card, and the pictures come from the real page files in a browser. No card with both an approval and a question was open when the change was read, so the first real card of that kind is still to be looked at after installation.
- **Who may see the question and answer it?** Nobody new. The question was already part of the card that the page receives, and its answers were already shown. The change adds no field and no request. Who may open a card, approve it or answer it is decided by the server as before.

### Framework generality

the same on all frameworks. Only the dashboard changes.

## Member: A recorded model call names the program version that made it

- **Harm:** the instructions a model gets come with the program and change with its version. The record of a call did not name the version, so nobody could tell afterwards which instructions stood behind an answer.
- **Smallest change:** the record of model calls gets one more optional column with the version of the running program. It is filled for new model calls.
- **Left out on purpose:** old records stay as they are and carry no version. Ordinary events carry none. No text of a request or an answer is stored. No page shows the column yet.

### Summary of the change

FeatureMetricsLedger.ts adds the optional column in the list where the earlier ones stand, reads the version once when it opens and binds it for model rows only.

### Decision-point inventory

None. No text is read and no model is asked.

### 1. Over-block

None. Nothing is held or refused.

### 2. Under-block

Settings and files outside the program are not named. A call that never reaches the record has no version either.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that writes the record.

### Framework generality

The record is written at the one place through which every model call goes. It is the same for claude-code, codex-cli, gemini-cli and any other framework.

### 4. Signal and authority

None. It writes one more value into a record. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The column is added like the earlier optional ones. The count by model, the costs and the quality view read their own columns and are not changed.

### 6. External surfaces

None. No page and no message changes.

### 7. Multi-machine posture

Each machine writes the version of its own running program into its own record. Nothing is compared or sent between machines.

### 8. Rollback cost

Revert the commit. The column stays in the database, empty for new records, and disturbs no reader.

### Conclusion

In the tests, the record of a model call names the version of the program that asked. It has not been counted on a live agent yet. Nothing was counted. That the version was missing was read in the code and in the shape of the table.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The column is added once. A second opening leaves the table as it is; a case checks that.

### Evidence pointers

tests/unit/feature-metrics-account-id.test.ts. Nothing was counted. That the version was missing was read in the code and in the shape of the table.

### Seen before

- **Searched:** the record of model calls, its earlier columns and its readers, and earlier changes.
- **Found:** the program already adds optional columns in one place and already knows its own version.
- **Not a repeat:** main has no such column; two new cases show it.
- **Honest limit:** a version alone does not name the settings, files outside the program or local changes that also shape a request.

### Constitution check

One completed run, 113 standards, two possible points, answered here; the conclusion was made more careful, the code stays.

- **A missing version is not reported.** Right. If the database refuses the new column, or the version is unknown, no notice is sent. The record of the call itself is not lost, and the gap can be seen: the version is empty, and it is never filled in by a guess. The other columns that were added over time behave in the same way. A notice of its own would be a second mechanism for a field that nothing decides by yet. After the installation it is counted once whether new model calls carry a version; if they do not, that is a fault to repair.
- **Not shown on a live agent yet.** Right, and the conclusion now says so. The first case sends a call through the real provider code and the real record with an invented answer, and reads the version back from the database. A call of an installed agent has not been looked at yet. That is the same count after the installation.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference on 27 December 2026.

**Verdict:** PASS on the code

1. The column is added like the others before it: only added, and it may be empty. If it cannot be added, the program asks whether the column is there and writes the row without it. The record of calls goes on either way.
2. The version is read once when the record opens, from the running program. An unknown one ("0.0.0") is stored as empty. Old rows stay empty; nothing is filled in afterwards.
3. Only model calls carry the version; all other kinds of rows stay empty.
4. There is no new reader, route or switch in the difference, and nothing decides by the version. The reader ran no tests.

Tier 1. Runtime file: src/monitoring/FeatureMetricsLedger.ts. Test file: tests/unit/feature-metrics-account-id.test.ts.

- **Harm removed.** The instructions a model gets come with the program and change with its version. The record of a call did not name the version, so nobody could tell afterwards which instructions stood behind an answer.
- **Smallest change.** The record of model calls gets one more optional column with the version of the running program. It is filled for new model calls.
- **Left out on purpose.** Old records stay as they are and carry no version. Ordinary events carry none. No text of a request or an answer is stored. No page shows the column yet.
- **Over-block and under-block.** Over-block: none. Under-block: none. The change decides nothing.
- **Failure.** If the database does not accept the new column, the record goes on without it and tries again the next time it is opened. An unknown version is left empty. A failed record never stops the call.
- **Does the server wait?** No.
- **Layer and authority.** None. It writes one more value into a record. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes the version of its own running program into its own record. Nothing is compared or sent between machines.
- **External surfaces.** None. No page and no message changes.
- **Rollback.** Revert the commit. The column stays in the database, empty for new records, and disturbs no reader.
- LIVE: on with the installation.

### Seen before

- **Searched:** the record of model calls, its earlier columns and its readers, and earlier changes.
- **Found:** the program already adds optional columns in one place and already knows its own version.
- **Not a repeat:** main has no such column; two new cases show it.
- **Honest limit:** a version alone does not name the settings, files outside the program or local changes that also shape a request.

### Constitution check

One completed run, 113 standards, two possible points, answered here; the conclusion was made more careful, the code stays.

- **A missing version is not reported.** Right. If the database refuses the new column, or the version is unknown, no notice is sent. The record of the call itself is not lost, and the gap can be seen: the version is empty, and it is never filled in by a guess. The other columns that were added over time behave in the same way. A notice of its own would be a second mechanism for a field that nothing decides by yet. After the installation it is counted once whether new model calls carry a version; if they do not, that is a fault to repair.
- **Not shown on a live agent yet.** Right, and the conclusion now says so. The first case sends a call through the real provider code and the real record with an invented answer, and reads the version back from the database. A call of an installed agent has not been looked at yet. That is the same count after the installation.

### Framework generality

The record is written at the one place through which every model call goes. It is the same for claude-code, codex-cli, gemini-cli and any other framework.

## Member: The Pace card does not count copies of orders as promises

- **Harm:** when one machine takes the lead over, it writes its own copy of every order it does not hold. The Pace card counted these copies as new promises. It said that hundreds a day came in on that machine and none got done.
- **Smallest change:** the count of promises leaves out a promise whose request begins with the words the order pass writes for such a copy. One condition.
- **Left out on purpose:** the copies themselves, the order pass, genuine orders, and how every other queue is counted.

### Summary of the change

commitmentsAdapter leaves out promises whose request begins with "Order adopted from ". The order pass writes these words for its copies. Tier 1.

### Decision-point inventory

The count is information. It starts no work, blocks nothing and gives no permission.

### 1. Over-block

None. Nothing is refused. A genuine promise whose request begins with exactly these words would not be counted; none is known.

### 2. Under-block

If the order pass ever writes other words for a copy, the copies would be counted again. If the first machine stays away, an order finished through its copy is missing among the finished ones.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that reads the promises for the count.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. No model is involved.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The order pass is untouched and still follows every copy. In the first hour after the installation the copies that are open now leave the count once as "gone", not as "done". Numbers already recorded leave the week by themselves.

### 6. External surfaces

The line for promises on the Pace card under Work and on the pace page of the phone app shows a smaller, true number.

### 7. Multi-machine posture

Each order is counted on the machine where it was given. After a change of the lead, an order that is finished through its copy counts as done only when the first machine learns of it.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A change of the lead no longer looks like a flood of new promises. On 27 December 2026 the installed card reported a large daily number of new promises and none done on a second machine. Nearly all of them were such copies, written on a single day.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored.

### Evidence pointers

tests/unit/queue-pace-adapters.test.ts. On 27 December 2026 the installed card reported a large daily number of new promises and none done on a second machine. Nearly all of them were such copies, written on a single day.

### Seen before

- **Searched:** the counting code, the order pass that writes the copies, the callers of the count, and what landed on these files.
- **Found:** the design already says that copies are never counted. The code kept that only for copies that name another machine as their origin.
- **Differs:** a copy written by the order pass names the machine that wrote it, so the older check let it through.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named three points.

- **The words are only a sign.** True: the condition goes by the first words of the request. They are written in one place only, by the order pass. A stricter form with a shared definition was tried. It touched the order code as well, for a number that is only information. The reviewer found the words enough. If they change one day, the number is too high again and nothing else happens. A genuine promise that begins with exactly these words would be missing in the number; none is known.
- **Orders finished through a copy while the first machine is away.** Such an order is missing among the finished ones until the first machine learns of it. Before this change the same order was counted twice as arrived. Each order is now counted once, and the order pass, not this card, makes sure that nothing is forgotten.
- **Live proof.** The case uses made-up promises, and the installed card showed only the fault. After installation the card is read once more on the machine that holds the copies. Until then this is not called finished.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** PASS on the code

- The copy carries no better mark than the words of its request, and a new mark would be missing on the copies that exist already.
- If those words change one day, only this number on the card is wrong again, and nothing else.
- Asked for in the text and stands there: in the first hour after the installation the copies that are open now leave the count once as "gone", not as "done".

Tier 1. Runtime file: src/monitoring/QueuePaceAdapters.ts. Test file: tests/unit/queue-pace-adapters.test.ts.

- **Harm removed.** When one machine takes the lead over, it writes its own copy of every order it does not hold. The Pace card counted these copies as new promises. It said that hundreds a day came in on that machine and none got done.
- **Smallest change.** The count of promises leaves out a promise whose request begins with the words the order pass writes for such a copy. One condition.
- **Left out on purpose.** The copies themselves, the order pass, genuine orders, and how every other queue is counted.
- **Over-block and under-block.** None known.
- **Failure.** A promise without a request text is counted, as before.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each order is counted on the machine where it was given. After a change of the lead, an order that is finished through its copy counts as done only when the first machine learns of it.
- **External surfaces.** The line for promises on the Pace card under Work and on the pace page of the phone app shows a smaller, true number.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation.

### Seen before

- **Searched:** the counting code, the order pass that writes the copies, the callers of the count, and what landed on these files.
- **Found:** the design already says that copies are never counted. The code kept that only for copies that name another machine as their origin.
- **Differs:** a copy written by the order pass names the machine that wrote it, so the older check let it through.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named three points.

- **The words are only a sign.** True: the condition goes by the first words of the request. They are written in one place only, by the order pass. A stricter form with a shared definition was tried. It touched the order code as well, for a number that is only information. The reviewer found the words enough. If they change one day, the number is too high again and nothing else happens. A genuine promise that begins with exactly these words would be missing in the number; none is known.
- **Orders finished through a copy while the first machine is away.** Such an order is missing among the finished ones until the first machine learns of it. Before this change the same order was counted twice as arrived. Each order is now counted once, and the order pass, not this card, makes sure that nothing is forgotten.
- **Live proof.** The case uses made-up promises, and the installed card showed only the fault. After installation the card is read once more on the machine that holds the copies. Until then this is not called finished.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. No model is involved.
