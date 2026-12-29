# Side-Effects Review — Group: project checks use the whole allowance, and the project list shows the true interval

**Version / slug:** `group-whole-allowance-true-interval`

**Change class:** correction — corrects: observed: a project could wait until the next day even when the remaining allowance covered its check, and the reader of evidence could close a reservation while a judgment was running; and the project list could show a delay of 48 hours when the scheduler allowed another check after one hour — surface: the checks of whether a project may go on, and the project list

1. **Harm, one per member:** (1) A project could wait until the next day although the remaining allowance covered its check, because enough for several checks was set aside at once. (2) The project list could say that a project is looked at again in 48 hours when the scheduler already allowed it after one hour.
2. **Smallest change:** (1) Only what remains is reserved when the check fits. The reservation of each service is settled separately, and a settled answer is used again while question and evidence are the same. LIVE: on with the installation. (2) The list uses the same calculation as the scheduler, on one observation for all projects. LIVE: on with the installation.
3. **Left out:** (1) The daily limits stay the same, and there is no pacing by the hour. (2) When a project is woken stays as it is. A wake can still wait if nothing new can be done.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Use the remaining daily allowance for project checks | group-whole-allowance-true-interval.md | upgrades/side-effects/whole-allowance-true-interval.eli16.md |
| Show the same wake interval that the project scheduler uses | group-whole-allowance-true-interval.md | upgrades/side-effects/whole-allowance-true-interval.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each makes true what a person reads about work that is going on, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the allowance a revert does. For the interval a revert does.

## Side-effects questions

1. **Over-block:** A source that was never tried can delay a comparison after a move to another computer. If the evidence is missing, the list says that the time is unknown.
2. **Under-block:** A failed or unclear answer may be asked again, and a refused reservation leaves the check due. The time marks the end of the pause; it does not promise that a wake follows.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No daily limit is raised. The list only reads and wakes nobody. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Older rulings stay usable until their next check. A late call cannot charge a reservation that replaced its own. The shared status of a project stays visible even if the time is unknown.
6. **External surfaces:** The existing status of waits names the reason and the time of the next look; The time of the next look in the project list, or that it is unknown.
7. **Multi-machine posture:** Only the computer that leads judges; one that takes over reads the recorded evidence. A computer without own evidence cannot say its local time.
8. **Rollback cost:** revert the commit, or one member's files. Rulings and charges already recorded stay in the journal. No entry of a journal has to change.

## Framework generality

The project services work from recorded facts, whichever engine does the work. List and scheduler use the same recorded observations.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The allowance: without the repair but with the new tests, joined with main, on the MacBook Pro on 29 December 2026: 96 of 109 cases of the five test files pass and exactly thirteen fail. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 1162 cases of the 66 named files pass (1020 unit, 110 integration, 32 end to end), 10 more are switched off in main itself, before this change.
- The interval: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 137 of 148 cases of the five test files pass and exactly eleven fail. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 21017 cases of the 216 named files pass (20514 unit, 418 integration, 85 end to end), 13 more are switched off in main itself, before this change.

## 6b. Operator-surface quality

No page changes for the allowance. The project list shows a time in another way.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The checks that exist run as before; no new call starts by itself. One observation serves the whole list.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The allowance and its journal existed; the amount that is reserved is now the amount that remains. The calculation of the scheduler existed; the list now uses it.

## Constitution check

Checked for each change by 29 December 2026 (one check for the allowance; one check for the interval), every run completed; every point is answered in the member's record: One completed check for the allowance against 113 standards with three questions, all answered in its record, One completed check for the interval against 113 standards, without a concern.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Use the remaining daily allowance for project checks

- **Harm:** A project could wait until the next day even when the remaining allowance covered its check. The evidence reader could also close a reservation while a judgment was running.
- **Smallest change:** Reserve only what remains if the check fits. Settle the matching reservation for each service separately. Reuse a settled answer when the question and evidence still match.
- **Left out on purpose:** The daily limits stay the same. There is no hourly pacing. Earlier records cannot show which questions had identical evidence.

### Summary of the change

Reserve only what remains if the check fits. Settle the matching reservation for each service separately. Reuse a settled answer when the question and evidence still match.

### Decision-point inventory

- The journal must accept a reservation before a paid call. The evidence fingerprint can suppress a repeat but cannot authorize spending or release a project by itself.
- A failed or inconclusive answer remains eligible for retry. A refused reservation leaves the review due. Repeated unreadable evidence still allows the previous ruling to lapse. A journal failure gives no promised reset time.

