# Side-Effects Review — Group: every project shows numbers the server measured, and the day each milestone was confirmed

**Version / slug:** `group-measured-numbers-and-confirmed-days`

**Change class:** capability — ladder: not applicable: a page that only reads, and a program runs only for a project whose own session named one, without such a file nothing starts, and a revert takes it away

1. **Harm, one per member:** (1) Whether a project is really getting closer to its goal could only be read from what its own session reports. A report can sound good while the thing the project is for does not get better. (2) A project could show a completed step without the date when the result was confirmed.
2. **Smallest change:** (1) One page for each project and one for all. The server runs a small program the project names, writes the reading itself and gives the colour by fixed rules. LIVE: on with the installation; a project without its file shows grey. (2) The page uses the earliest recorded confirmation of that version of the milestone. LIVE: on with the installation.
3. **Left out:** (1) A number typed in by a session, alarms, numbers of several machines put together, and moving readings to another machine. (2) Deadlines, reopening work, and the decision whether a result is good enough.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A page for each project and one for all, with measured numbers | group-measured-numbers-and-confirmed-days.md | upgrades/side-effects/measured-numbers-and-confirmed-days.eli16.md |
| The latest milestone reached shows the day of its first confirmation | group-measured-numbers-and-confirmed-days.md | upgrades/side-effects/measured-numbers-and-confirmed-days.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one shows for each project numbers that the server measured itself, and one adds the day on which a milestone was confirmed, and the second serves the page of the first. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** S1877 stands on S1868: the page shows the day that S1877 reads from the history.
- **Which setting removes it?** For the measured numbers a revert does; a pinned link is removed like that of every project app. For the confirmed day a revert does.

## Side-effects questions

1. **Over-block:** A file with one broken field shows none of its numbers until it is repaired; the reason stands on the page. When the record has no reliable time, the day stays blank.
2. **Under-block:** The server cannot know whether a program asks the right source; the page says when no second reader has confirmed it. A temporary decision, made while the reviewer was away, gives no day.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only the owner and the agent read the two addresses, and nobody can hand in a reading. The confirmed day has the same readers as the milestone. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The Metrics page stands on the change that lets a page stand on every project; milestones and their dates are only read. The confirmed day is read from the history of the project that is there already; nothing new is stored.
6. **External surfaces:** Two new read-only addresses, one page with two views, one paragraph in the guide of the agent, and one quiet pinned link for each project after its first number; The progress answer of a project carries the day of confirmation.
7. **Multi-machine posture:** The programs run only on the machine that acts for the agent; another machine says that the numbers are measured elsewhere. Every machine reads the same project history for the confirmed day.
8. **Rollback cost:** revert the commit, or one member's files. The files of the projects and the readings stay in the folder of the agent; no other code reads them. The line for the latest milestone reached is gone again.

## Framework generality

The server runs the programs and draws the Metrics page; a session of any engine writes the same small file. The confirmed day comes from the project history and is the same for every engine.

## Self-action

unbounded-self-action: one runner for the programs of the projects is added; it is off for a project without its file, starts one program at a time and ends each after 100 seconds.

## Tests

- The measured numbers, joined with main, on 27 December 2026: without the change the case that opens the page fails, and five new test files do not load, because they test a new source file. With it all 3370 cases of the 161 named files pass, none skipped, taken over three runs.
- The confirmed day, joined with main, on 27 December 2026: without the repair but with the new test 18 of 19 cases of the test file pass and exactly the planned one fails. With it all 19266 cases of the 174 named files pass; 13 more are switched off in main itself.

## 6b. Operator-surface quality

The Metrics page leads with one large number in a picture; how it is measured is behind a tap. The line for the latest milestone reached carries its day.

## 6c. Delight the user

The first look answers the question: is it getting better, and when is it there?

The pictures come from a real browser with invented content.

The result has no program yet, a number on the way stands below it. Phone:

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-now-390.png

Two results, the worse one leads. Phone:

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-two-390.png

All projects, troubled ones first. Computer:

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-all-1280.png

