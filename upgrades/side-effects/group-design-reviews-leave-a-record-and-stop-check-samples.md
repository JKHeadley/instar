# Side-Effects Review — Group: a design review leaves a record that design work can rely on, and the practice stop check asks a model about one turn in fifty

**Version / slug:** `group-design-reviews-leave-a-record-and-stop-check-samples`

**Change class:** correction — corrects: observed: read in the code on 26 December 2026, nothing writes the record that a design session must find before it may use the design model; on 25 December 2026, in the seven days before, the stop check in practice mode asked a model at every turn end, and not one of these answers led to a notice — surface: POST /design/review/runs, which the review program calls and the stop check in practice mode

1. **Harm, one per member:** (1) A design session may use the strongest model only if a record shows that this login really gets answers from it. The part that reads the record is installed, the part that writes it never landed, read in the code on 26 December 2026. So no login can be confirmed and design work stays on the ordinary model. In the seven days before, no design start was refused for this reason, because none was asked for. (2) When an agent ends a turn, a model judges whether the stop was justified. In practice mode this can stop nothing, yet every turn was judged. In the seven days before 25 December 2026 not one of these answers led to a notice, while the calls used capacity that real work needs.
2. **Smallest change:** (1) One route that writes the record, one option in the review program that calls it, and the one step in the written instructions that names the option. (2) In practice mode one random draw decides whether a turn is judged, about one in fifty, and the chance is written into the row. A named unattended run is always judged, because there a notice can be sent.
3. **Left out:** (1) Pages, message checks, new settings and paid model access. Calls of the review program without the new options work as before. The proof with a real design session follows after the installation; until then this is built, not proven in use. (2) The check when it is switched to enforce, agents without the practice judgment, the wording of the check, the fixed-word guards and all settings.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The review program sends its result, the server writes down which model answered for which login, and the written review steps use this one command | group-design-reviews-leave-a-record-and-stop-check-samples.md | upgrades/side-effects/design-reviews-leave-a-record-and-stop-check-samples.eli16.md |
| In practice mode the stop check asks a model about one turn in fifty instead of every turn; a named unattended run is always judged | group-design-reviews-leave-a-record-and-stop-check-samples.md | upgrades/side-effects/design-reviews-leave-a-record-and-stop-check-samples.eli16.md |

The members share src/server/routes.ts, in different routes: one connects a new route, the other changes the answer of the stop check. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was read in the code or counted in the records, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A review whose verdict cannot be read does not confirm the login, although the model did answer; one more review repairs that.
2. **Under-block:** A program that holds the token of the agent could report a review that never happened; the same token already allows starting sessions. Rare faults of the stop check show up more slowly, because fewer turns are judged; rows from before the change carry no chance.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** a recorded answer lets the existing choice of a model take the design model for that login, and every doubt confirms nothing; the stop check gains nothing. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members: they share src/server/routes.ts, but no route and no function. The reader of the review record is unchanged. The copy routine of an earlier step of the update is now shared and behaves as before; an installed copy of the instructions is changed only if its step is exactly the shipped one. Counts over all rows of the stop check must be taken by their chance from now on; the comparison with the second judge runs only on drawn turns.
6. **External surfaces:** two more options in the review program, one more route in the server and one new step in the written review instructions; the log answer of the stop check, which has one more number for turns that were not drawn.
7. **Multi-machine posture:** each computer writes the review record for its own logins and draws for its own turns; nothing is sent to another one.
8. **Rollback cost:** revert the commit, or one member's files. The review record stays and is still read after a revert, because its reader is not part of this change; the changed step in the written instructions of an installed agent stays until the next update of that file. The new column of the stop check is ignored by an older version.

## Framework generality

Every program that can review is asked in the same way, claude-code, codex-cli, gemini-cli and the others that are enabled; only the program that runs the session itself can confirm its login. The stop check is one route for all of them, and the draw does not look at the program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The review record: with the repair all 17,733 cases of the 189 named files pass on a second machine, joined with main; 1 more is switched off in main itself. Without the repair exactly 10 of 16 cases in the three test files fail.
- The stop check: with the repair all 4,143 cases of the 275 named files pass on a second machine, joined with main; 1 more is switched off in main itself. Without the repair exactly 11 of 40 cases in the five test files fail.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

