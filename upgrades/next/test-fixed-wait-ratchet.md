<!-- bump: patch -->
## What Changed
A new unit test counts fixed real-time waits in the test suite, file by file, and fails if any file gains one. A fixed wait is a line such as `await new Promise(r => setTimeout(r, 500))` or `await sleep(300)` with a written-out delay of 50 ms or more. Short poll ticks, waits inside or just under a loop header, comment lines, and lines marked `fixed-wait-ok:` with a reason are not counted. The per-file counts from main are stored in `tests/unit/test-fixed-wait-ratchet.baseline.json` (552 waits in 224 files); a file may go below its number but never above it, and a new test file may not add any.

## Why
Since 9 December, 12 of 29 green main runs needed a retry, nearly all from tests that lose a race with the clock on a loaded machine. Fixed sleeps are the commonest shape of that problem. Fixes are already shrinking the class; this test stops new ones from being added while that happens.

## What Stays the Same
No product code changes. Existing tests keep their current waits; nothing is rewritten. The shared `waitFor()` helper is the suggested replacement and is unchanged.

## What to Tell Your User
Nothing needs telling. This is an internal test-suite guard that makes test runs less likely to need a retry; nothing changes for the user.

## Summary of New Capabilities
No new capability.

## Evidence
`tests/unit/test-fixed-wait-ratchet.test.ts` checks the counter on seventeen sample lines (fixed sleeps, including the `setTimeout(() => resolve(), 500)` form, counted; guard timers that reject or abort, poll ticks, variable delays, fake-clock calls, comments and marked lines not counted) and compares every test file against the baseline. The baseline was produced from origin/main 1a992708d7 by a script that runs the same counter: 6545 test files scanned, 224 with fixed waits, 552 in total.
