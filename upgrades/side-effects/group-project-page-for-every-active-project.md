# Side-Effects Review — Group: the project page shows numbers from other machines, purpose and missed steps, for all active projects

**Version / slug:** `group-project-page-for-every-active-project`

**Change class:** capability — ladder: not applicable: the existing project metrics page reads through the existing paired connection

1. **Harm, one per member:** (1) A project could appear unmeasured when a different computer took the lead, even while the original computer kept measuring it. (2) A project number alone does not explain why it matters or who proposed its goal. (3) A project could miss a dated step on its way without the page saying so: the overview still said "Too early to say". Seen on 27 December 2026. (4) A project could appear in Work but have no Metrics page because it was listed in the registry alone.
2. **Smallest change:** (1) The page asks the paired computers for their own measurements, keeps the time of the measurement, and prefers the local definition where one exists. LIVE: on with the installation. (2) The page shows the purpose and the proposed goal separately, and quotes a passage only when the original message confirms who wrote it and what it says. LIVE: on with the installation, for projects with a prepared purpose record. (3) The first step whose day has passed stands beside each number, with its day and the reading of now. LIVE: on with the installation. (4) Work and Metrics share the rule that adds active projects of the registry, and the key of a project keeps each reading with its own project. LIVE: on with the installation.
3. **Left out:** (1) The measuring program and its files stay on the original computer, and a number from another computer cannot complete a milestone here. (2) Missing history leaves the proposal visible without a quotation, and the page does not say whether a proposal is a good idea. (3) The page shows what is still short today; it does not say whether an earlier step was reached on time. (4) Only Metrics is available on a project without tracking; other apps still require tracking, and the owner can remove Metrics.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Project numbers are shown where they were not measured, with their source | group-project-page-for-every-active-project.md | upgrades/side-effects/project-page-for-every-active-project.eli16.md |
| A project shows why it exists and who proposed its goal | group-project-page-for-every-active-project.md | upgrades/side-effects/project-page-for-every-active-project.eli16.md |
| A step of a project that passed without being reached is said beside its number | group-project-page-for-every-active-project.md | upgrades/side-effects/project-page-for-every-active-project.eli16.md |
| A project that stands only in the registry has its page with numbers | group-project-page-for-every-active-project.md | upgrades/side-effects/project-page-for-every-active-project.eli16.md |

The four changes stand on each other in this order and change the same page with the project numbers (`dashboard/console/project-metrics-model.js`, `dashboard/console/project-metrics.js`, `src/commands/server.ts`, `src/data/awareness/project-metrics.md`, `src/server/ProjectMetricsService.ts`, `src/server/projectMetricsRoutes.ts`, `tests/e2e/project-metrics-alive.test.ts`, `tests/unit/ProjectMetricsService.test.ts`, `tests/unit/project-metrics-model.test.ts`). The joined run tests all of them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one shows a number that another computer measured, one shows why the project exists and who set which goal, one says when a dated step was missed, and one gives every active project its page, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the project numbers a revert does. For the purpose of a project a revert does. For the steps of a project a revert does. For the page of every active project a revert does.

## Side-effects questions

1. **Over-block:** A local definition takes priority even when another computer has a more recent number. A real quotation without a readable reference is left out. A step that was reached late gives no warning any more once the number is good enough. A pinned link can stay in a paused project and then says that the project is not known.
2. **Under-block:** After a restart, before the first successful read, the page says "Not measured" although another computer may have a number. Without a prepared purpose record a project shows no purpose. A number that is not fresh cannot prove a missed step, so its line stays grey. If only the leading computer knows a project, the other computers show neither its row nor its page.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The access check in front of the read stays, and another computer cannot start a program through it. The check that the reader is the owner comes before the search for the original message. The line only shows what was measured and allows nothing. A project without tracking gets Metrics and no other app. See docs/signal-vs-authority.md.
5. **Interactions:** The four changes stand on each other in this order and change the same page with the project numbers (`dashboard/console/project-metrics-model.js`, `dashboard/console/project-metrics.js`, `src/commands/server.ts`, `src/data/awareness/project-metrics.md`, `src/server/ProjectMetricsService.ts`, `src/server/projectMetricsRoutes.ts`, `tests/e2e/project-metrics-alive.test.ts`, `tests/unit/ProjectMetricsService.test.ts`, `tests/unit/project-metrics-model.test.ts`). The project numbers use the reads between paired computers that exist, and a page request starts no measurement. The purpose of a project stands above the numbers that the change before it reads; numbers from another computer never bring a quotation with them. The steps are compared with the same number and freshness that the page shows, also when another computer measured it. The pages follow the same list as the Work page, so a tracked project and its entry in the registry count once; the next reading that is due anyway uses that list.
6. **External surfaces:** The details of a project name the computer that measured, and a grey card says when that computer does not answer; A quotation with its day above the numbers of a project, and two parts that open with a tap; A red line for a missed step and a grey one where nobody knows, on the overview and on the page of a project; A Metrics link on the row of every active project in Work.
7. **Multi-machine posture:** Only the computer with the file of the project measures; the others read its result. The purpose is read only on the computer that has the description; numbers from another computer come without it. Each page compares the numbers it received; computers with different readings can differ, and none writes back a decision. Each computer measures the projects of its own list and asks the paired ones for their numbers, as before.
8. **Rollback cost:** revert the commit, or one member's files. A project measured elsewhere appears unmeasured again. Nothing stored changes. The purpose disappears from the page again. Nothing stored changes. A missed step is no longer said on the page. Nothing stored changes. Only tracked projects have a page again. Stored readings keep their keys.

