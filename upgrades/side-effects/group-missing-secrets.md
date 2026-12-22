Harm. At least 104 ordinary entries are missing on the M5 and three on the Mini before excluding the migration key. That leaves at least 103 and two respectively for a fill.
Smallest change. An explicit manual fill uses the existing authenticated route and a signed format older receivers reject. The receiver preserves existing leaves and fills gaps in one snapshot.
Left out. Startup, ordinary rotation and persistent settings stay unchanged. No live sync.

# Manual Fill of Missing Logins

**Version / slug:** group-missing-secrets
**Date:** 2026-12-21
**Author:** Echo
**Change class:** correction — corrects: observed: overlapping logins prevented filling missing entries on registered peers — surface: manual secret sync

## Summary of the change

Fill missing logins without replacing existing ones. Of 144 source names, the reviewer counted 117 generally shareable before excluding the identity marker secret. At most 13 overlap on the M5 and 114 on the Mini. These are name comparisons. A conflicting group shape may keep a missing name from being added.

## Decision-point inventory

The authenticated route checks that sync is enabled and that missingOnly is a boolean. Only true allows a fill without pushEnabled. Automatic sending retains its existing switch.

## 1. Over-block

Old receivers reject a fill. A scalar blocking a group stays in place. No failed fill retries as a normal push.

## 2. Under-block

Any authorized caller of this route can request a fill even in receive-only mode. The existing registered peer list determines the recipients. All eligible values travel, including overlapping values, although only missing leaves are stored. Sync cannot tell whether a missing login was deliberately removed.

## 3. Level-of-abstraction fit

Only the receiver can establish current presence without requesting a copy of remote data.

## 4. Signal vs authority compliance

The request supplies no recipient or credentials. The existing mesh signature and eligibility checks apply.

## 4b. Judgment-point check

Presence is structural. False, null and empty values count as present. No inference about freshness is attempted.

## 5. Interactions

Metered and machine-local exclusions still apply. The fill also omits the sender's machine identity migration secret. Ordinary sync still has its previous behavior for that group. Avoid concurrent vault writers because persistence replaces a snapshot.

## 6. External surfaces

POST /secrets/sync-now returns a result per peer. The option has no persisted state.

## 6b. Operator-surface quality

The template and migration explain the one-time send, including the requirement to update the sender first.

## 6c. Delight the user

The owner can keep a renewed login while filling a missing sibling.

## 7. Multi-machine posture

An old receiver rejects the signed prefix before storage. Older senders may ignore the option and rotate, so use an updated sender only.

## 8. Rollback cost

Stop requesting fills before downgrade. Already added entries remain.

## Self-action

unbounded-self-action: n/a. One request traverses the existing finite peer list once. No new retry or background action.

## Related work

The cross-machine sync contract provides ordinary rotation. Single-entry provisioning covers a separate allowlisted operation.

## Seen before

- **Searched:** SecretSync, SecretStore, existing sync and single-entry specifications.
- **Found:** Receivers store top-level groups, so skipping a whole group leaves its gaps.
- **Differs:** The manual option preserves individual leaves.

## Evidence pointers

The unit test uses synthetic entries in a temporary file-backed vault. Integration and lifecycle tests exercise the route and ordinary rotation.

## Class-Closure Declaration

The fill is bounded to one requested pass. Existing automatic triggers are unchanged.

## Second-pass review

**Reviewer:** No Security Stalls

The reviewer identified a machine-bound migration key. The revised fill excludes that group. The reviewer concurred on 7a1a6e05 after reading the new test and source.
