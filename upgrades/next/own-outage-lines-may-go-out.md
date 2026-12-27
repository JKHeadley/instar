# A line about an outage can reach the owner in quiet mode

## What Changed

A line of the server about an outage of its own machines can be sent while quiet mode is on. An owner who chose quiet for these notices still gets none, and every other notice is handled as before.

## What to Tell Your User

Your agent can tell you about an outage of its own machines even while it keeps routine notices to itself.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the installation the number of sent attention items must be as before, because nobody raises one of the new lines yet. With the first change that does, the exercise must bring exactly one line. Through the real message adapter and the real quiet mode: such a line is sent once and not again when it is raised again, also after a restart; the next outage is sent. An owner who chose quiet gets none. Four other ids, among them the one in use today, are stored as before. A text posted from outside under one of the ids is stored.
