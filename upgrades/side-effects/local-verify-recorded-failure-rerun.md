# One explicit full rerun of a recorded pull request failure

**Change class:** capability — ladder: not applicable: an explicit queue control behind the existing monitoring.localVerify.queueControls switch, nothing reruns without a request

`POST /local-verify/queue/rerun-failure` admits one full same-head rerun of a recorded local PR failure. It uses the existing queue-control gate (Bearer credential, the queueControls switch and the coordinator lease) and requires exactly two distinct reader verdicts of `unrelated`, audited with the `by` label and a bounded reason. The service calls the existing `request()` with an internal `failureRerun` option. It does not use the `force` flag, which the route does not expose. After the PR, base and open-state reads it checks, synchronously and in the same tick as admission: the head is unchanged (`head-moved` comes before any cancel or replacement for an old head), the current index record for the head and base branch is a failure with this `failureRef`, and the lease holder and epoch are unchanged. A queued or running entry for the head is the existing admission. The spend is written atomically to `state/local-verify/failure-reruns.json` immediately before the queue entry is created, in the same place the existing new-base failure rerun is spent, so a capacity refusal spends nothing. If the store cannot be written or read, the request is refused (`state-unwritable`). The rerun is an ordinary queue entry, so queue persistence, restore, base refresh, placement, full lanes and the exact-tree merge hand-off are unchanged. `complete()` links the first record for that head after the spend and audits `recorded-failure-rerun-result` with `counts: first-pass-rerun` and `firstPassGreen: false`. `rebuildIndex` keeps the listed failure lines through compaction, within the existing journal cap. Ordinary recorded failure answers gain `failureRef` and `failureRerun`. Execution dedupe never derives a failure into the rerun; a green with identical merge inputs still answers without spending.

Side effects: one small JSON file of up to 200 records, written once per spend and once per result; up to 200 extra kept journal lines inside the existing 500-line cap; and two optional fields on the recorded answer. No new config key, no migration, no server.ts change. The route is unavailable while queue controls are off. The solo-credit boundary and the file-overlap classifier are unchanged.

## Seen before

Searched: src/localVerify for failureReruns, force: true, rerunAfterGreen and recordedAnswer; git log for "re-run" in local-verify.
Found: the in-memory one-rerun-per-new-base rule for an explicit request (failureReruns, fb-7fde7f49-8ee, present on 370643e4); the internal force flag used by replays and the red-to-green rerun.
Differs: none of these reruns the same head on the same base, none is durable across a restart, and none records who asked or why.

## Second-pass review

**Reviewer:** One Decision Card independently reviewed and approved the design and code and confirmed both wording fixes.
