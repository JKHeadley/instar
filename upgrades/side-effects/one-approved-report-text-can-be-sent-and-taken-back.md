# One approved report text can be sent and taken back: side effects

**Change class:** capability — ladder: not applicable: an agent can offer the words of one approved report to the collecting agent and take them back, no rollout switch, nothing calls it yet and no receiver is named in it

Tier 1. Runtime file: src/threadline/ReportTextOutbox.ts, src/threadline/ThreadlineBootstrap.ts, src/core/canonicalFeedback.ts, src/commands/server.ts. Test file: tests/unit/report-text-outbox.test.ts, tests/e2e/threadline/report-texts-sent-alive.test.ts.

- **Harm removed.** A report leaves an agent only as a few fixed facts, also when its owner says "send this report with its words". The receiving half exists; no way to send exists. This was read in the code on 26 December 2026.
- **Smallest change.** One new file. It takes one approval, bound to title, words, stated use and the sentence about AI, and offers exactly those words to one fixed receiver until a signed receipt comes, for seven days at most. Taking back stops the offers first.
- **Left out on purpose.** The question to the owner and the button. They are the next part. Nothing asks, nothing approves, and today’s fixed facts are sent as before. The key of the receiver is not set, so an approval is refused everywhere.
- **Over-block and under-block.** Over-block and under-block: what is offered and what is not.
- **Failure.** The approval is written down before the first try. A try that did not leave is not counted and is repeated at the next look. A record is written beside the old one and read back before it replaces it. If a withdrawal cannot be written down, the caller gets an error, nothing more is offered while the program runs, and the next look tries to write it again. A damaged record sends nothing and does not hold the others.
- **Does the server wait?** No wait is added. When the relay connects and every half hour the few records of approved reports are looked through.
- **Layer and authority.** It has no authority to approve. It carries out one approval that somebody else took, and refuses when anything differs from it. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The record stays on the machine where the approval was given and is not copied. Only the machine that holds the relay can send.
- **External surfaces.** None. No page, button, message or question is added.
- **Rollback.** Reverting the commit stops offers and withdrawals; what a receiver kept ends there after 90 days. As long as no receiver is named, there is nothing to roll back.
- LIVE: practice until 30 December 2026, Feedback Reports, because it sends to another agent what a person wrote; the receiver is named together with the question to the owner

## Seen before

- **Tried by hand before the tests:** over a relay on the same machine with invented words: approved, kept, taken back; a text of the largest size; the relay switched off in between.
- **Limit:** this part cannot prove that a person tapped. It binds what was approved; the next part makes sure that only the verified owner approves.
- **Limit:** no receipt does not mean that the text was not kept. The record then says that delivery could not be confirmed.
- **Limit:** a sealed copy can wait at the relay for a while and cannot be recalled there. After a withdrawal the receiver refuses it.
- **Limit:** without a receipt a report is offered at most 28 times in seven days, and a withdrawal every six hours until it is confirmed or the record ends.
- **Limit:** a restart in the very moment when the disk is full and a withdrawal could not be written forgets that withdrawal; the caller had the error and has to repeat it.
- **Limit:** a report has one approval as long as its record exists, 98 days. Whoever changes the words files a new report.
- **Limit:** the record belongs to the machine where the approval was given. If another machine of the agent takes over the relay, offers and an open withdrawal wait until the first one has it again. The receiver deletes the text after 90 days in any case.
- **Limit:** while the separate listener process holds the relay on the sending machine, receipts are dropped there and delivery stays unconfirmed. The next part refuses such a machine before it asks; this is a point on its list.
- **Limit:** a program with full rights on the machine could change the record. A changed use or checksum stops the sending; the receiver must also be the one built into the program.

## Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named nine points; all are answered here.

- **Looking for secrets was left to the next part.** Right, and changed: the sender itself now refuses a report that holds a recognised credential, whoever calls it.
- **One approval per report.** Meant so, for the 98 days of its record. The receiver remembers the number of a withdrawn report for good reasons: a late copy must not bring it back. A corrected text is a new report with its own number and its own question.
- **Why seven days.** The receiver takes nothing later than eight days after the approval, so that no late copy outlives a withdrawal. After that the owner hears that delivery could not be confirmed and can approve a new report.
- **Can a late copy outlive the record?** No. The last day of an offer is fixed at the approval and is sent with it. The receiver refuses a copy after that day and keeps a withdrawal for 90 days.
- **One machine only.** The approval stays where it was given, because a copy of it on a second machine could go on sending after a withdrawal on the first. A delay is the smaller harm, and the receiver deletes in any case.
- **Receipts are dropped while a separate listener holds the relay.** True, and named as a limit. Delivery then counts as unconfirmed, never as delivered.
- **Repeated tries.** They have an end and a distance: one every six hours, at most 28. There is one record per approval, and approvals come one by one from a person.
- **Work left for the next part.** It has its own number, builder and date in our list, and nothing can be sent before it is there.
- **Off, with no date.** The day is in the record: 30 December 2026.

## Framework generality

It is the third small part of handing over the words of a report on purpose: the sending half. Nothing calls it yet, and no receiver is named, so no text can leave.
