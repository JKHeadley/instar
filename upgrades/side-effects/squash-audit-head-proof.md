# Side-Effects Review: a squash landing's audit inputs may also be proved against the tested PR head

**Version / slug:** `squash-audit-head-proof`
**Date:** `2026-12-13`
**Author:** `Gap Fixes Go Live (echo)`
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: observed: every squash landing that added an audit report was refused equal-tree credit and paid a full main run (#4674 09:55, #4675 10:37 PT, 13 Dec) — surface: the equal-tree main credit's audit-input proof only (up to four extra GitHub reads on a refusal path; one-time verifier-version change on install)

## Summary of the change

`src/localVerify/LocalVerifyService.ts`, in `maybeCreditEqualTreeMain`, gives credit only when the landed commit's audit inputs (`SQUASH_AUDIT_INPUTS`: `docs/audits`, the standards registry, the three audit scripts and the ratchet test) are proved to match a check that passed. Until now there was one proof: the inputs are unchanged from the tested base. A landing that adds an audit report changes `docs/audits`, so it could never pass. Both of today's refusals were exactly that. #4674 added `local-ci-test-parity-2026-12-13.md` and #4675 added `unlanded-work-census-2026-12-13.md`. Nothing else among the inputs changed.

This change adds a second proof: the inputs equal those at the tested PR head. The audit ratchet (`tests/unit/audit-convergence-reports.test.ts`) reads each report through `gitShow(change.head, f)`, the PR head that the tested run was given (`AUDIT_CHANGE_HEAD_SHA`, orchestrator.ts). When the PR head's audit inputs equal the landed commit's, the tested run read exactly the landed reports, registry, scripts and test. It ran them over the same tracked file list, because the merge tree equals the landed tree (checked earlier in the same function). A main run of the landed commit reads base equal to head, so `responseChangedFromBase` is false and it skips the standard-evidence step. Its checks are therefore a subset of the tested run's. The same seam does the comparison (`squashAuditInputsUnchanged(from, landedSha)`, mode and object id per input, exact tree, not truncated), so the strength of the proof is unchanged. The first proof is tried first and is unchanged.

Tests: `tests/unit/localVerify/LocalVerifyService.test.ts` gains two cases. In the first, the inputs differ from the base but equal the PR head: credit is given, and the seam is asked about the base and then the head. In the second, they match neither: credit is refused with `squash-audit-inputs-unproved` and a full run is queued. The existing table case (inputs unproved, so a full run) still holds.

## Decision-point inventory

One existing authority, the equal-tree credit that lets a landing skip a full main run. Its audit-input condition gains one sufficient proof. The other conditions are untouched: signed or local record, exact merge tree, verifier, policy, Node, gating lanes, retry history, baseline, lease and head rechecks.

## 1. Over-block

Less than before. Landings that add or edit an audit report are now credited when the PR head carries the same audit inputs as the landing. That holds for every group PR built on the main tip.

## 2. Under-block

- A PR head behind main, while main changed an audit input after the PR's branch point: the PR head differs from the landing, and the base proof also fails if the PR touched the inputs. Credit is refused and a full run is queued, as today.
- A PR that deletes a file a report cites, with the audit inputs unchanged: the tested run's tracked list is the merge tree, which equals the landed tree, so the tested run already saw the deletion. The behaviour is the same as the existing base proof.

## 3. Level-of-abstraction fit

Right layer: the condition lives where the credit is decided, and it reuses the existing seam. No new GitHub surface.

## 4. Signal vs authority compliance

No new authority. An existing authority accepts one more proof, which binds the landed inputs to the exact content a passing run read.

## 5. Interactions

- `LocalVerifyService.ts` is in the verifier's hashed graph, so installing this changes the verifier version once and pending records are re-verified once. Throughput's last-green ordering change (tree c9759a16) edits the same file at 9060-9400. It is a separate hunk, so both should go in one install for a single re-verify.
- `landing-preflight.mjs` (`squashAuditRow`) still warns before booking when the inputs differ from the base. That is only a warning. It may be updated to name the head proof; it is not required.

## 6. External surfaces

Up to four more GitHub reads (two commit and two tree lookups), only when the base proof fails. No writes.

## 7. Multi-machine posture (Cross-Machine Coherence)

The credit is decided by the lease holder only, as before.

## 8. Rollback cost

One revert, which changes the verifier version once more.

## Conclusion

The audit check is not weakened. A skip still needs the landed audit inputs to equal those a passing run read. It now also accepts the run that actually read them.

## Seen before

Searched: squash-audit-inputs-unproved, SQUASH_AUDIT_INPUTS, squashAuditInputsUnchanged, squash-audit-preflight in upgrades/side-effects and docs/specs
Found: 2026-12-13, `squash-audit-preflight` (warns before booking when audit inputs changed, after #4674 declined at 09:55); `main-credit-chain-baseline-recovery` (lists unchanged squash audit inputs among a child's credit requirements)
Differs: the preflight only warned and kept the single base proof; this adds the PR-head proof, so a landing that adds an audit report can be credited

## Second-pass review

**Reviewer:** Throughput (Echo), non-author, 13 Dec 2026 17:19 PT: CONCUR on 10bd8d15. The retained successful record binds the PR head and the landed merge tree. The unit lane passes that head to the audit test, which reads the reports there. The comparison requires all six input objects and modes on complete trees. If neither the base nor the tested head proves equality, the full run is still required. Both new cases read. The wording of section 6 was corrected at the reviewer's request (up to four GitHub reads). Failure cases asked for by the Chief (17:19:44 PT): Throughput (Echo), non-author, 17:20 PT: CONCUR after testing (a), (b) and (c). The actual comparison block was run in isolation with simulated seam results. Each of these was refused: (a) a PR head behind main whose union differs from both inputs; (b) a changed report matching neither; (c) both reads throwing, the second read throwing after a base mismatch, and a missing seam. Both positive controls (an exact match to the green base, an exact match to the tested head) granted credit. A failing read alone cannot grant credit. All six object and mode comparisons in serviceSeams and the audit test's head read were checked.

## Evidence pointers

- Assigned by the Chief, 13 Dec 2026 17:08 PT (A3). Throughput sent the two log lines (Studio local-verify.jsonl 19262 and 19328), 17:09 PT.
- #4674: landing 046f9f7a, parent c0f621d6. The only audit-input change is `docs/audits/local-ci-test-parity-2026-12-13.md` (+65). The PR head 84c49027 inputs equal the landing's (ls-tree digest 1ab099ae2921 for both).
- #4675: landing 4afcaa84, parent 046f9f7a. The only audit-input change is `docs/audits/unlanded-work-census-2026-12-13.md` (+175). The PR head f7a95bda inputs equal the landing's (d3f8e6a11d2c for both).
- Runtime: the combined Mini screen (with last-green) has yet to run.
- Ruled out: GitHub tree truncation. Recursive trees of 0132ab83 and 98e4d134 return `truncated:false` (35006 and 34927 entries).
