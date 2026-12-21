# A helper process no longer changes its parent's conversation record

## What Changed

A command-line helper that a session starts, such as `claude -p` or a Codex run, inherits the session's Instar id. Its hook events used to replace the conversation recorded for the parent session. Instar now checks the process tree and keeps the parent's record when a helper sent the event. A restart, a resume, a cleared or a compacted conversation still updates it. When Instar cannot tell, it behaves as before.

## What to Tell Your User

Restarting a conversation, or moving it to another account, is now less likely to open the wrong conversation when a helper was running inside it.

## Summary of New Capabilities

None. The server log names each refused id once per session.

## Evidence

Unit tests with fixture process tables cover a helper with and without its own process record, a Codex helper, the four real changes, and a process table that is older than the helper. The change has not been run on a live agent.
