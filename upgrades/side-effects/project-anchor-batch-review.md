# Side effects — Read-only project purpose review

## Authority and privacy

The route reads configured proposals only after the existing dashboard operator check. The nominated source must come from the project's current, unambiguous conversation and match an original message from the verified owner. A candidate file and a review ID carry no approval authority. The view rejects confined or uncheckable conversations. The Echo pilot must verify owner-only login on the serving host before sharing.

## Data and resource effects

The serving agent reads an optional reference-only manifest. The live pilot accepts two source references in total. A request can perform at most two bounded source lookups. The dashboard does not repeat automatic reads when the review is open. Verify latency with the actual Echo candidates before sharing. Responses are marked no-store. The route writes no project data and sends no notices.

## Availability and rollback

Without a valid manifest the route is unavailable. A valid manifest with no verified rows is visible as incomplete. Roll back by withdrawing the preview manifest and link. Refresh after withdrawal clears the visible rows and the snapshot ID. Subsequent changes to approval and the project writer are separate.

## Evidence

The original route revision passed 10 unit and 2 HTTP tests and received independent concurrence. The read-only preview spec completed internal and external review. The merged worktree passed 28 focused unit and error-handling checks, 5 HTTP checks and 36 route ratchet checks. Signed-in phone verification is pending.

## Independent code review

Pipeline Strategy concurred on staged diff 9d2220fa after the confinement tests were added. The reviewer independently verified that concurrence carries to replay tree 193c68e9 on main 3c1501ac. The review covered operator proof, data provenance, confinement, resource bounds, and the absence of a write route.

The independent reviewer also concurred on the read-only route annotation in tree 417dfdf5.

## 6b. Operator-surface quality

1. The heading and first project show immediately, with source selection and inclusion controls on the card.
2. The project title and proposed quote lead the card. The source picker uses a date and a short excerpt. The review ID never appears as content.
3. The preview offers no destructive action. Changing or excluding a source affects only the current review.
4. The fixture at 390 pixels showed readable labels and a full quote without horizontal scrolling. The live signed-in phone check remains a separate release step.

## 6c. Delight the user

The preview is a new screen reached from the Projects link. The visual order is the review heading, the selected count and the project cards. Read the wording first, then choose a source or change inclusion on that same card. Modest padding separates the quote, date and controls. The picker uses the date and a short excerpt as secondary details. Both widths use the same dashboard renderer. The embedded or native app surfaces have no new screen in this slice.

- Before: none — new screen: the Projects page had no purpose-review view.
- After: docs/specs/reports/project-anchor-preview-evidence/after-390.png
- Before: none — new screen: the desktop Projects page had no purpose-review view.
- After: docs/specs/reports/project-anchor-preview-evidence/after-1280.png

## Second-pass review

**Reviewer:** Pipeline Strategy (echo-pipeline-strategy) and independent reviewer preview_visual_review.

Both concurred on the revised after-390.png and after-1280.png captures. They confirmed the quote and date labels, the no-save instruction and the layout. Chrome measured both selection controls at 44 pixels or taller at both widths. Pipeline Strategy noted that browser-native control styling can be refined later. Signed-in phone verification is still required before sharing.

## Class-Closure Declaration

`unbounded-self-action`: closure `n/a`. The preview is a one-shot user-driven read or selection refresh. It has no self-triggered loop, write, delivery or background retry.
