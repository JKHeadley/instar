- **Harm:** a report leaves an agent only as a few fixed facts, also when its owner says "send this report with its words". The receiving half exists; no way to send exists. This was read in the code on 26 December 2026.
- **Smallest change:** one new file. It takes one approval, bound to title, words, stated use and the sentence about AI, and offers exactly those words to one fixed receiver until a signed receipt comes, for seven days at most. Taking back stops the offers first.
- **Left out on purpose:** the question to the owner and the button. They are the next part. Nothing asks, nothing approves, and today’s fixed facts are sent as before. The key of the receiver is not set, so an approval is refused everywhere.

# Side-Effects Review — Group: one approved report text can be sent and taken back

**Version / slug:** `group-one-approved-report-text-can-be-sent-and-taken-back`

**Change class:** capability — ladder: not applicable: an agent can offer the words of one approved report to the collecting agent and take them back, no rollout switch, nothing calls it yet and no receiver is named in it

## Summary of the change

ReportTextOutbox.ts holds the approvals, offers, withdrawals and receipts. ThreadlineBootstrap.ts gives it the sealed sending of the relay and hands it the proven receipts. canonicalFeedback.ts has the place for the key of the one receiver, still empty. server.ts connects it with the stored reports.

## Composition

The single member is upgrades/side-effects/one-approved-report-text-can-be-sent-and-taken-back.md, with its plain record upgrades/side-effects/one-approved-report-text-can-be-sent-and-taken-back.eli16.md and its release fragment upgrades/next/one-approved-report-text-can-be-sent-and-taken-back.md.

## Decision-point inventory

Whether a text may go: the stored words must fit the approval now, the switch for feedback is on, and the receiver is the one built in. Whether a receipt counts: seal, sender, report number and approval must all fit.

## 1. Over-block

A report is not offered when its words changed after the approval, when it is longer than the receiver takes, when it had an approval before, when it holds a recognised credential, or when no receiver is named. The caller hears the reason before the owner is asked.

## 2. Under-block

A report that holds a recognised credential is refused here, also with an approval. Other private things in the words are not recognised; the next part shows the owner the full text before the question.

## 3. Level-of-abstraction fit

Simplest sound route: one file of its own beside the receiving half, using the same sealed messages.

## Framework generality

It is the third small part of handing over the words of a report on purpose: the sending half. Nothing calls it yet, and no receiver is named, so no text can leave.

## 4. Signal and authority

It has no authority to approve. It carries out one approval that somebody else took, and refuses when anything differs from it. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

It reads the stored reports and never changes them. The sending of the fixed facts is untouched. The switch for feedback stops offers, not a withdrawal.

## 6. External surfaces

None. No page, button, message or question is added.

## 7. Multi-machine posture

The record stays on the machine where the approval was given and is not copied. Only the machine that holds the relay can send.

## 8. Rollback cost

Reverting the commit stops offers and withdrawals; what a receiver kept ends there after 90 days. As long as no receiver is named, there is nothing to roll back.

## Conclusion

The words of one report can be sent exactly as approved, once approved, and taken back. Nothing approves yet. After the installation nothing changes, because no receiver is named and nothing approves. With the next part one invented report is sent to the installed receiver, confirmed, taken back, and a late copy is refused.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Every offer ends after seven days, every record after 98 days, when nothing can be left at the receiver. Every state between has a next step or is an end.

## Evidence pointers

tests/unit/report-text-outbox.test.ts, tests/e2e/threadline/report-texts-sent-alive.test.ts. After the installation nothing changes, because no receiver is named and nothing approves. With the next part one invented report is sent to the installed receiver, confirmed, taken back, and a late copy is refused.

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

## Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 26 December 2026, head de8d3d0594314969398585adb28c69477a88a722 (1cc8c61e); echo-identity-and-security-levels CODE PASS on the same head (1f435ec2). Laid on the release behind the receiving part (ad85dcd55ad28499139018d814d9c4906f481d0f) as 68c97bc7: the same added and removed lines, compared in order by No Security Stalls (aa387f15)

- Both read the whole difference; neither ran a test.
- Nothing calls this part yet and no receiver is named, so nothing is sent by it alone.
- May stand in any run that does not touch ThreadlineBootstrap.ts; lands after the receiving part.
