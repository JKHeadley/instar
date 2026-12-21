# Codex sessions keep their conversation on an account move

## What Changed

Before an optional account move stops a Codex topic session, Instar now places its conversation file in the target login. If that fails, the move is refused and the session keeps running. After the stop it also copies what Codex wrote while it was ending. A rescue from an account that is out of room still goes ahead and says when the conversation could not be carried.

## What to Tell Your User

Codex conversations can now move to another account without starting over. If the conversation cannot be carried along, the move does not happen and the conversation stays where it is.

## Summary of New Capabilities

A move of a Codex session reports that it resumed only when the new session names the same conversation. Until then the result is `swapped-resume-unverified`.

## Evidence

Unit tests use real conversation files in temporary logins, with writes during and after the stop. The change has not been run on a live agent.
