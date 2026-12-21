# A failed test run on another machine says why

<!-- bump: patch -->

## What Changed

When a verify peer's run of a pull request fails, its signed answer now carries the reasons and each failed file's first error, masked and bounded. The coordinator writes them to its own log as a `run-detail` line with source `peer-import`.

## What to Tell Your User

None. This only helps find out why a test run on another machine failed.

## Summary of New Capabilities

None.

## Evidence

An earlier carrier with the same source change, 4ebc0865 on main fb7fa48e, passed its focused screen on 19 December. This one is the same change on a newer main, with the report script added. By hand here: six checks of the masking and the limits, and the report script's tests.
