<!-- bump: patch -->
# Two machines agree on the number of their pairing

## What Changed

Two machines of one agent can now prove their login to each other. Before, both had to name the same pairing number, but each used the time its own clock showed at pairing, so the numbers never matched. Now each machine signs the other one's pairing time and start back, and the number is made from both times. A message from an earlier pairing or from before a restart is not taken. A pairing that was renewed on either side takes the old key away until the new one is proven, also after a restart and also while the other machine is away. A machine replaces its own key only when the other one answered and refused it, no longer when that server is merely down. A clock that is ahead of the other one, by up to thirty seconds, no longer gets a machine refused. A machine that has the feature switched off is named in the status with that reason.

## What to Tell Your User

If you use your agent on several computers: the login between them, once it is switched on, can now be proven. Until now two computers never agreed on the number of their pairing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The pairing times of three machines were read on 25 December 2026: no two were equal. The comparison was read in the code at every place. The tests let two complete instances with different times log in to each other over real SSH and read the key files.
