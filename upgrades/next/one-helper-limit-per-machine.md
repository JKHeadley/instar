# One helper limit per machine

## What Changed

Agents on the same computer now share one limit for the AI helpers they run at the same time: the highest that any running agent has set, below a ceiling that follows from the computer's memory. A damaged helper list no longer counts as empty. New starts wait for up to five seconds while running processes write themselves in again.

## What to Tell Your User

I no longer go quiet because another agent on the same computer is busy while there is still room for both of us.

## Summary of New Capabilities

The limit shown for this computer is the shared one.

## Evidence

Unit tests use two real processes on one temporary list, with a process that ends, a damaged list, a damaged limits file and a changed setting. The change has not been run on a live agent.
