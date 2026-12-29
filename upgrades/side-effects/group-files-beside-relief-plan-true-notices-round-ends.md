# Side-Effects Review — Group: Old files read beside the server, relief after refusals, true notices and stuck rounds end

**Version / slug:** `group-files-beside-relief-plan-true-notices-round-ends`

**Change class:** correction — corrects: observed: each count of recent activity asked the main thread of the server for the date of every Codex file, also of old files that were dropped at once; and a busy computer could refuse new work for minutes and still suggest no relief, because it had unused places for sessions; and the watchdog could report a session as closed although it was kept or had already ended, and the list of guards could leave out an active check of devices; and on 28 and 29 December 2026 one paired computer heard none of the others, once for nine hours and once for an hour and a half — surface: the count of recent usage, and the plan for moving quiet conversations, and the list of guards and the notices of the watchdog, and the round that asks the other computers for a sign of life

1. **Harm, one per member:** (1) To count recent activity the server looked at the date of every Codex file itself, also of old ones that do not count. On a computer with a long history that took time away from answering requests. (2) A busy computer could refuse new work for minutes and still suggest no relief, because it had unused places for sessions. (3) The watchdog could tell a person that a session was closed although it was kept or had already ended. The list of guards could leave out a check of devices that was active. (4) A computer asks the others for a sign of life every 30 seconds, and a new round starts only when the last has ended. A round that never ended left one computer deaf for nine hours and again for an hour and a half, while the others showed it as healthy.
2. **Smallest change:** (1) The helper that already reads these files now lists each folder too and gives back the files that count, with the same numbers. LIVE: on with the installation. (2) The planner no longer asks that 85 percent of the places are taken; three minutes of refused work are enough. The guidance for new and existing agents says so. LIVE: suggestions with the installation; practice mode stays, so nothing moves. (3) The notice is sent only when the watchdog really ended the session, and the list reads the same setting for the check of devices as the server. LIVE: on with the installation. (4) A round may take at most 120 seconds. Then it counts as failed, one line in the log names the step and the computers it waited for, and the next round starts. LIVE: on with the installation.
3. **Left out:** (1) Which files count, and how other kinds of records are read, stay as they are. The helper still looks at the dates each time. (2) An approved document still names a shortage of places (docs/specs/session-pool-rebalancing-finish.eli16.md, line 19); the document is unchanged. (3) The limit for devices, the decision to keep a session and the other notices of the watchdog stay as they are. (4) The rules for a changed computer identity, the keys, the trust and the lead are unchanged. The limit of five seconds for one request stays.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Old Codex files are checked beside the server, not in it | group-files-beside-relief-plan-true-notices-round-ends.md | upgrades/side-effects/files-beside-relief-plan-true-notices-round-ends.eli16.md |
| A computer that keeps refusing new work can suggest a move | group-files-beside-relief-plan-true-notices-round-ends.md | upgrades/side-effects/files-beside-relief-plan-true-notices-round-ends.eli16.md |
| The watchdog says closed only when a session was closed | group-files-beside-relief-plan-true-notices-round-ends.md | upgrades/side-effects/files-beside-relief-plan-true-notices-round-ends.eli16.md |
| One endless answer no longer makes a computer deaf | group-files-beside-relief-plan-true-notices-round-ends.md | upgrades/side-effects/files-beside-relief-plan-true-notices-round-ends.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each makes something that exists do its work: with less waiting, or with words that are true, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the count a revert does. For the plan a revert does. For the notices a revert does. For the round a revert does.

## Side-effects questions

1. **Over-block:** None for the count. Nothing is refused. A short peak still suggests nothing. A limit for sessions must still be set. None for a session that was closed. A session that was kept stays open and gets no notice. A round that would still have ended after two minutes counts as failed and is made again.
2. **Under-block:** A very large or slow folder may still need longer than the limit of 60 seconds; then the server walks through it itself, as before. A computer that refuses work is no goal for a move while it refuses. One that must never receive a conversation needs its own exclusion before moves are switched on. An action at this level that the notice does not know sends nothing; the watchdog still notes it. A computer that hears nobody for another reason stays deaf; after ten minutes the machine list says so.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** For the count no permission changes. For the plan no permission changes; the checks for a real move stay. For the notices no permission changes; neither can end a session. For the round no permission changes; a hold on an identity stays a hold. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The helper returns the files in the same order and the same numbers as before. Only the computer itself suggests relief for itself, and the goal still needs fresh evidence, room and open doors. The watchdog and its notice now share one wording for a closed session. A step of a round that was given up writes nothing late, and its end neither stops nor changes the next round.
6. **External surfaces:** The report about usage keeps its fields; The practice log can show more suggested moves; agents read the new wording in their guidance; One notice of the watchdog is no longer sent when nothing was closed; the list of guards shows one more entry; One sentence more in the details of a computer in the machine list, and one line in the log of the server.
7. **Multi-machine posture:** Each computer looks through its own folders. A computer suggests relief only for itself; the goal must be open and have room. Each computer reads its own settings and notes. Each computer limits its own rounds and shows the others how long it has heard nobody.
8. **Rollback cost:** revert the commit, or one member's files. The next count uses the walk of before; no stored data changes. The planner asks for taken places again; agents that were updated need the former wording back. The notice comes again also for a session that was kept; no stored data changes. A round has no end again; nothing is stored in a new form.

