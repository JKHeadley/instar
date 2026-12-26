# A publish of threadline-core counts on from the number npm already has

## What Changed

A publish of threadline-core counts on from the number npm already has, also when the previous publish could not record its number on main.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The run of 26 December 2026: npm took 0.1.3, and the push of the version commit was refused one second later because main had moved. The new test runs the text of the step with a stand-in for npm: with main at 0.1.2 and npm at 0.1.3 the old step chooses 0.1.2, the new one 0.1.4.
