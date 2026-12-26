# A Codex session that has finished its turn is no longer called stuck

## What Changed

A Codex session that has finished its turn and waits for your next message is no longer reported as possibly stuck. A session that really hangs is still reported.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Counted on 26 December 2026 in one agent's own watcher record since 22 November, beside times and kinds of entries in its session files: 587 verdicts, 400 checkable, in 400 of them the turn had ended. Whether the task was finished is not known and not claimed. After installation the same record shows the effect: each remembered rest writes one line "suppressed_resting". Fifteen cases with made-up screens and two in a private tmux with a small stand-in program, all through the wiring that the server uses. A resting Codex session: found once, no key press, no notice, also when the first two readings of its screen give nothing and when two sessions rest at once. Still reported: a draft, a hanging turn, an open dialog, a screen that changed while it was read, no screen, a reading that fails, and a session that rested, got new work and hung. A Claude session with an unsent text gets its Enter as before. Eight of the seventeen fail without the change. That Codex sessions at rest were really reported as stuck is shown by the record, not by these cases. What a real Codex draws is not proven by them; that was tried separately on Codex 0.177.3 and, on 26 December 2026, on one real session of Codex 0.180.0, which was recognised as resting after a finished turn with a short answer.