### 1. Over-block

A changed source, an explicit request or a newly due review can trigger another look. A source that has failed does not block a change in another. A source that has never been tried can delay a comparison after a move.

### 2. Under-block

A failed or inconclusive answer remains eligible for retry. A refused reservation leaves the review due. Repeated unreadable evidence still allows the previous ruling to lapse. A journal failure gives no promised reset time.

### 3. Level-of-abstraction fit

Simplest sound route: Reserve only what remains if the check fits. Settle the matching reservation for each service separately. Reuse a settled answer when the question and evidence still match.

### Framework generality

The project services use recorded facts and deadlines independently of the program doing the work. The fingerprint stores no evidence text.

### 4. Signal and authority

The journal must accept a reservation before a paid call. The evidence fingerprint can suppress a repeat but cannot authorize spending or release a project by itself. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Only the lease holder judges. A replacement reads recorded evidence fingerprints from the journal. A late call cannot close or debit a replacement reservation. Older rulings remain usable until the next eligible review.

### 6. External surfaces

The existing restricted wait status response includes allowanceWaits from the last pass with the wait identifier, reason and nextLookAt. There is no new destination or notification.

### 7. Multi-machine posture

Only the lease holder judges. A replacement reads recorded evidence fingerprints from the journal. A late call cannot close or debit a replacement reservation. Older rulings remain usable until the next eligible review.

### 8. Rollback cost

Revert the change. Existing rulings and charges remain in the journal. Earlier readers ignore the optional fields. The previous reservation behavior returns.

### Conclusion

The daily limits stay the same. There is no hourly pacing. Earlier records cannot show which questions had identical evidence. Of 17 repeated wait checks, four were due again. Earlier records cannot establish actual savings.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The status request reads the last pass in memory. It starts no model call. The background judge still awaits each eligible call and settles its reservation on exit.

### Evidence pointers

tests/unit/MomentumJudgeService.test.ts, tests/unit/MomentumSpendLedger.test.ts, tests/unit/MomentumWaitCheckService.test.ts, tests/integration/project-momentum-routes.test.ts and tests/e2e/project-momentum-alive.test.ts. Of 17 repeated wait checks, four were due again. Earlier records cannot establish actual savings.

### Seen before

A reservation for ten cents failed although less than ten remained and a check costing five would have fitted.

### Constitution check

On 29 December 2026 at 04:29 Pacific, one completed run checked 113 standards and raised three questions.

The daily limit belongs to the existing spending policy. This change does not raise it or let an urgent request spend beyond it. A smaller reservation can fit when the full amount cannot.

The existing rule for three unreadable results still applies. It limits how long a ruling can remain in force after its evidence disappears. Losing that ruling during a temporary outage remains possible. Retrying unreadable evidence remains free.

Only the owner or an authenticated agent using the existing bearer can read the wait status. Other viewers receive a refusal. This read gives no one authority to act. The result identifies the wait and its next allowance time without supplying message contents.

### Second-pass review

**Reviewer:** Claude Builder One

**Verdict:** PASS on the code.

The reader checked three revisions. Inventory age and unrelated steps no longer cause paid checks. A new holder waits for evidence it has never tried. A failed source does not mask a change in a second source. Due checks survive a refused reservation. Three free unreadable records can still let an old ruling expire. The reader checked the separation of reservations and late results by inspection. Test results are recorded separately.

The fourth review covered two corrected tests. The outage case now goes through the public judgment pass and counts the calls. The artifact case keeps the step open after a negative judgment, then checks that an unchanged artifact costs nothing and a changed one prompts a new judgment. No production code changed in this revision.

Claude Builder One reviewed the join with session waits and the test setup. Only the allowance case supplies its own real reader. All other cases use the normal reader. The review carries to revision 9 on the sealed reminder change. Its source and test files match revision 8 exactly. The new parent adds release and review documents and changes the version number.
The release includes wake spacing. The author compared the added and removed lines of both heads against revision 9. All matched, including the tests. Claude Builder One allowed the review to carry on that condition.

The author then changed two examples in unit tests. One uses the existing project key and the other uses a fictional dependency. Claude Builder Three checked both edits against the previous pair. The program is unchanged.
Claude Builder One confirmed that the code review still applies after checking both revised examples and the unchanged program.