A review of a plan can now open the way to the strongest model, and a check that only takes notes leaves more of the model allowance for real work.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. A recorded review asks each reviewer once; when the plan or a limit refuses the design model, the reviewer of the session itself asks the ordinary model once. The update changes a copy of the instructions once. The stop check asks less often than before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, both runs completed; every point is answered in the member's record: one run for the review record, six possible points, one repaired in the change, one unclear sentence corrected, the others answered in the record, one run for the stop check, one possible point, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A design review can be recorded

- **Harm:** A design session may use the strongest model only if a record shows that this login really gets answers from it. The program part that reads this record is installed. The part that writes it was never landed, read in the code on 26 December 2026. So no login can be confirmed and design work stays on the ordinary model. In the seven days before, no design start was refused for this reason, because none was asked for.
- **Smallest change:** One route that writes the record, one option in the review program that calls it, and the one step in the written instructions that names the option. The first two come from an earlier finished piece that was never landed; everything else in that piece stays out.
- **Left out on purpose:** No page, no message check, no new setting and no paid model access. Calls of the review program without the new options work as before.

### Summary of the change

POST /design/review/runs validates a report against closed lists, resolves the running session, compares framework and login home, checks path and fingerprint of the document and appends one row to design-review-runs.jsonl. cross-model-review.mjs --all --record is its only caller; step 2 of spec-converge names it, and migrateRecordedDesignReview replaces only the exact shipped step (by hash) in installed copies.

### Decision-point inventory

One command now asks every enabled reviewer, also Grok and Antigravity where they are installed; the metered interface is never called by it. The text is not searched for secrets before it goes to the reviewers, as in every review today. If the server is away nothing is kept for a later try; the answers stay on the screen. A model name entered by hand that the program does not know makes the server refuse the whole report. The server does not ask the model itself; it trusts the signed-in review program that an answer came. The first record comes from the proof after installation, which has a named owner.

### 1. Over-block

An answer whose verdict cannot be read counts as a failed call and does not confirm the login, although the model did answer. A second review repairs that.

### 2. Under-block

A program that holds the agent token could report a review that never happened. The same token already allows starting sessions.

### 3. Level-of-abstraction fit

Simplest sound route: The server writes the record, because it alone knows which login a session has.

### Framework generality

All agent programs can review. Only the program that runs the session itself can confirm its login.

### 4. Signal and authority

A recorded answer lets the existing routing choose the design model for that login. Every doubt confirms nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The step replaced here was changed by no other migration of an installed agent; the older one that adds the disclosure line finds its line still there. The copy routine of an earlier migration is now shared and behaves as before. The reader of the record is unchanged. The last clear attempt of a login counts. Only the answer that the plan does not include the model takes a confirmation back; a reached limit, a timeout or a failed call changes nothing. Ordinary reviews of one family are untouched.

### 6. External surfaces

No page and no message changes. The review program has two options more, the server one route more, and one step of the review instructions is new.

### 7. Multi-machine posture

Each computer writes its own record for its own logins. Nothing is sent to another one.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The record that design work looks for can now exist. Read on 26 December 2026: nothing on the main version writes the record. In the seven days before, no design start was refused because of the missing record. The proof with a real design session follows after installation; until then this is built, not proven in use.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop. The migration changes a copy once. One line is written for each recorded review; repeats of the same run write nothing.

### Evidence pointers

tests/unit/spec-converge-recorded-review.test.ts, tests/integration/design-review-driver.test.ts, tests/integration/design-review-routes.test.ts, tests/e2e/design-routing-spawn-lifecycle.test.ts, tests/unit/designReviewRun.test.ts, tests/unit/designReviewRecord.test.ts, tests/unit/capabilities-discoverability.test.ts. Read on 26 December 2026: nothing on the main version writes the record. In the seven days before, no design start was refused because of the missing record. The proof with a real design session follows after installation; until then this is built, not proven in use.

### Seen before

- **Searched:** the approved design standard, what of it has landed, open and old branches, and every reader of the record.
- **Found:** the writing part was finished on 17 November 2026 on a branch and never landed. It would have written a run of an unknown session as proof for the default login.
- **Changed:** taken over in its smallest form; a run is accepted only from a running session under its own login.

### Constitution check

One completed run, 112 standards, six possible points, answered here. One was right and is repaired in this change; one came from an unclear sentence, which is corrected.

