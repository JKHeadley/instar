# The log says who speaks for a conversation once, not at every look

## What Changed

When an agent runs on several machines, one of them speaks for each conversation. Which one was written to the server log at every look, several times a minute, although nothing had changed. It is now written once for each conversation and again only when the decision or its reason changes. The decision itself is made as before.

## What to Tell Your User

Nothing changes in how you use me. My log is easier to search.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December 2026, between 09:22 and 09:50 PT, the server of one agent wrote this line 395 times, 7.7 percent of its log, for five conversations whose speaker did not change once. By the new rule the same time gives five lines.
