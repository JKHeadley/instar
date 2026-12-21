<!-- bump: patch -->
## What Changed

The command guard now checks each named folder in a cleanup even when a separate command reports disk space before or afterward. It keeps the whole-drive refusal if any target is the root.

## What to Tell Your User

If an agent checks free space while clearing several named scratch folders, it can do both together without a false whole-drive warning.

## Summary of New Capabilities

This corrects how the existing guard reads commands. It adds no cleanup job or permission.

## Evidence

The classifier recognized a fourteen-folder example and refused variants with the root in each position. The checks used command text only.
