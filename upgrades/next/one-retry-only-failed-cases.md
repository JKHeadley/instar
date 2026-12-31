# The one more try repeats the failed cases, not their whole file after them

## What Changed

When a failed test gets its one more try through the trial, only the failed cases run, once, by name. If each of them passes, nothing else ran and the file still has the same list of cases, the file counts as recovered. The whole file does not follow. If the failed cases cannot be picked by name, the whole file runs once, as before.

## What to Tell Your User

A change whose only failed test passes on its one more try is no longer sent back because the rest of the file did not fit into the minute.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: the builder reads by 4 January at 18:00 Pacific the lines of the first tries, each with its seconds and its result, and whether the check of the main branch behind such a landing is green. One case that existed is changed on purpose: it held that two runs are made. It now holds five ends of the single run: a case that passes after 40 seconds saves the run, which fails without the change; a case that fails again, takes more than 60 seconds or was not found does not; and neither does a file whose list of cases is different. One more case holds that a repeat by the older rule still runs the whole file afterwards. It is green with and without the change.
