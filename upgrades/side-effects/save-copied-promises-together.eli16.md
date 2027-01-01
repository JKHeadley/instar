# Computers save small changes to copied promises together

If you use several computers, each keeps a copy of promises made on the others. Marking a single promise complete used to make every computer receiving that update rewrite the whole list.

The running agent can still see the change as soon as it arrives. Nearby changes now share a disk write. Even if the other computer goes quiet, the receiving computer schedules the save itself.

If the computer holding the copy crashes while the original computer is offline, up to the last half hour of changes can be missing from the copy until the original reconnects. The same applies if shutdown is cut short before the server can save. On first contact only the first page of a long list is saved immediately. If disk writes keep failing, the file can stay older for longer.

To undo the change, revert it.
