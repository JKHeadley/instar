# The warning about an incomplete job list names the files

## What Changed

A warning about an incomplete job list now says which files to look at.

## What to Tell Your User

Nothing. When such a warning comes, look at the files it names.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One counted case on 25 December 2026: one warning, three refused files, none of them named. A new case with three variants in tests/unit/lease-job-coverage.test.ts: one refused file, five refused files, none. The first two fail on the code of today; the third passes before and after.
