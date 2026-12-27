# A memory is found by its name through an index

## What Changed

The agent finds a memory by its name at once instead of reading through all memories of that kind.

## What to Tell Your User

Nothing to do. Looking up a name in the memory no longer holds the server. The first start after the update takes a moment longer, once.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The log of slow calls on the server: lookups of a name no longer stand in it. The cases ask the real database how it carries out both real questions, and they open a memory whose database refuses the index.
