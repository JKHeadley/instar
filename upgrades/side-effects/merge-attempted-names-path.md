# Side-Effects Review — The Merger's Merge-Attempted Line Names the Path That Merged

**Version / slug:** merge-attempted-names-path
**Date:** 2026-12-19
**Author:** Echo, Small Failures (from the Chief of Staff's 130942a7, after Compass 112's #4809 trace)
**Second-pass reviewer:** to be named after the non-author review
**Change class:** capability — ladder: not applicable: no config flag, the merger's merge-attempted audit line also records the path, floor, check rollup and any hand-off proof

## Summary of the change

src/monitoring/GreenPrAutoMerger.ts:

1. **act() takes a last optional parameter, `via: 'tick' | 'hand-off'`,** defaulting to 'tick'. The Local Verify hand-off call (`opts.handoff` in tick) passes 'hand-off'. The routine loop over ordered candidates keeps the default.
2. **The merge-attempted audit line adds:**
   - `via`;
   - `floor` (local or actions);
   - `rollup`, the PR's statusRollup, or null;
   - `proof` and `expectedBaseSha`, only when the hand-off carried them.
   pr and head stay as before.

Why: on 19 Dec #4809 merged at 21:11:04Z while Local Verify held its hand-off for main health. The merger's journal (logs/green-pr-automerge.jsonl) had list-read, then merge-attempted, then merged, so the tick path could only be inferred from the missing hand-off line (Chief 130942a7).

What the line does not carry: the Local Verify status description (for example "authorized"). The merger does not read it; its local floor reads Local Verify's record directly (hasRecord). Adding it would cost a GitHub read per attempt.

tests/unit/green-pr-local-floor.test.ts adds two cases:
- a routine tick writes via 'tick', floor 'local' and rollup 'SUCCESS', with no proof or expectedBaseSha;
- an exact Local Verify hand-off writes via 'hand-off'.

No test is deleted, skipped or relaxed.

## Decision-point inventory

None.

## 1. Over-block

None.

## 2. Under-block

None.

## 3. Level-of-abstraction fit

The line is written where the attempt starts; the path is passed in by the two callers that know it.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

- green-pr-local-floor.test.ts:752 counts merge-attempted lines; the count is unchanged.
- feature-ladders.json names the event in prose only.

## 6. External surfaces

Four more fields on one audit line in logs/green-pr-automerge.jsonl.

## 7. Multi-machine posture (Cross-Machine Coherence)

Per-machine audit file, as before.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** readers of merge-attempted in src, tests and scripts.
- **Found:** one counting test and one prose mention.
- **Differs:** first change to this line's fields.
