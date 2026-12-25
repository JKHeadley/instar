# Waiting document rows are written once, not at every check

## What Changed

A machine that takes over no longer stands still because many document changes are waiting for a missing key.

## What to Tell Your User

Nothing to do. If one of your machines is replaced, the one that takes over stays responsive while document changes wait for a missing key.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The report of the outage of 21 November 2026 names the loop. The new unit test counts the writes: 41 on the old code, none with this change.
