# Side-Effects Review — Group: the Context Budget page lets other requests through

**Version / slug:** `group-context-page-lets-others-pass`

**Change class:** correction — corrects: observed: One visit to the Context Budget page stopped the server while it read the size of every stored file. The page also warned about lost notes when only the record of the agent was missing.; The server read the records of up to fifty conversations and fifty sessions in one go for one question of the Context Budget page.; One test case ended a real terminal session and gave the guard only one more look. An unclear answer of the terminal program then failed the whole run. — surface: the Context Budget page and the recovery check and the measurements behind the Context Budget page and one test of the recovery check

1. **Harm, one per member:** (1) A server with many stored summaries answered nobody else for seconds, and the page could say that recovery did not work although the notes had arrived. (2) Messages, health checks and other pages had to wait until the last record was read. (3) A full test run needed a second try on 1 January 2027. This is likely the cause, not proven.
2. **Smallest change:** (1) The storage totals are measured in the background, and the page answers with the last ones. Missing notes and missing records are counted apart, and the watcher leaves one record for each round. (2) The same calculation is cut into short pieces, and other requests get their turn in between. One calculation runs at a time, and equal questions share it. (3) In one case of one test file the guard may look again, at most twelve times, until the conversation is released.
3. **Left out:** (1) What is stored, the limits, the repairs of the watcher and every notice to a person stay as they are. (2) What is counted, the limits, the fields of the answer and the page stay as they are. The comparison of shortened messages still reads several sessions in one go. (3) The guard itself stays as it is. It still releases nothing on an unclear answer.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The Context Budget page no longer waits for its storage totals | group-context-page-lets-others-pass.md | upgrades/side-effects/context-page-lets-others-pass.eli16.md |
| Other requests go on while the Context Budget page reads its records | group-context-page-lets-others-pass.md | upgrades/side-effects/context-page-lets-others-pass.eli16.md |
| A test looks again when the answer is unclear | group-context-page-lets-others-pass.md | upgrades/side-effects/context-page-lets-others-pass.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** the first two take away one reason each why opening the Context Budget page made everybody else wait, and the third makes a test of its recovery check reliable, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** No setting is added. No setting is added. No setting is added.

## Side-effects questions

1. **Over-block:** A loss older than three days leaves the list of things that need a look. Its line on the page stays. The page itself can take a little longer, because other requests go first between the steps. The test can take a little longer when an answer is unclear.
2. **Under-block:** The totals are normally at most an hour old. If measurements fail, they grow older, and the page does not say so yet. The answer carries the time of the last good one. One very large conversation or one slow read of the database can still hold up the server for that step. A guard that never releases the conversation still fails the test after twelve looks.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. No decision changes. No new right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The trial that sends only changes still waits for a clean recovery check, and both kinds of gaps still stop it. A failed calculation answers everybody who waits for it with the same error as before and is not kept. Only test code changes. The program that is installed stays the same.
6. **External surfaces:** The two readings for the storage and for the recovery check carry the new counts and times; The route for the measurements keeps its fields; None for the test case.
7. **Multi-machine posture:** Each computer measures its own storage and reports its own recovery counts. Each computer answers from its own records, as before. No difference between computers for the test case.
8. **Rollback cost:** revert the commit, or one member's files. For the storage totals: revert. Nothing stored has to be repaired. For the calculation in pieces: revert. Nothing is stored. For the test case: revert. Nothing is stored.

## Framework generality

The recovery check covers Claude Code and Codex with their own rules. The page names the other apps as well. The measurements cover the sessions of every framework that leaves records, as before. No framework difference for the test case.

## Self-action

unbounded-self-action: one timer is added, which measures the storage totals once an hour.

## Tests

- Without the repair exactly fourteen of the 183 cases in its six test files fail. With it all 31791 cases of the 878 named files pass. Ten more are switched off in main itself.
- Without the repair exactly three of the ten cases in its two test files fail. With it all 38444 cases of the 1582 named files pass. Eleven more are switched off in main itself.
- On a Linux computer, joined with main, 115 files pass with 19201 cases, none left out. In a trial on a Mac with one unclear answer on purpose the old form fails and the new form passes.

## 6b. Operator-surface quality

