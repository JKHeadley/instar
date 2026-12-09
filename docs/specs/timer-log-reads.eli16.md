# Timer paths stop reading the whole message log (plain-language overview)

The agent's server keeps one long file of every Telegram message: the owner's history, 36 MB on the busiest machine. Two background timers were reading that entire file over and over. One did it every 30 seconds, only to find out where the file lives. The other read it for each running session every half hour, only to find the last few messages. While the server reads, it can't answer anything else, and on a busy disk the reads added up to stalls.

Now the first timer just asks for the file's location, which takes no reading at all. The second reads from the end of the file backwards, a megabyte at a time, and stops as soon as it has what it needs. The answers are the same as before. The file itself is not touched.

**A second fix the same evening.** A snapshot of the stalled server showed one more whole-file read, this time inside a web request: searching messages by text, and counting how many messages there are. A text search now reads at most the newest 16 MB. When it stops there, the answer says plainly that older messages weren't searched, so nobody is told "nothing found" when the truth is "not in the recent part". The message count is now estimated from the newest megabyte and marked as an estimate.

## What you actually need to decide

Nothing. The Chief of Staff ordered this build on 8 December at 18:15.
