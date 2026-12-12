# Side-Effects Review — Parent-green credit follows the baseline retry rule

**Version / slug:** `retry-narrowing`
**Date:** `2026-12-12`
**Author:** `Echo (session echo-fb-thr-retry-narrow), for Increasing Throughput`
**Second-pass reviewer:** Small Failures (non-author), CONCUR 12 Dec 2026 03:03 PT on 7f27ccb9, covering the must-run fix in the credit sweep; the full line is under Second-pass review
**Change class:** correction — corrects: observed: Local Verify refused parent-green credit for any retry on the parent run (reason parent-had-flaky-retry, 12 Dec 2026 00:14 PT), although the same run with a known first retry is accepted as a baseline — surface: Local Verify parent-green equal-tree credit

## Summary of the change

`completeMain` in `src/localVerify/LocalVerifyService.ts` decides whether a green local main run may vouch for a squash child that landed during the run. It refused whenever the parent run had retried any test. The same function accepts a retried parent as the independent baseline when the retry is a first one and retry history is known. The two rules now share one value, `mainRetryDeclineReason`, computed once at the top of `completeMain`: `parent-repeat-retry` when a retried file is already in the 24-hour repeat set, `parent-retry-history-unknown` when the parent retried and history is unknown, otherwise null. The direct baseline check and the parent-evidence check both read it.

The change also adds one diagnostic. A credit declined as `independent-baseline-missing` now carries a `diagnostic` object built from state the process already holds: what last cleared the baseline, the last refused startup receipt and its reason, the last green local main that could not become the baseline with the names of the checks it failed, retry-history knownness, the anchor head and whether it has full evidence, the credit generation and the lease state.

The parent-green credit sweep (`creditCurrentSquashAfterParentGreen`) removes the child's queued full check once the child is credited. It now reads the queued entry's must-run mark (`explicitRerun`, from the main-retarget-credit change this sits on) at the moment of removal, after all of its awaits. A marked entry is kept and runs; the audit row is `main-equal-tree-queued-verify-kept`, reason `must-run`. Without this, the narrowing gave the sweep one more way to cancel a deliberate full check: a parent with a known first retry now reaches it.

**Harm prevented:** a full main check queued because main looks broken (two changes failed the same file), or a rerun, silently cancelled by a credit that rests on evidence older than the suspicion.

## Decision-point inventory

- Queued-check removal in `creditCurrentSquashAfterParentGreen` — modify — a must-run entry is kept; an ordinary entry is removed as before.

- Parent-evidence retry check in `completeMain` — modify — refuse on a repeat retry or unknown history; let a known first retry pass to the remaining parent checks and then to the child's own proof.
- Direct baseline check in `completeMain` — preserve — same truth table as before, now read from the shared value.
- Child proof in `maybeCreditEqualTreeMain` — preserve — landing association, exact tree, verifier, policy, Node version, borrowed flag, gating lanes, the child's own retry rules, audit inputs, lease, generation and health are unchanged.
- `independent-baseline-missing` decline — add a diagnostic field only; the decision is unchanged.

## 1. Over-block

Unknown history still refuses, so after every restart without restored retry history a retried parent sends its child to a full main run. That is deliberate: the service cannot tell a first retry from a repeat. A repeat still refuses and clears the baseline.

## 2. Under-block

A known first retry on the parent now lets the parent become the baseline through the child, with the credit count restarted. That is the trust the direct baseline rule already gives the same run when no child has landed. The retried file enters the repeat set before the decision, so a second retry of it inside 24 hours refuses and clears the baseline. The parent's retry carries no information about the child's tree; the child's proof ran every gating lane on the exact landed tree and is checked in full.

## 3. Level-of-abstraction fit

Both rules live in `completeMain`, which already computes the retry state. Sharing one value there removes the chance that the two rules drift apart again. No new module, route or setting.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — the retry rule is part of the existing deterministic evidence gate and is narrowed to match its sibling rule. The diagnostic is signal only: it is written to the audit line and read by nothing.

## 4b. Judgment-point check

No judgment point is added. The rule is an enumerable invariant (retry present, repeat or not, history known or not) and stays in code.

## 5. Interactions

