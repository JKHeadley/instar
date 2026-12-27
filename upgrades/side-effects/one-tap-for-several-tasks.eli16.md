# One tap approves the tasks a message names, and two unused pieces go

**Change class:** capability — ladder: not applicable: one button runs the ordinary approval of each named card, with the proof and the limits each one has today, and a revert takes it away

These three small changes share no file and are tested together.

When your agent asks for several everyday tasks in one Telegram message, you can approve them with one tap. The list above the button names every task the tap covers. If one of them has changed since, nothing is approved and you are told. Spending, passwords, access, trust and pairing always get their own approval.

Your agent also has a file for its own research notes. The description promised a ready-made guide in it, but the file always started empty. Now the description says so; notes that are there stay.

And the code that keeps the list of agents on your computer loses a second way of writing it that nothing used.

To undo all three, revert the change.

## One tap approves the everyday tasks a message names

Your agent keeps its tasks on cards. Everyday work waits for your yes. When a piece of work had three steps, the agent asked for them in one Telegram message, and you still had to open and approve three cards.

Now the server writes a short list under such a message: "Do you approve these 3 tasks? Your tap covers only them:", then the three titles. One button approves these three and nothing else.

Before anything is approved, the server looks at the cards again. If one of them was changed, renamed, moved to another project or already decided, nothing is approved and the answer says so. Every task still gets its own ordinary approval on the board.

Spending, passwords, access, trust, pairing and work that leaves the team are never part of it. If such a task is linked in the same message, the list says "Not included" and names it.

If saving stops halfway, the answer says which tasks are approved.

To undo the change, revert it.

## The research notes are described as what they are

Every agent has a table that says: when you do this kind of work, read that file first. For research it pointed to a file of notes and promised a ranking of trustworthy sources in it.

That ranking was not in the file. The text existed in the program, but in none of the 23 versions that can still be read did the program write it anywhere. A new agent got a file with one empty placeholder line, and an agent that followed the table found nothing there.

The guide was announced in an earlier version, so this is worth saying plainly: as far as the versions can still be read, it never arrived. Nobody loses a text they had.

The unused text is gone from the program. The table now says what the file really is: a place for your own research notes, which starts empty, with the advice to check the state files before a broad search. That one line changes for every agent.

Notes that an agent has already written into the file stay exactly as they are.

To undo the change, revert it.

## One way to write the list of agents

A computer can run several agents. They share one small list of who is there and on which port each one listens. Because several programs may write it at the same time, each takes a lock first.

The code held two versions of this step. One is used everywhere. The other was written for a different style of program and was never called by anything. It waited in another way and for another length of time.

Unused code does no harm while it sleeps. But it misleads: somebody who repairs the lock has to find out which of the two counts, and somebody who adds a new writer could pick the wrong one. Then two rules would really guard the same list.

The unused version is gone. The one in use has not been touched: same waiting time, same message when the list is locked by another program, same clearing of an old lock.

To undo the change, revert it.
