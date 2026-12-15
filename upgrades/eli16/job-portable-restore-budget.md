# When a job transfer fails

An approved transfer can change several files before installation fails. The receiving machine then tries to put the files back. It has ten seconds to start those attempts.

Previously, the machine checked the time only when a restore failed. A series of successful restores could keep it busy well beyond the deadline.

The machine now checks the clock before each attempt. It lets work already in progress finish. If files remain, it leaves them in place, records the interruption and keeps the job from running. The interruption report lists up to five affected files.
