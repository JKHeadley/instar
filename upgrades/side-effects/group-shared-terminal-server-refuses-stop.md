- **Harm:** on 26 December 2026 at 11:49 the clean-up line of a trial was meant for a private tmux server and reached the shared one. It ended every running session of all agents on that machine. Inside a session the variable TMUX is set and wins over TMUX_TMPDIR, so the plain command cannot see that it is at the wrong server.
- **Smallest change:** the check that runs before every new session also gives kill-server another meaning on the shared server: a command name tmux does not know. The command is then refused with an error code and a sentence that says what to do instead.
- **Left out on purpose:** every private server, started with its own name, its own socket or its own folder, stays stoppable as before. Ending one session works as before. The way sessions are started, and the rule that a start is refused when no lasting server is proven, are unchanged.

# Side-Effects Review — Group: one stop command no longer ends every session on a machine

**Version / slug:** `group-shared-terminal-server-refuses-stop`

**Change class:** correction — corrects: observed: on 26 December 2026 at 11:49 the clean-up line of a trial, tmux kill-server, ended every running session of all agents on one machine — surface: src/core/tmuxCleanServer.ts, the check before every new session

## Summary of the change

The check before each new session sets one server option of tmux on the shared server, so that kill-server is an unknown command there. Tier 1, the lightest of the review levels: one option, no stored field, no route; undone by one line or a revert.

## Composition

The single member is upgrades/side-effects/shared-terminal-server-refuses-stop.md, with its plain record upgrades/side-effects/shared-terminal-server-refuses-stop.eli16.md and its release fragment upgrades/next/shared-terminal-server-refuses-stop.md.

## Decision-point inventory

One: is this the shared server? Decided by the socket path the server itself names, compared with the ordinary folder of this user.

## 1. Over-block

Somebody who really means to end every session is refused once and told what the command would do. One line takes the protection off.

## 2. Under-block

A shortened spelling of the command, and ending the process of the server, still work. The protection is missing on a running server until the next session is started there. The same holds after a restart of the computer: the agent server may start the shared server itself, and the protection comes with the first session.

## 3. Level-of-abstraction fit

Simplest sound route: the shared terminal server itself, because every way to reach it ends there, also a script that knows nothing of Instar.

## Framework generality

The shared tmux server carries the sessions of claude-code, codex-cli, gemini-cli and every other framework. The check is the same for all of them.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Two agents may set the same option at the same moment; both write the same text. An entry somebody else made at this place is never overwritten; the server is then not protected.

## 6. External surfaces

Only somebody who types or runs tmux kill-server against the shared server sees something: the refusal.

## 7. Multi-machine posture

Each machine protects its own server, with the next session it starts. Nothing is stored or shared between machines.

## 8. Rollback cost

Revert the change. Then once on each machine look first: tmux show-options -sv 'command-alias[90]'. Only when the answer begins with kill-server and refused is it ours; then take it off with tmux set-option -su 'command-alias[90]'. Any other text there belongs to somebody else and stays. A server started anew no longer has ours. LIVE: on with the installation.

## Conclusion

The command that ended every session on 26 December is refused on the shared server and still works on private ones. Tried by hand on a private tmux 3.8 server on 26 December 2026: refused with error code 1 as a plain command, at the end of a command list and from inside a session; the session lived each time. The six entries tmux brings itself stayed.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added. The check runs when a session is started.

## Evidence pointers

tests/unit/headless-prompt-off-argv.test.ts, tests/integration/tmux-shared-server-refuses-stop.test.ts. Tried by hand on a private tmux 3.8 server on 26 December 2026: refused with error code 1 as a plain command, at the end of a command list and from inside a session; the session lived each time. The six entries tmux brings itself stayed.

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

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code on 26 December 2026.

**Verdict:** PASS on the code

1. Nothing new keeps a session from starting. A failed setting is one line in the log, and a failed read is judged as before.
2. Only the ordinary socket of the same user counts as the shared server. Private servers stay stoppable.
3. An older tmux that answers only the first question is used as before and is simply not protected.
4. The reader tried the refusal on a private server of its own: error code 1, the sentence, the session alive; taken off again, the server stops.
5. Asked for and done: the release note says that the command is refused also when a person types it, and how to take the protection off.
