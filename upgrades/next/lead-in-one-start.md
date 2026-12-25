<!-- bump: patch -->
# A machine that led last comes back as the leader in one start

## What Changed

After a crash or a power cut the main machine waited about a minute to learn whether another machine leads, came up as a standby meanwhile, and then started a second time. It now waits first and comes up as the leader in one start.

## What to Tell Your User

After a power cut your agent is back about half a minute sooner, because its main machine no longer starts twice.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December 2026 the server started at 18:21:34, took the lead at 18:22:52, started again and was ready at about 18:23:50. The tests play a start with a silent second machine: the lead is taken when the question is settled, and the start ends with the machine as the leader.
