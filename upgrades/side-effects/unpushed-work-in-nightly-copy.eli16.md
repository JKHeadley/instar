# The nightly copy on a second computer also holds work that was never pushed

An agent that writes code keeps it in folders with a history, called repositories. Most of that history is also stored at a service on the internet. Some is not: a branch nobody has sent there yet, or changes that are not saved as a step yet. If the computer is lost on that day, this work is gone.

That has happened. Afterwards the agent learned to list such work, and to send one backup every night to a second computer. But the backup held the agent's own files, and not this work.

Now the nightly backup takes it along. It looks at every repository the agent owns on this computer, takes the steps that exist nowhere else, and takes the unsaved changes as a small extra file. On the other computer both can be put back.

Everything is checked before it travels. If a step, a file or a name looks like a key or a password, that branch stays out and only its number and reason are written down. Files that Git does not know are named with their size, and their content stays at home. So a completely new file is safe only after it has been added to Git once.

Sometimes work cannot be taken along, for example because a file is too large or the time is over. The ordinary backup is made all the same, and the status counts what is missing and why.

To undo the change, revert it.
