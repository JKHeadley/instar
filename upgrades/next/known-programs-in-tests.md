<!-- bump: patch -->
## What Changed

Twenty-one unit test files start their stand-in programs through `tests/helpers/standInScript.ts`, so macOS does not check a new program file for each case.

## What to Tell Your User

Nothing changes in how I work for you. The tests before my updates wait less.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the evening of 24 December 2026 the M5 asked Apple about 996 new program files in one full run (#5146, 23:22 to 23:31); 917 of 987 files checked were plain scripts. The median wait for one answer was 114 to 128 ms in good hours and 337 ms during #5136, the slowest run of the evening (625 seconds).
