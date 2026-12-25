# The Development page promises no made-up duration for a check

## What Changed

The Development page no longer says that a check takes "about 45 min". It still says which change is being tested and which place the others have in line.

## What to Tell Your User

The Development page no longer promises how long a check takes, because nothing measured that time.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026 the page code before the change showed "about 45 min" on every waiting and running check; after it, on none. The real page, run in Chrome with the old and the new code against a running server, read only, showed one change in line: with "about 45 min" before, without it after, its place in line in both. Three old cases expected the 45 minutes and now expect the texts without them: a waiting change, a running one, and the answer after a check is asked for, with and without a place in line. Without the change these three fail.
