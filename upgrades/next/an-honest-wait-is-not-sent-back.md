# An agent that says what it is waiting for is no longer sent back once more at the end of its turn

## What Changed

The check at the end of a turn no longer sends an agent back when its last message says what it is waiting for.

## What to Tell Your User

Nothing to do. Your agent repeats itself less often when it is waiting for something, and it is still stopped when it promises work and then goes quiet.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Our own sessions from 24 to 26 December 2026: 150 endings sent back, 122 of them named what they waited for or promised nothing for that turn. The new rule tried on the same endings sends 28 back, and none of the endings tried that had passed.
