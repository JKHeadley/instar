<!-- bump: patch -->
## What Changed
Two corrections to the recovery for a session whose model window is used up.
- The screen check that decides whether a session is mid-task now counts Codex's list of messages waiting to be steered into a running task ("Messages to be submitted after next tool call", including when a narrow screen wraps that heading) as a sign of a running task, just like its queued-input list. Before, a running Codex task with such a list on screen read as idle, so recovery could type /compact mid-task; Codex refused it and the refused command stayed in the input box, where every later message piled up behind it.
- The broad wordings that set the "window used up" flag (for example the word for the model window followed by "limit" or "full") now count only on a line the CLI itself renders as an error: one starting with an error mark or "error:", or the CLI's own banner offering /compact or /clear. Ordinary text in a message or reply, a sentence that merely begins with "Error", and ordinary tool output no longer set the flag. The framed CLI errors that already counted still count.

## Why
On 16 Dec 2026 a false flag on one busy Codex session led to /compact being typed during its task. Its input box then held every later message, owner messages included, for over an hour, and the owner received repeated notices that the session could not reply while it was working normally. Messages describing the problem then set the same flag on more sessions.

## What Stays the Same
A real "conversation too long" error, an error during compaction, and the CLI banner still start recovery. Idle-screen detection, the deferral while a transcript grows, the attempt limits and the respawn rung are unchanged.

## What to Tell Your User
If an agent is busy, it is no longer interrupted by a mistaken "out of room" recovery, and you no longer get notices saying it cannot reply while it is actually working.

## Summary of New Capabilities
None; this is a correction.

## Evidence
tests/integration/context-compaction-control.test.ts: a real Codex 0.177.3 screen with a pending steer reads busy (it read idle before); a wrapped steer heading, the at-end-of-turn list, and stacked steer and queue blocks read busy; a steer block without an activity line reads idle. tests/unit/context-exhaustion-recovery.test.ts: six ordinary-text lines (including prose starting with "Error" and ordinary tool output) no longer match; four CLI-rendered lines still match; existing framed-error cases unchanged.
