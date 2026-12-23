# Antigravity in the owner's own topics

Antigravity is Google's coding assistant. An Instar agent can run it on its owner's own Google subscription, and then only for the owner's own work, never for a team member's.

So before a conversation starts on Antigravity, the server asks whose conversation it is. When several people can reach the agent, it recognized just one Telegram topic as the owner's: the emergency topic, called the lifeline. In every other topic it answered "unknown" and started Claude instead. The owner asked for Antigravity in an ordinary topic of his, and that is what happened.

The server already knows better. Each time an allowed person writes in a topic, it records that person's Telegram number, not just a name, as the topic's current operator. This change lets the check read that record. If the number is the owner's, the topic counts as his.

Everything else stays refused: a topic last used by someone else, a topic without a record, and an agent whose owner is not set.
