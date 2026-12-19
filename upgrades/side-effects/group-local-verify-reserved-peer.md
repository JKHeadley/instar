# Side-Effects Review — Group: Reserving Ordinary Changes for the Landing Machine

**Version / slug:** group-local-verify-reserved-peer

**Date:** 2026-12-19

**Author:** Scaling the Test Line

**Second-pass reviewer:** Ladder Operations (non-author)

**Change class:** correction — corrects: observed: the coordinator took change 4780 twice while the landing machine was finishing its previous change — surface: Local Verify scheduling

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Reserving Ordinary Changes for the Landing Machine | local-verify-reserved-peer.md | Studio focused checks and mock Pi |

## Decision points

The coordinator checks the reservation locally, at peer selection and again after refreshing the base. A required local replay, repair or exhausted peer budget retains its existing route. Main checks remain eligible on the coordinator.

## Signal vs authority

Only normal landing checks can accept a change.

## Multi-machine posture

The Mini intentionally runs no ordinary changes or main checks while the M5 has exclusive use of the queue and the Mini’s small-machine memory guard is active. It remains available for screening, timing and mock Pi.

## Rollback cost

Confirm no active or reserved change on the preferred peer, suspend dispatch to it, then restore enabled to false, preferredPeerMachineId to the empty string and reserveOrdinaryForPreferredPeer to false under monitoring.localVerify.routineMainDispatch.

## Seen before

- **Searched:** The ordered verification review and the local-verify-shard-ceilings review in upgrades/side-effects.
- **Found:** The 2026-12-18 local-verify-shard-ceilings review covers capacity within a run. The 2026-12-19 ordered verification review covers queue placement and fallback.
- **Differs:** Operators can reserve ordinary pull requests for one verification machine so another machine cannot take the same work while it waits.

## Second-pass review

**Reviewer:** Ladder Operations checked the routing guards, maintenance handling, busy status and change of nomination during refresh. The review covers code. Check the final composition before issue.

## Class-Closure Declaration

- **unbounded-self-action** — closure `guard`, enforced by `src/localVerify/LocalVerifyService.ts#observeReservation`. The coordinator sets the in-memory notice latch before sending. It sends at most one notice per continuous five-minute wait in a process and never retries that send. tests/unit/localVerify/peerVerifier.test.ts checks busy ticks, planned maintenance, loss and a single notice.
