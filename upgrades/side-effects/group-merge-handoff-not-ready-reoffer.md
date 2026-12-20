# Side-Effects Review — Group: re-offer a green the merger was not ready for

**Version / slug:** `group-merge-handoff-not-ready-reoffer`

**Change class:** capability — ladder: not applicable: no config flag, Local Verify re-offers a green after 45 seconds when the merger answered that it was not ready, instead of leaving it to the merger's 10-minute tick

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/localVerify/handoffReadRetry.ts and src/localVerify/LocalVerifyService.ts: a not-ready merger answer (including a hold) is re-offered after 45 s, 4 min and 6 min from the per-head budget; tests/unit/localVerify/strandedGreenReoffer.test.ts covers it (two regression cases by Ladder Operations), and tests/unit/localVerify/handoffReadRetry.test.ts moves the held row from its real-answer list to its own re-offer case | merge-handoff-not-ready-reoffer.md | the touched test file and the importers of both source files through Turns; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; bounded by the existing per-head budget of 3 re-offers.

## Signal vs authority
No authority added.

## Multi-machine posture
Lease holder only; in-process timer.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** timed hand-off re-offers in Local Verify
- **Found:** the 30 s contexts-unverifiable re-offer
- **Differs:** the merger's not-ready answers now use the same timed re-offer

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. On the hro1c delta they found the not-ready re-offer passes 18 of 18 run in isolation (e5ebf8f9), and on ea363f09 they passed the hro1d delta, which moves the held row of handoffReadRetry.test.ts from its real-answer list to its own re-offer case (b4f99df3). Their stated limits: a hold that is still live can spend all 3 re-offers of the per-head budget, earlier read retries shorten that runway, and the held-path test simulates the merger's answers, so it proves the scheduling, not the merger integration.
