# One line the store cannot hold no longer switches the conversation memory off

## What Changed

A line in the message log that the memory cannot store is skipped and counted. All other lines are read, and the memory stays on.

## What to Tell Your User

Nothing to do. If your agent had lost its conversation memory because of such a line, it is back after the next start.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tried on 26 December 2026 in an empty database with the same database package: the words of the 58 reports come from true or false in a field, or from a list that holds such a value. Which field it was is not known. New cases cover: a line with a wrong value as text, time, message number, sender name or session name is skipped, and every line before and after it is stored, also from the second log; a rebuild counts only what it can restore and restores the rest; a rebuild deletes nothing when the log holds only such lines; a number as text and missing names are stored as before. Nine cases fail without the change.
