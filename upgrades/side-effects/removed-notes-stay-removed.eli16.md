# Removed notes stay removed, and two more gaps are closed

**Change class:** correction — corrects: observed: an entry that the memory cleanup removed came back within a minute, taken from the transcript of the cleanup itself; a report (fb-1fe252a2-c) of 25 December 2026 of a file sent by iMessage that the agent could not read, and nothing said why; on 25 December 2026 the count of revivals of a conversation, meant for 24 hours, was found to be still reported afterwards — surface: the memory entries of the activity observer and the text the agent gets for a file sent by iMessage and the count of revivals of a stopped run

These three small changes share no file and are tested together.

Your agent regularly removes duplicate notes from its memory. Such a note could come back within a minute, because another part of the agent read the cleanup itself as something new. That no longer happens. The summary of each cleanup is still kept.

When you send your agent a file by iMessage, a readable copy of it is set up for the agent. If that did not work, the agent got the locked original without any hint. Now one sentence says so, and your agent can tell you at once that it may need access to the file.

When a run your agent works through by itself stops, a guard starts it again, but only a few times within 24 hours. The count of these starts was still used after the 24 hours were over, so a run could stay down longer than intended. It now ends on time.

To undo all three, revert the change.

## The memory cleanup no longer re-creates what it removes

Your agent keeps a box with notes about what it has learned. Sometimes the same note is in there twice. So a little job goes through the box from time to time and takes the double ones out.

While it does that it talks to itself: this note about asking first is double, I throw it away.

But there is a second helper. It listens to everything the agent says and writes down anything that sounds important. It heard the sentence, thought it was something new, and put a fresh note into the box. In one case that took less than a minute.

So the one tidied up and the other untidied again.

Now the listener knows: when the tidying job talks, it is only talking about old notes. It still writes down that tidying took place and what came of it, but it puts no new notes into the box. For everything else your agent does it listens as before.

To undo the change, revert it.

## An attachment that could not be copied says so

When you send your agent a file by iMessage, the file lies in a locked cupboard of your Mac. So that the agent can get at it, a helper puts a second door to the file into the room of the agent.

Most of the time that works. Sometimes the second door cannot be built. Then the helper simply handed over the address of the locked cupboard and said nothing.

The agent went there, rattled at the door and did not know why it would not open. You were waiting for an answer about your file.

Now there is a little note beside the address: the second door could not be built, the cupboard may need a key.

The address is still there, because some helpers do have a key. But whoever has none knows at once what is wrong and can tell you, instead of trying again and again.

To undo the change, revert it.

## The count of revivals ends after its 24 hours

Your agent can work for hours by itself. If its session stops in between, a guard starts it again. So that this does not go round in circles, the guard counts: after a few starts within 24 hours it stops trying.

Think of a parking ticket for one day. The machine that sells tickets knew that yesterday's ticket is over. The person who checks the cars only looked whether there was a ticket at all, not at its date. So an old ticket still counted.

Now both look at the date in the same way. After 24 hours the count is nought again and the guard may start the run once more. Within the 24 hours nothing changes, so a run that stops again and again is still left alone. We found this while looking into a run that had been still for almost three hours. We cannot show that it was the reason there.

To undo the change, revert it.
