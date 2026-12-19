# A Stopped Test Run's Temporary Folders Are Cleaned Up at the Next Run

**Change class:** capability — ladder: not applicable: no config flag, the change only shortens how long a stopped run's own temp folders wait before the existing sweep removes them

## What this is

Each test run makes temporary folders. When a run is stopped part-way (main moved, a cancel, a restart), it never gets to clean up, and its folders stayed for at least four hours. On 18 December four stopped runs left about ten folders each on the Studio, and they had to be removed by hand.

## What changes

Each run's folders now carry part of the run's own id in their name. At the start of the next run, the cleanup removes a folder of ours as soon as no running process belongs to that run and nothing is using the folder. If it cannot tell, it keeps the folder.

## Why it matters

Disk space on the test machines comes back within minutes instead of hours, without anyone removing folders by hand.

## How to undo it

Revert the change. The Studio updates first and the other test machines after it.

## Seen before

- **Searched:** Earlier reviews of the temporary-folder cleanup.
- **Found:** 2026-12-10 (lv-tmp-orphan-sweep, #4560) and 2026-12-15 (local-verify-attempt-sweep, #4729).
- **Differs:** Those cleaned up by age. This one cleans up as soon as the run is known to be gone.

## What to decide

No action is needed from the owner.