The goal is reached, but the check fails. Computer:

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-fast-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One runner is added: one program at a time, at low priority, each ended after 100 seconds, a failed one tried again after one eighth of the time a reading counts. The runner is off for a project without its file. The confirmed day starts nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** No part of the program measured a project before. The history held the confirmation already; the page did not get it.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the measured numbers; one run for the confirmed day), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, sixteen possible points, all answered in the record of the change, One completed run on 27 December 2026, one point about team access, answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/a-project-shows-measured-numbers/after-now-390.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-two-390.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-all-1280.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-fast-1280.png. On the phone the title says "not measured yet" in grey while the number on the way stands in its stopwatch; with two results the red one leads and the green ones follow below. On the computer all projects stand in cards, red before amber before green before grey, and a reached goal with a failing check is amber and says "Looks good, but a check fails". Nothing is cut off or overlaps. The other pictures stand in the record of S1868 below; No Security Stalls looked at them.

## Member: Every project shows numbers the server measured itself

- **Harm:** Whether a project is really getting closer to its goal can today only be read from what its own session reports. A report can sound good while the thing the project is for does not get better.
- **Smallest change:** one page for each project and one for all. The server runs a small program that the project names, writes the reading down itself and gives it a colour by fixed rules. Milestones, their dates and the pinned link already exist and are used as they are.
- **Left out on purpose:** a number typed in by a session (there is no way to do it), alarms, numbers of several machines put together, and moving readings to another machine when that one takes over.

### Summary of the change

ProjectMetrics.ts holds the types, the check of a definition and the colour rules, without any reading or writing. ProjectMetricsService runs the programs, keeps the readings in one file and in memory by project and number, and answers the page. projectMetricsWiring starts it on the running server and starts a program without a shell. The routes only read. The page has its words and numbers in a model file of its own. The change underneath already knew the page as an app that stands on every project; its two documents now say that it is there.

### Decision-point inventory

By fixed rules only: which colour a number gets, which number leads the page, and whether a program is due. No model is asked.

### 1. Over-block

A file with one broken field shows none of its numbers until it is repaired. The reason stands on the page, so the session of the project can repair it at once.

### 2. Under-block

The server cannot know whether a program asks the right source. It names the program version of each reading, and the page says when no second reader has confirmed it.

### 3. Level-of-abstraction fit

Simplest sound route: the server, because only it can run a program without the session that is judged by the number.

### Framework generality

No framework difference. The server runs the programs and draws the page; a session of any engine writes the same small file.

### 4. Signal and authority

None is added for a person. A program must lie inside the folder of the agent, links followed first, and gets the address and key of its own server, which the session that wrote it has as well. Only the owner and the agent read the addresses. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

It stands on the change that lets a page stand on every project without a tap, and on one page change next to it. When a project app is removed by the owner, it stays away. Milestones and their dates are only read. The rules for the style sheet stand before the last section, so another change at its end joins.

### 6. External surfaces

Two new read-only addresses, one page in the dashboard with two views, one paragraph in the guide of the agent, and one quiet pinned link for each project after its first number. The link uses the pin that project apps already have; the owner can remove it, and it then stays away.

### 6b. Operator-surface quality

The page leads with one large number inside a picture that fits the subject: a stopwatch, stairs, a tank or a band. What goes wrong stands above it in one line. The text about how it is measured is behind a tap. At 390 and 1280 points nothing runs off the side.

### 6c. Delight the user

The first look answers the question without reading: is it getting better, and when is it there?

1. Clear visual hierarchy: verdict, picture with the number, goal and day, trend, checks.
2. One obvious next action: back to all projects, or into the one that needs attention.
3. Calm spacing and type: one picture, one large number, small lines for the rest.
4. No internal ids or raw formatting: units are written as people say them.
5. Polish matched across surfaces: phone and computer show the same order.

The pictures show the real page files with invented numbers in Chrome on 27 December 2026. They do not show a live dashboard or a physical phone.

The result has no program yet: grey, with a number on the way below it. Phone

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-now-390.png

![After: The result has no program yet: grey, with a number on the way below it. Phone](shots/a-project-shows-measured-numbers/after-now-390.png)

