# The unused second way to write the list of agents is removed

## What Changed

An unused function for writing the list of agents is removed. The list is read and written as before.

## What to Tell Your User

Nothing to do. Nothing changes.

## Summary of New Capabilities

None. This is a correction.

## Evidence

No call was found; the function was not visible outside its file. All nine writers are unchanged. The existing tests of the list stay green, also with a separate process. There is no failing run before the change, because it is a removal.
