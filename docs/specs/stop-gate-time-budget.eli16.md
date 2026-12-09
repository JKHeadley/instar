# The stop check gets enough time, and says when it gives up

When an agent session ends its turn, a quick check asks whether it stopped too early,
for example by quitting work it could still do. That check asks a language model and
waits for the answer.

The wait was 2 seconds, written as separate fixed numbers in several places. On a busy
machine the model often needs about 2 seconds, so almost every check ran out of time.
After three misses in a row the check pauses itself, then tries again every few minutes
to see whether things are better. But the retry had the same 2 seconds, so it also
failed, and the pause never lifted. On one machine this went on for six days, and nothing
recorded it, because a paused check wrote nothing to its log.

This change does three simple things. First, there is now one time setting, 8 seconds by
default and never more than 20, and every part of the check takes its wait from that one
number, so the parts can no longer disagree. Second, every time the check gives up and
lets the session stop anyway, it writes a short line saying why, and while it is paused it
writes at most one line every few minutes, so the log cannot flood. Third, if the pause
lasts more than an hour, one health notice says so.

What does not change: if the check cannot answer in time, the session still stops, just
as before. Nothing here can trap a session. The cost is that the end of a turn can wait up
to about 8 seconds instead of 2 when the model is slow.