The Context page shows share and time of lost notes. No page looks different for the calculation in pieces. No page changes for the test case.

## 6c. Delight the user

You open the Context Budget page, and your messages go on.

The pictures come from a real browser with invented content.

The Context page with one thing that needs a look, and its recovery check, 390 and 1280 points wide, the same invented counts in both:

- Before: upgrades/side-effects/shots/context-recovery/before-needs-390.png
- After: upgrades/side-effects/shots/context-recovery/after-needs-390.png

- Before: upgrades/side-effects/shots/context-recovery/before-needs-1280.png
- After: upgrades/side-effects/shots/context-recovery/after-needs-1280.png

- Before: upgrades/side-effects/shots/context-recovery/before-recovery-390.png
- After: upgrades/side-effects/shots/context-recovery/after-recovery-390.png

- Before: upgrades/side-effects/shots/context-recovery/before-recovery-1280.png
- After: upgrades/side-effects/shots/context-recovery/after-recovery-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One timer is added: the storage totals are measured a few minutes after the start of the server and then once an hour. One measurement a few minutes after the start and then once an hour. A failed one is not repeated faster. Each calculation ends after at most fifty conversations, fifty sessions and one pass over the list of purposes. A failed one is not repeated by itself. At most twelve looks, and it ends as soon as the conversation is released.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The Context Budget page no longer waits for its storage totals: Earlier landed changes: none near. Words searched: totals, storage, kinds, gaps, apart, notes, budget, watcher.
  - Other requests go on while the Context Budget page reads its records: Earlier landed changes: none near. Words searched: calculation, fifty, measurements, calculate, budget, equal, requests, context.
  - A test looks again when the answer is unclear: 2026-12-30 #5723 "A late answer stays late in the test of the session start"; 2027-01-01 #5813 "Two tests compare questions with checks"; 2026-12-25 #5205 "A server that ended comes back in seconds, also as the last session".
- **Differs:** The page and the recovery check existed. New are the measurement aside and the two separate counts. The calculation existed. New is that it gives way between its steps. The test existed. New are the further looks.

## Constitution check

Checked for each change by 1 January 2027 (one check for the storage totals; one check for the calculation in pieces; one check for the test case), every run completed; every point is answered in the member's record: One completed check for the storage totals with four possible points, all answered in the record, One completed check for the calculation in pieces with four possible points, all answered in the record, One completed check for the test case with two possible points, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/context-recovery/before-needs-390.png, upgrades/side-effects/shots/context-recovery/after-needs-390.png, upgrades/side-effects/shots/context-recovery/before-needs-1280.png, upgrades/side-effects/shots/context-recovery/after-needs-1280.png, upgrades/side-effects/shots/context-recovery/before-recovery-390.png, upgrades/side-effects/shots/context-recovery/after-recovery-390.png, upgrades/side-effects/shots/context-recovery/before-recovery-1280.png, upgrades/side-effects/shots/context-recovery/after-recovery-1280.png. Before, the page says for every app that recovery is not working. After, it gives the share and the last time, and an app with only an incomplete record of the agent is no longer a warning. The counts in the pictures are made up.

## Member: The Context Budget page no longer waits for its storage totals

- **Harm:** Opening the Context Budget page could stop a server with many stored summaries for seconds, because the answer first read the size of every stored file. The page also warned about lost notes when only the record of the agent was missing.
- **Smallest change:** Measure the storage totals in the background and answer with the last ones. Count missing notes apart from missing records and use those counts on the page. Let the watcher leave one record for each round.
- **Left out on purpose:** A second question of the same page still reads many files in one go. Its change is written, read and follows right behind this one. Until then opening the page can still hold up the server. What is stored, the limits, the repairs of the watcher and every notice to a person stay as they are.

### Summary of the change

The sizes come from a background measurement, the recovery check counts two kinds of gaps apart, and the watcher records every round.

### Decision-point inventory

The two totals and their time change together. Cut notes count as missing notes. An app whose record is not written by our hook is judged by its notes alone.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

The totals are normally at most an hour old. If measurements fail, they stay as they were and grow older. The page does not say so yet; the answer carries the time of the last good one.

### 3. Level-of-abstraction fit

Simplest sound route: The measurement stands where the store is built, so every reader gets the same totals. The two kinds of gaps are told apart where the check already knows both.

