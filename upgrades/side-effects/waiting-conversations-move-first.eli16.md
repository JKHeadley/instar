# Conversations where a person is waiting move first when a computer goes away

When your agent runs on more than one computer, each conversation lives on one of them. If one computer goes offline and does not come back, the leading computer takes over its conversations a few at a time, so that it is not flooded all at once.

Until now, those conversations moved in whatever order they appeared in the ownership list. If you had just asked a question in a conversation near the end of that list, you had to wait while quiet conversations moved ahead of yours.

Now the leading computer checks two records it already keeps: its own record of people's messages and the copy of recent messages the previous leader sent before it went away. Conversations where a person is waiting for an answer move first. That includes a message typed in the app, in a conversation that moves on its own. Conversations where a person wrote within the last day move next, and quiet conversations move after that. If two computers go away at once, waiting conversations from both move ahead of quiet ones from either.

Nothing else changes. Messages from agents or scheduled jobs never count as a waiting person. If the server cannot read those records, it falls back to the old order and still moves every conversation as before.

To undo the change, revert it.
