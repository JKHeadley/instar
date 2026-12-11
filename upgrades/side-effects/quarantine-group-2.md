# Side-Effects Review — three flaky unit tests measured against the work they check

**Version / slug:** `quarantine-group-2`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: three unit tests failed full verify runs on loaded machines because of wall-clock bounds measured from the wrong moment or fixed kill limits — surface: tests/unit/telegram-origin/lease-freshness-lapse.test.ts, tests/unit/slack-mrkdwn-wireup.test.ts, tests/unit/release-install-retry.test.ts`

Tier 1, test-only. Three test files change; no product code, config, hook or template changes.

## Summary of the change

- Lease freshness lapse: the retry-time checks bracket the refusal with time stamps taken around the send (first case) and after the recovery pass (review-schedule case). The refusal computes its next attempt as its own clock plus 2 seconds, so the next attempt lies between send start plus 2 s and send end plus 2 s. The 2.5 second ceiling and the more-than-1-second floor are kept; a 30 second rung still fails.
- Slack participant mentions: the member lookup is held open by a gate released after the send. Only the 2.5 second timeout lets the send finish; a regression that waited for the lookup times the case out. The wall-clock ceiling moves from 3.5 s to 8 s.
- Release install retry: the bash run gets scaled(5000) instead of 5000 ms; the success check also reports the signal.

## Decision-point inventory

None. No runtime code changes.

## 1. Over-block

No block/allow surface — over-block not applicable.

## 2. Under-block

The Slack case no longer catches a lookup timeout raised to somewhere between 3.5 and 8 seconds. The timeout value is a single named constant in the adapter, and a send that waits for the lookup at all still fails. The other two files lose no check.

## 3. Level-of-abstraction fit

Test-level: each cause was the test's own timing reference or kill limit, not the product behavior.

## 4. Signal vs authority compliance

No signal or authority surface — test-only.

## 5. Interactions

The Slack gate is released in a finally block, so the pending member read settles before the next case and its temporary folder cleanup. The release test reads the shared load scale from INSTAR_TEST_LOAD_SCALE (default 3), as other tests already do.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable; test-only.

## 8. Rollback cost

Revert the three test files. No state, data or migration.

## Conclusion

Three load-sensitive timing checks now measure the behavior they guard. Tests were not run by the author.

## Screen

Screen by Turns on this exact code tree: tests/unit/agent-worktree-reclaim-child.test.ts, tests/unit/release-install-retry.test.ts, tests/unit/slack-mrkdwn-wireup.test.ts, tests/unit/telegram-origin/lease-freshness-lapse.test.ts, lint and tsc.

## Second-pass review

**Reviewer:** echo-scaling-the-test-line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 0da297c7-cb9d-4e24-8413-0ced4e10190d, harm-only, one round: "The start-anchored 15-second ceiling closes the masking path: a 30-second retry rung cannot pass even if the send or recovery pass is slow, while the end-anchored 2.5-second bound still checks the expected short retry step. No assertion is removed, and the git fixture settings remain scoped to temporary repositories. No concrete remaining harm found."
