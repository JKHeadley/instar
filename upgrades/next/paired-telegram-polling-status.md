<!-- bump: patch -->
## What Changed

An authenticated health check can now distinguish a Telegram server that only sends messages from one that checks for incoming messages. It also shows the most recent polling state reported by the background process on a paired machine.

## What to Tell Your User

This helps diagnose which computer is checking Telegram. A missing or uncertain report means the computer’s status still needs confirmation. Message delivery settings stay the same.

## Summary of New Capabilities

An operator can request the detail with GET /health?currentPolling=1. The report includes the sample time. A previous sample can remain visible for up to 30 seconds if the latest write fails.

## Evidence

The new tests cover conflicting records, cancelled starts, requests that finish late, access restrictions and the connection between the server and its health report.
