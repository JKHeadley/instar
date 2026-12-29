# Side-Effects Review — Group: metrics pages count fairly, find a late link and count days in a row

**Version / slug:** `group-metrics-count-fairly-late-link-days-in-a-row`

**Change class:** correction — corrects: observed: on 28 December 2026 the overview of the project metrics counted projects that have no numbers yet among those that are not on course, a link to the metrics page that was delivered late stood unpinned in its conversation, and the page said Goal reached after one good day for a goal that has to be held for many days — surface: the metrics pages of the console, the pinned metrics link and the check of milestones

1. **Harm, one per member:** (1) The overview of the project metrics counted projects without any numbers as if they had fallen behind. A count that ended at midnight was called measured today, although it belongs to the day before. (2) When Telegram had no sending capacity, the message with the link was delivered a little later. The pin step had already recorded a failure, so the link was never pinned. A daily number was looked for only once a day, and a paused project lost its page although its pinned link was still there. (3) Many goals must be held for a while. The page knew only the newest value, so one good day read Goal reached, and a milestone for the second good week in a row was reached by the first one.
2. **Smallest change:** (1) The page puts each project in exactly one group and shows the groups as one bar with words. A count that ends at midnight names its day. Value, goal and time stand above the picture. An optional day says when the first number is expected. LIVE: on with the installation. (2) Before anything else the pin step looks for the message it already sent, records it and lets the usual step pin it. A number is looked for at least every six hours. A paused project keeps its page and its last numbers and is not measured. LIVE: on with the installation. (3) A number can say how many days or weeks in a row it needs. The row is worked out from the readings the server keeps anyway. LIVE: on with the installation; a project switches it on for a number by naming its row.
3. **Left out:** (1) Every colour, goal and number, the order of the cards, and the one-line summary in the project list. (2) What is sent, when a link is sent again after a day, and who may read a project. (3) Every number without a row looks and counts as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The metrics overview no longer counts projects without numbers as if they had fallen behind | group-metrics-count-fairly-late-link-days-in-a-row.md | upgrades/side-effects/metrics-count-fairly-late-link-days-in-a-row.eli16.md |
| A link to the metrics page that Telegram delivered late is found and pinned, without a second message | group-metrics-count-fairly-late-link-days-in-a-row.md | upgrades/side-effects/metrics-count-fairly-late-link-days-in-a-row.eli16.md |
| A goal that must be held for days or weeks shows its row, and is reached only when the row is complete | group-metrics-count-fairly-late-link-days-in-a-row.md | upgrades/side-effects/metrics-count-fairly-late-link-days-in-a-row.eli16.md |

The second member stands on the first, and the third on the second; they change ten files of the metrics one after the other, among them the test of the whole way, `tests/e2e/project-metrics-alive.test.ts`. The joined run tests all three together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one counts projects without numbers apart, one finds and pins a link that Telegram delivered late, and one counts how long a goal is held, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the page a revert does. For the late link a revert does. For the row a revert does; the field in a definition is then ignored.

## Side-effects questions

1. **Over-block:** None. Nothing is refused. A day in a step that is no day, or that names a step that does not exist, refuses the definition and says why. A row that cannot be read refuses the definition and says why; a missing day ends a row even if it would have been good.
2. **Under-block:** A day that cannot be read is not shown and is not reported either. The message is found only when one machine holds both the lease and the conversation; otherwise the link stays unpinned, as today. A complete row stays marked only as long as its days or weeks are among the readings that are kept.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No decision is touched. The agent pins only its own message, in a conversation where the link was attached before. The row is worked out from readings the server took itself. See docs/signal-vs-authority.md.
5. **Interactions:** All three belong to the metrics of a project: each is built on the one before it and was tested on it. A state the page does not know goes into the group not known yet, never into a good one. The record of the step is shared, so two machines cannot both pin the link. A milestone waits for its row, and the headline follows the newest value.
6. **External surfaces:** The metrics pages of the console and one optional field in the definition of a project; The pinned link in the Telegram conversation of a project, the metrics page of a paused project, and one optional field in the definition file; The metrics page of a project shows the row, and the definition file takes one more optional field.
7. **Multi-machine posture:** A machine on an older version passes the new day on without reading it. Only the machine that holds the lease and the conversation looks for a held link. The machine that measures a project works the row out and sends it with the numbers.
8. **Rollback cost:** revert the commit, or one member's files. The page counts as before; the optional day is ignored. Such links stay unpinned again; a link that was pinned stays pinned. A goal counts after one good day again, and the readings stay.

## Framework generality

The page reads stored numbers, whatever engine runs a session. The server pins the link and runs the measuring programs, for every engine. The server works the row out from stored readings, whatever engine runs a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The metrics page, on 28 December 2026: exactly the five planned cases fail without the change, and all pass with it.
- The late metrics link, on 28 December 2026: exactly the seven planned cases fail without the change, and all pass with it.
- The days in a row, on 28 December 2026: exactly the four planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

The overview has one bar with words, and a project page shows value, goal and day above the picture. The page of a paused project opens again. The page of such a project shows its row as beads and says why it began again.

## 6c. Delight the user

A page of numbers says at first sight what is reached and what is still being held.

The pictures come from a real browser with invented content.

All projects, 390 points wide:

- Before: upgrades/side-effects/shots/metrics-first-look/before-overview-390.png
- After: upgrades/side-effects/shots/metrics-first-look/after-overview-390.png

All projects, 1280 points wide:

- Before: upgrades/side-effects/shots/metrics-first-look/before-overview-1280.png
- After: upgrades/side-effects/shots/metrics-first-look/after-overview-1280.png

A project with a measured number, 390 points wide:

- Before: upgrades/side-effects/shots/metrics-first-look/before-number-390.png
- After: upgrades/side-effects/shots/metrics-first-look/after-number-390.png

A project with a measured number, 1280 points wide:

- Before: upgrades/side-effects/shots/metrics-first-look/before-number-1280.png
- After: upgrades/side-effects/shots/metrics-first-look/after-number-1280.png

A project measured on the way, 390 points wide:

- Before: upgrades/side-effects/shots/metrics-first-look/before-on-the-way-390.png
- After: upgrades/side-effects/shots/metrics-first-look/after-on-the-way-390.png

A project measured on the way, 1280 points wide:

- Before: upgrades/side-effects/shots/metrics-first-look/before-on-the-way-1280.png
- After: upgrades/side-effects/shots/metrics-first-look/after-on-the-way-1280.png

