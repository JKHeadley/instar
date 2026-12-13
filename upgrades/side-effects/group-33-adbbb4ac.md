# Side effects: group-33-adbbb4ac (group carrier)

This record adds no code. It carries four already-reviewed changes landed together as one group, on the guard fix's commit (adbbb4ac, PR #4683), so the line runs one full check instead of four. Each member keeps its own side-effects record, with its own change class, review and rollback.

**Change class:** correction — corrects: observed: four separately reviewed changes (the claim arbiter neither-clause fix, car B items 5+9 and 1+3, and the pre-push import-scan tests) publish as one group on the guard fix's commit, and the publisher needs one group record and one trace that covers every changed src and test file — surface: the combined tree only, each member keeps its own record

## Members

- Claim arbiter normalises a "neither" clause (`claim-arbiter-neither-clause-normalise`): an arbiter answer that labels a clause "neither" but leaves its other fields off or wrong is no longer thrown away as a parse failure.
- Lease truth source and sustained-dark speaker owner (`lease-relinquish-truth-source-and-sustained-dark`): a missing poll record no longer counts as a wedged lease, and another machine speaks for a dark owner only after three dark checks in a row.
- Promise revive cap, dead-session check and claim sampling (`promise-revive-cap-dead-session-and-claim-sampling`): a promise counts as gone once its bound session is dead; real revives are capped at six a day, and a held revive still sends the honest status; claim sampling follows observe-only.
- Pre-push import-scan tests (`pre-push-import-scan-tests`): tests only, for the pre-push test discovery.

## What changes for users

Nothing beyond what each member already describes in its own side-effects record.

## Member trees in this union

Built on the guard fix's commit adbbb4ac (tree 999b9f6f). The code equals screen 1025's tree b5486a7a: claim arbiter 49b32ad8, lease 6bb1c46f, promise ba28ef3f, import-scan f132ad08. Each member's paths equal its own tree, except the promise member's `src/commands/server.ts` and `src/core/types.ts`, which landed groups beneath also changed; their diff carries exactly the promise member's own added and removed lines. This group was six members until two left: the guard fix landed alone first (#4683), and car B items 4+7 left after screen 1024 found its config-defaults test map out of date; 4+7 follows separately.

## Interaction between members

No two members change the same file.

One behavioural interaction: the promise beacon asks the speaker election before reviving a promise on a machine that may not own its topic. With the lease member, a standby machine now falls through for a dark owner only after three dark checks, so a revive there can wait up to two more beacon checks. The beacon's cadence is at least 60 seconds and doubles while nothing changes, up to 6 hours, so that is typically 20 to 40 minutes at the default cadence, and can be hours on a backed-off beacon. Only a dark owner's promise waits. Every wait is audited as `not-owner`, and the owning machine, if alive, revives as before. That trade is the point of the lease member: no second voice on a short miss.

## Seen before

Searched: group composition trace | combined tree side-effects (records on main, 2026-12-13)
Found: 2026-12-13, group-30 (four changes), group-31 (six changes) and group-32 (one change) records, the same shape
Differs: the first group cut down from a larger screened union (six to four) and re-parented onto a group of one that landed first.

## Second-pass review

**Reviewer:** One Decision Card, an independent session that wrote none of this change, 13 Dec 2026 15:05 PT: CONCUR on the group composition: four members, each with its own non-author CONCUR (claim arbiter neither-clause normalise; lease relinquish truth source and sustained dark; promise revive cap, dead session and claim sampling; pre-push import-scan tests); car B 4+7 removed after screen 1024; the four's paths land unchanged over the guard fix; screened GREEN on the exact union in screen 1025 (15:25:35 PT, receipt head ac8c2606, tree b5486a7a), tsc-1025 rc 0.

## Class-Closure Declaration

No new class: this record adds no code; each member carries its own declarations.