### Framework generality

The recovery check covers Claude Code and Codex with their own rules. The page names the other apps as well.

### 4. Signal and authority

The recovery check still counts both kinds of gaps as a difference, as before. The page only describes them apart. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

Counts and times decide. No model is asked.

### 5. Interactions

The trial that sends only changes still waits for a clean recovery check, and both kinds of gaps still stop it. Ordinary shortening never depended on it, so the sentence that said otherwise is gone.

### 6. External surfaces

The Context page, the list of things that need a look, and the two readings GET /context-budget/layers and GET /context-budget/sentinel.

### 6b. Operator-surface quality

One row says how many shortened conversations came back without all their notes, and when it last happened. It asks for nothing. The line of each app stands further down with its own count. In the invented example the 500 cases belong only to the two apps that lost notes, 300 and 200. The third app got all its notes back, so its 50 cases are not part of the 500 and it has no warning.

### 6c. Delight the user

The old title said that recovery was not working on this machine, also after one loss in hundreds. The new one gives the share and the time. The pictures use invented counts in an isolated web page, in a desktop browser at phone and desktop width in the dark theme. They do not test an installed server, a physical phone or the light theme.

#### The row that needs a look, at 390 pixels

- Before: upgrades/side-effects/shots/context-recovery/before-needs-390.png

![Row at 390, before](shots/context-recovery/before-needs-390.png)

- After: upgrades/side-effects/shots/context-recovery/after-needs-390.png

![Row at 390, after](shots/context-recovery/after-needs-390.png)

#### The lines of the apps, at 390 pixels

- Before: upgrades/side-effects/shots/context-recovery/before-recovery-390.png

![Lines at 390, before](shots/context-recovery/before-recovery-390.png)

- After: upgrades/side-effects/shots/context-recovery/after-recovery-390.png

![Lines at 390, after](shots/context-recovery/after-recovery-390.png)

#### The row that needs a look, at 1280 pixels

- Before: upgrades/side-effects/shots/context-recovery/before-needs-1280.png

![Row at 1280, before](shots/context-recovery/before-needs-1280.png)

- After: upgrades/side-effects/shots/context-recovery/after-needs-1280.png

![Row at 1280, after](shots/context-recovery/after-needs-1280.png)

#### The lines of the apps, at 1280 pixels

- Before: upgrades/side-effects/shots/context-recovery/before-recovery-1280.png

![Lines at 1280, before](shots/context-recovery/before-recovery-1280.png)

- After: upgrades/side-effects/shots/context-recovery/after-recovery-1280.png

![Lines at 1280, after](shots/context-recovery/after-recovery-1280.png)

### 7. Multi-machine posture

Each computer measures its own storage and reports its own recovery counts. Losses are added up per computer. A page that reads an older server without the new counts keeps the old title and leaves out the sentence that was not true.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The totals no longer cost a walk per visit, and a warning means that notes were really missing. Without the change, fourteen planned comparisons fail. The answer reads file sizes, overlapping questions repeat the walk, quiet rounds leave no record, a missing record counts like missing notes, and the page warns without a share or a time.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The measurement runs a few minutes after the start and then every hour with one timer, never two at a time, and ends with the server. It deletes, sends and repairs nothing.

### Evidence pointers

tests/e2e/context-layer-store-alive.test.ts, tests/integration/context-layer-store.test.ts, tests/unit/ContextBudgetSentinel.test.ts, tests/unit/codex-seed.test.ts, tests/unit/compaction-canary.test.ts, tests/unit/console-context.test.ts. Without the change, fourteen planned comparisons fail. The answer reads file sizes, overlapping questions repeat the walk, quiet rounds leave no record, a missing record counts like missing notes, and the page warns without a share or a time.

### Seen before

- **Searched:** The layers answer, the store, the recovery check, the watcher and the page.
- **Found:** An earlier change let another watcher read without holding up the server. Another stopped reading finished files again.
- **Difference:** Here the answer itself walked every file. The walk moves out of the answer, and no stored data changes.

### Constitution check

One completed run, 113 standards, four possible points, answered here. The code stays; two texts of this record were corrected.

