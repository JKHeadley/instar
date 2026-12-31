# The compaction check reads file names, not whole records

## What Changed

The check of shortened conversations reads the names of the records and no longer opens them.

## What to Tell Your User

Your agent no longer opens many files again and again for one of its regular checks, which could hold up its answers while the disk was busy.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A test counts the records that the check opens: without the change it opens them all in each round, with it none, and it finds the same ones.
