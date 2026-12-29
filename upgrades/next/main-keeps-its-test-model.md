# The hourly test of main keeps its test model instead of fetching it nine times

## What Changed

Test runs only: the hourly test of main keeps its test model instead of fetching it for every part.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The run of 28 December 2026 names the refused file and the answer "too many requests", and shows no failed test. Without the change the three new cases fail; with it all 28 cases of that file pass.
