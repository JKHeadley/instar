# Side-Effects Review — a message typed into a session that has since ended bounces to the sender

**Version / slug:** `unread-when-session-gone`
**Date:** `2026-12-09`
**Author:** `Echo Bugs (echo-bugs-codex-sessions-refuse-agent-me)`
**Second-pass reviewer:** `Gap Fixes (echo-gap-fixes-go-live), message 7d94b4ea`

## Summary of the change

`recipientReadVerdict()` (src/messaging/recipientTranscriptRead.ts) now decides read / not read / cannot tell for the delivered-means-read check, and `readByRecipient` in server.ts calls it. One rule is new: when the message was typed into a pinned session that is no longer running (a restart or an account move gives a new session id), the ended session's own transcript is read first. Found means read. Otherwise the answer is "not read" instead of "cannot tell". The existing path then resends once, and the existing pinned-session check fails the message as `resolved-session-ended` and tells the sender. Named harm prevented: data lost, meaning messages typed into a session just before it was moved or restarted, then lost silently (Chief CMT-3429, 8184f6a5).

## Decision-point inventory

One decision point: read / not read / cannot tell for a delivered message. It is invariant, because it is a deterministic lookup of a message id in a transcript file. Changed only for a pinned session that is gone.

## 1. Over-block

If the old session read the message but its transcript cannot be found, the sender gets a false "session ended" notice and may send the message again: a duplicate to an agent session. That is none of the five real harms.

## 2. Under-block

A running session of another framework, or a message with no pinned session, still answers "cannot tell" (unchanged).

## 3. Level of abstraction

The pure decision is in the messaging module, with unit tests. The server only supplies the session list, the session record and the transcript reader.

## 4. Signal vs authority

Signal only. It changes a delivery state and sends the existing sender notice. It blocks nothing and types nothing into the replacement session: the pinned check fails the message before any typing.

## 5. Interactions

DeliveryRetryManager is unchanged. The resend reaches the existing `isPinnedSessionLive` check, which fails the message as `resolved-session-ended` and calls `notifyDeadLetter`.

## 6. External surfaces

None. No route, config, migration, or outbound message to a person.

## 7. Rollback cost

Revert the commit; a gone session returns to "cannot tell".

## Tests

tests/unit/delivered-means-read.test.ts: six `recipientReadVerdict` cases (running session read and cannot tell; another framework; replaced session not read; replaced session read; ended session with a missing or throwing record; no pin). One full-path case: resend, then failed as `resolved-session-ended`, sender told, nothing typed.

## Second-pass review

**Reviewer:** Gap Fixes (echo-gap-fixes-go-live), message 7d94b4ea, 08:43 PT 9 Dec: CONCUR at tree 57820bed, no named real harm. Checked: only a gone pinned session changes, from cannot tell to not read; the one resend hits the existing pinned check before deliverToSession, so nothing is typed into the replacement; the worst case is the named over-block (no person messaged, nothing lost, no credential, no machine); a throwing pinnedRecord falls to not read. One review round, done.
