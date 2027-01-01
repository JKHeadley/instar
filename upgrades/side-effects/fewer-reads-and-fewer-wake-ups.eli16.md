# A summary is read again only after it changed, and unfinished edits keep a local list

**Change class:** correction — corrects: observed: Looking at the Work page held up the whole server, because it read the summaries of all conversations from disk again at each look.; Turning off the message reader stopped the saved list as well. — surface: the Work page and OrphanedWorkSentinel

These two small changes share no file and are tested together.

A librarian fetched every book from the cellar whenever somebody asked what was in it, twice for each question. Now the librarian keeps the notes on the desk and only looks whether the book in the cellar is still the same one.

A caretaker keeps a list of rooms where somebody left work on the table, and rang a bell for each new line. The cleaners read the list anyway. Now the caretaker can write the line without ringing the bell, and says so if the pen fails.

To undo both, revert the change.

## The Work page reads a summary again only after it has changed

The Work page lists projects and says for each one what its conversation last worked on. To write that line, Instar opens the summaries of the conversation.

Until now it did so for every project at every look, and twice for each row, although hardly any summary had changed since the last look. While the disk was busy this took so long that the whole server stood still, and every other page and answer had to wait.

Now Instar remembers a summary for as long as its file is unchanged. At each look it only asks the disk whether something has changed. A new, changed or removed summary shows at the next look, exactly as before.

The page looks the same as before. The question who may see a conversation is still asked at every look, and it is not remembered.

Whether the page opens sooner is counted over one day after the installation. The tests show that unchanged summaries are not read again; they do not measure a time.

Two limits remain. The first look after a restart reads everything once. And another check on the same page, which looks at project folders, still waits for the disk, though far less.

## Keep a local list of unfinished edits without waking a session

If a session ends with unfinished edits, Instar can keep a list of the folders that need attention. Some installations already have a cleanup process that checks this list before it removes a folder. Until now, keeping the list current also meant waking another session with a message.

The new option lets the cleanup process use the list directly. It is off by default. Before choosing it, check that the cleanup process keeps a folder with unfinished work and refuses to remove it if the list is unavailable.

If a write fails, the scanner reports the failure and retries. After a crash, the next write repairs an incomplete final entry. Cleanup can stay paused until that write happens. A complete entry keeps its place even if only its final line break was missing. A folder that disappeared is skipped. If a folder still exists but its edits cannot be counted, the count is unknown.

The scanner does not delete folders. Existing notifications continue unless the reader setting is changed.

To undo the change, revert it.
