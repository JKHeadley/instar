# Side-Effects Review — Group 15 composition (two changes on main ddee151e (Group 14 landed as #4664))

**Version / slug:** `group-15-ddee151e`

**Change class:** correction — corrects: observed: Group 15 joins two separately reviewed changes into one publish on main ddee151e (Group 14 landed as #4664), and the publisher needs one trace that covers every changed src, test and script file of the combined tree — surface: the combined tree only; each member keeps its own record

## What this composition holds

| Member | Record | Review |
|---|---|---|
| Local Verify can prove a stale preview against the exact tree instead of waiting, behind an opt-in live setting with no default written | local-verify-stale-preview-proof.md | One Decision Card, independent source review |
| The merge watcher reads every page of open pull requests, not only the first hundred | watcher-paging-all-pages.md | One Decision Card, independent source review |

## Decision points
- **No overlap between the two members:** stale-preview touches src/localVerify/* and its awareness note; paging touches src/monitoring/* and its awareness note.
- **Shared with the parent:** src/localVerify/LocalVerifyService.ts and serviceSeams.ts were already changed by #3937 in Group 14; on main they carry exactly the reviewed stale-preview change (One Decision Card's composition read).
- **Each member screened before composition;** the whole-group screen is named in the commit message.
- **One publish:** saves a separate full check per member.

## Self-action
unbounded-self-action: n/a. Stale-preview proof is an opt-in live setting; absent or anything but true keeps today's stale-preview wait, and it adds no automatic action. Watcher paging adds no action: discovery reaches more pull requests, the watcher still takes one action per pass through the same gates, and automatic verify requests are bounded to 3 a pass (its own record).

## Signal vs authority
No change beyond the members' own records.

## Multi-machine posture
As each member's record states.

## Rollback cost
Revert the combined commit, or one member's files; the two members do not depend on each other.

## Seen before

Searched: group composition trace | combined tree side-effects (traces on main, 2026-12-13)
Found: group-13-e3326943 and group-14 (2026-12-13), the same shape
Differs: two members on disjoint source, on main after Group 14 landed.

## Second-pass review

**Reviewer:** One Decision Card, an independent session, 13 Dec 03:12 PT: composition CONCUR on code tree 68dfeb74 over 214c05c6 (Group 14's head, whose tree landed unchanged as main ddee151e by #4664): 27 paths, 13 stale-preview (the reviewed tree), 13 paging r3 with its release note, and LocalVerifyService.ts carrying exactly the reviewed stale-preview change on top of G14. Since that read only records changed: the stale-preview record's change-class line uses a comma for a semicolon, it gained a Seen before section, and this group record and its trace were added and renamed for the landed parent.
