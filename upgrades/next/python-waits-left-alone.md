# A Python script that waits on purpose is no longer ended as stuck

## What Changed

The session watchdog already leaves a shell loop alone while it sleeps between checks, for up to two hours. A Python script sleeps inside its own process, so the watchdog could not see the wait and could interrupt it after a few minutes. A Python command whose own text, or whose script file, calls sleep is now left alone until it is two hours old, and judged as before after that.

## What to Tell Your User

When I let a small script wait for something, such as a build, it is no longer cut off after a few minutes. You do not need to do anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Between 19 and 23 December 2026 one agent's watchdog interrupted 39 Python commands; at least 11 of them were waits, found by the sleep call in the command or in the script. The change has not yet run on a live server.
