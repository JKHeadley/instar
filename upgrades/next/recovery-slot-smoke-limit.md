<!-- bump: patch -->
## What Changed
Preparing the recovery runtime slot ends with a smoke check that starts the copied Node interpreter, imports the whole recovery bundle and opens the copied native storage, under a 15-second limit. That limit is now a named constant (`RUNTIME_SLOT_SMOKE_TIMEOUT_MS`, still 15 seconds), and `prepareRecoveryRuntimeSlot` takes an optional `smokeTimeoutMs` so a caller that runs outside the server can allow longer. Production callers pass nothing and keep 15 seconds: the check runs synchronously and can sit on the recovery advert path, whose caller gives up at 35 seconds. The two integration tests that run the real slot builder under test-line load now pass 90 seconds, give the build 180 seconds and each test 300 seconds.

## What to Tell Your User
Nothing changes for you. Two recovery tests that sometimes failed when the test machine was busy now allow enough time.

## Summary of New Capabilities
No new capability. An optional time limit on the recovery slot builder, used only by tests.

## Evidence
Studio test runs on 11 Dec 2026: tests/integration/recovery-installation-update-lifecycle.test.ts failed twice (main run 07:23 UTC and #4589's run 20:34-21:12 UTC), each with spawnSync ETIMEDOUT on the slot smoke check after 15 s, and passed on retry. The #4589 retry cost main its equal-tree credit and a full main check of about 38 minutes on the lead machine.