- **Verify the State, Not Its Symbol.** The program that reports is the one that made the call; it is signed in with the agent token, and that token already allows starting sessions on any login. The server checks what it can see itself: the running session, its login folder, the document and its fingerprint. A wrong report could at worst start a design session on a model that then refuses. Asking the model a second time from the server would double every review.
- **Judgment Within Floors (readable verdict).** A review without a verdict that can be read is a failed review. The cost is one more review; nothing is taken away from the login.
- **Judgment Within Floors (last attempt).** The sentence was unclear. Only the answer that the plan does not include the model takes a confirmation back. That is a statement about the login, not about the document. Limits, timeouts and failed calls change nothing.
- **Judgment Within Floors (one fallback).** The fallback exists so that the person still gets a review when the design model is refused. It has two candidates, so one fallback is all there is. A failed call can be repeated by running the review again.
- **No Manual Work.** This point was right and changed the code. The written review steps now use the option themselves, and installed agents get the step with the update.
- **No Deferrals.** The written steps are now part of this change. The live proof after installation has a named owner, the session that looks after the design standard. The record says built, not proven in use.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and did not write the code. One Decision Card, which looks after the design standard, read the meaning and wanted no change. The package reader reads it independently.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is the run named in this record, not this reading.

1. The login is taken from the server record of the running session. An unknown session, another agent program or another login folder is refused before anything is written.
2. Another reviewer keeps its model and its verdict in the record, but its attempt at the design model never confirms the login of the session.
3. Only an answer with a clear verdict from the model that was asked counts. A refusal is stored as a refusal and one ordinary fallback follows; the fallback confirms nothing for the design model.
4. The document is read from the file that was checked. If it changed during the review, nothing is written.
5. The same run number is written once.
6. Checked against a real running session: its number, its program, its login folder and its account are all present where the program reads them.
7. The review steps name one command. The answers count for the review even if no record could be written, and the step says so.
8. An installed copy is changed only if its step is exactly the shipped one. A changed step, a linked folder or a learned skill stays as it is and is named in the report. The new review program is put in place before the step that needs it.
9. All reviewers run side by side with two minutes each, and at most one ordinary second try follows, so the one command stays within the time a session may wait.
10. Limits, all named in this record: an unreadable verdict confirms nothing although the model answered; the server trusts the signed-in review program; the proof with a real design session follows after installation.

Tier 1. Runtime file: skills/spec-converge/SKILL.md, src/core/PostUpdateMigrator.ts, skills/spec-converge/scripts/cross-model-review.mjs, src/server/designReviewRoutes.ts, src/core/designReviewRun.ts, src/core/designReviewRecord.ts, src/core/crossModelReviewer.ts, src/server/routes.ts, src/server/CapabilityIndex.ts, src/data/state-coherence-registry.json. Test file: tests/unit/spec-converge-recorded-review.test.ts, tests/integration/design-review-driver.test.ts, tests/integration/design-review-routes.test.ts, tests/e2e/design-routing-spawn-lifecycle.test.ts, tests/unit/designReviewRun.test.ts, tests/unit/designReviewRecord.test.ts, tests/unit/capabilities-discoverability.test.ts.

- **Harm removed.** A design session may use the strongest model only if a record shows that this login really gets answers from it. The program part that reads this record is installed. The part that writes it was never landed, read in the code on 26 December 2026. So no login can be confirmed and design work stays on the ordinary model. In the seven days before, no design start was refused for this reason, because none was asked for.
- **Smallest change.** One route that writes the record, one option in the review program that calls it, and the one step in the written instructions that names the option. The first two come from an earlier finished piece that was never landed; everything else in that piece stays out.
- **Left out on purpose.** No page, no message check, no new setting and no paid model access. Calls of the review program without the new options work as before.
- **Over-block and under-block.** An agent with its own wording of the step is not changed; the update names it in its report. A review is not recorded if its session has ended meanwhile or if the design lies in the agent state folder. The message says so, and the answers are still shown.
- **Failure.** Without a record everything stays as before: design work runs on the ordinary model.
- **Does the server wait?** Only somebody who asks for a review with all reviewers waits for them.
- **Layer and authority.** A recorded answer lets the existing routing choose the design model for that login. Every doubt confirms nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer writes its own record for its own logins. Nothing is sent to another one.
- **External surfaces.** No page and no message changes. The review program has two options more, the server one route more, and one step of the review instructions is new.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the approved design standard, what of it has landed, open and old branches, and every reader of the record.
- **Found:** the writing part was finished on 17 November 2026 on a branch and never landed. It would have written a run of an unknown session as proof for the default login.
- **Changed:** taken over in its smallest form; a run is accepted only from a running session under its own login.

