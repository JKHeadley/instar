# A repeated refusal is written to disk once

## What Changed

When another machine kept refusing a background check, the server stored the same refusal again each time and stood still while the disk finished. It now stores it once.

## What to Tell Your User

Your agent pauses a little less while one of its other machines is not answering properly.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Counted on 25 December 2026 in the record of blocking calls of one server, version 1.3.2514, in twelve windows of five minutes: 150 to 266 forced writes from this one function in each, 1.3 to 5.1 seconds of waiting. The new test sends the same refusal four times and finds one write. A changed reason, a lost file and a new start each write again, and the refusal keeps blocking what it blocked.
