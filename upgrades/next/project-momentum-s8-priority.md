# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

This adds slice S8 of Project Momentum step 1: the priority register, the daily priority suggestion card, and the daily purpose review reader (docs/specs/project-momentum-registry-additions.md §2, §2a). It is off by default.

- **`MomentumPriorityRegister.ts`** reads PR 3678's owner-set priorities from the Chief of Staff journal, read only, through `ChiefOfStaffLoop.priorityRegister()`. Before PR 3678 merges, it reads "priority not available yet".
- **`MomentumPurposeReview.ts`** reads the newest daily purpose review folder named by `projectMomentum.purposeReview.dir`; on Echo that is Project Alignment's evening review. A stale or missing review counts as none.
- **`MomentumPrioritySuggestions.ts`** and **`MomentumPrioritySuggestionService.ts`** run one assessment a day on the lease holder, through one judge-lane call. Suggestions are recorded first, then go on one owner card, with none on an empty day. The owner's answer is read strictly into verdicts. A yes never sets a priority.
- **`GET /work/projects/momentum/priorities`** is a new bearer-only route that lists each bound project's priority and its latest purpose-review rating.
- **Records:** `priority-suggestion`, `priority-suggestion-verdict` and the `priority-assessment` state are validated strictly.
- **The spec** gains §2a (the daily purpose review, reused and not rebuilt; the version built into Instar is slice S11, CMT-2422). <!-- tracked: CMT-2422 -->

## What to Tell Your User

Nothing changes yet. This is the part of the coming Project Momentum feature that shows each project's priority next to how its daily purpose review rated it. Once a day it may suggest priority changes on a single card. Nothing changes unless you set it yourself. It stays switched off until the rest is built and tested.

## Summary of New Capabilities

- `GET /work/projects/momentum/priorities`, bearer only, off by default.
- A daily priority suggestion card for the owner, off by default.

## Evidence

- tests/unit/MomentumPriorityRegister.test.ts: newest owner-confirmed priority; what PR 3678's fold would drop; row labels.
- tests/unit/MomentumPurposeReview.test.ts: newest folder; topic mapping; missing, stale or bad results; concerns.
- tests/unit/MomentumPrioritySuggestions.test.ts: proposal floors; refusal memory; strict answers; one card.
- tests/unit/MomentumPrioritySuggestionService.test.ts:
  - once a day, with one card or none;
  - couldn't-check;
  - waiting for the review or the fallback hour;
  - verdicts from numbers, approve and close;
  - asking again;
  - refusals that need newer evidence;
  - lease holder only.
- tests/integration/project-momentum-stopgap-routes.test.ts: the priorities route: rows, not available yet, unreadable is 503, bearer.
- tests/unit/project-momentum-wiring.test.ts: the S8 wiring. tests/e2e/project-momentum-alive.test.ts: the route is mounted.
