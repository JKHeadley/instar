# Old conversation copies: stale "in use" notes stop piling up, and the safe cleanup is measured

<!-- bump: patch -->

## What Changed

- **"In use" notes are cleaned up.** A conversation's note is cleared when the conversation ends. At start, notes are cleared for conversations that are no longer running and have nothing open in that copy.
- **The cleaner sees links across both folders of copies.** It also no longer treats work merged into another branch as finished, and a failed removal no longer crashes its pass.
- **Copied library folders are marked.** A later cleaner can then tell them apart from real work.
- **A new measurement, on development agents only.** It reports in the disk report how many old conversation copies are provably safe to remove, and how much space that would free. Each verdict is double-checked. Nothing is removed yet.

## What to Tell Your User

- **Cleaning up old conversation copies**: "I now measure exactly how much space old conversation copies take and how much is safe to free. Removing them comes next, once the numbers show it's worth it."

## Summary of New Capabilities

| Capability | How to Use |
|-----------|-----------|
| Topic-worktree reclaim measurement | the disk report's topic-worktree line; `monitoring.diskSteward.topicWorktreeMeasure` (dev agents) |

## Evidence

On head bd626e239e (the repair-lane merge of main plus the connect-error fix), the four focused unit files pass: 126 of 126 tests (Studio, 2026-11-28 21:20 PT).
- `tests/unit/topic-worktree-reclaim-locks.test.ts`, 7 tests: release on end, a failed unlink keeps the lock, orphan release with records and with a live pane, cross-folder link, linked-worktree index lock.
- `tests/unit/topic-worktree-measure.test.ts`, 10 tests: every bucket and reason on a real repo, a passed deadline, an unparsable record, another machine's history, residue.
- `tests/unit/agent-worktree-reaper.test.ts`, 103 tests: the base filter, the fixtures, a wrong-base PR, and work merged into another branch counted as unmerged.
- `tests/unit/session-pane-census-connect-errors.test.ts`, 6 tests: only a missing tmux socket reads as no panes; any other connect error is unknown, so every lock is kept.
