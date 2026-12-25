# The last finished run of a job stays in its history

## What Changed

The sheet of a scheduled job keeps the last finished run, even when many skips came after it, and says when its list is not complete.

## What to Tell Your User

Nothing to do. If the sheet of a job says that only the newest 50 entries are listed, older ones exist and are not shown there.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The function of both versions and the shipped sheet in Chrome on 25 December 2026, one made-up run and made-up skips after it. 49 skips: the run is there in both versions. 50 and more: before, it is gone; after, it is the last entry, and "Show all 51" opens 51. In the sheet with 55 skips: before "Last run 10 d ago succeeded."; after "Last run 10 d ago took 1 min and succeeded." It is called by dashboard/console/schedule.js:195. Eight cases. Six fail without the change: 50 and more than 50 newer skips, a failed last run, a run that still goes on, no finished run at all, and more runs on the machine than were read. Two pass before and after: 49 newer skips, and a short history.
