# Side-Effects Review — Group 36 composition (two changes on d913f72d)

**Version / slug:** `group-36-d913f72d`

**Change class:** correction — corrects: observed: Group 36 publishes two separately reviewed changes on d913f72d (named by Turns at 16:06 for #4685's landing), and the publisher needs one group record and one trace that covers every changed src and test file — surface: the combined tree only, each member keeps its own record

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The MCP reaper spares tools of live sessions outside tmux; the closeout liveness gate is on for every agent (car B items 4 and 7) | reaper-orphan-ppid-and-closeout-gate-default.md | 1031, re-screen 1041 on the new base |
| A login incident closes on a clean read of an account signed in by another route | ledger-close-incident-on-clean-read.md | 1039 |

Each member's own record carries its review, change class, rollback and self-action declaration.

## Decision points
- **No shared file:** the two members change disjoint paths; both were staged on d913f72d by their owners.
- **Fewer members than first named:** Turns dropped the awareness note and the deferral wording at 16:16 (their screens could not finish before the landing); they ride in the next group.
- **Shared default list:** car B 4+7 edits ConfigDefaults and the dev-gate list, so it was screened alone first.
- **Screened as composed:** the screens and the landing type check are named in the PR body; the gate checks both. A member whose screen is not GREEN by the cut drops, and this record is rebuilt on the rest.

## Interaction between members
None found: no shared file, and neither member reads state the other writes.

## Self-action
unbounded-self-action: carried by each member record.

## Signal vs authority
Carried by each member record.

## Multi-machine posture
Same on every machine.

## Rollback cost
Revert the commit; each member also reverts alone.

## Seen before

Searched: group composition trace | combined tree side-effects (records on main, 2026-12-13)
Found: 2026-12-13, group-33 (four members) and group-34 (two), the same shape
Differs: two members built on this head.

## Second-pass review

**Reviewer:** One Decision Card, 13 Dec 2026 16:19 PT: CONCUR on the two as one group (record tree a7a554e8 on d913f72d): car B 4+7 (16:06); the ledger fix (resolved-clean now also closes an open incident, a no-op with none open). The two share no file and neither reads state the other writes.
