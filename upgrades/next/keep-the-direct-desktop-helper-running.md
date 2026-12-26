# Desktop Commander stays available while it waits for work

## What Changed

The watchdog leaves the Desktop Commander launcher and its named startup processes running while the tool waits for requests.

## What to Tell Your User

You do not need to change any settings. An already stopped helper still needs its usual restart.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The report of 16 December 2026 described the loss of desktop tools after the watchdog interrupted the waiting helper. The case follows the launcher, the shell and the tool through one watchdog check. It expects no interruption for those three and still finds unrelated work below them. It also checks other programs, a misleading name, a shell mentioning the launcher and an extra argument. One case is expected to fail without the change.
