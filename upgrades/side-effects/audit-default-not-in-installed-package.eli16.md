# The Safety Log Stops Writing Inside the Installed Program

**Change class:** capability — ladder: not applicable: no config flag, audit lines whose default folder is inside an installed instar package go to the agent state or per-user audit folder

## What this is

Instar keeps a log of risky file and git operations. If nobody says where to put it, the log goes into the folder the program is running from. This morning a process was running from inside the installed copy of instar itself, so the log was written into the installed program. The next update then refused to install, because the installed program had an unexpected extra file.

## What changes

When the program is running from inside its own installed folder, the log line goes to the agent's own log folder instead, or to a log folder in the user's home if the agent's is not known. No line is lost. It says once that it did this. Everywhere else the log works as before, and a log folder set explicitly still wins.

## How to undo it

Revert the change.

## Seen before

- **Searched:** earlier changes to where the log goes.
- **Found:** a test-only change today gives each test worker its own log folder.
- **Differs:** this one is for the real program.

## What to decide

No action is needed from the owner.
