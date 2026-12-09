# Side-Effects Review — a delivered message counts as read only when the recipient took it in

**Version / slug:** `delivered-message-must-be-read`
**Date:** `2026-12-08`
**Author:** `Echo Bugs (echo-bugs-codex-sessions-refuse-agent-me)`
**Second-pass reviewer:** `Gap Fixes (echo-gap-fixes-go-live), message 6f18dd8a`

## Summary of the change

`DeliveryRetryManager` gains an optional `readByRecipient` check. A `delivered` message (any type but `delivery-notice`) that has sat 5 minutes is checked: `true` moves it to `read`; `false` moves it back to `queued` once, so the existing Layer 2 path types it again; `false` after that resend moves it to `failed` and calls the existing `onDeadLetter` (the sender's delivery notice); `null` changes nothing. The server supplies the check for Claude Code sessions: find the running session the message was typed into (pinned id when present), find its live transcript (the most recently written copy across subscription logins, because a session that moved logins keeps its id and leaves a stale copy behind), and look for the message id in the tail written since delivery (`recipientTranscriptRead.ts`, bounded 1 MiB chunks, 32 MiB cap). Named harm prevented: a wrong or missing message to a person's work, here go-aheads reported "delivered" that the receiving session never saw (Chief ba6cf1f1 rung 6 part B; cases b6b4e820 and the 22:10 Loose Ends order).

## Decision-point inventory

- Read check on a delivered message: read / resend once / fail / unknown. Signal: the recipient session's own transcript holding the message id.

## 1. Over-block

A false "not read" would type a message twice and then bounce one the recipient did see. Guarded: unknown (null) whenever the transcript is missing, unwritten since delivery (idle session or a changed conversation id), unreadable, or too large to scan; non-Claude sessions are always unknown. Every typed format (full, compact, pointer) carries the message id, so a message that entered the session's context is found.

## 2. Under-block

Codex and other frameworks keep today's "delivered means typed". A message read by a session that then ended before the check is unknown (no running session), so it stays delivered.

## 3. Level of abstraction

The state change lives in the retry manager beside the existing ACK timeout and resend paths; the transcript read is one small module; the server wiring only maps an envelope to a transcript file.

## 4. Signal vs authority

The transcript is the record of what entered the session's context, which is the state "read" claims. Unknown never changes state.

## 5. Interactions

The resend reuses the Layer 2 queued path, so pinned-session checks and its dead letters apply unchanged. The failure notice reuses `onDeadLetter` → `reportTerminalFailure`. The Layer 3 ACK timeout still runs for messages the check leaves delivered. A message whose last delivery says "not typed yet" (CMT-2795 queue) is not resent.

## 6. External surfaces

`GET` reads of a message now show `read` or `failed` where they showed `delivered`. A sender may get a delivery notice for an unread message.

## 7. Rollback cost

Remove the `readByRecipient` line from the server's retry-manager config; the manager then does exactly what it did before. No state, config or migration.

## Tests

- Unit `delivered-means-read.test.ts`: read; resend once then typed again; fail and notify after the resend; unknown changes nothing; not checked before 5 minutes; delivery notices never checked; a message still in a session queue is not resent; the transcript reader finds the id, answers false past older entries, null when unwritten since delivery or missing, and finds an id straddling a chunk boundary, finds an id inside a `queued_command` attachment (input typed during a turn), and the finder picks the newest copy when an account move left a stale one.

## Second-pass review

One non-author review, harm-only. Gap Fixes (echo-gap-fixes-go-live), message 6f18dd8a, 23:33 PT: CONCUR at tree 71bce606, no real harm. Checked hard: a busy recipient. Input typed during a turn is written as a `queued_command` attachment carrying the message id at the next turn boundary, so it is found; a single tool call over 5 minutes gets no boundary, and the worst outcome is one extra typed copy plus a sender notice. Bounded scan never throws; unknown cases leave today's behaviour; queue-not-typed skipped; notices excluded; one resend at most; failure goes to the sender, never a person. Optional (done in revision 2): a test with a `queued_command` line.

Revision 2 after the review (author): the transcript finder now picks the most recently written copy. Found live at 23:31 PT: Studio Turns' session id has a copy under an old login not written since 3 Dec, and the shared finder returned it first, so the check would always have answered "cannot tell" for a session that moved logins (the b6b4e820 case). Exact-tree concurrence asked.

Exact-tree concurrence: Gap Fixes, message bb7b093d, 23:34 PT: CONCUR at tree 3f44eec4, no real harm (the finder only stats candidates, rejects non-UUID ids, and a stale pick can only give "cannot tell", never a false "not read").
