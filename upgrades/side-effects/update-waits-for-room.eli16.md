# An update waits when the disk is too full for it, and the status says why

An agent renews itself. To do that it downloads the new version as a second complete copy beside the one that runs, and only then changes over. For a while it needs room for both.

The very first installation always asked whether the disk has enough room. Updates never did. On a nearly full disk an update can stop halfway and is then tried again. Each try can take the last room from the agent that is still working.

Now an update asks the same question, with the same number, before it creates anything. If there is too little room, it waits. The agent keeps running on the version it has, and its status says how much is free and how much is needed.

Waiting is not failing. The new version is not marked as broken, nobody gets a message about it, and the next ordinary look asks again. When room has come back, the update is installed.

If the disk gives no answer at all, the update goes on as before. Otherwise one unreadable disk could end all updates without a word. Going back to the version before is never held, because it downloads nothing.

To undo the change, revert it.
