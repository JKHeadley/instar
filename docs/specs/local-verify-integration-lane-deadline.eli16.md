# Give integration tests an hour to finish

## What went wrong

The verifier stops a test group if it takes too long. On December 15 the integration tests for change 4732 reached the 45-minute limit with one file left, according to the test line review. The verifier could not use the partial result. A retry has to repeat work that already finished.

## What changes

Each integration test group gets up to 60 minutes. A run that finishes earlier returns immediately. This gives slow groups another 15 minutes while keeping a fixed limit for stuck processes. The overall active work limit stays at two hours. Test failures still count and every required file still has to run.

## What operators should expect

Install the same verifier policy on all participating machines. The verifier checks the policy used for earlier results and requires fresh verification where the old policy no longer matches. Finish active runs before switching versions to avoid losing work.
