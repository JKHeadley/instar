# A failed check does not hide a recorded pause

## What Changed

A project that is paused in its own record reads "Paused since" with the day, also when its last check failed or has not run. Without a recorded pause the row still says that it could not be checked.

## What to Tell Your User

A paused project stays shown as paused, even if one of the regular checks fails.

## Summary of New Capabilities

No new route or setting.

## Evidence

One new case in the existing test file: the same failed check with a recorded pause and without one. One more line in the case for moved projects, and one more look at the served page in the existing end-to-end file.
