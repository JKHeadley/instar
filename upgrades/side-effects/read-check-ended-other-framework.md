# Side-Effects Review — read check: an ended non-Claude session cannot tell

**Version / slug:** `read-check-ended-other-framework`
**Date:** `2026-12-12`
**Author:** `echo (Echo Bugs session)`
**Second-pass reviewer:** `independent reviewer subagent (see below)`
**Change class:** correction — corrects: observed: on 12 Dec 2026 at 18:17-18:20 PT two Codex recipient sessions restarted onto a new model and the server sent 31 and 76 not-delivered notices for messages back to 10:42 that the recipients had already answered, because the read check answered not read for every message held by an ended non-Claude session — surface: a restart of a Codex recipient session sends no not-delivered notices for messages it was delivered

## Summary of the change

Tier 1. A few source lines plus tests. In `recipientReadVerdict` (src/messaging/recipientTranscriptRead.ts), when the pinned session has ended and its record shows another framework, the verdict is null (cannot tell) instead of false (not read). Ended records are pruned (a killed one after an hour), and these messages stay delivered and are re-checked every tick, so when the record is gone the session now running under the same tmux name stands in for the framework. That is the same answer the function already gives for a running session of another framework, since only Claude Code transcripts can be read. An ended Claude session keeps its current answer. A missing or unreadable record keeps its not-read answer unless a session of another framework now runs under the same name, which makes it cannot tell.

## Decision-point inventory

- Rung 6 part B read verdict for an ended pinned session of another framework — modify — not read becomes cannot tell, which leaves the message delivered (no resend, no notice).
- Missing or unreadable record with a session of another framework now under the same name — modify — not read becomes cannot tell.
- Ended Claude session, missing or unreadable record with a Claude session or no session under that name, running sessions, no pin — pass-through — unchanged.

---

## 1. Over-block

None added. Before: every message an ended Codex session held was resent once and bounced with a notice. After: none of them is.

## 2. Under-block

Two cases still answer not read and bounce: the record was pruned and no session runs under that name any more (the conversation is gone), or the record was pruned and the session now under that name is a Claude session (a Codex session moved to Claude more than an hour ago). Both are rare and the second is the old behaviour. A Codex session that really ended without seeing a message is no longer reported: the message stays delivered, as it did before rung 6 part B and as it does today while a Codex session runs. The Layer 3 acknowledgement timeout still escalates an unacknowledged request or query; other types get no report, the same as while a Codex session runs. The follow-up (read the Codex rollout file for the message id, staged by Wed 16 Dec) restores a real report for that case.

## 3. Level-of-abstraction fit

The fix sits in the one function that already decides the verdict and already has the cannot-tell answer for this framework while running.

## 4. Signal vs authority compliance

- [x] No new authority: a read verdict narrows from false to null in one case; null already means change nothing.

## 4b. Judgment-point check

Not a competing-signals point: deterministic, and it moves toward the existing fail-safe answer (cannot tell keeps today's behaviour).

## 5. Interactions

- DeliveryRetryManager.checkRead already returns without change on null; the resend and the dead-letter notice are not reached.
- The pinned-generation paths (resolved-session-ended for queued messages) are unchanged; a delivered message no longer reaches them through a false not read, before or after its ended record is pruned (while a session of another framework runs under that name).
- The delivery watchdog skips pinned messages, so no other path resends them.

## 6. External surfaces

No route, config or state change. Senders get fewer false not-delivered notices.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change; restarts stop producing false notices.

## 7. Multi-machine posture

Machine-local by design: the read check reads local session records and transcripts for messages delivered on this machine. No durable state is added.

## 8. Rollback cost

Pure code: revert. No state written.

---

## Conclusion

Clear to ship after the focused unit tests pass in the screen. Hand-run on 14 scratch cases: ended Codex session (replaced or gone) answers null; pruned record with Codex now under the name answers null; ended Claude session answers false or true from its transcript; pruned record with Claude now under the name, or with no session under that name, answers false; running Codex and no pin answer null.

---

## Second-pass review

Independent non-author reviewer subagent (read only, no tests run), two passes on 12 Dec 2026.

Pass 1 (CHANGES NEEDED): ended records are pruned (a killed one after an hour) while these messages stay delivered and are re-checked every tick, so once the record was gone the verdict fell back to not read and the same flood would come an hour after a restart. The manager test stubbed the verdict instead of running it. Fixed: with the record missing or unreadable, the session now under the same name stands in for the framework; the manager test runs the real verdict for an ended Codex record; the records name the cases that still bounce.

Pass 2 (CHANGES NEEDED, records only): code and tests confirmed correct and passing by trace (fallback only with a pin, no live pinned session and no readable record; no session under the name still bounces; types line up; both sides of the pruned case covered). Two record lines still called the missing-record case unchanged; corrected.

---

## Evidence pointers

- Message 14ebde24: injected 16:18:31 PT, queued 18:17:59 as not read 5 minutes after delivery, failed 18:18:15 as resolved-session-ended; ended session record 7bb85491 has framework codex-cli, ended 18:17:36 PT.
- Tests: tests/unit/delivered-means-read.test.ts — recipientReadVerdict answers null for an ended session of another framework without asking its transcript, and for a pruned record with a session of another framework now under that name; still false for an ended Claude session and for a pruned record with a Claude session now under that name; the retry manager, given the real verdict for an ended Codex session, neither resends nor bounces.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable (a code verdict change, not a prompt, hook, config, skill or standards text; no self-triggered controller is added).