## Framework generality

Only the Codex folders need this walk; records of other engines are read as before. The planner treats sessions of every engine the same. The watchdog treats sessions of every engine the same. The round belongs to the server, whatever engine runs a conversation.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The count: without the repair but with the new test, joined with main, on a Linux machine on 29 December 2026: 21 of 22 cases of the two test files pass and exactly one fails. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 306 cases of the 17 named files pass (230 unit, 68 integration, 8 end to end), none skipped.
- The plan: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 66 of 68 cases of the two test files pass and exactly two fail. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 1267 cases of the 12 named files pass (1245 unit, 9 integration, 13 end to end), none skipped.
- The notices: without the repair but with the new tests, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52583441437) on 29 December 2026: 25 of 28 cases of the two test files pass and exactly three fail. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 3076 cases of the 134 named files pass (2802 unit, 123 integration, 151 end to end), none skipped.
- The round: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 26 of 31 cases of the five test files pass and exactly five fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52591948028) and a Linux machine and the Mac mini on 29 December 2026: all 1406 cases of the 123 named files pass (866 unit, 322 integration, 218 end to end), none skipped.

## 6b. Operator-surface quality

No page changes for the count. No page changes for the plan. No page changes for the notices. One sentence in the details of a computer can be longer.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The count adds no loop or timer. The plan adds no loop or timer. The notices add no loop or timer. The round keeps its 30 seconds and now has an end after 120.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The helper already read these files; now it lists them as well. The planner already noted when a computer closes its doors; now that alone is enough. The watchdog already noted whether it ended a session; now the notice asks for it. One request had a limit before; now the whole round has one.

## Constitution check

Checked for each change by 29 December 2026 (one check for the count; one check for the plan; one check for the notices; one check for the round), every run completed; every point is answered in the member's record: One completed check for the count against 113 standards with one question about the time limits, answered in its record, One completed check for the plan against 113 standards with three points, each answered in its record, One completed check for the notices on 29 December 2026 against 113 standards with two points, each answered in its record, One completed check for the round on 29 December 2026 against 113 standards with five points, each answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Old Codex files are checked beside the server, not in it

- **Harm:** Each scan asked the main server thread to check the date of every Codex file, including old files that were immediately discarded.
- **Smallest change:** Use the existing transcript worker to list each Codex folder and return the files in range with the same coverage counts.
- **Left out on purpose:** The checkpoint filter and the scan of other transcript formats stay as they were. The worker still examines dates on each scan.

### Summary of the change

Use the existing transcript worker to list each Codex folder and return the files in range with the same coverage counts.

### Decision-point inventory

- The worker selects files using the existing age, depth and name rules. It never moves or deletes a record.
- An unreadable subfolder gives partial coverage and an inaccessible root is unavailable. If the worker fails or times out, the existing asynchronous scan may repeat the walk.

### 1. Over-block

An old file that is written to again qualifies on the next scan. The worker keeps no folder or date cache.

### 2. Under-block

An unreadable subfolder gives partial coverage and an inaccessible root is unavailable. If the worker fails or times out, the existing asynchronous scan may repeat the walk.

### 3. Level-of-abstraction fit

Simplest sound route: The existing transcript reader already isolates file parsing and owns worker shutdown.

### Framework generality

Only the Codex folder format needs this walk. The existing worker handles other formats as before.

### 4. Signal and authority

The worker selects files using the existing age, depth and name rules. It never moves or deletes a record. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Each computer scans its own folders. The same coverage fields are available to other computers. No transcript is sent between machines by this change.

### 6. External surfaces

The usage coverage report keeps its existing fields. The change adds no file names or transcript text to logs.

### 7. Multi-machine posture

Each computer scans its own folders. The same coverage fields are available to other computers. No transcript is sent between machines by this change.

### 8. Rollback cost

