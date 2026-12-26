# The abilities list names how to remove a stored memory

## What Changed

The semantic entry now includes the existing DELETE /semantic/forget/:id route and describes its deletion of the memory and its links.

## What to Tell Your User

The abilities list now includes the existing way to remove a memory, so a maintenance task can discover it without guessing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The omission was reported at 12:01 UTC on 23 December 2026 and was still visible in the live capability answer on 25 December. The route itself already existed. One new registry case checks that the semantic entry names both supersede and DELETE /semantic/forget/:id. It fails on the old list and passes with the added sentence. No route, permission or deletion operation is changed.
