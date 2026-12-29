# A goal that must be held counts its days or weeks in a row

## What Changed

A goal that must be held says "Day 4 of 14 in a row" instead of "Goal reached" after the first good day, and its milestone waits for the whole row.

## What to Tell Your User

Nothing to do. A project that needs a row names it with inARow in its definition file.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The row is worked out from readings in memory when the page is read. At most 60 days or weeks can be asked for. Four cases fail on their assertion: the page says where the row stands and never "Goal reached" before it is complete; the server shows the weeks a program reports, also when its newest line has no number; the same weeks stand on the page of a running server; and a step with a row and a day of its own is reached on the day its row was complete. The cases of the new file cannot run without the change, because the file they test is new. They show: today is never counted, two readings of one day count once with the worse value, a count at midnight belongs to the day before, a day without a measurement ends the row and is called not measured, a milestone for two weeks is not reached by one, a milestone on the goal itself needs the whole row, a goal after its due day is green only with the whole row, and a malformed list never becomes a held week.
