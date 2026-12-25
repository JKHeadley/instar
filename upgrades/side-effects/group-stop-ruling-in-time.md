# Side-Effects Review — Group: the stop check gets its ruling in time, a hold ends on its date, the public page names what exists, and eleven unconnected parts say so on their pages

**Version / slug:** `group-stop-ruling-in-time`

**Change class:** correction — corrects: observed: 115 different reports from 12 agents since 2026-12-16 say that the ruling of the stop check ran past its limit of 8 seconds — surface: a turn end gets its ruling instead of passing unread

1. **Harm, one per member:** (1) The stop check asks a model whether a session may stop, and after 8 seconds it lets the stop pass without a ruling. 115 different reports from 12 agents since 2026-12-16 name this. On one agent 54 percent of 14,897 rulings in 48 hours came too late for the model's share of the limit. (2) On 24 December 2026 seven pages and the README described eleven parts as working that no running code loads; two of them are safety promises. No counted case of damage is known for the pages. (3) On 24 December 2026 two changes were still held back from testing one and two days after the end dates of their holds; the date only triggered one reminder. In the logs from 30 November to 24 December, 1,663 holds were set, 1,079 with a date, and 744 times the only result was a reminder. (4) The public page instar.sh/exo3 names the crash-loop pauser twice as a strength; that part was removed on 24 December 2026 (#5111), and no record shows that it ever paused a job.
2. **Smallest change:** the default limit rises from 8 to 14 seconds; a hold whose date has passed is released through the ordinary release at the hourly check, and the session that set it gets one message; and each of the eleven parts gets one remark on its page: written, not connected yet; and the public page names command guards, which ship with every agent, in both places.
3. **Left out:** counting late rulings on the metrics page, a shorter ruling (the model would be asked something else), and connecting or removing the eleven parts, for which each owner is asked by a tracked action with a date. Holds without a date stay as they are, and a hold that also blocks merging by a marker is still only reminded. No other text and no layout of the public page changes, and older design papers that name the pauser stay. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One default value; an agent with its own setting keeps it | group-stop-ruling-in-time.md | upgrades/side-effects/stop-ruling-in-time.eli16.md |
| Released through the ordinary release; approval before landing is not touched | group-stop-ruling-in-time.md | upgrades/side-effects/stop-ruling-in-time.eli16.md |
| Two phrases on one public page; same grid, no layout change | group-stop-ruling-in-time.md | upgrades/side-effects/stop-ruling-in-time.eli16.md |
| Seven pages and the README only; no program file | group-stop-ruling-in-time.md | upgrades/side-effects/stop-ruling-in-time.eli16.md |

The four members share no file. Each was read alone by somebody other than its author. The last one changes documentation only; it travels with the others and is not counted as a change of its own.

## Decision points

- **Why together:** one member moves one number, one lets a date take effect at a check that exists, and two correct pages. One test run serves them, and each can be undone alone.
- **What was run:** the own tests of the first two members, the newer tests that name their files, and the tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program. No test belongs to the documentation pages or reads the text of the public page; the check of the documentation coverage passes.
- **Interactions between the members:** none.
- **Which setting removes it?** The existing setting for the limit of the stop check. A hold can still be set without a date. The pages have none.

## Side-effects questions

1. **Over-block:** a turn end whose ruling is late waits longer, on the measured agent 2.4 seconds more on average and at most 6. A ruling that comes in time ends the wait as before. A hold with a date no longer lasts beyond it; whoever needs longer sets a new one.
2. **Under-block:** about 4 percent of the rulings would still be late on the measured agent. The eleven parts are still not connected; the pages now say so. The date of a hold takes effect at the hourly check, so up to an hour late.
3. **Level of abstraction:** the one number from which the server, the model call and the hook take their waits; the hourly check that already looked at the holds; and the pages that made the promise.
4. **Signal vs authority:** the hold's own date, set by the session that set the hold, now ends it. Approval before landing is not touched, and no check gets new power. See docs/signal-vs-authority.md.
5. **Interactions:** the hook accepts up to 20.5 seconds, so it does not end earlier. Its fallback wait becomes 14.5 seconds instead of 8.5.
6. **External surfaces:** one sentence and one tile of the public page instar.sh/exo3, after the next build of the website; a turn end can take up to 6 seconds longer when the model is slow. A session whose hold has ended gets one message. Seven pages and the README carry eleven remarks.
7. **Multi-machine posture:** replicated by the update. The same default on every machine; the value is not written into the settings file. Holds belong to the machine that keeps the line, as before.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Framework generality

