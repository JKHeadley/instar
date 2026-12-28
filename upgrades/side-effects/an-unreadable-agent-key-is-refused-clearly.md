# An agent key that cannot be read is refused clearly: side effects

**Change class:** correction — corrects: observed: a review on 18 November 2026 showed that an agent key which could not be read made every request with the ordinary agent key end in an internal error 500 — surface: the check of the key at the server and the message at its start

Tier 1. Runtime file: src/server/middleware.ts, src/server/AgentServer.ts, src/commands/server.ts, src/core/Config.ts. Test file: tests/unit/auth-middleware-live-token.test.ts, tests/unit/telegram-reply-recoverable-classification.test.ts, tests/integration/dashboard-scoped-session-token.test.ts, tests/e2e/health-detail-authed-alive.test.ts.

- **Harm removed.** A review on 18 November 2026 showed it: when the key of the agent stands in its settings but cannot be read, every request with the ordinary agent key ended in an internal error 500, and the server said nothing about it at its start. Since 27 December 2026 it is worse: with a PIN set, such a server does not start at all, because the mark of the PIN is signed with the key (seen in the test on that day). Who looked for the cause had no word to go by.
- **Smallest change.** Such a key is answered with 503 and the words "agent-key-unavailable", and the start of the server says it in one plain sentence. Nothing is repaired by itself.
- **Left out on purpose.** An agent without any key works as before. The key is not read again by itself, not written and not replaced. If it becomes unreadable while the server runs, unlocks by PIN of the last 15 minutes end and the PIN is asked for once more.
- **Over-block and under-block.** Over-block: a key written as the number 0 or as "false" counted as no key before, now it is refused with 503. Under-block: none new; an unreadable key never opens anything.
- **Failure.** The unreadable key is the failure this is about: requests with the ordinary key get 503, those without one 401. The health answer without details stays open. If the key becomes unreadable while the server runs, the PIN is asked for again.
- **Does the server wait?** No.
- **Layer and authority.** The server refuses with 503 where it failed with 500. It opens nothing new. A key written as 0 or false is no longer read as "no key". See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine judges its own key, as before. Another machine that asks a machine with an unreadable key gets the 503 instead of a 500.
- **External surfaces.** Requests with the ordinary agent key can get the new answer 503 {"error":"agent-key-unavailable"}. Before, they got a 500 in the same case.
- **Rollback.** Revert the commit. No stored data changes.
- LIVE: on with the installation.

## Seen before

- **Searched:** the check of the key, its callers, and earlier changes.
- **Found:** a much larger change of November wanted this together with reading the key again and a notice; it was closed. This is only its first part.
- **Not a repeat:** on main a server with a PIN and such a key does not even start since 27 December 2026, because the mark of the PIN is signed with the key; without a PIN a request ends in the error 500. The four new cases show it.
- **Honest limit:** the fault was found by a review. How often it happened in use was not counted.

## Constitution check

One completed run, 113 standards, one possible point, answered here; the code stays.

- **The answer 503 tells a caller that the key of the agent cannot be read, although the caller has not proved who they are.** True, it names the state and nothing else: no key, no part of it, no place where it is kept. Before, the same caller got an internal error 500 at the same point, so that something was wrong could be seen before as well. The own helpers of the agent cannot prove themselves in this state, and they are the ones who need the word. A caller without any key gets the ordinary 401.

## Framework generality

The check stands at the server, in front of every session. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.
