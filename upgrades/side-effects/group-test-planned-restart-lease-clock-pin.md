# Side-Effects Review — Group: the lease-admission test pins its clock before the first deferral stamp

**Version / slug:** `group-test-planned-restart-lease-clock-pin`

**Change class:** capability — ladder: not applicable: no config flag, one test pins its fake clock before the first deferral stamp

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| One test line pins the spied clock before the first deferral is stamped; no assertion, timeout or src change | test-planned-restart-lease-clock-pin.md | the test and its importers through Turns; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; none added: test only.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** upgrades/side-effects for this test
- **Found:** none for the timing race
- **Differs:** first fix

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Source review passed for b16a2a84 (Ladder Operations 8c51d0e0): both clock pins, both checks and the deferral-state assertion sit under the restoring finally.
