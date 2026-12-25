- **Harm:** a message to another agent that is sent again because no receipt came looks like a new one there. Its session may answer or do the same thing twice.
- **Smallest change:** the follow-up hands the mark for a resent copy to the sender, which already knows it.
- **Left out on purpose:** when and how often a message is sent again, its new number, the receiver, and ordinary first messages.

# Side-Effects Review — Group: a message sent again to another agent says so

**Version / slug:** `group-a-message-sent-again-says-so`

**Change class:** correction — corrects: observed: a message to another agent that is sent again after missing a receipt arrives unmarked, like a new one — surface: src/monitoring/A2ARedeliverySentinel.ts

## Summary of the change

createOutboxRedeliver calls sendAuto with resend set and lets the client make a fresh number. server.ts passes all arguments on. The receiver answers the mark with its existing notice and never drops a message for it. Tier 1.

## Composition

The single member is upgrades/side-effects/a-message-sent-again-says-so.md, with its plain record upgrades/side-effects/a-message-sent-again-says-so.eli16.md and its release fragment upgrades/next/a-message-sent-again-says-so.md.

## Decision-point inventory

None added.

## 1. Over-block

None. The change refuses nothing.

## 2. Under-block

The copy is marked, not held back. Whether the work is done twice still depends on the session that reads it.

## 3. Level-of-abstraction fit

Simplest sound route: the follow-up, the one place that knows it is sending a copy.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The relay sees a fresh number as before, so its check for repeated numbers does not touch the copy. The limits for attempts stay.

## 6. External surfaces

None on a page. The other agent reads one more line above the copy.

## 7. Multi-machine posture

The mark travels with the message, so it does not matter on which machine either agent runs. A receiver on an older version reads the text as before.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The existing mark is set where a copy is sent. In seven days up to 25 December 2026 one agent had 83 sends kept for follow-up and 178 extra attempts. How many of them were worked on twice was not counted.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored.

## Evidence pointers

tests/integration/a2a-redelivery-wiring.test.ts, tests/unit/a2a-outbox-redeliver-encrypt-to-pinned.test.ts, tests/unit/ThreadlineClient-encrypt-to-pinned.test.ts. In seven days up to 25 December 2026 one agent had 83 sends kept for follow-up and 178 extra attempts. How many of them were worked on twice was not counted.

## Seen before

- **Searched:** the follow-up, the client, the receiver, the reports of the last seven days, what has landed on these files, and open changes.
- **Found:** the client can already set the mark on all its three ways, and the receiver already answers it with a fixed line. The follow-up alone did not set it.
- **Differs:** the first plan sent the copy under its old number. The relay refuses numbers it has seen a short time ago, so the copy could have been lost; the number stays fresh.

## Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the effect left unmeasured?** What was counted stands in this record: 83 kept sends and 178 extra attempts in seven days. Each of these copies went out without a mark; with the change each of them carries it, and the tests check that at the receiver. How many copies were worked on twice was not counted, and this record does not claim a number for it. The follow-up already keeps the number of attempts for every message, so the same count can be made again after the version is installed. A new counter in the code would be a second purpose.

## Second-pass review

**Reviewer:** Increasing Throughput. It gave the order and chose the solution, so this is not an independent reading. The independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The mark goes through on all three ways of the client: pinned key, known key, plain relay.
2. The number of the copy stays fresh. The relay refuses numbers it has seen shortly before, so the old number could have lost the copy.
3. The receiver answers the mark with its fixed line and does not drop a message because of it. A copy whose first message never arrived still gets through; a test asks for it.
4. An ordinary first message carries no mark. That line in the client test is green before and after the repair.
5. The copy is marked, not held back. This record does not claim that double work is over.
