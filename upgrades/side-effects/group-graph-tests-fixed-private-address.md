# Side-Effects Review — Group: a network change on the test machine no longer fails the graph tests

**Version / slug:** `group-graph-tests-fixed-private-address`

**Change class:** correction — corrects: observed: 45 graph test cases failed in one full run because the laptop running them changed networks — surface: the graph test peers use one fixed private address that leads to the machine itself

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| the graph tests' peer address | graph-tests-fixed-private-address.md | through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; no new controller, loop or timer.

## Signal vs authority
No authority added.

## Multi-machine posture
Machine-local by design, as before.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the history of the two graph helpers and of the fetch guard, and every use of the machine's interface list under tests on main
- **Found:** 2026-12-09 the fetch guard refused the machine's own address and 175 integration tests failed; 2026-12-10 #4522 made the guard admit the addresses the machine has when a test file starts
- **Differs:** the earlier change still depended on the machine's address staying the same; this one does not use the machine's address

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
