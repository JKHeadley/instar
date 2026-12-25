# After a compaction the right transcript is found

## What Changed

When the memory of a conversation is shortened and the usual hand-over is missed, your agent makes up for it after thirty seconds instead of three minutes.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

State BEFORE the change, read from the log of one day on 25 December 2026: in no single compaction was a transcript found. Five cases in a new test file. Three of them fail on the code of today: a transcript below a pooled login and a project path with a dot, the copy written last after a move between logins, and the end of the compaction seen after thirty seconds. Two pass before and after and must stay so: the growth of another session in the same folder is never counted, and no file of another session is taken.
