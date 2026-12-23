<!-- bump: patch -->
## What Changed

The test coordinator can keep a successful result for two changes tested together when a release follows the first change or the code host shows an older preview.

## What to Tell Your User

A release between two related test runs is less likely to make you wait for the second run to repeat. You do not need to change any settings.

## Summary of New Capabilities

The coordinator checks what the release changed and can calculate the combined files on the current branch. A mismatch still sends the change through ordinary verification.

## Evidence

A local replay used both signed results from a run covering 6,857 files. The earlier coordinator discarded the second result. The updated coordinator reached a simulated landing and rejected an unrelated change, incorrect release content and incorrect test results.