## Framework generality

The page shows the numbers on every engine. The page shows the purpose on every engine. The page shows the steps on every engine. The page exists on every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The project numbers from another computer, joined with main, on 27 and 28 December 2026: without the repair but with the new tests 73 of 84 cases of the eight test files pass and exactly the eleven planned ones fail. With it all 6406 cases of the 453 named files pass; 10 more are switched off in main itself.
- The purpose of a project, joined with main, on 27 and 28 December 2026: without the repair but with the new tests 38 of 45 cases of the four test files pass and exactly the seven planned ones fail. With it all 6399 cases of the 444 named files pass; 10 more are switched off in main itself.
- The steps of a project, joined with main, on 27 and 28 December 2026: without the repair but with the new test 11 of 12 cases of the test file pass and exactly the planned one fails. With it all 706 cases of the 37 named files pass, none skipped.
- The page of every active project, joined with main, on 28 December 2026: without the repair but with the new tests 78 of 82 cases of the three test files pass and exactly the four planned ones fail. With it all 19366 cases of the 155 named files pass; 3 more are switched off in main itself.

## 6b. Operator-surface quality

The page with the numbers of the projects names the source. The page of one project begins with its purpose. The overview says a missed step instead of "Too early to say". The row of a project in Work has its Metrics link.

## 6c. Delight the user

The page says why, how far and what is late.

The pictures come from a real browser with invented content.

All projects. Phone:

- Before: upgrades/side-effects/shots/project-measurements-across-machines/all-before-390.png
- After: upgrades/side-effects/shots/project-measurements-across-machines/all-after-390.png

All projects. Computer:

- Before: upgrades/side-effects/shots/project-measurements-across-machines/all-before-1280.png
- After: upgrades/side-effects/shots/project-measurements-across-machines/all-after-1280.png

One project. Phone:

- Before: upgrades/side-effects/shots/project-measurements-across-machines/one-before-390.png
- After: upgrades/side-effects/shots/project-measurements-across-machines/one-after-390.png

One project. Computer:

- Before: upgrades/side-effects/shots/project-measurements-across-machines/one-before-1280.png
- After: upgrades/side-effects/shots/project-measurements-across-machines/one-after-1280.png

The details of a project. Phone:

- Before: upgrades/side-effects/shots/project-measurements-across-machines/details-before-390.png
- After: upgrades/side-effects/shots/project-measurements-across-machines/details-after-390.png

The details of a project. Computer:

- Before: upgrades/side-effects/shots/project-measurements-across-machines/details-before-1280.png
- After: upgrades/side-effects/shots/project-measurements-across-machines/details-after-1280.png

The purpose of a project. Phone:

- Before: upgrades/side-effects/shots/project-purpose-evidence/one-before-390.png
- After: upgrades/side-effects/shots/project-purpose-evidence/one-after-390.png

The purpose of a project. Computer:

- Before: upgrades/side-effects/shots/project-purpose-evidence/one-before-1280.png
- After: upgrades/side-effects/shots/project-purpose-evidence/one-after-1280.png

The same with both goals open. Phone:

- Before: upgrades/side-effects/shots/project-purpose-evidence/goals-before-390.png
- After: upgrades/side-effects/shots/project-purpose-evidence/goals-after-390.png

The same with both goals open. Computer:

- Before: upgrades/side-effects/shots/project-purpose-evidence/goals-before-1280.png
- After: upgrades/side-effects/shots/project-purpose-evidence/goals-after-1280.png

A missed step on the overview. Phone:

- Before: upgrades/side-effects/shots/dated-project-steps/all-before-390.png
- After: upgrades/side-effects/shots/dated-project-steps/all-after-390.png

A missed step on the overview. Computer:

- Before: upgrades/side-effects/shots/dated-project-steps/all-before-1280.png
- After: upgrades/side-effects/shots/dated-project-steps/all-after-1280.png

A missed step on the page of a project. Phone:

- Before: upgrades/side-effects/shots/dated-project-steps/one-before-390.png
- After: upgrades/side-effects/shots/dated-project-steps/one-after-390.png

A missed step on the page of a project. Computer:

