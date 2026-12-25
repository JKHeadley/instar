# The list of my machines is taken only from the machine in charge

<!-- bump: patch -->

## What Changed

When I run on several machines, the one in charge passes on the names of newly paired machines. A receiving machine now takes that list only from the machine it recognizes itself as being in charge, not from one that merely says so.

## What to Tell Your User

Nothing changes in use. A newly paired machine still becomes known to all of my machines.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The new cases in `tests/integration/mesh-endpoint-propagation.test.ts` fail on the code before this change; one of them uses real signatures and the real lease check.
