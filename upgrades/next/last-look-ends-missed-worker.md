# A worker found in the last look at a test group is ended, and the group is looked at once more

## What Changed

When a finished test command seems to have left a helper program behind, the test line now ends that program and looks once more before it reports a failure. A program that stays is still reported.

## What to Tell Your User

Nothing to do. A test check no longer fails because a helper program was just leaving when it looked.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The check of main on 24 December 2026 ended red with these two cases as its only final failures; each had passed alone seconds before, and the repeat on the same head was green. The new cases fail on the old source.
