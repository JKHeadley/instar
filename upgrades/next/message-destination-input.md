<!-- bump: patch -->

## What Changed

Agent messages with a blank destination machine are rejected before routing, including messages sent by internal callers. When a local lookup fails, the response tells the sender how to address a peer. Reply instructions ask for the sender's machine when the original message omits it.

## What to Tell Your User

Agents get a clear correction when a message is missing a destination or the named session is on a different computer.

## Summary of New Capabilities

The existing agent messaging API gives clearer destination errors and reply guidance.
