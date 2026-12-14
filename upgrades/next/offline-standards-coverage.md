<!-- bump: patch -->
## What Changed

Two standards registry tests use local files so a GitHub connection problem cannot interrupt their measurement.

## What to Tell Your User

No action is needed. Production verification still checks the trusted revision.

## Summary of New Capabilities

The tests now verify that the report identifies a local test input.

## Evidence

The parser and family audit cases in tests/unit/standards-coverage-ratchet.test.ts still check the full registry and require the Root.
