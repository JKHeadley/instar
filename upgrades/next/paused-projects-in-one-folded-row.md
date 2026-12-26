# The Work page lists paused projects too, in one line that opens

## What Changed

The Work page now lists paused projects that are only on record, too. All paused projects stand in one closed line at the end, "Paused" with their number; opened, each shows its name and since when it rests, also on a phone. The read `GET /work/projects` returns them in the state `paused`. An initiative keeps `pausedAt` from the moment its status becomes `paused`; for an older pause the known time can be entered with `PATCH /initiatives/:id`. The finished projects use the same line and now show an arrow.

## What to Tell Your User

On the Work page you can open "Paused" at the end of the project list to see what rests and to choose what starts again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tests with invented projects: a paused record is one row with the day of its pause, or with the words that the day is unknown; an active or a tracked project of the same chat wins, and a closed one stays away. The record keeps the time while other fields change, drops it when the project is active again, and refuses a day in the future. On the page the paused projects stand in one closed line that opens for a link and stays as it was left. The running server lists a paused project with its purpose and its day.
