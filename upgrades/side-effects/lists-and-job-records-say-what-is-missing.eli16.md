# Cut lists say so, cut-off job runs are closed, sources come from imported history too

**Change class:** correction — corrects: observed: a cut list of requests did not say that entries were missing, the record of a job run that a restart had cut off stayed pending, and a search for a source missed imported history — surface: the list of what a person has asked for, the run record of a scheduled job and the search for a source

These four small changes share no file and are tested together.

The agent keeps a list of what its person has asked for and gives it in portions. A portion did not say that more follows. Now it says how many entries are missing and how to get them, so nobody counts too few.

The agent notes for each scheduled piece of work when it began and how it ended. If a restart ended the work, the note stayed open for good. Now the server looks once after each start and writes down that a restart cut it off.

A test for clearing away old folders used a folder name that another program also used. The test failed although nothing was wrong. Now its names belong to it alone.

Somebody asks where a sentence comes from. The search now also looks into chats that were imported, and it suggests up to three messages. An imported message shows who sent it according to the import; that is a hint and not a proof.

To undo all four, revert the change.

## A cut list of requests says how many are missing

Echo keeps a list of what its person has asked for. Other parts of Echo read this list to count what is open and what is done.

The list is given in portions, so that one answer does not get too long. The answer did name the total. But it did not say that some entries were missing, and there was no way to ask for the next portion. A program that did not compare the two numbers simply counted too few.

Now a cut answer says how many entries follow, and it carries the exact question that gives the next portion. A program can go on asking until nothing follows. If the list changes in between, an entry can come twice, so a careful program keeps each entry once and compares its own number with the total.

Nothing changes in what is stored or in who may read it. If the whole list fits, the answer looks as it did before.

To undo the change, revert it.

## A job run that a restart cut off is closed

Echo does some work on a schedule. For each piece of work it writes down when the run began and how it ended. Some of these runs are done by a session, a program that reads and thinks for a few minutes.

When the server restarts, it ends such a session, and the job runs again at its next time. But the note about the interrupted run was never finished. It said "pending" for ever, because only the server's memory knew which session belonged to which run, and a restart empties that memory.

Now the server looks once after each start. If a run is still open and its session is gone, the note is closed as failed, with the reason that a restart cut it off. This is a note only. It raises no alarm, sends no email and does not count against the job.

If a session is still at work after the restart, its run stays open. When the session ends, the server finds the run in its written history and notes the real result.

To undo the change, revert it.

## Test only: the live removal test has folder names of its own

The agent has a small program that removes work folders nobody needs any more. It is careful: before it removes a folder it looks at all programs running on the machine. If one of them mentions a folder of that name, the folder stays.

One test checks this program with a real throwaway folder that is locked, and expects it to stay because of the lock. The test called that folder simply `locked`. Another program running at the same moment also named a folder called `locked`, in a quite different place. So the folder stayed, but for the other reason: somebody seems to be using it. The test expected the lock as the reason and was red, although nothing was wrong.

That happened on 28 December 2026 beside a change that has nothing to do with it, and a whole test run was lost.

Now the test gives its folders names nobody else has. It also starts such a foreign program itself, so that the old mistake would show every time and not only by chance. The program that removes folders does not change, and nobody who uses the agent notices anything.

## A search for a source also looks into imported history

# Finding the original message

When you look for the source of a statement, the search can now suggest messages from imported history. It shows up to three suggestions. If the search finds nothing, the statement may still have been made. An imported message identifies the sender as recorded in the import. It cannot confirm who wrote the message.

Suppose you are looking for the original request to move a garden bed. A reply written afterward may repeat the exact words. If you know when the statement you are checking was made, supply that time as the optional `before` value. The search keeps messages at or before that instant and measures age from then. Use a UTC timestamp ending in Z. The search rejects invalid or repeated values. Without a cutoff it uses the current time.

The search sends the cutoff to each machine. This machine checks the replies again. An older machine may supply just the day. In that case a message counts only if the entire day fits. That can leave out earlier messages from the same day until the other machine updates.

The search considers matching messages before it narrows the list to forty candidates. It can use one subscription model call for alternate wording and one for ranking. An explicit search can therefore use two calls from the daily allowance for write checks, up from one. If a call is unavailable, the answer explains which step used the original words or the local ranking. It also says when the search used a particular day or widened the date range.

The same access checks apply. An imported suggestion requires a mapped sender and a qualifying imported record. An imported source mark remains unconfirmed. It cannot prove authorship, authorize an action or trigger repeated attempts to verify the same import. Other unresolved findings keep their own retry rules.

To undo the change, revert it.
