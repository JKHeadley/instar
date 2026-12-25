# A starting session no longer makes the server wait for the disk

## What Changed

When a session starts, or its memory was shortened, the server looks through the folders of all earlier sessions for recent activity. It did so on its only thread, and on a busy disk everything else waited. It now looks at the folders in the background first. The answer is the same.

## What to Tell Your User

On an agent with many earlier sessions, a starting session makes everything else wait less often.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured read only on the 879 folders of a real agent on 24 December 2026, by a separate program. A first look in one piece took 244 thousandths of a second. At 17:25, after eight minutes of rest, the look in the background took 3.4 seconds in all, as long as the stops in the log, and its longest single hold was 60 thousandths. In calm minutes the background look takes longer in all than a look in one piece at folders just seen (36 to 383 against 5 to 10 thousandths). Not measured: a look in one piece in the same bad minute. A new test checks through the real route that every folder is looked at in the background before the main thread asks for it, and that the answer is the same.
