# Give long unit-test runs enough time to finish

## What went wrong

The verifier gives each test lane a maximum time. This limit protects the test line from a stuck process that would otherwise occupy a machine indefinitely. The unit-test lane was limited to 40 minutes. Today a normal two-worker unit run took about 43 minutes, completing 4,304 of 4,647 test files before the timer stopped it. The verifier then reported a failed run even though it was still making progress through the tests.

## What changes

The unit-test lane's fixed limit becomes 60 minutes. The run can use that time when needed, but the limit is still a timeout: once 60 minutes pass, the verifier stops it and reports the timeout. The integration and end-to-end limits do not change. The overall active-work limit also remains 120 minutes, so the unit lane cannot run forever or extend the whole verify beyond its existing cap.

Tests that exercise scaled deadlines and timeouts derive their expectations from the configured lane limit, so they continue to cover the same behavior when that limit changes.

## Why 60 minutes

The observed two-worker unit run took about 43 minutes. Sixty minutes leaves some room for ordinary variation without treating a slow or stuck run as unlimited. The value is a reviewed constant, not a target and not a value learned from the run itself.

## What stays the same

The test selection, number of workers, queue order, merge rules, and other lane deadlines stay as they were. A new policy hash reflects the changed timeout, so a peer running older verifier policy is not treated as matching until it receives the corresponding update. The Studio can still run the check locally.

## How to undo it

Revert the single deadline change and its focused test. No configuration migration or persistent data change is needed.
