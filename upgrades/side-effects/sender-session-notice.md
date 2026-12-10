# Side-Effects Review — tell a sender when its reply name reaches no session

**Version / slug:** `sender-session-notice`
**Date:** `2026-12-10`
**Author:** `Echo Bugs (echo-bugs-codex-sessions-refuse-agent-me)`
**Second-pass reviewer:** `Gap Fixes (echo-gap-fixes-go-live)`

## Summary of the change

MessageRouter gains `senderSessionNotice(from)`: when the router has an ownership check (`isOwnSession`, wired in production to the running sessions) and `from.session` is missing or names no running session of this agent, it returns one sentence telling the sender that replies cannot reach it and to set `from.session` to `INSTAR_SESSION_NAME`. POST /messages/send adds it to the 201 answer as `senderNotice`. `SendResult` gains the optional field. Named harm removed (Ladder Compass car 8, rung 6): the Scaling session sent as `echo`, so Turns' replies at 07:33 and 07:37 on 10 Dec failed with "no session holds this role" and the answers sat in a file the asker never read; 12 sends from `echo` today in the message store.

## Decision-point inventory

One new signal, no new gate: the send is never refused, delayed or changed.

## 1. Over-block

None. Nothing blocks.

## 2. Under-block

A sender that ignores the notice keeps sending under the wrong name; the reply still fails, as today, and the replier already gets "no session holds this role". The notice is the cheapest fix at the cause; refusing the send would lose the message itself and is a let-through-to-block change that needs its own ruling.

## 3. Level of abstraction

The check lives in the router beside `forceLocalSender`, using the same `isOwnSession` the router already uses for same-agent delivery.

## 4. Signal vs authority

Signal only.

## 5. Interactions

Script and job senders that name no running session (e.g. a job slug) also get the sentence; it is harmless text in an answer they may ignore. Order capture and purpose stamping are unchanged.

## 6. External surfaces

The /messages/send 201 body gains one optional field. No status codes change.

## 7. Credentials

None.

## 8. Rollback cost

Revert the commit.

## Tests

tests/unit/message-router.test.ts: notice for a non-running name and for a missing name; null for a running own session and when there is no ownership check. tests/integration/messages-reach-renamed-sessions-routes.test.ts: a send from `echo` is still delivered (201) and carries `senderNotice`; a send from a running session carries none.

## Second-pass review

**Reviewer:** Gap Fixes (echo-gap-fixes-go-live), message 2131cf70, 10 Dec 07:53 PT: CONCUR, no named harm; the change only adds text to the 201 body, the send, its order capture and its status are unchanged, nothing reaches a person. Optional nit 1 taken after the CONCUR: the isOwnSession call in senderSessionNotice is now wrapped in a try that returns null, so a failed check can never turn a delivered send into a 500 and a retried duplicate. Nit 2 not taken: /messages/send senders are local HTTP callers whose agent and machine forceLocalSender already forces to this machine. One review round, done.
