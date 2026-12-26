# The restart command says when nothing was restarted

When a conversation with an agent hangs, you can write /restart in Telegram. The agent then ends the hanging session and starts it again.

Sometimes the agent refuses. One reason is a limit: after five restarts within ten minutes it stops, so that a broken session is not restarted for ever. Another restart may still be under way, or the conversation may live on another of the agent's machines.

Until now the person did not hear about that. The refusal was written into the server's own log, and the answer in Telegram was "Session restarted." all the same. So the person waited for a session that was as stuck as before.

The change carries the refusal to the person. The answer now says that the session was not restarted, and gives the reason in plain words where it is a known one. For example: "Not restarted: this session has already been restarted several times in a short while. Please try again in a few minutes."

Right after a start of the server there is a short time in which restarts are not possible yet. That case was also answered with "Session restarted.". Now it says that the agent is still starting up and asks for another try in a minute.

A restart that works is answered as before. When and why a restart is refused does not change at all.

Slack has a restart command too, but it works in another way: it ends the session, and the next message starts a new one. It is not part of this change.

The fault was found by reading the code. We have not counted a real case, but a test that fails on the old code shows it.

There is no new setting. To undo the change, revert it.
