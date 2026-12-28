# Side-Effects Review — Group: milestones can name a measured target, open goals show no zero, app timing is documented

**Version / slug:** `group-measured-milestones-open-goals-and-reference`

**Change class:** capability — ladder: not applicable: a new check within the judgment of projects that exists, chosen for each step and open only when every machine supports it

1. **Harm, one per member:** (1) A milestone could describe a performance target without giving the reviewer the actual threshold or the checks that guard against a misleading improvement. (2) A placeholder target could look like an agreed goal. An earlier reading could still look current after the measurement stopped working. (3) Readers could not find how to check app delays. The documentation check failed after new routes were added.
2. **Smallest change:** (1) The server looks up the target of the step, its direction, sample size, age limit and every check number itself and gives them to both review questions. LIVE: on with the installation, once every machine of the agent supports it; a project chooses the new check for each step. (2) The page looks at the latest measurement first, explains a failed or old reading, names the day on which a missing goal will be set and leaves the stand-in out. LIVE: on with the installation. (3) Describe existing operations and access requirements in the API and command references. LIVE: on with the publication of the pages.
3. **Left out:** (1) Projects keep their existing checks unless they choose the new one. (2) No dates or targets are chosen for a project. The page cannot repair a program that measures. (3) The handlers, the commands, the limits of the check and the tests stay unchanged.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A milestone can name a measurement, and the server checks it | group-measured-milestones-open-goals-and-reference.md | upgrades/side-effects/measured-milestones-open-goals-and-reference.eli16.md |
| An old reading and a goal not yet chosen are shown as what they are | group-measured-milestones-open-goals-and-reference.md | upgrades/side-effects/measured-milestones-open-goals-and-reference.eli16.md |
| The reference pages describe more of what the server already offers | group-measured-milestones-open-goals-and-reference.md | upgrades/side-effects/measured-milestones-open-goals-and-reference.eli16.md |

S1880 stands on S1878 and changes eight of the same files, those that read and show a measurement: src/core/ProjectMetricMilestone.ts, src/core/ProjectMetrics.ts, src/data/awareness/project-metrics.md, src/server/ProjectMetricsService.ts, tests/e2e/project-metrics-alive.test.ts, tests/unit/ProjectMetricMilestone.test.ts, tests/unit/ProjectMetrics.test.ts, tests/unit/ProjectMetricsService.test.ts. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets a milestone name a measured target, one shows an open goal and an old reading as what they are, and one describes existing routes in the reference, and the second stands on the first, the third is independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** S1880 stands on S1878: both use the same definition of the number.
- **Which setting removes it?** For the measured milestone a revert does. For the honest page a revert does. For the reference pages a revert does.

## Side-effects questions

1. **Over-block:** An unknown or changed rule leaves the milestone open, and so does a rule that is too long to show in full. A reading that counts for less than fifteen minutes is refused. A sample that is too small or too old stays grey, also while the goal is not chosen. The text distinguishes a signed device from an owner.
2. **Under-block:** The server cannot know whether the program behind the number asks the right source. If a program measures the wrong thing without failing, the page cannot see it. Most of the new descriptions are short and count as partly described.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The reviewer still decides whether a milestone is done; a project cannot write its own passing result. The honest page has the same readers as before. The reference pages change no rights. See docs/signal-vs-authority.md.
5. **Interactions:** S1880 stands on S1878 and changes eight of the same files, those that read and show a measurement: src/core/ProjectMetricMilestone.ts, src/core/ProjectMetrics.ts, src/data/awareness/project-metrics.md, src/server/ProjectMetricsService.ts, tests/e2e/project-metrics-alive.test.ts, tests/unit/ProjectMetricMilestone.test.ts, tests/unit/ProjectMetrics.test.ts, tests/unit/ProjectMetricsService.test.ts. The Metrics page and the check of a milestone use the same definition of the number. The overview, the page of one project and the work list share the same rule for a goal that is not chosen yet. The documentation check reads the reference pages; no program does.
6. **External surfaces:** A new kind of check for a milestone, and one more field in the answer about a project; The page names the day on which a goal will be set, and how many cases a program left out; Forty-two route descriptions and four commands on the reference pages.
7. **Multi-machine posture:** Only the machine that runs the programs can give the proof for a measured milestone; the new check stays unavailable until every machine understands it. The machine that measured supplies the record; the page asks no other machine. The reference pages are the same for every machine.
8. **Rollback cost:** revert the commit, or one member's files. A milestone with the new check stays open until another check is chosen. The page shows the stand-in goal again. The documentation check fails again.

