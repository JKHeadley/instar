<!-- bump: patch -->
## What Changed
Stuck messages to another agent no longer become a card for you. When the peer-dark notice is live, a message to another agent that sits queued no longer raises an Attention item for the owner. That covers both the per-agent "messages are stuck" card and the "relay unreachable" card. Most of these alerts were false, and a queued agent is not something you can act on. The sending agent is still told its message is queued, and every case is still logged.

## What to Tell Your User
When a message to another agent is stuck waiting because that agent is offline, you no longer get a card about it; your agent keeps it queued and says so.
