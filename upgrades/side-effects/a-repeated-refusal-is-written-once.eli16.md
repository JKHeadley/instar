# A repeated refusal is written to disk once

An agent can live on several machines. They share conversations, and from time to time each one checks whether the others agree on who holds what. If another machine answers but cannot prove who it is, the server notes a refusal. As long as that note stands, it holds back private content. That is a safety rule and it stays.

The note has to survive a power cut. So the server writes it, asks the disk to finish at once, checks the folders above it the same way, and reads the note back. All that takes a few hundredths of a second, and during that time the whole server waits.

Once would be fine. But the check runs again and again, and while the other machine keeps refusing, the server wrote the same note every time. Only the time in it was different.

It is like a guard who writes the same line into the book at every round: the door is still shut. And who each time waits until the ink is dry.

Now the server remembers which note it has written completely since its start. If the same refusal comes again, it looks whether the note is still there and valid. If so, it writes nothing. If the reason changes, if the note is gone, or if the server has just started, it writes as before.

What is held back while a machine refuses is exactly the same as before. To undo the change, revert it.