Revert the scanner and worker together. The next scan uses the previous directory walk. No data migration is needed.

### Conclusion

The checkpoint filter and the scan of other transcript formats stay as they were. The worker still examines dates on each scan. The regression test counts date requests on the main thread for 2,000 expired files and checks the coverage total. The expected count of date requests is zero.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The direct scan and the worker share one listing function. Tests compare ordering, depth, links, unavailable folders and files that become recent again.

### Evidence pointers

tests/integration/usage-ledger-pool-roots.test.ts, tests/unit/UsageLedger.asyncScan.test.ts. The regression test counts date requests on the main thread for 2,000 expired files and checks the coverage total. The expected count of date requests is zero.

### Seen before

Each scan asked the main server thread to check the date of every Codex file, including old files that were immediately discarded.

### Constitution check

On 29 December 2026 at 10:23 Pacific, one completed run checked 113 standards and raised one question about the deadlines. Listing a whole directory tree can take much longer than reading one batch. The separate 60 second limit gives slower disks more time before falling back to another walk. Individual reads keep their existing 15 second limit. A cold or exceptionally large directory may still exceed the listing limit. The follow-up profile checks that risk on the affected computer.

### Second-pass review

**Reviewer:** App Performance

**Verdict:** App Performance approved revision 3 after reviewing the change to the integration test. The production code is identical to revision 2.

The reviewer checked file order, coverage counts, shutdown and the fallback scan. A trial with synthetic files showed less work on the main thread. The reviewer requested a longer deadline for listing on slower machines. Revision 2 gives listing 60 seconds while keeping reads at 15 seconds.

The test now replaces the listed record with a symbolic link just before the worker receives the read request. It checks that the swap occurred, that the root reports partial coverage, that the other session remains visible and that the recovered record is counted once. This case checks existing protection. The separate test with 2,000 expired records demonstrates the change in where the dates are checked.

Tier 1. Runtime file: src/monitoring/UsageLedger.ts, src/monitoring/UsageLedgerTranscript.ts and src/monitoring/UsageLedgerTranscript.worker.ts. Test file: tests/integration/usage-ledger-pool-roots.test.ts, tests/unit/UsageLedger.asyncScan.test.ts.

- **Harm removed.** Each scan asked the main server thread to check the date of every Codex file, including old files that were immediately discarded.
- **Smallest change.** Use the existing transcript worker to list each Codex folder and return the files in range with the same coverage counts.
- **Left out on purpose.** The checkpoint filter and the scan of other transcript formats stay as they were. The worker still examines dates on each scan.
- **Over-block and under-block.** An old file that is written to again qualifies on the next scan. The worker keeps no folder or date cache.
- **Failure.** An unreadable subfolder gives partial coverage and an inaccessible root is unavailable. If the worker fails or times out, the existing asynchronous scan may repeat the walk.
- **Does the server wait?** Each folder listing has a 60 second deadline. Transcript reads retain the 15 second deadline. Requests run in sequence and closing the ledger stops the worker.
- **Layer and authority.** The worker selects files using the existing age, depth and name rules. It never moves or deletes a record. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer scans its own folders. The same coverage fields are available to other computers. No transcript is sent between machines by this change.
- **External surfaces.** The usage coverage report keeps its existing fields. The change adds no file names or transcript text to logs.
- **Rollback.** Revert the scanner and worker together. The next scan uses the previous directory walk. No data migration is needed.
- LIVE: After installation, repeat the 50 second profile on the affected computer and compare main thread activity and coverage counts.

### Seen before

Each scan asked the main server thread to check the date of every Codex file, including old files that were immediately discarded.

### Constitution check

On 29 December 2026 at 10:23 Pacific, one completed run checked 113 standards and raised one question about the deadlines. Listing a whole directory tree can take much longer than reading one batch. The separate 60 second limit gives slower disks more time before falling back to another walk. Individual reads keep their existing 15 second limit. A cold or exceptionally large directory may still exceed the listing limit. The follow-up profile checks that risk on the affected computer.

### Framework generality

Only the Codex folder format needs this walk. The existing worker handles other formats as before.

## Member: A computer that keeps refusing new work can suggest a move

- **Harm:** A busy computer could refuse new work for minutes and still propose no relief because it had unused session slots.
- **Smallest change:** Remove the 85 percent occupancy requirement from the source check. Update the guidance for new and existing agents.
- **Left out on purpose:** The approved text in docs/specs/session-pool-rebalancing-finish.eli16.md at line 19 still requires a shortage of session slots. The implementation now uses sustained refusal of new work even with spare slots. The approved document is unchanged.

