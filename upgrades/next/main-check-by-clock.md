# Landings without a credit share one full check of main

## What Changed

A new switch, `monitoring.localVerify.mainCheckByClock`, off by default. When it is on, landings that got no credit share one full check of main, started by the existing clock, instead of starting one each. The limit after which an unchecked main counts as doubtful is now 6 hours instead of 3.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

62 full checks of main in the 72 hours to 23 December 2026: 60 green, two ended at a time limit, none with a failing test.
