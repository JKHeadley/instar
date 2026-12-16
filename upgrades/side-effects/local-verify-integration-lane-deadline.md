# Side-Effects Review — Integration test time limit

**Change class:** correction — corrects: observed: On 15 December 2026 the Studio stopped integration runs for #4731, main and #4732 at 45 minutes — surface: Local Verify gives integration groups up to 60 minutes to finish

## Summary of the change

The fixed integration limit rises from 45 to 60 minutes. The test line recorded three timeouts on December 15. Change 4732 reached its second integration group deadline.

## Decision-point inventory

Only LOCAL_VERIFY_DEADLINES.lanes.integration changes. The runner applies the same deadline calculation and the same total limit.

## 1. Over-block

A stuck group may occupy a machine for 15 additional minutes at normal scale. Faster runs return immediately.

## 2. Under-block

No test, result or coverage check is skipped. Timeouts still stop sibling work and produce an error.

## 3. Level-of-abstraction fit

The fixed lane policy already controls the child command deadline. No new runner settings are necessary.

## 4. Signal vs authority compliance

Timing measurements informed this fixed limit. A run cannot change its own deadline or award itself a pass.

## 5. Interactions

The two-hour active work limit remains. Existing peer scaling applies, as do independent peer limits. File balancing already considers slow files first. Vitest controls execution order within each group.

## 6. External surfaces

No network, command, permission or configuration changes are needed.

## 6b. Operator-surface quality

The existing timeout report identifies the affected group. The release note explains the longer wait.

## 7. Multi-machine posture

The deadline changes the policy hash. Coordinate installation on the verifier machines and recheck records needed under the new policy. Old results cannot supply matching proof.

## 8. Rollback cost

Restore the old constant and its test, reinstall on participating machines and revalidate against that policy. No data migration is required.

## Seen before

- **Searched:** the Studio verifier log for 15 Dec 2026 and the lane limits in the local-verify policy.
- **Found:** 15 Dec 2026: pull request 4731 part 3 at 17:37, main part 1 at 19:54 and pull request 4732 part 2 at 20:43 stopped at the 45-minute integration limit.
- **Differs:** the first change to the integration limit; the shard planner already orders longest files first, so splitting alone did not keep every part under 45 minutes.

## Conclusion

This narrow correction trades a bounded extra wait for fewer incomplete integration runs.

## Second-pass review

**Reviewer:** Small Failures, Big Delays (non-author), CONCUR. Static review confirmed the timeout and both boundary cases. The separate whole-run peer limit can still expire sooner because setup consumes part of that budget.