### Summary of the change

Remove the 85 percent occupancy requirement from the source check. Update the guidance for new and existing agents.

### Decision-point inventory

- The planner can propose a move after three minutes of closed admission. The current practice setting stays in place. The existing stage and transfer checks still govern actual moves.
- A machine reporting that it refuses work stays out of the destination list. That report can change. Turning off its own planner does not exclude it as a destination.

### 1. Over-block

A brief spike still cannot trigger a proposal. A valid positive session limit is still required.

### 2. Under-block

A machine reporting that it refuses work stays out of the destination list. That report can change. Turning off its own planner does not exclude it as a destination.

### 3. Level-of-abstraction fit

Simplest sound route: The current planner already records when admission closes and checks destination capacity.

### Framework generality

Every session engine uses the same admission and placement checks.

### 4. Signal and authority

The planner can propose a move after three minutes of closed admission. The current practice setting stays in place. The existing stage and transfer checks still govern actual moves. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Only the local computer can propose relief for itself. A destination still needs recent direct evidence, spare capacity and open admission. A computer that must never receive sessions needs an explicit exclusion before activation.

### 6. External surfaces

The practice log can show more proposed moves. The agent guidance describes the new condition. There is no new page or notification.

### 7. Multi-machine posture

Only the local computer can propose relief for itself. A destination still needs recent direct evidence, spare capacity and open admission. A computer that must never receive sessions needs an explicit exclusion before activation.

### 8. Rollback cost

Revert the planner and template changes. Restore the prior guidance for already updated agents. Practice entries remain historical.

### Conclusion

The approved text in docs/specs/session-pool-rebalancing-finish.eli16.md at line 19 still requires a shortage of session slots. The implementation now uses sustained refusal of new work even with spare slots. The approved document is unchanged. The test checks a proposal with two occupied slots out of twenty at three minutes and verifies that practice mode transfers nothing.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Only the source occupancy threshold changes. Cooldowns, target checks and move limits stay in place.

### Evidence pointers

tests/unit/overload-shed.test.ts, tests/unit/PostUpdateMigrator-overloadShedLine.test.ts. The test checks a proposal with two occupied slots out of twenty at three minutes and verifies that practice mode transfers nothing.

### Seen before

A busy computer could refuse new work for minutes and still propose no relief because it had unused session slots.

### Constitution check

On 29 December 2026 at 10:23 Pacific, one completed run checked 113 standards and raised three points. Each is answered here.

The existing three minute wait gives short bursts time to pass. This change leaves that interval configurable and removes only the additional requirement about occupied slots. A week of practice decisions will show how often that difference matters.

The approved document docs/specs/session-pool-rebalancing-finish.eli16.md at line 19 describes the earlier requirement for a shortage of slots. This change explicitly departs from it. The shipped guidance and the update for existing agents both describe the new condition. The approved text remains a record of the earlier decision.

The simplestRobustRoute is to use the existing refusal timer. A computer with a known positive limit qualifies after sustained closure. Reopening ends that condition. The planner retains its quiet conversation check, destination checks, cooldowns and move limits. No second load detector or transfer path is needed.

### Second-pass review

**Reviewer:** Claude Builder Three

**Verdict:** CODE PASS on revision 2.

The reviewer compared the bundles with the reviewed change. The test version changes only the two tests. New installations and upgraded agents get the same guidance. A second update leaves the guidance unchanged.

Tier 1. Runtime file: src/core/OverloadShedPlanner.ts, src/core/PostUpdateMigrator.ts and src/scaffold/templates.ts. Test file: tests/unit/overload-shed.test.ts, tests/unit/PostUpdateMigrator-overloadShedLine.test.ts.

- **Harm removed.** A busy computer could refuse new work for minutes and still propose no relief because it had unused session slots.
- **Smallest change.** Remove the 85 percent occupancy requirement from the source check. Update the guidance for new and existing agents.
- **Left out on purpose.** The approved text in docs/specs/session-pool-rebalancing-finish.eli16.md at line 19 still requires a shortage of session slots. The implementation now uses sustained refusal of new work even with spare slots. The approved document is unchanged.
- **Over-block and under-block.** A brief spike still cannot trigger a proposal. A valid positive session limit is still required.
- **Failure.** A machine reporting that it refuses work stays out of the destination list. That report can change. Turning off its own planner does not exclude it as a destination.
- **Does the server wait?** The planner uses the existing capacity snapshot. It adds no polling or network request.
- **Layer and authority.** The planner can propose a move after three minutes of closed admission. The current practice setting stays in place. The existing stage and transfer checks still govern actual moves. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the local computer can propose relief for itself. A destination still needs recent direct evidence, spare capacity and open admission. A computer that must never receive sessions needs an explicit exclusion before activation.
- **External surfaces.** The practice log can show more proposed moves. The agent guidance describes the new condition. There is no new page or notification.
- **Rollback.** Revert the planner and template changes. Restore the prior guidance for already updated agents. Practice entries remain historical.
- LIVE: Before enabling transfers, review a week of proposals for frequency and likely benefit and verify destination exclusions.

