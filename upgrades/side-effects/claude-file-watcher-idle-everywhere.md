# Claude file watcher idle for every busy reader side effects

**Change class:** correction — corrects: observed: every idle Claude Code session in a git folder read as busy to the reaper's busy check, the recovery kill check, the update gate and the stand-down drain, because Claude Code's resident git file watcher shell matches the tool-shell rule — surface: idle Claude sessions are recognised as idle by every process-tree reader, while anything the watcher starts, or any altered watcher command, still reads as work

Tier 1. Three runtime files change: src/core/SessionManager.ts, src/core/standDownDrain.ts and src/core/baselineProcessPatterns.ts (comment only). One test file changes: tests/unit/mcp-children-are-baseline.test.ts.

- **Over-block.** None added. A process now reads idle only when its whole command line matches the existing anchored CLAUDE_FILE_WATCHER_PATTERN, which the swap work gate already used.
- **Under-block.** A turn with no child process, where the model is still generating, was never protected by the process check. It is covered by the main-process CPU check in the reaper, the pane check in isSessionActivelyWorking and the transcript probe in recovery. If `ps` truncates a command line, the match fails and the session reads busy, which is the safe direction.
- **Layer and authority.** The rule moves from one caller's option into the shared tree walk and the drain's own walk, so both walkers agree. It adds no new power to act. The kill-side readers regain the idle answer they were designed to give. See docs/signal-vs-authority.md.
- **Interactions.** Readers of computeHasActiveProcesses: the reap guard's active-process keep, the recovery kill check, the update gate, isSessionActivelyWorking and checkSessionWorkState. drainProcessShape feeds the stand-down drain close. hasLiveToolShell matches only Claude's snapshot shell and is unaffected. The residentProcesses parameter, which only the swap gate used for this pattern, is removed.
- **External surfaces.** No route, setting or result value changes. Idle Claude sessions in git folders can now be reaped, recovered, updated under and drained as designed.
- **Multi-machine posture.** Machine-local: process trees belong to the machine that runs the session.
- **Rollback.** Revert the commit. There is no flag, migration or state repair.

## Seen before

- **Searched:** main's history and source for `CLAUDE_FILE_WATCHER_PATTERN`, `fsmonitor--daemon`, `residentProcesses` and `drainProcessShape`.
- **Found:** 2026-12-21, the landed account-move change, which added the pattern for the swap work gate only and noted that the kill-side readers keep counting it.
- **Differs:** this applies the same anchored pattern to every reader, including the stand-down drain's own tree walk.
