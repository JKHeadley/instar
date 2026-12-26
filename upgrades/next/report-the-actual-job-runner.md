# The job report stops counting an inactive supervisor as healthy

## What Changed

The job list and category report now agree on how a job can run. An inactive supervisor does not count as healthy. If availability is unknown, the job counts as neither healthy nor failing.

## What to Tell Your User

You do not need to restart or enable anything. The report changes how it counts jobs.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The report of 26 November 2026 described a disagreement between the detailed list and the category summary about an inactive supervisor. One case compares both reports for an inactive supervisor, an active script, a job using a regular session as a fallback, a disabled job, an ordinary job and one with unknown availability. It then adds earlier failures and checks that the history remains visible while only a known failing job is counted. One case is expected to fail without the change.