### Seen before

A busy computer could refuse new work for minutes and still propose no relief because it had unused session slots.

### Constitution check

On 29 December 2026 at 10:23 Pacific, one completed run checked 113 standards and raised three points. Each is answered here.

The existing three minute wait gives short bursts time to pass. This change leaves that interval configurable and removes only the additional requirement about occupied slots. A week of practice decisions will show how often that difference matters.

The approved document docs/specs/session-pool-rebalancing-finish.eli16.md at line 19 describes the earlier requirement for a shortage of slots. This change explicitly departs from it. The shipped guidance and the update for existing agents both describe the new condition. The approved text remains a record of the earlier decision.

The simplestRobustRoute is to use the existing refusal timer. A computer with a known positive limit qualifies after sustained closure. Reopening ends that condition. The planner retains its quiet conversation check, destination checks, cooldowns and move limits. No second load detector or transfer path is needed.

### Framework generality

Every session engine uses the same admission and placement checks.

## Member: The watchdog says closed only when a session was closed

- **Harm:** The guard list could omit an active device check. The watchdog could report a session as closed when it was protected or had already ended.
- **Smallest change:** The list reads the same device setting as the server. The watchdog announces closure only after it actually terminates the session.
- **Left out on purpose:** The device limit, the decision to keep a session and the other watchdog messages stay unchanged.

### Summary of the change

The guard list could omit an active device check. The watchdog could report a session as closed when it was protected or had already ended. The list reads the same device setting as the server. The watchdog announces closure only after it actually terminates the session.

### Decision-point inventory

- The list reads the same device setting as the server. The watchdog announces closure only after it actually terminates the session.
- The device limit, the decision to keep a session and the other watchdog messages stay unchanged.

### 1. Over-block

The action text is shared by the watchdog and the notification formatter. A protected session remains open. An already absent session needs no announcement.

### 2. Under-block

An unknown action at this level produces no closure announcement. The watchdog still records its action.

### 3. Level-of-abstraction fit

Simplest sound route: The registry can describe the existing setting without a second device check. Sharing the termination action between producer and formatter avoids interpreting the free text of every reason to keep a session.

### Framework generality

The change affects the guard list and watchdog notices for every framework.

### 4. Signal and authority

The device limit, the decision to keep a session and the other watchdog messages stay unchanged. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An unknown action at this level produces no closure announcement. The watchdog still records its action.

### 6. External surfaces

The change affects the guard list and watchdog notices for every framework.

### 7. Multi-machine posture

Each machine uses its own settings and records. No new transfer between machines is introduced. Team access stays the same. Only existing guard readers and notice recipients see these reports. Neither report grants the ability to end a session, change a device setting or share access.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The device limit, the decision to keep a session and the other watchdog messages stay unchanged. The guard snapshot covers the default on development agents, the default elsewhere and explicit choices. The notification tests distinguish termination, protection and a session that has already ended.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. An unknown action at this level produces no closure announcement. The watchdog still records its action.

### Evidence pointers

tests/unit/monitoring/guard-posture-snapshot.test.ts, tests/unit/watchdog-notifications.test.ts. The guard snapshot covers the default on development agents, the default elsewhere and explicit choices. The notification tests distinguish termination, protection and a session that has already ended.

### Seen before

The guard list could omit an active device check. The watchdog could report a session as closed when it was protected or had already ended.

### Constitution check

On 29 December 2026 at 11:35 Pacific, one completed review checked 113 standards and identified two points, each answered in the record.

The registry supplies the missing description of a check the server already runs. The action already distinguishes a termination from a protected session. The formatter can use that distinction without a new status source.

Team access stays the same. The existing guard readers and recipients see the corrected reports. Reading a report gives no authority to change the setting or end a session.

### Second-pass review

**Reviewer:** Small Failures

**Verdict:** PASS on the code

The reviewer traced all three outcomes to the formatter and checked that the effective setting follows the same override and default as the server.

