# A letter to a resumed Codex conversation is confirmed as arrived

Agents write letters to each other. A letter counts as arrived only when it really stands in the conversation of the receiver. So five minutes after handing it over, the server opens the conversation file and looks. If the letter is not there, it is handed over once more. If that fails too, the sender is told.

Codex keeps its conversations in folders, one for each day. A conversation stays in the folder of the day on which it began, even when it goes on for a week.

The server looked in the wrong place. It took the day on which the session was last started, and searched that folder and the ones beside it. For most sessions that is right. But when a conversation is resumed two days or more after it began, its file lies further back. The server found nothing there and could not say whether a letter had arrived.

We saw this in a running system. The letters had all arrived, but none was confirmed. No harm came from it that day. The danger is the other case: if the session had ended before it read a letter, nobody would have noticed. It would not have been handed over again, and the sender would not have been told.

The number of a Codex conversation contains the moment at which it began. Another part of the program already reads the day from it. Now the check does the same and looks in that folder too. The folders around the last start are still searched as before.

Nothing changes for people on the screen. While a Codex session is still running, a letter that is not in the file yet gives no answer, as before, because Codex writes it down only at the end of a step. Agents learn a little more reliably whether their letters arrived.

A test with invented files shows it: without the change the conversation is not found, with it the server finds it.
