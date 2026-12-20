# Recreated session keeps its last account

## What Changed

When a session is recreated to continue the same conversation and the proactive account mover is running, the account chooser no longer puts it back on an account at the mover's line. It keeps the conversation's previous account instead, but only if that account passes every usual check and reads below the line. Every other placement is unchanged.

## What to Tell Your User

A conversation that was moved off a nearly full account stays where it was moved when its session restarts, instead of bouncing back and being moved again.

## Summary of New Capabilities

The placement log records the previous account offered to the chooser, whether it was kept, and the line in force, so kept and refused cases can both be counted.

## Evidence

Unit tests cover the keep rule with the window-aware choice off and on, and an integration test reproduces the move-then-recreation sequence with a real account pool. It has not been replayed on a running agent.
