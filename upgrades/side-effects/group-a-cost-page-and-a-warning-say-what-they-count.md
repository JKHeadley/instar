# Side-Effects Review — Group: a cost page and a warning say what they count

**Version / slug:** `group-a-cost-page-and-a-warning-say-what-they-count`

**Change class:** correction — corrects: observed: on 25 December 2026 the start of the server warned about enabled jobs that lack grounding, and most of the named ones were direct scripts that never start a model; the three percentages under "What is measured" cover 30 days, but stood beside the total of the chosen day without a period; a row of the breakdown showed a dollar amount without saying that part of its tokens have no price and are not in it — surface: the log line "Grounding audit" at every start of the server and the coverage strip on "What thinking costs" and "Where the tokens went" on "What thinking costs"

1. **Harm, one per member:** (1) The warning about missing grounding at the start of the server was mostly about jobs that need none: on 25 December 2026 most of the named ones on one installation were direct scripts. Whoever follows the warning edits them for nothing, and the jobs that matter are lost in the list. (2) On the page "What thinking costs" a person chooses a day or a week, and the totals follow. The three percentages under "What is measured" always cover 30 days, and the page did not say so. Seen in the live answers of 25 December 2026; no person has reported it. (3) The breakdown on "What thinking costs" prints tokens and dollars for each row. Tokens of models without a published price are not in the dollars, and the row did not say so. The live answer of 25 December 2026 for one day had such a row; no person has reported it.
2. **Smallest change:** (1) Jobs of the kind "script" are skipped in this one warning, and its text says that only jobs that start a model session are counted. (2) One line under the percentages names their period, taken from the answer itself. (3) A row with unpriced tokens gets one more line with their number.
3. **Left out:** (1) the check of a grounding that is written down, which stays for every kind of job; the warning for all jobs with a session; how jobs run. (2) the percentages, the other lines of the list, and the server with its fixed 30 days. (3) the tokens, the dollars, the bars and the order of the rows; the block "By machine" on the same page, which has the same gap and needs a change of its own.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A direct script is skipped in this one warning | group-a-cost-page-and-a-warning-say-what-they-count.md | upgrades/side-effects/a-cost-page-and-a-warning-say-what-they-count.eli16.md |
| One line names the period, taken from the answer itself | group-a-cost-page-and-a-warning-say-what-they-count.md | upgrades/side-effects/a-cost-page-and-a-warning-say-what-they-count.eli16.md |
| An affected row shows the number of the tokens that are left out | group-a-cost-page-and-a-warning-say-what-they-count.md | upgrades/side-effects/a-cost-page-and-a-warning-say-what-they-count.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A script without grounding is no longer named; nobody could act on that entry. The other lines of the coverage list come without a period in the answer, and the page does not claim one for them. The block "By machine" on the same page still does not say it.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The time chosen on the usage page still does not change the three percentages.
6. **External surfaces:** the text of one warning in the log of the server; one new line in the coverage strip of the page "What thinking costs"; one more line in a row of the breakdown when part of its tokens have no price.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The warning looks at the kind of a job and not at the program that runs its model, and the page shows one more line in two places; claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The grounding warning: without the change 44 of 46 cases of the test file pass and exactly the two planned ones fail; with it all 742 cases of the 37 named files pass (685 unit, 46 integration, 11 end to end), none skipped.
- The coverage period: without the change 15 of 17 cases of the test file pass and exactly the two planned ones fail; with it all 70 cases of the 5 named files pass (38 unit, 5 integration, 27 end to end), none skipped.
- The unpriced tokens: without the change 1 of 3 cases of the test file passes and exactly the two planned ones fail; with it all 43 cases of the 4 named files pass (17 unit, 5 integration, 21 end to end), none skipped.

## 6b. Operator-surface quality

One more line in two places of one page, and one more sentence in a log warning. No new button.

## 6c. Delight the user

A page and a warning say what their numbers count. The pictures show the page with made-up figures at 390 by 844 pixels.

