<!-- bump: patch -->

## What Changed

The landing report warns when a proposed merge changes an audit input that prevents the main branch from reusing a passing test result.

## What to Tell Your User

If the report names an audit change, allow time for a full check on the main branch. An incomplete local copy also produces a warning because the comparison could not finish.

## Summary of New Capabilities

The report compares the proposed merge with its base before a machine is booked. The warning leaves the merge rules unchanged.

## Evidence

The landing report tests cover nested audit changes, file permissions, unrelated files, missing data and the command’s exit status.