- Before: upgrades/side-effects/shots/dated-project-steps/one-before-1280.png
- After: upgrades/side-effects/shots/dated-project-steps/one-after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The read of another computer is not passed on, so it cannot circulate. The purpose is read with the page and adds no recurring task. The steps are compared when the page is drawn and add no recurring task. The next reading that is due uses the shared list; there is no new timer.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** Each computer showed only its own numbers. The page showed numbers without their reason. The page still called it too early to say after a step had passed. Only tracked projects had a page with numbers.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the project numbers; one run for the purpose of a project; one run for the steps of a project; one run for the page of every active project), every run completed; every point is answered in the member's record: One completed run for the project numbers from another computer, four points, all answered in the record of the change, One completed run for the purpose of a project, five points, all answered in the record of the change, One completed run for the steps of a project, four points, all answered in the record of the change, One completed run for the page of every active project, four points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/project-measurements-across-machines/all-before-390.png, upgrades/side-effects/shots/project-measurements-across-machines/all-after-390.png, upgrades/side-effects/shots/project-measurements-across-machines/all-before-1280.png, upgrades/side-effects/shots/project-measurements-across-machines/all-after-1280.png, upgrades/side-effects/shots/project-measurements-across-machines/one-before-390.png, upgrades/side-effects/shots/project-measurements-across-machines/one-after-390.png, upgrades/side-effects/shots/project-measurements-across-machines/one-before-1280.png, upgrades/side-effects/shots/project-measurements-across-machines/one-after-1280.png, upgrades/side-effects/shots/project-measurements-across-machines/details-before-390.png, upgrades/side-effects/shots/project-measurements-across-machines/details-after-390.png, upgrades/side-effects/shots/project-measurements-across-machines/details-before-1280.png, upgrades/side-effects/shots/project-measurements-across-machines/details-after-1280.png, upgrades/side-effects/shots/project-purpose-evidence/one-before-390.png, upgrades/side-effects/shots/project-purpose-evidence/one-after-390.png, upgrades/side-effects/shots/project-purpose-evidence/one-before-1280.png, upgrades/side-effects/shots/project-purpose-evidence/one-after-1280.png, upgrades/side-effects/shots/project-purpose-evidence/goals-before-390.png, upgrades/side-effects/shots/project-purpose-evidence/goals-after-390.png, upgrades/side-effects/shots/project-purpose-evidence/goals-before-1280.png, upgrades/side-effects/shots/project-purpose-evidence/goals-after-1280.png, upgrades/side-effects/shots/dated-project-steps/all-before-390.png, upgrades/side-effects/shots/dated-project-steps/all-after-390.png, upgrades/side-effects/shots/dated-project-steps/all-before-1280.png, upgrades/side-effects/shots/dated-project-steps/all-after-1280.png, upgrades/side-effects/shots/dated-project-steps/one-before-390.png, upgrades/side-effects/shots/dated-project-steps/one-after-390.png, upgrades/side-effects/shots/dated-project-steps/one-before-1280.png, upgrades/side-effects/shots/dated-project-steps/one-after-1280.png. Before, "Greenhouse" says only "Not measured". After, it says "Measured on Shelf", "No answer" and "The machine that measures this doesn't answer." The small card "Latch release" now has the line "From 35 openings, 2 left out", and the details begin with "Measured on Desk." The names are invented. Nothing is cut off or overlaps, on the phone and on the computer. After, the page begins with the quotation "Make it easy to open the gate without leaving the garden." and "You, Dec 2". Below the headline stand "Goal you set" and "Goal, proposed by us", closed, and open with one sentence each. The numbers follow as before. Names and words are invented. Nothing is cut off or overlaps, on the phone and on the computer. Before, "Garden gate" says "Too early to say" on the overview. After, it says "Gate opening: 420 ms due Dec 26, now 540 ms" in red and "Latch release: 420 ms due Dec 26, not known if reached" in white. On the page of the project the same two lines stand in a red and a grey box above the numbers. Names and numbers are invented. Nothing is cut off or overlaps, on the phone and on the computer.

## Member: See project measurements from another computer

- **Harm:** A project could appear unmeasured when a different computer took the lead, even while the original computer kept measuring it.
- **Smallest change:** Ask paired computers for their local measurements. Keep the original measurement time, and prefer the local definition whenever one exists.
- **Left out on purpose:** The measuring program and its files stay on the original computer. A remote value cannot complete a local milestone.

### Summary of the change

Moving the lead to another computer no longer hides measurements made elsewhere.

### Decision-point inventory

The newest measurement wins between paired results. A successful listing can confirm removal. A failed listing cannot.

### 1. Over-block

A restart clears the short-lived copy. The page says Not measured until another successful read.

### 2. Under-block

The remote view is for display. A local milestone still requires local measurement evidence.

### 3. Level-of-abstraction fit

Simplest sound route: Only paired computers of the same agent supply views.

### Framework generality

The page can show a measurement wherever the user opens the project.

### 4. Signal and authority

The existing access check remains in front of the read. A peer cannot start a program through this request. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The work page and project detail use the same result. A local-only request never asks another peer.

### 6. External surfaces

The source appears in details. A grey card explains when the measuring computer did not answer.

### 6b. Operator-surface quality

The main number comes first. A reader can open the details to see its source. No action is required to read a card. Agent proposes, operator approves. Reading a number makes no decision.

### 6c. Delight the user

1. Clear visual hierarchy. The number stays above the case count.
2. One obvious next action. Open the number for its source.
3. Calm spacing and type. The sample size fits below the number.
4. No internal ids or raw formatting. The source uses the computer name.
5. Polish matched across surfaces. The project and overview fit both widths.

All examples use invented data.

- Before: upgrades/side-effects/shots/project-measurements-across-machines/one-before-390.png

![Project before at 390 pixels](shots/project-measurements-across-machines/one-before-390.png)

- After: upgrades/side-effects/shots/project-measurements-across-machines/one-after-390.png

![Project after at 390 pixels](shots/project-measurements-across-machines/one-after-390.png)

- Before: upgrades/side-effects/shots/project-measurements-across-machines/one-before-1280.png

![Project before at 1280 pixels](shots/project-measurements-across-machines/one-before-1280.png)

- After: upgrades/side-effects/shots/project-measurements-across-machines/one-after-1280.png