## Framework generality

The measured milestone is judged on the server and is the same for every engine. The honest page uses the record of the readings and is the same for every engine. The reference pages describe the server, whichever engine runs the agent.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The measured milestone, joined with main, on 27 December 2026: without the change but with the new tests 104 of 115 cases of the seven test files pass and exactly the eleven planned ones fail. With it all 5884 cases of the 343 named files pass; 10 more are switched off in main itself.
- The honest page, joined with main, on 27 December 2026: without the repair but with the new tests 46 of 55 cases of the four test files pass and exactly the nine planned ones fail. With it all 18966 cases of the 154 named files pass; 3 more are switched off in main itself.
- The reference pages, on 27 December 2026: on unchanged main the documentation check fails at 54.47%, below the 54.5% it needs. With the pages, joined with main, all 8 cases of its test file pass, none skipped.

## 6b. Operator-surface quality

No page is added for the measured milestone. The title of a project without a goal names the day on which it will be set. No page of the dashboard changes with the reference.

## 6c. Delight the user

A zero that nobody chose no longer looks like a goal.

The pictures come from a real browser with invented content.

A number without a goal. Phone:

- Before: upgrades/side-effects/shots/metrics-pending-goals/before-390.png
- After: upgrades/side-effects/shots/metrics-pending-goals/after-390.png

The same. Computer:

- Before: upgrades/side-effects/shots/metrics-pending-goals/before-1280.png
- After: upgrades/side-effects/shots/metrics-pending-goals/after-1280.png

Further states, on the phone and on the computer:

- a goal with two numbers beside it: upgrades/side-effects/shots/metrics-pending-goals/beside-390.png and upgrades/side-effects/shots/metrics-pending-goals/beside-1280.png
- a goal that is met while a check fails: upgrades/side-effects/shots/metrics-pending-goals/fast-390.png and upgrades/side-effects/shots/metrics-pending-goals/fast-1280.png
- a final goal that is not measured yet, with the step on the way there: upgrades/side-effects/shots/metrics-pending-goals/now-390.png and upgrades/side-effects/shots/metrics-pending-goals/now-1280.png
- a goal that will be set, with a check that holds: upgrades/side-effects/shots/metrics-pending-goals/follows-390.png and upgrades/side-effects/shots/metrics-pending-goals/follows-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The check of a measured milestone uses the timer of the checks that exist. The honest page starts nothing. The reference pages start nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The checks of milestones existed; none could read a measured number. The page existed; it could not tell a stand-in from a goal. The pages existed; the newer routes were missing there.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the measured milestone; one run for the honest page; one run for the reference pages), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, three points, all answered in the record of the change, One completed run on 27 December 2026, one point about a look at the live page, which stays open until the installation, One completed run on 27 December 2026 for the reference pages, no findings.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/metrics-pending-goals/before-390.png, upgrades/side-effects/shots/metrics-pending-goals/after-390.png, upgrades/side-effects/shots/metrics-pending-goals/before-1280.png, upgrades/side-effects/shots/metrics-pending-goals/after-1280.png. Before, the title says "Not measured since Dec 27" and the goal stands there as 0. After, the title says "Goal will be set Jan 2", the number leads, and below it stand who counted and how many beds were checked. Nothing is cut off or overlaps, on the phone and on the computer. The eight pictures of the further states were opened too.

## Member: A measured milestone can be checked against its own target

- **Harm:** A milestone could describe a performance target without giving the reviewer the actual threshold or the checks that guard against a misleading improvement.
- **Smallest change:** The project response includes a definition hash. The server uses it to look up the step’s target, direction, sample size, age limit and every counter measurement for both review questions.
- **Left out on purpose:** Projects keep their existing checks unless they choose the new type. Each reading must stay valid for at least fifteen minutes.

### Summary of the change

