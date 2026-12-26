<!-- bump: patch -->
# A computer that starts before its network is ready is heard again

## What Changed

An agent on several computers tells its other computers where it can be reached. If its private network or its home network comes up only after the server, it now announces the missing address as soon as it is there. Before, it stayed unreachable for the others until its next start.

## What to Tell Your User

If you use your agent on several computers: after a restart or a power cut they find each other again by themselves, even when one of them was faster than its network.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Seen on 25 December 2026: 8 minutes of silence after a restart, ended by hand with the same announcement that the server now repeats by itself.
