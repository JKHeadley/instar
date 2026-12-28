# Side-Effects Review — Group: a slow machine no longer holds up the dashboard, jobs run where you choose, and waits are measured

**Version / slug:** `group-dashboard-jobs-and-measured-waits`

**Change class:** capability — ladder: not applicable: the lists and the controls of a job correct what was there and the new sums are only read, so nothing acts by itself — surface: the dashboard and the lists over all machines, the page Schedule, and the read routes for the measured times

1. **Harm, one per member:** (1) A refresh of the dashboard could wait for a machine that did not answer. A remembered page could bring back an item the owner had just finished. (2) When two computers ran the same job, the schedule showed both copies, but the second one could only be changed on its own dashboard. (3) When somebody says that an app is slow, nobody can say how long it waited for its server. The record of request times holds the last 512 lines, which is a few seconds. (4) The times of the server cannot tell the owner how long it took a saved list to appear or a conversation to open.
2. **Smallest change:** (1) The lists show what is known and name the machines that have not answered yet. Finishing an item removes it from the remembered pages and from updates already on their way. LIVE: on with the installation. (2) Each copy has its own button to run it and its own switch. The question before switching names the computer. LIVE: on with the installation. (3) The server already times every request. The same measurement is now added to a sum for each hour, for the routes the apps use. One read route shows it. LIVE: on with the installation. (4) A paired device can send a signed sum for each hour, and the owner and the agent can read it. LIVE: the server takes reports with the installation; an app must send them first.
3. **Left out:** (1) People, access keys, accounts and sign-in repairs always need a fresh answer. (2) Editing the whole job stays on its own dashboard, and a switch changes only the chosen copy. (3) No content, address, query or id is kept. The time on the network and on the screen is not measured; uploads, downloads and streams are only counted. (4) The server starts no measuring on any device. No message, title, address, conversation or device number is kept.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The dashboard does not wait for a slow machine | group-dashboard-jobs-and-measured-waits.md | upgrades/side-effects/dashboard-jobs-and-measured-waits.eli16.md |
| A scheduled job is run or switched on the computer you choose | group-dashboard-jobs-and-measured-waits.md | upgrades/side-effects/dashboard-jobs-and-measured-waits.eli16.md |
| The server counts how long the apps wait | group-dashboard-jobs-and-measured-waits.md | upgrades/side-effects/dashboard-jobs-and-measured-waits.eli16.md |
| The agent can say how long an action took inside an app | group-dashboard-jobs-and-measured-waits.md | upgrades/side-effects/dashboard-jobs-and-measured-waits.eli16.md |

All four members change src/server/routes.ts: S1871 the lists over all machines, S1882 the new route for a job, S1864 the new route for the waiting times, S1872 the two routes for the times inside an app. S1882, S1864 and S1872 change src/server/CapabilityIndex.ts, each the line of its own route. S1864 and S1872 also share src/server/AgentServer.ts, src/server/mobilePairingRoutes.ts, src/data/state-coherence-registry.json and the guide src/data/awareness/http-stall-diagnostics.md, each with its own record, and the test tests/e2e/mac-qr-pairing-alive.test.ts, each with its own case. S1882 stands on S1871, and S1872 stands on S1864. The joined run tests all four together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one shows the lists of the dashboard without waiting for a silent machine, one lets the owner run or switch a job on the chosen computer, one counts how long the apps wait for the server, and one takes the times that an app measured itself, and one test run serves them. S1872 can be undone alone, S1864 only together with S1872; S1882 can be undone alone, S1871 only together with S1882.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** S1882 stands on S1871, and S1872 stands on S1864. No member reads what another one writes.
- **Which setting removes it?** For the lists of the dashboard a revert does. For the controls of a job a revert does. The waiting times follow the setting that already switches the request record. The reports of the apps come only from an app that sends them.

## Side-effects questions

1. **Over-block:** While a tap waits to arrive, the item stays hidden, also when the tap was meant to open it again. Only the owner can use the controls for another computer; a team member cannot yet. A refused request is counted as well, because its sender waited too. A device with a badly set clock cannot report; the use of the app is not touched.
2. **Under-block:** Some lists can show an earlier page while the new answer is on its way. A slow start can succeed although the page could not confirm it, so the page asks to look at the job before trying again. A server that is killed loses the sum of the hour that was running. A paired device could send wrong numbers; they decide nothing.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The lists keep their checks of who may see what; a refusal throws the remembered page away. The new route for a job accepts only the owner, and the chosen machine checks again whether the job may run. The waiting times decide nothing, and only the key of the agent can read them. A report needs a paired device, and only the owner or the key of the agent can read it. See docs/signal-vs-authority.md.
5. **Interactions:** All four members change src/server/routes.ts: S1871 the lists over all machines, S1882 the new route for a job, S1864 the new route for the waiting times, S1872 the two routes for the times inside an app. S1882, S1864 and S1872 change src/server/CapabilityIndex.ts, each the line of its own route. S1864 and S1872 also share src/server/AgentServer.ts, src/server/mobilePairingRoutes.ts, src/data/state-coherence-registry.json and the guide src/data/awareness/http-stall-diagnostics.md, each with its own record, and the test tests/e2e/mac-qr-pairing-alive.test.ts, each with its own case. The machine and the item together name a waiting tap, so an item with the same number on another machine stays visible. A tap is sent once. After it both remembered job lists are thrown away, also a read that is already on its way. The sum adds one count in memory for a request; an hour is written in the background and never holds a request up. The times inside an app stand beside the waiting times of the server, with their own limits and their own files.
6. **External surfaces:** The home page says that some machines have not answered yet, instead of saying that nothing needs the owner; One new route, POST /jobs/:slug/remote-action, for the owner; the page Schedule shows the controls for each computer; One new route to read, GET /monitoring/app-waits, for the agent alone; Two new routes, POST /mobile/performance for a paired device and GET /mobile/performance for the owner and the agent.
7. **Multi-machine posture:** Each machine owns its items; the asking machine only remembers the last pages of the others. Each machine runs its own schedule; the tap goes to the one machine that is named. Each machine measures its own server and says so. Each machine shows only the reports that were sent to it and says so.
8. **Rollback cost:** revert the commit, or one member's files. A refresh waits for a silent machine again. The second copy of a job can only be changed on its own dashboard again. A folder with small files stays that nothing reads. The folder with the reports of the apps stays until it is removed.