A project without a number yet, 390 points wide:

- Before: upgrades/side-effects/shots/metrics-first-look/before-waiting-390.png
- After: upgrades/side-effects/shots/metrics-first-look/after-waiting-390.png

A project without a number yet, 1280 points wide:

- Before: upgrades/side-effects/shots/metrics-first-look/before-waiting-1280.png
- After: upgrades/side-effects/shots/metrics-first-look/after-waiting-1280.png

A project whose computer does not answer, 390 points wide:

- Before: upgrades/side-effects/shots/metrics-first-look/before-no-answer-390.png
- After: upgrades/side-effects/shots/metrics-first-look/after-no-answer-390.png

A project whose computer does not answer, 1280 points wide:

- Before: upgrades/side-effects/shots/metrics-first-look/before-no-answer-1280.png
- After: upgrades/side-effects/shots/metrics-first-look/after-no-answer-1280.png

A row on the way, 390 points wide:

- Before: upgrades/side-effects/shots/days-in-a-row/before-on-the-way-390.png
- After: upgrades/side-effects/shots/days-in-a-row/after-on-the-way-390.png

A row on the way, 1280 points wide:

- Before: upgrades/side-effects/shots/days-in-a-row/before-on-the-way-1280.png
- After: upgrades/side-effects/shots/days-in-a-row/after-on-the-way-1280.png

A row that began again after a week nobody measured, 390 points wide:

- Before: upgrades/side-effects/shots/days-in-a-row/before-gap-390.png
- After: upgrades/side-effects/shots/days-in-a-row/after-gap-390.png

A row that began again after a week nobody measured, 1280 points wide:

- Before: upgrades/side-effects/shots/days-in-a-row/before-gap-1280.png
- After: upgrades/side-effects/shots/days-in-a-row/after-gap-1280.png

A complete row, 390 points wide:

- Before: upgrades/side-effects/shots/days-in-a-row/before-complete-390.png
- After: upgrades/side-effects/shots/days-in-a-row/after-complete-390.png

A complete row, 1280 points wide:

- Before: upgrades/side-effects/shots/days-in-a-row/before-complete-1280.png
- After: upgrades/side-effects/shots/days-in-a-row/after-complete-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats; no request is added. A number is looked for every six hours at the latest. No request is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The overview divided by all projects, whatever their state. The pin that exists sends a link again after a day; this one sends nothing. The change before it gave a step its day; this one says for how long a value must hold.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the metrics page; one run for the late metrics link; one run for the days in a row), every run completed; every point is answered in the member's record: One completed run for the metrics page on 28 December 2026, 113 standards and two points, all are answered in its record, One completed run for the late metrics link on 28 December 2026 with six possible points, all are answered in its record, One completed run for the days in a row on 28 December 2026 with four possible points, all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/metrics-first-look/before-overview-390.png, upgrades/side-effects/shots/metrics-first-look/after-overview-390.png, upgrades/side-effects/shots/metrics-first-look/before-overview-1280.png, upgrades/side-effects/shots/metrics-first-look/after-overview-1280.png, upgrades/side-effects/shots/metrics-first-look/before-number-390.png, upgrades/side-effects/shots/metrics-first-look/after-number-390.png, upgrades/side-effects/shots/metrics-first-look/before-number-1280.png, upgrades/side-effects/shots/metrics-first-look/after-number-1280.png, upgrades/side-effects/shots/metrics-first-look/before-on-the-way-390.png, upgrades/side-effects/shots/metrics-first-look/after-on-the-way-390.png, upgrades/side-effects/shots/metrics-first-look/before-on-the-way-1280.png, upgrades/side-effects/shots/metrics-first-look/after-on-the-way-1280.png, upgrades/side-effects/shots/metrics-first-look/before-waiting-390.png, upgrades/side-effects/shots/metrics-first-look/after-waiting-390.png, upgrades/side-effects/shots/metrics-first-look/before-waiting-1280.png, upgrades/side-effects/shots/metrics-first-look/after-waiting-1280.png, upgrades/side-effects/shots/metrics-first-look/before-no-answer-390.png, upgrades/side-effects/shots/metrics-first-look/after-no-answer-390.png, upgrades/side-effects/shots/metrics-first-look/before-no-answer-1280.png, upgrades/side-effects/shots/metrics-first-look/after-no-answer-1280.png, upgrades/side-effects/shots/days-in-a-row/before-on-the-way-390.png, upgrades/side-effects/shots/days-in-a-row/after-on-the-way-390.png, upgrades/side-effects/shots/days-in-a-row/before-on-the-way-1280.png, upgrades/side-effects/shots/days-in-a-row/after-on-the-way-1280.png, upgrades/side-effects/shots/days-in-a-row/before-gap-390.png, upgrades/side-effects/shots/days-in-a-row/after-gap-390.png, upgrades/side-effects/shots/days-in-a-row/before-gap-1280.png, upgrades/side-effects/shots/days-in-a-row/after-gap-1280.png, upgrades/side-effects/shots/days-in-a-row/before-complete-390.png, upgrades/side-effects/shots/days-in-a-row/after-complete-390.png, upgrades/side-effects/shots/days-in-a-row/before-complete-1280.png, upgrades/side-effects/shots/days-in-a-row/after-complete-1280.png. Before, the overview said 1 of 7 on course; now it says 1 on course, and one bar with words shows all seven projects in five groups. The number counted up to midnight names 27 December. A project without a number names the day of its first one, and a computer that does not answer is named as the reason. Nothing is cut off at either width. Before, all three pages said Goal reached after good days alone. Now the first says Day 4 of 14 in a row with four full beads and names the day after which the row began again, the second says Week 1 of 4 in a row and calls the week before not measured, and the third says Held for 14 days in a row with all beads full. Nothing is cut off at either width.

## Member: The metrics page counts projects without numbers apart

- **Harm:** The overview said how many of all projects are on course. A project without any numbers made that look worse, as if it had fallen behind. A number counted up to midnight stood there as measured today at 12:00 AM, although the day it counts is the day before. On the phone the way to the picture led past other text, and a project without a value said several times that nothing is measured.
- **Smallest change:** the page counts each project in exactly one group and shows the groups as one bar with words. A number that ends at midnight names the day it counts. Value, goal and time stand in one line above the picture. An optional day, firstOn, says when the first number is expected.
- **Left out on purpose:** every colour, goal and number, and the order of the cards. Which number decides a project is unchanged. The one-line summary in the project list is unchanged. No route and no file is added.

