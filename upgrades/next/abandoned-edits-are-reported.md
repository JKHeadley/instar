# Edits that a session left behind are reported again

## What Changed

Edits that a session left behind for more than twelve hours are handed to a named session in one message. Before, they were never reported.

## What to Tell Your User

A session ends in the middle of a change. The next day the session you named gets one message that names the copy, how many files are changed and when the last edit was.

## Summary of New Capabilities

None. This is a correction.

## Evidence

26 December 2026, on a running agent: 83 of 83 copies read as in use. The same minute by hand: 48 copies with edits quiet for more than two hours. Nine planned cases fail without the change and pass with it. They use a real small repository: an abandoned edit is found, a handoff that fails is offered again, a delivered one stays quiet after a restart, nothing is recorded while no reader is named, edits older than 72 hours are only counted, the bytes in the copy stay the same, and the status shows the last look.
