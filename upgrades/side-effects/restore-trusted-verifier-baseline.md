# Side-Effects Review — Restore the verifier’s trusted baseline

**Version / slug:** `restore-trusted-verifier-baseline`
**Date:** 2026-12-04
**Author:** echo (Increasing Throughput)
**Second-pass reviewer:** Identity and Security Levels (concurred with the exact source tree and declaration at 00:05 Pacific)
**Change class:** `Change class: capability — ladder: not applicable: restores the canonical verifier's internal measurement and adds no feature flag.`

## Summary of the change

Local Verify now measures the pinned main branch before any pull request commands start. It creates a guarded detached checkout, installs main’s dependencies, reads the switched-off feature list, and cleans up the checkout. The result stays in verifier memory. A missing or failed measurement leaves the pull request’s comparison unmeasurable. This is a protected verifier repair using the existing classification authority and canonical test run.

The same pull request isolates the slot counter used by two Antigravity unit-test fixtures. Each fixture uses a private temporary path and releases its scratch state. The application still uses its normal capacity counter. The fixture changes add no production behavior or feature flag.

## Decision-point inventory

- The verifier supplies the measured added and removed feature keys, or an unmeasurable result. Safe-merge still decides whether the declared change class, evidence, and challenge state permit the merge.

## 1. Over-block

A valid correction still needs a measurable baseline. The baseline install now competes for the same active time budget as the test lanes. Slow dependency installation can take time away from those lanes. Measure the elapsed preparation in the first canonical run and record any deadline refusal.

## 2. Under-block

A pull request’s own measurement still runs against its tested merge tree. This repair isolates the trusted baseline’s measurement in time and preserves the existing review and challenge checks for the pull request side.

## 3. Level-of-abstraction fit

The verifier already owns evidence for the exact head and base. The change reuses its guarded Git seam, worktree cleanup, deadline handling, and one-retry evaluator.

## 4. Signal vs authority compliance

The measurement is evidence consumed by the existing merge decision. The change adds no merge authority. [Signal vs Authority](../../docs/signal-vs-authority.md)

## 4b. Judgment-point check

There is no new static heuristic at a competing-signals decision point. Acquisition of the exact baseline is a testable invariant. The existing authority still judges the change class and challenge.

## 5. Interactions

Trusted preparation runs before pull request checkout and install. The base uses its own lockfile and dependency path. A failed cleanup can be retried during the verifier’s existing cleanup phase. Each run measures a fresh baseline instead of reusing a same-user disk result from a previous run.

## 6. External surfaces

Pull requests waiting for required measurements can progress once their new canonical tests pass and the existing merge gate accepts the record. Signed release provenance and published release tiers are independent of the measurement.

## 7. Multi-machine posture

The in-memory baseline is local to the process that owns the run. The existing signed verifier record transports the comparison result. Coordinator and worker require matching supported verifier fingerprints and policy. Deploy matching builds before admitting another machine.

## 8. Rollback

Restore the previous signed coordinator and worker releases as a matched set using the attended rollback plan. Keep previous receipts for audit. The previous build’s measuring defect returns with rollback, so affected corrections remain held.

## Related work

The existing fix-classification spec owns the switched-off set comparison and the protected Local Verify spec owns the test record. This change extends the former and reuses the latter. The Studio stall repair in #4231 supplies the operational case for restoring this comparison. The distinct peer-only admission work changes queue and receiver behavior.

## Verification

The focused tests exercise guarded Git checkout and cleanup after both success and an interrupted result. They check that baseline measurement and cleanup finish before the pull request install, and that a failed baseline leaves a passing test result unmeasurable. The two Antigravity fixture files passed four focused Mini runs on their independently reviewed tree. The combined source tree also requires a focused Mini run and protected canonical verification. The subsequent #4231 run supplies release evidence.

## Second-pass review

**Reviewer:** Echo Identity and Security Levels

Identity and Security Levels independently reconstructed source tree `095826ce1eebbd358420806b7283430ffde210cb` from the pinned base and patch, inspected the five-file change, and concurred with the declaration above. Studio Turns independently reproduced the same tree and reported 167 orchestrator tests and seven comparison tests passed on the Mini. The first run with the installed verifier will record baseline elapsed time, maximum observed disk usage, and checkout cleanup.

Identity and Security Levels also independently reviewed the Antigravity isolation in source tree `485c252ffff137ff720c09643f00abedeb02a4ca`, and reconstructed the combined code and test tree `b6b69a3660e19ce57ca71e23df4fb29049731368`. The combined trace covers both verifier runtime paths, both verifier test files, and both Antigravity test files.