The project response includes a definition hash. The server uses it to look up the step’s target, direction, sample size, age limit and every counter measurement for both review questions. An unknown or changed rule leaves the milestone open. A rule too long to show in full also waits. A preliminary review can happen before there is a passing measurement.

### Decision-point inventory

- The project response includes a definition hash. The server uses it to look up the step’s target, direction, sample size, age limit and every counter measurement for both review questions.
- An unknown or changed rule leaves the milestone open. A rule too long to show in full also waits. A preliminary review can happen before there is a passing measurement.

### 1. Over-block

An unknown or changed rule leaves the milestone open. A rule too long to show in full also waits. A preliminary review can happen before there is a passing measurement.

### 2. Under-block

The regression cases take the hash from the response, verify a step distinct from the final goal, reject a wrong hash and recheck the evidence before a final ruling.

### 3. Level-of-abstraction fit

Simplest sound route: The project response includes a definition hash. The server uses it to look up the step’s target, direction, sample size, age limit and every counter measurement for both review questions.

### Framework generality

Only the machine running the measurement programs can provide evidence. The check stays unavailable until every machine understands it. Reading the rule adds no remote request. The behavior follows the data available to each installation.

### 4. Signal and authority

The existing server record and reviewer control completion. A project cannot declare a passing measurement by writing its own result. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The acceptance and completion questions include the same server rules as fenced data. Only completion requires the current passing evidence.

### 5. Interactions

Project metrics and milestone checks use the same definition. Projects keep their existing checks unless they choose the new type. Each reading must stay valid for at least fifteen minutes.

### 6. External surfaces

Project metrics and milestone checks use the same definition.

### 7. Multi-machine posture

Only the machine running the measurement programs can provide evidence. The check stays unavailable until every machine understands it. Reading the rule adds no remote request.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A measured milestone can be checked against its own target. Eleven regression cases check the milestone rule, the evidence supplied to the reviewer and the conditions that prevent a ruling.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing server record and reviewer control completion. A project cannot declare a passing measurement by writing its own result.

### Evidence pointers

tests/integration/project-momentum-write-routes.test.ts, tests/unit/MomentumCheckService.test.ts, tests/unit/MomentumJudgeService.test.ts, tests/unit/MomentumSelfJudge.test.ts, tests/unit/ProjectMetricMilestone.test.ts, tests/unit/ProjectMetrics.test.ts, tests/unit/ProjectMetricsService.test.ts. Eleven regression cases check the milestone rule, the evidence supplied to the reviewer and the conditions that prevent a ruling.

### Seen before

The earlier behavior at f4903f1dbc93 was checked against the callers in the change record. A milestone could describe a performance target without giving the reviewer the actual threshold or the checks that guard against a misleading improvement.

### Constitution check

One run on 27 December at 22:10 Pacific checked 113 standards and all 5109 characters. It raised three concerns.

The fifteen-minute minimum gives the reviewer time to read and recheck evidence before a ruling. It applies to metric definitions generally, so even a fast reading with a five-minute validity period will be refused. The minimum is a tradeoff, not a guarantee that the reviewer will finish. The server checks freshness again before the ruling.

The new check is opt-in. Existing projects keep their checks. A project author must explicitly attach a measurement to a step and select the new check. The existing reviewer still decides completion, and a project cannot write its own passing result.

Every machine can receive the replicated definition and another machine can become the reviewer. Checking only the current reviewer would allow a handover to a machine unable to interpret the check. The write route waits until every machine can read it.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the author, reviewed the code and tests.

**Verdict:** PASS

Both questions use the verified step threshold and every counter rule. A mismatched definition cannot reach the judge. The acceptance question excludes the current reading.

