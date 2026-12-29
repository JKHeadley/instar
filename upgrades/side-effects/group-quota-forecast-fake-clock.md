# Side-Effects Review — Group: the quota forecast is on by default, and one test uses a fake clock

**Version / slug:** `group-quota-forecast-fake-clock`

**Change class:** correction — corrects: observed: an ordinary agent with a pool could not show a forecast without a separate configuration change; and on 29 December 2026 one test case read 136 milliseconds where it demands at least 140, in a full test run of a change that has nothing to do with it — surface: people asking how long the remaining quota might last and the test runs of the program

1. **Harm, one per member:** (1) An ordinary agent with an account pool could not say how long the remaining quota may last until somebody changed a setting. (2) A test measured a fixed waiting time with a stopwatch that was started a moment too late. On a busy computer it failed by chance, although the program had waited long enough.
2. **Smallest change:** (1) The local quota history and the read-only forecast are on by default; an explicit opt-out stays in effect. LIVE: on with the installation. (2) One existing case uses a fake clock: still waiting at 149 milliseconds, answered at 150. Tests only; the program does not change.
3. **Left out:** (1) Without an account pool the recorder does not start. The forecast needs fresh, usable readings. (2) The upper limits in the other cases of the file, one second and ten seconds. A very slow computer could still exceed them; that has not been seen.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The quota forecast works without a separate setting | group-quota-forecast-fake-clock.md | upgrades/side-effects/quota-forecast-fake-clock.eli16.md |
| The lease deadline is checked on a fake clock | group-quota-forecast-fake-clock.md | upgrades/side-effects/quota-forecast-fake-clock.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one makes a forecast usable without a setting, the other takes a chance failure out of the test runs that check it, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** subscriptionPool.pacing.enabled set to false, then a restart, stops the forecast and the recording. For the fake clock a revert does.

## Side-effects questions

1. **Over-block:** The forecast alone never moves or pauses work. An explicit request to balance unused quota can now move that one conversation with its help. None: no installed file changes.
2. **Under-block:** Computers may miss different readings and therefore give different estimates. The upper limits of the other cases still depend on the speed of the computer.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No forecast chooses an account by itself; the balancing decision keeps its checks. None. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Recording quota readings makes no model call; each computer keeps its own history with a size limit. The deadline in the program stays as it is.
6. **External surfaces:** People asking how long the remaining quota might last get an answer; None; test runs only.
7. **Multi-machine posture:** Each computer keeps its own history; the histories are not combined. The test runs on one computer.
8. **Rollback cost:** revert the commit, or one member's files. A revert of the code alone leaves the forecast on where the new default was received; subscriptionPool.pacing.enabled set to false turns it off. No stored data.

## Framework generality

The history and the forecast are made by the server for every engine. The fake clock is in one test and touches no engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The forecast, joined with main: on 28 December 2026 on Linux, without the repair but with the new tests, exactly the four planned cases of 37 fail. On 29 December 2026 on the Mac mini, with it, all 1827 cases of the 39 named files pass, none skipped.
- The fake clock, joined with main, on 29 December 2026 on free machines of GitHub: 15 files with 308 cases pass, none skipped. With the deadline doubled in the program the changed case fails at the 150th millisecond as planned; six older cases of the same file then reach their own limit of two minutes, which was not foreseen.

## 6b. Operator-surface quality

No page changes for this part. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No new repeated try; readings are recorded as before. None.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The forecast existed; only its default is a different one. The case existed; only its clock is a different one.

## Constitution check

Checked for each change by 29 December 2026 (one check for the forecast; one check for the fake clock), every run completed; every point is answered in the member's record: One completed check for the forecast against 113 standards with two questions, both answered in its record, One completed check for the fake clock against 113 standards with one remark, corrected in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The quota forecast works without a separate setting

- **Harm:** An ordinary agent with a pool could not show a forecast without a separate configuration change.
- **Smallest change:** Enable local quota history and the read-only forecast while preserving an explicit opt-out.
- **Left out on purpose:** Without an account pool the recorder does not start. A forecast depends on fresh, usable readings.

### Summary of the change

Enable local quota history and the read-only forecast while preserving an explicit opt-out.

### Decision-point inventory

The forecast does not enable automatic account selection. An explicit request to balance unused quota can move that one conversation using a fresh forecast. In an offline model of one sample account over 30 days, the retained 4,201 readings occupied 1,003,666 bytes. Six local summary builds took 0.008 to 0.019 seconds each, using 0.008 to 0.034 seconds of processor time each. These are sample measurements, not a storage limit. The calculation makes no model calls.

### 1. Over-block

Each machine keeps its own bounded history. Recording quota readings makes no model call.

### 2. Under-block

Without an account pool the recorder does not start. A forecast depends on fresh, usable readings.

### 3. Level-of-abstraction fit

