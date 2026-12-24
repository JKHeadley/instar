# The overview of all scheduled jobs reads the run history once

## What Changed

The overview of all scheduled jobs read the whole run history again for every single job. It now reads it once. The figures of every job are the same.

## What to Tell Your User

On an agent with many scheduled jobs, opening the schedule page no longer makes everything else wait for a second or two.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On a copy of a real history with 187,078 runs of 154 jobs the overview took between 0.9 and 1.9 seconds before and between 0.09 and 0.16 after, with the same figures for every job. A new test counts the reads and compares every job's figures with the page for that job.
