# Side-Effects Review — Group: Private State for Messaging and Pairing Tests

**Version / slug:** group-private-route-state-messaging

**Change class:** capability — ladder: not applicable: no config flag, only the messaging and pairing test fixtures and their isolation checks change

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Private State for Messaging and Pairing Tests | private-route-state-messaging.md | Studio Turns focused tests. Receipt in the pull request description. |

## Decision points

All existing assertions remain. The source check removes the converted files from its exceptions. This batch removes 9 literal assignments from the allowance at its base.

## Self-action

Teardown runs once for the test. It schedules no retries.

## Signal vs authority

A cleanup refusal fails the test. The existing verifier determines the verdict.

## Multi-machine posture

Each test uses its machine's own temporary directory. No shared folder is removed.

## Rollback cost

Revert this test change to restore the earlier fixture paths. No release setting or stored user data changes.

## Seen before

- **Searched:** Earlier side-effects records for verification temporary folders and shared state paths.
- **Found:** 2026-12-18 (local-verify-run-named-temp-folders, #4779).
- **Differs:** The earlier cleanup handles folders made by the runner. These fixtures formerly wrote directly into the shared system temporary directory.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Checked the private state helper, teardown order, literal counts and conversion method. Source review only.
