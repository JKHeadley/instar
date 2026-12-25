# Side-Effects Review — A running session keeps its sending credential when the server restarts

**Version / slug:** `group-running-session-keeps-its-sending-credential`

**Change class:** correction — corrects: observed: on 24 December 2026 the answer of a private session on Linux was refused with invalid-origin-token after the server had restarted 24 minutes into the session — surface: answers of sessions that are running when the server restarts

## Three questions

1. **Harm removed, and how often:** on 24 December 2026 one session was hit, a test conversation on the Linux machine: before the restart of the server its answer arrived, after it the answer was refused with `invalid-origin-token`. Every private session on Linux that is running at an update is hit in the same way, until it ends. Before today it did not show, because these sessions could not reach the server at all.
2. **Smallest change:** when the server starts and finds a running session, it looks at the credential in the environment of that session. If its fingerprint is the one stored for exactly this session, it stays. Otherwise a new one is made, as before.
3. **Left out on purpose:** a session that was already given a second credential before this change keeps failing until it ends; on 24 December 2026 that is one test conversation. The words of the reply script for such a refusal ("may already be delivered") are wrong and are not touched; with this change the case should not come up.

## What is known and what is inferred

- Known: the credential is made when a session starts and put into its environment. The server stores only the fingerprint, on disk.
- Known: a private session on Linux runs in a sandbox that does not reach tmux, so it only ever has the credential of its start.
- Known: nothing in the history gives a reason for the exchange at a restart, except that the raw value is not stored. The value is in the environment of the session itself.
- Known: one more reading of tmux for each running session at a server start, one after the other, without holding the server up. If it fails, the session is reported as unavailable, exactly as with the reading just before it.
- Known: a credential that somebody copied would also live longer than one run of the server. It was never seen, and it still ends with its session.

## What changes

- `src/messaging/telegram-origin/OriginSessionRegistry.ts`: the current credential of a session is kept when it is handed in.
- `src/messaging/telegram-origin/TelegramOriginRuntime.ts`: hands it through.
- `src/core/SessionManager.ts`: reads it from the session's environment at a server start, and writes only when a new one was made.
- `tests/unit/telegram-origin/session-manager-origin-lifecycle.test.ts`: the credential of the start works after a restart; a missing or foreign one is replaced and stops working. The old case asked for the opposite and is changed.
- `tests/unit/telegram-origin/origin-session-registry.test.ts`: a credential of another session, an earlier one and a revoked one are not kept.

## 1. Over-block

None. A session that does not hold its current credential gets a new one as before.

## 2. Under-block

A credential can now be older than one run of the server. It is never older than its session.

## 3. Level-of-abstraction fit

In the register that owns the credentials.

## 4. Signal vs authority compliance

No new authority. The credential is valid only while that session lives, on this machine, and is revoked at its end. A session started without credentials is still revoked first and never given one.

## 4b. Judgment-point check

No judgment: an exact comparison of fingerprints.

## 5. Interactions

The binding of the session (model, account folder, incarnation) is renewed at each start as before. Replies that were queued with an earlier credential are still attributed.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

An answer no longer gets lost because the agent was updated in the middle of a conversation.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: this is it: the exchange that nobody needed is gone.

## 7. Multi-machine posture
machine-local BY DESIGN: Each machine has its own register; a credential is valid only on the machine that made it, as before.

## Team posture
It repairs answers in the private conversations of team members on Linux. Who sees what is not touched.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the history of the register, its tests, and open changes on the three files
- **Found:** the change that lets private sessions on Linux reach the server at all; this fault showed behind it
- **Differs:** that one repairs the way to the server, this one the credential after a restart.

## Constitution check

24 December 2026, 17:10 PT, on the final text: one run, completed, one point: sessions that were already given a second credential before this change keep failing until they end. Answer: right, and it needs no later work: on 24 December 2026 that is one test conversation, and it is over when that session ends.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), and Identity and Security Levels: no objection. 2026-12-24.
