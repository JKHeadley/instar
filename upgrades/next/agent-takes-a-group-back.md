# The agent can take a group away when the owner asks

## What Changed

`POST /chief-of-staff/groups` with `{ "id", "remove": true, "why": "one sentence" }` now also takes away a group that the owner made, named or put a chat into. `{ "id", "restore": true }` puts it back under the same id. Without the sentence such a group is refused as before. A later act of the owner wins over both.

## What to Tell Your User

You can tell your agent to take one of your groups away. The chats stay, only the heading goes, and the agent can put the group back if you want it again.

## Summary of New Capabilities

The agent can remove a group of the owner at the owner's request, with one sentence of explanation, and restore it by its id. The note about chat placements in the agent's instructions says when this is allowed; existing agents get it with the update.

## Evidence

Seven cases fail on the code before the change and pass with it. The cases cover two computers and both orders of arrival, a group with no chat and a long title, a group where only one chat was put in by the owner, a hidden chat, a later rename, a later placement, a later deletion, the owner's Undo on either computer, and the route on a real server with its real journal. Two readers also read the code; one of them tried removal and way back on the built program with invented groups.
