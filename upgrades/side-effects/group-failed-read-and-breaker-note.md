# Side-Effects Review — Group: a pass refused on a failed read is offered again, and the breaker's note is right

**Version / slug:** `group-failed-read-and-breaker-note`

**Change class:** correction — corrects: observed: #4925 passed its full run on 2026-12-21 and then waited 9 minutes 32 seconds to land because the merge step could not read its verify record, and the breaker signal of 2026-12-20 19:13 UTC wrongly said that this machine runs every verify itself — surface: a merge refused only because a read failed is offered again within the existing three re-offers, the first four failed reads on a head no longer count as merge attempts, and the breaker signal and its guidance say what really happens to waiting work

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| failed-read re-offer: the merge step's failed-read category, the hand-off's retry list and the watcher's attempt ladder, with their unit tests | failed-read-reoffer.md | one screen for the group, through Turns; receipt named in the description |
| breaker note: the signal's text, the reservation guidance and its migration, with their unit tests | peer-breaker-note.md | the same screen |

## How the members meet

Both edit `src/localVerify/LocalVerifyService.ts`, in separate places: the first one line of the hand-off's result handling, the second the breaker's note and one small helper beside the dispatch policy. No other file is shared, and neither reads what the other writes. The combined tree is the two reviewed commits applied to one base, with their two separate group records replaced by this one.

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review of each member, then one focused screen of the group.
- **Install:** the coordinated verifier install on the Studio and the M5.

## Self-action
unbounded-self-action: none added; at most three re-offers per pull request and head, from the existing shared budget. The second member is wording only.

## Signal vs authority
No authority added; each re-offer passes every existing gate again.

## Multi-machine posture
machine-local BY DESIGN, with the landing lease holder's merge hold and its breaker; installed on the Studio and the M5 together. The guidance travels with the ordinary update.

## Rollback cost
Revert the commit; both members go together.

## Seen before

- **Searched:** the merge watcher's log, the verify log since 6 Dec and the take-back specification for a silent peer
- **Found:** other failed reads are already retried from the same budget; the specification lists both wrong texts as left behind
- **Differs:** this refusal mixes failed reads with real ones, so its reasons decide; nothing else covers the texts

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-21; the answer for each member is recorded in the pull request's description.
