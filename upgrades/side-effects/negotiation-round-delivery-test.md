# Side-Effects Review — Negotiation Round Delivery

**Version / slug:** negotiation-round-delivery-test
**Date:** 2026-12-19
**Author:** Echo, Increasing Throughput
**Second-pass reviewer:** Ladder Operations
**Change class:** no-behaviour-change — only the local test decides when to deliver messages. The negotiation protocol is unchanged.

## Summary of the change

The fixture paused twice per round and could deliver old messages again because both participants retain earlier messages in the same outbox. The test checks the session, direction, round and reply listener before delivering a proposal once. It returns only the reply linked to that request and session.

## Decision-point inventory

tests/unit/conflict-negotiator.test.ts is the only code file. The real message buses, responses and deadlines remain in use. The first round also waits for the clock to advance past the session start so the elapsed time check still applies.

## 1. Over-block

An incorrect fixture can fail the test early. It cannot block a user action.

## 2. Under-block

The listener count assumes one outstanding request on the isolated bus. A different concurrency model would need a different readiness check. A stale reply cannot satisfy the request identifier check.

## 3. Level-of-abstraction fit

The test controls its local inputs and observes the production response.

## 4. Signal vs authority compliance

The fixture changes when the test supplies an input. The production rules still decide the outcome.

## 4b. Judgment-point check

The test uses bounded checks for each expected response.

## 5. Interactions

Polling only reads the outbox. Each delivery happens outside the polling loop. The existing temporary directory cleanup remains in place.

## 6. External surfaces

Only local fixtures run. No external service or credential is needed.

## 6b. Operator-surface quality

No new operator action, setting or alert.

## 7. Multi-machine posture

The change affects only this fixture. No paired installation is needed.

## 8. Rollback cost

Revert the test change to restore the old waits. No stored data needs repair.

## Migration parity

No installed behavior changes.

## Unverified, stated plainly

Individual file timings cannot establish the effect on a full run.

## Seen before

- **Searched:** The history of tests/unit/conflict-negotiator.test.ts for earlier changes to these waits.
- **Found:** 2026-11-18 was the earliest available revision of this test in the local history. No earlier matching change was visible.
- **Differs:** The fixture now delivers the current round once while retaining the original agreement, rejection, escalation and timeout assertions.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.
