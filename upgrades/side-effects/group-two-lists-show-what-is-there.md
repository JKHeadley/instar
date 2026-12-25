# Side-Effects Review — Group: two lists show what is really there

**Version / slug:** `group-two-lists-show-what-is-there`

**Change class:** correction — corrects: observed: on 25 December 2026 a machine that was restored from another one listed promises of that machine twice, most of them without any difference; on 25 December 2026 the overview of newer features showed required message receipts as waiting to go to everyone, although the code treats a missing setting as on — surface: the list of promises over all machines and one entry of the overview of newer features

1. **Harm, one per member:** (1) A machine that was once restored from another one keeps copies of that machine’s promises, and the list over all machines showed such a promise twice. On 25 December 2026 there were many such pairs, nearly all equal in every field. (2) The overview of newer features said that required message receipts run on development agents only and wait to go to everyone. They have been on for every agent since their release, so reviews spend decisions on a move that has already happened. One case is proven; 38 similar entries were read and are right as they are.
2. **Smallest change:** (1) The list leaves out our restored copy if the row published by its own machine is there and every stored field is equal. (2) One existing field on one entry of the list, and one test case that ties it to the code.
3. **Left out:** (1) every stored record, the pairs that differ in some field, promises with the same number from different machines, where an action is sent, and the routes. (2) every behaviour, setting and threshold, and new fields.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Any difference between the two records keeps both visible; nothing is deleted | group-two-lists-show-what-is-there.md | upgrades/side-effects/two-lists-show-what-is-there.eli16.md |
| One entry of a list; no behaviour, setting or threshold changes | group-two-lists-show-what-is-there.md | upgrades/side-effects/two-lists-show-what-is-there.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A restored copy is left out only if the original of the other machine is in the same list and equal in every field.
2. **Under-block:** Two records that differ in any field are still both shown. The list still holds each entry by hand; the new test ties only this one to the code.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. 
6. **External surfaces:** the list of promises over all machines and its counts; one value in the overview of newer features.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

Both changes are entries of lists and do not depend on the program that runs in a session: claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The restored promise: without the repair 36 of 39 cases of the test file pass and exactly the three planned ones fail; with it all 773 cases of the 27 named files pass (719 unit, 28 integration, 26 end to end), none skipped.
- The entry of the overview: without the repair 52 of 53 cases of the test file pass and exactly the planned one fails; with it all 561 cases of the 26 files that name the overview pass (538 unit, 12 integration, 11 end to end), none skipped.

## 6b. Operator-surface quality

No more exact doubles in the list of promises, and one other value in the overview of newer features. No new button.

## 6c. Delight the user

An exact double of a promise is shown once, and the overview of newer features shows one correct value.

No visible change: no rendered screen has new words or another form.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Two lists show the truth.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, two runs, both completed; every point is answered in the member's record: one for the restored promise, one for the entry of the overview.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A promise restored from another machine is shown once

- **Harm:** a machine that was once restored from another one keeps copies of that machine's promises. The list over all machines shows such a promise twice. On the real list of 25 December 2026 there were many such pairs, nearly all equal in every field, and some of them appeared on the Promises page.
- **Smallest change:** the list leaves out our restored copy if the row published by its own machine is there and every stored field is equal.
- **Left out on purpose:** every stored record, the nine pairs that differ in some field, promises with the same number from different machines, where an action is sent, and the routes.

### Summary of the change

mergeCommitmentViews leaves out an own row whose origin is another machine when that origin's published row is present and every stored field is equal (sameStoredFields, a deep comparison over all fields of both). The published row is untouched. resolveBareId is unchanged. Tier 1.

### Decision-point inventory

None. Where an action goes is decided by resolveBareId, as before.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

Nine pairs that differ in some field are still shown twice. One of them differs only because a text that looked like a secret was blacked out on the way.

### 3. Level-of-abstraction fit

Simplest sound route: the merge, because every reader of the common list goes through it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Promises are stored in the same way for every framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

With one row left, resolveBareId returns the same published row it chose from two. The old case of #3522 now expects one row for an exact copy; its other assertions on the origin stay, and the case without the own machine id moved to the new case with differing records. One number moves: the count of active promises on the Promises page gets a little smaller, because some verified promises were counted twice. The button to reopen is offered only on rows of our own store; none of the exact copies offered it, and the server refuses it for a promise of another machine.

### 6. External surfaces

