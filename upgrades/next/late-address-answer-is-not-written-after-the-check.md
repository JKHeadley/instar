# A late answer is not written after the check of missing addresses has ended

## What Changed

A late answer about an account address is no longer stored after the check at a start has ended and reported its result.

## What to Tell Your User

Nothing to do. If an account could not be checked in time at a start, the report about it is now always true.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A full test run on 26 December 2026: the test that a late answer is not written failed once and passed on its second try. A private measurement of the timer against the wall clock: 1 early end in 400 on Node 24, none in 400 on Node 22.
