# Side-Effects Review — Retry an incomplete worker snapshot

**Version / slug:** mini-trial-snapshot
**Date:** 2026-12-18
**Author:** Echo (Scaling the Test Line)
**Second-pass reviewer:** Increasing Throughput
**Change class:** capability — ladder: not applicable: bounded process sampling inside the existing opt-in small peer trial adds no new activation path

## Summary of the change

A process can exit and another start while the Mini counts the memory used by a test job. During the second attempt on #4751, the native helper rejected the snapshot after two complete samples. The same error can mean a task could not be read. We cannot tell which occurred in that attempt. The separate first attempt crossed the memory floor.

## Decision-point inventory

The helper accepts a nonempty snapshot only if both kernel counter readings agree and all live members are accounted for. A mismatch discards the entire pass. Up to two more passes may start within 250 milliseconds of the first. The existing 1,800 millisecond invocation limit and independent two-second watchdog deadline still apply.

## 1. Over-block

Continuous process turnover can still exhaust the budget. Incomplete measurement still stops the trial.

## 2. Under-block

A successful retry must be independently complete. No earlier row contributes to its memory total. A process that ends between samples can still be missed. The result measures observed usage.

## 3. Level-of-abstraction fit

Only the native helper sees both kernel counts and the process table. It retries only an inconsistent enumeration. Unrelated errors still propagate.

## 4. Signal vs authority compliance

The helper supplies a measurement under docs/signal-vs-authority.md. The watchdog retains the decision to stop on pressure, low memory, expired samples or missing measurements.

## 4b. Judgment-point check

Counter equality and completeness are deterministic invariants. The helper has no discretion to accept a partial reading.

## 5. Interactions

Stable and empty groups keep their first answer. Capture and cleanup also use complete snapshots. Signal delivery still takes one enumeration with generation checks. No new worker, lease or repeated signal is introduced.

## 6. External surfaces

The published Python helper runs locally on Darwin. No API, setting, migration or new user action is involved.

## 6b. Operator-surface quality

The existing capacity receipt remains separate from a test failure.

## 6c. Delight the user

A momentary process change can resolve within one measurement without costing a fresh run.

## 7. Multi-machine posture

Each host receives the file with Instar. The verifier digest follows JavaScript and TypeScript imports, so compare the Python file directly. The Mini received the reviewed bytes separately before publication. Its full-run drain remains independent.

## 8. Rollback cost

Revert this change and install the previous helper in an idle window. No state conversion is needed.

## Seen before

- **Searched:** The approved local-verify-small-peer-trial spec, trialExecutionScope, smallPeerWatchdog and the two #4751 receipts.
- **Found:** The native helper failed on any inconsistent observation. The watchdog already rejects late samples.
- **Differs:** The new retry is confined to a single invocation and never extends the outer deadlines.

## Second-pass review

Increasing Throughput independently concurred on the runtime and tests in review 88f7ef6e. The reviewer checked fresh enumeration, persistent failure, the retry budget, the separate signal path and the unchanged outer deadlines. The review did not claim that process turnover caused the historical failure.

## Evidence pointers

The seven Python cases include changing membership with constant population, transient and persistent missing tasks, the exact retry cutoff, stable and empty groups, signal enumeration and inventory errors. The original helper failed three cases. All seven passed with the fix under the focused Vitest wrapper and on the Mini. The Mini also completed 130 live read-only samples and pressure and floor boundary checks under 2c266be9. Those checks do not establish full-run memory capacity.
