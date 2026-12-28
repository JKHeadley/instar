- **Harm:** Changes are tested on other machines before they land. When the server gets a new version while such a run is under way, the result can never count, because it was made with the old rules of testing. The server had a refusal for exactly this, but the finished run never reached it. Before the refusal it asks whether the pull request is still open, and that question throws its own answer away when the versions differ. So the server asked again and again, the place on the machine stayed taken, and no other change was tested there.
- **Smallest change:** When a finished run was sent under another version or other rules, the question about the pull request is left out. The run goes straight to the refusal that exists already: it is given up and its change waits for a new run.
- **Left out on purpose:** A result of another version never counts, green or red. A run that is still going on, and a machine that does not answer, are treated as before. Pairs of runs, stacked starts and every other refusal are not touched.

# Side-Effects Review — Group: a finished test run of an older version no longer blocks its machine

**Version / slug:** `group-old-run-frees-its-machine`

**Change class:** correction — corrects: observed: on 28 December 2026 a test machine had finished a run that was sent before the server changed its version, and for seven minutes it got no further run, because the finished run was neither taken in nor given up — surface: the taking in of finished test runs from another machine

## Summary of the change

A finished run of another version goes straight to the refusal that exists for it, and the machine is free.

## Composition

The single member is upgrades/side-effects/old-run-frees-its-machine.md, with its plain record upgrades/side-effects/old-run-frees-its-machine.eli16.md and its release fragment upgrades/next/old-run-frees-its-machine.md.

## Decision-point inventory

Can an old result count now? No. The refusal compares the record and the sent version with the version of the server, and only the question before it is left out. Can two runs of one change go on at once? No, only a run that its own machine calls finished is given up. Why is the attempt given back? Because the restart ended it and not the change. The design paper on runs that go on through a restart names one such refund, for a restart at which the lead changed hands; this is the second, for a restart at which it stayed.

## 1. Over-block

None. Nothing new is refused; the refusal was meant for these runs from the start.

## 2. Under-block

A pair of runs keeps its own way of ending and is not touched here.

## 3. Level-of-abstraction fit

Simplest sound route: The question is decided where the answer of the machine is taken in, before anything is asked of the code host.

## Framework generality

The same for every framework: test runs belong to the server, not to a session.

## 4. Signal and authority

No decision is new. The existing check of version and rules keeps the only word on whether a result counts. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The base check that runs beside it does nothing with such a run, as before. When a stop was asked for before the restart and the run has finished, the run is given up too, because the new version cannot confirm that stop any more.

## 6. External surfaces

No page and no message to a person is changed.

## 7. Multi-machine posture

Only the machine that leads the test line decides. The other machine is not asked for anything new and needs no change.

## 8. Rollback cost

Reverting brings the question back before the refusal. No stored thing changes its form.

## Conclusion

Look at the version first, and the machine is never held by an answer nobody can use. To be looked at after the installation: the next time the server changes its version while a run is under way on another machine, the time from the end of that run to the start of the next one there; reading only.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored. The entry keeps the mark it already had for an attempt that was given back.

## Evidence pointers

tests/unit/localVerify/peerWorksThroughRestart.test.ts. To be looked at after the installation: the next time the server changes its version while a run is under way on another machine, the time from the end of that run to the start of the next one there; reading only.

## Seen before

- **Searched:** every place that takes in or gives up a run on another machine, and every place that compares the version of a run with that of the server.
- **Who calls it:** the round that asks the machines for their results, and the quick question between two rounds.
- **Reused:** the refusal for a different version or different rules, the giving up without a failure, and the rule that gives an attempt back once.

## Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named two points; both are answered here.

- **Judgment within floors.** Kept. That an attempt is given back once for each change is not a new limit. The design paper on runs that go on through a restart sets it and gives the reason: two updates while one change waits are rare, and a second one means that something repeats. After that the change is tested on the leading machine, as today, so it is never lost. This change uses the same limit for the same reason.
- **No deferrals.** Kept. That the place is free and the change waits for a new run is shown before the landing, on the real service over a restart. The look after the installation repeats it on running machines, reading only; it has an owner outside this record.

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole code on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head 035e8c79b42a93a59114b1a4ccdd08e9dfd7764b. The final head 211a9da6ec12024fff0b06017a3429772e14774a differs from it only in the place of one comment, as the reviewer asked.

1. Can an old result count? No. The existing check compares the record and the sent version with the version of the server; the change only leaves out the question before it. Checked.
2. What happens when the pull request is closed? The entry leaves the queue at the read before the next send. A case shows it.
3. The attempt is given back once. Accepted, for the same reason as at a restart that changes the lead. The design paper names one such refund and this is the second; the record says so.
4. A comment stood above the wrong function. Moved.
