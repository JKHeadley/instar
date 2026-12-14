<!-- bump: patch -->
## What Changed

The framework name tests reuse each independent count during a test run.

## What to Tell Your User

This affects development checks only. No action is needed.

## Summary of New Capabilities

The same checks need fewer scans of the source files.

## Evidence

The four checks in tests/unit/framework-id-ratchet.test.ts compare the independent counts, the frozen total, the saved baseline and the result of enforcing that baseline.
