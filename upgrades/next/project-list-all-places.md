<!-- bump: patch -->
## What Changed

The guide row for project questions now takes the projects from every place that holds them: `GET /projects`, `GET /work/projects` and each row of `GET /initiatives` with a `telegramTopicId`. The answer says that other project topics may exist without a recorded state. A quiet topic is never called paused. Installed agents get the row with the next update.

## What to Tell Your User

When you ask which projects there are, your agent no longer leaves out projects that are recorded in another place, and it says when a topic may have no recorded state.

## Summary of New Capabilities

Project lists cover every place where projects are recorded.
