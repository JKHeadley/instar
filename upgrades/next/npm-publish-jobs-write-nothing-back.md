# Two npm publish jobs no longer write their number back to main

## What Changed

The publish jobs of threadline-core and instar-witness take the next free number from npm and no longer write it back to main.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Runs of 28 October and 26 December 2026: npm took the package, and the push of the version commit was refused a second or so later because main had moved. Run of 9 November: the job of instar-witness offered 0.3.0 while npm had 0.3.1. The test runs the text of the version step of both workflows with a stand-in for npm.
