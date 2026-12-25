# The nightly check of the reply programs really checks

An agent sends its answers through small programs, one for Telegram, one for Slack and so on. If such a program is damaged, or if somebody changes it, answers can be lost or go wrong. So there is a job that looks at them every night: it compares each program with the versions that were ever delivered and reports one that matches none of them.

This job has never worked on an installed agent. It tried to start itself with a tool that only developers have. When the tool was missing, the job wrote that it skipped the check, and the run was recorded as a success. That is like a night watchman whose key does not fit: every morning the book says that all is well, although nobody has been inside. Even a real finding or a crash would have been written down as a success.

Now the job starts the check in the form that is delivered with the agent. If the check cannot start or cannot read a program, the run is recorded as failed. A changed program is reported once, in the list of problems the agent reads itself; the program is not touched.

Two more things change. The old check wanted to look into the folders of every agent on the computer. Now each agent looks only at its own programs, because it is the one that can repair them. And agents that already exist get the new command with their next update, but only if their job still has exactly the old text. If somebody has edited the job, switched it off or moved it to another hour, that stays.
