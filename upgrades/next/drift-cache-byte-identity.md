<!-- bump: patch -->

## What Changed

Project drift checks compare the current file contents before reusing a recent verdict. A quick edit can have the same timestamp and size as the previous version.

## What to Tell Your User

If a project file changes twice in quick succession, its next drift check can now see the second edit and update the report.

## Summary of New Capabilities

The existing drift checker detects edits that share a filesystem timestamp.

## Evidence

On Ubuntu and macOS, replacing one byte and restoring the original timestamp reproduced the stale verdict on the previous revision. Both platforms returned a cache miss after the correction. The unit suite also covers a caller changing the original memory buffer after caching.

Job settings saved twice within one filesystem tick are also re-read. Reply review now handles a same-tick conversation append with one fresh review while preserving the normal retry limit.
