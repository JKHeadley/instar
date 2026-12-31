# A session that changes its account keeps its conversation more surely: side effects

**Change class:** correction — corrects: observed: in December 2026 a session that was moved to another account started without its conversation, although the conversation was already there — surface: the move of a running session to another subscription account

Tier 1. Runtime file: src/core/QuotaAwareScheduler.ts, src/core/resumedSessionCheck.ts, src/core/SessionManager.ts, src/core/SessionRefresh.ts, src/commands/server.ts, src/server/middleware.ts. Test file: tests/unit/swap-verify-resume.test.ts, tests/unit/spawn-resume-fallback.test.ts, tests/e2e/subscription-swap-lifecycle.test.ts.

- **Harm removed.** A session was moved to another account and started there without its conversation, although the conversation had already been carried over. Seen in December 2026. The agent then had to go on without knowing what had been said.
- **Smallest change.** When the first start with the conversation does not come up, the conversation is there, and the session cannot go back to the old account, the agent tries once more with the conversation before it starts without it. A session counts as ended only after three looks within about a second.
- **Left out on purpose.** The cause of the first failed start, which is not proven, and a session that ends later than about three seconds after its start: there another part can still start it without the conversation.
- **Over-block and under-block.** One more try, and only when the conversation is really there and the old account cannot take the session back.
- **Failure.** In the worst case, when both starts with the conversation hang, the conversation is away up to a minute and a half longer than before, and then the session starts without it as it did before.
- **Does the server wait?** The server does not stand still. A request to move a session may now be answered after up to five and a half minutes instead of four, because three checks can follow each other.
- **Layer and authority.** No new authority. Who may move a session and to which account is decided as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A move happens on the machine where the session runs. Nothing new is sent between machines.
- **External surfaces.** The record of a move and the answer of the route can hold a new result, "resume-second-try-kept". It counts as a move that worked. The log gets a few more words about a session that ended.
- **Rollback.** Revert the commit. Moves behave as before; the new result in old records is only a word.
- LIVE: on with the installation

## Seen before

- **Searched:** the way of a move from the first start to the fresh start, everybody who asks whether a session is alive, and everybody who reads the result of a move.
- **Found:** after one failed start the move went back to the old account or began without the conversation. A single look decided that a session had ended.
- **Reused:** the same restart, the same check and the same record of moves. The second try uses them once more.
- **Who reaches it:** every move of a session to another account, by itself or by request.

## Constitution check

One completed run on 29 December 2026, 113 standards, five possible points, all answered.

- **May a session start without its conversation at all?** That is the old last step, and it stays. Without it the person would have no session. This change makes it rarer, because the conversation gets one more chance before it.
- **Why exactly one more try?** Each try can take up to ninety seconds, and the person waits. One more try helps when the first failure was a passing one. A session that fails twice in a row gets the fresh start, as before.
- **Can three looks still be wrong?** Yes, but less easily than one. That is why the log now says how the ended session looked. If its window is still open, the look itself has to be repaired. Before the second try the first program is stopped, so two never run beside each other.
- **Where do three seconds and ninety seconds come from?** Both are older than this change. After about three seconds another part of the program may start a fresh session under the same name, so the three looks have to end before that. Ninety seconds is the existing limit of the check.
- **Is the check after the installation left open?** No task is left without an owner. The project that watches the moves counts the new result beside the old one in the record of moves, and it has asked for the hour of the landing. The behavior itself is tested before the change lands.

## Framework generality

The second try is for sessions whose start is checked after a move, today those of Claude Code. Codex sessions are not checked this way and keep their behavior. A program that is checked later gets the second try without further work.