## Framework generality

The lists of the dashboard are the same for every engine. The controls of a job are the same for every engine. The waiting times are measured by the server, so they are the same for every engine. The times inside an app are the same for every engine.

## Self-action

unbounded-self-action: no job is added; the one new timer removes reports of the apps that are older than thirty days, once an hour.

## Tests

- The lists of the dashboard, joined with main, on 27 December 2026: without the repair but with the new tests 65 of 74 cases of the six test files pass and exactly nine fail. With it all 24340 cases of the 503 named files pass; three more are switched off in main itself. One case was added after that: the first page waits for the time it was given, a remembered page only half a second; it passes in a run of its own, also joined with main.
- The controls of a job, joined with main, on 27 December 2026: without the change but with the new tests 94 of 102 cases of the four test files pass and exactly eight fail. With it all 23741 cases of the 489 named files pass over four runs; five more are switched off in main itself. Two cases failed in the first of these runs; the tests were corrected, the program was not.
- The sums of the waiting times, joined with main, on 27 December 2026: without the change but with the new tests 3 of 5 cases pass, exactly two fail, and the new test file cannot load. With it all 3755 cases of the 239 named files pass, none skipped.
- The times inside an app, joined with main, on 27 December 2026: without the change but with the new tests 82 of 85 cases of the five test files pass, exactly three fail, and two of these files cannot load. With it all 4500 cases of the 288 named files pass over five runs, none skipped. One case failed in the first of these runs; its list of routes was corrected, the program was not.

## 6b. Operator-surface quality

One sentence on the home page is new. The second copy of a job gets the button and the switch that the first one has. No page shows the waiting times. No page shows the times inside an app.

## 6c. Delight the user

Your dashboard opens even when one of your computers is slow, and a slow app can be explained with measured times.

The pictures come from a real browser with invented content.

The home page while a machine is silent. Phone:

Before: upgrades/side-effects/shots/attention-pool-reads/before-390.png
After: upgrades/side-effects/shots/attention-pool-reads/after-390.png

The home page while a machine is silent. Computer:

Before: upgrades/side-effects/shots/attention-pool-reads/before-1280.png
After: upgrades/side-effects/shots/attention-pool-reads/after-1280.png

A job that runs on two computers. Phone:

Before: upgrades/side-effects/shots/jobs-remote/before-390.png
After: upgrades/side-effects/shots/jobs-remote/after-390.png

A job that runs on two computers. Computer:

Before: upgrades/side-effects/shots/jobs-remote/before-1280.png
After: upgrades/side-effects/shots/jobs-remote/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One new timer: once an hour the server removes reports of the apps that are older than thirty days. The lists get no new loop or timer. The controls of a job send one request for one tap and never repeat it. The waiting times need no new timer. The reports of the apps are cleaned at the start and once an hour, and a failed clean-up is tried again an hour later.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The conversations already had a reader that does not wait; the other lists now use it too. The schedule could already show both copies; only the way to the other machine was missing. The two records that count requests name no caller or hold only a few seconds. The server times its own answers; only the app knows when something stood on the screen.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the lists of the dashboard; one run for the controls of a job; one run for the waiting times; one run for the times inside an app), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, two concerns, both answered in the record of the change, One completed run on 27 December 2026, four concerns, all answered in the record of the change, One completed run on 27 December 2026, five points, all answered in the record of the change, One completed run on 27 December 2026, four points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/attention-pool-reads/before-390.png, upgrades/side-effects/shots/attention-pool-reads/after-390.png, upgrades/side-effects/shots/attention-pool-reads/before-1280.png, upgrades/side-effects/shots/attention-pool-reads/after-1280.png, upgrades/side-effects/shots/jobs-remote/before-390.png, upgrades/side-effects/shots/jobs-remote/after-390.png, upgrades/side-effects/shots/jobs-remote/before-1280.png, upgrades/side-effects/shots/jobs-remote/after-1280.png. Home page before: "Nothing needs you that I can see." although a part could not be checked. After: "Some machines haven’t answered yet."; the rest of the page is the same at both widths. Sheet of a job before: the second computer has only a note that sends the owner to its own console. After: it has the same button and switch as the first one; nothing is cut off or overlaps at either width.

