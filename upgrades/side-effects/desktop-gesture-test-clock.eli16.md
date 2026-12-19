# Desktop Gesture Test Clock

**Change class:** no-behaviour-change — only tests control gesture timing. The viewer and its input rules are unchanged.

## What this is

The desktop gesture tests check when a long press becomes a right click and catch extra clicks that arrive after a gesture ends.

## What changes

The gesture tests waited a total of 1.65 seconds and checked the long press only after its deadline. The browser uses the same clock for dates and timeouts. The test checks the instant before the long press and the instant it fires, then advances time again after release.

## Why it matters

The tests dispatch pointer events through the viewer and check the commands it sends for taps, drags and scrolling.

## How to undo it

Revert the test change to restore the original waits.

## Seen before

- **Searched:** The history of tests/unit/desktop-anydesk-gestures.test.ts and earlier test clocks.
- **Found:** 2026-11-18 desktop gesture work in #3479 and 2026-12-14 dialog timer tests in #4711.
- **Differs:** This covers timed pointer gestures in the desktop viewer and checks for delayed actions.

## What to decide

No user action is needed.
