# Side-Effects Review — Group: a number says what it counts, and that it was counted when nothing was found

**Version / slug:** `group-numbers-say-what-they-count`

**Change class:** correction — corrects: observed: between 27 and 30 December 2026 the judge of a milestone refused the same correct check twice, because it saw only the name and the limits of the number; on 30 December 2026 a number whose program had counted its cases and found none stood on the metrics page as not measured yet; in a practice run part of the quiz questions had an expected answer that their original words did not give, and others asked about finished tool output — surface: the question a model answers before a milestone may be checked by a measured number and the metrics page of a project in the dashboard and src/monitoring/foldProbe.ts, src/monitoring/foldGrade.ts, src/monitoring/foldShadowRunner.ts

1. **Harm, one per member:** (1) Before a measured number may tick off a milestone, a model reads whether the number answers the milestone. It saw the name, the goal and the limits, but not what the program counts. So it refused a correct check, and the milestone could not be ticked off by its own number. (2) Some numbers count how often something happened. When the program looked through all cases and found none, the page said that it was not measured yet. That was untrue, and the line below it even named how many cases had been looked at. (3) Practice runs measure what an agent still knows after its conversation is shortened. Some questions asked about tool output that nobody needed any more, so a good summary looked bad. For others the expected answer stood only in the summary, so a summary was compared with itself and looked good. Such a number must not decide anything.
2. **Smallest change:** (1) One optional field holds one sentence about what a case must have. The model reads it at the end of the rule, and it belongs to the fingerprint of the check. LIVE: with the installation, for a number that has the sentence. (2) A project can name a few words for this case, and the page shows them when the count was complete and found none. LIVE: with the installation, for a number that has such words. (3) Single passages are taken only from what was said, one from each fifth of it. One check before the quiz drops each question whose original words do not give the expected answer, and what is dropped is counted. LIVE: with the installation, in the practice runs.
3. **Left out:** (1) Every number without the sentence keeps its rule and its fingerprint letter for letter. The question to the model and its answer stay. (2) Every number without the words, the colour, the result that decides about a project, and how often a program runs. (3) The words the answers are graded by, the summary itself, and the real shortening, which stays switched off.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The judge of a milestone reads what counts | group-numbers-say-what-they-count.md | upgrades/side-effects/numbers-say-what-they-count.eli16.md |
| A number that was counted and found nothing says so | group-numbers-say-what-they-count.md | upgrades/side-effects/numbers-say-what-they-count.eli16.md |
| The practice quiz asks only questions with a settled answer | group-numbers-say-what-they-count.md | upgrades/side-effects/numbers-say-what-they-count.eli16.md |

In `ProjectMetrics.ts` S2571 adds the sentence of a number and the check of its length, and S2552 adds the words for a count that found none and the rule that judges it; the two fields do not read each other. In `project-metrics.md` each adds one sentence of its own, in two different paragraphs. S2504 changes other files only. The joined run tests all three together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all three are about numbers that must say what they mean: to the judge of a milestone, to the reader of the page, and in the practice runs, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** A number that found none stays grey, so it cannot tick off a milestone, with or without the sentence of S2571.
- **Which setting removes it?** For the sentence a revert does. For the words a revert does. For the practice quiz a revert does.

## Side-effects questions

1. **Over-block:** All such sentences of a project together have at most 1200 characters; a longer list is refused with that reason. The words are allowed only for a number that explains another one, not for the goal itself. A fair question can be dropped when the check overlooks its words; dropped questions are counted and kept for a reader.
2. **Under-block:** A project can write a sentence that does not say what its program counts. Until a project names its words, the page says the same as before. The check is a model and can let an unfair question pass.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The model still decides whether a number fits a milestone; it now knows more. The words decide nothing; the number stays grey. The check can only leave out a question of a practice run. See docs/signal-vs-authority.md.
5. **Interactions:** A number that found none stays grey, so it cannot tick off a milestone, with or without the sentence of S2571. When the sentence changes, a check made with it has to be made again. A reading whose value is missing or wrong now carries a reason, so that a failed count is never shown as none. A run with fewer than ten questions, or with none on a single passage, does not count.
6. **External surfaces:** None directly; a milestone can be ticked off by its number where it was refused before; The metrics page of a project that has named such words; None; the practice runs work in the background.
7. **Multi-machine posture:** The list of a project belongs to its project, as before. The page reads the numbers of a project as before. A practice run and its records stay on the computer where the conversation runs.
8. **Rollback cost:** revert the commit, or one member's files. After a revert a list with the sentence is still accepted, and a check made with it has to be made again. After a revert a list with the words is still accepted, and the page says again that the number was not measured. After a revert the records already written stay readable, and the older grader number counts again.