Tier 1. Runtime file: src/core/devGatedFeatures.ts, src/monitoring/SessionWatchdog.ts, src/monitoring/watchdog-notifications.ts. Test file: tests/unit/monitoring/guard-posture-snapshot.test.ts, tests/unit/watchdog-notifications.test.ts.

- **Harm removed.** The guard list could omit an active device check. The watchdog could report a session as closed when it was protected or had already ended.
- **Smallest change.** The list reads the same device setting as the server. The watchdog announces closure only after it actually terminates the session.
- **Left out on purpose.** The device limit, the decision to keep a session and the other watchdog messages stay unchanged.
- **Over-block and under-block.** The action text is shared by the watchdog and the notification formatter. A protected session remains open. An already absent session needs no announcement.
- **Failure.** An unknown action at this level produces no closure announcement. The watchdog still records its action.
- **Does the server wait?** The server waits for nothing new. Both reports use values already available when the report is prepared.
- **Layer and authority.** The device limit, the decision to keep a session and the other watchdog messages stay unchanged. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine uses its own settings and records. No new transfer between machines is introduced. Team access stays the same. Only existing guard readers and notice recipients see these reports. Neither report grants the ability to end a session, change a device setting or share access.
- **External surfaces.** The change affects the guard list and watchdog notices for every framework.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

The guard list could omit an active device check. The watchdog could report a session as closed when it was protected or had already ended.

### Constitution check

On 29 December 2026 at 11:35 Pacific, one completed review checked 113 standards and identified two points, each answered in the record.

The registry supplies the missing description of a check the server already runs. The action already distinguishes a termination from a protected session. The formatter can use that distinction without a new status source.

Team access stays the same. The existing guard readers and recipients see the corrected reports. Reading a report gives no authority to change the setting or end a session.

### Framework generality

The change affects the guard list and watchdog notices for every framework.

## Member: One endless answer no longer makes a computer deaf

- **Harm:** every 30 seconds a computer asks the others for a sign of life. A new round starts only when the last one has ended, and nothing limited how long a round may take. On 29 December 2026 a round never ended on one computer: it heard nobody for an hour and a half, until its server was restarted. The night before it had heard nobody for nine hours. It knew no computer that could take over a conversation and refused an installation, while the others still showed it as healthy.
- **Smallest change:** one round may take at most 120 seconds. Then it counts as failed, one line in the log names the step and the computers it waited for, and the next round starts. No setting, no route and no notice.
- **Left out on purpose:** the rules that decide whether a changed computer identity may go live, the keys, the trust and the lead are unchanged. A hold stays a hold. The limit of five seconds for one request stays too.

### Summary of the change

src/core/MachineIdentityActivationGate.ts holds the new round with its limit. src/commands/server.ts runs the existing steps in it and asks before each write whether the round is over. src/core/PeerPresencePuller.ts notes what it waits for and drops late answers. src/core/MachinePoolRegistry.ts and src/core/machineLiveness.ts add the sentence to the machine list.

### Decision-point inventory

One is added: whether a round has taken too long. It is a clock and no judgment. The points that decide about a changed computer identity are untouched. The slow steps after the reading also run on timers of their own; those are unchanged and never ask about a round.

### 1. Over-block

An honest round that takes longer than 120 seconds is cut. What it had already recorded stays, and the next round goes on from there. A line about a round that was given up does not prove that a computer hangs.

### 2. Under-block

As long as one computer hangs like this, the healthy ones are heard once in each round, about every two to two and a half minutes instead of every 30 seconds. A computer counts as away only after 15 minutes. A computer that has heard nobody since its own start says nothing in its row.

### 3. Level-of-abstraction fit

Simplest sound route: the round itself, where the endless wait was kept for good. The limit of a single request stays in the client below it.

### Framework generality

The round between computers is the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

Nothing may do more than before. A round that was given up may do less: it reaches no verdict, saves no permission and begins no further step. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A second call during a round waits for that round as before. Its error now goes only to the call that started the round, so one failure gives one line instead of four.

### 6. External surfaces

The machine list has one more optional number for a computer that hears nobody, and its sentence says so. No route, setting or button is new.

### 7. Multi-machine posture

Each computer limits its own rounds. Nothing new is sent between computers: a computer that hears nobody is recognised from the contact list it already sends. An older computer sends that list too, so an updated one can say it about an older one.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

