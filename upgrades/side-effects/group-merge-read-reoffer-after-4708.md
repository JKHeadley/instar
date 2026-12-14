# Side-Effects Review — Group: a green change that failed only on reading GitHub is read and offered again, bounded; on main after group 52

**Version / slug:** `group-merge-read-reoffer-after-4708`

**Change class:** correction — corrects: observed: on 14 Dec a green, recorded group on current main sat unmerged for about eleven minutes while the path to GitHub was slow, because its single automatic re-offer was spent inside the episode and the opening pull request read was never retried — surface: merge hand-off reads and re-offers

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The merge step reads a pull request again after a failed opening read, inside its deadline, and the service offers a green change again up to three times (was once), each only after it has read GitHub successfully again; failures after a merge call are never offered again | merge-read-reoffer.md | Mini runs on this code merged onto group 52's head 2cc1b9bd: its six changed test files on the Mini publisher's node, unit 574 of 574 and integration 3 of 3; the 31 ratchet tests, 279 of 279; on the change alone on its base, the type check and the first-part selection, 1053, 40 and 34, all passing |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **On main after group 52:** composed on group 52's tested tree (head 2cc1b9bd, pull request 4708) and committed on main once that pull request has landed with its tree unchanged.
- **Shared files:** the member shares no file with group 52 or with main since its base; it merges onto group 52's head without conflict.
- **Before READY:** the 31 ratchet tests and its changed test files on the Mini publisher's own node were run on the composed tree.

## Self-action
unbounded-self-action: none; the change decides when the service asks to merge again after a failed read, never whether a merge is allowed; every re-offer goes through the ordinary hand-off with all its gates.

## Signal vs authority
Journal lines name each re-offer's attempt and the budget; failures after a merge call stay outside the retried set.

## Multi-machine posture
Per service process, as before; only the lease holder arms a re-offer.

## Rollback cost
Revert the commit. No state, no migration, no config.

## Seen before

- **Searched:** the member's own Seen before section, the local-verify journal for refused:contexts-unverifiable hand-off results, and the existing re-offer store
- **Found:** 9 Dec 2026, a green refused the same way sat 51 minutes until put back at the front by hand; 12 Dec 2026, an 82-second outage added the single re-offer; 14 Dec 2026, a green waited about eleven minutes in a slow spell
- **Differs:** the single re-offer becomes three, each after the same proof, and the opening read retries inside the deadline.

## Second-pass review

**Reviewer:** Echo Version Compatibility, non-author group-record read at 08:03 PT: concur; member files byte-equal, both ratchets clean on the six changed tests, no read failure after a merge call can be re-offered, re-offers capped at three per head.