![Project after at 1280 pixels](shots/project-measurements-across-machines/one-after-1280.png)

- Before: upgrades/side-effects/shots/project-measurements-across-machines/all-before-390.png

![Overview before at 390 pixels](shots/project-measurements-across-machines/all-before-390.png)

- After: upgrades/side-effects/shots/project-measurements-across-machines/all-after-390.png

![Overview after at 390 pixels](shots/project-measurements-across-machines/all-after-390.png)

- Before: upgrades/side-effects/shots/project-measurements-across-machines/all-before-1280.png

![Overview before at 1280 pixels](shots/project-measurements-across-machines/all-before-1280.png)

- After: upgrades/side-effects/shots/project-measurements-across-machines/all-after-1280.png

![Overview after at 1280 pixels](shots/project-measurements-across-machines/all-after-1280.png)

- Before: upgrades/side-effects/shots/project-measurements-across-machines/details-before-390.png

![Details before at 390 pixels](shots/project-measurements-across-machines/details-before-390.png)

- After: upgrades/side-effects/shots/project-measurements-across-machines/details-after-390.png

![Details after at 390 pixels](shots/project-measurements-across-machines/details-after-390.png)

- Before: upgrades/side-effects/shots/project-measurements-across-machines/details-before-1280.png

![Details before at 1280 pixels](shots/project-measurements-across-machines/details-before-1280.png)

- After: upgrades/side-effects/shots/project-measurements-across-machines/details-after-1280.png

![Details after at 1280 pixels](shots/project-measurements-across-machines/details-after-1280.png)

### 7. Multi-machine posture

Only the computer with the project file runs the check. A paired read asks for local results only, so a request cannot circulate.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The page can explain a missing result without inventing a measurement. On the first project measured on a paired computer after installation, compare the value, time and computer shown on both pages.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing update cycle bounds reads. The change adds no timer or automatic retry.

### Evidence pointers

tests/unit/ProjectMetrics.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/project-metrics-model.test.ts, tests/integration/project-metrics-pin.test.ts and tests/e2e/project-metrics-alive.test.ts. On the first project measured on a paired computer after installation, compare the value, time and computer shown on both pages.

### Seen before

- **Searched:** project metrics collection, the metrics route, paired reads, work page and dashboard cards.
- **Who calls it:** the existing metrics service and the project page.
- **Reused:** the local service, authenticated reads between paired computers and freshness settings.
- **Not used:** copying a program or running a second measurement would give a different result.

### Constitution check

One completed run on 28 December 2026 checked 113 standards and raised four points.

- **Verify the state.** After a restart without a successful read, the existing “Not measured” label means no measurement is available here. It cannot establish whether a peer has taken one. The plain record states this limitation. When a previously seen source stops answering, the page can identify it and explain the loss of contact.
- **Maturation.** This restores visibility on the existing project page when the lead moves. The read is automatic and uses the existing project metrics and pairing controls. No new setting authorizes execution, spending or communication with a person.
- **Boundaries.** The change request expressly limits remote results to display. A summary from a peer is not the local definition and acceptance evidence required to complete a milestone. The measuring computer retains that decision.
- **Verification.** The automated checks exercise remote results, freshness, expiry after a missed round and recovery. The installation observation is also assigned to the builder in the release follow-up record. It adds a check of the deployed environment without requiring the owner to run anything.

### Second-pass review

**Reviewer:** Ladder Operations
**Verdict:** PASS on the code and the eleven planned failures.

The reviewer compared the added and removed lines on both revisions with the earlier review. The two missing functions on the original program account for the two type errors.

**Pictures opened by the reviewer:** The small card shows the number of cases and exclusions. The overview names the computer that did not answer. Details show the source first. Everything fits at both widths.
all-after-1280.png
all-after-390.png
all-before-1280.png
all-before-390.png
details-after-1280.png
details-after-390.png
details-before-1280.png
details-before-390.png
one-after-1280.png
one-after-390.png
one-before-1280.png
one-before-390.png

Tier 1. Runtime file: src/commands/server.ts, src/core/ProjectMetrics.ts, src/server/ProjectMetricsService.ts, src/server/projectMetricsRoutes.ts, src/server/projectMetricsWiring.ts, src/data/awareness/project-metrics.md and the two project metrics dashboard files. Test file: tests/unit/ProjectMetrics.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/project-metrics-model.test.ts, tests/integration/project-metrics-pin.test.ts and tests/e2e/project-metrics-alive.test.ts.

- **Harm removed.** A project could appear unmeasured when a different computer took the lead, even while the original computer kept measuring it.
- **Smallest change.** Ask paired computers for their local measurements. Keep the original measurement time, and prefer the local definition whenever one exists.
- **Left out on purpose.** The measuring program and its files stay on the original computer. A remote value cannot complete a local milestone.
- **Over-block and under-block.** A local definition takes priority even when another computer has a more recent number.
- **Failure.** An unanswered request does not renew the saved view. It expires after fifteen minutes or loses its old numbers sooner when their own freshness limits pass.
- **Does the server wait?** A paired read has a fixed deadline. A page request does not start another round of measurement.
- **Layer and authority.** The existing access check remains in front of the read. A peer cannot start a program through this request. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the computer with the project file runs the check. A paired read asks for local results only, so a request cannot circulate.
- **External surfaces.** The source appears in details. A grey card explains when the measuring computer did not answer.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation. The next paired measurement provides the live comparison.

