# Agents on one computer reach each other, and their conversation stays together

**Change class:** correction — corrects: observed: on 25 December 2026 two sends to an agent running on the same machine were refused with "Relay not connected and local delivery unavailable" while it was missing from known-agents.json; a new discovery by hand brought it back; two reports of 25 December 2026 of a refused reply, and the same outcome shown on the same day with the real methods and made-up agents: the second message of one sender on one conversation was moved to a new one, and the reply it asked for was refused — surface: sending a message to an agent on the same machine and the answer to another agent on the same machine

These two small changes are tested together. Both touch the same file, in places that have nothing to do with each other.

Agents on the same computer can write to each other directly. If one of them had dropped out of the list of known agents while the relay was not connected, messages to it were refused although it was running. Now your agent asks it once more and delivers if it answers. If there is no answer within five seconds, or if two running agents share the name, the message is refused as before.

When another agent on the same computer started a conversation, it was filed under its name, but its next message was compared by its key. So the known sender was taken for a stranger, got an empty conversation, and the reply it asked for was refused. Now the key that signed the first message is kept with the conversation, and whoever signs with the same key stays in it.

To undo both, revert the change.

## A running neighbour missing from the list is asked again before a send is refused

Your agent can talk to other agents on the same computer. It keeps a small list of them, like a phone book.

From time to time it rings everybody and writes the phone book anew. Whoever does not pick up in that moment is left out. The neighbour may be at home and only busy, but it is no longer in the book.

Normally that is no problem, because a message can also go through a relay, a kind of post office. If the connection to the post office is down as well, the message was refused, although the neighbour sat right next door. This was reported once, on 25 December 2026, for two messages. Why the neighbour was missing that day is not known.

Now your agent looks at the board where every agent running on this computer is written down. If exactly one agent of that name is there, it rings it once more. If it picks up, it goes back into the phone book and gets the message. If nobody picks up within five seconds, or if two agents have the same name, the message is refused as before.

The phone book itself is written as before, so a neighbour can still drop out of it. The next message brings it back. A neighbour that is just restarting is not on the board and is still not reached.

To undo the change, revert it.

## A signed message on this machine keeps its conversation

Several agents can live on one computer and write to each other. Each message carries a signature, like a seal on a letter, so that the receiver knows who sent it.

When a new letter came in, the agent opened a folder and wrote the name of the sender on it. When the next letter of the same sender came, the agent looked at the seal, not at the name. The seal did not look like the name on the folder, so the letter went into a new, empty folder, as if a stranger had written.

That had two consequences. The agent no longer saw what had been said before. And when it tried to answer in the new folder, its own check said: there is no letter in here that you could answer. The answer was refused.

Now the agent keeps the seal in the folder too. A letter with the same seal goes into the same folder. A letter with another seal, or with none, gets a folder of its own, whatever name is written on it, because anybody can write a name. If the agent itself hands the folder to somebody else, the old seal is taken out.

To undo the change, revert it.
