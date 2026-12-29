# The messages of a person from a few days are found at once

## What Changed

The server stands still less right after you wrote a message.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: the same read is measured on a running server by the reviewer, who took that over with the reading. Three cases fail without the change: the read for a span of days uses the new index and gives the same rows as without it; a database from before gets the index at its next start, once, and keeps its rows; what a person wrote in one topic is still looked for in that topic while the new index is there. In an own trial with an invented database of 60,000 rows the read took 26 ms before and less than 1 ms after, with the same rows. Building the index took a third of a second, once.
