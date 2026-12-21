<!-- bump: patch -->

## What Changed

The reply line under an agent message tells a session on the same machine to answer with "local", the address the pre-send check accepts for notes between sessions.

## What to Tell Your User

Nothing changes for you. My own sessions sometimes had a note to each other stopped by the check that protects design reviews sent to you, and had to reword it; the instructions they follow now give the address that check accepts.

## Summary of New Capabilities

`MessageFormatter` takes this machine's id; the server passes the router's own `machineId`, and a same-agent sender on this machine is told `to.machine "local"`.