## Framework generality

The sentence of a number is read the same way for every agent program. The metrics page is the same for every agent program. The practice quiz reads the conversations of every agent program in one common form.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the one planned case fails. With it all 466 cases of the 34 named files pass, none skipped.
- Without the change exactly the five planned cases fail. With it all 468 cases of the 34 named files pass, none skipped.
- Without the change exactly the seventeen planned cases fail, fourteen of them on their assertion; three cannot run without the new functions. With it all 346 cases of the 22 named files pass, none skipped.

## 6b. Operator-surface quality

No page for the milestones changes. The metrics page changes in one line under a number. The page of the practice runs shows two new endings with words it already has.

## 6c. Delight the user

The metrics page no longer calls a counted number not measured.

The pictures come from a real browser with invented content.

The metrics page of a project, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/metrics-none-seen-yet/before-390.png
- After: upgrades/side-effects/shots/metrics-none-seen-yet/after-390.png

- Before: upgrades/side-effects/shots/metrics-none-seen-yet/before-1280.png
- After: upgrades/side-effects/shots/metrics-none-seen-yet/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The sentence brings no timer and no further question to a model. The words bring no timer. The check of the questions is one more call to a model, two at most, inside a practice run; the practice runs start as often as before.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The judge of a milestone reads what counts: 2026-12-30 #5705 "A project number is called worse only after several days"; 2026-12-28 #5604 "A goal that must be held counts its days or weeks in a row"; 2026-12-28 #5604 "The metrics page counts projects without numbers apart".
  - A number that was counted and found nothing says so: 2026-12-28 #5604 "The metrics page counts projects without numbers apart"; 2026-12-30 #5705 "A project number is called worse only after several days"; 2026-12-27 #5521 "Every project shows numbers the server measured itself".
  - The practice quiz asks only questions with a settled answer: 2026-12-29 #5656 "The quiz after a practice shortening asks about the conversation itself"; 2026-12-29 #5642 "A practice shortening is graded fairly, and every grade can be checked"; 2026-11-21 #3543 "Three practice-fold defects, and the Phase 1 clean window shortened to three days".
- **Differs:** The judge read the name and the limits; now it also reads what counts. The page named the number of cases already; now the line above it fits to that. Earlier repairs kept a failed grade from counting; now the question itself is looked at first.

## Constitution check

Checked for each change by 30 December 2026 (one check for the sentence of a number; one check for the words of the metrics page; one check for the practice quiz), every run completed; every point is answered in the member's record: One completed check for the sentence of a number with three points: two led to a change, one is answered in its record, One completed check for the words of the metrics page with two points: one led to a change, one is answered in its record, One completed check for the practice quiz with four points, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/metrics-none-seen-yet/before-390.png, upgrades/side-effects/shots/metrics-none-seen-yet/after-390.png, upgrades/side-effects/shots/metrics-none-seen-yet/before-1280.png, upgrades/side-effects/shots/metrics-none-seen-yet/after-1280.png. Before, the card "Pears picked by the children" says "Not measured yet" above "From 24 pears". After, it says "None seen yet" above the same line. Nothing else differs. The project in the pictures is invented.

## Member: The judge of a milestone reads what counts

- **Harm:** Before a measured number may tick off a milestone, a model reads whether that number really answers the milestone. It saw the name of the number, its goal and its limits, but not what the program counts. A name of seven words cannot say that a repair has to be installed and hold for a day. So the model refused a correct check twice, and the milestone could not be ticked off by its own number.
- **Smallest change:** one optional field with one sentence about what a case must have. It stands at the end of the rule the model reads, and it belongs to the fingerprint of the check.
- **Left out on purpose:** every number without the new field: its rule and its fingerprint stay letter for letter as they are. The question to the model, its answer, the page, goals, dates and programs stay too.

### Summary of the change

ProjectMetricMilestone.ts writes the sentence into the rule and into the fingerprint. ProjectMetrics.ts gets the field and its check. The guide for agents explains when a number needs the sentence and that it must say exactly what the program checks.

### Decision-point inventory

