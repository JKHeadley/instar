## What Changed

The pending-inject store no longer trusts its folder's times when they are less than 2 seconds old. It then checks each delivery record's own status, so a record changed in the same clock tick as the last check is reread.

## What to Tell Your User

Nothing they will notice; a rare case where a delivery record could stay out of date on Linux is closed.

## Summary of New Capabilities

None to configure.

## Evidence

Two store tests failed on the Linux test machine on 18 December for this reason. The focused screen of this change passed on the Mini: unit 2122/2122, integration 384 passed with 3 skipped by their own condition, end-to-end 9/9, type check clean.
