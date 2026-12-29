# A stop also ends the commands the session had started

## What Changed

After a stop the commands of that session end too. The answer comes when that is known, and it names what the server has seen go on.

## What to Tell Your User

When you tell your agent to stop, the commands it had started now stop as well. Before, some of them could run on while you read that the session was terminated. If your agent sees that something goes on, the answer names the program. One started detached in the last half minute can be missed.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One look at the list of programs before the session is ended (92 to 329 milliseconds in trials, 1.5 seconds at most for each of its two reads), and one every 200 milliseconds afterwards, for about four seconds at most. Without a stop nothing is read. 27 cases fail without the change. Real programs started by the test show that a command in a process group of its own ends after a stop, and lives on when a session ends for another reason. Over an invented list of programs: a stubborn command gets the hard signal, a number that belongs to another program by now gets none, and neither do the terminal, tmux, the server or another session. A program that cut itself loose is named and goes on. When the list cannot be read, nothing is signalled and the answer says that it could not be checked.