Simplest sound route: The forecast does not enable automatic account selection. An explicit request to balance unused quota can move that one conversation using a fresh forecast. In an offline model of one sample account over 30 days, the retained 4,201 readings occupied 1,003,666 bytes. Six local summary builds took 0.008 to 0.019 seconds each, using 0.008 to 0.034 seconds of processor time each. These are sample measurements, not a storage limit. The calculation makes no model calls.

### Framework generality

Offer quota forecasts by default to agents with an account pool.

### 4. Signal and authority

Each machine keeps its own bounded history. Recording quota readings makes no model call. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Token Pacing reviewed the explicit balance request. The forecast alone does not trigger a transfer.

### 6. External surfaces

People asking how long the remaining quota might last.

### 7. Multi-machine posture

Each machine keeps its own bounded history. Recording quota readings makes no model call.

### 8. Rollback cost

To turn off the forecast and stop recording new readings, set subscriptionPool.pacing.enabled to false in the agent’s settings and restart the agent to load the change. Reverting the code alone leaves the forecast enabled for agents that received the new default. The guide keeps its forecast instructions. The stored history has a size limit and can stay in place.

### Conclusion

Enable local quota history and the read-only forecast while preserving an explicit opt-out. Token Pacing checks for an available forecast and records how many weeks of evidence it used on an ordinary installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Token Pacing checks for an available forecast and records how many weeks of evidence it used on an ordinary installation.

### Evidence pointers

tests/e2e/manual-quota-balance-alive.test.ts, tests/e2e/quota-pacing-alive.test.ts, tests/integration/quota-pacing-routes.test.ts, tests/unit/quota-history-ledger.test.ts. Token Pacing checks for an available forecast and records how many weeks of evidence it used on an ordinary installation.

### Seen before

- **Searched:** src/config/ConfigDefaults.ts, src/core/PostUpdateMigrator.ts, src/core/devGatedFeatures.ts, src/core/types.ts, src/data/feature-ladders.json, src/monitoring/QuotaHistoryLedger.ts, src/scaffold/templates.ts
- **Who calls it:** People asking how long the remaining quota might last.
- **Reused:** The forecast does not enable automatic account selection. An explicit request to balance unused quota can move that one conversation using a fresh forecast. In an offline model of one sample account over 30 days, the retained 4,201 readings occupied 1,003,666 bytes. Six local summary builds took 0.008 to 0.019 seconds each, using 0.008 to 0.034 seconds of processor time each. These are sample measurements, not a storage limit. The calculation makes no model calls.
- **Not used:** Without an account pool the recorder does not start. A forecast depends on fresh, usable readings.

### Constitution check

The review checked 113 standards and raised two questions.

- Rule 32. The recorder measures what each computer observes at its own sampling times. Machines may miss different readings and therefore give different estimates. Combining unsynchronized histories could count the same reading twice. The existing local histories keep those differences visible. No forecast controls account selection by itself.
- Judgment Within Floors. A current balance tells us what is left now. It cannot establish how much the account is likely to use before its reset. The existing manual balancing path requires that estimate for a request to use otherwise unused quota. The test now switches the forecast off explicitly to exercise the same refusal. This change leaves the balancing decision and its authorization checks in place.

### Second-pass review

**Reviewer:** Ladder Operations
**Verdict:** PASS on the code.

The reviewer confirmed that the forecast alone never moves work. Both installation paths explain the explicit balance request. The default does not turn on automatic account selection. The cost estimate uses sample data.

The first full run found that the forecast plan exceeded the registry’s limit and that one test relied on the old default. The revised plan fits the limit. The manual balance test explicitly disables the forecast and still requires the request to be refused.

Operations compared the edits on the new base with 9d2f3e2f. The combined run must check all 432 files on the release candidate.

Tier 1. Runtime file: src/config/ConfigDefaults.ts, src/core/PostUpdateMigrator.ts, src/core/devGatedFeatures.ts, src/core/types.ts, src/data/feature-ladders.json, src/monitoring/QuotaHistoryLedger.ts, src/scaffold/templates.ts. Test file: tests/e2e/manual-quota-balance-alive.test.ts, tests/e2e/quota-pacing-alive.test.ts, tests/integration/quota-pacing-routes.test.ts, tests/unit/quota-history-ledger.test.ts.

