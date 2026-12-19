# Side-Effects Review — Identity Request Limits Group

**Version / slug:** group-identity-probe-window-test
**Change class:** no-behaviour-change — only the test controls time and the local request fixture. The identity route is unchanged.

## What this composition holds

One change to tests/unit/whoami-route.test.ts. Its review is in identity-probe-window-test.md.

## Decision points

The test sends real local requests through one handler and controls only the time it reads. It checks a refusal after 999 milliseconds and acceptance one millisecond later. Two other callers must still wait 200 and 300 milliseconds. A refused request must leave the original deadline intact.

## Self-action

unbounded-self-action: none. The test adds no recurring work.

## Signal vs authority

The production decision is unchanged.

## Multi-machine posture

All changes are local to the test fixture.

## Rollback cost

Revert the member and its records together.

## Seen before

- **Searched:** The history of tests/unit/whoami-route.test.ts for earlier changes to these waits.
- **Found:** 2026-11-18 was the earliest available revision of this test in the local history. No earlier matching change was visible.
- **Differs:** The test now separates the effects of agent identity, client address and expiry.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.
