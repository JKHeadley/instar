<!-- internal-only -->
# Graph peer tests reconcile until committed instead of assuming one pass is enough

## What Changed

A new test helper, `tests/helpers/reconcile-until.ts`, re-runs `reconcilePending()` on each given peer and re-reads a change until it reaches the expected state or a deadline passes. On a missed deadline it fails with a message naming the target, the number of passes and the last state it read (with the full body).

The graph tests that ran one reconcile pass, or none, between two peers over real loopback HTTP and then asserted `committed` now use it:
- `tests/helpers/graph-default-planned-transition.ts` (the acknowledged-source effort and title writes; 60 s, matching the epoch wait in the same helper);
- `tests/integration/graph-default-peers.test.ts` (chosen genesis, the newcomer test's two changes, the follower-only correction, the pre-profile create, the planned ACT writes, and the offline acknowledged writes; a quarter of the file's 180 s test timeout each);
- `tests/integration/graph-default-nonmember-paired.test.ts` (the member-held change; 60 s, half the integration lane's 120 s).

No product code changes. Test-only.

## Evidence

Under machine load these tests read `recorded-local` with sync `unavailable` right after a single reconcile pass and failed, which cost whole full runs on unrelated work. graph-default-peers is known flaky on main. A real fault still fails, now with the last state it saw.

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).
