<!-- bump: patch -->

# The push check of a dashboard change is quick again

## What Changed

Before a push, a check lists the tests a change affects. For a changed dashboard script it listed over the whole test suite, which took two and a half minutes. It now names the candidates from the dashboard's own imports, as it already did for the rest of the code.

## What to Tell Your User

Nothing changes for you. This only concerns people and agents who develop Instar itself.

## Summary of New Capabilities

- The push check scans imports in the dashboard folder too.

## Evidence

Two real pushes on 25 December 2026: 169 seconds of listing for 28 test files, and 153 seconds to find that 1212 files are too many. The new scan gives the same 28 files, and the same answer "too broad", in one to two seconds.