Tier 1. Runtime file: docs/specs/project-momentum-registry-additions.md, src/commands/server.ts, src/core/MomentumCheckService.ts, src/core/MomentumJudgeService.ts, src/core/MomentumJudgment.ts, src/core/MomentumSelfJudge.ts, src/core/ProjectMetricMilestone.ts, src/core/ProjectMetrics.ts, src/core/ProjectMomentumRecords.ts, src/data/awareness/project-metrics.md, src/server/ProjectMetricsService.ts, src/server/projectMomentumChecksRuntime.ts, src/server/projectMomentumMetricCheck.ts, src/server/projectMomentumRuntime.ts, src/server/projectMomentumWriteRoutes.ts, src/server/routes.ts. Test file: tests/integration/project-momentum-write-routes.test.ts, tests/unit/MomentumCheckService.test.ts, tests/unit/MomentumJudgeService.test.ts, tests/unit/MomentumSelfJudge.test.ts, tests/unit/ProjectMetricMilestone.test.ts, tests/unit/ProjectMetrics.test.ts, tests/unit/ProjectMetricsService.test.ts.

- **Harm removed.** A milestone could describe a performance target without giving the reviewer the actual threshold or the checks that guard against a misleading improvement.
- **Smallest change.** The project response includes a definition hash. The server uses it to look up the step’s target, direction, sample size, age limit and every counter measurement for both review questions.
- **Left out on purpose.** Projects keep their existing checks unless they choose the new type. Each reading must stay valid for at least fifteen minutes.
- **Over-block and under-block.** An unknown or changed rule leaves the milestone open. A rule too long to show in full also waits. A preliminary review can happen before there is a passing measurement.
- **Failure.** An unknown or changed rule leaves the milestone open. A rule too long to show in full also waits. A preliminary review can happen before there is a passing measurement.
- **Does the server wait?** Only the machine running the measurement programs can provide evidence. The check stays unavailable until every machine understands it. Reading the rule adds no remote request.
- **Layer and authority.** The existing server record and reviewer control completion. A project cannot declare a passing measurement by writing its own result. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine running the measurement programs can provide evidence. The check stays unavailable until every machine understands it. Reading the rule adds no remote request.
- **External surfaces.** Project metrics and milestone checks use the same definition.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

The earlier behavior at f4903f1dbc93 was checked against the callers in the change record. A milestone could describe a performance target without giving the reviewer the actual threshold or the checks that guard against a misleading improvement.

### Constitution check

One run on 27 December at 22:10 Pacific checked 113 standards and all 5109 characters. It raised three concerns.

The fifteen-minute minimum gives the reviewer time to read and recheck evidence before a ruling. It applies to metric definitions generally, so even a fast reading with a five-minute validity period will be refused. The minimum is a tradeoff, not a guarantee that the reviewer will finish. The server checks freshness again before the ruling.

The new check is opt-in. Existing projects keep their checks. A project author must explicitly attach a measurement to a step and select the new check. The existing reviewer still decides completion, and a project cannot write its own passing result.

Every machine can receive the replicated definition and another machine can become the reviewer. Checking only the current reviewer would allow a handover to a machine unable to interpret the check. The write route waits until every machine can read it.

### Framework generality

Only the machine running the measurement programs can provide evidence. The check stays unavailable until every machine understands it. Reading the rule adds no remote request. The behavior follows the data available to each installation.

## Member: Project measurements show when a reading is old or a goal is still undecided

- **Harm:** A placeholder target could look like an agreed goal. An earlier reading could still look current after the measurement stopped working.
- **Smallest change:** The page checks the latest measurement first. It explains a failed or old reading, labels a goal that is still due and leaves the placeholder value out of the overview and the work list.
- **Left out on purpose:** No dates or targets are chosen for a project. The page cannot repair a measurement program.

### Summary of the change

The page checks the latest measurement first. It explains a failed or old reading, labels a goal that is still due and leaves the placeholder value out of the overview and the work list. If the planned day has passed, the page says the goal was due. A sample that is too small or too old stays grey even while the goal is undecided.

### Decision-point inventory

- The page checks the latest measurement first. It explains a failed or old reading, labels a goal that is still due and leaves the placeholder value out of the overview and the work list.
- If the planned day has passed, the page says the goal was due. A sample that is too small or too old stays grey even while the goal is undecided.

### 1. Over-block

If the planned day has passed, the page says the goal was due. A sample that is too small or too old stays grey even while the goal is undecided.

### 2. Under-block

The cases cover stale and unreadable measurements, the day boundary, manual counts and the absence of a placeholder target. Eight pictures use invented data across phone and desktop widths.

### 3. Level-of-abstraction fit