One silent computer no longer keeps another one from hearing the rest, and a computer that hears nobody can be seen. In one log since 28 December 2026 with 1,403 rounds, half of the gaps between two ends were 30 seconds and 99 of 100 were under 76 seconds. Outside restarts two gaps were over 120 seconds, 124 and 135. A gap holds up to 30 seconds of waiting, so an honest round on a very busy computer can come close to the limit. No request is added.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer that repeats. The limit is one clock for each round and is removed when the round ends. No message to a person is added. The existing rounds go on while a computer keeps hanging, and that has a ceiling: a round asks each computer one thing at a time, and rounds follow each other no faster than every 120 seconds then. So at most one request for each hanging computer and round stays open, 30 in an hour at the most, each until its connection closes.

### Evidence pointers

tests/unit/MachineIdentityActivationGate.test.ts, tests/unit/machine-self-assertion-production-wiring.test.ts, tests/unit/peer-presence-wiring.test.ts, tests/integration/machine-liveness-pool.test.ts, tests/e2e/machine-identity-activation-boot-order.test.ts. In one log since 28 December 2026 with 1,403 rounds, half of the gaps between two ends were 30 seconds and 99 of 100 were under 76 seconds. Outside restarts two gaps were over 120 seconds, 124 and 135. A gap holds up to 30 seconds of waiting, so an honest round on a very busy computer can come close to the limit. No request is added.

### Seen before

- **Searched:** the round, the reading of the other computers, the signed client between computers, the steps after the reading, the machine list, and open pull requests.
- **Found:** the last lines of the log place the endless wait inside the reading of the others. The limit of five seconds in the client also covers the body of an answer.
- **Reused:** the round as it stands, the contact list computers already send each other, and the one sentence of the machine list.
- **Not a repeat:** five cases fail without the change.
- **Honest limit:** which request never ended was not found. In small trials with an invented server 80 of 80 endless answers were cut in time, also with memory cleaned and the program frozen, and 1,460 requests with random freezes all ended. The next such line in the log will name the step. So this change removes the consequence, not the cause.

### Constitution check

One completed run on 29 December 2026 at 11:01 Pacific, 113 standards, five possible points, all answered. One of them was right about the record, and the record now says it. None asks for another change of the code.

- **Is a fixed limit of 120 seconds right, and is the number justified (Judgment Within Floors)?** It is a clock, not a judgment, and it stands far above what a round needs. The measured gaps hold the waiting time and the round together, so the rounds themselves are shorter: 99 of 100 gaps were under 76 seconds. The limit can still cut an honest round on a very busy computer. That costs one line and up to 30 seconds, and what was already recorded stays. A limit that follows the progress would not have helped here: a hanging answer makes none, and a slow one is caught by the next round.
- **Can open requests pile up while one computer keeps hanging (Bounded Blast Radius; Capacity Safety)?** The record did not say this, and now does, under the loop closure. A round asks each computer one thing at a time, and a new round starts only when the last one has ended or was given up. So at most one request for each hanging computer and round stays open, 30 in an hour at the most. Before, it was one request and a computer that heard nobody.
- **Is reading the server start as text enough (Verify the State, Not Its Symbol)?** It is the weaker proof, and the record says so. The part that decides, whether a round is over, is run: an old round is held past its time beside a newer one, and only the old one is told that it is over. That each slow step asks this before it writes is read in the text. A run through the real start would need a changed computer identity on a running server.
- **Is the observed fault really repaired (Bug-Fix Evidence Bar)?** The consequence is, the cause is not known, and the record says both. The case builds the consequence: a request without a limit of its own gets the start of an answer and never its end. The round is given up, and the next one hears the healthy computer again. That nothing ended such a round before is read in the code: it had no upper time, and the next round waited for its end. Which request hung on the real computer was not found. The new line names it next time, and the log of that computer is read for a day after the installation.

### Second-pass review

**Reviewer:** Two other sessions, on 29 December 2026: one read all of the code, Identity and Security read the steps for a changed computer identity. Neither wrote any of the change, the cases or this record.

**Verdict:** PASS

1. The security reading found a gap in the first form: a step that ended late could still write over a newer result. Four checks were added, each between the slow part of a step and its first write. The reader confirmed all four.
2. The reader of the code confirmed that the independent timers and the start call these steps as before, and that a round that ended in time never counts as given up.
3. The reader of the code measured the length of real rounds and asked for the honest sentence that a busy computer can now and then lose an honest round.
4. The reader of the code asked for more time in the case with the real local server, so that a busy test computer does not fail it.
5. Both know the limit of the proof: that each step asks before it writes is read in the text of the server start, not run through a real one. The request that never ended was not found.

Tier 1. Runtime file: src/commands/server.ts, src/core/MachineIdentityActivationGate.ts, src/core/PeerPresencePuller.ts, src/core/MachinePoolRegistry.ts, src/core/machineLiveness.ts. Test file: tests/unit/MachineIdentityActivationGate.test.ts, tests/unit/machine-self-assertion-production-wiring.test.ts, tests/unit/peer-presence-wiring.test.ts, tests/integration/machine-liveness-pool.test.ts, tests/e2e/machine-identity-activation-boot-order.test.ts.