The limit is the same for claude-code, codex-cli and gemini-cli. A Codex hook that was registered before 9 December 2026 may still be stopped after 5 seconds, as today.

## Self-action

unbounded-self-action: no controller, timer, retry or job is added. The hourly check exists; a hold is released once, and its message is sent once.

## Tests

- Stop limit: on the old code 7 of 32 cases of the four changed test files fail; with the change all 863 cases of 62 test files pass, none skipped.
- Hold: the numbers stand in the member's section.
- Public page: no test reads this text; its author's run of the closest tests is in the member's section.
- Documentation pages: no test names them.

## 6b. Operator-surface quality

No screen, button or text of the program changes. The public page exo3 keeps its grid of six tiles; one tile and one sentence name command guards.

## 6c. Delight the user

An agent that wants to stop in the middle of its work is stopped more often, because the ruling now arrives in time. A change no longer waits behind a hold that nobody remembers. A reader of the pages no longer relies on a protection that is not connected.

A visitor of the public page reads only what every agent really has. The new words are about as long as the old ones, so no tile grows or wraps, on a computer or on a phone.

- Before: upgrades/side-effects/shots/exo3-command-guards/before-1280.png
- After: upgrades/side-effects/shots/exo3-command-guards/after-1280.png
- Before: upgrades/side-effects/shots/exo3-command-guards/before-390.png
- After: upgrades/side-effects/shots/exo3-command-guards/after-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A hold is released once, at a check that already runs; nothing new starts or repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** the change of 9 December made one number out of several and raised it from 2 to 8 seconds.
- **Differs:** it did not measure the rulings of the model that is in use today.

## Constitution check

Checked once for each change on 24 December 2026, every run completed. Stop limit: four possible points, all about the limit as it exists since 9 December; this change only moves its value, each agent can still set its own, and every late ruling is written to a log and reported. Pages: one point, the line on the simplest route was too short; it now names the outcome, the failure prevented and the guard. Hold: its result stands in the member's section. Public page: one point, it asked for evidence that the old words are gone; the corrected file was searched and holds neither phrase.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures:** the same reviewer opened upgrades/side-effects/shots/exo3-command-guards/before-1280.png, upgrades/side-effects/shots/exo3-command-guards/after-1280.png, upgrades/side-effects/shots/exo3-command-guards/before-390.png and upgrades/side-effects/shots/exo3-command-guards/after-390.png, of the public page on 24 December 2026 (8d39bc1b): six tiles each, nothing cut off or wrapped, only the two phrases differ.

## Member: The stop check waits long enough for its ruling

- **Harm:** the stop check asks a model whether a session may stop, and after 8 seconds it lets the stop pass without a ruling. 115 different reports from 12 agents since 2026-12-16 name this. On the author's own agent alone, 54 percent of 14,897 rulings in 48 hours took longer than the model's share of the limit.
- **Smallest change:** the default limit rises from 8 to 14 seconds. The setting for it exists, but it is unset by default, so each agent would have to find and change it alone. With 14 seconds 4 percent of the same agent's rulings would be late.
- **Left out on purpose:** two things. These late rulings are not counted as errors on the metrics page, so the check looks healthy there. And the ruling itself is not made shorter, because that would change what the model is asked. The design document of 2026-12-09 still names 8 seconds, and 8.5 for the hook's fallback wait; it is a dated record.

### Summary of the change

Half of the rulings of one agent came after the limit, and 12 agents reported the same. A late ruling lets the stop pass unread. The default limit is now 14 seconds; an agent with its own setting keeps it. Tier 1, one value.

### Decision-point inventory

None new. The check decides as before; it only has more time to answer.

### What happens in both cases