The result has no program yet: grey, with a number on the way below it. Computer

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-now-1280.png

![After: The result has no program yet: grey, with a number on the way below it. Computer](shots/a-project-shows-measured-numbers/after-now-1280.png)

The goal is reached, but the check fails: amber. Phone

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-fast-390.png

![After: The goal is reached, but the check fails: amber. Phone](shots/a-project-shows-measured-numbers/after-fast-390.png)

The goal is reached, but the check fails: amber. Computer

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-fast-1280.png

![After: The goal is reached, but the check fails: amber. Computer](shots/a-project-shows-measured-numbers/after-fast-1280.png)

The last reading is a day old: grey, with the day. Phone

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-stale-390.png

![After: The last reading is a day old: grey, with the day. Phone](shots/a-project-shows-measured-numbers/after-stale-390.png)

The last reading is a day old: grey, with the day. Computer

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-stale-1280.png

![After: The last reading is a day old: grey, with the day. Computer](shots/a-project-shows-measured-numbers/after-stale-1280.png)

Nothing has been measured. Phone

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-empty-390.png

![After: Nothing has been measured. Phone](shots/a-project-shows-measured-numbers/after-empty-390.png)

Nothing has been measured. Computer

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-empty-1280.png

![After: Nothing has been measured. Computer](shots/a-project-shows-measured-numbers/after-empty-1280.png)

Two results; the worse one leads. Phone

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-two-390.png

![After: Two results; the worse one leads. Phone](shots/a-project-shows-measured-numbers/after-two-390.png)

Two results; the worse one leads. Computer

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-two-1280.png

![After: Two results; the worse one leads. Computer](shots/a-project-shows-measured-numbers/after-two-1280.png)

All projects, troubled ones first. Phone

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-all-390.png

![After: All projects, troubled ones first. Phone](shots/a-project-shows-measured-numbers/after-all-390.png)

All projects, troubled ones first. Computer

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-all-1280.png

![After: All projects, troubled ones first. Computer](shots/a-project-shows-measured-numbers/after-all-1280.png)

A count that climbs, with a milestone reached. Phone

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-stairs-390.png

![After: A count that climbs, with a milestone reached. Phone](shots/a-project-shows-measured-numbers/after-stairs-390.png)

A stock to hold. Phone

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-tank-390.png

![After: A stock to hold. Phone](shots/a-project-shows-measured-numbers/after-tank-390.png)

A level to hold, day by day. Phone

- Before: none — new screen: until now no page showed measured numbers of a project
- After: upgrades/side-effects/shots/a-project-shows-measured-numbers/after-band-390.png

![After: A level to hold, day by day. Phone](shots/a-project-shows-measured-numbers/after-band-390.png)

### 7. Multi-machine posture

The programs run on one machine only, the one that acts for the agent, and the readings lie there. Another machine answers that the numbers are measured elsewhere and never that nothing was measured. When another machine takes over, its readings begin anew; that is a known limit, and a change for it is planned.

### 8. Rollback cost

Revert the commit and install. The files of the projects and the readings stay in the folder of the agent; no other code reads them. A pinned link can be removed like that of every project app.

### Conclusion

For each project the owner sees a number that the server measured itself, or grey. Nobody can hand in a reading, and a missing check keeps the page from being green. One program at a time, at low priority, ended after 100 seconds and after one megabyte of output. A number is read twice within the time a reading counts, sooner after a failed try. One number is answered from its own readings only, however many other projects have.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A reading ends by getting old: the page is grey without anybody doing something. A program that hangs is ended after 100 seconds. When a milestone is reached, the guide asks for the next goal in the same step.

### Evidence pointers

tests/unit/ProjectMetrics.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/project-metrics-model.test.ts, tests/unit/console-nav-model.test.ts, tests/integration/project-metrics-pin.test.ts, tests/e2e/project-metrics-alive.test.ts. One program at a time, at low priority, ended after 100 seconds and after one megabyte of output. A number is read twice within the time a reading counts, sooner after a failed try. One number is answered from its own readings only, however many other projects have.

