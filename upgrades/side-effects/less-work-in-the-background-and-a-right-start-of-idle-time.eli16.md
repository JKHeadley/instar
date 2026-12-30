# Key store is asked less, right idle clock, a login change no longer doubles a record

**Change class:** correction — corrects: observed: on 2026-12-29 the key program of the Mac was started again and again by a server at rest; on 2026-12-29 a trial with invented programs showed that a helper seen busy or unknown at one look was picked as idle long enough at the next one; when a conversation went on under another login, its whole record and all its attachments were written to the disk a second time — surface: a computer that runs an agent does less work in the background and a helper program is not ended right after it was in use and the disk of the computer the agent runs on

These three small changes share no file and are tested together.

Your agent keeps its secrets in an encrypted file, and the Mac keeps the key. For every look at its settings the agent started a helper that asked the Mac for the key and was then ended. Now the helper stays for half a minute and answers the next looks too. If a file changes, it ends at once and the new content counts.

An agent can end a large helper program that nobody has used for a while. If the helper was busy at one look and idle at the next, the whole time between was counted as idle. Now the clock starts only at the first look that finds it idle, and a busy look takes the clock away.

If your agent uses more than one login, a conversation can go on under another one. Its whole record was then written to the disk of a Mac a second time. Now the Mac keeps one copy for both places, and only what is added afterwards takes new space. Both records stay complete and independent of each other.

To undo all three, revert the change.

## The settings reader keeps its thread between reads and asks the key store of the Mac far less often

Your agent keeps its secrets, for example the token of its chat bot, in an encrypted file. The key to that file is kept by the Mac itself, in its key store. To read a secret, the agent asks the Mac for the key by starting a small program.

The agent reads its settings again every few seconds, so that a change is noticed quickly. Each time it started a helper thread, and that helper asked the Mac for the key. Then the helper was ended. There is a rule that a key is remembered for a minute, so that the Mac is not asked all the time. But only the helper remembers it, and the helper was gone after each read. So the rule never helped, and the small program was started several times a second, all day long.

Nothing was broken by that. But every start costs work, writes to the disk and wakes other parts of the system, on every computer with an agent.

Now the helper stays for half a minute and answers the next reads as well. After that it is replaced by a new one, which asks the Mac again.

The settings themselves are still read afresh every time. If one of the files changes, the helper is ended at once and the next read uses the new content and the new key. The same happens when a read takes too long or fails.

One thing is noticed a little later: if somebody locks the key store of the Mac or removes the key there, and no file changes, the agent sees it after less than a minute instead of within seconds.

There is nothing to set, and nothing changes on the screen.

## A helper program counts as idle only from the moment it was first seen idle

An agent sometimes starts large helper programs, for example one that works with a browser. They need much memory. There is a feature, switched off unless somebody turns it on, that ends such a helper when nobody has used it for a while, for example half an hour.

To know that, the server looks at each helper from time to time. It wrote down two things: how long the helper had been idle, and when it was last looked at.

There was a mistake in the sum. Suppose a helper was busy at one look. At the next look, half an hour later, it was idle. Then the server counted the whole half hour as idle, although it knew only that the helper is idle now. It could have been in use until a minute ago. So the helper could be picked for ending at the first look that found it idle.

Now the server writes down only one thing: since when it has seen the helper idle. The first look that finds it idle starts the clock. If it is busy, or if the server cannot tell, the clock is taken away. Only when the helper has been seen idle for the full time may it be ended.

A helper that is idle all the time is picked at the same moment as before. A helper that was in use stays a little longer. None is ended earlier than before.

The feature is not switched on by this, no setting changes, and the helpers that must always stay are still left alone. Nothing changes on the screen.

## A conversation that changes its login no longer takes its space twice

Ben has a very thick diary. Today he moves from the red room to the blue room, and the diary has to be there as well.

Until now a robot sat down and wrote the whole diary out again, page by page. After ten moves there were ten thick diaries, and the shelf was full. Nobody could put anything on it any more.

Now the robot does it differently. In the blue room it puts up a sign: "The pages are the same as in the red room." Ben can read everything. When he writes a new page in the blue room, only this one page is new. The diary in the red room stays as it was.

Ben also has a box of little pictures. For them the robot does not walk once for every picture. It takes the whole box at once. If a picture already hangs in the blue room, it stays there and is not covered.

And if a sign falls down on the way? Then the robot simply writes the page out again, as before. No page is ever missing.

To undo the change, revert it.
