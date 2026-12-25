From 21 November to 5 December the program that confirms messages to Codex sessions gave up on 16,584 of 16,667 messages on one server, while their senders were told they had arrived; 69 more were still queued there on 25 December.
The old trial proof no longer switches that program on, and what is still queued when it is off is closed and its sender told.
Left out: the repair of the program itself, which needs a new trial, and the sending day in the line to a person.

# The outdated Codex trial no longer counts

**Change class:** correction — corrects: observed: between 21 November and 5 December 2026 the Codex delivery reader gave up on 16,584 of 16,667 messages on one server, and 69 queued messages that counted as delivered were still untyped on 25 December, in state/inbound-delivery.sqlite — surface: the server start line reads Codex session lifecycle Stage B: evidence-withdrawn, and state/inbound-delivery.sqlite holds no row in state prepared after a start with the reader off

## Summary of the change

Tier 1. `src/core/StageBActivationGate.ts` names the digest of the withdrawn trial and the three reasons that mean "off on purpose". `src/messaging/earlierSessionCloseout.ts` closes what is still queued at such a start and writes the same two log lines the existing report reads. `src/core/SessionManager.ts` calls it at the start and answers the report's question about a row while its ledger is closed. None of the seven files covered by the trial is touched.

## Decision-point inventory

One condition is added to an existing decision: whether the bundled trial switches the reader on. One step is added: closing queued messages when the reader is off on purpose.

## 1. Over-block

The reader also goes off where it may have worked, for example with an older Codex. There the older way of delivery is used, as on every other engine.

## 1b. Simplest robust route

The setting "off" removes the harm on one machine at a time, and only where somebody writes it. Every other agent has the reader on by itself after an update, so the proof has to stop counting. Repairing the reader alone is not possible at once, because its files need a new trial.

## 2. Under-block

A message that was chosen for typing at the very moment the server stopped is not closed. No such row stands in the two ledgers that were read, 16,667 and 278 messages. An explicit development trial still switches the reader on; that is how the new proof is made.

## 3. Level-of-abstraction fit

The proof is judged where it was judged before. Closing and reporting use the log and the report that exist for messages queued for an earlier session.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md no new authority is added. A program loses the right to run on outdated evidence.

## 4b. Judgment-point check

None. Three named reasons and one digest are compared.

## 5. Interactions

The mark that keeps older versions from sending these messages again is written before anything is closed. Rows handed to another machine are left alone. A start with a damaged package closes nothing, because its reason is not among the three. An update that cannot verify the proof writes a setting that keeps the reader off until the next good package; that reason is not among them either. A stop between closing and reporting is repaired at the next start. The release check of the proof still passes: it asks whether the trial is genuine, not whether it is recent.

## 6. External surfaces

A person can get one line in each conversation that had a waiting message. It does not name the day the message was sent, because the notice only knows a number; that would need changes in the server file as well. The same line, slightly reworded, is used for messages queued for an earlier session.

## 6b. Operator-surface quality

One line in a conversation, in plain words, with what to do. An agent message that cannot be matched causes no line.

## 6c. Delight the user

A message that never arrived is no longer reported as delivered for good.

## 7. Multi-machine posture

Each server judges its own ledger. The proof is part of the package, so all machines of an agent agree once they have the same version.

## 8. Rollback cost

A revert switches the reader on again at the next update, unless the setting says off. Closed messages stay closed.

## Self-action

The closing happens once per message, at a start of the server, and ends when no waiting row is left. It sends at most one line per conversation for each start.

## Related work

docs/specs/stage-b-evidence-code-binding.md, which binds the trial to the code. It did not cover that the notes of Codex themselves can change.

## Seen before

On 4 and 5 December two new record kinds stopped the reader for about 20 hours on the same server, and 46 messages were reported as delivered that were only queued. The setting was turned off there; every other agent kept it.

## Class-Closure Declaration

n/a: no recurring defect class is claimed.

## Tests

Unit: the old trial no longer switches the reader on, another one does; an agent message is marked failed for its sender and a person is owed one line per conversation; an agent message that cannot be matched causes no line; a start message, which can carry a person's words, does; each message is closed once and the line is still owed after a stop; six reasons that can mean a damaged start close nothing. The existing integration and end-to-end cases of the queue run in the focused list. No route changes.

## Constitution check

One run at 00:55 Pacific on 25 December on the side-effects record and the patch, by the session for constitutional alignment, 112 standards, one advisory finding and no code change asked for.

- **"Boundaries Come From Governance, Not Self-Declaration" (Rule 103):** the finding says that the record names no rule which asks for the withdrawal. The boundary itself is not new: docs/specs/stage-b-evidence-code-binding.md, approved on 3 September 2026, lets the reader run only while its trial is valid evidence for what runs, and "Claims Carry Their Evidence and Its Limits" allows a claim only as far as its evidence goes. The trial did not include the record kinds Codex writes today, so it no longer supports the claim that the reader works. The withdrawal lasts until a new trial and refuses no request: messages go the older way. Closing the queue follows from it, because nothing would serve it any more, and every sender is told.

## Second-pass review

**Reviewer:** Ladder Operations, who did not write this change, read all of it on 25 December 2026 together with the server start, the ledger and the boot replay. Its one finding, that a damaged package at a single start would also have closed live messages, was repaired before this version. The session for safe updates read the part in the session manager, found no second place that would still deliver a closed message, and had one more reason taken off the list, because an update with a damaged package can cause it.