Simplest sound route: The page checks the latest measurement first. It explains a failed or old reading, labels a goal that is still due and leaves the placeholder value out of the overview and the work list.

### Framework generality

The machine that collected the measurements supplies the record. The page uses the data already returned by the project service and adds no extra wait. The behavior follows the data available to each installation.

### 4. Signal and authority

The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No decision is delegated to a model.

### 5. Interactions

The project overview, detail page and work list share the same rule for an undecided goal. No dates or targets are chosen for a project. The page cannot repair a measurement program.

### 6. External surfaces

The project overview, detail page and work list share the same rule for an undecided goal.

### 6b. Operator-surface quality

The latest value leads. The goal appears only when agreed. Related numbers can sit beside the main result, and measurement details remain available on demand.

### 6c. Delight the user

Suppose you count weeds in a garden before deciding how many are acceptable. The old page showed zero as the goal, even though nobody had chosen it. The new page shows when the goal will be set, how many weeds you found and how many garden beds you checked.

At 390 pixels wide

- Before: upgrades/side-effects/shots/metrics-pending-goals/before-390.png

![Before at 390 pixels](upgrades/side-effects/shots/metrics-pending-goals/before-390.png)

- After: upgrades/side-effects/shots/metrics-pending-goals/after-390.png

![After at 390 pixels](upgrades/side-effects/shots/metrics-pending-goals/after-390.png)

At 1280 pixels wide

- Before: upgrades/side-effects/shots/metrics-pending-goals/before-1280.png

![Before at 1280 pixels](upgrades/side-effects/shots/metrics-pending-goals/before-1280.png)

- After: upgrades/side-effects/shots/metrics-pending-goals/after-1280.png

![After at 1280 pixels](upgrades/side-effects/shots/metrics-pending-goals/after-1280.png)

### 7. Multi-machine posture

The machine that collected the measurements supplies the record. The page uses the data already returned by the project service and adds no extra wait.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Project measurements show when a reading is old or a goal is still undecided. Nine regression cases check how the page describes missing measurements, old readings and goals that have yet to be set.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing permissions and ownership checks still apply.

### Evidence pointers

tests/unit/ProjectMetricMilestone.test.ts, tests/unit/ProjectMetrics.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/project-metrics-model.test.ts. Nine regression cases check how the page describes missing measurements, old readings and goals that have yet to be set.

### Seen before

The earlier behavior at 49db6327af20 was checked against the callers in the change record. A placeholder target could look like an agreed goal. An earlier reading could still look current after the measurement stopped working.

### Constitution check

One run on 27 December at 22:22 Pacific checked 113 standards and all 5582 characters. It raised one concern about live verification. The review covers code and examples with invented measurements. To be looked at after the installation: compare the real project page with the recorded reading and its age. Check a goal awaiting a decision and a failed measurement when each occurs. Until then, those live results remain unverified.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the author, reviewed the code and tests.

**Verdict:** PASS

The page exposes missing or old measurements before describing an undecided goal. It leaves out placeholder values. The reviewer checked five of eight example pictures.
The author opened before-390.png, after-390.png, before-1280.png and after-1280.png. The garden example switches from a zero goal to the date when the goal will be set. The number of beds checked and the name of the person who counted them are visible at both widths.

The four pictures were opened by the reviewer from No Security Stalls, who accepted before-390.png, after-390.png, before-1280.png and after-1280.png. The counter measurement stays visible and the page fits at both widths.

Tier 1. Runtime file: dashboard/console/console.css, dashboard/console/project-metrics-model.js, dashboard/console/project-metrics.js, src/core/ProjectMetricMilestone.ts, src/core/ProjectMetrics.ts, src/data/awareness/project-metrics.md, src/server/ProjectMetricsService.ts. Test file: tests/unit/ProjectMetricMilestone.test.ts, tests/unit/ProjectMetrics.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/project-metrics-model.test.ts.