Before: upgrades/side-effects/shots/coverage-period/before-390.png
After: upgrades/side-effects/shots/coverage-period/after-390.png
Before: upgrades/side-effects/shots/unpriced-rows/before-390.png
After: upgrades/side-effects/shots/unpriced-rows/after-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. All jobs run as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the grounding warning, one for the coverage period, one for the unpriced tokens.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built neither change):** upgrades/side-effects/shots/coverage-period/before-390.png shows the three percentages without a period, upgrades/side-effects/shots/coverage-period/after-390.png names the period in one line under them; upgrades/side-effects/shots/unpriced-rows/before-390.png shows a row with a cost and no hint, upgrades/side-effects/shots/unpriced-rows/after-390.png says in that row how many tokens are not in the cost.

## Member: The warning about missing grounding counts only jobs that start a model

- **Harm:** the warning about missing grounding was mostly about jobs that need none: on one installation, on 25 December 2026, by far the most of the named ones were direct scripts. The scheduler runs those without a model, so there is nobody to ground. Whoever follows the warning edits them for nothing, and the jobs that matter are lost in the list.
- **Smallest change:** jobs of the kind "script" are skipped in this one warning, and its text says that only jobs that start a model session are counted.
- **Left out on purpose:** the check of a grounding that is written down, which stays for every kind of job, scripts too; the warning for all jobs with a session; how jobs run.

### Summary of the change

auditGrounding in JobLoader.ts skips jobs with execute.type "script"; the text says what is counted. Tier 1, the lightest of the review levels: one log line, undone by a revert.

### Decision-point inventory

None. The warning never decides anything.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A script that starts a model by itself is not named.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that writes this warning.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The scheduler reports each loader message once when it changes; the changed text is reported once after the update.

### 6. External surfaces

No page. One line in the log of the server and in the list of loader messages: its number, its names and one more sentence at its end. The first words stay the same.

### 7. Multi-machine posture

No state. Each machine reads its own job list when its server starts, as before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The warning names the jobs somebody can act on. Counted on 25 December 2026 with the real loader of both versions on one live job list, read only: before, direct scripts were most of the named jobs; after, only the jobs that start a model session remain. Nobody grounded the others; they are no longer counted. The same jobs load, and the other lines of the loader are the same.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is opened or repeated.

### Evidence pointers

tests/unit/JobLoader.test.ts. Counted on 25 December 2026 with the real loader of both versions on one live job list, read only: before, direct scripts were most of the named jobs; after, only the jobs that start a model session remain. Nobody grounded the others; they are no longer counted. The same jobs load, and the other lines of the loader are the same.

### Seen before

- **Searched:** the loader, the way the scheduler starts each kind of job, the tests, open pull requests, waiting changes and the history of the file.
- **Found:** the scheduler runs a script directly, before it looks for a session. Only scripts that ship with instar can fall back to a session, and those are already left out of this warning.
- **Differs:** the warning now asks the same question as the scheduler. The list of built-in names is not made longer.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Does the change trust the label of a job instead of what the job does?** The kind of a job is not a description somebody adds. It is the field by which the scheduler decides whether it starts a model session or runs a program, so it is the state itself. The point is right about one thing, which the record names: a script can call a model by itself. The loader cannot see that. The note this warning asks for would not reach that model either, because only the session path hands it over.

The effect was counted with the real loader of both versions on one live job list, read only: before, most of the named jobs were direct scripts; after, none.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 1db73b31 on 25 December 2026. Claude Builder One wrote the code, the test and this record.

**Verdict:** PASS on the code

1. One change. No script job was found that starts a model and is now left out: a user's script is run directly before the session path.
2. Only scripts that ship with instar can be turned into a model session, and main already leaves those out by their origin.
3. The line on main and this one join without a conflict.

Tier 1. Runtime file: src/scheduler/JobLoader.ts. Test file: tests/unit/JobLoader.test.ts.

