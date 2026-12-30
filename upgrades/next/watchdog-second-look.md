# Check a quiet command twice before stopping it

## What Changed

When the watchdog thinks a command is stuck, it waits ten minutes and checks the same process again with fresh terminal output before interrupting it. The existing time limit still applies when the model cannot give an answer. The protections for pipelines, active work and declared long runs stay in place.

## What to Tell Your User

A script that pauses while it waits for work to finish is less likely to be stopped by mistake. The watchdog takes a second look ten minutes later.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tests use invented commands and controlled time to check the first reading, the ten-minute boundary, a changed verdict and a reused process number. The checks also cover another command in the same session and the existing fallback when the model is unavailable.
