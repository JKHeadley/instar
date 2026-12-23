# Side-Effects Review — Keeping Verified Paired Results

**Version / slug:** `group-ordered-release`
**Change class:** correction — corrects: observed: one successful paired verification was discarded after a release commit — surface: local verification of ordered changes

## What this composition holds

One pair passed all 6,857 test files, but a release commit cost the second change a full rerun.
Keep the original signed result when the coordinator proves the exact landing and recomputes the combined tree on current main if the preview is stale.
Leave unrelated landings, longer trains, ordinary stacks, spending limits and the full check of main unchanged.

## Decision points

At catch-up the coordinator follows a bounded chain of certified single-parent releases to the actual first landing. It verifies the first change, parent and tree there. At promotion it verifies the release delta against the tested combination. With an old preview, the coordinator independently computes the merge on live main and requires the exact expected tree and parents. The original signatures, lease, health, open head and final main check still apply.

## Self-action

Only the existing service tick can offer a result. The coordinator uses the existing local Git calculation and bounded preview retries. The service records a successful independent calculation in its private audit log.

## Class-Closure Declaration

The existing limits on release depth, attempts and preview reads still apply. There is no new order, service, timer or automatic retry loop.

## Signal vs authority

A stale preview signals that the coordinator should calculate the merge. The old tree can omit the first change. Only the fresh calculation against pinned commits can establish equality. A foreign landing, a wrong tree or an uncertified release still requires ordinary verification. A missing preview can exhaust ten reads. An unreadable landing can still cause fallback.

## Multi-machine posture

Install the same verifier on the coordinator and both workers. Signed records and permission formats stay unchanged. A bridged landing still needs the usual full verification of main.

## Team posture

There is no new public surface, permission or data transfer. Existing reviewer and landing rules remain in force.

## Rollback cost

After active work ends, reinstall the previous matching verifier on all machines. No state conversion is required. A release or stale preview can again cost a full rerun.

## Related work

Ordinary stacked changes keep their own ancestry proof. Only ordered pairs of two independent changes use the new calculation. The host can still refuse a change that moves after the proof.

## Second-pass review

**simplestRobustRoute** Reuse the existing certification, merge adapters, claim journal and final handoff. A signed follower keeps its original base throughout.

**Reviewer:** Operations reviewed the second draft and the offline replay. The installed service reproduced the failure. The candidate reached a simulated landing with both signed results. The external watcher was outside the simulation. Final review is separate.

## Constitutional review

The review of 111 standards raised Rule 57. The inherited ten-read limit can discard useful work during a slow response. This correction keeps the existing retry budget and lets an exact independent calculation resolve a stale preview even on read ten. It does not impose a new cutoff. Without a matching tree the service cannot establish that it tested the files about to land. Ordinary verification remains available. Release depth and attempt limits are unchanged.
