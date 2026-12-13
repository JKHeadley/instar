# Side-Effects Review — Group 31 composition (six changes on c7a769d5: rung 3 squash-audit warning, rung 6 page sequence, item 8 peer-dark, item 5 reporter-input tests, fold-call gate, e2e teardown)

**Version / slug:** `group-31-c7a769d5`

**Change class:** correction — corrects: observed: Group 31 publishes six separately reviewed changes on main c7a769d5 (Group 32 and Group 33 joined with the teardown fix as one full group, Chief 13:12:34), and the publisher needs one group record and one trace that covers every changed src, test and script file — surface: the combined tree only, each member keeps its own record

## What this composition holds

| Member | Record | Review |
|---|---|---|
| Warn about changed audit inputs before booking (Throughput rung 3) | squash-audit-preflight.md | One Decision Card (non-author), CONCUR 9cd9c68e |
| The status reconciler refuses an open-PR page sequence it cannot prove whole (Throughput rung 6) | reconciler-page-sequence.md | One Decision Card (non-author), CONCUR 8a8d207b |
| While the peer-dark notice is live, a dark peer no longer raises an owner Attention item (Gap Fixes item 8) | peer-dark-live-no-owner-item.md | One Decision Card (non-author), CONCUR 13 Dec 12:32 PT on d1c25f37, delta CONCUR on 6b9dbcd8 |
| How verification keeps evidence when an error report is incomplete: seven reporter-input cases, test only (#3739 item 5) | local-verify-reporter-input-tests.md | One Decision Card (non-author), CONCUR 13 Dec 12:25 PT |
| The fold-call isolation gate's locked-launch negative needs that launch's own request (Small Failures) | fold-gate-locked-launch-own-prompt.md | Increasing Throughput (non-author), CONCUR 19e144b2; One Decision Card CONCUR |
| A real-server e2e teardown waits for the server and retries its temp folder removal (Small Failures) | e2e-server-teardown-waits-and-retries.md | One Decision Card (non-author), CONCUR f03840a0 |

## Decision points
- **No shared file between members:** rung 3: scripts/landing-preflight.mjs and its test; rung 6: src/localVerify/reconcilerSeams.ts, serviceSeams.ts, scripts/local-verify-floor.* and their tests; item 8: one condition in src/commands/server.ts and tests/unit/a2a-peer-dark.test.ts; item 5: tests/unit/localVerify/failureEvidence.test.ts; fold-call: tests/integration/foldCallIsolationGateHarness.ts; teardown: tests/e2e/job-launch-lifecycle.test.ts and the new tests/helpers/stopAndRemove.ts.
- **src/commands/server.ts:** item 8 changes one condition plus two comment lines inside the large server function, no new wiring block (Chief 12 Dec 08:45 limit respected).
- **The teardown fix protects later runs:** it closes the job-launch-lifecycle ENOTEMPTY race that failed #4680's Studio run and a 6 Dec main run; its three repeat screens ran on the Mini.
- **No docs/audits path.**
- **Screened as composed:** the union screen on this exact code tree is named in the commit message.

## Self-action
unbounded-self-action: n/a, for all six. Rung 3 prints a warning before booking and changes no exit status; rung 6 refuses an unprovable page sequence and adds no action; item 8 removes owner Attention raises while the peer-dark notice is live and starts nothing; item 5, the fold-call gate and the teardown are tests (the teardown retry is bounded at 10 s and ends in a warning).

## Signal vs authority
No change beyond the members' own records.

## Multi-machine posture
As each member's record states.

## Rollback cost
Revert the commit; each member's own record names its rollback.

## Seen before

Searched: group composition trace | combined tree side-effects (records on main, 2026-12-13)
Found: 2026-12-13, group-30 record (four changes), the same shape
Differs: the first group of six under the M5-alone mode.

## Second-pass review

**Reviewer:** One Decision Card, an independent session that wrote none of this change, 13 Dec 2026 13:56 PT: CONCUR on the group composition: six members, each with its own non-author CONCUR (peer-dark live no owner item, read as the owner-card reader; incomplete PR page runs fail the read; squash-audit advisory; e2e teardown waits and retries; seven reporter-input cases; fold-call own-launch proof); they share no file; screened GREEN on the exact union in screen 1018, tsc-1018 rc 0.
