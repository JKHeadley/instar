# A topic gets another name

## What Changed

The server can give a Telegram topic another name: `PATCH /telegram/topics/:topicId` with the new name. The answer says that it was renamed only after Telegram took the name. An unknown topic, a name another topic has, and a name nobody can see are refused, and nothing changes then.

## What to Tell Your User

You can ask me to give a conversation another name, and I do it myself. If Telegram does not confirm the name, I say so.

## Summary of New Capabilities

`PATCH /telegram/topics/:topicId` with `{"name": "..."}` renames a topic.

## Evidence

Four new cases in the existing test file of the topic route, and the existing end to end case also renames. They cover the rename in Telegram and in the lists, the second group, a machine that does not lead, a name that is taken, empty, invisible or too long, an unknown topic, the same name again, and a no from Telegram.
