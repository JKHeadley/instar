<!-- bump: patch -->
## What Changed
Releasing a hold in the Local Verify test line now removes the merge-blocking `[HOLD: …]` title marker that hold added with `blockMerge`. It removes exactly the prefix that hold wrote, which the hold now records. A marker a person or another tool set is never touched, and neither is a title that no longer starts with that prefix. Before this change a release left the marker in place, so a later passing run could not merge. A hold with `blockMerge` now also says when another machine already has the change reserved and running (`peerRunning: true`), so the holder knows that run's result will not merge.

## What to Tell Your User
When I pause a change in the test line and then let it go again, it can merge as soon as its tests pass. Before, a leftover "hold" tag on the change stopped it from merging, and one change lost about half an hour of test time that way. I also no longer tag a change that another machine is already testing.

## Summary of New Capabilities
No new capability. `POST /local-verify/queue/release` now answers `mergeHold: removed | already-gone | none-added | failed | unavailable` (it used to say `not-removed`). `POST /local-verify/queue/hold` can add `peerRunning: true`.

## Evidence
PR #4514, 9 Dec 2026, about 20:20 PT: it was already running on the M5 when the members of group E (#4517) were held with a merge-side `[HOLD]` title marker. The release route on main (`src/localVerify/localVerifyRoutes.ts`, the queue/release handler) answered `mergeHold: 'not-removed'` and left the marker, so the M5 run could not merge (about 30 runner-minutes lost). Unit tests cover both sides of each decision: the release removes the marker its hold added, leaves a marker it did not add, and the hold skips the marker when a peer has the change reserved but applies it when no peer has it.
