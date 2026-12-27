# Secrets leave the safe only by a private way, and the merge guard has one text

**Change class:** correction — corrects: observed: the text of the merge guard stood twice in the code, 862 lines each; a secret read ended up in the history of a session through ordinary output — surface: the installation and the update of an agent and src/templates/scripts/secret-get.mjs

These two small changes are tested together.

The guard that keeps an agent from merging a change before its checks have passed is the same. Only its text now stands in one place in the program, so a later repair reaches new and existing agents alike.

A small helper reads passwords and keys from the safe of your agent. One old way of calling it could put the value into the saved text of a conversation. That way is gone, and everything in Instar that used it was moved, including the copies agents already have.

To undo both, revert the change.

## The guard against unsafe merges has one text for new and for updated agents

Your agent may work on code. A small guard script stands before its commands. Among other things it makes sure that a change is not merged before its checks have passed.

This script is written to the disk twice in the life of an agent: when it is installed and again at every update. Each of the two places held its own full copy of the text, more than eight hundred lines.

Today both copies are the same. But a guard is repaired from time to time, and each repair had to be made twice, letter by letter. If somebody had missed one place, a new agent and an older one would have followed different rules, and nobody would have seen it.

Now the text stands in one place, and both ways use it. To be sure that nothing changed, the guard was really installed and really updated, once with the old program and once with the new one. The files are the same down to the last byte.

To undo the change, revert it.

## The helper gives a secret only through a private channel

Your agent keeps passwords and keys in a safe on your machine. When a program needs one, a small helper reads it from the safe and hands it over.

The helper had two good ways to hand a value over, and one old way. The good ways are private: it gives the value straight to the program that needs it, or it puts it into a separate pipe that nothing else reads. The old way was to write the value to the ordinary output, as most small programs do. It was kept so that older scripts would go on working.

The old way had a trap. A person who wanted to see only the error messages could write a command that throws the ordinary output away and shows the rest. In one common shell, bash, that works. In the other one, zsh, the same command sends the ordinary output to both places. The value was then shown, and what is shown in a session is also saved in its history. A secret does not belong there.

Now the old way is gone. Calling the helper without saying how the value should be handed over gives a short refusal that names the two private ways. It does not matter which shell is used or how the command is written.

Every part of Instar that still used the old way was moved to the private pipe in the same change. Two files that agents keep as their own copies are repaired by the update: only the one call in them changes, and everything somebody adapted there stays.

If you have written a script of your own that reads a secret the old way, it gets an empty value after the update. The refusal tells you what to write instead, and the release note shows both forms.