## Member: A slow machine no longer holds up the whole dashboard

- **Harm:** A dashboard refresh could wait for an unavailable machine, and a remembered page could bring back an item the owner had just finished.
- **Smallest change:** The list names machines that have yet to answer. Finishing an item clears its machine’s saved attention pages and removes that item from updates already in progress.
- **Left out on purpose:** People, access keys, accounts and sign-in repairs always require fresh answers.

### Summary of the change

The list names machines that have yet to answer. Finishing an item clears its machine’s saved attention pages and removes that item from updates already in progress. An incomplete check cannot announce that everything is clear. A refusal discards the earlier page. While a tap is queued the item stays hidden, including a request to reopen it.

### Decision-point inventory

- The list names machines that have yet to answer. Finishing an item clears its machine’s saved attention pages and removes that item from updates already in progress.
- An incomplete check cannot announce that everything is clear. A refusal discards the earlier page. While a tap is queued the item stays hidden, including a request to reopen it.

### 1. Over-block

An incomplete check cannot announce that everything is clear. A refusal discards the earlier page. While a tap is queued the item stays hidden, including a request to reopen it.

### 2. Under-block

The cases cover delivery, queued taps, the return of a machine with an older answer, denied reads and the message shown when a machine cannot be reached.

### 3. Level-of-abstraction fit

Simplest sound route: The list names machines that have yet to answer. Finishing an item clears its machine’s saved attention pages and removes that item from updates already in progress.

### Framework generality

Each computer owns its actions. Some lists can show an earlier page while the new answer arrives. The originating machine and item together identify a pending action. The behavior follows the data available to each installation.

### 4. Signal and authority

The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No decision is delegated to a model.

### 5. Interactions

The dashboard, phone controls and pooled lists distinguish unavailable data from an empty list. People, access keys, accounts and sign-in repairs always require fresh answers.

### 6. External surfaces

The dashboard, phone controls and pooled lists distinguish unavailable data from an empty list.

### 6b. Operator-surface quality

The existing list keeps its layout. The coverage message replaces an unwarranted all-clear.

### 6c. Delight the user

You finish a task and refresh the list while its computer is asleep. The task stays off the list while your tap waits to arrive. A task with the same number on another computer stays visible.

At 390 pixels wide

- Before: upgrades/side-effects/shots/attention-pool-reads/before-390.png

![Before at 390 pixels](upgrades/side-effects/shots/attention-pool-reads/before-390.png)

- After: upgrades/side-effects/shots/attention-pool-reads/after-390.png

![After at 390 pixels](upgrades/side-effects/shots/attention-pool-reads/after-390.png)

At 1280 pixels wide

- Before: upgrades/side-effects/shots/attention-pool-reads/before-1280.png

![Before at 1280 pixels](upgrades/side-effects/shots/attention-pool-reads/before-1280.png)

- After: upgrades/side-effects/shots/attention-pool-reads/after-1280.png

![After at 1280 pixels](upgrades/side-effects/shots/attention-pool-reads/after-1280.png)

### 7. Multi-machine posture

Each computer owns its actions. Some lists can show an earlier page while the new answer arrives. The originating machine and item together identify a pending action.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A slow machine no longer holds up the whole dashboard. Nine cases check how a missing or slow computer affects the list, including what happens after someone finishes an item.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing permissions and ownership checks still apply.

### Evidence pointers

tests/e2e/mobile-session-controls-alive.test.ts, tests/integration/attention-pool-scope.test.ts, tests/integration/owned-repo-routes.test.ts, tests/integration/subscription-relogin-routes.test.ts, tests/integration/team-people-routes.test.ts, tests/unit/console-home-one-answer.test.ts. Nine cases check how a missing or slow computer affects the list, including what happens after someone finishes an item.

### Seen before

The earlier behavior at fc517306d251 was checked against the callers in the change record. A dashboard refresh could wait for an unavailable machine, and a remembered page could bring back an item the owner had just finished.

### Constitution check

One run on 27 December at 19:17 Pacific checked 113 standards and all 6,019 characters. It raised two concerns. The pool shares machine and item state. A retained page is keyed by peer and query, and the route filters the merged items for the requesting phone before it returns them. A refusal discards the retained data. An unreachable peer cannot report a change to its permissions until it responds. The response identifies that peer as missing.

A pending remote acknowledgement suppresses an item even if the requested action was to reopen it. A queued reopen can therefore delay its return to the list until the intent clears. Operations reviewed that limitation and accepted this version. A pending intent does not prove delivery.

### Second-pass review

**Reviewer:** Operations, independent of the author, reviewed the code and tests.

**Verdict:** PASS

A completion discards retained pages and prevents an older in-flight response from restoring them. A queued completion hides the item on the next read. The refusal test now waits for the response itself.

The pictures were opened by the reviewer from Operations, who accepted before-390.png, after-390.png, before-1280.png and after-1280.png using invented data. The partial answer fits on two lines on the phone.

Tier 1. Runtime file: dashboard/console/home-model.js, src/server/mobileSessionControlsRoutes.ts, src/server/notificationPoolRead.ts, src/server/notificationRoutes.ts, src/server/ownedRepoRoutes.ts, src/server/poolFanOut.ts, src/server/poolListRead.ts, src/server/queuePaceRoutes.ts, src/server/routes.ts, src/server/teamPeople.ts. Test file: tests/e2e/mobile-session-controls-alive.test.ts, tests/integration/attention-pool-scope.test.ts, tests/integration/owned-repo-routes.test.ts, tests/integration/subscription-relogin-routes.test.ts, tests/integration/team-people-routes.test.ts, tests/unit/console-home-one-answer.test.ts.

