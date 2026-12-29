# Read saved file positions once per usage scan

## What Changed

The background usage scan now reads the saved positions once for all folders. It still checks each file against the same rules.

## What to Tell Your User

Usage totals are calculated the same way. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The earlier scan spent time repeating the same database query for each file. The reduction in time on a running server has yet to be measured. Compare the time spent on database calls over matching periods before and after installation. Record the checkpoint row count, including positions retained for missing files, and check the longest pause.