### Summary of the change

project-metrics-model.js: groups() puts each project into one group, takenText() names the day of a midnight count, firstText() the day of the first number. project-metrics.js: the bar with its words in the overview, one line with value, goal and time above the picture, the goals after it. nav-model.js: the metrics page belongs to Work. ProjectMetrics.ts: the optional field firstOn.

### Decision-point inventory

None. The colours come from the server as before, and the page only counts them.

### 1. Over-block

Nothing is refused by this change.

### 2. Under-block

A project that named its numbers and never measured them stands in the group "not known yet", together with one whose machine is silent. The words do not tell the two apart; the card of the project does.

### 3. Level-of-abstraction fit

Simplest sound route: the page, because the server sends state and colour of every project already.

### Framework generality

No framework difference. The page reads stored numbers; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. Who may read the numbers is decided by the same routes as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The summary in the project list and the steps of a milestone read neither the new words nor firstOn. The marked menu entry changes only for the metrics page.

### 6. External surfaces

The metrics pages of the console and the menu entry that is marked while they are open. The definition file of a project may hold one more optional field, firstOn.

### 6b. Operator-surface quality

The overview answers first how many projects there are and how many of them are on course. The bar shows every group with its colour, and each group is also said in words, so nobody has to tell colours apart. On the page of a project the headline comes first, then value, goal and day, then the picture.

### 6c. Delight the user

1. Clear visual hierarchy: one large sentence, one bar, then the cards. On a project page the picture comes before the explanations.
2. One obvious next action: tapping a card opens the project, as before.
3. Calm spacing and type: the same sizes and distances as the rest of the console.
4. No internal ids or raw formatting: none is shown.
5. Polish matched across surfaces: phone and computer show the same words in the same order.

The pictures show the real page files with invented projects in Chrome on 28 December 2026. They do not show a live dashboard or a physical phone.

All projects. Phone

- Before: upgrades/side-effects/shots/metrics-first-look/before-overview-390.png

![Before: All projects. Phone](shots/metrics-first-look/before-overview-390.png)

- After: upgrades/side-effects/shots/metrics-first-look/after-overview-390.png

![After: All projects. Phone](shots/metrics-first-look/after-overview-390.png)

All projects. Computer

- Before: upgrades/side-effects/shots/metrics-first-look/before-overview-1280.png

![Before: All projects. Computer](shots/metrics-first-look/before-overview-1280.png)

- After: upgrades/side-effects/shots/metrics-first-look/after-overview-1280.png

![After: All projects. Computer](shots/metrics-first-look/after-overview-1280.png)

A project with a measured number. Phone

- Before: upgrades/side-effects/shots/metrics-first-look/before-number-390.png

![Before: A project with a measured number. Phone](shots/metrics-first-look/before-number-390.png)

- After: upgrades/side-effects/shots/metrics-first-look/after-number-390.png

![After: A project with a measured number. Phone](shots/metrics-first-look/after-number-390.png)

A project with a measured number. Computer

- Before: upgrades/side-effects/shots/metrics-first-look/before-number-1280.png

![Before: A project with a measured number. Computer](shots/metrics-first-look/before-number-1280.png)

- After: upgrades/side-effects/shots/metrics-first-look/after-number-1280.png

![After: A project with a measured number. Computer](shots/metrics-first-look/after-number-1280.png)

A project whose result has no number yet, and another number on the way there. Phone

- Before: upgrades/side-effects/shots/metrics-first-look/before-on-the-way-390.png

![Before: A project whose result has no number yet, and another number on the way there. Phone](shots/metrics-first-look/before-on-the-way-390.png)

- After: upgrades/side-effects/shots/metrics-first-look/after-on-the-way-390.png

![After: A project whose result has no number yet, and another number on the way there. Phone](shots/metrics-first-look/after-on-the-way-390.png)

A project whose result has no number yet, and another number on the way there. Computer

- Before: upgrades/side-effects/shots/metrics-first-look/before-on-the-way-1280.png

![Before: A project whose result has no number yet, and another number on the way there. Computer](shots/metrics-first-look/before-on-the-way-1280.png)

- After: upgrades/side-effects/shots/metrics-first-look/after-on-the-way-1280.png

![After: A project whose result has no number yet, and another number on the way there. Computer](shots/metrics-first-look/after-on-the-way-1280.png)

A project that has named its numbers and waits for the first one. Phone

- Before: upgrades/side-effects/shots/metrics-first-look/before-waiting-390.png

![Before: A project that has named its numbers and waits for the first one. Phone](shots/metrics-first-look/before-waiting-390.png)

- After: upgrades/side-effects/shots/metrics-first-look/after-waiting-390.png

![After: A project that has named its numbers and waits for the first one. Phone](shots/metrics-first-look/after-waiting-390.png)

A project that has named its numbers and waits for the first one. Computer

- Before: upgrades/side-effects/shots/metrics-first-look/before-waiting-1280.png

![Before: A project that has named its numbers and waits for the first one. Computer](shots/metrics-first-look/before-waiting-1280.png)

- After: upgrades/side-effects/shots/metrics-first-look/after-waiting-1280.png

![After: A project that has named its numbers and waits for the first one. Computer](shots/metrics-first-look/after-waiting-1280.png)

A project whose measuring machine does not answer. Phone

- Before: upgrades/side-effects/shots/metrics-first-look/before-no-answer-390.png

![Before: A project whose measuring machine does not answer. Phone](shots/metrics-first-look/before-no-answer-390.png)

- After: upgrades/side-effects/shots/metrics-first-look/after-no-answer-390.png

![After: A project whose measuring machine does not answer. Phone](shots/metrics-first-look/after-no-answer-390.png)

A project whose measuring machine does not answer. Computer

- Before: upgrades/side-effects/shots/metrics-first-look/before-no-answer-1280.png

![Before: A project whose measuring machine does not answer. Computer](shots/metrics-first-look/before-no-answer-1280.png)

- After: upgrades/side-effects/shots/metrics-first-look/after-no-answer-1280.png

![After: A project whose measuring machine does not answer. Computer](shots/metrics-first-look/after-no-answer-1280.png)

### 7. Multi-machine posture

A machine on an older version passes the new day on without reading it. The page shows it only when it can be read as a day. A project measured on a machine that does not answer keeps its own words.

### 8. Rollback cost

Revert the commit. A firstOn that stands in a definition is then ignored, as any unknown field.

