# Three small repairs that save time

**Change class:** correction — corrects: observed: in December 2026 the server stood still 45 times in four hours in its health check and 1,093 times in five days while it saved unchanged promises, and the session watchdog ended 20 `cut` or `tee` commands of running pipelines — surface: the health check, the minute check of promises and the watchdog's existing pipeline protection

These three repairs belong to different parts of the program and share no file. They are tested together, because one long test can serve all three.

## The health check reads one day, not the whole history

**What this is about.** The server is asked again and again whether it is well. One part of its answer is how often its AI helpers failed in the last 24 hours. It counts that anew every 15 seconds.

**What went wrong.** The rows are kept in a database. Think of a diary with a million lines, sorted by date and also by name. The question was about yesterday, but the database used the list sorted by name and went through every line ever written. While it counts, the server can do nothing else. On 23 December it stood still 45 times in four hours for more than a second, mostly in this check.

**What is new.** One character in the question tells the database not to use the list sorted by name. It then uses the list sorted by date and reads only yesterday's lines.

**What stays the same.** The answer, how often it is counted, and everything that is saved.

**What it does not do.** Other causes of a server that stands still remain. That the long cases came from this count is a conclusion: their rhythm fits it, but nobody timed the count inside such a moment.

**What there is to decide.** Nothing. Undoing the change brings back the old behaviour; nothing is saved.

## The watchdog leaves the end of a running pipeline alone

Agents often run commands that take several minutes. A small guard, the session watchdog, looks after them. If a command runs for more than three minutes and seems stuck, the guard ends it, so the agent does not wait forever.

Many commands are chains. A long-running program does the work and hands its text to a small helper, which shortens it or writes it to a file. The helper does nothing until text arrives. To the guard it looks stuck, although it is only waiting. If the guard ends the helper, the text of the real work is lost, and the agent has to start again.

The guard already knew this and had a list of such helpers, for example `tail` and `sort`. Two common ones were missing: `cut` and `tee`. In one week the guard ended them 20 times. They are now on the list. The guard waits at least ten minutes for a helper on the list, and leaves it alone as long as another program of the same chain is running.

The second correction is about commands that have already finished but are still shown in the system's list for a while. They are marked "defunct". Nothing can end them, because they are over. The guard tried anyway, more and more strongly, and at the last step asked to end the agent's whole session. Another guard refused each time. These entries are now passed over, and a command that really is stuck behind them is still found.

## A repeat check does not rewrite the promises file

**What this is about.** An agent keeps a list of what it has promised. Some promises can be checked by the program itself, for example "this setting stays on". The server checks those once a minute.

**What went wrong.** After every check the server saved the whole list, only to note "checked again, same result". On the Studio the list holds 6,300 promises and 9.6 megabytes. While it is being written, the server can do nothing else. From 18 to 23 December such saves stopped the server 2,229 times for more than 0.2 seconds, 1,285 seconds in all. About half of that, 661 seconds, came from the kind of save this check uses. In two checks that were watched, 14 promises were rewritten each time, and in all 14 only the note about the check was new.

**What already exists.** In June an earlier repair made one save out of many per check. That one save stayed, even when there was nothing new to save.

**What is new.** If a check gives the same result as before, the note stays in memory. It goes to disk with the next real change, such as a new promise. If the result changes, it is saved at once, as before.

**A second needless save.** Some promises are blocked for a while. When a block has ended, the server records how long it took and notes "recorded, done". The step that saves the promise took this history from the old version, so the note was lost at once. Five minutes later the server tried again, for ever. On the Studio nine promises were affected, so the whole list was written nine times in each round, with nothing new in it. Now the note is kept, and after one more round it is quiet.

**What can be lost.** If the server crashes, the last few "checked again" notes. Never a promise, and never whether it is kept or broken. Nothing that sends reminders or calls a promise late reads these notes.

**What stays the same.** How the file is written does not change: a second file is written first and then swapped in. So there is no new way to end up with half a file.

**What there is to decide.** Nothing. The change can be undone without touching any stored promise.
