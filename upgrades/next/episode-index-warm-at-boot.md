<!-- bump: patch -->
## What Changed
The server keeps a small in-memory index of the agent's past activity summaries, used when it assembles working memory for a new session or after a context compaction. The index started empty after every restart, so the first lookup by theme read every summary file at once and held the whole server: 21 seconds on 12 December, during which health checks went unanswered. The server now builds that index in the background as it starts, reading one file at a time so other work keeps flowing. A lookup that arrives before the index is complete answers from the part already built, and recent activity is still read in full.

## Why
Every update restarts the server, several times a day, and the pause grows with the number of summaries.

## What Stays the Same
The summaries, their files and their format are unchanged; no new file is written. Once the background build finishes, lookups return exactly what they returned before. Recent activity, which a session start needs most, is never left out.

## What to Tell Your User
Nothing needs telling. This removes a pause right after a restart; nothing changes in what the user sees.
