# An answer written during a restart is sent, a new agent lists outside services, and a stopped cleanup is named

**Change class:** correction — corrects: observed: on 26 December 2026, in a trial run, an answer written while the server was down for a moment was given up as "outcome unknown" and never arrived; on 26 December 2026, in a trial run, a person who had received the answer was told that the message was not answered, because the answer had waited in the queue; on 26 December 2026 both service prompts required explicit enablement even on a newly created agent; read in the source on 26 December 2026, an automatic cleanup that has stopped says so only inside its own agent, so the daily report names a big folder but not the reason — surface: the Telegram reply script of an agent and the notice about unanswered messages in a conversation and the first list of services and a reminder after a relevant problem and GET /disk-steward and the disk report

These four small changes share no file and are tested together.

An answer your agent writes while its server restarts is no longer lost. It waits in the queue that is already there, and the server sends it once when it is back. A connection that breaks in the middle is treated as before, so no answer arrives twice.

An answer that had to wait while the server started now counts as an answer. Until now you could be told that your message was not answered although you had already read the answer. Notices of the server still answer nothing.

After the first reply of a new agent arrives, it can show which outside services it can set up, such as backups. Each one can be declined. If a problem comes up later, the agent can ask once more about a service that would help. Agents created before the list keep their settings.

Your agents clean up behind themselves so that the computer does not fill up. Until now nobody noticed when one of these cleanups stopped. The disk report now says which cleanup, and of which agent, has done nothing for over two days. No additional message is sent.

To undo all four, revert the change.

## An answer written while the server is down is no longer lost

An agent answers a person in Telegram through a small script. The script hands the answer to the server of the agent, and the server checks and sends it. The server restarts with every installation and is away for a moment.

When the script met a server that was away, it said: the outcome is unknown, do not send again. That is the right word when a connection breaks in the middle, because the server may have the answer already and may still send it. A second try could then arrive twice.

A refused connection is something else. Nobody took the call, so nothing was sent. The script treated both alike, and the answer was gone. A queue for this case was there all the time, but the script stopped one step before it.

Now a refused connection leads into this queue. The answer keeps its own number there, so it cannot be sent twice, and it is marked as never sent. That mark matters: the server sends only those answers by itself of which it knows that they never left. When it is back, it sends the answer once.

The script says so in plain words: queued, will be sent. If the connection breaks later, it says what it always said.

The scripts for the app and for Slack have no queue. There the session now reads that nothing was sent and that it may send the same message again.

Two limits stay. An answer that has waited longer than 30 minutes is handed back to the session, because it may be out of date. A very long answer does not fit into the queue and is not sent by itself; the script does not promise it then. The session still has the whole text.

To undo the change, revert it.

## An answer that waited in the queue counts as an answer

When a person writes to an agent, Instar remembers that an answer is owed. If none comes for a while, it says so, so that nobody waits in vain. To know whether an answer came, it reads the history of the conversation. Messages of the server itself, such as notices, do not count there, because they answer nothing.

Sometimes the server is away for a moment, for example during an installation. An answer written then waits in a queue and is sent after the start. It arrives, but the history row was written with the wrong author: the server and not the agent.

So the watcher did not see an answer. The person had read it already, and some minutes later came the notice that the message had not been answered.

The right rule was already in the code. Another part asks for each queued message whether it belongs to a session that is known and still there. The history row did not ask that rule; it had a shorter one of its own.

Now both ask the same rule. A queued answer of a known session is recorded as the answer of the agent, and the waiting message is closed. A queued message without a session stays what it was, a message of the server, and answers nothing. The same holds when the session is not known.

Nothing changes in what is sent or when. Old rows stay as they are.

To undo the change, revert it.

## New agents offer help setting up outside services

After your new agent delivers its first reply, it can show you optional services such as password storage and backups. You can decline any item. Nothing is set up without your approval.

For example, suppose you decline transcription. If a voice note later proves unreadable, the agent can explain how transcription would help and ask again. You can ignore that message. Your earlier answer stands until you change it.

You can turn off the first list and later reminders separately. Reminders are limited to one a day across all services, with longer pauses for the same problem. The agent keeps your choices if you turn off either setting.

An agent that already has a mark from when it was created can show you the list after this update. Older installations without that mark keep their previous defaults. The list can come after a short acknowledgment. If the agent cannot confirm the reply arrived, the list waits.

LIVE: on with the installation

To undo the change, revert it.

## An automatic cleanup that stopped is named in the disk report

A computer that runs several agents fills up. That is why each agent cleans up behind itself: one cleaner removes old downloads and caches, another removes work copies that are finished.

Each of these cleaners works alone and says only inside its own agent whether it still works. When one of them stops, nobody outside notices. The daily disk report says which folder is big. It does not say that the cleaner of this folder has been silent for a week.

Now each cleaner leaves one empty file with a time: here I last finished well. The cache cleaner also renews it when it looked and there was nothing to do, because a cleaner without work is not broken. A second empty file says that a cleaner is switched off.

Once a day the whole disk is measured anyway. This measurement now also reads the times. It opens no settings and nothing else of another agent. Each cleaner is then one of four things: alive, stopped, switched off, or never seen.

Only "stopped" gets into the report: switched on, and no good cleanup for more than two days. Then one line says which cleaner of which agent. Switched off is a choice and is not reported. "Never seen" can simply be an agent on an older version.

A cleaner that died in the middle of its work does not count as finished. A computer that was off for some days does not accuse itself the moment it starts.

Nothing is deleted by this, and no additional message is sent.

To undo the change, revert it.
