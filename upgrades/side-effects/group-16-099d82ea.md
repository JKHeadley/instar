# Side-Effects Review — Group 16 composition (retry r4 on main 099d82ea (Group 15 landed as #4665))

**Version / slug:** `group-16-099d82ea`

**Change class:** correction — corrects: observed: Group 16 carries one separately reviewed change, the hand-off read retry, composed on main 099d82ea (Group 15 landed as #4665), and the publisher needs one trace that covers every changed src, test and script file of the combined tree — surface: the combined tree only, the member keeps its own record

## What this composition holds

| Member | Record | Review |
|---|---|---|
| A green change refused only because a GitHub or main read failed is re-offered once its head's status reads back, instead of waiting for an ordinary watcher pass | handoff-read-retry.md | its own record |

## Decision points
- **Shared with the parent:** src/localVerify/LocalVerifyService.ts, src/localVerify/localVerifyWiring.ts and src/monitoring/GreenPrAutoMerger.ts were changed by Group 15's members; on main they carry exactly the retry's own change (One Decision Card's composition read).
- **Screened alone and composed:** the member's standalone screen and the composition screen are named in the commit message.
- **One publish:** it carries the last of the three verifier changes, so the install batch follows it.

## Self-action
unbounded-self-action: n/a. The member adds a bounded self-action: one re-offer per pull request and head across causes, at most 16 waiting, each for at most 10 minutes, triggered only by a status pass that is itself lease-gated (its own record). Authority stays with the existing hand-off gates.

## Signal vs authority
No change beyond the member's own record.

## Multi-machine posture
As the member's record states.

## Rollback cost
Revert the combined commit; the member's files are the whole change.

## Seen before

Searched: group composition trace | combined tree side-effects (traces on main, 2026-12-13)
Found: group-14 and group-16-ddee151e (2026-12-13), the same shape
Differs: one member, on main after Group 15 landed.

## Second-pass review

**Reviewer:** One Decision Card, an independent session, 13 Dec 03:36 PT: composition CONCUR on code tree ff22217d over 1c0d975d (Group 15's head, whose tree landed unchanged as main 099d82ea by #4665): 16 paths byte-equal to retry r4, and LocalVerifyService.ts, localVerifyWiring.ts and GreenPrAutoMerger.ts carry exactly r4's change on top of Group 15. Since that read only records changed: the member's records (Throughput's review-delta, sha256 f6d936ae: its reviewer line, a fresh member trace and its spec's Related work), and this group record and its trace were added and renamed for the landed parent.
