# A message delivery no longer counts the lines of the screen

## What Changed

Before it typed a message into a session, the server read the session's screen and counted the lines. With more than 10,000 lines it wanted to send only a pointer to the message. But it read only the visible part of the screen, which has a few dozen lines, so that never happened. The read started a program and held up the server at every attempt. The read, the limit and the branch behind it are removed.

## What to Tell Your User

Messages between my sessions arrive as before, and I am held up a little less while they are delivered.

## Summary of New Capabilities

None. A step without effect is gone.

## Evidence

On 24 December 2026 the delivery steps of one machine started tmux 339 times in five minutes, 2.2 seconds in which the server did nothing else. One of the starts of every attempt was this read. Tried on tmux 3.8: a session with 5,000 printed lines answered with 24.