Does this number answer this milestone? The same model decides it as before, with one more fact in front of it. The code only checks that the sentence is a text and that all of them together fit what the model reads.

### 1. Over-block

A project that needs more than 1,200 characters for all its numbers has to write shorter. The limit is there because the model reads at most 2,000 characters of a rule, and the rule holds the number and all the numbers beside it. Without it, a longer rule would be skipped and the project would not hear why.

### 2. Under-block

A sentence that says more than the program checks is believed. A project with many more than six numbers can still make a rule too long to be read; it is then skipped, as today.

### 3. Level-of-abstraction fit

Simplest sound route: one function writes the rule for every milestone, so the sentence stands there and not in the question to the model.

### Framework generality

The rule is written by the server and is the same for every program a session runs in.

### 4. Signal and authority

No new authority. Who may write the list of a project is decided as before, and the sentence is passed on as text the model must not obey. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added. An existing question gets a more complete rule.

### 5. Interactions

The count of days in a row stands before the sentence of the number and keeps its words. A number without a day for its goal still gives no rule at all.

### 6. External surfaces

No page changes. The rule is read by a model.

### 7. Multi-machine posture

The machine that measures a project writes the rule and the fingerprint. A machine with an older version does not know the field: it would make the older fingerprint and say that the definition changed. Nothing is ticked off wrongly.

### 8. Rollback cost

Revert the commit. A list with the field is still accepted, the field is then ignored, and a check that was made with it says that the definition changed until a new one is made.

### Conclusion

The judge knows what counts, and a check stays bound to exactly those words. To be looked at after the installation, on 2 January 2027, a recorded task of the session that built it: the check that was refused twice is offered again with its sentence, and the answer of the judge is written down, whatever it is.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A sentence stays until the project changes it. The change makes the old check invalid by itself.

### Evidence pointers

tests/unit/ProjectMetricMilestone.test.ts. To be looked at after the installation, on 2 January 2027, a recorded task of the session that built it: the check that was refused twice is offered again with its sentence, and the answer of the judge is written down, whatever it is.

### Seen before

- **Searched:** the function that writes the rule, the function that makes the fingerprint, the check of a list of numbers, and the way of the rule to the model.
- **Found:** the rule is written in one place, and the count of days in a row was added there in the same way: an optional part that changes nothing where it is absent.
- **Used again:** that pattern, the existing refusal of a wrong list, and the existing fence for text the model must not obey.
- **Differs:** nothing is stored anew. The sentence stands in the list the project writes anyway.
- **Honest limits:** the model believes the sentence; nothing compares it with what the program really counts. A second reader can confirm a program, as before. And the model reads at most 2,000 characters of a rule. The limit for the sentences leaves room for the names and limits of about six numbers; a project with many more could still pass it, and then the check is skipped as it is today.

### Constitution check

One completed run on the record on 30 December 2026 at 17:31 Pacific, 113 standards, 3 possible points, all answered here:

- **A limit of 300 characters for one number (Judgment Within Floors):** right, and changed. There is no limit for one number any more. All sentences of a project share 1,200 characters, so the project decides where it needs the words.
- **A rule that is too long is skipped (Never Silently Cut the Data a Decision Depends On):** right for the new words, and changed. The sentences now have a common limit that is checked when the list is read, and a list above it is refused with its reason, so the project hears it at once. The older limit of 2,000 characters for the whole rule stays as it is.
- **The model believes the sentence (Verify the State, Not Its Symbol):** true, and a stated limit. The model decides whether the number answers the milestone. Whether the program counts what the sentence says is the question of the second reader of the program, whose word stands on the page as before.

### Second-pass review

**Reviewer:** Claude Builder Four, a session that did not write the change, on 30 December 2026.

**Verdict:** PASS

1. Every line of the code and of the test-only version was read, and the way of the sentence to the model was followed.
2. The first form allowed 400 characters for each number. The reviewer found that a rule of more than 2,000 characters is skipped by the judge without a word to the project. The sentences now share one limit, and a list above it is refused with its reason.
3. The fingerprint of a number without the field was made with the older and the newer code: both are the same.
4. The sentence stands inside the existing fence for text the model must not obey.
5. Two limits stay and are named: the judge believes the sentence, and a project with many more than six numbers can still make a rule too long.
6. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/core/ProjectMetricMilestone.ts, src/core/ProjectMetrics.ts, src/data/awareness/project-metrics.md. Test file: tests/unit/ProjectMetricMilestone.test.ts.

