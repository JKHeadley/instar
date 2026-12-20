# Two reviews due together should both get a turn

**Change class:** correction — corrects: observed: when two jobs were due together a catalog reload in the first callback cancelled the second before it could record a start or skip — surface: scheduler timer registration during live reload

Suppose two reviews are due at nine. A project owner changed a different task a minute ago. When the first review starts, the scheduler reads that change. It used to cancel all the clocks and create a fresh set. By then nine had arrived. The second clock was waiting to ring, and its replacement would wait until tomorrow. There was no record of a start or even a reason for skipping that review.

The scheduler now keeps each clock whose job is still enabled here and whose schedule stayed the same. It reads the latest instructions when the clock rings. If the owner changes a time or turns a job off, the old clock still stops. Both reviews go through the usual checks for permission and computer capacity. Either one can wait in the queue.

The reproduction changes an unrelated job and advances a test clock. Before the repair only the first review starts. The check requires both to take a turn exactly once. Another check turns one job off and changes the time of the other to make sure the old clocks do not ring again.

## Seen before

Searched: I checked the latest 1,000 commit subjects through aa22e308 for scheduler or timer reloads and reviewed the December 20 reproduction.
Found: On 2026-12-20 a reload during the first callback cancelled the second review due in the same minute.
Differs: The scheduler keeps each unchanged timer so that an already due callback can run once.
