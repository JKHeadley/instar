# Side-Effects Review — Equal-tree main verification

**Version / slug:** Equal-tree main verification

**Date:** 2026-12-06

**Author:** Echo

**Independent review of `32d61c42`:** Concern raised. Compaction could remove malformed or conflicting proof rows and retain a matching proof, changing the verdict from refusal to eligibility after reopening the store. A protected-ref reread could also retarget a queued second strike to an unrelated head and lose the original failure's attribution. The two regression cases are recorded in the signed-import and peer-verifier tests. The corrected candidate requires a new second pass.

Change class: correction — corrects: observed: full verification repeated on the same protected main tree after a signed test result — surface: main verification queue

## Summary of the change

The coordinator persists proof of accepted signed peer imports, considers eligible full passes during main observation, and rereads main before starting pending checks on either host.

## Decision-point inventory

- Signed result import records the original authenticated attempt and exact verification inputs.
- Main observation can accept proof for a matching protected landing while main is healthy.
- Local and peer dispatch recheck the live protected head before launching pending main work.
- Compaction discards every proof for an attempt with named malformed or conflicting evidence before applying storage caps. A retry that resolves a first failure retains that head, and an older retry runs locally because peers require the current protected head.

## 1. Over-block

An unavailable ref delays a pending main launch by at least a minute. A legitimate merge without exact signed lineage, complete lane evidence, or matching versions still takes a full verification. The narrow two-parent match may miss a valid result for a squash or a stacked landing.
An attempt with invalid or inconsistent evidence loses all stored proof during compaction and must earn verification credit again. An older second strike may wait for local capacity while a peer is free.

## 2. Under-block

Main can move after the last GitHub read. A check already in flight can finish against the previous head. Future runs recheck current main, and unconfirmed newer content remains a separate verification obligation. The final full run and Mini agreement remain open.

## 3. Level-of-abstraction fit

The Local Verify coordinator owns verification and queue decisions. The GitHub and signed-import readers supply bounded evidence to that authority.

## 4. Signal vs authority compliance

The proof validator and GitHub readers return observations. The existing coordinator owns the decision using authenticated proof, exact tree and lineage, current execution policy, main health, lease state and current ref. See [Signal vs Authority](../../docs/signal-vs-authority.md).

## 4b. Judgment-point check

The tested tree, merge identity, applicable policy and protected ref are exact invariants. The decision uses deterministic equality and falls back to a full verification when proof is insufficient.

## 5. Interactions

The independent Studio clock stays in the existing trust store. The signed proof can cover ordinary main verification while that independent clock continues to age. Local and peer dispatch recheck queue and lease eligibility after their asynchronous ref read. An accepted attempt keeps its original identity.
An ordinary queued main check can retarget after a fresh read. A queued retry for the head named by the first-failure watermark keeps its target while the existing main observation path evaluates the newer head.

## 6. External surfaces

The coordinator reads GitHub commit and pull-request data. It writes a bounded signed-import proof journal and audit events for credit and dispatch deferral. The change adds no new operator action.

## 6b. Operator-surface quality

The change adds no dashboard or operator control.

## 7. Multi-machine posture

The proof journal stays on the coordinator by design. It binds imports to the coordinator that verified them. A coordinator without the proof schedules a full verification. Peers continue to return signed results bound to their original dispatch.

## 8. Rollback cost

Revert the observer and dispatch changes to restore the previous scheduling behavior. To stop writes to the proof journal, also revert provenance commit `0039dabb6b` or deploy the pre-feature build. The pre-feature build ignores the proof journal. Existing main health and independent trust stores retain their original formats.

## Second-pass review

**Reviewer:** Independent Codex review agent for PR 4371

Concur with the review. The corrected proof compaction preserves refusal through reopening by discarding every proof for the refused attempt before trimming. The corrected dispatch keeps the second-strike head on the local verifier when protected main moves. Ordinary queued checks retain protected-ref retargeting. The reviewer inspected the full proposed patch in two passes, including the registry, verifier changes, tests and fixture. The rebase preserved the reviewed file contents.
