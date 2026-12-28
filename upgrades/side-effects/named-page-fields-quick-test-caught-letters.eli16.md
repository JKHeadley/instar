# Page answers name their fields, a test stops waiting, and letters caught by a restart go out

**Change class:** correction — corrects: observed: a change to the page record could change the answer that an application receives, and on 27 December 2026 a letter between sessions that a restart had caught waited until every stored letter had been read once — surface: the answers about pages, and the handing over of letters after a start of the server

These three small changes share no file and are tested together.

An application that lists or changes your pages gets an answer from your agent. That answer now names its fields, so it stays the same when the agent starts to keep more about a page for itself. You do not need to do anything.

One of our own tests sat still for 35 seconds in every full run only to see that a clock works. Now it checks the length of the pauses and goes on. Nobody who uses Instar will notice it.

When the server of your agent restarts, its sessions sometimes have letters to each other on the way. Until now the server first read everything that was ever sent. Now it looks into its short list and hands them over at once.

To undo all three, revert the change.

## The answers about pages name their fields

An application that lists your pages asks the agent for information about each page. An application that publishes a page or changes its contents also gets an answer. In each case, the application needs to know which fields it can expect.

The agent keeps a record so that it can work with the page again. That record can grow as the agent learns to do more with pages. The answers of the publishing routes now name their fields. A new field stays inside until it is named. This lets the record and the answer change separately.

For example, imagine the agent starts keeping a reference for a future editing feature. Adding that reference to the record alone leaves the answer unchanged. An application that lists your pages continues to see the fields named for that list.

You can keep using the same pages. You do not need to publish them again or change any settings. The agent still uses its record the next time you edit a page.

To undo the change, revert it.

## A test of the invitation button no longer waits 35 seconds

When our agent puts a button under an invitation and the button cannot be sent, it tries again after five seconds, and once more after thirty. If that fails too, it tells the session that posted the invitation. That is good, and it stays exactly as it is.

There is a test that plays this through on a real server. The test did it the honest but slow way: it sat there and waited, five seconds and then thirty more. We run all our tests for every group of changes, dozens of times a day. So each time a computer sat still for 35 seconds, only to see that a clock works.

Now the test writes down how long the program WANTS to wait, checks that it is exactly five seconds and then exactly thirty, and lets the time pass at once. Everything else is the same: three tries, the same button each time, one line to the right session at the end.

Is that as strict as before? A little stricter. Before, a pause of twenty seconds instead of thirty would have gone unnoticed. We tried two kinds of damage on purpose: one pause taken out, and one pause with another length. Both turn the test red.

Nobody who uses Instar will notice anything.

## Letters a restart caught go out at once

Think of a post office that had to close in the middle of the day. When it opens again, some letters lie half sorted between thousands that were delivered long ago. Until now the clerk took every letter of the last months into the hand, looked at the stamp and put it back, and only at the end carried the few open ones out. People who had written a minute before the closing waited, although their letters lay on top.

But the office has always kept a book, with one line for each letter that came in: the day, the name, how urgent. The clerk now opens the book first. Lines that are too old to matter are passed over. For the rest the clerk takes the letters out, sees which ones never left, and sends them, the oldest first.

After that the clerk still walks along all the shelves, without hurry, in case the book has a gap. If the book is lost or torn, the day goes as it always went.

Nothing is thrown away, and no letter is sent twice. The people who write only notice that an answer comes at once.

To undo the change, revert it.
