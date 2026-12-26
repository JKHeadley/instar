# A running session is not started again

## What Changed

An agent that was working by itself could be taken for dead although it was running. It was started again and again, and the owner was told that it was not running. The check now recognises it.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One conversation on 25 December 2026: three needless starts at 00:33, 00:41 and 00:47 (Pacific), then a wrong message to the owner. A test runs the real check for three rounds with an old name in the file: nothing is started. Beside it stands the old way with the same case, which does start. If really no session runs, it is still started.
