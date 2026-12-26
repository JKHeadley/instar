# A script leaves the waiting list when it starts

## What Changed

A script that starts from the queue now leaves the waiting list. A different job that still needs room keeps its place, including after a restart.

## What to Tell Your User

You do not need to clear the waiting list or restart your agent.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The report of 16 December showed a script that had already started while its wait was still open. Two cases are expected to fail without the change. The first starts a queued script directly and checks that a different job remains on the list before and after a restart. The second starts a queued script through the separate runner and checks that the saved wait ends when the last waiting job has started.
