# Side Effects of Verified Peer Chat

**Version / slug:** group-verified-peer-chat
**Date:** 2026-12-21
**Author:** Echo
**Change class:** correction — corrects: observed: a reply to a verified paired agent asked the owner for permission on every message — surface: Threadline message approval

## Summary of the change

A current pairing or an established verified contact lets a normal Threadline message proceed without opening an approval card.

## Decision-point inventory

The operation gate recognizes the two send tool names. The generated hook qualifies names with the verified fingerprint. The relay checks the current contact against it. The explicit standing path remains separate.

## 1. Over-block

An ambiguous name or unrecognized field can still lead to the ordinary approval path. A full fingerprint gives an exact address.

## 2. Under-block

A name alone cannot prove a pairing. A formal pairing requires a matching pinned identity. A contact with verified trust and message permission needs an earlier inbound message, an authenticated conversation or a local directory match. Delivery checks the final fingerprint. Relay verification does not establish that a person approved a formal pairing. A conflicting thread owner prevents delivery.

## 3. Level-of-abstraction fit

Both transports use the shared server decision. The general operation classifier still recognizes a modification.

## 4. Signal vs authority compliance

Only local trust records establish the recipient. Caller-supplied claims cannot establish a pairing.

## 4b. Judgment-point check

The decision uses exact fields and server records. It does not guess the recipient from the message text.

## 5. Interactions

Existing reply validation, content masking, session restrictions and delivery tracking still apply.

## 6. External surfaces

The existing evaluation and relay routes carry the decision. No new endpoint or approval channel is added.

## 6b. Operator-surface quality

The owner receives fewer approval prompts. Other approval wording is unchanged.

## 6c. Delight the user

A second reply can continue the conversation without another interruption.

## 7. Multi-machine posture

The serving machine checks its own contact and pairing records. Inherited identity alone is insufficient. No new credential or trust grant crosses machines.

## 8. Rollback cost

Reverting restores the previous decision for subsequent messages. Delivered messages remain delivered.

## Self-action

unbounded-self-action: n/a. A request authorizes one existing send operation. It creates no loop, timer, retry or automatic reply.

## Related work

The explicit standing path and the separate approval card work retain their own scope.

## Seen before

- **Searched:** Paired delivery, approval grants and own-session refusals.
- **Found:** The explicit standing sender excludes ordinary replies. Own-session refusal already exists.
- **Differs:** This decision applies to ordinary verified chat without a new grant.

## Evidence pointers

The focused cases are in threadline-standing-peer-send.test.ts, trust-governed-effects-routes.test.ts and threadline-verified-pairing-alive.test.ts.

## Class-Closure Declaration

The scope covers ordinary agent chat through the standard tool transports. It grants no pairing, person messaging or payment capability.

## Second-pass review

**Reviewer:** One Decision Card, Operations and No Security Stalls

The reviewer checked both revisions, including ambiguity across profiles, the durable thread owner when a transcript is missing and denial for a scoped session. The second review concurred. Unrelated approval wording remains with the approval interface.

Operations checked the final recipient against the delivery target. No Security Stalls reproduced the real contact shapes without sending a message and reviewed the last correction. A missing local health fingerprint permits a checked relay attempt. A different fingerprint stops delivery.

A trust label alone cannot establish contact. Both labels require the same independent contact evidence. The provenance reader list remains unchanged.

Operations identified a changed nickname and a damaged directory as two ways to lose recipient identity. The correction uses the existing qualified address and retains the guest transport interface. The generated hook test covers both cases. Clients must apply the updated input for the qualification to travel between requests.

The simplest robust route is one check shared by both transports. Standing dispatch requires a separate grant and excludes replies, so it cannot handle ordinary conversation unchanged.

If a host ignores the updated tool input, the original name can resolve to a different contact before delivery, and the relay cannot guarantee refusal.