Before: a ruling had 7.6 of 8 seconds, then the stop passed without one. After: it has 13.6 of 14 seconds, then the stop passes without one, as before. An agent that has set its own limit keeps it.

### 1. Over-block

A turn end whose ruling is late now waits longer: on the measured agent 2.4 seconds more on average, and at most 6. A ruling that comes in time ends the wait as before.

### 2. Under-block

About 4 percent of the rulings would still be late on the measured agent. A Codex hook that was registered before 2026-12-09 may still be stopped after 5 seconds, as today.

### 3. Level-of-abstraction fit

The value is the one number from which the server, the model call and the hook take their waits.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The hook reads its wait from the server and accepts up to 20.5 seconds, so it does not end earlier. The text of the installed hook changes in one number, its fallback wait: 14.5 seconds instead of 8.5. The pause after repeated late rulings stays as it is and should come less often.

### 6. External surfaces

A turn end can take up to 6 seconds longer when the model is slow. Nothing else that a person or another system sees changes.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; only a waiting time

### 7. Multi-machine posture

The same default on every machine. The value is not written into the settings file, so each machine gets it with its update.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Most rulings that came too late now arrive in time. The proof is that the reports stop on the agents that sent them.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing new. No registered class names this fault.

### Evidence pointers

tests/unit/stop-gate-time-budget.test.ts and three more.

### Seen before

- **Searched:** the history of the limit, its tests and the open reports.
- **Found:** the change of 2026-12-09, which made one number out of several and raised it from 2 to 8 seconds, and a later repair of the pause after repeated failures.
- **Differs:** neither measured the rulings of the model that is in use today.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

**Verdict:** PASS on the code, read whole on the exact code of this change. The tests had not run when it was read; they have since run green on the same code.

1. "None of the waits around it ends earlier": the hook, the server, the model call and new Codex registrations were each checked.
2. "Light: the migrator file is not touched; one number in one written hook changes." Condition: every test file that names the hook or the limit runs too.

The author has added the two points the reader asked for: the second old number in the design document, and which measurement comes from which agent.

Tier 1. One value in src/core/stopGateTimeBudget.ts; two comments in other files name it. Test file: tests/unit/stop-gate-time-budget.test.ts and three more.

- **Harm removed.** The stop check asks a model whether a session may stop, and after 8 seconds it lets the stop pass without a ruling. 115 different reports from 12 agents since 2026-12-16 name this. On the author's own agent alone, 54 percent of 14,897 rulings in 48 hours took longer than the model's share of the limit.
- **Smallest change.** The default limit rises from 8 to 14 seconds. The setting for it exists, but it is unset by default, so each agent would have to find and change it alone. With 14 seconds 4 percent of the same agent's rulings would be late.
- **Left out on purpose.** Two things. These late rulings are not counted as errors on the metrics page, so the check looks healthy there. And the ruling itself is not made shorter, because that would change what the model is asked. The design document of 2026-12-09 still names 8 seconds, and 8.5 for the hook's fallback wait; it is a dated record.
- **In both cases.** Before: a ruling had 7.6 of 8 seconds, then the stop passed without one. After: it has 13.6 of 14 seconds, then the stop passes without one, as before. An agent that has set its own limit keeps it.
- **Over-block.** A turn end whose ruling is late now waits longer: on the measured agent 2.4 seconds more on average, and at most 6. A ruling that comes in time ends the wait as before.
- **Under-block.** About 4 percent of the rulings would still be late on the measured agent. A Codex hook that was registered before 2026-12-09 may still be stopped after 5 seconds, as today.
- **Layer and authority.** The value is the one number from which the server, the model call and the hook take their waits. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The hook reads its wait from the server and accepts up to 20.5 seconds, so it does not end earlier. The text of the installed hook changes in one number, its fallback wait: 14.5 seconds instead of 8.5. The pause after repeated late rulings stays as it is and should come less often.
- **Multi-machine posture.** The same default on every machine. The value is not written into the settings file, so each machine gets it with its update.
- **External surfaces.** A turn end can take up to 6 seconds longer when the model is slow. Nothing else that a person or another system sees changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, four possible violations. All four concern the limit as it exists since 2026-12-09; this change only moves its value.