- **Harm removed.** Before a measured number may tick off a milestone, a model reads whether that number really answers the milestone. It saw the name of the number, its goal and its limits, but not what the program counts. A name of seven words cannot say that a repair has to be installed and hold for a day. So the model refused a correct check twice, and the milestone could not be ticked off by its own number.
- **Smallest change.** One optional field with one sentence about what a case must have. It stands at the end of the rule the model reads, and it belongs to the fingerprint of the check.
- **Left out on purpose.** Every number without the new field: its rule and its fingerprint stay letter for letter as they are. The question to the model, its answer, the page, goals, dates and programs stay too.
- **Over-block and under-block.** A list with an empty sentence, or with more than 1,200 characters of such sentences, is refused as a whole, like every other wrong entry. The page then says that the list was refused, and names the reason.
- **Failure.** Every doubt leads to a refusal: a wrong field refuses the list, a changed sentence makes the check invalid, and a rule that is too long is not judged.
- **Does the server wait?** Nothing waits.
- **Layer and authority.** No new authority. Who may write the list of a project is decided as before, and the sentence is passed on as text the model must not obey. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that measures a project writes the rule and the fingerprint. A machine with an older version does not know the field: it would make the older fingerprint and say that the definition changed. Nothing is ticked off wrongly.
- **External surfaces.** No page changes. The rule is read by a model.
- **Rollback.** Revert the commit. A list with the field is still accepted, the field is then ignored, and a check that was made with it says that the definition changed until a new one is made.
- LIVE: on with the installation

### Seen before

- **Searched:** the function that writes the rule, the function that makes the fingerprint, the check of a list of numbers, and the way of the rule to the model.
- **Found:** the rule is written in one place, and the count of days in a row was added there in the same way: an optional part that changes nothing where it is absent.
- **Used again:** that pattern, the existing refusal of a wrong list, and the existing fence for text the model must not obey.
- **Differs:** nothing is stored anew. The sentence stands in the list the project writes anyway.
- **Honest limits:** the model believes the sentence; nothing compares it with what the program really counts. A second reader can confirm a program, as before. And the model reads at most 2,000 characters of a rule. The limit for the sentences leaves room for the names and limits of about six numbers; a project with many more could still pass it, and then the check is skipped as it is today.

### Constitution check

One completed run on the record on 30 December 2026 at 17:31 Pacific, 113 standards, 3 possible points, all answered here:

- **A limit of 300 characters for one number (Judgment Within Floors):** right, and changed. There is no limit for one number any more. All sentences of a project share 1,200 characters, so the project decides where it needs the words.
- **A rule that is too long is skipped (Never Silently Cut the Data a Decision Depends On):** right for the new words, and changed. The sentences now have a common limit that is checked when the list is read, and a list above it is refused with its reason, so the project hears it at once. The older limit of 2,000 characters for the whole rule stays as it is.
- **The model believes the sentence (Verify the State, Not Its Symbol):** true, and a stated limit. The model decides whether the number answers the milestone. Whether the program counts what the sentence says is the question of the second reader of the program, whose word stands on the page as before.

### Framework generality

The rule is written by the server and is the same for every program a session runs in.

## Member: A number that was counted and found nothing says so

- **Harm:** Some numbers of a project count how often something happened. When the program looked through all cases and found none, the page said "Not measured yet". That was untrue: it was measured, and the answer was none. The line below it even named how many cases had been looked at.
- **Smallest change:** one optional field with a few words of the project, one rule in the function that judges a number, one rule where a printed line is read, and one line on the page.
- **Left out on purpose:** every number without the new words, the colour, the result that decides about a project, the checks beside it, goals and dates, and how often a program runs.

### Summary of the change

ProjectMetrics.ts gets the field, the rule and the check of a list. ProjectMetricsService.ts names the reason when a program prints neither a number nor an outright none. project-metrics-model.js shows the words. The guide for agents explains when a number may carry them.

### Decision-point inventory

Did a complete count find none? Facts of the stored reading decide it. No judgment is made and no model is asked.

### 1. Over-block

A program that finds none and prints a reason beside it does not get the words. The guide says that the reason belongs to a failure.

### 2. Under-block

A program that says it found none although it looked in the wrong place is believed, as it is with any other number.

### 3. Level-of-abstraction fit

