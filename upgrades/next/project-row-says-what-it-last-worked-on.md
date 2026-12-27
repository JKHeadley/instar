# An opened project says what it last worked on

## What Changed

The Work page now says in an opened project what it last worked on, with the time of that work. The sentence is the newest finished summary the agent wrote for that conversation, at most 200 characters and never older than three hours. `GET /work/projects` returns it as the optional field `lastWork` with `text` and `at`. Paused and finished projects have none, and neither has a conversation that is not the owner's alone.

## What to Tell Your User

Open a project on the Work page to see what I last worked on there, and when.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tests with invented projects: the row takes the summary of its own conversation and the time of the work, also when the summary was written fourteen hours later; three hours is the limit; an empty or unreadable one, a paused project and a conversation of another person or a shared place show nothing; a stretch still being written is passed over, and at most five files are opened; the page shows the line in the opened row only, with the day when it was yesterday.
