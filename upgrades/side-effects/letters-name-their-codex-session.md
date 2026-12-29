# A letter from a Codex session names the session that sent it: side effects

**Change class:** correction — corrects: observed: between 2026-12-22 and 2026-12-28, letters to other agents went out without the check that one session speaks per conversation, because they named no session — surface: letters that a Codex session sends to another agent

Tier 1. Runtime file: src/core/frameworkSessionLaunch.ts. Test file: tests/unit/frameworkSessionLaunch.test.ts, tests/integration/threadline/negotiator-send-gate.test.ts.

- **Harm removed.** Two sessions of one agent could answer the same other agent at the same time. The letters of a Codex session named no session, so the check that one session speaks per conversation was skipped and only raised an alert.
- **Smallest change.** The launch of a Codex session now lets the sending tool see one variable, the name of the session.
- **Left out on purpose.** The rule about who speaks and for how long, the limit it is measured by, and the way a letter without a name is treated: it still goes out, with its alert. The server does not guess a name.
- **Over-block and under-block.** None known.
- **Failure.** If the session has no name, Codex ignores the option and the tool starts as before; the letter goes out with its alert.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by design: each machine starts its own sessions and names them. The rule across machines is unchanged.
- **External surfaces.** Another agent may get the existing fixed holding notice, at most one every five minutes, where it got a second letter before.
- **Rollback.** Revert the commit. No stored form changes.
- LIVE: on with the installation, for every Codex session started after it

## Seen before

- **Searched:** every way a session name reaches the sending tool, for both ways of connecting it, and earlier changes of the Codex launch.
- **Found:** connecting the tool over local HTTP passes the same variable already. The local program never got it.
- **Differs:** only the launch of the local program changes.

## Constitution check

One completed run on 28 December 2026, 113 standards, three possible points, all answered here; the code stays.

- **Are the 90 seconds a rule where judgment belongs?** The point is about the existing check, which this change does not touch. The 90 seconds do not decide whether a letter is good. They say how long the session that wrote last is taken to be still speaking, and they end by themselves. A handover needs no judgment either: when the first session has ended, or has been silent for 90 seconds, the next one speaks. The sender is told at once.
- **Can the limit of one notice every five minutes hide something urgent?** Also the existing check. The notice is a fixed sentence that says another session will answer; it never carries the content of a letter. Nothing urgent is in it that could be lost. The session whose letter is held back is told every time, without a limit.
- **Was the original failure shown to stop with the real sending tool?** Right when it was asked: the first trial used a stand-in for the tool. It was repeated with the real Codex program and the real sending tool together, on six versions from 0.150.0 to 0.180.0. Without the option the letter that reached the listener named no session, with it the exact name. From there on the two cases on the real send route show that the check runs under this name.

## Framework generality

- **Claude Code** passes the environment of the session to its tools; the name arrived before and arrives now.
- **Codex** is what this repairs, in the interactive and the headless launch.
- **Others** do not use this launch option. None of the letters that could be traced came from them.