### Conclusion

The overview no longer counts an unmeasured project as one that fell behind, and every number names its day. The page asks the server exactly as often as before. The groups are counted from the answer that is there already.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop is opened. The day of the first number leaves the page by itself when the first value is there.

### Evidence pointers

tests/unit/ProjectMetrics.test.ts, tests/unit/project-metrics-model.test.ts, tests/unit/console-nav-model.test.ts. The page asks the server exactly as often as before. The groups are counted from the answer that is there already.

### Seen before

- **Searched:** every place that reads the state of a project, every use of the older date field goalFrom, the tests that name the old words, and the tests for the door of a page.
- **Found:** the overview divided by all projects, whatever their state. The state "not-measured-yet" was in the answer of the server already; the page did not use it. The menu put the metrics under Agent, because only the board counted as Work.
- **Not a repeat:** the changes before this one built the page and its colours. This one changes only its words, its order and one bar.
- **Honest limit:** the pictures use invented projects. To be looked at after the installation: the overview on a phone, where every project must be in exactly one group.

### Constitution check

One completed run on the final record on 28 December 2026 at 14:49 Pacific, 113 standards, two possible points. Earlier runs raised two more, answered here as well, and found that the headline divided by projects nobody had measured; it no longer divides by anything.

- **Projects that named numbers and never measured them (Verify the State, Not Its Symbol):** the headline now says two plain counts, how many projects there are and how many are on course. It gives no share, so an unmeasured project can neither raise nor lower one. In the bar such a project stands as "not known yet".
- **A headline stands before the bar (At a Glance):** it is three short words and was there before. The bar comes directly after it on the first screen of a phone and shows the state of all projects in colour. The explanations moved behind the picture and stay behind a tap.
- **The pictures show invented projects in a browser (Live-User-Channel Proof Before Done):** correct, and the record says so. They show the real page files. The live page can only be looked at after the installation. That look has an owner, the session that packed this change, and stands in the list of looks owed. Every project must then be in exactly one group.
- **A number stamped exactly at midnight (Verify the State, Not Its Symbol):** the page says "Counted through" and names the day before. That holds for a daily count and for a single look at that instant alike, because at midnight nothing of the new day has passed yet. One second later the page shows the time itself.

### Second-pass review

**Reviewer:** Dashboard Makeover, a session that did not write the change, read the full difference on 28 December 2026, and each later difference again.

**Verdict:** PASS

**Pictures reviewed (Dashboard Makeover, 28 December 2026):** all 20 opened, good at both widths: upgrades/side-effects/shots/metrics-first-look/before-overview-390.png, upgrades/side-effects/shots/metrics-first-look/before-overview-1280.png, upgrades/side-effects/shots/metrics-first-look/after-overview-390.png, upgrades/side-effects/shots/metrics-first-look/after-overview-1280.png, upgrades/side-effects/shots/metrics-first-look/before-waiting-390.png, upgrades/side-effects/shots/metrics-first-look/before-waiting-1280.png, upgrades/side-effects/shots/metrics-first-look/after-waiting-390.png, upgrades/side-effects/shots/metrics-first-look/after-waiting-1280.png, upgrades/side-effects/shots/metrics-first-look/before-on-the-way-390.png, upgrades/side-effects/shots/metrics-first-look/before-on-the-way-1280.png, upgrades/side-effects/shots/metrics-first-look/after-on-the-way-390.png, upgrades/side-effects/shots/metrics-first-look/after-on-the-way-1280.png, upgrades/side-effects/shots/metrics-first-look/before-no-answer-390.png, upgrades/side-effects/shots/metrics-first-look/before-no-answer-1280.png, upgrades/side-effects/shots/metrics-first-look/after-no-answer-390.png, upgrades/side-effects/shots/metrics-first-look/after-no-answer-1280.png, upgrades/side-effects/shots/metrics-first-look/before-number-390.png, upgrades/side-effects/shots/metrics-first-look/before-number-1280.png, upgrades/side-effects/shots/metrics-first-look/after-number-390.png, upgrades/side-effects/shots/metrics-first-look/after-number-1280.png.

1. Every project stands in exactly one group, and one without numbers is never shown as off its goal.
2. The first reading found three points, all repaired before this verdict. A day that does not exist came out as the next real one. A number taken half a minute after midnight lost its time. And the headline said that projects "have numbers" when they had only named them; it now says how many projects there are and how many are on course.
3. The second reading found one more: a day with text behind it, or a short form of a date, was read as a day. Now only a real day in the full form counts, and everything else stays hidden.
4. A number from midnight is named after the day it belongs to and never called today.
5. When a first number is expected is said only while there is none.
6. To be looked at after the installation: the overview on a phone, with every project in exactly one group.

Tier 1. Runtime file: dashboard/console/project-metrics-model.js, dashboard/console/project-metrics.js, dashboard/console/nav-model.js, dashboard/console/console.css, src/core/ProjectMetrics.ts, src/data/awareness/project-metrics.md. Test file: tests/unit/ProjectMetrics.test.ts, tests/unit/project-metrics-model.test.ts, tests/unit/console-nav-model.test.ts.

- **Harm removed.** The overview said how many of all projects are on course. A project without any numbers made that look worse, as if it had fallen behind. A number counted up to midnight stood there as measured today at 12:00 AM, although the day it counts is the day before. On the phone the way to the picture led past other text, and a project without a value said several times that nothing is measured.
- **Smallest change.** The page counts each project in exactly one group and shows the groups as one bar with words. A number that ends at midnight names the day it counts. Value, goal and time stand in one line above the picture. An optional day, firstOn, says when the first number is expected.
- **Left out on purpose.** Every colour, goal and number, and the order of the cards. Which number decides a project is unchanged. The one-line summary in the project list is unchanged. No route and no file is added.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a day that cannot be read is not shown and is not reported either.
- **Failure.** A state or colour the page does not know goes into "not known yet", never into a good group. A day that cannot be read leaves the line out.
- **Does the server wait?** None. No request is added.
- **Layer and authority.** None is added. Who may read the numbers is decided by the same routes as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A machine on an older version passes the new day on without reading it. The page shows it only when it can be read as a day. A project measured on a machine that does not answer keeps its own words.
- **External surfaces.** The metrics pages of the console and the menu entry that is marked while they are open. The definition file of a project may hold one more optional field, firstOn.
- **Rollback.** Revert the commit. A firstOn that stands in a definition is then ignored, as any unknown field.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that reads the state of a project, every use of the older date field goalFrom, the tests that name the old words, and the tests for the door of a page.
- **Found:** the overview divided by all projects, whatever their state. The state "not-measured-yet" was in the answer of the server already; the page did not use it. The menu put the metrics under Agent, because only the board counted as Work.
- **Not a repeat:** the changes before this one built the page and its colours. This one changes only its words, its order and one bar.
- **Honest limit:** the pictures use invented projects. To be looked at after the installation: the overview on a phone, where every project must be in exactly one group.

