- **Harm:** on 2026-12-22 the automatic restart of a Codex conversation that had never started was refused as busy, two times in one evening. A child process that had already exited was counted as work, and it stays listed as long as Codex runs.
- **Smallest change:** one pattern in the existing list of processes that never mean work. No setting removes this harm.
- **Left out on purpose:** a forced restart, a shorter wait after a refusal, a special case for PowerShell.

# Side-Effects Review — Group: an exited child process is not work

**Version / slug:** `group-exited-child-process`

**Change class:** correction — corrects: observed: on 2026-12-22 the restart of a Codex conversation that had never started was refused as busy, because a child process that had already exited was counted as work — surface: a conversation with nothing running in it can be restarted or moved

## Summary of the change

The shared list of processes that never mean work gets one more pattern: a child that has exited and was not collected by its parent. Linux shows it as `[name] <defunct>`, macOS as `<defunct>`. Tier 1, one entry in one runtime file.

## Composition

The single member is upgrades/side-effects/exited-child-process.md, with its plain record upgrades/side-effects/exited-child-process.eli16.md and its release fragment upgrades/next/exited-child-process.md.

## Decision-point inventory

- `BASELINE_PROCESS_PATTERNS` — modify — invariant: a process that has exited is not work in progress.

## 1. Over-block

Less than before: a conversation with nothing running is no longer refused a restart or move.

## 2. Under-block

None found. An exited process runs nothing and has no children. The pattern matches only the whole text the system shows for such an entry; a running command that contains the word still counts. A live process would have to give itself exactly this text as its whole command line; no known program does.

## 3. Level-of-abstraction fit

The shared list already says which processes are not work. Simplest sound route: one more entry there. A check in one caller only would leave the others with the wrong answer.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Every reader of the list gets the same answer: the restart and account move, the cleanup of quiet conversations, the stand-down and the progress notice. An exited child no longer keeps a quiet conversation open.

## 6. External surfaces

No route, setting or message changes.

## 7. Multi-machine posture

Machine-local by design: each server reads the processes of its own machine.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

An entry for a process that has ended no longer makes a conversation look busy. Shown with the reported process tree on the installed code; not yet run on the computer where it was seen.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, attempt or schedule is added; the limits of the automatic restart stay as they are.

## Evidence pointers

tests/unit/mcp-children-are-baseline.test.ts.

## Seen before

- **Searched:** the history of src/core/baselineProcessPatterns.ts and its tests, and the runtime code for "defunct".
- **Found:** #4930 made Claude Code's file watcher count as idle, and #4901 did so for Codex's own helper in account moves. Only the external process monitor knows exited entries.
- **Differs:** those were running helpers with a known name. This is an entry for a process that no longer runs, whatever its name was.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS, static review of every reader of the shared list, including the processor-time accounting and the stand-down list derived from it. An exited child has no running work and no remaining children that could be hidden. The anchored pattern leaves a live command, a tool shell beside the exited child and a command that only mentions the marker visible. The reviewer did not run the tests.
