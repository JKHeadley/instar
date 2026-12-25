<!-- bump: patch -->
# A laptop that sleeps can be left out when conversations move

## What Changed

The automatic move of conversations away from a silent machine can now leave named machines out, for example a laptop that sleeps. The list is `multiMachine.sessionPool.staleOwnerRelease.leaveOutMachineIds`; it is empty by default, so nothing changes until a machine is named.

## What to Tell Your User

If one of your computers is a laptop, ask your agent to leave it out when conversations move by themselves. They then wait for the laptop instead of moving while it sleeps.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026 the practice log named seven conversations of a sleeping laptop as ones it would move. In the test a machine on the list is silent for a day and keeps its conversation, while the conversation of another silent machine still moves.
