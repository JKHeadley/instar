# Side-Effects Review — Reserving Ordinary Changes for the Landing Machine

**Version / slug:** local-verify-reserved-peer

**Date:** 2026-12-19

**Author:** Scaling the Test Line

**Second-pass reviewer:** Ladder Operations (non-author)

**Change class:** correction — corrects: observed: the coordinator took change 4780 twice while the landing machine was finishing its previous change — surface: Local Verify scheduling

## Summary of the change

Operators can reserve ordinary pull requests for one verification machine so another machine cannot take the same work while it waits.

## 1. Over-block

A busy or unavailable machine can delay ordinary work. After five minutes without acceptance, check its health and any maintenance holds.

## 2. Under-block

A restart resets the notice timer. A new five-minute wait may alert again. Pick-to-accept time excludes time before selection and cannot measure total idle time.

## 3. Level-of-abstraction fit

The coordinator checks the reservation locally, at peer selection and again after refreshing the base. A required local replay, repair or exhausted peer budget retains its existing route. Main checks remain eligible on the coordinator.

## 4. Signal vs authority compliance

A notice grants no merge authority. The normal verification and landing checks still apply.

## 4b. Judgment-point check (Judgment Within Floors standard)

The operator decides whether to take over after checking the queue. No timeout authorizes a pass.

## 5. Interactions

The Mini intentionally runs no ordinary changes or main checks while the M5 has exclusive use of the queue and the Mini’s small-machine memory guard is active. It remains available for screening, timing and mock Pi.

## 6. External surfaces

Only the existing operator notice and verification status surfaces are used.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

A busy or unavailable machine can delay ordinary work. After five minutes without acceptance, check its health and any maintenance holds.

## 7. Multi-machine posture (Cross-Machine Coherence)

The Mini intentionally runs no ordinary changes or main checks while the M5 has exclusive use of the queue and the Mini’s small-machine memory guard is active. It remains available for screening, timing and mock Pi. Compare verifier versions after updating the coordinator and peers.

## 8. Rollback cost

Confirm no active or reserved change on the preferred peer, suspend dispatch to it, then restore enabled to false, preferredPeerMachineId to the empty string and reserveOrdinaryForPreferredPeer to false under monitoring.localVerify.routineMainDispatch.

## Migration parity

Reservation is off by default. The installer enables routineMainDispatch, sets preferredPeerMachineId to the M5 and enables reserveOrdinaryForPreferredPeer on the Studio. The awareness text is refreshed on update. Leave peerOnly unchanged.

## Unverified, stated plainly

The type check passed. Require the focused screen and the separate mock Pi run before issue. Full verification still owes 580 unit, 556 integration and 489 end-to-end files. A restart resets the notice timer. A new five-minute wait may alert again. Pick-to-accept time excludes time before selection and cannot measure total idle time.

## Seen before

- **Searched:** The ordered verification review and the local-verify-shard-ceilings review in upgrades/side-effects.
- **Found:** The 2026-12-18 local-verify-shard-ceilings review covers capacity within a run. The 2026-12-19 ordered verification review covers queue placement and fallback.
- **Differs:** Operators can reserve ordinary pull requests for one verification machine so another machine cannot take the same work while it waits.

## Second-pass review

**Reviewer:** Ladder Operations checked the routing guards, maintenance handling, busy status and change of nomination during refresh. The review covers code. Check the final composition before issue.

## Class-Closure Declaration

- **unbounded-self-action** — closure `guard`, enforced by `src/localVerify/LocalVerifyService.ts#observeReservation`. The coordinator sets the in-memory notice latch before sending. It sends at most one notice per continuous five-minute wait in a process and never retries that send. tests/unit/localVerify/peerVerifier.test.ts checks busy ticks, planned maintenance, loss and a single notice.
