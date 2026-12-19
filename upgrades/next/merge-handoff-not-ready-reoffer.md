## What Changed

When Local Verify hands a passing change to the merger and the merger answers that it is not ready (still warming up, busy with another change, held, or just past a hold), Local Verify now offers the same change again after 45 seconds, 4 minutes and 6 minutes, instead of waiting for the merger's own 10-minute round. Testing of the next change continues meanwhile. A definite refusal is still never retried.

## What to Tell Your User

Passing changes can merge a few minutes sooner after the merger was briefly busy, which also means fewer test runs are thrown away.

## Summary of New Capabilities

No new setting. The re-offers share the existing limit of three per change with the read-failure retries.
