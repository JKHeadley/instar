- **Harm:** a session was moved to another account and started there without its conversation, although the conversation had already been carried over. Seen in December 2026. The agent then had to go on without knowing what had been said.
- **Smallest change:** when the first start with the conversation does not come up, the conversation is there, and the session cannot go back to the old account, the agent tries once more with the conversation before it starts without it. A session counts as ended only after three looks within about a second.
- **Left out on purpose:** the cause of the first failed start, which is not proven, and a session that ends later than about three seconds after its start: there another part can still start it without the conversation.

# Side-Effects Review — Group: a session that changes its account keeps its conversation more surely

**Version / slug:** `group-moved-session-keeps-its-conversation`

**Change class:** correction — corrects: observed: in December 2026 a session that was moved to another account started without its conversation, although the conversation was already there — surface: the move of a running session to another subscription account

## Summary of the change

QuotaAwareScheduler tries one more start with the conversation on the same account when the old account cannot take the session and the conversation file was seen in the new one. resumedSessionCheck says "exited" only after three looks. SessionRefresh keeps the restarted session known, so that the start after a second failure treats it as its own. The wait of an earlier start of a move ends quietly when the same session was started again meanwhile, so its text is not typed twice.

## Composition

The single member is upgrades/side-effects/moved-session-keeps-its-conversation.md, with its plain record upgrades/side-effects/moved-session-keeps-its-conversation.eli16.md and its release fragment upgrades/next/moved-session-keeps-its-conversation.md.

## Decision-point inventory

Whether a second try is made: the old account cannot take the session, the conversation was seen in the new account, no new sign-in is needed there, and no other live session has taken over. Whether a session has ended: three looks in a row say so.

## 1. Over-block

A session that has really ended is recognized about one second later than before.

## 2. Under-block

When a session ends later than about three seconds after its start, another part can still answer with a start without the conversation. When a move does not find its conversation in the new account, it starts without it as before. The cause of the first failed start is not proven; the new log words will show whether the first look was wrong.

## 3. Level-of-abstraction fit

Simplest sound route: the second try stands where the move already decides what follows a failed start, and it uses the existing restart and check.

## Framework generality

The second try is for sessions whose start is checked after a move, today those of Claude Code. Codex sessions are not checked this way and keep their behavior. A program that is checked later gets the second try without further work.

## 4. Signal and authority

No new authority. Who may move a session and to which account is decided as before. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model judges anything. Whether a session has ended is read from the program that holds the session, three times instead of once.

## 5. Interactions

Before each restart the existing question is asked whether another live session holds the name or the conversation; then nothing is stopped or started. An ordinary start is unchanged: a person's first message is still typed. The project that watches moves has adapted its times to the longer wait.

## 6. External surfaces

The record of a move and the answer of the route can hold a new result, "resume-second-try-kept". It counts as a move that worked. The log gets a few more words about a session that ended.

## 7. Multi-machine posture

A move happens on the machine where the session runs. Nothing new is sent between machines.

## 8. Rollback cost

Revert the commit. Moves behave as before; the new result in old records is only a word.

## Conclusion

The conversation gets one more chance before a session begins without it, and there is no loop. To be looked at after the installation: how often a move ends as "resume-second-try-kept" and how often as "resume-failed-started-fresh", and what the new log words say about a session that was called ended. If they say that its window is still open, even three looks were wrong.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. At most three starts belong to one move: the first, one second try, one fresh start. Each is checked for at most ninety seconds. There is no loop and no timer that begins again.

## Evidence pointers

tests/unit/swap-verify-resume.test.ts, tests/unit/spawn-resume-fallback.test.ts, tests/e2e/subscription-swap-lifecycle.test.ts. To be looked at after the installation: how often a move ends as "resume-second-try-kept" and how often as "resume-failed-started-fresh", and what the new log words say about a session that was called ended. If they say that its window is still open, even three looks were wrong.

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

## Second-pass review

**Reviewer:** Claude Builder Three, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. The first form passed. Then the project that watches moves asked for three looks before a session counts as ended, and the reader asked that an earlier start of a move ends quietly when the session was started again.
2. The second form was not passed: this also held for ordinary starts, and a person's message could have been lost. It now holds only for the start of a move. A case shows that a person's message is still typed.
3. After the pass only tests changed: two cases had no conversation file, so they tried an ordinary start instead of a move, and one end-to-end case was added. The program is the same.
4. The reader asked for two sentences in this paper. When both starts hang, the conversation is away up to a minute and a half longer than before. The cause of the first failed start is not proven; the new log words will show whether the first look was wrong.
5. This is a reading of the code. The test runs are listed apart.