- **Harm removed.** A placeholder target could look like an agreed goal. An earlier reading could still look current after the measurement stopped working.
- **Smallest change.** The page checks the latest measurement first. It explains a failed or old reading, labels a goal that is still due and leaves the placeholder value out of the overview and the work list.
- **Left out on purpose.** No dates or targets are chosen for a project. The page cannot repair a measurement program.
- **Over-block and under-block.** If the planned day has passed, the page says the goal was due. A sample that is too small or too old stays grey even while the goal is undecided.
- **Failure.** If the planned day has passed, the page says the goal was due. A sample that is too small or too old stays grey even while the goal is undecided.
- **Does the server wait?** The machine that collected the measurements supplies the record. The page uses the data already returned by the project service and adds no extra wait.
- **Layer and authority.** The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that collected the measurements supplies the record. The page uses the data already returned by the project service and adds no extra wait.
- **External surfaces.** The project overview, detail page and work list share the same rule for an undecided goal.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

The earlier behavior at 49db6327af20 was checked against the callers in the change record. A placeholder target could look like an agreed goal. An earlier reading could still look current after the measurement stopped working.

### Constitution check

One run on 27 December at 22:22 Pacific checked 113 standards and all 5582 characters. It raised one concern about live verification. The review covers code and examples with invented measurements. To be looked at after the installation: compare the real project page with the recorded reading and its age. Check a goal awaiting a decision and a failed measurement when each occurs. Until then, those live results remain unverified.

### Framework generality

The machine that collected the measurements supplies the record. The page uses the data already returned by the project service and adds no extra wait. The behavior follows the data available to each installation.

## Member: The reference explains how to check app delays and project measurements

- **Harm:** Readers could not find how to check app delays. The documentation check failed after new routes were added.
- **Smallest change:** Describe existing operations and access requirements in the API and command references.
- **Left out on purpose:** The handlers, command behavior, coverage thresholds and tests stay unchanged.

### Summary of the change

Two pages describe existing behavior.

### Decision-point inventory

The check counts short descriptions as partial coverage.

### 1. Over-block

The text distinguishes a signed device from an owner.

### 2. Under-block

The same authorization checks still run.

### 3. Level-of-abstraction fit

Simplest sound route: The change documents existing interfaces. It makes no decisions about user intent.

### Framework generality

The reference describes the server independently of which model runs the agent.

### 4. Signal and authority

No permissions change. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The coverage checker reads the pages.

### 6. External surfaces

Readers use the API and command reference pages.

### 7. Multi-machine posture

The same reference applies across machines.

### 8. Rollback cost

Revert the reference edits together.

### Conclusion

The joined check passed without changing the threshold. Run the documentation coverage check on main before and after applying both pages.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The project metrics descriptions require the version on main with #5521.

### Evidence pointers

tests/unit/scripts/docs-coverage.test.ts. Run the documentation coverage check on main before and after applying both pages.

### Seen before

- **Searched:** The route handlers and command definitions on main.
- **Who calls it:** Readers consult the reference and the coverage check scans it.

### Constitution check

The conformance service checked all 113 standards in one run and reported no findings.

### Second-pass review

**Reviewer:** No Security Stalls
**Verdict:** PASS on the code

The reviewer checked all 42 route descriptions and four commands against main a2980403, including access requirements, limits and failure responses. The project metrics descriptions require #5521, already on main. The fully documented route count stays at 337 of 1,119. The gain comes from partial descriptions.

Tier 1. Runtime file: site/src/content/docs/reference/api.md and site/src/content/docs/reference/cli.md. Test file: tests/unit/scripts/docs-coverage.test.ts.

- **Harm removed.** Readers could not find how to check app delays. The documentation check failed after new routes were added.
- **Smallest change.** Describe existing operations and access requirements in the API and command references.
- **Left out on purpose.** The handlers, command behavior, coverage thresholds and tests stay unchanged.
- **Over-block and under-block.** The access descriptions must match the handler.
- **Failure.** The check should still fail below the existing coverage threshold.
- **Does the server wait?** No request timing changes.
- **Layer and authority.** No permissions change. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The same reference applies across machines.
- **External surfaces.** Readers use the API and command reference pages.
- **Rollback.** Revert the reference edits together.
- LIVE: when the reference pages are published

### Seen before

- **Searched:** The route handlers and command definitions on main.
- **Who calls it:** Readers consult the reference and the coverage check scans it.

### Constitution check

The conformance service checked all 113 standards in one run and reported no findings.

### Framework generality

The reference describes the server independently of which model runs the agent.