### Seen before

- **Searched:** project metrics collection, the metrics route, paired reads, work page and dashboard cards.
- **Who calls it:** the existing metrics service and the project page.
- **Reused:** the local service, authenticated reads between paired computers and freshness settings.
- **Not used:** copying a program or running a second measurement would give a different result.

### Constitution check

One completed run on 28 December 2026 checked 113 standards and raised four points.

- **Verify the state.** After a restart without a successful read, the existing “Not measured” label means no measurement is available here. It cannot establish whether a peer has taken one. The plain record states this limitation. When a previously seen source stops answering, the page can identify it and explain the loss of contact.
- **Maturation.** This restores visibility on the existing project page when the lead moves. The read is automatic and uses the existing project metrics and pairing controls. No new setting authorizes execution, spending or communication with a person.
- **Boundaries.** The change request expressly limits remote results to display. A summary from a peer is not the local definition and acceptance evidence required to complete a milestone. The measuring computer retains that decision.
- **Verification.** The automated checks exercise remote results, freshness, expiry after a missed round and recovery. The installation observation is also assigned to the builder in the release follow-up record. It adds a check of the deployed environment without requiring the owner to run anything.

### Framework generality

The page can show a measurement wherever the user opens the project.

## Member: See the purpose behind a project measurement

- **Harm:** A project number alone does not explain why it matters or who proposed its goal.
- **Smallest change:** Show the purpose and proposed goal separately. Quote a passage only when the original message confirms its author and text.
- **Left out on purpose:** Missing history leaves the proposal visible without a quotation. The page cannot establish whether a proposal is a good idea.

### Summary of the change

See the purpose behind a project measurement.

### Decision-point inventory

The original message supplies the date. Forwarded text and pasted material do not count as the author’s own words.

### 1. Over-block

A missing reference can leave a genuine quotation out.

### 2. Under-block

A proposed goal must stay distinct from a goal supported by original messages.

### 3. Level-of-abstraction fit

Simplest sound route: Only the owner-authorized project detail can display the local purpose.

### Framework generality

See the purpose behind a project measurement.

### 4. Signal and authority

The owner check precedes the history lookup. Paired measurement reads omit the purpose. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The server reads a local description and checks references through the existing history reader. The project route controls access.

### 6. External surfaces

Open the project and read the purpose alongside its measurement. A dated quotation shows the original wording when it can be checked.

### 6b. Operator-surface quality

Open the project and read the purpose alongside its measurement. A dated quotation shows the original wording when it can be checked. Agent proposes, operator approves. Reading this page makes no decision.

### 6c. Delight the user

1. Clear visual hierarchy. The number leads.
2. One obvious next action. Open the project for detail.
3. Calm spacing and type. Supporting text sits beside the result.
4. No internal ids or raw formatting. Dates are readable.
5. Polish matched across surfaces. The examples use invented data at two widths.

- After: upgrades/side-effects/shots/project-purpose-evidence/goals-after-1280.png

![Goals after at 1280 pixels](shots/project-purpose-evidence/goals-after-1280.png)

- After: upgrades/side-effects/shots/project-purpose-evidence/goals-after-390.png

![Goals after at 390 pixels](shots/project-purpose-evidence/goals-after-390.png)

- Before: upgrades/side-effects/shots/project-purpose-evidence/goals-before-1280.png

![Goals before at 1280 pixels](shots/project-purpose-evidence/goals-before-1280.png)

- Before: upgrades/side-effects/shots/project-purpose-evidence/goals-before-390.png

![Goals before at 390 pixels](shots/project-purpose-evidence/goals-before-390.png)

- After: upgrades/side-effects/shots/project-purpose-evidence/one-after-1280.png

![One after at 1280 pixels](shots/project-purpose-evidence/one-after-1280.png)

- After: upgrades/side-effects/shots/project-purpose-evidence/one-after-390.png

![One after at 390 pixels](shots/project-purpose-evidence/one-after-390.png)

- Before: upgrades/side-effects/shots/project-purpose-evidence/one-before-1280.png

![One before at 1280 pixels](shots/project-purpose-evidence/one-before-1280.png)

- Before: upgrades/side-effects/shots/project-purpose-evidence/one-before-390.png

![One before at 390 pixels](shots/project-purpose-evidence/one-before-390.png)

### 7. Multi-machine posture

The server reads a local description and checks references through the existing history reader. The project route controls access.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Missing history leaves the proposal visible without a quotation. The page cannot establish whether a proposal is a good idea. To be looked at after the installation: compare the first available quotation and its date with the original record.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The purpose is supplied locally. This display does not change a goal or approve an interpretation.

### Evidence pointers

tests/e2e/project-metrics-alive.test.ts, tests/integration/project-metrics-purpose.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/project-metrics-model.test.ts. To be looked at after the installation: compare the first available quotation and its date with the original record.

### Seen before

- **Searched:** ProjectMetricsService, projectPurposes, projectMetricsRoutes, server wiring, project metrics page and awareness guide.
- **Who calls it:** the existing project page.
- **Reused:** the project measurement model.
- **Not used:** another service would duplicate the existing read.

### Constitution check

The check reviewed 113 standards and raised five points.

