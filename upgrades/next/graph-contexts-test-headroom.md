# The two-page conversation history test gets time to finish on a busy test machine

## What Changed

The integration test that proves a real conversation history larger than one 128 KiB page is repaired across a restart now has a 360 second limit instead of 180 seconds. Only that one test case changed. The row count, the sizes, the ceremony and every assertion are unchanged.

## Evidence

The case measured 87 s and 109.6 s on the Studio when the machine was quiet (history build 39 s, member boot, import and per-record checks 39 s, restart repair 18 s). On 10 December 2026 it timed out at 180 s four times on the busy Studio verifier and passed each time when run alone, which held the shared main check red. The 112 rows are about the fewest that still cross one page (the manifest alone measured 130352 bytes), so cutting rows was not safe; the limit now leaves about 3.3 times the slowest quiet run and about 1.9 times the slowest loaded timeout seen. Not run by the author; the coordinator owns the test slots.

## What to Tell Your User

This is an internal test fix. A slow but correct test no longer fails just because the test machine was busy, so other changes are not held up behind it.

## Summary of New Capabilities

None. The test gives a busy test machine enough time to finish the same checks.
