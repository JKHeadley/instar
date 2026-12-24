# A page that does not stall, a selection that only selects, and current job lists

**Change class:** correction — corrects: observed: on 24 December 2026 the usage page held the server for 7.9 seconds in two hours, because it read all 239,000 kept samples to show the 1,567 of one hour; on the same day a comment opened by itself a third of a second after text of a document was selected inside the iPhone and the Mac app, so the text could not be copied; and one server had not been able to read the job lists of two other machines since 8 December — surface: the Resource Usage page, every document read inside the iPhone or Mac app, and the job coverage view an agent reads after a takeover

These three changes share no file and are tested together.

The page with processor and memory use shows one hour. To do so, the database read the notes of a whole week, because it chose the wrong one of its two sorted lists, and the server stood still meanwhile. Now it opens the list sorted by time and reads only the hour. The numbers are the same.

Inside our apps, selecting words in a document opened the comment editor at once, so nobody could copy text there. Now a Comment button appears beside the selected words, as in a browser, and the editor opens only when the button is tapped. The installed apps need no update.

Each computer of an agent keeps a copy of the job lists of the others, for the day it has to take over. For two of them the copy had not been renewed since 8 December, because each computer now has its own key and the read still showed the wrong one. Now the read is signed, like many others, and shows no key. It works between two computers once both have the update.

There is nothing to set.

## The usage page reads only its hour

An agent notes every few seconds how much processor and memory it and its sessions use. The notes of a week are kept: about 239,000 lines. A page shows the last hour, which is about 1,600 of them.

The database has two sorted lists of these notes, like two registers at the end of a book. One is sorted by time. The other is sorted by session, and within each session by time. The question was "for each session, the average of the last hour". The database saw the words "for each session" and took the second register. But then it has to go through the whole register, all 1,400 sessions of the week, most of them long finished, to find the few that ran in the last hour.

As long as everything lay in memory this took five thousandths of a second. When it had to come from the disk, it took up to 1.3 seconds, and during that time the server answered nobody.

Now a small sign in the question tells the database not to use the second register. It takes the one sorted by time, opens it at "one hour ago" and reads to the end. That takes a third of a thousandth of a second. The answer is the same; I compared both on the real data.

There is one case that gets slower: whoever asks for the whole week at once waits about half a second instead of a third. No page asks that. To undo this, revert it.

## Selecting in a document only selects

A document can be read in a browser or inside our apps for iPhone and Mac. The apps show the same web page in a window of their own.

In a browser, when you select some words, a small Comment button appears next to them. Tap it, and a box opens in which you write your comment. If you only wanted to copy the words, you ignore the button.

Inside the apps it was different. The app has its own comment editor. So the page did not show its button; it told the app "these words are selected", a third of a second after you had selected them. The app took this as "the reader wants to comment" and opened the editor at once. You could not copy anything, because the editor was always faster.

Now the page behaves the same everywhere. Selecting shows the Comment button and says nothing to the app. Only when you tap the button does the page tell the app which words are meant, and the app opens its editor.

The message to the app is exactly the same as before, only later. So the versions of the apps that people have already installed work with the new page, and nobody needs an update from the store. To undo the change, revert it.

## Job lists of other machines are read signed

An agent can live on several computers. One of them runs the scheduled jobs. If it fails, another takes over. For that moment each computer keeps a copy of the job list of every other one, so it can say: "these jobs ran there and are missing here".

To get the list, a computer has to show who it is. Until now it showed its own key, like a house key. For a while all computers happened to have the same key, so it worked. On 8 December the keys were changed, and since then each has its own, as intended. From then on two computers answered "wrong key" every quarter of an hour, more than 1,500 times. The copies were not renewed and grew 16 and 25 days old. The view compared with these old lists and reported 34 differences nobody could trust.

There is a better way, and many other reads use it already: the computer signs its request, as with a passport. No key is sent, and the other one knows its passport. This change adds the job list to those reads.

What can now be read is exactly what was made for this: names of jobs, their times, whether they are on, and their limits. Not what a job does. Nothing can be started, changed or approved this way.

A computer that has not been updated yet answers "I do not know this request". Then its last good list is kept, with the reason beside it, and it works after its update. To undo the change, revert it.
