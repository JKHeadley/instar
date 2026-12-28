# Side-Effects Review — Group: the rollout record names who decides, and idle dispatch polling says so

**Version / slug:** `group-who-decides-and-idle-polling`

**Change class:** correction — corrects: observed: the record of the rollouts pointed to a code change for three features although an operator still had to decide, and the server reported active polling for dispatches although polling was off or had no address — surface: the record that says whether a feature can reach more agents, and the startup log with the status of the polling for dispatches

1. **Harm, one per member:** (1) The record of the rollouts pointed to a code change for three features although an operator still had to decide. Whoever reads it waits for the wrong thing. (2) The server reported active polling for dispatches and started its timers although polling was off or had no address. On 28 December 2026 the line misled two sessions.
2. **Smallest change:** (1) Three entries name the operator as the one who decides, and the entry for the spend by account says that it needs the usage ledger first. LIVE: on with the installation. (2) One question, whether polling is possible, decides about the timers and about the line in the log. LIVE: on with the installation.
3. **Left out:** (1) The state of readiness still describes the measured evidence. No setting changes and no feature is switched on. (2) Stopping a running poller still leaves its first planned look in place. This change covers the start.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The rollout record names who has to decide, where it pointed to a code change before | group-who-decides-and-idle-polling.md | upgrades/side-effects/who-decides-and-idle-polling.eli16.md |
| An agent no longer says that it polls for dispatches when polling is off or has no address | group-who-decides-and-idle-polling.md | upgrades/side-effects/who-decides-and-idle-polling.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one names the person who has to decide about three rollouts, and one keeps an agent from saying that it polls for dispatches when it does not, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the record a revert does. For the polling a revert does.

## Side-effects questions

1. **Over-block:** None: the record only says who decides. None: polling that is on and has an address starts as before.
2. **Under-block:** The record cannot tell that a decision was made; somebody has to enter it. An address that is there but wrong still counts as an address.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No access changes; the record grants nothing. No access changes. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The pages and routes that read the record show the new words and work as before. The stored history and its routes stay available when polling is off.
6. **External surfaces:** The words of four entries in the record of the rollouts; One line in the startup log and the status of the polling.
7. **Multi-machine posture:** Every machine reads the same record. Every machine uses its own settings, as before.
8. **Rollback cost:** revert the commit, or one member's files. The old words return. Nothing is stored. The old line returns, and the timers start again. Nothing is stored.

## Framework generality

The record is data and the same for every engine. The server does this for every engine alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The record of the rollouts, on 28 December 2026: exactly one of the 8 cases of the test file fails without the change, and all pass with it.
- The polling for dispatches, on 28 December 2026: exactly the three planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

The pages stay the same; the words of four entries change. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing runs on a clock. Two timers no longer start when polling is not possible; no new one is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The record named a code change as the next step where a person decides. The timers and the line in the log did not ask whether polling is possible.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the record of the rollouts; one run for the polling for dispatches), every run completed; every point is answered in the member's record: One completed run for the record of the rollouts, 113 standards checked, the answers stand in the record of the change, One completed run for the polling for dispatches, the answers stand in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The rollout record names who has to decide

- **Harm:** The rollout record could point to a code change when an operator still needed to decide.
- **Smallest change:** Identify the responsible person for three rollout decisions and show the dependency of account attribution on the usage ledger.
- **Left out on purpose:** The readiness state still describes the measured evidence. The next action identifies who must decide.

### Summary of the change

Identify the responsible person for three rollout decisions and show the dependency of account attribution on the usage ledger.

### Decision-point inventory

The existing measurement criteria and time windows stay in place.

### 1. Over-block

The registry describes the next action. It grants no permission and changes no setting.

### 2. Under-block

The readiness state still describes the measured evidence. The next action identifies who must decide.

### 3. Level-of-abstraction fit

Simplest sound route: The existing measurement criteria and time windows stay in place.

### Framework generality

Identify the decisions needed before wider rollout.

