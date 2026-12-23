We reproduced a Threadline notice formatting problem once locally. No live case was counted.
Adjust how the existing notice presents the subject.
Keep the same privacy decision, recipients and delivery limits.

# Threadline notice formatting

**Change class:** correction — corrects: observed: one local check found a Threadline notice formatting problem — surface: Threadline notices

## Summary of the change

Tier 1. One source file adds 25 lines and removes nine. This presentation change keeps the existing routing and limits. The tests compare the two delivery paths and both chat formatters.

## Decision-point inventory

The notifier chooses how to display the subject for the receiving surface. The privacy rule still decides whether to admit the message. The existing sender and overall limits still apply.

## 1. Over-block

The original message stays in the store. Punctuation and spacing can change in the preview. Tests preserve Persian and emoji joiners. Unusual formatting can still differ in the preview.

## 1b. Simplest robust route

No setting governs this preview. Preparing the subject in the existing notifier avoids changing how either chat service formats unrelated messages.

## 2. Under-block

This correction applies only to the subject in the notice. It does not verify claims the sender makes.

## 3. Level-of-abstraction fit

The notifier knows whether it is writing to an agent session or the owner’s feed. Each receives the form appropriate to that destination.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the subject is a quotation. It confers no rights and cannot change which session receives the notice.

## 4b. Judgment-point check

The existing privacy decision and sender limits remain in place. The decision inventory check passed.

## 5. Interactions

If a session declines the notice, the owner’s feed gets its own version. The message body stays in the store.

## 6. External surfaces

Local checks compare the actual text prepared for Telegram and Slack. No test message went to either service.

## 6b. Operator-surface quality

The notice identifies whose words appear in the preview. An empty subject retains its existing short explanation.

## 6c. Delight the user

The owner can recognize an expected exchange without opening a new session or changing a privacy setting.

## 7. Multi-machine posture

Each server prepares its own notices. Existing installations receive the change with the normal software update. No stored format changes.

## 8. Rollback cost

A revert restores the earlier presentation for future notices. It leaves previously sent messages alone.

## Self-action

The change schedules no work. The existing fallback keeps its destination and delivery limits.

## Related work

The original Threadline privacy notice supplies the sender, receipt time and subject. This update keeps those fields.

## Seen before

One local reproduction. No live case was counted.

## Evidence pointers

Three regression checks failed on the original version. All 230 tests in four focused files passed on the final version. The narrow type check and decision inventory check passed. Live receipt remains unverified.

## Class-Closure Declaration

unbounded-self-action: n/a. Formatting a notice starts no work.

## Second-pass review

**Reviewer:** Operations

Operations found two text presentation regressions during review. Both failed on the first revision. Operations independently verified the corrected cases and the placeholder on the revised version. The governing source checks match. The advisory notes that a subject may contain private information, a preview can omit the ending and bursts can exhaust the limits. The same fields, recipients and limits apply as before. Rule 57 introduces no new quota decision here. Rule 62 remains open for live receipt.
