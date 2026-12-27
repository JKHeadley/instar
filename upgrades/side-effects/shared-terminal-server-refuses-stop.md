# One stop command no longer ends every session on a machine: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 at 11:49 the clean-up line of a trial, tmux kill-server, ended every running session of all agents on one machine — surface: src/core/tmuxCleanServer.ts, the check before every new session

Tier 1. Runtime file: src/core/tmuxCleanServer.ts. Test file: tests/unit/headless-prompt-off-argv.test.ts, tests/integration/tmux-shared-server-refuses-stop.test.ts.

- **Harm removed.** On 26 December 2026 at 11:49 the clean-up line of a trial was meant for a private tmux server and reached the shared one. It ended every running session of all agents on that machine. Inside a session the variable TMUX is set and wins over TMUX_TMPDIR, so the plain command cannot see that it is at the wrong server.
- **Smallest change.** The check that runs before every new session also gives kill-server another meaning on the shared server: a command name tmux does not know. The command is then refused with an error code and a sentence that says what to do instead.
- **Left out on purpose.** Every private server, started with its own name, its own socket or its own folder, stays stoppable as before. Ending one session works as before. The way sessions are started, and the rule that a start is refused when no lasting server is proven, are unchanged.
- **Over-block and under-block.** Over-block: a person who wants to stop the shared server must take the protection off first, with one line. Under-block: shortened spellings and ending the process are not caught.
- **Failure.** If the server cannot be told, the session starts all the same, one line in the log says that the protection is missing, and the next session start tries again. If the read fails, the rule from before holds: no proven server, no start.
- **Does the server wait?** No further program start in the ordinary case: the one read asks three things. One more short call the first time on each server.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine protects its own server, with the next session it starts. Nothing is stored or shared between machines.
- **External surfaces.** Only somebody who types or runs tmux kill-server against the shared server sees something: the refusal.
- **Rollback.** Revert the change. Then once on each machine look first: tmux show-options -sv 'command-alias[90]'. Only when the answer begins with kill-server and refused is it ours; then take it off with tmux set-option -su 'command-alias[90]'. Any other text there belongs to somebody else and stays. A server started anew no longer has ours. LIVE: on with the installation.
- LIVE: on with the installation.

## Seen before

- **Searched:** every place in the source, scripts and tests that calls kill-server, every place that starts a tmux server or a session, open pull requests and the history of the file.
- **Found:** the source of Instar never calls it; two comments warn about it since June. Every test that stops a server names its own socket. All four ways to start an agent session pass the check that is changed here.
- **Reused:** that check, with its one read. The read now asks three things at once: is the server lasting, which server is it, and does it refuse already.
- **Honest limit:** this stops an accident, not an intention. A shortened spelling of the command still works, and so does ending the process itself.

## Constitution check

One completed run, 113 standards, three possible points, all answered. The third was right and the way back is corrected.

- **May an intended stop be refused as well?** Yes, and it stays possible: one line takes the refusal off, and the release note gives that line. The rule behind it is the harm that was seen: on 26 December 2026 one clean-up command ended every session of every agent on a machine. A check of the target cannot tell an accident from an intention here, because the accident reached exactly this target: the script believed it was on its own server. Every private server stays stoppable without any step, and so does a single session.
- **Is it shown that the real path tells the shared server from a private one?** The step reads the socket path from the server itself before it sets anything. The cases give it the shared path of macOS and of Linux and four others, among them another user's and a private folder, and only the first two are protected. The cases with real tmux run on a private socket that the test names as the shared one, because no test may touch the real shared server. What is still open is one look at a real shared server after the installation: it must show the entry by itself.
- **Can the way back remove somebody else's entry?** As it was written, yes. It now says to look first and to take the entry off only when it is ours; any other text at this place stays. The code never overwrites one.

## Framework generality

The shared tmux server carries the sessions of claude-code, codex-cli, gemini-cli and every other framework. The check is the same for all of them.
