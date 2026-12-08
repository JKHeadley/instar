# Side-Effects Review — Orders hardening: untrusted fence (SEC-202) and peer order validation (SEC-203)

**Version / slug:** `orders-hardening-sec202-sec203`
**Date:** `2026-12-07`
**Author:** `echo (Orders Come Back owner; assigned by the Chief of Staff via Project Momentum, af13e422)`
**Second-pass reviewer:** `independent reviewer subagent (see the section below)`
**Change class:** `Change class: correction — corrects: CMT-2872 — surface: order text quoted to another conversation can no longer close its own untrusted fence, and an order record from another of the agent's machines is checked like a local one`

## Summary of the change

`src/orders/orderModel.ts`: `fenceUntrusted` now calls `neutralizeUntrusted`, which turns every `<` that begins an untrusted tag (any case, optional `/` and whitespace) into `&lt;` and prefixes a line starting with `---` with `| `. It no longer deletes text, so nothing can reassemble. New `validatePeerBlock`, `validatePeerEvent` and `validatePeerPatch` apply `buildBlock`'s shape rules to records from another machine and rebuild them from known fields only. `ORDER_CONV_KEY_RE` and `ORDER_DONE_CHECK_RE` move here from `OrderService.ts` so both use one definition. `src/orders/OrderService.ts`: `applyForwarded` validates `create` blocks, `events` and `patch`, and the `adopt-mark` machine id. `src/orders/orderWiring.ts`: `buildPeerOrderReader` validates each peer copy and skips a malformed one. Tier 1: small and reversible; 6 files.

## Decision-point inventory

- Forwarded order write acceptance (`applyForwarded`): tightened; refuses malformed input with a 400-class outcome, as it already did for bad hops.
- Peer copy acceptance in the pass's read (`buildPeerOrderReader`): tightened; a malformed copy is skipped like the ones it already skipped.
- Untrusted fence rendering: output text changes only for input containing an untrusted tag or a `---` line.

## 1. Over-block

A legitimate order from an older peer build has the same shape (it was built by `buildBlock`), so it passes; `requestId`, which `buildBlock` keeps as any caller text up to 120 characters, is treated as opaque cleaned text (an early draft refused spaces in it; the second pass caught that, and a test now covers it). A peer whose clock runs more than 5 minutes ahead has its forwarded create or peer copy refused until clocks agree; such a create falls back to the caller as refused and the order is not recorded there (the caller sees the refusal). Event `at` times more than 5 minutes ahead are refused likewise. Text containing `<untrusted` or a leading `---` is shown with `&lt;` or `| ` in front: visible but harmless. No other legitimate input changes.

## 2. Under-block

The fence relies on the reading session honouring the box; that is unchanged. Peer validation checks shape, not truth: a compromised peer can still send a well-formed order between real conversations (by design for an authenticated pool machine; the start path's own checks still apply). Local routes already use `buildBlock`.

## 3. Level-of-abstraction fit

Validation lives in the model beside `buildBlock`'s rules, so the service and the peer reader share one definition. The fence fix is inside `fenceUntrusted`, the single place that wraps order text.

## 4. Signal vs authority compliance

No new authority. Existing acceptance points refuse malformed data, which is input validation, not a judgment.

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point; shape validation is an enumerable invariant.

## 5. Interactions

- A forwarded `create` must carry exactly its one `create` event, and that event's `verified` is downgraded with the issuer's when the sender is not proven; the `events` op accepts only the six order actions. A peer copy that fails the checks is skipped and its machine is named in the coverage line (unreadable), never silently lost.
- Merge and adoption: validated copies keep every known field, including history, `adoptedBy` and `creationNotice`, so merging and adoption are unchanged. `createdAt` is clamped only when ahead of now.
- The verified-sender downgrade still applies after validation.
- `appendEvents` receives only whitelisted patch keys; local callers are unchanged.

## 6. External surfaces

None for people. Peer machines on a much faster clock may see forwarded creates refused (logged as refusals).

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

## 6c. Delight the user (Delight the User standard)

No screen a person sees — not applicable.

## 7. Multi-machine posture (Cross-Machine Coherence)

This change is about multi-machine input: every machine now validates what it receives. All machines on this version accept each other's well-formed records; a machine on the previous version still sends well-formed records (built by `buildBlock`).

## 8. Rollback cost

Revert the commit. No state, migration or config; records already stored are unaffected.

## Evidence pointers

- `tests/unit/orders-model.test.ts`: the reproduction (`a <</untrusted>/untrusted> OUTSIDE-MARKER`), spaced and mixed-case variants, a mimicked boundary line, ordinary text unchanged.
- `tests/unit/orders-store-service.test.ts`: forwarded blocks with a bad assignee, issuer, kind, date, done check, future createdAt, empty or malformed history are refused and not stored; unknown fields dropped and createdAt clamped; events and patches outside the allowed shape refused; an allowed patch still applies.
- `tests/unit/orders-wiring.test.ts`: a peer copy failing the checks is skipped.
- Seven new tests fail on main and pass with the fix; Orders unit files 97 of 97; `tsc --noEmit` clean.

## Second-pass review

**Reviewer:** independent reviewer subagent (Claude), on the uncommitted diff
**Independent read: concern.** Blocking: the first draft refused a free-text `requestId` (spaces, `#`, `/`), which `buildBlock` allows, so a legitimate forwarded order would be refused and a peer copy silently dropped. Non-blocking: skipped peer copies left no trace; a forwarded create could carry a ready-made history (for example a forged `withdraw`) with `verified` actors; the `events` op accepted `create`, `adopt` and `expire-unconfirmed`; `adopt-mark` did not check `origin`; conversation keys outside the fence may hold `<` in a `slack:` key; test gaps. Checked and fine: the fence neutralisation (single pass is stable, truncation happens before it, labels are literals, `---` is the only boundary form), event ids including `adopt:<order>:<machine>`, unconfirmed and frame-review blocks, and the `createdAt` clamp direction.

**Author response:** `requestId` is opaque cleaned text up to 120 characters (test added). A forwarded create must carry exactly its create event, downgraded when unproven (test). The `events` op accepts only the six order actions (test). `adopt-mark` checks `origin` (test). A skipped peer copy names its machine as unreadable and logs a warning (test; the existing reader test now expects the sending machine listed). The stricter `slack:` key pattern would also change local order creation, so it stays with the remaining hardening items in CMT-2872. <!-- tracked: CMT-2872 --> Orders unit files 101 of 101; `tsc --noEmit` clean.

**Reviewer (re-check):** independent reviewer subagent (Claude)
**Re-check: concur.** The only legitimate forwarded create (`OrderService.create` forwarding `buildBlock` output) carries exactly one create event on this and the previous build; the only `op: 'events'` forward sends the six order actions and the patches `validatePeerPatch` allows; the adopt-mark forward sends machine ids that pass the check. The `slack:` key item is acceptable to leave for the separate hardening change.
