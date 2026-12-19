# Side-Effects Review — Ordered Local Verification

**Version / slug:** local-verify-ordered-checks
**Date:** 2026-12-19
**Author:** Echo, Scaling the Test Line
**Second-pass reviewer:** Ladder Operations (non-author)
**Change class:** correction — corrects: observed: on 18 Dec 2026 change 4769 passed in 18 minutes but returned to the queue after releases 2245 and 2246 advanced main — surface: Local Verify scheduling, release proof and confirmation of failed main checks

## Summary of the change

Tier 1. Local Verify checks the exact ordered trees before using a result across consecutive releases or a predicted landing. An optional second peer slot has separate attempt identity and recovery. A failed check of main keeps its revision for local confirmation ahead of newer work.

## 1. Over-block

An unconfirmed parent keeps dependent work waiting. A missing proof or a chain over twelve steps requires ordinary verification. A pinned confirmation can delay newer main checks. Exhaustion surfaces an operator notice.

## 2. Under-block

A wrong tree or stale peer result could hide a regression. The verifier checks release continuity, identity and the actual landing before using provisional results. A failed parent cannot make its dependent green.

## 3. Level-of-abstraction fit

The coordinator decides placement and promotion. Workers reconstruct ordered inputs. Each result belongs to its attempt and slot.

## 4. Signal vs authority compliance

Timing and load guide placement only. Each change still needs a passing result. Neither a provisional success nor a rental comparison authorizes a merge.

## 4b. Judgment-point check (Judgment Within Floors standard)

Operators select the peer and capacity. The verifier decides proof validity from the recorded inputs. A failed confirmation names the last known green and failed revision, with an unknown starting point when necessary.

## 5. Interactions

Two jobs compete for memory and ports. The default remains one. The second requires both sides to opt in. Separate working directories, slot-aware test ports, restart guards and bounded retry handling protect other work. The newest pending main remains distinct from the confirmation.

## 6. External surfaces

Peer status, dispatch, signed results and local verification notices change. No new paid provider or rental operation is enabled.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

The agent guide explains the train switch, optional prediction and peer capacity. The confirmation notice names the revision and recovery path.

## 7. Multi-machine posture (Cross-Machine Coherence)

Update the Studio first and idle peers next. Compare verifier and policy identities before accepting work. Keep the second slot and prediction disabled until separately selected.

## 8. Rollback cost

Disable prediction and train placement. Drain both slots before restoring capacity to one at both ends. Keep outstanding failures visible and confirm them on the tested revision. A code rollback requires a coordinated verifier update and fresh verification of unresolved work.

## Migration parity

The scaffold and PostUpdateMigrator both carry the new guidance. Existing installations retain single-job defaults.

## Unverified, stated plainly

The new base requires fresh focused tests, a mock-only Pi supplement, type checking and full verification. Live throughput and restart behavior with two active slots remain unmeasured.

## Seen before

- **Searched:** Local Verify release and parallel test reviews in upgrades/side-effects.
- **Found:** The 2026-12-18 local-verify-shard-ceilings review covers parallel processes within one run. Change 4763 covers a single release.
- **Differs:** This review covers the identity of each run, the order of landings and confirmation of a specific failed revision.

## Second-pass review

**Reviewer:** Ladder Operations checked the combined inputs and 97-file selection in 0c34795b. Small Failures checked the ancestry fixture in 1b2b7d7c. Those reads apply to the earlier composition. The updated base and records require fresh review before issue.

## Class-Closure Declaration

- **unbounded-self-action** — closure `gap`, tracked in `ACT-2753`. Scaling owns the missing convergence tests for pinned main confirmation, ordered dispatch, fallback requests and peer slot recovery. Confirmation allows three error retries with increasing waits before it alerts and stops. Planning considers two changes at a time. Each cancelled slot has a guarded escalation and a bounded exit observation cycle. An owed fallback can continue retrying every ten minutes under persistent refusal. The tenth failure records a warning and does not stop retries. Existing registry tests cover ordinary scheduling but do not establish convergence of these combined paths.
