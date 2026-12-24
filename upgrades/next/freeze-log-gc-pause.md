# The freeze log names memory cleaning

## What Changed

When the server's main thread is held for a second or more, the server writes a line that names the longest step. A pause in which the runtime cleans its memory had no name there. It is now named "garbage collection", like any other step.

## What to Tell Your User

When I look into why I was slow, I can now see whether cleaning up my own memory was the reason.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 23 December 2026, between 10:31 and 11:39 Pacific, 94 of 165 freezes of one server, 169 seconds, had no named step for even half of their time. In a trial with real cleaning pauses the pause was named in 36 of 36 freezes.
