# Side-Effects Review — Console Navigation Test Clock Group

**Version / slug:** group-console-lifecycle-timeouts
**Change class:** no-behaviour-change — only the console test clock changes. Navigation and refresh behavior in the product are unchanged.

## What this composition holds

One change to tests/unit/console-lifecycle.test.ts. Its review is in console-lifecycle-timeouts.md.

## Decision points

The browser fixture waits for imports, advances short timeouts by 240 milliseconds at startup and 120 milliseconds per visit, and checks that the main page mounted. Real interval handles stay visible to the duplicate timer checks. The existing assertions still check navigation, sign-out, removal of private text and page cleanup.

## Self-action

unbounded-self-action: none. The test adds no recurring work.

## Signal vs authority

The production decision is unchanged.

## Multi-machine posture

All changes are local to the test fixture.

## Rollback cost

Revert the member and its records together.

## Seen before

- **Searched:** The history of tests/unit/console-lifecycle.test.ts and earlier test clocks.
- **Found:** 2026-11-26 console lifecycle tests in #3722 and 2026-12-14 owner-dialog-test-fake-timers.
- **Differs:** This change advances only short timeout callbacks in the console tests and keeps the refresh intervals real.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.