- This display requires an explicitly prepared local purpose record. Without one there is no attribution. The agent does not create goals, edit the record or act on a quotation.
- A pasted passage could be genuine. The display deliberately leaves it unattributed because the reference does not prove who wrote that passage.
- Authorship and wording can be checked. Whether a proposal follows from those words remains a human judgment. Each cited goal message must have an original source, but that check cannot validate the interpretation.
- The route checks owner access before looking up a purpose. Requests for measurements from paired computers omit it. The lifecycle and integration tests check both boundaries.
- The automated comparisons cover invented examples, including missing history. The first live comparison is separate and remains outstanding.

### Second-pass review

**Reviewer:** No Security Stalls
**Verdict:** PASS on the code.

The original message supplies the date. Forwarded text and pasted material do not count as the author’s own words. When history is unavailable, the next read can try again. Remote measurements cannot supply the attribution.

**Pictures opened by the reviewer:** Before the change the title and state led directly to the numbers. The dated purpose now wraps onto two lines on the phone without clipping. Each goal expands to a separate sentence. The first value remains on screen at both widths. The computer view shows only part of the dial. The two before views are identical at each width.
goals-after-1280.png
goals-after-390.png
goals-before-1280.png
goals-before-390.png
one-after-1280.png
one-after-390.png
one-before-1280.png
one-before-390.png

Tier 1. Runtime file: ProjectMetricsService, projectPurposes, projectMetricsRoutes, server wiring, project metrics page and awareness guide. Test file: tests/e2e/project-metrics-alive.test.ts, tests/integration/project-metrics-purpose.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/project-metrics-model.test.ts.

- **Harm removed.** A project number alone does not explain why it matters or who proposed its goal.
- **Smallest change.** Show the purpose and proposed goal separately. Quote a passage only when the original message confirms its author and text.
- **Left out on purpose.** Missing history leaves the proposal visible without a quotation. The page cannot establish whether a proposal is a good idea.
- **Over-block and under-block.** A missing reference can leave a genuine quotation out.
- **Failure.** When history is unavailable, the next read can try again. Remote measurements cannot supply the attribution.
- **Does the server wait?** This uses the existing page read and adds no recurring task.
- **Layer and authority.** The owner check precedes the history lookup. Paired measurement reads omit the purpose. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The server reads a local description and checks references through the existing history reader. The project route controls access.
- **External surfaces.** Open the project and read the purpose alongside its measurement. A dated quotation shows the original wording when it can be checked.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation. Open the project and read the purpose alongside its measurement. A dated quotation shows the original wording when it can be checked.

### Seen before

- **Searched:** ProjectMetricsService, projectPurposes, projectMetricsRoutes, server wiring, project metrics page and awareness guide.
- **Who calls it:** the existing project page.
- **Reused:** the project measurement model.
- **Not used:** another service would duplicate the existing read.

### Constitution check

The check reviewed 113 standards and raised five points.

- This display requires an explicitly prepared local purpose record. Without one there is no attribution. The agent does not create goals, edit the record or act on a quotation.
- A pasted passage could be genuine. The display deliberately leaves it unattributed because the reference does not prove who wrote that passage.
- Authorship and wording can be checked. Whether a proposal follows from those words remains a human judgment. Each cited goal message must have an original source, but that check cannot validate the interpretation.
- The route checks owner access before looking up a purpose. Requests for measurements from paired computers omit it. The lifecycle and integration tests check both boundaries.
- The automated comparisons cover invented examples, including missing history. The first live comparison is separate and remains outstanding.

### Framework generality

See the purpose behind a project measurement.

## Member: See when a project step is overdue

- **Harm:** A project could miss an intermediate deadline without the page drawing attention to it.
- **Smallest change:** Show the first overdue step beside each measurement, with its due date and the current reading.
- **Left out on purpose:** The page shows current shortfalls. It cannot establish whether an earlier deadline was met on time.

### Summary of the change

See when a project step is overdue.

### Decision-point inventory

The comparison follows the direction of improvement, including goals where smaller values are better.

### 1. Over-block

A stale reading cannot prove that a deadline was missed.

### 2. Under-block

The first overdue step appears above other warnings. Later steps can still be inspected in the project.

### 3. Level-of-abstraction fit

Simplest sound route: One comparison in the shared display model serves both pages without another request or stored decision.

### Framework generality

See when a project step is overdue.

### 4. Signal and authority

Reading the page grants no new permission. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Each page uses its own reading and freshness. Two computers with different readings may disagree.

### 6. External surfaces

Open the project or the overview. A red line shows a missed step. A grey line means the result is unknown.

### 6b. Operator-surface quality

Open the project or the overview. A red line shows a missed step. A grey line means the result is unknown. Agent proposes, operator approves. Reading this page makes no decision.

### 6c. Delight the user

1. Clear visual hierarchy. The number leads.
2. One obvious next action. Open the project for detail.
3. Calm spacing and type. Supporting text sits beside the result.
4. No internal ids or raw formatting. Dates are readable.
5. Polish matched across surfaces. The examples use invented data at two widths.

- After: upgrades/side-effects/shots/dated-project-steps/all-after-1280.png

![All after at 1280 pixels](shots/dated-project-steps/all-after-1280.png)

- After: upgrades/side-effects/shots/dated-project-steps/all-after-390.png

![All after at 390 pixels](shots/dated-project-steps/all-after-390.png)

- Before: upgrades/side-effects/shots/dated-project-steps/all-before-1280.png