### 4. Signal and authority

The registry describes the next action. It grants no permission and changes no setting. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The reviewer compared the four registry entries and checked that only three decisions and the four explanations changed.

### 6. External surfaces

People reviewing whether a feature can reach more agents.

### 7. Multi-machine posture

The registry describes the next action. It grants no permission and changes no setting.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Identify the responsible person for three rollout decisions and show the dependency of account attribution on the usage ledger. Compare the next action for each of the three decisions with its design.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Compare the next action for each of the three decisions with its design.

### Evidence pointers

tests/unit/feature-ladders-coverage.test.ts. Compare the next action for each of the three decisions with its design.

### Seen before

- **Searched:** src/data/feature-ladders.json
- **Who calls it:** People reviewing whether a feature can reach more agents.
- **Reused:** The existing measurement criteria and time windows stay in place.
- **Not used:** The readiness state still describes the measured evidence. The next action identifies who must decide.

### Constitution check

The review checked 113 standards.

- Rule 113. The shipped registry supplies the same decision fields on updated machines. A machine on an older release can still display the earlier next action. The record does not synchronize or activate settings.
- Rule 116. simplestRobustRoute uses the existing owner-driver field for each decision. Changing prose alone would leave a code action in the machine-readable answer. The child still depends on its parent ledger.
- Rule 123. Anyone able to read the registry can see the condition. Only the operator may supply the named consent or review. A passing measurement grants no permission.

### Second-pass review

**Reviewer:** No Security Stalls
**Verdict:** PASS on the code.

The reviewer compared the full registry. Four plans and three fleet decision fields changed. No measurement, threshold or observation period changed. The test checks the decision structure.

Tier 1. Runtime file: src/data/feature-ladders.json. Test file: tests/unit/feature-ladders-coverage.test.ts.

- **Harm removed.** The rollout record could point to a code change when an operator still needed to decide.
- **Smallest change.** Identify the responsible person for three rollout decisions and show the dependency of account attribution on the usage ledger.
- **Left out on purpose.** The readiness state still describes the measured evidence. The next action identifies who must decide.
- **Over-block and under-block.** The readiness state still describes the measured evidence. The next action identifies who must decide.
- **Failure.** The registry describes the next action. It grants no permission and changes no setting.
- **Does the server wait?** The existing measurement criteria and time windows stay in place.
- **Layer and authority.** The registry describes the next action. It grants no permission and changes no setting. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The registry describes the next action. It grants no permission and changes no setting.
- **External surfaces.** People reviewing whether a feature can reach more agents.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

- **Searched:** src/data/feature-ladders.json
- **Who calls it:** People reviewing whether a feature can reach more agents.
- **Reused:** The existing measurement criteria and time windows stay in place.
- **Not used:** The readiness state still describes the measured evidence. The next action identifies who must decide.

### Constitution check

The review checked 113 standards.

- Rule 113. The shipped registry supplies the same decision fields on updated machines. A machine on an older release can still display the earlier next action. The record does not synchronize or activate settings.
- Rule 116. simplestRobustRoute uses the existing owner-driver field for each decision. Changing prose alone would leave a code action in the machine-readable answer. The child still depends on its parent ledger.
- Rule 123. Anyone able to read the registry can see the condition. Only the operator may supply the named consent or review. A passing measurement grants no permission.

### Framework generality

Identify the decisions needed before wider rollout.

## Member: An agent no longer says it polls for dispatches when it does not

- **Harm:** The server reported active polling and scheduled checks even with polling disabled or no address configured.
- **Smallest change:** Use the same configuration check for starting the timers and polling the dispatch service.
- **Left out on purpose:** Stopping an active poller still leaves its first scheduled callback in place. This change covers startup.

### Summary of the change

Use the same configuration check for starting the timers and polling the dispatch service.

### Decision-point inventory

Starting an active dispatcher again creates no additional timer.

### 1. Over-block

Each machine uses its existing dispatch settings and keeps the current signature checks.

### 2. Under-block

