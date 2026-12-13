# Side-Effects Review — Group 17 composition (four changes on main ac3dec64 (Group 16 landed as #4666))

**Version / slug:** `group-17-ac3dec64`

**Change class:** correction — corrects: observed: Group 17 joins four separately reviewed changes into one publish on main ac3dec64 (Group 16 landed as #4666), and the publisher needs one trace that covers every changed src, test and script file of the combined tree — surface: the combined tree only, each member keeps its own record

## What this composition holds

| Member | Record | Review |
|---|---|---|
| Secret output goes only to a destination the caller names, never through an unsafe redirection | secret-get-private-delivery.md | its own record |
| A signed device paging back in a Telegram conversation gets the App messages that belong to that page | telegram-signed-history-boundary.md | its own record |
| A graph inventory start uses a fresh connection and is sent to one address at most | graph-inventory-fresh-connection.md | its own record |
| An optional per-peer load ceiling for verify offers, off when absent | verify-peer-load-ceiling.md | its own record |

## Decision points
- **Shared with earlier changes:** four files are also changed on main or by Groups 15 and 16: scripts/safe-merge.mjs and src/core/PostUpdateMigrator.ts carry exactly the secret-delivery change, and src/localVerify/LocalVerifyService.ts and src/localVerify/localVerifyWiring.ts carry exactly the load-ceiling change, on top of the parent (One Decision Card's composition read). The three-way merges were clean and the composition screen runs those files' tests.
- **No overlap among the members:** secret delivery touches the secret helper, migrator, templates and skill text; the history boundary touches the conversation routes and store; the graph change touches the witness client and replication runtime; the load ceiling touches local verify.
- **Each member screened before composition;** the whole-group screen is named in the commit message.
- **One publish:** saves a separate full check per member.

## Self-action
unbounded-self-action: n/a. Secret delivery: the caller selects the consumer, and the skill step replaces fixed sentences once, so nothing repeats on its own. History boundary: a read-path change with no action. Graph inventory: removes a resend, a start goes to one address at most. Load ceiling: off when absent, and when set it only restricts new verify offers.

## Signal vs authority
No change beyond the members' own records.

## Multi-machine posture
As each member's record states.

## Rollback cost
Revert the combined commit, or one member's files; the members do not depend on each other.

## Seen before

Searched: group composition trace | combined tree side-effects (traces on main, 2026-12-13)
Found: group-15-ddee151e and group-16 (2026-12-13), the same shape
Differs: four members, on main after Group 16 landed.

## Second-pass review

**Reviewer:** One Decision Card, an independent session, 13 Dec 04:40 PT: composition CONCUR on code tree 97f4602d over cd39d00e: 58 paths each byte-equal to one member (26 #3899, 9 #3936, 11 #3933, 10 #4028); the 4 shared files carry exactly each member's change on top of main. Since that read only this group record and its trace were renamed for the landed parent ac3dec64 (#4666, tree unchanged).