### Constitution check

One completed run, 112 standards, six possible points, answered here. One was right and is repaired in this change; one came from an unclear sentence, which is corrected.

- **Verify the State, Not Its Symbol.** The program that reports is the one that made the call; it is signed in with the agent token, and that token already allows starting sessions on any login. The server checks what it can see itself: the running session, its login folder, the document and its fingerprint. A wrong report could at worst start a design session on a model that then refuses. Asking the model a second time from the server would double every review.
- **Judgment Within Floors (readable verdict).** A review without a verdict that can be read is a failed review. The cost is one more review; nothing is taken away from the login.
- **Judgment Within Floors (last attempt).** The sentence was unclear. Only the answer that the plan does not include the model takes a confirmation back. That is a statement about the login, not about the document. Limits, timeouts and failed calls change nothing.
- **Judgment Within Floors (one fallback).** The fallback exists so that the person still gets a review when the design model is refused. It has two candidates, so one fallback is all there is. A failed call can be repeated by running the review again.
- **No Manual Work.** This point was right and changed the code. The written review steps now use the option themselves, and installed agents get the step with the update.
- **No Deferrals.** The written steps are now part of this change. The live proof after installation has a named owner, the session that looks after the design standard. The record says built, not proven in use.

### Framework generality

All agent programs can review. Only the program that runs the session itself can confirm its login.

## Member: The practice stop check judges a sample

- **Harm:** When an agent ends a turn, a model judges whether the stop was justified. In practice mode this judgment can stop nothing; it is only written down. Yet every single turn was judged. Read on 25 December 2026: in the seven days before, none of these judgments led to a notice, while the model calls used up capacity that real work needs.
- **Smallest change:** In practice mode one random draw decides whether a turn is judged, about one in fifty. The chance is written into the row. A named unattended run is always judged, because there a notice can be sent.
- **Left out on purpose:** When the check is switched to enforce, nothing changes. Agents that do not run the practice judgment stay as they are. The wording of the check, the fixed-word guards, and all settings stay as they are.

### Summary of the change

decideShadowSampling runs once for each turn in deferred shadow mode, before the replay lookup. always for autonomous sessions with a topic and a live run goal, else Math.random() < 1/50. Not drawn: allow with shortCircuit shadow-sample, no provider call, no row, no observer. The chance is stored in shadow_chance.

### Decision-point inventory

Rows from before the change have no chance; they were all judged. Counts across the day of the change must keep the two apart.

### 1. Over-block

None. Practice mode allows every stop.

### 2. Under-block

Rare faults of the check show up more slowly, because fewer turns are judged. Named unattended runs are not affected.

### 3. Level-of-abstraction fit

Simplest sound route: The draw stands at the one place where the server decides to ask the model.

### Framework generality

A judgment that can stop nothing is a measurement, and a measurement can be a sample.

### 4. Signal and authority

In practice mode fewer turns are judged; no decision that acts changes. Enforce and named unattended runs are judged at every turn. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Shares over all rows are wrong from now on, because live named runs are always judged: count per shadow_chance or weight by it. The comparison with the second judge reads the chance through the event number. The comparison with the second judge runs only on drawn turns. The replay of equal turns stays; a replayed turn has been drawn itself. The limit for calls at the same time is asked after the draw. The daily totals fall to the drawn turns.

### 6. External surfaces

No page and no message changes. The log answer of the check has one more number, notSampled.

### 7. Multi-machine posture

Each computer draws for its own turns. Nothing is sent to another one.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A check that only takes notes now takes a sample; where it can act, it judges every turn. Read on 25 December 2026 for the seven days before: every turn end in practice mode was judged by a model, and no notice was sent. The saving in daily use is measured after installation, not claimed here.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop. The new counter lives in memory like the one beside it.

### Evidence pointers

tests/integration/stop-gate-shadow-deferred-budget.test.ts, tests/integration/stop-notify-named-run-route.test.ts, tests/e2e/stop-gate-time-budget-lifecycle.test.ts, tests/unit/stop-gate-shadow-sampling.test.ts, tests/unit/stop-gate-fail-open-rows.test.ts, tests/unit/stop-notifier-wiring.test.ts, tests/unit/stop-gate-shadow-replay.test.ts. Read on 25 December 2026 for the seven days before: every turn end in practice mode was judged by a model, and no notice was sent. The saving in daily use is measured after installation, not claimed here.

