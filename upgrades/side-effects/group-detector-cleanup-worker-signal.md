# Side-Effects Review — Cleanup Worker Ownership Test Group

**Version / slug:** group-detector-cleanup-worker-signal
**Change class:** no-behaviour-change — only a test worker waits for a signal. Production cleanup and deadlines are unchanged.

## What this composition holds

One change to tests/unit/telegram-origin/detector-canary-cleanup.test.ts. Its review is in detector-cleanup-worker-signal.md.

## Decision points

A private channel lets the test release the real worker once it has checked that a second request joins the first. The worker removes the temporary files and reports its own completion time. The test still requires one attempt and a verified pass within the original deadline.

## Self-action

unbounded-self-action: none. The test adds no recurring work.

## Signal vs authority

The production decision is unchanged.

## Multi-machine posture

All changes are local to the test fixture.

## Rollback cost

Revert the member and its records together.

## Seen before

- **Searched:** The history of tests/unit/telegram-origin/detector-canary-cleanup.test.ts and earlier test clocks.
- **Found:** 2026-12-12 cleanup test changes in #4660 and 2026-12-11 detector work in #4578.
- **Differs:** The ownership test now coordinates a single cleanup directly. The separate checks for late or incomplete responses keep their deadlines.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.
