# A browser that cannot start is no longer called ready

## What Changed

On Windows with Linux inside, your agent only calls its browser ready when the tools it needs are there.

## What to Tell Your User

Nothing. If a tool is missing, the answer names it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One counted case on 25 December 2026. One new case in tests/unit/linux-browser-provision.test.ts goes through a missing PowerShell, each of the three places where it may lie, and a missing wslpath. It fails on the code of today. Plain Windows stays ready.