- **Harm removed.** A dashboard refresh could wait for an unavailable machine, and a remembered page could bring back an item the owner had just finished.
- **Smallest change.** The list names machines that have yet to answer. Finishing an item clears its machine’s saved attention pages and removes that item from updates already in progress.
- **Left out on purpose.** People, access keys, accounts and sign-in repairs always require fresh answers.
- **Over-block and under-block.** An incomplete check cannot announce that everything is clear. A refusal discards the earlier page. While a tap is queued the item stays hidden, including a request to reopen it.
- **Failure.** An incomplete check cannot announce that everything is clear. A refusal discards the earlier page. While a tap is queued the item stays hidden, including a request to reopen it.
- **Does the server wait?** On two runs on the Mac the earlier test checked the list while the refusal was still in flight. After a server failure the next read returns the saved page immediately. The test now waits up to ten seconds for the refusal itself and checks that the retained item has gone.
- **Layer and authority.** The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer owns its actions. Some lists can show an earlier page while the new answer arrives. The originating machine and item together identify a pending action.
- **External surfaces.** The dashboard, phone controls and pooled lists distinguish unavailable data from an empty list.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

The earlier behavior at fc517306d251 was checked against the callers in the change record. A dashboard refresh could wait for an unavailable machine, and a remembered page could bring back an item the owner had just finished.

### Constitution check

One run on 27 December at 19:17 Pacific checked 113 standards and all 6,019 characters. It raised two concerns. The pool shares machine and item state. A retained page is keyed by peer and query, and the route filters the merged items for the requesting phone before it returns them. A refusal discards the retained data. An unreachable peer cannot report a change to its permissions until it responds. The response identifies that peer as missing.

A pending remote acknowledgement suppresses an item even if the requested action was to reopen it. A queued reopen can therefore delay its return to the list until the intent clears. Operations reviewed that limitation and accepted this version. A pending intent does not prove delivery.

### Framework generality

Each computer owns its actions. Some lists can show an earlier page while the new answer arrives. The originating machine and item together identify a pending action. The behavior follows the data available to each installation.

## Member: A scheduled job can be run or switched on the computer you choose

- **Harm:** When two computers ran the same job, the schedule showed both copies but required opening another dashboard to change the second one.
- **Smallest change:** Each copy has its own Run now button and switch. The confirmation question names the computer. A refused run explains the reason when available.
- **Left out on purpose:** Editing the full job still requires its own console. A switch affects only the chosen copy.

### Summary of the change

Each copy has its own Run now button and switch. The confirmation question names the computer. A refused run explains the reason when available. If the answer is lost, check the job before trying again. A slow start can succeed even when the page cannot confirm it.

### Decision-point inventory

- Each copy has its own Run now button and switch. The confirmation question names the computer. A refused run explains the reason when available.
- If the answer is lost, check the job before trying again. A slow start can succeed even when the page cannot confirm it.

### 1. Over-block

If the answer is lost, check the job before trying again. A slow start can succeed even when the page cannot confirm it.

### 2. Under-block

The cases cover rejected and delayed runs, confirmed changes, access checks and the reads that overlap a change. After installation, verify a harmless job by turning it off and back on.

### 3. Level-of-abstraction fit

Simplest sound route: Each copy has its own Run now button and switch. The confirmation question names the computer. A refused run explains the reason when available.

### Framework generality

The server sends one request to a listed computer. After a confirmed or uncertain tap it drops both saved job lists and prevents an older read from restoring them. The behavior follows the data available to each installation.

### 4. Signal and authority

Only the owner can request this action. Each machine controls its own schedule regardless of which machine leads the group. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No decision is delegated to a model.

### 5. Interactions

The schedule groups copies by job and labels each computer. Editing the full job still requires its own console. A switch affects only the chosen copy.

### 6. External surfaces

The schedule groups copies by job and labels each computer.

### 6b. Operator-surface quality

Both computers have controls in the same position at phone and desktop widths. Operations checked all four pictures with sample data.

### 6c. Delight the user

Imagine a calendar review runs on two computers. You can turn it off on the second computer and leave the first one alone.

At 390 pixels wide

- Before: upgrades/side-effects/shots/jobs-remote/before-390.png

![Before at 390 pixels](upgrades/side-effects/shots/jobs-remote/before-390.png)

- After: upgrades/side-effects/shots/jobs-remote/after-390.png

![After at 390 pixels](upgrades/side-effects/shots/jobs-remote/after-390.png)

At 1280 pixels wide

- Before: upgrades/side-effects/shots/jobs-remote/before-1280.png

![Before at 1280 pixels](upgrades/side-effects/shots/jobs-remote/before-1280.png)

- After: upgrades/side-effects/shots/jobs-remote/after-1280.png

![After at 1280 pixels](upgrades/side-effects/shots/jobs-remote/after-1280.png)

### 7. Multi-machine posture

