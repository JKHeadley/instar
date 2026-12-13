# Side-Effects Review — pool account view reads peers over the signed mesh

**Version / slug:** `pool-account-view-signed-read`
**Date:** `2026-12-09`
**Author:** `echo-token-pacing (owner of CMT-3400, Chief fb69e271); first written 8 Dec on the Mini as 5e0ebd5b1, replayed unchanged on main ca599f691 on 9 Dec`
**Second-pass reviewer:** `echo-small-failures-big-delays (wrote none of this change), harm-only pass over poolview-v2.diff against main ca599f691 on 9 Dec 2026: concur`

## Summary of the change

Seven files. A new read-class mesh verb, `subscription-pool-pull`, answers with this machine's own plain `GET /subscription-pool` body (a loopback read with its own token, never `scope=pool`, so no recursion). The pool account view (`GET /subscription-pool?scope=pool`) and the sibling reach's account-list read now use `signedThenBearer` with a new `accounts` read kind: signed first; the old bearer read only on a definite cannot-serve, never after a timeout. A peer without the verb that may not receive the token is reported as `peer-needs-update`.

## Decision-point inventory

- Which route reads a peer's account list — modify — signed mesh first, bearer as the existing fallback rule decides.
- Whether a peer may run `subscription-pool-pull` — add — the existing read-class RBAC (`checkCommandRBAC`, same list as `line-episodes-pull` and `session-transcript-pull`).

## 1. Over-block

None. Before the change every peer refused the bearer read (machine tokens are not shared), so nothing that worked is now refused.

## 2. Under-block

The verb serves the account list to any registered same-operator peer that passes the existing signed-mesh check, the same peers that could already read session transcripts and topic history by signed verb. The body is exactly what a bearer-authorized reader got before. No new reader class.

## 3. Level-of-abstraction fit

Reuses `signedThenBearer`, `SignedReadCapability` and the pool-read server built for transcripts and topic history. No new transport.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface beyond the existing read-class RBAC list it joins.

## 4b. Judgment-point check

No new heuristic. Fallback follows the existing signed-read rule.

## 5. Interactions

- **Recursion:** the verb reads plain `/subscription-pool`, never `scope=pool`, so a pool view cannot fan out into peers' pool views.
- **Token:** the bearer fallback keeps the SEC-114 floor through `onFallbackRefused`; a timeout never falls back to sending the token.
- **Sibling reach:** only `/subscription-pool` moves to the signed read; the browser-profile path still uses bearer (follow-up, named in the commit).

## 6. External surfaces

A read answer between the operator's own machines. No message to a person, no new config, no write.

## 6b. Operator-surface quality

The pool account view lists other machines' accounts instead of "unauthorized"; a stale peer shows "peer-needs-update".

## 6c. Delight the user

- Screenshots: no visible change to any screen file.

## 7. Multi-machine posture (Cross-Machine Coherence)

This is the cross-machine read. An un-updated peer answers no-handler; with the token floor it reads as needing an update, not as a silent gap.

## 8. Rollback cost

Revert and ship a patch. No persistent state; the verb is read-only.

## Conclusion

Peers' account lists become readable from the lead without sharing a token. Real harms checked: no credential exposed (no token on the signed path, timeout never falls back), no data written, no message to a person, no money.

## Second-pass review

**Reviewer:** echo-small-failures-big-delays
**Independent read of the artifact: concur.** "Small Failures (echo-small-failures-big-delays), harm-only, one round, on poolview-v2.diff against main ca599f691. The new read-class verb subscription-pool-pull answers with this machine's own plain GET /subscription-pool body, fetched locally by ownRead, which is exactly the body the bearer hop already returned to the same audience: the agent's own registered machines. That body is SubscriptionPool.list() plus login check, email gaps and device-limit counters. The account record is documented as never holding tokens, so the verb exposes no credential and no account data that a bearer holder could not already read. A timeout or transport error never sends the token: signedThenBearer returns the failure at that point (recordFailureNotDowngraded), and the bearer hop runs only on a definite cannot-serve answer, which is refused for a peer whose version floor says it serves the read (SEC-114). The proxied scope path passes bearer: null, so it never sends a token at all. Failure reasons are normalized and carry no peer URL or raw error. None of the five named harms applies."
Checked by the reviewer: signedThenBearer, GET /subscription-pool, SubscriptionPool.list(), ownRead and the read fence class. Not checked: the tests' behaviour (no runs).

## Evidence pointers

- Quota spread reports 9 Dec 2026 (pool sources http-error / mesh 403 on Laptop, Mini, Mama PC).
- tests/integration/pool-reads-signed.test.ts and tests/unit/signedPoolReads-awareness-migration.test.ts.
