# The server knows its own spare copy again after a restart of the computer

Your agent keeps a spare copy of the version it is running. If the installed folder is ever lost, the computer can start again from that copy. When a new version has run well for a while, the server makes a fresh copy and removes the older one.

To remove a folder, the server must be sure that it made this folder itself. It checks several things: the place, the number of the disk, the number of the folder, a random mark inside it, the name, and the checksum of the package.

One of these can change without anybody touching the copy. When the computer restarts, the system may give the same disk another number. The server then looked at its own copy, saw a number it did not know, and treated the copy as somebody else’s. That was the safe way to be wrong: nothing was deleted. But the old copy stayed for good and took up room.

Now the server compares the copy with the folder it lies in, as it is today. Both must be on the same disk. Everything else must match as before, and it is all checked again right before a removal.

A copy that was already left behind is not removed by this change. Its entry is gone, so nobody can prove any more who made it.

To undo the change, revert it.