Tier 1. Runtime file: src/core/MomentumJudgeService.ts, src/core/MomentumSpendLedger.ts, src/core/MomentumWaitCheckService.ts, src/core/MomentumJudgmentFold.ts, src/server/projectMomentumRoutes.ts and src/server/routes.ts. Test file: tests/unit/MomentumJudgeService.test.ts, tests/unit/MomentumSpendLedger.test.ts, tests/unit/MomentumWaitCheckService.test.ts, tests/integration/project-momentum-routes.test.ts and tests/e2e/project-momentum-alive.test.ts.

- **Harm removed.** A project could wait until the next day even when the remaining allowance covered its check. The evidence reader could also close a reservation while a judgment was running.
- **Smallest change.** Reserve only what remains if the check fits. Settle the matching reservation for each service separately. Reuse a settled answer when the question and evidence still match.
- **Left out on purpose.** The daily limits stay the same. There is no hourly pacing. Earlier records cannot show which questions had identical evidence.
- **Over-block and under-block.** A changed source, an explicit request or a newly due review can trigger another look. A source that has failed does not block a change in another. A source that has never been tried can delay a comparison after a move.
- **Failure.** A failed or inconclusive answer remains eligible for retry. A refused reservation leaves the review due. Repeated unreadable evidence still allows the previous ruling to lapse. A journal failure gives no promised reset time.
- **Does the server wait?** The status request reads the last pass in memory. It starts no model call. The background judge still awaits each eligible call and settles its reservation on exit.
- **Layer and authority.** The journal must accept a reservation before a paid call. The evidence fingerprint can suppress a repeat but cannot authorize spending or release a project by itself. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the lease holder judges. A replacement reads recorded evidence fingerprints from the journal. A late call cannot close or debit a replacement reservation. Older rulings remain usable until the next eligible review.
- **External surfaces.** The existing restricted wait status response includes allowanceWaits from the last pass with the wait identifier, reason and nextLookAt. There is no new destination or notification.
- **Rollback.** Revert the change. Existing rulings and charges remain in the journal. Earlier readers ignore the optional fields. The previous reservation behavior returns.
- LIVE: Two days after installation, count hours in the first complete UTC day when a due judgment had to wait for allowance. The goal is zero.

### Seen before

A reservation for ten cents failed although less than ten remained and a check costing five would have fitted.

### Constitution check

On 29 December 2026 at 04:29 Pacific, one completed run checked 113 standards and raised three questions.

The daily limit belongs to the existing spending policy. This change does not raise it or let an urgent request spend beyond it. A smaller reservation can fit when the full amount cannot.

The existing rule for three unreadable results still applies. It limits how long a ruling can remain in force after its evidence disappears. Losing that ruling during a temporary outage remains possible. Retrying unreadable evidence remains free.

Only the owner or an authenticated agent using the existing bearer can read the wait status. Other viewers receive a refusal. This read gives no one authority to act. The result identifies the wait and its next allowance time without supplying message contents.

### Framework generality

The project services use recorded facts and deadlines independently of the program doing the work. The fingerprint stores no evidence text.

## Member: Show the same wake interval that the project scheduler uses

- **Harm:** The project list could show a 48-hour delay when the scheduler allowed another check after one hour.
- **Smallest change:** Compute the observation once in the dashboard worker and use the same timing calculation as the scheduler.
- **Left out on purpose:** The time marks the end of the pause between wakes. A wake can still be held if nothing new can be done.

### Summary of the change

Compute the observation once in the dashboard worker and use the same timing calculation as the scheduler.

### Decision-point inventory

- The dashboard reads state only. It grants no permission to wake a session.
- When evidence is missing the list leaves the time unknown. A stale observation no longer grants the shorter pause for a released step.

### 1. Over-block

The shared project status stays visible even if the local time is unknown.

### 2. Under-block

When evidence is missing the list leaves the time unknown. A stale observation no longer grants the shorter pause for a released step.

### 3. Level-of-abstraction fit

Simplest sound route: Compute the observation once in the dashboard worker and use the same timing calculation as the scheduler.

### Framework generality

The list and the scheduler use recorded observations independently of the model doing the work.

### 4. Signal and authority

The dashboard reads state only. It grants no permission to wake a session. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Shared records still determine project status. A machine without local evidence cannot state the local wake time.

### 6. External surfaces

The existing project list distinguishes unknown timing from a known absence of a deadline.

### 7. Multi-machine posture

