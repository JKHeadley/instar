# Faster unit test runs when a machine has spare capacity

## What to Tell Your User
Local Verify still runs the unit lane with one parallel process by default. If likely-failing-first is active, its existing serial first part remains a separate prelude. Operators can opt into up to four unit test processes per machine with `monitoring.localVerify.laneShards.unitParts`; set it to `1` or remove it to keep the current behavior.

## Summary of New Capabilities
Local Verify can assign its complete unit test inventory to a configurable number of parallel processes, while preserving its existing pass and failure checks.

## What Changed
The unit lane can now split files into duration-balanced, non-overlapping process parts. The setting defaults to one, so existing machines do not start extra parallel processes. The existing likely-failing-first serial prelude remains in place; the configured part count applies to the rest of the unit files.

## Evidence
Unit tests were added for exact, duplicate-free file assignment, configuration validation, first-part plus rest-part coverage, and a failed part. They were not run on Studio. The exact tree and focused commands are waiting for the separate reviewer and the allowed Turns screen.
