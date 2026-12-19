# Console Navigation Test Clock

**Change class:** no-behaviour-change — only the console test clock changes. Navigation and refresh behavior in the product are unchanged.

## What this is

Console navigation tests now advance short waits on a test clock while still checking for duplicate refresh timers.

## What changes

The tests repeatedly slept for 30 milliseconds while opening pages, switching views and handling sign-out. The browser fixture waits for imports, advances short timeouts by 240 milliseconds at startup and 120 milliseconds per visit, and checks that the main page mounted.

## Why it matters

Real interval handles stay visible to the duplicate timer checks. The existing assertions still check navigation, sign-out, removal of private text and page cleanup.

## How to undo it

Revert the test change to restore the original waits.

## Seen before

- **Searched:** The history of tests/unit/console-lifecycle.test.ts and earlier test clocks.
- **Found:** 2026-11-26 console lifecycle tests in #3722 and 2026-12-14 owner-dialog-test-fake-timers.
- **Differs:** This change advances only short timeout callbacks in the console tests and keeps the refresh intervals real.

## What to decide

No user action is needed.
