---
title: Project Momentum purpose review
description: How the daily purpose review gathers evidence, judges direction, and reports its findings.
---

Momentum's daily purpose review asks whether a project's work still serves the owner's verified direction. It observes and reports; the review itself cannot merge a pull request, close a project, or change its priority. During the paired trial, its owner document goes to Project Alignment for comparison before any cutover.

## Establish the direction and evidence

`PurposeReviewRecords` defines the durable review records. `PurposeRecordBuilder` builds a project's purpose from verified owner messages, while `PurposeQuote` checks quoted words against the source. `PurposeReviewAccessFilter` keeps evidence outside a reader's access scope out of their result. `PurposeEvidence` gathers work observations; `PurposeWorktreeReader` reads worktree changes and `PurposeOpenPrs` reads open pull requests. `PurposePrCredit` uses recorded worktree readings to attribute work rather than treating a pull request label as proof. `PurposeReplyLink` records a reply's source message only when the link is unambiguous; the link alone does not prove the source message asked for the work.

`PurposePoolHistory` reads candidate direction from the agent's conversation history and records gaps in that read. `PurposePlanApproval` checks whether a verified owner message approved a plan. `PurposeSessionMessages` reads session messages and Chief of Staff check-ins as work evidence; those messages do not become owner instructions merely because they appear in the same project.

## Run and judge a review

`PurposeSchedule` determines which review slot is due. The lease holder runs `PurposeReviewService`, with `PurposeSpend` accounting for model use and `PurposeSlotFinality` keeping a daily result final across machines. `PurposeVerdict` judges the verified direction against the observed work. Unreadable evidence stays unknown. `PurposeDeliverables` and `PurposeCommitments` provide the project's promised outcomes, while `PurposeOutcomes` records what the review concluded.

`PurposeTreeCheck` compares the project tree with the direction recorded for it. `PurposeStandingProject` identifies the standing project responsible for the review, and `PurposeAttributionJob` checks requester attribution on a weekly sample.

## Report without taking over the project

`PurposeResultRenderer` prepares the finding. `PurposeOwnerDocument` produces the daily document, routing it to Project Alignment as a shadow document during the paired run. `PurposeOwnerDecisionCard` keeps decisions that require the owner on their own card. `PurposeSelfReview` checks the review project itself, and `PurposePrototypeComparison` compares the built-in results with Project Alignment's existing practice. `PurposeCutover` records when the paired run ends; it is separate from the act of reviewing a project.

`PurposeBrief` formats a fixed brief for a project session. `PurposeBriefIntake` handles sending it and the receiving side's custody. `PurposeDeliveryStore` records delivery state, and `PurposeDeliveryMatcher` checks the destination session's own record before treating a brief as delivered.
