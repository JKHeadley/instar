# Side-Effects Review — Group 42 composition (three changes on 74b96d7b)

**Version / slug:** `group-42-74b96d7b`

**Change class:** correction — corrects: observed: Group 42 publishes three separately reviewed changes on group 41b's commit 74b96d7b (its squash carries tree e8d4214b), after car 1's landing, and the publisher needs one group record and one trace that covers every changed src and test file — surface: the combined tree's records only; no code of its own

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| POST /sessions/spawn can name the subscription account (account fix) | spawn-named-account.md | combined Mini run on this tree |
| A failed base read on a stacked hand-off keeps its green for one retry (retry change) | stacked-base-read-retry.md | combined Mini run on this tree |
| The isolation re-run walk follows the test runner's aliases and refuses unaliased workspace packages (alias change) | isolation-workspace-alias.md | combined Mini run on this tree |

Each member's own record carries its review, change class, rollback and self-action declaration.

## Decision points
- **Joined by merge:** the three were built on three bases (the account fix on group 41's ede921b8, the retry change on group 40's b62c6467, the alias change on car 1's code 3c4c9c1f) and joined onto group 41b's commit 74b96d7b by three-way merges without conflict. The retry change's earlier group record and group trace (group-41fb) are left out so this record is the one group record.
- **Re-run on the new base:** every member's own test files plus every test file that imports a changed module directly (one hop, static, dynamic and type imports) are re-run together on this tree on the Mini, with the type check on the exact head; that run is the publish condition (Chief's rules, 13 Dec 19:17, 19:59 and 20:03).
- **Left out:** car 2 shares tests/unit/localVerify/orchestrator.test.ts with the alias change's one-hop list, so it goes after this group; the portable restore fix is parked to Monday.

## Interaction between members
The retry change and group 41b (already on main) both edit src/localVerify/LocalVerifyService.ts; the merge is clean and the combined run covers it. The alias change alters the isolation walk; the retry change alters the stacked hand-off read; the account fix alters session spawn placement in routes.ts. No member reads state another writes.

## Self-action
unbounded-self-action: carried by each member record.

## Signal vs authority
Carried by each member record.

## Multi-machine posture
Same on every machine.

## Rollback cost
Revert the commit; each member also reverts alone.

## Seen before

Searched: group composition trace | combined tree side-effects (records on main, 2026-12-13)
Found: 2026-12-13, group-41b (five members) and group-40fb (one), the same shape
Differs: the slot after group 41b: the account fix and the retry change held since group 41's re-cut, plus car 1's alias follow-up.

## Second-pass review

**Reviewer:** One Decision Card (non-author of the account fix and the alias change; author of the stacked-base read retry, whose non-author reviews are in its own record), 13 Dec 2026 20:21 PT: CONCUR on the account fix and the alias change as re-applied onto 41b over car 1 (group code tree 758714ce). Account fix (sessionSpawnAccountPin.ts and its use in POST /sessions/spawn, read in tree 0d0bf038): a named accountId is resolved before any placement and refused plainly, never swapped, when it is malformed, unknown, of an unsupported or different framework, not active, identity-drifted or without a login home, or combined with targetMachineId; a pinned spawn stays on this machine (placement skipped, name lock and bound-name answer kept), a forwarded spawn carrying a pin is refused, and the pin reaches SessionManager as accountPin with the account's framework. Alias change (runtimeImportGraph.ts in db9a7256): the walk follows each lane's configured aliases exactly (unit and e2e: threadline-core and the supertest wrapper; integration: the wrapper only), keeps supertest/index.js external, refuses other bare imports that name a workspace package, and its caches are cleared per walk; the test reads the three real vitest configs, so a config change that drifts from LANE_ALIASES fails it. Both re-apply cleanly; the group's required list (own tests plus direct importers) and the type check on the exact head are run before publish.
