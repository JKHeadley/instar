# Side-Effects Review — Equal-tree main verification

**Version / slug:** Equal-tree main verification

**Date:** 2026-12-06

**Author:** Echo

**Second-pass review:** The independent equal-tree builder concurred after reviewing eligibility and rollback wording. Both wording findings are incorporated below.

Change class: correction — corrects: observed: full verification repeated on the same protected main tree after a signed test result — surface: main verification queue

## Summary of the change

The coordinator persists proof of accepted signed peer imports, considers eligible full passes during main observation, and rereads main before starting pending checks on either host.

## Decision-point inventory

- Signed result import records the original authenticated attempt and exact verification inputs.
- Main observation can accept proof for a matching protected landing while main is healthy.
- Local and peer dispatch recheck the live protected head before launching pending main work.

## 1. Over-block

An unavailable ref delays a pending main launch by at least a minute. A legitimate merge without exact signed lineage, complete lane evidence, or matching versions still takes a full verification. The narrow two-parent match may miss a valid result for a squash or a stacked landing.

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

## 6. External surfaces

The coordinator reads GitHub commit and pull-request data. It writes a bounded signed-import proof journal and audit events for credit and dispatch deferral. The change adds no new operator action.

## 6b. Operator-surface quality

The change adds no dashboard or operator control.

## 7. Multi-machine posture

The proof journal stays on the coordinator by design. It binds imports to the coordinator that verified them. A coordinator without the proof schedules a full verification. Peers continue to return signed results bound to their original dispatch.

## 8. Rollback cost

Revert the observer and dispatch changes to restore the previous scheduling behavior. To stop writes to the proof journal, also revert provenance commit `0039dabb6b` or deploy the pre-feature build. The pre-feature build ignores the proof journal. Existing main health and independent trust stores retain their original formats.