### Seen before

- **Searched:** the project pages, the milestones, the project apps with their pinned link, the older pages for ideas and features, and every address below /work.
- **Found:** the place for a page that stands on every project was already prepared by the change underneath, marked as not available yet. Milestones hold the dates. No part of the program measured a project.
- **Differs:** the maturation page says how far a feature is; this page says whether the purpose of a project is reached.
- **Honest limit:** the pictures show the real page files with invented numbers, not a live dashboard. To be looked at after the installation: the first real reading of a project on a phone.

### Constitution check

One completed run on 27 December 2026 at 16:30 Pacific, 113 standards, sixteen possible points:

- **No maturation step for a new capability (Maturation Path):** the page asks nobody to trust an action. Nothing starts until the session of a project writes a file that names a program, so each project switches it on by itself, and each number says on the page whether a second reader confirmed its program.
- **Readings stay on one machine (Always a Multi-Machine Entity):** correct, a known limit. Two machines that measured at the same time would write two histories of one number, so only the acting machine measures. Taking the history along needs its own change; until then another machine says that the numbers are measured elsewhere, and never "never measured".
- **Two things for later (No Deferrals):** both have an owner and a day: taking the history along is an ordered change of the project that wrote this page, and the look at the first real reading on a phone stands in the list of looks owed after an installation.
- **One program at a time, low priority (Judgment Within Floors):** a safety limit for the computer, which also runs the apps. A number that is late for this reason goes grey, so the page never claims more than it knows.
- **100 seconds and one megabyte (Judgment Within Floors):** a program prints one short line. The limits stop a hung or wild program and are far above what a reading needs. A longer measurement can run elsewhere and be read here.
- **Read twice in the time a reading counts (Judgment Within Floors):** the project sets that time itself for each number. Who wants to see it more often writes a shorter time.
- **Programs only in the folder of the agent (Boundaries Come From Governance):** the server starts the program without asking anybody, so it takes only files that belong to this agent. A tool that lies elsewhere can be called by such a program.
- **One broken field refuses the whole file (Structure Decides Alone Only on an Exact Match):** intended. With only the good half shown, a missing check number would go unseen and a page could look better than it is. The page says what is wrong.
- **Tries again after a failure (No Unbounded Loops):** the distance after a failed run is one eighth of the time a reading counts, also for a program that never succeeds, and each run has an end. The next try is counted from the last one, also when nothing could be written.
- **Repeated starts under a lasting failure (Capacity Safety):** the number of starts is bounded by the same distance: at most eight in the time one reading would count, one program at a time. The number is grey all that time and says why.
- **A program could print an invented number (Verify the State, Not Its Symbol):** correct, and written under the limits. The page says for each number whether a second reader confirmed exactly this version of the program and whether it changed since.
- **A changed way of measuring looks like progress (Observability):** the guide says that such a number gets a new id, so its history begins anew. The page shows when the program is another one than the confirmed one.
- **Only the owner and the agent may read (An Instar Agent Always Serves a Team):** the page with the milestones of a project, from which it takes its dates, has the same readers. Members see the projects they were given in their own list, which does not change here.
- **Pictures with invented numbers (Live-User-Channel Proof Before Done):** correct, and the record says so. The way from a file over a real program to the answer runs in a test with a real server; the page itself is looked at on a phone after the installation.
- **The simplest way (Occam's Razor):** a number typed in by the session would need no program, and is exactly what cannot be trusted. A scheduled job for each project would need the same limits once more. One small runner in the server does it for all.
- **No list of questions for the owner:** there is none to ask. Which numbers a project uses is agreed with the owner in the project itself.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code on 27 December 2026.

**Verdict:** PASS

1. A program must be a Python or JavaScript file inside the folder of the agent; links are followed first. It starts without a shell, with a small environment of its own, and ends after 100 seconds or one megabyte. Only the acting machine starts programs.
2. Only the owner and the agent read the two addresses. When the page is off or measured on another machine, the answer says so.
3. Grey never becomes green: no reading, an old, broken or too small one is grey, and a missing or bad check takes the green away.
4. No route and no field takes a number from a session.
5. The start of the server waits for nothing.
6. The reader found one thing to repair: every answer went through the readings of all projects, which grows with time. The readings now lie apart by project and number, and a new case with many readings of another project shows that the answer is the same.
7. Three smaller notes were taken over: a number that is measured differently gets a new id, "worst case" is said where "slowest" would be wrong, and the programs run at low priority. The difference was read again, and the pass holds.
8. A run of the tests after the first pass found that the address of the page was missing in the list of pages: it opened the Work section instead. The entry is there now, and a new case fails without it. The final state was read again line by line, and the pass holds.

**Pictures reviewed (No Security Stalls, 27 December 2026):** upgrades/side-effects/shots/a-project-shows-measured-numbers/after-all-1280.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-all-390.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-band-390.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-empty-1280.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-empty-390.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-fast-1280.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-fast-390.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-now-1280.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-now-390.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-stairs-390.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-stale-1280.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-stale-390.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-tank-390.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-two-1280.png, upgrades/side-effects/shots/a-project-shows-measured-numbers/after-two-390.png. All fifteen were opened by the reviewer at both sizes: numbers, states and colours fit together, nothing is cut off on the phone.

Tier 1. Runtime file: src/core/ProjectMetrics.ts, src/server/ProjectMetricsService.ts, src/server/projectMetricsWiring.ts, src/server/projectMetricsRoutes.ts, src/server/routes.ts, src/server/CapabilityIndex.ts, src/commands/server.ts, src/data/awareness/project-metrics.md, dashboard/console/project-metrics.js, dashboard/console/project-metrics-model.js, dashboard/console/console.js, dashboard/console/nav-model.js, dashboard/console/console.css, docs/design/screens.json, docs/specs/project-apps.md, docs/specs/project-apps.eli16.md. Test file: tests/unit/ProjectMetrics.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/project-metrics-model.test.ts, tests/unit/console-nav-model.test.ts, tests/integration/project-metrics-pin.test.ts, tests/e2e/project-metrics-alive.test.ts.

- **Harm removed.** Whether a project is really getting closer to its goal can today only be read from what its own session reports. A report can sound good while the thing the project is for does not get better.
- **Smallest change.** One page for each project and one for all. The server runs a small program that the project names, writes the reading down itself and gives it a colour by fixed rules. Milestones, their dates and the pinned link already exist and are used as they are.
- **Left out on purpose.** A number typed in by a session (there is no way to do it), alarms, numbers of several machines put together, and moving readings to another machine when that one takes over.
- **Over-block and under-block.** Over-block: a definition with a mistake is refused as a whole, and the page says why. Under-block: a program that prints a constant would be believed. The page therefore says whether a second reader confirmed the program and whether it changed since; the guide says what makes a number worthless.
- **Failure.** Every failure is a grey reading with its reason, never a skipped one and never the last good colour. One number in trouble does not hold up the others.
- **Does the server wait?** No. Programs run beside the server, one at a time and at low priority. The page reads what is already in memory.
- **Layer and authority.** None is added for a person. A program must lie inside the folder of the agent, links followed first, and gets the address and key of its own server, which the session that wrote it has as well. Only the owner and the agent read the addresses. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The programs run on one machine only, the one that acts for the agent, and the readings lie there. Another machine answers that the numbers are measured elsewhere and never that nothing was measured. When another machine takes over, its readings begin anew; that is a known limit, and a change for it is planned.
- **External surfaces.** Two new read-only addresses, one page in the dashboard with two views, one paragraph in the guide of the agent, and one quiet pinned link for each project after its first number. The link uses the pin that project apps already have; the owner can remove it, and it then stays away.
- **Rollback.** Revert the commit and install. The files of the projects and the readings stay in the folder of the agent; no other code reads them. A pinned link can be removed like that of every project app.
- LIVE: on with the installation; a project without a file of its own shows grey, and nothing runs for it

### Seen before

- **Searched:** the project pages, the milestones, the project apps with their pinned link, the older pages for ideas and features, and every address below /work.
- **Found:** the place for a page that stands on every project was already prepared by the change underneath, marked as not available yet. Milestones hold the dates. No part of the program measured a project.
- **Differs:** the maturation page says how far a feature is; this page says whether the purpose of a project is reached.
- **Honest limit:** the pictures show the real page files with invented numbers, not a live dashboard. To be looked at after the installation: the first real reading of a project on a phone.

### Constitution check

One completed run on 27 December 2026 at 16:30 Pacific, 113 standards, sixteen possible points:

- **No maturation step for a new capability (Maturation Path):** the page asks nobody to trust an action. Nothing starts until the session of a project writes a file that names a program, so each project switches it on by itself, and each number says on the page whether a second reader confirmed its program.
- **Readings stay on one machine (Always a Multi-Machine Entity):** correct, a known limit. Two machines that measured at the same time would write two histories of one number, so only the acting machine measures. Taking the history along needs its own change; until then another machine says that the numbers are measured elsewhere, and never "never measured".
- **Two things for later (No Deferrals):** both have an owner and a day: taking the history along is an ordered change of the project that wrote this page, and the look at the first real reading on a phone stands in the list of looks owed after an installation.
- **One program at a time, low priority (Judgment Within Floors):** a safety limit for the computer, which also runs the apps. A number that is late for this reason goes grey, so the page never claims more than it knows.
- **100 seconds and one megabyte (Judgment Within Floors):** a program prints one short line. The limits stop a hung or wild program and are far above what a reading needs. A longer measurement can run elsewhere and be read here.
- **Read twice in the time a reading counts (Judgment Within Floors):** the project sets that time itself for each number. Who wants to see it more often writes a shorter time.
- **Programs only in the folder of the agent (Boundaries Come From Governance):** the server starts the program without asking anybody, so it takes only files that belong to this agent. A tool that lies elsewhere can be called by such a program.
- **One broken field refuses the whole file (Structure Decides Alone Only on an Exact Match):** intended. With only the good half shown, a missing check number would go unseen and a page could look better than it is. The page says what is wrong.
- **Tries again after a failure (No Unbounded Loops):** the distance after a failed run is one eighth of the time a reading counts, also for a program that never succeeds, and each run has an end. The next try is counted from the last one, also when nothing could be written.
- **Repeated starts under a lasting failure (Capacity Safety):** the number of starts is bounded by the same distance: at most eight in the time one reading would count, one program at a time. The number is grey all that time and says why.
- **A program could print an invented number (Verify the State, Not Its Symbol):** correct, and written under the limits. The page says for each number whether a second reader confirmed exactly this version of the program and whether it changed since.
- **A changed way of measuring looks like progress (Observability):** the guide says that such a number gets a new id, so its history begins anew. The page shows when the program is another one than the confirmed one.
- **Only the owner and the agent may read (An Instar Agent Always Serves a Team):** the page with the milestones of a project, from which it takes its dates, has the same readers. Members see the projects they were given in their own list, which does not change here.
- **Pictures with invented numbers (Live-User-Channel Proof Before Done):** correct, and the record says so. The way from a file over a real program to the answer runs in a test with a real server; the page itself is looked at on a phone after the installation.
- **The simplest way (Occam's Razor):** a number typed in by the session would need no program, and is exactly what cannot be trusted. A scheduled job for each project would need the same limits once more. One small runner in the server does it for all.
- **No list of questions for the owner:** there is none to ask. Which numbers a project uses is agreed with the owner in the project itself.

### Framework generality

No framework difference. The server runs the programs and draws the page; a session of any engine writes the same small file.

## Member: The project page shows when a milestone was confirmed

- **Harm:** A project could show a completed step without the date when the result was confirmed.
- **Smallest change:** The page uses the earliest recorded confirmation of that version of the milestone. A changed requirement needs a matching confirmation of its own.
- **Left out on purpose:** This does not change deadlines, reopen work or decide whether the result is good enough.

### Summary of the change

The page uses the earliest recorded confirmation of that version of the milestone. A changed requirement needs a matching confirmation of its own. When the record has no reliable time the date stays blank. Returning to an earlier version of the same requirement restores its first confirmed date.

### Decision-point inventory

- The page uses the earliest recorded confirmation of that version of the milestone. A changed requirement needs a matching confirmation of its own.
- When the record has no reliable time the date stays blank. Returning to an earlier version of the same requirement restores its first confirmed date.

### 1. Over-block

When the record has no reliable time the date stays blank. Returning to an earlier version of the same requirement restores its first confirmed date.

### 2. Under-block

The regression case follows a milestone through approval, reopening and restoration and checks the distinction between a provisional decision and a confirmed one.

### 3. Level-of-abstraction fit

Simplest sound route: The page uses the earliest recorded confirmation of that version of the milestone. A changed requirement needs a matching confirmation of its own.

### Framework generality

Every machine reads the same project history it already uses. Deriving a date from those records adds no network wait and no new stored event. The behavior follows the data available to each installation.

### 4. Signal and authority

The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No decision is delegated to a model.

### 5. Interactions

The project progress response supplies the completion time to the metrics page. This does not change deadlines, reopen work or decide whether the result is good enough.

### 6. External surfaces

The project progress response supplies the completion time to the metrics page.

### 7. Multi-machine posture

Every machine reads the same project history it already uses. Deriving a date from those records adds no network wait and no new stored event.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The project page shows when a milestone was confirmed. The regression check tracks the first confirmed date, a reopened milestone and a return to the same definition.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing permissions and ownership checks still apply.

### Evidence pointers

tests/unit/ProjectMomentumFold.test.ts. The regression check tracks the first confirmed date, a reopened milestone and a return to the same definition.

### Seen before

The earlier behavior at 83ca017d5c1e was checked against the callers in the change record. A project could show a completed step without the date when the result was confirmed.

### Constitution check

One run on 27 December at 21:41 Pacific checked 113 standards and all 4,064 characters. It raised one concern about team access. The owner can see a confirmed completion date on the paired app or unlocked dashboard. The authenticated agent can read the same date in its limited view without receiving private milestone text. Other team members cannot read this route. The service derives the date from confirmed decisions. There is no separate write or sharing control for it, and no new recipient gets access.

### Second-pass review

**Reviewer:** Operations, independent of the author, reviewed the code and tests.

**Verdict:** PASS

The completion date belongs to the confirmed version of a milestone. The page can handle a missing date.

Tier 1. Runtime file: src/core/ProjectMomentumFold.ts, src/server/projectMomentumRoutes.ts. Test file: tests/unit/ProjectMomentumFold.test.ts.

- **Harm removed.** A project could show a completed step without the date when the result was confirmed.
- **Smallest change.** The page uses the earliest recorded confirmation of that version of the milestone. A changed requirement needs a matching confirmation of its own.
- **Left out on purpose.** This does not change deadlines, reopen work or decide whether the result is good enough.
- **Over-block and under-block.** When the record has no reliable time the date stays blank. Returning to an earlier version of the same requirement restores its first confirmed date.
- **Failure.** When the record has no reliable time the date stays blank. Returning to an earlier version of the same requirement restores its first confirmed date.
- **Does the server wait?** Every machine reads the same project history it already uses. Deriving a date from those records adds no network wait and no new stored event.
- **Layer and authority.** The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine reads the same project history it already uses. Deriving a date from those records adds no network wait and no new stored event.
- **External surfaces.** The project progress response supplies the completion time to the metrics page.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

The earlier behavior at 83ca017d5c1e was checked against the callers in the change record. A project could show a completed step without the date when the result was confirmed.

### Constitution check

One run on 27 December at 21:41 Pacific checked 113 standards and all 4,064 characters. It raised one concern about team access. The owner can see a confirmed completion date on the paired app or unlocked dashboard. The authenticated agent can read the same date in its limited view without receiving private milestone text. Other team members cannot read this route. The service derives the date from confirmed decisions. There is no separate write or sharing control for it, and no new recipient gets access.

### Framework generality

Every machine reads the same project history it already uses. Deriving a date from those records adds no network wait and no new stored event. The behavior follows the data available to each installation.
