# Shell commands of a session do not get TMUX

Each conversation with your agent runs in its own window of a program called tmux. All these windows belong to one shared tmux on the machine.

Sometimes the agent tries something out and starts a second, private tmux for it. When the trial is over, it closes everything in that private one. To keep the two apart, the trial script names its own folder.

But there is a trap. Inside a window, tmux sets a variable that says "you belong to the shared one", and this variable counts more than the folder. So the script asked for its own windows and got the list of the real ones. On 26 and on 27 December 2026 a clean-up at the end of a trial closed the real conversations this way.

They can be started again and nothing written is lost, but everyone waits, and all of them starting at once makes the machine slow.

Now the commands the agent runs no longer get that variable. A script that names its own folder really gets its own folder. We tried it with fresh sessions of both engines: before, the script saw the real windows; afterwards it saw none.

The agent's own program and its hooks keep the variable, because three of them need to know in which window they are.

What this does not do: a script that names the shared tmux itself can still reach it. There is nothing to set. A running conversation takes the change up when it next starts or resumes.