Stopping an active poller still leaves its first scheduled callback in place. This change covers startup.

### 3. Level-of-abstraction fit

Simplest sound route: Starting an active dispatcher again creates no additional timer.

### Framework generality

Leave dispatch polling idle when it is unavailable.

### 4. Signal and authority

Each machine uses its existing dispatch settings and keeps the current signature checks. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Machine Stewardship confirmed the manager and supported dispatch paths remain available.

### 6. External surfaces

People reading the startup log or checking local dispatch history.

### 7. Multi-machine posture

Each machine uses its existing dispatch settings and keeps the current signature checks.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Use the same configuration check for starting the timers and polling the dispatch service. Compare the startup line with the active status and the availability of local history.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Compare the startup line with the active status and the availability of local history.

### Evidence pointers

tests/e2e/dispatch-update-feedback.test.ts, tests/integration/dispatch-routes.test.ts, tests/unit/sec153-dispatch-origin.test.ts. Compare the startup line with the active status and the availability of local history.

### Seen before

- **Searched:** src/commands/server.ts, src/core/AutoDispatcher.ts, src/core/DispatchManager.ts
- **Who calls it:** People reading the startup log or checking local dispatch history.
- **Reused:** Starting an active dispatcher again creates no additional timer.
- **Not used:** Stopping an active poller still leaves its first scheduled callback in place. This change covers startup.

### Constitution check

The review checked 113 standards.

- Rule 116. simplestRobustRoute reuses the existing configuration check before scheduling either timer. An active worker keeps one schedule. Disabled or unconfigured startup leaves history available without scheduling a poll.
- Rule 26. The timer tests inspect actual scheduling for disabled, unconfigured and active startup. The startup log alone would not establish that no timer was scheduled. A first callback left after stopping an already active worker is outside this startup change.

### Second-pass review

**Reviewer:** Machine Stewardship
**Verdict:** PASS on the code.

The reviewer checked the shared startup and polling condition, repeated starts and the availability of history. The pending first callback after stopping an active poller is outside the startup change.

Tier 1. Runtime file: src/commands/server.ts, src/core/AutoDispatcher.ts, src/core/DispatchManager.ts. Test file: tests/e2e/dispatch-update-feedback.test.ts, tests/integration/dispatch-routes.test.ts, tests/unit/sec153-dispatch-origin.test.ts.

- **Harm removed.** The server reported active polling and scheduled checks even with polling disabled or no address configured.
- **Smallest change.** Use the same configuration check for starting the timers and polling the dispatch service.
- **Left out on purpose.** Stopping an active poller still leaves its first scheduled callback in place. This change covers startup.
- **Over-block and under-block.** Stopping an active poller still leaves its first scheduled callback in place. This change covers startup.
- **Failure.** Each machine uses its existing dispatch settings and keeps the current signature checks.
- **Does the server wait?** Starting an active dispatcher again creates no additional timer.
- **Layer and authority.** Each machine uses its existing dispatch settings and keeps the current signature checks. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine uses its existing dispatch settings and keeps the current signature checks.
- **External surfaces.** People reading the startup log or checking local dispatch history.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

- **Searched:** src/commands/server.ts, src/core/AutoDispatcher.ts, src/core/DispatchManager.ts
- **Who calls it:** People reading the startup log or checking local dispatch history.
- **Reused:** Starting an active dispatcher again creates no additional timer.
- **Not used:** Stopping an active poller still leaves its first scheduled callback in place. This change covers startup.

### Constitution check

The review checked 113 standards.

- Rule 116. simplestRobustRoute reuses the existing configuration check before scheduling either timer. An active worker keeps one schedule. Disabled or unconfigured startup leaves history available without scheduling a poll.
- Rule 26. The timer tests inspect actual scheduling for disabled, unconfigured and active startup. The startup log alone would not establish that no timer was scheduled. A first callback left after stopping an already active worker is outside this startup change.

### Framework generality

Leave dispatch polling idle when it is unavailable.