Shared records still determine project status. A machine without local evidence cannot state the local wake time.

### 8. Rollback cost

Revert the change to restore the previous projection. No journal entries need to change.

### Conclusion

The time marks the end of the pause between wakes. A wake can still be held if nothing new can be done. On a Mac mini, preparing 30 project rows took about 0.18 milliseconds both before and after the change. The median of five alternating round medians was 0.1816 milliseconds before and 0.1832 after. Both versions made zero extra reads of project evidence. Other programs were running, especially during the first round. The trial showed no measurable difference in speed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The dashboard worker shares one observation across the projection. The page does not read evidence separately for each project.

### Evidence pointers

tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/ChiefOfStaffDashboardJournal.test.ts, tests/integration/chief-of-staff-check-in.test.ts, tests/unit/project-momentum-wiring.test.ts and tests/e2e/chief-of-staff-alive.test.ts. On a Mac mini, preparing 30 project rows took about 0.18 milliseconds both before and after the change. The median of five alternating round medians was 0.1816 milliseconds before and 0.1832 after. Both versions made zero extra reads of project evidence. Other programs were running, especially during the first round. The trial showed no measurable difference in speed.

### Seen before

After two wakes a stalled project had a one-hour interval. A filed wait changed the time the scheduler used.

### Constitution check

On 29 December 2026 at 09:36 Pacific, one completed run checked 113 standards and found no concerns.

### Second-pass review

**Reviewer:** Claude Builder Three

**Verdict:** PASS on the code.

The reviewer checked the shared fold, missing evidence and the time at which an observation expires. A delivered wake with background work counts toward the minimum pause once the released observation expires. The revised test checks the boundary and the next millisecond. The review covers code only.

Claude Builder Three compared the revisions against their respective parents and passed both heads. Three assertions check that the pacing settings reach the dashboard. Two calculations use one shared configuration and fourteen call the configuration helper directly.

Claude Builder Three approved fix 672f75f1da5e9497dbf0d6d93fe7095034556080 and test head 0d48035d9dd41e18afb585b2800c7fad02c65b34 on parent 0cc7a172221b310862b6d4f044c8574e6a29a09c. This replaces the earlier reviews. The reviewer compared 312 changed lines on the fix and 182 on the test head. The changes to the surrounding code leave the dashboard calculation and the single-project path intact. The reviewer did not run tests.
The author compared both sets of changes again on the sealed daily allowance change. All added and removed lines matched. Claude Builder Three agreed to carry the review across the two unrelated test edits.

Tier 1. Runtime file: src/commands/server.ts, src/core/ChiefOfStaffDashboardJournal.ts, src/core/ChiefOfStaffLoop.ts, src/core/MomentumCaptureService.ts, src/core/MomentumEnrollment.ts, src/core/MomentumStopgapBridge.ts and src/server/projectMomentumRuntime.ts. Test file: tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/ChiefOfStaffDashboardJournal.test.ts, tests/integration/chief-of-staff-check-in.test.ts, tests/unit/project-momentum-wiring.test.ts and tests/e2e/chief-of-staff-alive.test.ts.

- **Harm removed.** The project list could show a 48-hour delay when the scheduler allowed another check after one hour.
- **Smallest change.** Compute the observation once in the dashboard worker and use the same timing calculation as the scheduler.
- **Left out on purpose.** The time marks the end of the pause between wakes. A wake can still be held if nothing new can be done.
- **Over-block and under-block.** The shared project status stays visible even if the local time is unknown.
- **Failure.** When evidence is missing the list leaves the time unknown. A stale observation no longer grants the shorter pause for a released step.
- **Does the server wait?** The dashboard worker shares one observation across the projection. The page does not read evidence separately for each project.
- **Layer and authority.** The dashboard reads state only. It grants no permission to wake a session. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Shared records still determine project status. A machine without local evidence cannot state the local wake time.
- **External surfaces.** The existing project list distinguishes unknown timing from a known absence of a deadline.
- **Rollback.** Revert the change to restore the previous projection. No journal entries need to change.
- LIVE: Compare the displayed interval with the scheduler for a stalled project and for a project with a filed wait.

### Seen before

After two wakes a stalled project had a one-hour interval. A filed wait changed the time the scheduler used.

### Constitution check

On 29 December 2026 at 09:36 Pacific, one completed run checked 113 standards and found no concerns.

### Framework generality

The list and the scheduler use recorded observations independently of the model doing the work.
