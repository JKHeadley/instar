# A plain request for another model is carried out without a second question

<!-- bump: patch -->

## What Changed

A conversation can be set to a model, a thinking depth or an engine. The instructions told the agent to propose such a request back and to wait for a "yes", also when the operator had just asked for it plainly in that same conversation.

The message is now the confirmation. The agent writes the change directly and reports when the new model really answers. It asks one question only when something is missing. A request about another conversation, from another person, or one the server refuses to write directly still goes through the proposal. Installed agents get the new wording in their instruction files at the update; a sentence that was edited by hand stays as it is.

## What to Tell Your User

When you ask me to use another model in this conversation, I do it and tell you when it is running. I no longer ask you to confirm what you just asked for.

## Summary of New Capabilities

None. This is a correction of the instructions.

## Evidence

Between 26 November and 2 December four plain requests in a conversation were answered with a request to confirm. Twice a given "yes" was not recognised, and one change was made only after 98 minutes. Not all of that time came from the question. Four new cases stand in `tests/unit/topicProfileMigrations.test.ts`.