### Constitution check

One completed run on the final record on 28 December 2026 at 14:49 Pacific, 113 standards, two possible points. Earlier runs raised two more, answered here as well, and found that the headline divided by projects nobody had measured; it no longer divides by anything.

- **Projects that named numbers and never measured them (Verify the State, Not Its Symbol):** the headline now says two plain counts, how many projects there are and how many are on course. It gives no share, so an unmeasured project can neither raise nor lower one. In the bar such a project stands as "not known yet".
- **A headline stands before the bar (At a Glance):** it is three short words and was there before. The bar comes directly after it on the first screen of a phone and shows the state of all projects in colour. The explanations moved behind the picture and stay behind a tap.
- **The pictures show invented projects in a browser (Live-User-Channel Proof Before Done):** correct, and the record says so. They show the real page files. The live page can only be looked at after the installation. That look has an owner, the session that packed this change, and stands in the list of looks owed. Every project must then be in exactly one group.
- **A number stamped exactly at midnight (Verify the State, Not Its Symbol):** the page says "Counted through" and names the day before. That holds for a daily count and for a single look at that instant alike, because at midnight nothing of the new day has passed yet. One second later the page shows the time itself.

### Framework generality

No framework difference. The page reads stored numbers; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

## Member: A metrics link that was delivered late is found and pinned

- **Harm:** When Telegram had no sending capacity, the link message waited and was delivered a little later by the recovery of the sender. The pin step had already recorded a failure, so the message stood in the conversation and was never pinned. A number that counts for two days was looked for only once a day. A paused project lost its page, although its pinned link was still there.
- **Smallest change:** before anything else the pin step looks for the message it already sent, records it and lets the usual step pin it. A number is looked for at least every six hours. A paused project keeps its page and its last numbers and is not measured. A step may name its day in the file.
- **Left out on purpose:** what is sent and when a link is sent again after a day. Who may read a project is unchanged. No link is unpinned by this change. A project without the new field stepDays is judged as before.

### Summary of the change

ProjectAppsRuntime.ts: adoptHeld() finds a link message that was held and delivered later and records it as posted, or as pinned when it is. server.ts: findSent() looks in the message history for our own message with exactly this text. ProjectMetricsService.ts: at least one look every six hours, no program for a paused project, a day per step. workProjectsRoutes.ts: a paused project stays in the list of pages, marked as paused.

### Decision-point inventory

None. The text is compared exactly.

### 1. Over-block

A definition with a wrong stepDays is refused as a whole, as with every other field of a step.

### 2. Under-block

A held link whose conversation lies on another machine than the lease is not found and stays unpinned, as today.

### 3. Level-of-abstraction fit

Simplest sound route: the pin step, because it alone knows that its last try failed and for which reason.

### Framework generality

No framework difference. The server pins the link and runs the measuring programs; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. The agent pins only its own message, in a conversation where the link was attached before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The daily second try stands after the search and is not reached when the message is found. The overview, the list of work and the counts leave a paused project out as before.

### 6. External surfaces

The pinned link in a Telegram conversation of a project, the metrics page of a paused project, and one optional field, stepDays, in the definition file.

### 7. Multi-machine posture

Only the machine that holds the lease and the conversation looks for a held link. Two machines cannot both pin it, because the record of the step is shared and the second one finds it already made.

### 8. Rollback cost

Revert the commit. A link that was pinned stays pinned and its record stays valid. A stepDays in a definition is then ignored.

### Conclusion

A link that arrived late is pinned without a second message, a daily number is there in the morning, and a paused project keeps its page. The search reads the last thousand messages of one conversation from memory, only after a step failed because the message was held, and once per new reading of that project. A measuring program runs at least four times a day.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The search ends when the link is found or a person asks for a new link. Until then it runs only together with a new reading, a few times a day, in memory and without sending. A held link is never sent again by this step.

### Evidence pointers

tests/unit/ProjectAppsRuntime.test.ts, tests/unit/ProjectMetrics.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/work-projects-read.test.ts. The search reads the last thousand messages of one conversation from memory, only after a step failed because the message was held, and once per new reading of that project. A measuring program runs at least four times a day.

### Seen before

- **Searched:** every reason a pin step can record, every way the sender writes a later delivered message into the history, every reader of the list of projects with a metrics page, and the tests that expect a paused project to be missing.
- **Found:** the recovery writes the original text into the message history, without the footer. The note that a message comes late stands in front only for replies written by a session. So the exact text of the link finds its message.
- **Not a repeat:** the change that built the pin sends the link again after a day for other reasons. This one sends nothing.
- **Honest limit:** the message is found only when one machine holds both the lease and the conversation, because each machine has its own history. It is not found either when the public address changed between holding and delivery, because then the text is another one. In these cases the link stays unpinned, as today. To be looked at after the installation: a link that was held must be pinned once, with one message in the conversation.

### Constitution check

One completed run on 28 December 2026 at 13:04 Pacific, 113 standards, six possible points. After it the day of a step was corrected as the reviewer asked, and the limits were written out:

- **At least every six hours (Judgment Within Floors):** a safety limit against a late number, not a schedule. A project that wants to be measured more often sets a shorter time as before. A program that prints the same number again costs one short run.
- **The last thousand messages (Never Silently Cut the Data):** a held message is delivered minutes later and looked for with each new reading. When it is not found, nothing is concluded from that: no message is sent, and the link stays unpinned as today.
- **The exact text (Verify the State, Not Its Symbol):** the search takes only our own message, with this text, not older than ten minutes before the held step. The message number found there is what gets pinned.
- **Two machines (Cross-Machine Coherence):** a known limit, written in the paper. Where the lease and the conversation lie on two machines, the link stays unpinned, as today; nothing gets worse and nothing is pinned twice.
- **The search repeats (No Unbounded Loops):** it runs only together with a new reading of the project, a few times a day, reads from memory and sends nothing.
- **Not yet seen in a real conversation (Live-User-Channel Proof Before Done):** correct, and the record says so. A held message cannot be ordered. The first one after the installation is looked at by the session that packed this change; it stands in its list of looks.

