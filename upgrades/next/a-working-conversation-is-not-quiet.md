# A conversation that works does not read as quiet

## What Changed

A project whose own session worked within the last day reads "Moving" on the Work page. Before, it read "Quiet since" when nobody had written in its conversation. The line "Last worked on" also shows the goal the session is on now, when that is newer.

## What to Tell Your User

The Work page no longer says that a project is quiet while its session is working on it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two new cases in the existing test file. One: the newer of the two notes is shown, and a goal that came from a message is not. Two: a quiet project reads "Moving" when its session worked 23 hours ago; it stays quiet at 25 hours, after an arrived message and when the notes cannot be read; a paused one stays paused. And one existing end to end case now asks the real server with real notes: the owner sees the goal, and for a conversation of another person, of a shared place or without an owner the row says nothing. On the old code exactly these three cases fail.