- **Judgment Within Floors, a fixed number.** The number is a default, not a wall: each agent can set its own between 1 and 20 seconds. It follows from measured times: the slowest 5 percent took 11.4 to 13.5 seconds on three agents. What it still cuts off is named: about 4 percent of the rulings on the measured agent.
- **No Silent Degradation, a late ruling lets the stop pass.** That rule is unchanged, and it is not silent: each such case is written to the stop check's own log and is also reported as a fault. The reports this change rests on are such reports. The change makes the case rarer.
- **Structure Decides Alone, a timeout decides.** Unchanged. The other choice would hold a session without an end when the model does not answer.
- **Observability, late rulings are missing on the metrics page.** True, and named under "left out". They can be counted in the stop check's own log and in the reports. Counting them on the page is a separate fault with its own change.

### Seen before

- **Searched:** the history of the limit, its tests and the open reports.
- **Found:** the change of 2026-12-09, which made one number out of several and raised it from 2 to 8 seconds, and a later repair of the pause after repeated failures.
- **Differs:** neither measured the rulings of the model that is in use today.

## Member: A hold with a date ends on that date

### Three questions

1. **Harm removed, and how often:** on 24 December 2026 two changes were held back from testing although the dates of their holds had passed, one on 22 and one on 23 December. The date only triggered one reminder; after it the hold went on without an end and nobody was asked again. In the logs from 30 November to 24 December 2026, 1,663 holds were set, 1,079 with a date, and 744 times the only result was a reminder.
2. **Smallest change:** at the hourly check that exists today, a hold whose date has passed is released through the ordinary release, and the session that set it gets one message.
3. **Left out on purpose:** holds without a date stay as they are (one reminder after 24 hours). A hold that also blocks merging by a marker in the title is still only reminded, because only the release route removes that marker; that was 29 of the 1,663 holds. The date takes effect at the hourly check, so up to an hour late.

### What is known and what is inferred

- Known: a change to the constitution never depends on such a date. GitHub requires the review of the code owner for `docs/STANDARDS-REGISTRY.md` on main, and `scripts/safe-merge.mjs` refuses such a change without that approval on the exact head. Both were read on 24 December 2026; nothing had to be added.
- Known: the release puts back what the hold took out and nothing more. A change that was never requested is not tested because its hold ends.
- Known: a hold that is already past its date at the update ends at the first check after it. The two holds of today got a new reason and a new date on 24 December. Both also carry the marker in the title since then, so they are reminded at their dates, not ended.
- Known: if the message to the setter cannot be delivered, the attention item still has the old title (a held change is past its expected release), while its text says that the hold has ended.
- Known: two older tests of the queue controls set a hold with a fixed date on the real clock: 1 December 2026, which has passed, so the hold now rightly ended at once and the test failed; and 1 January 2027, which would have failed from New Year on. Both dates are 2099 now. The third file with such a date has a clock of its own.
- Constitution check: 24 December 2026, 17:41 PT, one run, completed, 112 standards, TWO POINTS, both on the older design of the queue controls, which stands in the same document and is not changed here. (1) Fixed limits (hourly check, one reminder, three fronted changes) have no reason beside them. ANSWER: this change adds no limit; it takes the date its setter chose and the hourly check that exists. (2) Holds live on one machine and a takeover starts with none. ANSWER: the design names the approved exception with its commit, and a takeover tells the session that runs the line which holds to set again. After the run only facts were added to the paper (the counts, the holds with a marker, the old title of the attention item); the change is the same.

### What changes

- `src/localVerify/operatorQueue.ts`: says when a hold is past its date.
- `src/localVerify/LocalVerifyService.ts`: the hourly check releases such a hold, writes one line to the log and tells the session that set it. If the message is not delivered, one attention item is raised.
- `src/localVerify/localVerifyWiring.ts`: a notice can name the session it is for.
- `src/data/awareness/local-verify-queue-controls.md` and the design of the queue controls with its plain version: say that the date ends the hold.
- `tests/unit/localVerify/operatorHoldService.test.ts`: two new cases; the case about reminders and the one about the sender are extended.
- `tests/integration/local-verify-queue-controls.test.ts` and `tests/e2e/local-verify-queue-controls-lifecycle.test.ts`: the date of the hold is 2099, because both run on the real clock.

