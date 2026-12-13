# Side-Effects Review — A quarantined named flake no longer turns main red

**Version / slug:** `quarantined-flake-not-a-red-main`
**Date:** `2026-12-10`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: a quarantined named flake that passes alone was refused its re-run and failed every run for seven days — surface: Local Verify isolation re-run decision in the orchestrator`

Tier 1, reversible code change. Chief order cde12bd4 offered two options: leave a quarantined flake's failure out of the main verdict and report it, or stop refusing its retry. This change takes the second, because it is one removed condition in one place and adds no new verdict path, while the first would need a new exclusion and reporting path in the verdict authority. Tests are authored but not run because the coordinator owns the test slots.

## Summary of the change

`rerunPhase` in `src/localVerify/orchestrator.ts` no longer returns `refusedBy = 'quarantined'`. A quarantined test now goes through the same alone re-run as any other eligible failure (the named re-run, or the whole-file fallback when the failure cannot be named). The quarantine list is still read and passed in; it is now only used by the service for audit and reporting.

## Decision-point inventory

- `rerunPhase` refusal decision — modify — the `quarantined` branch is removed; `history-unavailable`, `lane-exit` and `budget` remain.

## 1. Over-block

None added. Fewer runs are blocked: a quarantined test that passes alone no longer makes the run red.

## 2. Under-block

A quarantined test that is truly broken but sometimes passes alone could clear a run. That is the same proof every other test gets (named pass plus the whole-file confirmation for multi-test files), and the quarantine row and audit stay in place so the test is still owned and visible. The quarantine never skipped the test, so no failure is hidden that the alone re-run does not also see.

## 3. Level-of-abstraction fit

The refusal lived in the orchestrator re-run decision, so the fix is there. The quarantine record keeping in `LocalVerifyService` is untouched.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change produces a signal consumed by an existing smart gate.

Quarantine becomes a signal (an audit and an owner) instead of an authority that forced a red verdict. The verdict authority is unchanged.

## 4b. Judgment-point check

No new judgment point. One structural branch is removed.

## 5. Interactions

- What the old refusal guarded: in the spec, quarantine kept the result red so a repeat flake could not keep clearing silently. That is kept by the quarantine row, the `named-flake-quarantined` audit, the owner, and the flake record of every recovered run.
- Retry loops and cost stay bounded by the existing guards: one re-run per failure per lane, the shared re-run budget (`budget` refusal), and the lane deadline.
- Further confirmations of a quarantined test update its seen times; escalation is deduplicated by `quarantinedAt`, so no repeat quarantine audit fires inside the window.

## 6. External surfaces

The `named-flake-retry-refused` event no longer carries the reason `quarantined`. No new event, route or message.

## 7. Multi-machine posture

Machine-local, as before: each verifier reads its own flaky history and decides its own re-runs.

## 8. Rollback cost

Revert the code, test and spec lines and ship a patch update. No state migration; the quarantine rows are unchanged.

## Conclusion

One removed condition stops a known flaky test from holding every merge for seven days while keeping it reported and owned.

## Screen

Mini screen to be run by Turns on this exact code tree (whole tests/unit/localVerify folder); rides in the verifier group after G-V per Chief cde12bd4.

## Screen

Screen run-489 GREEN on the pre-restack tree b98861a0. This tree is the same src change (byte-identical hunk) restacked onto car 19 (#4556 head 7b6f27fe); the test file's three conflict hunks with car 19 were resolved by keeping both cars' assertions. A fresh screen by Turns on this exact tree, orchestrator.test.ts alone first.

## Second-pass review

**Reviewer:** echo-scaling-the-test-line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message d2a1ab0a-a407-4684-837b-fa62eafe9016, harm-only, one round: "I found no named harm: the retry still passes the existing eligibility, lane-exit and shared-budget gates; recovery still requires the bounded solo proof, and a test that fails alone remains red. Quarantine ownership/history and the recovered-flake record remain intact."