The server sends one request to a listed computer. After a confirmed or uncertain tap it drops both saved job lists and prevents an older read from restoring them.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A scheduled job can be run or switched on the computer you choose. Eight cases cover remote job actions, refusal messages and the way the list refreshes after a change.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Only the owner can request this action. Each machine controls its own schedule regardless of which machine leads the group.

### Evidence pointers

tests/e2e/remote-session-close-lifecycle.test.ts, tests/integration/jobs-pool-scope.test.ts, tests/unit/console-schedule.test.ts, tests/unit/pool-poll-cache.test.ts. Eight cases cover remote job actions, refusal messages and the way the list refreshes after a change.

### Seen before

The earlier behavior at 70405860f37f was checked against the callers in the change record. When two computers ran the same job, the schedule showed both copies but required opening another dashboard to change the second one.

### Constitution check

One run on 27 December at 19:19 Pacific checked 113 standards and all 5,669 characters. It raised four concerns.

The existing local scheduler already checks whether a job can run. The remote route uses that authority on one registered machine. It sends once with a five-second deadline. A second submission after a lost reply could repeat work. A delivered or uncertain action invalidates both the dashboard list and the pooled page, including reads in flight. Clearing only one leaves the other able to serve the old setting. Refreshing can show the current state but cannot prove that a particular attempt started. Automatic reconciliation of a specific attempt remains unavailable.

The remote action requires the owner. The forwarding path does not carry a delegated member grant to the other machine. This limits team access. A local grant alone cannot establish that the target machine permits the action.

The independent review and invented screenshots establish code and layout only. Live verification remains open until installation. Switch a harmless test job off and back on from another machine and verify both changes on its own dashboard.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the author, reviewed the code and tests.

**Verdict:** PASS

The route accepts one known machine and one action from the owner. The control names the computer. An uncertain response clears both caches and cannot trigger a second attempt. Operations also checked the route and the existing local actions.

The pictures were opened by the reviewer from Operations, who accepted before-390.png, after-390.png, before-1280.png and after-1280.png using invented data. Both computers have the same controls with no clipping at phone width.

Tier 1. Runtime file: dashboard/console/schedule-model.js, dashboard/console/schedule.js, src/core/WriteDomainRegistry.ts, src/server/CapabilityIndex.ts, src/server/PoolPollCache.ts, src/server/routes.ts. Test file: tests/e2e/remote-session-close-lifecycle.test.ts, tests/integration/jobs-pool-scope.test.ts, tests/unit/console-schedule.test.ts, tests/unit/pool-poll-cache.test.ts.

- **Harm removed.** When two computers ran the same job, the schedule showed both copies but required opening another dashboard to change the second one.
- **Smallest change.** Each copy has its own Run now button and switch. The confirmation question names the computer. A refused run explains the reason when available.
- **Left out on purpose.** Editing the full job still requires its own console. A switch affects only the chosen copy.
- **Over-block and under-block.** If the answer is lost, check the job before trying again. A slow start can succeed even when the page cannot confirm it.
- **Failure.** If the answer is lost, check the job before trying again. A slow start can succeed even when the page cannot confirm it.
- **Does the server wait?** The server sends one request to a listed computer. After a confirmed or uncertain tap it drops both saved job lists and prevents an older read from restoring them.
- **Layer and authority.** Only the owner can request this action. Each machine controls its own schedule regardless of which machine leads the group. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The server sends one request to a listed computer. After a confirmed or uncertain tap it drops both saved job lists and prevents an older read from restoring them.
- **External surfaces.** The schedule groups copies by job and labels each computer.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

The earlier behavior at 70405860f37f was checked against the callers in the change record. When two computers ran the same job, the schedule showed both copies but required opening another dashboard to change the second one.

### Constitution check

One run on 27 December at 19:19 Pacific checked 113 standards and all 5,669 characters. It raised four concerns.

The existing local scheduler already checks whether a job can run. The remote route uses that authority on one registered machine. It sends once with a five-second deadline. A second submission after a lost reply could repeat work. A delivered or uncertain action invalidates both the dashboard list and the pooled page, including reads in flight. Clearing only one leaves the other able to serve the old setting. Refreshing can show the current state but cannot prove that a particular attempt started. Automatic reconciliation of a specific attempt remains unavailable.

The remote action requires the owner. The forwarding path does not carry a delegated member grant to the other machine. This limits team access. A local grant alone cannot establish that the target machine permits the action.

The independent review and invented screenshots establish code and layout only. Live verification remains open until installation. Switch a harmless test job off and back on from another machine and verify both changes on its own dashboard.

### Framework generality

The server sends one request to a listed computer. After a confirmed or uncertain tap it drops both saved job lists and prevents an older read from restoring them. The behavior follows the data available to each installation.

## Member: The server counts how long the apps wait for it

- **Harm:** When somebody says an app is slow, nobody can say how long that app waited for its server. The record of request times that exists holds the last 512 lines, which is a few seconds of a busy server. Every work on speed so far rested on single measurements.
- **Smallest change:** The server already times every request. The same measurement is now also added to an hourly sum for the routes that the apps use. One read route shows it. There is no second timer, no switch and no page.
- **Left out on purpose:** No content, no address, no id of a conversation or a device and no query is kept. The time on the network and the drawing on the screen are not measured. Uploads, downloads and streams are only counted. A page that was opened with the agent key counts as the agent, because the server cannot tell the two apart. A paired app counts as the Mac app when its pairing says it is a computer, otherwise as the phone.

