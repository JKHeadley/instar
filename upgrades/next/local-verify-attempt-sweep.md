<!-- bump: patch -->
## What Changed
A local verify run that has an attempt id now removes the private folders of other attempts that are over. An attempt is over when the process that claimed it has ended and nothing uses its folder. The newest three are kept, so a person can still read a recent failure. A folder that is still running, in use, unidentified, or changed since it was checked is never removed. Nothing passes an attempt id yet, so no run does this today.

## What to Tell Your User
Nothing changes yet. This is groundwork for running two checks on one machine at once without filling the disk.

## Summary of New Capabilities
- `sweepAttemptRoots`: removes finished verify-attempt folders beyond the newest three, under identity and liveness checks.

## Evidence
The new unit tests use real folders. They cover:
- the cap and the oldest-first order;
- used ids staying used;
- running owners, folders in use or with unreadable use;
- missing, linked and garbled markers, malformed or out-of-range pids, impossible dates, and FIFO or folder markers;
- the run's own root;
- a link named like an attempt;
- a root swapped or recreated, or a later root that becomes busy, gets a running owner or a new marker, between the check and its removal, including during the fresh process scan;
- a missing or linked attempts folder;
- the wiring into a run, with and without an attempt id.

Sixteen single-guard mutations each make at least one test fail, or make the run hang until it is killed (a blocking marker open).
