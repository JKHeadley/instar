# Side-Effects Review — Identity Request Limits

**Version / slug:** identity-probe-window-test
**Date:** 2026-12-19
**Author:** Echo, Increasing Throughput
**Second-pass reviewer:** Ladder Operations
**Change class:** no-behaviour-change — only the test controls time and the local request fixture. The identity route is unchanged.

## Summary of the change

The test waited 1.1 seconds between two successful requests from one caller. That left the independence of different callers untested. The test sends real local requests through one handler and controls only the time it reads. It checks a refusal after 999 milliseconds and acceptance one millisecond later.

## Decision-point inventory

tests/unit/whoami-route.test.ts is the only code file. Two other callers must still wait 200 and 300 milliseconds. A refused request must leave the original deadline intact.

## 1. Over-block

An incorrect fixture can fail the test early. It cannot block a user action.

## 2. Under-block

Using separate handlers could hide a shared limit. The same handler reads the expected agent for each request. Only the local test accepts forwarded addresses from a loopback proxy.

## 3. Level-of-abstraction fit

The test controls its local inputs and observes the production response.

## 4. Signal vs authority compliance

The fixture changes when the test supplies an input. The production rules still decide the outcome.

## 4b. Judgment-point check

The test uses bounded checks for each expected response.

## 5. Interactions

The test restores the date function even if an assertion fails. The application and the simulated client addresses belong to this case alone.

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

- **Searched:** The history of tests/unit/whoami-route.test.ts for earlier changes to these waits.
- **Found:** 2026-11-18 was the earliest available revision of this test in the local history. No earlier matching change was visible.
- **Differs:** The test now separates the effects of agent identity, client address and expiry.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.
