# Side-Effects Review — Removed approving devices lose authority across machines

**Slug:** `sec-185-signed-approver-retirement`  
**Status:** Draft for review; not merged or installed  
**Author:** Identity and Security Levels

## Change

An owner-phone signature can add a `revoke-approver` entry to the owner record, bound to the exact presence-key hash. Every upgraded machine folds that signed entry into its retired-key set, so a stale local copy of the removed phone's approval key no longer grants approval. The chat confirmation path now only explains how to finish the removal on an approving phone; it does not mutate local approval or pairing state.

The owner-record fold also treats a retirement as a causal cutoff. Later entries signed by that retired key are rejected unless they precede the retirement in its ancestry. This prevents an old fork from revoking a different approver after the first phone has been removed. Conflicting concurrent retirement entries leave the record contested rather than silently choosing one.

A valid retirement remains enforced while the owner record is contested. Otherwise a machine could fall back to its legacy kept list and revive the retired approval while the record is held.

## Authority and compatibility

- `revoke-approver` requires a valid owner-key signature. A machine signer is rejected, including while the record is Basic.
- The HTTP draft route only accepts an owner-record key id. Kept-only approvers are not given a synthetic target id and cannot be retired through this route.
- No new machine authority is added. Existing owner devices retain their owner-record signing authority; the new entry narrows approval authority for the hash it names.
- Older builds do not understand this record kind. Do not use the removal flow until every paired machine that must honor the removal has the supporting build. Mixed-version behavior needs a rollout check before install.
- The owner-record evaluator accepts a well-formed hash in a valid owner-signed tombstone, but this build's draft route does not expose kept-only keys as targets.

## Effects and limits

- On the signing machine, the matching local kept approval is retired immediately after the signed entry is accepted. Other upgraded machines enforce it when the entry replicates.
- A device that is the last live owner key remains non-removable, as before.
- A private-chat tap alone no longer removes a kept approval. Until the signed flow is available on every paired host, removals must remain paused; this is the safe temporary behavior.
- Existing retired hashes are unioned with the signed owner-record hashes. This does not restore or add any approval key.

## Evidence

- TypeScript check: passed.
- Focused owner-record and approval-route suites: 53/53 passed.
- Independent harm review: PASS. It confirmed stale sibling/concurrent revocations are rejected, kept-only keys are not exposed as revoke targets, and no machine authority is added.
- The broader owner-record store and replication suites were queued behind the active merge-gate verification run and were stopped before acquiring the suite slot; they remain outstanding.

## Rollback

Revert the code before any removal is performed with the new flow. Once a signed retirement entry has been written and replicated, reverting the reader without first ensuring every machine understands the entry can leave mixed interpretations. Do not remove the entry or restore the retired key as part of rollback.

## Second-pass review

**Reviewer:** `sec185_review` (independent, non-author), PASS at tree `1474d3ef`.  
The reviewer checked stale sibling and concurrent revocations from retired signers, kept-only target exposure, and whether the change adds machine authority. After the final adjustment, the reviewer also confirmed that a validated retirement remains enforced when the owner record is contested.
