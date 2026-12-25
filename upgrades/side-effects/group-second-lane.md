# Side-Effects Review — A Second Test Machine May Work Beside the First

**Version / slug:** `group-second-lane`
**Change class:** capability — ladder: dark: monitoring.localVerify.routineMainDispatch.secondLaneMachineId

## What this change holds

Harm. While one ordinary change is tested, the coordinator hands out no other. When changes queue, a second machine can only replace the first and never help it; read in the code and seen on 25 December 2026, when the Studio ran a change and the M5 stood idle for those 24 minutes.
Smallest change. With one new setting a named machine takes one change beside the preferred one, if the two are independent by the existing rule. Its green lands only between two runs of the preferred machine. Without the setting nothing changes.
Left out. No second untested combination on main, no wider rule for "independent", no automatic switch by queue length, no new page or route.

## Decision points

Two, both only with the setting. **May this change run beside the other?** Only if it shares no file with it and with the next two waiting ones, and touches nothing that all tests use; an unreadable or possibly cut list means no. **May this green land now?** Only while no other ordinary change runs or is being handed out, and no other green from the last 20 minutes is still to land. While main is red the question is not asked: a repair lands as today. The hand-off then asks again with the real file lists.

## Over-block and under-block

Over-block: a green of the second machine can wait for a long run of the first, and a green of the first that is still on its way to main keeps it waiting too, for at most 20 minutes after its run or its hand-off ended. That is intended: waiting costs little, a lost run costs ten minutes. Under-block: two changes in separate files can still break each other. As today, at most one such combination is on main before a complete run has tested it.

## Failure modes

The second machine's change shares a file with something that landed: its run is stopped or its green is tested again, as today. A restart loses the waiting list: the merge watcher's next request finds the saved green and puts it back. The setting is removed while a green waits: it still waits for the gap and then lands. Main turns red: no second run starts, and nothing is held back from the merge watcher, so a repair can land. GitHub answers a hand-off only after its time limit: the landing can fall into a run of the first machine, as it can for any change today; the logs we still have show no such case.

## Self-action

The coordinator offers a waiting green by itself, once per gap, through the existing controller `local-verify-merge-handoff`. Nothing new repeats.

## Class-Closure Declaration

`unbounded-self-action`: n/a. A waiting green is offered once per gap, through the existing hand-off with its hold and time limit. It goes back to waiting only when the merge watcher asks for the change in its normal, bounded round. There is no new timer and no new loop.

## Signal vs authority

Unchanged. The change adds no check and no permission.

## Multi-machine posture

The coordinator decides for all machines, from its own live setting, so there is one decision and nothing to replicate. The second machine can be the coordinator or any configured peer. A waiting green is held in memory; after a restart or a move of the lease the merge watcher's normal request finds the saved result again.

## Team posture

There is no new permission.

## Rollback cost

Reinstall the previous version. Nothing is stored.

## Seen before

- **Searched:** the history of main and the specs for parallel runs, the open pull requests, and the finished packages of the other sessions.
- **Found:** #4961 of 22 December (`landingApart.ts`) lets a run survive an independent landing, one untested combination at a time. `allowPeerStackOnLocal` runs a dependent change beside its parent, and the rented pair tests two bound changes. None lets an independent change run beside another.
- **Differs:** this change uses the rule of #4961 without widening it and adds only who may start and when the result may land.

## Constitutional review

One run, 112 standards, seven possible findings; one led to a repair.

- **Accepted Intake Must Drain: repaired.** A green of the first machine that the merge watcher lands in its own round stays on an internal list, and it would have kept the second machine's green waiting for ever. It now counts for 20 minutes after its run or its hand-off ended, two rounds of the watcher. Runs that follow each other without a pause do not starve it either: it is offered before the next run is handed out.
- **Judgment Within Floors (three):** one extra run, the next two waiting changes, and no landing beside a run are deliberate limits, set by the Chief of Staff for this first step. A landing in the middle would use up the one allowed untested combination, and the first machine's run would then be refused. Wider limits need counted cases first.
- **Verify the State, Not Its Symbol:** a hand-off that GitHub answers after its time limit can land late. That is true for every change today and is named under Failure modes; this change does not alter it.
- **Capacity Safety:** a green goes back to waiting only when the merge watcher requests the change: every ten minutes, at most three requests a round, and never for a change that is on hold. Each offer has the existing time limit.
- **An Instar Agent Always Serves a Team:** the second machine must already be the coordinator or a configured test peer. Such a peer receives the same changes today.

## Second-pass review

**simplestRobustRoute** Outcome: when changes queue, a second machine shortens the queue without costing the first a run. Failure prevented: a result of the first machine thrown away because the slower one landed in the middle. The simpler route, only allowing the second run, was calculated and gains almost nothing, because the first machine's current run would be refused and repeated. A wider limit than one untested combination was left out. Cost: 24 to 38 seconds of waiting for the first machine per such landing. Guard: a case for each rule, and for each brake a run of the cases with that brake removed, which fails.

**Reviewer:** Ladder Operations, who did not write this change, read it in full on 25 December 2026 and found two faults and a gap: a repair of a red main could wait for the healthy main only it could bring, a green whose hand-off had timed out could be overtaken, and a removed setting released a waiting green at once. All three are repaired. The second reading confirms: off is as today, never more than one untested combination on main, and no run of the first machine is refused for the second, except when GitHub answers a landing only after its time limit, as can happen today.
