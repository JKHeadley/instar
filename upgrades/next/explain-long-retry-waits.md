# Explain long waits before another attempt

## What Changed

An automatic project check that cannot run waits at most four hours before it is eligible again.

## What to Tell Your User

You do not need to do anything. The server log says which work is waiting and when the wait ends.

## Summary of New Capabilities

None. This is a correction.

## Evidence

At the next natural long wait after installation, compare the retry time in the log with the next attempt and check that polling produces no repeats. Tests cover a missing reader, a refused write, an unavailable reader, contact privacy, the retry schedule and a custom session hold.
