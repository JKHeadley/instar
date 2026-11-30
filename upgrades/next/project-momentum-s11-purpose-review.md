# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

This adds slice S11 of Project Momentum: the daily purpose review, built into Instar for every agent (docs/specs/project-momentum-s11-purpose-review.md, amending docs/specs/project-momentum-registry-additions.md §2a). It ships dark behind `projectMomentum.purposeReview.builtin.enabled` (off on every agent, Echo included) and starts in `observe` mode, which writes records and a shadow document and sends nothing. It does nothing until Project Momentum is on and every pool machine advertises the new `projectMomentumPurposeReview` state-sync capability. <!-- tracked: CMT-2422 -->

- **Records** (`src/core/PurposeReviewRecords.ts`): sixteen new record types in the existing `project-momentum-record` kind (slots, lease claims, purpose records, verdicts, baselines, pages, tree mismatches, worktree readings, pull request links, delivery receipts, intake-seen records, deliverables, briefs, held decisions, outcomes, final markers), each with its own field table, a 64 KB body limit and, for the self-describing writers, a check that the body's machine id equals the journal entry's origin. `StoreValidateContext` now carries that origin. `momentum-state` gains the `cutover`, `purpose-timezone` and `purpose-pool` kinds. Milestone nodes gain an optional `purposeDeliverableId`, accepted only while the capability gate holds.
- **Schedule** (`src/core/PurposeSchedule.ts`): a daily full review at 21:00 and window checks at 09:00, 13:00 and 17:00 in the frozen zone, a model-free self-check every 3 hours, coalesced missed slots, the eligible set worked out before a slot is skipped, and the date-collision rule after a zone change.
- **Verdicts** (`src/core/PurposeVerdict.ts`): the fixed precedence over the recorded predicates, the floors (delivery only from shipped work, in-progress evidence never moves a verdict toward aligned), `requestedBy` only through a verified reply link plus the call's judgment, requester coverage, model disagreement and the adjudicated wrong-attribution estimate.
- **Slot finality** (`src/core/PurposeSlotFinality.ts`): immutable signed final candidates in the lease's git repository, the first valid one in shared-branch order accepted, a pool of one finalizing locally with a replicated marker, and the pool-growth copy rules.
- **Result files** (`src/core/PurposeResultRenderer.ts`): the folder the unchanged S8 reader reads, rendered all at once from the records, to the observe folder `.instar/state/purpose-review-observe/` until the dispatch cutover. `projectMomentum.purposeReview.dir` is never set by migration.
- **Use-time access filter** (`src/core/PurposeReviewAccessFilter.ts`): the priority register route and the suggestion pass withhold any rating from S11's dispatch folder whose sources narrowed, or whose record is not held.
- **Delivery** (`src/core/PurposeBriefIntake.ts`, `PurposeDeliveryStore.ts`, `PurposeDeliveryMatcher.ts`): briefs travel only through the new router-only mesh command `purposeBrief`, are revalidated with the current holder through `purposeBriefCurrent` just before hand-off, are held while the destination terminal shows a usage limit or a menu, and are tracked in S11's own `purpose-delivery.db` and `purpose-custody.db`, never in the shared inbound delivery store, so nothing S11 writes can block a version rollback.
- **Reply links** (`src/core/PurposeReplyLink.ts`): the server sides of `telegram-reply.sh`, `app-reply.sh` and `POST /messages/send` stamp `purposeReplyOf` on the stored outgoing record under the exactly-one-delivered rule. It never refuses, delays or changes a send. Threadline is not instrumented.
- **Spend** (`src/core/PurposeSpend.ts`): four components under a hard 500-cent daily ceiling (`projectMomentum.purposeReview.llm.maxDailyCents`), calls one at a time with a 30-cent per-call ceiling, each reservation acknowledged by every other paired machine through `purposeSpendHeld` before the call is made.
- **Codex drafts**: the session-to-session message path now records the stranded-draft marker for Codex sessions, so the existing sentinel can recover a message left in a Codex composer.
- **Routes**: `POST /work/projects/<key>/momentum/purpose/pr-link` and `/pre-push-reading` (bind token), and `GET /work/projects/momentum/purpose/coverage` (bearer). All answer 503 while the gate is closed.
- **Notification category** `purpose-review` ("Daily purpose review"): the summary stays in the feed unless the owner turns pushing on.
- **Config**: `migrateConfig` adds `projectMomentum.purposeReview.builtin.mode: observe` and `llm.maxDailyCents: 500` where missing. The switch itself is not written, as Momentum's own is not: absent reads as off.
- **Pass extensions**: the tree check (`PurposeTreeCheck.ts`, suspending done judgments on mismatched nodes in dispatch mode only), deliverable confirmation and re-asks (`PurposeDeliverables.ts`), plan approval (`PurposePlanApproval.ts`), the independent self-review and standing project (`PurposeSelfReview.ts`, `PurposeStandingProject.ts`), the owner and shadow documents through the documents feature (`PurposeOwnerDocument.ts`), outcome grading (`PurposeOutcomes.ts`), held-decision cards and the one close-policy card (`PurposeOwnerDecisionCard.ts`), the weekly requester-attribution sample (`PurposeAttributionJob.ts`), the owner-ask volume (`PurposeOwnerAskMetric.ts`) and the dispatch cutover and rollback (`PurposeCutover.ts`).
- **The pass** runs inside the Momentum lease holder's own pass (a new `passEntries` seam in the capture runtime), not on a timer of its own. Each machine keeps only its own worktree readings and custody pass.
- **Request ids**: the Chief of Staff inject path mints `cos-` (or `momentum-` for a Momentum wake) ids, the session-to-session intake mints `prj-<project>-` ids, and owner messages get `req-` ids at intake.
- **More bearer routes** under `/work/projects/momentum/purpose/`: `adjudications`, `attribution`, `owner-assessments`, `tree-mismatches`, `cutover` and `rollback`.
- **After Project Alignment's review** (spec section "Amendment after PR review"): open pull requests, session-to-session messages and Chief of Staff check-ins now count as direction evidence; a source that cannot be read is "unknown", never an empty list; a project's own open commitments count as on-purpose work; a new `unreachable` verdict; and in observe mode each verdict is compared with the prototype's verdict files (`projectMomentum.purposeReview.prototypeVerdictsDir`), with cutover refused until 7 daily reviews, 21 window checks and 80% agreement over at least 30 compared pairs.
- **`instar dev:open-pr`**: Instar's own pull-request path for a bound project session (pre-push reading, push, `gh pr create` with a `Project:` line, then the link).

## What to Tell Your User

Nothing changes yet. This is the built-in version of the daily check that compares each project's work with what you asked for, in your own words, and notices when a busy project is spending its day on other projects' work. It is switched off, and when it is first switched on it only watches and writes notes; it sends no messages and asks you nothing until it has proved itself against the existing review.

## Summary of New Capabilities

- The built-in daily purpose review, off by default, observe-first.
- `GET /work/projects/momentum/purpose/coverage`, bearer only.
- `POST /work/projects/<key>/momentum/purpose/pr-link` and `/pre-push-reading`, bind token only.
- The `purpose-review` notification category.

## Evidence

Static checks only in this build session; the test files are listed in the side-effects artifact (upgrades/side-effects/project-momentum-s11-purpose-review.md).