- **A loss four days old disappears.** It leaves only the list of things that need a look. The line of the app stays on the page with its count and the time of the last loss, without a limit. An app that never got its notes back stays in the list as well. Nobody can repair one past loss by looking at it, and the old page warned about it forever, so a fresh loss could not be told from an old one.
- **The totals can be older than an hour.** Right, when a measurement fails. The first text promised an hour; the record now says that the last totals stay until a measurement succeeds. The answer carries the time of the measurement. The page does not show it yet. Nothing is decided by these totals.
- **The hourly walk has no backoff and no bound.** It is never repeated faster after a failure; the next one comes an hour later, so a fault cannot make it run more often. One walk runs at a time, reads one file entry after the other, goes at most seven folders deep, like the count it replaces, and lets other work run in between. Before this change every visit caused the same walk.
- **A second cause is left for another change.** It is not left open: that change is written and its code has been read, and it follows right behind this one. This record says plainly that one of two causes is gone, so nobody takes the page for repaired.

### Second-pass review

**Reviewer:** Context Budget, another session than the builder. The code was drafted by a Codex builder of Increasing Throughput after a design of the reviewer.

**Verdict:** PASS on the code, on 1 January 2027, in two rounds.

1. The reviewer read the whole source difference and the tests of both rounds, without running them.
2. Does a question still read a file size? No. It gets the last totals, or none before the first measurement. One walk runs at a time, and it lets other work run between files.
3. Can totals of two different moments stand together? No. Both totals and their time are replaced in one step, and a failed walk replaces nothing.
4. Does the first round count something wrong? Yes, and it was changed. It counted a case as lost when the notes had arrived and only the agent's own record was missing. The two are counted apart now, and only missing or cut notes warn.
5. Was a sentence on the page untrue? Yes. It said that no context is shortened until recovery works. Ordinary shortening never stopped, so the sentence is gone, also for an older server.
6. Can a serious loss hide behind the limit of three days? No. When an app never got its notes back, the row stays without a time limit and comes before the smaller losses.
7. Does the watcher record a round twice? No. A skipped overlapping round leaves no second record, and its own last error stays apart from the recorded first failed step.
8. Limits that stay: a second question of the page still reads files in one go, the totals can be an hour old, or older after failed measurements, and a single case with a missing record reads "all 1 cases".

Pictures opened by Dashboard Makeover, which did not build the change, at 390 and 1280 pixels on 1 January 2027, with a yes:
- shots/context-recovery/before-needs-390.png
- shots/context-recovery/after-needs-390.png
- shots/context-recovery/before-recovery-390.png
- shots/context-recovery/after-recovery-390.png
- shots/context-recovery/before-needs-1280.png
- shots/context-recovery/after-needs-1280.png
- shots/context-recovery/before-recovery-1280.png
- shots/context-recovery/after-recovery-1280.png

Tier 1. Runtime file: dashboard/console/context-model.js, src/commands/server.ts, src/monitoring/ContextBudgetSentinel.ts, src/monitoring/compactionCanary.ts, src/monitoring/contextBudgetSentinelBoot.ts, src/monitoring/contextLayers/contextLayersBoot.ts. Test file: tests/e2e/context-layer-store-alive.test.ts, tests/integration/context-layer-store.test.ts, tests/unit/ContextBudgetSentinel.test.ts, tests/unit/codex-seed.test.ts, tests/unit/compaction-canary.test.ts, tests/unit/console-context.test.ts.

- **Harm removed.** Opening the Context Budget page could stop a server with many stored summaries for seconds, because the answer first read the size of every stored file. The page also warned about lost notes when only the record of the agent was missing.
- **Smallest change.** Measure the storage totals in the background and answer with the last ones. Count missing notes apart from missing records and use those counts on the page. Let the watcher leave one record for each round.
- **Left out on purpose.** A second question of the same page still reads many files in one go. Its change is written, read and follows right behind this one. Until then opening the page can still hold up the server. What is stored, the limits, the repairs of the watcher and every notice to a person stay as they are.
- **Over-block and under-block.** A loss older than three days leaves the list of things that need a look, except when an app never got its notes back. Its line on the page stays. With exactly one checked case whose record is missing, the line reads "all 1 cases".
- **Failure.** If a measurement fails, the last totals and their time stay. Before the first one the totals are absent, and the page already leaves out totals it does not get. If the watcher cannot write its record, the round goes on.
- **Does the server wait?** The answer no longer reads file sizes. The measurement lets other work run between files. A second question of the page still reads files in one go, which stays for its own change.
- **Layer and authority.** The recovery check still counts both kinds of gaps as a difference, as before. The page only describes them apart. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer measures its own storage and reports its own recovery counts. Losses are added up per computer. A page that reads an older server without the new counts keeps the old title and leaves out the sentence that was not true.
- **External surfaces.** The Context page, the list of things that need a look, and the two readings GET /context-budget/layers and GET /context-budget/sentinel.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after the installation: one question to the page answers with the totals and their time, the lines show share and time, and the watcher leaves a record of a quiet round