### 1. Over-block

A date that was set too early lets a change be tested before its reason is gone. Its setter hears of it at that moment and can hold it again; approval and all other checks before landing still apply.

### 2. Under-block

A hold without a date can still be forgotten. It is reminded once and stays in the list, as before.

### 3. Level-of-abstraction fit

In the service that owns the holds, at the check that already looks at their dates.

### 4. Signal vs authority compliance

No new authority. The person who sets a hold sets its end; the program only carries it out.

### 4b. Judgment-point check

No judgment: a comparison of two times.

### 5. Interactions

The release is the one an operator uses, with its protections for a full queue, a restart in between and a failure the change itself caused. If the release is refused, the hold stays and is reminded once.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

A date means what it says, and the one who set it hears when it has passed.

### Self-action
the program ends a hold by itself, only on the date its setter chose. Once per hold; it is written to the log.

### Simplest robust route
simplestRobustRoute: this is it: the date itself is made to work.

### 7. Multi-machine posture
machine-local BY DESIGN: Holds live on the machine that runs the line, and only that machine checks them, as before.

### Team posture
not touched: only the sessions that run the test line set holds.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the design of the queue controls, the five open changes, the landing step and the rule on main for owner approval
- **Found:** the existing hourly check, release and message to a session; all three are used as they are
- **Differs:** until now the date was only a reminder.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24.

## Member: The public page names command guards, not the removed pauser

### Summary of the change

