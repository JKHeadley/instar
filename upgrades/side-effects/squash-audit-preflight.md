# Side-Effects Review — Warn about changed audit inputs before booking

**Version / slug:** `squash-audit-preflight`

**Change class:** no-behaviour-change — advisory output only. Merge eligibility and the verifier’s credit rules stay unchanged.

## Summary of the change

The branch and pull request forms of landing-preflight compare the proposed tree with the pinned base. The verifier and the report share the same frozen list of six inputs in the shipped local-verify-floor module.

## Decision points

Compare file modes and Git object IDs, including the entire audits directory. A difference names the input. An incomplete comparison warns. A conflict makes the comparison inapplicable. A match leaves other credit requirements open.

## Over-block

The new row cannot refuse a landing. A missing local base can cause a conservative warning even when the remote branch is mergeable. A pull request may require an extra local trial merge with the existing timeout.

## Under-block

A later movement of main may change the answer. The live verifier still independently checks the landed commit. No cached answer is trusted.

## Signal vs authority

The report only helps schedule work. No new authority, route, setting or external write is introduced.

## Self-action

One invocation reads Git objects and existing pull request metadata. It cannot start a verification, book a machine or retry itself.

## Multi-machine posture

Each checkout compares its own local objects. No shared state or deployment migration is required.

## Rollback cost

Revert the advisory and restore the constant to serviceSeams in the same revert. No data migration.

## Seen before

Searched: SQUASH_AUDIT_INPUTS, squash-audit-inputs-unproved, landing-preflight and local-verify-squash-main-credit.
Found: 2026-12-13 (Pacific) the audit change in #4674 declined credit at 09:55:17. The verifier knew the inputs but the booking report omitted them.
Differs: both consumers now use the same list and the report warns before booking.

## Second-pass review

**Reviewer:** One Decision Card, independent source review on 13 December, handoff 9cd9c68e, tree 69c9b253. Concurred after checking the shipped module, unchanged inputs, pinned base, subtree comparison, missing objects and nonblocking exit status. A missing local base leaves the comparison uncertain.
