# Delivering a message to a session takes one question less

## What Changed

Before the server types a message from another session into a terminal, it asked the terminal program two things, one after the other: is the session alive, and which program runs there? Each question holds the server for a moment. When the answer to the second question names a running agent program, the first one is answered too. The server now asks for the program first and asks the other question only when the answer does not settle it.

## What to Tell Your User

When your sessions send each other many messages, the server spends less of its time on delivering them.

## Summary of New Capabilities

None. The same delivery costs less.

## Evidence

In the server's own list of blocking calls, the separate alive question of message delivery was among the five largest entries over one hour. The first new test is red without the change. Not yet observed on a running machine.
