# The end of an agent's only session is noticed

## What Changed

An agent now notices when its only session has ended. Until now that session went on counting as running.

## What to Tell Your User

If your agent has a single conversation and it ends, the agent now sees that. Before, it went on showing as running.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The trial agent of 28 December 2026: its only session still stood as running 45 seconds after its end. The sentences in the tests are copied from tmux 3.8: a private tmux gave "no current target" to all three questions (is it there, stop it, by number) once no session was left.
