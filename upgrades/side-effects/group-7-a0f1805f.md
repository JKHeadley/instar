# Side-Effects Review — Group 7 composition (three changes on the Groups 5 and 6s commit a0f1805f)

**Version / slug:** `group-7-a0f1805f`

**Change class:** correction — corrects: observed: Group 7 joins three separately reviewed changes into one publish on the Groups 5 and 6s commit a0f1805f (a re-parent onto main after that landing, not stacked), and the publisher needs one trace that covers every changed src and test file of the combined tree — surface: the combined tree only; each member keeps its own record

## What this composition holds

| Member | Files | Record | Review |
|---|---|---|---|
| Sessions a restart ended are listed, part A (#3439, tree 8290c80f) | src/core/BootSessionCensus.ts, src/core/bootSessionCensusStartup.ts, src/commands/server.ts, src/server/routes.ts, src/core/FileClassifier.ts, src/core/WriteDomainRegistry.ts, src/data/awareness/boot-session-census.md; tests/unit/boot-session-census.test.ts, tests/unit/boot-session-census-startup.test.ts, tests/unit/file-classifier.test.ts, tests/integration/boot-census-routes.test.ts, tests/e2e/boot-census-wiring.test.ts | restart-lock-continuity-a.md | its record's reviewer lines (two independent reads); the 8290c80f revision fixes the CMT-1940 lint finding only |
| Graph transport cause label (bb20f8f2) | src/core/transportFailureClass.ts, src/core/GraphWitnessClient.ts, src/server/ConversationGraphDefault.ts, src/server/ConversationGraphReplicationRuntime.ts; tests/unit/transportFailureClass.test.ts, tests/unit/conversation-graph-default-report-throttle.test.ts | graph-transport-cause.md | Scaling the Test Line, CONCUR on dea98330 and on the peerRaw addition 7e0673c0; the later code-list test pattern change (9e57581d) is test-only |
| Two test races from main's first pass (dd8f00bc) | tests/unit/deadlineExec.test.ts, tests/integration/codex-arm-self-destruct-real-tmux.test.ts | retry-test-races.md | Identity and Security Levels, CONCUR on d7b8aaed (later change: a test comment only) |

## Decision points
- **Merged in order, all clean:** #3439, retry-test-races, graph-transport-cause (Turns). No file is changed by two members. graph-fixture-keepalive left this group at its screen and goes in a later group.
- **The cause label is the check:** graph-transport-cause labels the next graph transport failure, which tells whether the separate keep-alive fix (a later group) addresses the right mechanism.
- **Timing change double-screened:** retry-test-races changes a test limit (800 ms to 3 s) and is screened on the full and push configs.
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
Found: group-3-8d575ee4, group-4-5c1056f6, group-5-swap-link-counts and group-6s-195730dc (today), the same shape
Differs: different members; nothing else.

## Second-pass review

**Reviewer:** One Decision Card, composition read: the four members touch separate files; concur. (Read on the four-member group; this group is three of those four, unchanged.)
