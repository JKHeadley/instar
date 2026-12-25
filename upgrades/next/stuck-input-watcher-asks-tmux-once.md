# The watcher for stuck input asks tmux once per session

## What Changed

Every ten seconds the watcher for stuck input asked tmux whether each Claude session exists, and then read its screen. Both start a program and hold up the server. A screen that was read proves that the session exists, so the first question is now asked only when no screen came back.

## What to Tell Your User

I answer a little more evenly when many of my sessions are open.

## Summary of New Capabilities

None. The watcher does the same work with half the program starts.

## Evidence

On 24 December 2026 one machine started tmux for the question "does this session exist" 648 times in five minutes, 3.7 seconds in which the server did nothing else. About 500 of them fit this watcher: about 18 Claude sessions, 30 rounds.
