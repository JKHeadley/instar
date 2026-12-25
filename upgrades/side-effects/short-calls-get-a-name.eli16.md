# The record names who makes the short calls, and six unused modules go

**Change class:** correction — corrects: observed: in six five-minute windows on 24 December, 28 of 70 seconds of standstill had no named caller in logs/sync-calls.jsonl — surface: the five-minute line in logs/sync-calls.jsonl names twenty callers and, in shortTop, who makes the short calls

These two small changes share no file and are tested together.

A server does one thing at a time. While it reads a file, everyone else waits. One such read takes less than a thousandth of a second, so nobody notices it. But if the program reads files a hundred thousand times in five minutes, those tiny waits add up to seconds. The server keeps a record of what held it up. For the long waits it wrote down who caused them, for the tiny ones only how many there were. Writing down every name would slow the server as well. So it now does what a poll does before an election: it asks about one in two hundred and works out the rest. That is an estimate, and it is called one.

The second change only takes something away. In April two helpers were written and never connected: a guard for sessions that a message from another agent starts, and a cleaner for leftover work copies. Other parts of the program do this work today. The six old files were still read, compiled and tested every time, so they are removed, together with the tests that belonged only to them.

## The record of standstills names who makes the short calls

A server does one thing at a time. While it reads a file, everyone else waits. One such read takes less than a thousandth of a second, so nobody notices it. But if the program reads files 100,000 times in five minutes, those tiny waits add up to seconds.

The server keeps a record of what held it up. For the long waits it writes down who caused them. For the tiny ones it only counted: "100,000 file reads". That tells us that something is wrong, but not where.

Why not write down the name every time? Finding out the name takes a little time as well, and 100,000 times a little is a lot. The record should not slow down the server it is meant to help.

So it does what a poll does before an election: it asks only a few and works out the rest. About every 200th short call says its name and counts for 200. The step is random. Otherwise a loop that always does the same 200 things would show the same one every time, and the others would never appear.

The result is an estimate, and it is called that. For the question "who should we look at first?" it is good enough.

## Six modules that nothing ever called are removed

In April two helpers were written for this program and never connected.

The first was a guard for the moment when a message of another agent starts a session here. It was to make sure that one message starts one session, that the session really came up, and that no reply is reported which no session wrote. The program took another way: the part that hands out such messages starts one session per conversation at a time, remembers which messages it has already taken in, and picks up messages whose session ended.

The second was a cleaner for leftover work copies of the program's own source. Another cleaner does that today for the copies agents make.

How can one be sure that nothing needs the old parts? Their names were searched everywhere: in the program, in the scripts and in the documents. Only their own tests use them, and the program compiles without them. The two owners of these areas were asked and agreed.

Unused code is not harmless. Everybody who reads this part of the program has to find out again that it does nothing. It is compiled and tested in every full run, and a later change can be steered by it in the wrong direction.

Nothing you can see changes. If one of the parts is ever needed again, it can be taken back from the history with one command.
