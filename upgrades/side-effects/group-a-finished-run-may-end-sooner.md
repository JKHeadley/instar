- **Harm:** Whenever a session of a long unattended run stops, a big model is asked whether it may end there. That happens at every such stop, also when the work is plainly finished. A small and much cheaper model has been answering the same question beside it since the end of November, but its answer was never used: a setting to use it was read and silently turned back into comparison only.
- **Smallest change:** For a stop in a named unattended run the small model is asked first. If it is at least 98 percent sure, in both orders of the question, that the run may end, the big model is not asked.
- **Left out on purpose:** It is off until somebody sets it. The small model can never send a session back to work and never holds one up. All other stops are judged as today. The rules of the big model are unchanged.

# Side-Effects Review — Group: the small model may decide that a finished run may end

**Version / slug:** `group-a-finished-run-may-end-sooner`

**Change class:** capability — ladder: entry: intelligence.jevFirstStopCheck

## Summary of the change

Stage live is no longer clamped to shadow. On a deferred, always judged stop the gateway decides with the usual reviewer as its fallback, and the full outcome of the reviewer is kept. An allow of Jev alone writes rule JEV_ALLOW and leaves the reviewer columns empty.

## Composition

The single member is upgrades/side-effects/a-finished-run-may-end-sooner.md, with its plain record upgrades/side-effects/a-finished-run-may-end-sooner.eli16.md and its release fragment upgrades/next/a-finished-run-may-end-sooner.md.

## Decision-point inventory

The sample held hardly any stop that really came too early. That is why one in 20 of its decisions is also given to the big model, whose answer then counts, and why the first week is read by an independent judge before anybody widens it. One earlier run of this repair was red in the list of planned steps: its new text there was longer than the 400 characters allowed. The text was shortened, nothing else changed, and the run named here is the one after it.

## 1. Over-block

None.

## 2. Under-block

A run that stopped too early could be judged fine by the small model alone, and then the notice about it is missing. In the sample two of 40 were small errors and none was important. The notice that a run stopped although work is left can only come from the big model.

## 3. Level-of-abstraction fit

Simplest sound route: The decision stands in the existing gateway that already asks the small model first at other places. The server only chooses the path.

## Framework generality

The small model may only say the harmless half: yes, this may end. Every doubt, every failure and every no goes to the big model.

## 4. Signal and authority

With the setting on, the small model may decide alone that a run may end, on a stop whose session already has its answer. It can never hold or send back a session. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The one in 50 sample of other stops stays a comparison, also with the setting on. The slots of the big model are taken only when it is really asked.

## 6. External surfaces

No page and no message changes. The record of stops gets its own mark for a decision of the small model. If all places for the big model are taken while the small one is asked, a line says so; before, such a stop was skipped without one.

## 7. Multi-machine posture

Each computer judges the stops of its own sessions.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The setting does what it says, only for the harmless answer and only where nobody waits. From 23 to 26 December 2026 the small model would have settled 23 percent of these stops at 98 percent, and 17 percent at 99. An independent judge found 38 of 40 right at 98 and 28 of 30 at 99.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. At most two short questions to the small model at one stop, and one to the big model.

## Evidence pointers

tests/unit/JevFirstStopCheck.test.ts, tests/unit/jev-first-stop-check-event-link.test.ts, tests/integration/stop-notify-named-run-route.test.ts, tests/e2e/decision-quality-alive.test.ts. From 23 to 26 December 2026 the small model would have settled 23 percent of these stops at 98 percent, and 17 percent at 99. An independent judge found 38 of 40 right at 98 and 28 of 30 at 99.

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

## Second-pass review

**Reviewer:** Increasing Throughput, a separate session, read the patch; Codex Builder Two wrote it. Jev read the meaning and Ladder Operations the code, each on their own: PASS from both on the same patch. On the present base the patch is line for line the same.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is the run named in this record, not this reading.

1. The new path needs three things at once: the session already has its answer, every stop of this run is judged, and the setting says live.
2. The big model is asked at most once per stop, also when the comparison fails in the middle.
3. Its place in the queue is taken only when it is really asked, and given back when its work ends.
4. A decision of the small model is not stored as if the big one had judged, so switching back leaves nothing wrong behind.
5. Limit: the sample held hardly any stop that really came too early. One in 20 goes to both, and the first week is read.
