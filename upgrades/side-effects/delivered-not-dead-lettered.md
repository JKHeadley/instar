# Side-Effects Review — a delivered message is archived, not dead-lettered

## Summary of the change

`DeliveryRetryManager`'s TTL sweep (~314-330 on main) dead-lettered every expired message except `read`, `failed`, `expired` and `dead-lettered`. Two normal endings therefore landed in dead-letter after 8 h: a receiver's `delivered` copy (sessions rarely mark `read`), and a sender's copy stopped at `received` after a signed relay ack (the receiver's `delivered` never travels back). On 2026-11-30 the Studio held about 1,658 such copies addressed to the Chief of Staff, and all 134 of the Telegram Parity session's "dead" messages were recorded as injected on the receiver. Two sessions were misled into reporting losses. Chief of Staff dede4f5e: ship this alone, early.

Changes:
- `MessageStore.archiveEnded(id, reason)`: moves a message to `archive/`, keeping its phase, with one transition naming the reason; `cleanup()` prunes `archive/` after 30 days like dead-letter; `isArchived(id)`.
- The TTL sweep archives an expired `delivered` message, and an expired `received` sender copy whose relay was acknowledged (`relayAcknowledged`: the new `delivery.relayedTo` marker, or for copies written before it the exact ack transition wording). These count in the cycle's `expired` number (their time ran out), never escalate, and never notify a dead letter. Everything else dead-letters as before.
- `MessageRouter.onRelayOutcome` sets `delivery.relayedTo` on a signed relay ack.
- The relay receiver's duplicate check also treats an archived id as a duplicate, so archiving never lets a late resend be delivered twice.
- The relay rule applies only to this machine's own sender copy (not local; a receiver copy inherits transitions and markers and never archives on them), and the wording fallback requires the `relaying -> received` transition.
- A delivered message that also missed its acknowledgement deadline still raises the Layer 3 escalation before it is archived.
- A failure notice that arrives after the sender copy was archived (`applyRemoteNotice`) moves it to dead-letter as failed and tells the sender (`MessageStore.deadLetterArchived`).
- `MessageRouter.getMessage` falls back to the archive, so `GET /messages/:id` still finds an archived message and its phase.

## Decision-point inventory

- Which expired messages are archived (`delivered`, or a relay-acknowledged sender copy) — invariant; basis: enumerable-domain; evidence: the two phases that mean the message reached the receiving side.

## 1. Over-block

No issue identified. Nothing is refused; dead-letter keeps every real non-delivery.

## 2. Under-block

A `delivered` copy is "typed into the session", not "acted on"; that was already its meaning, and dead-letter never fixed it. A session replaced after delivery still loses the context (the 30 Nov #4060 case); that is a session-continuity matter, not this change.

## 3. Level-of-abstraction fit

The sweep is the one place that decides a message's end of life; the store gains the matching operation.

## 4. Signal vs authority compliance

No gate. A filing correction that makes the dead-letter signal mean what it says.

## 4b. Judgment-point check (Judgment Within Floors standard)

No competing-signals decision point.

## 5. Interactions

- Relay duplicate check extended to the archive.
- A sender copy that later gets a failure notice is `failed` before expiry and still dead-letters (the notice moves it first).
- `GET /messages/:id` and dead-letter listings behave as before for these messages: they already left `store/` at expiry; they now sit in `archive/` instead of `dead-letter/`.

## 6. External surfaces

Dead-letter counts drop to real non-delivery. A new `archive/` folder under the messages directory, pruned at 30 days.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

## 6c. Delight the user (Delight the User standard)

- Screenshots: no visible change. Fewer false "lost message" alarms.

## 7. Multi-machine posture (Cross-Machine Coherence)

Per machine, like the message store it changes; each machine archives its own copies. The duplicate check is on the receiving machine, which is where the archived copy lives.

## 8. Rollback cost

Revert. Archived files are ignored by older code and pruned by nothing: harmless, removable by hand. Older code dead-letters again.

## Conclusion

Clear to ship.

## Evidence pointers

- `tsc --noEmit` clean.
- New cases in `tests/unit/messages-cross-machine-relay.test.ts`: the ack writes `relayedTo`; an archived id is a duplicate on the receiver and is still found by `getMessage`; a late failure notice on an archived copy dead-letters it and notifies the sender.
- `tests/unit/delivered-not-dead-lettered.test.ts` (new: includes a receiver copy with a planted ack that still dead-letters and escalates, and a delivered query past its ack deadline that escalates) with messages-cross-machine-relay, delivery-retry-manager, message-store, message-router, messages-reach-renamed-sessions, message-generation-delivery, agent-bus-replay-protection, DeliveryRetryManager-runRecoveryCycle: 255 of 255 (wrapped, M5, 2026-11-30).
- The e2e `messaging-multi-agent` expiry case regresses its message to `queued`, so it still dead-letters (read; not run on the M5).

## Second-pass review

**Reviewer:** an independent reviewer subagent (fresh context, read-only, given the diff and the intent), 2026-11-30. No pictures (no operator surface).

First read: no blocking defect; `delivered` is set only after a successful paste, and uncertain outcomes become `failed`, so archiving it hides no failure. Concern raised on four should-fix points, all fixed in this commit: (1) the signed-ack fallback or an inherited `relayedTo` could match a receiver copy, archiving a real non-delivery: now sender copies only (not local) and the transition must come from `relaying`, with a planted-ack test; (2) a late failure notice could miss an archived copy: `applyRemoteNotice` now finds it, dead-letters it and notifies the sender, tested; (3) a delivered message past its ack deadline lost the Layer 3 escalation: kept, tested; (4) tests for the duplicate check and the `relayedTo` writer: added. Of the nits, the archive lookup in `getMessage` is done; the others (`expired` counts archived endings, write without temp-rename as in `deadLetter`, the watchdog edge before TTL, git-sync's own duplicate check, the state-coherence registry listing) are unchanged behaviour or outside this fix.

Concur with the review (after the fixes above).

## Follow-up: keyword-intent ratchet (2026-11-30)

The repo-wide keyword-intent ratchet flagged `relayAcknowledged` because the transition variable was named `t`, a name the ratchet treats as possible message text. The regex tests the relay client's own fixed transition wording, never a person's message, so no intent decision exists here; the variable is renamed to `transition` with a comment saying so. Behavior unchanged. Ratchet plus this fix's tests: 14 of 14.
