<!-- bump: patch -->
# Finished browsers of a development agent are asked to quit

## What Changed

The clean-up of browsers can now read their tabs. On a development agent it also asks a finished browser to quit, once and never by force. On every other agent it notes and closes nothing, as before.

## What to Tell Your User

Nothing changes for you unless you run a development agent. There, browsers the agent opened and has finished with now close by themselves. Anything with unsaved input, a running download or somebody at the computer stays open.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026 the repaired reading was tried by hand on two real signed-in profiles: each was read in under a second. The old one took 150 seconds and read nothing, 321 times since 19 December.
