# The stop check's answer "unclear" is no longer thrown away

## What Changed

When a session stops, a model judges whether that was right. If it named the rule "unclear" and the decision "allow", its answer was thrown away as a fault, and the health page reported a problem. This pair now counts as "unclear". Every other answer whose decision and rule do not fit together is still a fault. The session stops in both cases, before and after, and nobody gets a message about this answer. Such answers no longer count towards the pause of the check after several faults in a row, so the check is awake more often for other stops.

## What to Tell Your User

My health page no longer reports a problem just because the check on my stopping answered "unclear".

## Summary of New Capabilities

None. This is a correction.

## Evidence

One computer's log of 2026-12-24 shows 34 such answers within four hours, all with the same pair. New unit cases show that this pair is read as "unclear" and that five other pairs that do not fit together stay faults. The way after the answer was read in the code: only "continue" keeps a session going, and "unclear" is only written to the log. Not yet seen on a live server.