Simplest sound route: one function judges every number for every page, so the rule stands there and not on the page.

### Framework generality

The page and the judge belong to the server and are the same for every program a session runs in.

### 4. Signal and authority

No new authority. Who may open the page or write the list of a project is decided as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

A reading without a value still makes the program run again sooner, as before. The line of a project in the list of projects is not changed, because it speaks only of numbers with a value.

### 6. External surfaces

The metrics page of a project in the dashboard.

### 6b. Operator-surface quality

One short text on the page of a project changes. A number whose program counted all its cases and found none said "Not measured yet", directly above "From 24 pears". It now says "None seen yet", in the words the project chose.

### 6c. Delight the user

A person no longer reads that nobody looked, when somebody looked and found nothing.

1. Clear visual hierarchy: nothing moves, and the number that decides still leads.
2. One obvious next action: there is nothing to do; the detail stands behind the existing tap.
3. Calm spacing and type: the words stand where the old words stood, and longer ones wrap like the other text.
4. No internal ids or raw formatting: a dash stands for the missing number, as before.
5. The number stays grey, because none is neither good nor bad.

The pictures show an invented project.

One project page. Phone

- Before: upgrades/side-effects/shots/metrics-none-seen-yet/before-390.png

![Before: One project page. Phone](shots/metrics-none-seen-yet/before-390.png)

- After: upgrades/side-effects/shots/metrics-none-seen-yet/after-390.png

![After: One project page. Phone](shots/metrics-none-seen-yet/after-390.png)

One project page. Computer

- Before: upgrades/side-effects/shots/metrics-none-seen-yet/before-1280.png

![Before: One project page. Computer](shots/metrics-none-seen-yet/before-1280.png)

- After: upgrades/side-effects/shots/metrics-none-seen-yet/after-1280.png

![After: One project page. Computer](shots/metrics-none-seen-yet/after-1280.png)

### 7. Multi-machine posture

The machine that measures a project judges its numbers and sends the finished answer to the others, with the words in it. A machine with an older version shows the number with its older words.

### 8. Rollback cost

Revert the commit. A list that already carries the words is still accepted, and the field is then ignored.

### Conclusion

The page tells a count without a find apart from a missing measurement, and only when the count was complete. To be looked at after the installation, on 2 January 2027, a recorded task of the session that built it: the page of a project that names such words shows them for a complete count, and every other number reads as before.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The words disappear by themselves when a count finds something, when it fails, or when it gets old.

### Evidence pointers

tests/unit/ProjectMetrics.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/project-metrics-model.test.ts, tests/e2e/project-metrics-alive.test.ts. To be looked at after the installation, on 2 January 2027, a recorded task of the session that built it: the page of a project that names such words shows them for a complete count, and every other number reads as before.

### Seen before

- **Searched:** the function that judges a number, the words of the page, the place where a reading is stored, and the text behind the tap.
- **Found:** a reading without a value has one single meaning today, a failed measurement. The stored reading already holds the number of cases and, when the program failed, the reason.
- **Used again:** both. The new rule asks for enough cases and for no reason.
- **Differs:** nothing is stored anew. The words come from the list the project writes anyway.
- **Honest limit:** the page believes a program that says it found none, as it believes every number a program prints; a second reader can confirm a program, as before. A number without a day for its goal, in a project that has no number at all, shows its goal and not the words.

### Constitution check

One completed run on the record on 30 December 2026 at 10:08 Pacific, 113 standards, 2 possible points, all answered here:

- **A limit of forty characters (Judgment Within Floors):** right, and changed. The limit would have refused the whole list of a project for one long word, and no harm was ever seen that asks for it. It is taken out; longer words wrap on the page.
- **A program that looked in the wrong place (Verify the State, Not Its Symbol):** the page believes what a program counted, for this answer as for every number. What can be checked is checked: enough cases, a fresh time, an outright "none", and no reason for a failure. Whether a program counts the right thing is the question of the second reader, whose word stands on the page as before.

### Second-pass review

**Reviewer:** One Decision Card, a session that did not write the change, on 30 December 2026.

**Verdict:** PASS

