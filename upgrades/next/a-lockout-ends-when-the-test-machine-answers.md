# A test machine that answers again gets work at once

## What Changed

When a remote test machine misses three status reads, Local Verify stops giving it work for 30 minutes. It now asks that machine for its status during the pause, and the first answer ends the pause. A pause after a failed check of a result, or after refused work, still lasts 30 minutes.

## What to Tell Your User

A test machine that was briefly out of reach gets work again as soon as it answers.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 23 December 2026 the main test machine stood without work for 16 minutes, and the server was restarted only to clear the pause. A new test lets a machine miss its reads, answer again 40 seconds later, and get its waiting work.
