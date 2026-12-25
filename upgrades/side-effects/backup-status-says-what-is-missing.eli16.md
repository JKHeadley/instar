# The backup status says when no copy goes out

**Change class:** correction — corrects: observed: on 24 December 2026 the built-in backup of one agent was switched on and refused to start at both server starts of that day, and its status answer said nothing about it — surface: the git status answer of the server

An agent can keep a copy of its memory in an online repository. This backup can be switched on although nothing is ever sent: the setup may have stopped before a repository existed, or no online repository was connected, or the agent runs from a folder with the program's own source code, where the built-in backup refuses to work on purpose.

Until now somebody who asked for the state of the backup got an answer without any hint of this. On 24 December 2026 this was the case for one agent at both starts of its server.

Now the same answer has one more sentence that says what is missing. If everything is connected, nothing is added. The change sends nothing, repairs nothing and stores nothing. A message to the owner when the last copy is too old is a separate piece of work.
