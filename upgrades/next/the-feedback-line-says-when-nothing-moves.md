# The feedback line says when nothing moves

## What Changed

When problems wait and no repair is running, the Feedback line now says how many wait, that no repair is running, and when reports were last sorted. It is no longer shown as calm.

## What to Tell Your User

On the Development page, the Feedback line now tells you when nothing is moving, for example "12 waiting, no repair running, last sorted 4 d ago". Before, it said that feedback was being fixed on its own.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change exactly 9 of 71 cases of the two changed test files fail: four new ones, and five that expect the line without the repeated name. With the change all 343 cases of the near files pass. Before and after were looked at on the real page in a browser at phone width, with invented numbers. Before: "Feedback: nothing needs you, 0 t…", shown as calm, with 12 problems waiting and no repair running. After: "12 waiting, no repair running, last …", no longer calm. The new cases give the page invented numbers: problems wait and nothing runs; one problem; reports that also wait to be sorted; an unknown time of the last sorting; a running repair; a fix that waits for its review; an empty queue; an approval that comes first; a machine without shipping tools, where the page still opens; and a machine without the repair part. Where a repair runs, a fix waits, nothing waits or the repair part is off, the page says what it said before.
