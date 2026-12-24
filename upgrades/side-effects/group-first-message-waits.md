- **Harm:** twice in two days the first message of another agent stayed unsent in a starting session, because the next message was typed in before it: once both were answered about 7 minutes late, once the first was never sent.
- **Smallest change:** while a session's own first message is not in yet, a later message waits, at most 30 seconds. No new setting, and none removes this harm.
- **Left out on purpose:** messages between sessions of the same agent, a stored queue for the waiting message, and a repair for a first message that is already stuck.

# Side-Effects Review — Group: a later message waits for a starting session's own first message

**Version / slug:** `group-first-message-waits`

**Change class:** correction — corrects: observed: on 2026-12-22 and 2026-12-23 the first message of another agent stayed unsent in a session that was still starting, because the next message was typed in before it — surface: when another agent sends two messages in a row, both arrive

## Summary of the change

Two messages in a row from another agent no longer spoil each other. Tier 1, five runtime files, one wait and the question it asks.

## Composition

The single member is upgrades/side-effects/first-message-waits.md, with its plain record upgrades/side-effects/first-message-waits.eli16.md and its release fragment upgrades/next/first-message-waits.md.

## Decision-point inventory

One: type now or wait. It is a fixed rule, because the answer is a stored fact: the first message is in, or it is not.

## 1. Over-block

Nothing is refused. If a first message never goes in, each later message to that session waits 30 seconds.

## 2. Under-block

A session that needs more than 30 seconds to start can still show the old fault. Messages between sessions of the same agent are not covered.

## 3. Level-of-abstraction fit

The router is the one place that types another agent's message into a running session. Simplest sound route: wait there. A refusal would start a second session.

## Framework generality

The wait goes through the shared path and is framework-agnostic. `ThreadlineRouter` asks `isFirstMessagePending`, and `SessionManager` answers from one stored record. The place that starts an interactive session writes that record before the first message is typed, for claude-code, codex-cli and gemini-cli alike, with no branch on the framework.

What differs is only when the record is cleared. For Claude Code and Gemini CLI that is after the Enter. For Codex CLI it is after the Enter as well, or as soon as the message is stored in the queue that types messages in order. Nothing in the wait is specific to Claude, and it reads no screen text.

Not shown: no test here starts a real session of any framework. The tests use the real record store and a stand-in for the terminal.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The first message counts as in after its Enter, so the later one never falls between paste and Enter. The queue per session stays as it is. The other agent has its receipt before the wait begins.

## 6. External surfaces

None.

## 7. Multi-machine posture

Machine-local by nature: it concerns text typed into a session on this machine.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

In both cases seen the second message would have waited until the first was sent. The proof on a live server follows after the install.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The wait ends after 30 seconds and starts nothing. No registered class names two messages typed into one starting session.

## Evidence pointers

tests/unit/ThreadlineRouter-peer-place.test.ts and tests/unit/message-delivery-tmux-ops-wiring.test.ts.

## Seen before

- **Searched:** the history of the router and of the delivery code, open and merged pull requests about a pending first message, and the records of both cases.
- **Found:** the check that presses no Enter when the first message is not visible in the input box, and the per-session queue that keeps two messages from mixing while one is being sent.
- **Differs:** the check only stops a wrong Enter and leaves the message unsent. The queue starts with the first message's paste, so it does not see a message that comes before that.

## Constitution check

One run on this record, completed, two possible violations.

- **Judgment Within Floors, the 30 seconds and the quarter second.** The limit does not refuse anything: after it the message is typed exactly as today. It exists so that a first message that never goes in cannot hold later ones for good. The value is three times the longest start in the two cases, about 10 seconds. A session that starts more slowly keeps today's fault, and that is stated above. The quarter second is only how often the note is looked at. Nothing here weighs meaning, so there is no judgment to hand over.
- **Self-Hosting, a waiting message is lost when the server restarts.** True for at most 30 seconds per waiting message, and now said plainly above and in the plain record; the first draft compared it with another case that is in fact stored. A stored queue would be a second mechanism for a case never seen, so it is left out. A copy sent again is accepted.

## Framework generality

The wait goes through the shared path and is framework-agnostic. `ThreadlineRouter` asks `isFirstMessagePending`, and `SessionManager` answers from one stored record. The place that starts an interactive session writes that record before the first message is typed, for claude-code, codex-cli and gemini-cli alike, with no branch on the framework.

What differs is only when the record is cleared. For Claude Code and Gemini CLI that is after the Enter. For Codex CLI it is after the Enter as well, or as soon as the message is stored in the queue that types messages in order. Nothing in the wait is specific to Claude, and it reads no screen text.

Not shown: no test here starts a real session of any framework. The tests use the real record store and a stand-in for the terminal.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

**Verdict:** PASS on the diff and the records. The tests had not run when it was read.

1. "The wait is at the single live-session injection point, so it does not refuse or spawn a parallel session."
2. "It polls the existing replayable pending record and leaves later messages in the delivery path, where the per-session sequencing preserves order."
3. "One residual is honestly documented: a start that exceeds 30 seconds can still fall through to the old behavior, so this reduces the observed loss but does not prove a universal cure."

The reviewer also found that the record is cleared only after the Enter. The author adds one exception, now in the member record: a Codex session also clears it when the message is stored for ordered typing. After the review the author also corrected one sentence, about a server restart during the wait, and answered the constitution check. Code and tests are unchanged since the review.
