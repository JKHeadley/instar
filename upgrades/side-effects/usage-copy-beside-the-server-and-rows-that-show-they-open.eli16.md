# The hourly usage copy no longer stops the server, old requests stand apart in the daily summary, and a project row shows that it opens

**Change class:** correction — corrects: observed: on 26 December 2026 two of the six paired fixtures of the project replay had opposite results before and after midnight, with the same total; on 26 December 2026 the server stood still once an hour, for 4.5 and 4.0 seconds, while it copied its usage record on its main thread; on 26 December 2026 the daily summary for the owner listed requests rescued from old messages as not started, although nothing had been verified about them; on 26 December 2026, on release 1.3.2645, the list of projects on the Work page showed two cut-off lines of an internal report in its rows, and nothing showed that a row can be opened — surface: the test that compares two ways of noticing a quiet project and every request that arrives while the usage record is copied and the daily summary for the owner and the list of projects on the Work page

These four small changes share no file and are tested together.

A test compares two ways of noticing that a project has gone quiet. For two of its six situations it asked the real clock of the computer, so the answers were different at night. Now each situation carries its own time.

Once an hour your agent copies its usage record. While it did that, it answered nothing for a few seconds. A helper beside the server makes the copy now.

Your daily summary shows what is not done yet. Requests from old messages stood there as not started, although nobody had checked them. They now have a part of their own, and what is really open comes first.

A row in your list of projects showed half a report and no sign that it opens. Now a small arrow shows that it does, and the whole report stands inside.

To undo all four, revert the change.

## The paired project replay gives the same single results at any hour

Instar has a part that notices when a project has gone quiet and wakes it. An older script does something similar. A test compares the two on six small made-up situations and counts who decides better.

In two of these situations the made-up screen says "Next checkpoint at 11:59 pm". The older script takes such a sentence seriously: if the time is still ahead today, it lets the project wait. To know whether it is still ahead, it needs to know what time it is now.

The test did not say what time it was. The script therefore looked at the real clock of the computer. During the day 11:59 pm was still ahead. After midnight it was almost a whole day away, too far for the script, so it decided the opposite. The same happened on a computer in another time zone.

Nobody saw this in the total. In one of the two situations the new answer was wrong, in the other it happened to be right, so the number of mistakes was the same day and night.

Now every made-up screen has a time at which it was read: noon in California. The computer's own clock no longer matters. New cases set that clock just before midnight, just after it and at noon, in two time zones, and look at each of the six situations by name instead of counting.

What counts as right or wrong has not changed, and neither has the script or any part of the product.

To undo the change, revert it.

## The hourly copy of the usage record no longer stops the server

**1. Harm removed.** The server keeps a record of how many tokens each piece of work used. Once an hour it makes a small backup copy of it. While it did that, it could do nothing else: on a busy machine it stood still for more than four seconds. A message or a page that arrived in that time had to wait.

**2. Smallest change.** The copy is now made by a helper that runs beside the server, called a worker. The server only gives the order and goes on. The plan for this record had asked for exactly that; the program had not followed it.

**3. Left out.** The copy is still made every hour and holds the same things. Making it less often would be another decision.

## What already exists

The record, the hourly copy, the import of that copy when the record is lost, and a worker that already reads the transcripts for the same record.

## What is new

A second small worker that makes the copy. It opens the record for reading only, so it can never change it. It reads everything as of one moment, so the parts of the copy fit together although the server keeps writing.

## What could go wrong

The worker could fail, for example because the disk is full. Then the old copy stays where it is, and the server reports the failure as before. If the server is restarted in the middle of a copy, a half-written file is left; it is never used and is cleared away at the next copy. If a copy is very slow, the server does not start a second one beside it and reports the long wait.

## What needs a decision

Nothing.

## The daily summary lists older requests without a verified result in a part of their own

Every day the agent writes a page for its owner: this is what you asked for and what is not done yet.

Some time ago old messages were added to the record so that nothing would be forgotten. Their requests then appeared on the page as not started. But nobody had looked up what became of most of them. Some may have been finished long ago. The page said more than it knew, and the old requests stood in front of today's.

Now these requests have a part of their own. It says how many there are and that no verified result exists for them. It does not say that nobody did them.

If an old request has been checked, is being worked on, or comes up again in a new message, it stands with the others as before. Nothing is closed and nothing is deleted.

To undo the change, revert it.

## A project row on the Work page shows with an arrow that it opens

The Work page lists your projects. Each row can be opened to see more, but nothing on it said so. Instead, many rows showed the first two lines of a report that the system writes for itself, cut off in the middle of a sentence.

It was like a folder with half a letter glued to the front: too little to understand it, and no hint that the whole letter lies inside.

Now a closed row shows the name, how the project stands, and a line only if it needs something from you or has stopped. A small arrow at the right shows that the row opens. It turns when the row is open. The report stands inside, in full and once.

Nothing was taken away. The buttons, the links and the keyboard work as before. A row that you opened stays open when the page reads the projects again. The fault was seen on the installed page on 26 December 2026.

To undo the change, revert it.