### Summary of the change

The times of the requests of the apps are summed by the hour, per route and kind of caller, and can be read for 60 days.

### Decision-point inventory

Who called? Only what the check of the request found out counts: a paired device, a dashboard session, the agent key or a session of the agent. Everything else is unknown.

### 1. Over-block

Nothing is blocked. The new route answers only to the agent key itself; a dashboard session gets a refusal.

### 2. Under-block

A web page that was opened with the agent key is counted as the agent.

### 3. Level-of-abstraction fit

Simplest sound route: The sum stands where the time is already taken, in the server's first layer, so a refused and a broken-off request are seen too.

### Framework generality

The same for every framework: the server measures, no session is involved.

### 4. Signal and authority

No authority changes. The sum decides nothing and is read by nobody on its own. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The record of the last requests stays as it is and is switched off together with the sum by the same setting. When only that record stops after a failed write, the sum goes on.

### 6. External surfaces

No page is changed. The numbers are read by the agent.

### 7. Multi-machine posture

Each machine measures its own server and says so in the answer. Nothing is copied to another machine. For the wait at another machine the route is read there.

### 8. Rollback cost

Reverting leaves a folder with small files that nothing reads. Nothing else changes.

### Conclusion

A complaint about a slow app can be answered with measured waits. To be looked at after the installation: a day later the route is read once, for the last 24 hours and for the caller phone, and the slowest and the most used routes go together to the work on the speed of the apps. Also looked at: how large the file of one day is.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One file a day, one line an hour. Files older than 60 days are removed when an hour is written. The number of rows is bounded by the server's own table of routes and five kinds of caller.

### Evidence pointers

tests/unit/app-wait-record.test.ts, tests/e2e/route-start-record-alive.test.ts, tests/e2e/mac-qr-pairing-alive.test.ts. To be looked at after the installation: a day later the route is read once, for the last 24 hours and for the caller phone, and the slowest and the most used routes go together to the work on the speed of the apps. Also looked at: how large the file of one day is.

### Seen before

- **Searched:** every place that times a request, the two records that already count requests, and what the check of a request leaves behind about its caller.
- **Who calls it:** the one middleware that already times each request; nothing else writes into the sum.
- **Reused:** that measurement, the server's own table of routes, and the verified mark of a paired device.
- **Not used:** the record of the last 512 requests, because it names no caller and is a few seconds long; and a header that names a client, because anybody can send one.
- **Long connections:** event streams, uploads and downloads last as long as they are meant to, so they are counted apart.

### Constitution check

One completed run on 27 December 2026 checked 113 standards and raised five points.

- **Maturation path.** Kept. The ladder leads a behaviour from watching to acting. This change only watches: it decides nothing, sends nothing and starts nothing, so there is no later step to grow into. It is on with the installation, under the setting that already switches the request record.
- **Judgment within floors (60 days).** Kept. The numbers answer how slow an app is now and was in the last weeks. The files hold one line an hour, and a limit by age keeps them small without anybody looking after them. A longer comparison is made from a reading that was written down, not from a growing folder.
- **Judgment within floors (the slowest routes).** Right, and changed above: the slowest and the most used routes are handed on together, with no fixed number.
- **No deferrals.** The reading needs a day of real requests on the installed server and cannot be made earlier. It is recorded as a task with a date and an owner outside this change. The tests already show the whole way with the real server.
- **Verify the state, not its symbol (phone).** Right as a limit, and now written above: a paired app counts as the Mac app when its pairing says it is a computer, otherwise as the phone.

### Second-pass review

**Reviewer:** No Security Stalls, independently of Claude Builder Three. Codex Builder Two recorded the handoff.
**Verdict:** PASS on the code. The reviewer confirmed on 27 December that the earlier reading still holds for 7bba452f. Only the phrasing of two assertions changed.

The reviewer noted that shutdown can wait for a write, and the longest reading can add files one at a time. A request ending after the final write can be lost. These are diagnostic summaries and do not establish that any particular request finished.

No Security Stalls confirmed the code review on daed223f on 27 December (92260b2c). Each day has a distinct file suffix. The reader merges each line as it arrives and counts damaged lines.

Tier 1. Runtime file: src/monitoring/AppWaitRecord.ts, src/server/AgentServer.ts, src/server/routes.ts, src/server/mobilePairingRoutes.ts, src/server/CapabilityIndex.ts, src/data/state-coherence-registry.json, src/data/awareness/http-stall-diagnostics.md. Test file: tests/unit/app-wait-record.test.ts, tests/e2e/route-start-record-alive.test.ts, tests/e2e/mac-qr-pairing-alive.test.ts.

