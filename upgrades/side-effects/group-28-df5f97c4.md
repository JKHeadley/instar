# Side-Effects Review — Group 28 on df5f97c4

**Version / slug:** `group-28-df5f97c4`

**Change class:** correction — corrects: observed: private verification summaries retained recognized credentials in named failures — surface: private summary text and the accompanying agent guidance

## What this composition holds

| Member | Record | Review |
|---|---|---|
| Mask recognized credentials in test names, assertion messages and file failures | local-verify-failure-named-mask.md | Identity and One Decision Card |

## Decision points

The member is the only change on df5f97c4. Its source, guidance and tests match the screen input ae1b96a5 on aa7f3568. The summary withholds cut assertion tails, including imitated notices, and replaces uncertain reporter causes and statuses with fixed text. Long suite messages lose their last partial line or value. This can hide useful context. A fragment split across lines may still escape recognition.

## Self-action

unbounded-self-action: n/a. The summary formatter only changes stored diagnostic text. It cannot schedule another verification, trigger a repair or change the result.

## Signal vs authority

The summary helps diagnose failures. The parser, rerun matching and verdicts stay unchanged. Raw reports remain private and unmasked. Keep the entire checkout private.

## Multi-machine posture

The verifier changes with the next scheduled installation. No new deployment or permission is required for this group.

## Rollback cost

Reverting this member restores the old summary behavior and the risk of recording sensitive text. Previously saved evidence is unaffected.

## Seen before

Searched: local-verify-failure-diagnostics-coverage.md and the Group 27 review of failure capture.
Found: 2026-12-13, the coverage inventory identified missing masking for named failures. Group 27 kept logging faults from replacing the verdict.
Differs: this group addresses inventory item 1 in the summary formatter. It leaves the logging path alone.

## Second-pass review

**Reviewer:** Identity independently concurred for screening on 13 Dec 2026 at 11:26 PT after checking the three earlier disclosures with synthetic data. One Decision Card, an independent session that wrote none of this change, 13 Dec 2026 11:27 PT: CONCUR on the masking of named failure text in the private failure summary (fail-closed, verdict untouched). Screens 989 and 990 passed on aa7f3568, union ae1b96a5.

## Verification

Screen 989 GREEN on ae1b96a5, tsc-989 rc 0. On aa7f3568 the Mini reported 17,520 unit tests passed with three pending, 64 integration tests passed and 26 lifecycle tests passed. Lint passed. All 56 cases in failureEvidence.test.ts passed, including the 23 in the named failure text suite.

Screen 990 GREEN on ae1b96a5, tsc-990 rc 0. The 239-file template and awareness list included the core headroom check, feature delivery completeness and PostUpdateMigrator tests. The Mini reported 17,012 unit tests passed with three pending, 74 integration tests passed and 29 lifecycle tests passed. Lint passed. Neither screen reported a failure.
