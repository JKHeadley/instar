# Side-Effects Review — Group: name a launchd on-demand-only host state instead of failing a group run

**Version / slug:** `group-launchd-host-unavailable`

**Change class:** correction — corrects: observed: on 15 Dec 2026 the Studio deferred both real launch tests in on-demand-only mode and failed two runs of pull request 4731 whose code did not touch them — surface: local verification diagnostics and two macOS integration tests

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| When macOS holds a background job because the login session only starts jobs on demand, the verifier now says so and the two real launch tests skip as host-unavailable instead of failing a whole group | launchd-host.md | the member alone on main c27c669a on the Mini, with its unit and integration launch tests, the standing static test list and both ratchets |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** alone on main c27c669a, ahead of group E, by the Chief of Staff ruling, because group E is full and an unchanged retry of group E would meet the same host state
- **Before READY:** the member alone on main on the Mini, with simulated host states covering the readable, missing, malformed and conflicting cases

## Self-action
unbounded-self-action: none; none added: after a missing process id and a confirmed job removal, the launcher reads the GUI domain header once; nothing is retried or started.

## Signal vs authority
No authority added: no host setting changes, the plain-spawn fallback rules are unchanged, and only one exact positive on-demand count yields the new error; every other case keeps the ordinary failure.

## Multi-machine posture
Each machine reads its own GUI domain. The existing CI and non-macOS exclusions remain, so the Mini and Linux machines behave as before.

## Rollback cost
Revert the commit: a launch deferred by on-demand-only mode again fails the two real launch tests with the generic no-pid error and fails any group run on that host. No migration. Landing needs no restart.

## Seen before

- **Searched:** both Studio attempts of pull request 4731, the kept failure details, the macOS launch log and the current GUI header
- **Found:** 15 Dec 2026: pull request 4731 hit pending launches on both attempts, and a temporary job registered with zero starts while the domain was in on-demand-only mode
- **Differs:** the helper names this host condition after cleanup and keeps the ordinary failure elsewhere

## Second-pass review

**Reviewer:** Small Failures and Big Delays (non-author), 15 Dec 2026: CONCUR on d6112874 tree 30259779, covering the implementation, both runtime skips tied only to the typed host-unavailable error, and the unchanged fallback rules; checked the live Studio header and the negative cases