- **Harm removed.** When somebody says an app is slow, nobody can say how long that app waited for its server. The record of request times that exists holds the last 512 lines, which is a few seconds of a busy server. Every work on speed so far rested on single measurements.
- **Smallest change.** The server already times every request. The same measurement is now also added to an hourly sum for the routes that the apps use. One read route shows it. There is no second timer, no switch and no page.
- **Left out on purpose.** No content, no address, no id of a conversation or a device and no query is kept. The time on the network and the drawing on the screen are not measured. Uploads, downloads and streams are only counted. A page that was opened with the agent key counts as the agent, because the server cannot tell the two apart. A paired app counts as the Mac app when its pairing says it is a computer, otherwise as the phone.
- **Over-block and under-block.** The sum is only counted for three groups of routes. A request that the server refuses is counted as well, because its sender waited too.
- **Failure.** If an hour cannot be written, that hour is lost and the answer says how many were lost. A server that is killed loses the hour that was running. A request is never held up or refused by it.
- **Does the server wait?** No. A request adds one count in memory. The first request of a new hour hands the old hour to a write in the background.
- **Layer and authority.** No authority changes. The sum decides nothing and is read by nobody on its own. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine measures its own server and says so in the answer. Nothing is copied to another machine. For the wait at another machine the route is read there.
- **External surfaces.** No page is changed. The numbers are read by the agent.
- **Rollback.** Reverting leaves a folder with small files that nothing reads. Nothing else changes.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that times a request, the two records that already count requests, and what the check of a request leaves behind about its caller.
- **Who calls it:** the one middleware that already times each request; nothing else writes into the sum.
- **Reused:** that measurement, the server's own table of routes, and the verified mark of a paired device.
- **Not used:** the record of the last 512 requests, because it names no caller and is a few seconds long; and a header that names a client, because anybody can send one.
- **Long connections:** event streams, uploads and downloads last as long as they are meant to, so they are counted apart.

### Constitution check

One completed run on 27 December 2026 checked 113 standards and raised five points.

- **Maturation path.** Kept. The ladder leads a behaviour from watching to acting. This change only watches: it decides nothing, sends nothing and starts nothing, so there is no later step to grow into. It is on with the installation, under the setting that already switches the request record.
- **Judgment within floors (60 days).** Kept. The numbers answer how slow an app is now and was in the last weeks. The files hold one line an hour, and a limit by age keeps them small without anybody looking after them. A longer comparison is made from a reading that was written down, not from a growing folder.
- **Judgment within floors (the slowest routes).** Right, and changed above: the slowest and the most used routes are handed on together, with no fixed number.
- **No deferrals.** The reading needs a day of real requests on the installed server and cannot be made earlier. It is recorded as a task with a date and an owner outside this change. The tests already show the whole way with the real server.
- **Verify the state, not its symbol (phone).** Right as a limit, and now written above: a paired app counts as the Mac app when its pairing says it is a computer, otherwise as the phone.

### Framework generality

The same for every framework: the server measures, no session is involved.

## Member: How long actions take inside an app

- **Harm:** Server timings cannot tell the owner how long it took a saved list to appear or a conversation to open.
- **Smallest change:** Accept hourly summaries signed by existing paired devices. Let the owner and the agent compare the same action across releases.
- **Left out on purpose:** The server does not start collection on any device. No message, title, address, conversation ID or device ID is kept. A hash of the full row key permits replacement within one hour. With one device on a platform its values are the values the owner sees.

### Summary of the change

Each device can replace its own hourly measurements. The stored key changes with the hour, action and release.

### Decision-point inventory

The pairing layer authenticates the exact body. The write requires a device. Reading requires the owner role or full agent key. Unknown actions are ignored and invalid known measurements reject the batch.

### 1. Over-block

An unsupported release label or badly set clock may prevent a report. Neither affects the use of the app.

### 2. Under-block

An active device could submit inaccurate figures. Reports are diagnostic only and give no authority.

### 3. Level-of-abstraction fit

Simplest sound route: Use the existing device rules and one local file per hour. Updates are serialized and a complete file replaces the previous one.

### Framework generality

The server accepts the same reports regardless of which assistant is running.

### 4. Signal and authority

The existing device and owner checks remain authoritative. The measurements never start, block or approve any action. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

This complements the server request measurements. It uses separate request limits and separate storage.

### 6. External surfaces

The owner and agent can read summaries. The app receives the number of measurements kept. No page or notification is added.

### 7. Multi-machine posture

Each machine reads only what was sent to it. The response states that scope. No replication runs.

### 8. Rollback cost

Revert the change to stop both routes and cleanup. Remove the local timing folder separately if the reports are no longer needed.

### Conclusion

The owner can see missing hours and compare releases without receiving individual device keys. To be looked at after the installation: compare a repeated invented report with the owner reading and check its count stays the same.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A report holds up to 64 inputs. Files hold at most 4096 rows. On startup, hourly and on reads, the server removes expired hours.

### Evidence pointers

tests/unit/mobile-performance.test.ts, tests/unit/mobile-session-terminal.test.ts, tests/unit/mobile-app-people-roles.test.ts, tests/integration/mobile-performance.test.ts, tests/e2e/mac-qr-pairing-alive.test.ts. To be looked at after the installation: compare a repeated invented report with the owner reading and check its count stays the same.

### Seen before

- **Searched:** the device route list, owner reads, signed body check and existing server timing record.
- **Who calls it:** paired applications that adopt the timing form. The agent and owner can read reports.
- **Reused:** device authentication, role checks, request limits and the server lifetime.
- **Not used:** server response times cannot measure a screen update.

### Constitution check

One completed run on 27 December 2026 checked 113 standards and raised four points.