Harm. The public page exo3 names a crash-loop pauser twice as a strength of Instar. That part was removed on December 24 (#5111), and no record shows that it ever paused a job, so the page promises something Instar does not do.
Smallest change. Both places now name command guards, which ship with every agent and are already listed in the README. The grid keeps its six tiles.
Left out. No other text on the page, no layout and no new page. Older design papers that name the pauser stay as records of their time.

### Decision-point inventory

None. Two pieces of text on a public page.

### 1. Over-block

Nothing is blocked. Not applicable.

### 1b. Simplest robust route

Replace the two mentions. Keep.
Delete the tile. Cut: it leaves a hole in the grid of two columns.

### 2. Under-block

Not applicable. Searched the whole site folder: no other page names the pauser.

### 3. Level-of-abstraction fit

The text is corrected where it stands.

### Framework generality

Not affected. The page launches and addresses no session.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment point.

### 5. Interactions

None. No test and no other page reads this text.

### 6. External surfaces

The public page instar.sh/exo3, section SHAPE: one sentence and one tile. Compared before and after at 1280 and 390 points wide; the grid is the same.

### 6c. Delight the user

The section reads as before: one heading, one short text and a grid of six equal tiles. The new words "Command guards" are about as long as the old ones, so no tile grows or wraps, on a computer or on a phone. On the phone the text beside the tiles is one line shorter. Colours, spacing and type are untouched, and no internal name is shown. The pictures show this section of the live page, with only the two phrases exchanged for the "after" pictures.

- Before: upgrades/side-effects/shots/exo3-command-guards/before-1280.png
- After: upgrades/side-effects/shots/exo3-command-guards/after-1280.png
- Before: upgrades/side-effects/shots/exo3-command-guards/before-390.png
- After: upgrades/side-effects/shots/exo3-command-guards/after-390.png

### 7. Multi-machine posture

Not applicable. The page is served by the website, not by an agent.

### 8. Rollback cost

Revert the commit. The website shows the old words again after its next build.

### Installed agents

Nothing is installed on agents. No migration is needed.

### Conclusion

Tier 1. Two phrases, reversible with one revert.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry.

### Evidence pointers

The live page, read on December 24, held both phrases. The guard that the new words name is the hook dangerous-command-guard, which ships with every agent.

### Seen before

- **Searched:** the site folder, the README and the tests for the pauser and for command guards; open pull requests that touch the site.
- **Found:** the README already names command guards. No open pull request.
- **Differs:** #5111 removed the part itself and left this page out, because the page needed before and after pictures.

### Constitution check

One run on December 24, completed, 112 rules, one possible violation, no change to the page. It asked for evidence that the old words are gone. The corrected file was searched and holds neither phrase. The live page changes only after the next build of the website; the author reads it again then.

### Second-pass review

**Reviewer:** Ladder Operations (echo-ladder-operations), who did not write the change

**Verdict:** PASS, by reading (be95157e). The reviewer checked that every agent gets the command guard at its creation and again with every update, that no test or script reads the page, that no other page of the site and not the README names the pauser, and that the six tiles look the same in the pictures.

**Pictures** (ceb8f877, 8d39bc1b): before-1280.png, after-1280.png, before-390.png and after-390.png. Operations opened all four pictures on 24 December: six tiles each, nothing cut off or wrapped, only the two phrases differ.

## Member: Eleven parts that nothing uses say so on their pages

### Three questions

1. **Harm removed, and how often:** on 24 December 2026 seven pages and the README described eleven parts as working that no running code loads. Two of them are safety promises: that the key of a removed machine is changed, and that a split identity is noticed at start-up. No counted case of damage is known; the false statements were seen that day.
2. **Smallest change:** each part keeps its description and gets one remark: written, not connected yet.
3. **Left out on purpose:** connecting or removing the parts. That is for the owner of each; a tracked action with a date asks each of them for one written word.

### What is known and what is inferred

- Constitution check: 24 December 2026, 17:56 PT, one run on this text, completed, 112 standards, ONE POINT: the line on the simplest robust route was too short. ANSWER: right; it now names the required outcome, why connecting is not part of it, the failure prevented and the guard. An earlier run at 17:50 on a shorter list of parts had one point too (missing imports alone are weak proof); the search for every exported name answers it.
- Known: the owner of the four parts for identity and login decided the same evening that they are to be connected.
- Known: the eleven are `PairingEpochManager`, `AccountCredentialShare`, `AgentIdentityDivergenceDetector`, `AgentIdentityReconciler`, `FencedOutbox`, `MachineLoadBroker`, `NovelFailureReviewer`, `PrimaryAggregatorLease`, `TransferOrchestrator`, `SlackLifeline` and `FrameworkParitySentinel`. The proof is more than missing imports: every name each part exports was searched in the whole repository apart from tests and documents, which also covers loading by name. What remains are comments, two entries in the list of guards and two texts about Slack in one route. That route itself says that `SlackLifeline` is written but never instantiated.
- Known: a machine that leaves deletes its own keys. What does not happen today is a change of key when a machine is removed.
- Known: other parts named on these pages do run and are not touched.

### What changes

- `site/src/content/docs/features/account-follow-me.md`, `features/multi-machine.md`, `features/remediator.md`, `architecture/multi-machine-session-pool.md` and `reference/agent-identity-continuity.md`: one remark at each part.
- `site/src/content/docs/features/lifeline.md`, `site/src/content/docs/features/portability.md` and `README.md`: the same for a rescue process for Slack and a watcher that compares settings.

### 1. Over-block

None. Nothing is refused or changed in the program.

### 2. Under-block

The parts are still not connected. The pages now say so.

### 3. Level-of-abstraction fit

On the pages that made the promise.

### 4. Signal vs authority compliance

None.

### 4b. Judgment-point check

None in the program.

### 5. Interactions

No program file changes.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

A reader can tell what protects them today from what is planned.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: required outcome: a reader is not told that a part protects them when it does not run. The smallest robust way is one remark at each part. Connecting the parts would also make the pages true, but each needs its own design and its own tests, and some may be removed instead; that is decided part by part by the owners. Failure prevented: somebody removes a machine and relies on a change of key that does not happen. Guard: the documentation check still passes, and the tracked action asks each owner for one written word.

### 7. Multi-machine posture
machine-local BY DESIGN: the pages are about use on several machines; no program file changes.

### Team posture
not touched.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the list of unused parts against every documentation page, and the imports of each part
- **Found:** one more page of this kind, about privacy, which is corrected in its own change
- **Differs:** that page had to be rewritten; here one remark for each part is enough.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24.
