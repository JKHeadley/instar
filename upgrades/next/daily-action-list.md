# Late and important open tasks go to the agent’s daily work list

## What Changed

The check that already runs every four hours puts both kinds of tasks on one work list, and the daily review gives that list to the agent session that coordinates the work. Each computer checks its own tasks. A job that somebody changed by hand keeps what it does. No task is closed by the program.

## What to Tell Your User

Your agent now follows up on its own late tasks without a reminder to you. An old notice about them closes at the first refresh. You do not need to change anything.

## Summary of New Capabilities

- `GET /evolution/actions/work-list` shows the open tasks that need an answer: every overdue task, and high and critical priority tasks older than fourteen days that have no usable due date. The age counts from the day a task was made. A date nobody can read counts as no date.
- `PATCH /evolution/actions/ID` answers one of them: a future day in `dueBy`, `completed` with a proof, or `cancelled` with a reason. The server checks that a proof or reason is given. It cannot tell whether it is true.
- The daily message names up to ten tasks, critical ones first and the longest wait first within a group, with the total and the late count. The list itself holds all of them.

## Evidence

Without the change, the cases get no work list, the job still writes to the page of the owner, and the script says the same sentence for a refused request, a missing answer and missing settings. The cases cover the fourteen days, a date that cannot be read, the order and the ten names of the message, the mark after three days, a coordinator who is away, a failed handoff, and the upgrade of a changed and of an unchanged job. An important open task without a date comes back by itself: “the real script keeps undated work in local sessions without posting to Attention” in tests/integration/daily-check-scripts.test.ts, and “keeps overdue work of every priority and only important open work older than fourteen days” in tests/unit/evolution-fast-track-lane.test.ts. Three test files go with the old reminder; they tested only it. To be looked at after the installation: the work list and the old notice, each for itself. A good run of the job alone proves neither that the session got the list nor that the old notice is closed.
