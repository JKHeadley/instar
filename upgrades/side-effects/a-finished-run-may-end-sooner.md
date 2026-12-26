# The small model may decide that a finished run may end: side effects

**Change class:** capability — ladder: entry: intelligence.jevFirstStopCheck

Tier 1. Runtime file: src/core/JevFirstStopCheck.ts, src/server/routes.ts, src/core/devGatedFeatures.ts, src/data/feature-ladders.json. Test file: tests/unit/JevFirstStopCheck.test.ts, tests/unit/jev-first-stop-check-event-link.test.ts, tests/integration/stop-notify-named-run-route.test.ts, tests/e2e/decision-quality-alive.test.ts.

- **Harm removed.** Whenever a session of a long unattended run stops, a big model is asked whether it may end there. That happens at every such stop, also when the work is plainly finished. A small and much cheaper model has been answering the same question beside it since the end of November, but its answer was never used: a setting to use it was read and silently turned back into comparison only.
- **Smallest change.** For a stop in a named unattended run the small model is asked first. If it is at least 98 percent sure, in both orders of the question, that the run may end, the big model is not asked.
- **Left out on purpose.** It is off until somebody sets it. The small model can never send a session back to work and never holds one up. All other stops are judged as today. The rules of the big model are unchanged.
- **Over-block and under-block.** None. The small model cannot send anybody back to work.
- **Failure.** If the small model fails or has no key, the big model decides as before.
- **Does the server wait?** No. The session has its answer before either model is asked.
- **Layer and authority.** With the setting on, the small model may decide alone that a run may end, on a stop whose session already has its answer. It can never hold or send back a session. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer judges the stops of its own sessions.
- **External surfaces.** No page and no message changes. The record of stops gets its own mark for a decision of the small model. If all places for the big model are taken while the small one is asked, a line says so; before, such a stop was skipped without one.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the stop check, the place in the server that answers it, the record of stops, the notice that a run has ended, and the list of features with stages.
- **Found:** the session has its answer before the check begins, so nothing in this change makes anybody wait.
- **Changed:** the setting is honoured now, and the server asks the small model first on this one path.

## Constitution check

One completed run, 113 standards, five possible points, answered here; the code stays, two sentences were added to the overview.

- **Work stops on its exit test:** this check does not end a run. Whether a run goes on is decided by its own end test before this check begins, and that is unchanged. Here the stop is judged afterwards, for the record and for the notice that work was left. What can be lost is that notice. The overview says so now.
- **Judgment within floors, the threshold:** a run at 97 percent is not lost, it gets the usual reviewer. The stricter value of 99 settled fewer stops and avoided no error.
- **Judgment within floors, one in 20:** right as a limit. The sample held hardly any stop that really came too early, and the overview names it. The first week of real decisions is read one by one on 2 January 2027 by a judge who took no part in building this.
- **Maturation path:** the feature stands in the list of features with stages, with its measures and its bar for all other agents. That bar is unchanged and is not met by this change. This is its first step after comparison: one agent that develops the program, one kind of stop, switched on by hand.
- **Simplest route:** the gateway, the fallback, the one in 20 and the record existed before. The change removes a line that turned the setting back and adds the order of asking on one path. The guard of a run is not touched, see the first point.

## Framework generality

The small model may only say the harmless half: yes, this may end. Every doubt, every failure and every no goes to the big model.
