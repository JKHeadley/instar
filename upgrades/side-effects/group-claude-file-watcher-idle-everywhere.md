# Side-Effects Review — Group: Claude file watcher idle for every busy reader

**Version / slug:** `group-claude-file-watcher-idle-everywhere`

**Change class:** correction — corrects: observed: every idle Claude Code session in a git folder read as busy to the reaper's busy check, the recovery kill check, the update gate and the stand-down drain, because Claude Code's resident git file watcher shell matches the tool-shell rule — surface: idle Claude sessions are recognised as idle by every process-tree reader, while anything the watcher starts, or any altered watcher command, still reads as work

## Summary of the change

The shared process-tree busy check and the stand-down drain treat Claude Code's git file watcher as idle for every caller, not only for the swap work gate. Tier 1.

## Composition

The single member is upgrades/side-effects/claude-file-watcher-idle-everywhere.md, with its plain record upgrades/side-effects/claude-file-watcher-idle-everywhere.eli16.md and its release fragment upgrades/next/claude-file-watcher-idle-everywhere.md.

## Decision-point inventory

- `SessionManager.computeHasActiveProcesses` — modify — a process whose whole command matches CLAUDE_FILE_WATCHER_PATTERN is idle; its children are still judged.
- `standDownDrain.drainProcessShape` — modify — the same rule in the drain's own tree walk.

## 1. Over-block

None added; the pattern is anchored at both ends and literal.

## 2. Under-block

A generating turn with no child process is covered by the CPU, pane and transcript checks, as before.

## 3. Level-of-abstraction fit

The rule sits in the two shared tree walkers, so every reader agrees.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

A literal pattern match on one known resident helper. No model call is added.

## 5. Interactions

The reap guard keep, the recovery kill check, the update gate, isSessionActivelyWorking, checkSessionWorkState and the drain close now read idle Claude sessions as idle. hasLiveToolShell is unaffected.

## 6. External surfaces

No route, setting or result value changes.

## 7. Multi-machine posture

Machine-local.

## 8. Rollback cost

Revert the commit. No flag, migration or state repair.

## Conclusion

A small correction that lets the kill-side readers give the idle answer they were designed to give. No live run.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts no action. It changes only what existing checks read.

## Evidence pointers

tests/unit/mcp-children-are-baseline.test.ts.

## Seen before

- **Searched:** main's history and source for `CLAUDE_FILE_WATCHER_PATTERN`, `fsmonitor--daemon`, `residentProcesses` and `drainProcessShape`.
- **Found:** 2026-12-21, the landed account-move change, which added the pattern for the swap work gate only.
- **Differs:** this applies the same pattern to every reader, including the drain.

## Second-pass review

**Reviewer:** an independent review agent that read only the patch and a list of questions, not the author's reasoning; the non-author reviewer

Concur. An independent reviewer read the patch and traced every caller: the reap guard keep, the recovery kill check, the update gate, isSessionActivelyWorking, the swap work gate and the drain close. It found that the watcher's children are still judged and that no agent tool shell can match the anchored pattern. It traced all nine still-busy rows by hand through both walkers and found no other test that asserts the old behaviour. Its note: idle Claude sessions in git folders used to read busy everywhere, which switched off those checks for them; generating turns stay covered by the CPU, pane and transcript checks.
