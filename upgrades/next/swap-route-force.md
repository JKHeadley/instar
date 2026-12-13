<!-- bump: patch -->
## What Changed
A swap onto one named account through the subscription pool swap route can now carry `force: true`. Without it, a session the work gate reads as busy is refused `session-busy`, and the refusal itself tells the caller to "re-issue with force:true", which the route could not do. With it, the session is restarted onto the named account with the mitigation payload the refresh path already uses for a forced restart. Force is accepted only together with `targetAccountId`; a swap without a target already proceeds after its grace. The manual ledger row records `force: true`.

## What to Tell Your User
When one of my sessions hits an account's usage limit and a stale count of background helpers makes it look busy, I can now move it to a fresh account straight away, instead of leaving it stuck until the limit resets. Nothing changes for you.

## Summary of New Capabilities
`POST /subscription-pool/swap` takes an optional boolean `force`, honoured only with `targetAccountId` (400 `force-needs-target` otherwise; 400 for a non-boolean).

## Evidence
2026-12-12 00:58 to 01:31 PT: a ladder session walled at 100% on its account was refused `session-busy` on every exact-target swap for 33 minutes. The swap ledger showed an idle turn and one counted subagent (`inFlight {turn:false, subagents:1}`), and nothing in the route could pass force. New unit and integration tests cover force reaching the refresh only on a repair swap, its absence otherwise, the ledger row, and both refusals.
