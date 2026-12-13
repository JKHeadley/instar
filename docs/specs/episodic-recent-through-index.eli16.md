# Recent activity through the index (car 13), in plain words

When a session starts, Echo shows it what happened recently. To pick the 10 most recent activity notes, it opened every note written in the last day, about 960 files on a busy day, while the server could do nothing else. Each time a new note was saved, the next lookup also re-read that session's whole folder.

Echo already keeps a small index of each note's dates and topics. Now it picks the 10 newest from that index and opens only those 10, and after a save it reads just the new note. The notes returned are the same, in the same order. Undoing the commit restores the old behaviour.
