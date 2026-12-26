# A stopped conversation is not started again on the wrong computer

You can use your agent on more than one computer. Each conversation then belongs to one of them, and only that one should answer you.

Sometimes the session of a conversation stops, for example because the computer was busy. A helper then looks for stopped sessions and starts them again. To do so it uses a note on this computer that says which session belonged to which conversation. Such a note can be old: the conversation may have moved to another computer in the meantime.

Other ways of starting a session already ask where the conversation belongs now. This one did not. So it could have started a second copy of a conversation that was already alive elsewhere. In the log of 25 December 2026 we saw that the helper used this way. We did not find a wrong start on that day.

Now the server asks two things before it starts the session again: which computer owns the conversation, and whether it is pinned to a certain computer. It asks a second time directly before the start, because the answer can change while it waits. If another computer is named, nothing is started, and the answer says where the conversation is. The saved conversation is not forgotten.

If neither source can be read, the session is started as before. A missing answer should not keep a conversation silent; the rule for incoming messages is the same. A running session is still refreshed as before.

To undo the change, revert it.
