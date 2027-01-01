# The sending session can be told when its letter to another agent got no answer

## What Changed

The session that sent a letter to a silent agent can receive one private report. It starts in practice mode, so at first only the log changes.

## What to Tell Your User

Nothing changes for you now. When the report is switched on, your agent can notice by itself that another agent has not answered, and decide whether to ask again.

## Summary of New Capabilities

A private report to the sending session, in practice mode.

## Evidence

Eight cases fail on the code before this change. In practice mode every line now says how many records a pass read and how many milliseconds it had taken. Machine Stewardship reads these lines one by one together with the conversations they name and then decides; no number switches anything on by itself. New cases: one report for the waiting letters of one conversation; none after a late answer, to another conversation, without a running sender or in practice mode; no second one within twelve hours, also after a restart; old lines do not count as proof in the rollout list; the old sentence in the guide is replaced in new and existing agents.
