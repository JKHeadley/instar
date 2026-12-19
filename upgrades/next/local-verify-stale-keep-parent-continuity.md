## What Changed

Two corrections in the local verify service (`src/localVerify/LocalVerifyService.ts`).

**Stale-run keep.** A local PR run that a release commit had already been proven not to touch was retired as stale when a later read of the same commits lost the release information (#4751, 18 Dec). The service now remembers each release-only proof for the same attempt, tested base and main, and keeps the run when main's tree is unchanged (`release-only-proven-earlier`).

**Parent continuity.** An exact tested landing was refused `landing-parent-not-last-green` whenever its parent had not been credited itself, so the full main check ran again. A landing is now credited on its own exact evidence: the tested tree must equal the landed tree, the evidence must be bound to the actual parent (or exactly one certified release), with the usual baseline and five-credit cap, and the last green head must not change during the proof. While the parent's own local result is still to come (its full run is running or being decided, or a must-run recheck is queued), the old refusal still applies. When a parent turns green late and main's head is no longer its direct child (for example, a landing over a release that sits on that parent), a verified PR landing at the head is tried through the same proof; a release head is refused as before.

New audit: `landing-parent-result-pending`, `last-green-changed-during-proof`, `main-late-green-moved-head-credit`, `moved-head-owner-changed-during-child-read`, `moved-head-owner-changed-after-credit`, and `parentContinuity` on credits.

This file is a hashed verifier root: both test machines are updated as a pair, the M5 first.

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).

## Evidence

The Mini focused route ran the code commit 21be939a (tree 29370cca) once, with no retry: unit 3828/3828 in 133 files, integration 85/85 in 11 files, end-to-end 69/69 in 16 files, type check rc 0, nothing deferred to the full run, no real Chrome. The two-file micro run passed 544/544 with type check rc 0. Review 101 (Compass) counted up to 32.0 of 78.5 main-check machine-minutes as candidates for the parent-continuity saving; none is demonstrated yet.
