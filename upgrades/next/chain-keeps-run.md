<!-- bump: patch -->
## What Changed

A full run is kept when main moved by several certified releases and nothing else. Before, only one release was accepted. The log says `release-only`.

## What to Tell Your User

Nothing changes for you. Tests that are already running are repeated less often.

## Summary of New Capabilities

A running test survives any number of new version numbers up to the limit of twelve steps, not only one.

## Evidence

Seen on 26 December 2026, Pacific time, in the log of the test line: landings at 06:10:38 and 06:11:04, releases at 06:14:03 and 06:17:46, the run of https://github.com/JKHeadley/instar/pull/5320 started 06:11:10, kept at the first release, cut at 06:18:04 and started again at 06:19:25.
