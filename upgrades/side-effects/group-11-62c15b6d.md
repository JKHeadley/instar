# Side-Effects Review — Group 11 composition (four changes on main 62c15b6d)

**Version / slug:** `group-11-62c15b6d`

**Change class:** correction — corrects: observed: Group 11 joins four separately reviewed changes into one publish on main 62c15b6d, and the publisher needs one trace that covers every changed src and test file of the combined tree — surface: the combined tree only; each member keeps its own record

## What this composition holds

| Member | Files | Record | Review | Screens |
|---|---|---|---|---|
| Six more graph test files hold their fixture sockets open and close their servers (prevention, same class as #4659's keepalive) | tests/integration/graph-witness-membership.test.ts, tests/integration/graph-native-source-upload.test.ts, tests/integration/conversation-graph-source-recovery.test.ts, tests/e2e/conversation-graph-replication-lifecycle.test.ts, tests/integration/graph-witness-source-recovery.test.ts, tests/unit/conversation-graph-replication-security-review.test.ts | graph-keepalive-six.md | Scaling the Test Line, CONCUR on ce99f371, delta CONCUR on 20a401ee | 875 push, 876 full |
| The native capture reader keeps a child's output when the child exits before the first read (native-capture-receiver retried on main 82943301) | src/import/nativeCaptureSource.ts; tests/unit/native-capture-source-early-exit.test.ts | native-capture-early-exit.md | Identity and Security Levels, HOLD on db57f07c, CONCUR on 5c36b876 | 879 |
| The timed-sync test waits until the recorder has freed its one place (timed-sync-log retried on main 82943301) | src/monitoring/SyncCallRecorder.ts; tests/integration/timed-sync-log.test.ts | timed-sync-place-freed.md | Scaling the Test Line, CONCUR on 168802d2 | 880, 881 |
| The principal-coherence test stops its server before removing its folder (retried on main 20227e79) | tests/integration/principal-coherence-signal.test.ts | principal-coherence-teardown.md | Identity and Security Levels, CONCUR on 50975a9f | 882, 883 |

## Decision points
- **No shared file:** no file is changed by two members; the combined tree's 23 changed paths against main 62c15b6d equal the members' union (11 src and test files, 8 member records, 4 member traces).
- **Built by three-way merge:** each final tree was merged onto main 62c15b6d from its own base (main 82943301 for graph-keepalive-six, main 62c15b6d for the other three), with no conflicts and nothing edited by hand.
- **Two src files, each read by a non-author:** nativeCaptureSource.ts (pipes the child's output at spawn, with an error listener from creation) and SyncCallRecorder.ts (a read-only pending count in stats()). Neither calls the other or any other member's change.
- **One publish:** saves a separate full check per member.

## Self-action
unbounded-self-action: closed. No new action beyond the members' own records.

## Signal vs authority
No change beyond the members' own records.

## Multi-machine posture
As each member's record states.

## Rollback cost
Revert the combined commit, or one member's files; no member depends on another.

## Seen before

Searched: group composition trace | combined tree side-effects (traces on main, today)
Found: group-3-8d575ee4 through the folded Group 9 and 10 (#4660, today), the same shape
Differs: four members, no shared file.

## Second-pass review

**Reviewer:** One Decision Card, composition read: four members touch separate files; union equals the members; concur.
