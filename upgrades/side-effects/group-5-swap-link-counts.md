# Side-Effects Review — Group 5 composition (swap gate, network-free link check, two alignment-map count checks)

**Version / slug:** `group-5-swap-link-counts`

**Change class:** correction — corrects: observed: Group 5 joins four reviewed changes into one publish, and the publisher needs one trace that covers every changed src, test and script file of the combined tree — surface: the combined tree only; each member keeps its own record

## What this composition holds

| Member | Files | Record | Review |
|---|---|---|---|
| Swap work gate counts Claude background tasks at an idle prompt as idle (tree 7e409cb4) | src/core/SwapWorkGate.ts, src/core/SessionManager.ts, src/core/SessionRefresh.ts, src/commands/server.ts; tests/unit/swap-work-gate.test.ts, tests/unit/session-refresh-work-gate.test.ts, tests/unit/mcp-children-are-baseline.test.ts | swap-gate-claude-background-idle.md | its record's own second-pass section (independent reviewer) |
| Network-free link check (tree 54fdb219) | src/templates/scripts/convergence-check.sh, src/core/PostUpdateMigrator.ts; tests/unit/convergence-check-url-resolves.test.ts | url-check-network-free.md | an independent reader, 12 Dec 2026 |
| Alignment-map count checks, parts 1 and 2 (trees f9353ff4, then ced221d9) | scripts/lint-alignment-map-counts.mjs; tests/unit/lint-alignment-map-counts.test.ts | alignment-map-count-check.md, alignment-map-count-check-2.md | each record's own reviewer line |

## Decision points
- **File-disjoint:** no file is changed by two members (Turns checked; the table above lists each member's files). Each test file belongs to one member.
- **One publish:** saves a separate full check per member.

## Self-action
unbounded-self-action: closed. No new action beyond the members' own records.

## Signal vs authority
No change beyond the members' own records.

## Multi-machine posture
As each member's record states.

## Rollback cost
Revert the combined commit, or one member's hunks; the members are independent.

## Seen before

Searched: group composition trace | combined tree side-effects (traces on main, today)
Found: group-3-8d575ee4 and group-4-5c1056f6 (today), the same shape
Differs: different members; nothing else.

## Second-pass review

**Reviewer:** One Decision Card, an independent session that wrote none of this composition record, 12 Dec 2026, as composition reader: the four members are file-disjoint.
