# An online backup that never received a copy is told in a conversation the owner uses

## What Changed

If no copy of your agent's memory has ever arrived online, your agent tells you so after three days and then once a week, until a copy arrives or you say no. The message comes in the conversation you wrote in last.

## What to Tell Your User

If the message comes, answer "set up the backup" or "no backup".

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tried on 26 December 2026 with real git repositories, the old code against the new, in nine situations. The old code told an agent without any copy "has not worked since", once, and told an owner who had switched the backup off that it "works again". Also tried with the real quiet rules: after a failed first sending the old way took the kept second try for told and was silent; now the message arrives after six hours. New cases cover: a connected place with no copy is told by the weekly reminder alone, with the backup switched on and with nothing set; an earlier message about a stopped backup neither blocks this nor is its note removed; the first copy that arrives ends the reminder, a mere connection does not; an owner who says no is not told that the backup works again; the newest conversation of the owner is found also behind many later messages of the agent; other people, forwarded text and an agent writing through the owner's account do not count; what the owner writes in the app counts; the search stops at the same limit as a text search. With the real quiet rules switched on, a message whose first sending failed is kept five times, stays untold, and arrives after six hours; one case for each of the two messages.
