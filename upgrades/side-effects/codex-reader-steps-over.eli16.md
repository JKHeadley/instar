# The Codex delivery reader survives new record kinds and interrupted turns, with a new signed trial

Some of our agents work with Codex. When a message is typed into such a session, we want to know that Codex really took it in. If it did not, the message gets a second try.

A small reader does that. Codex writes down everything that happens in a conversation, line by line. The reader follows those lines and looks for the message inside its own turn.

The reader was too strict. When Codex wrote a kind of line it did not know, it stopped. It also stopped when somebody interrupted a turn, and when the first message came while Codex was already working. After a stop it no longer knew anything about the open messages of that conversation.

We replayed 142 real conversations since 16 December. The old reader stopped in every one of them. The new one reads 139 to the end.

Now it steps over a line of an unknown kind, counts it and reports it once. That is safe, because a message is only confirmed by its exact text inside its own turn. An unknown line can never confirm one. An interrupted turn now simply ends the turn.

Three smaller faults showed up while we rehearsed. A message that waited a long time counted as overdue at the moment it was typed. A copy that an earlier move had left behind blocked the messages after it. And a message that arrived a moment before the record of a move was never typed. All three are repaired here.

The reader may only be switched on after a trial of two hours in which nothing is lost and nothing arrives twice. Every change to it makes the old trial void. So we ran a new one, with throwaway agents on two machines, including two failures of the server and one move of the conversation. Its signed record is part of this change.

One gap stays. When Codex shortens a long conversation by itself, a message just before that can still end as "unknown". That happened in 3 of the 142 conversations.

After the installation the reader stays off on four machines until a setting is taken out there. To undo the change, revert it; the reader is then off again.