### Seen before

- **Searched:** The layers answer, the store, the recovery check, the watcher and the page.
- **Found:** An earlier change let another watcher read without holding up the server. Another stopped reading finished files again.
- **Difference:** Here the answer itself walked every file. The walk moves out of the answer, and no stored data changes.

### Constitution check

One completed run, 113 standards, four possible points, answered here. The code stays; two texts of this record were corrected.

- **A loss four days old disappears.** It leaves only the list of things that need a look. The line of the app stays on the page with its count and the time of the last loss, without a limit. An app that never got its notes back stays in the list as well. Nobody can repair one past loss by looking at it, and the old page warned about it forever, so a fresh loss could not be told from an old one.
- **The totals can be older than an hour.** Right, when a measurement fails. The first text promised an hour; the record now says that the last totals stay until a measurement succeeds. The answer carries the time of the measurement. The page does not show it yet. Nothing is decided by these totals.
- **The hourly walk has no backoff and no bound.** It is never repeated faster after a failure; the next one comes an hour later, so a fault cannot make it run more often. One walk runs at a time, reads one file entry after the other, goes at most seven folders deep, like the count it replaces, and lets other work run in between. Before this change every visit caused the same walk.
- **A second cause is left for another change.** It is not left open: that change is written and its code has been read, and it follows right behind this one. This record says plainly that one of two causes is gone, so nobody takes the page for repaired.

### Framework generality

The recovery check covers Claude Code and Codex with their own rules. The page names the other apps as well.

## Member: Other requests go on while the Context Budget page reads its records

- **Harm:** The Context Budget page asks for its measurements with one question. The server read the records of up to fifty conversations and fifty sessions for it in one go, and answered nobody else for seconds.
- **Smallest change:** Cut the same calculation into short pieces and let other requests through between them. Run one calculation at a time and share it between equal questions.
- **Left out on purpose:** What is counted, the limits, the fields of the answer and the page stay as they are. A single read of the database or of one conversation cannot be interrupted. The comparison of shortened messages reads several sessions in one go as well and is not part of this change.

### Summary of the change

One generator holds the calculation. The direct function runs it to the end; the route waits for the next turn of the server at every step.

### Decision-point inventory

Equal questions share a calculation only while the same store is in use. If the store was replaced meanwhile, the result is given to those who asked and not kept.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

One very large conversation or one slow database read can still hold up the server for that step.

### 3. Level-of-abstraction fit

Simplest sound route: The calculation stays in one place and both callers use it, so the direct function and the route cannot drift apart.

### Framework generality

The measurements cover the sessions of every framework that leaves records, as before.

### 4. Signal and authority

No decision changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is involved.

### 5. Interactions

The sizes of the other question of this page are measured in the background by a neighbouring change. Each works without the other.

### 6. External surfaces

GET /context-budget/metrics, with the same fields.

### 7. Multi-machine posture

Each computer answers from its own records, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The same figures arrive, and other work no longer waits for all of them. Without the change, three planned comparisons fail. Other work gets no turn during a question over several conversations, two equal questions calculate twice, and a failure reaches only one of two waiting questions.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer and no retry is new. The line of waiting calculations is as long as the number of different questions asked at that moment.

### Evidence pointers

tests/e2e/context-budget-metrics-alive.test.ts, tests/integration/context-budget-metrics-route.test.ts. Without the change, three planned comparisons fail. Other work gets no turn during a question over several conversations, two equal questions calculate twice, and a failure reaches only one of two waiting questions.

