# Late answers in plain words, a named standstill and notes that go on

**Change class:** correction — corrects: observed: on 16 and 26 December 2026 a reply that another computer could not deliver made an entry in the words of the machinery, and one for a waiting reply is made in the first second; and on 28 and 29 December 2026 the server stood still for 0.2 to 3.3 seconds right after a message of its owner, and its log named no cause; and in December 2026 the notes of recent work were no longer written while one Claude account was nearly full, although these notes ran on another engine, and agents were handed old notes after their conversation was shortened — surface: the entries of the attention list about replies that another computer should send, and the log line about a standstill and the list of the last fifty on the health page, and the recovery text an agent gets after its conversation was shortened

These three small changes are tested together.

When a reply had to wait for another computer, you got an entry at once that nobody could use. Now it comes only after half an hour, in plain words, and not at all once a newer answer has arrived.

When the server stood still because of many short calls, its log could not say which ones. Now the line also names up to three sums: the kind of call, who asked for it, how often and how long.

Your agent writes short notes about its current work, so that it finds its way back after a long conversation is shortened. These notes no longer stop when a Claude account is nearly full, as long as another engine writes them. Work that does run on Claude still pauses.

To undo all three, revert the change.

## A reply that waits for another computer is told in plain words

The agent can run on several computers, and one of them does the sending. A reply written on another computer is handed over. If the sending computer cannot be reached, the reply waits and is tried again.

Until now the person got an entry the very second a reply began to wait: "Reply to topic 42 is held", with words from inside the machinery. If it was never delivered, a second entry followed. It came even if the waiting was over a moment later, or a newer answer had long arrived.

Now nothing is shown for the first half hour. After that the entry says "An answer in “Roadmap” is late. It hasn't arrived yet." If it never arrives, it says that the answer was lost, and whether the session that wrote it knows. When nobody can tell whether it arrived, it says that too.

If a newer answer of ours has arrived in the same conversation, there is no entry at all.

The session that wrote the reply still learns of every step at once, because it is the one that can send it again. How replies are handed over and how long they are tried has not changed.

## The line about a standstill names many short calls

The server of an agent does one thing at a time. When a step takes long, everything else waits: a page does not load and a message does not move on. If that lasts a second or more, the server writes a line into its log and says what the longest step was.

That works when one long step is to blame. It does not work when many short ones are. Right after a message of its owner the server stood still for up to three seconds, and the line named nothing: every single call was shorter than a quarter of a second, and nothing added them up.

The server has timed each of these calls for some days, but it only wrote their sums every five minutes. From such a sum nobody can tell which calls lay inside the standstill.

Now the line also names up to three sums from exactly that stretch of time: which kind of call, who asked for it, how often and how long altogether. It holds names of functions, counts and times. It never holds a file name, an argument or a text.

This repairs no standstill by itself. It says where to look, so that the repair can follow.

## A full Claude account no longer stops work on other engines

Imagine a workshop with two power meters, one for the saws and one for the lamps. When the meter of the saws gets close to its limit, somebody switches off the lamps as well. That saves nothing for the saws, and now everybody works in the dark.

Our server did the same. It watches how much of a Claude account is used up. When it is nearly full, the server pauses small jobs in the background. One of these jobs writes a short note about what each agent is doing right now. When a long conversation is shortened, the agent reads that note to find its way back.

But the note is not written by Claude at all on such a machine. Another engine writes it, with its own meter. Pausing it saved nothing. The notes just got old.

Now the server first asks: which engine does this job run on? If it is not the one that is nearly full, the job goes on. If nobody can say which engine it is, the job is paused as before, to be on the safe side.

To undo the change, revert it.
