# A new agent no longer says that it could not check a test line it never had

## What Changed

An agent that never had a test line now says so when its own pages ask about it, instead of answering “not found”.

## What to Tell Your User

On a newly set up agent, the mark at the top right can now say “All clear”. Until now it said “Couldn’t check” from the first minute, although nothing was wrong. If something really cannot be checked, it still says so.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation, on a newly set up agent: the top right says “All clear”, and the list of what needs the owner reports that it is complete. The session that found the fault on a new agent has taken on this look, right after the installation planned for 3 January 2027. No new agent has run this change yet. Two cases fail without the change. One asks both questions of an agent without a test line: refused without the key, answered “off” with it. The other starts a whole server without a test line and reads the complete list: the only source left unchecked is the work board, which this test never starts.
