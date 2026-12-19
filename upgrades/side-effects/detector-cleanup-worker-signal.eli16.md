# Cleanup Worker Ownership Test

**Change class:** no-behaviour-change — only a test worker waits for a signal. Production cleanup and deadlines are unchanged.

## What this is

A Telegram safety test now waits for proof that cleanup is still running before it lets the worker finish.

## What changes

A fixed 1.2 second pause gave the test a chance to observe the worker but could end before a busy parent checked it. A private channel lets the test release the real worker once it has checked that a second request joins the first.

## Why it matters

The worker removes the temporary files and reports its own completion time. The test still requires one attempt and a verified pass within the original deadline.

## How to undo it

Revert the test change to restore the original waits.

## Seen before

- **Searched:** The history of tests/unit/telegram-origin/detector-canary-cleanup.test.ts and earlier test clocks.
- **Found:** 2026-12-12 cleanup test changes in #4660 and 2026-12-11 detector work in #4578.
- **Differs:** The ownership test now coordinates a single cleanup directly. The separate checks for late or incomplete responses keep their deadlines.

## What to decide

No user action is needed.
