<!-- bump: patch -->
# The memory picker ranks long memory lists again

## What Changed

At session start the memory picker asks a small model which saved notes fit the conversation. It sent all notes in one request. The vendor takes at most about 64k tokens per request, so once a list had more than about 330 notes beyond the part that loads by itself, no ranking succeeded and no note was added. The picker now sends the notes in batches of at most 150, at the same time and under the same time limit. When the vendor answers with an error, the row in the picker's log now also holds the HTTP status.

## What to Tell Your User

If my list of saved notes has grown long, I can again pick the notes that fit our conversation when a session starts. You do not need to change anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On one computer the last successful ranking was on 2026-12-21 at 06:29 UTC. The 626 attempts after it, counted on 2026-12-23, all failed: 450 with an HTTP error and 176 by timeout. Whether the smaller requests also end the timeouts is not known yet. Every successful request had at most 330 notes, and the largest used 65,567 tokens. A unit test ranks 449 notes through three requests. The ranking has not yet been seen on a live server with this change.
