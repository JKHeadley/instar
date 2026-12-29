# A conversation without a name can be given one

## What Changed

The agent can give a name to a Telegram conversation that has none, so that the list says what it is about. Telegram is not asked and nothing is renamed there. A conversation that has a name is refused, and any name learned from Telegram later takes the place of the filled-in one. The list of conversations without a name now also holds those that only the machine speaking on Telegram knows.

## What to Tell Your User

Conversations that were shown as "Unnamed conversation" can now say what they are about. Your agent fills in the name for its own lists; nothing changes in Telegram. If you rename the conversation, your name wins.

## Summary of New Capabilities

`PATCH /telegram/topics/:topicId` with `"onlyIfUnnamed": true` names a main-group conversation that has no name, without asking Telegram. Read `GET /telegram/topics?scope=pool` first: only a conversation listed there in `pool.unresolved` is accepted.

## Evidence

To be looked at after the installation: whether conversations that were given a name show it on every machine, and whether a later rename in Telegram replaces it. The cases use invented names and numbers. They cover a filled-in name, a conversation that already has one, a name that another conversation or another machine already uses, a mistyped number, a conversation of the group for problems, a conversation only another machine knows, a machine that does not speak for the agent, a later name from Telegram that wins, and the second machine that receives the name. One of the six planned cases cannot run without the change, because the function it calls is new; the other five fail on their assertion.
