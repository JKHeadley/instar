# Side-Effects Review — Group: Ordered Local Verification

**Version / slug:** group-local-verify-ordered-checks

**Change class:** correction — corrects: observed: on 18 Dec 2026 change 4769 passed in 18 minutes but returned to the queue after releases 2245 and 2246 advanced main — surface: Local Verify scheduling, release proof and confirmation of failed main checks

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Ordered verification, peer isolation, release continuity and confirmation of failures on main | local-verify-ordered-checks.md | The Studio must run the focused check and the mock-only Pi supplement on this carrier |

## Decision points

The only parent is 8d3db237. Check both receipts and current types before publication. Require the full run before landing. Prediction and extra peer capacity remain separate operator choices.

## Class-Closure Declaration

- **unbounded-self-action** — closure `gap`, tracked in `ACT-2753`. Scaling owns the missing convergence tests for pinned main confirmation, ordered dispatch, fallback requests and peer slot recovery. Confirmation allows three error retries with increasing waits before it alerts and stops. Planning considers two changes at a time. Each cancelled slot has a guarded escalation and a bounded exit observation cycle. An owed fallback can continue retrying every ten minutes under persistent refusal. The tenth failure records a warning and does not stop retries. Existing registry tests cover ordinary scheduling but do not establish convergence of these combined paths.

## Signal vs authority

Only a verified matching landing can promote an otherwise passing provisional result. Main confirmation runs locally.

## Multi-machine posture

Update the Studio first, then both idle peers, and compare the active verifier and policy before resuming.

## Rollback cost

Disable prediction and train placement. Drain both slots before restoring capacity to one at both ends. Keep outstanding failures visible and confirm them on the tested revision. A code rollback requires a coordinated verifier update and fresh verification of unresolved work.

## Seen before

- **Searched:** Local Verify release and parallel test reviews in upgrades/side-effects.
- **Found:** The 2026-12-18 local-verify-shard-ceilings review covers parallel processes within one run. Change 4763 covers a single release.
- **Differs:** This review covers the identity of each run, the order of landings and confirmation of a specific failed revision.

## Second-pass review

**Reviewer:** Ladder Operations checked the combined inputs and 97-file selection in 0c34795b. Small Failures checked the ancestry fixture in 1b2b7d7c. Those reads apply to the earlier composition. The updated base and records require fresh review before issue.
