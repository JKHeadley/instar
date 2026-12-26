<!-- bump: patch -->
## What Changed

The full guide row for project questions no longer lets the agent show the date on which a record was last changed. Only the last message counts: `lastActivity` in `GET /mobile/conversations?limit=200&scope=pool`. A project whose last message is seven days old or more stands under "No message for a week or more" with that date. A machine that did not answer is named. The agent's own open steps stay out of the list. Installed agents get the row with the next update.

## What to Tell Your User

When you ask which projects there are, your agent no longer puts an old date on a project in which somebody wrote today. It names the projects that had no message for a week or more, with the date of the last one.

## Summary of New Capabilities

Project lists go by the last message in the topic, not by the date of a record.
