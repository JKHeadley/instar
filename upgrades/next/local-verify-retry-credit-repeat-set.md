# What Changed

The Local Verify coordinator can reuse a successful full change run that needed a named solo retry, but only for the exact same landed tree. It keeps the retried file and test names in the credit record. A repeat retry of the same file within 24 hours refuses credit, clears the local baseline, and reports the flaky file for follow-up. A clean, complete, current local main run clears the in-memory retry history and makes it known for the current process. After every restart or lease change, history is unknown even if an ordinary baseline receipt is reusable, so retried changes cannot earn credit and retried main runs cannot establish a baseline until that clean full succeeds. No retry-history file or checksum is written.

## What to Tell Your User

Some changes that already passed the full checks can now avoid a second identical main check even when one test needed a named solo retry. The verifier records the retry and blocks reuse if that same test file repeats within a day.

## Summary of New Capabilities

Local Verify can credit an exact-tree landing after a successful full run with a named retry, while retaining the independent full-main baseline and detecting repeated retries by file for 24 hours.

## Evidence

Focused tests replay the #4569 retry record after a clean main baseline, check the earlier retried main record, cover repeat and alternating-file behavior, prove a clean full main clears the set, and check expiry and unchanged cap behavior.
