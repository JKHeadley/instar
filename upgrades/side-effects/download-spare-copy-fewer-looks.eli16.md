# A hanging download starts again, a half-finished copy is removed, and two regular looks cost the server less

**Change class:** correction — corrects: observed: two unit jobs on main were cut off after a download hung for half an hour; on 26 December 2026 two passes that ran out of time each left a half-finished copy that no later pass removed, because its entry in the record had been cleared although the folder was still there; on 26 December 2026 the record of standstills showed the reading of single messages with about 2.5 percent of the server’s standstill over 2.75 hours, and the retry pass repeats such a read every 15 seconds without a new answer; on 26 December 2026 the record of standstills showed the usage scan preparing and asking one small question per transcript file on the main thread, in every round — surface: .github/workflows/ci.yml and the clean-up after a copy pass that stopped, and the order in which such a folder is removed and the read check of the retry pass and the one statement of the comparison step in the usage scan

These four small changes share no file and are tested together.

After a change has landed, GitHub also runs our tests. Each job first downloads the whole project. Twice on 26 December that download hung for about half an hour, and the job was cut off in the middle of its tests. Now a download that is too slow for a whole minute is ended and starts again by itself.

I keep a spare copy of the version I am running. If making it is cut short, a half-finished folder is left. Until now I crossed it off my list although it was still there, and so it stayed for good. Now it stays on the list until it is really gone, and the next try removes it.

After a message between two of my sessions is delivered, my server looks whether the other side has read it. Sometimes it cannot tell. Until now it then looked again every 15 seconds, for as long as the message lived. Now it waits a minute between two such looks and has more time for other work.

My server regularly looks which session files have new lines, to keep the usage numbers right. For each file it wrote the same database question anew before asking it. With very many files that took more time than the asking. Now it writes the question once and uses it for the whole list.

To undo all four, revert the change.

## A download that hangs no longer uses up the whole test job

Besides our own machines, GitHub also runs our tests after a change has landed. Each of these jobs first downloads the project with its whole history. Normally that takes 46 seconds.

On 26 December it went wrong twice. In one job the download took 27.5 minutes, in another 30.9 minutes. All the other jobs of the same runs needed about a minute. Each job may run for 60 minutes. After half an hour of waiting there was not enough time left, and both were cut off in the middle of their tests.

Such a job is shown as broken although nothing in our program is wrong. Somebody then has to look for a fault that does not exist.

Git has a setting for this. If less than 1 MB a second arrives for a whole minute, git gives up. The download step then starts again by itself, up to three times. Now three of the four kinds of job that download the whole history use that setting. The fourth has a guard that allows no change to its download step. It is a short job, and it has not hung, so we left it alone.

We tried it with a small server of our own. Git ended a download that stood still, and also one that was much too slow.

What we do not know: why the two downloads hung. The logs show nothing for that time.

If all three tries are too slow, the job still fails, but after a few minutes and not after an hour.

Nothing changes in the agent itself.

## A half-finished copy is removed by the next pass

Imagine you copy a thick book by hand, as a spare. You have ten minutes. When the bell rings, you must stop.

A half-copied book is of no use, so you want to throw it away. But the bell has rung, and after the bell you may not do anything any more, not even throw something away.

So far, something silly happened then: you crossed the book off your list, "done with it", although it still lay on the table. The next day you saw a half-copied book there. It was not on your list, so you thought: that belongs to somebody else, I must not touch it. And it stayed, for good. The next half book came on top of it.

Now you leave it on your list until it is really in the bin. The next day you look at the list first: ah, that one is mine. You throw it away and start again.

And you tear off the page with your name last. If you are interrupted while throwing it away, you still know the next day that it was yours.

To undo the change, revert it.

## An unproven message is asked about once a minute, not every 15 seconds

Imagine a post office that wants to know whether a letter was read.

The clerk goes to the house and looks through the window. Is the letter open on the table? Sometimes yes. Sometimes it clearly still lies in the box, and the clerk rings the bell once more.

But at some houses the curtain is drawn. The clerk cannot tell. So far they walked back, turned round and went to the same house again, four times a minute, for hours. The curtain stayed drawn each time.

With one letter nobody notices. With hundreds of letters the clerk is always on the road, and the people at the counter wait.

Now the clerk waits one minute before going back to a house with a drawn curtain. Houses with an open window are visited as often as before. A letter whose time is over is still taken back on time. If the owner calls and says "I have read it", that counts at once.

The only price: if the curtain opens right after a visit, the clerk sees it up to 45 seconds later.

To undo the change, revert it.

## The usage scan prepares its question once

Imagine a librarian who checks every evening which books have new pages.

For each book the librarian looks into a card box: how many pages did this book have yesterday? That is one quick look.

But the librarian did something odd. Before every single look, they wrote the same question on a new piece of paper: "How many pages did this book have yesterday?" Then they asked it once and threw the paper away. For the next book they wrote it again.

Writing takes longer than looking. With very many books, most of the evening goes into writing the same sentence.

Now the librarian writes the question once and keeps the paper in hand for all the books of a shelf. Every book is still looked up, one by one, so a book with new pages is found just as before.

Nothing else changes. The same books are found, in the same order. The librarian is only free again sooner, and visitors at the desk wait less.

To undo the change, revert it.
