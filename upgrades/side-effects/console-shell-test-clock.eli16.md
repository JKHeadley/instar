# Console Shell Test Clock

**Change class:** no-behaviour-change — only console tests use simulated timers. The dashboard and sign-in behavior are unchanged.

## What this is

The console tests check that pages open and navigation events arrive without pausing repeatedly between checks.

## What changes

Repeated 30 millisecond waits added several seconds to a file that uses local responses. The browser fixture waits for imports and advances its own timer clock through the same observation windows. It checks for the expected shell and for each navigation event.

## Why it matters

The existing layout, retry, sign-in and stale content checks still run against the real console code.

## How to undo it

Revert the test change to restore the original waits.

## Seen before

- **Searched:** The history of tests/unit/console-dom.test.ts and earlier test clocks.
- **Found:** 2026-12-02 console shell tests in #4178 and 2026-12-14 owner-dialog-test-fake-timers.
- **Differs:** These tests cover rendering and route changes. They use a local clock and observe each navigation directly.

## What to decide

No user action is needed.
