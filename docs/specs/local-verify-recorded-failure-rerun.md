---
title: "One explicit full rerun of a recorded pull request failure"
slug: "local-verify-recorded-failure-rerun"
author: "echo"
tier: 2
eli16-overview: "upgrades/eli16/local-verify-recorded-failure-rerun.md"
approved: true
approved-by: "Chief of Staff, approved build bounds, 2026-12-12 18:07 PT"
---

# One explicit full rerun of a recorded pull request failure

On December 12 at 18:00 Pacific, #4654 failed on head 8c82a327 and base 370643e4. The run log records `isolation-rerun-ineligible` for one file with `noMainEvidence`, then `isolation-rerun-skipped` for integration with `related-to-change`. The file-level dependency classifier is too coarse to tell whether the change caused the failure, but it stays the boundary for a solo-rerun pass. The line's evidence could not show whether the failure was caused by the change, and the line had no supported way to run the same head again.

## The operation

`POST /local-verify/queue/rerun-failure` with `{ pr, headSha, failureRef, by, reason, readers }`. It sits behind the existing queue-control boundary: the server credential, the `monitoring.localVerify.queueControls` switch and the coordinator lease. By operating convention, only the line's admission session requests a rerun, after two named readers judge the failure unrelated to the change. The route checks queue-control authority and does not verify which session made the request. `readers` holds exactly two distinct `{ name, verdict: "unrelated", rationale }` entries, and neither reader label may match the requester label. The audit records `by`, the named readers and their verdicts as caller-supplied labels. The route does not authenticate those labels or independently verify the verdicts. The internal force flag is not exposed, and nothing calls the operation automatically.

`failureRef` names one recorded failure exactly: the first 16 hex characters of a SHA-256 over the record's repository, pull request, head, base, base branch, start, finish and machine. An ordinary `POST /local-verify` answer for a recorded failure carries `failureRef` and `failureRerun: "not-spent" | "spent"`. It runs nothing.

## Rules

- After every asynchronous read, admission rechecks: the live head equals `headSha` (else `head-moved`, and a new head goes through ordinary admission); the current record for that head and base branch is a failure with this `failureRef` (else `failure-not-current`); the lease holder and epoch are unchanged (else `lease-lost`); and any run of this head already queued or running (answered as the existing admission, or `already-running` for an ordinary run).
- One rerun per (repository, pull request, head). The spend is written atomically to `state/local-verify/failure-reruns.json` before the queue entry exists, and it is never overwritten. A capacity refusal (`queue-full`, `overflow-full`) or any other refusal spends nothing. A repeat returns the existing admission while the rerun is queued or running, and `rerun-spent` afterwards. If the server stopped between the spend and the queue write, a repeat places the same spend again (`recorded-failure-rerun-resumed`) without spending again.
- The rerun is an ordinary entry in the existing queue. It uses normal persistence and restore, base freshness and placement, full verification and the exact-tree merge hand-off. A changed base follows those rules.
- The first record for that head after the spend settles it (`recorded-failure-rerun-result`). The spend counts as a first-pass rerun (`counts: "first-pass-rerun"`, `firstPassGreen: false`), never as a first-pass green. A second red closes the route for that head.
- The original failure stays in the journal. Boot compaction keeps each journal line whose `failureRef` a spend lists, within the existing journal cap. `GET /local-verify` lists the newest 20 spends under `failureReruns`.

## Left unchanged

The solo-credit boundary and the file-level overlap rule stay unchanged. The coarse file-overlap rule is an open question for the Sunday 18:00 Pacific review.

## Verification

Tier 1 covers the recorded answer, explicit opt-in, sequential and concurrent duplicates, a capacity refusal, a changed head, a wrong reference, a lease change during the read, restart (including a lost queue write) and preservation of the original failure through compaction. Tier 2 runs the route over HTTP behind the real Bearer middleware. Tier 3 runs the lifecycle through `buildLocalVerifyService` and `wireLocalVerifySwitches`, including a restart.
