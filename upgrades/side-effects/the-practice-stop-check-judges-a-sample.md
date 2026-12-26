# The stop check in practice mode judges a sample instead of every turn: side effects

**Change class:** correction — corrects: observed: on 25 December 2026, in the seven days before, the stop check in practice mode asked a model at every turn end, and not one of these answers led to a notice. — surface: in practice mode one turn in fifty is judged; a named unattended run is always judged.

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

## Seen before

- **Searched:** every place that reads the rows of the stop check, and every condition under which a notice can be sent in practice mode.
- **Found:** a notice needs an unattended session, its conversation and a run with a stated goal, all three. All are known before the model is asked.
- **Changed:** one draw before the model call, one new column for the chance, one counter for turns that were not drawn.

## Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Judgment Within Floors (the rate of one in fifty).** The rate is a choice, not a finding. It was picked by the session that measures the value of this check, because the sample stays large enough to compare it from week to week. It is written into every row, so a different rate later does not spoil the counts made before. A rate that adapts to unusual stops would need a judgment about which stop is unusual, and that judgment is the model call this change saves. The one case where the check can act, a named unattended run, is judged every time.

## Framework generality

A judgment that can stop nothing is a measurement, and a measurement can be a sample.
