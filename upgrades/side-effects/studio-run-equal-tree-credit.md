# Side-effects review — Studio-run equal-tree credit

**Date:** 2026-12-11
**Author:** Echo, Increasing Throughput

Change class: correction — lets an exact successful local PR run serve as proof for its identical squash landing and local main baseline — surface: Local Verify credit and completion journal

## Summary

The completion journal now records whether each record came from a local run, a derived record, or a peer import. Older rows without this field remain readable but cannot serve as local proof. When the protected main head is the exact squash of a successful local PR run, Local Verify applies the existing landing association, unchanged audit-input, tested-tree, current verifier, policy, Node version, lease, and complete-lane checks. A matching local run can establish the local baseline and credit that landed tree. Peer results still require the existing signed-import proof. A decline records its reason and leaves the full main check queued.

The approved spec already says, “A local proof, if added independently, will need review of its provenance and binding.” This car implements that stated follow-up and does not change the governing rule; see `docs/specs/local-verify-squash-main-credit.md`.

## 1. Over-block

A local run older than the independent-baseline window, from another machine, derived from another record, or missing any gating lane is refused. This may cause a full main run even when some tests passed, which is the safe existing fallback.

## 2. Under-block

The local completion source is coordinator-written journal data. A malformed source value is rejected, and legacy rows without a source do not qualify. The shortcut still depends on the coordinator’s completion journal and existing GitHub landing and audit-input reads being correct. Any missing or mismatched evidence keeps the ordinary full check.

## 3. External surfaces

No new route, configuration setting, GitHub write, merge authority, message, or credential handling is added. New journal lines include a source field; old lines remain readable. Credit and refusal remain visible in the Local Verify audit log.

## 4. Rollback

Reverting the code restores signed-import-only proof for squash credit. The optional journal field needs no migration; older readers ignore it, and this change accepts older rows without it.

## Second-pass review

**Reviewer:** Scaling the Test Line

CONCUR at exact source tree `88b6950bd0da45ffef3202a91af424dab73155dd`. The local proof must be a complete, successful, non-borrowed, non-retried run from this machine, with exact PR/head/base/tree, current verifier/policy/Node, unchanged audit inputs, and current lease/head checks. The 715-test partial record is rejected because it lacks complete gating lanes. Local-run freshness is rechecked synchronously at MainHealth's durable write boundary; if expired, the write is refused and the queued full check remains. Baseline refresh and credit accounting happen only after successful health persistence. Peer proof still requires its signed import and retains the five-credit and 24-hour bounds. No concrete remaining harm found.
