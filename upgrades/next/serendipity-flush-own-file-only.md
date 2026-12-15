<!-- bump: patch -->

## What Changed

The serendipity capture script, which helper agents use to save a finding with a patch, flushed every mounted disk after copying the patch. On a Mac a busy external drive could hold a capture for over 30 seconds. It now flushes only the patch file it wrote. Existing agents receive the new script on update; a custom copy is left alone.

## What to Tell Your User

Nothing to do. Saving a finding no longer stalls while another disk on the machine is busy.

## Summary of New Capabilities

None; a fix to one step of an existing script.

## Evidence

tests/unit/serendipity-capture.test.ts pins that the script has no bare sync line and reports the capture's exit code, time and stderr when no finding is written; tests/unit/secret-externalization-survivability-migrator.test.ts upgrades an installed copy that still runs a bare sync and leaves the current copy alone on a second run.
