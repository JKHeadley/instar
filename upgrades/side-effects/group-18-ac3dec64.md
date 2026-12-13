# Side-Effects Review — Group 18 composition (three changes on main ac3dec64)

**Version / slug:** `group-18-ac3dec64`

**Change class:** correction — corrects: observed: Group 18 joins three separately reviewed changes into one publish on main ac3dec64, and the publisher needs one trace that covers every changed src, test and script file of the combined tree — surface: the combined tree only, each member keeps its own record

## What this composition holds

| Member | Record | Review |
|---|---|---|
| A signed device paging back in a Telegram conversation gets the App messages that belong to that page | telegram-signed-history-boundary.md | its own record |
| A graph inventory start uses a fresh connection and is sent to one address at most | graph-inventory-fresh-connection.md | its own record |
| An optional per-peer load ceiling for verify offers, off when absent | verify-peer-load-ceiling.md | its own record |

## Decision points
- **Shared with earlier changes:** the load-ceiling change touches src/localVerify/LocalVerifyService.ts and src/localVerify/localVerifyWiring.ts, also changed by Groups 15 and 16, already on main; the composition read confirms it carries exactly its own change.
- **No overlap among the members:** the history boundary touches the conversation routes and store; the graph change touches the witness client and replication runtime; the load ceiling touches local verify.
- **Each member screened before composition;** the whole-group screen is named in the commit message.
- **One publish:** saves a separate full check per member.

## Self-action
unbounded-self-action: n/a. History boundary: a read-path change with no action. Graph inventory: removes a resend, a start goes to one address at most. Load ceiling: off when absent, and when set it only restricts new verify offers.

## Signal vs authority
No change beyond the members' own records.

## Multi-machine posture
As each member's record states.

## Rollback cost
Revert the combined commit, or one member's files; the members do not depend on each other.

## Seen before

Searched: group composition trace | combined tree side-effects (traces on main, 2026-12-13)
Found: group-16 and group-17 (2026-12-13), the same shape; group 17 failed on a member now left out
Differs: three members, on main.

## Second-pass review

**Reviewer:** One Decision Card, an independent session, 13 Dec 05:34 PT: composition CONCUR on code tree 20923182 over ac3dec64: 32 paths each byte-equal to one member (9 #3936, 11 #3933, 10 #4028), and LocalVerifyService.ts and localVerifyWiring.ts carry exactly #4028's change on top of main. Since that read only #4028's records changed (Momentum's dated Seen before and its re-digested traces).
