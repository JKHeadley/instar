# The signature names the model on Antigravity

## What Changed

The signature under a message names the model only when Instar has read it in the program's own transcript. For Antigravity nothing told Instar which transcript belongs to the session, and its rows were not known. At send time Instar now takes the conversation id from the session's own run log, opens the transcript in the folder named by that id, and reads the model beside the newest answer of the current turn. When any of this is missing, the signature leaves the model out, as before.

## What to Tell Your User

When a conversation runs on Antigravity, the line under my messages now also names the model that answered, for example gemini-4-neon-high.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-22 the signature in an Antigravity conversation ended after "Antigravity". The changed reader was run once on that live conversation's own files and returned gemini-4-neon-high for the current turn, in 6 ms. A command run as the first of its turn in that conversation found the row with the model already in the transcript, so it is there when a message is sent. The change has not yet run on a live server.
