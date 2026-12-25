# An answer that tmux cut short no longer ends a live session

## What Changed

On a busy machine a live session that runs a script no longer counts as dead when tmux cuts its answer short.

## What to Tell Your User

Nothing to do. Helper sessions that run a script are no longer mistaken for finished ones when the machine is very busy.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The check of a pull request failed on 25 December 2026 with a refusal of a live session. The cut answer was reproduced on a private tmux 3.8 server with the same question: 3 in 31,400 answers at a load of 70 to 91; 0 in 40,000 on tmux 3.6a at a load of 5. The source of tmux 3.8 holds the limit of 100 milliseconds. The new case fails on the old code and passes with this change.
