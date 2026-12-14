# Side effects: group-vc-car2-flaky-list-5025c12e (group carrier, one member)

This record adds no code. It carries one already-reviewed change, car 2 of the flaky-test class fix, first screened alone stacked on car 1 (`isolation-runtime-walk`), as the Chief ordered at 16:55:31 PT. Car 1 has landed (#4693), followed by group 41b and group 42; this car now goes alone on group 42's commit, in the slot after group 42 (Chief, 13 Dec 20:59). The member keeps its own side-effects record (`upgrades/side-effects/flaky-list-rescue.md`), with its own change class, review and rollback.

**Change class:** correction — corrects: observed: on 13 Dec 2026 the import-related isolation re-run accepted only same-machine main evidence and a solo run with a different test set, and the publisher needs one group record and one trace that covers every changed src and test file — surface: the combined tree only, the member keeps its own record

## Members

- Reviewed flaky list (`flaky-list-rescue`): an owned, unexpired entry in `tests/flaky-list.json`, read only from trusted main, can stand in for main evidence for the three solo runs. Every three-pass run must now also reproduce the lane run's test set and to-do count with no signal. The list ships empty.

## What changes for users

Nothing beyond what the member describes in its own side-effects record.

## Member trees in this union

Originally built on car 1's tree 766f37bd (base main 8f03ec70). Re-applied onto group 42's code tree 758714ce by a three-way merge without conflict: the six code files' added and removed lines hash identically to the reviewed be70ef1e (its author, 13 Dec 21:00), and the diff over group 42 is exactly the member's nine files. Group 42's alias change reaches this car only at runtime, through ineligibleFor. Its required list (own tests plus every test file that imports a changed module directly, 53 files) is re-run on this tree with the type check on the exact head before publish. It changes what the line forgives, so the idle-machine exception does not apply (Chief's guard (b), 20:43): it publishes only after that run is green.

## Interaction between members

One member, so none. It changes `ineligibleFor` after car 1's walk: a file must first count as import-related under car 1 before the list is consulted.

## Seen before

Searched: group carrier one member | solo car group record (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-13, group-vc-car1-isolation-8f03ec70 (car 1, one member), the same shape
Differs: first stacked on an unlanded car; now alone on group 42's commit after car 1, group 41b and group 42.

## Second-pass review

**Reviewer:** Small Failures (owner of the flaky-test class fix; wrote none of this code), 13 Dec 2026 16:33 PT: CONCUR on car 2 over car 1 against proposal Part B and design points 1-7 (message 38d6eaa1). Stacked solo screen, as the Chief ordered at 16:55:31.

## Class-Closure Declaration

No new class: this record adds no code; the member carries its own declarations.
