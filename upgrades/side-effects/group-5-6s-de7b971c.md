# Side-Effects Review — Groups 5 and 6s composition (eight changes on main de7b971c)

**Version / slug:** `group-5-6s-de7b971c`

**Change class:** correction — corrects: observed: Groups 5 and 6s join eight separately reviewed changes into one publish on main de7b971c (one run instead of two, Chief 20:07), and the publisher needs one trace that covers every changed src, test, script and package file of the combined tree — surface: the combined tree only; each member keeps its own record

## What this composition holds

Group 5 (the tested #4656 tree ea62c407):

| Member | Files | Record | Review |
|---|---|---|---|
| Swap work gate counts Claude background tasks at an idle prompt as idle (tree 7e409cb4) | src/core/SwapWorkGate.ts, src/core/SessionManager.ts, src/core/SessionRefresh.ts, src/commands/server.ts; tests/unit/swap-work-gate.test.ts, tests/unit/session-refresh-work-gate.test.ts, tests/unit/mcp-children-are-baseline.test.ts | swap-gate-claude-background-idle.md | its record's own second-pass section (independent reviewer) |
| Network-free link check (tree 54fdb219) | src/templates/scripts/convergence-check.sh, src/core/PostUpdateMigrator.ts; tests/unit/convergence-check-url-resolves.test.ts | url-check-network-free.md | an independent reader, 12 Dec 2026 |
| Alignment-map count checks, parts 1 and 2 (trees f9353ff4, then ced221d9) | scripts/lint-alignment-map-counts.mjs, package.json; tests/unit/lint-alignment-map-counts.test.ts, tests/unit/lint-chain-completeness.test.ts | alignment-map-count-check.md, alignment-map-count-check-2.md | each record's own reviewer line |

Group 6s (four small fixes):

| Member | Files | Record | Review |
|---|---|---|---|
| Recorded failure rerun (1bfc8404) | src/localVerify/recordedFailureRerun.ts, src/localVerify/LocalVerifyService.ts, src/localVerify/localVerifyRoutes.ts, src/data/state-coherence-registry.json, src/data/awareness/local-verify-rerun-failure.md; tests/unit/localVerify/recordedFailureRerun.test.ts, tests/integration/local-verify-rerun-failure-route.test.ts, tests/e2e/local-verify-recorded-failure-rerun-lifecycle.test.ts | local-verify-recorded-failure-rerun.md | its record's reviewer line |
| Read check: an ended non-Claude session cannot tell (7b7f38c8) | src/messaging/recipientTranscriptRead.ts; tests/unit/delivered-means-read.test.ts | read-check-ended-other-framework.md | its record's second-pass section |
| Resume heartbeat probe deadline (84c74e30) | src/core/ResumeHeartbeat.ts; tests/integration/resume-heartbeat-health-concurrency.test.ts | resume-probe-deadline.md | Scaling the Test Line, CONCUR on 44715293 |
| Restart fence owner (0b64b251) | src/core/AutoUpdater.ts; tests/unit/AutoUpdater-restart-holds.test.ts | restart-fence-owner.md | Safe Build Updates, CONCUR on b7581a09 |

## Decision points
- **A pure re-parent:** main's tree equals Group 4's head tree, so this content is exactly the tested #4656 tree plus Group 6s's four fixes (Turns). Group 6s carries ODC's two tree fixes (the rerun record's ladder line, a silent-fallback marker).
- **File-disjoint:** no file is changed by two members. src/commands/server.ts is the swap gate's only.
- **One group record and one group trace:** the two earlier group records and traces are removed from this tree; this record replaces both.
- **One publish:** one run instead of two.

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
Found: group-3-8d575ee4 and group-4-5c1056f6 (on main), and the separate Group 5 and Group 6s records this one replaces
Differs: two groups in one publish; nothing else.

## Second-pass review

**Reviewer:** One Decision Card, non-author second-pass read on the re-cut: the eight members touch separate files; the trace covers all 28 verifier-scope paths against main; concur.