### Seen before

- **Searched:** The route, the calculation, its callers and its tests.
- **Found:** Other long readings of the server already give way between their steps.
- **Difference:** This one ran to its end in one go, and two equal questions could follow each other with the same work.

### Constitution check

One completed run, 113 standards, four possible points, answered here. Nothing was changed for them.

- **The line of waiting questions has no fixed length.** True, and no new load. Before, every such question also waited for the ones before it, and everything else on the server waited with them. Equal questions now share one place in the line, and a finished answer serves them for thirty seconds. Only signed-in callers can ask, and the page asks one single question.
- **A waiting question has no greatest age.** Every calculation has an end: at most fifty conversations, fifty sessions and one pass over the list of purposes. A failed one frees the line at once. Nothing is stored for later that could stay behind.
- **Why only one at a time?** Side by side, two calculations would read the same files and the same database twice and take more of the server's turns away from everybody else. That is the harm this change removes. A small question may wait for a large one, as it did before.
- **The longest single read is measured only after the installation.** It depends on the records of a real installation and cannot be shown with invented ones. The measurement is written down in the work record of this change, with its owner and the value that is wanted. If a single read turns out to be long, that read gets its own repair.

### Second-pass review

**Reviewer:** Context Budget, another session than the builder. The code was drafted by a Codex builder of Increasing Throughput after a design of the reviewer.

**Verdict:** PASS on the code, on 1 January 2027.

1. The reviewer read the whole source difference and the tests, without running them.
2. Is the calculation still the same? Yes. It stands once, as a generator. The direct function runs it to the end and the route takes a break at each step. A case compares both answers over the same records.
3. Is there a break after every long step? Yes: after the list of sessions, after each session, after each of the seven readings of a conversation and after each entry of the list of purposes.
4. Can two calculations run side by side? No. Equal questions share one, different ones wait in line, also after the store was replaced.
5. Is a failure kept? No. Everybody who waits gets the known error, the line goes on, and the next question calculates again.
6. Can an old answer survive a replaced store? No. It is neither joined nor kept for another store.
7. What happens to a record that disappears between two steps? It counts as missing, as before. The answer was never a picture of one single moment for files that change meanwhile.
8. A limit that stays: one single read cannot be interrupted. How long the longest one takes on a large installation is measured after the installation.

Tier 1. Runtime file: src/monitoring/contextBudgetMetrics.ts, src/server/routes.ts. Test file: tests/e2e/context-budget-metrics-alive.test.ts, tests/integration/context-budget-metrics-route.test.ts.

- **Harm removed.** The Context Budget page asks for its measurements with one question. The server read the records of up to fifty conversations and fifty sessions for it in one go, and answered nobody else for seconds.
- **Smallest change.** Cut the same calculation into short pieces and let other requests through between them. Run one calculation at a time and share it between equal questions.
- **Left out on purpose.** What is counted, the limits, the fields of the answer and the page stay as they are. A single read of the database or of one conversation cannot be interrupted. The comparison of shortened messages reads several sessions in one go as well and is not part of this change.
- **Over-block and under-block.** The page itself can take a little longer, because other requests go first between the steps. Different questions wait for each other.
- **Failure.** A failed calculation answers everybody who waits for it with the same error as before. It is not kept, and the next question calculates again.
- **Does the server wait?** Between the steps the server handles other requests. Within one step it still waits for one read.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer answers from its own records, as before.
- **External surfaces.** GET /context-budget/metrics, with the same fields.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after the installation: one question to the page while the health of the server is asked several times a second; the longest wait is compared with the one before

### Seen before

- **Searched:** The route, the calculation, its callers and its tests.
- **Found:** Other long readings of the server already give way between their steps.
- **Difference:** This one ran to its end in one go, and two equal questions could follow each other with the same work.

### Constitution check

One completed run, 113 standards, four possible points, answered here. Nothing was changed for them.