- **Capacity.** The form has six named actions per device and release each hour. A batch of 64 allows repeats and unknown actions. Even if every device reports every action, the file can hold 682 device and release combinations in one hour. These are engineering limits on the cost of rewriting a single file, not measured fleet sizes. A larger batch receives 400. A full file refuses new rows with 503 and still accepts replacements.
- **Maturation.** The server accepts observations from apps that opt in by sending a signed report. This is the observation stage. No action, threshold alert or automatic change of behavior follows. A change that acts on these observations needs its own decision.
- **Several machines.** Each machine reports only what reached it. A machine can compare those reports with its own request times. Combining replicas would double count retried reports and could attribute a slow call to the wrong server. No claim is made about the entire pool.
- **Proof in use.** The server tests cover invented reports. Only a reporting app can establish the rest. After an app with reporting is installed, open a conversation on that device. After the reporting hour closes, read that release and action through the owner route on the receiving machine. Check the hour is present, the count increased and no hour is listed as unreadable. The server change alone does not prove that a phone sends measurements.

### Second-pass review

**Reviewer:** No Security Stalls, independent of Codex Builder Two.
**Verdict:** PASS on the code. The reviewer read the initial change against the timing form (8e953d3f-f53b-4e3e-9d99-8fa1ccb77339) and the handling of damaged hours on c7719e7c (f31ab816-10b2-44c3-838e-be30a7d0bb0c).

The signature covers the report. Only an owner device or the agent key reads it. Other fields are dropped. A repeated measurement replaces its own row. Multiple devices count separately. One device alone on a platform supplies that platform’s values. The receiving machine alone has the reports. An unreadable hour is named and the others still appear.

No Security Stalls confirmed the code review on fc4aa100 on 27 December (92260b2c). The same changes now follow the revised server timings.

No Security Stalls confirmed e48dcc63 on 27 December (dca65a3f). The owner-only route test now lists the timing report. Production code is unchanged.

No Security Stalls accepted results taken over several runs (ac4f2c48). The first run of mobile-session-terminal.test.ts failed because the test omitted GET /mobile/performance from its list of owner-only routes. Only the test changed. All tests that read the whole tests folder must run again in the joined run.

Tier 1. Runtime file: src/monitoring/MobilePerformance.ts, src/server/mobilePerformanceRoutes.ts, src/server/AgentServer.ts, src/server/routes.ts, src/server/mobilePairingRoutes.ts, src/server/CapabilityIndex.ts, src/data/state-coherence-registry.json, src/data/awareness/http-stall-diagnostics.md. Test file: tests/unit/mobile-performance.test.ts, tests/unit/mobile-session-terminal.test.ts, tests/unit/mobile-app-people-roles.test.ts, tests/integration/mobile-performance.test.ts, tests/e2e/mac-qr-pairing-alive.test.ts.

- **Harm removed.** Server timings cannot tell the owner how long it took a saved list to appear or a conversation to open.
- **Smallest change.** Accept hourly summaries signed by existing paired devices. Let the owner and the agent compare the same action across releases.
- **Left out on purpose.** The server does not start collection on any device. No message, title, address, conversation ID or device ID is kept. A hash of the full row key permits replacement within one hour. With one device on a platform its values are the values the owner sees.
- **Over-block and under-block.** A summary is accepted for this UTC hour or the preceding 47. Apps should send after the hour ends and stop retrying an invalid report.
- **Failure.** A failed write returns 503. A damaged hour is named in unreadable and the remaining hours still count.
- **Does the server wait?** Only the reporting device waits for its write. Ordinary conversation requests do no extra file work.
- **Layer and authority.** The existing device and owner checks remain authoritative. The measurements never start, block or approve any action. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads only what was sent to it. The response states that scope. No replication runs.
- **External surfaces.** The owner and agent can read summaries. The app receives the number of measurements kept. No page or notification is added.
- **Rollback.** Revert the change to stop both routes and cleanup. Remove the local timing folder separately if the reports are no longer needed.
- LIVE: on with the installation

### Seen before

- **Searched:** the device route list, owner reads, signed body check and existing server timing record.
- **Who calls it:** paired applications that adopt the timing form. The agent and owner can read reports.
- **Reused:** device authentication, role checks, request limits and the server lifetime.
- **Not used:** server response times cannot measure a screen update.

### Constitution check

One completed run on 27 December 2026 checked 113 standards and raised four points.

- **Capacity.** The form has six named actions per device and release each hour. A batch of 64 allows repeats and unknown actions. Even if every device reports every action, the file can hold 682 device and release combinations in one hour. These are engineering limits on the cost of rewriting a single file, not measured fleet sizes. A larger batch receives 400. A full file refuses new rows with 503 and still accepts replacements.
- **Maturation.** The server accepts observations from apps that opt in by sending a signed report. This is the observation stage. No action, threshold alert or automatic change of behavior follows. A change that acts on these observations needs its own decision.
- **Several machines.** Each machine reports only what reached it. A machine can compare those reports with its own request times. Combining replicas would double count retried reports and could attribute a slow call to the wrong server. No claim is made about the entire pool.
- **Proof in use.** The server tests cover invented reports. Only a reporting app can establish the rest. After an app with reporting is installed, open a conversation on that device. After the reporting hour closes, read that release and action through the owner route on the receiving machine. Check the hour is present, the count increased and no hour is listed as unreadable. The server change alone does not prove that a phone sends measurements.

### Framework generality

The server accepts the same reports regardless of which assistant is running.
