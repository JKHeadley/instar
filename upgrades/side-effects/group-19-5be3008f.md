# Side-Effects Review — Group 19 composition (two changes on main 5be3008f)

**Version / slug:** `group-19-5be3008f`

**Change class:** correction — corrects: observed: Group 19 joins two separately reviewed changes into one publish on main 5be3008f, and the publisher needs one trace that covers every changed src, test and script file of the combined tree — surface: the combined tree only, each member keeps its own record

## What this composition holds

| Member | Record | Review |
|---|---|---|
| A failed local verify run keeps masked process output in its private failure file, and credentials are masked in a build or lint failure reason | local-verify-failure-diagnostics.md | its own record |
| The verify coordinator records when it first saw a head, an optional time no decision reads | local-verify-head-observation.md | its own record |

## Decision points
- **No overlap between the members:** the two members change no file in common. Six files carry the head-observation change on top of a newer main, including src/localVerify/LocalVerifyService.ts, src/monitoring/GreenPrAutoMerger.ts and tests/unit/localVerify/LocalVerifyService.test.ts (both directions of the line changes checked by the rebuild author and the composition read).
- **Screened as composed:** both members' own screens were on an earlier main, so the composition screen on this exact tree is named in the commit message.
- **Verifier changes:** the group lands after the install completes, and its code rides the next verifier install.

## Self-action
unbounded-self-action: n/a. Failure diagnostics only write bounded local files and start no process. Head observation records an optional time that no run, hold or merge decision reads.

## Signal vs authority
No change beyond the members' own records.

## Multi-machine posture
As each member's record states.

## Rollback cost
Revert the combined commit, or one member's files; the members do not depend on each other.

## Seen before

Searched: group composition trace | combined tree side-effects (traces on main, 2026-12-13)
Found: group-17 and group-18 (2026-12-13), the same shape
Differs: two verifier members rebuilt from an older main, so the composition screen runs on this exact tree.

## Second-pass review

**Reviewer:** One Decision Card, an independent session, 13 Dec 06:42 PT: composition CONCUR on code tree ffefe6e1 over 5be3008f: 42 paths, #3739 and #3774 share no file; 16 byte-equal to #3739, 20 byte-equal to #3774, and 6 files where #3774 meets newer main (LocalVerifyService.ts, GreenPrAutoMerger.ts, LocalVerifyService.test.ts and three tests) carry exactly #3774's change. Since that read only #3774's records changed (Momentum's dated Seen before and its re-digested traces).
