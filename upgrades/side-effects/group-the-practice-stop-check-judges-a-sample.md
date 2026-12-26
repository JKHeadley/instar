- **Harm:** When an agent ends a turn, a model judges whether the stop was justified. In practice mode this judgment can stop nothing; it is only written down. Yet every single turn was judged. Read on 25 December 2026: in the seven days before, none of these judgments led to a notice, while the model calls used up capacity that real work needs.
- **Smallest change:** In practice mode one random draw decides whether a turn is judged, about one in fifty. The chance is written into the row. A named unattended run is always judged, because there a notice can be sent.
- **Left out on purpose:** When the check is switched to enforce, nothing changes. Agents that do not run the practice judgment stay as they are. The wording of the check, the fixed-word guards, and all settings stay as they are.

# Side-Effects Review — Group: the stop check in practice mode judges a sample instead of every turn

**Version / slug:** `group-the-practice-stop-check-judges-a-sample`

**Change class:** correction — corrects: observed: on 25 December 2026, in the seven days before, the stop check in practice mode asked a model at every turn end, and not one of these answers led to a notice. — surface: in practice mode one turn in fifty is judged; a named unattended run is always judged.

## Summary of the change

decideShadowSampling runs once for each turn in deferred shadow mode, before the replay lookup. always for autonomous sessions with a topic and a live run goal, else Math.random() < 1/50. Not drawn: allow with shortCircuit shadow-sample, no provider call, no row, no observer. The chance is stored in shadow_chance.

## Composition

The single member is upgrades/side-effects/the-practice-stop-check-judges-a-sample.md, with its plain record upgrades/side-effects/the-practice-stop-check-judges-a-sample.eli16.md and its release fragment upgrades/next/the-practice-stop-check-judges-a-sample.md.

## Decision-point inventory

Rows from before the change have no chance; they were all judged. Counts across the day of the change must keep the two apart.

## 1. Over-block

None. Practice mode allows every stop.

## 2. Under-block

Rare faults of the check show up more slowly, because fewer turns are judged. Named unattended runs are not affected.

## 3. Level-of-abstraction fit

Simplest sound route: The draw stands at the one place where the server decides to ask the model.

## Framework generality

A judgment that can stop nothing is a measurement, and a measurement can be a sample.

## 4. Signal and authority

In practice mode fewer turns are judged; no decision that acts changes. Enforce and named unattended runs are judged at every turn. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Shares over all rows are wrong from now on, because live named runs are always judged: count per shadow_chance or weight by it. The comparison with the second judge reads the chance through the event number. The comparison with the second judge runs only on drawn turns. The replay of equal turns stays; a replayed turn has been drawn itself. The limit for calls at the same time is asked after the draw. The daily totals fall to the drawn turns.

## 6. External surfaces

No page and no message changes. The log answer of the check has one more number, notSampled.

## 7. Multi-machine posture

Each computer draws for its own turns. Nothing is sent to another one.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A check that only takes notes now takes a sample; where it can act, it judges every turn. Read on 25 December 2026 for the seven days before: every turn end in practice mode was judged by a model, and no notice was sent. The saving in daily use is measured after installation, not claimed here.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop. The new counter lives in memory like the one beside it.

## Evidence pointers

tests/integration/stop-gate-shadow-deferred-budget.test.ts, tests/integration/stop-notify-named-run-route.test.ts, tests/e2e/stop-gate-time-budget-lifecycle.test.ts, tests/unit/stop-gate-shadow-sampling.test.ts, tests/unit/stop-gate-fail-open-rows.test.ts, tests/unit/stop-notifier-wiring.test.ts, tests/unit/stop-gate-shadow-replay.test.ts. Read on 25 December 2026 for the seven days before: every turn end in practice mode was judged by a model, and no notice was sent. The saving in daily use is measured after installation, not claimed here.

## Seen before

- **Searched:** every place that reads the rows of the stop check, and every condition under which a notice can be sent in practice mode.
- **Found:** a notice needs an unattended session, its conversation and a run with a stated goal, all three. All are known before the model is asked.
- **Changed:** one draw before the model call, one new column for the chance, one counter for turns that were not drawn.

## Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Judgment Within Floors (the rate of one in fifty).** The rate is a choice, not a finding. It was picked by the session that measures the value of this check, because the sample stays large enough to compare it from week to week. It is written into every row, so a different rate later does not spoil the counts made before. A rate that adapts to unusual stops would need a judgment about which stop is unusual, and that judgment is the model call this change saves. The one case where the check can act, a named unattended run, is judged every time.

## Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and did not write the code. Three earlier versions were sent back. The package reader reads it independently.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is the run named in this record, not this reading.

1. The draw happens once for each turn and only where the answer to the agent is already fixed: practice mode with the deferred judgment.
2. It stands before the lookup of equal turns. So every written row had the same chance, also a repeated one, and says so.
3. A named unattended run is decided by the same three facts the notice needs, read before the model is asked. The draw is not even asked there.
4. A turn that is not drawn makes no model call, writes no row and starts no comparison with the second judge. It is counted.
5. Enforce and agents without the deferred judgment take the old path; a test for each has a draw that says no and is judged all the same.
6. The new column is added to an old file at start; an older version names its columns and is not disturbed by one more.
7. Limit: rows from before the change carry no chance. The record says so.
