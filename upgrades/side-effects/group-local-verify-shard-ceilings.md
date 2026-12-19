# Side-Effects Review — Group: higher opt-in test shard limits (ten integration, eight end-to-end)

**Version / slug:** `group-local-verify-shard-ceilings`

**Change class:** correction — corrects: observed: on 18 Dec 2026 the M5 took 18m02s on #4762 at the previous shard limits with median CPU use of 49.2 percent — surface: Local Verify per-machine lane shard limits

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Higher opt-in shard limits for the integration and end-to-end lanes, defaults unchanged (Chief 0b6135a4) | local-verify-shard-ceilings.md | screened on the Mini on main cbdec169 (focused route); the receipt is named in the description |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** cut on main cbdec169 (release v1.3.2239), the code commit's only parent.
- **Before READY:** the Mini focused route runs the change once, with no retry. These records change no code or test file.

## Saved-value caveat
A machine that already stores an integration count of 6 to 10, or an end-to-end count of 5 to 8, used to fall back to the default; after this change that saved count takes effect. Checked on 18 Dec (Scaling f753a95f, Machine Stewardship 15177502): no machine stores such a count; the Mini uses 1/1 (integration/end-to-end), the Studio 3/2 and the M5 5/4, all inside the old ranges, so nothing changes until a setting is raised on purpose. Only the M5 is scheduled for tuning; the Studio and the Mini stay at their defaults (Chief 0b6135a4).

## Self-action
unbounded-self-action: none; none added: the change raises two fixed limits; nothing starts, retries or repeats on its own.

## Signal vs authority
No authority added: more processes run the same tests under the same pass rules.

## Multi-machine posture
A verifier change: orchestrator.ts is in the hashed verifier import graph, so it needs the paired installation, the Studio first and then the peers.

## Rollback cost
Restore the last measured machine settings in an idle gap; reverting the code changes the verifier again and is installed the same paired way. Nothing is stored.

## Seen before

- **Searched:** Local Verify shard reviews in upgrades/side-effects
- **Found:** 2026-10-27 (local-verify-balanced-shards); 2026-11-24 (local-verify-five-integration-shards)
- **Differs:** this raises the opt-in range for both slow lanes and keeps the defaults and the balancing

## Second-pass review

**Reviewer:** Small Failures (non-author), 18 Dec 2026. Review 96a171b5 on the patch; 7196963e confirmed the identical patch on cbdec169; d02fba39 confirmed the test-only fixture correction in 875be5aa after the first screen failed.
