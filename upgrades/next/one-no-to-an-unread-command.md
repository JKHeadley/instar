# A question about a command that could not be read gets one clear no

## What Changed

The hook for permission questions gives one valid answer. It says no to a shell command that Claude Code could not read safely in a session that skips prompts, and asks the session to say in plain words what it meant to do. It never says yes any more.

## What to Tell Your User

When Claude Code cannot read a command of your agent safely, the command is not run and the agent tells what it wanted to do. Before, the session stood still at that question for a while.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the code before this change, both new cases fail: the output of the hook holds two answers where one is allowed, and it says yes to every question. The first case already fails while the output is read, because two answers behind one another are not readable. The hook is written to a file and run as a program. With the one question it gives exactly one no, also when its input stays open and only its own time limit ends the wait. With an ordinary question, another tool, rules to choose from, a missing field, another event and input that cannot be read it writes nothing. Tried in running sessions with Claude Code 2.1.358: with the old hook the question stood open for two minutes. With the new answer it was closed at once, the command did not run, and the session described its intention, went on and did not try again.
