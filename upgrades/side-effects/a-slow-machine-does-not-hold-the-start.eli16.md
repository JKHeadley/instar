# A slow machine no longer holds the start of the server

If your agent runs on several computers, they keep each other up to date. When one of them starts, it asks the others: are you there, and what did I miss?

Until now the start stood still until the slowest one was done. One slow computer could cost almost a minute, and your messages waited all that time. On 25 December 2026 this was 51 of 102 seconds.

Now the start waits three seconds at most. That is enough for a computer that answers normally. A slow one goes on answering in the background, and what it says counts as soon as it is there.

Nothing is skipped. The same question is asked again every 30 seconds, as before. If something goes wrong after the three seconds, it is written down as before.

What if a conversation moved to another computer while this one was off? Then the computer that has the lead decides who answers, as before. A message for a computer that has not answered yet waits in line.

To undo the change, revert it.
