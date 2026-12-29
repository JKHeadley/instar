# A command that is only hard to read is judged by the guard, not refused unread

## What Changed

In a session that may work without prompts, a shell command that Claude Code cannot read safely is now judged by the guard against destructive commands. If the guard passes it, it runs.

## What to Tell Your User

If you allow your agent to work without asking, it no longer stops at a harmless command only because of the way it is written. The guard against destructive commands still looks at every command.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at on 1 January 2027, reading only and entered as an owed look with its day: how many of these questions were answered yes and how many no, by reason, and what the commands behind each no were meant to do. The guard's own refusals are counted beside them. The hook is written to disk as an agent gets it and run as a program, with a stand-in for the guard and invented commands. When the guard passes the command, there is one yes, also when the input never ends. When the guard refuses, asks for a check first, says anything else, breaks off, does not take the whole command, or is missing, and when there is no command, there is one no. The guard gets exactly the text that was judged, also when a character arrives in two pieces. Other questions, among them the same command in a session that asks, get no answer at all. The record holds the choices, the answer and a fixed reason, and never the command or the words of the guard. Without the change three cases fail: the yes does not come, not for the character in two pieces either, and the reasons are not told apart.
