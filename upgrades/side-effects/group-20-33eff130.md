# Side-Effects Review — Group 20 composition (secret delivery r2 on main 33eff130)

**Version / slug:** `group-20-33eff130`

**Change class:** correction — corrects: observed: Group 20 carries one separately reviewed change, private secret delivery revision 2, on main 33eff130, and the publisher needs one trace that covers every changed src, test and script file of the combined tree — surface: the combined tree only, the member keeps its own record

## What this composition holds

| Member | Record | Review |
|---|---|---|
| Secret output goes only to a destination the caller names, never through an unsafe redirection; revision 2 updates the migrator test that asserted the old guidance | secret-get-private-delivery.md | its own record |

## Decision points
- **No file shared with main's newer code:** every path is byte-equal to the member's reviewed trial (One Decision Card's composition read).
- **Screened with the whole migration and template test set,** per the Chief's 05:31 rule after Group 17 failed on this member; the screen is named in the commit message.

## Self-action
unbounded-self-action: n/a. The caller selects the consumer, and the skill step replaces fixed sentences once, so nothing repeats on its own.

## Signal vs authority
No change beyond the member's own record.

## Multi-machine posture
As the member's record states.

## Rollback cost
Revert the combined commit; the member's files are the whole change.

## Seen before

Searched: group composition trace | combined tree side-effects (traces on main, 2026-12-13)
Found: group-17 (2026-12-13), which carried this member's first revision and failed on two migrator unit tests
Differs: revision 2 updates those tests and is screened with the full migrator and template set.

## Second-pass review

**Reviewer:** One Decision Card, an independent session, 13 Dec 07:30 PT: composition CONCUR on code tree d25b86a8 over 33eff130: 32 paths, each byte-equal to #3899 trial 9c759bd9
