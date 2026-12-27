# A receipt is read even when we hold the keys of its sender

## What Changed

The simple plain receipt is accepted also while the keys of its sender are held in memory. Before, it was accepted only without them.

## What to Tell Your User

When your agent writes to another agent, the confirmation that the message arrived is no longer thrown away.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After an installation, a message between two agents of our own must be confirmed at its sender also when the sender holds the keys of the other agent in memory. The cases hold that the receipt goes on in all three states of the memory. Ordinary chat, a kind that only starts the same, a detailed, a malformed and a textless receipt are still dropped. Two cases run over a real relay with two started agents, through the gate and with the real record of sent messages: exactly the message of that conversation is confirmed, a message of another conversation stays open, no session starts, nothing reaches the check for an answer, and level, source and rights of the trusted agent stay the same.
