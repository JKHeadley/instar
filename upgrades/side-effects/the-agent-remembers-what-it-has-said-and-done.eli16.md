# The agent remembers what it has said and done

**Change class:** correction — corrects: observed: between 2026-12-17 and 2026-12-25 one agent recorded the same weekly quota warning up to 81 times in a day and a needless self-repair notice 53 times in seven days, and a report says that a finished activity note is thrown away — surface: the quota warning, the self-repair notice and the notes about earlier work

These three small changes share no file and are tested together.

An agent keeps small marks for itself: I have warned about this, this case is closed, this piece of work is written down. Three of these marks went wrong. A guess about the quota wiped out the mark that it had warned, so the same warning came again and again. A closed repair kept a leftover slip that raised an alarm at every start. And a note that was written at the second try was paid for and then thrown away.

Now only a real number can wipe out the warning mark, the leftover slip is removed once all is well, and a late note is filed like an early one.

## A quota warning comes once

An agent watches how much of its weekly allowance is used. When it passes a mark, it warns once. It remembers the last mark, so that it does not say the same thing twice. When the usage falls below the lowest mark, for example at the weekly reset, it forgets the mark and may warn again next time.

The agent asks the provider for the real number. Sometimes the provider does not answer. Then the agent guesses from its own records. That guess can be far too low, because it only sees a part of the work.

That was the trouble. The real number said 93 percent, and the agent warned. A minute later the provider did not answer, and the guess said something small. The agent thought a new week had begun and forgot that it had warned. Another minute later the real number said 93 percent again, and so it warned again. On one day this happened 19 times.

It is like a smoke alarm that resets itself whenever somebody walks past, and then finds the same smoke again.

Now a guess can neither warn nor make the agent forget. Only a real number can. The guess is still used where it helps, for example to let waiting work start again.

What gets a little later: if the provider does not answer at all for a long time, no warning comes from a guess. Such a warning could be wrong anyway.

To undo the change, revert it.

## A settled repair raises no alarm at every start

An agent can repair some of its own settings. It writes down each case: what was wrong, how often it tried, and whether it still waits for a restart. If a case takes too long, the agent gives up and tells the owner once. A case that was given up may never be called solved afterwards. That rule protects the owner from a repair that praises itself.

On 26 November one such repair worked. It asked for a restart, and the restart came after 25 minutes. Only ten were allowed, so the case was closed as given up, while the note "still waits for a restart" stayed on it.

Since then the settings have been fine. But at every start the agent found the note, saw that all was well, and tried to write "solved" on the case. The store refused, as it should. The agent took the refusal for a broken store and told the owner that something needs attention. That happened 53 times in one week.

It is like a parcel slip that stays on the door after the parcel was fetched. Every day somebody rings because of the slip.

Now the agent takes the slip off. The case stays closed as given up, the note about the restart goes, and nobody rings again.

What does not change: a repair that is really stuck still tells the owner once, and a restart that did not help stays open.

To undo the change, revert it.

## A note written at the second try is kept

While an agent works, the server writes short notes about what happened: which work was done, what was learned, which names came up. A small model writes these notes. Sometimes that fails, because the model is busy or answers too late. Then the text is put into a waiting tray for another try.

The second try had a mistake that nobody saw. It asked the model again, got a good note, took the text out of the tray, and never filed the note. The call was paid, the note was gone, and the tray looked tidy. So a piece of the agent's memory was missing, and nothing said so.

It is like a photo shop that develops your film on the second attempt, throws the prints away, and marks the order as done.

Now the tray keeps what is needed to file the note properly: which session, from when to when, and which conversation. The second try then goes exactly the same way as the first. If the server stops just after filing and before tidying the tray, the next look finds the note already there, tidies up, and pays nothing.

Old texts in the tray do not say from when to when they belong. The agent does not guess. It leaves them where they are and does not spend anything on them.

What does not change: how often it tries, how long it waits in between, and which model writes the notes.

To undo the change, revert it.
