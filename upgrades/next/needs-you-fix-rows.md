<!-- bump: patch -->
## What Changed

The "A fix is waiting for your approval on GitHub" row on the console's Needs-you list and on the Development page's To do list now tells the truth in two cases where it did not.

- **An open fix whose link is not known yet is "could not check", never missing.** The fix worker built each fix's GitHub link from the repository name it learns on its own run, so after every server restart (and after an approver acceptance or a cleared canary latch) open fixes dropped off both lists until its next run, with nothing saying a check had failed. Two changes:
  - Root: `FeedbackExecutorService.executionStateFor()` now falls back to the source repository's origin remote (the same fallback the disarm and stop paths already use), read with one short `git remote get-url` on the first queue read after a reset and cached (a non-GitHub or unreadable remote is cached too and re-read after 5 minutes), so the link comes back on the next queue read instead of the next run.
  - Surface: while a link is still unknown, the Needs-you feedback source keeps the rows it has and names itself in `couldNotCheck` (`GET /needs` → `complete: false`, "the feedback queue"), and the Development page shows "I can't tell whether feedback needs you: the GitHub link of an open fix is not known yet". A new optional `incomplete(results)` hook on a Needs-you source carries this.
- **A fix that failed its independent review is not listed as waiting for approval.** The triage queue item carries a new `reviewFailed` field (true only when the review verdict recorded for the current head is `fail`). Both lists skip such fixes, the calm line and the "Being fixed" tile no longer count them as waiting for review, and the queue row on the Development page says "did not pass its review" instead of "fix waiting for your approval".

Files: `src/feedback-factory/execute/FeedbackExecutorService.ts`, `src/feedback-factory/triage/FeedbackTriageService.ts`, `dashboard/console/development-model.js`, `dashboard/console/needs-model.js`, `src/server/CapabilityIndex.ts`, `src/data/awareness/feedback-fix-approval-rows.md`.

## What to Tell Your User

The list of things waiting for you no longer hides a fix that is open on GitHub just because the agent restarted: if it cannot see the fix's link yet, it says it could not check, and the fix comes back within a moment. A fix that failed its own review is no longer shown as waiting for your approval, because the agent will close and redo it on its own after a short grace period. Nothing to do.

## Summary of New Capabilities

- `GET /feedback-factory/triage/queue` items carry `reviewFailed` (boolean).
- Open fixes keep their GitHub link after a restart without waiting for the fix worker's next run.
- The Needs-you list names the feedback queue in `couldNotCheck` while an open fix's link is unknown.

## Evidence

- The gap was read in code on the installed build: `fixesAwaitingReview` keeps only items with a `https://github.com/` `prLink`, and `executionStateFor` returned `prLink: null` whenever `this.availability` was null (set null at construction and by `setApproverAcceptance`, `revokeApproverAcceptance` and the canary-latch clear), so those fixes vanished with no could-not-check entry. The review-failed path patches `reviewVerdict: 'fail'` and `reason: review-failed:*` while the attempt stays `pr-open`, which the queue mapped to `pr-open` with no other signal.
- Unit (dashboard, Development To do list): `tests/unit/console-development.test.ts` › "fixes waiting on GitHub: the To do list" (linked fix is a to-do; unlinked fix is can't-tell with the exact headline, needs tile and line; linked beside unlinked; review-failed linked and unlinked not listed; queue row words; an unlinked failed-review fix is not could-not-check; the calm line and the Being fixed tile do not count failed-review fixes as waiting).
- Unit (Needs you, through the real `/needs` composer and the console models): `tests/unit/needs-read.test.ts` › "fixes waiting on GitHub (feedback source)" (linked fix is one item and complete; unlinked fix is `couldNotCheck` + `complete: false` + source `failed`, no item; mixed; review-failed not listed and not could-not-check).
- Unit (executor): `tests/unit/feedback-factory/execute-service.test.ts` (link after an availability reset comes from the origin remote; queue carries `reviewFailed: false`), `tests/unit/feedback-factory/execute-review-failed-recovery.test.ts` › "the queue says a failed review is not waiting for approval" (failed head reads true; a new head with a reviewer-away retry, a new code-owned head, or a moved head reads false although the `review-failed:*` reason is still on the row).
- Side effects: `upgrades/side-effects/needs-you-fix-rows.md`.
