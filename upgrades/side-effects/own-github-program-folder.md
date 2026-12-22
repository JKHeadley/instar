# Own GitHub program folder side effects

**Change class:** capability — ladder: not applicable: no setting or switch is added, and nothing changes until a file is placed for the agent

Tier 1. One runtime file changes: src/core/githubRuntime.ts, five lines of code. One test file changes: tests/unit/github-runtime.test.ts.

- **Harm removed.** The server's GitHub reads were slow or failed on a bad line; this cost 44 minutes of a test lane on 2026-12-21, and three passed changes were waiting at one moment on 2026-12-22.
- **Smallest change.** One more candidate in front of an existing list. The existing check that a candidate is an executable file covers a missing one.
- **Left out on purpose.** An environment variable, which would also need the server's parent changed and started anew; a place inside the project, which could bring its own program; a place shared by all agents of one user; any knowledge of proxies or relays in the code; any change to who may land.
- **Over-block.** None. Nothing is refused that was allowed before.
- **Under-block.** The landing watcher, the local verifier and the landing script they start all use this lookup. Git's own downloads, and the few places elsewhere in the server that start `gh` by name, stay as they are.
- **Layer and authority.** The choice is made in the one function that already chose the program. No new power to act. See docs/signal-vs-authority.md.
- **Interactions.** The found program is kept for five minutes, as before, so a new file is used within that time. If the file is removed inside that time, calls fail until the five minutes end; a script placed there is therefore switched off by its own switch, never by removing it. A broken program that is marked executable passes the check, and calls then fail; it should be tried by hand when it is placed. The program receives the agent's GitHub token, as every `gh` program did before. Two projects of one user whose folders have the same name share one place.
- **External surfaces.** No route, setting or message changes.
- **Multi-machine posture.** Machine-local by design: a network line belongs to one machine. The file is not copied to other machines by this change.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of src/core/githubRuntime.ts and its sister src/core/resolveGhBinary.ts, and the tree for the new folder name.
- **Found:** resolveGhBinary.ts accepts a path from the variable INSTAR_GH_PATH, for the project stage check only. Nothing for the server's landing reads.
- **Differs:** a variable does not reach the server through its parent today; a file in a fixed place does, without a restart.
