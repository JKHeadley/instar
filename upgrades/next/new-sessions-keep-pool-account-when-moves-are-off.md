<!-- bump: patch -->
## What Changed
Turning off automatic account moves (`subscriptionPool.wallRescue.enabled: false`) also stopped new Claude sessions from being started on a subscription-pool account, so they fell back to the machine's default login. The switch now stops moves of running sessions only. New sessions are still started on a pool account with room whenever the pool has two or more usable accounts. An explicit `autoSwapOnRateLimit: false` keeps the old behaviour (default login), and `pinSessionsToPool: false` still limits placement to avoiding a default login known to be at its limit.

## What to Tell Your User
If automatic account moves are switched off, new sessions still start on an account that has room instead of falling back to a login that may be signed out. You do not need to do anything.

## Summary of New Capabilities
None. The moves switch no longer changes where new sessions start.

## Evidence
8 Dec 2026: with moves switched off on one machine, new Claude sessions there started on the machine's default login, which was an expired personal one, and came up signed out. Unit and integration tests: with moves off a new session is still started on the pool account with the most room and no running session is moved; with `autoSwapOnRateLimit: false` a new session uses the default login as before.

Independent harm-only review of the whole change (9 Dec 2026): concur, no named harm.