![All before at 1280 pixels](shots/dated-project-steps/all-before-1280.png)

- Before: upgrades/side-effects/shots/dated-project-steps/all-before-390.png

![All before at 390 pixels](shots/dated-project-steps/all-before-390.png)

- After: upgrades/side-effects/shots/dated-project-steps/one-after-1280.png

![One after at 1280 pixels](shots/dated-project-steps/one-after-1280.png)

- After: upgrades/side-effects/shots/dated-project-steps/one-after-390.png

![One after at 390 pixels](shots/dated-project-steps/one-after-390.png)

- Before: upgrades/side-effects/shots/dated-project-steps/one-before-1280.png

![One before at 1280 pixels](shots/dated-project-steps/one-before-1280.png)

- Before: upgrades/side-effects/shots/dated-project-steps/one-before-390.png

![One before at 390 pixels](shots/dated-project-steps/one-before-390.png)

### 7. Multi-machine posture

The page compares the due time and the current value using the existing measurement data.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The page cannot tell whether a step was reached without a fresh reading. To be looked at after the installation: compare the oldest outstanding dated step with the value on both pages.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. This display neither starts work nor sends a notification.

### Evidence pointers

tests/unit/project-metrics-model.test.ts. To be looked at after the installation: compare the oldest outstanding dated step with the value on both pages.

### Seen before

- **Searched:** dashboard/console/project-metrics-model.js and its unit test.
- **Who calls it:** the existing project page.
- **Reused:** the project measurement model.
- **Not used:** another service would duplicate the existing read.

### Constitution check

One run checked 113 standards and raised four points.

- This is a view of what remains overdue today. It does not decide whether a target was ever reached on time. A current reading past the target clears the warning even if it arrived late.
- The builder recorded a follow-up to compare the project and overview after installation. The pictures and automated cases use invented data.
- Each page uses the reading and freshness it received. Computers with different readings may disagree. No computer writes back a decision.
- Comparing existing values in the shared display model keeps the two views consistent without another request, timer or stored deadline decision.

### Second-pass review

**Reviewer:** No Security Stalls
**Verdict:** PASS on the code.

The comparison follows the direction of improvement, including goals where smaller values are better. An old or absent value leaves the result grey. A confirmed step or a current value already at the target produces no warning.

**Pictures opened by the reviewer:** The list previously said it was too early to tell after the due date. It now shows the missed value in red and the unknown outcome in white. The project view uses red and grey boxes above the numbers. The phone wraps both lines without clipping, and an unmeasured project looks the same.
all-after-1280.png
all-after-390.png
all-before-1280.png
all-before-390.png
one-after-1280.png
one-after-390.png
one-before-1280.png
one-before-390.png

Tier 1. Runtime file: dashboard/console/project-metrics-model.js and its unit test. Test file: tests/unit/project-metrics-model.test.ts.

- **Harm removed.** A project could miss an intermediate deadline without the page drawing attention to it.
- **Smallest change.** Show the first overdue step beside each measurement, with its due date and the current reading.
- **Left out on purpose.** The page shows current shortfalls. It cannot establish whether an earlier deadline was met on time.
- **Over-block and under-block.** A stale reading cannot prove that a deadline was missed.
- **Failure.** An old or absent value leaves the result grey. A confirmed step or a current value already at the target produces no warning.
- **Does the server wait?** This uses the existing page read and adds no recurring task.
- **Layer and authority.** Reading the page grants no new permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page compares the due time and the current value using the existing measurement data.
- **External surfaces.** Open the project or the overview. A red line shows a missed step. A grey line means the result is unknown.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation. Open the project or the overview. A red line shows a missed step. A grey line means the result is unknown.

### Seen before

- **Searched:** dashboard/console/project-metrics-model.js and its unit test.
- **Who calls it:** the existing project page.
- **Reused:** the project measurement model.
- **Not used:** another service would duplicate the existing read.

### Constitution check

One run checked 113 standards and raised four points.

- This is a view of what remains overdue today. It does not decide whether a target was ever reached on time. A current reading past the target clears the warning even if it arrived late.
- The builder recorded a follow-up to compare the project and overview after installation. The pictures and automated cases use invented data.
- Each page uses the reading and freshness it received. Computers with different readings may disagree. No computer writes back a decision.
- Comparing existing values in the shared display model keeps the two views consistent without another request, timer or stored deadline decision.

### Framework generality

See when a project step is overdue.

## Member: Every active project has its page with numbers, also one that nobody tracks

- **Harm:** A project could appear in Work but have no Metrics page because it was listed in the registry alone.
- **Smallest change:** Work and Metrics now share the rule for adding active registry projects. The project key keeps each reading with its own project.
- **Left out on purpose:** Only Metrics is available on a project without tracking. Other apps still require tracking. The owner can remove Metrics.

### Summary of the change

Work and Metrics now share the rule for adding active registry projects. The project key keeps each reading with its own project.

### Decision-point inventory

- Work and Metrics now share the rule for adding active registry projects. The project key keeps each reading with its own project.
- Only Metrics is available on a project without tracking. Other apps still require tracking. The owner can remove Metrics.

### 1. Over-block

If the tracked list cannot be read, the service gets an empty list. If only the registry fails, tracked projects keep their pages. A pinned link may stay in a paused project or one temporarily missing from the registry. Opening it then reports “unknown project”.