Fewer rows in the list over all machines, on the Promises page and on the phone. No new route and no new field.

### 7. Multi-machine posture

This is about the view over several machines. The row of the machine that made the promise stays, with its age and its publisher. If that machine has published nothing, our copy stays. Nothing is written or sent.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An exact copy is shown once, and every difference stays visible. On the real list of 25 December 2026 the change leaves out every exact copy. A few entries still appear twice on the Promises page, because their records differ. The number of pending promises does not change, and every pair sends an action to the same machine as before. One merge of this list takes about five milliseconds more processor time than before (median of repeated runs in memory).

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change only reads. Nothing repeats by itself.

### Evidence pointers

tests/unit/CommitmentsSync.test.ts. On the real list of 25 December 2026 the change leaves out every exact copy. A few entries still appear twice on the Promises page, because their records differ. The number of pending promises does not change, and every pair sends an action to the same machine as before. One merge of this list takes about five milliseconds more processor time than before (median of repeated runs in memory).

### Seen before

- **Searched:** the merge, both places that call it, every reader of the merged rows, the history of the file, open changes and changes not yet landed.
- **Found:** #3522 already sends an action on such a pair to the machine that made the promise. Its test wrote down that two rows are shown; its record gives no reason for wanting two.
- **Differs:** #3522 repaired where an action goes. The double row in the list stayed.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Live proof before done.** Right that the Promises page and the phone have not been observed with this change yet. This record says so: the numbers come from the changed code run in memory on the real list of 25 December 2026. The live page can be looked at only after an installation, and nothing here claims it already.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change. It read the code and the two callers in the routes on 25 December 2026.

**Verdict:** CODE PASS. Our own row goes only when its origin itself published the same record with every field equal; a copy held by a third machine, or a missing origin, keeps it. Actions go where they went before, because the routing already chose the row of the origin. The old case of #3522 was changed on purpose, and its other assertion lives on in the new case.

**Its point:** say in the record that one number moves, and why. Done in this record.

**Second reader:** Increasing Throughput, which did not write the change either. It holds; it asked for the time of the merge before and after, which is named in this record.

Tier 1. Runtime file: src/core/CommitmentsSync.ts. Test file: tests/unit/CommitmentsSync.test.ts.

- **Harm removed.** A machine that was once restored from another one keeps copies of that machine's promises. The list over all machines shows such a promise twice. On the real list of 25 December 2026 there were many such pairs, nearly all equal in every field, and some of them appeared on the Promises page.
- **Smallest change.** The list leaves out our restored copy if the row published by its own machine is there and every stored field is equal.
- **Left out on purpose.** Every stored record, the nine pairs that differ in some field, promises with the same number from different machines, where an action is sent, and the routes.
- **Over-block and under-block.** An exact copy is hidden from the list. It stays in the store, and its original is shown.
- **Failure.** If the two records cannot be shown to be equal, both stay visible.
- **Does the server wait?** No new waiting. The comparison runs in memory on lists that are already loaded.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about the view over several machines. The row of the machine that made the promise stays, with its age and its publisher. If that machine has published nothing, our copy stays. Nothing is written or sent.
- **External surfaces.** Fewer rows in the list over all machines, on the Promises page and on the phone. No new route and no new field.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the merge, both places that call it, every reader of the merged rows, the history of the file, open changes and changes not yet landed.
- **Found:** #3522 already sends an action on such a pair to the machine that made the promise. Its test wrote down that two rows are shown; its record gives no reason for wanting two.
- **Differs:** #3522 repaired where an action goes. The double row in the list stayed.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Live proof before done.** Right that the Promises page and the phone have not been observed with this change yet. This record says so: the numbers come from the changed code run in memory on the real list of 25 December 2026. The live page can be looked at only after an installation, and nothing here claims it already.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Promises are stored in the same way for every framework.

## Member: The feature overview shows required receipts as on for every agent

**Date:** 2026-12-25
**Author:** Echo
**Second-pass reviewer:** Echo's session for ladder operations

### Summary of the change

Tier 1. One `shippedOn` field on the `threadline.requiredAck` entry of `src/data/feature-ladders.json`, one test case in `tests/unit/MaturationLadder.test.ts`, and the release note. The ladder works out a rung from the saved defaults and the development-agent gate. This feature has no saved default, because `resolveRequiredAckEnabled` treats a missing setting as on, so the ladder read `dev-agent-live` for something every agent runs.

