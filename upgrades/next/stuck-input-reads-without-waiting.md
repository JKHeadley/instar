# The stuck input watcher reads screens without holding up the server

## What Changed

A watcher looks every ten seconds at the screen of each session, to find a message that was typed but never sent. For each look the whole server stood still until tmux had answered. Now the server goes on working while the watcher waits. Only one round runs at a time, and an answer that comes after the watcher was stopped does nothing. What counts as stuck and what is done about it is the same as before.

## What to Tell Your User

I answer more evenly while many of my sessions are open. A message that got stuck at the prompt is still found and sent.

## Summary of New Capabilities

None. The same watcher with a read that does not block.

## Evidence

Measured on one machine on 24 December 2026: about 1,460 blocking screen reads in five minutes, 6 to 8 seconds in which the server did nothing else. Estimated from 19 sessions and a round of ten seconds: about 570 of them came from this watcher.
