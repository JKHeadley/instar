# The run history tells a broken pre-flight check from one that found nothing to do

## What Changed

In the run history of a job, "nothing to do" now stands only where the pre-flight check really said so. Where the check broke, it says that the pre-flight check failed.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The new checks let the real scheduler run a real small check that finds no work and one that breaks, and read the stored record. The Schedule page was opened in Chrome with made-up jobs at 390 and 1280 pixels, before and after. A check that finds no work is stored with that answer, four times in a row, and raises no notice. A check that breaks is stored as broken, three times in a row, and the notice comes as before. The page shows "nothing to do, by its pre-flight check" for the first; for the second it shows "the pre-flight check failed"; for an older record without the answer it shows "the pre-flight check did not start the job".
