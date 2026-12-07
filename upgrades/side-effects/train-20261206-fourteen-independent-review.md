# Fourteen-member train replacement

This carrier preserves the exact source tree of #4381 and adds independent-review evidence. The four source carrier refs remain intact. Each review below binds the specified source commit and scope.

## Original carrier #4377

Reviewed source head e3a1758d5310f2794b50c272da4c01d08905fa12 on cf2d54d7a589a6318c513efd37b8bf9ae5cb5bab, composed tree f6b10e781b41b3941ce738093fc1bd7ab1170ea2. Pins #4371 d2991789, #4367 9f30e92a, #3824 21269fd8 and #4376 634456b4. This follow-up records independent review of the existing composition and proposes no runtime change.

### Side effects

The verifier can reuse signed evidence for an equal main tree. Equal-tree reuse requires a previously verified peer record, exact tree and policy, and successful required lanes. The independent-review requirement for harness and protected changes still applies at landing. Main health and the landing watcher consume the verifier result. Neither an unsigned status nor a positive heuristic grants landing authority.

The approval member checks the exact owner and GitHub review state. It guards the approver stdin against an unhandled EPIPE while preserving stdout parsing and independent GitHub readback. The session-recovery member distinguishes queue receipt from actual delivery, repairs sessions that never started, and closes expired work through the existing lifecycle. The replay member covers existing dispatch ownership through tests and fixtures. Their distinct member scopes and rollback notes remain in their reviewed artifacts.

In a multi-machine run, imported proof depends on configured peer trust and signed exact evidence. The machine that holds runtime authority still makes the dispatch or landing decision. Review coverage includes LocalVerifyService.ts, mainHealth.ts, serviceSeams.ts, signedImportProof.ts and GreenPrAutoMerger.ts identified by the Studio verifier. Mini passed 1,931 tests with one skipped. The signed full passed on the source head but lacks the new artifact. A successor needs fresh verification. Roll back the carrier as a whole if landed and unsafe, then revalidate any retained source members individually.

### Increment reviewer

**Reviewer:** Codex independent reviewer (/root/carrier_review)

Concurred on the five flagged paths and their interactions, including neighboring exact-head approval readback. The reviewer verified the exact source tree and whitespace checks and did not rerun tests.

## Original carrier #4378

Reviewed exact source head `4300b09efbf8fb4db3613f86aae096ad5877ba34` over first parent `e3a1758d`. This artifact records the existing scope and adds no runtime behavior.

### Side effects

The detector and topic profile changes preserve fixture coverage while draining isolated work. Orders reads the next local calendar day and retains the existing commitment rules. The Momentum diagnostic reports closed reason classes and preserves fail-closed handling. The certified fingerprint check passed on the published stack.

Installed test, admission and landing authorities remain responsible for accepting the result. The carrier can be reverted as a unit, followed by fresh review of any source kept for a smaller carrier. Review is cumulative only for unchanged inherited reviewed source. A trace-bearing successor requires verification on its own Git tree.

### Increment reviewer

**Reviewer:** Codex independent reviewer (/root/followon_review)

Concurred on the exact incremental scope. Inherited #4377 flagged verifier changes are separately reviewed by /root/carrier_review. The reviewer checked the exact diff read-only and did not rerun tests.

## Original carrier #4380

Reviewed exact source head `cecf690654467f5a7f61e8a6cfa966e5cdcac886` over first parent `4300b09e`. This artifact records the existing scope and adds no runtime behavior.

### Side effects

Two feedback specs preserve reported cases. The Local Verify packaging test asserts a prebuilt artifact and avoids rewriting shared dist during parallel runs. The standalone build path still runs. The final three-member stack passed the whole rule suite at silent-fallback baseline 493.

Installed test, admission and landing authorities remain responsible for accepting the result. The carrier can be reverted as a unit, followed by fresh review of any source kept for a smaller carrier. Review is cumulative only for unchanged inherited reviewed source. A trace-bearing successor requires verification on its own Git tree.

### Increment reviewer

**Reviewer:** Codex independent reviewer (/root/followon_review)

Concurred on the exact incremental scope. Inherited #4377 flagged verifier changes are separately reviewed by /root/carrier_review. The reviewer checked the exact diff read-only and did not rerun tests.

## Original carrier #4381

Reviewed exact source head `9a8575d8846d5fc1cbc200917ba5e69b8eb28710` over first parent `cecf6906`. This artifact records the existing scope and adds no runtime behavior.

### Side effects

Pooled reads bound per-peer waiting and return available rows, preserving peer URL and authorization checks. Optional helper capacity sampling runs after the existing route authentication and tunnel guard, uses the same governor, and denies capacity when evidence is unavailable. The incremental harness files are HelperService.ts and helperRoutes.ts. The exact two-member Mini screen passed all rule tests.

Installed test, admission and landing authorities remain responsible for accepting the result. The carrier can be reverted as a unit, followed by fresh review of any source kept for a smaller carrier. Review is cumulative only for unchanged inherited reviewed source. A trace-bearing successor requires verification on its own Git tree.

### Increment reviewer

**Reviewer:** Codex independent reviewer (/root/followon_review)

Concurred on the exact incremental scope. Inherited #4377 flagged verifier changes are separately reviewed by /root/carrier_review. The reviewer checked the exact diff read-only and did not rerun tests.

## Second-pass review

**Reviewer:** Codex independent reviewers (/root/carrier_review and /root/followon_review)

The first reviewer concurred on the five #4377 paths identified by the installed verifier and their interactions. The second reviewer independently concurred on the incremental exact scopes of #4378, #4380 and #4381, including the two new verifier helper paths. The artifacts enumerate actual reviewed coverage. Both reviews were read-only. The successor requires an exact Mini screen and signed full before any landing.