### Second-pass review

**Reviewer:** Claude Builder Two, a session that did not write the change, read the full difference on 28 December 2026, and each later difference again.

**Verdict:** PASS

1. Exactly one pin, also after a restart: the message that was found is recorded as posted, and the step pins it by its number. If the server stops in between, the next start pins the same number.
2. Nothing is unpinned that a person pinned. Only numbers from our own records are ever unpinned, and a link that a person unpinned by hand is not pinned again.
3. Nothing is sent by this change. Finding a message only records it.
4. The first reading found one fault, repaired before this verdict: the date of a reached step could be a day on which one of its checks had failed. It is now the first moment at which the value and its checks held together.
5. A day the calendar does not have is refused as the day of a step.
6. Limits that stand in the record: a reached step keeps its day as long as the readings are kept; if the machine that holds the conversation is another one, or the public address changed between holding and delivery, nothing is found.
7. To be looked at after the installation: one held link, pinned once, with one message.

Tier 1. Runtime file: src/server/ProjectAppsRuntime.ts, src/commands/server.ts, src/server/ProjectMetricsService.ts, src/server/projectMetricsWiring.ts, src/server/workProjectsRoutes.ts, src/core/ProjectMetrics.ts, src/data/awareness/project-metrics.md. Test file: tests/unit/ProjectAppsRuntime.test.ts, tests/unit/ProjectMetrics.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/work-projects-read.test.ts.

- **Harm removed.** When Telegram had no sending capacity, the link message waited and was delivered a little later by the recovery of the sender. The pin step had already recorded a failure, so the message stood in the conversation and was never pinned. A number that counts for two days was looked for only once a day. A paused project lost its page, although its pinned link was still there.
- **Smallest change.** Before anything else the pin step looks for the message it already sent, records it and lets the usual step pin it. A number is looked for at least every six hours. A paused project keeps its page and its last numbers and is not measured. A step may name its day in the file.
- **Left out on purpose.** What is sent and when a link is sent again after a day. Who may read a project is unchanged. No link is unpinned by this change. A project without the new field stepDays is judged as before.
- **Over-block and under-block.** Over-block: a stepDays that is no day, or names a step that does not exist, refuses the definition and says why. Under-block: only messages from ten minutes before the held step or later are looked at, so an older link with the same text is never taken for it.
- **Failure.** If the history has no such message or the record cannot be written, nothing is pinned and the next reading tries again. If pinning fails, the usual step records it.
- **Does the server wait?** None. The search does not wait for the network.
- **Layer and authority.** None is added. The agent pins only its own message, in a conversation where the link was attached before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that holds the lease and the conversation looks for a held link. Two machines cannot both pin it, because the record of the step is shared and the second one finds it already made.
- **External surfaces.** The pinned link in a Telegram conversation of a project, the metrics page of a paused project, and one optional field, stepDays, in the definition file.
- **Rollback.** Revert the commit. A link that was pinned stays pinned and its record stays valid. A stepDays in a definition is then ignored.
- LIVE: on with the installation

### Seen before

- **Searched:** every reason a pin step can record, every way the sender writes a later delivered message into the history, every reader of the list of projects with a metrics page, and the tests that expect a paused project to be missing.
- **Found:** the recovery writes the original text into the message history, without the footer. The note that a message comes late stands in front only for replies written by a session. So the exact text of the link finds its message.
- **Not a repeat:** the change that built the pin sends the link again after a day for other reasons. This one sends nothing.
- **Honest limit:** the message is found only when one machine holds both the lease and the conversation, because each machine has its own history. It is not found either when the public address changed between holding and delivery, because then the text is another one. In these cases the link stays unpinned, as today. To be looked at after the installation: a link that was held must be pinned once, with one message in the conversation.

### Constitution check

One completed run on 28 December 2026 at 13:04 Pacific, 113 standards, six possible points. After it the day of a step was corrected as the reviewer asked, and the limits were written out:

- **At least every six hours (Judgment Within Floors):** a safety limit against a late number, not a schedule. A project that wants to be measured more often sets a shorter time as before. A program that prints the same number again costs one short run.
- **The last thousand messages (Never Silently Cut the Data):** a held message is delivered minutes later and looked for with each new reading. When it is not found, nothing is concluded from that: no message is sent, and the link stays unpinned as today.
- **The exact text (Verify the State, Not Its Symbol):** the search takes only our own message, with this text, not older than ten minutes before the held step. The message number found there is what gets pinned.
- **Two machines (Cross-Machine Coherence):** a known limit, written in the paper. Where the lease and the conversation lie on two machines, the link stays unpinned, as today; nothing gets worse and nothing is pinned twice.
- **The search repeats (No Unbounded Loops):** it runs only together with a new reading of the project, a few times a day, reads from memory and sends nothing.
- **Not yet seen in a real conversation (Live-User-Channel Proof Before Done):** correct, and the record says so. A held message cannot be ordered. The first one after the installation is looked at by the session that packed this change; it stands in its list of looks.

### Framework generality

No framework difference. The server pins the link and runs the measuring programs; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

## Member: A goal that must be held counts its days or weeks in a row

- **Harm:** Many goals must be held for a while. The page knew only the newest value, so one good day read "Goal reached". A milestone that stands for the second good week in a row was reached by the first one.
- **Smallest change:** a number can say how many days or weeks in a row it needs. The row is worked out from the readings the server keeps anyway. The page shows where the row stands and why it last began again, and a milestone waits for its row.
- **Left out on purpose:** every number without inARow, which looks and counts as before. What a reading is stays unchanged. One colour changes: after its due day a goal that must be held is amber, not green, until its row is complete.

### Summary of the change

ProjectMetricRuns.ts, new: judgeRun() counts finished days or weeks in a row from the stored readings and says what ended the last row. ProjectMetricMilestone.ts: a step on the goal itself, or one with its own number, is reached only when the row is long enough, and a changed rule changes the check. project-metrics.js: beads with one line of words. The guide says how to write the rule and how a project gets its page.

### Decision-point inventory

None. Days and values are compared, no text is judged.

### 1. Over-block

A definition with a wrong inARow is refused as a whole, so a goal that must be held never quietly counts after one day.

### 2. Under-block

A row that was complete once stays marked as held on the page when a later day misses the goal, until its days are older than what is kept.