- **The line of waiting questions has no fixed length.** True, and no new load. Before, every such question also waited for the ones before it, and everything else on the server waited with them. Equal questions now share one place in the line, and a finished answer serves them for thirty seconds. Only signed-in callers can ask, and the page asks one single question.
- **A waiting question has no greatest age.** Every calculation has an end: at most fifty conversations, fifty sessions and one pass over the list of purposes. A failed one frees the line at once. Nothing is stored for later that could stay behind.
- **Why only one at a time?** Side by side, two calculations would read the same files and the same database twice and take more of the server's turns away from everybody else. That is the harm this change removes. A small question may wait for a large one, as it did before.
- **The longest single read is measured only after the installation.** It depends on the records of a real installation and cannot be shown with invented ones. The measurement is written down in the work record of this change, with its owner and the value that is wanted. If a single read turns out to be long, that read gets its own repair.

### Framework generality

The measurements cover the sessions of every framework that leaves records, as before.

## Member: A test looks again when the answer is unclear

### Three questions

1. **Harm removed, and how often:** on 1 January 2027 a full test run needed a second try, because one case of `tests/e2e/context-budget-sentinel-lifecycle.test.ts` found a conversation still held that it expected to be released. The case ends a real terminal session and then lets the guard look once more. The guard asks tmux whether the session is gone. When tmux gives no clear answer, for example because it is too slow, the guard keeps the conversation held and asks again at its next look. That is right, and the case had no next look. This is likely the cause, not proven: the run does not show what tmux answered.
2. **Smallest change:** one case of one test file. The guard may look again, at most twelve times, until the conversation is released.
3. **Left out on purpose:** the guard itself. It still releases nothing on an unclear answer, and its time limit for the question to tmux stays.

### What is known and what is inferred

- The case no longer shows that a single later look is enough. It shows that the conversation is released while the guard still tries.
- If tmux gives no clear answer until the guard gives up, the case still fails.

### What changes

- **One case** repeats the last step, the look of the guard, until the conversation is released, at most twelve times. The case before it in the same file also uses twelve looks.
- **Everything else** the case compares is the same as before: the session is really ended, a clear answer of tmux says so, and the conversation ends up released.

### 1. Over-block

None.

### 2. Under-block

A release that comes up to eleven looks late is no longer noticed by this case. A case with a stand-in for tmux, in `tests/unit/ContextBudgetSentinel.test.ts`, still does: with clear answers it expects the conversation held at the first look and released at the next.

### 3. Level-of-abstraction fit

In the test, because the wrong assumption stands there.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None for the product. The test gets one limit: twelve looks. Reason: the guard looks every five minutes and gives up after 45 minutes, or after twelve tries, and then tells the person. Twelve looks cover that whole time; a look after it changes nothing. The neighbouring case uses the same number.

### 5. Interactions

None.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
unbounded-self-action: none. No restart, repeat, notice or message is added to the product.

### Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a red test is repaired, also when it is rare. Required outcome: the case does not fail only because tmux once gave no clear answer. Failure prevented: a red run of a change that has nothing to do with it. Guard: a trial in which the guard gets one unclear answer on purpose; the old form fails in it with the message of the real run, and the new form passes.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of this test file and the earlier repairs of tests that ask tmux
- **Nearest record:** the landed change that made the test itself wait for a clear answer of tmux
- **Found:** it changed the questions the test asks, and did not look at the same question asked by the guard
- **Differs:** here the guard gets its next look

### Constitution check

One run was completed on 1 January 2027, 11:02, with 113 standards checked. Two remarks, both about the limit of twelve looks in the test:

- **Judgment Within Floors:** the limit is kept, and the reason is now named. It follows the guard: that one looks every five minutes and gives up after 45 minutes, or after twelve tries, and then tells the person. Twelve looks cover that whole time, so the test does not end before the guard does.
- **No Unbounded Loops:** kept. The loop is bounded, and it ends as soon as the conversation is released. Waiting longer between the looks would change nothing here, because the time between them is only simulated in the test.

After the run only words in the papers were changed: the reason for the limit, and two sentences that now name the time in which the guard tries. The code did not change.

### Second-pass review

**Reviewer:** Reader: Codex Builder Two, a session that did not write this change. CODE PASS, 1 January 2027; the difference, the code of the guard and the records of the trials were read, no tests were run by the reader. The reader confirms that a later look still asks the real tmux for a clear answer before anything is released, and named the limit: this case no longer notices a release that comes up to eleven looks late. The cases with a stand-in for tmux still do. The trials support the proposed cause; they do not show what happened in the original run.
