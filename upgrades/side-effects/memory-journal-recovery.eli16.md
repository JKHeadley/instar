# Restoring a larger memory after damage

Your agent keeps a journal of what it remembers. If its database gets damaged, it can use that journal to put the facts and their connections back. One agent had already saved more than the old automatic recovery limit allowed. After damage it would have started with empty memory, even though the records were still on disk.

The server now reads the journal a little at a time. It pauses after every 256 lines so it can handle other work. It waits for the entire recovery to finish before it makes those memories available. If the computer stops during recovery, the next start tries again from the beginning.

The default limit is now 200 MiB. At 80 percent of that limit the server writes a warning in its log. The warning itself changes nothing. Above the limit the journal stays on disk, but restoring it after damage takes a manual step.

An older version may miss the signal to try again after an interruption. Before going back to that version, keep a copy of the journal and check that all the memories have returned. If the database is empty, use the incremental restore described in the recovery instructions.