### 3. Level-of-abstraction fit

Simplest sound route: the core of the metrics, because the page and the check of a milestone must come to the same answer.

### Framework generality

No framework difference. The server works the row out from stored readings; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. The row is worked out from readings the server took itself. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The checks of a project still decide its colour. A step with its own row needs both: the row and every check green now.

### 6. External surfaces

The metrics page of a project shows the row, and the definition file takes one more optional field, inARow. A program may add its finished weeks to its line.

### 6b. Operator-surface quality

The headline says where the row stands. The beads show the same at a glance: filled ones are held, empty ones are still to come. Why a row began again stands in one small line under them.

### 6c. Delight the user

1. Clear visual hierarchy: headline, value and goal, picture, then the row.
2. One obvious next action: none is needed.
3. Calm spacing and type: the sizes and distances of the page are kept, and the beads wrap on a phone.
4. No internal ids or raw formatting: none is shown.
5. Polish matched across surfaces: phone and computer show the same words and beads.

The pictures show the real page files with an invented project in Chrome on 28 December 2026. They do not show a live dashboard or a physical phone.

Four good days of fourteen. Phone

- Before: upgrades/side-effects/shots/days-in-a-row/before-on-the-way-390.png

![Before: Four good days of fourteen. Phone](shots/days-in-a-row/before-on-the-way-390.png)

- After: upgrades/side-effects/shots/days-in-a-row/after-on-the-way-390.png

![After: Four good days of fourteen. Phone](shots/days-in-a-row/after-on-the-way-390.png)

Four good days of fourteen. Computer

- Before: upgrades/side-effects/shots/days-in-a-row/before-on-the-way-1280.png

![Before: Four good days of fourteen. Computer](shots/days-in-a-row/before-on-the-way-1280.png)

- After: upgrades/side-effects/shots/days-in-a-row/after-on-the-way-1280.png

![After: Four good days of fourteen. Computer](shots/days-in-a-row/after-on-the-way-1280.png)

One good week of four, after a week without a measurement. Phone

- Before: upgrades/side-effects/shots/days-in-a-row/before-gap-390.png

![Before: One good week of four, after a week without a measurement. Phone](shots/days-in-a-row/before-gap-390.png)

- After: upgrades/side-effects/shots/days-in-a-row/after-gap-390.png

![After: One good week of four, after a week without a measurement. Phone](shots/days-in-a-row/after-gap-390.png)

One good week of four, after a week without a measurement. Computer

- Before: upgrades/side-effects/shots/days-in-a-row/before-gap-1280.png

![Before: One good week of four, after a week without a measurement. Computer](shots/days-in-a-row/before-gap-1280.png)

- After: upgrades/side-effects/shots/days-in-a-row/after-gap-1280.png

![After: One good week of four, after a week without a measurement. Computer](shots/days-in-a-row/after-gap-1280.png)

Fourteen days in a row are complete. Phone

- Before: upgrades/side-effects/shots/days-in-a-row/before-complete-390.png

![Before: Fourteen days in a row are complete. Phone](shots/days-in-a-row/before-complete-390.png)

- After: upgrades/side-effects/shots/days-in-a-row/after-complete-390.png

![After: Fourteen days in a row are complete. Phone](shots/days-in-a-row/after-complete-390.png)

Fourteen days in a row are complete. Computer

- Before: upgrades/side-effects/shots/days-in-a-row/before-complete-1280.png

![Before: Fourteen days in a row are complete. Computer](shots/days-in-a-row/before-complete-1280.png)

- After: upgrades/side-effects/shots/days-in-a-row/after-complete-1280.png

![After: Fourteen days in a row are complete. Computer](shots/days-in-a-row/after-complete-1280.png)

### 7. Multi-machine posture

The machine that measures a project works the row out and sends it with the numbers. A machine on an older version sends no row; the page then looks as before.

### 8. Rollback cost

Revert the commit. The readings stay as they are. An inARow in a definition is then ignored, and a goal counts after one good day again.

### Conclusion

A goal that must be held is reached when it was held, and until then the page says how far the row is. The row is worked out from readings in memory when the page is read. At most 60 days or weeks can be asked for.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop is opened. The row is worked out new at each reading of the page.

### Evidence pointers

tests/unit/ProjectMetricRuns.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/project-metrics-model.test.ts. The row is worked out from readings in memory when the page is read. At most 60 days or weeks can be asked for.

### Seen before

- **Searched:** every place that says a goal or a step is reached, what the server keeps of a reading, which day a count at midnight belongs to, and what a changed rule does to the check of a milestone.
- **Found:** the readings of 120 days are kept with their source time, so a row can be worked out each time and nobody has to keep a second counter. Weeks cannot be made from days, because only the project knows on which day its week ends.
- **Not a repeat:** the change before this one gave a step its day. This one says for how long a value must hold.
- **Honest limit:** a row that was complete once stays complete on the page, also when a later day misses the goal; the headline then follows the new value. That holds as long as its days are among the 120 days that are kept, or its weeks among the 60 a program reports; after that only a newer row counts. A day is one of the computer the server runs on, so on a server in another time zone it is not the day of the owner. To be looked at after the installation: the first real project with a row, on a phone.

### Constitution check

One completed run on the final record on 28 December 2026 at 16:38 Pacific, 113 standards, four possible points; three more below come from the runs before.

- **At most 60 (Judgment Within Floors):** a chosen limit that a page can still show as beads and that lies well inside the 120 days the server keeps. A longer goal is refused with a sentence that names the limit, never cut short.
- **60 weeks and 120 days (Verify the State, Not Its Symbol):** weeks do not come from the 120 days. The program of the project reports its finished weeks itself, up to 60 of them, and each newest line carries the whole list.
- **An older machine (Cross-Machine Coherence):** correct, a limit for the time until every machine has this version. The machine that measures decides; an older one refuses nothing and shows the goal as before.
- **Pictures with an invented project (Live-User-Channel Proof Before Done):** correct, and the record says so. They show the real page files. No real project has a row before this change is installed.
- **The look comes later (No Deferrals):** it has an owner, the session that packed this change, and it stands in the list of looks owed after the installation.
- **A completed row and what is kept (Verify the State, Not Its Symbol):** right, and the record is corrected. The row is worked out each time from the readings that are kept, on purpose, so that there is no second counter that could say something else. A row that is broken later stays marked only as long as its days or weeks are kept; the record says that now. A goal that still holds is not touched by this: its newest days are always there.
- **Whose days (Verify the State, Not Its Symbol):** the days are those of the computer the server runs on, and the record names it as a limit. A count taken at midnight tells about the day that has just ended. A project with other periods reports them itself, and then those count.