- **Harm removed.** An ordinary agent with a pool could not show a forecast without a separate configuration change.
- **Smallest change.** Enable local quota history and the read-only forecast while preserving an explicit opt-out.
- **Left out on purpose.** Without an account pool the recorder does not start. A forecast depends on fresh, usable readings.
- **Over-block and under-block.** Without an account pool the recorder does not start. A forecast depends on fresh, usable readings.
- **Failure.** Each machine keeps its own bounded history. Recording quota readings makes no model call.
- **Does the server wait?** The forecast does not enable automatic account selection. An explicit request to balance unused quota can move that one conversation using a fresh forecast. In an offline model of one sample account over 30 days, the retained 4,201 readings occupied 1,003,666 bytes. Six local summary builds took 0.008 to 0.019 seconds each, using 0.008 to 0.034 seconds of processor time each. These are sample measurements, not a storage limit. The calculation makes no model calls.
- **Layer and authority.** Each machine keeps its own bounded history. Recording quota readings makes no model call. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps its own bounded history. Recording quota readings makes no model call.
- **External surfaces.** People asking how long the remaining quota might last.
- **Rollback.** To turn off the forecast and stop recording new readings, set subscriptionPool.pacing.enabled to false in the agent’s settings and restart the agent to load the change. Reverting the code alone leaves the forecast enabled for agents that received the new default. The guide keeps its forecast instructions. The stored history has a size limit and can stay in place.
- LIVE: on with the installation

### Seen before

- **Searched:** src/config/ConfigDefaults.ts, src/core/PostUpdateMigrator.ts, src/core/devGatedFeatures.ts, src/core/types.ts, src/data/feature-ladders.json, src/monitoring/QuotaHistoryLedger.ts, src/scaffold/templates.ts
- **Who calls it:** People asking how long the remaining quota might last.
- **Reused:** The forecast does not enable automatic account selection. An explicit request to balance unused quota can move that one conversation using a fresh forecast. In an offline model of one sample account over 30 days, the retained 4,201 readings occupied 1,003,666 bytes. Six local summary builds took 0.008 to 0.019 seconds each, using 0.008 to 0.034 seconds of processor time each. These are sample measurements, not a storage limit. The calculation makes no model calls.
- **Not used:** Without an account pool the recorder does not start. A forecast depends on fresh, usable readings.

### Constitution check

The review checked 113 standards and raised two questions.

- Rule 32. The recorder measures what each computer observes at its own sampling times. Machines may miss different readings and therefore give different estimates. Combining unsynchronized histories could count the same reading twice. The existing local histories keep those differences visible. No forecast controls account selection by itself.
- Judgment Within Floors. A current balance tells us what is left now. It cannot establish how much the account is likely to use before its reset. The existing manual balancing path requires that estimate for a request to use otherwise unused quota. The test now switches the forecast off explicitly to exercise the same refusal. This change leaves the balancing decision and its authorization checks in place.

### Framework generality

Offer quota forecasts by default to agents with an account pool.

## Member: The lease deadline is checked on a fake clock

### Three questions

1. **Harm removed, and how often:** on 29 December 2026 one test case failed by chance in a full test run: it read 136 milliseconds where it demands at least 140. It passed when it was repeated alone; without that repeat the whole run would have been lost.
2. **Smallest change:** one existing case uses a fake clock: still waiting at 149 milliseconds, answered at 150.
3. **Left out on purpose:** the upper limits in the other cases of the file, one second and ten seconds. A very slow computer could still exceed them; that has not been seen, and they are far above what the calls take.

### What is known and what is inferred

- Known: the case no longer measures real time. That a real timer of Node waits as long as asked is not ours to test.

### What changes

- `tests/unit/lease-renew-unreachable-peers.test.ts`: one case on a fake clock instead of a stopwatch.

### 1. Over-block

None. The check is sharper: the old one accepted anything from 140 to 2,000 milliseconds.

### 2. Under-block

A program that waits longer or shorter than its deadline fails the case. A slow computer no longer does.

### 3. Level-of-abstraction fit

In the test. The program waits exactly as long as it should.

### 4. Signal vs authority compliance

None is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

None. The clock is real again after the case, also when it fails.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: this case is red only when the deadline is wrong. Ruled out: a lower limit below 140, which would only make the chance smaller. Guard: with the deadline doubled in the program the case fails.

### 7. Multi-machine posture
machine-local BY DESIGN: Tests only. No agent stores or shares anything.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the case, the program that tells the other computers who is in charge, and every test with the same stopwatch
- **Found:** the call, with its signature, ran before the stopwatch started
- **Differs:** one other test file has the same stopwatch, and it already runs on a fake clock

### Constitution check

One completed run on 29 December 2026 read this text against 113 rules and made one remark. It was right and is corrected in words: the text said the upper limits of the other cases could not be broken, while a very slow computer could still exceed them. The text now says so and says that it has not been seen. The change itself stayed the same.

### Second-pass review

**Reviewer:** **Read by a session that did not write it (another model): PASS.** It read the one changed case and the planted fault. The real clock comes back also when the case fails. The check at 149 milliseconds catches an early answer, the one at 150 demands the answer; with the deadline doubled the second one fails. Its judgement on a smaller change: starting the stopwatch earlier would still leave the upper limit open to a slow computer, so both checks and the cleanup stay. It ran no tests itself.