- **Harm removed.** The warning about missing grounding was mostly about jobs that need none: on one installation, on 25 December 2026, by far the most of the named ones were direct scripts. The scheduler runs those without a model, so there is nobody to ground. Whoever follows the warning edits them for nothing, and the jobs that matter are lost in the list.
- **Smallest change.** Jobs of the kind "script" are skipped in this one warning, and its text says that only jobs that start a model session are counted.
- **Left out on purpose.** The check of a grounding that is written down, which stays for every kind of job, scripts too; the warning for all jobs with a session; how jobs run.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a script that calls a model by itself is not named; the loader cannot see that, and the note would not reach that model either.
- **Failure.** No new way to fail. The kind of a job is checked before this warning, and a job without one is refused there as before.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. Each machine reads its own job list when its server starts, as before.
- **External surfaces.** No page. One line in the log of the server and in the list of loader messages: its number, its names and one more sentence at its end. The first words stay the same.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the loader, the way the scheduler starts each kind of job, the tests, open pull requests, waiting changes and the history of the file.
- **Found:** the scheduler runs a script directly, before it looks for a session. Only scripts that ship with instar can fall back to a session, and those are already left out of this warning.
- **Differs:** the warning now asks the same question as the scheduler. The list of built-in names is not made longer.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Does the change trust the label of a job instead of what the job does?** The kind of a job is not a description somebody adds. It is the field by which the scheduler decides whether it starts a model session or runs a program, so it is the state itself. The point is right about one thing, which the record names: a script can call a model by itself. The loader cannot see that. The note this warning asks for would not reach that model either, because only the session path hands it over.

The effect was counted with the real loader of both versions on one live job list, read only: before, most of the named jobs were direct scripts; after, none.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: The usage page says which days its coverage covers

- **Harm:** on the page "What thinking costs" a person chooses a day or a week, and the totals follow. The three percentages under "What is measured" do not: the server always gives them for 30 days. The page did not say so. On 25 December 2026 the live answers were one day for the total and 25 November to 25 December for the percentages. No person has reported it.
- **Smallest change:** one line under the percentages names their period, taken from the answer itself.
- **Left out on purpose:** the percentages, the other lines of the list, the drawing in usage.js, and the server with its fixed 30 days.

### Summary of the change

buildCoverage in dashboard/console/usage-model.js puts one line first in the list under the three percentages. A small helper turns the start and end of the answer into two dates in the time zone of the browser, with both years when they differ. Tier 1.

### Decision-point inventory

None. The page reports what the server answered.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The other lines of the list, such as calls that were not recorded, come without a period in the answer, and the page does not claim one for them.

### 3. Level-of-abstraction fit

Simplest sound route: the page model, because the answer already holds both dates and only the words were missing.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The percentages count the requests of all of them together.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The time chosen on the page still does not change these percentages. If the server ever answers for another period, the line follows it.

### 6. External surfaces

One new line in the coverage strip. No new route and no new stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Unchanged. The strip has no action.
2. **Zero raw internals as primary content?** Yes. Two dates in words.
3. **Destructive actions de-emphasized?** Not concerned.
4. **Plain language and phone width?** Yes. At 390 pixels the line fits in one row.

### 6c. Delight the user (Delight the User standard)

The person no longer has to guess which days the percentages belong to. The pictures show the shipped page code with made-up figures at 390 by 844 in Chrome on 25 December 2026, with Today chosen. They do not show a live dashboard or a physical phone.

Before: upgrades/side-effects/shots/coverage-period/before-390.png

![Before](shots/coverage-period/before-390.png)

After: upgrades/side-effects/shots/coverage-period/after-390.png

![After](shots/coverage-period/after-390.png)

### 7. Multi-machine posture

No new state. The period comes with the answer of the machine that keeps the ledger.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The percentages name their own period. Live answers on 25 December 2026: asked for one day, the usage total starts on 24 December, the coverage on 25 November. In a preview of the shipped page with Today chosen, the strip now says "The three percentages cover Nov 25 to Dec 25."

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed.

### Evidence pointers

