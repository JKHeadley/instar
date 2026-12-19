# Side-Effects Review — Desktop Gesture Test Clock Group

**Version / slug:** group-desktop-gesture-test-clock
**Change class:** no-behaviour-change — only tests control gesture timing. The viewer and its input rules are unchanged.

## What this composition holds

One change to tests/unit/desktop-anydesk-gestures.test.ts. Its review is in desktop-gesture-test-clock.md.

## Decision points

The browser uses the same clock for dates and timeouts. The test checks the instant before the long press and the instant it fires, then advances time again after release. The tests dispatch pointer events through the viewer and check the commands it sends for taps, drags and scrolling.

## Self-action

unbounded-self-action: none. The test adds no recurring work.

## Signal vs authority

The production decision is unchanged.

## Multi-machine posture

All changes are local to the test fixture.

## Rollback cost

Revert the member and its records together.

## Seen before

- **Searched:** The history of tests/unit/desktop-anydesk-gestures.test.ts and earlier test clocks.
- **Found:** 2026-11-18 desktop gesture work in #3479 and 2026-12-14 dialog timer tests in #4711.
- **Differs:** This covers timed pointer gestures in the desktop viewer and checks for delayed actions.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.
