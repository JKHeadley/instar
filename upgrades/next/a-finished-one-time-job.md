# A finished one-time job is shown as finished

## What Changed

On the Schedule page and in the phone app, a job that was planned for one moment and has done its work now says "finished". On the page its moment is shown as a date.

## What to Tell Your User

"Finished" beside a one-time job means that it ran as planned. You do not have to do anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The Schedule page of both versions in Chrome on 25 December 2026, made-up jobs, at both sizes. The phone list was tried on both versions of the shipped function with made-up jobs: before "Next run unknown", after "Finished, runs only once". Before: a raw timestamp, "next unknown" and "Next run unknown."; after: a date, "finished" and "It is finished and does not run again by itself." Twenty-nine new cases. Seven fail without the change: four for the page (the words, the place among the healthy ones, the moment in words, two machines with different states) two for the phone app (the line, the place in the list) and one end to end (a real scheduler with saved state, read through the running server's answer for the phone). Twenty-two pass before and after: the cases in which the job is not finished, for the page and for the phone.
