# Side-Effects Review — Group 25 composition (one change on 4afcaa84)

**Version / slug:** `group-25-4afcaa84`

**Change class:** correction — corrects: observed: Group 25 publishes one separately reviewed change on 4afcaa84, and the publisher needs one group record and one trace that covers every changed src, test and script file of the tree — surface: the combined tree only, the member keeps its own record

## What this composition holds

| Member | Record | Review |
|---|---|---|
| The pre-push related listing reads only the test files the import scan reaches (discovery 120-126 s to under 2 s, same selected paths on five pushes) | pre-push-candidate-listing.md | One Decision Card |

## Decision points
- **One member:** the tree is the member's tree, byte-equal in its code files to the tree screened in 983 (on 046f9f7a) and 984 (on #4675's head).
- **Screened as composed:** the union screen on this exact tree is named in the commit message.

## Self-action
unbounded-self-action: n/a. The push hook runs once per push as before and starts no new action; the change narrows the files one Vitest listing reads.

## Signal vs authority
No change beyond the members' own records.

## Multi-machine posture
As each member's record states.

## Rollback cost
Revert the commit.

## Seen before

Searched: group composition trace | combined tree side-effects (traces on main, 2026-12-13)
Found: 2026-12-13, group-22, group-23 and group-24 records, the same shape
Differs: a single push-gate script change.

## Second-pass review

**Reviewer:** One Decision Card, an independent session that wrote none of this change, 13 Dec 2026 10:08 PT: CONCUR on the logic of the pre-push candidate listing (push gate, Chief 09:41), with one fix (hook script mode 100755) applied; screened GREEN on the exact code in 983 (on 046f9f7a) and 984 (on #4675's head f7a95bda), tsc-983 and tsc-984 rc 0.
