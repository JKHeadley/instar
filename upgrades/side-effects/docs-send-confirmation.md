# Side Effects Review — Document comment send confirmation

Reviewer: echo-pipeline-strategy, independent reread on ccbba17c520dfec27fb58b3dc3b39910e9e003e2.

## Tier and scope

Tier 1 repair to the existing browser send flow under Instar Documents §3.8. No new permissions or routes.

## Over-block and under-block

In-flight sends disable the control. Same-browser retries use the existing device-scoped request ID for the same comment snapshot. If a retry receipt is unreadable, the browser alerts the reader and clears it. Cross-device deduplication is outside the browser receipt.

## Level of abstraction

The page counts unsent comments and keeps resolution independent. The browser keeps a hashed snapshot and a request receipt scoped to its device and the document.

## Signal versus authority

The viewer uses the existing signed conversation send and document receipt services. The visual confirmation follows the signed receipt.

## Interactions and external surfaces

Comments still go to the original conversation. The browser keeps one receipt for each document and device that sends. The native Send control is implemented separately.

## Rollback

Revert the viewer and model changes. The browser receipts are local and the server contract is unchanged.

## Evidence

The reviewed tree passed 51 unit, 12 integration and 6 lifecycle checks. A 390-pixel Chromium check using synthetic comments and loopback transport confirmed a single notification after a failed reply and reload, with Sent, zero new comments and the destination visible.

## 6b. Operator-surface quality

The Send button remains the primary action. Sending, Sent, the count, and the conversation name use plain language and reveal no request IDs or other internals. The viewer adds no destructive control. The actual 390-pixel Chromium capture shows a readable button, count, and destination together.

## 6c. Delight the user

1. Hierarchy. The document title and content lead. The bottom bar groups the send confirmation with the control and the new comment count.
2. Next action. Send is a labeled button when comments are ready. After delivery the same control reads Sent, with the destination beside it.
3. Spacing and type. The confirmation uses the existing bar type and spacing, with wrapping for long conversation names at phone width.
4. Reader-facing content. The feedback names the destination and leaves request IDs out of the page.
5. Cross-platform. The matched browser captures use 390 CSS pixels with the same synthetic document after sending. The Mac and iPhone native controls need separate review. Other browsers using this page receive the same labels.

- Before: ../../.instar/dashboard-makeover/instar-docs/docs-send-before-390.png
- After: ../../.instar/dashboard-makeover/instar-docs/docs-send-sent-390.png

## Second-pass review

**Reviewer:** echo-pipeline-strategy independently reviewed docs-send-before-390.png and docs-send-sent-390.png at 390 CSS pixels and concurred on runtime tree ccbba17c520dfec27fb58b3dc3b39910e9e003e2. The original transient notice and bottom bar disagree. The revised count, button and destination agree, and the discussion remains open. The reviewer noted that the narrow bar wraps the count and button label. Retry deduplication was checked in source and by the fixture's request record.
