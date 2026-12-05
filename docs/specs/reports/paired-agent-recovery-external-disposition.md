# Pairing Record Integrity — External Finding Dispositions

Independent adjudicator: `/root/spec_review`. This reads the retained external result at `.instar/state/build/cross-model-final.json` against the revised spec and actual implementation. The external reviewer genuinely ran and returned **SERIOUS ISSUES**. That result must remain disclosed; this document does not relabel the external verdict or claim another convergence round.

## Missing-file evidence across restart

**Closed by implementation and revised claim.** The reader uses the existing trust-audit file as evidence that absent profiles are not pristine state, as well as the current manager's established-store and in-memory state. The unit regression creates trust, retains its audit, removes profiles, then constructs another manager and expects unavailability rather than an empty map. When both files are absent before boot, there is no surviving fact establishing prior pairing. The revised spec and guidance state only that no records were found, never that the agent was never paired. This is an evidence boundary, not a universal loss detector.

## Reconnecting from permanently irreparable quarantine

**Accepted limitation of this preservation correction, not a repaired recovery feature.** The earlier text joined two different states: readable empty authority, where the existing invitation works, and unavailable established authority, where the manager cannot safely read or change grants. The revised spec separates them explicitly. A quarantined manager requires authentic valid records and a successful reload. If those records are permanently gone, this patch supplies no intentionally-empty authority reset ceremony. The preservation fix therefore does not establish that every irreparable installation can immediately re-pair.

That limitation does not require adding a new authority-reset feature to ship this narrow correction. Structural rejection of unreadable credential-gating data protects against the demonstrated destructive overwrite and is not a discretionary semantic security hold. The rest of the agent's channels are not stopped. A valid authentic file and validated reload are a concrete lift condition, and the repair test exercises that path. Inventing an empty authority reset, deleting the surviving audit, or treating a fresh invitation as permission to discard all current negative decisions would be a different authorization design, not a trivial completion of parsing.

This is an engineering acceptance with a strict claim boundary: the PR can say it prevents silent trust reset and improves genuine empty-state guidance. It cannot say erased historical pairings have been restored, the entire reported pairing incident has been repaired, or irreparable authority recovery is available. Wren's mobile first-approver behavior is also not repaired by this source change. This assessment does not certify those broader outcomes merely because a narrower PR is green.

## Required profile schema

**Design ambiguity closed in the revised spec.** The exact structural fields and accepted trust-level values are now enumerated. The reader requires a profile object with string agent and source, known level, history object and operation arrays; it retains compatibility for omitted newer optional pairing fields. These checks establish structural usability, not authenticity of shape-valid authority.

The newly added minimal legacy fixture covers the compatibility side. An invalid authority-bearing level must also be covered by the targeted unit test before the author records this finding as fully verified; a null profile-map case does not substitute for that decision boundary.

## Related implementation search

**Precision search completed; no reusable loader with the required contract found.** I searched source paths and corruption, atomic persistence, quarantine and last-known-good concepts. The concrete adjacent implementation is `packages/threadline-core/src/storeFile.ts` `readStoreJson`, used by the invite store. It deliberately renames malformed JSON aside and starts an empty store, while throwing on other I/O errors. That contract is appropriate to its invite state but is exactly the empty-authority transition this trust-store correction must prevent, so reusing it would change the security behavior. `PasskeyCredentialStore` handles vault-specific custody and proof state, not general trust-profile parsing. `JsonlStore` and replicated-store readers have different data/transport contracts. The existing atomic trust-file writer remains unchanged; no generic persistence framework is duplicated.

## Constitutional assessment

The dispositions continue to apply existing state-verification, principal, decision-data, observability and evidence obligations. They do not justify a constitutional amendment. The accepted irreparable-recovery limitation must stay explicit, because *Bug-Fix Evidence Bar* does not permit a narrow reproduction to prove a broader historical restoration. No new model review, feature ladder or reset ceremony is demanded by this disposition. The targeted invalid-level test and normal verification gates remain implementation evidence duties.
