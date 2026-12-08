# Side-Effects Review — file-level main evidence for the import-related re-run

**Version / slug:** `retry-file-evidence`
**Date:** `2026-12-08`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `Claude Opus 5.5 fresh-context reviewer subagent, Small Failures session (15:03 PT), one round under the owner's rule: PROCEED, no real findings; it traced every edited test to pass and found no other test asserting the old per-name refusal. Non-author concurrence (Chief 9b04f45a, verifier class): Scaling the Test Line, CONCUR at staged tree 6c7d9077 (15:07 PT), no real-harm blocker`

## Summary of the change

Amends `docs/specs/local-verify-import-related-rerun.md` (new subsection "Amendment (2026-12-08): file-level main evidence") on Chief ruling fb699b1b (14:34 PT).

- **`src/localVerify/laneReport.ts` → `importRelatedEligibility`.** A failed test with no usable main record by name may now rest on a usable main record of another test in the same file. It uses the record whose name-sequence hash matches the file's, if one does, and keeps one piece of evidence per failed test so the record pairs them by position. The unchanged checks still apply: hash equality, no file-level failure, 1 to 20 named failures with no duplicates, and three consecutive by-name solo passes. A file with no usable main record is still refused (`noMainEvidenceForTest`).
- **`src/localVerify/peer.ts` → `importRefusal`.** When a peer clears a file, the coordinator now requires that the file was offered with at least one test name, not that every cleared name was offered. Otherwise a peer's file-level clear would be rejected and the PR verified again.

**Why.** PR 4429 lost a 53-minute verify on 8 December to `graph-owned-controller-framing`. It passed alone on the same head three times out of three (Turns nf357). Main had failed another test in that file at 07:42 the same day.

**The switch.** `monitoring.localVerify.importRelatedRerun` was turned on for the Studio by Chief decision (a) in the same ruling. Stewardship made that config write; this change doesn't touch config.

## Decision-point inventory

One decision widens: which import-related failed files get the three-pass solo re-run. Nothing else changes.

## 1. Over-block

Reduced. A file main has shown flaky now gets the re-run even when the failing test differs from the one main failed.

## 2. Under-block

- **Can a change-introduced failure land?** Yes, but only within the accepted risk. The file must already have a usable main failure within the evidence window, its test set must be unchanged, and the failing tests must pass three solo runs in a row by name. A race introduced in such a file can still pass, and main's next verify catches it. The spec amendment states this and the weaker "why three" argument. It touches none of the owner's five real harms.
- **What stays held:** files the PR edits, files with no usable main record, file-level crashes, more than 20 failed tests, duplicate names, and a changed test set.

## 3. Level-of-abstraction fit

The change is in the one pure function that decides eligibility, so the coordinator and every peer judge alike. The peer consistency check moves with it.

## 4. Signal vs authority compliance

The line's verdict remains the authority. The change widens what evidence it accepts and adds no new authority.

## 4b. Judgment-point check

None added. The rule is deterministic.

## 5. Interactions

- **Peers on an older build** still refuse file-level clears they didn't receive. Each judges with its own copy, so a mismatch costs one re-verify, not a wrong verdict.
- **Recording.** The record's `evidence` entry for a file-level clear names the PR's failed test, with the main line and run log of the other test's main failure. Its `mainLine` shows which failure it was.
- **Reviews of refusals** (`importRelatedReview`, `mainHealth`) read logged refusals. There will be fewer `noMainEvidenceForTest` entries, and their shape is unchanged.

## 6. External surfaces

None. There is no new route, config key or record field.

## 7. Rollback cost

Revert two small hunks. Or set `monitoring.localVerify.importRelatedRerun` to false, which is read live with no restart, to turn the whole rule off.

## Second-pass review

**Reviewer:** Scaling the Test Line (CONCUR at 6c7d9077, 15:07, message c7848192)

Non-author concurrence for a verifier-class change, as Chief 9b04f45a requires. Before that, a fresh-context subagent read it in the Small Failures session (15:03): PROCEED, no real findings.

## Follow-ups from the review (none holds the change)

- A file-level clear's `evidence` entry names the PR's failed test, but its main line and run log come from another test's main failure. An `evidenceFrom` field would make the source explicit.
- The peer check now accepts any cleared name for an offered file. A tighter check would require each cleared name to be offered, or to rest on an offered test of the same file.
- The two-failed-tests case asserts only that solo runs start. A full-clear variant would be stronger.
- From Scaling the Test Line: when a failed test has its own record by name whose hash is stale, the rule refuses (`testSetChanged`) even if another usable record of the same file has the current hash. Preferring a hash-matching record first would match the spec wording and avoid a needless refusal. This is conservative, so it doesn't hold the change.
