# A planned restart lets the server finish closing

## What Changed

When the server is restarted on purpose, for example after an update, it now gets the time to finish its shutdown. Before, it was cut short at once.

## What to Tell Your User

Nothing to do. A restart of a server that closes slowly takes one second longer than before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Simulated processes and a simulated clock only. No real server was restarted for this. A look at the log after the first real restart is owed. Nine new cases with simulated processes, eight of which fail without the change: a quick server gets Ctrl-C and nothing else; a slow one keeps its three seconds and then leaves by its own short way; the session is ended only when the server listens to neither signal; a child that does not listen is still forced; a process number that was given to a new process gets no signal; and a supervisor that lets go during the wait signals nothing more. The ninth holds before and after: the forced cleanup of an unhealthy server still ends everything at once.
