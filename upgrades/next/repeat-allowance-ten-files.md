# A check may repeat ten failed files alone, not six

## What Changed

One check may repeat up to ten failed test files alone (it was six). A record with seven to ten such files is valid.

## What to Tell Your User

Nothing you need to do. A finished change waits less often because the computer was busy during its test.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Test cases for ten and eleven files that fail without the change.
