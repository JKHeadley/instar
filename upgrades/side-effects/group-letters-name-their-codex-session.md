- **Harm:** two sessions of one agent could answer the same other agent at the same time. The letters of a Codex session named no session, so the check that one session speaks per conversation was skipped and only raised an alert.
- **Smallest change:** the launch of a Codex session now lets the sending tool see one variable, the name of the session.
- **Left out on purpose:** the rule about who speaks and for how long, the limit it is measured by, and the way a letter without a name is treated: it still goes out, with its alert. The server does not guess a name.

# Side-Effects Review — Group: a letter from a Codex session names the session that sent it

**Version / slug:** `group-letters-name-their-codex-session`

**Change class:** correction — corrects: observed: between 2026-12-22 and 2026-12-28, letters to other agents went out without the check that one session speaks per conversation, because they named no session — surface: letters that a Codex session sends to another agent

## Summary of the change

codexThreadlineMcpFlags adds one override: mcp_servers.threadline.env_vars=["INSTAR_SESSION_NAME"]. Both Codex launch modes use this function. Tier 1.

## Composition

The single member is upgrades/side-effects/letters-name-their-codex-session.md, with its plain record upgrades/side-effects/letters-name-their-codex-session.eli16.md and its release fragment upgrades/next/letters-name-their-codex-session.md.

## Decision-point inventory

None new. The existing check gets the fact it needs.

## 1. Over-block

A Codex session can now be kept back, which is the purpose of the check and what Claude sessions meet today. Looked up in the code: a letter is kept back only while another session that is still running has written in the same conversation within the last 90 seconds. The answer then says that the letter was not accepted and names the session that speaks, so the sender can send it again. A case holds both halves.

## 2. Under-block

A script that calls the server without a name is still not checked and still raises the alert. A Codex session started before the installation keeps its old launch until its next start.

## 3. Level-of-abstraction fit

Simplest sound route: the launch, because the name is lost there. A second way to find the name on the server would be a guess.

## Framework generality

- **Claude Code** passes the environment of the session to its tools; the name arrived before and arrives now.
- **Codex** is what this repairs, in the interactive and the headless launch.
- **Others** do not use this launch option. None of the letters that could be traced came from them.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The server also uses the name to find the conversation of the session that sends. An answer to a letter of a Codex session therefore finds its way back to that conversation, as for Claude sessions. An option Codex does not know can keep it from starting, as happened with another option on 2026-12-11; that is why this one was tried with the real program.

## 6. External surfaces

Another agent may get the existing fixed holding notice, at most one every five minutes, where it got a second letter before.

## 7. Multi-machine posture

Machine-local by design: each machine starts its own sessions and names them. The rule across machines is unchanged.

## 8. Rollback cost

Revert the commit. No stored form changes.

## Conclusion

Every letter of a named session is checked, whichever program the session runs on. The real Codex program, in six versions from 0.150.0 to 0.180.0, started the real sending tool, and the tool sent a letter to a listener on the same machine, all with invented names: with the option the letter carried the exact name in all six; without it, tried on 0.172.0 and 0.180.0, it named no session. With no name set, the tool started as before (the same two versions). Strict reading of the settings on 0.180.0 accepts the option. Every letter without a name that could be traced to the call that sent it came from the ordinary sending tool in a Codex session.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, start or repeat is added.

## Evidence pointers

tests/unit/frameworkSessionLaunch.test.ts, tests/integration/threadline/negotiator-send-gate.test.ts. The real Codex program, in six versions from 0.150.0 to 0.180.0, started the real sending tool, and the tool sent a letter to a listener on the same machine, all with invented names: with the option the letter carried the exact name in all six; without it, tried on 0.172.0 and 0.180.0, it named no session. With no name set, the tool started as before (the same two versions). Strict reading of the settings on 0.180.0 accepts the option. Every letter without a name that could be traced to the call that sent it came from the ordinary sending tool in a Codex session.

## Seen before

- **Searched:** every way a session name reaches the sending tool, for both ways of connecting it, and earlier changes of the Codex launch.
- **Found:** connecting the tool over local HTTP passes the same variable already. The local program never got it.
- **Differs:** only the launch of the local program changes.

## Constitution check

One completed run on 28 December 2026, 113 standards, three possible points, all answered here; the code stays.

- **Are the 90 seconds a rule where judgment belongs?** The point is about the existing check, which this change does not touch. The 90 seconds do not decide whether a letter is good. They say how long the session that wrote last is taken to be still speaking, and they end by themselves. A handover needs no judgment either: when the first session has ended, or has been silent for 90 seconds, the next one speaks. The sender is told at once.
- **Can the limit of one notice every five minutes hide something urgent?** Also the existing check. The notice is a fixed sentence that says another session will answer; it never carries the content of a letter. Nothing urgent is in it that could be lost. The session whose letter is held back is told every time, without a limit.
- **Was the original failure shown to stop with the real sending tool?** Right when it was asked: the first trial used a stand-in for the tool. It was repeated with the real Codex program and the real sending tool together, on six versions from 0.150.0 to 0.180.0. Without the option the letter that reached the listener named no session, with it the exact name. From there on the two cases on the real send route show that the check runs under this name.

## Second-pass review

**Reviewer:** The maturation build session, which wrote the change, so this is not an independent reading. The independent reader of the code is No Security Stalls.

**Verdict:** PASS on the code, on 28 December 2026, by reading and by trying the option with the real Codex program and the real sending tool. The proof are the runs named in this record, not this reading.

1. Exactly one variable is passed on, the name of the session. No key, no token, no wildcard.
2. Both Codex launch modes use the one function that was changed. The HTTP way of connecting the tool is untouched; it passes the name already.
3. A session without a name starts its tool as before.
4. What the check does with the name was read in the code and is held by a case: it keeps a letter back only while another running session has written in the same conversation within the last 90 seconds, and it tells the sender.
