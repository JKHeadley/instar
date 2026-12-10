# A Codex session at its empty prompt now reads as idle for profile changes

**What changed.** When a conversation's model or engine profile changes, the running session is replaced only once it reads idle. That idle reader only knew Claude Code's prompt, so a Codex session never read idle and the change waited on it forever. Now a Codex session reads idle when its input box is empty, showing only Codex's dim placeholder at the start of the line. Typed text, a turn in flight ("esc to interrupt"), a dialog, or a screen the reader cannot trust all read busy. If the screen cannot be captured at all, the reading is unconfirmed.

**Why.** On 8 Dec 2026 five Codex sessions had to be ended and refreshed by hand (Chief f548ae50), because their profile changes could never see them idle.

**What stays the same.** Claude Code sessions are read exactly as before. The Codex reading reuses the existing composer reader that message delivery already uses.

## What to Tell Your User

Nothing. A conversation moved to a new model or engine now switches over once its Codex session is idle, instead of waiting.