tests/unit/console-usage.test.ts. Live answers on 25 December 2026: asked for one day, the usage total starts on 24 December, the coverage on 25 November. In a preview of the shipped page with Today chosen, the strip now says "The three percentages cover Nov 25 to Dec 25."

### Seen before

- **Searched:** the page, its model, the server route, open changes and changes not yet landed in the same file.
- **Found:** the answer already carries its start and end. The page did not use them.
- **Differs:** the totals name their period in words; the coverage strip was the only block without one.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Rule 62, live proof before done.** Right that the live page has not been observed with this change yet, and this record says so: the pictures show the shipped page code with made-up figures. The fault itself was read from the live answers. This record does not call the change live. After the installation the line can be read on the live page; until then it counts as landed, not as proven live.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at the head of the repair and opened both pictures. Increasing Throughput, also not the author, read the change as well.

**Verdict:** pass on the code and the pictures, by reading. The reviewer checked in the server that all three shares are counted from the same start, 30 days back, and that the answer names that range itself. A missing, unreadable or reversed date gives no line.

**Pictures:** Ladder Operations opened both, upgrades/side-effects/shots/coverage-period/before-390.png (a60e24a5) and upgrades/side-effects/shots/coverage-period/after-390.png (d2b4d5a0). Before, the three percentages stand without a word on their time; after, the line with the two dates stands beneath them. All figures in the pictures are made up, the amount beside the machine too.

Tier 1. Runtime file: dashboard/console/usage-model.js. Test file: tests/unit/console-usage.test.ts.

- **Harm removed.** On the page "What thinking costs" a person chooses a day or a week, and the totals follow. The three percentages under "What is measured" do not: the server always gives them for 30 days. The page did not say so. On 25 December 2026 the live answers were one day for the total and 25 November to 25 December for the percentages. No person has reported it.
- **Smallest change.** One line under the percentages names their period, taken from the answer itself.
- **Left out on purpose.** The percentages, the other lines of the list, the drawing in usage.js, and the server with its fixed 30 days.
- **Over-block and under-block.** None. The line is information only.
- **Failure.** If a date is missing, unreadable or reversed, the line is left out and the rest is drawn as before.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. The period comes with the answer of the machine that keeps the ledger.
- **External surfaces.** One new line in the coverage strip. No new route and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the page, its model, the server route, open changes and changes not yet landed in the same file.
- **Found:** the answer already carries its start and end. The page did not use them.
- **Differs:** the totals name their period in words; the coverage strip was the only block without one.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Rule 62, live proof before done.** Right that the live page has not been observed with this change yet, and this record says so: the pictures show the shipped page code with made-up figures. The fault itself was read from the live answers. This record does not call the change live. After the installation the line can be read on the live page; until then it counts as landed, not as proven live.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The percentages count the requests of all of them together.

## Member: A cost that leaves tokens out says so in its row

- **Harm:** the breakdown on "What thinking costs" prints tokens and dollars for each row. Some models have no published price, and their tokens are not in the dollars. The row did not say so. On 25 December 2026 the live answer for one day had such a row. No person has reported it.
- **Smallest change:** a row with unpriced tokens gets one more line with their number.
- **Left out on purpose:** the tokens, the dollars, the bars, the order of the rows, usage-model.js and the style sheet. The block "By machine" on the same page has the same gap; it needs a change in the model and is left for its own order.

### Summary of the change

drillBlock in dashboard/console/usage.js draws one more line in a row whose count of unpriced tokens is above zero. buildDrill already passed that count. The line has a place of its own beneath the bar, so the name and the amount keep their room. Tier 1.

### Decision-point inventory

None. The page reports what the server answered.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The block "By machine" still prints its amounts without the count; its model does not pass it on. That is the same gap in another file and gets its own order.

### 3. Level-of-abstraction fit

Simplest sound route: the drawing of the row, because the number was already there and only not shown.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Which models have a price does not depend on the framework in the code.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The headline names the unpriced tokens of the whole time chosen, the row those of its own part. Both come from the same ledger.

### 6. External surfaces

