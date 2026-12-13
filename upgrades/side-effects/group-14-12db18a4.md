# Side-Effects Review — Group 14 composition (three changes on main 12db18a4 (Group 13 landed))

**Version / slug:** `group-14-12db18a4`

**Change class:** correction — corrects: observed: Group 14 joins three separately reviewed changes into one publish on main 12db18a4 (Group 13 landed), and the publisher needs one trace that covers every changed src, test and script file of the combined tree — surface: the combined tree only; each member keeps its own record

## What this composition holds

| Member | Record | Review |
|---|---|---|
| The normal-CLI owned-boot end-to-end test runs its child npm offline and retries its final folder removal | normal-cli-boot-offline-npm.md | Scaling the Test Line, non-author concurrence |
| The planned-act cold read waits, within a load-scaled deadline, for its frontier debt record before it exits, and names the cause when none is written | planned-act-await-debt.md | Scaling the Test Line, non-author concurrence |
| Local Verify waiting requests keep their place after a quiet interval or when the waiting list fills (#3937) | local-verify-durable-waiters.md | Project Momentum (Codex), independent of the rebuild author |

## Decision points
- **Shared file with the parent:** src/localVerify/serviceSeams.ts is changed by #3937 here and by #4021 in Group 13 (landed in 12db18a4). The merged file carries both changes; One Decision Card reads it.
- **Each member screened alone and green before composition** (CLI-boot 892/893, planned-act 904/905, #3937 896); the whole-group screen is named in the commit message.
- **One publish:** saves a separate full check per member.

## Self-action
unbounded-self-action: guard, from local-verify-durable-waiters (the retry batch is bounded by the sweep size, interval, queue cap, line health and exact revision, and reuses ordinary admission). The other two members are tests only.

## Signal vs authority
No change beyond the members' own records.

## Multi-machine posture
As each member's record states.

## Rollback cost
Revert the combined commit, or one member's files; serviceSeams.ts reverts to Group 13's version with #3937.

## Seen before

Searched: group composition trace | combined tree side-effects (traces on main, 2026-12-13)
Found: group-12-62c15b6d and group-13-e3326943 (2026-12-13), the same shape
Differs: three members, one file shared with the parent group.

## Second-pass review

**Reviewer:** One Decision Card, an independent session, 13 Dec 02:34 PT: composition CONCUR on 3e8a23c7 over 6686d5a4: 23 paths each byte-equal to one member (4 CLI-boot, 5 planned-act, 13 #3937); serviceSeams.ts carries exactly #3937's change on top of #4021's. Main 12db18a4 (Group 13 landed, 13 Dec 02:55 PT) has the same tree as 6686d5a4, so that read holds unchanged. Since that read only records changed: this group record and its trace were added, and one member trace (local-verify-durable-waiters 730db335) carries an opaque sessionId in place of a session name.
