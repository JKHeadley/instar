# A task unanswered for three days still shows at session start when a coordinator is named

## What Changed

When a coordinating session is named, getSessionBrief now includes work-list tasks whose wait has reached three days and marks them LATE. Tasks waiting less than three days stay out of the brief while a coordinator is named. No letter format, route, setting, or user message changes.

## What to Tell Your User

Nothing you see or need to do changes. If your agent names one session to watch its internal task list and a task goes unanswered for three days, other starting sessions now see it again so it does not stay silent.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change, the planned check fails on its assertion: a task that has waited three days does not appear in the Agent work list line of getSessionBrief when a coordinating session is named, while nothing appears in that line before day three. The added unit case in tests/unit/evolution-fast-track-lane.test.ts seeds an invented overdue task ("Read the report"), refreshes the work list, checks with a fake clock that the Agent work list line in getSessionBrief(true) is empty just before day three, and checks that it lists the task with LATE at day three.
