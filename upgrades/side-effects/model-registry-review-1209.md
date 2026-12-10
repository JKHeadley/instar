# Side-Effects Review — model registry 45-day review, 2026-12-09

**Version / slug:** `model-registry-review-1209`
**Date:** `2026-12-09`
**Author:** `Echo`
**Second-pass reviewer:** `not required: data-only review record, no code or pin change`

## Summary of the change

The staleness check in `lint-model-registry-freshness` failed every commit once `lastReviewedAt` (2026-10-25) passed 45 days. The Chief of Staff (d902a352) gave me the review as ladder work, to be done the same way as the 2026-10-25 review. Each pinned id and each frontier topModel got a live one-line prompt on its own door.
- Claude ids (`claude -p` 2.1.340) and Codex ids (`codex exec` 0.172.0) all answered.
- The gemini-cli door is recorded as UNPROBED, per the Chief's ruling 52de4fa5: no machine has a working Gemini door. The pin is unchanged.

Only `lastReviewedAt` (set to 2026-12-09) and `$lastReviewNote` change.

## Decision-point inventory

None changed. The drift tooth and enforcement stay as they are.

## 1. Over-block

None.

## 2. Under-block

The Gemini pin passes the staleness check without a live probe this cycle. The note says so in plain words. Gemini support is paused on Echo, so no routing depends on it today.

## Framework generality

Every door in the registry is covered. Claude-code, anthropic-headless and codex-cli were probed live. Gemini-cli is recorded as unprobed, with the reason. Pi-cli has no pins.

## 3. Level-of-abstraction fit

The manifest is the single human-edit surface for this review.

## 4. Signal vs authority compliance

No authority changes.

## 4b. Judgment-point check

None.

## 5. Interactions

None. No routing, pin or frontier set changes.

## 6. External surfaces

None.

## 7. Multi-machine posture

Repo data, the same on every machine.

## 8. Rollback cost

Revert the commit. The check then fails again until the next review.

## Conclusion

Data-only review record. Ship.