1. The code and the test-only version were read, and compared with the version read before.
2. A reading's reason is used in no other place of the metrics files, so the new reason for a missing value changes nothing else.
3. The first form would have called a program that failed after counting, or that forgot its value, "None seen yet". Both are now a failed measurement, and a test holds each.
4. The program of the reviewer's own project prints an outright "none" and is shown with its words.
5. After that reading one limit on the length of the words was taken out. No other line changed.
6. All four pictures were **opened by the reviewer**. One line differs: "Not measured yet" becomes "None seen yet". All names and numbers in them are invented.
7. The change was then moved onto a newer release. The reviewer compared both versions: the same lines, and main had changed none of the eight files.
8. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.
- Before: upgrades/side-effects/shots/metrics-none-seen-yet/before-390.png
- After: upgrades/side-effects/shots/metrics-none-seen-yet/after-390.png
- Before: upgrades/side-effects/shots/metrics-none-seen-yet/before-1280.png
- After: upgrades/side-effects/shots/metrics-none-seen-yet/after-1280.png

Tier 1. Runtime file: src/core/ProjectMetrics.ts, src/server/ProjectMetricsService.ts, src/data/awareness/project-metrics.md, dashboard/console/project-metrics-model.js. Test file: tests/unit/ProjectMetrics.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/project-metrics-model.test.ts, tests/e2e/project-metrics-alive.test.ts.

- **Harm removed.** Some numbers of a project count how often something happened. When the program looked through all cases and found none, the page said "Not measured yet". That was untrue: it was measured, and the answer was none. The line below it even named how many cases had been looked at.
- **Smallest change.** One optional field with a few words of the project, one rule in the function that judges a number, one rule where a printed line is read, and one line on the page.
- **Left out on purpose.** Every number without the new words, the colour, the result that decides about a project, the checks beside it, goals and dates, and how often a program runs.
- **Over-block and under-block.** A list with the words at a result or at a check is refused, like every other wrong entry in such a list. The page then says that the list was refused, and names the reason.
- **Failure.** Every doubt leads to the old words: no cases, too few, an old time, a time in the future, a missing or wrong value, or a reason for a failure.
- **Does the server wait?** Nothing waits.
- **Layer and authority.** No new authority. Who may open the page or write the list of a project is decided as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that measures a project judges its numbers and sends the finished answer to the others, with the words in it. A machine with an older version shows the number with its older words.
- **External surfaces.** The metrics page of a project in the dashboard.
- **Rollback.** Revert the commit. A list that already carries the words is still accepted, and the field is then ignored.
- LIVE: on with the installation

### Seen before

- **Searched:** the function that judges a number, the words of the page, the place where a reading is stored, and the text behind the tap.
- **Found:** a reading without a value has one single meaning today, a failed measurement. The stored reading already holds the number of cases and, when the program failed, the reason.
- **Used again:** both. The new rule asks for enough cases and for no reason.
- **Differs:** nothing is stored anew. The words come from the list the project writes anyway.
- **Honest limit:** the page believes a program that says it found none, as it believes every number a program prints; a second reader can confirm a program, as before. A number without a day for its goal, in a project that has no number at all, shows its goal and not the words.

### Constitution check

One completed run on the record on 30 December 2026 at 10:08 Pacific, 113 standards, 2 possible points, all answered here:

- **A limit of forty characters (Judgment Within Floors):** right, and changed. The limit would have refused the whole list of a project for one long word, and no harm was ever seen that asks for it. It is taken out; longer words wrap on the page.
- **A program that looked in the wrong place (Verify the State, Not Its Symbol):** the page believes what a program counted, for this answer as for every number. What can be checked is checked: enough cases, a fresh time, an outright "none", and no reason for a failure. Whether a program counts the right thing is the question of the second reader, whose word stands on the page as before.

### Framework generality

The page and the judge belong to the server and are the same for every program a session runs in.

## Member: The practice quiz asks only questions with a settled answer

- **Harm:** practice runs measure what an agent still knows after its conversation is shortened. Part of the questions were unfair in both directions. Some asked about tool output that nobody needed any more, so a good summary looked bad. For others the expected answer stood only in the summary, so a summary was compared with itself and looked good. A number made of such questions must not decide anything.
- **Smallest change:** single passages are taken only from what was said, one from each fifth of it. One check before the quiz drops every question whose original words do not give the expected answer. What is dropped is counted.
- **Left out on purpose:** the words the answers are graded by; the summary itself; the real shortening, which stays switched off; facts that stand only in tool output; every page and setting.

### Summary of the change

