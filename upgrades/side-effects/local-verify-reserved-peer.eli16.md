# Reserving Ordinary Changes for the Landing Machine

**Change class:** correction — corrects: observed: the coordinator took change 4780 twice while the landing machine was finishing its previous change — surface: Local Verify scheduling

## What this is

Operators can reserve ordinary pull requests for one verification machine so another machine cannot take the same work while it waits.

## What changes

The coordinator checks the reservation locally, at peer selection and again after refreshing the base. A required local replay, repair or exhausted peer budget retains its existing route. Main checks remain eligible on the coordinator.

## Why it matters

A busy or unavailable machine can delay ordinary work. After five minutes without acceptance, check its health and any maintenance holds.

## How to undo it

Confirm no active or reserved change on the preferred peer, suspend dispatch to it, then restore enabled to false, preferredPeerMachineId to the empty string and reserveOrdinaryForPreferredPeer to false under monitoring.localVerify.routineMainDispatch.

## Seen before

- **Searched:** The ordered verification review and the local-verify-shard-ceilings review in upgrades/side-effects.
- **Found:** The 2026-12-18 local-verify-shard-ceilings review covers capacity within a run. The 2026-12-19 ordered verification review covers queue placement and fallback.
- **Differs:** Operators can reserve ordinary pull requests for one verification machine so another machine cannot take the same work while it waits.

## What to decide

Reservation is off by default. The installer enables routineMainDispatch, sets preferredPeerMachineId to the M5 and enables reserveOrdinaryForPreferredPeer on the Studio. The awareness text is refreshed on update. Leave peerOnly unchanged.
