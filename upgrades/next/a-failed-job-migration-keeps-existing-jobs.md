# A failed job migration no longer deletes jobs that were there before

## What Changed

When an update moves old jobs to the new file form and its own check fails, it now puts the job files back exactly as they were. Before, it deleted the whole schedule folder.

## What to Tell Your User

If an update cannot move your scheduled jobs to the new form, they keep running as before. An update no longer makes them stop.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 21 November 2026 all 17 custom jobs of one agent stopped after an update. A new test builds that state (one job edited since, one job that exists only in the new form), lets the check fail, and compares every job file before and after.
