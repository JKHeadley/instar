# By day the full check of main is left to GitHub

## What Changed

By day the long test of the whole program no longer runs on the computer that serves the apps. GitHub's hourly run takes its place, and at night everything stays as it was.

## What to Tell Your User

If your agent tests its own program on the computer that serves your apps, the longest test now waits for the night. By day the apps stand still less.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The server's own log of pauses, 28 December 2026, 06:12 to 16:51: 127.9 seconds an hour while the full check of main ran, 41.1 without it. GitHub's runs of main on the same day: one every 51 to 66 minutes, each 22 to 31 minutes long.