- **Harm removed.** Maturation reviews spend decisions, and nearly a build, on a move that has already happened. One case is proven.
- **Smallest change.** One field that exists and is used by four other entries.
- **Left out on purpose.** No behaviour, setting, threshold or new field changes.

### Decision-point inventory

- `deriveLadderRung` for this one entry: pass-through. Its existing rule for `shippedOn` now applies. The function is unchanged.

### 1. Over-block

No block or allow surface.

### 1b. Simplest robust route

simplestRobustRoute: this is that route. A rule that finds default-on switches in the code by itself would have to understand every way a setting is read; it is not built.

### 2. Under-block

A machine that switches the feature off still reads `fleet`, because the rung describes what ships. That is the documented meaning of `shippedOn`. If the code default is ever turned off, the new test fails and the field has to go.

The 38 other default-on ladder entries the review named were read in the code. None got the field:

- **Off when the setting is missing:** needsYou.ownerAdmission, multiMachine.messageSessionGeneration, contextBudget.deltaHook, contextBudget.sentinel, contextBudget.backfill, monitoring.contextWedgeSentinel.autoRecovery, monitoring.sentinelTelegramEscalation, multiMachine.sessionPool.stage, multiMachine.jobDefinitionSync, sessions.dynamicMcp, monitoring.collaborationRedrive, monitoring.principalCoherence, monitoring.localVerify.changeCausedMarks, local-verify-named-flake-retry, local-verify-peer-works-through-restart, projectMomentum, projectMomentum.purposeReview, trustJourney.prDescriptionCard.
- **Decided by the development-agent gate:** scheduler.jobModeInstructions, multiMachine.pollFollowsLease, subscriptionPool.codexDeviceLimit, monitoring.processFootprintMonitor, monitoring.growthAnalyst.darkFlagInventory, workBoard.asks, projectApps.builtin, projectApps.custom, toneGate.siblingReach, monitoring.localVerify.selfHeal, userIntentAlignment.enabled, frontier-design-review.
- **On in code, but only where a parent gate or list opens it:** workBoard.agentWorkCards (the board is gated), recommendedServices.email (only for agents on the proving list).
- **On in code, but in practice mode:** commitments.autoExpiry, monitoring.codexArmSessionSweeper, subscriptionPool.proactiveSwap.antiThrash, machineMaintenance.wedgeRestart.
- **No switch found in the code:** meetingTranscript, projections.calibration.

### 3. Level-of-abstraction fit

The registry is where a fact about what ships is recorded, and the field was made for this.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md this is a label that a review reads. It blocks nothing.

### 4b. Judgment-point check

None added.

### 5. Interactions

At rung `fleet` the entry has no next rung, so the review stops proposing a move. The metrics stay and are still read as the bar the feature crossed.

### 6. External surfaces

The ladder route and the dashboard view of it show the new rung. No other surface.

### 6b. Operator-surface quality

The view is unchanged except for one correct value.

### 6c. Delight the user

Unchanged.

### 7. Multi-machine posture

The registry ships with the package, so every machine shows the new rung after its own update. Nothing is stored or replicated.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Framework generality

The entry is about messages between agents and holds for claude-code, codex-cli and gemini-cli sessions alike.

### Seen before

- **Searched:** the history of the field in the registry and the open pull requests that name this feature or the registry, on 2026-12-25.
- **Found:** #4878 (2026-12-20), #4950 (2026-12-22) and #4987 (2026-12-23) set the same field when they turned a feature on. No open pull request names this one.
- **Differs:** those moved a feature. This one was already on since its release, and only its label was missing.

### Class-Closure Declaration

unbounded-self-action: n/a, no loop, timer or retry is added.

### Constitution check

One completed run on 25 December 2026, 112 standards, one possible finding.

- **"Judgment Within Floors":** it asks why the entry's fixed limits (7 days, 3 firings, 5% errors) are right. They stood there before and are not touched. At rung `fleet` there is no next move for them to hold back.

### Tests

One new case in `tests/unit/MaturationLadder.test.ts`. It fails without the registry line, because the entry then has no `shippedOn` field and reads `dark` with an empty configuration.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. It passed the code by reading on 25 December 2026 and ran no test. It confirmed that commitments.autoExpiry and workBoard.agentWorkCards are on in the code and grouped rightly, and found no other entry wrongly left out. For twelve entries its search showed nothing, so for those the author's reading stands alone.