### 2. Under-block

A second project with the same title must keep its own readings. The list compares conversation keys and keeps the tracked entry when both records have the same key.

### 3. Level-of-abstraction fit

Simplest sound route: This change uses the existing Metrics service. Its records are keyed by conversation. Other apps still use the tracked project list for their offers and answers.

### Framework generality

Each computer runs its own configured readers and requests existing measurements from paired computers. The current reading limits and the storage keys stay the same.

### 4. Signal and authority

Only Metrics is available on a project without tracking. Other apps still require tracking. The owner can remove Metrics. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing Metrics link appears on the Work row and can be pinned in the conversation.

### 6. External surfaces

The existing Metrics link appears on the Work row and can be pinned in the conversation.

### 7. Multi-machine posture

Each computer runs its own configured readers and requests existing measurements from paired computers. The current reading limits and the storage keys stay the same.

### 8. Rollback cost

Reverting restores the tracked list. Stored readings keep their original keys.

### Conclusion

Work and Metrics now share the rule for adding active registry projects. The project key keeps each reading with its own project. The Work list and the Metrics page use one rule for projects that stand only in the project records.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each computer runs only its own readers. One round runs at a time, with one reader at a time. Each reader has 100 seconds and one MiB of output. There is no fixed maximum number of projects per round.

### Evidence pointers

tests/e2e/project-metrics-alive.test.ts, tests/unit/ProjectAppsRuntime.test.ts, tests/unit/work-projects-read.test.ts. The Work list and the Metrics page use one rule for projects that stand only in the project records.

### Seen before

A project could appear in Work but have no Metrics page because it was listed in the registry alone.

### Constitution check

The review checked 113 standards and raised four points. Metrics already keeps readings by project key. Work and Metrics now compare those keys once in the same helper. Other apps still depend on tracking for their offers and answers. Extending those apps would require a separate review of their access rules.

There is no fixed limit on the number of projects in a round. Each computer measures projects with its own definitions and readers. It runs one program at a time, prevents overlapping rounds and limits each program to 100 seconds and one MiB of output. The existing interval between readings still applies.

The pinned link concern is valid. A paused registry project may retain a link to an unavailable page. Project Metrics owns a separate follow-up to keep the last reading visible while paused. A temporary registry failure clears on the next successful read.

### Second-pass review

**Reviewer:** No Security Stalls reviewed the Work list, server wiring, pinning, access rules and tests.

**Verdict:** PASS on the code

Work and Metrics share the comparison by conversation key. Only Metrics accepts the additional project keys. An owner can remove the page without enabling another app. A temporarily unreadable registry can leave a pinned link pointing to an unavailable page. The existing link can also remain after a pause.

Tier 1. Runtime file: src/commands/server.ts, src/server/ProjectAppsRuntime.ts, src/server/workProjectsRoutes.ts. Test file: tests/e2e/project-metrics-alive.test.ts, tests/unit/ProjectAppsRuntime.test.ts, tests/unit/work-projects-read.test.ts.

- **Harm removed.** A project could appear in Work but have no Metrics page because it was listed in the registry alone.
- **Smallest change.** Work and Metrics now share the rule for adding active registry projects. The project key keeps each reading with its own project.
- **Left out on purpose.** Only Metrics is available on a project without tracking. Other apps still require tracking. The owner can remove Metrics.
- **Over-block and under-block.** A second project with the same title must keep its own readings. The list compares conversation keys and keeps the tracked entry when both records have the same key.
- **Failure.** If the tracked list cannot be read, the service gets an empty list. If only the registry fails, tracked projects keep their pages. A pinned link may stay in a paused project or one temporarily missing from the registry. Opening it then reports “unknown project”. A computer uses its own project list. If only the lead computer knows a project, other computers omit it from Work and Metrics and report “unknown project” at its address. Pinned links use the public address of the agent. Project Metrics plans to address this gap separately.
- **Does the server wait?** The next scheduled reading uses the shared list. There is no new timer.
- **Layer and authority.** Only Metrics is available on a project without tracking. Other apps still require tracking. The owner can remove Metrics. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer runs its own configured readers and requests existing measurements from paired computers. The current reading limits and the storage keys stay the same.
- **External surfaces.** The existing Metrics link appears on the Work row and can be pinned in the conversation.
- **Rollback.** Reverting restores the tracked list. Stored readings keep their original keys.
- LIVE: To be looked at after the installation: Check an active registry project from Work and confirm that the page shows only its own readings.

### Seen before

A project could appear in Work but have no Metrics page because it was listed in the registry alone.

### Constitution check

The review checked 113 standards and raised four points. Metrics already keeps readings by project key. Work and Metrics now compare those keys once in the same helper. Other apps still depend on tracking for their offers and answers. Extending those apps would require a separate review of their access rules.

There is no fixed limit on the number of projects in a round. Each computer measures projects with its own definitions and readers. It runs one program at a time, prevents overlapping rounds and limits each program to 100 seconds and one MiB of output. The existing interval between readings still applies.

The pinned link concern is valid. A paused registry project may retain a link to an unavailable page. Project Metrics owns a separate follow-up to keep the last reading visible while paused. A temporary registry failure clears on the next successful read.

### Framework generality

Each computer runs its own configured readers and requests existing measurements from paired computers. The current reading limits and the storage keys stay the same.
