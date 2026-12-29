# A letter from a Codex session names the session that sent it

## What Changed

When a conversation runs on Codex and your agent writes to another agent, the letter is now checked like one from a Claude conversation: only one session speaks in a conversation with another agent at a time. Before, the sending tool did not know which session it worked for, so the check was skipped and an alert was raised. An answer to such a letter now also finds its way back to the Codex conversation that asked.

## What to Tell Your User

Nothing to do. Two conversations of your agent no longer answer the same agent at the same time when one of them runs on Codex. New for Codex sessions: when two of them write to the same agent in the same conversation, the second letter is held back for up to 90 seconds. The session that wrote it is told and can send it again, and the other agent may get a short notice, at most one every five minutes. A Codex session that is already running gets this at its next start.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The real Codex program, in six versions from 0.150.0 to 0.180.0, started the real sending tool, and the tool sent a letter to a listener on the same machine, all with invented names: with the option the letter carried the exact name in all six; without it, tried on 0.172.0 and 0.180.0, it named no session. With no name set, the tool started as before (the same two versions). Strict reading of the settings on 0.180.0 accepts the option. Every letter without a name that could be traced to the call that sent it came from the ordinary sending tool in a Codex session. Three new cases fail without the change: the name is passed on in both launch modes and nothing else is; a letter of a Codex session is checked and goes out; a second session is told who speaks and can send once that session is gone. A fourth holds that a letter without a name still goes out and still raises the alert. Not run: the one case of tests/e2e/codex-worker-local-api-lifecycle.test.ts, "reaches /health from a real workspace-write worker despite a false user config". It is switched off in main itself, because it spends a real Codex turn, and this change does not touch it.
