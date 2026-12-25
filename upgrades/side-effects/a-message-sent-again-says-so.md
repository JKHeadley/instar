# A message sent again to another agent says so: side effects

**Change class:** correction — corrects: observed: a message to another agent that is sent again after missing a receipt arrives unmarked, like a new one — surface: src/monitoring/A2ARedeliverySentinel.ts

Tier 1. Runtime file: src/monitoring/A2ARedeliverySentinel.ts, src/commands/server.ts. Test file: tests/integration/a2a-redelivery-wiring.test.ts, tests/unit/a2a-outbox-redeliver-encrypt-to-pinned.test.ts, tests/unit/ThreadlineClient-encrypt-to-pinned.test.ts.

- **Harm removed.** A message to another agent that is sent again because no receipt came looks like a new one there. Its session may answer or do the same thing twice.
- **Smallest change.** The follow-up hands the mark for a resent copy to the sender, which already knows it.
- **Left out on purpose.** When and how often a message is sent again, its new number, the receiver, and ordinary first messages.
- **Over-block and under-block.** A copy of a message that never arrived is marked too. The reader looks into the thread, finds nothing earlier, and answers as usual.
- **Failure.** If the copy cannot be sent, it stays in the follow-up as today.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The mark travels with the message, so it does not matter on which machine either agent runs. A receiver on an older version reads the text as before.
- **External surfaces.** None on a page. The other agent reads one more line above the copy.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the follow-up, the client, the receiver, the reports of the last seven days, what has landed on these files, and open changes.
- **Found:** the client can already set the mark on all its three ways, and the receiver already answers it with a fixed line. The follow-up alone did not set it.
- **Differs:** the first plan sent the copy under its old number. The relay refuses numbers it has seen a short time ago, so the copy could have been lost; the number stays fresh.

## Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the effect left unmeasured?** What was counted stands in this record: 83 kept sends and 178 extra attempts in seven days. Each of these copies went out without a mark; with the change each of them carries it, and the tests check that at the receiver. How many copies were worked on twice was not counted, and this record does not claim a number for it. The follow-up already keeps the number of attempts for every message, so the same count can be made again after the version is installed. A new counter in the code would be a second purpose.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli.
