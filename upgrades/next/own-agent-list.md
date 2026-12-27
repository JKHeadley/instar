<!-- bump: patch -->
# Tests no longer write their agents into the real agent list

## What Changed

Tests can no longer add their throwaway agents to the list of agents a machine really runs.

The test setup gives every test worker a temporary list, the same way it already does for the slots of started programs. A test with a home folder or a list of its own keeps that. Outside of tests nobody sets this value, and the list lies where it always did.

## What to Tell Your User

Nothing changes for you. This only concerns machines on which the tests of Instar itself run.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 27 December 2026 the list of a test machine held an agent whose folder lay in the temporary folder of a test run, written during that run. The new test asks which list a test uses: on the old code it is the real one.
