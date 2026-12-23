# An exited child process is not work: side effects

**Change class:** correction — corrects: observed: on 2026-12-22 the restart of a Codex conversation that had never started was refused as busy, because a child process that had already exited was counted as work — surface: a conversation with nothing running in it can be restarted or moved

Tier 1. Runtime file: src/core/baselineProcessPatterns.ts, one entry in one list. Test file: tests/unit/mcp-children-are-baseline.test.ts.

- **Harm removed.** A conversation with an uncollected exited child read as busy for as long as its engine ran, so every normal restart or account move of it was refused.
- **Smallest change.** One pattern in the existing list of processes that never mean work.
- **Which setting removes it.** None.
- **Left out on purpose.** A forced restart for this rule; a shorter wait after a refusal; a special case for PowerShell.
- **Over-block.** Less than before.
- **Under-block.** None found. An exited process runs nothing and has no children. The pattern matches only the whole text that the system shows for such an entry, so a running command that contains the word still counts. A live process would have to give itself exactly this text as its whole command line; no known program does.
- **Layer and authority.** The shared list already decides which processes are not work. See docs/signal-vs-authority.md.
- **Interactions.** Every reader of the list gets the same answer: the restart and account move, the cleanup of quiet conversations, the stand-down and the progress notice. An exited child no longer keeps a quiet conversation open.
- **External surfaces.** No route, setting or message changes.
- **Multi-machine posture.** Machine-local by design: each server reads the processes of its own machine.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of src/core/baselineProcessPatterns.ts and its tests, and the runtime code for "defunct".
- **Found:** #4930 made Claude Code's file watcher count as idle, and #4901 did so for Codex's own helper in account moves. Only the external process monitor knows exited entries.
- **Differs:** those were running helpers with a known name. This is an entry for a process that no longer runs, whatever its name was.
