# Private memory checks the selected engine

<!-- bump: patch -->

## What Changed

A successful Claude Code check could make a computer running Codex look ready for private conversations. Instar now checks which engine the agent uses before offering team access or moving a member conversation there.

## What to Tell Your User

If I run on Codex, I cannot start private conversations for team members. New team invitations are blocked on that computer. Members who already paired a phone keep the pairing, but cannot open team conversations there until I use Claude Code and its privacy check passes. The owner can still use their phone.

## Summary of New Capabilities

None. This corrects a readiness report and the decisions that use it.

## Evidence

Tests cover both engines, a failed check and a paired member returning to the same conversation list when privacy becomes available again.