### Second-pass review

**Reviewer:** Claude Builder Two, a session that did not write the change, read the full difference on 28 December 2026, and each later difference again.

**Verdict:** PASS

**Pictures reviewed (Claude Builder Two, 28 December 2026):** all 12 opened, good: upgrades/side-effects/shots/days-in-a-row/before-complete-390.png, upgrades/side-effects/shots/days-in-a-row/before-complete-1280.png, upgrades/side-effects/shots/days-in-a-row/after-complete-390.png, upgrades/side-effects/shots/days-in-a-row/after-complete-1280.png, upgrades/side-effects/shots/days-in-a-row/before-gap-390.png, upgrades/side-effects/shots/days-in-a-row/before-gap-1280.png, upgrades/side-effects/shots/days-in-a-row/after-gap-390.png, upgrades/side-effects/shots/days-in-a-row/after-gap-1280.png, upgrades/side-effects/shots/days-in-a-row/before-on-the-way-390.png, upgrades/side-effects/shots/days-in-a-row/before-on-the-way-1280.png, upgrades/side-effects/shots/days-in-a-row/after-on-the-way-390.png, upgrades/side-effects/shots/days-in-a-row/after-on-the-way-1280.png.

1. The first reading stopped the change with three points, all repaired before this verdict. A milestone on the goal itself was reached by one good value; it now needs the whole row, in the answer and in the words of the rule. A step with its own day ignored the row; it now waits for it. And after the due day a goal was green without a complete row; it no longer is.
2. The three rules were also run once with invented numbers. A row that was complete keeps its day when it breaks later, so a reached step does not disappear.
3. Today is never counted. Two readings of one day count once, with the worse value. A missing day says "not measured". A number from midnight belongs to the day before.
4. A number without a row keeps its behaviour and its words.
5. A period that ends on a day the calendar does not have is left out and reads as not measured.
6. Limit that stands in the record: days are those of the machine the server runs on.
7. To be looked at after the installation: the first real project with a row, on a phone.

Tier 1. Runtime file: src/core/ProjectMetricRuns.ts, src/core/ProjectMetricMilestone.ts, src/core/ProjectMetrics.ts, src/server/ProjectMetricsService.ts, dashboard/console/project-metrics-model.js, dashboard/console/project-metrics.js, dashboard/console/console.css, src/data/awareness/project-metrics.md, src/data/awareness/project-apps.md. Test file: tests/unit/ProjectMetricRuns.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/project-metrics-model.test.ts.

- **Harm removed.** Many goals must be held for a while. The page knew only the newest value, so one good day read "Goal reached". A milestone that stands for the second good week in a row was reached by the first one.
- **Smallest change.** A number can say how many days or weeks in a row it needs. The row is worked out from the readings the server keeps anyway. The page shows where the row stands and why it last began again, and a milestone waits for its row.
- **Left out on purpose.** Every number without inARow, which looks and counts as before. What a reading is stays unchanged. One colour changes: after its due day a goal that must be held is amber, not green, until its row is complete.
- **Over-block and under-block.** Over-block: an inARow that cannot be read refuses the definition and says why. A missing day ends a row even if it would have been good. Under-block: the reader program reports its weeks itself, as it reports its number.
- **Failure.** When a row cannot be worked out, a milestone is not reached. A malformed week in the output of a program is left out and reads as not measured.
- **Does the server wait?** None. No request is added.
- **Layer and authority.** None is added. The row is worked out from readings the server took itself. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that measures a project works the row out and sends it with the numbers. A machine on an older version sends no row; the page then looks as before.
- **External surfaces.** The metrics page of a project shows the row, and the definition file takes one more optional field, inARow. A program may add its finished weeks to its line.
- **Rollback.** Revert the commit. The readings stay as they are. An inARow in a definition is then ignored, and a goal counts after one good day again.
- LIVE: on with the installation; a project switches it on for a number by naming inARow

### Seen before

- **Searched:** every place that says a goal or a step is reached, what the server keeps of a reading, which day a count at midnight belongs to, and what a changed rule does to the check of a milestone.
- **Found:** the readings of 120 days are kept with their source time, so a row can be worked out each time and nobody has to keep a second counter. Weeks cannot be made from days, because only the project knows on which day its week ends.
- **Not a repeat:** the change before this one gave a step its day. This one says for how long a value must hold.
- **Honest limit:** a row that was complete once stays complete on the page, also when a later day misses the goal; the headline then follows the new value. That holds as long as its days are among the 120 days that are kept, or its weeks among the 60 a program reports; after that only a newer row counts. A day is one of the computer the server runs on, so on a server in another time zone it is not the day of the owner. To be looked at after the installation: the first real project with a row, on a phone.

### Constitution check

One completed run on the final record on 28 December 2026 at 16:38 Pacific, 113 standards, four possible points; three more below come from the runs before.

- **At most 60 (Judgment Within Floors):** a chosen limit that a page can still show as beads and that lies well inside the 120 days the server keeps. A longer goal is refused with a sentence that names the limit, never cut short.
- **60 weeks and 120 days (Verify the State, Not Its Symbol):** weeks do not come from the 120 days. The program of the project reports its finished weeks itself, up to 60 of them, and each newest line carries the whole list.
- **An older machine (Cross-Machine Coherence):** correct, a limit for the time until every machine has this version. The machine that measures decides; an older one refuses nothing and shows the goal as before.
- **Pictures with an invented project (Live-User-Channel Proof Before Done):** correct, and the record says so. They show the real page files. No real project has a row before this change is installed.
- **The look comes later (No Deferrals):** it has an owner, the session that packed this change, and it stands in the list of looks owed after the installation.
- **A completed row and what is kept (Verify the State, Not Its Symbol):** right, and the record is corrected. The row is worked out each time from the readings that are kept, on purpose, so that there is no second counter that could say something else. A row that is broken later stays marked only as long as its days or weeks are kept; the record says that now. A goal that still holds is not touched by this: its newest days are always there.
- **Whose days (Verify the State, Not Its Symbol):** the days are those of the computer the server runs on, and the record names it as a limit. A count taken at midnight tells about the day that has just ended. A project with other periods reports them itself, and then those count.

### Framework generality

No framework difference. The server works the row out from stored readings; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.