- **Harm removed.** Every 30 seconds a computer asks the others for a sign of life. A new round starts only when the last one has ended, and nothing limited how long a round may take. On 29 December 2026 a round never ended on one computer: it heard nobody for an hour and a half, until its server was restarted. The night before it had heard nobody for nine hours. It knew no computer that could take over a conversation and refused an installation, while the others still showed it as healthy.
- **Smallest change.** One round may take at most 120 seconds. Then it counts as failed, one line in the log names the step and the computers it waited for, and the next round starts. No setting, no route and no notice.
- **Left out on purpose.** The rules that decide whether a changed computer identity may go live, the keys, the trust and the lead are unchanged. A hold stays a hold. The limit of five seconds for one request stays too.
- **Over-block and under-block.** Over-block: on a very busy computer an honest round can be given up now and then. It costs one line in the log and up to 30 seconds until the next round. Under-block: a step that has already begun may finish its request after the round was given up, but it begins no new write. A service that is already being set up is completed.
- **Failure.** A round that was given up changes nothing about the permission for a changed identity: held stays held, allowed stays as it was. A late answer is dropped.
- **Does the server wait?** Yes, one: a round now waits at most 120 seconds. The start of the server still waits three seconds, as before.
- **Layer and authority.** Nothing may do more than before. A round that was given up may do less: it reaches no verdict, saves no permission and begins no further step. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer limits its own rounds. Nothing new is sent between computers: a computer that hears nobody is recognised from the contact list it already sends. An older computer sends that list too, so an updated one can say it about an older one.
- **External surfaces.** The machine list has one more optional number for a computer that hears nobody, and its sentence says so. No route, setting or button is new.
- **Rollback.** Revert the commit. Nothing is stored in a new form.
- LIVE: on with the installation.

### Seen before

- **Searched:** the round, the reading of the other computers, the signed client between computers, the steps after the reading, the machine list, and open pull requests.
- **Found:** the last lines of the log place the endless wait inside the reading of the others. The limit of five seconds in the client also covers the body of an answer.
- **Reused:** the round as it stands, the contact list computers already send each other, and the one sentence of the machine list.
- **Not a repeat:** five cases fail without the change.
- **Honest limit:** which request never ended was not found. In small trials with an invented server 80 of 80 endless answers were cut in time, also with memory cleaned and the program frozen, and 1,460 requests with random freezes all ended. The next such line in the log will name the step. So this change removes the consequence, not the cause.

### Constitution check

One completed run on 29 December 2026 at 11:01 Pacific, 113 standards, five possible points, all answered. One of them was right about the record, and the record now says it. None asks for another change of the code.

- **Is a fixed limit of 120 seconds right, and is the number justified (Judgment Within Floors)?** It is a clock, not a judgment, and it stands far above what a round needs. The measured gaps hold the waiting time and the round together, so the rounds themselves are shorter: 99 of 100 gaps were under 76 seconds. The limit can still cut an honest round on a very busy computer. That costs one line and up to 30 seconds, and what was already recorded stays. A limit that follows the progress would not have helped here: a hanging answer makes none, and a slow one is caught by the next round.
- **Can open requests pile up while one computer keeps hanging (Bounded Blast Radius; Capacity Safety)?** The record did not say this, and now does, under the loop closure. A round asks each computer one thing at a time, and a new round starts only when the last one has ended or was given up. So at most one request for each hanging computer and round stays open, 30 in an hour at the most. Before, it was one request and a computer that heard nobody.
- **Is reading the server start as text enough (Verify the State, Not Its Symbol)?** It is the weaker proof, and the record says so. The part that decides, whether a round is over, is run: an old round is held past its time beside a newer one, and only the old one is told that it is over. That each slow step asks this before it writes is read in the text. A run through the real start would need a changed computer identity on a running server.
- **Is the observed fault really repaired (Bug-Fix Evidence Bar)?** The consequence is, the cause is not known, and the record says both. The case builds the consequence: a request without a limit of its own gets the start of an answer and never its end. The round is given up, and the next one hears the healthy computer again. That nothing ended such a round before is read in the code: it had no upper time, and the next round waited for its end. Which request hung on the real computer was not found. The new line names it next time, and the log of that computer is read for a day after the installation.

### Framework generality

The round between computers is the same for claude-code, codex-cli, gemini-cli or another framework.
