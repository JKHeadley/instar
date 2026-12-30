# Codex helpers get their start text on every computer

## What Changed

Codex helpers now get their start text also on a computer where Codex was never opened by hand.

## What to Tell Your User

Nothing to do. Short Codex helpers now begin with the same start text on every computer.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Seen with Codex 0.180.0 on 30 December 2026: helpers in a folder without the trust entry got no start text. After the entry was there, a helper started by the server got the whole text. The check program for Codex, run for real after its repair, finds the hooks and says that a refused command does not run. Only harmless commands were used; the command guard of the agent itself was not triggered. Eight new cases fail without the change and pass with it. They cover an empty login folder, a login folder that cannot be written, a start without a chosen account, a message reply whose terminal server knows another login folder, a project round, and the check program. Three more hold what must stay: an entry that says "untrusted", and two starts in another folder.
