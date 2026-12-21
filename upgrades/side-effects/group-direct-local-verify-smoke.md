# Side-Effects Review — Group: Direct Local Verify Smoke Tests

**Version / slug:** group-direct-local-verify-smoke

**Date:** 2026-12-21

**Author:** Increasing Throughput

**Second-pass reviewer:** Scaling the Test Line (non-author)

**Change class:** capability — ladder: entry: local-verify-direct-smoke

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Local test selection before a push | direct-local-verify-smoke.md | Runner, scope, inventory and ladder tests |

## Decision points

A supported clean change needs a direct consumer and both route checks. The local budget reserves space for changed tests and the applicable ladder audit. Both sides of a rename count. Mixed verifier changes and unusable plans return to related discovery. Invalid collection or execution reports stop the push.

## Signal vs authority

Local smoke gives the developer early feedback. The shared screen uses its own complete selection and full verification remains required.

## Multi-machine posture

The hook runs in the checkout. It writes no peer state and transfers no verification credit.

## Rollback cost

Revert the selector, runner, registry entry and tests together. No persistent data needs migration.

## Seen before

- **Searched:** The current smoke runner, related discovery and fixture tests.
- **Found:** Shared verifier inputs could select only changed tests, leaving direct consumers unchecked.
- **Differs:** The local hook collects a bounded sample with mandatory wiring checks and validates each reported file.

## Second-pass review

**Reviewer:** Scaling the Test Line independently verified the mixed-change fallback, both sides of moves and the executable runner mode. The shared selector and manifest builder remain independent. Local case limits can exclude optional files.
