- **Harm:** Changes are tested on other machines before they land. When such a machine restarts or gets a new version in the middle of a run, it no longer knows the run and says so. The server treated this answer in different ways. For an ordinary run one such answer was enough after two minutes, without a look at whether the place was empty, and it counted as a failure of the machine, though the machine had answered properly. For a run that had been asked to stop, the answer was thrown away when the versions differed, and the place stayed taken.
- **Smallest change:** One rule for both. A run is given up without a strike, and its change waits for a new run, once four things hold: the machine said twice in a row that it does not know the run, the time for a request on its way is over, the machine took the cancellation of exactly this run, and it shows the place empty.
- **Left out on purpose:** A machine that does not answer is treated as before; silence is never taken for this answer. No result of a given up run is taken in. Pairs of runs keep the rules of their own design. A stacked run whose first part failed, and a run from an old version without a stored address, stay as before.

# Side-Effects Review — Group: a test run its machine no longer knows gives its place back

**Version / slug:** `group-forgotten-run-frees-its-place`

**Change class:** correction — corrects: observed: on 27 and 28 December 2026 a test machine answered that it no longer knew a run, and both times this was counted as a failure of the machine; read in the code: a run that was already asked to stop kept its place without end after such an answer — surface: the giving up of test runs on another machine

## Summary of the change

Two answers, an accepted cancellation and an empty place: then the run is given up, and the machine is free without a strike.

## Composition

The single member is upgrades/side-effects/forgotten-run-frees-its-place.md, with its plain record upgrades/side-effects/forgotten-run-frees-its-place.eli16.md and its release fragment upgrades/next/forgotten-run-frees-its-place.md.

## Decision-point inventory

Can two runs of one change go on at once? No. The cancellation leaves a mark on the other machine, so a late request cannot start there, and the place is looked at afterwards. Why is a cancellation needed for a run the machine does not know? Because the request could still be on its way. Why two answers and not one? The cancellation ends the run for good, also one that is healthy. Asking again costs a minute, a wrong answer from the middle of a restart would cost a whole run. Why is the strike dropped? Because the machine answered; strikes are for machines that do not. The design paper on taking back runs from a silent machine still calls this answer a strike; a dated amendment of that sentence is ordered as a change of its own and follows the landing.

## 1. Over-block

None. Nothing new is refused.

## 2. Under-block

A stacked run whose first part failed waits, as before, until both machines run the same version.

## 3. Level-of-abstraction fit

Simplest sound route: The question is decided where the answer of the machine is taken in, for every kind of run that is not a pair.

## Framework generality

The same for every framework: test runs belong to the server, not to a session.

## 4. Signal and authority

The other machine only reports. The leading machine decides, and it checks again after the waiting that it still leads and that the run is still the same. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The look for an outdated base also ends a run that was asked to stop, when both machines run the same version. Whoever comes first ends it; the other finds nothing left to do.

## 6. External surfaces

No page and no message to a person is changed.

## 7. Multi-machine posture

Only the machine that leads the test line decides. The other machine answers the same questions as before and needs no change. A machine of an older version gives the same answers.

## 8. Rollback cost

Reverting brings back the single answer with its strike. No stored thing changes its form.

## Conclusion

A machine that says it does not know a run is believed, but only after a second look. To be looked at after the installation: the next time a test machine restarts or changes its version during a run, the time from its return to the start of the next run there, and that no strike was counted; reading only.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored. The count of answers lives in memory; after a restart of the server it begins again, and the place still comes free.

## Evidence pointers

tests/unit/localVerify/peerWorksThroughRestart.test.ts, tests/integration/local-verify-peer-routes.test.ts. To be looked at after the installation: the next time a test machine restarts or changes its version during a run, the time from its return to the start of the next run there, and that no strike was counted; reading only.

## Seen before

- **Searched:** every place that ends a run on another machine, every caller of the cancellation, and what the other machine keeps after a cancellation.
- **Who calls it:** only the round that asks the machines for their results.
- **Reused:** the cancellation, the status of the machine, the check for an empty place that the look for an outdated base already uses, and the giving up without a failure.

## Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named three points; all are answered here.

- **Judgment within floors.** Kept. The cancellation and the empty place make sure that no second run begins beside the first. They do not show that the answer itself was right, and the cancellation also ends a healthy run for good. So the machine is asked once more. That costs about a minute; a wrong answer from the middle of a restart would cost a whole run.
- **No deferrals.** Kept. The approved design paper on silent machines is not changed inside a change of code. Its amendment is ordered as a numbered change of its own, with a builder and a reader, and follows the landing.
- **Observation needs structure.** Kept. The proof of the rule is shown before the landing, on the real service. Each run that is given up leaves a line in the record of the test line with its reason, so the later look reads a record and not a memory; it has an owner outside this record.

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole code on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head f364be309f970afc1c38d756de9f582b5c0ca1db.

1. After a cancellation the other machine still answers that it does not know the run, and refuses a late request for it. Checked.
2. A change goes out at most twice, so nothing can go round for ever. Checked.
3. The answer to a cancellation also counts as taken when that place held another run. Harmless, because the place must be empty as well; the comment says so now. Accepted.
4. A stacked child whose parent failed, and a run without a stored address from an older version, stay as before. Named in the record. Accepted.
5. Without the repair exactly the nine named cases fail, each on its own assertion. Checked.
6. After that reading the change was carried onto the present base as 05a5202b70a97a32278cace4a30900341b49271e. Compared by program, only two comments are new or reworded.
