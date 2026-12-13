<!-- bump: patch -->
## What Changed
Tests only. The mobile Slack holder proxy integration test gave the holder read a fixed 1.5-second limit. Several of its tests hold a request open, change something (revoke the device, rewrite a file) and then release it, expecting a 403. Under test-line load those steps took longer than 1.5 seconds, so the read timed out and answered 504. The limit now stretches with INSTAR_TEST_LOAD_SCALE (4.5 seconds at the default of 3), and the timeout test's upper bound moves with it. No product code changes.

## What to Tell Your User
Nothing changes for you. One test that sometimes failed on a busy test machine now waits long enough.

## Summary of New Capabilities
None.

## Evidence
Main 77e6f2ff full run, 11 Dec 2026 23:14 UTC: tests/integration/mobile-slack-holder-proxy.test.ts failed once ("expected 504 to be 403" at line 269) and passed on both isolation reruns.
