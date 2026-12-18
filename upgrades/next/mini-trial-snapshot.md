## What Changed

The small test peer now takes a fresh process snapshot when workers change during a memory reading. It discards incomplete readings and allows at most three passes. The memory floor and watchdog deadline stay in force.

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).

## Evidence

The seven focused cases passed, including a worker replacement during enumeration and a permanently incomplete reading. The reviewed helper also passed 130 live samples on the Mini.
