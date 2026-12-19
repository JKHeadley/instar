# Desktop Video Fallback Clock

**Change class:** no-behaviour-change — only a test controls the startup timer. The desktop viewer is unchanged.

## What this is

The desktop viewer test now checks exactly when the viewer switches to still images if the first video frame never arrives.

## What changes

The test waited 2.6 seconds and could miss a switch that happened too soon. The simulated browser uses a test clock for the startup timer. The test checks video at 2,499 milliseconds, fallback at 2,500 and the final state at 2,600.

## Why it matters

The viewer receives a key frame. Its own timeout closes the decoder once and requests the fallback once.

## How to undo it

Revert the test change to restore the original waits.

## Seen before

- **Searched:** The history of tests/unit/desktop-video-viewer.test.ts and earlier test clocks.
- **Found:** 2026-11-29 desktop key frame work in #4040 and 2026-12-14 dialog timer tests in #4711.
- **Differs:** This covers a decoder that accepts video but never presents a frame.

## What to decide

No user action is needed.
