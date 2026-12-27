# How many untested landings may stand on main is a setting, and everybody can read which ones they are

## What Changed

How many landings may wait on main for their first test together is a setting from one to five, one by default. The file with the health of main lists them.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The new checks run the real service with made-up changes: three stand at once under a limit of three, the fourth is refused, and after setting the limit back to one the next is refused at once. For each way out of the list the file is read as another program would read it. All 145 test files of tests/unit/localVerify ran green on the final code of the two changes together (S1657 and S1661). 102 of them name none of the changed files and are therefore not in the short list of this record; the complete run before the landing holds them again. The limit is read live; zero, six, 2.5 and a text all count as one. An entry leaves after the complete run that holds it, when the change is closed, and when it was refused and is still open; an unclear answer keeps it. A damaged list reads as unknown, not as empty, and starts anew after a complete run on the newest main. If the file cannot be written, the change does not land.
