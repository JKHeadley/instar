# The regular look at usage records no longer makes the server wait for the disk

## What Changed

The one question about all saved positions goes to the worker that already reads the long usage reports beside the server.

## What to Tell Your User

Your agent no longer pauses for a moment, about once a minute, while it looks for new usage records. What it counts stays the same.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A regression test counts how often the whole table is read on the main thread. The expected count is zero. A regression test counts how often the whole table is read on the main thread. The expected count is zero. On a copy of a large ledger the main thread needed a small part of a second to take the answer over from the worker.
