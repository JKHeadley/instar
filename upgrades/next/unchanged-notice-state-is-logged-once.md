# An unchanged notice state is written into the log once

## What Changed

The lifeline writes the line "origin notification state" only when the state of a destination differs from the one it wrote last in something besides its time. Every change is written, also the way back to an earlier state. After each start the first state is written.

## What to Tell Your User

The log file of the part that keeps your agent reachable grows much more slowly. A file that is already large does not get smaller by itself.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, outside the test runner, with the real part that renews the state: 200 renewals of a refused destination give one line. Four new cases. With the real part that renews the state, 200 renewals give one line while the state itself goes on being renewed. Every change is written, also the way back. Each destination counts for itself. And the lifeline uses the new printer. All four are planned to fail without the change, for one reason: the printer does not exist there. So the red run proves that it is new; the harm is proved by the report and by the trial of 200 renewals. The size of the log over days is taken from the report of 8 December.
