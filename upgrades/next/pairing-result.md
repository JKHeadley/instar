# Telegram agent pairing results

<!-- bump: patch -->

## What Changed

This fixes the missing link between an invitation received from the owner and later agent pairing notices. The server uses the original message number to identify a requested result.

## What to Tell Your User

When you forward a pairing invitation in Telegram, progress and results can appear in that conversation even if routine updates are quiet. You still choose whether to approve. A message that pairing has started means the agents are checking their connection.

## Summary of New Capabilities

The server recognizes results for the original invitation even after other messages arrive in the topic. Older records keep their original delivery rules.

## Evidence

The old topic record had no invitation message number. Tests now check that the number survives reloading, that an unsuccessful approval uses the same topic and that an unrelated sender cannot replace it. These tests use simulated messages.