### Seen before

- **Searched:** every place that reads the rows of the stop check, and every condition under which a notice can be sent in practice mode.
- **Found:** a notice needs an unattended session, its conversation and a run with a stated goal, all three. All are known before the model is asked.
- **Changed:** one draw before the model call, one new column for the chance, one counter for turns that were not drawn.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Judgment Within Floors (the rate of one in fifty).** The rate is a choice, not a finding. It was picked by the session that measures the value of this check, because the sample stays large enough to compare it from week to week. It is written into every row, so a different rate later does not spoil the counts made before. A rate that adapts to unusual stops would need a judgment about which stop is unusual, and that judgment is the model call this change saves. The one case where the check can act, a named unattended run, is judged every time.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and did not write the code. Three earlier versions were sent back. The package reader reads it independently.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is the run named in this record, not this reading.

1. The draw happens once for each turn and only where the answer to the agent is already fixed: practice mode with the deferred judgment.
2. It stands before the lookup of equal turns. So every written row had the same chance, also a repeated one, and says so.
3. A named unattended run is decided by the same three facts the notice needs, read before the model is asked. The draw is not even asked there.
4. A turn that is not drawn makes no model call, writes no row and starts no comparison with the second judge. It is counted.
5. Enforce and agents without the deferred judgment take the old path; a test for each has a draw that says no and is judged all the same.
6. The new column is added to an old file at start; an older version names its columns and is not disturbed by one more.
7. Limit: rows from before the change carry no chance. The record says so.

Tier 1. Runtime file: src/server/routes.ts, src/server/stopGateShadowSampling.ts, src/core/StopGateDb.ts, src/server/AgentServer.ts. Test file: tests/integration/stop-gate-shadow-deferred-budget.test.ts, tests/integration/stop-notify-named-run-route.test.ts, tests/e2e/stop-gate-time-budget-lifecycle.test.ts, tests/unit/stop-gate-shadow-sampling.test.ts, tests/unit/stop-gate-fail-open-rows.test.ts, tests/unit/stop-notifier-wiring.test.ts, tests/unit/stop-gate-shadow-replay.test.ts.

- **Harm removed.** When an agent ends a turn, a model judges whether the stop was justified. In practice mode this judgment can stop nothing; it is only written down. Yet every single turn was judged. Read on 25 December 2026: in the seven days before, none of these judgments led to a notice, while the model calls used up capacity that real work needs.
- **Smallest change.** In practice mode one random draw decides whether a turn is judged, about one in fifty. The chance is written into the row. A named unattended run is always judged, because there a notice can be sent.
- **Left out on purpose.** When the check is switched to enforce, nothing changes. Agents that do not run the practice judgment stay as they are. The wording of the check, the fixed-word guards, and all settings stay as they are.
- **Over-block and under-block.** Nothing is stopped that was not stopped before. In practice mode nothing is stopped at all.
- **Failure.** If the draw is lost or wrong, at worst too many or too few turns are written down. The answer to the agent is the same: allowed.
- **Does the server wait?** No. A turn that is not drawn is answered sooner than before.
- **Layer and authority.** In practice mode fewer turns are judged; no decision that acts changes. Enforce and named unattended runs are judged at every turn. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer draws for its own turns. Nothing is sent to another one.
- **External surfaces.** No page and no message changes. The log answer of the check has one more number, notSampled.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that reads the rows of the stop check, and every condition under which a notice can be sent in practice mode.
- **Found:** a notice needs an unattended session, its conversation and a run with a stated goal, all three. All are known before the model is asked.
- **Changed:** one draw before the model call, one new column for the chance, one counter for turns that were not drawn.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Judgment Within Floors (the rate of one in fifty).** The rate is a choice, not a finding. It was picked by the session that measures the value of this check, because the sample stays large enough to compare it from week to week. It is written into every row, so a different rate later does not spoil the counts made before. A rate that adapts to unusual stops would need a judgment about which stop is unusual, and that judgment is the model call this change saves. The one case where the check can act, a named unattended run, is judged every time.

### Framework generality

A judgment that can stop nothing is a measurement, and a measurement can be a sample.
