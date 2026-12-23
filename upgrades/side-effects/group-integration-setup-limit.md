# Side-Effects Review — Integration tests get 60 seconds to set up, like the end-to-end tests

**Version / slug:** `group-integration-setup-limit`

**Change class:** correction — corrects: observed: on 23 December 2026 a counted test attempt on a rented server ended red because the setup of tests in tests/integration/conversation-graph-source-inventory.test.ts took longer than 10 seconds; on 21 and 23 December the setup of tests/integration/conversation-graph-delegation-runtime.test.ts did the same in a check of main and passed on a second try — surface: the limit for setup steps in the integration lane, which was only the test runner's default

## Three questions

1. **Harm removed, and how often:** on 23 December 2026 a counted attempt on a rented server was lost: two of its three failures were setup steps over 10 seconds (2.72 dollars and about an hour of the test line). The same limit was hit in two checks of main, on 21 and 23 December, each saved by a second try. The end-to-end lane lost two runs this way on 16 December and has had 60 seconds since.
2. **Smallest change:** one line in the integration config: `hookTimeout: 60_000`, the same as in the end-to-end config since 16 December.
3. **Left out on purpose:** the unit lane: the run records since 30 November show no unit failure at this limit. Also a second try in the rented run (a change of its own), and any change to single tests.

## What is known and what is inferred

- Known: 10 seconds is only the default of the test runner; the integration config set nothing. The tests themselves have 120 seconds.
- Known: the two failed setups passed 10 seconds on a loaded machine. How long they would have needed is not recorded.

## What changes

A setup or cleanup step in the integration lane may take 60 seconds. A step with a limit of its own keeps it.

## 1. Over-block

None. A step gets more time before it fails.

## 2. Under-block

A step that is really stuck fails after 60 seconds instead of 10. The limits of the test and of the lane are unchanged and still end it.

## 3. Level-of-abstraction fit

The config of the lane is where the default applied to all of its files. A repair file by file would leave the others open.

## 4. Signal vs authority compliance

No authority: the time limit of a test.

## 4b. Judgment-point check

No judgment: a fixed limit, the one that the end-to-end lane has.

## 5. Interactions

The config is shared by all tests, so its landing makes a running check start again. It is to land right after another landing.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

A good change is not refused because a machine was busy.

## Self-action
unbounded-self-action: no new loop, timer or retry.

## Simplest robust route
simplestRobustRoute: this is it: the line that solved the same thing in the other lane.

## 7. Multi-machine posture
machine-local BY DESIGN: the same config on every machine that runs the lane.

## Team posture
No person's content is stored or shown.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the run records since 30 November 2026 for this limit, the configs of the three lanes, and open and recent changes to them
- **Found:** the same repair for the end-to-end lane of 16 December 2026, with its test
- **Differs:** the same line and the same test now cover the integration lane.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-23; the answer is recorded in the pull request's description.
