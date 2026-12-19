# Side-Effects Review — Group: Private State for Health and Capability Tests

**Version / slug:** group-private-route-state-guard

**Change class:** capability — ladder: not applicable: no config flag, only the health and capability test fixtures and their isolation checks change

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Private State for Health and Capability Tests | private-route-state-guard.md | Studio Turns focused tests. Receipt in the pull request description. |

## Decision points

All existing assertions remain. The helper suite checks per-test reuse, separate roots, repeated cleanup, replacement directories, symlinks and changed user identity. The source suite checks recognition of shared roots and rejects increases by file. 53 literal assignments remain allowed across the test tree.

## Self-action

Teardown runs once for the test. It schedules no retries.

## Signal vs authority

A cleanup refusal fails the test. The existing verifier determines the verdict.

## Multi-machine posture

Each test uses its machine's own temporary directory. No shared folder is removed.

## Rollback cost

Revert this test change to restore the earlier fixture paths. No release setting or stored user data changes. Revert dependent conversions first if they have landed.

## Seen before

- **Searched:** Earlier side-effects records for verification temporary folders and shared state paths.
- **Found:** 2026-12-18 (local-verify-run-named-temp-folders, #4779).
- **Differs:** The earlier cleanup handles folders made by the runner. These fixtures formerly wrote directly into the shared system temporary directory.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Checked the private state helper, teardown order, literal counts and conversion method. Source review only.
