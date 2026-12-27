# A script job can say that it skipped its work

## What Changed

A scheduled script of your own can now say that it left its work out, and why. The Schedule page shows such a run as skipped with the reason, not as done.

## What to Tell Your User

Nothing. A script that should use this prints one line: JOB_RESULT skipped, followed by the reason, and ends with 0.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The new cases start real small scripts through the real scheduler and read the stored state and the run record. The Schedule page was opened in Chrome with made-up jobs at 390 and 1280 pixels, before and after. A script that prints the line is stored as skipped with its reason and is not counted as a success. A streak of two failures stays at two, its last error is kept and no failure notice goes out. No output, ordinary output, the words inside a sentence, and two result lines stay a success; an ending other than 0 stays a failure. The notice about a job whose last run skipped its work goes to the session that owns it, then to the fallback session, once a day, and not to the person. When no session can be reached, the person is told instead, by the ordinary way and once a day: with sessions out of reach for 25 hours, there is no hourly copy, neither for the person nor for the sessions. A job that skipped once and then no longer runs is reported as not running, in the old words and by the old way; that case is green on the old code too. The page shows the reason without the mark of a failure, in the row, in the opened job and after Run now. A job that failed twice and then skipped reads "skipped after 2 failed runs", on the page and in the list of the phone.
