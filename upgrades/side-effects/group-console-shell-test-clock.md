# Side-Effects Review — Console Shell Test Clock Group

**Version / slug:** group-console-shell-test-clock
**Change class:** no-behaviour-change — only console tests use simulated timers. The dashboard and sign-in behavior are unchanged.

## What this composition holds

One change to tests/unit/console-dom.test.ts. Its review is in console-shell-test-clock.md.

## Decision points

The browser fixture waits for imports and advances its own timer clock through the same observation windows. It checks for the expected shell and for each navigation event. The existing layout, retry, sign-in and stale content checks still run against the real console code.

## Self-action

unbounded-self-action: none. The test adds no recurring work.

## Signal vs authority

The production decision is unchanged.

## Multi-machine posture

All changes are local to the test fixture.

## Rollback cost

Revert the member and its records together.

## Seen before

- **Searched:** The history of tests/unit/console-dom.test.ts and earlier test clocks.
- **Found:** 2026-12-02 console shell tests in #4178 and 2026-12-14 owner-dialog-test-fake-timers.
- **Differs:** These tests cover rendering and route changes. They use a local clock and observe each navigation directly.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.
