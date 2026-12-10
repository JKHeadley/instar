# A green merge attempt recovers from a temporary check-read failure

## What Changed

The merge handoff now makes one delayed retry when it cannot read GitHub's required check contexts. The retry goes through the existing merge watcher and its full set of gates. When a green verification was based on a main head that has moved, the line now requests a fresh verification on the current base instead of reoffering the stale result. The audit records only fixed, scrubbed error categories.

## Evidence

Focused tests were added for one-retry exhaustion, stale-base re-verification, and safe refusal-detail parsing. They were not run by the author; the coordinator owns the test slot.

## What to Tell Your User

This internal repair keeps green changes from getting stranded after a temporary check-read problem and automatically rechecks changes whose main base has moved.

## Summary of New Capabilities

The merge line makes one safe retry after an unreadable required-check result and starts a fresh verification when a previously green result is based on an older main head.
