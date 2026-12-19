# Side-Effects Review — Private State for Messaging and Pairing Tests

**Version / slug:** private-route-state-messaging

**Date:** 2026-12-19

**Author:** Echo, Scaling the Test Line

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Checked the private state helper, teardown order, literal counts and conversion method. Source review only.

**Change class:** capability — ladder: not applicable: no config flag, only the messaging and pairing test fixtures and their isolation checks change

## Summary of the change

This change replaces 9 shared state paths in 8 test files. Each test creates one unique state directory under its own temporary folder. The application and its route context share that same directory for the test. The relay test starts and closes its server for each test so it can give each one separate state.

- tests/integration/slack-forward-refusal.test.ts
- tests/integration/slack-reply-adapter-timeout.test.ts
- tests/integration/slack-reply-delivery-id.test.ts
- tests/integration/telegram-change-feed.test.ts
- tests/integration/threadline-pairing-routes.test.ts
- tests/integration/threadline-peer-health-route.test.ts
- tests/integration/threadline/relay-send-bearer-required.test.ts
- tests/integration/topic-messages-before.test.ts

## Decision-point inventory

The helper allocates state for a serial test and registers cleanup after its teardown. The source check counts literal state paths by file. All existing assertions remain. The source check removes the converted files from its exceptions. This batch removes 9 literal assignments from the allowance at its base.

## 1. Over-block

An identity mismatch leaves the directory in place and raises a test error. A quoted example in source can also match the check.

## 2. Under-block

The literal check cannot identify a computed path. A runtime skip after allocation can bypass this runner's final callback. No converted test uses that pattern. A killed process relies on the existing lane cleanup.

## 3. Level-of-abstraction fit

The fixtures choose the path. They can keep writes below the lane root without granting a worker access to another account's files.

## 4. Signal vs authority compliance

Only the captured directory can be removed. A missing directory is harmless. No temp parent is swept.

## 4b. Judgment-point check (Judgment Within Floors standard)

The identity checks are mechanical. The verifier still decides the test result.

## 5. Interactions

Tests reuse state within one case. Server shutdown runs before the test-finished callback. Concurrent use is refused.

## 6. External surfaces

Only tests change. There are no new routes or production writes.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

The source check reports the test paths that exceed their limits.

## 7. Multi-machine posture (Cross-Machine Coherence)

The runner supplies each machine's temporary directory. POSIX workers must still own the directory at cleanup.

## 8. Rollback cost

Revert this test change to restore the earlier fixture paths. No release setting or stored user data changes.

## Migration parity

No installed files change.

## Unverified, stated plainly

Focused and full results are recorded separately. This change does not remove historical directories.

## Seen before

- **Searched:** Earlier side-effects records for verification temporary folders and shared state paths.
- **Found:** 2026-12-18 (local-verify-run-named-temp-folders, #4779).
- **Differs:** The earlier cleanup handles folders made by the runner. These fixtures formerly wrote directly into the shared system temporary directory.
