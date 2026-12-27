# An agent on Codex still knows who it is and what its operator asked for after its conversation was shortened

## What Changed

After a shortening an agent on Codex is told who it is, what its operator wrote and which wishes it has learned, together with the newest part of the conversation.

## What to Tell Your User

If your agent runs on Codex, it now keeps in mind who it is and what you asked of it, also after a long conversation had to be shortened.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Codex passes on about 10,000 bytes. In a trial with 55 invented texts over the limit the largest result was 8,987 bytes. For Claude Code 60 invented texts gave the same result as before, byte for byte, at a start and after a shortening. One case fails without the change. It runs the whole start script the way Codex does, with a long upgrade guide and with invented wishes in letters that take three bytes each. Without the change more than 10,000 bytes come out. With it the name and role, the sentences of the operator and the wishes stand in what comes out, it is under 10,000 bytes, and the whole text can be read in the file that is named. The same case shows that another engine still receives everything. The cases for Claude Code that were there before are unchanged.
