# Side-Effects Review — an unknown reader count clears the sole-reader proof only for another identified person

**Version / slug:** `reader-proof-unknown-count`
**Date:** `2026-12-10`
**Author:** `Echo Bugs (echo-bugs-codex-sessions-refuse-agent-me)`
**Second-pass reviewer:** `Identity (echo-identity-and-security-levels)`

## Summary of the change

src/users/MemoryInboundTracker.ts `onInbound`: on a non-Telegram shared place with an unknown reader count (count null, not failed), the sole-reader proof was cleared on every inbound. It is now cleared only when the message has a verified sender who is not the owner, resolved to a person or not (`!!facts.senderKey && !privacy.isOwnerSender(...)`): such a message is direct proof of a second reader. When sessions are retired, one log line names the trigger (became-multi-person or readers-changed), the place kind and a sender class (owner, other-person, unresolved, unverified), never an id. src/users/MemoryPrivacy.ts `recordSoleReader`: "had proof" now means a proof still inside READER_PROOF_MS, so dropping an already-expired proof returns no change. Named harm prevented (Chief 52876fac, CMT-2851): every owner-audience session in a place retired by a message that carries no evidence of a new reader (Laptop, 6 Dec 13:45:49: Subscription Management and Remote Access).

## Decision-point inventory

One decision point: does this inbound end the place's sole-reader proof. Before: any non-Telegram inbound with an unknown count. After: an unknown count only with a verified non-owner sender; a known count other than one, Telegram's differentReader / ownerAbsent / count paths and the multi-person flip are unchanged.

## 1. Over-block

None added; the change keeps a proof in more cases, not fewer.

## 2. Under-block

The harm to rule out is private memory reaching a place with a new reader. A verified non-owner sender, even one not resolved to a person, still drops the proof at once (review 85a943c7). A message with no verified sender (unverified or agent-originated) is not evidence of a new reader, and the proof still lapses on its own after READER_PROOF_MS (5 min), after which the place reads as shared until a fresh count of one renews it. A known count other than one, another identified person, and every Telegram check still drop it at once. The expired-proof change does not keep anything private longer: soleReader() already ignored an expired proof; only the redundant retire is gone.

## 3. Level of abstraction

The proof rule stays in the tracker and MemoryPrivacy, where it was.

## 4. Signal vs authority

Unchanged; the new log line is a signal only.

## 5. Interactions

Telegram places carry verifiedTelegramOwner, so the clearOtherProof path never applied to them; their behaviour is unchanged. Configured privateGroups are unaffected.

## 6. External surfaces

None.

## 7. Credentials

None. The log line carries no sender id.

## 8. Rollback cost

Revert the commit.

## Tests

tests/unit/memory-inbound-tracker.test.ts: an unverified message with no count, or with no count function, keeps the proof and retires nothing; another identified person, or an unresolved non-owner sender, with no count clears it and retires; a known count of two clears it whoever wrote. tests/unit/memory-privacy.test.ts: dropping a fresh proof is a change, dropping an expired one is not.

## Second-pass review

**Reviewer:** Gap Fixes (echo-gap-fixes-go-live). First pass, message 85a943c7, 10 Dec 11:36 PT: HARM on change (1) as first written (keyed on a resolved person, so an unresolved non-owner sender with an unknown count kept the proof and an owner-audience session could answer where a new reader sees it); (2) and (3) CONCUR. Fixed as the reviewer wrote: any verified non-owner sender clears the proof, with a test for an unresolved sender. Re-check, message 56455128, 10 Dec 11:37 PT: CONCUR, no named harm; only the owner's own messages and messages with no senderKey keep the proof, and only for at most READER_PROOF_MS (5 min). Note, no hold: a human message an adapter delivers without a senderKey keeps the proof up to 5 min, no worse than the gap between proofs when nobody writes. One review round, done.
