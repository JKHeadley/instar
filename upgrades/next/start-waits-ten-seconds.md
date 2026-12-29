<!-- bump: patch -->
## What Changed

At a start, the test line asks GitHub which pull requests are open before it reads its records back. The server did not listen until that was done, and when the list failed it asked about each pull request singly. Now a start waits at most ten seconds for this part. After that the server serves, and the test line finishes its start beside it: until then it starts, stops, records and approves nothing, refuses new requests with "stopping", and leaves its saved queue untouched. The list is asked for again every 30 seconds and never replaced by single questions. Each failure is written to the log with its reason, and after ten minutes the session that operates the line is told once.

## What to Tell Your User

When GitHub does not answer, a restart of your agent no longer takes minutes.

## Summary of New Capabilities

A start no longer waits for GitHub longer than ten seconds.

## Evidence

- Final text, the five nearest files: 833 cases, all green. On the old code 13 of them are red, each of them a new case or one that needs the new behaviour.
- Every test file that names the test line, 299 files: 9,009 cases, none red.
- Not run there, because they need a Mac: 27 cases in three files. 22 of them are green on a Mac. The other five are left out on every machine by their own condition: two never run in an automated run, three need a Mac set aside with a switch. They test the start of a program through macOS and the kept desktop helper, which this change does not touch.
- The 33 test files that behave differently on a Mac: 1,228 cases on a Mac, none red; the only ones left out are the three with the switch.
- The first full round found two stand-ins that did not know the new question to GitHub; both know it now. The second found that the stop behind a broken reading back wrote half of the queue; it is repaired and has its own case.
