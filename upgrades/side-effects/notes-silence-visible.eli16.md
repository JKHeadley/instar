# When an agent's notes about its work stop coming, its own record says so within about an hour

While an agent works, a small model call writes down every few minutes what a conversation is about right now. After a break the agent reads that note to pick up where it was.

Those calls can be refused, for example because a daily limit is used up. Until now a refused call came back looking like an answer that had nothing to add. So the notes could stop for a whole night, and the counters showed no error.

Two things change. First, a call without an answer is counted as refused, together with its kind: a limit, no model available, a timeout or another error. The text it should have read is kept and tried again at the next turn of the clock.

Second, the agent's record gets one line when conversations have grown for an hour and no note was written. The line says how many calls were answered and how many were not. If every call was answered and nothing was new, or if there was nothing to read at all, that is not called an error. When notes come again, one more line says how long it was quiet.

Nobody gets a message about it. The line counts sessions and names none.

To undo the change, revert it.