One new line in affected rows of the breakdown. No new route and no new stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Unchanged. A tap on a row still opens the next level.
2. **Zero raw internals as primary content?** Yes. A number and a few plain words.
3. **Destructive actions de-emphasized?** Not concerned.
4. **Plain language and phone width?** Yes. At 390 pixels the line fits in one row beneath the bar.

### 6c. Delight the user (Delight the User standard)

The person sees at the amount itself that it is not complete. The pictures show the shipped page code with made-up figures at 390 by 844 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

Before: upgrades/side-effects/shots/unpriced-rows/before-390.png

![Before](shots/unpriced-rows/before-390.png)

After: upgrades/side-effects/shots/unpriced-rows/after-390.png

![After](shots/unpriced-rows/after-390.png)

### 7. Multi-machine posture

No new state. The number comes with the answer of the machine that keeps the ledger.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An amount that leaves tokens out says so. Live answer on 25 December 2026 for one day: one machine row had unpriced tokens and did not say so. In a preview of the shipped page at 390 and 1280 pixels the new line stands beneath its own row, and no name is cut.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed.

### Evidence pointers

tests/unit/console-usage-drill.test.ts (new). Live answer on 25 December 2026 for one day: one machine row had unpriced tokens and did not say so. In a preview of the shipped page at 390 and 1280 pixels the new line stands beneath its own row, and no name is cut.

### Seen before

- **Searched:** the page, its model, open changes and changes not yet landed in the same file.
- **Found:** the headline and the three lists of what cost most already name unpriced tokens, and the model already hands the number to the breakdown. Only the drawing left it out.
- **Differs:** nothing else draws these rows.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Rule 3, evidence of use.** Right that nobody has used the changed page yet, and this record says so: the pictures show the shipped page code with made-up figures. The fault itself was read from the live answer. This record does not call the change live. After the installation the rows can be read on the live page; until then it counts as landed, not as proven in use.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at the head of the repair and opened both pictures. Increasing Throughput, also not the author, read the change as well.

**Verdict:** pass on the code and the pictures, by reading. The count was already in the page's model and only not printed. The new line stands under the bar, also at the wide layout, and a missing or zero count adds nothing. On the reviewer's remark about narrow screens the line may now wrap, and on the second reader's word the test uses made-up figures; the pass was confirmed for that head.

**Pictures:** Ladder Operations opened both pictures, upgrades/side-effects/shots/unpriced-rows/before-390.png and upgrades/side-effects/shots/unpriced-rows/after-390.png. The second one was opened again for the head with the wrapping line.

Tier 1. Runtime file: dashboard/console/usage.js. Test file: tests/unit/console-usage-drill.test.ts (new).

- **Harm removed.** The breakdown on "What thinking costs" prints tokens and dollars for each row. Some models have no published price, and their tokens are not in the dollars. The row did not say so. On 25 December 2026 the live answer for one day had such a row. No person has reported it.
- **Smallest change.** A row with unpriced tokens gets one more line with their number.
- **Left out on purpose.** The tokens, the dollars, the bars, the order of the rows, usage-model.js and the style sheet. The block "By machine" on the same page has the same gap; it needs a change in the model and is left for its own order.
- **Over-block and under-block.** None. The line is information only.
- **Failure.** If the answer brings no count of unpriced tokens, the row is drawn as before.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. The number comes with the answer of the machine that keeps the ledger.
- **External surfaces.** One new line in affected rows of the breakdown. No new route and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the page, its model, open changes and changes not yet landed in the same file.
- **Found:** the headline and the three lists of what cost most already name unpriced tokens, and the model already hands the number to the breakdown. Only the drawing left it out.
- **Differs:** nothing else draws these rows.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Rule 3, evidence of use.** Right that nobody has used the changed page yet, and this record says so: the pictures show the shipped page code with made-up figures. The fault itself was read from the live answer. This record does not call the change live. After the installation the rows can be read on the live page; until then it counts as landed, not as proven in use.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Which models have a price does not depend on the framework in the code.
