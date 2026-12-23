<!-- bump: patch -->
## What Changed

The test queue can release a rented job when its worker reports a signed error before gathering both sets of results. Previously the queue could wait forever for the missing report.

## What to Tell Your User

A failed rented test run should no longer keep later changes waiting once the worker has stopped. The affected change still needs to pass its checks.

## Summary of New Capabilities

This corrects the existing queue behavior. It adds no new controls.

## Evidence

One failed run blocked the next change until the server stopped for recovery. A regression test uses the same error and empty test results to check that the worker is released and the change gets no credit.
