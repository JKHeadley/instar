# Account moves keep the conversation

## What Changed

Before an optional account move stops a Claude session, Instar now places its conversation in the target login. If that fails, the move is refused and the session keeps running. A rescue from an account that is out of room still goes ahead, and reports when the conversation could not be carried. A session that is idle apart from Claude Code's own file watcher is no longer refused as busy.

## What to Tell Your User

Moving a conversation to another account no longer risks losing it without a word. If it cannot be carried over, the move does not happen and the conversation stays where it is.

## Summary of New Capabilities

A refused move returns `conversation-not-carried`. A move that went ahead without the conversation returns `swapped-without-conversation`.

## Evidence

Unit tests use real transcript files for the move and the process rows of a live machine for the file watcher. The change has not been run on a live agent.
