# Side-Effects Review — Remove a kept approver locally before owner-key enrollment

**Version / slug:** `sec185-basic-kept-approver-revoke`
**Date:** 2026-12-10
**Author:** Echo
**Second-pass reviewer:** sec185_review
**Change class:** `Change class: correction — corrects: an owner-confirmed removal request leaves a legacy kept approval active — surface: the phone approval and device access are removed from this computer`

## Summary of the change

When the owner record is valid, Basic, and has never enrolled an owner key, approving the existing private-chat removal request retires the target's kept approval hash and revokes its device record on this computer only. Other owner-record states keep the signed, machine-wide revocation route. The last local approver cannot be removed. The change touches `mobileApproverRevoke.ts`, `mobilePairingRoutes.ts`, `AgentServer.ts`, and the approver route tests.

## Decision-point inventory

- Private-chat confirmation of a kept-only approver removal — **modify** — local removal is allowed only for a kept-only target on a valid, never-enrolled Basic record.
- Last-approver check — **modify** — count active kept approvers on this computer for Basic state; preserve the existing owner-key check elsewhere.
- Revocation propagation — **pass through** — this local path skips the replicated device-key ledger and changes only local state.

## 1. Over-block

An owner cannot use this fallback if the owner record is missing, unreadable, contested, or has ever enrolled an owner key; the existing signed path or its refusal remains in force. A kept-only target is also refused when it is the last active local approver.

## 2. Under-block

The local removal does not retire a matching key on another computer. The confirmation text says this explicitly. A later owner-key enrollment and signed revocation remains necessary for machine-wide retirement.

## 3. Level-of-abstraction fit

This is a narrow state transition in the existing owner-confirmed revoke handler. It uses the existing record evaluator, kept-approver check, and device registry; it does not add another authorization service.

## 4. Signal vs authority compliance

This changes a deterministic authority decision, but the conditions are exact state invariants: valid Basic record, never enrolled, target is a kept approver, and at least one other local approver remains. The owner still confirms the specific device in the existing private chat. No heuristic or model judgement is involved.

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point. The scope is an explicit Basic-state invariant and the last-approver condition is a safety guard on removal.

## 5. Interactions

- The request and confirmation reuse the pending nonce and existing private-chat buttons.
- At tap time the handler rechecks Basic state, target eligibility, and the last-approver condition before writing.
- The local retired-key hash is written before device revocation. If the device registry write fails, the key remains unable to approve locally and the response says device-access cleanup was not confirmed.
- The local-only callback skips the replicated device-key ledger. Owner-record signed revocations are unchanged.

## 6. External surfaces

The existing owner-chat prompt now says that this fallback removes the approval on this computer only. No route, credential, or operator screen is added. The local `mobile-approver-state.json` gains a retired key hash and the local device registry records the revocation. No peer receives a revocation record from this path.

## 6b. Operator-surface quality

No dashboard, app page, approval page, grant form, revoke form, or secret-drop screen changed. Not applicable.

## 6c. Delight the user

No screen changed. Not applicable.

## 7. Multi-machine posture

Each computer evaluates its own Basic record and local kept set. A local confirmation has no cross-machine effect. Machine-wide removal continues to require the owner-signed record route.

## 8. Rollback cost

Reverting the code disables future local removals through this path. Already retired hashes and revoked device records remain in local state; rollback does not restore approval or device access automatically.

## Evidence

The focused Mini screen must prove that a non-last kept-only approver can be removed in Basic state and that the last one is refused. No tests were run on the Studio.

## Class-Closure Declaration

No agent-authored-artifact defect — not applicable.

## Second-pass review

**Reviewer:** sec185_review
**Verdict: PASS.** The local path is restricted to a valid, never-enrolled Basic record and a currently kept target, rechecks before acting, protects the last local approver, and skips the replicated key ledger. Enrolled keys still use the signed owner-record route.
