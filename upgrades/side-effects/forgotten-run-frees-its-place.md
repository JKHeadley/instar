# A test run its machine no longer knows gives its place back: side effects

**Change class:** correction — corrects: observed: on 27 and 28 December 2026 a test machine answered that it no longer knew a run, and both times this was counted as a failure of the machine; read in the code: a run that was already asked to stop kept its place without end after such an answer — surface: the giving up of test runs on another machine

Tier 1. Runtime file: src/localVerify/LocalVerifyService.ts, src/localVerify/localVerifyWiring.ts, src/localVerify/peer.ts. Test file: tests/unit/localVerify/peerWorksThroughRestart.test.ts, tests/integration/local-verify-peer-routes.test.ts.

- **Harm removed.** Changes are tested on other machines before they land. When such a machine restarts or gets a new version in the middle of a run, it no longer knows the run and says so. The server treated this answer in different ways. For an ordinary run one such answer was enough after two minutes, without a look at whether the place was empty, and it counted as a failure of the machine, though the machine had answered properly. For a run that had been asked to stop, the answer was thrown away when the versions differed, and the place stayed taken.
- **Smallest change.** One rule for both. A run is given up without a strike, and its change waits for a new run, once four things hold: the machine said twice in a row that it does not know the run, the time for a request on its way is over, the machine took the cancellation of exactly this run, and it shows the place empty.
- **Left out on purpose.** A machine that does not answer is treated as before; silence is never taken for this answer. No result of a given up run is taken in. Pairs of runs keep the rules of their own design. A stacked run whose first part failed, and a run from an old version without a stored address, stay as before.
- **Over-block and under-block.** A change may wait about a minute longer than before, because the machine is asked twice.
- **Failure.** If the machine refuses the cancellation or does not say whether its place is empty, the run is kept and asked again in the next round. If that never changes, the run ends at the limit of its running time, as a silent one does today.
- **Does the server wait?** One more round, about a minute, for an ordinary run. For a run that was asked to stop: about three minutes in place of no end.
- **Layer and authority.** The other machine only reports. The leading machine decides, and it checks again after the waiting that it still leads and that the run is still the same. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads the test line decides. The other machine answers the same questions as before and needs no change. A machine of an older version gives the same answers.
- **External surfaces.** No page and no message to a person is changed.
- **Rollback.** Reverting brings back the single answer with its strike. No stored thing changes its form.
- LIVE: on with the installation

## Seen before

- **Searched:** every place that ends a run on another machine, every caller of the cancellation, and what the other machine keeps after a cancellation.
- **Who calls it:** only the round that asks the machines for their results.
- **Reused:** the cancellation, the status of the machine, the check for an empty place that the look for an outdated base already uses, and the giving up without a failure.

## Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named three points; all are answered here.

- **Judgment within floors.** Kept. The cancellation and the empty place make sure that no second run begins beside the first. They do not show that the answer itself was right, and the cancellation also ends a healthy run for good. So the machine is asked once more. That costs about a minute; a wrong answer from the middle of a restart would cost a whole run.
- **No deferrals.** Kept. The approved design paper on silent machines is not changed inside a change of code. Its amendment is ordered as a numbered change of its own, with a builder and a reader, and follows the landing.
- **Observation needs structure.** Kept. The proof of the rule is shown before the landing, on the real service. Each run that is given up leaves a line in the record of the test line with its reason, so the later look reads a record and not a memory; it has an owner outside this record.

## Framework generality

The same for every framework: test runs belong to the server, not to a session.