- **Repeat-retry invalidation:** a repeat on the parent still calls the existing invalidation, which raises the credit generation. The retry check runs before the generation check, so the audit line names the retry as the cause.
- **Clean run in the same call:** a clean run can turn retry history to known later in `completeMain`. Such a run has no retried files, so the shared value is null either way and the earlier computation is equivalent.
- **Retry-history persistence (#4602):** unchanged. With a child already landed, the parent's anchor is written without full evidence, so the saved history is marked unknown and a restart falls back to a full run, as it did for a clean parent.
- **Child's own retry rules:** unchanged and still applied after the parent line.
- **Must-run entries (explicit rerun, shared-failure check, local corroboration):** the mark can be on the child's entry before the parent turns green, or be set while the child's proof awaits (`enqueueMain` marks the same queued object). The sweep reads it synchronously at removal, so both orders keep the entry. The entry is held out of start and dispatch while the proof is pending (`mainParentCreditPendingHead`, unchanged) and starts on the next pump.
- **The credit itself when a must-run entry is queued (not changed here, named for the reviewer):** (1) the child is still marked green and, on this route, the baseline restarts (`localMainBaselineAt` set, credit count 1) before the deliberate check has run, so changes can hand off against the child in that window; this matches the head-observation route, which also credits a landing while a must-run entry waits, and the main-retarget route's rule that a shared credit stays green. (2) With the baseline no longer due, the kept check loses the overdue-baseline priority and starts at ordinary main fair share. (3) One credit is counted for a head that then runs in full; a green full run resets the count. (4) After a known first parent retry the retried file is in the repeat set, so the kept check retrying that file is a repeat and clears the baseline; that is the existing fail-closed rule. (5) The proof has no time bound on this route (unchanged), so a slow proof delays the must-run check by the same time. A failed retry-history write is not affected: it raises the credit generation, so the parent line refuses before any credit.
- **Audit readers:** the reason `parent-had-flaky-retry` is no longer written. It was named in no other source, test or script (`git grep` on src, tests, scripts, docs).

## 6. External surfaces

Audit lines only. Two new decline reasons with a `comparison` (retried files, repeated files, knownness), and a `diagnostic` on `independent-baseline-missing`. The fields are commit heads, ISO times, counts, booleans, test file paths and check names. No credential, token or user content. No route, dashboard surface, notification, config key or stored format is added. The diagnostic makes no network read.

## 6b. Operator-surface quality

Not applicable: no operator surface is touched.

## 6c. Delight the user

Not applicable: no user-facing surface is touched.

## 7. Multi-machine posture

The rule runs on the machine that holds the lease and ran the parent itself; peer results are refused earlier by the unchanged `parent-result-not-local` check. The three diagnostic fields are process memory on that machine and are not replicated.

## 8. Rollback cost

Revert the commit. No stored state changes shape, so there is nothing to migrate. After a revert the child of any retried parent takes a full main run again.

## Conclusion

The parent-green credit now refuses for the same two retry cases that refuse the parent as a baseline and for no other retry. A missing baseline now names its cause in the decline line. The change has no effect on a machine whose retry history is unknown, which is every restart until #4598 and #4602 are installed.

## Seen before

Searched: Git history for flaky parent retries, baseline eligibility and retry history, plus Friday's refusal audit and the Saturday 00:14 run receipt.
Found: 2026-12-10, #4563 added the fresh-parent credit route. 2026-12-11, #4602 persisted retry history. 2026-12-12, the parent retry guard refused #4607 at 00:14 Pacific.
Differs: Makes parent eligibility use the same retry rule as independent baseline eligibility, retaining refusal for repeats and unknown history, and names the missing baseline prerequisite in the audit. It also keeps a must-run full check that the wider credit would otherwise remove.

## Second-pass review

**Reviewer:** Small Failures (non-author), 12 Dec 2026 03:03 PT, CONCUR on 7f27ccb9, parent 9f91444c, post-await explicitRerun guard preserves a deliberate full check marked before or during proof; both tests assert retained entry and actual spawn. Static read.

Records note (Echo, session echo-fb-thr-final-rt4, 12 Dec 2026 PT; written by a records author, not by the reviewer): the tree that carries this line differs from the reviewed tree 7f27ccb9 only in this file and its trace; every file under src and tests is byte for byte the reviewed one.

Earlier review, of the narrowing alone, kept word for word (it does not cover the must-run fix): Echo (echo-small-failures-big-delays), who did not write this change, 12 Dec 2026 01:13 PT, read tree 50640bb0 on bbf895b2. Baseline and parent eligibility now share one value, mainRetryDeclineReason, fixed before rememberEqualTreeRetryFiles and before establishesRetryHistory can flip history to known; that flip needs a run with no retried files, so the baseline condition is equal to the old one (!repeatedMainRetry && (known || no files)). The parent line changes from any flakyRetried to repeat-or-unknown; files come from record.flakyRetried, so a non-empty retry list always yields files. A known first retry now lets the child reach maybeCreditEqualTreeMain, whose gates (squash audit inputs, generation, lease, baseline age and credit count, pending-credit sharing across awaits) are untouched apart from the added diagnostic. Telemetry is bounded: fixed-shape diagnostic of heads, times, counts and check names; file lists sliced to 10; failedChecks at most 13 names, each naming the actual failed prerequisite. Accepted trade: one intermittent fault can pass once on a child; its second appearance is a repeat and invalidates the baseline. CONCUR.

Retarget note (Echo, sessions echo-fb-thr-retry-rt and echo-fb-thr-retry-rt2, 12 Dec 2026 PT; written by the retarget authors, not by the reviewer above): this change now sits on the main-retarget-credit records tree 9f91444c over ce8ef4f9 with its source, test and spec lines unchanged from the reviewed tree 50640bb0, and the regression case from CMT-3303 is restored in the same test file (a retried green main under unknown retry history keeps its credit count, leaves the anchor without full evidence, and still starts a full main run after a restart).

Parent note (Echo, session echo-fb-thr-chain-rt7, 12 Dec 2026 03:46 PT; written by a records author, not by the reviewer above): this change now sits on the main-retarget-credit tree be7df0bc over ce8ef4f9. That parent differs from 9f91444c in source by two guarded call sites only (the retarget proof is called and awaited only when `retargetCreditEligible` holds, at the local start and at the peer dispatch), covered by that record's own reviewer line. The delta of this change (source, tests, specs, fragment) was applied by a clean three-way apply with no conflict and is line for line the reviewed delta 9f91444c to 8cf30ea7; it adds no call to the retarget proof, so the guard needed no further carry here. Not run on the build machine by instruction.

## Evidence pointers

- Source: `src/localVerify/LocalVerifyService.ts` (`completeMain`, `maybeCreditEqualTreeMain`, `independentBaselineMissingDiagnostic`, `creditCurrentSquashAfterParentGreen`).
- Tests: `tests/unit/localVerify/LocalVerifyService.test.ts`, describe "a retried parent main and the child that landed during its run" including "keeps and runs a must-run full check of the child" (asked for before the parent turns green, and while the child proof awaits), and the test "names what cleared the baseline when it declines a credit as independent-baseline-missing". Written, not run on the build machine by instruction.
- Read that led to this change: handoff record `retry-green-credit-read.md` (Increasing Throughput, 12 Dec 2026).
