# Side-Effects Review — Desktop Video Fallback Clock Group

**Version / slug:** group-desktop-video-fallback-clock
**Change class:** no-behaviour-change — only a test controls the startup timer. The desktop viewer is unchanged.

## What this composition holds

One change to tests/unit/desktop-video-viewer.test.ts. Its review is in desktop-video-fallback-clock.md.

## Decision points

The simulated browser uses a test clock for the startup timer. The test checks video at 2,499 milliseconds, fallback at 2,500 and the final state at 2,600. The viewer receives a key frame. Its own timeout closes the decoder once and requests the fallback once.

## Self-action

unbounded-self-action: none. The test adds no recurring work.

## Signal vs authority

The production decision is unchanged.

## Multi-machine posture

All changes are local to the test fixture.

## Rollback cost

Revert the member and its records together.

## Seen before

- **Searched:** The history of tests/unit/desktop-video-viewer.test.ts and earlier test clocks.
- **Found:** 2026-11-29 desktop key frame work in #4040 and 2026-12-14 dialog timer tests in #4711.
- **Differs:** This covers a decoder that accepts video but never presents a frame.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.
