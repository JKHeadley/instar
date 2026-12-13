# Side-Effects Review — Group 12 composition (seven changes on main 62c15b6d)

**Version / slug:** `group-12-62c15b6d`

**Change class:** correction — corrects: observed: Group 12 joins seven separately reviewed changes (Group 11's four, whose own merge step failed after its green, and three more) into one publish on main 62c15b6d, and the publisher needs one trace that covers every changed src and test file of the combined tree — surface: the combined tree only; each member keeps its own record

## What this composition holds

| Member | Files | Record | Review | Screens |
|---|---|---|---|---|
| Six more graph test files hold their fixture sockets open and close their servers (prevention, same class as #4659's keepalive) | tests/integration/graph-witness-membership.test.ts, tests/integration/graph-native-source-upload.test.ts, tests/integration/conversation-graph-source-recovery.test.ts, tests/e2e/conversation-graph-replication-lifecycle.test.ts, tests/integration/graph-witness-source-recovery.test.ts, tests/unit/conversation-graph-replication-security-review.test.ts | graph-keepalive-six.md | Scaling the Test Line, CONCUR on ce99f371, delta CONCUR on 20a401ee | 875 push, 876 full |
| The native capture reader keeps a child's output when the child exits before the first read (native-capture-receiver retried on main 82943301) | src/import/nativeCaptureSource.ts; tests/unit/native-capture-source-early-exit.test.ts | native-capture-early-exit.md | Identity and Security Levels, HOLD on db57f07c, CONCUR on 5c36b876 | 879 |
| The timed-sync test waits until the recorder has freed its one place (timed-sync-log retried on main 82943301) | src/monitoring/SyncCallRecorder.ts; tests/integration/timed-sync-log.test.ts | timed-sync-place-freed.md | Scaling the Test Line, CONCUR on 168802d2 | 880, 881 |
| The principal-coherence test stops its server before removing its folder (retried on main 20227e79) | tests/integration/principal-coherence-signal.test.ts | principal-coherence-teardown.md | Identity and Security Levels, CONCUR on 50975a9f | 882, 883 |
| The disk steward counts macOS purgeable space in its disk levels and the app upload floor (#4414) | src/monitoring/DiskSteward.ts, src/monitoring/diskSteward/freeSpace.ts, src/monitoring/diskSteward/wiring.ts, src/core/AppMediaStore.ts; tests/unit/diskSteward-freeSpace.test.ts | disk-steward-purgeable-aware-free.md | Tier 1 by its own record (it changes the input a monitor reads; no gate or block decision), no second pass required | 887 (the bundle) |
| Script runners turned on for the fleet as the next jobs ladder rung (#4491, CMT-3489) | src/config/ConfigDefaults.ts, src/core/PostUpdateMigrator.ts, src/core/devGatedFeatures.ts, src/scheduler/JobScheduler.ts; tests/e2e/job-cost-lifecycle.test.ts, tests/integration/health-check-script-runner-route.test.ts, tests/unit/job-cost-runner/JobScheduler-post-gate-definition.test.ts, tests/unit/job-cost-runner/JobScheduler-script-runner.test.ts | jobs-scriptrunners-fleet.md | Codex read-only reviewer runs, three rounds, final on 847864d0 | 887 (the bundle) |
| The locked-proof tool takes a closed --fixture option for a second throwaway account (#4034) | scripts/locked-proof/create-proof-user.sh, scripts/locked-proof/remove-proof-user.sh; tests/unit/locked-proof-driver.test.ts | locked-proof-switch-fixture.md | independent second-pass subagent, concur | 887 (the bundle) |

## Decision points
- **One combined tree, screened whole:** this is Momentum's screening bundle 09d70bbd (screen 887), Group 11's four plus the three, built on main 62c15b6d; Group 11's own group record, trace and decision record are not carried, so this is the one group record. Group 11's 23 member paths are byte-equal to #4661's commit cf74115a. No file is changed both by one of Group 11's four and by one of the three; within the three, each member's files are its own (from each member's own trace coveredFiles).
- **Carried, not re-cut:** #4661 (Group 11) stays open until this lands and is then closed as carried; #4414, #4491 and #4034 are carried here likewise.
- **Src files read by their members' reviewers:** Group 11's two (nativeCaptureSource.ts, SyncCallRecorder.ts) and the three members' files as each record states; no member calls another's change.
- **One publish:** saves a separate full check per member.

## Self-action
unbounded-self-action: n/a. No member adds a self-triggered loop: locked-proof (message text only) and disk-steward (a read-only probe at most once per 10 minutes) declare n/a in their own traces; jobs-scriptrunners-fleet declared none, and it only changes which body an already-scheduled job runs, with no new restart, retry, respawn, notify or kill; Group 11's two src changes pipe a spawned child's output at spawn and add a read-only counter. The union trace carries this declaration.

## Signal vs authority
No change beyond the members' own records.

## Multi-machine posture
As each member's record states.

## Rollback cost
Revert the combined commit, or one member's files; no member depends on another.

## Seen before

Searched: group composition trace | combined tree side-effects (traces on main, today)
Found: group-3-8d575ee4 through the folded Group 9 and 10 (#4660, today), the same shape
Differs: seven members, the carried Group 11 plus three.

## Second-pass review

**Reviewer:** One Decision Card, an independent session that built none of these members or the bundle, composition read on 09d70bbd against main 62c15b6d: Group 11's 23 paths byte-equal to its own; the other 33 split cleanly among #4034, #4414 and #4491, each byte-equal to its head or differing only by newer main content with the member's own change line for line; no path in two members, nothing outside the seven; concur.
