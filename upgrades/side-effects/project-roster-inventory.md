# Side-Effects Review — Project roster shadow inventory (read-only route, increment 1)

**Version / slug:** `project-roster-inventory`
**Date:** `2026-11-28`
**Author:** `echo (Jobs, Projects and One Source of Truth)`
**Second-pass reviewer:** `fresh Codex (GPT family) static reader (see the end of this file)`

## Summary of the change

This adds `GET /projects/roster-inventory`, the read-only inventory from the converged and approved spec `docs/specs/project-roster-shadow-inventory.md`. The spec carries the owner's yes from Telegram topic 147616, message 151132. This is increment 1. It contains the pure join (`src/core/projectRosterInventory.ts`), three read accessors: `InitiativeTracker.readStatus()`; `ChiefOfStaffLoop.rosterBindingsComplete()`, which brackets its fold with the journal source version and caches per version; and `MultiMachineCoordinator.isLeaseHolderLive()`, the route, which is master-bearer only, answers from the lease holder and is mounted before `/projects/:id`, an awareness entry, and tests. The spec's daily record ships separately behind its off-by-default config key; it is tracked, and nothing here writes it. Tier 1 (read-only, revertible): 5 source files, 3 test files. A changed accessor, `refreshCacheFromTaskFlow`, now also counts unreadable live flows; it changes no list result.

## Decision-point inventory

- inventory row class — add — a pure, enumerable classification that gates nothing (`authority: "none"`).
- route reach — add — master bearer only, because projects carry no per-item grants yet.

## 1. Over-block
The route refuses dashboard session tokens and device tokens. That is intended: the spec makes it owner-only via the master key until projects have grant records.

## 2. Under-block
The inventory proves agreement only for Telegram topics. App, Slack and other chats are `not-comparable`, because the registry cannot hold them. It reads the lease holder's registry only; the registry is machine-local, and unifying it is the later merge.

## 3. Level-of-abstraction fit
It is a read-only signal over the two existing stores, using their own complete reads, and it adds no new store.

## 4. Signal vs authority compliance
It is signal only: `authority: "none"`, and no write path. The awareness note tells sessions not to write from a row, which is the only guard on sessions (stated in the spec).

## 4b. Judgment-point check
No competing-signals decision point.

## 5. Interactions
`readStatus()` and the drop counter are read-only additions. `rosterBindingsComplete()` uses the same complete, non-flushing read as `bindingPreviewKeys()`. The route sits before `/projects/:id`; a test covers the order.

## 6. External surfaces
There is one new master-bearer GET route, and no user-visible change.

## 7. Multi-machine posture (Cross-Machine Coherence)
The route is proxied-on-read. The lease holder answers. Other machines forward with `?scope=local`, a request that is never forwarded twice, through `PoolPollCache` when it is on and a direct `poolPeerFetch` otherwise, with a 3-second timeout. Forwarding shares a 12-per-minute limiter. A non-200, malformed, stale, lower-epoch or missing-epoch answer makes every row `unknown-source`, with a fixed reason code (`checkForwardedInventory`). A forwarded request that reaches a machine without the lease is refused (`holder-not-self`), never answered from that machine's registry. An expired holder lease makes the standby answer locally, labelled `holder-expired`. With no master token configured the route fails closed (403). **Status surfaces:** none changed.

## 8. Rollback cost
Revert the commit. It creates no state and has no config.

## Known test gaps (tracked with increment 2, CMT-2424)
No test yet drives a successful forward to a real peer (`poolPeerFetch` refuses loopback ropes), the 3-second timeout, the 64 MB journal read ceiling, a dashboard-session token with a real verifier, a device-signed request, the route's retry when the registry changes between its two reads, or TaskFlow drop and tombstone counting. The forwarded-answer contract is covered by unit tests of `isWellFormedInventory` and `checkForwardedInventory`, and every lease branch that does not dial a peer is covered over HTTP.

## Accepted residual (closing review round 7)
A lease holder that has no mesh identity (`meshSelfId` absent) answers with `machineId: null`. A standby forwarding to it reports every row `unknown-source` (`holder-unavailable` or `holder-stale`). That fails safe and is reachable only during a mixed-configuration rollout, because a machine is forwarded to only when the lease names its mesh id.
