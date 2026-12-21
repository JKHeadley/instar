# Side-Effects Review — Needs You never hides a card that waits on the person

**Version / slug:** `needs-you-with-person-never-hidden`
**Date:** 2026-12-20
**Author:** Echo, Needs-you rule owner
**Change class:** correction — corrects: observed: with the owner-admission filter on, both projections hid every "looks done and needs your OK" project wait, four of them the owner's own decisions, and the replay counted none as lost — surface: a Work Board card marked with-person and its linked Chief of Staff wait stay on the Needs You list for every client contract
**Second-pass reviewer:** see below

## Summary of the change

Tier 1: a revert undoes it, there is no new setting, nothing stored changes shape, and the filter stays off by default.

The owner-admission provider hid a Chief of Staff project wait whose kind was `confirm`. It also hid that project's server-owned Work Board card when the Chief of Staff's current record said confirm. Those waits are the owner's sign-off on a project the owner judges, and each card is `with-person` on the board. Both hides are removed. The console's Work Board row now carries `board.withPerson` for a with-person card and never marks such a card `ownerAction: false`. The composer floor and the provider both refuse to hide a row with that flag. Schema 2 folds rows kept as today that share one source, the same words and the same link into one row with its count, the same as schema 1's collapseRepeats. The replay counts with-person rows hidden on each contract.

**Measured:** a read-only replay of this code against the Studio's live reads on 2026-12-20. Today's list has 17 rows. Schema 1 shows 12 and schema 2 shows 12, against 6 and 7 before. Each of the six project waits appears once in each projection. withPersonHiddenV1 and withPersonHiddenV2 are both 0, and nothing is unexplained.

**Not measured:** a live switch; the filter stays off, and switching it on belongs to Jobs and Projects.

## Decision-point inventory

- Provider, `chief-of-staff`: a `need:cos:waiting:` row with wait kind confirm is now kept as today, where it was hidden. Lease rows are still hidden.
- Provider, `workBoard`: the confirm-wait hide is removed, and `ownerAction: false` no longer hides a with-person card.
- Composer floor `flaggedAgentWork`: never true for a with-person Work Board row.
- Schema 2 `finish`: new fold of repeated legacy rows after the covered-wait pass.

## 1. Over-block

None. This change only keeps rows that were hidden.

## 2. Under-block

The two project waits the 20 Dec reviewer judged agent-checkable (Threadline 9210 and Agent Management 61449) come back too, because their cards are with-person. The rule given was that a with-person card is never hidden. Clearing such a card is the agent's job on the board, not the filter's.

## 3. Level-of-abstraction fit

The fact comes from the board's own status through the console row the composer already reads. No title or wording test is used.

## 4. Signal vs authority compliance

No authority change. The filter only reads. It never resolves, closes or approves anything.

## 5. Interactions

- **One row per project.** Schema 1 already combines a Chief of Staff row with its server-owned card. Schema 2's covered-wait pass shows the wait once through the card when both name the same wait episode. On live data every episode matched.
- **The fold** looks only at rows kept as today. Admitted rows carry their own action and are never folded.
- **Team readers** use the legacy path, so nothing changes for them.

## 6. External surfaces

GET /needs and GET /mobile/needs keep the same shapes. The replay adds two summary counts and one fact name.

## 7. Multi-machine posture (Cross-Machine Coherence)

As before: each machine composes its own list from the same pooled reads.

## Self-action

unbounded-self-action: none; no new controller, loop or timer.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the history of src/server/ownerNeedsSources.ts and the 20 Dec trial evidence (needs-trial-20261220/reviewer/review.md)
- **Found:** #4178 (2026-12-02) added the confirm-wait hide, on the Chief of Staff's reading that a looks-done confirmation is not an owner ask
- **Differs:** this change reverses that hide on the 20 Dec independent review and adds a structural with-person guard and a replay count, so the same loss cannot pass the replay unseen

## Second-pass review

**Reviewer:** independent non-author agent review, 2026-12-20. Round 1: DO NOT CONCUR on one high finding: the schema 2 fold keyed only on a link, so two approvals or attention asks with the same title but different actions could merge and lose the second action. Fixed: the fold now takes only plain-link rows with no ask id, and the unit test covers approval and attention pairs. Also taken: the any-contract test now asserts the card in v2 and the combined row in v1, and one stale test comment was fixed. Left as designed: schema 2 shows a Chief of Staff wait once through its card only when both name the same wait episode (live data: all six match), so a card with no episode shows beside its row, as before. Every other part was checked and found correct: the ownerAction readers, grace copies, ordering, replay bookkeeping and async order.