selectProbeMaterial draws the independent passages from the kinds of entry somebody said, leaves out machine text, remarks in passing and passages the packet carries whole, and takes one from each fifth. settleQuestions sends every question with exactly the words the grader will see to one model call and believes a yes only if the reply quotes them and the quotation stands there. The runner drops the others, counts them as unsettled or wordless, and ends a run that keeps fewer than ten questions or none on a single passage. The grader number goes from 3 to 4, so older runs are not added to new ones.

### Decision-point inventory

One, inside a practice run: is this question asked. The model proposes, the code confirms the quotation. It decides nothing about a real conversation.

### 1. Over-block

The check can drop a fair question. It is counted and kept for a reader.

### 2. Under-block

Four limits stay. Facts that stand only in tool output and are never mentioned are not tested. Points known only from an earlier summary have no original words left; they are counted apart. That a point has no words is said by the writer of the question and not checked by the program. Two short openings of machine notices still pass as something said, and so does a notice of our own that carries the mark of a chat.

### 3. Level-of-abstraction fit

Simplest sound route: where the questions are made, before anything is answered. Repairing the grades afterwards would have meant judging with the answers in view.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli in the questions and the check: they read the conversation in one common form. A practice run starts only where it started before.

### 4. Signal and authority

No authority changes. The check can only leave out a question of a practice run. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

One judgment is added: whether the original words of a question give its expected answer. It is asked of a model with the words themselves, and code confirms every quotation. It sees neither the summary nor an answer.

### 5. Interactions

The summary counts only runs of the newest grader number. Runs of the earlier number stay on record and no longer count, so the count begins again.

### 6. External surfaces

None new. The page of the practice runs shows the two new endings with the words it already has for a step that did not work.

### 7. Multi-machine posture

A practice run and its records stay on the computer where the conversation runs, as before. Nothing is sent to another one.

### 8. Rollback cost

Revert the commit. Records already written stay readable; the older grader number then counts again.

### Conclusion

Practice runs ask only questions whose answer stands in the original words. That the questions of real runs are fair is not shown by the tests; a reader looks at the first three runs after the installation. The questions of one practice run were read by a reader who saw neither answers nor grades. A considerable part was unfair, of both kinds named above. The new selection and the check were then tried on the same material before the code was read.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The count of practice runs begins again with grader 4. For its first three runs a reader who sees neither answers nor grades looks at the questions, the dropped ones included.

### Evidence pointers

tests/unit/fold-probe.test.ts, tests/unit/fold-grade.test.ts, tests/unit/fold-shadow-runner.test.ts, tests/unit/fold-calls-no-eligible-login.test.ts, tests/e2e/context-budget-fold-shadow-alive.test.ts. The questions of one practice run were read by a reader who saw neither answers nor grades. A considerable part was unfair, of both kinds named above. The new selection and the check were then tried on the same material before the code was read.

### Seen before

- **Searched:** the code that writes, answers and grades the quiz, and the notes of its earlier repairs.
- **Found:** earlier repairs keep a missing or failed grade from counting as nothing lost, and record what each question was judged by.
- **Differs:** none of them looks at whether the question itself was fair before it is asked.

### Constitution check

The check was run once: 113 standards, four possible points, all answered here. None changed the code.

- **Is one passage from each fifth a blind quota?** It is a sample for a measurement, not a choice about work. The questions about the points the summary names are asked besides it, as many as there are points. The sample exists to look also where nobody thought of looking, so it must not be chosen by what seems important.
- **Is the floor of ten questions a rule without a look at the case?** It stops no work and refuses no agent anything. It only keeps a thin practice run out of a number. One was needed: a practice run was seen in which a considerable part of the questions was unfair, and after dropping such questions a few could be left and look like a result. Without a question on a single passage a run only repeats what the summary itself named. Such a run stays on record with its reason and its counts.
- **Is the writer's word that a point has no original words checked?** Not by the program, and the record says so. These questions are counted apart in every run and kept in the private evidence file, and the reader of the first three runs looks at them.
- **Does the reading of the first three runs depend on memory?** It is part of the written rule by which the count is judged, fixed before the first run. The runs that are read are named by the record itself.

### Second-pass review

**Reviewer:** Instar Benchmark, another session than the builder. The code was built by Context Budget. The design was read before by an Opus 5.6 reader who had not written it; the first design did not pass.

**Verdict:** PASS on the code, on 29 December 2026, by reading the four source files whole together with the question writer and the summary around them. The moved head was passed as well, see the last point.

