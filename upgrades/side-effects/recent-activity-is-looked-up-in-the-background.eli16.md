# A starting session no longer makes the server wait for the disk

An Instar agent keeps a small diary for each of its sessions. When a new session starts, or when the memory of a session became too long and was shortened, the agent asks: what happened during the last day? The ten latest notes are then given to the session, so that it knows where things stand.

The diaries lie in folders, one folder per session. One of our agents has 879 of them. To find the latest notes, the server looks at the label of every folder: was something put in here during the last day?

Looking at a label is quick, unless the disk is busy and the label has not been looked at for some minutes. Then each look waits a little. The server has only one pair of hands. While it stood in front of the shelf, it could not answer messages or show a page. On one day this happened twelve times, for one to five seconds each.

Now the server sends a helper to the shelf first, who looks at 32 labels at a time. Meanwhile the server goes on working. When the helper is back, the labels are fresh in memory, and the server puts the answer together in the same way as before.

The disk does not get faster by this. The new session may wait as long as before. But only that session waits, not everybody else.

If the helper cannot read something, the server reads it itself, as before. To undo the change, revert it.
