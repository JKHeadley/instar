# The job list explains when a scheduled job could not load from its file

## What Changed

When a scheduled job cannot load from its own file, the job list can now show its short name and a reason to check the file. The same information is available when an updated machine asks another machine for its list.

## What to Tell Your User

If a job disappears, ask your agent to check the list of rejected jobs before creating a replacement. The original file may only need a correction.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The first report on 1 December described a job that never ran after its file failed to load. The report on 14 December identified a job file missing the required opening section. Five cases are expected to fail without the change. They cover a broken schedule beside a healthy job, missing instructions for an enabled job, a broken schedule without a shared list, keeping the short name and reason without a position, and receiving both forms together from another machine. Controls check that a loaded job stays off the rejection list, damage unrelated to a named job adds no entry and an unexpected reason without a position leaves the result unknown. No case directly checks that several problems with one job produce one entry.