1. The choice of passages is right: only what was said, one from each fifth, without what the packet carries whole.
2. No way was found by which a known loss leaves through the check: it runs before the answers, and code confirms every quotation. A failed or unreadable check ends the run and never counts as settled.
3. The two new endings are not counted as graded runs, so they can never look good.
4. Found: a comment promised more than is known, that a loss cannot leave through the check. A hard question can still be the one that is dropped. Repaired: the comment now says that the check cannot know which question would be lost.
5. Found: that a point has no original words left is said by the question writer and checked by nobody in the program. Answer: these questions are kept in the private evidence file, and the reader of the first three runs looks at them too.
6. Limit that stays: two openings of machine notices, and a notice of our own that carries the mark of a chat, pass as something said. They are few, and the writer may leave them out.
7. The reviewer did not run the test files. The runs are named in this record.
8. The change was moved to a newer release afterwards. The reviewer compared both heads, found one changed comment and nothing in the imported files that matters here, and passed the moved head on 30 December 2026.

Tier 1. Runtime file: src/monitoring/foldProbe.ts, src/monitoring/foldGrade.ts, src/monitoring/foldShadowLog.ts, src/monitoring/foldShadowRunner.ts. Test file: tests/unit/fold-probe.test.ts, tests/unit/fold-grade.test.ts, tests/unit/fold-shadow-runner.test.ts, tests/unit/fold-calls-no-eligible-login.test.ts, tests/e2e/context-budget-fold-shadow-alive.test.ts.

- **Harm removed.** Practice runs measure what an agent still knows after its conversation is shortened. Part of the questions were unfair in both directions. Some asked about tool output that nobody needed any more, so a good summary looked bad. For others the expected answer stood only in the summary, so a summary was compared with itself and looked good. A number made of such questions must not decide anything.
- **Smallest change.** Single passages are taken only from what was said, one from each fifth of it. One check before the quiz drops every question whose original words do not give the expected answer. What is dropped is counted.
- **Left out on purpose.** The words the answers are graded by; the summary itself; the real shortening, which stays switched off; facts that stand only in tool output; every page and setting.
- **Over-block and under-block.** A fair question can be dropped when the check overlooks its words. Dropped questions are counted and kept in the private evidence file, so a reader can judge the check.
- **Failure.** An unreadable reply of the check is asked for once more. If that fails too, or the call fails or no login is free, the run ends with its reason and does not count. A question the reply does not name is dropped.
- **Does the server wait?** No. The check is one more model call, two at most, inside a practice run in the background.
- **Layer and authority.** No authority changes. The check can only leave out a question of a practice run. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A practice run and its records stay on the computer where the conversation runs, as before. Nothing is sent to another one.
- **External surfaces.** None new. The page of the practice runs shows the two new endings with the words it already has for a step that did not work.
- **Rollback.** Revert the commit. Records already written stay readable; the older grader number then counts again.
- LIVE: after the installation: the first three practice runs, whether their questions are fair, read by somebody who sees neither answers nor grades

### Seen before

- **Searched:** the code that writes, answers and grades the quiz, and the notes of its earlier repairs.
- **Found:** earlier repairs keep a missing or failed grade from counting as nothing lost, and record what each question was judged by.
- **Differs:** none of them looks at whether the question itself was fair before it is asked.

### Constitution check

The check was run once: 113 standards, four possible points, all answered here. None changed the code.

- **Is one passage from each fifth a blind quota?** It is a sample for a measurement, not a choice about work. The questions about the points the summary names are asked besides it, as many as there are points. The sample exists to look also where nobody thought of looking, so it must not be chosen by what seems important.
- **Is the floor of ten questions a rule without a look at the case?** It stops no work and refuses no agent anything. It only keeps a thin practice run out of a number. One was needed: a practice run was seen in which a considerable part of the questions was unfair, and after dropping such questions a few could be left and look like a result. Without a question on a single passage a run only repeats what the summary itself named. Such a run stays on record with its reason and its counts.
- **Is the writer's word that a point has no original words checked?** Not by the program, and the record says so. These questions are counted apart in every run and kept in the private evidence file, and the reader of the first three runs looks at them.
- **Does the reading of the first three runs depend on memory?** It is part of the written rule by which the count is judged, fixed before the first run. The runs that are read are named by the record itself.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli in the questions and the check: they read the conversation in one common form. A practice run starts only where it started before.
