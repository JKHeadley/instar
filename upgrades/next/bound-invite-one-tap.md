<!-- bump: patch -->

# Bound pairing invites

## What Changed

An invite can be bound to the exact fingerprint of the agent its creator names. When that same fingerprint accepts, the inviter finishes the pairing automatically. A different fingerprint is refused as before, while an unbound invite still asks the operator to Finish.

## What to Tell Your User

The agent that creates a bound invite chooses which fingerprint may use it. When that named agent accepts, you no longer need a second Finish tap. The pairing notice names the agent and fingerprint and provides one Unpair button if the pairing was unexpected.

## Summary of New Capabilities

Bound invites can complete the inviter's side after the matching agent accepts.

## Evidence

Focused pairing tests cover matching, mismatching, and unbound invites, including the Telegram notice and Unpair action. The old source produced five failed cases across the two pairing test files, while the repaired source passed the focused run.
